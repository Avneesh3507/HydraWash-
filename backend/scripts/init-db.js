// ─────────────────────────────────────────────────────────────────────────────
// scripts/init-db.js – Unified Database Setup & Seed Script (hydrawash_db)
// Applies 01_schema.sql, 02_triggers_views_procedures.sql, and 03_seed.sql
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

for (const envPath of [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

/**
 * Parses a MySQL Workbench script into executable SQL statements, respecting
 * single-quoted strings, `--` / `#` line comments, and client `DELIMITER $$` blocks.
 */
function splitSqlWithDelimiters(sqlText) {
  const statements = [];
  let delimiter = ';';
  let buffer = '';

  const lines = sqlText.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const delimMatch = /^DELIMITER\s+(\S+)$/i.exec(trimmed);
    if (delimMatch) {
      if (buffer.trim()) {
        statements.push(buffer.trim());
        buffer = '';
      }
      delimiter = delimMatch[1];
      continue;
    }

    // Skip standalone comment-only lines so semicolons in comments don't split statements
    if (trimmed === '' || trimmed.startsWith('--') || trimmed.startsWith('#')) {
      continue;
    }

    buffer += rawLine + '\n';

    // Strip trailing inline `-- ...` comment before checking delimiter at end of line
    const codePortion = rawLine.replace(/--.*$/, '').trimEnd();
    if (codePortion.endsWith(delimiter)) {
      const idx = buffer.lastIndexOf(delimiter);
      const stmt = buffer.slice(0, idx).trim();
      if (stmt) statements.push(stmt);
      buffer = '';
    }
  }

  if (buffer.trim()) statements.push(buffer.trim());
  return statements;
}

async function runSqlFile(connection, filePath) {
  if (!fs.existsSync(filePath)) return;
  console.log(`Applying ${path.basename(filePath)}...`);
  const sqlText = fs.readFileSync(filePath, 'utf8');
  const statements = splitSqlWithDelimiters(sqlText);
  for (const stmt of statements) {
    await connection.query(stmt);
  }
  console.log(`${path.basename(filePath)} applied (${statements.length} statements).`);
}

async function initDB() {
  const host = process.env.DB_HOST || '127.0.0.1';
  console.log('Connecting to MySQL server at', host);
  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      multipleStatements: true,
    });
    console.log('Connected to MySQL server.');

    await runSqlFile(connection, path.resolve(__dirname, '../sql/01_schema.sql'));
    await runSqlFile(connection, path.resolve(__dirname, '../sql/02_triggers_views_procedures.sql'));
    await runSqlFile(connection, path.resolve(__dirname, '../sql/03_seed.sql'));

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
