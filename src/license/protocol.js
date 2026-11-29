'use strict';
// Giao thức cấp phép HAK v4 (tương thích HAK-CapPhep.html và LicenseProtocol.cs của HAK_BAOCAONGAY):
//   yêu cầu  : "HAK4." + base64url(JSON {product, machine, nonce, key})   (key = X25519 công khai của máy)
//   phản hồi : "HAKA4." + base64url(chữ ký Ed25519 trên "hak-unlock-v4\n" + yêu cầu)
//   file .haksetup : {format:"haksetup-ed25519-v4", body, signature}; chữ ký Ed25519 trên "hak-setup-v4\n" + body
//   body     : base64url(JSON {request, issuedAt, expiresAt, ephemeral, iv, ciphertext}); ciphertext = AES-256-GCM
//              (khóa = HKDF-SHA256(X25519 chung, muối = yêu cầu, info "hak-company-v4"), AAD = yêu cầu, thẻ 16 byte ở cuối)
// Chỉ dùng thư viện crypto có sẵn của Node/Electron; không đụng tới dữ liệu nghiệp vụ.
const crypto = require('crypto');

const FILE_FORMAT = 'haksetup-ed25519-v4';
const REQUEST_PREFIX = 'HAK4.';
const RESPONSE_PREFIX = 'HAKA4.';
const SETUP_DOMAIN = 'hak-setup-v4\n';
const UNLOCK_DOMAIN = 'hak-unlock-v4\n';
const COMPANY_INFO = 'hak-company-v4';
const PRODUCT_RE = /^com\.hakgroup\.[a-z0-9][a-z0-9.-]{0,63}$/; // đúng quy tắc của HAK-CapPhep.html
const MAX_SETUP_BYTES = 65536;

class LicenseError extends Error { constructor(code, message) { super(message); this.name = 'LicenseError'; this.code = code; } }
const fail = (code, message) => { throw new LicenseError(code, message); };

