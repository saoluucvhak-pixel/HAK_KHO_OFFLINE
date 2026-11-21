// Kiểm thử So sánh nhiều năm (hàm thuần trong engine.js) – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const m = (nBD, nMT, xBD, xMT, k, kql = 0, hhc = 0) => Object.assign({ so: nBD - xBD, vao: nBD, ra: xBD, nMT, nBD, xMT, xBD, kql, hhc }, k ? { k } : {});
const NGUON = [
  { thang: { '2025-01': m(100, 200, 40, 80), '2025-02': m(50, 100, 10, 20), '2026-01': m(130, 250, 40, 80) }, lo: 'L1' },
  { thang: { '2025-01': m(20, 40, 0, 0), '2026-02': m(70, 140, 0, 0) }, lo: 'L2' },
];
test('ssnGom: cộng nhiều nguồn cùng tháng, tách theo năm', () => {
  const { by, thieu } = E.ssnGom(NGUON, '');
  assert.deepEqual(Object.keys(by).sort(), ['2025', '2026']); assert.equal(thieu.length, 0);
  assert.equal(by['2025'][0].nBD, 120); assert.equal(by['2025'][0].nMT, 240); assert.equal(by['2025'][1].nBD, 50); assert.equal(by['2026'][1].nBD, 70);
  assert.equal(by['2025'][2].nBD, 0);
});
test('ssnGom: tháng không hợp lệ và nguồn rỗng bị bỏ qua', () => {
  const { by } = E.ssnGom([{ thang: { 'xx': m(1, 1, 1, 1), '2025-13': m(1, 1, 1, 1), '2025-03': m(5, 5, 0, 0) } }, {}], '');
  assert.deepEqual(Object.keys(by), ['2025']); assert.equal(by['2025'][2].nBD, 5); assert.equal(by['2025'].reduce((a, o) => a + o.nBD, 0), 5);
});
test('ssnGom: lọc kho dùng số tách theo kho; nguồn thiếu k thì bị bỏ và báo tên lô', () => {
  const nguon = [
    { thang: { '2025-01': m(100, 200, 0, 0, { A: m(60, 120, 0, 0), B: m(40, 80, 0, 0) }) }, lo: 'MOI' },
    { thang: { '2025-01': m(999, 999, 0, 0) }, lo: 'CU' },
    { thang: { '2025-01': m(7, 14, 0, 0) }, daLoc: true },
  ];
  const r = E.ssnGom(nguon, 'A');
  assert.equal(r.by['2025'][0].nBD, 67); assert.deepEqual(r.thieu, ['CU']);
  const cu2 = [{ thang: { '2025-01': Object.assign(m(100, 200, 0, 0), { k: { A: { so: 60, vao: 60, ra: 0, nMT: 120, nBD: 60, xMT: 0, xBD: 0 } } }) }, lo: 'KHONG_HHC' }]; // k của 3.1.54 chưa có hao hụt
  assert.deepEqual(E.ssnGom(cu2, 'A').thieu, ['KHONG_HHC']);
  assert.equal(E.ssnGom(nguon, '').by['2025'][0].nBD, 100 + 999 + 7); // không lọc kho: cộng tất cả
});
test('ssnTinh: bảng, tổng, chênh và % giữa hai năm cuối', () => {
  const d = E.ssnTinh(E.ssnGom(NGUON, '').by, { chi: 'nBD' });
  assert.deepEqual(d.chon, ['2025', '2026']); assert.equal(d.rows.length, 12);
  assert.deepEqual(d.rows[0].v, [120, 130]); assert.equal(d.rows[0].d, 10); assert.ok(Math.abs(d.rows[0].p - 100 / 12) < 1e-9);
  assert.deepEqual(d.tong, [170, 200]); assert.equal(d.td, 30);
});
test('ssnTinh: lọc khoảng tháng (đảo đầu cuối tự hoán đổi) và lọc năm', () => {
  const by = E.ssnGom(NGUON, '').by;
  const d = E.ssnTinh(by, { chi: 'nBD', tu: 2, den: 1 });
  assert.equal(d.tu, 1); assert.equal(d.den, 2); assert.equal(d.rows.length, 2);
  const d2 = E.ssnTinh(by, { chi: 'nBD', tu: 2, den: 6 });
  assert.deepEqual(d2.tong, [50, 70]);
  const d3 = E.ssnTinh(by, { chi: 'nBD', nam: ['2026'] });
  assert.deepEqual(d3.chon, ['2026']); assert.equal(d3.td, null); assert.equal(d3.rows[0].d, null);
});
test('ssnTinh: độ khô là bình quân gia quyền, không có % và dòng tổng không cộng độ khô', () => {
  const by = E.ssnGom(NGUON, '').by;
  const d = E.ssnTinh(by, { chi: 'dkN' });
  assert.ok(Math.abs(d.rows[0].v[0] - 120 / 240) < 1e-12); assert.equal(d.rows[0].p, null);
  assert.ok(Math.abs(d.tong[0] - 170 / 340) < 1e-12);
  assert.equal(E.ssnTinh(by, { chi: 'dkX', nam: ['2026'] }).tong[0], 40 / 80);
  assert.equal(E.ssnTinh(by, { chi: 'dkX', tu: 2, den: 2, nam: ['2026'] }).tong[0], null); // không có xuất → null, không chia 0
});
test('ssnTinh: "chỉ tháng có số ở mọi năm" bỏ tháng năm đang chạy chưa có', () => {
  const by = E.ssnGom([{ thang: { '2025-01': m(10, 20, 0, 0), '2025-02': m(20, 40, 0, 0), '2025-03': m(30, 60, 0, 0), '2026-01': m(11, 22, 0, 0), '2026-02': m(21, 42, 0, 0) } }], '').by;
  const tat = E.ssnTinh(by, { chi: 'nBD' }), bat = E.ssnTinh(by, { chi: 'nBD', chung: true });
  assert.deepEqual(tat.tong, [60, 32]); assert.equal(tat.rows.length, 12);
  assert.deepEqual(bat.rows.map(r => r.t), [1, 2]); assert.deepEqual(bat.tong, [30, 32]); assert.equal(bat.td, 2);
  assert.deepEqual(E.ssnTinh({}, { chung: true }).rows, []);
});

