// tests/ton-kho-dong-lo-3-8-4.test.js
// Sửa công thức tồn kho (cân bằng MT, xuất vượt, cặp lấy độ khô xuất), thứ tự phiếu đánh giá lại (DGL), đồng bộ chênh lệch / cân đối xuất bán,
// và các chặn khi mở lại / tính lại / đóng lô. Mọi kịch bản kiểm tra thêm đối soát sổ – lô (doiSoatLo) không lệch.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const E = require('../renderer-src/engine.js');
const HakSync = require('../renderer-src/sync.js');

const ROOT = path.join(__dirname, '..');
const P = o => Object.assign({ trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' }, o);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const khongLech = (R, ten) => {
  for (const d of E.doiSoatLo(R, [])) {
    assert.ok(Math.abs(d.lechMT) < 1e-6, `${ten}: kho ${d.kho} lệch MT ${d.lechMT}`);
    assert.ok(Math.abs(d.lechBD) < 1e-6, `${ten}: kho ${d.kho} lệch BDMT ${d.lechBD}`);
  }
};
const byId = (R, id) => R.list.find(p => p.id === id);

// ===== Phần 1: công thức tồn kho =====
test('[3.8.4] Cân bằng đưa MT về 0 khi kho còn BDMT, rồi nhập và xuất FIFO: không ra NaN, sổ – lô khớp', () => {
  const R = E.resolve([
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.4, bdmt: 40 }),
    P({ id: 'cb', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'KQL', kho: 'K', mt: 100, bdmt: 0, canBang: true, cbBD: 0, bdmtTay: true, doKhoTheo: 'TAY' }),
    P({ id: 'n2', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 50, doKho: 0.5, bdmt: 25 }),
    P({ id: 'x1', loai: 'XK', ngay: '2026-10-04', hinhThuc: 'MUON_QS', kho: 'K', mt: 30, doKhoTheo: 'FIFO' }),
  ], [], {});
  const x1 = byId(R, 'x1');
  assert.ok(Number.isFinite(x1.bdmt) && Number.isFinite(x1.doKho), 'độ khô / BDMT xuất phải là số');
  assert.ok(near(x1.doKho, 0.5) && near(x1.bdmt, 15), 'xuất lấy đúng độ khô lô nhập sau cân bằng');
  khongLech(R, 'cân bằng MT về 0');
});

test('[3.8.4] Cân bằng có BDMT chuyển (cbBD ≠ 0) và xuất MT vượt tồn: sổ – lô khớp', () => {
  const R = E.resolve([
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.4, bdmt: 40 }),
    P({ id: 'cb', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'KQL', kho: 'K', mt: 150, bdmt: 0, canBang: true, cbBD: 5, bdmtTay: true, doKhoTheo: 'TAY' }),
    P({ id: 'n2', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 80, doKho: 0.5, bdmt: 40 }),
    P({ id: 'x1', loai: 'XK', ngay: '2026-10-04', hinhThuc: 'MUON_QS', kho: 'K', mt: 10, doKhoTheo: 'FIFO' }),
  ], [], {});
  khongLech(R, 'cân bằng vượt tồn');
});

test('[3.8.4] Cặp nhập "lấy độ khô xuất" với phiếu xuất vượt tồn rồi được nhập bù: BDMT nhập bằng BDMT xuất (cả khi phiếu nhập ghi trước)', () => {
  for (const truoc of [false, true]) {
    const tt = P({ id: 'tt', loai: 'TT', ngay: truoc ? '2026-10-01' : '2026-10-02', hinhThuc: 'TT', kho: 'TS', mt: 150, doKhoTheo: 'THEO_XUAT', pairId: 'xk' });
    const R = E.resolve([
      P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'NM', mt: 100, doKho: 0.4, bdmt: 40 }),
      P({ id: 'xk', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'TT', kho: 'NM', mt: 150, doKhoTheo: 'FIFO', pairId: 'tt' }), tt,
      P({ id: 'n2', loai: 'TT', ngay: '2026-10-05', hinhThuc: 'MUON_QS', kho: 'NM', mt: 100, doKho: 0.5, bdmt: 50 }),
    ], [], {});
    const xk = byId(R, 'xk'), n = byId(R, 'tt');
    assert.ok(near(xk.bdmt, 65), `phần vượt 50 MT được tính lại theo độ khô nhập bù 0,5 (BDMT ${xk.bdmt})`);
    assert.ok(near(n.bdmt, xk.bdmt), `nhập TS ${n.bdmt} phải bằng xuất NM ${xk.bdmt} (${truoc ? 'nhập ghi trước' : 'nhập ghi sau'})`);
    khongLech(R, 'cặp lấy độ khô xuất');
  }
});

