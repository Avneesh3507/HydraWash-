-- =====================================================================
-- HydraWash | Reference Catalogues & Smoke-Test Fixtures
-- Run AFTER 02_triggers_views_procedures.sql
-- =====================================================================
USE hydrawash_db;

INSERT INTO campus (campus_name) VALUES
  ('JKLU'),
  ('Main Campus'),
  ('Off Campus'),
  ('HSB'),
  ('Staff');

INSERT INTO residence (campus_id, residence_name) VALUES
  (1, 'BH-1'), (1, 'BH-2'), (1, 'BH-3'), (1, 'GH-1'),
  (2, 'Boys Hostel 1'), (2, 'Boys Hostel 2'),
  (2, 'Girls Hostel 1'), (2, 'Girls Hostel 2'), (2, 'MDC'),
  (3, '2BHK'), (3, '3BHK'),
  (4, 'Boys Hostel 1'), (4, 'Girls Hostel 1'),
  (5, '2BHK'), (5, '3BHK'), (5, 'MDC');

INSERT INTO service (service_name, description, price_per_item) VALUES
  ('Wash & Fold',       'Eco-certified deep cleaning with gentle hypoallergenic detergents.', 49.00),
  ('Tumble Dry',        'Precision sensor-controlled thermal tumbling for fabric softness.', 39.00),
  ('Steam Press & Iron','High-pressure steam smoothing and anti-crease hanger finish.',      29.00),
  ('Express Full Care', 'Complete wash, dry, steam press, and sealed garment packaging.',     99.00);

INSERT INTO item (item_name, category) VALUES
  ('Bed Sheet','Bedding'),('Blanket','Bedding'),('Bra','Innerwear'),
  ('Comforter','Bedding'),('Dress','Topwear'),('Hoodie','Topwear'),
  ('Jeans','Bottomwear'),('Shirt','Topwear'),('Shorts','Bottomwear'),
  ('Socks','Innerwear'),('Sweater','Topwear'),('Sweatpants','Bottomwear'),
  ('T Shirt','Topwear'),('Towel','Other'),('Underwear','Innerwear'),
  ('Others','Other');

INSERT INTO subscription_plan (plan_name, wash_cycles, price, validity_days) VALUES
  ('Semester 30',                     30, 2999.00, 180),
  ('Monthly 8',                        8,  799.00,  30),
  ('Student — 30 cycles per year',    30,    0.00, 365),
  ('Staff — Free (Unlimited cycles)', NULL,  0.00, 365);

-- System demo/admin test accounts for API smoke tests
INSERT INTO customer (bag_id, name, email, phone, roll_number, password_hash, residence_id) VALUES
  ('JK0001', 'Demo Student', 'demo@hydrawash.test', '9999999999', NULL, '$2b$10$uW2GeXH9PyIt9cqpMPZ/iunhfg45HaVTGUh7Ei0iR1TJcvEnspB0u', 2);

INSERT INTO staff (name, email, phone, password_hash, role, campus_id) VALUES
  ('Demo Admin',    'admin@hydrawash.test',    '8888888888', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Admin',    1),
  ('Demo Operator', 'operator@hydrawash.test', '8888888887', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Operator', 1),
  ('Demo Rider',    'rider@hydrawash.test',    '8888888886', '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Delivery', 1);

INSERT INTO customer_subscription (customer_id, plan_id, cycles_used, start_date, end_date)
VALUES (1, 1, 0, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 180 DAY));

INSERT INTO payment (subscription_id, amount, mode, status, txn_ref, paid_at)
VALUES (1, 2999.00, 'UPI', 'Success', 'DEMO-TXN-0001', NOW());

-- Two fixture orders for automated API smoke tests (triggers populate history)
INSERT INTO laundry_order (order_code, customer_id, subscription_id, order_date) VALUES
  ('947026', 1, 1, DATE_SUB(NOW(), INTERVAL 20 DAY)),
  ('009228', 1, 1, DATE_SUB(NOW(), INTERVAL 10 DAY));

INSERT INTO order_item (order_id, item_id, service_id, quantity) VALUES
  (1, 13, 1, 5), (1, 15, 1, 6),
  (2, 12, 1, 2), (2, 14, 1, 3), (2, 1, 1, 1);

UPDATE customer_subscription SET cycles_used = 2 WHERE subscription_id = 1;

CALL sp_update_order_status('947026', 'Pending',   2, 'Bag received');
CALL sp_update_order_status('947026', 'Accepted',  2, NULL);
CALL sp_update_order_status('947026', 'Ready',     2, NULL);
CALL sp_update_order_status('947026', 'Delivered', 3, 'Handed over');
CALL sp_update_order_status('009228', 'Pending',   2, NULL);
