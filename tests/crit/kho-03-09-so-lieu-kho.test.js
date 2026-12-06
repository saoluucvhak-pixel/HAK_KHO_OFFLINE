'use strict';
// KHO-03..09: nhập, xuất, tồn đầu/cuối kỳ, MT, BDMT, độ ẩm. Fixture tổng hợp tests/fixtures/kho-synth/kho_tonghop.json:
// mọi số "expected" do con người tính tay từ danh sách phiếu (không sinh từ engine). Công thức giữ nguyên, chỉ chứng minh.
const assert = require('node:assert/strict');
const path = require('node:path');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const { Store, Archive } = require('../../src/db');
const E = require('../../renderer-src/engine');

const near = (a, b, eps = 1e-6, m) => H.near(assert, a, b, eps, m);
const act = list => list.filter(E.isActive);
const sumBy = (list, th, f) => { const thm = E.thMap(th); return list.reduce((s, p) => s + (E.calc(p, thm)[f] || 0), 0); };

// Lưu fixture vào SQLite thật, đóng, mở lại trong Store mới (bằng chứng đọc từ đĩa, không phải bộ nhớ)
async function viaStore(fx) {
  const dir = H.tmpDir('kho03-'); const st = new Store(dir); await st.open('3.8.0');
  st.save(H.stateOf(fx.phieu, fx.tieuHao)); st.db.close();
  const st2 = new Store(dir); await st2.open('3.8.0'); const s = st2.load(); st2.db.close();
  return { dir, s };
}

crit('KHO-03', 'Nhập kho: số phiếu và tổng MT/BDMT khớp fixture sau khi lưu SQLite và mở lại; phiếu xóa/kế hoạch không tính', async () => {
  const fx = H.loadFixture(), ex = fx.expected, { dir, s } = await viaStore(fx);
  try {
    assert.equal(s.phieu.length, fx.phieu.length, 'không mất/thừa phiếu sau khi lưu');
    const R = E.resolve(s.phieu, s.tieuHao, {}).list, A = act(R);
    assert.equal(A.length, ex.soPhieuHieuLuc);
    const nk = A.filter(p => p.loai === 'TT' && p.hinhThuc === 'NK');
    assert.equal(nk.length, ex.nhapNghiepVu.soPhieu);
    near(sumBy(nk, s.tieuHao, 'nMT'), ex.nhapNghiepVu.mt); near(sumBy(nk, s.tieuHao, 'nBD'), ex.nhapNghiepVu.bdmt);
    const tt = A.filter(p => p.loai === 'TT');
    assert.equal(tt.length, ex.nhapTatCaTT.soPhieu); near(sumBy(tt, s.tieuHao, 'nMT'), ex.nhapTatCaTT.mt); near(sumBy(tt, s.tieuHao, 'nBD'), ex.nhapTatCaTT.bdmt);
    const sx = A.filter(p => p.loai === 'SX');
    assert.equal(sx.length, ex.nhapSX.soPhieu); near(sumBy(sx, s.tieuHao, 'sMT'), ex.nhapSX.mt); near(sumBy(sx, s.tieuHao, 'sBD'), ex.nhapSX.bdmt);
    // tổng hợp theo engine (thNxt) khớp con số tính tay
    const t = E.sumRows(E.thNxt(R, s.tieuHao));
    near(t.nMT, ex.nhapTatCaTT.mt); near(t.nBD, ex.nhapTatCaTT.bdmt); near(t.sMT, ex.nhapSX.mt); near(t.sBD, ex.nhapSX.bdmt);
    // phiếu xóa (999 MT) và kế hoạch (777 MT) không lọt vào nhập
    assert.ok(!A.some(p => p.id === 'x_huy' || p.id === 'x_kh'));
  } finally { H.rmDir(dir); }
});

