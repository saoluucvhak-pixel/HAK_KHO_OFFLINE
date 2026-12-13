'use strict';
// Rà soát 3.8.3 – đợt 7: các tình huống nêu trong yêu cầu P0 / P1 / P2 (phiếu cân không số, dòng "Tổng công ty…",
// gán độ khô hàng loạt ở mọi tab, cặp nhập–xuất trung chuyển, khóa sổ khi ghi, đổi mã danh mục, sao lưu, Kính Đêm…)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const E = require('../renderer-src/engine.js');

const ROOT = path.join(__dirname, '..');
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(ROOT, 'renderer-src')).replace(/\r\n/g, '\n'); // Windows checkout CRLF
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };
let XLSX; try { XLSX = require('xlsx'); } catch (e) { XLSX = null; }
const wbOf = rows => ({ SheetNames: ['S1'], Sheets: { S1: XLSX.utils.aoa_to_sheet(rows) } });

test('[P1] File cân: dòng "Tổng công ty…" (tên khách) không bị coi là dòng tổng; "Tổng cộng" / "Cộng:" vẫn dừng đọc', { skip: !XLSX }, () => {
  const rows = [
    ['Số phiếu', 'Biển số', 'Ngày cân 1', 'Giờ cân 1', 'Cân lần 1', 'Cân lần 2', 'KL hàng', 'Khách hàng'],
    ['Tổng công ty Lâm nghiệp', '43C-1', '2026-11-20', '07:00', 30000, 10000, 20000, 'X'], // cột đầu chữ, cột số phiếu = chính ô này
    ['P02', '43C-2', '2026-11-20', '08:00', 31000, 10000, 21000, 'Tổng công ty Lâm nghiệp'],
    ['Tổng cộng', null, null, null, null, null, 41000, null],
    ['P99', '43C-9', '2026-11-20', '09:00', 30000, 10000, 20000, 'sau dòng tổng'],
  ];
  const r = E.parseCanWorkbook(wbOf(rows), XLSX, 't.xlsx');
  assert.ok(r.ok);
  assert.deepEqual(r.rows.map(x => x.soPhieu), ['Tổng công ty Lâm nghiệp', 'P02'], 'đọc tới dòng "Tổng cộng" rồi dừng, không dừng ở "Tổng công ty…"');
  const r2 = E.parseCanWorkbook(wbOf([rows[0], rows[2], ['Cộng:', null, null, null, null, null, 21000, null], rows[4]]), XLSX, 't.xlsx');
  assert.deepEqual(r2.rows.map(x => x.soPhieu), ['P02']);
});

test('[P1] Nhập phiếu cân không có số phiếu: hai lượt khác giờ / khác xe đều được ghi; nhập lại đúng lượt đó thì báo đã có', () => {
  const st = { canXe: [], phieu: [] };
  const rows = [
    { soPhieu: '', ngay1: '2026-11-20', gio1: '07:00', bienSo: '43C-111', kl: 20000, nhom: 'NK' },
    { soPhieu: '', ngay1: '2026-11-20', gio1: '08:00', bienSo: '43C-222', kl: 21000, nhom: 'NK' },
  ];
  const map = { NK: { loai: 'TT', kho: 'HAK', hinhThuc: 'NTP', dot: 'L1' } };
  const r = E.applyCanImport(st, rows, map, { tram: 'HAK', at: '' });
  assert.equal(r.added, 2, 'trước đây dòng thứ hai bị coi là trùng / thay đổi vì cùng khóa "HAK|"');
  assert.equal(r.dup.length + r.changed.length, 0);
  const r2 = E.applyCanImport(st, [Object.assign({}, rows[1])], map, { tram: 'HAK', at: '' });
  assert.equal(r2.added, 0); assert.equal(r2.dup.length, 1);
  // dữ liệu trao đổi: phiếu không số của máy khác, khác lượt, vẫn được nhận
  const den = [{ id: 'X1', tram: 'HAK', soPhieu: '', ngay1: '2026-11-21', gio1: '07:00', bienSo: '43C-333', kl: 19000 }];
  assert.equal(E.canXeChuaCo(st.canXe, den).length, 1);
  assert.equal(E.canXeChuaCo(st.canXe, [Object.assign({ id: 'X2', tram: 'HAK' }, rows[0])]).length, 0);
});

