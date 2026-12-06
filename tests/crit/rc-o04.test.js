'use strict';
// RC-01..RC-30 (+ RC-35..RC-39): giao thức khôi phục O04 QA (HAKR1 / HAKRA1) trong src/license/recovery-o04.js bằng khóa thử.
// HAKR1/HAKRA1 production vẫn OFF (isHakr1Enabled({packaged:true}) === false). KHÔNG gắn thẻ cho RC-51..54, RC-56 (ngoại lệ KHO-D09).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');
const K = require('../../src/license/issuer-key');
const { openAccount } = require('../../src/account');
const { makeIssuer, issue } = require('../helpers/hak-issuer');
const { createO04RecoveryService, HAKRA1_PREFIX, HAKR1_PREFIX, RECOVERY_DOMAIN, isHakr1Enabled } = require('../../src/license/recovery-o04');

const NOW = 1796500000;
const ISS = crypto.generateKeyPairSync('ed25519');
const OTHER = crypto.generateKeyPairSync('ed25519');
const BASE = { scope: 'COMPANY_ADMIN', accountId: 'admin1', companyId: 'c1', mst: '0101111111', machineId: 'm1', installId: 'i1' };
const QA_ENV = { HAK_RECOVERY_O04_QA: '1' };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc-o04-'));
const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const rec = c => e => e && e.name === 'RecoveryError' && e.code === c;

function lab(extra = {}) {
  const dir = tmp();
  const mk = (o = {}) => createO04RecoveryService({ profileDir: dir, packaged: false, env: QA_ENV, ...extra, ...o });
  const svc = mk();
  const file = n => path.join(dir, 'hakr1-' + n + '.json');
  const req = (o = {}, s = svc) => s.createRequest({ ...BASE, now: NOW, ...o });
  const body = (r, o = {}) => ({
    purpose: 'RESET_ADMIN_PASSWORD', product: 'com.hakgroup.khodamkeo', scope: r.scope, accountId: r.accountId, mst: r.mst,
    machine: r.machine, installId: r.installId, requestId: r.requestId, requestHash: r.requestHash,
    responseId: 'resp-' + crypto.randomUUID(), issuedAt: NOW, expiresAt: NOW + 600, ...o,
  });
  const sign = (b, { key = ISS.privateKey, domain = RECOVERY_DOMAIN, bodyText } = {}) => {
    const bodyB64 = bodyText !== undefined ? bodyText : P.encode(Buffer.from(JSON.stringify(b), 'utf8'));
    const signature = P.encode(crypto.sign(null, Buffer.from(domain + bodyB64, 'utf8'), key));
    return HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: bodyB64, signature }), 'utf8'));
  };
  const verify = (wire, o = {}, s = svc) => s.verifyResponse(wire, { issuerKey: ISS.publicKey, scope: BASE.scope, accountId: BASE.accountId, mst: BASE.mst, machineId: BASE.machineId, installId: BASE.installId, now: NOW, ...o });
  return { dir, mk, svc, file, req, body, sign, verify };
}
/** Đặt yêu cầu + phản hồi hợp lệ; trả {L, r, wire}. */
function ready(over = {}, extra = {}) {
  const L = lab(extra), r = L.req(over.req), wire = L.sign(L.body(r, over.body));
  return { L, r, wire };
}
function withFault(match, code, fn) { // giả lập lỗi ghi (hết dung lượng / I-O) lên các tệp tạm khớp `match`
  const real = fs.writeFileSync;
  fs.writeFileSync = function (f, ...a) { if (typeof f === 'string' && match.test(f)) { const e = new Error(code + ': giả lập'); e.code = code; throw e; } return real.call(fs, f, ...a); };
  try { return fn(); } finally { fs.writeFileSync = real; }
}