crit('KHO-04', 'Xuất kho: số phiếu và tổng MT/BDMT khớp fixture sau khi lưu SQLite và mở lại; kế hoạch/đã xóa không tính', async () => {
  const fx = H.loadFixture(), ex = fx.expected, { dir, s } = await viaStore(fx);
  try {
    const R = E.resolve(s.phieu, s.tieuHao, {}).list, A = act(R);
    const xb = A.filter(p => p.loai === 'XK' && p.hinhThuc === 'XB');
    assert.equal(xb.length, ex.xuatNghiepVu.soPhieu);
    near(sumBy(xb, s.tieuHao, 'xMT'), ex.xuatNghiepVu.mt); near(sumBy(xb, s.tieuHao, 'xBD'), ex.xuatNghiepVu.bdmt);
    const xk = A.filter(p => p.loai === 'XK');
    assert.equal(xk.length, ex.xuatTatCaXK.soPhieu); near(sumBy(xk, s.tieuHao, 'xMT'), ex.xuatTatCaXK.mt); near(sumBy(xk, s.tieuHao, 'xBD'), ex.xuatTatCaXK.bdmt);
    const t = E.sumRows(E.thNxt(R, s.tieuHao));
    near(t.xMT, ex.xuatTatCaXK.mt); near(t.xBD, ex.xuatTatCaXK.bdmt);
    // xuất theo kho
    near(sumBy(xk.filter(p => p.kho === 'K1'), s.tieuHao, 'xMT'), 350); near(sumBy(xk.filter(p => p.kho === 'K2'), s.tieuHao, 'xMT'), 20);
    assert.ok(!A.some(p => p.id === 'x_kh'), 'phiếu kế hoạch 777 MT không tính vào xuất');
  } finally { H.rmDir(dir); }
});

crit('KHO-05', 'Tồn đầu kỳ: tồn đầu lô L26 = tồn cuối L25 (TON_DAU/CHUYEN_LO), bảo toàn qua SQLite và qua lưu trữ lô L25', async () => {
  const fx = H.loadFixture(), ex = fx.expected, { dir, s } = await viaStore(fx);
  try {
    const R = E.resolve(s.phieu, s.tieuHao, {}).list;
    // tồn cuối lô L25 (chỉ phiếu lô 25)
    const l25 = E.tonKho(R.filter(p => p.dot === 'L25'), s.tieuHao, 'K1', '2025-12-31');
    near(l25.mt, 0); near(l25.bd, 0);
    // tồn đầu lô L26 = phiếu TON_DAU của lô L26 = số chuyển từ L25 trước khi chuyển lô
    const td = R.find(p => p.hinhThuc === 'TON_DAU' && p.dot === 'L26'), cl = R.find(p => p.hinhThuc === 'CHUYEN_LO' && p.dot === 'L25');
    near(td.mt, ex.tonDauLoL26.mt); near(td.bdmt, ex.tonDauLoL26.bdmt);
    near(td.mt, cl.mt, 0); near(td.bdmt, cl.bdmt, 0);
    const truocChuyen = E.tonKho(R.filter(p => p.dot === 'L25' && p.hinhThuc !== 'CHUYEN_LO'), s.tieuHao, 'K1', '2025-12-31');
    near(truocChuyen.mt, ex.tonDauLoL26.mt); near(truocChuyen.bd, ex.tonDauLoL26.bdmt);
    // tồn đầu năm 2026 theo kho (sau phiếu TON_DAU ngày 01/01/2026); cuối 2025 hàng đã chuyển sang lô mới nên còn 0
    near(E.tonKho(R, s.tieuHao, 'K1', '2025-12-31').mt, 0);
    const k1 = E.tonKho(R, s.tieuHao, 'K1', '2026-01-01'), k2 = E.tonKho(R, s.tieuHao, 'K2', '2026-01-01');
    near(k1.mt, 120); near(k1.bd, 54); near(k2.mt, 0); near(k2.bd, 0);
    // lưu trữ lô L25 rồi gỡ khỏi dữ liệu đang dùng: tồn đầu lô L26 và tồn cuối không đổi
    const l25ph = s.phieu.filter(p => p.dot === 'L25'), con = s.phieu.filter(p => p.dot !== 'L25');
    await Archive.write(path.join(dir, 'LuuTru'), 'LuuTru_SYN_lo_L25.sqlite', H.stateOf(l25ph));
    const doc = await Archive.read(path.join(dir, 'LuuTru'), 'LuuTru_SYN_lo_L25.sqlite');
    assert.equal(doc.phieu.length, l25ph.length);
    const R2 = E.resolve(con, s.tieuHao, {}).list;
    // dữ liệu đang dùng không còn L25: số dư đầu năm 2026 do phiếu TON_DAU (ngày 01/01/2026) mang lại
    near(E.tonKho(R2, s.tieuHao, 'K1', '2026-01-01').mt, 120); near(E.tonKho(R2, s.tieuHao, 'K1', '2026-01-01').bd, 54);
    near(E.tonKho(R2, s.tieuHao, 'K1', '2099-01-01').mt, ex.tonCuoiTheoKho.K1.mt);
    near(E.tonKho(R2, s.tieuHao, 'K1', '2099-01-01').bd, ex.tonCuoiTheoKho.K1.bdmt);
  } finally { H.rmDir(dir); }
});

