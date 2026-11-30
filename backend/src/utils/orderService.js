'use strict';

const HttpError = require('./httpError');
const { STATUSES, NEXT_STATUS } = require('./helpers');

/**
 * Validates, merges duplicate (item_id, service_id) lines, looks up prices,
 * and computes exact unit_price, subtotal, totalCount, and totalAmount in app code
 * so order creation works identically with or without MySQL triggers.
 */
async function buildOrderLines(conn, rawItems, opts = {}) {
  const {
    defaultServiceId = null,
    maxQty = 100,
    maxLineItems = null,
  } = typeof opts === 'number' ? { defaultServiceId: opts } : (opts || {});

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, 'At least one garment item is required.');
  }
  if (maxLineItems && rawItems.length > maxLineItems) {
    throw new HttpError(400, 'Too many different items in one order');
  }

  const merged = new Map();
  for (const raw of rawItems) {
    const itemId = Number(raw.item_id);
    const serviceId = raw.service_id !== undefined && raw.service_id !== null && raw.service_id !== ''
      ? Number(raw.service_id)
      : defaultServiceId;
    const qty = Number(raw.quantity);
    if (
      !Number.isInteger(itemId) || itemId < 1 ||
      !Number.isInteger(serviceId) || serviceId < 1 ||
      !Number.isInteger(qty) || qty < 1 || qty > maxQty
    ) {
      throw new HttpError(400, `Each line item requires a valid garment, care service, and quantity (1-${maxQty}).`);
    }
    const key = `${itemId}-${serviceId}`;
    merged.set(key, {
      item_id: itemId,
      service_id: serviceId,
      quantity: (merged.get(key)?.quantity || 0) + qty,
    });
  }

  const lines = [...merged.values()];
  const itemIds = [...new Set(lines.map((l) => l.item_id))];
  const serviceIds = [...new Set(lines.map((l) => l.service_id))];

  const [okItems] = await conn.query('SELECT item_id FROM item WHERE is_active = TRUE AND item_id IN (?)', [itemIds]);
  if (okItems.length !== itemIds.length) {
    throw new HttpError(400, 'One or more garment items are invalid or inactive.');
  }

  const [okServices] = await conn.query(
    'SELECT service_id, price_per_item FROM service WHERE is_active = TRUE AND service_id IN (?)',
    [serviceIds]
  );
  if (okServices.length !== serviceIds.length) {
    throw new HttpError(400, 'Invalid care service selected.');
  }

  const priceMap = new Map(okServices.map((s) => [Number(s.service_id), Number(s.price_per_item || 0)]));
  let totalCount = 0;
  let totalAmount = 0;

  const pricedLines = lines.map((l) => {
    const unitPrice = priceMap.get(l.service_id) ?? 0;
    const subtotal = Number((l.quantity * unitPrice).toFixed(2));
    totalCount += l.quantity;
    totalAmount = Number((totalAmount + subtotal).toFixed(2));
    return {
      ...l,
      unit_price: unitPrice,
      subtotal,
    };
  });

  return { lines: pricedLines, totalCount, totalAmount };
}

/**
 * Inserts priced order lines and synchronizes laundry_order totals inside the caller's transaction.
 */
async function insertOrderItemsAndSyncTotals(conn, orderId, lines, totalCount, totalAmount) {
  await conn.query(
    'INSERT INTO order_item (order_id, item_id, service_id, quantity, unit_price, subtotal) VALUES ?',
    [lines.map((l) => [orderId, l.item_id, l.service_id, l.quantity, l.unit_price, l.subtotal])]
  );

  await conn.query(
    'UPDATE laundry_order SET total_count = ?, total_amount = ? WHERE order_id = ?',
    [totalCount, totalAmount, orderId]
  );
}

/**
 * Ensures initial 'Order created' history row exists even when AFTER INSERT triggers are absent.
 */