crit('RC-01', 'Request hợp lệ: HAKR1 đúng wire (canonical JSON, base64url chuẩn, requestHash = SHA-256 của wire, TTL 24 giờ) và parse độc lập thành công', () => {
  const L = lab();
  for (const [scope, extra] of [['COMPANY_ADMIN', {}], ['INSTALL_ADMIN', { mst: '' }]]) {
    const r = L.req({ scope, accountId: scope === 'COMPANY_ADMIN' ? 'admin1' : 'install-admin', ...extra });
    assert.ok(r.wire.startsWith(HAKR1_PREFIX) && r.wire.startsWith('HAKR1.'));
    const raw = r.wire.slice(HAKR1_PREFIX.length);
    // bộ phân tích độc lập (không dùng mã của sản phẩm): base64url chuẩn → UTF-8 → JSON phẳng, khóa sắp xếp
    assert.match(raw, /^[A-Za-z0-9_-]+$/); const bytes = Buffer.from(raw, 'base64url'); assert.equal(bytes.toString('base64url'), raw);
    const obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    assert.deepEqual(Object.keys(obj), Object.keys(obj).slice().sort(), 'canonical: khóa sắp xếp tăng dần');
    assert.equal(JSON.stringify(obj), bytes.toString('utf8'));
    assert.equal(obj.v, 1); assert.equal(obj.purpose, 'RESET_ADMIN_PASSWORD'); assert.equal(obj.product, 'com.hakgroup.khodamkeo'); assert.equal(obj.scope, scope);
    assert.match(obj.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(P.decode(obj.nonce, 16).length, 16);
    assert.equal(obj.createdAt, NOW); assert.equal(obj.expiresAt, NOW + 24 * 3600);
    assert.equal(obj.machine, 'm1'); assert.equal(obj.installId, 'i1');
    if (scope === 'COMPANY_ADMIN') { assert.equal(obj.mst, '0101111111'); assert.equal(obj.companyId, 'c1'); } else { assert.equal(obj.mst, ''); assert.equal(obj.companyId, ''); }
    assert.equal(r.requestHash, sha256(r.wire));
    const saved = JSON.parse(fs.readFileSync(L.file('pending'), 'utf8')); assert.equal(saved.wire, r.wire); assert.equal(saved.requestHash, r.requestHash);
    if (process.platform !== 'win32') assert.equal(fs.statSync(L.file('pending')).mode & 0o777, 0o600, 'tệp pending chỉ chủ sở hữu đọc/ghi');
    assert.equal(P.normalizeMst(obj.mst), obj.mst);
    // phía kiểm tra chấp nhận chính request này (requestHash khớp)
    assert.equal(L.verify(L.sign(L.body(r)), { scope, accountId: obj.accountId, mst: obj.mst }).ok, true);
  }
  // wire không hợp lệ về đầu vào bị từ chối ngay khi tạo
  assert.throws(() => L.req({ scope: 'GLOBAL_ADMIN' }), rec('INVALID_SCOPE'));
  assert.throws(() => L.req({ accountId: '' }), rec('INVALID_ACCOUNT'));
  assert.throws(() => L.req({ mst: '' }), rec('MISSING_MST'));
  assert.throws(() => createO04RecoveryService({ profileDir: tmp(), packaged: true, env: QA_ENV }).createRequest({ ...BASE, now: NOW }), rec('O04_PRODUCTION_OFF'));
  assert.equal(isHakr1Enabled({ packaged: true, env: QA_ENV }), false, 'HAKR1 production OFF');
});

crit('RC-02', 'Response hợp lệ: chữ ký đúng khóa ghim, đúng mục đích/phạm vi/ràng buộc → xác minh thành công, grant ≤ 5 phút và không vượt hạn phản hồi', () => {
  const { L, r, wire } = ready();
  const v = L.verify(wire);
  assert.deepEqual([v.ok, v.requestId, v.grantExpiresAt], [true, r.requestId, NOW + 300]);
  assert.equal(JSON.parse(fs.readFileSync(L.file('journal'), 'utf8')).stage, 'VERIFIED');
  const short = ready({ body: { expiresAt: NOW + 120 } });
  assert.equal(short.L.verify(short.wire).grantExpiresAt, NOW + 120, 'grant không vượt hạn của phản hồi');
  const inst = ready({ req: { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' } });
  assert.equal(inst.L.verify(inst.wire, { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' }).ok, true);
  let applied = 0; L.svc.consumeAndCommit(a => { applied++; assert.deepEqual(a, { scope: 'COMPANY_ADMIN', accountId: 'admin1' }); }, NOW + 5);
  assert.equal(applied, 1);
});

crit('RC-03', 'Sai chữ ký: chữ ký bị sửa hoặc nội dung body bị sửa sau khi ký → từ chối, không cấp grant', () => {
  const { L, r } = ready();
  const b = L.body(r);
  const wire = L.sign(b);
  const env = JSON.parse(Buffer.from(wire.slice(7), 'base64url').toString('utf8'));
  const sig = Buffer.from(env.signature, 'base64url'); sig[10] ^= 0x01;
  const badSig = HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: env.body, signature: P.encode(sig) })));
  assert.throws(() => L.verify(badSig), rec('INVALID_SIGNATURE'));
  const b2 = { ...b, accountId: 'admin1', responseId: 'khac' }; // nội dung thay đổi nhưng giữ chữ ký cũ
  const badBody = HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: P.encode(Buffer.from(JSON.stringify(b2))), signature: env.signature })));
  assert.throws(() => L.verify(badBody), rec('INVALID_SIGNATURE'));
  assert.ok(!fs.existsSync(L.file('journal')), 'không có grant');
  assert.throws(() => L.svc.consumeAndCommit(() => assert.fail('không được áp dụng'), NOW), rec('NO_GRANT'));
  assert.equal(L.verify(wire).ok, true, 'bản đúng vẫn hợp lệ (yêu cầu còn nguyên)');
});

crit('RC-04', 'Sai khóa ghim: phản hồi ký bằng khóa khác khóa ghim → từ chối; khóa lạ không qua được bước nạp khóa ghim', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r), { key: OTHER.privateKey })), rec('INVALID_SIGNATURE'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { issuerKey: OTHER.publicKey }), rec('INVALID_SIGNATURE'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { issuerKey: undefined }), rec('INVALID_SIGNATURE'), 'thiếu khóa = từ chối, không bỏ qua');
  // khóa không khớp SHA-256 ghim không được nạp làm khóa tin cậy
  const jwk = OTHER.publicKey.export({ format: 'jwk' });
  assert.throws(() => K.validateIssuerJwk({ kty: 'OKP', crv: 'Ed25519', x: jwk.x }), e => e.code === 'key' && /không khớp/.test(e.message));
  assert.equal(K.PINNED_SHA256, 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a', 'khóa ghim không đổi');
  assert.equal(L.verify(L.sign(L.body(r))).ok, true);
});

crit('RC-05', 'Sai signature domain: chữ ký theo domain của V4 (unlock/setup), domain khác hoặc không domain → từ chối; domain recovery tách khỏi V4', () => {
  const { L, r } = ready();
  assert.equal(RECOVERY_DOMAIN, 'hak-recovery-v1\n');
  for (const domain of ['hak-unlock-v4\n', 'hak-setup-v4\n', 'hak-recovery-v2\n', 'hak-recovery-v1', '']) {
    assert.throws(() => L.verify(L.sign(L.body(r), { domain })), rec('INVALID_SIGNATURE'), JSON.stringify(domain));
  }
  assert.equal(L.verify(L.sign(L.body(r))).ok, true);
});

crit('RC-06', 'Sửa purpose: phản hồi ký hợp lệ nhưng khác RESET_ADMIN_PASSWORD → từ chối; sửa purpose sau khi ký → chữ ký sai', () => {
  const { L, r } = ready();
  for (const purpose of ['ACTIVATE', 'RENEW', 'RESET_INSTALL_ADMIN', '', undefined, 'reset_admin_password']) {
    assert.throws(() => L.verify(L.sign(L.body(r, { purpose }))), rec('WRONG_PURPOSE'), String(purpose));
  }
  const signed = L.sign(L.body(r)); const env = JSON.parse(Buffer.from(signed.slice(7), 'base64url').toString('utf8'));
  const bad = JSON.parse(Buffer.from(env.body, 'base64url').toString('utf8')); bad.purpose = 'ACTIVATE';
  assert.throws(() => L.verify(HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: P.encode(Buffer.from(JSON.stringify(bad))), signature: env.signature })))), rec('INVALID_SIGNATURE'));
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-07', 'Sửa scope: phản hồi INSTALL_ADMIN cho yêu cầu COMPANY_ADMIN (và ngược lại), hoặc scope người gọi khác yêu cầu → từ chối', () => {
  const co = ready();
  assert.throws(() => co.L.verify(co.L.sign(co.L.body(co.r, { scope: 'INSTALL_ADMIN' }))), rec('WRONG_SCOPE'));
  assert.throws(() => co.L.verify(co.L.sign(co.L.body(co.r, { scope: 'SUPER_ADMIN' }))), rec('WRONG_SCOPE'));
  assert.throws(() => co.L.verify(co.L.sign(co.L.body(co.r)), { scope: 'INSTALL_ADMIN' }), rec('WRONG_SCOPE'), 'người gọi khai scope khác yêu cầu');
  const ins = ready({ req: { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' } });
  assert.throws(() => ins.L.verify(ins.L.sign(ins.L.body(ins.r, { scope: 'COMPANY_ADMIN' })), { scope: 'INSTALL_ADMIN', accountId: 'install-admin' }), rec('WRONG_SCOPE'));
  assert.ok(!fs.existsSync(co.L.file('journal')) && !fs.existsSync(ins.L.file('journal')));
});

crit('RC-08', 'Sửa request ID / requestHash: phản hồi của yêu cầu khác (kể cả ký hợp lệ) → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { requestId: crypto.randomUUID() }))), rec('REQUEST_MISMATCH'));
  assert.throws(() => L.verify(L.sign(L.body(r, { requestHash: sha256('khac') }))), rec('REQUEST_MISMATCH'));
  assert.throws(() => L.verify(L.sign(L.body(r, { requestId: undefined }))), rec('REQUEST_MISMATCH'));
  assert.throws(() => L.verify(L.sign(L.body(r, { requestHash: undefined }))), rec('REQUEST_MISMATCH'));
  assert.ok(!fs.existsSync(L.file('journal')));
  assert.equal(L.verify(L.sign(L.body(r))).ok, true);
});

