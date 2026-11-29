// Run with the server started:  npm start   then   npm run test:smoke
// Completely self-contained: creates temporary test records and cleans them up on exit.
const db = require('../src/config/db');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
let passed = 0, failed = 0;

async function call(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log('  PASS', name); }
  else { failed++; console.log('  FAIL', name, extra); }
}

(async () => {
  const ts = Date.now();
  const studentEmail = `smoke.student.${ts}@jklu.edu.in`;
  const noPlanEmail = `smoke.noplan.${ts}@jklu.edu.in`;
  const tempCustomerIds = [];

  try {
    console.log('Health & public');
    let r = await call('GET', '/api/health');
    check('health ok', r.status === 200);
    r = await call('GET', '/api/meta/campuses');
    check('campuses+residences', r.status === 200 && r.data.some((c) => c.residences.length >= 2));
    r = await call('GET', '/api/meta/items');
    check('items list', r.status === 200 && r.data.length >= 10);

    console.log('Student signup & login');
    r = await call('POST', '/api/register', {
      name: 'Smoke Test Student',
      email: studentEmail,
      phone: '9829000111',
      roll_number: `SMK-${ts}`,
      room_number: 'B-101',
      password: 'Test@1234',
      campus_name: 'Main Campus',
      residence_name: 'Boys Hostel 1',
      plan: 'Student — 30 cycles per year',
    });
    check('student signup with room_number', r.status === 201 && r.data.room_number === 'B-101' && r.data.token, JSON.stringify(r.data));
    if (r.data?.customer_id) tempCustomerIds.push(r.data.customer_id);
    const bagId = r.data?.bag_id;

    r = await call('POST', '/api/auth/login', { email: studentEmail, password: 'wrong' });
    check('bad password rejected', r.status === 401);
    r = await call('POST', '/api/auth/login', { email: studentEmail, password: 'Test@1234' });
    check('login', r.status === 200 && r.data.token);
    const T = r.data.token;

    r = await call('GET', '/api/me/home', null, T);
    check('home: quota initialized', r.status === 200 && r.data.quota.cycles_total === 30 && r.data.quota.cycles_used === 0, JSON.stringify(r.data));
    const usedBefore = r.data.quota.cycles_used;

    r = await call('GET', '/api/me', null, T);
    check('profile (campus/residence/bag/room)', r.data.campus === 'Main Campus' && r.data.residence === 'Boys Hostel 1' && r.data.bag_id === bagId && r.data.room_number === 'B-101');

    console.log('Orders & tracker');
    r = await call('POST', '/api/orders', { items: [] }, T);
    check('empty basket rejected', r.status === 400);
    r = await call('POST', '/api/orders', { items: [{ item_id: 999, quantity: 1 }] }, T);
    check('unknown item rejected', r.status === 400);
    r = await call('POST', '/api/orders', { items: [{ item_id: 12, quantity: 2 }, { item_id: 13, quantity: 1 }, { item_id: 12, quantity: 1 }] }, T);
    check('submit order (Sweatpants x3, T Shirt x1)', r.status === 201 && r.data.total_count === 4 && r.data.status === 'Created', JSON.stringify(r.data));
    const code = r.data && r.data.order_code;

    r = await call('GET', '/api/me/home', null, T);
    check('quota went up by 1', r.data.quota.cycles_used === usedBefore + 1);
    r = await call('GET', '/api/orders/' + code, null, T);
    check('own order readable', r.status === 200 && r.data.total_count === 4);
    r = await call('GET', '/api/orders?status=Created', null, T);
    check('filter by status chip', r.status === 200 && r.data.orders.some((o) => o.order_code === code));
    r = await call('GET', `/api/orders?q=${code.slice(0, 4)}`, null, T);
    check('search order id', r.data.orders.some((o) => o.order_code === code));
    r = await call('GET', `/api/public/track/${code}`);
    check('public tracker', r.status === 200 && r.data.status === 'Created' && r.data.timeline.length >= 1);
    r = await call('GET', '/api/public/track/000000');
    check('tracker 404', r.status === 404);

    console.log('Security');
    r = await call('GET', '/api/orders');
    check('no token -> 401', r.status === 401);
    r = await call('GET', '/api/admin/orders', null, T);
    check('student cannot use admin API', r.status === 403);

    console.log('Staff flow');
    r = await call('POST', '/api/auth/staff/login', { email: 'admin@hydrawash.in', password: 'Admin@1234' });
    check('admin login', r.status === 200);
    const A = r.data.token;
    r = await call('POST', '/api/auth/staff/login', { email: 'delivery@hydrawash.in', password: 'Admin@1234' });
    const R = r.data.token;
    check('delivery login', r.status === 200);

    r = await call('GET', '/api/admin/orders?status=Created', null, A);
    check('admin sees Created orders', r.status === 200 && r.data.orders.some((o) => o.order_code === code));
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Ready' }, A);
    check('skipping a step is blocked by DB trigger', r.status === 400 && /Invalid order status/.test(r.data.error), JSON.stringify(r.data));
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Pending' }, A);
    check('Created -> Pending', r.status === 200);
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Accepted' }, A);
    check('Pending -> Accepted', r.status === 200);
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Ready' }, A);
    check('Accepted -> Ready', r.status === 200);
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Delivered' }, R);
    check('rider marks Delivered', r.status === 200);
    r = await call('PATCH', `/api/admin/orders/${code}/status`, { status: 'Pending' }, A);
    check('cannot reopen a Delivered order', r.status === 400);
    r = await call('GET', '/api/public/stats');
    check('public stats reflect delivered order', r.status === 200 && r.data.delivered >= 1, JSON.stringify(r.data));
    r = await call('GET', '/api/notifications', null, T);
    check('student got notifications from trigger', r.data.some((n) => n.order_code === code && /Delivered/.test(n.title)));
    r = await call('GET', `/api/admin/orders/${code}`, null, A);
    check('admin detail has history with staff names', r.data.timeline.some((t) => t.changed_by === 'Delivery Staff'));

    console.log('Revert refunds the wash cycle');
    r = await call('POST', '/api/orders', { items: [{ item_id: 14, quantity: 2 }] }, T);
    const code2 = r.data.order_code;
    r = await call('GET', '/api/me/home', null, T);
    const used2 = r.data.quota.cycles_used;
    r = await call('PATCH', `/api/admin/orders/${code2}/status`, { status: 'Reverted' }, A);
    check('revert needs a reason', r.status === 400);
    r = await call('PATCH', `/api/admin/orders/${code2}/status`, { status: 'Reverted', note: 'Bag tag missing' }, A);
    check('revert with reason', r.status === 200);
    r = await call('GET', '/api/me/home', null, T);
    check('cycle refunded by trigger', r.data.quota.cycles_used === used2 - 1, `${r.data.quota.cycles_used} vs ${used2}`);

    console.log('Deliveries, reports, deletion');
    r = await call('POST', `/api/admin/orders/${code}/deliveries`, { delivery_type: 'Delivery', scheduled_time: '2026-11-30T10:00:00', staff_id: 3 }, A);
    check('schedule delivery', r.status === 201, JSON.stringify(r.data));
    const deliveryId = r.data?.delivery_id;
    r = await call('PATCH', `/api/admin/deliveries/${deliveryId}/complete`, null, R);
    check('rider completes delivery', r.status === 200);
    r = await call('GET', '/api/admin/reports/daily', null, A);
    check('daily report', r.status === 200 && r.data.length >= 1);

    r = await call('POST', '/api/auth/register', { name: 'Temp NoPlan', email: noPlanEmail, phone: '9000000000', password: 'password123', bag_id: `SMK${ts.toString().slice(-6)}`, residence_id: 1 });
    check('no-plan register', r.status === 201, JSON.stringify(r.data));
    if (r.data?.customer_id) tempCustomerIds.push(r.data.customer_id);
    const N = r.data.token;
    r = await call('POST', '/api/orders', { items: [{ item_id: 1, quantity: 1 }] }, N);
    check('no plan -> blocked', r.status === 403);
    r = await call('POST', '/api/auth/register', { name: 'Dup', email: noPlanEmail, phone: '9000000000', password: 'password123', bag_id: `DUP${ts.toString().slice(-6)}`, residence_id: 1 });
    check('duplicate email -> 409', r.status === 409);
    r = await call('POST', '/api/me/deletion-request', { reason: 'Leaving' }, N);
    check('request deletion', r.status === 201);
    r = await call('GET', '/api/admin/deletion-requests', null, A);
    const reqRow = r.data.find((d) => d.email === noPlanEmail);
    r = await call('PATCH', `/api/admin/deletion-requests/${reqRow.request_id}`, { action: 'approve' }, A);
    check('admin approves deletion', r.status === 200);
    r = await call('POST', '/api/auth/login', { email: noPlanEmail, password: 'password123' });
    check('deleted account cannot log in', r.status === 401);

    console.log(`\n${passed} passed, ${failed} failed`);
  } finally {
    if (tempCustomerIds.length > 0) {
      await db.query('DELETE FROM complaint WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
      await db.query('DELETE FROM account_deletion_request WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
      await db.query('DELETE FROM notification WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
      await db.query('DELETE FROM laundry_order WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
      await db.query('DELETE FROM customer_subscription WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
      await db.query('DELETE FROM customer WHERE customer_id IN (?)', [tempCustomerIds]).catch(() => {});
    }
    await db.end().catch(() => {});
    process.exit(failed ? 1 : 0);
  }
})();
