'use strict';
// Preflight chỉ đọc trước khi mở Store/migrator: xác minh file tồn tại, SQLite integrity, schemaVersion <= 2,
// databaseId và MST binding. Không bao giờ tự tạo DB trắng khi thiếu ổ/hỏng hoặc tự gán MST cho DB chưa rõ nguồn gốc.
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const P = require('./license/protocol');

const MAX_SCHEMA = 2;

async function preflightDatabase({ dataDir, fileName = 'kho.sqlite', expectedDatabaseId = null, expectedMst = null, isNewSetup = false }) {
  const dbPath = path.join(dataDir, fileName);

  // Kiểm tra thư mục dữ liệu có truy cập được không (tránh trường hợp rút ổ đĩa ngoài)
  if (!fs.existsSync(dataDir)) {
    if (!isNewSetup && (expectedDatabaseId || expectedMst)) {
      return { ok: false, code: 'MISSING_DATA_DIR', message: `Không tìm thấy thư mục dữ liệu (${dataDir}). Kiểm tra lại ổ đĩa ngoài hoặc thư mục đã chọn; không tự tạo kho trắng.` };
    }
    return { ok: true, exists: false, dbPath };
  }

  if (!fs.existsSync(dbPath)) {
    if (!isNewSetup && expectedDatabaseId) {
      return { ok: false, code: 'MISSING_DB_FILE', message: `Không thấy tệp dữ liệu ${fileName} tại ${dataDir}. Hãy kiểm tra bản sao lưu thay vì tạo mới.` };
    }
    return { ok: true, exists: false, dbPath };
  }

  let SQL;
  let db = null;
  try {
    const wasm = require.resolve('sql.js/dist/sql-wasm.wasm');
    SQL = await initSqlJs({ wasmBinary: fs.readFileSync(wasm) });
    const buf = fs.readFileSync(dbPath);
    if (!buf.length) return { ok: false, code: 'DB_CORRUPT', message: 'Tệp cơ sở dữ liệu trống (0 byte).' };
    db = new SQL.Database(buf);

    const ic = db.exec('PRAGMA integrity_check');
    const icOk = ic[0] && ic[0].values.length === 1 && ic[0].values[0][0] === 'ok';
    if (!icOk) {
      return { ok: false, code: 'DB_CORRUPT', message: 'Cơ sở dữ liệu không đạt integrity_check.' };
    }

    let schemaVersion = 0;
    try {
      schemaVersion = db.exec('PRAGMA user_version')[0].values[0][0] || 0;
    } catch (_) { schemaVersion = 0; }
    // Store ghi phiên bản schema ở meta('schema_version') (không dùng PRAGMA user_version): lấy mức cao hơn của hai nguồn
    try {
      const st = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'");
      try { if (st.step()) schemaVersion = Math.max(schemaVersion, Number(st.get()[0]) || 0); } finally { st.free(); }
    } catch (_) { /* chưa có bảng meta */ }
    if (schemaVersion > MAX_SCHEMA) {
      return { ok: false, code: 'UNSUPPORTED_SCHEMA', message: `Cơ sở dữ liệu dùng schema v${schemaVersion}, cao hơn phiên bản ứng dụng hỗ trợ (v${MAX_SCHEMA}).` };
    }

    const readMeta = k => {
      try {
        const st = db.prepare('SELECT value FROM meta WHERE key = ?');
        try { st.bind([k]); return st.step() ? st.get()[0] : null; } finally { st.free(); }
      } catch (_) { return null; }
    };

    const actualDbId = readMeta('databaseId');
    let binding = null;
    try { binding = JSON.parse(readMeta('giayPhepCongTy') || 'null'); } catch (_) { binding = null; }
    const actualMst = binding && binding.mst ? P.normalizeMst(binding.mst) : null;

    if (expectedMst && actualMst && P.normalizeMst(expectedMst) !== actualMst) {
      return {
        ok: false,
        code: 'MST_MISMATCH',
        actualMst,
        expectedMst: P.normalizeMst(expectedMst),
        message: `Cơ sở dữ liệu thuộc công ty có MST ${actualMst}, không khớp với hồ sơ công ty hiện tại (${P.normalizeMst(expectedMst)}).`,
      };
    }

    if (expectedDatabaseId && actualDbId && expectedDatabaseId !== actualDbId) {
      return {
        ok: false,
        code: 'DATABASE_ID_MISMATCH',
        actualDbId,
        expectedDatabaseId,
        actualMst,
        message: 'Cơ sở dữ liệu cùng MST nhưng khác Database ID. Cần quản trị viên xác nhận trước khi thay thế.',
      };
    }

    return {
      ok: true,
      exists: true,
      dbPath,
      schemaVersion,
      databaseId: actualDbId || null,
      binding,
      actualMst,
    };
  } catch (e) {
    return { ok: false, code: 'DB_CORRUPT', message: 'Không mở được cơ sở dữ liệu khi kiểm tra preflight: ' + e.message };
  } finally {
    try { db && db.close(); } catch (_) {}
  }
}

module.exports = { preflightDatabase, MAX_SCHEMA };
