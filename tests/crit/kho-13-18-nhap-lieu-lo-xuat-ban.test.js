'use strict';
// KHO-13 nhập liệu thủ công; KHO-14 nhập Excel; KHO-15 chống trùng; KHO-16 lô hàng; KHO-17 báo cáo theo lô; KHO-18 xuất bán.
// Dùng fixture tổng hợp tests/fixtures/kho-synth/*; hàm giao diện thật (lapPhieu, reportModel) chạy trong môi trường giả lập.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const AH = require('../fixtures/kho-synth/app-harness');
const { Store, Archive } = require('../../src/db');
const E = require('../../renderer-src/engine');

const near = (a, b, eps = 1e-6, m) => H.near(assert, a, b, eps, m);
const FX = H.loadFixture();
const nhomXB = ma => (ma === 'XB' ? 'XUAT_BAN' : 'MUON');
const mkS = () => ({ phieu: [], tieuHao: [], cfg: {}, danhMuc: { hinhThuc: [{ ma: 'NK', ten: 'Nhập khác', nhom: 'DIEU_CHINH', active: true }, { ma: 'XK', ten: 'Xuất khác', nhom: 'DIEU_CHINH', active: true }], lo: [{ ma: 'L1', trangThai: 'MO' }], kho: [{ ma: 'K1' }], doiTac: [] } });
const nhap = (cap, v) => { const d = cap.dlg; for (const [k, x] of Object.entries(v)) d.el('lp_' + k).value = x; return cap.buttons[cap.buttons.length - 1].fn(d); };
const mo = (env, kieu) => { env.api.lapPhieu(kieu); return env.cap; };

