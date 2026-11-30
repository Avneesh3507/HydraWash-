// ─────────────────────────────────────────────────────────────────────────────
// routes/api_v1.js – HydraWash Public & Interactive Website REST API
// Real MySQL persistence (hydrawash_db) with strict validation & zero mock data
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { sign } = require('../middleware/auth');
const { isUniversityEmail, isPhone } = require('../utils/helpers');

const router = express.Router();

function getAuthenticatedCustomerId(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !process.env.JWT_SECRET) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.role === 'customer' ? decoded.id : null;
  } catch {
    return null;
  }
}

async function resolveResidenceId(conn, campusName, residenceName) {
  const cName = String(campusName || '').trim();
  const rName = String(residenceName || '').trim();

  let [[campus]] = await conn.query('SELECT campus_id FROM campus WHERE campus_name = ? LIMIT 1', [cName]);
  if (!campus) {
    await conn.query('INSERT IGNORE INTO campus (campus_name) VALUES (?)', [cName]);
    [[campus]] = await conn.query('SELECT campus_id FROM campus WHERE campus_name = ? LIMIT 1', [cName]);
  }

  let [[res]] = await conn.query(
    'SELECT residence_id FROM residence WHERE campus_id = ? AND residence_name = ? LIMIT 1',
    [campus.campus_id, rName]
  );
  if (!res) {
    await conn.query(
      'INSERT IGNORE INTO residence (campus_id, residence_name) VALUES (?, ?)',
      [campus.campus_id, rName]
    );
    [[res]] = await conn.query(
      'SELECT residence_id FROM residence WHERE campus_id = ? AND residence_name = ? LIMIT 1',
      [campus.campus_id, rName]
    );
  }
  return res.residence_id;
}

async function resolvePlan(conn, planNameOrId) {
  if (Number.isInteger(Number(planNameOrId)) && Number(planNameOrId) > 0) {
    const [[byId]] = await conn.query('SELECT * FROM subscription_plan WHERE plan_id = ? LIMIT 1', [
      Number(planNameOrId),
    ]);
    if (byId) return byId;
  }
  const name = String(planNameOrId || '').trim();
  if (!name) return null;

  const [[exact]] = await conn.query('SELECT * FROM subscription_plan WHERE plan_name = ? LIMIT 1', [name]);
  if (exact) return exact;

  if (/^staff/i.test(name)) {
    const [[staffPlan]] = await conn.query("SELECT * FROM subscription_plan WHERE plan_name LIKE 'Staff%' LIMIT 1");
    if (staffPlan) return staffPlan;
  }
  if (/^student/i.test(name)) {
    const [[studentPlan]] = await conn.query("SELECT * FROM subscription_plan WHERE plan_name LIKE 'Student%' LIMIT 1");
    if (studentPlan) return studentPlan;
  }
  return null;
}

async function generateUniqueBagId(conn) {
  for (let i = 0; i < 8; i++) {
    const candidate = `BAG-${crypto.randomInt(1000, 10000)}`;
    const [[existing]] = await conn.query('SELECT customer_id FROM customer WHERE bag_id = ? LIMIT 1', [candidate]);
    if (!existing) return candidate;
  }
  return `BAG-${Date.now().toString().slice(-6)}`;
}

// ── GET /api/services ─────────────────────────────────────────────────────────
router.get('/services', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const [rows] = await db.query(
      `SELECT service_id,
              service_name,
              CONCAT('₹', CAST(price_per_item AS UNSIGNED)) AS price,
              price_per_item,
              description
         FROM service
        WHERE is_active = TRUE
        ORDER BY service_id`
    );
    return res.json(rows);
  } catch (err) {
    return res.status(503).json({ error: 'Database unavailable while loading services.', detail: err.message });
  }
});

