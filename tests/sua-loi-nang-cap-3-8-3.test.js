// tests/sua-loi-nang-cap-3-8-3.test.js
// Đợt sửa tiếp sau rà soát 3.8.2: đọc chứng thư, ô kg điều chỉnh âm, ngày tương lai, chứng thư chỉ nhận PDF, nhập kho cũ,
// đổi / đặt lại thư mục dữ liệu, tài khoản gắn với dữ liệu kho, giấy phép theo hồ sơ công ty, sao lưu phản chiếu không băm lại tệp không đổi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kho-sl-'));
const E = require('../renderer-src/engine.js');
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(ROOT, 'renderer-src')).replace(/\r\n/g, '\n'); // Windows checkout CRLF
const MAIN = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i > 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };

// ===== #14 Đọc chứng thư =====
test('[3.8.3] Chứng thư tiếng Việt: "Độ ẩm: 53,399 %" là 53,399 (trước đây 53399 bị bỏ); "826,470 tấn" là 826,47 tấn', () => {
  const r = E.parseChungThu('CHỨNG THƯ GIÁM ĐỊNH\nKhối lượng ướt: 826,470 tấn\nKhối lượng khô: 385,145 tấn\nĐộ ẩm: 53,399 %');
  assert.equal(r.doAm, 53.399);
  assert.equal(r.mtUot, 826.47);
  assert.equal(r.klKho, 385.145);
  assert.equal(r.lechLon, false, 'khối lượng và độ ẩm khớp nhau');
});
test('[3.8.3] Chứng thư kiểu Anh vẫn đọc như cũ; kiểu VN có dấu nghìn vẫn đúng', () => {
  const en = E.parseChungThu('Wet weight: 20,279.640 MT\nDry weight: 10,826.470 MT\nMoisture content: 46.614 %');
  assert.equal(en.mtUot, 20279.64); assert.equal(en.klKho, 10826.47); assert.equal(en.doAm, 46.614);
  const vn = E.parseChungThu('Khối lượng ướt: 20.279,640 tấn\nKhối lượng khô: 10.826,470 tấn\nĐộ ẩm: 46,614 %');
  assert.equal(vn.mtUot, 20279.64); assert.equal(vn.klKho, 10826.47); assert.equal(vn.doAm, 46.614);
});

// ===== #17 Điều chỉnh âm kho =====
test('[3.8.3] Điều chỉnh âm: ô kg "5.000" là 5000 kg (trước đây 5 kg); "234,567" là 234,567 kg; số điền sẵn dùng dấu phẩy', () => {
  assert.equal(E.dcamTan('5.000'), 5);
  assert.equal(E.dcamTan('1.234.567'), 1234.567);
  assert.equal(E.dcamTan('1.234,5'), 1.2345);
  assert.equal(E.dcamTan('234,567'), 0.234567);
  assert.equal(E.dcamTan('3000,5'), 3.0005);
  assert.equal(E.dcamTan(5000), 5);
  assert.ok(Number.isNaN(E.dcamTan('')) && Number.isNaN(E.dcamTan('abc')) && Number.isNaN(E.dcamTan('5.00.0')));
  assert.ok(SRC.includes("typeof f0.kg === 'number' ? String(f0.kg).replace('.', ',') : f0.kg"));
});
test('[3.8.3] Mã phiếu DCAM lấy ngày giờ máy (00:00–07:00 giờ VN không còn mang ngày hôm trước)', () => {
  const d = new Date(2026, 11, 13, 0, 30);   // 00:30 ngày 13/12 theo giờ máy
  assert.match(E.dcamMaMoi(d), /^DCAM20261213-/);
});

// ===== #18 Ngày tương lai =====
test('[3.8.3] Lập / sửa phiếu ngày sau hôm nay: cảnh báo một lần, bấm Lưu lần nữa mới ghi', () => {
  const lap = cut('function lapPhieu(kieu, pre) {', '\n// Đổi kho cho nhiều phiếu');
  assert.ok(lap.includes("if (v.ngay > todayISO() && tlKey !== v.ngay) { tlKey = v.ngay;"));
  assert.ok(lap.indexOf('v.ngay > todayISO()') < lap.indexOf('snapshotUndo();'), 'cảnh báo trước khi ghi');
  assert.ok(SRC.includes("if (!hardErr && q.ngay > todayISO() && (!old || old.ngay !== q.ngay) && tlOk !== q.ngay) { tlOk = q.ngay;"));
});

