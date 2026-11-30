-- =====================================================================
-- HydraWash | Idempotent Authentic Catalogue Seed (MySQL Workbench / CLI)
-- Run AFTER schema.sql / 01_schema.sql & 02_triggers_views_procedures.sql
-- =====================================================================
USE hydrawash_db;

INSERT IGNORE INTO campus (campus_id, campus_name) VALUES
  (1, 'Main Campus'),
  (2, 'Off Campus'),
  (3, 'HSB'),
  (4, 'Staff');

INSERT IGNORE INTO residence (campus_id, residence_name) VALUES
  (1, 'Boys Hostel 1'), (1, 'Boys Hostel 2'),
  (1, 'Girls Hostel 1'), (1, 'Girls Hostel 2'), (1, 'MDC'),
  (2, '2BHK'), (2, '3BHK'),
  (3, 'Boys Hostel 1'), (3, 'Girls Hostel 1'),
  (4, '2BHK'), (4, '3BHK'), (4, 'MDC');

INSERT IGNORE INTO service (service_id, service_name, description, price_per_item) VALUES
  (1, 'Wash & Fold',       'Eco-certified deep cleaning with gentle hypoallergenic detergents.', 49.00),
  (2, 'Tumble Dry',        'Precision sensor-controlled thermal tumbling for fabric softness.', 39.00),
  (3, 'Steam Press & Iron','High-pressure steam smoothing and anti-crease hanger finish.',      29.00),
  (4, 'Express Full Care', 'Complete wash, dry, steam press, and sealed garment packaging.',     99.00);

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
  (1, 'Student — 30 cycles per year',    30,    0.00, 365),
  (2, 'Staff — Free (Unlimited cycles)', NULL,  0.00, 365);

INSERT IGNORE INTO staff (staff_id, name, email, phone, password_hash, role, campus_id) VALUES
  (1, 'Counter Admin',    'admin@hydrawash.in',    NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Admin',    1),
  (2, 'Laundry Operator', 'operator@hydrawash.in', NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Operator', 1),
  (3, 'Delivery Staff',   'delivery@hydrawash.in', NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Delivery', 1),
  (4, 'Admin',            'abc@example.com',       NULL, '$2b$10$.ea2o/gyJmQHBC25zesQ9uLIvcwj9MjqpyrAJ5rfT58nYFjXdmRa.', 'Admin',    1);
