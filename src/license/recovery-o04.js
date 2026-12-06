'use strict';
// O04 Recovery QA (HAKR1 / HAKRA1) — phát triển & kiểm thử QA theo HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md.
// CHÚ Ý: HAKR1 production vẫn OFF trước khi hoàn tất review wire/trust/cutover và có phê duyệt của chủ sở hữu.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./protocol');

const HAKR1_PREFIX = 'HAKR1.';
const HAKRA1_PREFIX = 'HAKRA1.';
const RECOVERY_DOMAIN = 'hak-recovery-v1\n'; // domain tách biệt hoàn toàn khỏi HAK V4 (hak-unlock-v4 / hak-setup-v4)
const PURPOSE_RESET = 'RESET_ADMIN_PASSWORD';
const PENDING_TTL_SEC = 24 * 3600;   // 24 giờ
const RESPONSE_TTL_SEC = 15 * 60;    // 15 phút
const GRANT_TTL_SEC = 5 * 60;        // tối đa 5 phút
const CLOCK_SKEW_SEC = 60;           // sai số đồng hồ tối đa 60 giây
const MAX_PAYLOAD_BYTES = 16384;
const MAX_STATE_FILE_BYTES = 65536;  // tệp trạng thái (pending/journal/consumed) vượt mức này = hỏng/lạ: fail closed

class RecoveryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RecoveryError';
    this.code = code;
  }
}

function isHakr1Enabled({ packaged, env = process.env }) {
  // Production (packaged): luôn OFF cho đến khi chủ sở hữu phê duyệt cutover O04
  if (packaged) return false;
  return env.HAK_RECOVERY_O04_QA === '1';
}

