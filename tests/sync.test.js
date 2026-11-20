'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const HakSync = require('../renderer-src/sync.js');

function createTestSync(initialState = {}, hooks = {}) {
  const S = Object.assign({
    phieu: [],
    tieuHao: [],
    danhMuc: {
      kho: [{ ma: 'HAKDN', dkMethod: 'FIFO' }, { ma: 'TS', dkMethod: 'BQ_TT' }],
      hinhThuc: [
        { ma: 'MUON_QS', nhom: 'CHUYEN' },
        { ma: 'TT', nhom: 'CHUYEN' },
        { ma: 'XB', nhom: 'XUAT_BAN' },
        { ma: 'CL', nhom: 'DIEU_CHINH' },
      ],
    },
    cfg: {},
  }, initialState);

  const getCfg = () => Object.assign({}, E.DEFAULT_CFG, S.cfg);
  const f2 = x => E.fmt(x, 2);
  const f4 = x => E.fmt(x, 4);
  const nowStr = () => '2026-11-20 00:00:00';
  const dVN = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
  const bump = p => { p.version = (p.version || 1) + 1; p.updatedAt = nowStr(); };
  const RS = () => E.resolve(S.phieu, S.tieuHao, getCfg());
  const nhomHT = ma => ((S.danhMuc.hinhThuc || []).find(x => x.ma === ma) || {}).nhom;

  const logs = [];
  const api = HakSync.create({
    E,
    S: () => S,
    cfg: getCfg,
    RS,
    nhomHT,
    daKhoa: hooks.daKhoa || (() => false),
    loDong: hooks.loDong || (() => false),
    bump,
    log: (act, id, msg) => logs.push({ act, id, msg }),
    f2,
    f4,
    nowStr,
    dVN,
    xuatMethod: () => 'FIFO',
    syncChotKho: hooks.syncChotKho || (() => 0),
    syncHHPhieu: hooks.syncHHPhieu || (() => 0),
    invalidate: hooks.invalidate || (() => {}),
  });

  return { api, S, logs };
}

test('tonMTNgay: tính đúng lượng MT tồn kho đến hết ngày chỉ định và bỏ qua phiếu đang sửa', () => {
  const { api, S } = createTestSync({
    phieu: [
      { id: 'p1', loai: 'TT', kho: 'HAKDN', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, trangThai: 'THUC_TE' },
      { id: 'p2', loai: 'TT', kho: 'HAKDN', ngay: '2026-10-05', dot: 'L1', mt: 50, doKho: 0.5, bdmt: 25, trangThai: 'THUC_TE' },
      { id: 'p3', loai: 'XK', kho: 'HAKDN', ngay: '2026-10-10', dot: 'L1', mt: 30, doKhoTheo: 'FIFO', trangThai: 'THUC_TE' },
      // Phiếu ngày sau đó -> không tính vào ngày 2026-10-10
      { id: 'p4', loai: 'TT', kho: 'HAKDN', ngay: '2026-10-15', dot: 'L1', mt: 200, doKho: 0.5, bdmt: 100, trangThai: 'THUC_TE' },
      // Phiếu kho khác
      { id: 'p5', loai: 'TT', kho: 'TS', ngay: '2026-10-02', dot: 'L1', mt: 70, doKho: 0.5, bdmt: 35, trangThai: 'THUC_TE' },
    ],
  });

  const tonHAKDN = api.tonMTNgay('HAKDN', '2026-10-10');
  assert.equal(tonHAKDN, 120); // 100 + 50 - 30

  // Bỏ qua phiếu đang sửa (p2)
  const tonBoP2 = api.tonMTNgay('HAKDN', '2026-10-10', 'p2');
  assert.equal(tonBoP2, 70); // 100 - 30

  // Kho TS
  assert.equal(api.tonMTNgay('TS', '2026-10-10'), 70);
});

test('kiemXuatVuot: phát hiện xuất vượt tồn và phân biệt chế độ CHAN / CANH_BAO / KHONG', () => {
  // Kho HAKDN có tồn 100 MT
  const { api, S } = createTestSync({
    phieu: [
      { id: 'p1', loai: 'TT', kho: 'HAKDN', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, trangThai: 'THUC_TE' },
    ],
  });

  // Xuất trong giới hạn tồn (90 MT <= 100 MT) -> null
  const ok = api.kiemXuatVuot({ loai: 'XK', kho: 'HAKDN', ngay: '2026-10-05', mt: 90, trangThai: 'THUC_TE' }, null);
  assert.equal(ok, null);

  // Xuất vượt tồn (120 MT > 100 MT) với cấu hình mặc định (CANH_BAO)
  const warn = api.kiemXuatVuot({ loai: 'XK', kho: 'HAKDN', ngay: '2026-10-05', mt: 120, trangThai: 'THUC_TE' }, null);
  assert.ok(warn);
  assert.equal(warn.chan, false);
  assert.match(warn.msg, /vượt tồn/);

  // Chế độ CHAN
  S.cfg.xuatVuot = 'CHAN';
  const block = api.kiemXuatVuot({ loai: 'XK', kho: 'HAKDN', ngay: '2026-10-05', mt: 120, trangThai: 'THUC_TE' }, null);
  assert.ok(block);
  assert.equal(block.chan, true);

  // Chế độ KHONG
  S.cfg.xuatVuot = 'KHONG';
  const none = api.kiemXuatVuot({ loai: 'XK', kho: 'HAKDN', ngay: '2026-10-05', mt: 120, trangThai: 'THUC_TE' }, null);
  assert.equal(none, null);

  // Không áp dụng cho phiếu đảo hoặc phiếu khác XK
  S.cfg.xuatVuot = 'CHAN';
  assert.equal(api.kiemXuatVuot({ loai: 'TT', kho: 'HAKDN', ngay: '2026-10-05', mt: 120 }, null), null);
  assert.equal(api.kiemXuatVuot({ loai: 'XK', nguon: 'DAO', kho: 'HAKDN', ngay: '2026-10-05', mt: 120 }, null), null);
});