// ===== #24 Chứng thư chỉ PDF =====
test('[3.8.3] Chứng thư: chỉ nhận / mở PDF thật (đuôi .pdf và nội dung %PDF-); khôi phục không ghi đè file đang có', () => {
  const P = require('../src/paths');
  const dir = tmpDir();
  const pdf = path.join(dir, 'a.pdf'), exe = path.join(dir, 'b.pdf'), lnk = path.join(dir, 'c.lnk');
  fs.writeFileSync(pdf, '%PDF-1.7\n...'); fs.writeFileSync(exe, 'MZ\x90\x00'); fs.writeFileSync(lnk, '%PDF-1.7');
  assert.equal(P.laTepPdf(pdf), true);
  assert.equal(P.laTepPdf(exe), false, 'đuôi .pdf nhưng nội dung là chương trình');
  assert.equal(P.laTepPdf(lnk), false, 'nội dung PDF nhưng đuôi khác');
  assert.equal(P.laTepPdf(path.join(dir, 'khong-co.pdf')), false);
  assert.equal(P.laNoiDungPdf(Buffer.from('%PDF-')), true);
  assert.equal(P.laNoiDungPdf(Buffer.from('%PD')), false);
  const restore = MAIN.slice(MAIN.indexOf("ipcMain.handle('ct:restore'"), MAIN.indexOf("ipcMain.handle('file:reveal'"));
  assert.ok(restore.includes('!PATHS.duoiPdf(rel)') && restore.includes('!PATHS.laNoiDungPdf(buf)') && restore.includes('if (fs.existsSync(f)) continue;'));
  assert.ok(MAIN.includes("if (!PATHS.laTepPdf(f)) return 'File đính kèm không phải PDF hợp lệ, phần mềm không mở.'; return shell.openPath(f);"));
  assert.ok(MAIN.includes("if (!PATHS.laTepPdf(src)) throw new Error('File chọn không phải PDF hợp lệ"));
});

// ===== #12 Nhập kho cũ làm dữ liệu chính =====
test('[3.8.3] Nhập file kho cũ "Dùng làm dữ liệu chính": chặn khi đã khóa sổ / có lô đóng; gỡ bù trừ và đánh dấu khớp trỏ tới phiếu cũ', () => {
  const S = { phieu: [{ id: 'p1', dot: 'L1' }], buTruMuon: [{ phieuIds: ['p1'] }, { phieuIds: [] }], canDoiKhop: [{ ids: ['p1'] }] };
  let khoa = '2026-10-31', dong = false;
  const env = { S, khoaDen: () => khoa, loDong: () => dong, dVN: x => x };
  const code = cut('function chanThayDuLieu() {', '\n}\n') + '\n}\n' + cut('function goLienKetHong() {', '\n}\n') + '\n}\n';
  const f = new Function(...Object.keys(env), code + 'return { chanThayDuLieu, goLienKetHong };')(...Object.values(env));
  assert.match(f.chanThayDuLieu(), /khóa sổ đến 2026-10-31/);
  khoa = ''; dong = true; assert.match(f.chanThayDuLieu(), /Lô L1 đã đóng/);
  dong = false; assert.equal(f.chanThayDuLieu(), '');
  S.phieu = [{ id: 'm1' }]; f.goLienKetHong();
  assert.deepEqual(S.buTruMuon, [{ phieuIds: [] }]);
  assert.deepEqual(S.canDoiKhop, []);
  const nut = cut("btns.push({ label: 'Dùng làm dữ liệu chính'", 'if (importMode ===');
  assert.ok(nut.indexOf('chanThayDuLieu()') < nut.indexOf('snapshotUndo()'));
});