crit('RC-09', 'Encoding không hợp lệ: ký tự lạ, đệm "=", base64url không chuẩn, UTF-8 sai, JSON không phải đối tượng, chữ ký sai độ dài → từ chối', () => {
  const { L, r } = ready();
  const good = L.sign(L.body(r)); const env = JSON.parse(Buffer.from(good.slice(7), 'base64url').toString('utf8'));
  const wrap = o => HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify(o)));
  const raw = bytes => HAKRA1_PREFIX + P.encode(Buffer.from(bytes));
  const bad = (wire, code) => assert.throws(() => L.verify(wire), rec(code));
  bad(HAKRA1_PREFIX + '!!!###', 'INVALID_ENCODING');
  bad(HAKRA1_PREFIX + '', 'INVALID_ENCODING');
  bad(good + '=', 'INVALID_ENCODING');
  bad(HAKRA1_PREFIX + '+' + good.slice(HAKRA1_PREFIX.length + 1), 'INVALID_ENCODING');
  bad(raw([0xff, 0xfe, 0x7b]), 'INVALID_ENCODING');
  bad(raw(Buffer.from('[1,2,3]')), 'INVALID_ENCODING');
  bad(raw(Buffer.from('"chuoi"')), 'INVALID_ENCODING');
  // base64url không chuẩn: cùng byte nhưng ký tự cuối khác (bit thừa)
  let noncanon = null;
  for (let pad = 0; pad < 4 && !noncanon; pad++) {
    const text = JSON.stringify({ body: env.body, signature: env.signature }) + ' '.repeat(pad), s = P.encode(Buffer.from(text));
    if (s.length % 4 === 0) continue;
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_') {
      const v = s.slice(0, -1) + c;
      if (v !== s && Buffer.from(v, 'base64url').equals(Buffer.from(s, 'base64url'))) { noncanon = HAKRA1_PREFIX + v; break; }
    }
  }
  assert.ok(noncanon, 'tạo được biến thể base64url không chuẩn');
  bad(noncanon, 'INVALID_ENCODING');
  bad(wrap({ body: env.body }), 'INVALID_FORMAT'); bad(wrap({ signature: env.signature }), 'INVALID_FORMAT');
  bad(wrap({ body: 5, signature: env.signature }), 'INVALID_FORMAT');
  bad(wrap({ body: env.body, signature: P.encode(Buffer.alloc(63, 1)) }), 'INVALID_ENCODING');
  bad(wrap({ body: env.body, signature: P.encode(Buffer.alloc(65, 1)) }), 'INVALID_ENCODING');
  bad(wrap({ body: env.body, signature: env.signature + '=' }), 'INVALID_ENCODING');
  bad(wrap({ body: env.body + '=', signature: env.signature }), 'INVALID_ENCODING');
  // body ký đúng nhưng nội dung không phải JSON / sai UTF-8 → từ chối sau chữ ký
  bad(L.sign(null, { bodyText: P.encode(Buffer.from('khong phai json')) }), 'INVALID_BODY');
  bad(L.sign(null, { bodyText: P.encode(Buffer.from([0xc3, 0x28])) }), 'INVALID_BODY');
  bad(L.sign(null, { bodyText: P.encode(Buffer.from('[1]')) }), 'INVALID_BODY');
  bad(L.sign(null, { bodyText: good.slice(7) + '=' }), 'INVALID_ENCODING');
  // HAKA4 thông thường không phải HAKRA1
  bad('HAKA4.' + P.encode(Buffer.alloc(64, 1)), 'INVALID_FORMAT');
  bad(5, 'INVALID_FORMAT');
  assert.ok(!fs.existsSync(L.file('journal')));
  assert.equal(L.verify(good).ok, true, 'bản chuẩn vẫn đạt');
});

crit('RC-10', 'Payload vượt giới hạn: phản hồi > 16 KiB, yêu cầu quá lớn, tệp trạng thái quá lớn → từ chối (fail closed), không cấp quyền', () => {
  const { L, r, wire } = ready();
  const big = HAKRA1_PREFIX + 'A'.repeat(16384 - HAKRA1_PREFIX.length + 1);
  assert.equal(big.length, 16385);
  assert.throws(() => L.verify(big), rec('INVALID_FORMAT'));
  const atLimit = HAKRA1_PREFIX + 'A'.repeat(16384 - HAKRA1_PREFIX.length);
  assert.throws(() => L.verify(atLimit), e => e.name === 'RecoveryError' && e.code !== 'INVALID_FORMAT', 'đúng giới hạn thì qua cổng kích thước, bị loại ở bước khác');
  assert.throws(() => L.req({ accountId: 'a'.repeat(20000) }), rec('PAYLOAD_TOO_LARGE'));
  assert.equal(JSON.parse(fs.readFileSync(L.file('pending'), 'utf8')).requestId, r.requestId, 'yêu cầu hợp lệ trước đó còn nguyên');
  // tệp trạng thái phình to bất thường (vd. consumed 1 MiB) → fail closed
  fs.writeFileSync(L.file('consumed'), JSON.stringify(Array.from({ length: 40000 }, (_, i) => 'id-' + i)));
  assert.ok(fs.statSync(L.file('consumed')).size > 65536);
  assert.throws(() => L.verify(wire), rec('CONSUMED_CORRUPT'));
  fs.rmSync(L.file('consumed'));
  assert.equal(L.verify(wire).ok, true);
});

