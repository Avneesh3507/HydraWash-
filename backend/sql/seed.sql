-- =====================================================================
-- HydraWash | Seed Data (synced with Register UI & Smoke Tests)
-- Run AFTER schema.sql / 01_schema.sql & 02_triggers_views_procedures.sql
-- =====================================================================
USE hydrawash_db;

INSERT IGNORE INTO campus (campus_id, campus_name) VALUES
  (1, 'JKLU'),
  (2, 'Main Campus'),
  (3, 'Off Campus'),
  (4, 'HSB'),
  (5, 'Staff');

INSERT IGNORE INTO residence (campus_id, residence_name) VALUES
  (1, 'BH-1'), (1, 'BH-2'), (1, 'BH-3'), (1, 'GH-1'),
  (2, 'Boys Hostel 1'), (2, 'Boys Hostel 2'),
  (2, 'Girls Hostel 1'), (2, 'Girls Hostel 2'), (2, 'MDC'),
  (3, '2BHK'), (3, '3BHK'),
  (4, 'Boys Hostel 1'), (4, 'Girls Hostel 1'),
  (5, '2BHK'), (5, '3BHK'), (5, 'MDC');

INSERT IGNORE INTO service (service_id, service_name, description, price_per_item) VALUES
  (1, 'Wash & Fold', 'Eco-certified deep cleaning with gentle hypoallergenic detergents.', 49.00),
  (2, 'Tumble Dry', 'Precision sensor-controlled thermal tumbling for fabric softness.', 39.00),
  (3, 'Steam Press & Iron', 'High-pressure steam smoothing and anti-crease hanger finish.', 29.00),
  (4, 'Express Full Care', 'Complete wash, dry, steam press, and sealed garment packaging.', 99.00);

INSERT IGNORE INTO item (item_id, item_name, category) VALUES
  (1,  'Bed Sheet',  'Bedding'),
  (2,  'Blanket',    'Bedding'),
  (3,  'Bra',        'Innerwear'),
  (4,  'Comforter',  'Bedding'),
  (5,  'Dress',      'Topwear'),
  (6,  'Hoodie',     'Topwear'),
  (7,  'Jeans',      'Bottomwear'),
  (8,  'Shirt',      'Topwear'),
  (9,  'Shorts',     'Bottomwear'),
  (10, 'Socks',      'Innerwear'),
  (11, 'Sweater',    'Topwear'),
  (12, 'Sweatpants', 'Bottomwear'),
  (13, 'T Shirt',    'Topwear'),
  (14, 'Towel',      'Other'),
  (15, 'Underwear',  'Innerwear'),
  (16, 'Others',     'Other');

INSERT IGNORE INTO subscription_plan (plan_id, plan_name, wash_cycles, price, validity_days) VALUES
  (1, 'Semester 30',                     30, 2999.00, 180),
  (2, 'Monthly 8',                        8,  799.00,  30),
  (3, 'Student — 30 cycles per year',    30,    0.00, 365),
  (4, 'Staff — Free (Unlimited cycles)', NULL,  0.00, 365);

-- bcrypt hashes (cost 10)
INSERT IGNORE INTO customer (customer_id, bag_id, name, email, phone, roll_number, password_hash, residence_id) VALUES
  (1, 'JK0001',   'Demo Student',  'demo@hydrawash.test',      '9999999999',       '2025DEMO001', '$2b$10$uW2GeXH9PyIt9cqpMPZ/iunhfg45HaVTGUh7Ei0iR1TJcvEnspB0u', 2),
  (2, 'BAG-8842', 'Heramb Sharma', 'heramb.sharma@jklu.edu.in', '+91 98765 43210', '2025BTECH041', '$2b$10$uW2GeXH9PyIt9cqpMPZ/iunhfg45HaVTGUh7Ei0iR1TJcvEnspB0u', 5);

INSERT IGNORE INTO staff (staff_id, name, email, phone, password_hash, role, campus_id) VALUES
  (1, 'Demo Admin',    'admin@hydrawash.test',    '8888888888', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Admin',    1),
  (2, 'Demo Operator', 'operator@hydrawash.test', '8888888887', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Operator', 1),
  (3, 'Demo Rider',    'rider@hydrawash.test',    '8888888886', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Delivery', 1);

INSERT IGNORE INTO customer_subscription (subscription_id, customer_id, plan_id, cycles_used, start_date, end_date) VALUES
  (1, 1, 1, 0, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 180 DAY)),
  (2, 2, 3, 14, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 365 DAY));

INSERT IGNORE INTO payment (payment_id, subscription_id, amount, mode, status, txn_ref, paid_at) VALUES
  (1, 1, 2999.00, 'UPI', 'Success', 'DEMO-TXN-0001', NOW());

INSERT IGNORE INTO laundry_order (order_id, order_code, customer_id, subscription_id, order_date) VALUES
  (1, '947026', 1, 1, DATE_SUB(NOW(), INTERVAL 20 DAY)),
  (2, '009228', 1, 1, DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (3, '482019', 2, 2, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
  (4, '104249', 2, 2, DATE_SUB(NOW(), INTERVAL 18 HOUR));

INSERT IGNORE INTO order_item (order_id, item_id, service_id, quantity) VALUES
  (1, 13, 1, 5), (1, 15, 1, 6),
  (2, 12, 1, 2), (2, 14, 1, 3), (2, 1, 1, 1),
  (3, 8,  1, 6), (3, 7,  1, 4), (3, 10, 1, 2),
  (4, 6,  4, 4), (4, 1,  1, 4);

UPDATE customer_subscription SET cycles_used = 2 WHERE subscription_id = 1 AND cycles_used = 0;

-- Demo delivery legs (orders 3 & 4)
INSERT IGNORE INTO delivery (delivery_id, order_id, staff_id, delivery_type, scheduled_time, actual_time, status) VALUES
  (1, 3, 3, 'Pickup',   DATE_SUB(NOW(), INTERVAL 3 HOUR),  DATE_SUB(NOW(), INTERVAL 3 HOUR), 'Completed'),
  (2, 3, 3, 'Delivery', DATE_ADD(NOW(), INTERVAL 18 HOUR), NULL,                            'Scheduled'),
  (3, 4, 3, 'Pickup',   DATE_SUB(NOW(), INTERVAL 18 HOUR), DATE_SUB(NOW(), INTERVAL 18 HOUR),'Completed'),
  (4, 4, 3, 'Delivery', DATE_ADD(NOW(), INTERVAL 2 HOUR),  NULL,                            'Scheduled');

UPDATE laundry_order SET status = 'Delivered', delivery_date = CURDATE() WHERE order_id = 1 AND status = 'Created';
UPDATE laundry_order SET status = 'Pending'                              WHERE order_id = 2 AND status = 'Created';
UPDATE laundry_order SET status = 'Accepted'                             WHERE order_id = 3 AND status = 'Created';
UPDATE laundry_order SET status = 'Ready'                                WHERE order_id = 4 AND status = 'Created';
