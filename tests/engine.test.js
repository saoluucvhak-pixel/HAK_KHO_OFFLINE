// Bộ kiểm thử lõi tính toán – chạy: node --test tests/   (Node 18+)
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('path'), fs = require('fs');
const E = require('../renderer-src/engine.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const TH = [{ thang: '102026', dot: 'L1', tyLe: 0.0315 }];
const P = (o) => Object.assign({ trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' }, o);

test('toNum: dấu phẩy thập phân, nghìn kiểu VN, kiểu EN đầy đủ', () => {
  assert.equal(E.toNum('0,4773'), 0.4773); assert.equal(E.toNum('0.4773'), 0.4773);
  assert.equal(E.toNum('1.807,29'), 1807.29); assert.equal(E.toNum('1,807.29'), 1807.29);
  assert.equal(E.toNum('1,234'), 1.234); assert.equal(E.toNum(''), null);
});
test('fmt: định dạng Việt Nam, số rất nhỏ về 0', () => {
  assert.equal(E.fmt(1234567.891), '1.234.567,89'); assert.equal(E.fmt(0.47734, 4), '0,4773');
  assert.equal(E.fmt(-0.001), '0,00'); assert.equal(E.fmt(null), '—');
});
test('calc NTP: MT sau tiêu hao và BDMT', () => {
  const c = E.calc(P({ id: 's', loai: 'SX', ngay: '2026-10-01', hinhThuc: 'NTP', kho: 'HAKDN', klGo: 1000, doKho: 0.452 }), E.thMap(TH));
  near(c.sMT, 968.5); near(c.sBD, 437.762);
});
test('calc NTP thiếu tiêu hao → cờ thiếu, không âm thầm bỏ qua', () => {
  const ps = [P({ id: 's', loai: 'SX', ngay: '2026-11-01', ky: '112026', hinhThuc: 'NTP', kho: 'HAKDN', klGo: 100, doKho: 0.45 })];
  const iss = E.validate(ps, TH, {}, '2026-12-01');
  assert.ok(iss.some(i => i.rule === 'THIEU_TIEU_HAO'));
});
test('FIFO: xuất lấy lô nhập trước, độ khô bình quân theo lô', () => {
  const ps = [
    P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40 }),
    P({ id: 'b', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.50, bdmt: 50 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'XB', kho: 'K', mt: 150, doKhoTheo: 'FIFO' })];
  const R = E.resolve(ps, TH); const x = R.list.find(p => p.id === 'x');
  near(x.bdmt, 65); near(x.doKho, 65 / 150);
});
test('FIFO: xuất vượt tồn dùng độ khô lô gần nhất và báo FIFO_VUOT_TON', () => {
  const ps = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'XB', kho: 'K', mt: 120, doKhoTheo: 'FIFO' })];
  const R = E.resolve(ps, TH); near(R.list[1].bdmt, 48);
  const iss = E.validate(R.list, TH, { _meta: R.meta }, '2026-12-01'); assert.ok(iss.some(i => i.rule === 'FIFO_VUOT_TON'));
});
test('Trung chuyển: nhập theo xuất lấy đúng độ khô FIFO kho đi', () => {
  const ps = [P({ id: 's', loai: 'SX', ngay: '2026-10-01', hinhThuc: 'NTP', kho: 'HAKDN', klGo: 1000, doKho: 0.452 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'TTXB', kho: 'HAKDN', mt: 500, doKhoTheo: 'FIFO' }),
    P({ id: 'n', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'TTXB', kho: 'TS', mt: 500, doKhoTheo: 'THEO_XUAT', pairId: 'x' })];
  const R = E.resolve(ps, TH); near(R.list[2].bdmt, 226); near(R.list[2].doKho, 0.452);
});
test('Phiếu đảo: hủy phiếu nhập đưa tồn về như cũ', () => {
  const a = P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.4, bdmt: 40 });
  const d = P({ id: 'd', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: -100, doKho: 0.4, bdmt: -40, bdmtTay: true, nguon: 'DAO', daoCua: 'a' });
  const s = E.sumRows(E.thNxt(E.resolve([a, d], TH).list, TH)); near(s.clBD, 0); near(s.clMT, 0);
});
test('Phiếu nháp / chờ / kế hoạch / đã xóa không vào tồn', () => {
  const ps = ['NHAP', 'KE_HOACH', 'CHO_DUYET'].map((t, i) => P({ id: 'p' + i, loai: 'TT', ngay: '2026-10-01', hinhThuc: 'DC', kho: 'K', mt: 10, doKho: 0.5, bdmt: 5, trangThai: t }))
    .concat([P({ id: 'z', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'DC', kho: 'K', mt: 10, doKho: 0.5, bdmt: 5, deleted: true })]);
  near(E.sumRows(E.thNxt(ps, TH)).clBD, 0);
});
test('Kiểm tra: độ khô ngoài khoảng và BDMT > MT', () => {
  const ps = [P({ id: 'a', loai: 'TT', ngay: '2026-05-30', hinhThuc: 'MUON_DH', kho: 'TS', mt: 1.43, bdmt: 698.93, doKho: 488.76, bdmtTay: true })];
  assert.ok(E.validate(ps, TH, {}, '2026-12-01').some(i => i.rule === 'DO_KHO' && i.level === 'CAO'));
});
test('Cân đối trung chuyển: chênh FIFO – thực tế', () => {
  const ps = [P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'TT', kho: 'HAKDN', mt: 687.88, doKho: 0.465, bdmt: 687.88 * 0.465, bdmtTay: true }),
    P({ id: 'n', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'TT', kho: 'TS', mt: 685.4, doKho: 0.458, bdmt: 685.4 * 0.458, pairId: 'x', doKhoTheo: 'TAY' })];
  const r = E.canDoiTrungChuyen(ps, { chuyenCodes: ['TT'] }); near(r[0].remain, 687.88 * 0.465 - 685.4 * 0.458, 1e-6);
});
test('Cân đối kho xuất bán: còn lệch = nhập − XB − xuất khác', () => {
  const ps = [P({ id: 'n', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'TTXB', kho: 'TS', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'XB', kho: 'TS', mt: 90, doKho: 0.5, bdmt: 45 })];
  const r = E.canDoiXuatBan(ps, { khoXuatBan: ['TS'], ttxbCodes: ['TTXB'] }, '2026-10-31'); near(r[0].remain, 5); near(r[0].dkXB, 0.5);
});
test('Phiếu cân: gom theo ngày + kiểu cân, chống trùng, trung chuyển sinh cặp', () => {
  const st = { phieu: [], canXe: [] }, rows = [
    { soPhieu: '1', ngay1: '2026-10-01', kl: 25000, kieuCan: 'Trung Chuyển', nhom: 'Trung Chuyển' },
    { soPhieu: '2', ngay1: '2026-10-01', kl: 15000, kieuCan: 'Trung Chuyển', nhom: 'Trung Chuyển' }];
  const map = { 'Trung Chuyển': { loai: 'CHUYEN', hinhThuc: 'TT', kho: 'HAKDN', khoDen: 'TS', dot: 'L1' } };
  const r = E.applyCanImport(st, rows, map, { tram: 'HAKDN', dateBasis: 1, at: 'x' });
  assert.equal(st.canXe.length, 2); assert.equal(st.phieu.length, 2); near(st.phieu[0].mt, 40);
  const r2 = E.applyCanImport(st, rows, map, { tram: 'HAKDN', dateBasis: 1, at: 'y' });
  assert.equal(st.canXe.length, 2); assert.equal(r2.dup.length, 2);
});
const XLSX_FILE = process.env.KHO_XLSX || '/mnt/user-data/uploads/kho_hak_180926.xlsx';
let XLSX_LIB = null; try { XLSX_LIB = require('xlsx'); } catch (e) { /* không có thư viện → test bị bỏ qua có ghi rõ, không "đạt" giả */ }
test('Hồi quy: file kho 18/09 → tồn BDMT −706,56; nhập 232.841,38; xuất 233.547,94', { skip: (!fs.existsSync(XLSX_FILE) && 'thiếu file kho mẫu (đặt biến KHO_XLSX)') || (!XLSX_LIB && 'thiếu thư viện xlsx (npm i --no-save xlsx)') }, () => {
  const XLSX = XLSX_LIB;
  const A = E.parseWorkbook(XLSX.read(fs.readFileSync(XLSX_FILE)), XLSX, 'kho');
  const s = E.sumRows(E.thNxt(E.resolve(A.phieu, A.tieuHao).list, A.tieuHao));
  near(s.clBD, -706.5587, 1e-3); near(s.tnBD != null ? s.tnBD : s.nBD + s.sBD, 232841.38108, 1e-2); near(s.xBD, 233547.939808, 1e-3);
});
test('pairIndex: tìm phiếu xuất đối ứng theo pairId và theo bộ phiếu cân', () => {
  const x1 = P({ id: 'x1', loai: 'XK', nguon: 'CAN', canIds: ['b', 'a'] }), n1 = P({ id: 'n1', loai: 'TT', nguon: 'CAN', canIds: ['a', 'b'] });
  const x2 = P({ id: 'x2', loai: 'XK' }), n2 = P({ id: 'n2', loai: 'TT', pairId: 'x2' });
  const ix = E.pairIndex([x1, n1, x2, n2]); assert.equal(ix.source(n1).id, 'x1'); assert.equal(ix.source(n2).id, 'x2');
});
test('B04: phiếu kho "sửa tay số lượng" không nhận thêm xe – xe mới vào phiếu kho mới', () => {
  const st = { phieu: [], canXe: [] }, map = { 'Nhập hàng': { loai: 'TT', hinhThuc: 'MUON_QS', kho: 'K', dot: 'L1' } };
  E.applyCanImport(st, [{ soPhieu: '1', ngay1: '2026-10-01', kl: 10000, nhom: 'Nhập hàng' }], map, { tram: 'T', dateBasis: '1', at: 'a' });
  st.phieu[0].slTay = true; st.phieu[0].mt = 99;
  E.applyCanImport(st, [{ soPhieu: '2', ngay1: '2026-10-01', kl: 5000, nhom: 'Nhập hàng' }], map, { tram: 'T', dateBasis: '1', at: 'b' });
  assert.equal(st.phieu.length, 2); assert.equal(st.phieu[0].mt, 99); near(st.phieu[1].mt, 5);
});
test('Độ khô xuất: FIFO / bình quân tức thời / bình quân tháng', () => {
  const B = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40 }), P({ id: 'b', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.50, bdmt: 50 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'XB', kho: 'K', mt: 50 }), P({ id: 'c', loai: 'TT', ngay: '2026-10-04', hinhThuc: 'MUON_QS', kho: 'K', mt: 150, doKho: 0.60, bdmt: 90 }),
    P({ id: 'y', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 100 })];
  const run = m => { const R = E.resolve(B.map(p => (p.loai === 'XK' ? Object.assign({}, p, { doKhoTheo: m }) : p)), []).list; return [R.find(p => p.id === 'x').doKho, R.find(p => p.id === 'y').doKho, E.sumRows(E.thNxt(R, [])).clBD]; };
  const f = run('FIFO'), t = run('BQ_TT'), k = run('BQ_KY');
  near(f[0], 0.40); near(f[1], 0.45); near(f[2], 115);
  near(t[0], 0.45); near(t[1], 0.525); near(t[2], 105);
  near(k[0], 180 / 350); near(k[1], 180 / 350); near(k[2], 180 - 150 * 180 / 350);
});
const recon = ps => { const R = E.resolve(ps, []); const r = E.doiSoatLo(R, []).find(x => x.kho === 'K'); return { R, r }; };
test('Đối soát sổ – lô: xuất theo chứng thư (nhập tay) → phần chênh nằm ở BDMT dư, sổ khớp lô', () => {
  const { r } = recon([P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'TTXB', kho: 'K', mt: 100, doKho: 0.45, bdmt: 45 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'XB', kho: 'K', mt: 60, doKho: 0.47, bdmt: 28.2, doKhoTheo: 'TAY' })]);
  near(r.loMT, 40); near(r.loBD, 18); near(r.resid, 27 - 28.2); near(r.lechMT, 0); near(r.lechBD, 0);
});
test('Lô chưa có độ khô: tạm tính theo bình quân lô đã biết (không lấy 0), cảnh báo DK_TAM', () => {
  const { R, r } = recon([P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40 }),
    P({ id: 'b', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: null, bdmt: null }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'XB', kho: 'K', mt: 150, doKhoTheo: 'FIFO' })]);
  const x = R.list.find(p => p.id === 'x'); near(x.doKho, 0.40); near(r.lechBD, 0);
  assert.ok(E.validate(R.list, [], { _meta: R.meta }, '2026-12-01').some(i => i.rule === 'DK_TAM'));
});
test('Xuất vượt tồn rồi hàng về bù: phần vượt định giá lại theo độ khô hàng bù, sổ khớp lô', () => {
  const { R, r } = recon([P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 50, doKho: 0.40, bdmt: 20 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'XB', kho: 'K', mt: 80, doKhoTheo: 'FIFO' }),
    P({ id: 'b', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.50, bdmt: 50 })]);
  near(R.list.find(p => p.id === 'x').bdmt, 20 + 30 * 0.5); near(r.debt, 0); near(r.loMT, 70); near(r.loBD, 35); near(r.resid, 0); near(r.lechMT, 0); near(r.lechBD, 0);
});
test('Phiếu chỉ có BDMT (điều chỉnh không MT) vào BDMT dư, sổ khớp lô', () => {
  const { r } = recon([P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'DC', kho: 'K', mt: null, bdmt: 5, bdmtTay: true })]);
  near(r.resid, 5); near(r.lechBD, 0);
});
test('Phiếu cân bằng độ khô: xuất bán chứng thư → đổi MT theo độ khô trung bình, kho giữ nguyên độ khô, sổ khớp lô', () => {
  const base = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'TTXB', kho: 'K', mt: 100, doKho: 0.45, bdmt: 45 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'XB', kho: 'K', mt: 60, doKho: 0.47, bdmt: 28.2, doKhoTheo: 'TAY' })];
  const R0 = E.resolve(base, []), m = R0.meta.get('x'); near(m.dResid, 27 - 28.2); near(m.dkLo, 0.45);
  const cb = P({ id: 'cb', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'CDTC', kho: 'K', mt: 1.2 / 0.45, bdmt: 0, bdmtTay: true, canBang: true, cbBD: -1.2 });
  const R = E.resolve(base.concat([cb]), []), r = E.doiSoatLo(R, []).find(x => x.kho === 'K');
  near(r.resid, 0); near(r.loBD / r.loMT, 0.45); near(r.soBD / r.soMT, 0.45); near(r.lechMT, 0); near(r.lechBD, 0);
});
test('Nhập số: dấu phẩy / dấu chấm không nhầm hàng nghìn', () => {
  const T = { '0,4773': 0.4773, '0.4773': 0.4773, '0.477': 0.477, '0,477': 0.477, '78.861': 78.861, '78,861': 78.861, '234.567': 234.567, '4.692,28': 4692.28, '4,692.28': 4692.28, '1.234.567': 1234567, '1,234,567': 1234567, '2.900,12': 2900.12 };
  Object.entries(T).forEach(([s, v]) => near(E.toNum(s), v));
});