// Hao hụt bãi / vận chuyển, độ khô nhập – xuất, mùa
const H = [
  { thang: { '2025-01': m(1000, 2000, 400, 800, null, -20, -5), '2025-04': m(1000, 2000, 400, 800, null, -30, -10), '2025-07': m(500, 1000, 200, 400, null, -5, 0), '2025-11': m(500, 1000, 200, 400, null, -25, -5),
    '2026-02': m(1000, 2000, 500, 1000, null, -10, -10), '2026-05': m(1000, 2000, 500, 1000, null, -20, -20) }, lo: 'H' },
  { thang: { '2025-02': { so: 0, vao: 0, ra: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0, d: { kql: -7, hhc: -1 } } }, lo: 'CU' }, // lô cũ: hao hụt chỉ nằm trong d
];
test('ssnGiaTri: độ khô nhập / xuất / chênh, hao hụt và tỷ lệ so nhập ngoài; không chia cho 0', () => {
  const o = { so: 0, vao: 1000, ra: 0, nMT: 2000, nBD: 900, xMT: 500, xBD: 260, kql: -20, hhc: -5 };
  assert.equal(E.ssnGiaTri(o, 'dkN'), 0.45); assert.equal(E.ssnGiaTri(o, 'dkX'), 0.52); assert.ok(Math.abs(E.ssnGiaTri(o, 'dkC') - 0.07) < 1e-12);
  assert.equal(E.ssnGiaTri(o, 'hhBai'), 20); assert.equal(E.ssnGiaTri(o, 'hhVC'), 5); assert.equal(E.ssnGiaTri(o, 'tlBai'), 2); assert.equal(E.ssnGiaTri(o, 'tlVC'), 0.5); assert.equal(E.ssnGiaTri(o, 'tlHH'), 2.5);
  assert.equal(E.ssnGiaTri(Object.assign({}, o, { vao: 0 }), 'tlBai'), null); assert.equal(E.ssnGiaTri(Object.assign({}, o, { xMT: 0 }), 'dkC'), null);
});
test('ssnGom: lô cũ lấy hao hụt từ d.kql / d.hhc', () => {
  const { by } = E.ssnGom(H, '');
  assert.equal(by['2025'][1].kql, -7); assert.equal(by['2025'][1].hhc, -1); assert.equal(by['2025'][0].kql, -20);
});
test('ssnTinh gop=mua: gộp xuân hạ thu đông, cộng theo tổng rồi mới chia (không lấy bình quân các tháng)', () => {
  const by = E.ssnGom(H, '').by;
  const d = E.ssnTinh(by, { chi: 'tlBai', gop: 'mua' });
  assert.deepEqual(d.rows.map(r => r.nhan), ['Xuân', 'Hạ', 'Thu', 'Đông']);
  assert.ok(Math.abs(d.rows[0].v[0] - 27 / 1000 * 100) < 1e-9); // T1+T2/2025: hao 27 trên nhập 1000
  assert.equal(d.rows[1].v[0], 3); assert.equal(d.rows[2].v[0], 1); assert.equal(d.rows[3].v[0], 5);
  assert.equal(d.rows[0].v[1], 1); assert.equal(d.rows[2].v[1], null);
  assert.equal(E.ssnTinh(by, { chi: 'hhBai', gop: 'mua', tu: 4, den: 9 }).rows.map(r => r.nhan).join(), 'Hạ,Thu'); // lọc tháng vẫn áp dụng
  const tong = E.ssnTinh(by, { chi: 'tlBai' }).tong; assert.ok(Math.abs(tong[0] - 87 / 3000 * 100) < 1e-9); assert.equal(E.ssnTinh(by, { chi: 'tlBai' }).rows[0].p, null);
});
test('ssnTomTat: chỉ số chính theo năm và chênh hai năm cuối', () => {
  const t = E.ssnTomTat(E.ssnGom(H, '').by, {}), ch = c => t.rows.find(r => r.chi === c);
  assert.deepEqual(t.chon, ['2025', '2026']);
  assert.equal(ch('nBD').v[0], 3000); assert.equal(ch('nBD').v[1], 2000); assert.equal(ch('nBD').d, -1000); assert.ok(Math.abs(ch('nBD').p + 100 / 3) < 1e-9);
  assert.equal(ch('dkN').v[0], 0.5); assert.equal(ch('dkX').v[1], 0.5); assert.ok(Math.abs(ch('hhBai').v[0] - 87) < 1e-9);
  assert.ok(Math.abs(ch('tlBai').v[0] - 2.9) < 1e-9 && Math.abs(ch('tlBai').v[1] - 1.5) < 1e-9); assert.equal(ch('tlBai').p, null);
  assert.ok(Math.abs(ch("tlVC").v[0] - 0.7) < 1e-9); assert.ok(Math.abs(ch("tlHH").v[0] - 3.6) < 1e-9);
  assert.equal(E.ssnTomTat(E.ssnGom(H, '').by, { tu: 1, den: 3 }).rows.find(r => r.chi === 'hhBai').v[0], 27); // T1–3/2025 = 20 + 7
});

