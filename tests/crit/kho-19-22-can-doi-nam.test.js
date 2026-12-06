'use strict';
// KHO-19 cân đối kho; KHO-20 báo cáo năm; KHO-21 so sánh năm sau nâng cấp; KHO-22 chuyển năm.
// Fixture tổng hợp tests/fixtures/kho-synth/kho_tonghop.json (số expected tính tay). Hàm so sánh năm (ltTongThang/ssNam) là mã giao diện thật.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const AH = require('../fixtures/kho-synth/app-harness');
const { Store, Archive } = require('../../src/db');
const E = require('../../renderer-src/engine');

const near = (a, b, eps = 1e-6, m) => H.near(assert, a, b, eps, m);
const FX = H.loadFixture(), EX = FX.expected;
const HT = [{ ma: 'NK', nhom: 'NHAP' }, { ma: 'XB', nhom: 'XUAT_BAN' }, { ma: 'NTP', nhom: 'SAN_XUAT' }, { ma: 'TON_DAU', nhom: 'TON_DAU' }, { ma: 'CHUYEN_LO', nhom: 'TON_DAU' }];
const mkS = (phieu, extra) => Object.assign({ phieu, tieuHao: FX.tieuHao, cfg: {}, canXe: [], danhMuc: { hinhThuc: HT, kho: [{ ma: 'K1' }, { ma: 'K2' }], lo: [] }, luuTru: [] }, extra || {});
const nam = d => Object.fromEntries(d.chon.map((n, j) => [n, d.tongO[j]]));

crit('KHO-19', 'Cân đối kho theo lô, kho, kỳ: tồn theo sổ = tồn theo các lô (không lệch), từng lô/kho/kỳ khớp baseline tính tay; cân đối xuất bán ra đúng phần còn lệch', () => {
  const R = E.resolve(FX.phieu, FX.tieuHao, {});
  // 1) đối soát sổ – lô theo kho: không lệch, tồn đúng baseline
  const ds = E.doiSoatLo(R, FX.tieuHao);
  assert.deepEqual(ds.map(r => r.kho), ['K1', 'K2']);
  for (const r of ds) {
    const b = EX.tonCuoiTheoKho[r.kho];
    near(r.soMT, b.mt, 1e-9, 'sổ MT ' + r.kho); near(r.soBD, b.bdmt, 1e-9, 'sổ BDMT ' + r.kho);
    near(r.loMT, b.mt, 1e-9, 'lô MT ' + r.kho); near(r.lechMT, 0, 1e-9, 'lệch MT ' + r.kho); near(r.lechBD, 0, 1e-9, 'lệch BDMT ' + r.kho);
  }
  // 2) theo lô → kho (bckk): tồn cuối từng lô/kho và tổng; nhập − xuất = tồn cuối
  const bc = E.bckk(R.list, FX.tieuHao); let tMT = 0, tBD = 0; const lo = {};
  for (const g of bc.groups) { lo[g.key] = { mt: 0, bd: 0 }; for (const k of g.kids) { near(k.clMT, k.nMT + k.sMT - k.xMT, 1e-9, 'cân đối ' + g.key + '/' + k.key); near(k.clBD, k.nBD + k.sBD - k.xBD, 1e-9); lo[g.key].mt += k.clMT; lo[g.key].bd += k.clBD; tMT += k.clMT; tBD += k.clBD; } }
  for (const [l, b] of Object.entries(EX.tonCuoiTheoLo)) { near(lo[l].mt, b.mt, 1e-9, 'lô ' + l); near(lo[l].bd, b.bdmt, 1e-9, 'lô ' + l); }
  near(tMT, EX.tonCuoiToanKho.mt); near(tBD, EX.tonCuoiToanKho.bdmt);
  // 3) theo kỳ: tồn cuối ngày kỳ và phát sinh tháng (cân đối: đầu kỳ + nhập − xuất = cuối kỳ)
  for (const [k, b] of Object.entries(EX.theoKy)) {
    const m = /^tonCuoi_(\d{4}-\d{2}-\d{2})_(\w+)$/.exec(k); if (!m) continue;
    const t = E.tonKho(R.list, FX.tieuHao, m[2], m[1]); near(t.mt, b.mt, 1e-9, k); near(t.bd, b.bdmt, 1e-9, k);
  }
  const dau = E.tonKho(R.list, FX.tieuHao, 'K1', '2026-02-28'), ps = EX.theoKy['phatSinhThang_2026-03_K1'], cuoi = E.tonKho(R.list, FX.tieuHao, 'K1', '2026-03-31');
  near(dau.mt + ps.nhapMT - ps.xuatMT, cuoi.mt, 1e-9); near(dau.bd + ps.nhapBD - ps.xuatBD, cuoi.bd, 1e-9);
  // 4) chuỗi tồn chạy: cuối chuỗi = tồn cuối từng kho
  const rb = new Map(E.runningBalance(R.list, FX.tieuHao).map(s => [s.kho, s]));
  for (const [kho, b] of Object.entries(EX.tonCuoiTheoKho)) { near(rb.get(kho).mt, b.mt, 1e-9); near(rb.get(kho).bd, b.bdmt, 1e-9); assert.equal(rb.get(kho).firstNeg, null, 'không âm kho ' + kho); }
  // 5) cân đối xuất bán (kho X): nhập TTXB 100 MT/45 BD, xuất bán 60 MT/30 BD (độ khô 0,5) → còn lệch 15 BDMT, quy đổi 30 MT
  const P = o => Object.assign({ trangThai: 'THUC_TE', deleted: false, dot: 'L1', bdmtTay: true, doKhoTheo: 'TAY' }, o);
  const ph = [P({ id: 'n', loai: 'TT', hinhThuc: 'NK', kho: 'X', ngay: '2026-05-01', mt: 100, doKho: 0.45, bdmt: 45 }), P({ id: 'x', loai: 'XK', hinhThuc: 'XB', kho: 'X', ngay: '2026-05-10', mt: 60, doKho: 0.5, bdmt: 30 })];
  const cd = E.canDoiXuatBan(E.resolve(ph, [], {}).list, { khoXuatBan: ['X'] });
  assert.equal(cd.length, 1); near(cd[0].ttBD, 45); near(cd[0].xbBD, 30); near(cd[0].remain, 15, 1e-9); near(cd[0].mtQD, 30, 1e-9); assert.equal(cd[0].st, 'CHUA_TAO');
  // cân đối đến ngày trước phiếu xuất: chưa có xuất bán
  assert.equal(E.canDoiXuatBan(E.resolve(ph, [], {}).list, { khoXuatBan: ['X'] }, '2026-05-05')[0].st, 'CHUA_XB');
  // khớp hẳn: nhập 100 MT/45 BD, xuất bán 90 MT/45 BD
  const ph2 = [ph[0], P({ id: 'x2', loai: 'XK', hinhThuc: 'XB', kho: 'X', ngay: '2026-05-10', mt: 90, doKho: 0.5, bdmt: 45 })];
  assert.equal(E.canDoiXuatBan(E.resolve(ph2, [], {}).list, { khoXuatBan: ['X'] })[0].st, 'KHOP');
});