test('parseChungThu: mẫu chứng thư ẩn danh (MV. DEMO A V.42) → tàu, số, MT ướt/khô, độ ẩm, độ khô', () => {
  const txt = fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_GTHV42.txt'), 'utf8');
  const r = E.parseChungThu(txt);
  assert.equal(r.tau, 'MV. DEMO A V.42');
  assert.equal(r.soCT, '99E04GPT00901-01');
  assert.equal(r.blSo, 'DEMO.42');
  assert.equal(r.ngayCT, '25/5/2026');
  assert.equal(r.mtUot, 20279.64); assert.equal(r.klKho, 10826.47);
  near(r.doAm, 46.6141, 1e-9);
  near(r.doKho, 10826.47 / 20279.64, 1e-6);
  near(r.doKhoAm, 1 - 0.466141, 1e-9);     // 1 − MC% khớp KL khô ÷ ướt
  assert.equal(r.ok, true);
});
test('parseChungThu: số kiểu VN (có dấu chấm nghìn), thiếu phần → ok = false, không ném lỗi', () => {
  const r = E.parseChungThu("Ten tau : CONDOR X\nKhoi luong : 1.200,00 TAN TU'OI / 600,00 TAN KHO\nAM: 50%");
  assert.equal(r.mtUot, 1200); assert.equal(r.klKho, 600); near(r.doKho, 0.5, 1e-9);
  const z = E.parseChungThu('không có số liệu');
  assert.equal(z.ok, false); assert.equal(z.doKho, null); assert.equal(z.tau, null);
});

