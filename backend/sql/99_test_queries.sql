-- Authentic inspection queries for MySQL Workbench (hydrawash_db)
USE hydrawash_db;

-- 1. All registered customers with Bag ID, roll number, room number, campus & residence
SELECT c.customer_id, c.bag_id, c.name, c.email, c.phone, c.roll_number, c.room_number,
       ca.campus_name, r.residence_name, c.account_status, c.created_at
  FROM customer c
  JOIN residence r ON r.residence_id = c.residence_id
  JOIN campus ca   ON ca.campus_id   = r.campus_id
 ORDER BY c.customer_id DESC;

-- 2. Live subscription quotas, staff queue, order summaries & daily reports
SELECT * FROM v_customer_quota;
SELECT * FROM v_staff_queue;
SELECT * FROM v_order_summary ORDER BY order_date DESC;
SELECT * FROM v_order_item_details ORDER BY order_id DESC, order_item_id;
SELECT * FROM v_daily_report ORDER BY day DESC;

-- 3. Complaints, status audit history, and customer notifications
SELECT cp.complaint_id, cp.ticket_code, cp.issue_type, cp.description, cp.status,
       o.order_code, c.name AS customer_name, c.bag_id, r.residence_name, cp.created_at
  FROM complaint cp
  LEFT JOIN laundry_order o ON o.order_id = cp.order_id
  LEFT JOIN customer c      ON c.customer_id = cp.customer_id
  LEFT JOIN residence r     ON r.residence_id = cp.residence_id
 ORDER BY cp.created_at DESC;

SELECT * FROM order_status_history ORDER BY history_id DESC;
SELECT * FROM notification ORDER BY notification_id DESC;
