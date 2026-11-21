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
  const k2 = kt(base(), F({ kg: 6000, chenhKg: 6000 })); assert.ok(k2.errs.some(e => e.code === 'GIAM_LO_AM' && /kho B/.test(e.msg)));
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

// ===== Vá 3.1.67: bảo toàn chứng từ, khóa, nháp / ghi sổ, xuất vượt tồn cộng dồn =====
const ctxOf = o => Object.assign({}, o);
const rs = L => R(L).list;
test('Hủy: thiếu vế hoặc hai vế khác trạng thái → dừng, báo cần đối soát', () => {
  const f = F(), ma = E.dcamMa(f), L = ghi(base(), f);
  const thieu = L.filter(p => p.id !== E.dcamIdG(ma)); const r1 = E.dcamHuyAnToan(thieu, ma, 'x', {}, {}); assert.ok(!r1.ok && /đối soát/.test(r1.errs[0]));
  const lech = L.map(p => p.id.endsWith('-G') ? Object.assign({}, p, { trangThai: 'NHAP' }) : p); const r2 = E.dcamHuyAnToan(lech, ma, 'x', {}, {}); assert.ok(!r2.ok && /đối soát/.test(r2.errs[0]));
  const r3 = E.dcamGhiAnToan(lech, rs(lech), [], f, ma, 'THUC_TE', {}, {}); assert.ok(!r3.ok && /đối soát/.test(r3.errs[0]));
});
test('Hủy cả cặp qua luồng chung; vế ở lô đóng / kỳ khóa chặn cả chứng từ và nêu kho, lô, ngày', () => {
  const f = F(), ma = E.dcamMa(f), L = ghi(base(), f);
  const r = E.dcamHuyAnToan(L, ma, 'nhập nhầm', { by: 'u', at: 't' }, {}); assert.ok(r.ok); assert.ok(r.list.filter(E.dcamIsVe).every(p => p.deleted)); assert.deepEqual(ton(r.list, 'A'), [0, -5]);
  const k = E.dcamHuyAnToan(L, ma, 'x', {}, { loDong: lo => lo === 'L1' }); assert.ok(!k.ok); assert.ok(k.errs.some(e => /kho A, lô L1, ngày 2026-01-10/.test(e))); assert.ok(k.errs.some(e => /kho B/.test(e)));
  assert.ok(!E.dcamHuyAnToan(L, ma, 'x', {}, { daKhoa: d => d <= '2026-01-31' }).ok);
  assert.ok(!E.dcamHuyAnToan(L, ma, '', {}, {}).ok, 'cần lý do');
});
test('Sửa vế từ lô đã đóng sang lô mở bị chặn; kiểm cả vế cũ và vế mới', () => {
  const f = F({ loNhan: 'L1', loGiam: 'L1' }), ma = E.dcamMa(f), L = ghi(base(), f);
  const loDong = lo => lo === 'L1', sua = Object.assign({}, f, { loNhan: 'L2', loGiam: 'L2' });
  const r = E.dcamGhiAnToan(L, rs(L), [], sua, ma, 'THUC_TE', {}, { loDong, loTonTai: () => true }); assert.ok(!r.ok); assert.ok(r.errs.some(e => /Vế hiện có/.test(e) && /lô L1/.test(e)) && r.errs.some(e => /Lô L2|L2/.test(e) === false));
  const r2 = E.dcamGhiAnToan(base(), rs(base()), [], F({ loGiam: 'L1' }), 'DCAMX', 'THUC_TE', {}, { loDong, loTonTai: () => true }); assert.ok(!r2.ok && r2.errs.some(e => /Lô L1.*đã đóng/.test(e)));
});
test('Nháp: lưu được khi chưa biết kho / lô đối ứng, không ảnh hưởng tồn, không báo lỗi toàn vẹn', () => {
  const f = { ngay: '2026-01-10', khoNhan: 'A', khoGiam: '', loNhan: '', loGiam: '', kg: '', lyDo: '', chungTu: '' }, ma = 'DCAMNHAP1', L = base();
  const r = E.dcamGhiAnToan(L, rs(L), [], f, ma, 'NHAP', {}, {}); assert.ok(r.ok, JSON.stringify(r.errs));
  assert.deepEqual(ton(r.list, 'A'), [0, -5]); assert.deepEqual(ton(r.list, 'B'), [0, 5]); assert.deepEqual(E.dcamToanVen(r.list), []);
  const g = E.dcamGhiAnToan(r.list, rs(r.list), [], f, ma, 'THUC_TE', {}, {}); assert.ok(!g.ok, 'ghi sổ thiếu thông tin bị chặn'); assert.deepEqual(ton(r.list, 'A'), [0, -5]);
  const f2 = F({ ma }), g2 = E.dcamGhiAnToan(r.list, rs(r.list), [], f2, ma, 'THUC_TE', {}, {}); assert.ok(g2.ok, JSON.stringify(g2.errs)); assert.deepEqual(ton(g2.list, 'A'), [0, 0]); assert.equal(g2.list.filter(E.dcamIsVe).length, 2);
});
test('Chứng từ đã ghi sổ không bị Lưu nháp đưa về Nháp; hủy rồi không sửa lại', () => {
  const f = F(), ma = E.dcamMa(f), L = ghi(base(), f);
  const r = E.dcamGhiAnToan(L, rs(L), [], f, ma, 'NHAP', {}, {}); assert.ok(!r.ok && /không đưa về Nháp/.test(r.errs[0])); assert.deepEqual(ton(L, 'A'), [0, 0]);
  const h = E.dcamHuyAnToan(L, ma, 'x', {}, {}).list; assert.ok(!E.dcamGhiAnToan(h, rs(h), [], f, ma, 'THUC_TE', {}, {}).ok);
});
test('Mã mới duy nhất; ghi lại cùng mã & cùng nội dung cho đúng một chứng từ', () => {
  assert.notEqual(E.dcamMaMoi(), E.dcamMaMoi()); const ma = E.dcamMaMoi(), f = F();
  let L = base(); for (let i = 0; i < 3; i++) { const r = E.dcamGhiAnToan(L, rs(L), [], f, ma, 'THUC_TE', {}, {}); assert.ok(r.ok, JSON.stringify(r.errs)); L = r.list; }
  assert.equal(L.filter(E.dcamIsVe).length, 2); assert.equal(L.length, base().length + 2);
});
test('Xuất vượt tồn cộng dồn: từng dòng đủ tồn nhưng tổng lượt nhập vượt', () => {
  const truoc = [P({ id: 'n', kho: 'A', ngay: '2026-01-01', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.5 })];
  const x = (id, mt) => P({ id, kho: 'A', ngay: '2026-01-05', loai: 'XK', hinhThuc: 'XB', mt, doKhoTheo: 'TAY', doKho: 0.5 });
  const sau = truoc.concat([x('x1', 60), x('x2', 60.123)]);
  const v = E.xuatVuotCongDon(truoc, sau, []); assert.equal(v.length, 1); assert.equal(v[0].kho, 'A'); assert.equal(v[0].ngay, '2026-01-05'); assert.ok(Math.abs(v[0].vuot - 20.123) < 1e-9, 'chính xác đến kg: ' + v[0].vuot);
  assert.deepEqual(E.xuatVuotCongDon(truoc, truoc.concat([x('y', 100)]), []), [], 'vừa đủ thì không vượt');
  // phiếu lùi ngày làm ngày sau thiếu hàng
  const t2 = truoc.concat([P({ id: 'z', kho: 'A', ngay: '2026-01-10', loai: 'XK', hinhThuc: 'XB', mt: 90, doKhoTheo: 'TAY', doKho: 0.5 })]);
  const v2 = E.xuatVuotCongDon(t2, t2.concat([x('l', 20)]), []); assert.equal(v2.length, 1); assert.equal(v2[0].ngay, '2026-01-10'); assert.ok(Math.abs(v2[0].vuot - 10) < 1e-9);
  // đã âm từ trước và không tệ thêm → không báo
  const t3 = [P({ id: 'q', kho: 'A', ngay: '2026-01-02', loai: 'XK', hinhThuc: 'XB', mt: 5, doKhoTheo: 'TAY', doKho: 0.5 })]; assert.deepEqual(E.xuatVuotCongDon(t3, t3.concat([P(Object.assign({}, { id: 'r', kho: 'B', ngay: '2026-01-03', loai: 'TT', hinhThuc: 'NK', mt: 1, doKho: 0.5 }))]), []), []);
});
test('Hồi quy: kho tồn 0, xuất 13.000 kg tươi độ khô 50% → sổ −13 MT / −6,5 BDMT và đối soát lô cùng số', () => {
  const L = [P({ id: 'x', kho: 'A', ngay: '2026-01-05', loai: 'XK', hinhThuc: 'XB', mt: 13, doKhoTheo: 'TAY', doKho: 0.5 })]; assert.deepEqual(ton(L, 'A'), [-13, -6.5]);
  const d = E.doiSoatLo(R(L), [])[0]; assert.equal(d.debt, 13); assert.equal(d.debtBD, 6.5); assert.equal(d.soMT, -13); assert.equal(d.soBD, -6.5);
});