test('[P1] Chuyển kho từ phiếu cân: phiếu xuất và phiếu nhập được ghép cặp bằng pairId; mặc định độ khô là bình quân thời điểm', () => {
  const st = { canXe: [], phieu: [] };
  const map = { CK: { loai: 'CHUYEN', kho: 'QS', khoDen: 'HAK', hinhThuc: 'CK', dot: 'L1' } };
  E.applyCanImport(st, [{ soPhieu: 'C1', ngay1: '2026-11-20', gio1: '07:00', bienSo: '43C-1', kl: 20000, nhom: 'CK' }], map, { tram: 'QS', at: '' });
  const x = st.phieu.find(p => p.loai === 'XK'), n = st.phieu.find(p => p.loai === 'TT');
  assert.ok(x && n);
  assert.equal(x.pairId, n.id); assert.equal(n.pairId, x.id);
  assert.equal(x.doKhoTheo, 'BQ_TT', 'không truyền cách tính theo kho: dùng BQ_TT như danh mục kho, không phải FIFO');
  assert.equal(n.doKhoTheo, 'THEO_XUAT');
  // phiếu đã ghép với phiếu khác thì không ghép lại
  st.phieu.push({ id: 'Z', loai: 'TT', ngay: '2026-11-21', kho: 'HAK', hinhThuc: 'CK', dot: 'L1', nguon: 'CAN', canIds: [], pairId: 'KHAC', deleted: false });
  E.applyCanImport(st, [{ soPhieu: 'C2', ngay1: '2026-11-21', gio1: '07:00', bienSo: '43C-1', kl: 20000, nhom: 'CK' }], map, { tram: 'QS', at: '' });
  assert.equal(st.phieu.find(p => p.id === 'Z').pairId, 'KHAC');
});

test('[P1] Ghép đối tác theo tên: từ lặp trong tên không đẩy điểm vượt 1 và không thắng đối tác khớp đúng', () => {
  const list = [{ ma: 'HOA', ten: 'Hoa Binh Hoa' }, { ma: 'HP', ten: 'Hoa Phat' }];
  assert.equal(E.matchDoiTac('Công ty TNHH Hòa Phát', list), 'HP');
  assert.equal(E.matchDoiTac('Không liên quan', list), null);
});

test('[P0] Gán độ khô hàng loạt chạy được ở mọi tab lọc (Tất cả / Nhập / SX / Xuất / Cân đối), nhãn đúng, ngày dd/mm/yyyy', () => {
  for (const [tab, nhan] of [['ALL', ''], ['NHAP', 'nhập '], ['TT', 'nhập '], ['SX', 'nhập sản xuất '], ['XK', 'xuất '], ['CD', 'cân đối ']]) {
    const S = { phieu: [{ id: 'a', loai: 'TT', ngay: '2026-11-03', mt: 10, kho: 'DN', dot: 'L2', doKho: null, deleted: false }] };
    let msg = '';
    const env = { S, LOAI: { TT: 'Nhập', SX: 'SX', XK: 'Xuất' }, PF: { loai: tab }, E: { toNum: Number }, dVN: x => x.split('-').reverse().join('/'), isAutoDk: () => false,
      toast: m => { msg = m; }, modal: (t, body) => { msg = body; }, snapshotUndo() {}, bump() {}, log() {}, save() {}, render() {}, daKhoa: () => false, loDong: () => false, pairOf: () => null };
    const code = cut('function bulkDoKho(', 'function bindRowOpen(') + cut('function syncPairDoKho(', '\n}\n') + '\n}\n';
    const f = new Function(...Object.keys(env), code + '\nreturn bulkDoKho;')(...Object.values(env));
    assert.doesNotThrow(() => f(S.phieu), tab);
    assert.ok(msg.includes(`phiếu ${nhan}đang lọc`), tab + ': ' + msg.slice(0, 80));
    assert.ok(msg.includes('03/11/2026'), tab);
  }
});