crit('KHO-06', 'Tồn cuối kỳ = tồn đầu kỳ + nhập − xuất, theo kho, theo lô và theo từng kỳ; khớp số tính tay trong fixture', async () => {
  const fx = H.loadFixture(), ex = fx.expected, { dir, s } = await viaStore(fx);
  try {
    const R = E.resolve(s.phieu, s.tieuHao, {}).list, A = act(R), thm = E.thMap(s.tieuHao);
    // phương trình độc lập: cộng thẳng các số trong fixture (không qua engine tồn kho)
    const dMT = p => (p.loai === 'TT' ? p.mt : p.loai === 'XK' ? -p.mt : p.klGo * (1 - 0.10));
    const dBD = p => (p.loai === 'TT' ? p.bdmt : p.loai === 'XK' ? -p.bdmt : p.klGo * (1 - 0.10) * p.doKho);
    const ky = [['2025-12-31', null], ['2026-02-28', '2025-12-31'], ['2026-03-31', '2026-02-28']];
    for (const kho of ['K1', 'K2']) {
      for (const [den, tu] of ky) {
        const dau = tu ? E.tonKho(R, s.tieuHao, kho, tu) : { mt: 0, bd: 0 };
        const trongKy = A.filter(p => p.kho === kho && p.ngay <= den && (!tu || p.ngay > tu));
        const cuoi = E.tonKho(R, s.tieuHao, kho, den);
        near(cuoi.mt, dau.mt + trongKy.reduce((a, p) => a + dMT(p), 0), 1e-9, `${kho} MT ${den}`);
        near(cuoi.bd, dau.bd + trongKy.reduce((a, p) => a + dBD(p), 0), 1e-9, `${kho} BD ${den}`);
      }
    }
    // khớp con số tính tay
    near(E.tonKho(R, s.tieuHao, 'K1', '2026-02-28').mt, ex.theoKy['tonCuoi_2026-02-28_K1'].mt); near(E.tonKho(R, s.tieuHao, 'K1', '2026-02-28').bd, ex.theoKy['tonCuoi_2026-02-28_K1'].bdmt);
    near(E.tonKho(R, s.tieuHao, 'K1', '2026-03-31').mt, ex.theoKy['tonCuoi_2026-03-31_K1'].mt); near(E.tonKho(R, s.tieuHao, 'K1', '2026-03-31').bd, ex.theoKy['tonCuoi_2026-03-31_K1'].bdmt);
    for (const k of ['K1', 'K2']) { const t = E.tonKho(R, s.tieuHao, k, '2099-12-31'); near(t.mt, ex.tonCuoiTheoKho[k].mt); near(t.bd, ex.tonCuoiTheoKho[k].bdmt); }
    // theo lô (bckk = nhóm Đợt → Kho) và tổng toàn kho
    const bk = E.bckk(R, s.tieuHao);
    for (const g of bk.groups) { near(g.total.clMT, ex.tonCuoiTheoLo[g.key].mt); near(g.total.clBD, ex.tonCuoiTheoLo[g.key].bdmt); }
    near(bk.grand.clMT, ex.tonCuoiToanKho.mt); near(bk.grand.clBD, ex.tonCuoiToanKho.bdmt);
    // sổ lũy kế (runningBalance) cho cùng đáp số
    const rb = E.runningBalance(R, s.tieuHao);
    for (const r of rb) { near(r.mt, ex.tonCuoiTheoKho[r.kho].mt); near(r.bd, ex.tonCuoiTheoKho[r.kho].bdmt); }
    // đối soát lô với sổ: không lệch
    for (const d of E.doiSoatLo(E.resolve(s.phieu, s.tieuHao, {}), s.tieuHao)) { near(d.lechMT, 0, 1e-6); near(d.lechBD, 0, 1e-6); }
    void thm;
  } finally { H.rmDir(dir); }
});