async function ensureInitialOrderHistory(conn, orderId, status = 'Created', note = 'Order created') {
  const [[existing]] = await conn.query(
    'SELECT history_id FROM order_status_history WHERE order_id = ? AND old_status IS NULL LIMIT 1',
    [orderId]
  );
  if (!existing) {
    await conn.query(
      'INSERT INTO order_status_history (order_id, old_status, new_status, note) VALUES (?, NULL, ?, ?)',
      [orderId, status, note]
    );
  }
}

const WORKFLOW_CHAIN = ['Created', 'Pending', 'Accepted', 'Ready', 'Delivered'];

function buildQrPayload(orderCode, bagId = '') {
  const cleanCode = String(orderCode || '').trim();
  const cleanBag = String(bagId || '').trim().toUpperCase();
  return cleanBag ? `HYDRAWASH|${cleanCode}|${cleanBag}` : `HYDRAWASH|${cleanCode}`;
}

function parseQrOrderPayload(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) throw new HttpError(400, 'QR code data is empty.');

  // JSON format: { order_code, bag_id? }
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const codeMatch = /^\d{6}$/.exec(String(parsed?.order_code || '').trim());
      if (codeMatch) {
        return {
          orderCode: codeMatch[0],
          bagId: parsed?.bag_id ? String(parsed.bag_id).trim().toUpperCase() : null,
        };
      }
    } catch {
      // fall through
    }
  }

  // HYDRAWASH|123456|BAG-XXXX or HYDRAWASH:123456
  const pipeParts = raw.split(/[|:]/).map((p) => p.trim()).filter(Boolean);
  if (pipeParts.length >= 2 && /^HYDRAWASH$/i.test(pipeParts[0])) {
    const codeMatch = /^\d{6}$/.exec(pipeParts[1]);
    if (codeMatch) {
      return {
        orderCode: codeMatch[0],
        bagId: pipeParts[2] ? pipeParts[2].toUpperCase() : null,
      };
    }
  }

  // Direct 6-digit code, #123456, or URL containing /123456
  const digitMatch = /(?:#|\/|order(?:_code)?=|\b)(\d{6})\b/i.exec(raw);
  if (digitMatch) {
    const bagMatch = /\b(BAG-[A-Z0-9]+)\b/i.exec(raw);
    return {
      orderCode: digitMatch[1],
      bagId: bagMatch ? bagMatch[1].toUpperCase() : null,
    };
  }

  throw new HttpError(400, 'Invalid HydraWash QR code. No 6-digit order code found.');
}

async function applySingleStatusTransition(conn, ord, targetStatus, staffId, cleanNote) {
  const [[{ cnt: beforeCnt }]] = await conn.query(
    'SELECT COUNT(*) AS cnt FROM order_status_history WHERE order_id = ?',
    [ord.order_id]
  );

  try {
    await conn.query('SET @current_staff_id = ?, @status_note = ?', [staffId || null, cleanNote]);
  } catch {
    // Session user variables optional on triggerless engines
  }

  await conn.query(
    `UPDATE laundry_order
        SET status = ?,
            delivery_date = CASE WHEN ? = 'Delivered' THEN CURDATE() ELSE delivery_date END
      WHERE order_id = ?`,
    [targetStatus, targetStatus, ord.order_id]
  );

  try {
    await conn.query('SET @current_staff_id = NULL, @status_note = NULL');
  } catch {
    // Ignore on triggerless engines
  }

  const [[{ cnt: afterCnt }]] = await conn.query(
    'SELECT COUNT(*) AS cnt FROM order_status_history WHERE order_id = ?',
    [ord.order_id]
  );

  // If no AFTER UPDATE trigger inserted history/notification/refund, do it atomically here
  if (Number(afterCnt) === Number(beforeCnt)) {
    await conn.query(
      'INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, note) VALUES (?, ?, ?, ?, ?)',
      [ord.order_id, ord.status, targetStatus, staffId || null, cleanNote]
    );
    await conn.query(
      'INSERT INTO notification (customer_id, order_id, title, message) VALUES (?, ?, ?, ?)',
      [ord.customer_id, ord.order_id, `Order #${ord.order_code} ${targetStatus}`, `Your order #${ord.order_code} is now ${targetStatus}.`]
    );
    if (targetStatus === 'Reverted' && ord.subscription_id) {
      await conn.query(
        'UPDATE customer_subscription SET cycles_used = GREATEST(cycles_used - 1, 0) WHERE subscription_id = ?',
        [ord.subscription_id]
      );
    }
  }
}

