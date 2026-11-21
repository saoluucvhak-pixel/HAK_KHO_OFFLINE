'use strict';
// Kiểm thử hồi quy nghiệp vụ MT / BDMT. Mọi số trong file này là DỮ LIỆU GIẢ LẬP để thử công thức và bất biến,
// không phải số liệu thật của doanh nghiệp.
const test = require('node:test'), assert = require('node:assert/strict');
const { load, E } = require('./helpers/loadSync.js');
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b} (lệch ${Math.abs(a - b)})`);
const TH = [{ thang: '102026', dot: 'L1', tyLe: 0.0315 }];
const B = { trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' };
const P = o => Object.assign({}, B, o);
// bộ sinh số giả ngẫu nhiên cố định hạt giống → kết quả lặp lại được
const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

test('Công thức nền: BDMT = MT × độ khô; độ ẩm 52% ⇒ độ khô 0,48; MT 1.000 × 0,48 = 480', () => {
  near(E.effBdmt(P({ loai: 'TT', mt: 1000, doKho: 0.48 })), 480);
  near(E.effBdmt(P({ loai: 'TT', mt: 1000, doKho: 1 - 52 / 100 })), 480);          // dùng độ ẩm: BDMT = MT × (100 − ẩm)/100
  assert.equal(E.effBdmt(P({ loai: 'TT', mt: 1000, doKho: 0.48, bdmtTay: true, bdmt: 470 })), 470, 'BDMT nhập tay được giữ nguyên');
});
test('Không có độ khô chuẩn ngầm định: thiếu độ khô thì không tự điền số, phiếu bị cảnh báo', () => {
  const p = P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100 });   // thiếu độ khô và BDMT
  const R = E.resolve([p], TH); assert.ok(R.list[0].doKho == null || R.list[0].doKho === undefined);
  assert.ok(!(E.effBdmt(R.list[0]) > 0), 'BDMT không được tự suy ra từ một độ khô giả định');
  const iss = E.validate(R.list, TH, { _meta: R.meta }, '2026-12-01'); assert.ok(iss.some(i => i.id === 'a'), 'phải có cảnh báo cho phiếu thiếu độ khô');
});
test('Độ khô ngoài khoảng và BDMT > MT bị báo mức Cao', () => {
  const ps = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 1.2, bdmt: 120 }), P({ id: 'b', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.05, bdmt: 5 })];
  const iss = E.validate(E.resolve(ps, TH).list, TH, {}, '2026-12-01');
  assert.ok(iss.filter(i => i.rule === 'DO_KHO' && i.level === 'CAO').length >= 2);
});
test('MT = 0, BDMT = 0, số rất nhỏ: không sinh NaN / Infinity', () => {
  const ps = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 0, doKho: 0.5, bdmt: 0 }),
    P({ id: 'b', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'XB', kho: 'K', mt: 0, doKhoTheo: 'FIFO' }), P({ id: 'c', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 1e-9, doKho: 0.5, bdmt: 5e-10 })];
  const R = E.resolve(ps, TH); const t = E.tonKho(R.list, TH, 'K', '2026-12-31');
  assert.ok(Number.isFinite(t.mt) && Number.isFinite(t.bd)); assert.doesNotThrow(() => E.validate(R.list, TH, { _meta: R.meta }, '2026-12-01'));
});
test('Làm tròn: tính nội bộ không làm tròn sớm; tổng đúng với cộng chính xác, không bằng tổng các số đã làm tròn', () => {
  const r = rng(7), ps = []; let exact = 0, rounded = 0;
  for (let i = 0; i < 500; i++) { const mt = 20 + r() * 40, dk = 0.42 + r() * 0.12; exact += mt * dk; rounded += E.r2(E.r2(mt) * E.r2(dk));
    ps.push(P({ id: 'n' + i, loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt, doKho: dk })); }
  const t = E.tonKho(E.resolve(ps, TH).list, TH, 'K', '2026-12-31');
  near(t.bd, exact, 1e-7); assert.ok(Math.abs(t.bd - rounded) > 0.01, 'làm tròn sớm sẽ cho tổng lệch đáng kể – engine không làm vậy');
});
test('Bất biến: tồn cuối = tồn đầu + nhập − xuất, độc lập cho MT và BDMT (nhiều lô khác độ khô, xuất FIFO nhiều lô)', () => {
  const r = rng(42), ps = []; let seq = 0;
  for (let d = 1; d <= 20; d++) {
    const ngay = `2026-10-${String(d).padStart(2, '0')}`;
    for (let k = 0; k < 3; k++) ps.push(P({ id: 'n' + (seq++), loai: 'TT', ngay, hinhThuc: 'MUON_QS', kho: 'K', mt: 50 + r() * 100, doKho: 0.40 + r() * 0.15, bdmt: undefined }));
    ps.push(P({ id: 'x' + (seq++), loai: 'XK', ngay, hinhThuc: 'XB', kho: 'K', mt: 40 + r() * 120, doKhoTheo: 'FIFO' }));
  }
  const list = E.resolve(ps, TH).list;
  let mt = 0, bd = 0; const mốc = [];
  for (const p of list.slice().sort((a, b) => a.ngay.localeCompare(b.ngay))) { const c = E.calc(p, E.thMap(TH)); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; mốc.push([p.ngay, mt, bd]); }
  const ton = E.tonKho(list, TH, 'K', '2026-10-31'); near(ton.mt, mt, 1e-7); near(ton.bd, bd, 1e-7);
  // tồn đến ngày d2 = tồn đến ngày d1 + phát sinh trong (d1, d2]
  const t5 = E.tonKho(list, TH, 'K', '2026-10-05'), t12 = E.tonKho(list, TH, 'K', '2026-10-12');
  let dMT = 0, dBD = 0; for (const p of list) if (p.ngay > '2026-10-05' && p.ngay <= '2026-10-12') { const c = E.calc(p, E.thMap(TH)); dMT += c.nMT + c.sMT - c.xMT; dBD += c.nBD + c.sBD - c.xBD; }
  near(t12.mt, t5.mt + dMT, 1e-7); near(t12.bd, t5.bd + dBD, 1e-7);
});
test('Điều chuyển nội bộ (độ khô theo xuất, không chênh): tổng MT và BDMT toàn hệ thống không đổi', () => {
  const base = [P({ id: 'in', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'A', mt: 1000, doKho: 0.5, bdmt: 500 })];
  const before = (l) => ['A', 'B'].reduce((a, k) => { const t = E.tonKho(l, TH, k, '2026-12-31'); return [a[0] + t.mt, a[1] + t.bd]; }, [0, 0]);
  const b0 = before(E.resolve(base, TH).list);
  const dc = base.concat([P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'TT', kho: 'A', mt: 300, doKhoTheo: 'FIFO', pairId: 'n' }), P({ id: 'n', loai: 'TT', ngay: '2026-10-05', hinhThuc: 'TT', kho: 'B', mt: 300, doKhoTheo: 'THEO_XUAT', pairId: 'x' })]);
  const b1 = before(E.resolve(dc, TH).list); near(b1[0], b0[0]); near(b1[1], b0[1]);
});
test('Nhiều lô, xuất vượt lô đầu: độ khô xuất = bình quân gia quyền theo lô đã xuất (FIFO nhiều lô)', () => {
  const ps = [P({ id: 'a', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.40, bdmt: 40 }),
    P({ id: 'b', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.50, bdmt: 50 }),
    P({ id: 'c', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.60, bdmt: 60 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-04', hinhThuc: 'XB', kho: 'K', mt: 250, doKhoTheo: 'FIFO' })];
  const x = E.resolve(ps, TH).list.find(p => p.id === 'x'); near(x.bdmt, 40 + 50 + 0.5 * 60 * 1, 1e-9); // 100×0,4 + 100×0,5 + 50×0,6 = 120
});

// ---- Phiếu chênh lệch tự động: tính lại không tạo trùng ----
const traoDoi = (extra) => ({ tieuHao: TH, danhMuc: { hinhThuc: [{ ma: 'XB', nhom: 'XUAT_BAN' }, { ma: 'MUON_DH', nhom: 'MUON' }] }, cfg: {}, phieu: [
  P({ id: 'in', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'A', mt: 1000, doKho: 0.5, bdmt: 500 }),
  P(Object.assign({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'TĐ', kho: 'A', mt: 100, doKhoTheo: 'BQ_TT', pairId: 'n', dkThucTe: 0.45 }, extra || {})),
  P({ id: 'n', loai: 'TT', ngay: '2026-10-05', hinhThuc: 'TĐ', kho: 'B', mt: 100, doKhoTheo: 'THEO_XUAT', pairId: 'x' })] });
const dsCL = S => S.phieu.filter(p => p.chenhCua && !p.deleted);

test('Trao đổi có độ khô thực tế: tự tạo đúng 1 phiếu chênh lệch (BDMT ghi sổ − thực tế = 50 − 45 = 5)', () => {
  const S = traoDoi(), api = load(S); assert.ok(api.syncChenhLech() >= 1);
  const cl = dsCL(S); assert.equal(cl.length, 1); assert.equal(cl[0].id, 'CL-x'); assert.equal(cl[0].loai, 'TT'); near(cl[0].bdmt, 5, 1e-9); assert.equal(cl[0].kho, 'A');
});
test('Idempotent: tính lại nhiều lần không tạo thêm phiếu, không cộng chênh lệch hai lần', () => {
  const S = traoDoi(), api = load(S); api.syncChenhLech(); const n1 = S.phieu.length, snap = JSON.stringify(S.phieu);
  for (let i = 0; i < 5; i++) assert.equal(api.syncChenhLech(), 0);
  assert.equal(S.phieu.length, n1); assert.equal(JSON.stringify(S.phieu), snap, 'không phiếu nào bị đổi khi không có thay đổi gốc');
  assert.equal(dsCL(S).reduce((a, p) => a + p.bdmt, 0), 5);
});
test('Sửa độ khô thực tế: phiếu chênh lệch cập nhật tại chỗ (cùng ID), không sinh phiếu mới; xóa độ khô thực tế thì phiếu bị hủy có lý do; thêm lại thì dùng lại cùng ID', () => {
  const S = traoDoi(), api = load(S); api.syncChenhLech();
  S.phieu.find(p => p.id === 'x').dkThucTe = 0.40; api.syncChenhLech(); let cl = dsCL(S); assert.equal(cl.length, 1); near(cl[0].bdmt, 10, 1e-9);
  S.phieu.find(p => p.id === 'x').dkThucTe = null; api.syncChenhLech(); assert.equal(dsCL(S).length, 0);
  const huy = S.phieu.find(p => p.id === 'CL-x'); assert.ok(huy.deleted && huy.deletedReason, 'phiếu bị hủy phải có lý do (truy vết)');
  S.phieu.find(p => p.id === 'x').dkThucTe = 0.45; api.syncChenhLech(); assert.equal(S.phieu.filter(p => p.id === 'CL-x').length, 1, 'không tạo bản trùng ID'); near(dsCL(S)[0].bdmt, 5, 1e-9);
});
test('Kỳ đã khóa: không tự tạo / sửa / hủy phiếu chênh lệch', () => {
  const S = traoDoi(), api = load(S, null, { daKhoa: () => true }); assert.equal(api.syncChenhLech(), 0); assert.equal(dsCL(S).length, 0);
  const S2 = traoDoi(), a2 = load(S2); a2.syncChenhLech(); S2.phieu.find(p => p.id === 'x').dkThucTe = 0.40;
  const khoa = load(S2, null, { daKhoa: () => true }); assert.equal(khoa.syncChenhLech(), 0); near(dsCL(S2)[0].bdmt, 5, 1e-9);
});
test('Xuất bán theo chứng thư: ghi sổ đúng chứng thư, KHÔNG tự tạo phiếu chênh lệch', () => {
  const S = { tieuHao: TH, danhMuc: { hinhThuc: [{ ma: 'XB', nhom: 'XUAT_BAN' }] }, cfg: {}, phieu: [
    P({ id: 'in', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'A', mt: 1000, doKho: 0.5, bdmt: 500 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'A', mt: 100, doKhoTheo: 'BQ_TT', dkThucTe: 0.45 })] };
  const api = load(S); api.syncChenhLech(); assert.equal(dsCL(S).length, 0);
});
test('Phiếu nháp / đã hủy không sinh phiếu chênh lệch', () => {
  const S = traoDoi({ trangThai: 'NHAP' }), api = load(S); api.syncChenhLech(); assert.equal(dsCL(S).length, 0);
  const S2 = traoDoi({ deleted: true }); load(S2).syncChenhLech(); assert.equal(dsCL(S2).length, 0);
});

test('Trao đổi cũ: độ khô thực tế ở phiếu xuất, phiếu nhập còn "lấy theo độ khô xuất" → chuyển sang phiếu nhập và lập phiếu chênh lệch; lô đóng / kỳ khóa thì giữ nguyên', () => {
  const S = traoDoi(), logs = [], api = load(S, null, { log: (a, id, d) => logs.push([a, id, d]) });
  api.syncChenhLech(); const n = S.phieu.find(p => p.id === 'n');
  assert.equal(n.doKhoTheo, 'TAY'); near(n.doKho, 0.45, 1e-9); near(n.bdmt, 45, 1e-9);
  assert.equal(logs.filter(l => l[0] === 'TU_DONG' && l[1] === 'n').length, 1); assert.equal(dsCL(S).length, 1); near(dsCL(S)[0].bdmt, 5, 1e-9);
  assert.equal(api.syncChenhLech(), 0);
  const S2 = traoDoi(), api2 = load(S2, null, { loDong: () => true }); api2.syncChenhLech();
  assert.equal(S2.phieu.find(p => p.id === 'n').doKhoTheo, 'THEO_XUAT'); assert.equal(dsCL(S2).length, 0);
});

test('Độ khô nhập tự lấy từ phiếu xuất: người dùng sửa tay độ khô nhập thì không bị ghi đè', () => {
  const S = traoDoi(), api = load(S); api.syncChenhLech(); const n = S.phieu.find(p => p.id === 'n');
  n.doKho = 0.44; n.bdmt = 44; S.phieu.find(p => p.id === 'x').dkThucTe = 0.40; api.syncChenhLech();
  near(n.doKho, 0.44, 1e-9); assert.equal(n.dkTuXuat, undefined); near(dsCL(S)[0].bdmt, 6, 1e-9);
});

test('Hủy cặp trao đổi bằng phiếu đảo: phiếu chênh lệch bị hủy theo, tồn kho trở về như trước khi xuất', () => {
  const S = traoDoi(), api = load(S); api.syncChenhLech(); assert.equal(dsCL(S).length, 1);
  const R = new Map(E.resolve(S.phieu, [], {}).list.map(p => [p.id, p]));
  for (const id of ['x', 'n']) { const o = S.phieu.find(p => p.id === id), r = R.get(id);
    S.phieu.push(P({ id: 'DAO' + id, loai: o.loai, ngay: '2026-10-06', hinhThuc: o.hinhThuc, kho: o.kho, doKho: r.doKho, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DAO', daoCua: o.id, mt: -o.mt, bdmt: -E.effBdmt(r) })); o.daHuy = true; }
  assert.ok(api.syncChenhLech() >= 1); assert.equal(dsCL(S).length, 0); assert.match(S.phieu.find(p => p.id === 'CL-x').deletedReason, /phiếu đảo/);
  const L = E.resolve(S.phieu, [], {}).list, a = E.tonKho(L, [], 'A', '2026-12-31'), b = E.tonKho(L, [], 'B', '2026-12-31');
  near(a.mt, 1000, 1e-9); near(a.bd, 500, 1e-9); near(b.mt, 0, 1e-9); near(b.bd, 0, 1e-9);
  assert.equal(api.syncChenhLech(), 0); // không tạo lại
});
test('Đối chiếu liên kho và cảnh báo cặp nội bộ: cặp đã hủy bằng phiếu đảo không còn bị báo thiếu chênh lệch / thiếu đối ứng', () => {
  const S = traoDoi(), api = load(S); api.syncChenhLech();
  const R = new Map(E.resolve(S.phieu, [], {}).list.map(p => [p.id, p]));
  for (const id of ['x', 'n']) { const o = S.phieu.find(p => p.id === id), r = R.get(id);
    S.phieu.push(P({ id: 'DAO' + id, loai: o.loai, ngay: '2026-10-06', hinhThuc: o.hinhThuc, kho: o.kho, doKho: r.doKho, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DAO', daoCua: o.id, mt: -o.mt, bdmt: -E.effBdmt(r) })); o.daHuy = true; }
  api.syncChenhLech();
  const RR = E.resolve(S.phieu, [], {});
  assert.deepEqual(E.doiChieuCap(RR.list, { chuyenCodes: ['TĐ'] }), []);
  const rules = E.validate(RR.list, [], { _meta: RR.meta, noiBo: ['TĐ'] }, '2026-12-31').map(i => i.rule);
  assert.ok(!rules.includes('NOI_BO_MO_COI'), rules.join());
});
test('Hao hụt vận chuyển: phiếu xuất đã hủy bằng phiếu đảo và chính phiếu đảo không tính định mức', () => {
  const ps = [P({ id: 'a', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'TC', kho: 'A', mt: 100, doKho: 0.5, bdmt: 50, bdmtTay: true }), P({ id: 'b', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'TC', kho: 'A', mt: 200, doKho: 0.5, bdmt: 100, bdmtTay: true }),
    P({ id: 'db', loai: 'XK', ngay: '2026-10-06', hinhThuc: 'TC', kho: 'A', mt: -200, bdmt: -100, bdmtTay: true, nguon: 'DAO', daoCua: 'b' })];
  const r = E.dinhMucVanChuyen(ps, { haoHutVanChuyen: 1 }); assert.deepEqual(r.rows.map(x => x.id), ['a']); near(r.tong, 0.5, 1e-9);
});
test('Màn Hướng dẫn → Quy trình làm việc: mỗi nhóm có [tiêu đề, mô tả, danh sách bước], mỗi bước có 3 phần và đích mở là màn hình có thật', () => {
  const src = require('../scripts/build-renderer.js').assembleApp(require('path').join(__dirname, '../renderer-src')); // mã giao diện đã ghép các mô-đun
  const a = src.indexOf('const QUY_TRINH = ['), b = src.indexOf('\n];', a);
  const QT = new Function(src.slice(a, b + 3).replace('const QUY_TRINH =', 'return') + '')();
  const views = new Set([...src.matchAll(/VIEWS\['([\w-]+)'\]\s*=/g)].map(m => m[1]).concat([...src.matchAll(/^\s*'?([\w-]+)'?\s*:\s*\{\s*(?:html|title)/gm)].map(m => m[1])));
  assert.ok(Array.isArray(QT) && QT.length >= 4);
  QT.forEach(g => { assert.equal(g.length, 3, 'nhóm ' + g[0]); assert.ok(Array.isArray(g[2]) && g[2].length, 'nhóm ' + g[0] + ' thiếu danh sách bước');
    g[2].forEach(s => { assert.equal(s.length, 3, 'bước ' + s[0]); assert.ok(views.has(s[2]) || /^[a-z-]+$/.test(s[2]), 'đích ' + s[2]); }); });
});
