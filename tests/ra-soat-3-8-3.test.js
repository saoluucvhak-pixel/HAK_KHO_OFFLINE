// tests/ra-soat-3-8-3.test.js
// Hồi quy cho các lỗi tìm thấy khi rà soát 3.8.2: nhập phiếu cân theo mẫu (ô số / ô ngày / đơn vị tấn / hệ ngày 1904),
// trùng số phiếu trong cùng tệp, ngày không có thật, giờ gần nửa đêm, báo cáo dòng chảy hàng hóa.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function getXlsxLib() {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const m = html.match(/<script>(\/\*! xlsx\.js[\s\S]*?)<\/script>\s*<script>/);
  if (!m) throw new Error('Không tìm thấy xlsx.js nhúng trong index.html');
  const sandbox = { console };
  sandbox.global = sandbox; sandbox.window = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(m[1], sandbox);
  return sandbox.XLSX || sandbox.window.XLSX;
}
const XLSX = getXlsxLib();
const E = require('../renderer-src/engine.js');

// Tạo tệp như người dùng lưu từ Excel rồi đọc lại đúng cách ứng dụng đọc (XLSX.read từ mảng byte)
function luuRoiDoc(rows, chinhO, opt = {}) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (chinhO) chinhO(ws);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  if (opt.date1904) wb.Workbook = Object.assign(wb.Workbook || {}, { WBProps: { date1904: true } });
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return XLSX.read(buf, { type: 'array' });
}
const MAU = (donVi, them = {}) => Object.assign({ name: 'Mẫu', sheetName: 'Sheet1', headerRow: 1, fallbackUnit: donVi,
  mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'KL hàng' } }, them);

test('[3.8.3] Đơn vị tấn, ô số định dạng 3 chữ số thập phân: 24,525 tấn = 24.525 kg (không ×1000 lần nữa)', () => {
  const wb = luuRoiDoc([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', '2026-10-01', 24.525], ['002', '43C-2', '2026-10-01', 24.5]],
    ws => { ws.D2.z = '0.000'; ws.D3.z = '0.000'; });
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('tấn'), 't.xlsx');
  assert.equal(r.ok, true);
  assert.deepEqual(r.rows.map(x => x.kl), [24525, 24500]);
});

test('[3.8.3] Đơn vị tấn, KL ghi dạng chữ "25,480" / "1.250": đọc là thập phân rồi ×1000', () => {
  const wb = luuRoiDoc([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', '2026-10-01', '25,480'], ['002', '43C-2', '2026-10-01', '1.250']]);
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('tấn'), 't.xlsx');
  assert.deepEqual(r.rows.map(x => x.kl), [25480, 1250]);
});

test('[3.8.3] Đơn vị kg giữ quy tắc cũ: chữ "25.480" = 25.480 kg; số phiếu "0012" giữ số 0 đầu', () => {
  const wb = luuRoiDoc([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['0012', '43C-1', '2026-10-01', '25.480'], ['0013', '43C-2', '2026-10-01', 18500]]);
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('kg'), 't.xlsx');
  assert.deepEqual(r.rows.map(x => [x.soPhieu, x.kl]), [['0012', 25480], ['0013', 18500]]);
});

test('[3.8.3] Ô ngày định dạng ngắn của Excel (m/d/yy) và ngày giờ: đọc theo giá trị ô, không theo chữ hiển thị', () => {
  const ser = 46296; // 01/10/2026
  const wb = luuRoiDoc([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', ser, 20000], ['002', '43C-2', ser + 8.4 / 24, 21000]],
    ws => { ws.C2.t = 'n'; ws.C2.z = 14; ws.C3.t = 'n'; ws.C3.z = 'm/d/yyyy h:mm'; });
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('kg'), 't.xlsx');
  assert.equal(r.rows.length, 2, JSON.stringify(r.skipped));
  assert.deepEqual(r.rows.map(x => x.ngay), ['2026-10-01', '2026-10-01']);
  assert.equal(r.rows[1].gio1, '08:24');
});