test('[3.8.4] Xuất vượt khi kho chưa từng có độ khô: được tính lại theo độ khô lô nhập bù, không để trống BDMT', () => {
  const R = E.resolve([
    P({ id: 'x0', loai: 'XK', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 30, doKhoTheo: 'FIFO' }),
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.5, bdmt: 50 }),
  ], [], {});
  assert.ok(near(byId(R, 'x0').bdmt, 15));
  khongLech(R, 'xuất vượt kho trống');
});

test('[3.8.4] Dòng chảy hàng hóa: theo mã chuyển kho và kho xuất bán trong cấu hình, bỏ phiếu đảo và phiếu đã bị đảo', () => {
  const ps = [
    P({ id: 'a', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'CK', kho: 'NM', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'b', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'CK', kho: 'NM', mt: 40, doKho: 0.5, bdmt: 20 }),
    P({ id: 'b2', loai: 'TT', ngay: '2026-10-04', hinhThuc: 'CK', kho: 'NM', mt: 40, doKho: 0.5, bdmt: 20, nguon: 'DAO', daoCua: 'b' }),
  ];
  const r = E.dongChayHangHoa(ps, [], { cfg: { chuyenCodes: ['CK'], khoXuatBan: ['CANG'] } });
  const r0 = E.dongChayHangHoa(ps.slice(0, 1), [], { cfg: { chuyenCodes: ['CK'], khoXuatBan: ['CANG'] } });
  assert.deepEqual(JSON.parse(JSON.stringify(r)), JSON.parse(JSON.stringify(r0)), 'phiếu b đã bị đảo và phiếu đảo b2 không được tính');
  assert.equal(r.summary.ttNhaMayDenCangMT, 100, 'mã chuyển kho CK (cấu hình) được tính là trung chuyển nhà máy → cảng');
  // kho xuất bán đặt tên tùy ý (không theo mẫu chữ cũ) vẫn nhận ra khi có trong cấu hình
  const r2 = E.dongChayHangHoa([P({ id: 'c', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'XB', kho: 'BEN_SO_3', mt: 30, doKho: 0.5, bdmt: 15 })], [], { cfg: { khoXuatBan: ['BEN_SO_3'] } });
  assert.equal(r2.summary.xuatBanTauMT, 30);
});

test('Dòng chảy hàng hóa: kho cảng đã ngừng dùng (chỉ còn trong cfg.khoCang) vẫn tính là tồn cảng, không cộng vào tồn nhà máy', () => {
  const ps = [P({ id: 'd', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'CK', kho: 'CANG_CU', mt: 60, doKho: 0.5, bdmt: 30 })];
  const r = E.dongChayHangHoa(ps, [], { cfg: { khoNhaMay: 'NM', chuyenCodes: ['CK'], khoXuatBan: ['CANG'], khoCang: ['CANG', 'CANG_CU'] } });
  assert.equal(r.summary.tonKhoNhaMayMT, 0);
  assert.equal(r.summary.tonKhoCangMT, 60);
});

