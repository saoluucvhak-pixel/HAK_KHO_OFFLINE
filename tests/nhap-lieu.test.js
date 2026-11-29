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
  ['c_save', 'c_bk', 'c_rs', 'n_rb', 'd_choose', 'account_change', 'co_save', 'c_fifo'].forEach(id => assert.ok(src.includes(`id="${id}"`), id));
});

// ===== 3.2.1: D-1 khóa nút modal, Q-1 trả lại phiếu chờ duyệt, L-1 tooltip, chuẩn hóa trùng mã =====
const mkModal = () => {
  const mkEl = () => ({ dataset: {}, style: {}, children: [], className: '', textContent: '', disabled: false, appendChild(c) { this.children.push(c); }, querySelector() { return null; }, focus() {} });
  const ft = mkEl(), dlg = Object.assign(mkEl(), { closed: 0, close() { this.closed++; }, showModal() {}, querySelector(s) { return s === 'footer' ? ft : null; } });
  const f = new Function('$', 'esc', 'document', cut('function modal(', 'function confirmReason(') + '\nreturn modal;')(() => dlg, x => x, { createElement: mkEl });
  return { f, dlg, ft };
};
test('D-1: hàm xử lý trả Promise -> nút bị khóa "Đang xử lý…", bấm đúp chỉ chạy 1 lần, xong thì đóng', async () => {
  const { f, dlg, ft } = mkModal(); let n = 0, xong; const cho = new Promise(r => (xong = r));
  f('t', 'b', [{ label: 'Lưu', fn: async () => { n++; await cho; } }]);
  const btn = ft.children[0], p1 = btn.onclick(), p2 = btn.onclick();
  assert.equal(btn.disabled, true); assert.equal(btn.textContent, 'Đang xử lý…');
  xong(); await Promise.all([p1, p2]);
  assert.equal(n, 1, 'chỉ một lần xử lý'); assert.equal(dlg.closed, 1); assert.equal(btn.disabled, false); assert.equal(btn.textContent, 'Lưu');
});
test('D-1: trả false / ném lỗi -> mở lại nút, hộp thoại giữ nguyên; hàm đồng bộ giữ hành vi cũ', async () => {
  const { f, dlg, ft } = mkModal();
  f('t', 'b', [{ label: 'A', fn: async () => false }, { label: 'B', fn: async () => { throw new Error('x'); } }, { label: 'C', fn: () => false }, { label: 'D', fn: () => {} }, { label: 'E' }]);
  const [a, b, c, d, e] = ft.children;
  await a.onclick(); assert.equal(a.disabled, false); assert.equal(a.textContent, 'A'); assert.equal(dlg.closed, 0);
  await assert.rejects(b.onclick()); assert.equal(b.disabled, false); assert.equal(b.textContent, 'B'); assert.equal(dlg.closed, 0);
  await c.onclick(); assert.equal(dlg.closed, 0, 'đồng bộ trả false giữ hộp thoại');
  await d.onclick(); assert.equal(dlg.closed, 1, 'đồng bộ trả khác đóng');
  await e.onclick(); assert.equal(dlg.closed, 2);
});
test('Q-1: "Trả lại" phiếu DAO/CDTC/KQL kiểm khóa sổ và lô đóng TRƯỚC khi hỏi lý do', () => {
  const b = cut("document.querySelectorAll('[data-back]')", "toast('Đã trả lại phiếu.')");
  const iKhoa = b.indexOf('daKhoa('), iDong = b.indexOf('loDong('), iLy = b.indexOf("confirmReason('Trả lại phiếu'");
  assert.ok(iKhoa > 0 && iDong > 0 && iLy > iKhoa && iLy > iDong, 'kiểm khóa/lô phải đứng trước confirmReason');
  assert.match(b, /\['DAO', 'CDTC', 'KQL'\]\.includes\(p\.nguon\)/);
});
test('L-1: ô ghi chú ở Tất cả phiếu có tooltip toàn văn', () => {
  assert.match(src, /!c\.n && String\(c\.txt\(p\)\)\.length > 14 \? `title="\$\{esc\(c\.txt\(p\)\)\}"`/);
});
test('chuẩn hóa trùng mã: không phân biệt hoa/thường, bỏ khoảng trắng đầu/cuối', () => {
  const { maKey, trungMa } = new Function(cut('const maKey =', 'const loOf =') + '\nreturn { maKey, trungMa };')();
  const ds = [{ ma: 'L1' }, { ma: 'kho-a' }, { ma: ' Đại ' }];
  assert.equal(maKey(' l1 '), 'L1');
  assert.equal(trungMa(ds, 'l1', -1), true); assert.equal(trungMa(ds, ' L1  ', -1), true); assert.equal(trungMa(ds, 'KHO-A', -1), true); assert.equal(trungMa(ds, 'đại', -1), true);
  assert.equal(trungMa(ds, 'L1', 0), false, 'đang sửa chính dòng đó thì không tính trùng');
  assert.equal(trungMa(ds, 'L2', -1), false); assert.equal(trungMa(null, 'L1', -1), false);
});
test('mọi màn danh mục dùng trungMa khi so trùng mã', () => {
  assert.ok((src.match(/trungMa\(/g) || []).length >= 10);
  assert.doesNotMatch(src, /danhMuc\.(lo|tramCan|doiTac|kho|hinhThuc)\.some\(\(?x(, j)?\)? => (j !== i && )?x\.ma === ma\)/);
});