crit('KHO-13', 'Nhập liệu thủ công (form lập phiếu thật): từ chối thiếu trường bắt buộc/độ khô ngoài 0–1/lô đóng/khóa sổ; nhập đúng thì ghi đúng số và tổng khớp', () => {
  const S = mkS(), env = AH.lapPhieuEnv(S, { loDong: l => l === 'LDONG', daKhoa: ng => ng < '2026-09-01' });
  const base = { ngay: '2026-10-01', kho: 'K1', ht: 'NK', dot: 'L1' };
  let cap = mo(env, 'NHAP_DC');
  // thiếu sản lượng và độ khô
  assert.equal(nhap(cap, base), false); assert.match(cap.err(), /Sản lượng phải lớn hơn 0/); assert.match(cap.err(), /Chưa nhập độ khô ghi sổ/); assert.equal(S.phieu.length, 0);
  // thiếu ngày / kho
  cap = mo(env, 'NHAP_DC'); nhap(cap, { ngay: '', kho: '', ht: 'NK', dot: 'L1', mt: '10', dk: '0,5' });
  assert.match(cap.err(), /Chưa chọn ngày/); assert.match(cap.err(), /Chưa chọn kho/); assert.equal(S.phieu.length, 0);
  // độ khô ngoài (0,1), MT âm/0
  cap = mo(env, 'NHAP_DC'); nhap(cap, Object.assign({}, base, { mt: '10', dk: '1,5' })); assert.match(cap.err(), /phải trong khoảng 0–1/);
  cap = mo(env, 'NHAP_DC'); nhap(cap, Object.assign({}, base, { mt: '-5', dk: '0,5' })); assert.match(cap.err(), /Sản lượng phải lớn hơn 0/);
  cap = mo(env, 'NHAP_DC'); nhap(cap, Object.assign({}, base, { mt: '0', dk: '0,5' })); assert.match(cap.err(), /Sản lượng phải lớn hơn 0/);
  // lô đã đóng, kỳ đã khóa sổ
  cap = mo(env, 'NHAP_DC'); nhap(cap, Object.assign({}, base, { dot: 'LDONG', mt: '10', dk: '0,5' })); assert.match(cap.err(), /Lô LDONG đã đóng/);
  cap = mo(env, 'NHAP_DC'); nhap(cap, Object.assign({}, base, { ngay: '2026-08-15', mt: '10', dk: '0,5' })); assert.match(cap.err(), /Đã khóa sổ/);
  assert.equal(S.phieu.length, 0, 'không phiếu nào được ghi khi còn lỗi'); assert.equal(cap.saves, 0);
  // nhập đúng: ba phiếu, số kiểu Việt Nam (dấu phẩy thập phân, dấu chấm hàng nghìn)
  const gia = [['1.234,5', '0,4773', 1234.5 * 0.4773, '2026-10-01'], ['100', '0,5', 50, '2026-10-02'], ['0,25', '0,6', 0.15, '2026-10-03']];
  for (const [mt, dk, , ngay] of gia) { cap = mo(env, 'NHAP_DC'); nhap(cap, { ngay, kho: 'K1', ht: 'NK', dot: 'L1', mt, dk }); }
  assert.equal(S.phieu.length, 3);
  S.phieu.forEach((p, i) => { assert.equal(p.loai, 'TT'); assert.equal(p.kho, 'K1'); assert.equal(p.dot, 'L1'); assert.equal(p.hinhThuc, 'NK'); assert.equal(p.ngay, gia[i][3]); near(p.mt, E.toNum(gia[i][0])); near(p.doKho, E.toNum(gia[i][1])); near(p.bdmt, gia[i][2], 1e-9); assert.equal(p.ky, E.kyOf(p.ngay)); });
  const t = E.sumRows(E.thNxt(S.phieu, [])); near(t.nMT, 1234.5 + 100 + 0.25, 1e-9); near(t.nBD, gia.reduce((a, g) => a + g[2], 0), 1e-9); assert.equal(cap.saves, 3);
  // phiếu xuất khác: kho/ngày/MT bắt buộc, ghi XK
  cap = mo(env, 'XUAT_DC'); nhap(cap, { ngay: '2026-10-04', kho: 'K1', ht: 'XK', dot: 'L1', mt: '' }); assert.match(cap.err(), /Sản lượng phải lớn hơn 0/);
  cap = mo(env, 'XUAT_DC'); nhap(cap, { ngay: '2026-10-04', kho: 'K1', ht: 'XK', dot: 'L1', mt: '30', dkx: '0,5' });
  const x = S.phieu.find(p => p.loai === 'XK'); assert.ok(x); near(x.mt, 30); near(x.bdmt, 15);
  near(E.sumRows(E.thNxt(S.phieu, [])).clMT, 1234.5 + 100 + 0.25 - 30, 1e-9);
});