test('[3.8.3] Tệp lưu theo hệ ngày 1904 (Excel Mac): ngày không lệch 4 năm', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', 46296 - 1462, 20000]]);
  const wb = { SheetNames: ['Sheet1'], Sheets: { Sheet1: ws }, Workbook: { WBProps: { date1904: true } } };
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('kg'), 't.xlsx');
  assert.equal(r.rows[0].ngay, '2026-10-01');
  const wb1900 = { SheetNames: ['Sheet1'], Sheets: { Sheet1: XLSX.utils.aoa_to_sheet([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', 46296, 20000]]) } };
  assert.equal(E.parseCanWithTemplate(wb1900, XLSX, MAU('kg'), 't.xlsx').rows[0].ngay, '2026-10-01');
});

test('[3.8.3] Mẫu có cột Số phiếu: dòng trống số phiếu bị báo "Thiếu số phiếu", không lặng lẽ gộp mất', () => {
  const wb = luuRoiDoc([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['', '43C-1', '2026-10-01', 20000], ['', '43C-2', '2026-10-01', 21000], ['15', '43C-3', '2026-10-01', 22000]]);
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('kg'), 't.xlsx');
  assert.equal(r.rows.length, 1);
  assert.equal(r.skipped.filter(x => x.why === 'Thiếu số phiếu').length, 2);
});

test('[3.8.3] Hai xe khác nhau cùng số phiếu trong một tệp: dòng sau vào res.trongTep, không lẫn với trùng phiếu cũ', () => {
  const st = { phieu: [], canXe: [] };
  const map = { 'Nhập hàng': { loai: 'TT', hinhThuc: 'MUON_QS', kho: 'K', dot: 'L1' } };
  const rows = [
    { soPhieu: '15', bienSo: '43C-1', ngay1: '2026-10-01', gio1: '08:00', kl: 25000, nhom: 'Nhập hàng' },
    { soPhieu: '15', bienSo: '43C-9', ngay1: '2026-10-01', gio1: '10:00', kl: 26000, nhom: 'Nhập hàng' },
  ];
  const r = E.applyCanImport(st, rows, map, { tram: 'T', dateBasis: '1', at: 'a' });
  assert.equal(r.added, 1);
  assert.equal(r.trongTep.length, 1);
  assert.equal(r.changed.length, 0);
  // nhập lại cùng tệp: cả hai dòng là trùng phiếu đã có (không phải trùng trong tệp)
  const r2 = E.applyCanImport(st, rows, map, { tram: 'T', dateBasis: '1', at: 'b' });
  assert.equal(r2.trongTep.length, 0);
  assert.equal(r2.dup.length + r2.changed.length, 2);
});

test('[3.8.3] toISO chỉ nhận ngày có thật; cho phép giờ phía sau', () => {
  assert.equal(E.toISO('31/02/2026'), null);
  assert.equal(E.toISO('10/13/2026'), null);
  assert.equal(E.toISO('2026-13-01'), null);
  assert.equal(E.toISO('29/02/2028'), '2028-02-29');
  assert.equal(E.toISO('01/10/2026 08:30'), '2026-10-01');
  assert.equal(E.toISO('1/9/2026'), '2026-09-01');
  assert.equal(E.toISO('2026-10-01'), '2026-10-01');
});

test('[3.8.3] Giờ 23:59:45 không thành "24:00" và vẫn được kiểm tra trùng gần nửa đêm', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng'], ['001', '43C-1', 46296 + (23 * 3600 + 59 * 60 + 45) / 86400, 20000]]);
  const wb = { SheetNames: ['Sheet1'], Sheets: { Sheet1: ws } };
  const r = E.parseCanWithTemplate(wb, XLSX, MAU('kg'), 't.xlsx');
  assert.equal(r.rows[0].gio1, '23:59');
  assert.equal(r.rows[0].ngay, '2026-10-01');
});

test('[3.8.3] Dòng chảy hàng hóa: phiếu cân đối CDXB không tính là xuất tàu; hao hụt VC lấy MT thật', () => {
  const ps = [
    { id: 'a', dot: 'L1', ky: '112026', loai: 'TT', kho: 'TS', hinhThuc: 'TTXB', mt: 200, doKho: 0.5, bdmt: 100, ngay: '2026-11-01', trangThai: 'THUC_TE' },
    { id: 'b', dot: 'L1', ky: '112026', loai: 'XK', kho: 'TS', hinhThuc: 'XB', mt: 90, doKho: 0.5, bdmt: 45, bdmtTay: true, ngay: '2026-11-05', trangThai: 'THUC_TE' },
    { id: 'c', dot: 'L1', ky: '112026', loai: 'XK', kho: 'TS', hinhThuc: 'CDXB', mt: 4, doKho: 0.5, bdmt: 2, bdmtTay: true, ngay: '2026-11-06', trangThai: 'THUC_TE' },
    { id: 'd', dot: 'L1', ky: '112026', loai: 'XK', kho: 'TS', hinhThuc: 'HH', mt: 3, doKho: 0.4, bdmt: 1.2, bdmtTay: true, ngay: '2026-11-06', trangThai: 'THUC_TE' },
  ];
  const f = E.dongChayHangHoa(ps, []);
  assert.equal(f.summary.xuatBanTauMT, 90);
  const hao = f.links.find(l => l.to === 'HAO_VC');
  assert.ok(hao, JSON.stringify(f.links));
  assert.equal(hao.valueMT, 3);
});

