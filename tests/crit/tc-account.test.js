'use strict';
// Bằng chứng theo tiêu chí TC: tài khoản / RBAC / khôi phục mật khẩu / quản trị bản cài (module account, install-admin, license service thật).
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
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678' };
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc-acc-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const T0 = Math.floor(Date.now() / 1000);
function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, ...over });
}
/** Luồng khôi phục của main.js: reset-request → reset-response → reset-setup → allowReset (chỉ khi mọi bước đạt). */
async function recoverFlow(svc, acc, company, opts = {}) {
  const q = await svc.resetPending(true);
  const r = issue(issuer, opts.wire || q.wire, { company, ...(opts.issue || {}) });
  await svc.resetSubmitResponse(opts.code || r.code);
  await svc.resetSubmitSetup(Buffer.from(r.file));
  acc.allowReset();
}
const withClock = async (offsetMs, fn) => { const real = Date.now; Date.now = () => real() + offsetMs; try { return await fn(); } finally { Date.now = real; } };

crit('TC-10', 'Vô hiệu/xóa/hạ quyền admin cuối cùng đang hoạt động bị LAST_ADMIN_PROTECTED (cả sau khi mở lại); admin đã khóa không được tính', () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin1', 'Pass#1');
    acc.addUser('nv', 'Pass#2', 'ENTRY');
    const f = path.join(dir, 'tai_khoan.json'), before = sha(f);
    const protectedOps = a => [() => a.setUserRole('admin1', 'ENTRY'), () => a.setUserRole('admin1', 'VIEW'), () => a.setUserDisabled('admin1', true), () => a.removeUser('admin1')];
    for (const op of protectedOps(acc)) assert.throws(op, e => e.code === 'LAST_ADMIN_PROTECTED');
    assert.equal(sha(f), before, 'tài khoản không đổi khi bị từ chối');
    // có admin thứ hai: khóa admin1 được; admin2 thành admin cuối
    acc.addUser('admin2', 'Pass#3', 'ADMIN');
    acc.lock(); acc.login('admin2', 'Pass#3');
    acc.setUserDisabled('admin1', true);
    for (const op of [() => acc.setUserRole('admin2', 'VIEW'), () => acc.setUserDisabled('admin2', true), () => acc.removeUser('admin2')]) assert.throws(op, e => e.code === 'LAST_ADMIN_PROTECTED');
    // khởi động lại: ràng buộc vẫn đúng
    const again = openAccount(dir); again.login('admin2', 'Pass#3');
    for (const op of [() => again.setUserRole('admin2', 'ENTRY'), () => again.setUserDisabled('admin2', true), () => again.removeUser('admin2')]) assert.throws(op, e => e.code === 'LAST_ADMIN_PROTECTED');
    assert.throws(() => again.login('admin1', 'Pass#1'), /không đúng/, 'admin đã khóa không đăng nhập được');
    // mở khóa admin1 rồi hạ quyền admin2 → được phép (vẫn còn admin hoạt động)
    again.setUserDisabled('admin1', false); again.setUserRole('admin2', 'ENTRY');
    const users = JSON.parse(fs.readFileSync(f, 'utf8')).users;
    assert.equal(users.filter(u => u.role === 'ADMIN' && !u.disabled).length, 1);
    // người không phải admin không thao tác được
    again.lock(); again.login('nv', 'Pass#2');
    assert.throws(() => again.setUserRole('nv', 'ADMIN'), /quản trị/);
    assert.throws(() => again.removeUser('admin1'), /quản trị/);
  } finally { rm(dir); }
});