crit('RC-11', 'Sai Product ID: phản hồi của sản phẩm khác (ký hợp lệ) → từ chối', () => {
  const { L, r } = ready();
  for (const product of ['com.hakgroup.baocaongay', 'com.hakgroup.khodamkeo.x', '', undefined, 'COM.HAKGROUP.KHODAMKEO']) {
    assert.throws(() => L.verify(L.sign(L.body(r, { product }))), rec('WRONG_PRODUCT'), String(product));
  }
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-12', 'Sai Machine binding: máy trong phản hồi, máy người gọi hoặc máy của yêu cầu không khớp → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { machine: 'm2' }))), rec('WRONG_BINDING'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { machineId: 'm2' }), rec('WRONG_BINDING'), 'người gọi ở máy khác');
  assert.throws(() => L.verify(L.sign(L.body(r, { machine: 'm2' })), { machineId: 'm2' }), rec('WRONG_BINDING'), 'cả hai cùng khai máy khác nhưng yêu cầu gốc gắn m1');
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-13', 'Sai Installation ID: bản cài trong phản hồi, người gọi hoặc yêu cầu không khớp → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { installId: 'i2' }))), rec('WRONG_BINDING'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { installId: 'i2' }), rec('WRONG_BINDING'));
  assert.throws(() => L.verify(L.sign(L.body(r, { installId: 'i2' })), { installId: 'i2' }), rec('WRONG_BINDING'), 'cài lại: yêu cầu cũ gắn i1');
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-14', 'Sai Company ID: phản hồi hoặc hồ sơ công ty đang mở khác công ty đã yêu cầu → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { companyId: 'c2' }))), rec('WRONG_COMPANY'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { companyId: 'c2' }), rec('WRONG_COMPANY'), 'đã chuyển sang công ty khác giữa chừng');
  assert.ok(!fs.existsSync(L.file('journal')));
  assert.equal(L.verify(L.sign(L.body(r, { companyId: 'c1' })), { companyId: 'c1' }).ok, true, 'đúng công ty thì qua');
});

crit('RC-15', 'Sai MST: MST khác, hoặc 10 số khác 10-3 số (không gộp chi nhánh) → từ chối; viết khác cách nhưng cùng MST chuẩn thì đạt', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { mst: '0202222222' }))), rec('WRONG_MST'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { mst: '0202222222' }), rec('WRONG_MST'));
  assert.throws(() => L.verify(L.sign(L.body(r, { mst: '0101111111-001' }))), rec('WRONG_MST'), 'chi nhánh khác pháp nhân');
  assert.throws(() => L.verify(L.sign(L.body(r, { mst: undefined }))), rec('WRONG_MST'));
  assert.ok(!fs.existsSync(L.file('journal')));
  const br = ready({ req: { mst: '0101111111001' } });
  assert.equal(br.r.mst, '0101111111-001');
  assert.throws(() => br.L.verify(br.L.sign(br.L.body(br.r, { mst: '0101111111' })), { mst: '0101111111001' }), rec('WRONG_MST'));
  assert.equal(br.L.verify(br.L.sign(br.L.body(br.r, { mst: '0101 111.111-001' })), { mst: '0101111111001' }).ok, true);
});

crit('RC-16', 'Sai Account ID: tài khoản trong phản hồi hoặc tài khoản người gọi khác yêu cầu → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { accountId: 'admin2' }))), rec('WRONG_ACCOUNT'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { accountId: 'admin2' }), rec('WRONG_ACCOUNT'));
  assert.throws(() => L.verify(L.sign(L.body(r, { accountId: 'ADMIN1' }))), rec('WRONG_ACCOUNT'), 'phân biệt hoa thường');
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-17', 'COMPANY_ADMIN dùng cho INSTALL_ADMIN: phản hồi scope công ty không mở được yêu cầu bản cài → từ chối', () => {
  const ins = ready({ req: { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' } });
  const opt = { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' };
  assert.throws(() => ins.L.verify(ins.L.sign(ins.L.body(ins.r, { scope: 'COMPANY_ADMIN', mst: '0101111111' })), opt), rec('WRONG_SCOPE'));
  assert.throws(() => ins.L.verify(ins.L.sign(ins.L.body(ins.r, { scope: 'COMPANY_ADMIN' })), { ...opt, scope: 'COMPANY_ADMIN' }), rec('WRONG_SCOPE'), 'người gọi cũng khai scope công ty');
  assert.ok(!fs.existsSync(ins.L.file('journal')));
});

crit('RC-18', 'INSTALL_ADMIN dùng cho COMPANY_ADMIN: phản hồi scope bản cài không mở được yêu cầu công ty → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r, { scope: 'INSTALL_ADMIN', accountId: 'install-admin', mst: '' }))), rec('WRONG_SCOPE'));
  assert.throws(() => L.verify(L.sign(L.body(r, { scope: 'INSTALL_ADMIN' })), { scope: 'INSTALL_ADMIN' }), rec('WRONG_SCOPE'));
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-19', 'Response của app A dùng cho app B: dịch vụ của sản phẩm khác (cùng máy/bản cài/tài khoản) từ chối phản hồi', () => {
  const A = ready();
  const dirB = tmp();
  const B = createO04RecoveryService({ profileDir: dirB, productId: 'com.hakgroup.baocaongay', packaged: false, env: QA_ENV });
  B.createRequest({ ...BASE, now: NOW });
  assert.throws(() => A.L.verify(A.wire, {}, B), rec('WRONG_PRODUCT'));
  assert.ok(!fs.existsSync(path.join(dirB, 'hakr1-journal.json')));
  assert.equal(A.L.verify(A.wire).ok, true, 'đúng app thì đạt');
});

crit('RC-20', 'HAKA4 kích hoạt thông thường (và phong bì .haksetup V4) không dùng được làm phản hồi reset → từ chối', () => {
  const { L, r } = ready();
  const issuer = makeIssuer(), session = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 9)));
  const v4 = issue(issuer, session.wire);
  assert.throws(() => L.verify(v4.code, { issuerKey: P.ed25519Key(issuer.jwk.x) }), rec('INVALID_FORMAT'));
  assert.throws(() => L.verify(HAKRA1_PREFIX + v4.code.slice(6), { issuerKey: P.ed25519Key(issuer.jwk.x) }), e => e.name === 'RecoveryError' && ['INVALID_ENCODING', 'INVALID_FORMAT'].includes(e.code));
  // phong bì .haksetup V4 (ký domain hak-setup-v4) đặt vào HAKRA1 → chữ ký domain sai
  const env = JSON.parse(v4.file);
  const asRecovery = HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: env.body, signature: env.signature })));
  assert.throws(() => L.verify(asRecovery, { issuerKey: P.ed25519Key(issuer.jwk.x) }), rec('INVALID_SIGNATURE'));
  // mã HAKA4 do chính khóa ghim ký (domain unlock) cho đúng yêu cầu cũng không thành HAKRA1
  const sig = P.encode(crypto.sign(null, Buffer.from('hak-unlock-v4\n' + r.wire, 'utf8'), ISS.privateKey));
  assert.throws(() => L.verify('HAKA4.' + sig), rec('INVALID_FORMAT'));
  assert.ok(!fs.existsSync(L.file('journal')));
});

