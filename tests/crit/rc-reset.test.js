'use strict';
// Bằng chứng RC-20, RC-31..34, RC-40, RC-41, RC-44, RC-47..50: reset mật khẩu admin bằng recovery HAK V4 (dịch vụ license + account + install-admin thật, khóa QA).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');
const L = require('../../src/license');
const { openAccount } = require('../../src/account');
const { openInstallAdmin } = require('../../src/install-admin');
const { Store } = require('../../src/db');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const CTY = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476' };
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-reset-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const T0 = Math.floor(Date.now() / 1000);
function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, dataCompany: () => ({ mst: CTY.MST, ten: CTY.TenCty }), ...over });
}
async function recoverFlow(svc, acc, target) {
  const q = await svc.resetPending(true);
  const r = issue(issuer, q.wire, { company: CTY });
  await svc.resetSubmitResponse(r.code); await svc.resetSubmitSetup(Buffer.from(r.file));
  acc.allowReset(Date.now(), target);
}
const withClock = async (ms, fn) => { const real = Date.now; Date.now = () => real() + ms; try { return await fn(); } finally { Date.now = real; } };
const SALT = 30 * 60 * 1000;

crit(['RC-31', 'RC-32'], 'Reset admin hợp lệ qua recovery V4: mật khẩu mới đăng nhập được, mật khẩu cũ không còn hoạt động (kể cả sau mở lại từ đĩa)', async () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'Cu#1'); acc.lock();
    const svc = service(dir);
    await recoverFlow(svc, acc, 'admin');
    acc.resetPassword('Moi#1'); acc.lock();
    const re = openAccount(dir);
    assert.throws(() => re.login('admin', 'Cu#1'), /không đúng/, 'mật khẩu cũ bị từ chối');
    await withClock(SALT, () => assert.equal(re.login('admin', 'Moi#1').canAccess, true));
    assert.ok(!fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8').includes('Moi#1'));
  } finally { rm(dir); }
});

crit('RC-33', 'Mật khẩu mới không hợp lệ (rỗng/chỉ khoảng trắng): ném lỗi, không commit, mật khẩu cũ vẫn dùng được, quyền reset còn để nhập lại', () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'Cu#1'); acc.lock();
    const file = path.join(dir, 'tai_khoan.json'), before = sha(file);
    acc.allowReset(Date.now(), 'admin');
    for (const bad of ['', '   ']) {
      assert.throws(() => acc.resetPassword(bad), /Nhập mật khẩu|mật khẩu/i);
      assert.throws(() => acc.checkNewPassword(bad));
    }
    assert.equal(sha(file), before, 'file tài khoản không đổi');
    assert.equal(acc.canReset(), true, 'quyền chưa bị tiêu');
    assert.equal(acc.canAccess(), false, 'chưa vào được nghiệp vụ');
    acc.resetPassword('Moi#1');
    assert.notEqual(sha(file), before);
  } finally { rm(dir); }
});

crit('RC-34', 'Giao diện reset (Chrome thật): nhập lại mật khẩu không khớp -> báo lỗi và KHÔNG gọi accountResetPassword; khớp thì mới gọi', async () => {
  const { chromium } = require('playwright-core');
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await (await b.newContext()).newPage();
    await page.addInitScript(() => {
      window.__calls = [];
      const base = { accountStatus: async () => ({ mode: 'account', canAccess: false, username: null }),
        accountResetRequest: async () => ({ request: 'HAK4.TEST', unlocked: false, machine: 'm' }),
        accountResetResponse: async () => ({ ok: true }), accountResetSetup: async () => ({ ok: true, expiresAt: 9999999999 }),
        accountResetPassword: async p => { window.__calls.push(['reset', p]); return { mode: 'account', canAccess: true }; },
        onMenu() {}, onFlush() {}, onCtProgress() {}, onNotice() {} };
      window.native = new Proxy(base, { get: (t, k) => (k in t ? t[k] : async () => ({})) });
    });
    await page.goto('file://' + path.join(ROOT, 'src/renderer/index.html'));
    await page.waitForSelector('#account_forgot', { timeout: 10000 });
    await page.click('#account_forgot'); await page.waitForSelector('#reset_file');
    await page.fill('#reset_code', 'HAKA4.x'); await page.click('#reset_file'); await page.waitForSelector('#reset_pw');
    await page.fill('#reset_pw', 'abc'); await page.fill('#reset_pw2', 'abd'); await page.click('button[type=submit]');
    assert.match(await page.textContent('[role=alert]'), /chưa khớp/);
    assert.deepEqual(await page.evaluate(() => window.__calls.filter(c => c[0] === 'reset')), [], 'không gọi IPC khi không khớp');
    await page.fill('#reset_pw2', 'abc'); await page.click('button[type=submit]'); await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.__calls.filter(c => c[0] === 'reset')), [['reset', 'abc']]);
  } finally { await b.close(); }
});