// ── GET /api/stats ────────────────────────────────────────────────────────────
// Live database metrics (zero fabricated counts)
router.get('/stats', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const [[counts]] = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM laundry_order WHERE status = 'Delivered') AS delivered,
        (SELECT COUNT(*) FROM customer WHERE account_status <> 'Deleted') AS customers,
        (SELECT COUNT(*) FROM laundry_order WHERE status NOT IN ('Delivered', 'Reverted')) AS pending,
        (SELECT COALESCE(SUM(total_count), 0) FROM laundry_order WHERE status = 'Delivered') AS items_cleaned
    `);

    const [activeBatches] = await db.query(
      `SELECT o.order_code, o.status, o.total_count, c.bag_id, r.residence_name
         FROM laundry_order o
         JOIN customer c ON c.customer_id = o.customer_id
         JOIN residence r ON r.residence_id = c.residence_id
        WHERE o.status NOT IN ('Delivered', 'Reverted')
        ORDER BY o.order_date DESC, o.order_id DESC
        LIMIT 3`
    );

    const [dailyRows] = await db.query(
      'SELECT day, orders_placed, items_received, orders_delivered FROM v_daily_report ORDER BY day DESC LIMIT 7'
    );

    return res.json({
      delivered: Number(counts?.delivered || 0),
      customers: Number(counts?.customers || 0),
      pending: Number(counts?.pending || 0),
      items_cleaned: Number(counts?.items_cleaned || 0),
      active_batches: activeBatches,
      daily_throughput: dailyRows.reverse(),
    });
  } catch (err) {
    return res.status(503).json({ error: 'Database unavailable while loading stats.', detail: err.message });
  }
});

// ── GET /api/track/:id ────────────────────────────────────────────────────────
// Live MySQL lookup by 6-digit order_code or numeric order_id
router.get('/track/:id', async (req, res) => {
  const id = req.params.id.replace(/^(hw-?|#)/i, '').trim();
  if (!id) {
    return res.status(400).json({ error: 'Order code or ID is required.' });
  }

  try {
    const [[row]] = await db.query(
      `SELECT o.order_id,
              o.order_code,
              o.status,
              o.order_date,
              o.pickup_date,
              o.delivery_date,
              o.total_count,
              o.total_amount,
              c.bag_id,
              COALESCE(d.delivery_type, p.delivery_type, 'Counter Drop-off') AS delivery_type,
              COALESCE(d.scheduled_time, p.scheduled_time, o.order_date) AS scheduled_time,
              sp.plan_name,
              cs.cycles_used,
              sp.wash_cycles
         FROM laundry_order o
         JOIN customer c ON o.customer_id = c.customer_id
         LEFT JOIN customer_subscription cs ON o.subscription_id = cs.subscription_id
         LEFT JOIN subscription_plan sp ON cs.plan_id = sp.plan_id
         LEFT JOIN delivery p ON o.order_id = p.order_id AND p.delivery_type = 'Pickup'
         LEFT JOIN delivery d ON o.order_id = d.order_id AND d.delivery_type = 'Delivery'
        WHERE o.order_code = ? OR o.order_id = ?
        LIMIT 1`,
      [id, /^\d+$/.test(id) ? Number(id) : -1]
    );

    if (!row) {
      return res.status(404).json({ error: `No order found matching "${id}".` });
    }

    const [timeline] = await db.query(
      'SELECT new_status AS status, note, changed_at FROM order_status_history WHERE order_id = ? ORDER BY history_id',
      [row.order_id]
    );

    const [items] = await db.query(
      `SELECT i.item_name, s.service_name, oi.quantity, oi.subtotal
         FROM order_item oi
         JOIN item i ON oi.item_id = i.item_id
         JOIN service s ON oi.service_id = s.service_id
        WHERE oi.order_id = ?`,
      [row.order_id]
    );

    const latestNote = timeline.length ? timeline[timeline.length - 1].note : null;

    return res.json({
      order_id: String(row.order_id),
      order_code: row.order_code,
      bag_id: row.bag_id,
      status: row.status,
      total_count: row.total_count,
      total_amount: row.total_amount,
      delivery_type: row.delivery_type,
      order_date: row.order_date,
      pickup_date: row.scheduled_time,
      delivery_date: row.delivery_date,
      plan_name: row.plan_name,
      cycles_used: row.cycles_used,
      wash_cycles: row.wash_cycles,
      note: latestNote,
      items,
      timeline,
    });
  } catch (err) {
    return res.status(503).json({ error: 'Database unavailable while tracking order.', detail: err.message });
  }
});

// ── POST /api/register ────────────────────────────────────────────────────────
// University-email signup persisted to MySQL + returns real JWT session token
router.post('/register', async (req, res) => {
  const { name, email, phone, password, roll_number, room_number, campus_name, residence_name, plan, plan_id } = req.body;
  const targetName = String(name || '').trim();
  const targetEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const targetPhone = String(phone || '').trim();
  const targetPassword = String(password || '');
  const targetCampus = String(campus_name || '').trim();
  const targetResidence = String(residence_name || '').trim();
  const targetRoll = roll_number ? String(roll_number).trim() : null;
  const targetRoom = room_number ? String(room_number).trim() : null;
  const targetPlan = plan_id || plan;

  if (!targetName || !targetEmail || !targetPhone || !targetPassword || !targetCampus || !targetResidence || !String(targetPlan || '').trim()) {
    return res.status(400).json({
      error: 'Full name, university email, phone, password, campus, residence, and subscription plan are required.',
    });
  }
  if (!isUniversityEmail(targetEmail)) {
    return res.status(400).json({
      error: 'Only official university email addresses (e.g., .edu, .edu.in, .ac.in) are permitted.',
    });
  }
  if (!isPhone(targetPhone)) {
    return res.status(400).json({ error: 'Please enter a valid 7–15 digit phone number.' });
  }
  if (targetPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const matchedPlan = await resolvePlan(conn, targetPlan);
    if (!matchedPlan) {
      await conn.rollback();
      return res.status(400).json({ error: 'Selected subscription plan does not exist.' });
    }

    const residenceId = await resolveResidenceId(conn, targetCampus, targetResidence);
    const bagId = await generateUniqueBagId(conn);
    const passwordHash = await bcrypt.hash(targetPassword, 10);

    const [custResult] = await conn.query(
      `INSERT INTO customer (bag_id, name, email, phone, roll_number, room_number, password_hash, residence_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [bagId, targetName, targetEmail, targetPhone, targetRoll, targetRoom, passwordHash, residenceId]
    );
    const customerId = custResult.insertId;

    await conn.query(
      `INSERT INTO customer_subscription (customer_id, plan_id, start_date, end_date)
       VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY))`,
      [customerId, matchedPlan.plan_id, matchedPlan.validity_days]
    );

    await conn.commit();

    const token = process.env.JWT_SECRET ? sign({ id: customerId, role: 'customer' }) : null;
    return res.status(201).json({
      success: true,
      token,
      customer_id: customerId,
      bag_id: bagId,
      name: targetName,
      email: targetEmail,
      roll_number: targetRoll,
      room_number: targetRoom,
      campus: targetCampus,
      residence: targetResidence,
      plan: matchedPlan?.plan_name || null,
      wash_cycles: matchedPlan?.wash_cycles ?? null,
      message: 'Account registered in database.',
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This university email or bag ID is already registered.' });
    }
    if (!db.isDbConfigured()) {
      return res.status(503).json({
        error: 'Cloud MySQL database is not configured on this deployment. Add DB_HOST / DATABASE_URL in Vercel Environment Variables or run locally with npm start.',
      });
    }
    return res.status(503).json({ error: 'Database unavailable. Could not register account.', detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// ── POST /api/book ────────────────────────────────────────────────────────────
// Creates real LAUNDRY_ORDER, ORDER_ITEM, and DELIVERY rows for a real student
router.post('/book', async (req, res) => {
  const { bag_id, items, payment_mode, delivery_type, remarks, notes } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one garment item is required.' });
  }
  if (!delivery_type || !String(delivery_type).trim()) {
    return res.status(400).json({ error: 'Please select a delivery option.' });
  }
  if (!['subscription', 'direct'].includes(payment_mode)) {
    return res.status(400).json({ error: 'Please select a valid payment mode.' });
  }

  const authCustomerId = getAuthenticatedCustomerId(req);
  const lookupBagId = String(bag_id || '').trim().toUpperCase();
  if (!authCustomerId && !lookupBagId) {
    return res.status(400).json({ error: 'Please sign in or enter your registered Bag ID.' });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [[cust]] = authCustomerId
      ? await conn.query("SELECT customer_id, bag_id FROM customer WHERE customer_id = ? AND account_status <> 'Deleted' LIMIT 1", [authCustomerId])
      : await conn.query("SELECT customer_id, bag_id FROM customer WHERE bag_id = ? AND account_status <> 'Deleted' LIMIT 1", [lookupBagId]);

    if (!cust) {
      await conn.rollback();
      return res.status(404).json({ error: 'Registered student / Bag ID not found. Please register or sign in first.' });
    }
    if (authCustomerId && lookupBagId && lookupBagId !== cust.bag_id) {
      await conn.rollback();
      return res.status(403).json({ error: 'Bag ID does not match the signed-in account. Please sign out to book for another user.' });
    }

    const useSub = payment_mode === 'subscription';
    let sub = null;
    if (useSub) {
      [[sub]] = await conn.query(
        `SELECT cs.subscription_id, cs.cycles_used, sp.plan_name, sp.wash_cycles
           FROM customer_subscription cs
           JOIN subscription_plan sp ON sp.plan_id = cs.plan_id
          WHERE cs.customer_id = ? AND cs.status = 'Active' AND CURDATE() BETWEEN cs.start_date AND cs.end_date
          ORDER BY cs.end_date DESC LIMIT 1 FOR UPDATE`,
        [cust.customer_id]
      );
      if (!sub) {
        await conn.rollback();
        return res.status(403).json({ error: 'No active subscription plan found for this account.' });
      }
      if (sub.wash_cycles !== null && sub.cycles_used >= sub.wash_cycles) {
        await conn.rollback();
        return res.status(403).json({ error: 'All wash cycles in your plan have been used.' });
      }
    }

    // Validate items against ITEM & SERVICE catalogues
    const merged = new Map();
    for (const raw of items) {
      const itemId = Number(raw.item_id);
      const serviceId = Number(raw.service_id);
      const qty = Number(raw.quantity);
      if (!Number.isInteger(itemId) || itemId < 1 || !Number.isInteger(serviceId) || serviceId < 1 || !Number.isInteger(qty) || qty < 1 || qty > 100) {
        await conn.rollback();
        return res.status(400).json({ error: 'Each line item requires a valid garment, care service, and quantity (1-100).' });
      }
      const key = `${itemId}-${serviceId}`;
      merged.set(key, { item_id: itemId, service_id: serviceId, quantity: (merged.get(key)?.quantity || 0) + qty });
    }
    const lines = [...merged.values()];

    const itemIds = [...new Set(lines.map((l) => l.item_id))];
    const serviceIds = [...new Set(lines.map((l) => l.service_id))];
    const [okItems] = await conn.query('SELECT item_id FROM item WHERE is_active = TRUE AND item_id IN (?)', [itemIds]);
    const [okServices] = await conn.query('SELECT service_id FROM service WHERE is_active = TRUE AND service_id IN (?)', [serviceIds]);
    if (okItems.length !== itemIds.length || okServices.length !== serviceIds.length) {
      await conn.rollback();
      return res.status(400).json({ error: 'Invalid garment item or care service selected.' });
    }

    let orderId = null;
    let orderCode = null;
    const cleanDeliveryType = String(delivery_type).trim();
    const noteText = (remarks || notes || cleanDeliveryType)
      ? `[${cleanDeliveryType}] ${remarks || notes || ''}`.trim().slice(0, 255)
      : null;

    for (let attempt = 0; attempt < 8; attempt++) {
      orderCode = String(crypto.randomInt(100000, 1000000));
      try {
        const [r] = await conn.query(
          `INSERT INTO laundry_order (order_code, customer_id, subscription_id, pickup_date, remarks)
           VALUES (?, ?, ?, CURDATE(), ?)`,
          [orderCode, cust.customer_id, sub?.subscription_id || null, noteText]
        );
        orderId = r.insertId;
        break;
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY') throw err;
      }
    }
    if (!orderId) {
      await conn.rollback();
      return res.status(500).json({ error: 'Could not allocate a unique order code.' });
    }

    await conn.query('INSERT INTO order_item (order_id, item_id, service_id, quantity) VALUES ?', [
      lines.map((l) => [orderId, l.item_id, l.service_id, l.quantity]),
    ]);

    if (sub) {
      await conn.query('UPDATE customer_subscription SET cycles_used = cycles_used + 1 WHERE subscription_id = ?', [
        sub.subscription_id,
      ]);
    }

    await conn.query(
      `INSERT INTO delivery (order_id, delivery_type, scheduled_time, status)
       VALUES (?, 'Pickup', NOW(), 'Scheduled')`,
      [orderId]
    );

    await conn.commit();

    const [[createdOrder]] = await db.query(
      'SELECT order_id, order_code, status, total_count, total_amount FROM laundry_order WHERE order_id = ?',
      [orderId]
    );

    const cyclesUsedAfter = sub ? sub.cycles_used + 1 : null;
    const cyclesLeftAfter = sub && sub.wash_cycles !== null ? Math.max(sub.wash_cycles - cyclesUsedAfter, 0) : null;

    return res.status(201).json({
      success: true,
      order_id: createdOrder.order_id,
      order_code: createdOrder.order_code,
      bag_id: cust.bag_id,
      status: createdOrder.status,
      total_count: createdOrder.total_count,
      total_amount: createdOrder.total_amount,
      delivery_type: cleanDeliveryType,
      plan_name: sub?.plan_name || null,
      wash_cycles: sub?.wash_cycles ?? null,
      cycles_left: cyclesLeftAfter,
      message: 'Drop-off order created in database.',
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return res.status(503).json({ error: 'Database unavailable. Could not save drop-off order.', detail: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// ── GET /api/complaints ───────────────────────────────────────────────────────
// Authenticated student retrieves their own filed complaints
router.get('/complaints', async (req, res) => {
  const authCustomerId = getAuthenticatedCustomerId(req);
  if (!authCustomerId) {
    return res.status(401).json({ error: 'Please sign in to view your complaints.' });
  }
  try {
    const [rows] = await db.query(
      `SELECT cp.complaint_id, cp.ticket_code, cp.issue_type, cp.description, cp.status, cp.created_at, cp.resolved_at,
              o.order_code, r.residence_name
         FROM complaint cp
         LEFT JOIN laundry_order o ON o.order_id = cp.order_id
         LEFT JOIN residence r ON r.residence_id = cp.residence_id
        WHERE cp.customer_id = ?
        ORDER BY cp.created_at DESC, cp.complaint_id DESC
        LIMIT 20`,
      [authCustomerId]
    );
    return res.json(rows);
  } catch (err) {
    return res.status(503).json({ error: 'Database unavailable while loading complaints.', detail: err.message });
  }
});

// ── POST /api/complaints ──────────────────────────────────────────────────────
// Persists real complaints into `complaint` table
router.post('/complaints', async (req, res) => {
  const { order_code, order_id, bag_id, residence_name, issue_type, description } = req.body;
  if (!String(residence_name || '').trim() || !String(issue_type || '').trim() || !String(description || '').trim()) {
    return res.status(400).json({ error: 'Residence, issue reason, and description are required.' });
  }

  const authCustomerId = getAuthenticatedCustomerId(req);
  const ticketCode = `REQ-${crypto.randomInt(10000, 100000)}`;
  const codeLookup = String(order_code || order_id || '').replace(/^#/, '').trim();
  const bagLookup = String(bag_id || '').trim().toUpperCase();

  try {
    let customerId = authCustomerId;
    if (authCustomerId && bagLookup) {
      const [[meCust]] = await db.query('SELECT bag_id FROM customer WHERE customer_id = ? LIMIT 1', [authCustomerId]);
      if (meCust && meCust.bag_id !== bagLookup) {
        return res.status(403).json({ error: 'Bag ID does not match the signed-in account. Please sign out first.' });
      }
    } else if (!customerId && bagLookup) {
      const [[cust]] = await db.query("SELECT customer_id FROM customer WHERE bag_id = ? AND account_status <> 'Deleted' LIMIT 1", [
        bagLookup,
      ]);
      customerId = cust?.customer_id || null;
    }

    const [[ord]] = codeLookup
      ? await db.query('SELECT order_id FROM laundry_order WHERE order_code = ? OR order_id = ? LIMIT 1', [
          codeLookup,
          /^\d+$/.test(codeLookup) ? Number(codeLookup) : -1,
        ])
      : [[null]];

    const [[resRow]] = await db.query('SELECT residence_id FROM residence WHERE residence_name = ? LIMIT 1', [
      String(residence_name).trim(),
    ]);

    const [ins] = await db.query(
      `INSERT INTO complaint (ticket_code, customer_id, order_id, residence_id, issue_type, description)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        ticketCode,
        customerId,
        ord?.order_id || null,
        resRow?.residence_id || null,
        String(issue_type).trim().slice(0, 100),
        String(description).trim(),
      ]
    );

    return res.status(201).json({
      success: true,
      complaint_id: ins.insertId,
      ticket_id: ticketCode,
      order_code: codeLookup || null,
      status: 'Pending',
      message: 'Complaint saved to database and routed to counter staff.',
    });
  } catch (err) {
    return res.status(503).json({ error: 'Database unavailable. Could not file complaint.', detail: err.message });
  }
});

module.exports = router;
