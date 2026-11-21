// Cân đối kho định kỳ (DGL): số tại lần đánh giá, số theo sổ hiện tại, số tính lại chưa ghi sổ; chứng từ lùi ngày – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const src = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); assert.ok(i > 0 && j > i, 'không tìm thấy ' + a); return src.slice(i, j); };
const code = cut('function dglBaoCao(', "VIEWS['danh-gia'] = {") + cut('function dglMoHinh(', 'function fmtCell(');
const endOfMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const dVN = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
const mk = S => new Function('S', 'E', 'RP', 'endOfMonth', 'dVN', code + '\nreturn { dglBaoCao, dglMoHinh };')(S, E, () => S.phieu, endOfMonth, dVN);
const P = o => Object.assign({ dot: 'L1', ky: '102026', trangThai: 'THUC_TE', deleted: false, nguon: '', version: 1, kho: 'HAKDN' }, o);
// 100.000 kg tươi / 50.000 kg khô; DGL độ khô 40% ghi +25.000 kg tươi; sau đó nhập lùi ngày 10.000 kg tươi / 10.000 kg khô
const nk = P({ id: 'n1', ngay: '2026-10-05', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.5, doKhoTheo: 'TAY', soCT: 'N1', createdAt: '2026-10-05 08:00:00' });
const dgl = o => P(Object.assign({ id: 'g1', ngay: '2026-10-31', loai: 'TT', hinhThuc: 'DGL', nguon: 'DGL', dglRole: 'MAIN', dglKho: 'HAKDN', dglThang: '2026-10', dglDk: 0.4, mt: 25, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', createdAt: '2026-10-31 17:00:00' }, o || {}));
const lui = P({ id: 'n2', ngay: '2026-10-20', loai: 'TT', hinhThuc: 'NK', mt: 10, bdmt: 10, bdmtTay: true, doKhoTheo: 'TAY', soCT: 'N2', createdAt: '2026-11-02 09:00:00' });
const ghiLuc = { luc: '2026-10-31 17:00:00', mtTruoc: 100, bdTruoc: 50, mtDg: 125, mtSau: 125, bdSau: 50 };
const base = { cty: {}, signers: [] };
const kg = v => Math.round(v * 1000) / 1000;

test('ca hồi quy: 125.000 kg tại lần đánh giá, 135.000 kg theo sổ hiện tại, 150.000 kg là số tính lại chưa ghi sổ', () => {
  const A = mk({ phieu: [nk, dgl({ dglGhi: ghiLuc }), lui], tieuHao: [] }), r = A.dglBaoCao('2026-10')[0];
  assert.equal(kg(r.mtSau * 1000), 125000); assert.equal(kg(r.bdSau * 1000), 50000);
  assert.equal(kg(r.mtNow * 1000), 135000); assert.equal(kg(r.bdNow * 1000), 60000);
  assert.equal(kg(r.dMT * 1000), 10000); assert.equal(kg(r.dBD * 1000), 10000);
  assert.equal(kg(r.tinhLai * 1000), 150000); assert.equal(kg(r.chenhTinhLai * 1000), 15000);
  assert.equal(kg(r.mtGhi * 1000), 25000, 'số đã ghi của phiếu DGL giữ nguyên'); assert.ok(r.canDanhGiaLai); assert.equal(r.lui.length, 1);
  // số thực tế do mô hình báo cáo trả về (đơn vị kg), cùng nguồn cho xem trước / Excel / PDF
  const m = A.dglMoHinh(base, '2026-10', ''), row = m.rows[0].cells, ci = h => m.cols.findIndex(c => c.h.startsWith(h));
  assert.equal(m.unit, 'Đơn vị tính: kg');
  assert.equal(row[ci('Tại lần đánh giá – MT')], 125000); assert.equal(row[ci('Tại lần đánh giá – BDMT')], 50000);
  assert.equal(row[ci('Chênh MT ghi bởi phiếu DGL')], 25000);
  assert.equal(row[ci('Sổ hiện tại – MT')], 135000); assert.equal(row[ci('Sổ hiện tại – BDMT')], 60000);
  assert.equal(row[ci('Sổ hiện tại − lúc đánh giá')], 10000); assert.equal(row[ci('Tính lại theo độ khô GĐ')], 150000); assert.equal(row[ci('Tính lại − sổ hiện tại')], 15000);
  assert.match(row[ci('Tình trạng')], /CẦN ĐÁNH GIÁ LẠI/); assert.match(row[ci('Tình trạng')], /\+10\.?000 kg tươi/);
  assert.match(m.rows[1].cells[ci('Tình trạng')], /N2/, 'liệt kê chứng từ lùi ngày'); assert.ok(m.cols.some(c => /chưa ghi sổ/.test(c.h)), 'số tính lại ghi rõ chưa ghi sổ');
  assert.equal(m.rows[m.rows.length - 1].cells[ci('Sổ hiện tại – MT')], 135000, 'dòng cộng');
});
test('chưa có chứng từ lùi ngày: khớp sổ, không cảnh báo', () => {
  const A = mk({ phieu: [nk, dgl({ dglGhi: ghiLuc })], tieuHao: [] }), r = A.dglBaoCao('2026-10')[0];
  assert.ok(!r.canDanhGiaLai && r.lui.length === 0); assert.equal(kg(r.mtNow * 1000), 125000);
  const m = A.dglMoHinh(base, '2026-10', ''); assert.match(m.rows[0].cells[m.cols.findIndex(c => c.h === 'Tình trạng')], /Khớp/);
});
test('phiếu DGL cũ chưa có số lúc ghi: dựng lại theo thời điểm ghi, vẫn nhận ra chứng từ lùi ngày', () => {
  const r = mk({ phieu: [nk, dgl(), lui], tieuHao: [] }).dglBaoCao('2026-10')[0];
  assert.ok(r.suy); assert.equal(kg(r.mtSau * 1000), 125000); assert.equal(kg(r.mtNow * 1000), 135000); assert.ok(r.canDanhGiaLai);
});