crit('TC-32', 'Từ chế độ tài khoản sang một người dùng: cần đăng nhập admin + nhập lại mật khẩu; chưa đăng nhập/không phải admin/sai mật khẩu đều bị chặn và không đổi chế độ', async () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'Dung#1'); acc.addUser('xem', 'Xem#1', 'VIEW'); acc.addUser('nhap', 'Nhap#1', 'ENTRY');
    const f = path.join(dir, 'tai_khoan.json'), before = sha(f);
    acc.lock();
    assert.throws(() => acc.useSingle('admin', 'Dung#1'), /đăng nhập trước/, 'chưa đăng nhập');
    assert.throws(() => acc.stepUpVerify('Dung#1'), /Chưa đăng nhập/);
    for (const [u, p] of [['xem', 'Xem#1'], ['nhap', 'Nhap#1']]) { acc.lock(); acc.login(u, p); assert.throws(() => acc.useSingle(u, p), /quản trị/, u); }
    acc.lock(); acc.login('admin', 'Dung#1');
    assert.equal(acc.stepUpVerify('Dung#1'), true);
    assert.throws(() => acc.stepUpVerify('sai'), /không đúng/);
    await withClock(120000, () => assert.throws(() => acc.useSingle('admin', 'sai'), /không đúng/));
    assert.equal(acc.status().mode, 'account'); assert.equal(sha(f), before);
    // không có đường vòng bằng cách thử liên tiếp: sau lần sai, ngay cả mật khẩu đúng cũng phải chờ
    assert.throws(() => acc.useSingle('admin', 'Dung#1'), /đợi/);
    assert.equal(acc.status().mode, 'account');
    await withClock(600000, () => { acc.useSingle('admin', 'Dung#1'); });
    assert.equal(acc.status().mode, 'single');
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).mode, 'single');
    // chiều ngược lại: bật tài khoản từ chế độ một người dùng, rồi mở lại app vẫn yêu cầu đăng nhập
    const re = openAccount(dir); re.enable('admin', 'Moi#1'); const after = openAccount(dir);
    assert.equal(after.canAccess(), false); assert.equal(after.status().mode, 'account');
    assert.throws(() => re.enable('hack', 'x'), /đang dùng tài khoản/);
  } finally { rm(dir); }
});

