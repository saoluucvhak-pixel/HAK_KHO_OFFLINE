'use strict';
// Bằng chứng theo tiêu chí TC: recovery O04 QA (HAKR1/HAKRA1) với khóa QA riêng. Production vẫn OFF (không thuộc phạm vi các test này).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');
const { createO04RecoveryService, HAKRA1_PREFIX, RECOVERY_DOMAIN } = require('../../src/license/recovery-o04');
const { openAccount } = require('../../src/account');
const { openInstallAdmin } = require('../../src/install-admin');

const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc-o04-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ENV = { HAK_RECOVERY_O04_QA: '1' };
const NOW = Math.floor(Date.now() / 1000);
const PRODUCT = 'com.hakgroup.khodamkeo';

function setup(over = {}) {
  const dir = mk();
  const keys = crypto.generateKeyPairSync('ed25519');
  const svc = createO04RecoveryService({ profileDir: dir, packaged: false, env: ENV });
  const scope = over.scope || 'COMPANY_ADMIN';
  const ctx = scope === 'COMPANY_ADMIN'
    ? { scope, accountId: 'admin1', companyId: 'c1', mst: '0101111111', machineId: 'm1', installId: 'i1' }
    : { scope, accountId: 'instadmin', machineId: 'm1', installId: 'i1' };
  const make = (now = NOW) => svc.createRequest({ ...ctx, now });
  let req = make();
  const sign = (bodyOver = {}, key = keys.privateKey, mutateBody) => {
    const body = { purpose: 'RESET_ADMIN_PASSWORD', product: PRODUCT, scope, accountId: ctx.accountId, mst: scope === 'COMPANY_ADMIN' ? ctx.mst : '', machine: ctx.machineId, installId: ctx.installId,
      requestId: req.requestId, requestHash: req.requestHash, responseId: 'resp-' + crypto.randomUUID(), issuedAt: NOW, expiresAt: NOW + 600, ...bodyOver };
    let bodyB64 = P.encode(Buffer.from(JSON.stringify(body), 'utf8'));
    const sig = P.encode(crypto.sign(null, Buffer.from(RECOVERY_DOMAIN + bodyB64, 'utf8'), key));
    if (mutateBody) bodyB64 = mutateBody(bodyB64);
    return HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: bodyB64, signature: sig }), 'utf8'));
  };
  const verify = (wire, o = {}) => svc.verifyResponse(wire, { issuerKey: keys.publicKey, scope, accountId: ctx.accountId, mst: ctx.mst || '', machineId: ctx.machineId, installId: ctx.installId, now: NOW, ...o });
  return { dir, keys, svc, ctx, scope, get req() { return req; }, renew: (now) => { req = make(now); return req; }, sign, verify };
}
const rejects = (fn, codes) => assert.throws(fn, e => e && (Array.isArray(codes) ? codes : [codes]).includes(e.code), 'cần mã ' + [].concat(codes).join('|'));