test('parseChungThu: nhiều kiểu chứng thư (có dấu, tiếng Anh, số kiểu Anh, kg, chỉ có độ ẩm) – dữ liệu tổng hợp để thử', () => {
  let r = E.parseChungThu('Tên tàu: MV. ABC\nKhối lượng: 20.279,64 tấn ướt / 10.826,47 tấn khô\nĐộ ẩm: 46,6141 %');
  assert.equal(r.mtUot, 20279.64); assert.equal(r.klKho, 10826.47); assert.equal(r.tau, 'MV. ABC');
  r = E.parseChungThu('Vessel: MV X\nWet weight: 20,279.64 MT\nDry weight: 10,826.47 MT\nMoisture content: 46.61 %');
  assert.equal(r.mtUot, 20279.64); assert.equal(r.klKho, 10826.47); near(r.doAm, 46.61, 1e-9);
  r = E.parseChungThu('Độ ẩm (MC): 47,2%'); near(r.doKho, 0.528, 1e-9);
  r = E.parseChungThu('Khối lượng ướt: 5.000 kg Khối lượng khô: 2.600 kg'); assert.equal(r.mtUot, 5); near(r.doKho, 0.52, 1e-9);
  r = E.parseChungThu('Độ khô: 52,5 %'); near(r.doKho, 0.525, 1e-9);
});

test('parseChungThu: mẫu chứng thư ẩn danh (MN DEMO B V.2610, trang PDF xoay 90°) → MT ướt 14.121,36, khô 7.336,96, ẩm 48,0435%', () => {
  const r = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_HJTIANHE2610.txt'), 'utf8'));
  assert.equal(r.tau, 'MN DEMO B V.2610'); assert.equal(r.soCT, '99E04GPT00902-02'); assert.equal(r.ngayCT, '27/7/2026');
  assert.equal(r.mtUot, 14121.36); assert.equal(r.klKho, 7336.96); near(r.doAm, 48.0435, 1e-9);
  near(r.doKho, 7336.96 / 14121.36, 1e-6); assert.ok(r.lech < 1e-5);
});

test('parseChungThu: mẫu chứng thư ẩn danh MV DEMO C V.26073HJ → MT ướt 10.589,14, khô 5.390,59, ẩm 49,0932%', () => {
  const r = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_MCQ26073.txt'), 'utf8'));
  assert.equal(r.tau, "MV DEMO C V.26073HJ"); assert.equal(r.soCT, '99E04GPT00903-03');
  assert.equal(r.mtUot, 10589.14); assert.equal(r.klKho, 5390.59); near(r.doAm, 49.0932, 1e-9); near(r.doKho, 5390.59 / 10589.14, 1e-6);
});

test('parseChungThu + matchDoiTac: lấy người mua từ chứng thư, ghép với danh mục đối tác; độ khô làm tròn 6 số', () => {
  const a = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_MCQ26073.txt'), 'utf8'));
  assert.match(a.muaHang, /DEMO BETA WOODCHIP CO LTD/);
  assert.equal(a.doKho, 0.509068);                      // 5390,59 ÷ 10589,14 → 6 số thập phân
  const b = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_HJTIANHE2610.txt'), 'utf8'));
  assert.match(b.muaHang, /DEMO ALPHA PAPER CO LTD/);
  const dm = [{ ma: 'IWC', ten: 'DEMO BETA WOODCHIP CO LTD' }, { ma: 'JIULI', ten: 'DEMO ALPHA PAPER CO LTD' }, { ma: 'OCM', ten: 'DEMO GAMMA CO LTD' }];
  assert.equal(E.matchDoiTac(a.muaHang, dm), 'IWC');
  assert.equal(E.matchDoiTac(b.muaHang, dm), 'JIULI');
  assert.equal(E.matchDoiTac('CÔNG TY KHÁC HẲN', dm), null);
  assert.equal(E.matchDoiTac('', dm), null);
});

test('parseChungThu: chữ OCR sai số khối lượng → chọn cặp khớp độ ẩm; nếu không có cặp nào khớp thì dùng 1 − độ ẩm và báo lệch lớn', () => {
  let r = E.parseChungThu('Khối lượng 14.121,36 TẤN TƯƠI / 7.336,96 TẤN KHÔ\n141121,36 TẤN TƯƠI\nĐỘ ÂM: 48,0435%');
  assert.equal(r.mtUot, 14121.36); assert.equal(r.lechLon, false);
  r = E.parseChungThu('114.121,36 TẤN TƯƠI\n7.336,96 TẤN KHÔ\nĐỘ ÂM: 48,0435%');
  assert.equal(r.lechLon, true); assert.equal(r.doKho, 0.519565);
});

test('parseChungThu: ngày kết thúc giám định (để đối chiếu ngày chứng thư)', () => {
  const r = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_HJTIANHE2610.txt'), 'utf8'));
  assert.equal(r.ngayKT, '27/7/2026'); assert.equal(r.ngayCT, '27/7/2026');
});

test('parseChungThu: chứng thư CONDOR 2610 (chữ lỗi bảng mã, ngày "10/7 /2026" có khoảng trắng, số "99°E04GPT00904 -04")', () => {
  const r = E.parseChungThu(fs.readFileSync(path.join(__dirname, 'fixtures', 'chung_thu_CONDOR2610.txt'), 'utf8'));
  assert.equal(r.ngayCT, '10/7/2026'); assert.equal(r.ngayKT, '10/7/2026'); assert.equal(r.soCT, '99E04GPT00904-04');
  assert.equal(r.mtUot, 12831.33); assert.equal(r.klKho, 6530.89); assert.equal(r.doKho, 0.50898);
  assert.match(r.muaHang, /DEMO BETA WOODCHIP CO LTD/);
});
test('parseChungThu: ngày có khoảng trắng quanh dấu gạch chéo', () => {
  assert.equal(E.parseChungThu('Ngay : 5 / 8 / 2026\nDO AM: 40,0%\n10.000,00 TAN TUOI / 6.000,00 TAN KHO').ngayCT, '5/8/2026');
});