const encode = buf => Buffer.from(buf).toString('base64url');
function decode(text, length = 0) { // nghiêm ngặt như bản C#: đúng bảng ký tự, đúng độ dài, và mã hóa lại phải ra đúng chuỗi cũ
  if (typeof text !== 'string' || !text || !/^[A-Za-z0-9_-]+$/.test(text)) fail('format', 'Dữ liệu cấp phép HAK không hợp lệ.');
  const bytes = Buffer.from(text, 'base64url');
  if ((length && bytes.length !== length) || bytes.toString('base64url') !== text) fail('format', 'Dữ liệu cấp phép HAK không hợp lệ.');
  return bytes;
}
const utf8 = buf => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return fail('format', 'Dữ liệu cấp phép HAK không hợp lệ.'); } };
const parseJson = text => { try { const v = JSON.parse(text); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch (e) { /* báo lỗi bên dưới */ } return fail('format', 'Dữ liệu cấp phép HAK không hợp lệ.'); };

/** Tách và kiểm tra mã yêu cầu HAK4. */
function readRequest(wire) {
  if (typeof wire !== 'string' || wire.length > 1024 || !wire.startsWith(REQUEST_PREFIX)) fail('format', 'Mã yêu cầu HAK không hợp lệ.');
  const request = parseJson(utf8(decode(wire.slice(REQUEST_PREFIX.length))));
  if (typeof request.product !== 'string' || !PRODUCT_RE.test(request.product)) fail('product', 'Mã ứng dụng không thuộc HAK.');
  decode(request.machine, 16); decode(request.nonce, 16); decode(request.key, 32);
  return request;
}

/** Tạo yêu cầu mới (mỗi lần cài / cài lại một yêu cầu riêng): trả {wire, secret}. secret = khóa riêng X25519, chỉ giữ tới khi nạp xong file. */
function newSession(product, machine) {
  if (!PRODUCT_RE.test(String(product))) fail('product', 'Mã ứng dụng không thuộc HAK.');
  decode(machine, 16);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  const request = { product, machine, nonce: encode(crypto.randomBytes(16)), key: publicKey.export({ format: 'jwk' }).x };
  return { wire: REQUEST_PREFIX + encode(Buffer.from(JSON.stringify(request), 'utf8')), secret: privateKey.export({ format: 'jwk' }).d };
}

const ed25519Key = x => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' });
function verifySignature(issuerKey, message, signature) {
  const ok = crypto.verify(null, Buffer.from(message, 'utf8'), issuerKey, signature);
  if (!ok) fail('signature', 'Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.');
}

/** Kiểm tra mã phản hồi HAKA4 đối với yêu cầu hiện hành. */
function verifyResponseCode(response, issuerKey, wire) {
  const code = String(response || '').replace(/\s+/g, '');
  if (!code.startsWith(RESPONSE_PREFIX)) fail('format', 'Dán mã phản hồi HAKA4 do HAK cấp.');
  verifySignature(issuerKey, UNLOCK_DOMAIN + wire, decode(code.slice(RESPONSE_PREFIX.length), 64));
  return code;
}

function checkEnvelope(file, issuerKey) {
  const bytes = Buffer.isBuffer(file) ? file : Buffer.from(file || '');
  if (!bytes.length || bytes.length > MAX_SETUP_BYTES) fail('format', 'Chọn file .haksetup do HAK cấp cho bản này.');
  const envelope = parseJson(utf8(bytes));
  if (envelope.format !== FILE_FORMAT || typeof envelope.body !== 'string' || !envelope.body) fail('format', 'Chọn file .haksetup do HAK cấp cho bản này.');
  verifySignature(issuerKey, SETUP_DOMAIN + envelope.body, decode(envelope.signature, 64));
  const setup = parseJson(utf8(decode(envelope.body)));
  return { envelope, setup };
}
function checkTimes(setup, now) {
  const { issuedAt, expiresAt } = setup;
  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt)) fail('format', 'Dữ liệu cấp phép HAK không hợp lệ.');
  if (issuedAt > now || expiresAt <= now || expiresAt <= issuedAt) fail('expired', 'Giấy phép đã hết hạn hoặc chưa có hiệu lực.');
}
function checkRequest(wire, product, machine) {
  const request = readRequest(wire);
  if (request.product !== product || request.machine !== machine) fail('identity', 'Giấy phép thuộc ứng dụng hoặc thiết bị khác.');
  return request;
}

/**
 * Nạp file .haksetup khi kích hoạt: kiểm chữ ký, đúng yêu cầu của lần cài này, đúng ứng dụng + máy, còn hạn,
 * rồi giải mã phần cấu hình (xác thực GCM). Phần cấu hình công ty KHÔNG được áp dụng/ghi vào app này.
 * Trả {issuedAt, expiresAt}.
 */
function openSetup(file, { issuerKey, session, product, machine, now = Math.floor(Date.now() / 1000) }) {
  const { setup } = checkEnvelope(file, issuerKey);
  if (setup.request !== session.wire) fail('request', 'File phản hồi thuộc mã yêu cầu khác.');
  const request = checkRequest(session.wire, product, machine);
  checkTimes(setup, now);
  const company = decryptCompany(setup, session, request);
  return { issuedAt: setup.issuedAt, expiresAt: setup.expiresAt, company };
}