test('Bình quân các năm: gia quyền (cộng tổng rồi chia) cho từng mùa, dòng tổng và chỉ số chính; một năm thì không có', () => {
  const by = E.ssnGom(H, '').by;
  const d = E.ssnTinh(by, { chi: 'tlBai', gop: 'mua' });
  assert.ok(Math.abs(d.rows[0].bq - (27 + 10) / 2000 * 100) < 1e-9); // xuân: 2025 hao 27/nhập 1000, 2026 hao 10/nhập 1000
  assert.ok(Math.abs(d.tongBq - 117 / 5000 * 100) < 1e-9);
  assert.equal(E.ssnTinh(by, { chi: 'tlBai', nam: ['2025'] }).tongBq, null);
  assert.ok(Math.abs(E.ssnTomTat(by, {}).rows.find(r => r.chi === 'tlBai').bq - 117 / 5000 * 100) < 1e-9);
});
test('ssnThamKhao: ước tính theo tỷ lệ bình quân, chênh đối xứng và không thay đổi dữ liệu vào', () => {
  const nguon = JSON.parse(JSON.stringify(H)), snap = JSON.stringify(nguon), by = E.ssnGom(nguon, '').by, snapBy = JSON.stringify(by);
  const t = E.ssnThamKhao(by, {}), a = t.rows[0], b = t.rows[1];
  assert.equal(t.du, true); assert.equal(a.vao, 3000); assert.equal(b.vao, 2000);
  assert.ok(Math.abs(a.bai.bq - 2.34) < 1e-9); assert.ok(Math.abs(a.bai.uoc - 70.2) < 1e-9); assert.ok(Math.abs(a.bai.chenh - (87 - 70.2)) < 1e-9);
  assert.ok(Math.abs(a.bai.chenh + b.bai.chenh) < 1e-9); // cộng chênh các năm = 0 vì bình quân gia quyền
  assert.ok(Math.abs(a.vc.chenh + b.vc.chenh) < 1e-9);
  assert.equal(JSON.stringify(nguon), snap); assert.equal(JSON.stringify(by), snapBy);
  assert.equal(E.ssnThamKhao(by, { nam: ['2025'] }).du, false);
});