test('[P0] Cặp trung chuyển: sửa độ khô phiếu nhập không ghi đè phiếu xuất; phiếu đối ứng tự tính thì không bị gán', () => {
  const env = { isAutoDk: m => ['FIFO', 'BQ_TT', 'BQ_KY'].includes(m), pairOf: p => p._cap, daKhoa: () => false, loDong: () => false, bump() {} };
  const f = new Function(...Object.keys(env), cut('function syncPairDoKho(', '\n}\n') + '\n}\nreturn syncPairDoKho;')(...Object.values(env));
  const xk = { id: 'x', loai: 'XK', doKho: 0.45, mt: 10, bdmt: 4.5, doKhoTheo: 'TAY' };
  const tt = { id: 't', loai: 'TT', doKho: 0.5, mt: 10, bdmt: 5, _cap: xk };
  assert.equal(f(tt), null); assert.equal(xk.doKho, 0.45);
  const tt2 = { id: 't2', loai: 'TT', doKho: 0.5, mt: 10, doKhoTheo: 'BQ_TT' };
  const xk2 = { id: 'x2', loai: 'XK', doKho: 0.48, mt: 10, _cap: tt2 };
  assert.equal(f(xk2), null, 'phiếu nhập đối ứng đang tự tính: không ép độ khô');
  assert.equal(tt2.doKho, 0.5);
});

test('[P0] Ghi khi đang xem lưu trữ / kỳ khóa / lô đóng bị chặn tập trung (assertWritable)', () => {
  let msg = '', XEM_LT = null;
  const f = new Function('toast', 'daKhoa', 'loDong', 'getXem', 'dVN', 'khoaDen', cut('function assertWritable(', '\nfunction ').replace(/XEM_LT/g, 'getXem()') + '\nreturn assertWritable;')(
    m => { msg = m; }, n => n <= '2026-10-31', d => d === 'L1', () => XEM_LT, x => x, () => '2026-10-31');
  assert.equal(f([{ ngay: '2026-11-02', dot: 'L2' }], 'sửa'), true);
  assert.equal(f([{ ngay: '2026-10-02', dot: 'L2' }], 'sửa'), false); assert.match(msg, /khóa sổ/);
  assert.equal(f({ ngay: '2026-11-02', dot: 'L1' }, 'sửa'), false); assert.match(msg, /L1/);
  XEM_LT = { lo: 'L0' }; assert.equal(f([], 'nhập'), false);
  // các thao tác ghi đều đi qua đây
  for (const s of ["assertWritable(phieuDaoDs(old), 'hủy phiếu')", "assertWritable({ ngay: todayISO() }, 'lưu biên bản kiểm kê')", "assertWritable([], 'nhập dữ liệu trao đổi')", "'bỏ đánh dấu khớp')"]) assert.ok(SRC.includes(s), s);
});