// ---- Đối chiếu liên kho & đối tác (DỮ LIỆU TỔNG HỢP để kiểm thử, không phải số liệu thật) ----
test('doiChieuCap: cặp TT chênh độ khô → THIEU_CL, có CL đúng → DA_CL, CL sai số → CL_LECH', () => {
  const x = P({ id: 'x1', loai: 'XK', kho: 'A', ngay: '2026-10-05', hinhThuc: 'TT', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 50, pairId: 'n1' });
  const n = P({ id: 'n1', loai: 'TT', kho: 'B', ngay: '2026-10-05', hinhThuc: 'TT', mt: 100, doKho: 0.48, doKhoTheo: 'TAY', bdmt: 48 });
  let r = E.doiChieuCap([x, n], {});
  assert.equal(r.length, 1); assert.equal(r[0].status, 'THIEU_CL'); near(r[0].chenh, 2);
  const cl = P({ id: 'CL-x1', loai: 'TT', kho: 'A', ngay: '2026-10-05', hinhThuc: 'CL', chenhCua: 'x1', tuDong: true, mt: 4, doKho: 0.5, bdmt: 2 });
  r = E.doiChieuCap([x, n, cl], {}); assert.equal(r[0].status, 'DA_CL');
  r = E.doiChieuCap([x, n, Object.assign({}, cl, { bdmt: 1 })], {}); assert.equal(r[0].status, 'CL_LECH');
  const n2 = Object.assign({}, n, { doKho: 0.5, bdmt: 50 });
  assert.equal(E.doiChieuCap([x, n2], {})[0].status, 'KHOP');
  assert.equal(E.doiChieuCap([x, n2, cl], {})[0].status, 'CL_THUA');
});
test('doiChieuCap: ghép đúng từng cặp trong danh sách lớn, nhiều phiếu nhập cùng trỏ một phiếu xuất thì lấy phiếu đứng trước', () => {
  const ds = [], g = { ngay: '2026-08-01', dot: 'D1', hinhThuc: 'TT', mt: 29, trangThai: 'THUC_TE' };
  for (let i = 0; i < 5000; i++) {
    ds.push({ ...g, id: 'x' + i, loai: 'XK', kho: 'HAKDN', bdmt: 14.5, doKho: 0.5, pairId: i % 7 ? 'n' + i : undefined });
    if (i % 7) ds.push({ ...g, id: 'n' + i, loai: 'TT', kho: 'TS', bdmt: 14.5, doKho: 0.5, pairId: 'x' + i });
  }
  ds.push({ ...g, id: 'nhap-sau', loai: 'TT', kho: 'TS', bdmt: 10, doKho: 0.4, pairId: 'x1' });
  let lanDoc = 0; // đếm số lần đọc loại phiếu: tăng theo số phiếu, không theo bình phương
  const theoDoi = ds.map(p => { const { loai, ...con } = p; return Object.defineProperty(con, 'loai', { enumerable: true, get() { lanDoc++; return loai; } }); });
  const r = E.doiChieuCap(theoDoi, { chuyenCodes: ['TT'] }).filter(k => k.x);
  assert.equal(r.length, 5000);
  for (const k of r) assert.equal(k.n ? k.n.id : null, Number(k.x.id.slice(1)) % 7 ? 'n' + k.x.id.slice(1) : null);
  assert.ok(lanDoc < ds.length * 20, 'số lần đọc: ' + lanDoc);
});

test('doiChieuCap: thiếu nhập, thiếu xuất, khác đợt, nhập chưa có độ khô', () => {
  const x = P({ id: 'x1', loai: 'XK', kho: 'A', ngay: '2026-10-05', hinhThuc: 'TT', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 50 });
  assert.equal(E.doiChieuCap([x], {})[0].status, 'THIEU_NHAP');
  const nLe = P({ id: 'n9', loai: 'TT', kho: 'B', ngay: '2026-10-05', hinhThuc: 'TT', mt: 10, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 5 });
  assert.ok(E.doiChieuCap([nLe], {}).some(r => r.status === 'THIEU_XUAT'));
  const xp = Object.assign({}, x, { pairId: 'n1' });
  const nD = P({ id: 'n1', loai: 'TT', kho: 'B', ngay: '2026-10-05', hinhThuc: 'TT', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 50, dot: 'L2' });
  assert.equal(E.doiChieuCap([xp, nD], {})[0].status, 'KHAC_DOT');
  const nC = P({ id: 'n1', loai: 'TT', kho: 'B', ngay: '2026-10-05', hinhThuc: 'TT', mt: 100, doKhoTheo: 'THEO_XUAT', doKho: null, bdmt: null });
  assert.equal(E.doiChieuCap([xp, nC], {})[0].status, 'CHUA_CO_DK');
});
test('soSanhDoiTac: cùng MT lệch 1 ngày → LECH (ngày), không tách thành 2 dòng thiếu', () => {
  const r = E.soSanhDoiTac([{ id: 'a', so: 'S1', ngay: '2026-10-02', loai: 'TT', mt: 100, bdmt: 50 }], [P({ id: 'm1', loai: 'XK', kho: 'A', ngay: '2026-10-01', hinhThuc: 'M', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 50 })], {});
  assert.equal(r.length, 1); assert.equal(r[0].status, 'LECH'); assert.match(r[0].ghiChu.join(' '), /Ngày/);
});
test('soSanhDoiTac: khớp, lệch BDMT, thiếu bên mình, thiếu bên đối tác', () => {
  const dt = [{ id: 'a', so: 'S1', ngay: '2026-10-01', loai: 'TT', mt: 100, bdmt: 50 }, { id: 'b', so: 'S2', ngay: '2026-10-02', loai: 'TT', mt: 80, bdmt: 40 }, { id: 'c', so: 'S3', ngay: '2026-10-03', loai: 'XK', mt: 30, bdmt: 15 }];
  const mine = [
    P({ id: 'm1', loai: 'XK', kho: 'A', ngay: '2026-10-01', hinhThuc: 'MUON_X', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 50 }),
    P({ id: 'm2', loai: 'XK', kho: 'A', ngay: '2026-10-02', hinhThuc: 'MUON_X', mt: 80, doKho: 0.45, doKhoTheo: 'TAY', bdmt: 36 }),
    P({ id: 'm4', loai: 'TT', kho: 'A', ngay: '2026-10-02', hinhThuc: 'MUON_X', mt: 20, doKho: 0.5, doKhoTheo: 'TAY', bdmt: 10 })];
  const r = E.soSanhDoiTac(dt, mine, {}), st = id => r.find(x => (x.dt && x.dt.id === id) || (!x.dt && x.p.id === id)).status;
  assert.equal(st('a'), 'KHOP'); assert.equal(st('b'), 'LECH'); assert.equal(st('c'), 'THIEU_BEN_MINH'); assert.equal(st('m4'), 'THIEU_BEN_DT');
});