crit('KHO-14', 'Nhập Excel: tệp .xlsx tổng hợp đúng cấu trúc sổ kho → đúng cột, ngày (serial lẫn chuỗi), khối lượng; bỏ dòng Total, cảnh báo dòng thiếu ngày; phiếu cân đọc đúng kg/ngày/mã giữ số 0', () => {
  const X = H.getXlsx(), dir = H.tmpDir('kho14-');
  try {
    const wb0 = H.buildWorkbook(X, FX.workbook.sheets), { wb } = H.writeAndReadXlsx(X, wb0, dir, 'kho_tong_hop.xlsx');   // đọc lại từ tệp thật
    const r = E.parseWorkbook(wb, X, 'kho_tong_hop.xlsx'), ex = FX.workbook.expected;
    assert.equal(r.report.sheets.TT.rows, ex.phieuTT); assert.equal(r.report.sheets.XK.rows, ex.phieuXK); assert.equal(r.report.sheets.SX.rows, ex.phieuSX); assert.equal(r.report.sheets.TH.rows, ex.tieuHao);
    assert.equal(r.report.warnings.length, ex.canhBaoThieuNgay); assert.match(r.report.warnings[0], /không có ngày/); assert.equal(r.report.sheets.TT.skipped, 1);
    assert.equal(r.phieu.length, 9);
    // từng phiếu khớp phiếu fixture gốc (cùng ngày, kho, lô, hình thức, MT, độ khô, BDMT)
    for (const g of FX.phieu.filter(p => !p.deleted && p.trangThai === 'THUC_TE')) {
      const q = r.phieu.find(p => p.loai === g.loai && p.ngay === g.ngay && p.kho === g.kho && p.hinhThuc === g.hinhThuc && p.dot === g.dot);
      assert.ok(q, 'thiếu phiếu ' + g.id + ' sau khi nhập'); assert.equal(q.ky, g.ky, 'kỳ ' + g.id);
      if (g.loai === 'SX') near(q.klGo, g.klGo); else { near(q.mt, g.mt); near(q.bdmt, g.bdmt, 1e-9); }
      near(q.doKho, g.doKho);
    }
    assert.deepEqual(r.tieuHao, [{ thang: '32026', dot: 'L26', tyLe: 0.1 }]);
    // ngày kiểu serial và kiểu chuỗi dd/mm/yyyy cho cùng kết quả ISO
    assert.ok(r.phieu.some(p => p.ngay === '2026-01-01') && r.phieu.some(p => p.ngay === '2025-11-10'));
    // tổng sau nhập khớp số tính tay
    const t = E.sumRows(E.thNxt(E.resolve(r.phieu, r.tieuHao, {}).list, r.tieuHao));
    near(t.clMT, ex.tonCuoi.mt); near(t.clBD, ex.tonCuoi.bdmt, 1e-9);
    // ---- phiếu cân ----
    const pc = FX.phieuCan, tpl = { name: 'Mẫu tổng hợp', headerRow: 1, fallbackUnit: 'kg', mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'Khối lượng hàng (kg)' } };
    const wbc = H.writeAndReadXlsx(X, H.buildWorkbook(X, { Sheet1: [pc.header, ...pc.rows] }), dir, 'phieu_can.xlsx').wb;
    const c = E.parseCanWithTemplate(wbc, X, tpl, 'phieu_can.xlsx');
    assert.equal(c.ok, true); assert.equal(c.rows.length, pc.expected.soXe); assert.equal(c.totalKg, pc.expected.tongKg);
    assert.equal(c.rows[0].soPhieu, pc.expected.soPhieuDauTien, 'giữ số 0 đầu'); assert.deepEqual(c.rows.map(x => x.ngay), ['2026-11-20', '2026-11-20', '2026-11-21']);
    const st = { phieu: [], canXe: [] };
    E.applyCanImport(st, c.rows.map(x => Object.assign({}, x, { nhom: 'Nhập' })), { 'Nhập': { loai: 'TT', hinhThuc: 'NK', kho: 'K1', dot: 'L26' } }, { tram: 'T1', dateBasis: '1', at: 'x' });
    near(st.phieu.reduce((a, p) => a + p.mt, 0), pc.expected.tongMT); assert.equal(st.canXe.length, 3);
    // tệp không đúng cấu trúc: không tạo phiếu, có cảnh báo
    const sai = E.parseWorkbook(H.buildWorkbook(X, { Khac: [['a', 'b'], [1, 2]] }), X, 'sai.xlsx'); assert.equal(sai.phieu.length, 0); assert.ok(sai.report.warnings.length >= 3);
  } finally { H.rmDir(dir); }
});