crit('RC-21', 'Request hết hạn: quá 24 giờ (+60 giây sai số) → từ chối; trong hạn thì đạt', () => {
  const { L, r } = ready({ body: { issuedAt: NOW + 86400 - 100, expiresAt: NOW + 86400 + 500 } });
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: NOW + 86400 + 100, expiresAt: NOW + 86400 + 700 })), { now: NOW + 86400 + 61 }), rec('PENDING_EXPIRED'));
  assert.throws(() => L.verify(L.sign(L.body(r)), { now: NOW + 7 * 86400 }), rec('PENDING_EXPIRED'));
  assert.ok(!fs.existsSync(L.file('journal')));
  assert.equal(L.verify(L.sign(L.body(r, { issuedAt: NOW + 86400 - 100, expiresAt: NOW + 86400 + 500 })), { now: NOW + 86400 }).ok, true, 'đúng 24 giờ vẫn trong hạn');
});

crit('RC-22', 'Response hết hạn: quá hạn, TTL > 15 phút, phát hành ở tương lai, thời gian không phải số nguyên → từ chối', () => {
  const { L, r } = ready();
  assert.throws(() => L.verify(L.sign(L.body(r)), { now: NOW + 600 + 61 }), rec('RESPONSE_EXPIRED'));
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: NOW, expiresAt: NOW + 961 }))), rec('RESPONSE_EXPIRED'), 'TTL vượt 15 phút + sai số');
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: NOW + 61, expiresAt: NOW + 400 }))), rec('RESPONSE_EXPIRED'), 'phát hành ở tương lai');
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: 'NOW', expiresAt: NOW + 400 }))), rec('RESPONSE_EXPIRED'));
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: NOW, expiresAt: 1.5 }))), rec('RESPONSE_EXPIRED'));
  assert.throws(() => L.verify(L.sign(L.body(r, { issuedAt: undefined }))), rec('RESPONSE_EXPIRED'));
  assert.ok(!fs.existsSync(L.file('journal')));
  assert.equal(L.verify(L.sign(L.body(r, { issuedAt: NOW, expiresAt: NOW + 960 }))).ok, true, 'TTL đúng ngưỡng cho phép');
});

crit('RC-23', 'Response phát lại: sau khi dùng một lần, phát lại (kể cả khi pending còn sót) bị từ chối; không áp dụng lần hai', () => {
  const { L, r, wire } = ready();
  let applied = 0;
  L.verify(wire);
  const pendingCopy = fs.readFileSync(L.file('pending'), 'utf8');
  L.svc.consumeAndCommit(() => { applied++; }, NOW + 1);
  assert.equal(applied, 1);
  assert.throws(() => L.verify(wire, { now: NOW + 2 }), e => e.name === 'RecoveryError' && ['NO_PENDING', 'REPLAY_REJECTED', 'REQUEST_MISMATCH'].includes(e.code));
  fs.writeFileSync(L.file('pending'), pendingCopy); // pending còn sót (crash trước khi dọn)
  assert.throws(() => L.verify(wire, { now: NOW + 2 }), rec('REPLAY_REJECTED'));
  assert.throws(() => L.svc.consumeAndCommit(() => { applied++; }, NOW + 3), rec('NO_GRANT'));
  const r2 = L.req({ now: NOW + 10 });
  assert.notEqual(r2.requestId, r.requestId);
  assert.throws(() => L.verify(wire, { now: NOW + 11 }), rec('REQUEST_MISMATCH'), 'yêu cầu mới không nhận phản hồi cũ');
  assert.equal(applied, 1);
});

crit('RC-24', 'Request cũ sau khi tạo request mới: phản hồi cũ và grant cũ đều vô hiệu, bền vững qua khởi động lại', () => {
  const { L, r, wire } = ready();
  const r2 = L.req({ now: NOW + 5 });
  assert.throws(() => L.verify(wire, { now: NOW + 6 }), rec('REQUEST_MISMATCH'));
  assert.throws(() => L.verify(wire, { now: NOW + 6 }, L.mk()), rec('REQUEST_MISMATCH'), 'sau khởi động lại');
  assert.equal(L.verify(L.sign(L.body(r2, { issuedAt: NOW + 5, expiresAt: NOW + 600 })), { now: NOW + 6 }).requestId, r2.requestId);
  // grant của request cũ cũng bị thu hồi khi có request mới
  const B = ready();
  B.L.verify(B.wire);
  B.L.req({ now: NOW + 5 });
  assert.throws(() => B.L.svc.consumeAndCommit(() => assert.fail('grant cũ không được áp dụng'), NOW + 6), rec('NO_GRANT'));
  assert.throws(() => B.L.mk().consumeAndCommit(() => assert.fail('sau khởi động lại'), NOW + 6), rec('NO_GRANT'));
  // ngay cả khi tệp journal cũ còn sót (xóa lỗi), grant vẫn phải khớp pending hiện hành lúc commit
  const C = ready();
  C.L.verify(C.wire);
  const j = fs.readFileSync(C.L.file('journal'), 'utf8');
  C.L.req({ now: NOW + 5 });
  fs.writeFileSync(C.L.file('journal'), j);
  assert.throws(() => C.L.svc.consumeAndCommit(() => assert.fail('journal cũ sót lại'), NOW + 6), rec('NO_GRANT'));
});