test('[P0] Cân đối kho: BDMT nền bằng 0 hoặc độ khô không hợp lệ thì dừng trước khi chia', () => {
  const g = cut("const go = $('#cd_go');", "snapshotUndo();");
  assert.match(g, /if \(!\(sM\(base\) > 0\) \|\| !\(dk > 0 && dk < 1\)\) \{/);
});

test('[P0] Kết quả lô: độ khô suy từ BDMT/MT chỉ khi cả hai dương và tỷ lệ trong (0,1)', () => {
  const f = new Function(cut('function dkKetQuaLo(', '\nfunction ') + '\nreturn dkKetQuaLo;')();
  assert.equal(f({ dk: 0.5 }), 0.5);
  assert.equal(f({ sbd: -4, smt: 10 }), 0.47, 'BDMT âm: không suy ra độ khô âm');
  assert.equal(f({ sbd: 4, smt: 0 }), 0.47);
  assert.equal(f({ sbd: 12, smt: 10 }), 0.47);
  assert.equal(f({ sbd: 4.5, smt: 10 }), 0.45);
});

test('[P0] Đổi mã kho qua engine: đổi đủ các trường liên quan, chế độ thử không ghi, phiếu khóa được báo', () => {
  const st = { phieu: [{ id: 'a', kho: 'TS', ngay: '2026-11-01' }, { id: 'b', kho: 'DN', ckDich: 'TS', ngay: '2026-10-01' }], canXe: [{ id: 'c', tram: 'TS' }], kiemKe: [{ kho: 'TS' }],
    cfg: { khoXuatBan: ['TS', 'DN'] }, canMap: { 'TS|NK': { kho: 'TS' } }, danhMuc: { tramCan: [] } };
  const thu = E.renameEntityCode(st, 'kho', 'TS', 'TSN', { dryRun: true, locked: p => p.ngay <= '2026-10-31' });
  assert.deepEqual(thu.khoa, ['b']); assert.equal(st.phieu[0].kho, 'TS');
  const r = E.renameEntityCode(st, 'kho', 'TS', 'TSN', {});
  assert.ok(r.n >= 2);
  assert.equal(st.phieu[0].kho, 'TSN'); assert.equal(st.phieu[1].ckDich, 'TSN');
  assert.equal(st.canXe[0].tram, 'TS', 'mã trạm trên phiếu cân giữ nguyên');
  assert.deepEqual(st.cfg.khoXuatBan, ['TSN', 'DN']); assert.equal(st.kiemKe[0].kho, 'TSN'); assert.equal(st.canMap['TS|NK'].kho, 'TSN');
});

test('[P2] Thông tin sao lưu: đọc lại được sau khi sao lưu, không kẹt cờ đang đọc, không hiện số giả', async () => {
  let goi = 0, ds = [], foot = 0;
  const env = { NATIVE: true, window: { native: { listBackups: async () => { goi++; return ds; } } }, $: () => ({}), renderFoot: () => { foot++; } };
  const code = cut('const _backupMeta =', 'function renderFoot(');
  const f = new Function(...Object.keys(env), code + '\nreturn { fetchBackupMeta, lamMoiBackupMeta, m: _backupMeta };')(...Object.values(env));
  f.fetchBackupMeta(); await new Promise(r => setTimeout(r, 5));
  assert.equal(goi, 1); assert.equal(f.m.fetching, false); assert.equal(f.m.loaded, true); assert.equal(f.m.count, 0);
  f.fetchBackupMeta(); await new Promise(r => setTimeout(r, 5));
  assert.equal(goi, 1, 'đã đọc rồi: renderFoot không đọc lại liên tục');
  ds = [{ mtime: Date.now() }, { mtime: Date.now() - 1000 }];
  f.lamMoiBackupMeta(); await new Promise(r => setTimeout(r, 5));
  assert.equal(goi, 2); assert.equal(f.m.count, 2); assert.match(f.m.time, /^\d\d:\d\d$/);
  env.window.native.listBackups = async () => { throw new Error('x'); };
  assert.ok(foot >= 2);
  const foot0 = cut('function renderFoot() {', '\n}\n');
  assert.ok(!/\|\| 1;/.test(foot0) && !foot0.includes('Sao lưu an toàn lúc'), 'không còn "· 1 bản" giả');
  for (const s of ["window.native.backupNow(); lamMoiBackupMeta();", "await window.native.backupNow(); lamMoiBackupMeta();"]) assert.ok(SRC.includes(s), s);
});

test('[P2] Kính Đêm là lựa chọn trên máy: chọn Kính Đêm không ghi S.theme / không lưu dữ liệu', () => {
  const store = {}; let saved = 0, applied = 0;
  const S = { theme: 'light' };
  const env = { S, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    save: () => { saved++; }, applyTheme: () => { applied++; }, skinPref: () => store['hak.kho.skin'] || 'suong', SKINS: ['suong', 'dem'] };
  const f = new Function(...Object.keys(env), cut('function chonSkin(', '\nfunction ') + '\nreturn chonSkin;')(...Object.values(env));
  f('dem');
  assert.equal(S.theme, 'light'); assert.equal(saved, 0); assert.equal(store['hak.kho.skin'], 'dem'); assert.equal(applied, 1);
  f('suong'); assert.equal(saved, 0);
  // máy dùng bản cũ (đã ghi S.theme = 'dark' khi chọn Kính Đêm): rời Kính Đêm trả lại chế độ sáng một lần
  store['hak.kho.skin'] = 'dem'; store['hak.kho.themeTruocDem'] = 'light'; S.theme = 'dark';
  f('suong'); assert.equal(S.theme, 'light'); assert.equal(saved, 1); assert.equal(store['hak.kho.themeTruocDem'], undefined);
});

test('[P2] Dọn giao diện: không còn onclick nội tuyến, datalist thừa, ô chiều mượn ẩn, Fast-Track chưa có chức năng; chỉ một MutationObserver', () => {
  assert.ok(!/ on(click|change|input)="/.test(SRC), 'không còn thuộc tính sự kiện nội tuyến trong mã giao diện');
  assert.ok(!SRC.includes('window.tinhLaiHHVC'));
  assert.ok(SRC.includes("const vcre = $('#hh_vcre'); if (vcre) vcre.onclick = () => tinhLaiHHVC();"));
  assert.ok(!SRC.includes("dl('l_dot'") && !SRC.includes('id="e_cm"') && !SRC.includes('id="w_fast"'));
  assert.equal((SRC.match(/new MutationObserver\(/g) || []).length, 1);
  // bảng chọn cột: lắng nghe "bấm ra ngoài" chỉ khi mở
  const cp = cut('const dongColPop =', "$('#colPop').onclick");
  assert.match(cp, /removeEventListener\('click', dongColPop\)/);
  assert.ok(!SRC.includes("document.addEventListener('click', () => { const p = $('#colPop'); if (p) p.hidden = true; }, { once: true });"));
});

test('[P2] Đánh dấu "đang nhập dở" theo ủy quyền sự kiện: chỉ ô nhập trong hộp thoại đang mở, bỏ ô tìm kiếm', () => {
  const f = new Function(cut('function laOFormDirty(', '\n}\n') + '\n}\nreturn laOFormDirty;')();
  const el = (o, dlg) => Object.assign({ matches: s => s === 'input,select,textarea' ? true : s === '[data-no-dirty]' ? !!o.noDirty : false, closest: () => dlg, type: 'text' }, o);
  const dlg = { id: 'dlg', matches: () => false };
  assert.equal(f(el({}, dlg)), true);
  assert.equal(f(el({ type: 'search' }, dlg)), false);
  assert.equal(f(el({}, null)), false, 'ô lọc ngoài hộp thoại không tính');
  assert.equal(f(el({}, { id: 'unsavedSwitchDlg', matches: () => false })), false);
  assert.match(cut('function save() {', '\n'), /formDirty = false;/);
});

test('[Bảo mật] Bản phát hành: tắt DevTools, cấm <webview>, chặn F12 / Ctrl+Shift+I / Cmd+Alt+I ở mọi cửa sổ', () => {
  const { apDungBaoVeCuaSo, webPrefsBaoVe, laPhimDevTools } = require('../src/bao-ve-cua-so');
  assert.deepEqual(webPrefsBaoVe({ isPackaged: true }), { devTools: false, webviewTag: false });
  assert.deepEqual(webPrefsBaoVe({ isPackaged: false }), { devTools: true, webviewTag: false });
  const k = (key, o) => Object.assign({ type: 'keyDown', key }, o);
  for (const x of [k('F12'), k('I', { control: true, shift: true }), k('j', { control: true, shift: true }), k('i', { meta: true, alt: true }), k('c', { control: true, shift: true })]) assert.equal(laPhimDevTools(x), true, JSON.stringify(x));
  for (const x of [k('i', { control: true }), k('c', { control: true }), k('F5'), Object.assign(k('F12'), { type: 'keyUp' })]) assert.equal(laPhimDevTools(x), false, JSON.stringify(x));
  // đăng ký trên mọi webContents
  const nghe = {}; const app = { isPackaged: true, on: (ev, fn) => { nghe[ev] = fn; } };
  apDungBaoVeCuaSo(app);
  const h = {}; let dong = 0; const wc = { on: (ev, fn) => { h[ev] = fn; }, closeDevTools: () => { dong++; } };
  nghe['web-contents-created']({}, wc);
  let chan = 0; h['will-attach-webview']({ preventDefault: () => { chan++; } });
  h['before-input-event']({ preventDefault: () => { chan++; } }, k('F12'));
  h['devtools-opened'](); assert.equal(chan, 2); assert.equal(dong, 1);
  // cả 4 loại cửa sổ đều có webPrefsBaoVe
  const fs = require('fs');
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.equal((main.match(/\.\.\.webPrefsBaoVe\(app\)/g) || []).length, 2);
  assert.match(main, /apDungBaoVeCuaSo\(app\);/);
  for (const f of ['src/license/index.js', 'src/license/launcher.js']) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), /webPrefsBaoVe\(app\)/, f);
});

test('[Bảo mật] clock.json + dongHoCuoi có chữ ký: sửa tay bị bỏ qua, tệp cũ chưa ký chuyển đổi một lần, mất hết nguồn tin cậy mới khóa', () => {
  const fs = require('fs'), os = require('os');
  const CS = require('../src/license/clock-sign');
  const L = require('../src/license');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clk-')), f = path.join(dir, 'clock.json');
  const act = 1700000000, T = 1800000000;
  // 1. tệp cũ { t } (bản ≤ 3.8.2), dữ liệu chưa ký: vẫn mở được, đánh dấu legacy
  fs.writeFileSync(f, JSON.stringify({ t: T }));
  let r = L.assessClock({ clockFilePath: f, dbClock: null, activatedAt: act, hasLicense: true });
  assert.equal(r.ok, true); assert.equal(r.t, T); assert.equal(r.legacy, true); assert.equal(r.tampered, false);
  // 2. lần ghi kế tiếp chuyển sang dạng ký, seq tăng dần
  CS.ghiTep(f, T + 10); let o = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.equal(o.v, 1); assert.equal(o.seq, 1); assert.equal(CS.phanLoaiTep(o).status, 'ok');
  CS.ghiTep(f, T + 20); o = JSON.parse(fs.readFileSync(f, 'utf8')); assert.equal(o.seq, 2);
  r = L.assessClock({ clockFilePath: f, dbClock: String(T + 20), dbSig: CS.kyDb(T + 20), activatedAt: act, hasLicense: true });
  assert.equal(r.ok, true); assert.equal(r.t, T + 20); assert.equal(r.tampered, false); assert.equal(r.legacy, false);
  // 3. sửa tay t trong tệp (lùi mốc giờ): chữ ký sai -> bỏ qua tệp, dùng dongHoCuoi còn đúng, ghi nhận tampered
  fs.writeFileSync(f, JSON.stringify(Object.assign({}, o, { t: act + 5 })));
  r = L.assessClock({ clockFilePath: f, dbClock: String(T + 20), dbSig: CS.kyDb(T + 20), activatedAt: act, hasLicense: true });
  assert.equal(r.ok, true); assert.equal(r.t, T + 20); assert.equal(r.fileStatus, 'tampered'); assert.equal(r.tampered, true);
  // 4. thay bằng tệp cũ chưa ký khi dữ liệu đã ở chế độ ký: coi là sửa tay
  fs.writeFileSync(f, JSON.stringify({ t: act + 5 }));
  r = L.assessClock({ clockFilePath: f, dbClock: String(T + 20), dbSig: CS.kyDb(T + 20), activatedAt: act, hasLicense: true });
  assert.equal(r.fileStatus, 'tampered'); assert.equal(r.t, T + 20);
  // 5. sửa cả dongHoCuoi (chữ ký không khớp) và tệp: không còn nguồn tin cậy trên hồ sơ đã kích hoạt -> khóa (như khi mất cả hai)
  r = L.assessClock({ clockFilePath: f, dbClock: String(act + 5), dbSig: CS.kyDb(T + 20), activatedAt: act, hasLicense: true });
  assert.equal(r.ok, false); assert.equal(r.code, 'clock_anomaly'); assert.equal(r.tampered, true);
  // 6. chưa có giấy phép (cài mới): không khóa
  r = L.assessClock({ clockFilePath: f, dbClock: null, hasLicense: false });
  assert.equal(r.ok, true);
  // 7. khóa ký cố định theo sản phẩm: không phụ thuộc mã lần cài / đường dẫn, nên cập nhật hay chuyển thư mục không làm hỏng chữ ký
  const f2 = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'clk2-')), 'clock.json');
  CS.ghiTep(f2, T); fs.copyFileSync(f2, f);
  assert.equal(CS.docTep(f).status, 'ok');
  // main.js ghi cả chữ ký dongHoCuoiSig; Launcher dùng cùng quy tắc đọc
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(main, /store\.setMeta\('dongHoCuoiSig', require\('\.\/license\/clock-sign'\)\.kyDb\(t\)\)/);
  assert.match(main, /dbSig = store \? store\.getMeta\('dongHoCuoiSig'\) : null/);
  assert.match(fs.readFileSync(path.join(ROOT, 'src/license/launcher.js'), 'utf8'), /require\('\.\/clock-sign'\)\.docTep\(clockFilePath\)/);
});