crit('KHO-15', 'Chống trùng: phiếu lập tay nghi trùng bị cảnh báo (chỉ lưu khi xác nhận lần hai); nhập lại phiếu cân / đổi số phiếu không nhân đôi; nhập lại sổ kho thay thế không cộng dồn', () => {
  // (1) phiếu lập tay: lần Lưu đầu bị chặn bằng cảnh báo trùng, bấm Lưu lần nữa mới ghi
  const S = mkS(), env = AH.lapPhieuEnv(S), v = { ngay: '2026-10-01', kho: 'K1', ht: 'NK', dot: 'L1', mt: '100', dk: '0,5' };
  nhap(mo(env, 'NHAP_DC'), v); assert.equal(S.phieu.length, 1);
  const cap = mo(env, 'NHAP_DC'); assert.equal(nhap(cap, v), false); assert.match(cap.err(), /Có thể trùng phiếu đã lập/); assert.equal(S.phieu.length, 1, 'chưa ghi khi chưa xác nhận');
  nhap(cap, v); assert.equal(S.phieu.length, 2, 'xác nhận lần hai theo policy: được ghi');
  // phiếu khác (khối lượng khác) không bị cảnh báo
  const c2 = mo(env, 'NHAP_DC'); nhap(c2, Object.assign({}, v, { mt: '101' })); assert.equal(S.phieu.length, 3);
  // (2) phiếu cân: nhập lại cùng tệp không tạo lượt cân/phiếu mới
  const rows = FX.phieuCan.rows.map(r => ({ soPhieu: r[0], bienSo: r[1], ngay1: H.cell(r[2]) === r[2] ? r[2] : E.toISO(H.cell(r[2])), kl: r[3], nhom: 'Nhập' }));
  const st = { phieu: [], canXe: [] }, map = { 'Nhập': { loai: 'TT', hinhThuc: 'NK', kho: 'K1', dot: 'L26' } };
  const a = E.applyCanImport(st, rows, map, { tram: 'T1', dateBasis: '1', at: 'a' }); assert.equal(a.added, 3);
  const nPhieu = st.phieu.length, tong = st.phieu.reduce((s, p) => s + p.mt, 0);
  const b = E.applyCanImport(st, rows, map, { tram: 'T1', dateBasis: '1', at: 'b' });
  assert.equal(b.added, 0); assert.equal(b.dup.length, 3); assert.equal(st.canXe.length, 3); assert.equal(st.phieu.length, nPhieu); near(st.phieu.reduce((s, p) => s + p.mt, 0), tong);
  // cùng số phiếu nhưng khối lượng khác: không tự nhân đôi, đưa vào danh sách "thay đổi" chờ người dùng quyết
  const kh = E.applyCanImport(st, [Object.assign({}, rows[0], { kl: rows[0].kl + 500 })], map, { tram: 'T1', dateBasis: '1', at: 'c' });
  assert.equal(kh.added, 0); assert.equal(kh.changed.length, 1); assert.equal(st.canXe.length, 3);
  // cân gần trùng (cùng xe, lệch ≤ 20 kg và ≤ 30 phút) được phát hiện
  const gan = E.canNearDuplicates([{ soPhieu: '9', bienSo: '43C-100.01', ngay1: '2026-11-20', gio1: '08:10', kl: 25410 }], [{ id: 'c', soPhieu: '1', bienSo: '43C-100.01', ngay1: '2026-11-20', gio1: '08:00', kl: 25400 }]);
  assert.ok(gan && gan.length >= 1, 'phát hiện cân gần trùng');
  // validate báo trùng hoàn toàn trong sổ
  const tr = [FX.phieu[4], Object.assign({}, FX.phieu[4], { id: 'b1-copy' })]; assert.ok(E.validate(tr, [], {}, '2026-12-01').some(i => i.rule === 'TRUNG'));
  // (3) nhập lại sổ kho .xlsx (thay thế dữ liệu chính): số phiếu và tổng không đổi, không cộng dồn
  const X = H.getXlsx(), wb = H.buildWorkbook(X, FX.workbook.sheets);
  const p1 = E.parseWorkbook(wb, X, 'a.xlsx'), p2 = E.parseWorkbook(wb, X, 'a.xlsx');
  const tot = p => E.sumRows(E.thNxt(p.phieu, p.tieuHao));
  assert.equal(p1.phieu.length, p2.phieu.length); assert.deepEqual(tot(p1), tot(p2));
  const handler = AH.cut("btns.push({ label: 'Dùng làm dữ liệu chính'", "if (importMode === 'snapshot')");
  assert.match(handler, /S\.phieu = parsed\.phieu/); assert.ok(!/S\.phieu\.push|S\.phieu = S\.phieu\.concat/.test(handler), 'nhập sổ kho thay thế, không nối thêm');
});