crit('RC-25', 'Hai lần submit đồng thời: chỉ một giao dịch hợp lệ (áp dụng đúng một lần), lần còn lại bị từ chối', () => {
  const { L, wire } = ready();
  let applied = 0;
  const second = L.mk(); // hai đường nạp cùng hồ sơ
  L.verify(wire); L.verify(wire, {}, second);
  const results = [];
  for (const s of [L.svc, second]) { try { s.consumeAndCommit(() => { applied++; }, NOW + 1); results.push('ok'); } catch (e) { results.push(e.code); } }
  assert.deepEqual(results, ['ok', 'NO_GRANT']);
  assert.equal(applied, 1);
  // nhiều lần gọi nối tiếp cùng lúc qua Promise: vẫn đúng một lần
  const { L: L2, wire: w2 } = ready(); let n = 0;
  L2.verify(w2);
  return Promise.allSettled(Array.from({ length: 5 }, () => Promise.resolve().then(() => L2.svc.consumeAndCommit(() => { n++; }, NOW + 1)))).then(rs => {
    assert.equal(rs.filter(x => x.status === 'fulfilled').length, 1); assert.equal(n, 1);
    assert.ok(rs.filter(x => x.status === 'rejected').every(x => x.reason.code === 'NO_GRANT'));
  });
});

crit('RC-26', 'Lùi đồng hồ: dùng mốc giờ lớn nhất (không kéo dài hạn); giờ lùi sau khi xác minh thì từ chối commit', () => {
  // có mốc giờ: giờ máy lùi về NOW nhưng mốc đã thấy là NOW+1000 → phản hồi hết hạn NOW+600 không còn hiệu lực
  const hw = { v: NOW + 1000 };
  const { L, r } = ready({}, { clock: () => hw.v });
  assert.throws(() => L.verify(L.sign(L.body(r)), { now: NOW }), rec('RESPONSE_EXPIRED'), 'lùi đồng hồ không kéo dài hạn phản hồi');
  // không có mốc: giờ lùi quá sai số so với thời điểm phát hành → từ chối
  const B = ready();
  assert.throws(() => B.L.verify(B.wire, { now: NOW - 120 }), rec('RESPONSE_EXPIRED'));
  // sau khi xác minh, đồng hồ bị lùi → không commit, không áp dụng
  B.L.verify(B.wire, { now: NOW });
  assert.throws(() => B.L.svc.consumeAndCommit(() => assert.fail('không được áp dụng'), NOW - 3600), rec('CLOCK_ROLLBACK'));
  assert.equal(B.L.svc.consumeAndCommit(() => {}, NOW + 10).ok, true, 'giờ đúng trở lại thì grant còn trong hạn (không bị tiêu thụ bởi lần lùi giờ)');
  // grant không được kéo dài bằng lùi đồng hồ sau hạn
  const C = ready({}, { clock: () => hw.v });
  hw.v = NOW; C.L.verify(C.wire, { now: NOW });
  hw.v = NOW + 400; // đã dùng app tới NOW+400 (> grant 300 + sai số 60)
  assert.throws(() => C.L.svc.consumeAndCommit(() => assert.fail('grant đã hết hạn'), NOW), rec('GRANT_EXPIRED'));
});

crit('RC-27', 'Mất file clock: mốc giờ mất / hỏng / không đọc được → fail closed ở mọi bước (tạo request, xác minh, commit), không bypass', () => {
  const clockFile = path.join(tmp(), 'clock.json');
  const readClock = () => { const v = Number(JSON.parse(fs.readFileSync(clockFile, 'utf8')).t); return v; };
  fs.writeFileSync(clockFile, JSON.stringify({ t: NOW }));
  const { L, r, wire } = ready({}, { clock: readClock });
  assert.equal(L.verify(wire).ok, true, 'có clock thì đạt');
  fs.rmSync(clockFile); // mất file
  assert.throws(() => L.verify(wire), rec('CLOCK_UNAVAILABLE'));
  assert.throws(() => L.svc.consumeAndCommit(() => assert.fail('không được áp dụng khi mất clock'), NOW + 1), rec('CLOCK_UNAVAILABLE'));
  assert.throws(() => L.req({ now: NOW + 2 }), rec('CLOCK_UNAVAILABLE'));
  for (const junk of ['{hỏng', '{"t":"abc"}', '{"t":0}', '{"t":-5}', 'null', '']) { // file hỏng
    fs.writeFileSync(clockFile, junk);
    assert.throws(() => L.verify(wire), rec('CLOCK_UNAVAILABLE'), junk);
  }
  fs.writeFileSync(clockFile, JSON.stringify({ t: NOW })); // khôi phục đúng → dùng được trở lại (grant còn nguyên từ trước)
  assert.equal(L.svc.consumeAndCommit(() => {}, NOW + 3).ok, true);
  assert.ok(r.requestId);
});

crit('RC-28', 'Khởi động lại trong phiên recovery: không tự gia hạn pending 24 giờ hay grant 5 phút', () => {
  const { L, r, wire } = ready();
  const pendingBefore = fs.readFileSync(L.file('pending'), 'utf8');
  const s2 = L.mk(), s3 = L.mk();
  assert.equal(fs.readFileSync(L.file('pending'), 'utf8'), pendingBefore, 'khởi tạo lại dịch vụ không ghi lại yêu cầu');
  L.verify(wire, {}, s2);
  const journalBefore = fs.readFileSync(L.file('journal'), 'utf8');
  const s4 = L.mk();
  assert.equal(fs.readFileSync(L.file('journal'), 'utf8'), journalBefore, 'khởi động lại không đổi grant');
  assert.equal(JSON.parse(journalBefore).grantExpiresAt, NOW + 300);
  assert.throws(() => s3.consumeAndCommit(() => assert.fail('grant đã hết hạn'), NOW + 300 + 61), rec('GRANT_EXPIRED'));
  assert.equal(JSON.parse(fs.readFileSync(L.file('pending'), 'utf8')).expiresAt, r.expiresAt, 'hạn 24 giờ của yêu cầu không đổi');
  assert.throws(() => L.verify(wire, { now: NOW + 86400 + 61 }, s4), rec('PENDING_EXPIRED'));
  assert.equal(s4.consumeAndCommit(() => {}, NOW + 300 + 60).ok, true, 'trong hạn + sai số vẫn được, không hơn');
});

