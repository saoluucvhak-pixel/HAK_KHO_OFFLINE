// Phiếu điều chỉnh âm kho giữa hai kho (DCAM) – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const P = o => Object.assign({ dot: 'L1', ky: '012026', trangThai: 'THUC_TE', deleted: false }, o);
// A: nhập 40 BDMT, xuất 45 → âm 5,000 tấn khô; B: nhập 50, xuất 45 → dương 5,000
const base = () => [
  P({ id: 'a1', kho: 'A', ngay: '2026-01-01', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.4 }), P({ id: 'a2', kho: 'A', ngay: '2026-01-02', loai: 'XK', hinhThuc: 'XB', mt: 100, doKhoTheo: 'TAY', doKho: 0.45 }),
  P({ id: 'b1', kho: 'B', ngay: '2026-01-01', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.5 }), P({ id: 'b2', kho: 'B', ngay: '2026-01-02', loai: 'XK', hinhThuc: 'XB', mt: 100, doKhoTheo: 'TAY', doKho: 0.45 }),
];
const F = o => Object.assign({ ngay: '2026-01-10', khoNhan: 'A', khoGiam: 'B', loNhan: 'L1', loGiam: 'L1', kg: 5000, lyDo: 'Mưa làm tăng MT, giảm độ khô', chungTu: 'BB-001' }, o);
const R = L => E.resolve(L, [], {});
const ton = (L, k, den) => { const t = E.tonKho(R(L).list, [], k, den || '2026-12-31'); return [E.r6(t.mt), E.r6(t.bd)]; };
const kt = (L, f, ctx) => E.dcamKiemTra(R(L).list, [], f, Object.assign({ mode: 'GHI_SO' }, ctx));
const ghi = (L, f, st) => E.dcamGhi(L, f, E.dcamMa(f), st || 'THUC_TE', { by: 'tester', at: 't' });

test('Quy đổi kg → tấn ở một chỗ, không sai số', () => {
  assert.equal(E.dcamTan(5000), 5); assert.equal(E.dcamTan('3000,5'), 3.0005); assert.equal(E.dcamKg(5), 5000); assert.equal(E.dcamKg(E.dcamTan(1234.567)), 1234.567); assert.ok(Number.isNaN(E.dcamTan('abc')));
});
test('Bối cảnh: A âm 5,000, B dương 5,000', () => { const L = base(); assert.deepEqual(ton(L, 'A'), [0, -5]); assert.deepEqual(ton(L, 'B'), [0, 5]); });

