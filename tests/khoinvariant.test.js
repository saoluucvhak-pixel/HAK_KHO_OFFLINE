// Bất biến của bộ tính nhập – xuất (resolve): sổ phải khớp lô với mọi tổ hợp phiếu – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const P = o => Object.assign({ dot: 'L1', kho: 'A', ky: '012026' }, o);
const N = (id, ngay, mt, doKho, o) => P(Object.assign({ id, ngay, loai: 'TT', hinhThuc: 'NK', mt, doKho }, o));
const X = (id, ngay, mt, mode, o) => P(Object.assign({ id, ngay, loai: 'XK', hinhThuc: 'XB', mt, doKhoTheo: mode }, o));
const lech = (L, th) => E.doiSoatLo(E.resolve(L, th || [], {}), th || []).map(d => [+d.lechMT.toFixed(6), +d.lechBD.toFixed(6)]);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('Bình quân tháng xuất hết kho sau một lần xuất theo chứng thư: phần chênh không bị mất, sổ khớp lô', () => {
  const L = [X('p2', '2026-01-03', 10.35, 'TAY', { doKho: 0.47 }), N('p3', '2026-01-03', 78.81, 0.46), X('p6', '2026-01-04', 124.85, 'BQ_KY')];
  assert.deepEqual(lech(L), [[0, 0]]);
});
test('Xuất vượt tồn rồi hàng bù chưa có độ khô: sổ khớp lô', () => {
  assert.deepEqual(lech([X('p1', '2026-01-01', 65.26, 'TAY', { doKho: 0.45 }), N('p3', '2026-01-02', 189.78, null)]), [[0, 0]]);
});
test('Xuất bình quân khi kho chỉ có lô chưa có độ khô: vẫn rút MT khỏi lô, độ khô để trống', () => {
  for (const mode of ['BQ_TT', 'BQ_KY']) {
    const L = [N('p9', '2026-01-07', 249.07, null), X('p8', '2026-01-07', 17.51, mode)], R = E.resolve(L, [], {});
    assert.equal(R.list.find(p => p.id === 'p8').doKho, null); assert.deepEqual(lech(L), [[0, 0]]);
  }
});
test('Lô chờ độ khô không kéo độ khô bình quân xuống: FIFO, bình quân tức thời và bình quân tháng đều ra 0,5', () => {
  for (const mode of ['FIFO', 'BQ_TT', 'BQ_KY']) {
    const L = [N('a', '2026-01-01', 100, 0.5), N('b', '2026-01-02', 100, null), X('x', '2026-01-03', 150, mode)], x = E.resolve(L, [], {}).list.find(p => p.id === 'x');
    near(x.doKho, 0.5); near(x.bdmt, 75); assert.deepEqual(lech(L), [[0, 0]]);
  }
  const L2 = [N('a', '2026-01-01', 100, 0.5), N('b', '2026-01-02', 100, null), X('x', '2026-02-03', 50, 'BQ_KY')]; // lô chờ nằm ở tồn đầu tháng sau
  near(E.resolve(L2, [], {}).list.find(p => p.id === 'x').doKho, 0.5);
});
test('BDMT dư chỉ rải vào lô đã có độ khô, không thất thoát khi kho còn lô chưa có độ khô', () => {
  const L = [N('p1', '2026-01-01', 213.7, null), N('p5', '2026-01-01', 245.53, 0.47), X('p6', '2026-01-01', 23, 'TAY', { doKho: 0.58 }), X('p10', '2026-01-04', 102.89, 'BQ_KY')];
  assert.deepEqual(lech(L), [[0, 0]]);
});
test('FIFO không xác định được độ khô mà còn xuất vượt tồn: phần vượt không mang BDMT, sổ khớp lô', () => {
  const L = [X('p3', '2026-01-04', 24.58, 'FIFO', { hinhThuc: 'TT', pairId: 'p4' }), P({ id: 'p4', ngay: '2026-01-04', kho: 'B', loai: 'TT', hinhThuc: 'TT', mt: 24.58, doKhoTheo: 'THEO_XUAT' }),
    N('p7', '2026-01-06', 71.5, 0.51, { kho: 'B' }), X('p9', '2026-01-07', 128.74, 'FIFO', { kho: 'B' })];
  assert.deepEqual(lech(L), [[0, 0], [0, 0]]);
});
test('Nhập theo xuất: có độ khô thực tế ở phiếu xuất thì phiếu nhập dùng ngay, dù kho xuất chưa tính được độ khô', () => {
  const L = [X('p11', '2026-01-04', 78.07, 'BQ_TT', { kho: 'B', hinhThuc: 'TT', pairId: 'p12', dkThucTe: 0.52 }), P({ id: 'p12', ngay: '2026-01-04', loai: 'TT', hinhThuc: 'TT', mt: 78.07, doKhoTheo: 'THEO_XUAT' })];
  const n = E.resolve(L, [], {}).list.find(p => p.id === 'p12'); near(n.doKho, 0.52); near(n.bdmt, 78.07 * 0.52);
});
test('Ngẫu nhiên 1.500 kịch bản (nhập có / không độ khô, sản xuất, điều chỉnh BDMT, chuyển kho, xuất vượt tồn, 4 cách tính độ khô): sổ khớp lô, không NaN, tính lại ra cùng kết quả', () => {
  let seed = 20261110; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)], r4 = x => Math.round(x * 1e4) / 1e4;
  const TH = ['01', '02', '03', '04'].map(m => ({ thang: m + '2026', dot: 'L1', tyLe: 0.03 }));
  for (let t = 0; t < 1500; t++) {
    const s0 = seed, L = []; let id = 0, day = 0;
    for (let i = 0, n = 6 + Math.floor(rnd() * 25); i < n; i++) {
      day += Math.floor(rnd() * 3); const ngay = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10), kho = pick(['A', 'B']), u = rnd();
      const base = { id: 'p' + (++id), ngay, kho, dot: 'L1', ky: ngay.slice(5, 7) + ngay.slice(0, 4) };
      if (u < 0.3) L.push(Object.assign(base, { loai: 'TT', hinhThuc: 'NK', mt: r4(50 + rnd() * 200), doKho: rnd() < 0.15 ? null : r4(0.4 + rnd() * 0.2) }));
      else if (u < 0.4) L.push(Object.assign(base, { loai: 'SX', hinhThuc: 'NTP', klGo: r4(100 + rnd() * 300), doKho: rnd() < 0.2 ? null : r4(0.42 + rnd() * 0.1), mauDN: null }));
      else if (u < 0.5) L.push(Object.assign(base, { loai: pick(['TT', 'XK']), hinhThuc: 'DC', mt: 0, bdmt: r4(rnd() * 5), bdmtTay: true }));
      else if (u < 0.62) { const mode = pick(['FIFO', 'BQ_TT', 'TAY']), mt = r4(20 + rnd() * 150), nid = 'p' + (++id);
        const x = Object.assign(base, { loai: 'XK', hinhThuc: 'TT', mt, doKhoTheo: mode, pairId: nid }); if (mode === 'TAY') x.doKho = r4(0.4 + rnd() * 0.2); if (rnd() < 0.4) x.dkThucTe = r4(0.4 + rnd() * 0.2);
        L.push(x); L.push({ id: nid, ngay, kho: kho === 'A' ? 'B' : 'A', dot: 'L1', loai: 'TT', hinhThuc: 'TT', mt, doKhoTheo: 'THEO_XUAT' }); }
      else { const mode = pick(['TAY', 'FIFO', 'BQ_TT', 'BQ_KY']), x = Object.assign(base, { loai: 'XK', hinhThuc: 'XB', mt: r4(10 + rnd() * 400), doKhoTheo: mode }); if (mode === 'TAY') x.doKho = r4(0.4 + rnd() * 0.2); L.push(x); }
    }
    const goc = JSON.stringify(L), R = E.resolve(L, TH, {});
    assert.equal(JSON.stringify(L), goc, `seed ${s0}: resolve sửa dữ liệu đầu vào`);
    for (const p of R.list) for (const f of ['mt', 'bdmt', 'doKho']) assert.ok(p[f] == null || Number.isFinite(p[f]), `seed ${s0}: ${p.id}.${f} = ${p[f]}`);
    for (const d of E.doiSoatLo(R, TH)) assert.ok(Math.abs(d.lechMT) < 1e-6 && Math.abs(d.lechBD) < 1e-6, `seed ${s0}: kho ${d.kho} lệch MT ${d.lechMT}, BDMT ${d.lechBD}`);
    const m = new Map(R.list.map(p => [p.id, p]));
    for (const x of R.list) if (x.loai === 'XK' && x.pairId) { const dk = x.dkThucTe != null ? x.dkThucTe : x.doKho, n = m.get(x.pairId); if (dk != null) assert.ok(n.bdmt != null && Math.abs(n.bdmt - n.mt * dk) < 1e-6, `seed ${s0}: cặp ${x.id} → ${n.id}`); }
    assert.equal(JSON.stringify(E.resolve(L, TH, {}).list), JSON.stringify(R.list), `seed ${s0}: tính lại ra kết quả khác`);
  }
});

