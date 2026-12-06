'use strict';
// Thông tin công ty lấy từ giấy phép HAK; dữ liệu trên máy gắn với một mã số thuế. Sai mã số thuế → không mở app (và không đặt lại mật khẩu), báo rõ lý do.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/license/protocol');
const L = require('../src/license');
const { Store } = require('../src/db');
const { openAccount } = require('../src/account');
const { makeIssuer, issue } = require('./helpers/hak-issuer');

const issuer = makeIssuer();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-cty-'));
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A, Đà Nẵng', MST: '0401447476', SDT: '0236 111', DiaChiThuMua: 'Quế Sơn', MaHS: '4401', NhaMay: 'Nhà máy A' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
function service(dir, dataCompany = () => null, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license'), appRoot: path.join(__dirname, '..'), packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => ({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' }), dataCompany, ...over });
}
async function activate(svc, company) {
  const s = await svc.pending(); const r = issue(issuer, s.wire, { company });
  await svc.submitResponse(r.code);
  return svc.submitSetup(Buffer.from(r.file));
}
const lic = (p, code) => assert.rejects(p, e => e instanceof P.LicenseError && e.code === code, `cần lỗi "${code}"`);

test('Mã số thuế chuẩn hóa: bỏ khoảng trắng / dấu chấm, gạch nối Unicode về "-", so sánh đúng', () => {
  assert.equal(P.normalizeMst(' 0401 447.476 '), '0401447476');
  assert.equal(P.normalizeMst('0401447476–001'), '0401447476-001');
  assert.equal(P.normalizeMst(null), '');
  assert.deepEqual(Object.keys(P.normalizeCompany({ MST: '1', Khac: 'x' })).sort(), [...P.COMPANY_FIELDS].sort());
});

test('Kích hoạt: thông tin công ty đọc từ file đã ký, lưu cùng giấy phép và đọc lại được mỗi lần mở', async () => {
  const dir = tmp(), svc = service(dir);
  const out = await activate(svc, CTY_A);
  assert.equal(out.company.TenCty, 'CÔNG TY A'); assert.equal(out.company.MST, '0401447476');
  const v = await service(dir).check();
  assert.ok(v.ok && v.company.TenCty === 'CÔNG TY A' && v.company.NhaMay === 'Nhà máy A' && v.company.MaHS === '4401');
  const rec = JSON.parse(fs.readFileSync(svc.files.license, 'utf8'));
  assert.ok(!JSON.stringify(rec).includes('CÔNG TY A'), 'tên công ty không nằm thô trong file giấy phép (chỉ trong phần đã mã hóa)');
});

test('Giấy phép không có tên công ty / mã số thuế bị từ chối khi kích hoạt; yêu cầu còn nguyên để HAK cấp lại', async () => {
  const dir = tmp(), svc = service(dir);
  const s = await svc.pending(); const r = issue(issuer, s.wire, { company: {} });
  await svc.submitResponse(r.code);
  await lic(svc.submitSetup(Buffer.from(r.file)), 'company-missing');
  assert.ok(fs.existsSync(svc.files.pending) && !fs.existsSync(svc.files.license));
  const again = issue(issuer, s.wire, { company: CTY_A }); // cùng mã yêu cầu, HAK cấp lại có công ty
  await svc.submitResponse(again.code);
  assert.ok((await svc.submitSetup(Buffer.from(again.file))).ok);
});

test('Giấy phép cũ (cấp trước khi có thông tin công ty) không còn mở được app: đề nghị cấp lại', async () => {
  const dir = tmp(), svc = service(dir);
  await activate(svc, CTY_A);
  const rec = JSON.parse(fs.readFileSync(svc.files.license, 'utf8')); delete rec.secret; // bản ghi định dạng cũ không có khóa đọc công ty
  fs.writeFileSync(svc.files.license, JSON.stringify(rec));
  const v = await svc.check();
  assert.equal(v.ok, false); assert.equal(v.code, 'company-missing'); assert.match(v.message, /xin HAK cấp lại/);
});