function canonicalJson(obj) {
  const keys = Object.keys(obj).sort();
  const sorted = {};
  for (const k of keys) sorted[k] = obj[k];
  return JSON.stringify(sorted);
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

// Giải mã nghiêm ngặt: đúng bảng ký tự base64url, mã hóa lại phải ra đúng chuỗi cũ (không chấp nhận dạng đệm "=", "+", "/", ký tự lạ).
function strictBytes(text) {
  if (typeof text !== 'string' || !text || !/^[A-Za-z0-9_-]+$/.test(text)) throw new RecoveryError('INVALID_ENCODING', 'Encoding HAKRA1 không hợp lệ.');
  const bytes = Buffer.from(text, 'base64url');
  if (bytes.toString('base64url') !== text) throw new RecoveryError('INVALID_ENCODING', 'Encoding HAKRA1 không hợp lệ.');
  return bytes;
}
function strictObject(bytes, code) {
  try {
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch (_) { /* báo lỗi bên dưới */ }
  throw new RecoveryError(code, code === 'INVALID_BODY' ? 'Nội dung body HAKRA1 không hợp lệ.' : 'Encoding HAKRA1 không hợp lệ.');
}

/**
 * clock (tùy chọn) = hàm trả mốc giờ lớn nhất đã xác minh (giây). Có hàm này thì: mốc mất / hỏng (không phải số) → fail closed CLOCK_UNAVAILABLE;
 * giờ máy lùi dưới mốc → dùng mốc (lùi đồng hồ không kéo dài được hạn). accountExists (tùy chọn) = hàm kiểm tra tài khoản đích còn tồn tại.
 */
function createO04RecoveryService({ profileDir, productId = 'com.hakgroup.khodamkeo', packaged = false, env = process.env, clock = null, accountExists = null }) {
  const pendingFile = path.join(profileDir, 'hakr1-pending.json');
  const consumedFile = path.join(profileDir, 'hakr1-consumed.json');
  const journalFile = path.join(profileDir, 'hakr1-journal.json');

  function readJson(f) {
    try {
      if (fs.statSync(f).size > MAX_STATE_FILE_BYTES) return null; // quá giới hạn: coi như không đọc được (fail closed)
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (_) { return null; }
  }
  /** Đọc nghiêm ngặt: {state:'missing'} | {state:'ok', value} | {state:'corrupt'} — tệp có mà không đọc được KHÔNG được coi như chưa có. */
  function readState(f, valid) {
    let raw;
    try {
      if (fs.statSync(f).size > MAX_STATE_FILE_BYTES) return { state: 'corrupt' };
      raw = fs.readFileSync(f, 'utf8');
    } catch (e) { return e && e.code === 'ENOENT' ? { state: 'missing' } : { state: 'corrupt' }; }
    try { const v = JSON.parse(raw); return valid(v) ? { state: 'ok', value: v } : { state: 'corrupt' }; } catch (_) { return { state: 'corrupt' }; }
  }
  const validJournal = v => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.stage === 'string' && typeof v.requestId === 'string';
  const validConsumed = v => Array.isArray(v) && v.every(x => typeof x === 'string');
  const readJournal = () => readState(journalFile, validJournal);
  const readConsumed = () => { const r = readState(consumedFile, validConsumed); return r.state === 'missing' ? { state: 'ok', value: [] } : r; };
  function failClosed(consumed, journal) {
    if (consumed.state === 'corrupt') throw new RecoveryError('CONSUMED_CORRUPT', 'Sổ phản hồi khôi phục đã dùng bị hỏng; từ chối để không cho phát lại (giữ nguyên tệp làm bằng chứng).');
    if (journal.state === 'corrupt') throw new RecoveryError('JOURNAL_CORRUPT', 'Journal khôi phục bị hỏng: từ chối (fail closed); tạo yêu cầu khôi phục mới.');
  }
  function writeAtomic(f, obj) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, f);
    } catch (e) {
      try { fs.rmSync(tmp, { force: true }); } catch (_) { /* dọn tệp tạm: không được thì bỏ qua */ }
      throw new RecoveryError('JOURNAL_WRITE_FAILED', 'Không ghi được trạng thái khôi phục (' + (e && e.code || e && e.message || 'lỗi ghi') + '): không thay đổi gì.');
    }
  }
  function effectiveNow(now) {
    if (!clock) return now;
    let hw; try { hw = clock(); } catch (_) { hw = null; }
    if (typeof hw !== 'number' || !Number.isFinite(hw) || hw <= 0) throw new RecoveryError('CLOCK_UNAVAILABLE', 'Thiếu hoặc hỏng mốc đồng hồ đã xác minh: từ chối khôi phục (fail closed).');
    return Math.max(now, hw);
  }
  // tệp hỏng còn sót từ lần trước: giữ lại làm bằng chứng và bắt đầu yêu cầu mới (không cấp quyền gì)
  function quarantineCorrupt(f, valid) {
    if (fs.existsSync(f) && readState(f, valid).state === 'corrupt') { try { fs.renameSync(f, f + '.corrupt-' + Date.now()); } catch (_) { try { fs.rmSync(f, { force: true }); } catch (__) { /* giữ nguyên */ } } }
  }

  function createRequest({ scope, accountId, companyId = '', mst = '', machineId, installId, now = Math.floor(Date.now() / 1000) }) {
    if (!isHakr1Enabled({ packaged, env })) {
      throw new RecoveryError('O04_PRODUCTION_OFF', 'O04 Recovery HAKR1 đang tắt ở chế độ production (dùng quy trình V4 hiện hành).');
    }
    if (!['COMPANY_ADMIN', 'INSTALL_ADMIN'].includes(scope)) {
      throw new RecoveryError('INVALID_SCOPE', 'Phạm vi khôi phục phải là COMPANY_ADMIN hoặc INSTALL_ADMIN.');
    }
    if (!accountId || typeof accountId !== 'string') {
      throw new RecoveryError('INVALID_ACCOUNT', 'Thiếu accountId.');
    }
    if (scope === 'COMPANY_ADMIN' && !mst) {
      throw new RecoveryError('MISSING_MST', 'COMPANY_ADMIN bắt buộc có MST đầy đủ.');
    }
    now = effectiveNow(now);

    const reqObj = {
      v: 1,
      purpose: PURPOSE_RESET,
      product: productId,
      scope,
      accountId,
      companyId: scope === 'COMPANY_ADMIN' ? companyId : '',
      mst: scope === 'COMPANY_ADMIN' ? P.normalizeMst(mst) : '',
      machine: machineId,
      installId,
      requestId: crypto.randomUUID(),
      nonce: P.encode(crypto.randomBytes(16)),
      createdAt: now,
      expiresAt: now + PENDING_TTL_SEC,
    };
    const canon = canonicalJson(reqObj);
    const wire = HAKR1_PREFIX + P.encode(Buffer.from(canon, 'utf8'));
    if (wire.length > MAX_PAYLOAD_BYTES) throw new RecoveryError('PAYLOAD_TOO_LARGE', 'Yêu cầu HAKR1 vượt giới hạn kích thước.');
    const requestHash = sha256Hex(wire);

    // Một pending hiệu lực mỗi lần: request mới vô hiệu request cũ bền vững — kể cả quyền (grant) đã xác minh của request cũ
    quarantineCorrupt(journalFile, validJournal);
    quarantineCorrupt(consumedFile, validConsumed);
    const state = { ...reqObj, wire, requestHash };
    writeAtomic(pendingFile, state);
    try { fs.rmSync(journalFile, { force: true }); } catch (_) { /* không xóa được: consume vẫn đối chiếu pending hiện hành nên grant cũ không dùng được */ }
    return state;
  }

  function verifyResponse(responseWire, { issuerKey, scope, accountId, mst = '', companyId = '', machineId, installId, now = Math.floor(Date.now() / 1000) }) {
    if (!isHakr1Enabled({ packaged, env })) {
      throw new RecoveryError('O04_PRODUCTION_OFF', 'O04 Recovery HAKR1 đang tắt ở chế độ production.');
    }
    if (typeof responseWire !== 'string' || !responseWire.startsWith(HAKRA1_PREFIX) || responseWire.length > MAX_PAYLOAD_BYTES) {
      throw new RecoveryError('INVALID_FORMAT', 'Mã phản hồi HAKRA1 không hợp lệ (từ chối HAKA4 thường).');
    }
    now = effectiveNow(now);
    const pending = readJson(pendingFile);
    if (!pending) throw new RecoveryError('NO_PENDING', 'Chưa có yêu cầu khôi phục HAKR1 đang chờ.');
    if (now > pending.expiresAt + CLOCK_SKEW_SEC) throw new RecoveryError('PENDING_EXPIRED', 'Yêu cầu khôi phục đã hết hạn 24 giờ.');

    const envelope = strictObject(strictBytes(responseWire.slice(HAKRA1_PREFIX.length)), 'INVALID_ENCODING');
    if (typeof envelope.body !== 'string' || typeof envelope.signature !== 'string') {
      throw new RecoveryError('INVALID_FORMAT', 'Thiếu body hoặc chữ ký HAKRA1.');
    }
    strictBytes(envelope.body);
    const sigBuf = strictBytes(envelope.signature);
    if (sigBuf.length !== 64) throw new RecoveryError('INVALID_ENCODING', 'Chữ ký HAKRA1 phải đúng 64 byte.');
    let ok = false;
    try { ok = crypto.verify(null, Buffer.from(RECOVERY_DOMAIN + envelope.body, 'utf8'), issuerKey, sigBuf); } catch (_) { ok = false; }
    if (!ok) throw new RecoveryError('INVALID_SIGNATURE', 'Chữ ký HAKRA1 không hợp lệ.');

    const body = strictObject(strictBytes(envelope.body), 'INVALID_BODY');

    if (body.purpose !== PURPOSE_RESET) throw new RecoveryError('WRONG_PURPOSE', 'Sai mục đích khôi phục.');
    if (body.product !== productId || pending.product !== productId) throw new RecoveryError('WRONG_PRODUCT', 'Sai Product ID.');
    if (body.scope !== scope || body.scope !== pending.scope) throw new RecoveryError('WRONG_SCOPE', 'Sai phạm vi khôi phục (COMPANY_ADMIN / INSTALL_ADMIN).');
    if (body.accountId !== accountId || body.accountId !== pending.accountId) throw new RecoveryError('WRONG_ACCOUNT', 'Sai tài khoản khôi phục.');
    if (body.machine !== machineId || body.installId !== installId || pending.machine !== machineId || pending.installId !== installId) {
      throw new RecoveryError('WRONG_BINDING', 'Sai định danh máy hoặc lần cài.');
    }
    if (scope === 'COMPANY_ADMIN') {
      if (P.normalizeMst(body.mst) !== P.normalizeMst(mst) || P.normalizeMst(mst) !== pending.mst) throw new RecoveryError('WRONG_MST', 'Sai mã số thuế công ty.');
      // Company ID: yêu cầu đã chứa companyId và requestHash cam kết nó; kiểm tra thêm giá trị đang mở (nếu truyền) và giá trị phản hồi (nếu có)
      if ((companyId && companyId !== pending.companyId) || (body.companyId !== undefined && body.companyId !== pending.companyId)) {
        throw new RecoveryError('WRONG_COMPANY', 'Sai hồ sơ công ty (Company ID).');
      }
    }
    if (body.requestId !== pending.requestId || body.requestHash !== pending.requestHash) {
      throw new RecoveryError('REQUEST_MISMATCH', 'Phản hồi không khớp yêu cầu đang chờ.');
    }
    if (typeof body.responseId !== 'string' || !body.responseId) throw new RecoveryError('INVALID_BODY', 'Thiếu responseId.');
    if (!Number.isSafeInteger(body.issuedAt) || !Number.isSafeInteger(body.expiresAt) ||
      body.issuedAt > now + CLOCK_SKEW_SEC || body.expiresAt <= now - CLOCK_SKEW_SEC ||
      body.expiresAt - body.issuedAt > RESPONSE_TTL_SEC + CLOCK_SKEW_SEC) {
      throw new RecoveryError('RESPONSE_EXPIRED', 'Phản hồi HAKRA1 đã hết hạn hoặc thời gian không hợp lệ.');
    }
    if (typeof accountExists === 'function' && !accountExists(accountId, scope)) {
      throw new RecoveryError('ACCOUNT_NOT_FOUND', 'Tài khoản đích không còn tồn tại.');
    }

    const consumed = readConsumed(), journal = readJournal();
    failClosed(consumed, journal);
    if (consumed.value.includes(body.responseId) || consumed.value.includes(body.requestId)) {
      throw new RecoveryError('REPLAY_REJECTED', 'Mã khôi phục này đã được sử dụng (chặn phát lại).');
    }

    const grantExpiresAt = Math.min(body.expiresAt, now + GRANT_TTL_SEC);
    writeAtomic(journalFile, {
      stage: 'VERIFIED',
      requestId: pending.requestId,
      responseId: body.responseId,
      scope,
      accountId,
      grantExpiresAt,
      at: now,
    });
    return { ok: true, grantExpiresAt, responseId: body.responseId, requestId: pending.requestId };
  }

  /** Hủy khôi phục: bỏ yêu cầu đang chờ và quyền (grant) đã xác minh; không cấp quyền gì, không đổi credential. */
  function cancel() {
    try { fs.rmSync(journalFile, { force: true }); } catch (_) { /* grant vẫn bị chặn vì không còn pending */ }
    fs.rmSync(pendingFile, { force: true });
    return { ok: true };
  }

  function consumeAndCommit(applyFn, now = Math.floor(Date.now() / 1000)) {
    const jr = readJournal(), cr = readConsumed();
    failClosed(cr, jr);
    const j = jr.state === 'ok' ? jr.value : null;
    if (!j || j.stage !== 'VERIFIED') throw new RecoveryError('NO_GRANT', 'Chưa xác minh phản hồi HAKRA1.');
    // journal sai kiểu (grant không phải số nguyên, thiếu phạm vi/tài khoản/phản hồi) không bao giờ là quyền hợp lệ
    if (!Number.isSafeInteger(j.grantExpiresAt) || !Number.isSafeInteger(j.at) || !['COMPANY_ADMIN', 'INSTALL_ADMIN'].includes(j.scope) || typeof j.accountId !== 'string' || !j.accountId || typeof j.responseId !== 'string' || !j.responseId) throw new RecoveryError('NO_GRANT', 'Journal khôi phục không hợp lệ.');
    now = effectiveNow(now);
    if (now < j.at - CLOCK_SKEW_SEC) throw new RecoveryError('CLOCK_ROLLBACK', 'Đồng hồ máy bị lùi so với lúc xác minh: từ chối (fail closed).');
    if (now > j.grantExpiresAt + CLOCK_SKEW_SEC) throw new RecoveryError('GRANT_EXPIRED', 'Quyền đặt lại mật khẩu đã hết hạn (tối đa 5 phút).');
    // kiểm tra lại tại thời điểm commit: yêu cầu đang chờ vẫn là yêu cầu đã xác minh (không bị thay / hủy), tài khoản đích còn
    const pending = readJson(pendingFile);
    if (!pending || pending.requestId !== j.requestId || pending.scope !== j.scope || pending.accountId !== j.accountId) {
      throw new RecoveryError('NO_GRANT', 'Yêu cầu khôi phục đã bị thay thế hoặc hủy.');
    }
    if (typeof accountExists === 'function' && !accountExists(j.accountId, j.scope)) throw new RecoveryError('ACCOUNT_NOT_FOUND', 'Tài khoản đích không còn tồn tại.');

    // Tiêu thụ TRƯỚC khi đổi credential (không replay dù crash ở bất kỳ điểm nào sau đó); lỗi ghi → chưa đổi gì, trả lại trạng thái cũ
    const before = cr.value, hadConsumed = fs.existsSync(consumedFile);
    const restore = () => {
      try {
        if (hadConsumed) writeAtomic(consumedFile, before); else fs.rmSync(consumedFile, { force: true });
        writeAtomic(journalFile, j);
      } catch (_) { /* không khôi phục được: giữ trạng thái đã tiêu thụ (fail closed) */ }
    };
    try {
      writeAtomic(journalFile, { ...j, stage: 'COMMITTING' });
      writeAtomic(consumedFile, [...before, j.responseId, j.requestId].slice(-200));
    } catch (e) { restore(); throw e; }
    try {
      applyFn({ scope: j.scope, accountId: j.accountId });
    } catch (e) { restore(); throw e; } // chưa đổi credential: trả lại quyền để thử lại trong hạn grant
    // sau commit: roll-forward, dọn dẹp tốt nhất có thể (lỗi dọn không làm mất kết quả đã commit)
    try { fs.rmSync(pendingFile, { force: true }); } catch (_) { /* pending còn sót đã bị consumed chặn */ }
    try { writeAtomic(journalFile, { ...j, stage: 'COMMITTED', committedAt: now }); fs.rmSync(journalFile, { force: true }); } catch (_) { /* consumed đã ghi */ }
    return { ok: true, scope: j.scope, accountId: j.accountId };
  }

  return { createRequest, verifyResponse, consumeAndCommit, cancel, isEnabled: () => isHakr1Enabled({ packaged, env }) };
}

module.exports = {
  HAKR1_PREFIX,
  HAKRA1_PREFIX,
  RECOVERY_DOMAIN,
  PURPOSE_RESET,
  RecoveryError,
  isHakr1Enabled,
  createO04RecoveryService,
};