crit('KHO-16', 'Lô hàng: mã lô và liên kết chứng từ (phiếu cân ↔ phiếu, cặp xuất–nhập, file chứng thư) được bảo toàn qua SQLite, lưu trữ lô, gộp năm và gỡ lô', async () => {
  const dir = H.tmpDir('kho16-');
  try {
    // phiếu từ phiếu cân: liên kết canIds ↔ phieuIds
    const X = H.getXlsx(), pc = FX.phieuCan, tpl = { name: 'm', headerRow: 1, fallbackUnit: 'kg', mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'Khối lượng hàng (kg)' } };
    const c = E.parseCanWithTemplate(H.buildWorkbook(X, { Sheet1: [pc.header, ...pc.rows] }), X, tpl);
    const st0 = { phieu: H.clone(FX.phieu.filter(p => p.dot === 'L25')), canXe: [] };
    E.applyCanImport(st0, c.rows.map(x => Object.assign({}, x, { nhom: 'Nhập' })), { 'Nhập': { loai: 'TT', hinhThuc: 'NK', kho: 'K1', dot: 'L26' } }, { tram: 'T1', dateBasis: '1', at: 'x' });
    const phieu = st0.phieu.concat(FX.phieu.filter(p => p.dot === 'L26').map(p => Object.assign({}, p)));
    phieu.find(p => p.id === 'b3').chungThuFile = 'ChungThu/SYN-B3.pdf';
    const lienKet = ps => ps.filter(p => p.dot === 'L26').map(p => `${p.id}|${p.dot}|${p.pairId || ''}|${p.chungThuFile || ''}|${(p.canIds || []).length}`).sort();
    const goc = lienKet(phieu), canXe = st0.canXe;
    // (1) SQLite
    const s1 = new Store(dir); await s1.open('3.8.0'); s1.save(H.stateOf(phieu, FX.tieuHao, { canXe })); s1.db.close();
    const s2 = new Store(dir); await s2.open('3.8.0'); const l = s2.load(); s2.db.close();
    assert.deepEqual(lienKet(l.phieu), goc); assert.deepEqual([...new Set(l.phieu.map(p => p.dot))].sort(), ['L25', 'L26']);
    for (const t of l.canXe) for (const pid of t.phieuIds) { const p = l.phieu.find(x => x.id === pid); assert.ok(p && p.canIds.includes(t.id), 'liên kết hai chiều phiếu cân ↔ phiếu'); assert.equal(p.dot, 'L26'); }
    assert.equal(l.canXe.length, 3); assert.equal(l.phieu.find(p => p.id === 'b0').pairId, 'c0');
    // (2) lưu trữ theo lô, gộp năm, gỡ lô
    const LT = path.join(dir, 'LuuTru'), thLo = lo => ({ phieu: l.phieu.filter(p => p.dot === lo), canXe: lo === 'L26' ? l.canXe : [], snapshots: [], tieuHao: [], log: [], luuTruInfo: [{ lo, thang: {} }] });
    await Archive.write(LT, 'LuuTru_S_lo_L25.sqlite', thLo('L25')); await Archive.write(LT, 'LuuTru_S_lo_L26.sqlite', thLo('L26'));
    const a26 = await Archive.read(LT, 'LuuTru_S_lo_L26.sqlite');
    assert.deepEqual(lienKet(a26.phieu), goc); assert.equal(a26.canXe.length, 3); assert.ok(a26.phieu.every(p => p.dot === 'L26'));
    assert.deepEqual(a26.canXe.map(t => t.phieuIds).sort(), l.canXe.map(t => t.phieuIds).sort());
    const g = await Archive.merge(LT, ['LuuTru_S_lo_L25.sqlite', 'LuuTru_S_lo_L26.sqlite'], 'LuuTru_S_2026.sqlite');
    assert.equal(g.check.phieu, l.phieu.length); assert.equal(g.check.canXe, 3);
    const nam = await Archive.read(LT, 'LuuTru_S_2026.sqlite'); assert.deepEqual([...new Set(nam.phieu.map(p => p.dot))].sort(), ['L25', 'L26']); assert.deepEqual(lienKet(nam.phieu), goc);
    assert.deepEqual(nam.luuTruInfo.map(x => x.lo).sort(), ['L25', 'L26']);
    const k = await Archive.removeLo(LT, 'LuuTru_S_2026.sqlite', 'L25');
    const sau = await Archive.read(LT, 'LuuTru_S_2026.sqlite'); assert.equal(k.check.phieu, l.phieu.filter(p => p.dot === 'L26').length); assert.deepEqual(lienKet(sau.phieu), goc); assert.equal(sau.canXe.length, 3);
  } finally { H.rmDir(dir); }
});