crit('TC-51', 'Recovery sai product/máy/lần cài/request/tài khoản/phạm vi/MST/mục đích bị từ chối; tài khoản và yêu cầu đang chờ không đổi', () => {
  const t = setup();
  try {
    const acc = openAccount(path.join(t.dir, 'profile')); acc.enable('admin1', 'Dung#1'); acc.lock();
    const accSha = sha(path.join(t.dir, 'profile', 'tai_khoan.json')), pendingSha = sha(path.join(t.dir, 'hakr1-pending.json'));
    const cases = [
      [{ product: 'com.hakgroup.khac' }, 'WRONG_PRODUCT'], [{ machine: 'm2' }, 'WRONG_BINDING'], [{ installId: 'i2' }, 'WRONG_BINDING'],
      [{ requestId: 'req-khac' }, 'REQUEST_MISMATCH'], [{ requestHash: 'abc' }, 'REQUEST_MISMATCH'], [{ accountId: 'admin2' }, 'WRONG_ACCOUNT'],
      [{ scope: 'INSTALL_ADMIN' }, 'WRONG_SCOPE'], [{ mst: '0202222222' }, 'WRONG_MST'], [{ purpose: 'XOA_DU_LIEU' }, 'WRONG_PURPOSE'],
    ];
    for (const [over, code] of cases) rejects(() => t.verify(t.sign(over)), code);
    // tham số của app (máy/lần cài/tài khoản/phạm vi đang mở) khác với phản hồi hợp lệ
    const good = t.sign();
    rejects(() => t.verify(good, { machineId: 'm2' }), 'WRONG_BINDING');
    rejects(() => t.verify(good, { installId: 'i2' }), 'WRONG_BINDING');
    rejects(() => t.verify(good, { accountId: 'admin2' }), 'WRONG_ACCOUNT');
    rejects(() => t.verify(good, { scope: 'INSTALL_ADMIN' }), 'WRONG_SCOPE');
    rejects(() => t.verify(good, { mst: '0202222222' }), 'WRONG_MST');
    rejects(() => t.verify('HAKA4.' + 'A'.repeat(86)), 'INVALID_FORMAT'); // HAKA4 thường không dùng để reset
    assert.equal(fs.existsSync(path.join(t.dir, 'hakr1-journal.json')), false, 'không có quyền (grant) nào được cấp');
    assert.throws(() => t.svc.consumeAndCommit(() => assert.fail('không được áp dụng')), e => e.code === 'NO_GRANT');
    assert.equal(sha(path.join(t.dir, 'profile', 'tai_khoan.json')), accSha);
    assert.equal(sha(path.join(t.dir, 'hakr1-pending.json')), pendingSha);
    assert.equal(t.verify(good).ok, true, 'phản hồi đúng vẫn được chấp nhận sau các lần bị từ chối');
  } finally { rm(t.dir); }
});

crit('TC-52', 'Recovery hết hạn, giả mạo hoặc phát lại bị từ chối; mỗi yêu cầu chỉ dùng một lần', () => {
  const t = setup();
  try {
    rejects(() => t.verify(t.sign({ issuedAt: NOW - 2000, expiresAt: NOW - 1000 })), 'RESPONSE_EXPIRED');
    rejects(() => t.verify(t.sign({ issuedAt: NOW, expiresAt: NOW + 3600 })), 'RESPONSE_EXPIRED'); // sống lâu hơn 15 phút
    rejects(() => t.verify(t.sign({}), { now: NOW + 3600 }), 'RESPONSE_EXPIRED');
    rejects(() => t.verify(t.sign({}), { now: NOW + 25 * 3600 }), 'PENDING_EXPIRED');
    // giả mạo: khóa khác, nội dung sửa sau khi ký, mã hóa sai
    rejects(() => t.verify(t.sign({}, crypto.generateKeyPairSync('ed25519').privateKey)), 'INVALID_SIGNATURE');
    const tamper = b64 => P.encode(Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b64, 'base64url').toString()), responseId: 'khac' }), 'utf8'));
    rejects(() => t.verify(t.sign({}, t.keys.privateKey, tamper)), 'INVALID_SIGNATURE');
    rejects(() => t.verify(HAKRA1_PREFIX + '%%%khong-phai-base64%%%'), ['INVALID_ENCODING', 'INVALID_FORMAT']);
    rejects(() => t.verify(HAKRA1_PREFIX + P.encode(Buffer.from('{"body":1}'))), 'INVALID_FORMAT');
    // dùng một lần: commit rồi phát lại (kể cả khi kẻ tấn công trả lại tệp pending cũ)
    const pendingBefore = fs.readFileSync(path.join(t.dir, 'hakr1-pending.json'));
    const resp = t.sign({ responseId: 'resp-one-time' });
    t.verify(resp);
    let applied = 0;
    t.svc.consumeAndCommit(() => { applied++; });
    assert.equal(applied, 1);
    rejects(() => t.verify(resp), ['NO_PENDING', 'REPLAY_REJECTED']);
    fs.writeFileSync(path.join(t.dir, 'hakr1-pending.json'), pendingBefore); // khôi phục pending cũ
    rejects(() => t.verify(resp), 'REPLAY_REJECTED');
    rejects(() => t.verify(t.sign({ responseId: 'resp-khac-cung-request' })), 'REPLAY_REJECTED'); // cùng requestId đã tiêu thụ
    rejects(() => t.svc.consumeAndCommit(() => { applied++; }), 'NO_GRANT');
    assert.equal(applied, 1);
    // yêu cầu mới: phản hồi của yêu cầu cũ không dùng được
    t.renew(NOW + 30);
    rejects(() => t.verify(resp, { now: NOW + 30 }), 'REQUEST_MISMATCH');
    // quyền xác minh hết hạn sau tối đa 5 phút
    const r2 = t.sign({ responseId: 'resp-2', issuedAt: NOW + 30, expiresAt: NOW + 30 + 600 });
    t.verify(r2, { now: NOW + 30 });
    rejects(() => t.svc.consumeAndCommit(() => { applied++; }, NOW + 30 + 6 * 60 + 120), 'GRANT_EXPIRED');
    assert.equal(applied, 1);
  } finally { rm(t.dir); }
});