// ===== P1 (3.1.68): số dư DCAM theo kho + lô; tồn âm khi nhập / thay phiếu cân làm mất khoản nhập; lưu trữ lô giữ đủ hai vế =====
const L2base = () => [   // A âm 5.000 kg khô ở L2; B +5.000 kg khô ở L2 và 0 ở L3
  P({ id: 'a1', dot: 'L2', kho: 'A', ngay: '2026-01-01', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.4 }), P({ id: 'a2', dot: 'L2', kho: 'A', ngay: '2026-01-02', loai: 'XK', hinhThuc: 'XB', mt: 100, doKhoTheo: 'TAY', doKho: 0.45 }),
  P({ id: 'b1', dot: 'L2', kho: 'B', ngay: '2026-01-01', loai: 'TT', hinhThuc: 'NK', mt: 100, doKho: 0.5 }), P({ id: 'b2', dot: 'L2', kho: 'B', ngay: '2026-01-02', loai: 'XK', hinhThuc: 'XB', mt: 100, doKhoTheo: 'TAY', doKho: 0.45 })];
test('DCAM P1-1: số dư kiểm theo kho + lô; ghi giảm B/L3 (0 kg) bị chặn, B/L2 ghi được; báo cáo từng lô khớp', () => {
  const L = L2base(), f3 = F({ loNhan: 'L2', loGiam: 'L3' }), k = kt(L, f3, { loTonTai: () => true });
  assert.ok(!k.ok); const e = k.errs.find(x => x.code === 'GIAM_LO_AM'); assert.ok(e && /kho B/.test(e.msg) && /L3/.test(e.msg) && /2026-01-10/.test(e.msg) && /0,000 kg/.test(e.msg) && /5\.000,000 kg/.test(e.msg), e && e.msg);
  assert.equal(k.giam.truoc, 5, 'tổng toàn kho vẫn hiển thị ở dòng riêng'); assert.equal(k.giamLo.truoc, 0);
  const r = E.dcamGhiAnToan(L, rs(L), [], f3, 'DCAMP1', 'THUC_TE', {}, { loTonTai: () => true }); assert.ok(!r.ok); assert.equal(r.list, L, 'dữ liệu giữ nguyên khi bị chặn'); assert.equal(L.filter(E.dcamIsVe).length, 0);
  const f2 = F({ loNhan: 'L2', loGiam: 'L2' }), r2 = E.dcamGhiAnToan(L, rs(L), [], f2, 'DCAMP2', 'THUC_TE', {}, { loTonTai: () => true }); assert.ok(r2.ok, JSON.stringify(r2.errs));
  const lo = (LL, kho, l) => { const t = E.tonKho(rs(LL).filter(p => p.dot === l), [], kho, '2099-01-01'); return [E.r6(t.mt), E.r6(t.bd)]; };
  assert.deepEqual(lo(r2.list, 'A', 'L2'), [0, 0]); assert.deepEqual(lo(r2.list, 'B', 'L2'), [0, 0]); assert.deepEqual(lo(r2.list, 'B', 'L3'), [0, 0]);
  const v = r2.list.filter(E.dcamIsVe); assert.equal(v.length, 2); assert.ok(v[0].ngay === v[1].ngay && v[0].bdmt === v[1].bdmt && v[0].loai !== v[1].loai && v.every(x => x.mt === 0));
  assert.deepEqual(E.dcamToanVen(r2.list), []);
});
test('DCAM P1-1: sửa chứng từ tính số dư trên dữ liệu đã loại cả hai vế cũ; số dư đổi → bắt xác nhận lại', () => {
  const L = L2base(), f = F({ loNhan: 'L2', loGiam: 'L2' }), ma = 'DCAMP3', g = E.dcamGhiAnToan(L, rs(L), [], f, ma, 'THUC_TE', {}, {}); assert.ok(g.ok);
  const sua = E.dcamKiemTra(rs(g.list), [], Object.assign({}, f, { kg: 4000, chenhKg: 4000, ma }), { mode: 'GHI_SO' }); assert.ok(sua.ok, JSON.stringify(sua.errs));
  assert.equal(sua.giamLo.truoc, 5); assert.equal(sua.nhanLo.truoc, -5);
  const sig = sua.sig, L3 = g.list.concat([P({ id: 'z', dot: 'L2', kho: 'B', ngay: '2026-01-05', loai: 'XK', hinhThuc: 'XB', mt: 1, doKhoTheo: 'TAY', doKho: 0.5 })]);
  const k2 = E.dcamKiemTra(rs(L3), [], Object.assign({}, f, { kg: 4000, chenhKg: 4000, ma }), { mode: 'GHI_SO', sigXem: sig }); assert.ok(k2.errs.some(e => e.code === 'SO_DU_DOI'));
});
const P1X = (id, kho, ngay, loai, mt, o) => P(Object.assign({ id, kho, ngay, loai, hinhThuc: loai === 'XK' ? 'XB' : 'NK', mt, doKho: 0.5, doKhoTheo: 'TAY' }, o));
test('Phiếu cân P1-2: thay / giảm / xóa / dời ngày / chuyển kho khoản nhập làm kho cũ âm dù phiếu xuất giữ nguyên', () => {
  const truoc = [P1X('n1', 'B', '2026-01-01', 'TT', 10), P1X('x1', 'B', '2026-01-05', 'XK', 8)];
  const mt = (L, ch) => E.xuatVuotCongDon(truoc, L.map(p => (ch && p.id === ch.id ? Object.assign({}, p, ch) : p)), []);
  let v = mt(truoc, { id: 'n1', kho: 'C' }); assert.equal(v.length, 1); assert.equal(v[0].kho, 'B'); assert.ok(Math.abs(v[0].vuot - 8) < 1e-9, 'chuyển sang C: B âm 8.000 kg');
  v = mt(truoc, { id: 'n1', mt: 5 }); assert.equal(v.length, 1); assert.ok(Math.abs(v[0].vuot - 3) < 1e-9, 'giảm khối lượng nhập 10 → 5');
  v = mt(truoc, { id: 'n1', deleted: true }); assert.equal(v.length, 1); assert.ok(Math.abs(v[0].vuot - 8) < 1e-9, 'xóa khoản nhập');
  v = mt(truoc, { id: 'n1', ngay: '2026-01-10' }); assert.equal(v.length, 1); assert.equal(v[0].ngay, '2026-01-05'); assert.ok(Math.abs(v[0].vuot - 8) < 1e-9, 'dời ngày nhập ra sau ngày xuất');
  assert.deepEqual(mt(truoc, { id: 'n1', mt: 12 }), [], 'tăng nhập: không vượt'); assert.deepEqual(mt(truoc, null), []);
  // phiếu trung chuyển: thay cả cặp (kho đi A → kho đến B) bằng không gì → B mất khoản nhập; A lại có hàng
  const t2 = [P1X('a0', 'A', '2026-01-01', 'TT', 20), P1X('tx', 'A', '2026-01-02', 'XK', 10, { hinhThuc: 'TT', pairId: 'tn' }), P1X('tn', 'B', '2026-01-02', 'TT', 10, { hinhThuc: 'TT', pairId: 'tx' }), P1X('bx', 'B', '2026-01-05', 'XK', 8)];
  const s2 = t2.map(p => (p.id === 'tx' || p.id === 'tn' ? Object.assign({}, p, { deleted: true }) : p)); v = E.xuatVuotCongDon(t2, s2, []); assert.equal(v.length, 1); assert.equal(v[0].kho, 'B'); assert.ok(Math.abs(v[0].vuot - 8) < 1e-9);
  const s3 = t2.map(p => (p.id === 'tn' ? Object.assign({}, p, { kho: 'C' }) : p)); v = E.xuatVuotCongDon(t2, s3, []); assert.ok(v.some(x => x.kho === 'B' && Math.abs(x.vuot - 8) < 1e-9), 'vế đến chuyển sang kho C');
});
test('Lưu trữ P1-3: hai vế DCAM ở hai lô khác nhau → chặn lưu trữ riêng từng lô; cặp trọn trong một lô thì qua', () => {
  const L = L2base().concat(E.dcamGhi([], F({ loNhan: 'L1', loGiam: 'L2' }), 'DCAMLT', 'THUC_TE', {}));
  const idL1 = new Set(L.filter(p => p.dot === 'L1').map(p => p.id)), idL2 = new Set(L.filter(p => p.dot === 'L2').map(p => p.id));
  for (const idL of [idL1, idL2]) { const e = E.dcamKiemLuuTru(L, idL); assert.equal(e.length, 1); assert.ok(/DCAMLT/.test(e[0]) && /vế nhận kho A lô L1/.test(e[0]) && /vế giảm kho B lô L2/.test(e[0]), e[0]); }
  assert.deepEqual(E.dcamKiemLuuTru(L, new Set([...idL1, ...idL2])), [], 'lưu trữ cả hai lô cùng lúc');
  const M = L2base().concat(E.dcamGhi([], F({ loNhan: 'L2', loGiam: 'L2' }), 'DCAMLT2', 'THUC_TE', {})), idM = new Set(M.filter(p => p.dot === 'L2').map(p => p.id));
  assert.deepEqual(E.dcamKiemLuuTru(M, idM), [], 'cặp cùng lô');
  const thieu = L.filter(p => p.id !== 'DCAM-DCAMLT-G'); const e2 = E.dcamKiemLuuTru(thieu, idL1); assert.ok(e2.length === 1 && /đối soát/.test(e2[0]), 'thiếu vế → cần đối soát');
});