crit('KHO-20', 'Báo cáo năm (so sánh năm thật): tổng từng năm khớp tính tay; lọc tháng, kho, năm, "chung" và gộp mùa cộng lại đúng tổng năm', () => {
  const S = mkS(H.clone(FX.phieu)), env = AH.ssnEnv(S), SSN = env.SSN;
  let d = env.ssNam(); assert.deepEqual(d.chon, ['2025', '2026']); assert.deepEqual(d.thieu, []);
  const y = nam(d);
  // 2025: nhập 200/90, xuất 80+120 = 200/90 (gồm chuyển lô); 2026: nhập 120+100+60+90 = 370/177.8, xuất 170/80.1
  for (const [k, v] of Object.entries({ nMT: 200, nBD: 90, xMT: 200, xBD: 90, so: 0 })) near(y['2025'][k], v, 1e-9, '2025 ' + k);
  for (const [k, v] of Object.entries({ nMT: 370, nBD: 177.8, xMT: 170, xBD: 80.1, so: 97.7 })) near(y['2026'][k], v, 1e-9, '2026 ' + k);
  near(EX.theoNam['2026'].nMT + EX.theoNam['2026'].sMT, y['2026'].nMT, 1e-9, 'khớp fixture theoNam'); near(EX.theoNam['2026'].xBD, y['2026'].xBD, 1e-9);
  // hai năm cộng lại = tổng toàn bộ phiếu của engine
  const t = E.sumRows(E.thNxt(E.resolve(S.phieu, S.tieuHao, {}).list, S.tieuHao));
  near(y['2025'].nBD + y['2026'].nBD, t.nBD + t.sBD, 1e-9); near(y['2025'].xBD + y['2026'].xBD, t.xBD, 1e-9);
  // lọc tháng 2–3/2026: nhập 160 + 90 = 250 MT, BDMT 78,8 + 45; xuất 170/80,1
  Object.assign(SSN, { nam: ['2026'], tu: 2, den: 3 }); d = env.ssNam(); const q = d.tongO[0];
  near(q.nMT, 250, 1e-9); near(q.nBD, 123.8, 1e-9); near(q.xMT, 170, 1e-9); near(q.xBD, 80.1, 1e-9);
  assert.deepEqual(d.rows.map(r => r.t), [2, 3]); near(d.rows[0].v[0], 78.8, 1e-9, 'tháng 2 nhập BDMT'); near(d.rows[1].v[0], 45, 1e-9, 'tháng 3 nhập BDMT');
  // tu > den tự đảo; tháng 1 chỉ có tồn đầu lô (b0)
  Object.assign(SSN, { tu: 3, den: 2 }); near(env.ssNam().tongO[0].nBD, 123.8, 1e-9);
  Object.assign(SSN, { tu: 1, den: 1 }); near(env.ssNam().tongO[0].nBD, 54, 1e-9);
  // lọc kho K2 (nhập 60/28,8, xuất 20/9,6)
  Object.assign(SSN, { nam: ['2026'], tu: 1, den: 12, kho: 'K2' }); const k2 = env.ssNam().tongO[0];
  near(k2.nMT, 60); near(k2.nBD, 28.8, 1e-9); near(k2.xMT, 20); near(k2.xBD, 9.6, 1e-9); near(k2.so, 19.2, 1e-9);
  Object.assign(SSN, { kho: 'K1' }); const k1 = env.ssNam().tongO[0]; near(k1.nBD + k2.nBD, 177.8, 1e-9, 'K1 + K2 = toàn kho'); near(k1.xBD + k2.xBD, 80.1, 1e-9);
  // gộp mùa: tổng các mùa = tổng năm
  Object.assign(SSN, { kho: '', nam: [], gop: 'mua' }); d = env.ssNam(); assert.ok(d.rows.length >= 1 && d.rows.length <= 4);
  near(d.rows.reduce((s, r) => s + r.v[1], 0), 177.8, 1e-9, 'mùa cộng lại = năm 2026');
  // chỉ số "chung": chỉ tháng có số ở cả hai năm (không có tháng nào của 2025 trùng 2026 ngoài T2/T3? 2025: T11, T12) → rỗng
  Object.assign(SSN, { gop: 'thang', chung: true }); assert.equal(env.ssNam().rows.length, 0); SSN.chung = false;
  // phiếu xóa / kế hoạch không vào báo cáo năm
  assert.ok(!S.phieu.filter(E.isActive).some(p => p.id === 'x_huy' || p.id === 'x_kh'));
});

