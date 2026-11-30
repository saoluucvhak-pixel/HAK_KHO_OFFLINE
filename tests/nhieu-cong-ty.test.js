'use strict';
// Nhiều công ty trên một máy: danh sách công ty + đường dẫn dữ liệu, giấy phép riêng từng công ty,
// và luồng "giấy phép khác công ty / chưa có dữ liệu → tạo mới, chọn thư mục lưu" (dữ liệu cũ giữ nguyên).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/license/protocol');
const L = require('../src/license');
const CT = require('../src/cong-ty');
const { makeIssuer, issue } = require('./helpers/hak-issuer');

const issuer = makeIssuer();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-nct-'));
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license', over.sub || ''), idDir: path.join(dir, 'license'), appRoot: path.join(__dirname, '..'), packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => ({ machineGuid: '12345678-ABCD-4EF0-8123-ABCDEF123456', board: 'B', uuid: 'U', disk: 'D' }), ...over });
}
async function activate(svc, company) {
  const s = await svc.pending(); const r = issue(issuer, s.wire, { company });
  await svc.submitResponse(r.code);
  return svc.submitSetup(Buffer.from(r.file));
}

test('Danh sách công ty: thêm / cập nhật theo MST, bỏ mục sai, nhớ công ty mở gần nhất', () => {
  const d1 = path.resolve(tmp()), d2 = path.resolve(tmp());
  const s = { congTy: [{ mst: '', dir: d1 }, { mst: '1', dir: 'tuong-doi' }, null, { mst: '0401447476', ten: 'A', dir: d1 }, { mst: '0401447476', ten: 'trùng', dir: d2 }] };
  assert.deepEqual(CT.list(s).map(c => c.mst), ['0401447476'], 'bỏ mục thiếu MST / đường dẫn tương đối / trùng');
  CT.upsert(s, { mst: '0312345678', ten: 'B', dir: d2 });
  assert.equal(CT.list(s).length, 2); assert.equal(s.congTyCuoi, '0312345678');
  CT.upsert(s, { mst: '0401447476', ten: 'A mới', dir: d2 }); // cùng MST → đổi đường dẫn, không thêm dòng
  assert.equal(CT.list(s).length, 2); assert.equal(CT.find(s, '0401447476').dir, d2);
  assert.equal(CT.preferred(s).mst, '0401447476');
  assert.equal(CT.needPicker(s), true);
  CT.remove(s, '0401447476'); assert.equal(CT.list(s).length, 1); assert.equal(CT.needPicker(s), false);
  assert.equal(CT.needPicker({ ...s, hoiCongTy: true }), true, 'menu "Đổi công ty" luôn hiện màn chọn');
  assert.throws(() => CT.upsert({}, { mst: '', dir: d1 }), /không hợp lệ/);
});

test('Thư mục tạo dữ liệu mới: phải ghi được và chưa có kho.sqlite; giấy phép mỗi công ty một thư mục riêng', () => {
  const d = tmp();
  assert.equal(CT.checkNewDir(path.join(d, 'moi', 'con')), null, 'tự tạo thư mục chưa có');
  fs.writeFileSync(path.join(d, 'kho.sqlite'), 'x');
  assert.match(CT.checkNewDir(d), /đã có dữ liệu/);
  assert.match(CT.checkNewDir('tuong-doi'), /không hợp lệ/);
  assert.notEqual(CT.licenseDir(d, '0401447476'), CT.licenseDir(d, '0312345678'));
  assert.ok(CT.licenseDir(d, '04/../01').startsWith(path.join(d, 'license', 'c-')) && !CT.licenseDir(d, '04/../01').includes('..'), 'MST lạ không thoát thư mục');
});

