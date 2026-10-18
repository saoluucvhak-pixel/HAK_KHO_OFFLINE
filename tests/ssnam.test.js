// Kiểm thử So sánh nhiều năm (hàm thuần trong engine.js) – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const m = (nBD, nMT, xBD, xMT, k) => Object.assign({ so: nBD - xBD, vao: nBD, ra: xBD, nMT, nBD, xMT, xBD }, k ? { k } : {});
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
