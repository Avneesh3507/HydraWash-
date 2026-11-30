'use strict';

const fs = require('fs');

/**
 * Splits a SQL script into individual statements while respecting DELIMITER directives
 * and ignoring comment-only lines.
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

    if (trimmed === '' || trimmed.startsWith('--') || trimmed.startsWith('#')) {
      continue;
    }

    buffer += rawLine + '\n';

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

/**
 * Executes every statement in a .sql file against an active mysql2 connection.
 */
async function runSqlFile(
  connection,
  filePath,
  { skipUseDatabase = false, skipDropDatabase = false, onlyViews = false, ignoreUnsupportedRoutines = false } = {}
) {
  if (!fs.existsSync(filePath)) return 0;
  const sqlText = fs.readFileSync(filePath, 'utf8');
  const statements = splitSqlWithDelimiters(sqlText);
  let executed = 0;
  for (const stmt of statements) {
    if (skipDropDatabase && /^\s*DROP\s+DATABASE\b/i.test(stmt)) continue;
    if (skipUseDatabase && /^\s*USE\s+/i.test(stmt)) continue;
    if (onlyViews && !/^\s*CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\b/i.test(stmt)) continue;
    try {
      await connection.query(stmt);
      executed++;
    } catch (err) {
      const isRoutineStmt = /^\s*(?:DROP|CREATE)\s+(?:TRIGGER|PROCEDURE|FUNCTION)\b/i.test(stmt);
      if (ignoreUnsupportedRoutines && isRoutineStmt) {
        continue;
      }
      throw err;
    }
  }
  return executed;
}

module.exports = {
  splitSqlWithDelimiters,
  runSqlFile,
};