test('Bản cũ: giấy phép nằm thẳng trong license/ được chuyển vào thư mục riêng của công ty, không ghi đè', () => {
  const ud = tmp(), root = path.join(ud, 'license'); fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'license.json'), '{"a":1}'); fs.writeFileSync(path.join(root, 'clock.json'), '{}');
  assert.deepEqual(CT.migrateLegacyLicense(ud, '0401447476'), ['license.json']);
  assert.ok(fs.existsSync(path.join(CT.licenseDir(ud, '0401447476'), 'license.json')) && !fs.existsSync(path.join(root, 'license.json')));
  assert.ok(fs.existsSync(path.join(root, 'clock.json')), 'file dùng chung không bị chuyển');
  fs.writeFileSync(path.join(root, 'license.json'), '{"a":2}');
  assert.deepEqual(CT.migrateLegacyLicense(ud, '0401447476'), [], 'đã có giấy phép của công ty: không ghi đè');
});

test('Chưa mở dữ liệu nào (thêm công ty mới / cài lần đầu): nhập giấy phép → app hỏi nơi tạo dữ liệu; Hủy thì không nhận giấy phép', async () => {
  const dir = tmp(), asked = []; let data; // undefined = chưa có dữ liệu
  const svc = service(dir, { dataCompany: () => data, licenseDirFor: c => CT.licenseDir(dir, c.MST), onCompanyMismatch: async ({ company, data: d }) => { asked.push([company.MST, d]); if (asked.cancel) return false; data = null; return true; } });
  const s = await svc.pending(), r = issue(issuer, s.wire, { company: CTY_A }); await svc.submitResponse(r.code);
  asked.cancel = true;
  await assert.rejects(svc.submitSetup(Buffer.from(r.file)), e => e instanceof P.LicenseError && e.code === 'no-data');
  assert.ok(fs.existsSync(svc.files.pending) && !fs.existsSync(svc.files.license), 'Hủy: yêu cầu còn nguyên, chưa có giấy phép');
  asked.cancel = false;
  const out = await svc.submitSetup(Buffer.from(r.file));
  assert.equal(out.company.MST, '0401447476'); assert.deepEqual(asked.at(-1), ['0401447476', undefined]);
  assert.equal(svc.files.license, path.join(CT.licenseDir(dir, '0401447476'), 'license.json'), 'giấy phép lưu ở thư mục riêng của công ty');
  assert.ok(fs.existsSync(svc.files.license) && !fs.existsSync(path.join(dir, 'license', 'pending.json')), 'yêu cầu cũ đã xóa');
  assert.equal((await svc.check()).ok, true);
});

test('Giấy phép khác công ty của dữ liệu đang mở: hỏi tạo mới (cả khi cập nhật, không chỉ cài mới); giấy phép công ty cũ vẫn dùng được', async () => {
  const dir = tmp(); let bound = { mst: CTY_B.MST, ten: 'CÔNG TY B' }; const asked = [];
  // công ty B đã kích hoạt trước đó
  const svcB = service(dir, { dataCompany: () => bound, licenseDirFor: c => CT.licenseDir(dir, c.MST) });
  await activate(svcB, CTY_B);
  // nhập giấy phép của công ty A khi đang mở dữ liệu B
  const svcA = service(dir, { dataCompany: () => bound, licenseDirFor: c => CT.licenseDir(dir, c.MST), onCompanyMismatch: async ({ company, data }) => { asked.push([company.MST, data.mst]); bound = null; return true; } });
  const out = await activate(svcA, CTY_A);
  assert.deepEqual(asked, [['0401447476', '0312345678']]);
  assert.equal(out.company.MST, '0401447476');
  const dirs = fs.readdirSync(path.join(dir, 'license')).filter(n => n.startsWith('c-')).sort();
  assert.equal(dirs.length, 2, 'mỗi công ty một thư mục giấy phép');
  // giấy phép của B không bị đụng tới
  const v = await service(dir, { sub: path.join('c-' + CTY_B.MST), dataCompany: () => ({ mst: CTY_B.MST, ten: 'B' }) }).check();
  assert.equal(v.ok, true); assert.equal(v.company.MST, CTY_B.MST);
});

