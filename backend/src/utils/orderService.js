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

/**
 * Executes an order status transition cleanly on both standard MySQL 8 (with triggers)
 * and triggerless engines (like TiDB Cloud Serverless) without calling stored procedures.
 */
async function transitionOrderStatus(conn, { orderCode, nextStatus, staffId, staffRole, note }) {
  if (!STATUSES.includes(nextStatus)) throw new HttpError(400, 'Unknown status');
  if (staffRole === 'Delivery' && nextStatus !== 'Delivered') {
    throw new HttpError(403, 'Delivery staff can only mark orders Delivered');
  }
  const cleanNote = note ? String(note).trim().slice(0, 255) : null;
  if (nextStatus === 'Reverted' && !cleanNote) {
    throw new HttpError(400, 'A note (reason) is required when reverting an order');
  }

  const [[ord]] = await conn.query(
    'SELECT order_id, customer_id, subscription_id, status FROM laundry_order WHERE order_code = ? LIMIT 1 FOR UPDATE',
    [orderCode]
  );
  if (!ord) throw new HttpError(404, 'Order not found');

  const allowed = NEXT_STATUS[ord.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new HttpError(400, 'Invalid order status transition');
  }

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
    [nextStatus, nextStatus, ord.order_id]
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
      [ord.order_id, ord.status, nextStatus, staffId || null, cleanNote]
    );
    await conn.query(
      'INSERT INTO notification (customer_id, order_id, title, message) VALUES (?, ?, ?, ?)',
      [ord.customer_id, ord.order_id, `Order #${orderCode} ${nextStatus}`, `Your order #${orderCode} is now ${nextStatus}.`]
    );
    if (nextStatus === 'Reverted' && ord.subscription_id) {
      await conn.query(
        'UPDATE customer_subscription SET cycles_used = GREATEST(cycles_used - 1, 0) WHERE subscription_id = ?',
        [ord.subscription_id]
      );
    }
  }

  return { order_code: orderCode, status: nextStatus, next_statuses: NEXT_STATUS[nextStatus] };
}

module.exports = {
  buildOrderLines,
  insertOrderItemsAndSyncTotals,
  ensureInitialOrderHistory,
  transitionOrderStatus,
};
