const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const { runSqlFile } = require('../utils/sqlRunner');

// Load backend/.env first, then repository root .env (without overriding existing env vars)
for (const envPath of [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const rawDbName = process.env.DB_NAME || 'hydrawash_db';
const DB_NAME = /^[a-zA-Z0-9_]+$/.test(rawDbName) ? rawDbName : 'hydrawash_db';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  multipleStatements: false,   // blocks stacked-query SQL injection
  dateStrings: true,           // DATE/DATETIME come back as plain strings
  decimalNumbers: true         // DECIMAL comes back as numbers, not strings
});

const HINTS = {
  ECONNREFUSED: 'MySQL is not running or host/port in .env is wrong. Start the MySQL service and check DB_HOST / DB_PORT.',
  ER_ACCESS_DENIED_ERROR: 'Wrong DB_USER / DB_PASSWORD. Test the same login in MySQL Workbench. Did you run 00_create_user.sql?',
  ER_BAD_DB_ERROR: 'Database could not be selected. Check DB_NAME and MySQL permissions.',
  ENOTFOUND: 'DB_HOST could not be resolved. Use 127.0.0.1 for a local MySQL.'
};

let syncPromise = null;
let synced = false;

/**
 * Non-destructively ensures `hydrawash_db` schema, triggers, views, and
 * authentic reference catalogues exist and stay up to date without wiping real user data.
 */
async function ensureDatabaseSynced() {
  if (synced) return true;
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      connectTimeout: 4000,
      multipleStatements: true,
    });

    try {
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await conn.query(`USE \`${DB_NAME}\``);

      // 1. Create missing tables & views safely (skip DROP DATABASE)
      const [tables] = await conn.query("SHOW TABLES LIKE 'customer'");
      if (tables.length === 0) {
        await runSqlFile(conn, path.resolve(__dirname, '../../sql/schema.sql'), {
          skipUseDatabase: true,
          skipDropDatabase: true,
        });
      }

      // 2. Ensure `room_number` column exists on `customer` even on older schemas
      const [roomCol] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'customer' AND COLUMN_NAME = 'room_number'`,
        [DB_NAME]
      );
      if (!roomCol[0]?.cnt) {
        await conn.query('ALTER TABLE customer ADD COLUMN room_number VARCHAR(30) NULL AFTER roll_number');
      }

      // 3. Ensure triggers, procedures & updated Workbench views (including room_number) are installed
      const [trg] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TRIGGERS
          WHERE TRIGGER_SCHEMA = ? AND TRIGGER_NAME = 'trg_oi_ai'`,
        [DB_NAME]
      );
      const [viewCol] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'v_order_summary' AND COLUMN_NAME = 'room_number'`,
        [DB_NAME]
      );
      const [itemView] = await conn.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.VIEWS
          WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'v_order_item_details'`,
        [DB_NAME]
      );
      if (!trg[0]?.cnt || !viewCol[0]?.cnt || !itemView[0]?.cnt) {
        await runSqlFile(conn, path.resolve(__dirname, '../../sql/02_triggers_views_procedures.sql'), {
          skipUseDatabase: true,
        });
      }

      // 4. Non-destructively ensure authentic reference catalogues exist (INSERT IGNORE only)
      const [campusRows] = await conn.query('SELECT COUNT(*) AS cnt FROM campus');
      const [planRows] = await conn.query(
        "SELECT COUNT(*) AS cnt FROM subscription_plan WHERE plan_name IN ('Student — 30 cycles per year', 'Staff — Free (Unlimited cycles)')"
      );
      const [staffRows] = await conn.query('SELECT COUNT(*) AS cnt FROM staff');
      if (!campusRows[0]?.cnt || Number(planRows[0]?.cnt) < 2 || !staffRows[0]?.cnt) {
        await runSqlFile(conn, path.resolve(__dirname, '../../sql/seed.sql'), {
          skipUseDatabase: true,
        });
      }

      synced = true;
      return true;
    } finally {
      await conn.end().catch(() => {});
      syncPromise = null;
    }
  })();

  return syncPromise;
}

async function verifyConnection() {
  try {
    await ensureDatabaseSynced();
    const conn = await pool.getConnection();
    const [[row]] = await conn.query('SELECT DATABASE() AS db, VERSION() AS version');
    conn.release();
    console.log(`MySQL connected -> database "${row.db}" (v${row.version})`);
  } catch (err) {
    console.error('MySQL connection failed:', err.code || '', err.message);
    console.error('Hint:', HINTS[err.code] || 'Check your .env values against MySQL Workbench.');
    process.exit(1);
  }
}

module.exports = pool;
module.exports.verifyConnection = verifyConnection;
module.exports.ensureDatabaseSynced = ensureDatabaseSynced;