test('syncChenhLech: tự động tính và đồng bộ phiếu chênh lệch giữa xuất và nhập', () => {
  const { api, S, logs } = createTestSync({
    cfg: { chuyenCodes: ['TT'] },
    phieu: [
      { id: 'x1', loai: 'XK', kho: 'HAKDN', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, hinhThuc: 'TT', dkThucTe: 0.45, trangThai: 'THUC_TE' },
      { id: 'n1', loai: 'TT', kho: 'TS', ngay: '2026-10-01', dot: 'L1', mt: 100, pairId: 'x1', hinhThuc: 'TT', doKhoTheo: 'THEO_XUAT', trangThai: 'THUC_TE' },
    ],
  });

  const changes = api.syncChenhLech();
  assert.ok(changes > 0);

  // Phiếu nhập n1 được cập nhật độ khô theo dkThucTe của x1
  const n1 = S.phieu.find(p => p.id === 'n1');
  assert.equal(n1.doKho, 0.45);
  assert.equal(n1.dkTuXuat, 0.45);

  // Sinh phiếu chênh lệch CL-x1
  const cl = S.phieu.find(p => p.chenhCua === 'x1');
  assert.ok(cl, 'Phải có phiếu chênh lệch CL-x1');
  assert.equal(cl.kho, 'HAKDN');
  assert.ok(Math.abs(cl.bdmt - 5) < 1e-4); // BDMT ghi sổ 50 - thực tế 45 = 5
});

test('syncCanDoiXB: tự động cập nhật phiếu cân đối xuất bán theo tàu', () => {
  const { api, S } = createTestSync({
    phieu: [
      { id: 'p_in', loai: 'TT', kho: 'TS', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, hinhThuc: 'TT', trangThai: 'THUC_TE' },
      { id: 'p_out', loai: 'XK', kho: 'TS', ngay: '2026-10-02', dot: 'L1', mt: 80, doKho: 0.5, bdmt: 40, hinhThuc: 'XB', trangThai: 'THUC_TE' },
      {
        id: 'cd1',
        loai: 'XK',
        nguon: 'CDXB',
        ngay: '2026-10-03',
        dot: 'L1',
        kho: 'TS',
        cdxbKho: 'TS',
        pairId: 'cd2',
        cdxbPhieuIds: ['p_in', 'p_out'],
        doKho: 0.5,
        mt: 0,
        bdmt: 0,
        trangThai: 'THUC_TE',
      },
      {
        id: 'cd2',
        loai: 'TT',
        nguon: 'CDXB',
        ngay: '2026-10-03',
        dot: 'L1',
        kho: 'HAKDN',
        pairId: 'cd1',
        doKho: 0.5,
        mt: 0,
        bdmt: 0,
        trangThai: 'THUC_TE',
      },
    ],
  });

  const changes = api.syncCanDoiXB();
  assert.ok(changes > 0);

  const cd1 = S.phieu.find(p => p.id === 'cd1');
  // Remain BDMT = 50 - 40 = 10 -> mt = 10 / 0.5 = 20
  assert.equal(cd1.bdmt, 10);
  assert.equal(cd1.mt, 20);
});

test('syncDieuChinh: hội tụ sau các chu kỳ đồng bộ và ghi nhận lastSyncRounds', () => {
  const { api, S } = createTestSync({
    cfg: { chuyenCodes: ['TT'] },
    phieu: [
      { id: 'x1', loai: 'XK', kho: 'HAKDN', ngay: '2026-10-01', dot: 'L1', mt: 100, doKho: 0.5, bdmt: 50, hinhThuc: 'TT', dkThucTe: 0.45, trangThai: 'THUC_TE' },
      { id: 'n1', loai: 'TT', kho: 'TS', ngay: '2026-10-01', dot: 'L1', mt: 100, pairId: 'x1', hinhThuc: 'TT', doKhoTheo: 'THEO_XUAT', trangThai: 'THUC_TE' },
    ],
  });

  const total = api.syncDieuChinh();
  assert.ok(total > 0);
  const rounds = api.lastSyncRounds();
  assert.ok(rounds >= 1 && rounds < 30);

  // Lần chạy tiếp theo không có thay đổi -> rounds = 0 hoặc 1, total = 0
  const total2 = api.syncDieuChinh();
  assert.equal(total2, 0);
});
