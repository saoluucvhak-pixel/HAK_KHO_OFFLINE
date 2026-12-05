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

function createO04RecoveryService({ profileDir, productId = 'com.hakgroup.khodamkeo', packaged = false, env = process.env }) {
  const pendingFile = path.join(profileDir, 'hakr1-pending.json');
  const consumedFile = path.join(profileDir, 'hakr1-consumed.json');
  const journalFile = path.join(profileDir, 'hakr1-journal.json');

  function readJson(f) {
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; }
  }
  function writeAtomic(f, obj) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, f);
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
    const requestHash = sha256Hex(wire);

    // Một pending hiệu lực mỗi scope/account: request mới vô hiệu request cũ bền vững
    const state = { ...reqObj, wire, requestHash };
    writeAtomic(pendingFile, state);
    return state;
  }

  function verifyResponse(responseWire, { issuerKey, scope, accountId, mst = '', machineId, installId, now = Math.floor(Date.now() / 1000) }) {
    if (!isHakr1Enabled({ packaged, env })) {
      throw new RecoveryError('O04_PRODUCTION_OFF', 'O04 Recovery HAKR1 đang tắt ở chế độ production.');
    }
    if (typeof responseWire !== 'string' || !responseWire.startsWith(HAKRA1_PREFIX) || responseWire.length > MAX_PAYLOAD_BYTES) {
      throw new RecoveryError('INVALID_FORMAT', 'Mã phản hồi HAKRA1 không hợp lệ (từ chối HAKA4 thường).');
    }
    const pending = readJson(pendingFile);
    if (!pending) throw new RecoveryError('NO_PENDING', 'Chưa có yêu cầu khôi phục HAKR1 đang chờ.');
    if (now > pending.expiresAt + CLOCK_SKEW_SEC) throw new RecoveryError('PENDING_EXPIRED', 'Yêu cầu khôi phục đã hết hạn 24 giờ.');

    let envelope;
    try {
      envelope = JSON.parse(Buffer.from(responseWire.slice(HAKRA1_PREFIX.length), 'base64url').toString('utf8'));
    } catch (_) {
      throw new RecoveryError('INVALID_ENCODING', 'Encoding HAKRA1 không hợp lệ.');
    }
    if (!envelope || typeof envelope.body !== 'string' || typeof envelope.signature !== 'string') {
      throw new RecoveryError('INVALID_FORMAT', 'Thiếu body hoặc chữ ký HAKRA1.');
    }
    const sigBuf = P.decode(envelope.signature, 64);
    const ok = crypto.verify(null, Buffer.from(RECOVERY_DOMAIN + envelope.body, 'utf8'), issuerKey, sigBuf);
    if (!ok) throw new RecoveryError('INVALID_SIGNATURE', 'Chữ ký HAKRA1 không hợp lệ.');

    let body;
    try {
      body = JSON.parse(Buffer.from(envelope.body, 'base64url').toString('utf8'));
    } catch (_) {
      throw new RecoveryError('INVALID_BODY', 'Nội dung body HAKRA1 không hợp lệ.');
    }

    if (body.purpose !== PURPOSE_RESET) throw new RecoveryError('WRONG_PURPOSE', 'Sai mục đích khôi phục.');
    if (body.product !== productId) throw new RecoveryError('WRONG_PRODUCT', 'Sai Product ID.');
    if (body.scope !== scope || body.scope !== pending.scope) throw new RecoveryError('WRONG_SCOPE', 'Sai phạm vi khôi phục (COMPANY_ADMIN / INSTALL_ADMIN).');
    if (body.accountId !== accountId || body.accountId !== pending.accountId) throw new RecoveryError('WRONG_ACCOUNT', 'Sai tài khoản khôi phục.');
    if (body.machine !== machineId || body.installId !== installId) throw new RecoveryError('WRONG_BINDING', 'Sai định danh máy hoặc lần cài.');
    if (scope === 'COMPANY_ADMIN' && P.normalizeMst(body.mst) !== P.normalizeMst(mst)) {
      throw new RecoveryError('WRONG_MST', 'Sai mã số thuế công ty.');
    }
    if (body.requestId !== pending.requestId || body.requestHash !== pending.requestHash) {
      throw new RecoveryError('REQUEST_MISMATCH', 'Phản hồi không khớp yêu cầu đang chờ.');
    }
    if (!Number.isSafeInteger(body.issuedAt) || !Number.isSafeInteger(body.expiresAt) ||
      body.issuedAt > now + CLOCK_SKEW_SEC || body.expiresAt <= now - CLOCK_SKEW_SEC ||
      body.expiresAt - body.issuedAt > RESPONSE_TTL_SEC + CLOCK_SKEW_SEC) {
      throw new RecoveryError('RESPONSE_EXPIRED', 'Phản hồi HAKRA1 đã hết hạn hoặc thời gian không hợp lệ.');
    }

    const consumed = readJson(consumedFile) || [];
    if (consumed.includes(body.responseId) || consumed.includes(body.requestId)) {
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

  function consumeAndCommit(applyFn, now = Math.floor(Date.now() / 1000)) {
    const j = readJson(journalFile);
    if (!j || j.stage !== 'VERIFIED') throw new RecoveryError('NO_GRANT', 'Chưa xác minh phản hồi HAKRA1.');
    if (now > j.grantExpiresAt + CLOCK_SKEW_SEC) throw new RecoveryError('GRANT_EXPIRED', 'Quyền đặt lại mật khẩu đã hết hạn (tối đa 5 phút).');

    writeAtomic(journalFile, { ...j, stage: 'COMMITTING' });
    applyFn({ scope: j.scope, accountId: j.accountId });

    const consumed = readJson(consumedFile) || [];
    consumed.push(j.responseId, j.requestId);
    writeAtomic(consumedFile, consumed.slice(-200));
    try { fs.rmSync(pendingFile, { force: true }); } catch (_) {}
    writeAtomic(journalFile, { ...j, stage: 'COMMITTED', committedAt: now });
    try { fs.rmSync(journalFile, { force: true }); } catch (_) {}
    return { ok: true, scope: j.scope, accountId: j.accountId };
  }

  return { createRequest, verifyResponse, consumeAndCommit, isEnabled: () => isHakr1Enabled({ packaged, env }) };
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