test('[Bảo mật] Khóa fuse Electron khi đóng gói (afterPack): tắt RunAsNode / NODE_OPTIONS / --inspect, bật mã hóa cookie, chỉ nạp app.asar', async () => {
  const pkg = require('../package.json');
  assert.equal(pkg.build.afterPack, 'scripts/afterPack.js');
  assert.ok(pkg.devDependencies['@electron/fuses'], '@electron/fuses trong devDependencies');
  assert.equal(pkg.build.asar, true, 'OnlyLoadAppFromAsar cần app.asar');
  const ap = require('../scripts/afterPack.js');
  assert.deepEqual(ap.FUSE_CAN_KHOA, { RunAsNode: false, EnableNodeOptionsEnvironmentVariable: false, EnableNodeCliInspectArguments: false, EnableCookieEncryption: true, OnlyLoadAppFromAsar: true });
  const { FuseV1Options, FuseVersion } = await import('@electron/fuses');
  const cfg = await ap.cauHinhFuse();
  assert.equal(cfg.version, FuseVersion.V1);
  assert.equal(cfg[FuseV1Options.RunAsNode], false); assert.equal(cfg[FuseV1Options.OnlyLoadAppFromAsar], true);
  assert.equal(cfg[FuseV1Options.EnableEmbeddedAsarIntegrityValidation], undefined, 'chưa bật kiểm tra toàn vẹn asar');
  const ctx = { electronPlatformName: 'win32', appOutDir: 'D:/out', packager: { appInfo: { productFilename: 'Kho Dam Keo HAK' } } };
  assert.equal(ap.duongDanExe(ctx).replace(/\\/g, '/'), 'D:/out/Kho Dam Keo HAK.exe');
  await assert.rejects(() => ap(Object.assign({}, ctx, { appOutDir: path.join(require('os').tmpdir(), 'khong-co-' + Date.now()) })), /không thấy file chạy/);
});