crit(['RC-40', 'RC-50'], 'Reset tài khoản A: tài khoản B không đổi (salt, hash, vai trò, trạng thái); dữ liệu nghiệp vụ (kho.sqlite) nguyên vẹn byte-for-byte', async () => {
  const dir = mk(), data = mk();
  try {
    const st = new Store(data); await st.open('3.8.0');
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    const dbSha = sha(path.join(data, 'kho.sqlite'));
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.addUser('admin2', 'B#1', 'ADMIN'); acc.addUser('nv', 'N#1', 'ENTRY'); acc.lock();
    const users = () => JSON.parse(fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8')).users;
    const others = () => JSON.stringify(users().filter(u => u.username !== 'admin'));
    const before = others();
    await recoverFlow(service(dir), acc, 'admin');
    acc.resetPassword('A#2');
    assert.equal(others(), before);
    assert.notEqual(JSON.stringify(users().find(u => u.username === 'admin')), undefined);
    assert.equal(sha(path.join(data, 'kho.sqlite')), dbSha);
  } finally { rm(dir); rm(data); }
});

crit('RC-41', 'Verify recovery thành công nhưng chưa đổi mật khẩu: chưa vào nghiệp vụ (canAccess/canWrite/isAdmin đều false)', async () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.lock();
    await recoverFlow(service(dir), acc, 'admin');
    assert.equal(acc.canReset(), true);
    assert.equal(acc.canAccess(), false); assert.equal(acc.canWrite(), false); assert.equal(acc.isAdmin(), false);
    assert.equal(acc.status().canAccess, false);
  } finally { rm(dir); }
});

crit(['RC-20'], 'HAKA4 kích hoạt thông thường không dùng để reset: bị từ chối (signature), không cấp quyền reset', async () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.lock();
    const svc = service(dir);
    const act = await svc.pending(); const actResp = issue(issuer, act.wire, { company: CTY });
    await svc.resetPending(true);
    await assert.rejects(svc.resetSubmitResponse(actResp.code), e => e instanceof P.LicenseError && e.code === 'signature');
    await assert.rejects(svc.resetSubmitSetup(Buffer.from(actResp.file)));
    assert.equal(acc.canReset(), false);
    assert.throws(() => acc.resetPassword('X#1'), /giấy phép HAK/);
  } finally { rm(dir); }
});

crit('RC-44', 'Reset khi license đã hết hạn: reset được, nhưng không gia hạn/bypass (license.json không đổi, check vẫn expired)', async () => {
  const dir = mk();
  try {
    const svc = service(dir, { now: () => T0 + 10 });
    const act = await svc.pending(true); const lr = issue(issuer, act.wire, { company: CTY, issuedAt: T0 - 60, expiresAt: T0 + 100 });
    await svc.submitResponse(lr.code); await svc.submitSetup(Buffer.from(lr.file));
    const licSha = sha(svc.files.license);
    const late = service(dir, { now: () => T0 + 500 });
    assert.equal((await late.check()).code, 'expired');
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.lock();
    const q = await late.resetPending(true); const rr = issue(issuer, q.wire, { company: CTY, issuedAt: T0 + 400, expiresAt: T0 + 4000 });
    await late.resetSubmitResponse(rr.code); await late.resetSubmitSetup(Buffer.from(rr.file)); acc.allowReset(Date.now(), 'admin');
    acc.resetPassword('Moi#1');
    assert.equal(sha(late.files.license), licSha);
    const v = await late.check(); assert.equal(v.ok, false); assert.equal(v.code, 'expired');
  } finally { rm(dir); }
});

crit(['RC-47', 'LC-19'], 'Reset mật khẩu Install Admin: thu hồi phiên, đăng nhập bằng mật khẩu mới, KHÔNG mở nghiệp vụ công ty và không đụng tài khoản/dữ liệu hồ sơ', () => {
  const userData = mk(), profile = mk();
  try {
    const company = openAccount(profile); company.enable('adminCty', 'Cty#1'); company.lock();
    const accSha = sha(path.join(profile, 'tai_khoan.json'));
    const ia = openInstallAdmin(userData); ia.setup('inst', 'Inst#1'); ia.logout(); ia.login('inst', 'Inst#1');
    assert.equal(ia.canAccessCompanyBusinessData(), false);
    ia.resetPassword('Inst#2');
    assert.equal(ia.isAuthenticated(), false);
    assert.throws(() => ia.login('inst', 'Inst#1'), /Sai thông tin/);
    ia.login('inst', 'Inst#2');
    assert.equal(ia.canAccessCompanyBusinessData(), false);
    assert.equal(company.canAccess(), false);
    assert.equal(sha(path.join(profile, 'tai_khoan.json')), accSha);
  } finally { rm(userData); rm(profile); }
});

crit('RC-48', 'Reset không đổi account mode: vẫn là mode account, tên đăng nhập và vai trò giữ nguyên', async () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.lock();
    const m = () => JSON.parse(fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8')).mode;
    const before = m();
    await recoverFlow(service(dir), acc, 'admin');
    const st = acc.resetPassword('Moi#1');
    assert.equal(st.mode, 'account'); assert.equal(m(), before); assert.equal(st.username, 'admin'); assert.equal(openAccount(dir).status().mode, 'account');
  } finally { rm(dir); }
});

crit(['RC-49', 'LC-18'], 'Reset không đổi license: license.json giống hệt byte-for-byte trước/sau; reset không ghi giấy phép', async () => {
  const dir = mk();
  try {
    const svc = service(dir, { now: () => T0 + 10 });
    const act = await svc.pending(true); const lr = issue(issuer, act.wire, { company: CTY, issuedAt: T0 - 60, expiresAt: T0 + 86400 * 30 });
    await svc.submitResponse(lr.code); await svc.submitSetup(Buffer.from(lr.file));
    const before = sha(svc.files.license);
    const acc = openAccount(dir); acc.enable('admin', 'A#1'); acc.lock();
    await recoverFlow(svc, acc, 'admin'); acc.resetPassword('Moi#1');
    assert.equal(sha(svc.files.license), before);
    assert.equal((await svc.check()).ok, true);
  } finally { rm(dir); }
});