crit('KHO-21', 'So sánh năm không đổi sau nâng cấp schema v1→v2: kết quả từng năm/tháng/kho trước và sau nâng cấp bằng nhau từng số', async () => {
  const dir = H.tmpDir('kho21-');
  try {
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf(H.clone(FX.phieu), FX.tieuHao)); st.save(st.load());
    const tinh = s => {
      const S = mkS(s.phieu, { tieuHao: s.tieuHao }), env = AH.ssnEnv(S), out = {};
      for (const kho of ['', 'K1', 'K2']) { env.SSN.kho = kho; env.SSN.nam = []; env.SSN.tu = 1; env.SSN.den = 12; const d = env.ssNam(); out[kho] = { chon: d.chon, tongO: d.tongO, rows: d.rows.map(r => [r.t, r.v]) }; }
      return out;
    };
    const truoc = tinh(st.load());
    H.haV1(st); st.db.close();
    const st2 = new Store(dir); await st2.open('3.8.0');
    assert.ok(st2.migrated && st2.migrated.from === 1 && st2.migrated.to === 2, 'đã nâng cấp 1→2'); assert.ok(fs.existsSync(path.join(dir, 'backups', st2.migrated.backup)));
    const sau = tinh(st2.load());
    assert.deepEqual(sau, truoc, 'số so sánh năm giữ nguyên từng chữ số');
    near(sau[''].tongO[1].nBD, 177.8, 1e-9); near(sau[''].tongO[0].xBD, 90, 1e-9);
    st2.db.close();
  } finally { H.rmDir(dir); }
});