/**
 * Executes an order status transition cleanly on both standard MySQL 8 (with triggers)
 * and triggerless engines (like TiDB Cloud Serverless) without calling stored procedures.
 * When `cascade` is true (admin quick-edit / QR scan), walks intermediate workflow states cleanly.
 */
async function transitionOrderStatus(conn, { orderCode, nextStatus, staffId, staffRole, note, cascade = false }) {
  if (!STATUSES.includes(nextStatus)) throw new HttpError(400, 'Unknown status');
  if (staffRole === 'Delivery' && nextStatus !== 'Delivered') {
    throw new HttpError(403, 'Delivery staff can only mark orders Delivered');
  }
  const cleanNote = note ? String(note).trim().slice(0, 255) : null;
  if (nextStatus === 'Reverted' && !cleanNote) {
    throw new HttpError(400, 'A note (reason) is required when reverting an order');
  }

  const [[ord]] = await conn.query(
    'SELECT order_id, order_code, customer_id, subscription_id, status FROM laundry_order WHERE order_code = ? LIMIT 1 FOR UPDATE',
    [orderCode]
  );
  if (!ord) throw new HttpError(404, 'Order not found');

  if (cascade && ord.status === nextStatus) {
    return {
      order_code: orderCode,
      status: ord.status,
      already_in_status: true,
      next_statuses: NEXT_STATUS[ord.status],
    };
  }

  if (cascade && WORKFLOW_CHAIN.includes(nextStatus)) {
    if (ord.status === 'Reverted') {
      throw new HttpError(400, 'Cannot advance a Reverted order');
    }
    const curIdx = WORKFLOW_CHAIN.indexOf(ord.status);
    const dstIdx = WORKFLOW_CHAIN.indexOf(nextStatus);
    if (curIdx === -1 || dstIdx <= curIdx) {
      throw new HttpError(400, 'Invalid order status transition');
    }
    let current = { ...ord };
    for (let i = curIdx + 1; i <= dstIdx; i++) {
      const stepTarget = WORKFLOW_CHAIN[i];
      await applySingleStatusTransition(conn, current, stepTarget, staffId, i === dstIdx ? cleanNote : null);
      current = { ...current, status: stepTarget };
    }
    return { order_code: orderCode, status: nextStatus, next_statuses: NEXT_STATUS[nextStatus] };
  }

  const allowed = NEXT_STATUS[ord.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new HttpError(400, 'Invalid order status transition');
  }

  await applySingleStatusTransition(conn, ord, nextStatus, staffId, cleanNote);
  return { order_code: orderCode, status: nextStatus, next_statuses: NEXT_STATUS[nextStatus] };
}

/**
 * Deletes an order inside a transaction and refunds the wash cycle if the order had not completed/reverted.
 */
async function deleteOrderByCode(conn, orderCode) {
  const [[ord]] = await conn.query(
    'SELECT order_id, order_code, subscription_id, status FROM laundry_order WHERE order_code = ? LIMIT 1 FOR UPDATE',
    [orderCode]
  );
  if (!ord) throw new HttpError(404, 'Order not found');

  if (ord.subscription_id && ord.status !== 'Reverted' && ord.status !== 'Delivered') {
    await conn.query(
      'UPDATE customer_subscription SET cycles_used = GREATEST(cycles_used - 1, 0) WHERE subscription_id = ?',
      [ord.subscription_id]
    );
  }

  await conn.query('DELETE FROM laundry_order WHERE order_id = ?', [ord.order_id]);
  return { ok: true, order_code: ord.order_code };
}

module.exports = {
  buildOrderLines,
  insertOrderItemsAndSyncTotals,
  ensureInitialOrderHistory,
  transitionOrderStatus,
  deleteOrderByCode,
  buildQrPayload,
  parseQrOrderPayload,
};