// Định mức hao hụt vận chuyển theo BDMT (TC, TTXB, xuất cho mượn; không tính XB)
test('dinhMucVanChuyen: áp % mỗi lần bốc xếp lên BDMT TC/TTXB/MUON, bỏ qua XB và TT', () => {
  const ph = [
    { id: 'a', loai: 'XK', hinhThuc: 'TC', kho: 'HAKQN', ngay: '2026-01-01', dot: '4.2025', mt: 1000, bdmt: 500 },
    { id: 'b', loai: 'XK', hinhThuc: 'TTXB', kho: 'HAKQN', ngay: '2026-01-02', dot: '4.2025', mt: 2000, bdmt: 1000 },
    { id: 'c', loai: 'XK', hinhThuc: 'MUON_DN', kho: 'HAKQN', ngay: '2026-01-03', dot: '4.2025', mt: 300, bdmt: 150 },
    { id: 'd', loai: 'XK', hinhThuc: 'XB', kho: 'TS', ngay: '2026-01-04', dot: '4.2025', mt: 9000, bdmt: 4000 },
    { id: 'e', loai: 'TT', hinhThuc: 'TC', kho: 'HAKDN', ngay: '2026-01-05', dot: '4.2025', mt: 1000, bdmt: 500 },
  ];
  const r = E.dinhMucVanChuyen(ph, { haoHutVanChuyen: 0.75 });
  assert.deepStrictEqual(r.rows.map(x => x.id), ['a', 'b', 'c']);
  assert.ok(Math.abs(r.tong - (500 + 1000 + 150) * 0.0075) < 1e-9);
  assert.strictEqual(E.dinhMucVanChuyen(ph, {}).tong, 0);
});

test('chốt kho lệch: lô đã đóng trôi sổ sau khi chốt → phải báo lệch, sổ khớp thì không báo', () => {
  const ck = (id0, ngay, mt, bd) => [
    P({ id: id0 + 'B', loai: 'XK', ngay, hinhThuc: 'KQL', kho: 'TS', mt, bdmt: bd, bdmtTay: true, nguon: 'KQK', chotKho: id0, ckMT: 0, ckBD: 0, ckKho: 'TS', ckDich: 'DH', dot: 'L1' }),
    P({ id: id0 + 'H', loai: 'TT', ngay, hinhThuc: 'KQL', kho: 'DH', mt, bdmt: bd, bdmtTay: true, nguon: 'KQK', chotKho: id0, ckMT: 0, ckBD: 0, ckKho: 'TS', ckDich: 'DH', dot: 'L1' })];
  const nhap = P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'TS', mt: 100, bdmt: 50, bdmtTay: true });
  // sổ TS = 50 BDMT, 100 MT → chốt về 0 bằng cặp B/H (100 MT, 50 BDMT)
  const ps = [nhap, ...ck('KQK-1', '2026-10-02', 100, 50)];
  assert.deepEqual(E.chotKhoLech(ps, TH), []);
  // lô đã đóng: sổ nhập tăng 0,09 BDMT sau khi chốt → phải báo, không được coi là khớp
  const trôi = [{ ...nhap, bdmt: 50.09 }, ...ck('KQK-1', '2026-10-02', 100, 50)];
  const lech = E.chotKhoLech(trôi, TH);
  assert.equal(lech.length, 1); assert.equal(lech[0].kho, 'TS'); near(lech[0].lechBD, -0.09, 1e-9); near(lech[0].lechMT, 0, 1e-9);
  // lần chốt đã hủy không được báo
  const huy = ck('KQK-2', '2026-10-02', 100, 50).map(p => ({ ...p, deleted: true, deletedReason: 'bb' }));
  assert.deepEqual(E.chotKhoLech([{ ...nhap, bdmt: 50.09 }, ...huy], TH), []);
});

test('tìm phiếu không dấu: "chot kho" khớp ghi chú "Chốt kho TS"', () => {
  const SF = require('../renderer-src/smart-filter.js');
  const hay = SF.hay(['KQK', '2026-04-11', 'Chốt kho TS 11/04/2026']);
  assert.ok(hay.includes(SF.fold('chot kho')));
  assert.ok(!hay.includes(SF.fold('chốt xyz')));
});

test('Đổi số phiếu cân trùng bằng hậu tố: số mới không trùng, nhập được như phiếu mới, số gốc giữ ở soPhieuGoc', () => {
  const map = { 'Xuất bán': { loai: 'XK', hinhThuc: 'XB', kho: 'TS', dot: 'L1' } }, mkRow = (so, kl) => ({ soPhieu: so, ngay1: '2026-10-01', kl, kieuCan: 'Xuất bán', nhom: 'Xuất bán', bienSo: '92C-' + so });
  const st = { phieu: [], canXe: [] }, opts = { tram: 'TS', dateBasis: 1, at: 'x' };
  E.applyCanImport(st, [mkRow('100', 20000), mkRow('101', 21000)], map, opts);
  const file = [mkRow('100', 22000), mkRow('100', 23000), mkRow('101', 21000), mkRow('102', 24000)];
  const r0 = E.applyCanImport({ phieu: [], canXe: st.canXe.map(t => Object.assign({}, t)) }, file, map, opts); assert.equal(r0.added, 1); assert.equal(r0.dup.length + r0.changed.length, 3); // trước khi đổi: 3 dòng bị bỏ
  const kq = E.doiSoPhieuHauTo(file, st.canXe.map(t => t.soPhieu), new Set(['100', '101']), ' -B ');
  assert.deepEqual(kq.doi, [{ cu: '100', moi: '100-B' }, { cu: '100', moi: '100-B2' }, { cu: '101', moi: '101-B' }]);
  assert.equal(file[0].soPhieu, '100'); assert.equal(kq.rows[0].soPhieuGoc, '100'); assert.equal(kq.rows[3].soPhieu, '102'); assert.equal(kq.rows[3].soPhieuGoc, undefined);
  const r = E.applyCanImport(st, kq.rows, map, opts);
  assert.equal(r.added, 4); assert.equal(r.dup.length + r.changed.length, 0); assert.equal(st.canXe.length, 6);
  assert.equal(new Set(st.canXe.map(t => t.soPhieu)).size, 6); assert.equal(st.canXe.find(t => t.soPhieu === '100-B').soPhieuGoc, '100');
  assert.ok(Math.abs(st.phieu.filter(p => !p.deleted).reduce((a, p) => a + p.mt, 0) - (20000 + 21000 + 22000 + 23000 + 21000 + 24000) / 1000) < 1e-9);
  // hậu tố đã có sẵn: tiếp tục tăng; hậu tố rỗng báo lỗi
  assert.equal(E.doiSoPhieuHauTo([mkRow('100', 1)], ['100', '100-B'], new Set(['100']), '-B').rows[0].soPhieu, '100-B2');
  assert.throws(() => E.doiSoPhieuHauTo([mkRow('100', 1)], ['100'], new Set(['100']), '  '), /hậu tố/);
});

