'use strict';
// Quên mật khẩu quản trị → khôi phục bằng cấp phép HAK: chỉ khi đã xác minh yêu cầu HAK4 mới (chữ ký, đúng máy, còn hạn), dùng một lần,
// tài khoản và dữ liệu giữ nguyên, có nhật ký AUTH_RESET_BY_LICENSE.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/license/protocol');
const D = require('../src/license/device');
const L = require('../src/license');
const { openAccount } = require('../src/account');
const { Store } = require('../src/db');
const { makeIssuer, issue } = require('./helpers/hak-issuer');

const NOW = Math.floor(Date.now() / 1000);
const MACHINE = D.fingerprintFrom({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' });
const OTHER = D.fingerprintFrom({ machineGuid: 'FFFFFFFF-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-002' });
const issuer = makeIssuer();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-reset-'));
const REAL = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license'), appRoot: path.join(__dirname, '..'), packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => REAL, ...over });
}
const expectCode = async (p, code) => assert.rejects(p, e => e instanceof P.LicenseError && e.code === code, `cần lỗi "${code}"`);

test('Tài khoản: chưa được cấp quyền thì không đặt lại được; được cấp thì giữ tên đăng nhập, đổi mật khẩu, dùng một lần', () => {
  const dir = tmp(), a = openAccount(dir);
  a.enable('quanly', 'mat-khau-cu');
  const b = openAccount(dir); // máy khởi động lại: chưa đăng nhập
  assert.equal(b.canAccess(), false);
  assert.throws(() => b.resetPassword('mat-khau-moi'), /giấy phép HAK/);
  assert.equal(b.canReset(), false);
  b.allowReset();
  assert.equal(b.canReset(), true);
  assert.throws(() => b.resetPassword('   '), /Nhập mật khẩu/);
  const st = b.resetPassword('mat-khau-moi');
  assert.equal(st.mode, 'account'); assert.equal(st.username, 'quanly'); assert.equal(st.canAccess, true);
  assert.throws(() => b.resetPassword('lan-hai'), /giấy phép HAK/, 'quyền chỉ dùng một lần');
  const c = openAccount(dir); // đọc lại từ đĩa
  assert.throws(() => c.login('quanly', 'mat-khau-cu'), /không đúng/);
  fs.rmSync(path.join(dir, 'dang_nhap_sai.json'), { force: true }); // thời gian chờ sau lần sai nay lưu ra đĩa (bền qua khởi động lại): xóa để thử lần đăng nhập đúng ngay
  assert.equal(openAccount(dir).login('quanly', 'mat-khau-moi').canAccess, true);
  assert.ok(!fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8').includes('mat-khau-moi'), 'không lưu mật khẩu thô');
});

test('Tài khoản: quyền khôi phục hết hạn sau 10 phút và không áp dụng khi dùng 1 người', () => {
  const dir = tmp(), a = openAccount(dir); a.enable('quanly', 'x1');
  const b = openAccount(dir); const t0 = 1_000_000;
  b.allowReset(t0);
  assert.equal(b.canReset(t0 + 9 * 60 * 1000), true);
  assert.equal(b.canReset(t0 + 11 * 60 * 1000), false);
  assert.throws(() => b.resetPassword('moi', t0 + 11 * 60 * 1000), /hết hiệu lực/);
  const s = openAccount(tmp()); s.useSingle();
  assert.throws(() => s.allowReset(), /chưa bật đăng nhập/);
});

test('Khôi phục bằng cấp phép: đúng yêu cầu mới → hợp lệ một lần, yêu cầu bị hủy, không ghi giấy phép', async () => {
  const dir = tmp(), svc = service(dir);
  const a = await svc.resetPending();
  assert.ok(a.wire.startsWith('HAK4.') && a.purpose === 'reset');
  assert.equal((await svc.resetPending()).wire, a.wire, 'yêu cầu đang chờ được giữ lại');
  const b = await svc.resetPending(true);
  assert.notEqual(b.wire, a.wire, '"Tạo mã mới" cho yêu cầu khác');
  const r = issue(issuer, b.wire);
  await expectCode(svc.resetSubmitSetup(Buffer.from(r.file)), 'order'); // chưa nhập mã HAKA4
  await svc.resetSubmitResponse(r.code);
  const out = await svc.resetSubmitSetup(Buffer.from(r.file));
  assert.ok(out.ok && out.expiresAt > NOW);
  assert.equal(fs.existsSync(svc.files.reset), false, 'yêu cầu bị hủy sau khi dùng');
  assert.equal(fs.existsSync(svc.files.license), false, 'khôi phục không ghi / đổi giấy phép');
  await expectCode(svc.resetSubmitSetup(Buffer.from(r.file)), 'request'); // dùng lại phản hồi cũ → không còn yêu cầu chờ
});

test('Khôi phục: từ chối phản hồi của yêu cầu cũ, của lần kích hoạt, sai máy, hết hạn, bị sửa', async () => {
  const dir = tmp(), svc = service(dir);
  const act = await svc.pending(); const actResp = issue(issuer, act.wire); // phản hồi của LẦN KÍCH HOẠT
  const rs = await svc.resetPending();
  await expectCode(svc.resetSubmitResponse(actResp.code), 'signature'); // HAKA4 của kích hoạt không dùng được cho khôi phục
  const old = rs.wire; const rs2 = await svc.resetPending(true);
  await expectCode(svc.resetSubmitResponse(issue(issuer, old).code), 'signature'); // mã của yêu cầu đã thay
  const good = issue(issuer, rs2.wire);
  await svc.resetSubmitResponse(good.code);
  await expectCode(svc.resetSubmitSetup(Buffer.from(actResp.file)), 'request'); // file của yêu cầu khác
  await expectCode(svc.resetSubmitSetup(Buffer.from(issue(issuer, rs2.wire, { issuedAt: NOW - 7200, expiresAt: NOW - 60 }).file)), 'expired');
  const bad = JSON.parse(good.file); bad.body = bad.body.slice(0, -2) + 'AA';
  await expectCode(svc.resetSubmitSetup(Buffer.from(JSON.stringify(bad))), 'signature');
  assert.ok(fs.existsSync(svc.files.reset), 'phản hồi sai không làm mất yêu cầu đang chờ');
  const other = issue(makeIssuer(), rs2.wire); // HAK giả (khóa khác)
  await expectCode(svc.resetSubmitResponse(other.code), 'signature');
  // yêu cầu tạo cho máy khác (file bị chép sang)
  const foreign = P.newSession(L.PRODUCT, OTHER); const f = JSON.parse(fs.readFileSync(svc.files.reset, 'utf8'));
  fs.writeFileSync(svc.files.reset, JSON.stringify({ ...f, wire: foreign.wire, secret: foreign.secret, unlocked: true, unlock: issue(issuer, foreign.wire).code }));
  await expectCode(svc.resetSubmitSetup(Buffer.from(issue(issuer, foreign.wire).file)), 'identity');
});

test('Khôi phục: yêu cầu quá 14 ngày hoặc thuộc lần cài khác thì tự tạo yêu cầu mới', async () => {
  const dir = tmp(); let t = NOW; const svc = service(dir, { now: () => t });
  const a = await svc.resetPending();
  t = NOW + 15 * 86400;
  assert.notEqual((await svc.resetPending()).wire, a.wire);
  const marker = path.join(dir, 'hak-install-id.txt'); fs.writeFileSync(marker, 'AAAAAAAAAAAAAAAAAAAA');
  const b = await service(dir, { now: () => t }).resetPending();
  fs.writeFileSync(marker, 'BBBBBBBBBBBBBBBBBBBB');
  assert.notEqual((await service(dir, { now: () => t }).resetPending()).wire, b.wire, 'cài lại → yêu cầu mới');
});

test('Nhật ký: appendAudit ghi AUTH_RESET_BY_LICENSE vào nhật ký, không đụng dữ liệu khác, còn sau khi mở lại', async () => {
  const dir = tmp(), st = new Store(dir); await st.open();
  st.save({ phieu: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 2 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  st.appendAudit({ at: '29/11/2026, 14:00:00', action: 'AUTH_RESET_BY_LICENSE', id: null, detail: 'Đặt lại mật khẩu quản trị bằng cấp phép HAK' });
  const st2 = new Store(dir); await st2.open(); const s = st2.load();
  assert.equal(s.phieu.length, 1); assert.equal(s.phieu[0].mt, 2);
  const l = s.log.find(x => x.action === 'AUTH_RESET_BY_LICENSE');
  assert.ok(l && /cấp phép HAK/.test(l.detail));
});

test('Giao diện + IPC: nút "Quên mật khẩu quản trị" ở màn đăng nhập; xử lý chỉ chạy khi chưa đăng nhập; preload khai báo đủ kênh', () => {
  const root = path.join(__dirname, '..');
  const ui = fs.readFileSync(path.join(root, 'renderer-src/modules/account-ui.js'), 'utf8');
  assert.match(ui, /id="account_forgot">Quên mật khẩu quản trị/);
  for (const k of ['accountResetRequest', 'accountResetResponse', 'accountResetSetup', 'accountResetPassword']) assert.match(ui, new RegExp(k));
  const pre = fs.readFileSync(path.join(root, 'src/preload.js'), 'utf8'), main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  for (const ch of ['reset-request', 'reset-response', 'reset-setup', 'reset-password']) { assert.ok(pre.includes("'account:" + ch + "'"), ch + ' preload'); assert.ok(main.includes("'account:" + ch + "'"), ch + ' main'); }
  assert.match(main, /const resetGate = e => \{ checkSender\(e\); if \(account\.status\(\)\.mode !== 'account' \|\| account\.canAccess\(\)\) throw/);
  assert.match(main, /store\.appendAudit\(\{[^}]*AUTH_RESET_BY_LICENSE[\s\S]{0,400}return account\.resetPassword\(password\)/, 'ghi nhật ký trước khi đổi mật khẩu');
  assert.ok(fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8').includes('account_forgot'), 'index.html đã build lại');
});

test('Đăng nhập sai nhiều lần: thời gian chờ tăng dần; tải lại cửa sổ hủy quyền khôi phục; kiểm tra mật khẩu mới trước khi ghi nhật ký', () => {
  const dir = tmp(), a = openAccount(dir); a.enable('quanly', 'dung');
  const b = openAccount(dir); let t = Date.now();
  const realNow = Date.now; let clock = t; Date.now = () => clock;
  try {
    const wait = [];
    for (let i = 0; i < 4; i++) { assert.throws(() => b.login('quanly', 'sai'), /không đúng/); const before = clock; clock += 500; assert.throws(() => b.login('quanly', 'dung'), /đợi/); clock = before + 1000 * 2 ** i + 1; wait.push(i); }
    assert.equal(b.login('quanly', 'dung').canAccess, true, 'đúng mật khẩu sau khi hết thời gian chờ');
  } finally { Date.now = realNow; }
  const c = openAccount(dir); c.allowReset(); c.lock();
  assert.equal(c.canReset(), false, 'lock() hủy quyền khôi phục');
  assert.throws(() => c.checkNewPassword('  '), /Nhập mật khẩu/);
  assert.doesNotThrow(() => c.checkNewPassword('ok'));
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8');
  assert.match(main, /account\.checkNewPassword\(password\);[\s\S]{0,200}store\.appendAudit/, 'kiểm tra mật khẩu trước khi ghi nhật ký');
  assert.match(main, /if \(!gotInstanceLock\) return;/, 'bản chạy thứ hai không khởi động tiếp');
  assert.match(main, /\(!app\.isPackaged && process\.env\.KHO_TEST_PDF\)/, 'KHO_TEST_PDF chỉ ở bản chưa đóng gói');
});