test('Dữ liệu đã gắn công ty A: giấy phép của công ty B bị từ chối và nêu rõ cả hai công ty + mã số thuế', async () => {
  const dir = tmp();
  const svc = service(dir, () => ({ mst: '0401447476', ten: 'CÔNG TY A' }));
  const s = await svc.pending(); const r = issue(issuer, s.wire, { company: CTY_B });
  await svc.submitResponse(r.code);
  const err = await svc.submitSetup(Buffer.from(r.file)).catch(e => e);
  assert.ok(err instanceof P.LicenseError && err.code === 'company-mismatch');
  for (const t of ['CÔNG TY B', '0312345678', 'CÔNG TY A', '0401447476', 'xin HAK cấp lại']) assert.ok(err.message.includes(t), t);
  assert.ok(fs.existsSync(svc.files.pending) && !fs.existsSync(svc.files.license), 'không ghi giấy phép sai công ty');
  // giấy phép đúng công ty A (cùng yêu cầu): nhận
  const ok = issue(issuer, s.wire, { company: { ...CTY_A, DiaChi: 'Địa chỉ mới' } });
  await svc.submitResponse(ok.code);
  assert.equal((await svc.submitSetup(Buffer.from(ok.file))).company.DiaChi, 'Địa chỉ mới', 'đổi địa chỉ nhưng cùng mã số thuế → hợp lệ (cập nhật)');
});

test('Mở app: giấy phép công ty A nhưng dữ liệu sau này gắn công ty B (vd. khôi phục dữ liệu của công ty khác) → không mở, nêu lý do', async () => {
  const dir = tmp(); let bound = null;
  const svc = service(dir, () => bound);
  await activate(svc, CTY_A);
  assert.ok((await svc.check()).ok);
  bound = { mst: '0312345678', ten: 'CÔNG TY B' };
  const v = await svc.check();
  assert.equal(v.ok, false); assert.equal(v.code, 'company-mismatch');
  assert.match(v.message, /CÔNG TY A.*0401447476.*CÔNG TY B.*0312345678/s);
  bound = { mst: '0401 447.476', ten: 'viết khác' }; // cùng mã số thuế, khác cách viết → vẫn hợp lệ
  assert.ok((await svc.check()).ok);
});

test('Khôi phục mật khẩu: file cấp phép phải cùng mã số thuế với dữ liệu; sai thì không đặt lại và giữ yêu cầu để HAK cấp lại', async () => {
  const dir = tmp(); const svc = service(dir, () => ({ mst: '0401447476', ten: 'CÔNG TY A' }));
  const req = await svc.resetPending(true);
  const bad = issue(issuer, req.wire, { company: CTY_B });
  await svc.resetSubmitResponse(bad.code);
  await lic(svc.resetSubmitSetup(Buffer.from(bad.file)), 'company-mismatch');
  assert.ok(fs.existsSync(svc.files.reset), 'yêu cầu còn để HAK cấp lại đúng công ty');
  const good = issue(issuer, req.wire, { company: CTY_A });
  await svc.resetSubmitResponse(good.code);
  assert.equal((await svc.resetSubmitSetup(Buffer.from(good.file))).company.MST, '0401447476');
  assert.equal(fs.existsSync(svc.files.reset), false);
  const none = issue(issuer, (await svc.resetPending(true)).wire, { company: {} });
  await svc.resetSubmitResponse(none.code);
  await lic(svc.resetSubmitSetup(Buffer.from(none.file)), 'company-missing');
});

test('Kho dữ liệu: gắn công ty một lần, đồng bộ thông tin công ty vào cấu hình đơn vị, cập nhật khi cấp lại cùng mã số thuế', async () => {
  const dir = tmp(), st = new Store(dir); await st.open();
  assert.equal(st.getCompanyBinding(), null); assert.equal(st.hasBusinessData(), false);
  st.save({ phieu: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 1 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], company: { tat: 'XYZ', giamDoc: 'Nguyễn Văn A', ten: 'Tên cũ' } });
  assert.equal(st.hasBusinessData(), true);
  const r1 = st.applyLicensedCompany(P.normalizeCompany(CTY_A), { mode: 'new' });
  assert.deepEqual([r1.changed, r1.firstBind], [true, true]);
  assert.equal(st.getCompanyBinding().mst, '0401447476');
  let s = new Store(dir); await s.open(); const c = s.load().company;
  assert.equal(c.ten, 'CÔNG TY A'); assert.equal(c.mst, '0401447476'); assert.equal(c.diaChi, '1 Đường A, Đà Nẵng');
  assert.equal(c.nhaMay, undefined, 'trường chỉ có ở công cụ cấp phép (SĐT, thu mua, mã HS, nhà máy) không đưa vào cấu hình đơn vị của app');
  assert.equal(c.tat, 'XYZ'); assert.equal(c.giamDoc, 'Nguyễn Văn A', 'trường người dùng tự nhập được giữ nguyên');
  assert.equal(s.load().phieu.length, 1, 'dữ liệu nghiệp vụ không đổi');
  assert.equal(s.applyLicensedCompany(P.normalizeCompany(CTY_A), { mode: 'update' }).changed, false, 'không đổi gì thì không ghi');
  const r2 = s.applyLicensedCompany(P.normalizeCompany({ ...CTY_A, DiaChi: 'Địa chỉ mới' }), { mode: 'update' });
  assert.deepEqual([r2.changed, r2.firstBind], [true, false]);
  s = new Store(dir); await s.open(); assert.equal(s.load().company.diaChi, 'Địa chỉ mới');
});

