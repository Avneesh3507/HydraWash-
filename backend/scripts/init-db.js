// ─────────────────────────────────────────────────────────────────────────────
// scripts/init-db.js – Unified Database Setup & Seed Script (hydrawash_db)
// Applies 01_schema.sql, 02_triggers_views_procedures.sql, and 03_seed.sql
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const { splitSqlWithDelimiters, runSqlFile } = require('../src/utils/sqlRunner');

for (const envPath of [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const { resolveDbSettings } = require('../src/config/db');

async function applyScript(connection, filePath, opts = {}) {
  if (!fs.existsSync(filePath)) return;
  console.log(`Applying ${path.basename(filePath)}...`);
  const count = await runSqlFile(connection, filePath, opts);
  console.log(`${path.basename(filePath)} applied (${count} statements).`);
}

async function initDB() {
  const cfg = resolveDbSettings();
  console.log('Connecting to MySQL server at', cfg.host);
  let connection;
  try {
    connection = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      ssl: cfg.ssl,
      charset: 'utf8mb4',
      multipleStatements: true,
    });
    console.log('Connected to MySQL server.');

    await applyScript(connection, path.resolve(__dirname, '../sql/01_schema.sql'));
    await applyScript(connection, path.resolve(__dirname, '../sql/02_triggers_views_procedures.sql'), {
      ignoreUnsupportedRoutines: true,
    });
    await applyScript(connection, path.resolve(__dirname, '../sql/03_seed.sql'));

    console.log('Database initialization complete (hydrawash_db).');
  } catch (err) {
    console.warn('MySQL server connection or query failed:', err.message);
    console.warn('Note: Start MySQL or import backend/sql/schema.sql directly in MySQL Workbench.');
  } finally {
    if (connection) await connection.end();
  }
}

if (require.main === module) {
  initDB();
}

module.exports = initDB;
module.exports.splitSqlWithDelimiters = splitSqlWithDelimiters;