crit('KHO-17', 'Báo cáo theo lô (báo cáo nhập–xuất–tồn lọc lô/kho, hàm báo cáo thật): tổng MT/BDMT của dòng tổng khớp chi tiết, tổng các lô = toàn kho, khớp số tính tay', () => {
  const S = { phieu: H.clone(FX.phieu), tieuHao: FX.tieuHao, cfg: {}, danhMuc: { kho: [{ ma: 'K1' }, { ma: 'K2' }] } }, B = AH.baoCaoEnv(S, ExcelJS);
  const doc = m => {   // mỗi kho: dòng "Tồn đầu", "Nhập trong kỳ", "Xuất trong kỳ", "Tồn cuối" (cells[3] = MT, cells[5] = BDMT)
    const out = {}; let kho = null;
    for (const r of m.rows) {
      if (r.kind === 'group') { kho = r.cells[1].replace('KHO ', ''); out[kho] = { chiTietN: [0, 0], chiTietX: [0, 0], phase: 0 }; continue; }
      const t = r.cells[1], o = out[kho];
      if (/^Tồn đầu/.test(t)) o.dau = [r.cells[3], r.cells[5]];
      else if (/^Nhập trong kỳ/.test(t)) { o.nhap = [r.cells[3], r.cells[5]]; o.phase = 1; }
      else if (/^Xuất trong kỳ/.test(t)) { o.xuat = [r.cells[3], r.cells[5]]; o.phase = 2; }
      else if (/^Tồn cuối/.test(t)) o.cuoi = [r.cells[3], r.cells[5]];
      else if (o.phase === 1) { o.chiTietN[0] += r.cells[3]; o.chiTietN[1] += r.cells[5]; } else if (o.phase === 2) { o.chiTietX[0] += r.cells[3]; o.chiTietX[1] += r.cells[5]; }
    }
    return out;
  };
  const tong = { mt: 0, bd: 0 };
  for (const [lo, exp] of Object.entries(FX.expected.tonCuoiTheoLo)) {
    const m = B.model({ kind: 'nxt', dot: lo }), d = doc(m); let mt = 0, bd = 0;
    assert.ok(m.sub.some(x => x.includes('Đợt vét bãi: ' + lo)));
    for (const [kho, o] of Object.entries(d)) {
      // chi tiết theo hình thức cộng lại = dòng "Nhập/Xuất trong kỳ"; Tồn cuối = đầu + nhập − xuất
      near(o.chiTietN[0], o.nhap[0], 1e-9); near(o.chiTietN[1], o.nhap[1], 1e-9); near(o.chiTietX[0], o.xuat[0], 1e-9); near(o.chiTietX[1], o.xuat[1], 1e-9);
      near(o.cuoi[0], o.dau[0] + o.nhap[0] - o.xuat[0], 1e-9); near(o.cuoi[1], o.dau[1] + o.nhap[1] - o.xuat[1], 1e-9);
      mt += o.cuoi[0]; bd += o.cuoi[1];
    }
    near(mt, exp.mt, 1e-9, 'MT lô ' + lo); near(bd, exp.bdmt, 1e-9, 'BDMT lô ' + lo); tong.mt += mt; tong.bd += bd;
  }
  near(tong.mt, FX.expected.tonCuoiToanKho.mt); near(tong.bd, FX.expected.tonCuoiToanKho.bdmt);
  // lô L26: nhập 310 MT (b0 120 + b1 100 + b2 60 + SX 90 → K1 310, K2 60), xuất K1 150, K2 20 (tính tay)
  const d26 = doc(B.model({ kind: 'nxt', dot: 'L26' })); near(d26.K1.nhap[0], 310); near(d26.K1.xuat[0], 150); near(d26.K1.cuoi[0], 160); near(d26.K2.nhap[0], 60); near(d26.K2.xuat[0], 20); near(d26.K2.cuoi[1], 19.2, 1e-9);
  // đối chiếu engine: nhóm Đợt→Kho (bckk) cho cùng số
  for (const g of E.bckk(E.resolve(S.phieu, S.tieuHao, {}).list, S.tieuHao).groups) for (const k of g.kids) { const m = doc(B.model({ kind: 'nxt', dot: g.key }))[k.key]; near(m.cuoi[0], k.clMT, 1e-9); near(m.cuoi[1], k.clBD, 1e-9); }
});