crit('RC-29', 'Hủy recovery: sau khi hủy không còn grant, không còn pending, phản hồi cũ không dùng được', () => {
  const { L, wire } = ready();
  L.verify(wire);
  assert.equal(L.svc.cancel().ok, true);
  assert.throws(() => L.svc.consumeAndCommit(() => assert.fail('đã hủy'), NOW + 1), rec('NO_GRANT'));
  assert.throws(() => L.verify(wire), rec('NO_PENDING'));
  assert.throws(() => L.mk().consumeAndCommit(() => assert.fail('đã hủy'), NOW + 1), rec('NO_GRANT'), 'bền qua khởi động lại');
  assert.equal(L.svc.cancel().ok, true, 'hủy lặp lại không lỗi');
  const R = ready(); assert.equal(R.L.svc.cancel().ok, true);
  assert.throws(() => R.L.verify(R.wire), rec('NO_PENDING'), 'hủy trước khi xác minh');
});

crit('RC-30', 'Response cho tài khoản đã xóa: tài khoản đích không còn khi xác minh hoặc khi commit → từ chối, không áp dụng', () => {
  const accounts = new Set(['admin1']);
  const { L, wire } = ready({}, { accountExists: id => accounts.has(id) });
  accounts.delete('admin1');
  assert.throws(() => L.verify(wire), rec('ACCOUNT_NOT_FOUND'));
  assert.ok(!fs.existsSync(L.file('journal')));
  accounts.add('admin1');
  L.verify(wire);
  accounts.delete('admin1'); // bị xóa giữa lúc xác minh và commit
  let applied = 0;
  assert.throws(() => L.svc.consumeAndCommit(() => { applied++; }, NOW + 1), rec('ACCOUNT_NOT_FOUND'));
  assert.equal(applied, 0);
  // thực thể thật: tài khoản đã xóa thì bộ tài khoản không cho cấp quyền reset
  const dir = tmp(), acc = openAccount(dir); acc.enable('admin1', 'mat-khau-1'); acc.login('admin1', 'mat-khau-1'); acc.addUser('admin2', 'mat-khau-2', 'ADMIN'); acc.removeUser('admin1'); acc.lock();
  assert.throws(() => openAccount(dir).allowReset(Date.now(), 'admin1'), /Không tìm thấy tài khoản quản trị/);
});

crit('RC-35', 'Crash trước commit (O04): tiến trình chết trước khi đổi credential → credential cũ còn nguyên, phản hồi không dùng lại được', () => {
  const dir = tmp(), credFile = path.join(dir, 'cred.json');
  fs.writeFileSync(credFile, JSON.stringify({ hash: 'CU' }));
  const L = lab(); // dùng chung thư mục của L
  const r = L.req(), wire = L.sign(L.body(r));
  L.verify(wire);
  const script = `
    const { createO04RecoveryService } = require(${JSON.stringify(path.resolve(__dirname, '../../src/license/recovery-o04'))});
    const svc = createO04RecoveryService({ profileDir: ${JSON.stringify(L.dir)}, packaged: false, env: { HAK_RECOVERY_O04_QA: '1' } });
    svc.consumeAndCommit(() => { process.exit(7); }, ${NOW + 1}); // chết ngay khi bắt đầu đổi credential
  `;
  const out = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8' });
  assert.equal(out.status, 7, 'tiến trình con thật sự bị dừng giữa chừng');
  assert.equal(JSON.parse(fs.readFileSync(credFile, 'utf8')).hash, 'CU', 'credential cũ được bảo toàn');
  // sau khi khởi động lại: không tự hoàn tất, không dùng lại phản hồi
  const s = L.mk();
  assert.throws(() => s.consumeAndCommit(() => assert.fail('không được áp dụng'), NOW + 2), rec('NO_GRANT'));
  assert.throws(() => L.verify(wire, { now: NOW + 2 }, s), rec('REPLAY_REJECTED'));
  const r2 = L.req({ now: NOW + 10 }, s); // phải yêu cầu lại
  assert.equal(s.verifyResponse(L.sign(L.body(r2, { issuedAt: NOW + 10, expiresAt: NOW + 500 })), { issuerKey: ISS.publicKey, scope: 'COMPANY_ADMIN', accountId: 'admin1', mst: BASE.mst, machineId: 'm1', installId: 'i1', now: NOW + 11 }).ok, true);
});

crit('RC-36', 'Crash sau commit (O04): credential mới giữ nguyên và không thể phát lại phản hồi đã dùng', () => {
  const dir = tmp(), credFile = path.join(dir, 'cred.json');
  fs.writeFileSync(credFile, JSON.stringify({ hash: 'CU' }));
  const L = lab(), r = L.req(), wire = L.sign(L.body(r));
  L.verify(wire);
  const script = `
    const fs = require('fs');
    const { createO04RecoveryService } = require(${JSON.stringify(path.resolve(__dirname, '../../src/license/recovery-o04'))});
    const svc = createO04RecoveryService({ profileDir: ${JSON.stringify(L.dir)}, packaged: false, env: { HAK_RECOVERY_O04_QA: '1' } });
    const realRm = fs.rmSync;
    fs.rmSync = (f, ...a) => { if (String(f).endsWith('hakr1-pending.json')) process.exit(9); return realRm.call(fs, f, ...a); }; // chết ngay sau khi credential đã đổi, trước khi dọn dẹp
    svc.consumeAndCommit(() => fs.writeFileSync(${JSON.stringify(credFile)}, JSON.stringify({ hash: 'MOI' })), ${NOW + 1});
  `;
  const out = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8' });
  assert.equal(out.status, 9);
  assert.equal(JSON.parse(fs.readFileSync(credFile, 'utf8')).hash, 'MOI', 'credential mới giữ nguyên');
  assert.ok(fs.existsSync(L.file('pending')), 'pending còn sót do crash');
  const s = L.mk();
  assert.throws(() => L.verify(wire, { now: NOW + 2 }, s), rec('REPLAY_REJECTED'), 'không replay dù pending còn sót');
  assert.throws(() => s.consumeAndCommit(() => assert.fail('không được áp dụng lần hai'), NOW + 2), rec('NO_GRANT'));
  assert.equal(JSON.parse(fs.readFileSync(credFile, 'utf8')).hash, 'MOI');
});