test('Đổi số phiếu của lượt cân đã nhập: kiểm tra trùng trong cùng trạm, giữ số gốc, hết cờ trùng số, không đổi KL', () => {
  const T = (id, tram, so, extra) => Object.assign({ id, tram, soPhieu: so, kl: 25000, ngay: '2026-10-01', bienSo: '92C-' + id }, extra || {});
  const ds = [T('a', 'TS', '100'), T('b', 'TS', '100-B'), T('c', 'HAKDN', '100'), T('d', 'TS', '100', { trungVoi: 'a' })];
  assert.equal(E.goiYSoPhieuCan(ds, 'd', '-B'), '100-B2'); assert.equal(E.goiYSoPhieuCan(ds, 'c', '-B'), '100-B'); assert.equal(E.goiYSoPhieuCan(ds, 'zzz'), '');
  assert.match(E.doiSoPhieuCan(ds, 'd', '100-B').loi, /đã có phiếu cân số 100-B/); assert.match(E.doiSoPhieuCan(ds, 'd', '  ').loi, /Chưa nhập/);
  assert.match(E.doiSoPhieuCan(ds, 'd', '100').loi, /giống/); assert.match(E.doiSoPhieuCan(ds, 'd', 'x'.repeat(41)).loi, /40 ký tự/); assert.match(E.doiSoPhieuCan(ds, 'khong', '1').loi, /Không tìm thấy/);
  assert.equal(ds[3].soPhieu, '100'); assert.equal(ds[3].trungVoi, 'a'); // lỗi thì không đổi gì
  assert.ok(E.canIssues(ds).some(i => i.id === 'd' && i.rule === 'CAN_TRUNG_SO'));
  const r = E.doiSoPhieuCan(ds, 'd', ' 100-B2 '); assert.deepEqual(r, { ok: true, cu: '100', moi: '100-B2' });
  assert.equal(ds[3].soPhieu, '100-B2'); assert.equal(ds[3].soPhieuGoc, '100'); assert.equal(ds[3].trungVoi, undefined); assert.equal(ds[3].kl, 25000);
  assert.ok(!E.canIssues(ds).some(i => i.id === 'd' && i.rule === 'CAN_TRUNG_SO'));
  E.doiSoPhieuCan(ds, 'd', '100-C'); assert.equal(ds[3].soPhieuGoc, '100'); // đổi tiếp vẫn giữ số gốc đầu tiên
  assert.equal(E.doiSoPhieuCan(ds, 'c', '100-B').ok, true); // trạm khác nhau thì 100-B của HAKDN không trùng TS
});

test('Đổi số phiếu rồi nhập lại file cũ: không nhập đôi lượt đã đổi số; hai xe cùng số nhưng khác biển số / KL vẫn phân biệt được', () => {
  const map = { 'Xuất bán': { loai: 'XK', hinhThuc: 'XB', kho: 'TS', dot: 'L1' } }, mkRow = (so, kl, bien) => ({ soPhieu: so, ngay1: '2026-10-01', kl, kieuCan: 'Xuất bán', nhom: 'Xuất bán', bienSo: bien }), opts = { tram: 'TS', dateBasis: 1, at: 'x' };
  const file = [mkRow('100', 20000, '92C-1'), mkRow('100', 23000, '92C-2'), mkRow('101', 21000, '92C-3')];
  const st = { phieu: [], canXe: [] }; E.applyCanImport(st, [file[0], file[2]], map, opts);
  // xe thứ hai cùng số 100 nhập bằng hậu tố, rồi đổi số bản gốc sang 100-A
  E.applyCanImport(st, E.doiSoPhieuHauTo([file[1]], ['100', '101'], new Set(['100']), '-B').rows, map, opts);
  assert.equal(E.doiSoPhieuCan(st.canXe, st.canXe.find(t => t.bienSo === '92C-1').id, '100-A').ok, true);
  const mt = () => st.phieu.filter(p => !p.deleted).reduce((a, p) => a + p.mt, 0);
  assert.deepEqual(st.canXe.map(t => t.soPhieu).sort(), ['100-A', '100-B', '101']); const mt0 = mt(); assert.ok(Math.abs(mt0 - 64) < 1e-9);
  const r = E.applyCanImport(st, file.map(x => Object.assign({}, x)), map, opts); // nhập lại đúng file ban đầu
  assert.equal(r.added, 0); assert.equal(r.dup.length, 3); assert.equal(st.canXe.length, 3); assert.ok(Math.abs(mt() - mt0) < 1e-9);
  // dòng mới cùng số 100 nhưng xe khác thì vẫn là phiếu mới (không bị nuốt)
  const r2 = E.applyCanImport(st, [mkRow('100', 19000, '92C-9')], map, opts); assert.equal(r2.added, 1); assert.equal(st.canXe.length, 4);
});
test('Nhập dữ liệu trao đổi: lượt cân đã đổi số ở một máy không bị thêm lần nữa ở máy kia (khớp theo mã, hoặc số gốc + xe + KL)', () => {
  const T = (id, so, extra) => Object.assign({ id, tram: 'TS', soPhieu: so, kl: 25000, bienSo: '92C-' + id, ngay: '2026-10-01' }, extra || {});
  const maySau = [T('a', '100-A', { soPhieuGoc: '100' }), T('b', '101')]; // máy này đã đổi số 100 → 100-A
  const mayKia = [T('a', '100'), T('b', '101'), T('c', '102'), T('c', '102')]; // máy kia còn số 100, có thêm 102 (lặp 2 lần trong file)
  assert.deepEqual(E.canXeChuaCo(maySau, mayKia).map(t => t.id), ['c']);
  const ngược = E.canXeChuaCo(mayKia.slice(0, 2), [T('a', '100-A', { soPhieuGoc: '100' }), T('x', '103')]); assert.deepEqual(ngược.map(t => t.id), ['x']); // cùng mã a → bỏ dù số khác
  assert.deepEqual(E.canXeChuaCo([T('a', '100')], [T('z', '100', { soPhieuGoc: '100' }), T('y', '100-B', { soPhieuGoc: '100', bienSo: 'khác' })]).map(t => t.id), ['y']); // z trùng số 100 với phiếu đang có → bỏ (như trước); y khác mã, khác số, không khớp gì → là phiếu mới
});
test('Đổi số phiếu: phiếu khác bị đánh dấu trùng với phiếu này hết cờ khi phiếu này đổi sang số khác', () => {
  const T = (id, so, extra) => Object.assign({ id, tram: 'TS', soPhieu: so, kl: 1000, bienSo: id, ngay: '2026-10-01' }, extra || {});
  const ds = [T('a', '100'), T('d', '100', { trungVoi: 'a' }), T('e', '100', { trungVoi: 'a' })];
  E.doiSoPhieuCan(ds, 'a', '100-A'); assert.equal(ds[1].trungVoi, 'a'); assert.equal(ds[2].trungVoi, 'a'); // d và e vẫn trùng nhau
  E.doiSoPhieuCan(ds, 'd', '100-D'); assert.equal(ds[1].trungVoi, undefined); assert.equal(ds[2].trungVoi, undefined); // e không còn trùng ai
});

test('Đổi số khi nhập: dòng giống hệt lượt đã nhập (cùng số, biển số, KL) không bị đổi số để nhập đôi, chỉ xe khác mới được đổi', () => {
  const map = { 'Xuất bán': { loai: 'XK', hinhThuc: 'XB', kho: 'TS', dot: 'L1' } }, mkRow = (so, kl, bien) => ({ soPhieu: so, ngay1: '2026-10-01', kl, kieuCan: 'Xuất bán', nhom: 'Xuất bán', bienSo: bien }), opts = { tram: 'TS', dateBasis: 1, at: 'x' };
  const st = { phieu: [], canXe: [] }; E.applyCanImport(st, [mkRow('100', 20000, '92C-1'), mkRow('101', 21000, '92C-3')], map, opts);
  const file = [mkRow('100', 20000, '92C-1'), mkRow('100', 23000, '92C-2'), mkRow('101', 21000, '92C-3')];
  const kq = E.doiSoPhieuHauTo(file, st.canXe.map(t => t.soPhieu), new Set(['100', '101']), '-B', st.canXe);
  assert.deepEqual(kq.doi, [{ cu: '100', moi: '100-B' }]); assert.equal(kq.rows[0].soPhieu, '100'); assert.equal(kq.rows[2].soPhieu, '101');
  const r = E.applyCanImport(st, kq.rows, map, opts); assert.equal(r.added, 1); assert.equal(r.dup.length, 2); assert.equal(st.canXe.length, 3);
  assert.ok(Math.abs(st.phieu.filter(p => !p.deleted).reduce((a, p) => a + p.mt, 0) - 64) < 1e-9);
});