crit('TC-33', 'Reset mật khẩu hồ sơ A bằng phản hồi recovery của hồ sơ B bị từ chối; không cấp quyền reset, không đổi tài khoản/chế độ của A', async () => {
  const dirA = mk(), dirB = mk();
  try {
    const accA = openAccount(path.join(dirA, 'profile')); accA.enable('adminA', 'MkA#1');
    const accB = openAccount(path.join(dirB, 'profile')); accB.enable('adminB', 'MkB#1');
    accA.lock(); accB.lock();
    const fa = path.join(dirA, 'profile', 'tai_khoan.json'), fb = path.join(dirB, 'profile', 'tai_khoan.json'), sa = sha(fa), sb = sha(fb);
    const svcA = service(dirA, { dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    const svcB = service(dirB, { dataCompany: () => ({ mst: CTY_B.MST, ten: CTY_B.TenCty }) });
    const qB = await svcB.resetPending(true); const respB = issue(issuer, qB.wire, { company: CTY_B });
    await svcA.resetPending(true);
    // (1) mã HAKA4 của B không dùng được ở A
    await assert.rejects(svcA.resetSubmitResponse(respB.code), e => e instanceof P.LicenseError && e.code === 'signature');
    assert.equal(accA.canReset(), false);
    // (2) HAK cấp nhầm công ty B cho đúng yêu cầu của A: bị chặn bởi MST của dữ liệu A
    await assert.rejects(recoverFlow(svcA, accA, CTY_B), e => e instanceof P.LicenseError && e.code === 'company-mismatch');
    assert.equal(accA.canReset(), false);
    assert.throws(() => accA.resetPassword('Moi#9'), /giấy phép HAK/);
    assert.equal(sha(fa), sa); assert.equal(sha(fb), sb);
    assert.equal(accA.status().mode, 'account');
    // đúng công ty: được phép
    await recoverFlow(svcA, accA, CTY_A);
    assert.equal(accA.canReset(), true);
    accA.resetPassword('Moi#9');
    assert.equal(sha(fb), sb, 'hồ sơ B không bị ảnh hưởng');
    assert.equal(accA.status().mode, 'account');
  } finally { rm(dirA); rm(dirB); }
});

crit('TC-39', 'Tệp bộ đếm khóa đăng nhập hỏng: fail closed (phải chờ), không reset âm thầm; tệp tài khoản hỏng: không mở, không ghi đè', async () => {
  for (const junk of ['{hỏng', '', '[]', '{"failures":"x","retryAt":1}', '{"failures":-3,"retryAt":5}', 'null']) {
    const dir = mk();
    try {
      openAccount(dir).enable('admin', 'Dung#1');
      fs.writeFileSync(path.join(dir, 'dang_nhap_sai.json'), junk);
      const acc = openAccount(dir);
      assert.throws(() => acc.login('admin', 'Dung#1'), /đợi/, 'mật khẩu đúng vẫn phải chờ khi bộ đếm hỏng: ' + JSON.stringify(junk));
      const persisted = JSON.parse(fs.readFileSync(path.join(dir, 'dang_nhap_sai.json'), 'utf8'));
      assert.ok(persisted.failures >= 1 && persisted.retryAt > Date.now(), 'mức chờ được ghi đè tệp hỏng');
      assert.throws(() => openAccount(dir).login('admin', 'Dung#1'), /đợi/, 'khởi động lại không xóa thời gian chờ');
      await withClock(20 * 60 * 1000, () => assert.equal(openAccount(dir).login('admin', 'Dung#1').canAccess, true));
      assert.equal(fs.existsSync(path.join(dir, 'dang_nhap_sai.json')), false, 'đăng nhập đúng sau thời gian chờ thì xóa bộ đếm');
    } finally { rm(dir); }
  }
  // không có tệp = chưa sai lần nào (không phạt oan)
  const dir = mk();
  try {
    openAccount(dir).enable('admin', 'Dung#1');
    assert.equal(openAccount(dir).login('admin', 'Dung#1').canAccess, true);
    // tệp cấu hình tài khoản hỏng: không âm thầm quay về chế độ không đăng nhập / thiết lập mới
    for (const bad of ['{hỏng', JSON.stringify({ mode: 'account', users: [{ username: 'a' }] }), JSON.stringify({ mode: 'khac' })]) {
      fs.writeFileSync(path.join(dir, 'tai_khoan.json'), bad);
      assert.throws(() => openAccount(dir), /Không đọc được cấu hình tài khoản/);
      assert.equal(fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8'), bad, 'không ghi đè tệp hỏng');
    }
  } finally { rm(dir); }
});

crit('TC-44', 'Quản trị bản cài không có admin hồ sơ: không truy cập nghiệp vụ công ty, không đụng tài khoản/dữ liệu hồ sơ, reset mật khẩu bản cài không mở dữ liệu', async () => {
  const userData = mk(), profile = path.join(mk(), 'profile'), data = mk();
  try {
    const st = new Store(data); await st.open('3.8.0'); st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    const company = openAccount(profile); company.enable('adminCty', 'Cty#1'); company.lock();
    const accSha = sha(path.join(profile, 'tai_khoan.json')), dbSha = sha(path.join(data, 'kho.sqlite'));
    const ia = openInstallAdmin(userData);
    ia.setup('instadmin', 'Inst#1'); ia.logout(); ia.login('instadmin', 'Inst#1');
    assert.equal(ia.isAuthenticated(), true);
    assert.equal(ia.canAccessCompanyBusinessData(), false);
    assert.equal(company.canAccess(), false); assert.equal(company.canWrite(), false); assert.equal(company.isAdmin(), false);
    assert.throws(() => company.listUsers(), /quản trị/);
    assert.throws(() => company.login('instadmin', 'Inst#1'), /không đúng/, 'thông tin quản trị bản cài không đăng nhập được hồ sơ công ty');
    assert.equal(fs.existsSync(path.join(userData, 'tai_khoan.json')), false, 'không tạo tài khoản công ty trong thư mục bản cài');
    // reset mật khẩu quản trị bản cài: thu hồi phiên, không mở dữ liệu công ty
    ia.resetPassword('Inst#2');
    assert.equal(ia.isAuthenticated(), false);
    assert.throws(() => ia.login('instadmin', 'Inst#1'), /Sai thông tin/);
    ia.login('instadmin', 'Inst#2');
    assert.equal(ia.canAccessCompanyBusinessData(), false);
    assert.equal(company.canAccess(), false);
    assert.equal(sha(path.join(profile, 'tai_khoan.json')), accSha);
    assert.equal(sha(path.join(data, 'kho.sqlite')), dbSha);
    // ngược lại: đăng nhập admin công ty không cấp quyền quản trị bản cài
    await withClock(30 * 60 * 1000, () => company.login('adminCty', 'Cty#1'));
    assert.equal(openInstallAdmin(userData).isAuthenticated(), false);
  } finally { rm(userData); rm(path.dirname(profile)); rm(data); }
});

crit('TC-49', 'Quên mật khẩu admin hồ sơ: recovery CapPhep hợp lệ đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại được; người dùng khác và dữ liệu giữ nguyên', async () => {
  const dir = mk(), data = mk();
  try {
    const st = new Store(data); await st.open('3.8.0'); st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    const dbSha = sha(path.join(data, 'kho.sqlite'));
    const acc = openAccount(dir); acc.enable('admin', 'MatKhauCu#1'); acc.addUser('nv', 'Nv#1', 'ENTRY'); acc.lock();
    const nvBefore = JSON.stringify(acc.listUsers && (acc.login('admin', 'MatKhauCu#1'), acc.listUsers())); acc.lock();
    const svc = service(dir, { dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    assert.equal(acc.canReset(), false);
    assert.throws(() => acc.resetPassword('MatKhauMoi#1'), /giấy phép HAK/);
    await recoverFlow(svc, acc, CTY_A);
    acc.checkNewPassword('MatKhauMoi#1');
    const status = acc.resetPassword('MatKhauMoi#1'); // không cần nhập mật khẩu cũ
    assert.equal(status.canAccess, true); assert.equal(status.username, 'admin');
    acc.lock();
    const re = openAccount(dir);
    assert.throws(() => re.login('admin', 'MatKhauCu#1'), /không đúng/);
    await withClock(30 * 60 * 1000, () => { assert.equal(re.login('admin', 'MatKhauMoi#1').canAccess, true); });
    assert.equal(JSON.stringify(re.listUsers()), nvBefore, 'danh sách tài khoản/vai trò giữ nguyên');
    assert.equal(re.accessDetails().isAdmin, true);
    assert.equal(sha(path.join(data, 'kho.sqlite')), dbSha, 'dữ liệu nghiệp vụ nguyên vẹn');
    assert.equal(fs.existsSync(svc.files.reset), false, 'yêu cầu đã dùng');
    assert.equal(re.canReset(), false, 'quyền reset dùng một lần');
  } finally { rm(dir); rm(data); }
});

crit('TC-54', 'Reset khi đang bị khóa đăng nhập hoặc license đã hết hạn: reset hợp lệ xóa khóa đích; không gia hạn, license vẫn hết hạn khi mở nghiệp vụ', async () => {
  const dir = mk();
  try {
    const svc = service(dir, { now: () => T0 + 10, dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    const act = await svc.pending(true); const lr = issue(issuer, act.wire, { company: CTY_A, issuedAt: T0 - 60, expiresAt: T0 + 100 });
    await svc.submitResponse(lr.code); await svc.submitSetup(Buffer.from(lr.file));
    const licSha = sha(svc.files.license);
    const acc = openAccount(dir); acc.enable('admin', 'Dung#1'); acc.lock();
    for (let i = 0; i < 4; i++) assert.throws(() => acc.login('admin', 'sai'), /không đúng|đợi/);
    assert.throws(() => acc.login('admin', 'Dung#1'), /đợi/, 'đang bị khóa');
    assert.ok(fs.existsSync(path.join(dir, 'dang_nhap_sai.json')));
    // license đã hết hạn (giờ = T0+500) nhưng recovery vẫn hợp lệ nếu HAK cấp phản hồi còn hạn
    const late = service(dir, { now: () => T0 + 500, dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    assert.equal((await late.check()).code, 'expired');
    const q = await late.resetPending(true);
    const rr = issue(issuer, q.wire, { company: CTY_A, issuedAt: T0 + 400, expiresAt: T0 + 400 + 3600 });
    await late.resetSubmitResponse(rr.code); await late.resetSubmitSetup(Buffer.from(rr.file)); acc.allowReset();
    acc.resetPassword('Moi#1');
    assert.equal(fs.existsSync(path.join(dir, 'dang_nhap_sai.json')), false, 'khóa của tài khoản đích được xóa sau commit');
    acc.lock();
    assert.equal(acc.login('admin', 'Moi#1').canAccess, true, 'đăng nhập ngay, không phải chờ');
    // không bypass license: sau reset vẫn hết hạn, file license không đổi, reset không ghi license
    const v = await late.check(); assert.equal(v.ok, false); assert.equal(v.code, 'expired');
    assert.equal(sha(late.files.license), licSha);
  } finally { rm(dir); }
});

crit('TC-55', 'Reset thành công: phiên đích được thu hồi và cấp phiên mới; tài khoản/vai trò khác không đổi; tài khoản bị khóa của đích được mở', () => {
  const dir = mk();
  try {
    const acc = openAccount(dir); acc.enable('admin', 'Cu#1'); acc.addUser('nv', 'Nv#1', 'ENTRY'); acc.addUser('xem', 'Xem#1', 'VIEW'); acc.addUser('admin2', 'A2#1', 'ADMIN');
    const sessionBefore = acc.accessDetails().sessionId;
    assert.ok(sessionBefore);
    const raw = () => JSON.parse(fs.readFileSync(path.join(dir, 'tai_khoan.json'), 'utf8')).users;
    const others = () => JSON.stringify(raw().filter(u => u.username !== 'admin'));
    const othersBefore = others();
    acc.lock();
    assert.equal(acc.accessDetails().sessionId, null, 'khóa màn hình thu hồi phiên');
    acc.allowReset(Date.now(), 'admin');
    acc.resetPassword('Moi#1');
    const d = acc.accessDetails();
    assert.ok(d.sessionId && d.sessionId !== sessionBefore, 'phiên mới, phiên cũ vô hiệu');
    assert.equal(d.username, 'admin');
    assert.equal(others(), othersBefore, 'tài khoản khác không đổi (salt, hash, vai trò, trạng thái)');
    const u = raw().find(x => x.username === 'admin'); assert.equal(u.role, 'ADMIN'); assert.equal(u.disabled, false);
    // reset chỉ nhắm đúng tài khoản được chỉ định, kể cả khi có nhiều admin
    acc.lock(); acc.allowReset(Date.now(), 'admin2'); const before2 = JSON.stringify(raw().filter(x => x.username !== 'admin2'));
    acc.resetPassword('Moi2#1');
    assert.equal(JSON.stringify(raw().filter(x => x.username !== 'admin2')), before2);
    assert.equal(acc.accessDetails().username, 'admin2');
    // tài khoản không phải admin không thể là đích reset
    acc.lock(); assert.throws(() => acc.allowReset(Date.now(), 'nv'), /Không tìm thấy tài khoản quản trị/);
  } finally { rm(dir); }
});