test('Tích hợp app: gắn công ty khi mở, hỏi trước khi gắn dữ liệu cũ, bộ cài ghi chế độ cài mới / cập nhật, giao diện khóa trường công ty', () => {
  const root = path.join(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(main, /dataCompany: \(\) => store\.getCompanyBinding\(\)/);
  assert.match(main, /if \(!passed\.skipped && !bindLicensedCompany\(passed\.company\)\) \{ app\.quit\(\); return; \}/);
  assert.match(main, /hak-install-mode\.txt/);
  assert.match(main, /CC\.assess\(\{ binding, old, company, hasData: store\.hasBusinessData\(\), mode \}\)/);
  assert.match(main, /a\.action === 'confirm'/);
  assert.match(main, /COMPANY_BOUND_BY_LICENSE/);
  const nsh = fs.readFileSync(path.join(root, 'build/hak-license.nsh'), 'utf8');
  assert.match(nsh, /hak-install-mode\.txt/); assert.match(nsh, /HakModePage/);
  const ui = fs.readFileSync(path.join(root, 'renderer-src/modules/view-cai-dat.js'), 'utf8');
  assert.match(ui, /readonly aria-readonly="true"/); assert.match(ui, /id="lic_renew"/);
  assert.match(fs.readFileSync(path.join(root, 'renderer-src/modules/bao-cao-in.js'), 'utf8'), /const CO_LICENSED = \['ten', 'mst', 'diaChi'\];/);
  // các trường còn lại của cấu hình đơn vị vẫn sửa tay: không nằm trong danh sách khóa
  for (const k of ['noiLap', 'nguoiLap', 'keToan', 'giamDoc', 'tat', 'mau1', 'mau2']) assert.ok(!/const CO_LICENSED = [^;]*'" + k + "'/.test(fs.readFileSync(path.join(root, 'renderer-src/modules/bao-cao-in.js'), 'utf8')), k);
});

test('Cảnh báo khi MST trong giấy phép khác thông tin công ty cũ trong dữ liệu (dữ liệu chưa gắn)', () => {
  const { assess, warnText } = require('../src/license/company-check');
  const co = P.normalizeCompany(CTY_A); // MST 0401447476
  // đã gắn → cập nhật theo giấy phép (khác MST đã bị chặn ở bước kiểm tra giấy phép)
  assert.equal(assess({ binding: { mst: '0401447476' }, old: {}, company: co, hasData: true, mode: 'update' }).action, 'refresh');
  // chưa gắn, MST cũ khác → CẢNH BÁO (mọi chế độ cài, kể cả "cài mới")
  for (const mode of ['new', 'update', null]) {
    const r = assess({ binding: null, old: { ten: 'NHÀ MÁY ĐẠI HIỆP', mst: '0312345678' }, company: co, hasData: true, mode });
    assert.equal(r.action, 'warn', String(mode)); assert.deepEqual(r.diffs[0], { field: 'mst', old: '0312345678', license: '0401447476' });
  }
  // MST cũ viết khác cách (khoảng trắng, dấu chấm) nhưng cùng số → không cảnh báo
  assert.equal(assess({ binding: null, old: { ten: 'X', mst: '0401 447.476' }, company: co, hasData: true, mode: 'update' }).action, 'bind');
  // chưa có MST nhưng tên cũ khác tên giấy phép (vd. dữ liệu "NHÀ MÁY ĐẠI HIỆP") → cảnh báo theo tên
  const t = assess({ binding: null, old: { ten: 'NHÀ MÁY ĐẠI HIỆP', mst: '' }, company: co, hasData: true, mode: 'update' });
  assert.equal(t.action, 'warn'); assert.equal(t.diffs[0].field, 'ten');
  // chưa có MST, tên cũ trùng (khác hoa thường / khoảng trắng) → không cảnh báo
  assert.equal(assess({ binding: null, old: { ten: '  công ty a ', mst: '' }, company: co, hasData: false, mode: 'new' }).action, 'bind');
  // dữ liệu chưa có thông tin công ty: có nghiệp vụ + không phải cài mới → hỏi xác nhận; còn lại gắn luôn
  assert.equal(assess({ binding: null, old: {}, company: co, hasData: true, mode: 'update' }).action, 'confirm');
  assert.equal(assess({ binding: null, old: {}, company: co, hasData: true, mode: 'new' }).action, 'bind');
  assert.equal(assess({ binding: null, old: {}, company: co, hasData: false, mode: 'update' }).action, 'bind');
  const w = warnText({ company: co, oldMst: '0312345678', oldTen: 'NHÀ MÁY ĐẠI HIỆP' });
  for (const x of ['CÔNG TY A', '0401447476', 'NHÀ MÁY ĐẠI HIỆP', '0312345678', 'Thoát và xin cấp lại']) assert.ok((w.message + w.detail).includes(x), x);
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8');
  assert.match(main, /a\.action === 'warn'[\s\S]{0,500}Tiếp tục theo giấy phép[\s\S]{0,400}if \(c !== 0\) return false;/);
  assert.match(main, /COMPANY_CHANGED_BY_LICENSE/);
});

test('Cài MỚI cho công ty khác: hỏi xác nhận rồi TÁCH dữ liệu cũ (không xóa); Hủy thì giấy phép bị từ chối; chế độ khác không được hỏi', async () => {
  const CC = require('../src/license/company-check');
  // 1) tách thư mục dữ liệu: chuyển hết vào DuLieuCu_<MST>_<thời điểm>, không xóa gì
  const d = tmp(); fs.mkdirSync(path.join(d, 'backups')); fs.mkdirSync(path.join(d, 'ChungThu')); fs.mkdirSync(path.join(d, 'LuuTru'));
  fs.writeFileSync(path.join(d, 'kho.sqlite'), 'DU LIEU CONG TY B'); fs.writeFileSync(path.join(d, 'backups', 'a.sqlite'), 'bk'); fs.writeFileSync(path.join(d, 'ChungThu', 'x.pdf'), 'pdf');
  const r = CC.separateDataDir(d, '0312345678', new Date(2026, 10, 29, 20, 30, 5));
  assert.match(path.basename(r.dest), /^DuLieuCu_0312345678_20261129-203005$/);
  assert.deepEqual(r.moved.sort(), ['ChungThu', 'LuuTru', 'backups', 'kho.sqlite']);
  assert.equal(fs.readFileSync(path.join(r.dest, 'kho.sqlite'), 'utf8'), 'DU LIEU CONG TY B', 'dữ liệu cũ còn nguyên trong thư mục tách');
  assert.equal(fs.readFileSync(path.join(r.dest, 'ChungThu', 'x.pdf'), 'utf8'), 'pdf');
  assert.ok(!fs.existsSync(path.join(d, 'kho.sqlite')) && !fs.existsSync(path.join(d, 'backups')), 'thư mục dữ liệu chính trống để bắt đầu mới');
  assert.throws(() => CC.separateDataDir(tmp(), '1'), /kho\.sqlite/); // không có dữ liệu để tách
  // 2) câu hỏi nêu đủ hai công ty
  const t = CC.separateText({ company: P.normalizeCompany(CTY_A), data: { ten: 'CÔNG TY B', mst: '0312345678' } });
  for (const x of ['CÔNG TY B', '0312345678', 'CÔNG TY A', '0401447476', 'TÁCH', 'không xóa', 'Tiếp tục?']) assert.ok((t.message + t.detail).includes(x), x);
  // 3) dịch vụ giấy phép: dữ liệu gắn công ty B, giấy phép công ty A
  const dir = tmp(); let bound = { mst: '0312345678', ten: 'CÔNG TY B' }; const asked = [];
  const svc = service(dir, () => bound, { onCompanyMismatch: async ({ company, data }) => { asked.push([company.MST, data.mst]); if (!asked.cancel) { bound = null; return true; } return false; } });
  const s = await svc.pending(); const resp = issue(issuer, s.wire, { company: CTY_A });
  await svc.submitResponse(resp.code);
  asked.cancel = true; // người dùng bấm Hủy
  await lic(svc.submitSetup(Buffer.from(resp.file)), 'company-mismatch');
  assert.ok(fs.existsSync(svc.files.pending) && !fs.existsSync(svc.files.license), 'Hủy: không nhận giấy phép, yêu cầu còn nguyên');
  asked.cancel = false; // đồng ý (app đã tách dữ liệu → dữ liệu không còn gắn công ty B)
  const out = await svc.submitSetup(Buffer.from(resp.file));
  assert.equal(out.company.MST, '0401447476'); assert.deepEqual(asked[0], ['0401447476', '0312345678']);
  // 4) không có hook (chế độ cập nhật / portable): vẫn chặn
  const svc2 = service(tmp(), () => ({ mst: '0312345678', ten: 'CÔNG TY B' })); const s2 = await svc2.pending(); const r2 = issue(issuer, s2.wire, { company: CTY_A });
  await svc2.submitResponse(r2.code); await lic(svc2.submitSetup(Buffer.from(r2.file)), 'company-mismatch');
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8');
  assert.match(main, /onCompanyMismatch: installMode\(\) === 'new' \? separateForNewCompany : undefined/);
  assert.match(main, /DATA_SEPARATED_FOR_NEW_COMPANY/);
});

test('Thông báo cho người dùng khi gắn công ty lần đầu / cập nhật tên, địa chỉ theo giấy phép (không chỉ ghi nhật ký)', async () => {
  const CC = require('../src/license/company-check');
  const co = P.normalizeCompany(CTY_A);
  const dir = tmp(), st = new Store(dir); await st.open();
  // 2) dữ liệu chưa có MST → nhận MST từ giấy phép: có thông báo
  let r = st.applyLicensedCompany(co, { mode: 'new' });
  let n = CC.noticeFor({ firstBind: r.firstBind, diffs: r.diffs, company: co });
  assert.ok(n && /đã được gắn với công ty trong giấy phép/.test(n.text) && n.text.includes('0401447476') && n.text.includes('CÔNG TY A'));
  // 3) cùng MST, đổi tên + địa chỉ (SĐT chỉ có ở giấy phép, app không có ô) → thông báo từng thay đổi cụ thể
  r = st.applyLicensedCompany(P.normalizeCompany({ ...CTY_A, TenCty: 'CÔNG TY A MỚI', DiaChi: '99 Địa chỉ mới', SDT: '0999' }), { mode: 'update' });
  assert.equal(r.firstBind, false); assert.deepEqual(r.diffs.map(x => x.field), ['ten', 'diaChi']);
  n = CC.noticeFor({ firstBind: r.firstBind, diffs: r.diffs, company: co });
  assert.match(n.text, /Tên công ty: CÔNG TY A → CÔNG TY A MỚI/); assert.match(n.text, /Địa chỉ: 1 Đường A, Đà Nẵng → 99 Địa chỉ mới/);
  assert.ok(!/Mã số thuế/.test(n.text), 'chỉ nêu trường thay đổi');
  // không đổi gì → không thông báo
  r = st.applyLicensedCompany(P.normalizeCompany({ ...CTY_A, TenCty: 'CÔNG TY A MỚI', DiaChi: '99 Địa chỉ mới' }), { mode: 'update' });
  assert.deepEqual([r.changed, r.diffs.length, CC.noticeFor({ firstBind: false, diffs: r.diffs, company: co })], [false, 0, null]);
  // sau cảnh báo MST khác + tách dữ liệu: thông báo nêu cả hai
  n = CC.noticeFor({ firstBind: true, diffs: [], changedFrom: 'NHÀ MÁY ĐẠI HIỆP · MST chưa có', separated: 'D:\\Kho\\DuLieuCu_0312345678_x', company: co });
  assert.ok(n.text.includes('DuLieuCu_0312345678_x') && n.text.includes('không bị xóa') && n.text.includes('NHÀ MÁY ĐẠI HIỆP'));
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8'), ui = fs.readFileSync(path.join(__dirname, '..', 'renderer-src/modules/account-ui.js'), 'utf8');
  assert.match(main, /licenseNotices\.push\(note\)/); assert.match(main, /notices: licenseNotices\.splice\(0\)/);
  assert.match(ui, /licInfo\.notices/); assert.match(ui, /label: 'Đã hiểu'/);
});

test('Sửa lỗi rà soát 3.7.1: MST 13 số liền, tách dữ liệu hoàn tác khi lỗi, chặn khôi phục dữ liệu công ty khác, nâng cấp im lặng, chế độ cài chỉ dùng một lần', () => {
  const root = path.join(__dirname, '..'), CC = require('../src/license/company-check');
  // MST 13 số liền ↔ 10 số-3 số: cùng dạng chuẩn như công cụ cấp phép
  for (const v of ['0401447476001', '0401447476-001', '0401 447.476-001', '0401447476–001']) assert.equal(P.normalizeMst(v), '0401447476-001', v);
  assert.equal(P.normalizeMst('0401447476'), '0401447476'); assert.equal(P.normalizeMst('12345'), '12345');
  assert.equal(P.normalizeCompany({ MST: '0401447476001' }).MST, '0401447476-001');
  // tách dữ liệu: một mục lỗi giữa chừng → trả hết về chỗ cũ, dữ liệu nguyên vẹn, không còn thư mục tách
  const d = tmp(); fs.mkdirSync(path.join(d, 'backups')); fs.mkdirSync(path.join(d, 'ChungThu'));
  fs.writeFileSync(path.join(d, 'kho.sqlite'), 'DU LIEU'); fs.writeFileSync(path.join(d, 'backups', 'a'), 'bk');
  const realRename = fs.renameSync;
  fs.renameSync = (from, to) => { if (path.basename(from) === 'ChungThu') throw new Error('giả lập tệp bị khóa'); return realRename(from, to); };
  try { assert.throws(() => CC.separateDataDir(d, '0312345678'), /dữ liệu được giữ nguyên.*giả lập tệp bị khóa/); } finally { fs.renameSync = realRename; }
  assert.equal(fs.readFileSync(path.join(d, 'kho.sqlite'), 'utf8'), 'DU LIEU', 'kho.sqlite về chỗ cũ');
  assert.equal(fs.readFileSync(path.join(d, 'backups', 'a'), 'utf8'), 'bk'); assert.ok(fs.existsSync(path.join(d, 'ChungThu')));
  assert.deepEqual(fs.readdirSync(d).filter(n => n.startsWith('DuLieuCu_')), [], 'không để lại thư mục tách');
  // chặn khôi phục dữ liệu của công ty khác (giao diện)
  const bc = fs.readFileSync(path.join(root, 'renderer-src/modules/bao-cao-in.js'), 'utf8');
  const code = bc.slice(bc.indexOf('// Mã số thuế dạng so sánh'), bc.indexOf('let licInfo = null;'));
  const khac = lic => new Function('licInfo', code + '; return khacCongTyGiayPhep;')(lic);
  const A = { enforced: true, company: { TenCty: 'CÔNG TY A', MST: '0401447476-001' } };
  assert.equal(khac(A)({ company: { ten: 'A', mst: '0401447476001' } }), null, 'cùng MST (khác cách viết) → được khôi phục');
  assert.equal(khac(A)({ company: { ten: 'A' } }), null, 'file không có MST → không chặn');
  assert.equal(khac(null)({ company: { mst: '0312345678' } }), null, 'chạy từ mã nguồn (không giấy phép) → không chặn');
  const msg = khac(A)({ company: { ten: 'CÔNG TY B', mst: '0312345678' } });
  for (const x of ['CÔNG TY B', '0312345678', 'CÔNG TY A', '0401447476-001', 'Không khôi phục']) assert.ok(msg.includes(x), x);
  assert.match(fs.readFileSync(path.join(root, 'renderer-src/modules/export-du-lieu.js'), 'utf8'), /const khac = khacCongTyGiayPhep\(r\.j && r\.j\.state\);\s*if \(khac\) \{ modal\(/);
  // bộ cài: nhận biết nâng cấp qua registry trước khi gỡ bản cũ; gỡ để nâng cấp giữ file mã lần cài / kiểu cài
  const nsh = fs.readFileSync(path.join(root, 'build/hak-license.nsh'), 'utf8');
  assert.match(nsh, /!macro customInit[\s\S]*ReadRegStr \$R0 SHELL_CONTEXT "\$\{INSTALL_REGISTRY_KEY\}" InstallLocation[\s\S]*StrCpy \$HakMode "update"/);
  assert.match(nsh, /!macro customUnInstall\s*[^!]*\$\{IfNot\} \$\{isUpdated\}[\s\S]*hak-install-id\.txt[\s\S]*hak-install-mode\.txt[\s\S]*\$\{EndIf\}/);
  // chế độ cài chỉ có tác dụng cho lần cài đó
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(main, /install-mode-used\.txt/); assert.match(main, /if \(!passed\.skipped\) \{\s*markInstallModeUsed\(\);/);
  assert.match(main, /CC\.undoSeparation\(store\.dir, r\.dest, r\.moved\)/);
});

test('3.7.1 · thời gian chờ nhập sai mật khẩu bền qua khởi động lại; tạo yêu cầu khôi phục mới bị giới hạn tần suất; hasBusinessData rộng hơn', async () => {
  const dir = tmp(), a = openAccount(dir); a.enable('quanly', 'dung');
  const b = openAccount(dir);
  assert.throws(() => b.login('quanly', 'sai'), /không đúng/);
  assert.ok(fs.existsSync(path.join(dir, 'dang_nhap_sai.json')), 'ghi số lần sai ra đĩa');
  const c = openAccount(dir); // khởi động lại app ngay sau lần sai
  assert.throws(() => c.login('quanly', 'dung'), /đợi/, 'khởi động lại không đặt lại thời gian chờ');
  const old = JSON.parse(fs.readFileSync(path.join(dir, 'dang_nhap_sai.json'), 'utf8')); old.retryAt = Date.now() - 1; if (old.users) for (const u of Object.values(old.users)) u.retryAt = Date.now() - 1; fs.writeFileSync(path.join(dir, 'dang_nhap_sai.json'), JSON.stringify(old));
  const e = openAccount(dir); assert.equal(e.login('quanly', 'dung').canAccess, true);
  assert.ok(!fs.existsSync(path.join(dir, 'dang_nhap_sai.json')), 'đăng nhập đúng thì xóa bộ đếm');
  fs.writeFileSync(path.join(dir, 'dang_nhap_sai.json'), '{hỏng'); assert.doesNotThrow(() => openAccount(dir), 'file hỏng không làm app lỗi');
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8');
  assert.match(main, /let lastResetNew = 0;[\s\S]{0,400}Math\.ceil\(wait \/ 1000\)/);
  // hasBusinessData: chỉ có sổ mượn (meta) cũng là có dữ liệu; DB trống / chỉ cấu hình mặc định thì không
  const sd = tmp(), st = new Store(sd); await st.open();
  st.save({ phieu: [], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], khoaSo: { den: '9999-12-31' }, cfg: {} });
  assert.equal(st.hasBusinessData(), false, 'chỉ cấu hình mặc định → chưa có dữ liệu');
  st.save({ phieu: [], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], buTruMuon: [{ id: 'b1' }] });
  assert.equal(st.hasBusinessData(), true, 'có sổ mượn → có dữ liệu');
  const sd2 = tmp(), s2 = new Store(sd2); await s2.open();
  s2.save({ phieu: [], canXe: [], tieuHao: [{ thang: '2026-10', dot: 'A', tyLe: 1 }], kiemKe: [], snapshots: [], log: [] });
  assert.equal(s2.hasBusinessData(), true, 'có tiêu hao → có dữ liệu');
});

test('3.7.1 · cảnh báo sớm trước khi hết hạn (mỗi ngày một lần) và nhắc khi đồng hồ máy bị lùi', () => {
  const CC = require('../src/license/company-check');
  const D = 86400, base = Math.floor(new Date(2026, 10, 29, 10, 0, 0).getTime() / 1000);
  assert.equal(CC.expiryNotice({ expiresAt: base + 30 * D, now: base, warnedOn: '' }), null, 'còn 30 ngày → chưa cảnh báo');
  assert.equal(CC.expiryNotice({ expiresAt: base - 1, now: base, warnedOn: '' }), null, 'đã hết hạn → đã có thông báo chặn, không cảnh báo sớm');
  const w = CC.expiryNotice({ expiresAt: base + 3 * D, now: base, warnedOn: '' });
  assert.ok(w && w.notice.title === 'Giấy phép sắp hết hạn' && /còn 3 ngày/.test(w.notice.text) && /Cập nhật giấy phép/.test(w.notice.text));
  assert.equal(CC.expiryNotice({ expiresAt: base + 3 * D, now: base + 3600, warnedOn: w.today }), null, 'đã cảnh báo hôm nay → không lặp lại');
  assert.ok(CC.expiryNotice({ expiresAt: base + 3 * D, now: base + D, warnedOn: w.today }), 'sang ngày hôm sau → cảnh báo lại');
  assert.ok(CC.expiryNotice({ expiresAt: base + 7 * D, now: base, warnedOn: '' }) && !CC.expiryNotice({ expiresAt: base + 8 * D, now: base, warnedOn: '' }), 'ngưỡng 7 ngày');
  const c = CC.clockNotice(10 * D); assert.match(c.text, /10 ngày/); assert.match(c.text, /không kéo dài được giấy phép/);
  const main = fs.readFileSync(path.join(__dirname, '..', 'src/main.js'), 'utf8');
  for (const x of ['CC2.expiryNotice(', 'CC2.clockNotice(passed.clockBehind)', 'writeClock(Math.max(real, eff))', 'highWater: readClock', "onActivated: () => writeClock(Math.floor(Date.now() / 1000))", "'dongHoCuoi'"]) assert.ok(main.includes(x), x);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer-src/modules/view-cai-dat.js'), 'utf8'), /còn \$\{Math\.max\(conNgay, 0\)\} ngày, hãy xin HAK cấp lại sớm/);
});

test('3.7.1 · chống chỉnh đồng hồ: lùi đồng hồ không kéo dài giấy phép; lệch nhỏ không sao; cấp lại giấy phép đặt lại mốc giờ', async () => {
  const DAY = 86400, t0 = Math.floor(Date.now() / 1000);
  // giấy phép hết hạn sau 10 ngày
  const dir = tmp(); let hw = 0, real = t0;
  const svc = service(dir, () => null, { now: () => real, highWater: () => hw });
  const s = await svc.pending(); const r = issue(issuer, s.wire, { company: CTY_A, issuedAt: t0 - 60, expiresAt: t0 + 10 * DAY });
  await svc.submitResponse(r.code); await svc.submitSetup(Buffer.from(r.file));
  assert.ok((await svc.check()).ok, 'trong hạn');
  // dùng app tới ngày 15 (mốc giờ lớn nhất = ngày 15) rồi LÙI đồng hồ về hôm nay để "kéo dài"
  hw = t0 + 15 * DAY; real = t0 + 1 * DAY; // giờ máy chỉ ngày 1
  let v = await svc.check();
  assert.equal(v.ok, false); assert.equal(v.code, 'expired');
  assert.match(v.message, /Đồng hồ máy đang chậm hơn lần dùng gần nhất/, 'báo rõ vì sao + cách xử lý');
  // lệch nhỏ (≤ 1 ngày) do múi giờ / đồng bộ giờ: không coi là lùi đồng hồ
  hw = t0 + 2 * DAY; real = t0 + 2 * DAY - 3600;
  v = await svc.check(); assert.ok(v.ok); assert.equal(v.clockBehind, 0);
  // lùi đồng hồ nhưng giấy phép còn hạn theo mốc giờ lớn nhất: vẫn dùng được, nhưng báo clockBehind
  hw = t0 + 5 * DAY; real = t0 + 1 * DAY;
  v = await svc.check(); assert.ok(v.ok); assert.ok(v.clockBehind >= 4 * DAY - 5); assert.equal(v.effectiveNow, t0 + 5 * DAY);
  // cấp lại giấy phép mới (HAK xác nhận): khi hết hạn theo mốc giờ cũ, nạp giấy phép mới còn hạn thì dùng lại được
  hw = t0 + 15 * DAY; real = t0 + 15 * DAY;
  assert.equal((await svc.check()).ok, false);
  const s2 = await svc.pending(true); const r2 = issue(issuer, s2.wire, { company: CTY_A, issuedAt: t0 + 15 * DAY - 60, expiresAt: t0 + 40 * DAY });
  await svc.submitResponse(r2.code); await svc.submitSetup(Buffer.from(r2.file));
  assert.ok((await svc.check()).ok, 'giấy phép mới còn hạn');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src/license/index.js'), 'utf8'), /onActivated\(\)/);
});