test('Thêm hậu tố hàng loạt cho phiếu cân đã nhập: kế hoạch không trùng, không sửa dữ liệu, áp dụng giữ số gốc', () => {
  const T = (id, tram, so) => ({ id, tram, soPhieu: so, kl: 1000, bienSo: id, ngay: '2026-10-01' });
  const ds = [T('a', 'TS', '100'), T('b', 'TS', '101'), T('c', 'TS', '100-B'), T('d', 'HAKDN', '100'), T('e', 'TS', 'x'.repeat(39))];
  const snap = JSON.stringify(ds), kh = E.keHoachDoiSoHauTo(ds, ['a', 'b', 'd'], ' -B ');
  assert.equal(JSON.stringify(ds), snap); assert.equal(kh.loi, '');
  assert.deepEqual(kh.plan.map(x => x.moi), ['100-B2', '101-B', '100-B']); // a: 100-B đã có (phiếu c) → 100-B2; d ở trạm khác nên dùng được 100-B
  kh.plan.forEach(x => assert.equal(E.doiSoPhieuCan(ds, x.id, x.moi).ok, true));
  assert.deepEqual(ds.map(t => t.soPhieu), ['100-B2', '101-B', '100-B', '100-B', 'x'.repeat(39)]); assert.equal(ds[0].soPhieuGoc, '100');
  assert.equal(new Set(ds.filter(t => t.tram === 'TS').map(t => t.soPhieu)).size, 4);
  assert.match(E.keHoachDoiSoHauTo(ds, ['a'], '').loi, /hậu tố/); assert.match(E.keHoachDoiSoHauTo(ds, [], '-B').loi, /Chưa chọn/); assert.match(E.keHoachDoiSoHauTo(ds, ['e'], '-BB').loi, /40 ký tự/);
  // hai phiếu cùng số trong một lần chọn → hai số mới khác nhau
  const trung = [T('p', 'TS', '7'), T('q', 'TS', '7')]; assert.deepEqual(E.keHoachDoiSoHauTo(trung, ['p', 'q'], '-A').plan.map(x => x.moi), ['7-A', '7-A2']);
});

test('toNum(v, isKg = true): nhận diện số nguyên kg có dấu phẩy hoặc chấm phân cách hàng nghìn', () => {
  assert.equal(E.toNum('25,450', true), 25450);
  assert.equal(E.toNum('25.450', true), 25450);
  assert.equal(E.toNum('8,000', true), 8000);
  assert.equal(E.toNum('25,450', false), 25.45);
  assert.equal(E.toNum('25,45', true), 25.45);
});

test('Đối chiếu trung chuyển & xử lý chênh lệch khi nhập phiếu nhập – xuất trước sau (n.ngay < x.ngay, lệch MT/BDMT)', () => {
  // 1. Kho A có hàng tồn độ khô 0.50; phiếu nhập trung chuyển vào kho B ghi ngày 2026-05-10 (trước), phiếu xuất kho A ghi ngày 2026-05-12 (sau)
  const phieu = [
    { id: 'n0', loai: 'TT', ngay: '2026-05-01', ky: '52026', dot: '1.2026', hinhThuc: 'NK', kho: 'HAKDN', mt: 100, doKho: 0.5, bdmt: 50, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false },
    { id: 'x1', loai: 'XK', ngay: '2026-05-12', ky: '52026', dot: '1.2026', hinhThuc: 'TTXB', kho: 'HAKDN', mt: 50, doKhoTheo: 'FIFO', trangThai: 'THUC_TE', deleted: false },
    { id: 'n1', loai: 'TT', ngay: '2026-05-10', ky: '52026', dot: '2.2026', hinhThuc: 'TTXB', kho: 'TS', mt: 49, doKhoTheo: 'THEO_XUAT', trangThai: 'THUC_TE', deleted: false },
  ];
  // Khi chưa ghép cặp: goiYGhepCap tự động tìm ra cặp (x1, n1) với lechNgay = -2 (nhập trước 2 ngày) và lechMT = 1
  const gy = E.goiYGhepCap(E.resolve(phieu, []).list);
  assert.equal(gy.length, 1);
  assert.equal(gy[0].x.id, 'x1');
  assert.equal(gy[0].n.id, 'n1');
  assert.equal(gy[0].lechNgay, -2);
  assert.equal(gy[0].lechMT, 1);
  assert.equal(gy[0].khacDot, true);

  // 2. Ghép cặp (x1, n1): dù n1.ngay < x1.ngay, resolve() vẫn lấy được độ khô 0.50 của x1 cho n1!
  assert.equal(E.xuLyChenhLechCap(phieu, 'GHEP_CAP', { idX: 'x1', idN: 'n1', dongBoDot: true }).ok, true);
  assert.equal(phieu[2].dot, '1.2026');
  const R1 = E.resolve(phieu, []);
  const rn1 = R1.list.find(p => p.id === 'n1');
  assert.equal(rn1.doKho, 0.5, 'Phiếu nhập có ngày trước phiếu xuất vẫn lấy đúng độ khô FIFO của phiếu xuất');
  assert.equal(rn1.bdmt, 24.5);

  // 3. doiChieuCap phát hiện nhapTruocXuat (-2 ngày), coLechMT (+1 MT), chenh (+0.5 BDMT), THIEU_CL
  const dc1 = E.doiChieuCap(R1.list)[0];
  assert.equal(dc1.nhapTruocXuat, true);
  assert.equal(dc1.lechNgay, -2);
  assert.equal(dc1.coLechMT, true);
  assert.equal(dc1.lechMT, 1);
  assert.equal(dc1.chenh, 0.5);
  assert.equal(dc1.status, 'THIEU_CL');

  // 4. Xử lý chênh lệch bằng GHI_CL: lập phiếu CL-x1 cho khoảng lệch 0.5 BDMT (1 MT) tại kho xuất HAKDN
  const kqCl = E.xuLyChenhLechCap(phieu, 'GHI_CL', { idX: 'x1', idN: 'n1', dkX: 0.5, dkNhap: 0.5 });
  assert.equal(kqCl.ok, true);
  assert.ok(kqCl.cl);
  assert.equal(kqCl.cl.id, 'CL-x1');
  assert.equal(kqCl.cl.bdmt, 0.5);
  assert.equal(kqCl.cl.mt, 1);
  const dc2 = E.doiChieuCap(E.resolve(phieu, []).list)[0];
  assert.equal(dc2.status, 'DA_CL');

  // 5. Xử lý chênh lệch bằng THEO_XUAT: chuẩn hóa phiếu nhập theo phiếu xuất (50 MT, cùng ngày) → xóa chênh lệch, hủy phiếu CL
  assert.equal(E.xuLyChenhLechCap(phieu, 'THEO_XUAT', { idX: 'x1', idN: 'n1', dongBoNgay: true }).ok, true);
  const dc3 = E.doiChieuCap(E.resolve(phieu, []).list)[0];
  assert.equal(dc3.status, 'KHOP');
  assert.equal(dc3.lechMT, 0);
  assert.equal(dc3.lechNgay, 0);
  assert.equal(dc3.chenh, 0);

  // 6. Nhập phiếu nhập trước (chưa có phiếu xuất): TAO_DOI_UNG tạo phiếu xuất đối ứng ở kho đi và ghép cặp
  phieu.push({ id: 'n2', loai: 'TT', ngay: '2026-05-15', ky: '52026', dot: '1.2026', hinhThuc: 'TTXB', kho: 'TS', mt: 20, doKhoTheo: 'THEO_XUAT', trangThai: 'THUC_TE', deleted: false });
  const kqTao = E.xuLyChenhLechCap(phieu, 'TAO_DOI_UNG', { idN: 'n2', khoDoiUng: 'HAKDN', newId: 'x2' });
  assert.equal(kqTao.ok, true);
  assert.equal(kqTao.x.id, 'x2');
  assert.equal(kqTao.x.loai, 'XK');
  assert.equal(kqTao.x.kho, 'HAKDN');
  assert.equal(kqTao.n.pairId, 'x2');
  const dc4 = E.doiChieuCap(E.resolve(phieu, []).list).find(r => r.x && r.x.id === 'x2');
  assert.equal(dc4.status, 'KHOP');
  assert.equal(dc4.bdN, 10);
});