// ===== #30 Thư mục dữ liệu =====
test('[3.8.3] Đổi thư mục dữ liệu: hồ sơ công ty từ chối thư mục thì báo trước khi chép; đặt lại thư mục báo rõ khi hồ sơ có thư mục riêng', () => {
  const { CompanyRegistry } = require('../src/company-registry');
  const root = tmpDir(), reg = new CompanyRegistry(root); reg.load();
  const a = reg.register({ mst: '0101010101', tenCty: 'A', dataDir: path.join(root, 'A'), profileDir: path.join(root, 'pa') }).company;
  reg.register({ mst: '0202020202', tenCty: 'B', dataDir: path.join(root, 'B'), profileDir: path.join(root, 'pb') });
  assert.throws(() => reg.kiemTraDataDir(a.companyId, path.join(root, 'B', 'con')), e => e.code === 'OVERLAPPING_PATH');
  assert.equal(reg.kiemTraDataDir(a.companyId, path.join(root, 'A2')), path.join(root, 'A2'));
  assert.equal(reg.getById(a.companyId).dataDir, path.join(root, 'A'), 'kiểm tra không ghi');
  const apply = MAIN.slice(MAIN.indexOf("ipcMain.handle('dir:apply'"), MAIN.indexOf("ipcMain.handle('dir:reset'"));
  assert.ok(apply.indexOf('registry.kiemTraDataDir(') < apply.indexOf('fs.cpSync('), 'kiểm tra trước khi chép');
  assert.ok(apply.indexOf('registry.updateCompany(') < apply.indexOf('PATHS.writeSettings('), 'hồ sơ nhận thư mục rồi mới ghi cài đặt');
  assert.ok(MAIN.includes('if (activeCompany && activeCompany.dataDir) throw new Error(`Hồ sơ công ty'));
});

// ===== #23 Tài khoản gắn với dữ liệu kho =====
test('[3.8.3] Xóa / sửa tai_khoan.json không mở lại chế độ thiết lập: khôi phục tài khoản từ bản sao trong kho, không đăng nhập sẵn', () => {
  const { openAccount } = require('../src/account');
  const dir = tmpDir(); let banSaoKho = null;
  const acc = openAccount(dir, { onSave: bs => { banSaoKho = bs; } });
  acc.enable('quantri', 'mat-khau-1');
  assert.equal(banSaoKho.mode, 'account'); assert.equal(banSaoKho.users[0].username, 'quantri');
  assert.ok(!JSON.stringify(banSaoKho).includes('mat-khau-1'), 'bản sao không chứa mật khẩu');
  // nhân viên xóa tệp cấu hình
  fs.rmSync(path.join(dir, 'tai_khoan.json'));
  const acc2 = openAccount(dir);
  assert.notEqual(acc2.status().mode, 'account');
  assert.equal(acc2.khoiPhucTuKho(banSaoKho), true);
  assert.equal(acc2.status().mode, 'account');
  assert.equal(acc2.canAccess(), false, 'phải đăng nhập lại');
  assert.throws(() => acc2.enable('nhanvien', 'x'), /đang dùng tài khoản/);
  acc2.login('quantri', 'mat-khau-1');
  assert.equal(acc2.isAdmin(), true);
  // bản sao hỏng / không phải chế độ tài khoản: không khôi phục
  const dir3 = tmpDir(), acc3 = openAccount(dir3);
  assert.equal(acc3.khoiPhucTuKho({ mode: 'account', users: [{ username: 'x' }] }), false);
  assert.equal(acc3.khoiPhucTuKho({ mode: 'single' }), false);
  assert.ok(MAIN.includes("onSave: bs => { if (store) store.setMeta('taiKhoanBanSao', JSON.stringify(bs)); }"));
  assert.ok(MAIN.includes('ganTaiKhoanVoiKho();\n  // sao lưu lỗi'));
});

// ===== #25 Giấy phép theo hồ sơ công ty =====
test('[3.8.3] Cổng giấy phép lúc khởi động dùng thư mục giấy phép của hồ sơ công ty (giống Launcher)', () => {
  assert.ok(MAIN.includes('await chuyenGiayPhepCu();\n  const passed = await License.gate({ app, BrowserWindow, ipcMain, dialog, shell, dir: licenseDir(),'));
  const L = fs.readFileSync(path.join(ROOT, 'src/license/index.js'), 'utf8');
  assert.ok(L.includes("dir: dir || path.join(app.getPath('userData'), 'license')"));
  const chuyen = MAIN.slice(MAIN.indexOf('async function chuyenGiayPhepCu()'), MAIN.indexOf('const licenseService ='));
  assert.ok(chuyen.includes('COPYFILE_EXCL') && chuyen.includes("v.code === 'company-mismatch'"), 'không ghi đè; giấy phép công ty khác thì bỏ bản chép');
});

