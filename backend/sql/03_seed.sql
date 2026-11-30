-- =====================================================================
-- HydraWash | Authentic Reference Catalogues & Counter Staff Seed
-- Run AFTER 02_triggers_views_procedures.sql
-- No demo customers, fake orders, or fake payments are seeded here;
-- customer/order/complaint tables populate from live website usage.
-- =====================================================================
USE hydrawash_db;

INSERT INTO campus (campus_name) VALUES
  ('Main Campus'),
  ('Off Campus'),
  ('HSB'),
  ('Staff');

INSERT INTO residence (campus_id, residence_name) VALUES
  (1, 'Boys Hostel 1'), (1, 'Boys Hostel 2'),
  (1, 'Girls Hostel 1'), (1, 'Girls Hostel 2'), (1, 'MDC'),
  (2, '2BHK'), (2, '3BHK'),
  (3, 'Boys Hostel 1'), (3, 'Girls Hostel 1'),
  (4, '2BHK'), (4, '3BHK'), (4, 'MDC');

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
  ('Student — 30 cycles per year',    30,    0.00, 365),
  ('Staff — Free (Unlimited cycles)', NULL,  0.00, 365);

INSERT INTO staff (name, email, phone, password_hash, role, campus_id) VALUES
  ('Counter Admin',    'admin@hydrawash.in',    NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Admin',    1),
  ('Laundry Operator', 'operator@hydrawash.in', NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Operator', 1),
  ('Delivery Staff',   'delivery@hydrawash.in', NULL, '$2b$10$sxMSZBHRZRv043z/.LU1IeEHCXN2Fj4CofhcDCVa4zlzGTd.NNxA6', 'Delivery', 1),
  ('Admin',            'abc@example.com',       NULL, '$2b$10$.ea2o/gyJmQHBC25zesQ9uLIvcwj9MjqpyrAJ5rfT58nYFjXdmRa.', 'Admin',    1);