// ===== Phần 2: đánh giá lại =====
test('[3.8.4] Đánh giá lại: phiếu OFFSET kho cảng ghi SAU phiếu MAIN kho nhà máy cùng ngày cuối tháng – kho nhà máy vẫn giữ đúng độ khô giám định', () => {
  const D = o => P(Object.assign({ hinhThuc: 'DGL', nguon: 'DGL', ngay: '2026-10-31', bdmt: 0, doKho: null, bdmtTay: true, doKhoTheo: 'TAY' }, o));
  const off = 100 - 50 / 0.55;
  const R = E.resolve([
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'NM', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'n2', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'TS', mt: 100, doKho: 0.5, bdmt: 50 }),
    D({ id: 'mNM', loai: 'TT', kho: 'NM', mt: 125 - (100 + off), dglRole: 'MAIN', dglKho: 'NM', dglDk: 0.4 }), // NM đánh giá trước
    D({ id: 'mTS', loai: 'XK', kho: 'TS', mt: off, dglRole: 'MAIN', dglKho: 'TS', dglDk: 0.55, pairId: 'oNM' }), // TS đánh giá sau
    D({ id: 'oNM', loai: 'TT', kho: 'NM', mt: off, dglRole: 'OFFSET', pairId: 'mTS' }),
    P({ id: 'x', loai: 'XK', ngay: '2026-11-02', ky: '112026', hinhThuc: 'MUON_QS', kho: 'NM', mt: 10, doKhoTheo: 'FIFO' }),
  ], [], {});
  const t = E.tonKho(R.list, [], 'NM', '2026-10-31');
  assert.ok(near(t.mt, 125) && near(t.bd, 50) && near(t.bd / t.mt, 0.4), `sổ NM ${t.mt} MT / ${t.bd} BDMT`);
  assert.ok(near(byId(R, 'x').doKho, 0.4), `xuất sau đánh giá lấy độ khô giám định 0,4 (được ${byId(R, 'x').doKho})`);
  khongLech(R, 'OFFSET sau MAIN');
});

test('[3.8.4] Đánh giá lại không chênh (dưới 0,005 MT, phiếu MT = 0): không làm lệch MT sổ – lô, độ khô gần nhất theo giám định', () => {
  const R = E.resolve([
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'TS', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'z', loai: 'TT', ngay: '2026-10-31', hinhThuc: 'DGL', nguon: 'DGL', kho: 'TS', mt: 0, bdmt: 0, doKho: null, bdmtTay: true, doKhoTheo: 'TAY', dglRole: 'MAIN', dglKho: 'TS', dglDk: 0.49998 }),
  ], [], {});
  khongLech(R, 'DGL không chênh');
  assert.ok(near(R.kho.get('TS').lastDk, 0.49998));
});

// ===== Phần 2: đồng bộ =====
function taoSync(S0) {
  const S = Object.assign({ phieu: [], tieuHao: [], cfg: {}, danhMuc: { kho: [], hinhThuc: [{ ma: 'TT', nhom: 'CHUYEN' }, { ma: 'XB', nhom: 'XUAT_BAN' }, { ma: 'CL', nhom: 'DIEU_CHINH' }] } }, S0);
  const cfg = () => Object.assign({}, E.DEFAULT_CFG, S.cfg);
  const api = HakSync.create({ E, S: () => S, cfg, RS: () => E.resolve(S.phieu, S.tieuHao, cfg()), nhomHT: ma => ((S.danhMuc.hinhThuc || []).find(x => x.ma === ma) || {}).nhom,
    daKhoa: () => false, loDong: () => false, bump: p => { p.version = (p.version || 1) + 1; }, log() {}, f2: x => E.fmt(x, 2), f4: x => E.fmt(x, 4), nowStr: () => '2026-12-14 00:00:00', dVN: x => x,
    xuatMethod: () => 'FIFO', syncChotKho: () => 0, syncHHPhieu: () => 0, invalidate() {} });
  return { api, S };
}