// ===== #26 Sao lưu phản chiếu =====
test('[3.8.3] Sao lưu phản chiếu: tệp không đổi thì không đọc / băm lại; vẫn phát hiện bản phản chiếu bị sửa', () => {
  const SL = require('../src/saoluu');
  const d = tmpDir(), src = path.join(d, 'src'), dst = path.join(d, 'dst'), man = path.join(d, 'm.json');
  fs.mkdirSync(src); fs.writeFileSync(path.join(src, 'a.pdf'), '%PDF-a'); fs.writeFileSync(path.join(src, 'b.pdf'), '%PDF-b');
  let r = SL.mirrorWithManifest(src, dst, man);
  assert.equal(r.copied, 2); assert.equal(r.verified, 2);
  r = SL.mirrorWithManifest(src, dst, man);
  assert.equal(r.boQuaBam, 2, 'lần hai không băm lại'); assert.equal(r.verified, 2); assert.equal(r.copied, 0);
  // nguồn đổi: chép lại
  fs.writeFileSync(path.join(src, 'a.pdf'), '%PDF-a2');
  r = SL.mirrorWithManifest(src, dst, man);
  assert.equal(r.copied, 1); assert.equal(fs.readFileSync(path.join(dst, 'a.pdf'), 'utf8'), '%PDF-a2');
  // bản phản chiếu bị sửa (đổi dấu tệp): lần sau phát hiện và chép đè từ nguồn
  fs.writeFileSync(path.join(dst, 'b.pdf'), '%PDF-X');
  r = SL.mirrorWithManifest(src, dst, man);
  assert.equal(r.copied, 1); assert.equal(fs.readFileSync(path.join(dst, 'b.pdf'), 'utf8'), '%PDF-b');
  // kiểm đầy đủ: băm lại toàn bộ
  r = SL.mirrorWithManifest(src, dst, man, { kiemDayDu: true });
  assert.equal(r.verified, 2); assert.deepEqual(r.bad, []);
});

// ===== Giai đoạn 4: đồng bộ giao diện =====
test('[3.8.3] Hộp thoại: nhấn Esc = bấm Hủy (confirmReason trả null, không treo); bấm nút xong thì không gọi Hủy lần nữa', async () => {
  // DOM giả tối thiểu cho modal()
  const mk = () => { const el = { children: [], dataset: {}, style: {}, appendChild(c) { this.children.push(c); }, set innerHTML(v) { this._h = v; this.children = []; }, get innerHTML() { return this._h; } }; return el; };
  const ft = mk(), d = mk();
  d.querySelector = s => (s === 'footer' ? ft : s === '#reason' ? { value: d._reason || '' } : s === '#rerr' ? { innerHTML: '' } : null);
  d.showModal = () => { d.open = true; }; d.close = () => { if (!d.open) return; d.open = false; setTimeout(() => d.onclose && d.onclose(), 0); };
  Object.defineProperty(ft, 'children', { get() { return this._c || []; }, set(v) { this._c = v; } });
  ft.appendChild = function (c) { (this._c = this._c || []).push(c); };
  Object.defineProperty(d, 'innerHTML', { set(v) { this._h = v; ft._c = []; }, get() { return this._h; } });   // mỗi hộp thoại mới: chân hộp thoại mới
  const document = { createElement: () => ({ dataset: {} }) };
  const env = { $: s => (s === '#dlg' ? d : null), document, esc: x => x };
  const code = cut('function modal(', 'let resolvedCache');
  const { modal, confirmReason } = new Function(...Object.keys(env), code + 'return { modal, confirmReason };')(...Object.values(env));
  // Esc: trình duyệt đóng hộp thoại (không qua nút)
  const p = confirmReason('Xóa phiếu', 'Lý do:');
  d.close();
  assert.equal(await p, null);
  // bấm Xác nhận: trả lý do, sự kiện close sau đó không gọi Hủy
  let huy = 0;
  const p2 = new Promise(res => modal('X', '', [{ label: 'Hủy', fn: () => { huy++; res('huy'); } }, { label: 'Xác nhận', cls: 'pri', fn: () => res('ok') }]));
  await ft.children[1].onclick();
  await new Promise(r => setTimeout(r, 5));
  assert.equal(await p2, 'ok'); assert.equal(huy, 0);
  // hộp thoại chuyển công ty khi còn thay đổi chưa lưu: cùng khung, Esc = Hủy
  const sw = cut('async function confirmUnsavedBeforeSwitch(', 'function switchCompanySafe(');
  assert.ok(!sw.includes('dlg-box') && sw.includes('<footer><button id="btnSwitchCancel" class="btn">Hủy</button>'));
  assert.ok(sw.includes("d.oncancel = e => { e.preventDefault(); cleanup(); resolve({ ok: false, canceled: true }); };"));
});