test('v3.2.2 canIssues: phát hiện trùng nâng cao cùng biển số, KL lệch <= 20kg và thời gian <= 30 phút', () => {
  const canXe = [
    { id: 't1', tram: 'HAKDN', soPhieu: 'PC01', ngay: '2026-11-24', ngay1: '2026-11-24', gio1: '08:00', bienSo: '43C-123.45', kl: 25000, can1: 35000, can2: 10000 },
    // Trùng xe 43C-123.45, cách 20 phút (<= 30p), lệch 15kg (<= 20kg) -> cảnh báo CAN_TRUNG_30P
    { id: 't2', tram: 'HAKDN', soPhieu: 'PC02', ngay: '2026-11-24', ngay1: '2026-11-24', gio1: '08:20', bienSo: '43C 123.45', kl: 25015, can1: 35015, can2: 10000 },
    // Trùng xe 43C-123.45, cách 10 phút, nhưng lệch 100kg (> 20kg) -> KHÔNG trùng 30p
    { id: 't3', tram: 'HAKDN', soPhieu: 'PC03', ngay: '2026-11-24', ngay1: '2026-11-24', gio1: '08:30', bienSo: '43C-12345', kl: 25115, can1: 35115, can2: 10000 },
    // Trùng xe 43C-123.45, cùng KL nhưng cách 90 phút (> 30p) -> KHÔNG trùng 30p
    { id: 't4', tram: 'HAKDN', soPhieu: 'PC04', ngay: '2026-11-24', ngay1: '2026-11-24', gio1: '10:00', bienSo: '43C-123.45', kl: 25000, can1: 35000, can2: 10000 },
    // Xe khác cùng giờ và cùng KL -> KHÔNG trùng
    { id: 't5', tram: 'HAKDN', soPhieu: 'PC05', ngay: '2026-11-24', ngay1: '2026-11-24', gio1: '08:20', bienSo: '92H-999.99', kl: 25015, can1: 35015, can2: 10000 }
  ];

  const iss = E.canIssues(canXe);
  const p30 = iss.filter(i => i.rule === 'CAN_TRUNG_30P');
  assert.equal(p30.length, 1, 'chỉ cặp t1-t2 bị cảnh báo trùng 30 phút');
  assert.equal(p30[0].id, 't2');
  assert.match(p30[0].msg, /43C/);
  assert.match(p30[0].msg, /20 phút/);
  assert.match(p30[0].msg, /15 kg/);
});




// Cảnh báo cân gần trùng (từ nhánh codex/upgrade-3.2.2) và GHI_CL không đổi MT khi độ khô không hợp lệ
const TC_ = (o = {}) => ({ id: '1', bienSo: '43C-123.45', ngay1: '2026-11-24', gio1: '10:00:00', kl: 25000, ...o });
test('cân gần trùng: đổi định dạng biển vẫn nhận, đúng biên 20 kg / 30 phút', () => {
  assert.equal(E.canNearDuplicates([TC_({ id: '2', bienSo: '43c 12345', gio1: '10:30:00', kl: 25020 })], [TC_()]).length, 1);
});
test('cân gần trùng: ngoài biên kg/phút hoặc khác xe thì không cảnh báo', () => {
  for (const o of [{ kl: 25021 }, { gio1: '10:30:01' }, { bienSo: '92C-99999' }]) assert.equal(E.canNearDuplicates([TC_({ id: '2', ...o })], [TC_()]).length, 0);
});
test('cân gần trùng: qua đêm, thiếu giờ, chỉ có cân 2, trong cùng file', () => {
  assert.equal(E.canNearDuplicates([TC_({ id: '2', ngay1: '2026-11-25', gio1: '00:10:00' })], [TC_({ gio1: '23:50:00' })]).length, 1);
  assert.equal(E.canNearDuplicates([TC_({ id: '2', gio1: '' })], [TC_()]).length, 0);
  assert.equal(E.canNearDuplicates([TC_({ id: '2', ngay1: '2026-11-23', gio1: '', ngay2: '2026-11-24', gio2: '10:20:00' })], [TC_()]).length, 1);
  const a = [TC_(), TC_({ id: '2', gio1: '10:10:00' })], before = JSON.stringify(a);
  assert.equal(E.canNearDuplicates(a, []).length, 1); assert.equal(JSON.stringify(a), before, 'không sửa dữ liệu nguồn');
});
test('GHI_CL thất bại (độ khô không hợp lệ) giữ nguyên khối lượng và cả hai phiếu', () => {
  const a = [{ id: 'x', loai: 'XK', kho: 'A', mt: 10 }, { id: 'n', loai: 'TT', kho: 'B', mt: 9 }], before = JSON.stringify(a);
  assert.equal(E.xuLyChenhLechCap(a, 'GHI_CL', { idX: 'x', idN: 'n', mtNhap: 15 }).ok, false);
  assert.equal(JSON.stringify(a), before);
});

test('Xuất trung chuyển NHẬP TAY độ khô thấp hơn hẳn bình quân kho → cảnh báo DK_XUAT_TAY_LECH (độ khô tồn còn lại bị lệch); theo bình quân kho thì không báo', () => {
  const nhap = P({ id: 'n', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 1000, doKho: 0.46, bdmt: 460, bdmtTay: true });
  const xuat = (id, o) => P(Object.assign({ id, loai: 'XK', ngay: '2026-10-03', hinhThuc: 'TT', kho: 'K', mt: 800 }, o));
  const loi = ps => { const R = E.resolve(ps, TH); return { R, iss: E.validate(R.list, TH, { _meta: R.meta }, '2026-12-01').filter(i => i.rule === 'DK_XUAT_TAY_LECH') }; };
  // gõ tay 0,37 trong khi kho 0,46: rút 296 BDMT thay vì 368 → 72 BDMT còn dư lại → tồn 200 MT có độ khô (460-296)/200 = 0,82
  let r = loi([nhap, xuat('x1', { doKhoTheo: 'TAY', doKho: 0.37, bdmt: 296, bdmtTay: true })]);
  assert.equal(r.iss.length, 1); assert.equal(r.iss[0].id, 'x1'); assert.match(r.iss[0].msg, /thấp hơn bình quân tồn kho K/); assert.match(r.iss[0].msg, /Độ khô thực tế/);
  // gõ tay sát bình quân (0,455) → không báo
  assert.equal(loi([nhap, xuat('x2', { doKhoTheo: 'TAY', doKho: 0.455, bdmt: 364, bdmtTay: true })]).iss.length, 0);
  // theo bình quân tức thời → không báo, và tồn còn lại giữ đúng 0,46
  r = loi([nhap, xuat('x3', { doKhoTheo: 'BQ_TT' })]); assert.equal(r.iss.length, 0); near(r.R.list[1].bdmt, 800 * 0.46);
});