crit('KHO-07', 'MT: bảo toàn độ chính xác (SQLite, cộng dồn) và quy đổi kg↔tấn không lệch', async () => {
  // độ chính xác 6 số thập phân qua SQLite
  const dir = H.tmpDir('kho07-');
  try {
    const mts = [12345.678901, 0.000001, 987654.321987, 0.1, 0.2];
    const ph = mts.map((mt, i) => ({ id: 'm' + i, loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K', mt, doKho: 0.5, bdmt: mt / 2, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }));
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf(ph)); st.db.close();
    const st2 = new Store(dir); await st2.open('3.8.0'); const s = st2.load(); st2.db.close();
    assert.deepEqual(s.phieu.map(p => p.mt).sort(), mts.slice().sort(), 'MT giữ nguyên từng bit sau khi lưu/mở lại');
    // 1000 phiếu 0,1 MT: tổng làm tròn 6 số đúng 100 (không trôi do số thực nhị phân)
    const nhieu = Array.from({ length: 1000 }, (_, i) => ({ id: 'n' + i, loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K', mt: 0.1, doKho: 0.5, bdmt: 0.05, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }));
    assert.equal(E.r6(E.sumRows(E.thNxt(nhieu, [])).nMT), 100);
    assert.equal(E.r6(E.sumRows(E.thNxt(nhieu, [])).nBD), 50);
    // quy đổi kg → tấn
    assert.equal(E.toNum('25.400', true), 25400); assert.equal(E.toNum('25,400', true), 25400);
    assert.equal(E.dcamTan(25400), 25.4); assert.equal(E.dcamKg(25.4), 25400);
    assert.equal(E.dcamKg(E.dcamTan(1234567)), 1234567); assert.equal(E.dcamTan(E.dcamKg(0.000001)), 0.000001);
    // phiếu cân: tổng kg ÷ 1000 → MT (ghi sổ), lẻ kg không mất
    const st3 = { phieu: [], canXe: [] }, rows = [25400, 30200, 18401].map((kl, i) => ({ soPhieu: 'S' + i, ngay1: '2026-10-05', kl, kieuCan: 'Nhập', nhom: 'Nhập' }));
    E.applyCanImport(st3, rows, { 'Nhập': { loai: 'TT', hinhThuc: 'NK', kho: 'K', dot: 'L1' } }, { tram: 'T', dateBasis: '1', at: 'x' });
    assert.equal(st3.phieu.length, 1); assert.equal(st3.phieu[0].mt, 74.001);
    // tệp Excel có cột "tấn" / cột "kg" → cùng một số kg
    const X = H.getXlsx(), mk = (hdr, v) => H.buildWorkbook(X, { Sheet1: [['Số phiếu', 'Biển số', 'Ngày cân', hdr], ['P1', '43C-1', 'd:2026-11-23', v]] });
    const tpl = f => ({ name: 't', headerRow: 1, fallbackUnit: f, mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'KL' } });
    const hdr = 'KL';
    assert.equal(E.parseCanWithTemplate(mk(hdr, 25400), X, tpl('kg')).rows[0].kl, 25400);
    assert.equal(E.parseCanWithTemplate(mk(hdr, 25.4), X, tpl('tấn')).rows[0].kl, 25400);
  } finally { H.rmDir(dir); }
});

crit('KHO-08', 'BDMT: bảo toàn công thức MT × độ khô, tiêu hao SX, BDMT chứng thư = KL khô; cờ lệch khi BDMT ≠ MT × độ khô', async () => {
  const fx = H.loadFixture(), { dir, s } = await viaStore(fx);
  try {
    const R = E.resolve(s.phieu, s.tieuHao, {}).list, thm = E.thMap(s.tieuHao);
    // phiếu không nhập tay: BDMT = MT × độ khô
    const auto = H.clone(fx.phieu.find(p => p.id === 'b1')); auto.bdmtTay = false; auto.bdmt = undefined; auto.mt = 123.456; auto.doKho = 0.4773;
    near(E.calc(auto, thm).nBD, 123.456 * 0.4773, 1e-9); near(E.effBdmt(auto), 123.456 * 0.4773, 1e-9);
    // phiếu nhập tay: giữ BDMT đã ghi
    const tay = Object.assign({}, auto, { bdmtTay: true, bdmt: 59 }); near(E.calc(tay, thm).nBD, 59);
    // SX: MT = klGo × (1 − tiêu hao); BDMT = MT × độ khô → 100 × 0,9 × 0,5 = 45
    const sx = R.find(p => p.id === 'b4'); const c = E.calc(sx, thm); near(c.tieuHao, 0.10); near(c.sMT, 90); near(c.sBD, 45);
    // BDMT đã lưu qua SQLite không đổi
    for (const p of fx.phieu) { const q = s.phieu.find(x => x.id === p.id); if (p.bdmt != null) near(q.bdmt, p.bdmt, 0, p.id); }
    // chứng thư: BDMT = MT ướt × độ khô = KL khô của chứng thư
    const ct = fx.chungThu, r = E.parseChungThu(ct.lines.join('\n'));
    near(r.mtUot * r.doKho, ct.expected.klKho, 1e-6); near(r.klKho, ct.expected.klKho);
    // xuất bán: BDMT chứng thư 150 × 0,47 = 70,5; BDMT kho theo độ khô bình quân 0,45 = 67,5; chênh 3,0
    const xb = fx.xuatBan, o = E.xuatBan(E.resolve(xb.phieu.map(p => Object.assign({ trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' }, p)), [], { snapHinhThuc: ['XB'] }), ma => (ma === 'XB' ? 'XUAT_BAN' : 'MUON'))[0];
    near(o.bdCT, xb.expected.bdCT); near(o.bdKho, xb.expected.bdKho); near(o.chenh, xb.expected.chenh);
    // cờ BDMT_LECH khi BDMT ghi ≠ MT × độ khô (đủ ngưỡng)
    const sai = [Object.assign({}, fx.phieu.find(p => p.id === 'b1'), { bdmtTay: false, bdmt: 49, mt: 100, doKho: 0.5 })];
    assert.ok(E.validate(sai, [], {}, '2026-12-01').some(i => i.rule === 'BDMT_LECH'));
    const dung = [Object.assign({}, fx.phieu.find(p => p.id === 'b1'), { bdmtTay: false, bdmt: 50, mt: 100, doKho: 0.5 })];
    assert.ok(!E.validate(dung, [], {}, '2026-12-01').some(i => i.rule === 'BDMT_LECH'));
  } finally { H.rmDir(dir); }
});

crit('KHO-09', 'Độ ẩm: độ khô = 1 − độ ẩm% trên chứng thư, giữ dữ liệu nguồn qua SQLite; thiếu/sai độ ẩm hoặc độ khô được phát hiện', async () => {
  const fx = H.loadFixture(), ct = fx.chungThu, x = ct.expected;
  const r = E.parseChungThu(ct.lines.join('\n'));
  near(r.doAm, x.doAm, 1e-9); near(r.doKhoAm, 1 - x.doAm / 100, 1e-9); near(r.doKho, x.doKho, 1e-9); assert.equal(r.lechLon, false); assert.equal(r.ok, true);
  // dữ liệu nguồn (khối lượng ướt/khô, độ ẩm) lưu cùng phiếu và đọc lại nguyên vẹn từ SQLite
  const dir = H.tmpDir('kho09-');
  try {
    const p = { id: 'xb1', loai: 'XK', ngay: '2026-10-12', ky: '102026', dot: 'L1', hinhThuc: 'XB', kho: 'K1', mt: r.mtUot, doKho: r.doKho, doKhoTheo: 'TAY', dkThucTe: r.doKho, bdmt: r.klKho, bdmtTay: true, trangThai: 'THUC_TE', deleted: false,
      ct: { soCT: r.soCT, mtUot: r.mtUot, klKho: r.klKho, doAm: r.doAm, doKho: r.doKho } };
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf([p])); st.db.close();
    const st2 = new Store(dir); await st2.open('3.8.0'); const q = st2.load().phieu[0]; st2.db.close();
    assert.deepEqual(q.ct, p.ct); near(q.doKho, 0.525, 0); near(q.bdmt, 4200, 0);
  } finally { H.rmDir(dir); }
  // thiếu độ ẩm và KL → không bịa độ khô
  const z = E.parseChungThu('Chứng thư không có số liệu'); assert.equal(z.ok, false); assert.equal(z.doKho, null); assert.equal(z.doAm, null);
  // độ ẩm vô lý (≥ 100%) không dùng được để suy ra độ khô
  assert.equal(E.parseChungThu('Độ ẩm: 120,5 %').doKho, null);
  // OCR đọc sai một chữ số khối lượng: hai cách tính lệch nhau → báo lệch lớn, dùng độ ẩm
  const sai = E.parseChungThu('Khối lượng 18.000,00 TẤN TƯƠI / 4.200,00 TẤN KHÔ\nĐỘ ẨM: 47,5000%'); assert.equal(sai.lechLon, true); near(sai.doKho, 0.525, 1e-9);
  // dữ liệu độ khô thiếu/sai trên phiếu bị validate bắt
  const base = { loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', trangThai: 'THUC_TE', deleted: false };
  const thieu = E.validate([Object.assign({ id: 'a', mt: 10 }, base)], [], {}, '2026-12-01'); assert.ok(thieu.some(i => i.rule === 'CHUA_DO_KHO'));
  const ngoai = E.validate([Object.assign({ id: 'b', mt: 10, doKho: 0.9, bdmt: 9, bdmtTay: true }, base)], [], {}, '2026-12-01'); assert.ok(ngoai.some(i => i.rule === 'DO_KHO'));
  const thieuDk = E.validate([Object.assign({ id: 'c', mt: 10, bdmt: 4.7 }, base)], [], {}, '2026-12-01'); assert.ok(thieuDk.some(i => i.rule === 'THIEU_DK'));
});
