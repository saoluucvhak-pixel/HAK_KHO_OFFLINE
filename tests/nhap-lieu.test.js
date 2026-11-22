// Nhập liệu: chống trùng phiếu lập tay; Cài đặt chia tab – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const src = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); assert.ok(i > 0 && j > i, 'không tìm thấy ' + a); return src.slice(i, j); };
const mk = S => new Function('S', cut('function phieuNghiTrung(', 'function lapPhieu(') + '\nreturn phieuNghiTrung;')(S);
const P = o => Object.assign({ id: 'a', loai: 'TT', kho: 'K', ngay: '2026-10-10', hinhThuc: 'NK', dot: 'L1', mt: 12345.5, deleted: false }, o);
test('phiếu lập tay giống hệt phiếu đã lập bị nghi trùng', () => {
  const f = mk({ phieu: [P({ id: 'a' })] });
  assert.equal(f(P({ id: 'b' })).id, 'a');
  assert.equal(f(P({ id: 'b', mt: 12345.50001 })).id, 'a', 'sai số rất nhỏ vẫn coi là trùng');
});
test('khác ngày / kho / lô / hình thức / khối lượng, phiếu đã xóa, phiếu phiếu cân và phiếu hệ thống: không nghi trùng', () => {
  const f = mk({ phieu: [P({ id: 'a' }), P({ id: 'c', nguon: 'CAN', mt: 7 }), P({ id: 'd', tuDong: true, mt: 8 }), P({ id: 'e', deleted: true, mt: 9 })] });
  [{ ngay: '2026-10-11' }, { kho: 'X' }, { dot: 'L2' }, { hinhThuc: 'MUON' }, { mt: 12346 }, { mt: 7 }, { mt: 8 }, { mt: 9 }].forEach(o => assert.equal(f(P(Object.assign({ id: 'b' }, o))), null, JSON.stringify(o)));
});
test('Cài đặt chia thành 5 tab, mọi nút giữ nguyên mã', () => {
  assert.match(src, /const CAIDAT_TABS = \[\['quytac'.*\['saoluu'.*\['luutru'.*\['dongbo'.*\['donvi'/);
  ['c_save', 'c_bk', 'c_rs', 'n_rb', 'd_choose', 'us_save', 'co_save', 'c_fifo'].forEach(id => assert.ok(src.includes(`id="${id}"`), id));
});