crit('KHO-18', 'Xuất bán: số liệu (MT, độ khô ghi/chứng thư, BDMT, chênh) và liên kết (chứng từ, file chứng thư, lô nhập nguồn) bảo toàn qua SQLite và khớp số tính tay', async () => {
  const xb = FX.xuatBan, ex = xb.expected, dir = H.tmpDir('kho18-');
  try {
    const dat = ps => ps.map(p => Object.assign({ trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' }, p));
    const tinh = ps => E.xuatBan(E.resolve(ps, [], { snapHinhThuc: ['XB'] }), nhomXB);
    const truoc = tinh(dat(xb.phieu)); assert.equal(truoc.length, 1); const o = truoc[0];
    assert.equal(o.tau, ex.tau); near(o.tonMT, ex.tonMT); near(o.dkTB, ex.dkTB); near(o.bdKho, ex.bdKho); near(o.bdGhi, ex.bdGhi); near(o.bdCT, ex.bdCT); near(o.chenh, ex.chenh); near(o.mt, 150); near(o.doAmCT, 53);
    assert.equal(o.ton.length, ex.soLoTon); assert.deepEqual(o.ton.map(t => t.soCT), ['N1', 'N2']); assert.equal(o.soCT, 'X1'); assert.equal(o.file, 'ChungThu/SYN-0001.pdf'); assert.equal(o.thamChieu, 'Chung thu SYN-0001'); assert.equal(o.ct.soCT, 'SYN-0001');
    assert.equal(o.canh.length, 0);
    // qua SQLite: kết quả giống hệt
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf(dat(xb.phieu))); st.db.close();
    const st2 = new Store(dir); await st2.open('3.8.0'); const l = st2.load(); st2.db.close();
    assert.deepEqual(tinh(l.phieu), truoc);
    // xuất vượt tồn và chứng thư lệch MT được cảnh báo (không im lặng)
    const vuot = dat(xb.phieu).map(p => (p.id === 'x' ? Object.assign({}, p, { mt: 230, bdmt: 230 * 0.47, ct: { soCT: 'SYN-0001', mtUot: 150, tau: 'MV SYNTH' } }) : p));
    const ov = tinh(vuot)[0]; near(ov.thieu, 30); assert.ok(ov.canh.some(c => c.m === 'XUAT_VUOT')); assert.ok(ov.canh.some(c => c.m === 'LECH_MT'));
    // thiếu file chứng thư → cảnh báo
    const tf = dat(xb.phieu).map(p => (p.id === 'x' ? Object.assign({}, p, { chungThuFile: undefined }) : p)); assert.ok(tinh(tf)[0].canh.some(c => c.m === 'THIEU_FILE'));
  } finally { H.rmDir(dir); }
});