crit('TC-53', 'Hủy hoặc crash khi đặt mật khẩu mới: credential cũ nguyên vẹn, không mất tài khoản, phản hồi đã commit không dùng lại được', () => {
  const t = setup();
  const realRename = fs.renameSync;
  try {
    const profile = path.join(t.dir, 'profile');
    const acc = openAccount(profile); acc.enable('admin1', 'MatKhauCu#1'); acc.addUser('nv', 'Nv#1', 'ENTRY'); acc.lock();
    const accFile = path.join(profile, 'tai_khoan.json'), accSha = sha(accFile);
    const resetNow = () => { const a = openAccount(profile); a.allowReset(Date.now(), 'admin1'); return a.resetPassword('MatKhauMoi#1'); };
    // (1) hủy sau khi xác minh: không cấp quyền, credential không đổi
    const r1 = t.sign({ responseId: 'resp-cancel' }); t.verify(r1);
    t.svc.cancel(); rejects(() => t.svc.consumeAndCommit(resetNow), 'NO_GRANT');
    assert.equal(sha(accFile), accSha);
    // (2) crash/lỗi ghi khi đặt mật khẩu (đổi tên tệp tài khoản thất bại)
    t.renew(NOW + 5);
    const r2 = t.sign({ responseId: 'resp-crash', issuedAt: NOW + 5, expiresAt: NOW + 605 }); t.verify(r2, { now: NOW + 5 });
    fs.renameSync = (from, to) => { if (path.basename(to) === 'tai_khoan.json') { fs.renameSync = realRename; throw new Error('EIO giả lập'); } return realRename(from, to); };
    assert.throws(() => t.svc.consumeAndCommit(resetNow, NOW + 10), /Không lưu được cấu hình tài khoản|EIO/);
    fs.renameSync = realRename;
    assert.equal(sha(accFile), accSha, 'tệp tài khoản nguyên vẹn');
    const reopened = openAccount(profile);
    assert.equal(reopened.login('admin1', 'MatKhauCu#1').canAccess, true, 'mật khẩu cũ vẫn dùng được');
    assert.equal(reopened.listUsers().length, 2, 'không mất tài khoản');
    // (3) thử lại sau lỗi: hoặc tiếp tục được trong hạn quyền, hoặc phải xác minh lại — nhưng chỉ commit đúng một lần
    let applied = 0; const apply = () => { applied++; resetNow(); };
    try { t.svc.consumeAndCommit(apply, NOW + 20); } catch (e) { assert.ok(['NO_GRANT', 'REPLAY_REJECTED', 'GRANT_EXPIRED'].includes(e.code), e.code); t.verify(r2, { now: NOW + 20 }); t.svc.consumeAndCommit(apply, NOW + 25); }
    assert.equal(applied, 1);
    acc.lock();
    const after = openAccount(profile);
    assert.throws(() => after.login('admin1', 'MatKhauCu#1'), /không đúng|đợi/);
    // (4) phản hồi đã commit không tái sử dụng
    rejects(() => t.verify(r2, { now: NOW + 30 }), ['REPLAY_REJECTED', 'NO_PENDING']);
    rejects(() => t.svc.consumeAndCommit(apply, NOW + 31), 'NO_GRANT');
    assert.equal(applied, 1);
    // (5) mật khẩu mới không hợp lệ bị chặn trước khi commit
    assert.throws(() => acc.checkNewPassword('   '), /Nhập mật khẩu/);
  } finally { fs.renameSync = realRename; rm(t.dir); }
});