/** Giải mã phần cấu hình công ty (AES-256-GCM, khóa từ X25519 + HKDF) của một file .haksetup đã được ký. Trả đối tượng công ty đã chuẩn hóa. */
function decryptCompany(setup, session, request) {
  const privateKey = crypto.createPrivateKey({ key: { kty: 'OKP', crv: 'X25519', x: request.key, d: session.secret }, format: 'jwk' });
  if (crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x !== request.key) fail('request', 'Thông tin kích hoạt trên máy không hợp lệ.');
  const peer = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: encode(decode(setup.ephemeral, 32)) }, format: 'jwk' });
  const context = Buffer.from(session.wire, 'utf8');
  const shared = crypto.diffieHellman({ privateKey, publicKey: peer });
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, context, COMPANY_INFO, 32));
  try {
    const encrypted = decode(setup.ciphertext);
    if (encrypted.length < 16) fail('format', 'File phản hồi thiếu cấu hình mã hóa.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, decode(setup.iv, 12));
    decipher.setAAD(context); decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
    const plain = Buffer.concat([decipher.update(encrypted.subarray(0, encrypted.length - 16)), decipher.final()]);
    return normalizeCompany(parseJson(utf8(plain)));
  } catch (e) {
    if (e instanceof LicenseError) throw e;
    fail('signature', 'Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.');
  } finally { key.fill(0); shared.fill(0); }
}

/** Mã số thuế dạng so sánh: chữ số (và gạch nối phần chi nhánh) — bỏ khoảng trắng, dấu chấm; để trống nếu không có. */
const normalizeMst = v => {
  const x = String(v == null ? '' : v).normalize('NFKC').replace(/[\s.]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').toUpperCase();
  const m = /^(\d{10})-?(\d{3})$/.exec(x); // 13 số liền hoặc 10 số-3 số: cùng một dạng chuẩn "10 số-3 số" như công cụ cấp phép HAK
  return m ? m[1] + '-' + m[2] : x;
};
const COMPANY_FIELDS = ['TenCty', 'DiaChi', 'MST', 'SDT', 'DiaChiThuMua', 'MaHS', 'NhaMay'];
function normalizeCompany(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const f of COMPANY_FIELDS) out[f] = typeof o[f] === 'string' ? o[f].trim().slice(0, 300) : '';
  out.MST = normalizeMst(out.MST);
  return out;
}

/** Đọc lại thông tin công ty từ file .haksetup đã lưu (đã ký) + khóa bí mật của yêu cầu giữ ở máy này. Không cần nhập lại gì. */
function readCompany(setupText, { issuerKey, wire, secret, product, machine, now = Math.floor(Date.now() / 1000) }) {
  const { setup } = checkEnvelope(setupText, issuerKey);
  if (setup.request !== wire) fail('request', 'File phản hồi thuộc mã yêu cầu khác.');
  const request = checkRequest(wire, product, machine);
  checkTimes(setup, now);
  return decryptCompany(setup, { wire, secret }, request);
}

/**
 * Kiểm tra giấy phép đã lưu — chạy MỖI LẦN mở app, trước màn hình chính. Không cần khóa bí mật của máy.
 * record = {wire, unlock, setup (file .haksetup dạng văn bản), installId}. Trả {ok:true, expiresAt} hoặc ném LicenseError.
 */
function verifyRecord(record, { issuerKey, product, machine, installId, now = Math.floor(Date.now() / 1000) }) {
  if (!record || typeof record !== 'object' || typeof record.wire !== 'string' || typeof record.unlock !== 'string' || typeof record.setup !== 'string') fail('missing', 'Chưa có giấy phép hợp lệ.');
  if (installId && record.installId !== installId) fail('install', 'Giấy phép thuộc lần cài khác. Cần tạo yêu cầu mới cho lần cài này.');
  verifyResponseCode(record.unlock, issuerKey, record.wire);
  const { setup } = checkEnvelope(record.setup, issuerKey);
  if (setup.request !== record.wire) fail('request', 'File phản hồi thuộc mã yêu cầu khác.');
  checkRequest(record.wire, product, machine);
  checkTimes(setup, now);
  return { ok: true, issuedAt: setup.issuedAt, expiresAt: setup.expiresAt };
}

module.exports = { normalizeMst, normalizeCompany, COMPANY_FIELDS, readCompany, FILE_FORMAT, REQUEST_PREFIX, RESPONSE_PREFIX, PRODUCT_RE, LicenseError, encode, decode, readRequest, newSession, verifyResponseCode, openSetup, verifyRecord, ed25519Key };
