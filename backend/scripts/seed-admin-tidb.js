/**
 * One-shot script: insert abc@example.com Admin staff row into TiDB Cloud.
 * Run with: node backend/scripts/seed-admin-tidb.js
 */
'use strict';

const mysql = require('mysql2/promise');

const DB_URL = process.env.DATABASE_URL ||
  'mysql://Ck8HKDXpuHUcFen.root:M3cwN4bqHY0d3Q3f@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/hydrawash_db';

/** Parse a mysql:// URL into a mysql2 connection config. */
function parseUrl(url) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port) || 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, '') || 'hydrawash_db',
    ssl: {
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
      servername: u.hostname,
    },
    connectTimeout: 20000,
  };
}

const ADMIN_SQL = `
  INSERT IGNORE INTO staff (staff_id, name, email, phone, password_hash, role, campus_id)
  VALUES (4, 'Admin', 'abc@example.com', NULL,
          '$2b$10$.ea2o/gyJmQHBC25zesQ9uLIvcwj9MjqpyrAJ5rfT58nYFjXdmRa.', 'Admin', 1)
`;

(async () => {
  const cfg = parseUrl(DB_URL);
  console.log(`Connecting to ${cfg.host}:${cfg.port} → ${cfg.database} …`);

  const conn = await mysql.createConnection(cfg);
  console.log('Connected.');

  const [result] = await conn.execute(ADMIN_SQL);
  if (result.affectedRows > 0) {
    console.log('✅  Inserted abc@example.com (staff_id=4) as Admin.');
  } else {
    console.log('ℹ️  Row already exists (INSERT IGNORE skipped) — checking current row…');
    const [rows] = await conn.query("SELECT staff_id, name, email, role FROM staff WHERE email='abc@example.com'");
    console.table(rows);
  }

  await conn.end();
  process.exit(0);
})().catch(err => {
  console.error('❌ Failed:', err.message);
  process.exit(1);
});