test('[3.8.3] Ngày hiện cho người dùng theo dd/mm/yyyy; ô số kiểu Việt; không còn lớp CSS không tồn tại; nhãn thống nhất "Hủy", "Xóa"', () => {
  const dVN = new Function(cut('const dVN =', '\n') + '\nreturn dVN;')();
  assert.equal(dVN('2026-12-13'), '13/12/2026'); assert.equal(dVN('13/12/2026'), '13/12/2026'); assert.equal(dVN(null), '');
  assert.ok(!/<td>\$\{(k|l|x\.p)\.ngay\}<\/td>/.test(SRC), 'bảng không hiện ngày ISO');
  assert.ok(!SRC.includes('type="number" step='), 'ô số không dùng type=number (Chromium từ chối dấu phẩy)');
  assert.ok(!SRC.includes('class="tbl"') && !SRC.includes('dlg-box'));
  const shell = fs.readFileSync(path.join(ROOT, 'renderer-src/shell.html'), 'utf8');
  assert.ok(shell.includes('.btn.xs{') && shell.includes('.font-semibold{'));
  const ui = ['renderer-src/app.js', ...fs.readdirSync(path.join(ROOT, 'renderer-src/modules')).filter(f => f !== 'webapp-source.js').map(f => 'renderer-src/modules/' + f)]
    .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  assert.ok(!/Huỷ|huỷ|Xoá|xoá/.test(ui), 'nhãn dùng "Hủy", "Xóa"');
  assert.ok(!/toFixed\(2\)\} tấn|\.toLocaleString\(\)/.test(fs.readFileSync(path.join(ROOT, 'renderer-src/modules/view-mau-excel.js'), 'utf8')), 'Mẫu Excel định dạng số qua E.fmt');
});

