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
  assert.match(main, /CT\.needPicker\(settings\)/);
  assert.match(main, /Launcher\.show\(\{ BrowserWindow, ipcMain, dialog, title: APP_NAME \+ ' – Chọn dữ liệu công ty' \}/);
  assert.match(main, /dataCompany: \(\) => store \? store\.getCompanyBinding\(\) : undefined/);
  assert.match(main, /licenseDirFor: c => CT\.licenseDir\(ud, c\.MST\)/);
  assert.match(main, /CT\.upsert\(s3, \{ mst, ten: passed\.company\.TenCty, dir: store\.dir \}\)/, 'đường dẫn dữ liệu được lưu khi cấp phép');
  assert.ok(main.indexOf("CT.upsert(s3") > main.indexOf('bindLicensedCompany(passed.company)'), 'ghi nhớ sau khi gắn công ty thành công');
  assert.match(main, /Đổi công ty \/ thêm công ty/);
  const ln = fs.readFileSync(path.join(__dirname, '..', 'src', 'launcher', 'launcher.html'), 'utf8');
  assert.match(ln, /script-src 'self'/); assert.ok(!/innerHTML/.test(fs.readFileSync(path.join(__dirname, '..', 'src', 'launcher', 'launcher.js'), 'utf8')), 'không dùng innerHTML với dữ liệu công ty');
});