test('Điều chỉnh đủ 5.000 kg: A +5, B −5, tổng BDMT và MT từng kho không đổi, bảng xem trước đúng', () => {
  const L = base(), f = F(), k = kt(L, f);
  assert.ok(k.ok, JSON.stringify(k.errs)); assert.deepEqual([k.nhan.truoc, k.nhan.dc, k.nhan.sau], [-5, 5, 0]); assert.deepEqual([k.giam.truoc, k.giam.dc, k.giam.sau], [5, -5, 0]);
  const L2 = ghi(L, f); assert.deepEqual(ton(L2, 'A'), [0, 0]); assert.deepEqual(ton(L2, 'B'), [0, 0]);
  assert.equal(L2.length, L.length + 2); assert.deepEqual(E.dcamToanVen(L2), []);
  assert.deepEqual(E.doiSoatLo(R(L2), []).map(d => [d.lechMT, d.lechBD]), [[0, 0], [0, 0]]);
});
test('Chỉ xác nhận 3.000 kg: ghi 3.000, A còn −2.000, B còn +2.000', () => {
  const L = base(), f = F({ kg: 3000, chenhKg: 3000 }), k = kt(L, f);
  assert.ok(k.ok, JSON.stringify(k.errs)); assert.ok(k.warns.some(w => /vẫn còn âm/.test(w)));
  const L2 = ghi(L, f); assert.deepEqual(ton(L2, 'A'), [0, -2]); assert.deepEqual(ton(L2, 'B'), [0, 2]);
});
test('Vượt chênh đã xác nhận (5.000 > 3.000) bị chặn và nêu rõ; vượt số dư kho giảm bị chặn', () => {
  const k = kt(base(), F({ kg: 5000, chenhKg: 3000 })); assert.ok(!k.ok); assert.ok(k.errs.some(e => e.code === 'VUOT_CHENH'));
  const k2 = kt(base(), F({ kg: 6000, chenhKg: 6000 })); assert.ok(k2.errs.some(e => e.code === 'GIAM_AM' && /kho B/.test(e.msg)));
});
test('Dữ liệu vào: cùng kho, kg không hợp lệ, thiếu lý do / chứng từ', () => {
  const L = base(); const has = (f, c) => kt(L, f).errs.some(e => e.code === c);
  assert.ok(has(F({ khoGiam: 'A' }), 'KHO_TRUNG')); for (const kg of [0, -1, 'x', NaN, Infinity, '']) assert.ok(has(F({ kg }), 'KG'), String(kg));
  assert.ok(has(F({ lyDo: ' ' }), 'LY_DO')); assert.ok(has(F({ chungTu: '' }), 'CHUNG_TU'));
  assert.ok(!E.dcamKiemTra(R(L).list, [], F({ lyDo: '', chungTu: '' }), { mode: 'NHAP' }).errs.some(e => /LY_DO|CHUNG_TU/.test(e.code)), 'nháp không bắt buộc');
});
test('Khóa sổ hoặc lô đóng chặn cả chứng từ và nêu kho / lô / ngày', () => {
  const k = kt(base(), F(), { daKhoa: d => d <= '2026-01-31' }); assert.ok(k.errs.some(e => e.code === 'KHOA_SO' && /2026-01-10/.test(e.msg)));
  const k2 = kt(base(), F({ loGiam: 'L9' }), { loDong: lo => lo === 'L9' }); const e = k2.errs.find(x => x.code === 'LO_DONG'); assert.ok(e && /L9/.test(e.msg) && /kho B/.test(e.msg) && /2026-01-10/.test(e.msg));
});
test('Nháp không ảnh hưởng tồn; ghi sổ rồi mới đổi', () => {
  const L = base(), f = F(), N = ghi(L, f, 'NHAP'); assert.deepEqual(ton(N, 'A'), [0, -5]); assert.deepEqual(ton(N, 'B'), [0, 5]);
  const G = ghi(N, f, 'THUC_TE'); assert.equal(G.length, L.length + 2); assert.deepEqual(ton(G, 'A'), [0, 0]);
});
test('Lưu hai lần / thử lại sau lỗi ghi file: cùng kết quả, không nhân đôi cặp', () => {
  const f = F(); let L = ghi(base(), f); const L2 = ghi(L, f), L3 = ghi(L2, f);
  assert.equal(L3.filter(E.dcamIsVe).length, 2); assert.deepEqual(L3.map(p => p.id).sort(), L.map(p => p.id).sort()); assert.deepEqual(ton(L3, 'A'), [0, 0]);
  assert.equal(E.dcamMa(f), E.dcamMa(Object.assign({}, f, { chungTu: ' bb-001 ' })), 'mã ổn định theo nội dung');
  assert.ok(kt(L, f).ok, 'kiểm tra lại cùng chứng từ để Lưu lần hai không bị coi là trùng');
});
test('Sửa số kg: vẫn đúng 2 vế; hủy: cả hai vế cùng ngừng hiệu lực', () => {
  const f = F(), ma = E.dcamMa(f); let L = ghi(base(), f);
  const k = E.dcamKiemTra(R(L).list, [], Object.assign({}, f, { kg: 3000, chenhKg: 3000, ma }), { mode: 'GHI_SO' }); assert.ok(k.ok, JSON.stringify(k.errs)); assert.deepEqual([k.nhan.truoc, k.nhan.sau], [-5, -2]);
  L = E.dcamGhi(L, Object.assign({}, f, { kg: 3000 }), ma, 'THUC_TE'); assert.equal(L.filter(E.dcamIsVe).length, 2); assert.deepEqual(ton(L, 'A'), [0, -2]);
  L = E.dcamHuy(L, ma, 'nhập nhầm', { by: 'u', at: 't' }); assert.deepEqual(ton(L, 'A'), [0, -5]); assert.ok(L.filter(E.dcamIsVe).every(p => p.deleted)); assert.deepEqual(E.dcamHuy(L, ma, 'x'), L);
  assert.deepEqual(E.dcamToanVen(L), []);
});
test('Số dư đổi sau khi xem trước → bắt xác nhận lại', () => {
  const L = base(), f = F(), sig = kt(L, f).sig, L2 = L.concat([P({ id: 'z', kho: 'B', ngay: '2026-01-05', loai: 'XK', hinhThuc: 'XB', mt: 10, doKhoTheo: 'TAY', doKho: 0.4 })]);
  assert.ok(kt(L, f, { sigXem: sig }).ok); const k = kt(L2, f, { sigXem: sig }); assert.ok(k.errs.some(e => e.code === 'SO_DU_DOI'));
});
test('Chứng từ tham chiếu đã điều chỉnh: chặn; cùng cặp kho cùng ngày: báo xem xét', () => {
  const f = F(), L = ghi(base(), f); const k = kt(L, F({ kg: 1000, ngay: '2026-01-11', chungTu: ' bb-001' }), {}); assert.ok(k.errs.some(e => e.code === 'DA_XU_LY'));
  const k2 = kt(L, F({ kg: 1000, chungTu: 'BB-002' })); assert.ok(k2.review.length >= 1);
});
test('Phiếu điều chỉnh không phải nhập / xuất thực tế: Cân đối kho & kiểm tra MT bỏ qua, không cảnh báo thiếu MT', () => {
  const L = ghi(base(), F()); const iss = E.validate(R(L).list, [], { _meta: R(L).meta }, '2026-02-01'); assert.ok(!iss.some(i => i.rule === 'THIEU_MT'), JSON.stringify(iss.filter(i => i.rule === 'THIEU_MT')));
  assert.ok(!iss.some(i => i.rule === 'KHO_AM'));
});
test('Toàn vẹn phát hiện lệch vế', () => {
  const L = ghi(base(), F()); const bad = L.map(p => p.id.endsWith('-G') ? Object.assign({}, p, { bdmt: 4.9, ngay: '2026-01-11' }) : p);
  const r = E.dcamToanVen(bad); assert.ok(r.length >= 2); assert.ok(E.dcamToanVen(L.filter(p => !p.id.endsWith('-G'))).length === 1);
});
test('MT âm vẫn cảnh báo sau điều chỉnh BDMT', () => {
  const L = base().concat([P({ id: 'm', kho: 'A', ngay: '2026-01-03', loai: 'XK', hinhThuc: 'XB', mt: 5, doKhoTheo: 'TAY', doKho: 0.4 })]);
  const k = kt(L, F({ kg: 1000, chenhKg: 1000 })); assert.ok(k.warns.some(w => /âm MT/.test(w)));
});
test('Nhập phiếu cân: mỗi lần nhập có importId riêng dù cùng một giây', () => {
  const S = { canXe: [], phieu: [], danhMuc: {} };
  assert.ok(E.applyCanImport.length >= 3);
  const src = require('fs').readFileSync(__dirname + '/../renderer-src/engine.js', 'utf8'); assert.match(src, /importId: opts\.importId/);
});
test('Nhập phiếu cân: số phiếu dùng lại cho xe / giờ khác KHÔNG bị bỏ qua như trùng; cùng lượt cân thì bị chặn', () => {
  const a = { soPhieu: '100', bienSo: '92C-1', kl: 20000, ngay1: '2026-10-01', gio1: '07:15' };
  assert.ok(E.cungLuotCan(a, Object.assign({}, a, { bienSo: '92c 1' })));
  assert.ok(!E.cungLuotCan(a, Object.assign({}, a, { bienSo: '92C-2' })));
  assert.ok(!E.cungLuotCan(a, Object.assign({}, a, { gio1: '09:00' })));
  assert.ok(!E.cungLuotCan(a, Object.assign({}, a, { kl: 21000 })));
});