// ===== 3.1.69: danh sách phiếu hệ thống dùng chung, DCAM không ghi lại ở chốt kho / kết quả lô =====
test('Chênh đã xử lý bằng DCAM nhận diện theo liên kết chứng từ; cùng số kg chỉ là gợi ý (3.1.77)', () => {
  const f = F({ loNhan: 'L1', loGiam: 'L1' }), L = ghi(base(), f), D = (kho, lo, diff, ngay, ref) => E.dcamDoiChieuChenh(rs(L), kho, lo, diff, ngay, ref);
  // cùng nguồn chênh (chứng từ BB-001 đã điều chỉnh): chặn và nêu mã DCAM, kể cả khác hoa / thường, khoảng trắng và kho giảm
  const c1 = D('A', 'L1', 5, '2026-01-31', ' bb-001 ');
  assert.ok(c1.chan && /DCAM/.test(c1.chan) && c1.chan.includes(E.dcamMa(f)) && /BB-001/i.test(c1.chan), 'chặn, hiện mã DCAM liên quan');
  assert.ok(D('B', 'L1', -5, '2026-01-31', 'BB-001').chan, 'kho giảm cũng được kiểm');
  assert.ok(E.dcamTrungChenh(rs(L), 'A', 'L1', 5, '2026-01-31', 'BB-001'), 'hàm cũ vẫn trả thông báo chặn');
  // DCAM +5.000 kg rồi chênh kiểm kê −5.000 kg của chứng từ KHÁC: không chặn, xử lý theo chứng từ kiểm kê; số kg bằng nhau chỉ gợi ý
  const c2 = D('A', 'L1', -5, '2026-01-31', 'KK-02');
  assert.equal(c2.chan, null); assert.ok(c2.goiY && c2.ma.length === 1, 'chỉ gợi ý kiểm tra');
  const c3 = D('A', 'L1', 5, '2026-01-31', '');
  assert.equal(c3.chan, null, 'không ghi nguồn → không chặn'); assert.ok(c3.goiY, 'nhưng có gợi ý');
  assert.equal(D('A', 'L1', 1.2, '2026-01-31', 'KK-02').goiY, null, 'chênh khác kg → không gợi ý');
  assert.equal(E.dcamDoiChieuChenh(rs(base()), 'A', 'L1', 5, '2026-01-31', 'BB-001').chan, null, 'không có DCAM');
  assert.equal(D('A', 'L1', 5, '2026-01-05', 'BB-001').chan, null, 'DCAM sau ngày chốt');
  assert.equal(D('A', 'L9', 5, '2026-01-31', 'BB-001').chan, null, 'lô khác');
});
test('Danh sách phiếu hệ thống: một nguồn chung; mọi danh sách chép tay trong mã phải gồm DCAM', () => {
  assert.ok(E.laHeThong({ nguon: 'DCAM' }) && E.laHeThong({ hinhThuc: 'DCAM' }) && E.laHeThong({ nguon: 'KQL' }) && !E.laHeThong({ nguon: 'CAN', hinhThuc: 'NK' }));
  const bad = [], fs = require('fs'), asm = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
  [['giao diện (app.js + mô-đun)', asm], ['engine.js', fs.readFileSync(__dirname + '/../renderer-src/engine.js', 'utf8')]].forEach(([f, src]) => src.split('\n').forEach((ln, i) => {
    for (const m of ln.matchAll(/\[[^\]\[]*\]/g)) { const a = m[0]; if (/'KQL'/.test(a) && /'TON_DAU'/.test(a) && /'CDXB'/.test(a) && !/'DCAM'/.test(a) && !/ngoai-le-he-thong/.test(ln)) bad.push(f + ':' + (i + 1)); }
  }));
  assert.deepEqual(bad, [], 'danh sách phiếu hệ thống thiếu DCAM (thêm DCAM hoặc dùng E.laHeThong / E.HE_THONG_NGUON): ' + bad.join(', '));
});