test('[3.8.4] Chênh lệch độ khô: phiếu chênh lệch đã xóa mềm được khôi phục sạch lý do xóa; đổi MT / độ khô cũng cập nhật lại', () => {
  const { api, S } = taoSync({ cfg: { chuyenCodes: ['TT'] }, phieu: [
    { id: 'x1', loai: 'XK', kho: 'NM', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, bdmtTay: true, doKhoTheo: 'TAY', hinhThuc: 'TT', dkThucTe: 0.45, trangThai: 'THUC_TE', pairId: 'n1' },
    { id: 'n1', loai: 'TT', kho: 'TS', ngay: '2026-10-01', dot: 'L1', mt: 100, pairId: 'x1', hinhThuc: 'TT', doKhoTheo: 'THEO_XUAT', trangThai: 'THUC_TE' },
    { id: 'CL-x1', loai: 'TT', kho: 'NM', ngay: '2026-10-01', dot: 'L1', mt: 1, doKho: 0.5, bdmt: 1, hinhThuc: 'CL', nguon: 'CL', tuDong: true, chenhCua: 'x1', trangThai: 'THUC_TE', deleted: true, deletedReason: 'Hết chênh lệch' },
  ] });
  api.syncChenhLech();
  const cl = S.phieu.filter(p => p.chenhCua === 'x1');
  assert.equal(cl.length, 1);
  assert.equal(cl[0].deleted, false);
  assert.equal(cl[0].deletedReason, undefined, 'phiếu khôi phục không còn mang lý do xóa cũ');
  assert.ok(near(cl[0].bdmt, 5, 1e-4) && near(cl[0].mt, 10, 1e-4) && near(cl[0].doKho, 0.5));
  // cùng BDMT chênh nhưng độ khô xuất ghi sổ đổi → MT / độ khô phiếu chênh lệch phải đổi theo
  const x1 = S.phieu.find(p => p.id === 'x1'); x1.mt = 125; x1.bdmt = 50; x1.doKho = 0.4; x1.dkThucTe = 0.36; S.phieu.find(p => p.id === 'n1').mt = 125;
  api.syncChenhLech();
  assert.ok(near(cl[0].bdmt, 5, 1e-4) && near(cl[0].doKho, 0.4) && near(cl[0].mt, 12.5, 1e-4), `MT ${cl[0].mt}, độ khô ${cl[0].doKho}`);
});

test('[3.8.4] Cân đối xuất bán theo tàu: phiếu sản xuất tính đúng BDMT như sổ kho; chứng thư mới thì độ khô xuất bán tính lại', () => {
  const { api, S } = taoSync({ tieuHao: [{ thang: '102026', dot: 'L1', tyLe: 0.1 }], phieu: [
    { id: 'p_in', loai: 'TT', kho: 'TS', ngay: '2026-10-01', ky: '102026', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, hinhThuc: 'TT', trangThai: 'THUC_TE' },
    { id: 'p_sx', loai: 'SX', kho: 'TS', ngay: '2026-10-01', ky: '102026', dot: 'L1', klGo: 100, doKho: 0.5, hinhThuc: 'SX', trangThai: 'THUC_TE' },
    { id: 'p_out', loai: 'XK', kho: 'TS', ngay: '2026-10-02', ky: '102026', dot: 'L1', mt: 80, doKho: 0.5, bdmt: 40, bdmtTay: true, doKhoTheo: 'TAY', hinhThuc: 'XB', trangThai: 'THUC_TE', dkThucTe: 0.45 },
    { id: 'cd1', loai: 'XK', nguon: 'CDXB', hinhThuc: 'CDXB', ngay: '2026-10-03', ky: '102026', dot: 'L1', kho: 'TS', cdxbKho: 'TS', pairId: 'cd2', cdxbPhieuIds: ['p_in', 'p_sx', 'p_out'], doKho: 0.5, mt: 0, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE' },
    { id: 'cd2', loai: 'TT', nguon: 'CDXB', hinhThuc: 'CDXB', ngay: '2026-10-03', ky: '102026', dot: 'L1', kho: 'NM', cdxbKho: 'TS', pairId: 'cd1', cdxbPhieuIds: ['p_in', 'p_sx', 'p_out'], doKho: 0.5, mt: 0, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE' },
  ] });
  api.syncCanDoiXB();
  const cd1 = S.phieu.find(p => p.id === 'cd1');
  // nhập 50 + sản xuất 100 × (1 − 0,1) × 0,5 = 45 − xuất bán theo chứng thư 80 × 0,45 = 36 → còn 59 BDMT, độ khô xuất bán 0,45
  assert.ok(near(cd1.bdmt, 59, 1e-4), `BDMT cân đối ${cd1.bdmt}`);
  assert.ok(near(cd1.doKho, 0.45), `độ khô xuất bán ${cd1.doKho}`);
  assert.ok(near(cd1.mt, 59 / 0.45, 1e-4));
});

// ===== Phần 3: lô =====
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(ROOT, 'renderer-src')).replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };

test('[3.8.4] Mở lại lô / tính lại kết quả lô bị chặn khi lô kế tiếp đã đóng hoặc lưu trữ; phiếu tồn đầu lô sau giữ nguyên', () => {
  for (const sau of [{ trangThai: 'DONG' }, { trangThai: 'DONG', luuTru: { file: 'a.kho' } }]) {
    const kk = { ngay: '2026-10-31', loSau: 'L2', rows: [{ kho: 'TS', bd: 50, dk: 0.5 }] };
    const S = { tieuHao: [], danhMuc: { lo: [{ ma: 'L1', trangThai: 'DONG', kiemKe: kk }, Object.assign({ ma: 'L2' }, sau)] }, phieu: [
      { id: 'cx', loai: 'XK', nguon: 'TON_DAU', hinhThuc: 'CHUYEN_LO', dot: 'L1', kho: 'TS', ngay: '2026-10-31', mt: 100, bdmt: 50, pairId: 'td' },
      { id: 'td', loai: 'TT', nguon: 'TON_DAU', hinhThuc: 'TON_DAU', dot: 'L2', kho: 'TS', ngay: '2026-10-31', mt: 100, bdmt: 50, pairId: 'cx', ghiChu: 'Tồn đầu lô L2 từ kiểm kê lô L1' },
    ] };
    const msgs = [], goi = [];
    const env = { S, E, toast: m => msgs.push(m), toastLong: m => msgs.push(m), toastAction: m => msgs.push(m), daKhoa: () => false, dVN: x => x, snapshotUndo: () => goi.push('undo'), bump() {}, log() {}, save() {}, render() {}, moCaiDat() {}, DL: {},
      syncDieuChinh: () => goi.push('sync'), donCanDoiCu() {}, RP: () => S.phieu, f2: x => String(x), curUser: () => 'u', nowStr: () => '', uid: x => x, finalizeLo() {}, modal() {}, esc: x => x };
    const code = 'let resolvedCache = null, issuesCache = null, dataVer = 0;\n' + cut('const loOf =', '\n') + '\n' + cut('const loDong =', '\n') + '\n' + cut('const loSauDaChot =', '\n') + '\n' + cut('const loSauTrangThai =', '\n') + '\n'
      + cut('function moLaiLo(', '\n}\n') + '\n}\n' + cut('function tinhLaiKetQuaLo(', '\n}\n') + '\n}\nreturn { moLaiLo, tinhLaiKetQuaLo };';
    const f = new Function(...Object.keys(env), code)(...Object.values(env));
    f.moLaiLo('L1', 'sửa phiếu'); f.tinhLaiKetQuaLo('L1', 'sửa phiếu');
    assert.equal(goi.length, 0, 'không lưu hoàn tác, không đồng bộ, không xóa gì');
    assert.equal(msgs.length, 2); msgs.forEach(m => assert.match(m, /lô kế tiếp L2/));
    assert.equal(S.danhMuc.lo[0].trangThai, 'DONG');
    assert.ok(S.phieu.every(p => !p.deleted), 'phiếu chuyển lô và tồn đầu lô L2 còn nguyên');
  }
});