// ===== #33 mốc giờ, #35 số lẻ, #38–#40 giao diện (lượt sau) =====
test('[3.8.3] Mốc giờ lưu và hiện dạng ngày trước giờ (dd/mm/yyyy HH:mm:ss), không còn toLocaleString ra "giờ trước ngày"', () => {
  const code = cut('const hai = n =>', 'const uid = ');
  const { dtVN, nowStr } = new Function(code + '\nreturn { dtVN, nowStr };')();
  assert.equal(dtVN(new Date(2026, 11, 3, 9, 5, 3)), '03/12/2026 09:05:03');
  assert.equal(dtVN(new Date(2026, 11, 3, 9, 5, 3), false), '03/12/2026 09:05');
  assert.equal(dtVN('không phải ngày'), 'không phải ngày');
  assert.match(nowStr(), /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/);
  const mods = fs.readdirSync(path.join(ROOT, 'renderer-src/modules')).filter(f => f.endsWith('.js') && f !== 'webapp-source.js');
  for (const f of mods) {
    const s = fs.readFileSync(path.join(ROOT, 'renderer-src/modules', f), 'utf8');
    assert.ok(!/\.toLocaleString\(|toLocaleDateString\(/.test(s), f + ' còn toLocaleString / toLocaleDateString');
    assert.ok(!/(^|[^.\w])confirm\(/.test(s), f + ' còn confirm() của trình duyệt');
  }
});

test('[3.8.3] Cân đối kho định kỳ: chứng từ lùi ngày nhận đúng với mốc giờ kiểu cũ "HH:MM:SS d/m/yyyy" (trước đây so chuỗi theo giờ)', () => {
  const code = cut('function dglBaoCao(', "VIEWS['danh-gia'] = {");
  const endOfMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const mk = S => new Function('S', 'E', 'RP', 'endOfMonth', code + '\nreturn dglBaoCao;')(S, E, () => S.phieu, endOfMonth);
  const P = o => Object.assign({ dot: 'L1', ky: '102026', trangThai: 'THUC_TE', deleted: false, nguon: '', version: 1, kho: 'HAKDN' }, o);
  const nk = P({ id: 'n1', ngay: '2026-10-05', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', createdAt: '08:00:00 5/10/2026' });
  // DGL ghi lúc 17:00 ngày 31/10; phiếu lùi ngày lập lúc 09:00 ngày 2/11 (giờ nhỏ hơn nhưng ngày sau) → phải nhận là lùi ngày
  const dgl = P({ id: 'g1', ngay: '2026-10-31', loai: 'TT', hinhThuc: 'DGL', nguon: 'DGL', dglRole: 'MAIN', dglKho: 'HAKDN', dglThang: '2026-10', dglDk: 0.4, mt: 25, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', createdAt: '17:00:00 31/10/2026',
    dglGhi: { luc: '17:00:00 31/10/2026', mtTruoc: 100, bdTruoc: 50, mtDg: 125, mtSau: 125, bdSau: 50 } });
  const lui = P({ id: 'n2', ngay: '2026-10-20', loai: 'TT', hinhThuc: 'NK', mt: 10, bdmt: 10, bdmtTay: true, doKhoTheo: 'TAY', soCT: 'N2', createdAt: '09:00:00 2/11/2026' });
  const r = mk({ phieu: [nk, dgl, lui], tieuHao: [] })('2026-10')[0];
  assert.equal(r.lui.length, 1, 'nhận ra chứng từ lùi ngày'); assert.ok(r.canDanhGiaLai);
  // phiếu lập TRƯỚC lúc ghi DGL (cùng ngày, giờ sớm hơn) không bị tính là lùi ngày; định dạng mới dd/mm/yyyy cũng so đúng
  const truoc = P({ id: 'n3', ngay: '2026-10-20', loai: 'TT', hinhThuc: 'NK', mt: 10, bdmt: 10, bdmtTay: true, doKhoTheo: 'TAY', createdAt: '31/10/2026 08:00:00' });
  const r2 = mk({ phieu: [nk, Object.assign({}, dgl, { dglGhi: Object.assign({}, dgl.dglGhi, { mtSau: 135, bdSau: 60 }) }), truoc], tieuHao: [] })('2026-10')[0];
  assert.equal(r2.lui.length, 0);
});

test('[3.8.3] Hộp xác nhận cùng kiểu; bảng danh mục trống có dòng "Chưa có…"; thẻ số liệu và thang cỡ chữ dùng chung', () => {
  const code = cut('function emptyRow(', 'function confirmReason(');
  const esc = s => String(s).replace(/</g, '&lt;');
  let nut = null;
  const modal = (t, b, btns) => { nut = btns; };
  const { emptyRow, xacNhan } = new Function('esc', 'modal', code + '\nreturn { emptyRow, xacNhan };')(esc, modal);
  assert.match(emptyRow(5, 'Chưa có kho nào.'), /colspan="5" class="empty">Chưa có kho nào\./);
  const p = xacNhan('T', 'B', 'Đổi'); assert.deepEqual(nut.map(b => b.label), ['Hủy', 'Đổi']);
  nut[1].fn(); return p.then(v => {
    assert.equal(v, true);
    const dm = fs.readFileSync(path.join(ROOT, 'renderer-src/modules/danh-muc.js'), 'utf8');
    assert.equal((dm.match(/emptyRow\(/g) || []).length, 5);
    const shell = fs.readFileSync(path.join(ROOT, 'renderer-src/shell.html'), 'utf8');
    assert.ok(/--fs-xl:/.test(shell) && /\.kpi \.kpi-v\{/.test(shell));
    for (const f of ['view-bc-can-hang.js', 'view-mau-excel.js']) assert.ok(fs.readFileSync(path.join(ROOT, 'renderer-src/modules', f), 'utf8').includes('class="kpis"'), f);
    assert.ok(!fs.existsSync(path.join(ROOT, '.github/workflows/publish-installer.yml')), 'gỡ workflow phát hành 3.1.49 cũ');
  });
});

test('[3.8.3] SheetJS 0.20.3 khai báo cố định (file:vendor/sheetjs), dựng bản kiểm SHA-256, không lấy xlsx 0.18.5 từ npm', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.devDependencies.xlsx, 'file:vendor/sheetjs');
  const buf = fs.readFileSync(path.join(ROOT, 'vendor/sheetjs/xlsx.full.min.js'));
  const hash = require('crypto').createHash('sha256').update(buf).digest('hex');
  const br = fs.readFileSync(path.join(ROOT, 'scripts/build-renderer.js'), 'utf8');
  assert.ok(br.includes(`'${hash}'`), 'build-renderer kiểm đúng SHA-256 của tệp đóng gói');
  assert.ok(!/require\.resolve\('xlsx/.test(br) && !/curHtml/.test(br), 'không còn lấy SheetJS từ node_modules hay index.html cũ');
  assert.equal(require(path.join(ROOT, 'vendor/sheetjs/xlsx.full.min.js')).version, '0.20.3');
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8').replace(/\r\n/g, '\n'); // Windows checkout CRLF
  assert.ok(html.includes(buf.toString('utf8').replace(/\r\n/g, '\n').slice(0, 2000)), 'giao diện nhúng đúng bản đóng gói');
});