crit('KHO-22', 'Chuyển năm (chuyển lô cuối năm → tồn đầu lô năm sau + lưu trữ lô): giữ số dư (tồn đầu = tồn cuối), giữ lịch sử đủ phiếu/tổng tháng, tổng năm và tồn toàn kho không đổi', async () => {
  const dir = H.tmpDir('kho22-'), arDir = path.join(dir, 'LuuTru');
  try {
    fs.mkdirSync(arDir, { recursive: true });
    const all = H.clone(FX.phieu), l25 = all.filter(p => p.dot === 'L25'), l26 = all.filter(p => p.dot !== 'L25');
    const R = E.resolve(all, FX.tieuHao, {}).list;
    // số dư: tồn cuối L25 tại K1 ngay trước khi chuyển = tồn đầu L26 = 120 MT / 54 BDMT; sau chuyển L25 về 0
    const truoc = E.tonKho(R.filter(p => p.dot === 'L25' && p.hinhThuc !== 'CHUYEN_LO'), FX.tieuHao, 'K1', '2025-12-31');
    const dauL26 = E.tonKho(R.filter(p => p.dot === 'L26'), FX.tieuHao, 'K1', '2026-01-01');
    near(truoc.mt, EX.tonDauLoL26.mt); near(truoc.bd, EX.tonDauLoL26.bdmt); near(dauL26.mt, EX.tonDauLoL26.mt); near(dauL26.bd, EX.tonDauLoL26.bdmt);
    near(E.tonKho(R.filter(p => p.dot === 'L25'), FX.tieuHao, 'K1', '2099-01-01').mt, 0);
    // tổng theo tháng của lô L25 (như khi lưu trữ lô) → ghi tệp lưu trữ SQLite thật
    const S0 = mkS(all), env0 = AH.ssnEnv(S0), PM = new Map(R.map(r => [r.id, r]));
    const thangL25 = env0.ltTongThang(R.filter(r => r.dot === 'L25'), PM);
    const w = await Archive.write(arDir, 'lo-L25.sqlite', H.stateOf(l25, [], { luuTruInfo: [{ lo: 'L25' }] }));
    assert.equal(w.check.phieu, l25.length);
    // dữ liệu đang dùng chỉ còn L26 + mục lưu trữ L25
    const S1 = mkS(l26, { luuTru: [{ lo: 'L25', file: 'lo-L25.sqlite', thang: thangL25 }] }), env1 = AH.ssnEnv(S1);
    const d0 = env0.ssNam(), d1 = env1.ssNam();
    assert.deepEqual(d1.chon, d0.chon); assert.deepEqual(d1.tongO.map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(9)]))), d0.tongO.map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(9)]))), 'tổng năm giữ nguyên sau khi lưu trữ lô năm cũ');
    // tồn toàn kho sau chuyển năm vẫn là số baseline (L26 gánh tồn đầu 120/54)
    const t1 = E.resolve(S1.phieu, S1.tieuHao, {}).list; let mt = 0, bd = 0; for (const k of ['K1', 'K2']) { const t = E.tonKho(t1, FX.tieuHao, k, '2099-01-01'); mt += t.mt; bd += t.bd; }
    near(mt, EX.tonCuoiToanKho.mt, 1e-9); near(bd, EX.tonCuoiToanKho.bdmt, 1e-9);
    // lịch sử: đọc lại tệp lưu trữ giống từng trường như phiếu gốc
    const doc = await Archive.read(arDir, 'lo-L25.sqlite'); assert.equal(doc.phieu.length, l25.length);
    for (const p of l25) { const q = doc.phieu.find(x => x.id === p.id); assert.ok(q, 'có phiếu ' + p.id); for (const k of Object.keys(p)) assert.deepEqual(q[k], p[k], `${p.id}.${k}`); }
    // gộp theo năm: tệp năm có đủ phiếu lô, tệp nguồn được chuyển vào da_gop (không mất)
    await Archive.write(arDir, 'lo-L24.sqlite', H.stateOf([{ id: 'z1', loai: 'TT', ngay: '2025-03-01', ky: '32025', dot: 'L24', hinhThuc: 'NK', kho: 'K1', mt: 10, doKho: 0.5, bdmt: 5, trangThai: 'THUC_TE', deleted: false }], [], { luuTruInfo: [{ lo: 'L24' }] }));
    const g = await Archive.merge(arDir, ['lo-L24.sqlite', 'lo-L25.sqlite'], 'nam-2025.sqlite');
    assert.equal(g.check.phieu, l25.length + 1); const gn = await Archive.read(arDir, 'nam-2025.sqlite'); assert.deepEqual(gn.phieu.map(p => p.id).sort(), [...l25.map(p => p.id), 'z1'].sort());
    assert.ok(fs.existsSync(path.join(arDir, 'da_gop', 'lo-L25.sqlite')), 'tệp nguồn giữ lại trong da_gop');
    // khôi phục lô về dữ liệu đang dùng: bỏ lô khỏi tệp năm, phần còn lại nguyên vẹn
    await Archive.removeLo(arDir, 'nam-2025.sqlite', 'L25'); const sau = await Archive.read(arDir, 'nam-2025.sqlite'); assert.deepEqual(sau.phieu.map(p => p.id), ['z1']);
  } finally { H.rmDir(dir); }
});