test('[3.8.4] Đóng lô: kho đã ngưng dùng nhưng còn tồn vẫn có trong bảng kiểm kê và được chuyển tồn sang lô sau; lô khóa trước khi đồng bộ', () => {
  const S = { tieuHao: [], danhMuc: { kho: [{ ma: 'NM', active: true }, { ma: 'CU', active: false }, { ma: 'TRONG', active: false }], lo: [{ ma: 'L1', trangThai: 'KIEM_KE' }] }, phieu: [
    P({ id: 'a', loai: 'TT', kho: 'NM', ngay: '2026-10-01', hinhThuc: 'MUON_QS', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'b', loai: 'TT', kho: 'CU', ngay: '2026-10-01', hinhThuc: 'MUON_QS', mt: 40, doKho: 0.5, bdmt: 20 }),
  ] };
  const goi = [];
  const env = { S, E, RP: () => E.resolve(S.phieu, S.tieuHao, E.DEFAULT_CFG).list, syncHHPhieu() {}, syncDieuChinh: () => goi.push(S.danhMuc.lo[0].trangThai), uid: x => x + S.phieu.length, curUser: () => 'u', nowStr: () => '', log() {}, toast() {}, toastLong() {}, daKhoa: () => false, dVN: x => x };
  const code = 'let resolvedCache = null, issuesCache = null, dataVer = 0;\nconst loOf = ma => S.danhMuc.lo.find(l => l.ma === ma);\n' + cut('const loSauTrangThai =', '\n') + '\n' + cut('function tonLoDen(', '\nconst dlCanhSau') + '\n' + cut('function chanHoanTatLo(', "VIEWS['duyet']")
    + '\nreturn { tonLoDen, dlKhoKiemKe, finalizeLo };';
  const f = new Function(...Object.keys(env), code)(...Object.values(env));
  const lo = S.danhMuc.lo[0], tl = f.tonLoDen(lo, '2026-10-31');
  assert.deepEqual(f.dlKhoKiemKe(tl), ['NM', 'CU'], 'kho CU ngưng dùng còn tồn vẫn kiểm kê; kho TRONG không tồn không hiện');
  assert.ok(cut("VIEWS['dong-lo']", 'bind()').includes('const khos = dlKhoKiemKe(tlKK)'), 'bảng kiểm kê dùng danh sách kho mới');
  lo.kiemKe = { ngay: '2026-10-31', loSau: 'L2', rows: [{ kho: 'NM', bd: 50, dk: 0.5 }, { kho: 'CU', bd: 20, dk: 0.5 }] };
  f.finalizeLo('L1');
  const td = S.phieu.filter(p => p.hinhThuc === 'TON_DAU' && p.dot === 'L2');
  assert.deepEqual(td.map(p => p.kho).sort(), ['CU', 'NM'], 'tồn kho CU chuyển sang lô L2');
  assert.deepEqual(goi, ['DONG'], 'đồng bộ chạy sau khi lô đã khóa');
  assert.equal(lo.trangThai, 'DONG');
});

test('[3.8.4] Hoàn tất đóng lô kiểm tra quyền ghi và tăng phiên bản phiếu kết quả lô; khóa sổ cảnh báo phiếu tự tính chưa có độ khô', () => {
  const fin = cut("const fin = $('#dl_fin')", "const go = $('#dl_go')");
  assert.ok(fin.includes("if (!assertWritable(kq, 'hoàn tất đóng lô')) return;"));
  assert.ok(/p\.trangThai = 'THUC_TE'; bump\(p\);/.test(fin));
  const S = { phieu: [
    { id: 'a', loai: 'XK', kho: 'K', ngay: '2026-10-05', soCT: 'PX1', doKhoTheo: 'FIFO', trangThai: 'THUC_TE' },
    { id: 'b', loai: 'XK', kho: 'K', ngay: '2026-10-06', soCT: 'PX2', doKhoTheo: 'FIFO', trangThai: 'THUC_TE' },
    { id: 'c', loai: 'XK', kho: 'K', ngay: '2026-11-06', soCT: 'PX3', doKhoTheo: 'FIFO', trangThai: 'THUC_TE' },
  ] };
  const f = new Function('S', 'E', 'RP', 'XEM_LT', cut('function ksChuaTinh(', 'function ksBoCoDinh(') + '\nreturn ksChuaTinh;')(S, E, () => S.phieu.map(p => Object.assign({}, p, { doKho: p.id === 'b' ? 0.5 : null })), false);
  assert.deepEqual(f('2026-10-31').map(p => p.soCT), ['PX1']);
  assert.ok(cut("const kb = $('#ks_khoa')", "const mb = $('#ks_mo')").includes('ksChuaTinh(den)'));
});