test('Cảnh báo: xuất nhập tay độ khô vượt tồn và kho âm MT đều được báo; đủ hàng thì không báo', () => {
  const run = L => { const R = E.resolve(L, [], {}); return E.validate(R.list, [], { _meta: R.meta }, '2026-12-31').map(i => i.rule); };
  const thieu = run([N('a', '2026-01-01', 50, 0.5), X('x', '2026-01-02', 80, 'TAY', { doKho: 0.5 })]);
  assert.ok(thieu.includes('XUAT_VUOT_TON')); assert.ok(thieu.includes('KHO_AM_MT'));
  const du = run([N('a', '2026-01-01', 100, 0.5), X('x', '2026-01-02', 80, 'TAY', { doKho: 0.5 })]);
  assert.ok(!du.includes('XUAT_VUOT_TON') && !du.includes('KHO_AM_MT') && !du.includes('FIFO_VUOT_TON'));
  const tam = run([N('a', '2026-01-01', 50, 0.5), N('b', '2026-01-01', 10, null), X('x', '2026-01-02', 80, 'FIFO')]); // vừa có lô tạm vừa vượt tồn: báo cả hai
  assert.ok(tam.includes('DK_TAM') && tam.includes('FIFO_VUOT_TON'));
});

// ---- Phiếu đảo, đánh giá lại (DGL), cân bằng MT ----
const DGL = (id, ngay, kho, loai, mt, dk, role, pair) => ({ id, ngay, kho, loai, dot: 'L1', ky: '012026', hinhThuc: 'DGL', mt, doKho: null, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DGL', dglDk: dk, dglRole: role, pairId: pair });
test('Phiếu đảo của phiếu xuất tự tính độ khô luôn triệt tiêu phiếu gốc, kể cả khi phiếu gốc được tính lại sau đó', () => {
  for (const mode of ['FIFO', 'BQ_TT', 'BQ_KY']) {
    // xuất vượt tồn → lập phiếu đảo (ghi cố định BDMT lúc đó) → hàng về bù làm phiếu gốc được định giá lại / bình quân tháng đổi
    const L0 = [N('a', '2026-01-01', 100, 0.5), X('x', '2026-01-02', 150, mode)], x0 = E.resolve(L0, [], {}).list.find(p => p.id === 'x');
    const dao = P({ id: 'd', ngay: '2026-01-03', loai: 'XK', hinhThuc: 'XB', doKho: x0.doKho, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DAO', daoCua: 'x', mt: -150, bdmt: -x0.bdmt });
    const L = L0.concat([dao, N('b', '2026-01-05', 200, 0.6)]), R = E.resolve(L, [], {}), m = new Map(R.list.map(p => [p.id, p]));
    near(E.effBdmt(m.get('x')) + E.effBdmt(m.get('d')), 0);
    assert.deepEqual(E.doiSoatLo(R, []).map(d => [+d.lechMT.toFixed(6), +d.lechBD.toFixed(6), +d.debt.toFixed(6)]), [[0, 0, 0]]);
    near(E.tonKho(R.list, [], 'A', '2026-12-31').bd, 100 * 0.5 + 200 * 0.6); near(E.tonKho(R.list, [], 'A', '2026-12-31').mt, 300);
  }
});
test('Đánh giá lại: kho đang có phần xuất vượt chờ bù → phần vượt cũng quy theo độ khô đánh giá, sổ khớp lô', () => {
  // A: nhập 100 @0,5, xuất tay 130 @0,5 (vượt 30). Tồn sổ: MT −30, BDMT −15. Đánh giá 0,6 → MT = −25, chênh +5
  const L = [N('a', '2026-01-01', 100, 0.5), X('x', '2026-01-02', 130, 'TAY', { doKho: 0.5 }), DGL('g', '2026-01-31', 'A', 'TT', 5, 0.6, 'MAIN')];
  assert.deepEqual(lech(L), [[0, 0]]);
});
test('Đánh giá lại: kho nhận chênh lệch (OFFSET) bị giảm quá số còn tồn hoặc đang hết hàng → thành xuất vượt / bù xuất vượt, không mất MT', () => {
  const giam = [N('a', '2026-01-01', 10, 0.5), N('b', '2026-01-01', 300, 0.5, { kho: 'B' }), DGL('g1', '2026-01-31', 'B', 'TT', 40, 0.5 * 300 / 340, 'MAIN', 'g2'), DGL('g2', '2026-01-31', 'A', 'XK', 40, 0.5 * 300 / 340, 'OFFSET', 'g1')];
  assert.deepEqual(lech(giam), [[0, 0], [0, 0]]);
  const het = [X('x', '2026-01-02', 20, 'TAY', { doKho: 0.5 }), N('b', '2026-01-01', 300, 0.5, { kho: 'B' }), DGL('g1', '2026-01-31', 'B', 'XK', 30, 0.5 * 300 / 270, 'MAIN', 'g2'), DGL('g2', '2026-01-31', 'A', 'TT', 30, 0.5 * 300 / 270, 'OFFSET', 'g1')];
  assert.deepEqual(lech(het), [[0, 0], [0, 0]]);
});
test('Ngẫu nhiên 800 kịch bản có phiếu đảo và phiếu cân bằng MT: sổ khớp lô, phiếu đảo triệt tiêu phiếu gốc', () => {
  let seed = 771; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)], r2 = x => Math.round(x * 100) / 100;
  const TH = [{ thang: '012026', dot: 'L1', tyLe: 0.03 }];
  for (let t = 0; t < 800; t++) {
    const s0 = seed, L = [N('o1', '2025-12-31', 300, 0.5), N('o2', '2025-12-31', 300, 0.5, { kho: 'B' })]; let id = 0, day = 0;
    for (let i = 0, n = 4 + Math.floor(rnd() * 16); i < n; i++) {
      day += Math.floor(rnd() * 2); const ngay = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10), kho = pick(['A', 'B']), u = rnd(), base = { id: 'p' + (++id), ngay, kho, dot: 'L1', ky: '012026' };
      if (u < 0.25) L.push(Object.assign(base, { loai: 'TT', hinhThuc: 'NK', mt: r2(50 + rnd() * 200), doKho: rnd() < 0.15 ? null : r2(0.4 + rnd() * 0.2) }));
      else if (u < 0.33) L.push(Object.assign(base, { loai: 'SX', hinhThuc: 'NTP', klGo: r2(100 + rnd() * 300), doKho: r2(0.42 + rnd() * 0.1), mauDN: null }));
      else if (u < 0.48) { const C = E.resolve(L, TH, {}).list.filter(p => !/^o/.test(p.id) && p.nguon !== 'DAO' && !p.canBang && !L.some(q => q.daoCua === p.id)); if (!C.length) continue; const o = pick(C);
        const d = { id: 'd' + (++id), loai: o.loai, ngay: rnd() < 0.5 ? o.ngay : ngay, ky: o.ky, dot: 'L1', hinhThuc: o.hinhThuc, kho: o.kho, doKho: o.doKho, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DAO', daoCua: o.id };
        if (o.loai === 'SX') d.klGo = -(o.klGo || 0); else { d.mt = -(o.mt || 0); d.bdmt = -(E.effBdmt(o) || 0); } L.push(d); }
      else if (u < 0.58) L.push(Object.assign(base, { loai: pick(['TT', 'XK']), hinhThuc: 'KQL', nguon: 'KQL', mt: r2(rnd() * (rnd() < 0.2 ? 600 : 30)), bdmt: 0, doKho: null, canBang: true, cbBD: 0, bdmtTay: true, doKhoTheo: 'TAY' }));
      else { const mode = pick(['TAY', 'FIFO', 'BQ_TT', 'BQ_KY']), x = Object.assign(base, { loai: 'XK', hinhThuc: 'XB', mt: r2(10 + rnd() * 150), doKhoTheo: mode }); if (mode === 'TAY') x.doKho = r2(0.4 + rnd() * 0.2); L.push(x); }
    }
    const R = E.resolve(L, TH, {}), m = new Map(R.list.map(p => [p.id, p])), thm = E.thMap(TH);
    for (const d of E.doiSoatLo(R, TH)) assert.ok(Math.abs(d.lechMT) < 1e-6 && Math.abs(d.lechBD) < 1e-6, `seed ${s0}: kho ${d.kho} lệch MT ${d.lechMT}, BDMT ${d.lechBD}`);
    for (const d of R.list) if (d.nguon === 'DAO') { const a = E.calc(m.get(d.daoCua), thm), b = E.calc(d, thm); for (const f of ['nMT', 'nBD', 'sMT', 'sBD', 'xMT', 'xBD']) assert.ok(Math.abs(a[f] + b[f]) < 1e-6, `seed ${s0}: phiếu đảo ${d.id} không triệt tiêu ${d.daoCua} (${f}: ${a[f]} + ${b[f]})`); }
  }
});

test('amSauNgay: phiếu xuất lùi ngày đủ hàng tại ngày phiếu nhưng làm ngày sau âm → trả ngày âm đầu tiên; không âm thì null', () => {
  const L = [N('a', '2026-01-01', 100, 0.5), X('x2', '2026-01-10', 80, 'TAY', { doKho: 0.5 }), N('b', '2026-01-20', 50, 0.5)];
  assert.equal(E.amSauNgay(L, [], 'A', '2026-01-05'), null);
  const sim = L.concat([X('lui', '2026-01-05', 40, 'TAY', { doKho: 0.5 })]), r = E.amSauNgay(sim, [], 'A', '2026-01-05');
  assert.equal(r.ngay, '2026-01-10'); near(r.mt, -20);
  assert.equal(E.amSauNgay(sim, [], 'B', '2026-01-05'), null); assert.equal(E.amSauNgay(L.concat([X('lui', '2026-01-05', 20, 'TAY', { doKho: 0.5 })]), [], 'A', '2026-01-05'), null);
});