// ===== Giao diện (mã ghép từ renderer-src, chạy hàm thật với dữ liệu giả) =====
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(__dirname, '../renderer-src')).replace(/\r\n/g, '\n'); // Windows checkout CRLF
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i > 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };

test('[3.8.3] Phiếu cân đối thuộc kỳ đã khóa sổ: không xóa / không mở lại để sửa được (trước đây chỉ chặn lô đã đóng)', async () => {
  const P = o => Object.assign({ deleted: false, kho: 'TS', bdmt: 1, dot: 'L1' }, o);
  const S = { phieu: [P({ id: 'cd', nguon: 'DGL', loai: 'XK', ngay: '2026-10-31' }), P({ id: 'x', loai: 'XK', ngay: '2026-11-03', canDoiId: 'cd' })] };
  const toasts = []; let hoi = 0;
  const env = { S, daKhoa: n => n <= '2026-10-31', loDong: () => false, dVN: x => x, khoaDen: () => '2026-10-31', toast: m => { toasts.push(m); }, confirmReason: async () => { hoi++; return 'ly do'; },
    f2: x => String(x), snapshotUndo() {}, bump() {}, log() {}, save() {}, render() {}, CD: {}, DG: {}, location: {} };
  const code = cut('function khoaCanDoi(', 'function boKhop(');
  const f = new Function(...Object.keys(env), code + '\nreturn { xoaCanDoi, suaCanDoi, khoaCanDoi };')(...Object.values(env));
  assert.equal(await f.xoaCanDoi(S.phieu[0]), false);
  assert.equal(hoi, 0, 'không hỏi lý do khi đã bị chặn');
  assert.equal(S.phieu[0].deleted, false);
  f.suaCanDoi(S.phieu[0]);
  assert.equal(S.phieu[0].deleted, false);
  assert.equal(S.phieu[1].canDoiId, 'cd', 'không mở lại phiếu đã cân đối');
  assert.equal(toasts.length, 2);
  // phiếu cân đối mở (chưa khóa) vẫn xóa được như cũ
  const env2 = Object.assign({}, env, { daKhoa: () => false });
  const S2 = env2.S = { phieu: [P({ id: 'cd', nguon: 'CDXB', loai: 'XK', ngay: '2026-11-30' }), P({ id: 'x', loai: 'XK', ngay: '2026-11-03', canDoiId: 'cd' })] };
  const f2 = new Function(...Object.keys(env2), code + '\nreturn { xoaCanDoi };')(...Object.values(env2));
  assert.equal(await f2.xoaCanDoi(S2.phieu[0]), true);
  assert.equal(S2.phieu[0].deleted, true);
  assert.equal(S2.phieu[1].canDoiId, undefined);
});

test('[3.8.3] Sửa phiếu: độ khô thực tế (chứng thư) ngoài khoảng 0–1 bị chặn như độ khô thường', () => {
  assert.match(SRC, /q\.dkThucTe != null && \(q\.dkThucTe <= 0 \|\| q\.dkThucTe >= 1\)/);
});

test('[3.8.3] Danh sách kho đã chốt (chotDa) được lưu bền: có trong khóa meta của giao diện và của SQLite', () => {
  assert.match(cut('const DELTA_META', ';\n'), /'chotDa'/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/db.js'), 'utf8').match(/const META_KEYS = \[[^\]]*\]/)[0], /'chotDa'/);
});

test('[3.8.3] Hộp thoại "không xóa được phiếu cân" thoát ký tự HTML trong số phiếu / lô lấy từ tệp nhập', () => {
  const code = cut('function xoaPhieuCan(', '\n}\n');
  assert.match(code, /esc\(\[\.\.\.new Set\(khoa\.map/);
  assert.match(code, /esc\(\[\.\.\.new Set\(tk\.map/);
});