crit('TC-50', 'Quên mật khẩu quản trị bản cài: recovery INSTALL_ADMIN đúng phạm vi; không cấp quyền nghiệp vụ công ty; COMPANY_ADMIN và INSTALL_ADMIN không dùng chéo', () => {
  const t = setup({ scope: 'INSTALL_ADMIN' });
  const userData = mk(), company = path.join(mk(), 'profile');
  try {
    const ia = openInstallAdmin(userData); ia.setup('instadmin', 'Inst#1'); ia.logout();
    const comp = openAccount(company); comp.enable('adminCty', 'Cty#1'); comp.lock();
    const compSha = sha(path.join(company, 'tai_khoan.json'));
    // phản hồi COMPANY_ADMIN không dùng cho yêu cầu INSTALL_ADMIN
    rejects(() => t.verify(t.sign({ scope: 'COMPANY_ADMIN', mst: '0101111111' })), 'WRONG_SCOPE');
    rejects(() => t.verify(t.sign({}), { scope: 'COMPANY_ADMIN', mst: '0101111111' }), 'WRONG_SCOPE');
    const ok = t.sign({ responseId: 'resp-install' });
    assert.equal(t.verify(ok).ok, true);
    const res = t.svc.consumeAndCommit(({ scope, accountId }) => { assert.equal(scope, 'INSTALL_ADMIN'); assert.equal(accountId, 'instadmin'); ia.resetPassword('Inst#2'); });
    assert.equal(res.scope, 'INSTALL_ADMIN');
    assert.throws(() => ia.login('instadmin', 'Inst#1'), /Sai thông tin/);
    ia.login('instadmin', 'Inst#2');
    assert.equal(ia.canAccessCompanyBusinessData(), false);
    assert.equal(comp.canAccess(), false, 'không mở nghiệp vụ công ty');
    assert.equal(sha(path.join(company, 'tai_khoan.json')), compSha);
    // chiều ngược lại: yêu cầu COMPANY_ADMIN không nhận phản hồi INSTALL_ADMIN
    const c = setup();
    try { rejects(() => c.verify(c.sign({ scope: 'INSTALL_ADMIN', mst: '' })), 'WRONG_SCOPE'); } finally { rm(c.dir); }
  } finally { rm(t.dir); rm(userData); rm(path.dirname(company)); }
});