crit('RC-37', 'Lỗi ghi journal: không ghi được journal thì không có grant và không có mutation (applyFn không được gọi)', () => {
  // lỗi ghi khi xác minh → không có grant
  const A = ready();
  withFault(/hakr1-journal\.json\.tmp$/, 'EIO', () => assert.throws(() => A.L.verify(A.wire), rec('JOURNAL_WRITE_FAILED')));
  assert.ok(!fs.existsSync(A.L.file('journal')));
  assert.throws(() => A.L.svc.consumeAndCommit(() => assert.fail('không có grant'), NOW + 1), rec('NO_GRANT'));
  // lỗi ghi journal COMMITTING → applyFn không chạy, trạng thái giữ nguyên để thử lại
  const B = ready(); B.L.verify(B.wire);
  let applied = 0;
  withFault(/hakr1-journal\.json\.tmp$/, 'EIO', () => assert.throws(() => B.L.svc.consumeAndCommit(() => { applied++; }, NOW + 1), rec('JOURNAL_WRITE_FAILED')));
  assert.equal(applied, 0);
  assert.equal(JSON.parse(fs.readFileSync(B.L.file('journal'), 'utf8')).stage, 'VERIFIED', 'journal còn nguyên trạng thái trước');
  assert.ok(!fs.existsSync(B.L.file('consumed')), 'chưa tiêu thụ');
  assert.equal(B.L.svc.consumeAndCommit(() => { applied++; }, NOW + 2).ok, true, 'hết lỗi thì làm lại được trong hạn grant');
  assert.equal(applied, 1);
  // lỗi ghi sổ tiêu thụ → cũng không áp dụng
  const C = ready(); C.L.verify(C.wire);
  withFault(/hakr1-consumed\.json\.tmp$/, 'EIO', () => assert.throws(() => C.L.svc.consumeAndCommit(() => assert.fail('không được áp dụng'), NOW + 1), rec('JOURNAL_WRITE_FAILED')));
});

crit('RC-38', 'Hết dung lượng: ENOSPC ở bất kỳ bước ghi nào → rollback an toàn (credential/pending/journal cũ còn nguyên, không để tệp tạm)', () => {
  const noTmp = d => assert.deepEqual(fs.readdirSync(d).filter(n => n.endsWith('.tmp')), [], 'không để tệp tạm');
  const A = ready(); A.L.verify(A.wire);
  const before = { pending: fs.readFileSync(A.L.file('pending'), 'utf8'), journal: fs.readFileSync(A.L.file('journal'), 'utf8') };
  let applied = 0;
  for (const target of ['journal', 'consumed']) {
    withFault(new RegExp(`hakr1-${target}\\.json\\.tmp$`), 'ENOSPC', () => assert.throws(() => A.L.svc.consumeAndCommit(() => { applied++; }, NOW + 1), rec('JOURNAL_WRITE_FAILED')));
    assert.equal(applied, 0);
    assert.equal(fs.readFileSync(A.L.file('pending'), 'utf8'), before.pending);
    assert.equal(fs.readFileSync(A.L.file('journal'), 'utf8'), before.journal, 'journal về đúng trạng thái VERIFIED ban đầu');
    assert.ok(!fs.existsSync(A.L.file('consumed')));
    noTmp(A.L.dir);
  }
  // hết dung lượng khi tạo yêu cầu mới: yêu cầu cũ không bị mất
  const old = JSON.parse(before.pending);
  withFault(/hakr1-pending\.json\.tmp$/, 'ENOSPC', () => assert.throws(() => A.L.req({ now: NOW + 3 }), rec('JOURNAL_WRITE_FAILED')));
  assert.equal(JSON.parse(fs.readFileSync(A.L.file('pending'), 'utf8')).requestId, old.requestId);
  noTmp(A.L.dir);
  // có chỗ trở lại → hoàn tất đúng một lần
  assert.equal(A.L.svc.consumeAndCommit(() => { applied++; }, NOW + 4).ok, true);
  assert.equal(applied, 1);
  // ENOSPC khi ghi dọn dẹp sau commit không làm mất kết quả và không cho phát lại
  const B = ready(); B.L.verify(B.wire); let n = 0;
  const real = fs.rmSync;
  fs.rmSync = (f, ...a) => { if (String(f).endsWith('hakr1-pending.json')) { const e = new Error('ENOSPC'); e.code = 'ENOSPC'; throw e; } return real.call(fs, f, ...a); };
  try { assert.equal(B.L.svc.consumeAndCommit(() => { n++; }, NOW + 1).ok, true); } finally { fs.rmSync = real; }
  assert.equal(n, 1);
  assert.throws(() => B.L.verify(B.wire, { now: NOW + 2 }), rec('REPLAY_REJECTED'));
});

crit('RC-39', 'Journal hỏng: journal / sổ tiêu thụ hỏng, cắt cụt, sai cấu trúc → fail closed, không cấp quyền; yêu cầu mới giữ bằng chứng', () => {
  const corruptions = [['{hỏng', 'nửa chừng'], ['', 'rỗng'], ['[1,2', 'cắt cụt'], ['{"stage":5}', 'sai cấu trúc'], ['"chuỗi"', 'không phải đối tượng']];
  for (const [junk, label] of corruptions) {
    const A = ready(); A.L.verify(A.wire);
    fs.writeFileSync(A.L.file('journal'), junk);
    assert.throws(() => A.L.svc.consumeAndCommit(() => assert.fail('journal hỏng: ' + label), NOW + 1), rec('JOURNAL_CORRUPT'), label);
    assert.throws(() => A.L.verify(A.wire), rec('JOURNAL_CORRUPT'), label);
  }
  for (const junk of ['{hỏng', '{"a":1}', '[1,2,3]']) {
    const B = ready(); B.L.verify(B.wire);
    fs.writeFileSync(B.L.file('consumed'), junk);
    assert.throws(() => B.L.svc.consumeAndCommit(() => assert.fail('sổ tiêu thụ hỏng'), NOW + 1), rec('CONSUMED_CORRUPT'), junk);
    assert.throws(() => B.L.verify(B.wire), rec('CONSUMED_CORRUPT'), junk);
  }
  // yêu cầu mới: giữ tệp hỏng làm bằng chứng, bắt đầu sạch và vẫn không cấp quyền bằng phản hồi cũ
  const C = ready(); C.L.verify(C.wire);
  fs.writeFileSync(C.L.file('journal'), '{hỏng'); fs.writeFileSync(C.L.file('consumed'), '{hỏng');
  const r2 = C.L.req({ now: NOW + 5 });
  assert.ok(fs.readdirSync(C.L.dir).some(n => n.startsWith('hakr1-journal.json.corrupt-')) && fs.readdirSync(C.L.dir).some(n => n.startsWith('hakr1-consumed.json.corrupt-')), 'giữ bằng chứng');
  assert.throws(() => C.L.verify(C.wire, { now: NOW + 6 }), rec('REQUEST_MISMATCH'));
  assert.equal(C.L.verify(C.L.sign(C.L.body(r2, { issuedAt: NOW + 5, expiresAt: NOW + 500 })), { now: NOW + 6 }).ok, true);
});
