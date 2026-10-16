// Báo cáo xuất bán – dữ liệu GIẢ LẬP để kiểm công thức, không phải số liệu kho thật.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const TH = [{ thang: '102026', dot: 'L1', tyLe: 0.0315 }];
const B = { trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' };
const P = o => Object.assign({}, B, o);
const nhom = ma => (ma === 'XB' ? 'XUAT_BAN' : 'MUON');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const lots = () => [
  P({ id: 'a', soCT: 'N1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40, doiTac: 'Đối tác A' }),
  P({ id: 'b', soCT: 'N2', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.50, bdmt: 50, doiTac: 'Đối tác B' })];
const run = ps => E.xuatBan(E.resolve(ps, TH, { snapHinhThuc: ['XB'] }), nhom);

test('XB theo chứng thư: độ khô kho = trung bình thời điểm (không FIFO), độ ẩm, chênh lệch BDMT chứng thư − BDMT kho', () => {
  // kho trước khi xuất: 100 MT @0,40 + 100 MT @0,50 → BDMT 90 / 200 MT → độ khô TB 0,45 (FIFO sẽ cho 0,40 nếu lấy lô đầu: phải KHÁC)
  const x = P({ id: 'x', soCT: 'X1', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 150, doKho: 0.47, doKhoTheo: 'TAY', dkThucTe: 0.47, bdmt: 150 * 0.47, thamChieu: 'Chứng thư GTHV42', ghiChu: 'Tàu MV TEST, giao đợt 1' });
  const r = run(lots().concat([x])); assert.equal(r.length, 1); const o = r[0];
  assert.equal(o.tau, 'MV TEST'); near(o.tonMT, 200); near(o.dkTB, 0.45); near(o.bdKho, 67.5);
  near(o.bdGhi, 70.5); near(o.bdCT, 70.5); near(o.chenh, 3.0); near(o.doAmCT, 53);
  assert.equal(o.ton.length, 2); near(o.ton[0].mt, 100); near(o.ton[0].dk, 0.4); assert.equal(o.ton[0].soCT, 'N1'); assert.equal(o.ton[0].doiTac, 'Đối tác A');
  assert.ok(o.canh.some(c => c.m === 'THIEU_FILE'), 'chưa đính kèm file → cảnh báo');
  assert.ok(!o.canh.some(c => c.m === 'DK_LECH_KHO'), '0,47 so với 0,45: lệch 0,02 chưa vượt ngưỡng (> 0,02)');
});
test('Chênh lệch tính theo độ khô trung bình của kho tại thời điểm xuất, kể cả khi lô đầu có độ khô khác hẳn', () => {
  const x = P({ id: 'x', soCT: 'X1', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 50, doKho: 0.50, doKhoTheo: 'TAY', dkThucTe: 0.50, bdmt: 25 });
  const o = run(lots().concat([x]))[0]; near(o.bdKho, 50 * 0.45); near(o.chenh, 25 - 22.5);
  assert.ok(o.canh.some(c => c.m === 'DK_LECH_KHO'), '0,50 so với 0,45: lệch 0,05 > ngưỡng');
});
test('XB chưa có chứng thư: không suy ra độ khô chứng thư, đánh dấu thiếu; chênh = 0 khi ghi sổ theo trung bình thời điểm', () => {
  const x = P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 150, doKhoTheo: 'BQ_TT' });
  const o = run(lots().concat([x]))[0];
  assert.equal(o.dkCT, null); assert.equal(o.bdCT, null); assert.equal(o.doAmCT, null);
  assert.ok(o.canh.some(c => c.m === 'THIEU_CT')); near(o.chenh, 0, 1e-6);
});
test('Xuất vượt tồn: có cờ XUAT_VUOT và phần thiếu MT', () => {
  const x = P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 230, doKhoTheo: 'FIFO' });
  const o = run(lots().concat([x]))[0]; near(o.thieu, 30); near(o.tonMT, 200); assert.ok(o.canh.some(c => c.m === 'XUAT_VUOT'));
});
test('MT phiếu cân khác MT ướt trên chứng thư → cảnh báo LECH_MT; có file thì không báo thiếu file', () => {
  const x = P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 150, doKho: 0.45, doKhoTheo: 'TAY', dkThucTe: 0.45, bdmt: 67.5, chungThuFile: 'ChungThu/a.pdf', ct: { mtUot: 148.2, tau: 'MV ABC' } });
  const o = run(lots().concat([x]))[0]; assert.ok(o.canh.some(c => c.m === 'LECH_MT')); assert.ok(!o.canh.some(c => c.m === 'THIEU_FILE')); assert.equal(o.tau, 'MV ABC');
});
test('Bỏ qua phiếu hủy, phiếu chênh lệch và phiếu không phải xuất bán; liệt kê phiếu chênh lệch liên quan', () => {
  const x = P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 50, doKhoTheo: 'FIFO' });
  const h = P({ id: 'h', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 10, doKhoTheo: 'FIFO', deleted: true });
  const m = P({ id: 'm', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'MUON_QS', kho: 'K', mt: 10, doKhoTheo: 'FIFO' });
  const c = P({ id: 'CL-x', soCT: 'CL1', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'K', mt: 0, bdmt: 1.5, doKho: null, chenhCua: 'x', tuDong: true });
  const r = run(lots().concat([x, h, m, c])); assert.equal(r.length, 1); assert.equal(r[0].cl.length, 1); near(r[0].cl[0].bd, 1.5);
});