crit('TC-60', 'Hai lần xác nhận đồng thời hoặc đổi/hủy yêu cầu giữa chừng: chỉ một giao dịch hợp lệ, không commit vào yêu cầu/ngữ cảnh khác', async () => {
  const t = setup();
  try {
    let applied = 0;
    const apply = () => { applied++; };
    const resp = t.sign({ responseId: 'resp-race' });
    t.verify(resp); t.verify(resp); // hai lần xác minh cùng một phản hồi (hai lần submit)
    const res = await Promise.allSettled([Promise.resolve().then(() => t.svc.consumeAndCommit(apply)), Promise.resolve().then(() => t.svc.consumeAndCommit(apply))]);
    assert.equal(res.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(res.filter(r => r.status === 'rejected').length, 1);
    assert.equal(applied, 1, 'chỉ áp dụng một lần');
    // đổi màn giữa xác minh và commit: yêu cầu mới thay thế → quyền cũ không còn
    t.renew(NOW + 40);
    t.verify(t.sign({ responseId: 'resp-a', issuedAt: NOW + 40, expiresAt: NOW + 640 }), { now: NOW + 40 });
    t.renew(NOW + 50); // người dùng tạo yêu cầu mới (đổi màn / làm lại)
    rejects(() => t.svc.consumeAndCommit(apply, NOW + 55), 'NO_GRANT');
    assert.equal(applied, 1, 'không commit khi yêu cầu đã bị thay');
    // hủy giữa chừng
    t.verify(t.sign({ responseId: 'resp-b', issuedAt: NOW + 50, expiresAt: NOW + 650 }), { now: NOW + 50 });
    t.svc.cancel();
    rejects(() => t.svc.consumeAndCommit(apply, NOW + 56), 'NO_GRANT');
    assert.equal(applied, 1);
  } finally { rm(t.dir); }
});

crit('TC-68', 'Journal/sổ tiêu thụ recovery hỏng hoặc quá giới hạn: fail closed, không áp dụng thay đổi, giữ tệp làm bằng chứng, không ghi ngoài thư mục hồ sơ', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'tc68-'));
  const t = setup(path.join(parent, 'profile'));
  try {
    const siblings = fs.readdirSync(parent).sort();
    const stable = f => fs.existsSync(path.join(parent, f)) && fs.statSync(path.join(parent, f)).isFile();
    const resp = t.sign({ responseId: 'resp-journal' });
    t.verify(resp);
    const journal = path.join(t.dir, 'hakr1-journal.json');
    const goodJournal = fs.readFileSync(journal, 'utf8');
    for (const junk of ['{khong-json', '[]', '"x"', 'null', JSON.stringify({ stage: 'VERIFIED' }), JSON.stringify({ stage: 'VERIFIED', requestId: t.req.requestId, responseId: 'r', scope: 'COMPANY_ADMIN', accountId: 'admin1', grantExpiresAt: 'vo-han' }),
      'x'.repeat(2 * 1024 * 1024), JSON.stringify({ stage: 'VERIFIED', requestId: '../../etc/passwd', path: '../../etc/passwd' })]) {
      fs.writeFileSync(journal, junk);
      assert.throws(() => t.svc.consumeAndCommit(() => assert.fail('không được áp dụng với journal hỏng')), e => ['NO_GRANT', 'JOURNAL_CORRUPT', 'CONSUMED_CORRUPT', 'GRANT_EXPIRED'].includes(e.code), junk.slice(0, 30));
      assert.equal(fs.readFileSync(journal, 'utf8'), junk, 'giữ nguyên tệp làm bằng chứng');
    }
    // sổ tiêu thụ hỏng: không coi như "chưa dùng" (không cho phát lại)
    fs.writeFileSync(journal, goodJournal);
    fs.writeFileSync(path.join(t.dir, 'hakr1-consumed.json'), '{hỏng');
    assert.throws(() => t.svc.consumeAndCommit(() => assert.fail('không được áp dụng')), e => ['JOURNAL_CORRUPT', 'CONSUMED_CORRUPT', 'REPLAY_REJECTED'].includes(e.code));
    assert.throws(() => t.verify(resp), e => ['JOURNAL_CORRUPT', 'CONSUMED_CORRUPT', 'REPLAY_REJECTED'].includes(e.code));
    // giới hạn kích thước payload
    rejects(() => t.verify(HAKRA1_PREFIX + 'A'.repeat(20000)), 'INVALID_FORMAT');
    const t2 = setup();
    try { rejects(() => t2.svc.createRequest({ ...t2.ctx, accountId: 'a'.repeat(20000), now: NOW }), 'PAYLOAD_TOO_LARGE'); } finally { rm(t2.dir); }
    // không tạo tệp nào ngoài thư mục hồ sơ
    assert.deepEqual(fs.readdirSync(parent).filter(stable).sort(), siblings.filter(stable));
    const names = fs.readdirSync(t.dir);
    assert.ok(names.every(n => /^hakr1-/.test(n)), names.join(','));
  } finally { rm(parent); }
});