test('Cổng khởi động trong main.js: chọn công ty, nhớ đường dẫn, tạo mới theo giấy phép, nối đúng thứ tự', () => {
  const lf = t => t.replace(/\r\n/g, '\n');
  const main = lf(fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8'));
  assert.match(main, /Boot\.planStart\(\{ settings, enforced: true/);
  assert.match(main, /Launcher\.show\(\{ BrowserWindow, ipcMain, dialog, title: APP_NAME \+ ' – Chọn dữ liệu công ty' \}/);
  assert.match(main, /dataCompany: \(\) => store \? store\.getCompanyBinding\(\) : undefined/);
  assert.match(main, /licenseDirFor: c => CT\.licenseDir\(ud, c\.MST\)/);
  assert.match(main, /Boot\.registerCompany\(\{ userDataDir: ud, settings: PATHS\.readSettings\(ud\), company: passed\.company, dataDir: store\.dir/, 'đường dẫn dữ liệu được lưu khi cấp phép');
  assert.ok(main.indexOf('Boot.registerCompany(') > main.indexOf('bindLicensedCompany(passed.company)'), 'ghi nhớ sau khi gắn công ty thành công');
  assert.ok(main.lastIndexOf('account = openAccount(accountProfile || ud)') > main.indexOf('Boot.registerCompany(') && main.lastIndexOf('account = openAccount(accountProfile || ud)') < main.indexOf('  createWindow();\n  booting'), 'tài khoản mở sau khi biết công ty, trước cửa sổ chính');
  assert.match(main, /Đổi công ty \/ thêm công ty/);
  const ln = fs.readFileSync(path.join(__dirname, '..', 'src', 'launcher', 'launcher.html'), 'utf8');
  assert.match(ln, /script-src 'self'/); assert.ok(!/innerHTML/.test(fs.readFileSync(path.join(__dirname, '..', 'src', 'launcher', 'launcher.js'), 'utf8')), 'không dùng innerHTML với dữ liệu công ty');
});

const { openAccount } = require('../src/account');
const { Store } = require('../src/db');
const Boot = require('../src/boot');

test('Kế hoạch khởi động (boot.js): chọn đúng nhánh theo danh sách công ty và dữ liệu có sẵn', () => {
  const d1 = path.resolve(tmp()), d2 = path.resolve(tmp()), def = path.resolve(tmp());
  const none = () => false, has = () => true;
  assert.equal(Boot.planStart({ settings: {}, enforced: false, dataDir: def, fileExists: none }).kind, 'plain');
  assert.equal(Boot.planStart({ settings: {}, enforced: true, dataDir: def, fileExists: none }).kind, 'none');
  assert.equal(Boot.planStart({ settings: {}, enforced: true, dataDir: def, fileExists: has }).kind, 'legacy');
  const one = { congTy: [{ mst: '1', ten: 'A', dir: d1 }] };
  const p1 = Boot.planStart({ settings: one, enforced: true, dataDir: def, fileExists: has });
  assert.equal(p1.kind, 'single'); assert.equal(p1.dir, d1);
  assert.equal(Boot.planStart({ settings: { ...one, hoiCongTy: true }, enforced: true, dataDir: def, fileExists: has }).kind, 'pick');
  assert.equal(Boot.planStart({ settings: { congTy: [...one.congTy, { mst: '2', dir: d2 }] }, enforced: true, dataDir: def, fileExists: has }).kind, 'pick');
  const ud = tmp();
  assert.equal(Boot.licenseDirFor({ userDataDir: ud, entry: { mst: '1' } }), CT.licenseDir(ud, '1'));
  assert.equal(Boot.licenseDirFor({ userDataDir: ud, binding: { mst: '2' }, opened: true }), CT.licenseDir(ud, '2'));
  assert.equal(Boot.licenseDirFor({ userDataDir: ud, opened: true }), path.join(ud, 'license'));
  assert.equal(Boot.licenseDirFor({ userDataDir: ud, opened: false }), path.join(ud, 'license', 'them-moi'));
});

test('Hai công ty trên một máy: dữ liệu, giấy phép và TÀI KHOẢN tách riêng; tài khoản bản cũ thuộc công ty đầu tiên', async () => {
  const ud = tmp(), dA = path.join(tmp(), 'A'), dB = path.join(tmp(), 'B');
  // bản cũ: tài khoản + giấy phép nằm thẳng trong userData
  const legacy = openAccount(ud); await legacy.enable('admin-cu', 'matkhau-cu');
  fs.mkdirSync(path.join(ud, 'license'), { recursive: true }); fs.writeFileSync(path.join(ud, 'license', 'license.json'), '{}');
  assert.ok(fs.existsSync(path.join(ud, 'tai_khoan.json')));
  // công ty A đăng ký đầu tiên
  const regA = Boot.registerCompany({ userDataDir: ud, settings: {}, company: P.normalizeCompany(CTY_A), dataDir: dA, licenseDirUsed: path.join(ud, 'license') });
  assert.ok(!fs.existsSync(path.join(ud, 'tai_khoan.json')), 'tài khoản cũ đã chuyển đi');
  assert.ok(fs.existsSync(path.join(regA.accountDir, 'tai_khoan.json')) && fs.existsSync(path.join(regA.licenseDir, 'license.json')));
  // công ty B đăng ký sau: bắt đầu trống, không thừa hưởng tài khoản của A
  const regB = Boot.registerCompany({ userDataDir: ud, settings: regA.settings, company: P.normalizeCompany(CTY_B), dataDir: dB, licenseDirUsed: CT.licenseDir(ud, CTY_B.MST) });
  assert.notEqual(regA.accountDir, regB.accountDir);
  assert.equal(openAccount(regB.accountDir).status().mode, 'setup', 'B chưa có tài khoản');
  const a = openAccount(regA.accountDir);
  assert.equal(a.status().mode, 'account');
  assert.equal((await a.login('admin-cu', 'matkhau-cu')).ok !== false, true);
  const b = openAccount(regB.accountDir); await b.enable('ketoan-b', 'mk-cua-B');
  assert.equal(openAccount(regA.accountDir).status().mode, 'account');
  await assert.rejects(Promise.resolve().then(() => openAccount(regA.accountDir).login('ketoan-b', 'mk-cua-B')), /.*/, 'tài khoản của B không đăng nhập được vào A');
  // dữ liệu hai công ty độc lập, danh sách ghi đủ đường dẫn
  const sA = new Store(dA); await sA.open(); sA.applyLicensedCompany(P.normalizeCompany(CTY_A), { mode: 'new' }); sA.flush();
  const sB = new Store(dB); await sB.open(); sB.applyLicensedCompany(P.normalizeCompany(CTY_B), { mode: 'new' }); sB.flush();
  assert.equal(sA.getCompanyBinding().mst, CTY_A.MST); assert.equal(sB.getCompanyBinding().mst, CTY_B.MST);
  assert.deepEqual(CT.list(regB.settings).map(c => [c.mst, c.dir]).sort(), [[CTY_A.MST, dA], [CTY_B.MST, dB]].sort());
  assert.equal(Boot.planStart({ settings: regB.settings, enforced: true, dataDir: ud, fileExists: fs.existsSync }).kind, 'pick');
});

test('Chế độ chỉ xem khi giấy phép hết hạn: mọi IPC ghi dữ liệu đi qua chkW; nút đổi công ty có trong app', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  for (const ch of ['state:save', 'state:delta', 'backup:restore', 'bundle:apply', 'lt:restore', 'archive:write', 'archive:merge', 'ct:attach', 'ct:remove', 'ct:restore', 'dir:apply', 'dir:reset']) {
    const i = main.indexOf("ipcMain.handle('" + ch + "'"); assert.ok(i > 0, ch);
    assert.ok(main.slice(i, i + 220).includes('chkW(e)'), ch + ' phải chặn khi chỉ xem');
  }
  assert.match(main, /ipcMain\.handle\('company:switch'/);
  const shell = fs.readFileSync(path.join(__dirname, '..', 'renderer-src', 'shell.html'), 'utf8');
  assert.match(shell, /id="bCty"/);
});
