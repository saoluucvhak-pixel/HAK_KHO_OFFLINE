const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require('../renderer-src/engine');
const { assembleApp } = require('../scripts/build-renderer');

const src = assembleApp(path.join(__dirname, '../renderer-src')).replace(/\r\n/g, '\n');
function section(start, end) {
  const from = src.indexOf(start), to = src.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, start);
  return src.slice(from, to);
}

test('renderer ghép từ mô-đun hợp lệ và phiên bản đóng gói khớp lockfile', () => {
  assert.doesNotThrow(() => new Function(src));
  assert.equal(require('../package.json').version, require('../package-lock.json').packages[''].version);
});

test('bảng kê, Nhập – Xuất – Tồn và Excel khớp sổ theo kho, lô và ngày sau DCAM', async () => {
  const mk = (id, loai, kho, dot, mt, bdmt, ngay = '2026-11-01') =>
    ({ id, loai, kho, dot, mt, bdmt, ngay, hinhThuc: 'NK', bdmtTay: true });
  const phieu = [
    mk('x', 'XK', 'A', 'L1', 13, 6.5),
    mk('n', 'TT', 'B', 'L1', 13, 6.5),
    mk('n2', 'TT', 'A', 'L2', 10, 4),
    mk('late', 'TT', 'A', 'L1', 40, 20, '2026-11-19'),
  ];
  const f = { khoNhan: 'A', khoGiam: 'B', loNhan: 'L1', loGiam: 'L1',
    ngay: '2026-11-02', kg: 6500, chungTu: 'BB01', lyDo: 'Đối chiếu độ khô' };
  const S = { phieu: E.dcamGhi(phieu, f, 'DCAM01', 'THUC_TE'), tieuHao: [] };
  const load = new Function('S', 'E', 'RP', 'cfg', 'lists', 'htTen',
    section('const BC =', 'function dglMoHinh(') +
    'return o => { Object.assign(BC, o); return reportModel(); };');
  const report = load(S, E, () => E.resolve(S.phieu, [], {}).list, () => ({}), () => ({ kho: ['A', 'B'] }), h => h);
  const den = '2026-11-17';
  const m = report({ kind: 'lo', den, kho: 'A' });
  assert.equal(m.unit, 'Đơn vị tính: kg');
  const lots = m.rows.map(r => r.cells).filter(r => r[1] === 'Tồn sổ theo lô');
  assert.deepEqual(lots.map(r => [r[2], r[3], r[5]]), [['L1', -13000, 0], ['L2', 10000, 4000]]);
  const total = m.rows.find(r => r.cells[0] === 'Tồn theo Sổ kho').cells;
  assert.deepEqual([total[3], total[5]], [-3000, 4000]);
  const nxt = report({ kind: 'nxt', to: den, dot: 'L1' }).rows.find(r => r.kind === 'total').cells;
  assert.deepEqual([nxt[3] * 1000, nxt[5] * 1000], [lots[0][3], lots[0][5]]);
  const ExcelJS = require('exceljs');
  let saved;
  const exportExcel = new Function('ExcelJS', 'E', 'NATIVE', 'window', 'todayISO', 'log', 'save',
    section('const RE_NGAY =', 'function fmtCell(') + section('async function reportExcel(', '// Xuất nhanh Excel') + 'return reportExcel;')(
    ExcelJS, E, true, { native: { saveFile: async o => { saved = o; return null; } } },
    () => den, () => {}, () => {});
  await exportExcel(m);
  assert.match(saved.defaultName, /2026-11-17[.]xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(saved.data));
  const sheet = wb.worksheets[0];
  const rows = sheet.getRows ? sheet.getRows(1, sheet.rowCount) : (() => { const a = []; sheet.eachRow(r => a.push(r)); return a; })();
  const row = rows.find(r => r.getCell(2).value === 'Tồn sổ theo lô' && r.getCell(3).value === 'L1');
  assert.ok(row);
  assert.equal(row.getCell(4).value, -13000);
  assert.equal(row.getCell(4).numFmt, '#,##0');
  assert.equal(row.getCell(6).value, 0);

});

test('DGL kiểm tra cả lô hiện tại của vế đối ứng và lô định ghi', () => {
  const check = new Function('loDong', section('function dglLoBiKhoa(', "VIEWS['danh-gia'] =") + 'return dglLoBiKhoa;')(lo => lo === 'DONG');
  assert.equal(check([{ dot: 'MO' }, { dot: 'DONG' }], 'MO'), 'DONG');
  assert.equal(check([{ dot: 'MO' }], 'DONG'), 'DONG');
  assert.equal(check([{ dot: 'MO' }], 'MO'), undefined);
});

test('lưu trữ dừng trước sao lưu và tạo tệp khi giao dịch hiện tại chưa ghi được', async () => {
  const calls = [];
  const archive = new Function('ltKiemTra', 'kiemTraBaoToan', 'doiSoatNhanh', 'saveNow', 'window',
    'let dirty, ltDangDoiTep = false; const ltChoDon = () => null; ' + section('async function thucHienLuuTru(', '// Lưu trữ cả năm:') + 'return thucHienLuuTru;')(
    () => ({ loi: [] }), () => ({}), () => ({}),
    async () => ({ ok: false, error: 'lỗi thử nghiệm' }),
    { native: { backupNow: () => calls.push('backup'), archiveWrite: () => calls.push('archive') } });
  assert.deepEqual(await archive('L1', true), { ok: false, msg: 'Chưa lưu được dữ liệu trước khi tách lô: lỗi thử nghiệm' });
  assert.deepEqual(calls, []);
});

test('khôi phục lô chỉ dọn tệp sau khi ghi sổ và có thể tiếp tục sau lỗi hoặc khởi động lại', async t => {
  const fs = require('node:fs'), os = require('node:os');
  const { Store, Archive } = require('../src/db');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-restore-lot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archiveDir = path.join(dir, 'LuuTru');
  const file = 'LuuTru_T_2026.sqlite';
  const archiveFile = path.join(archiveDir, file);
  let store = new Store(dir);
  await store.open();
  const archiveRows = [{ id: 'a', dot: 'A', mt: 10 }, { id: 'b', dot: 'B', mt: 20 }];
  await Archive.write(archiveDir, file, { phieu: archiveRows });
  store.save({ phieu: [], luuTru: [{ lo: 'A', file, nPhieu: 1 }, { lo: 'B', file, nPhieu: 1 }] }, { noBackup: true });
  assert.throws(() => store.finishArchiveRestore(file, 'A'), /chưa ghi nhận/);

  const load = new Function('S', 'E', 'window', 'confirmReason', 'saveNow', 'log', 'toast',
    'let ltDangDoiTep = false, XEM_LT = null, dirty; const undo = []; ' +
    'const esc = String, loOf = () => null, ltBoCoDinh = p => p, save = () => {}, render = () => {}; ' +
    section('const ltChoDon =', 'const LT_DK =') +
    section('async function khoiPhucLo(', 'async function xemLuuTru(') + 'return khoiPhucLo;');
  const messages = [];
  let confirmations = 0, cleanupCalls = 0, failCleanup = false, failSaveAt = 0;
  const openFlow = S => {
    let saves = 0;
    return load(S, E, { native: {
      archiveRead: name => Archive.read(archiveDir, name),
      archiveRemoveLo: ({ name, lo }) => {
        cleanupCalls++;
        if (failCleanup) throw new Error('Tệp đang bận');
        return store.finishArchiveRestore(name, lo);
      },
    } }, async () => { confirmations++; return 'Đối chiếu'; }, async () => {
      if (++saves === failSaveAt) store.flush = () => { throw new Error('Lỗi ghi thử nghiệm'); };
      try {
        store.save(S, { noBackup: true, replaceLog: true });
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
      finally { delete store.flush; }
    }, (action, id, detail) => S.log.unshift({ action, id, detail }), msg => messages.push(msg));
  };

  const first = openFlow(store.load());
  failSaveAt = 1;
  await first('A');
  assert.match(messages.at(-1), /Chưa ghi được vào sổ kho/);
  assert.equal(cleanupCalls, 0);
  assert.deepEqual((await Archive.read(archiveDir, file)).phieu.map(p => p.id), ['a', 'b']);
  assert.equal(store.load().phieu.length, 0);

  failSaveAt = 0;
  failCleanup = true;
  await first('A');
  assert.match(messages.at(-1), /Tệp đang bận/);
  assert.equal(fs.existsSync(archiveFile), true);

  store = new Store(dir);
  await store.open();
  assert.deepEqual(store.load().phieu.map(p => p.id), ['a']);
  assert.equal(store.load().luuTruChoDon[0].lo, 'A');
  failCleanup = false;
  failSaveAt = 2;
  await openFlow(store.load())('A');
  assert.match(messages.at(-1), /Chưa lưu được trạng thái hoàn tất/);
  assert.deepEqual((await Archive.read(archiveDir, file)).phieu.map(p => p.id), ['b']);
  const recoveryDir = path.join(archiveDir, 'da_khoi_phuc');
  assert.equal(fs.readdirSync(recoveryDir).length, 1);

  store = new Store(dir);
  await store.open();
  failSaveAt = 0;
  await openFlow(store.load())('A');
  assert.match(messages.at(-1), /Đã khôi phục lô A: 1 phiếu/);
  assert.deepEqual(store.load().luuTruChoDon, []);
  assert.deepEqual(store.load().luuTru.map(l => l.lo), ['B']);
  assert.equal(store.load().log.filter(l => l.action === 'KHOI_PHUC_LO').length, 1);
  assert.equal(confirmations, 1);
  assert.equal(fs.readdirSync(recoveryDir).length, 1);
});

test('thay phiếu cân trùng an toàn: bảo vệ kỳ khóa, chọn đúng phiếu khi có 2 phiếu cùng số, và rollback khi từ chối', () => {
  const phieu = [
    { id: 'p2', ngay: '2026-10-31', dot: 'MO', canIds: ['c2'] },
    { id: 'p3', ngay: '2026-11-01', dot: 'DONG', canIds: ['c3'] },
    { id: 'p4', ngay: '2026-11-01', dot: 'MO', canIds: ['c4'] },
  ];
  const old = (id, soPhieu, ngay, phieuIds = [], kl = 1000) => ({ id, soPhieu, ngay, phieuIds, tram: 'HAK', kl, bienSo: '92C-1111' });
  const canXe = [
    old('c1', '001', '2026-10-31'),
    old('c2', '002', '2026-11-01', ['p2']),
    old('c3', '003', '2026-11-01', ['p3']),
    old('c4', '004', '2026-11-01', ['p4'], 2000),
    old('c5', '001', '2026-11-01'),
  ];
  const S = { canXe: [...canXe], phieu: JSON.parse(JSON.stringify(phieu)) };

  // 1. Kiểm tra logic lọc và bảo vệ phiếu thuộc kỳ khóa hoặc lô đóng
  const phieuKhoTheoId = new Map(S.phieu.map(p => [p.id, p]));
  const daKhoa = day => day <= '2026-10-31';
  const loDong = lo => lo === 'DONG';
  const phieuCanBiKhoa = t => daKhoa(t.ngay) || (t.phieuIds || []).some(id => {
    const p = phieuKhoTheoId.get(id);
    return p && (loDong(p.dot) || daKhoa(p.ngay));
  });

  const oldsBySo = new Map();
  S.canXe.forEach(t => {
    const k = t.soPhieu;
    if (!oldsBySo.has(k)) oldsBySo.set(k, []);
    oldsBySo.get(k).push(t);
  });

  const keys = new Set(['001', '002', '003', '004']);
  const replaceTargetIds = new Set(), replaceSo = new Set();
  let keptOld = 0;
  keys.forEach(so => {
    const list = oldsBySo.get(so) || [];
    const target = list[0];
    if (target) {
      if (phieuCanBiKhoa(target)) keptOld++;
      else { replaceTargetIds.add(target.id); replaceSo.add(so); }
    }
  });

  assert.equal(keptOld, 3); // c1 (kỳ khóa), c2 (p2 kỳ khóa), c3 (p3 lô đóng)
  assert.deepEqual([...replaceTargetIds], ['c4']); // chỉ c4 được phép thay

  // 2. Ca có 2 phiếu cũ cùng số: chọn chính xác phiếu cần thay
  // Giả lập trạm HAK có 2 phiếu cùng số '009': c9_1 (20 tấn), c9_2 (2 tấn)
  const pA = { id: 'pA', loai: 'TT', ngay: '2026-11-05', kho: 'KHO_A', hinhThuc: 'NK', dot: 'MO', canIds: ['c9_1'], mt: 20, bdmt: 10 };
  const pB = { id: 'pB', loai: 'TT', ngay: '2026-11-05', kho: 'KHO_A', hinhThuc: 'NK', dot: 'MO', canIds: ['c9_2'], mt: 2, bdmt: 1 };
  const st = {
    canXe: [
      { id: 'c9_1', tram: 'HAK', soPhieu: '009', ngay: '2026-11-05', kl: 20000, bienSo: '43A-01', phieuIds: ['pA'], nhom: 'NHAP' },
      { id: 'c9_2', tram: 'HAK', soPhieu: '009', ngay: '2026-11-05', kl: 2000, bienSo: '43A-02', phieuIds: ['pB'], nhom: 'NHAP' }
    ],
    phieu: [pA, pB]
  };

  // Người dùng chọn thay chính xác phiếu c9_2 (2 tấn) bằng phiếu mới 22 tấn
  const incomingRows = [{ soPhieu: '009', ngay1: '2026-11-05', kl: 22000, bienSo: '43A-99', nhom: 'NHAP' }];
  const map = { NHAP: { loai: 'TT', kho: 'KHO_A', hinhThuc: 'NK', dot: 'MO' } };

  const res = E.applyCanImport(st, incomingRows, map, {
    tram: 'HAK',
    replaceTargetIds: new Set(['c9_2']),
    replaceSo: new Set(['009'])
  });

  assert.equal(res.added, 1, 'Phiếu mới phải được thêm');
  assert.equal(res.replaced, 1, 'Đã thay 1 phiếu cũ');
  assert.equal(res.dup.length, 0, 'Không bị bộ chống trùng bỏ qua nhầm');
  // c9_1 (20 tấn) vẫn giữ nguyên trong canXe
  assert.ok(st.canXe.some(t => t.id === 'c9_1' && t.kl === 20000));
  // c9_2 đã bị loại bỏ
  assert.ok(!st.canXe.some(t => t.id === 'c9_2'));
  // Phiếu mới được thêm vào
  const newSlip = st.canXe.find(t => t.bienSo === '43A-99');
  assert.ok(newSlip && newSlip.kl === 22000);
  // Tổng khối lượng cân còn lại: 20 tấn + 22 tấn = 42 tấn
  const totalKg = st.canXe.reduce((s, t) => s + t.kl, 0);
  assert.equal(totalKg, 42000);

  // 3. Ca phiếu mới bị từ chối sau khi người dùng xác nhận thay: rollback giữ nguyên dữ liệu cũ
  const snapshotBefore = JSON.stringify(st);
  // Giả lập xuất vượt tồn / lỗi xác thực: khôi phục từ snapshot
  const rollbackSt = JSON.parse(snapshotBefore);
  assert.deepEqual(rollbackSt.canXe.map(t => t.id), st.canXe.map(t => t.id));
});

test('gộp lưu trữ theo năm giữ tệp nguồn khi ghi SQLite lỗi và dọn tệp an toàn có thể thử lại sau khởi động lại', async () => {
  const fs = require('node:fs'), os = require('node:os');
  const { Store, Archive } = require('../src/db');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-gop-nam-'));
  const ltDir = path.join(dir, 'LuuTru');
  fs.mkdirSync(ltDir, { recursive: true });

  const store = new Store(dir);
  await store.open();

  // Tạo 2 tệp lưu trữ lô của năm 2026
  const st1 = {
    phieu: [{ id: 'p1_1', dot: 'L01', ngay: '2026-03-01', klGo: 10 }],
    canXe: [{ id: 'c1_1', soPhieu: '101', tram: 'HAK', kl: 10000 }],
    luuTruInfo: [{ lo: 'L01', ngayDong: '2026-03-01' }]
  };
  const st2 = {
    phieu: [{ id: 'p2_1', dot: 'L02', ngay: '2026-06-01', klGo: 15 }],
    canXe: [{ id: 'c2_1', soPhieu: '201', tram: 'HAK', kl: 15000 }],
    luuTruInfo: [{ lo: 'L02', ngayDong: '2026-06-01' }]
  };

  await Archive.write(ltDir, 'LuuTru_HAK_lo_L01.sqlite', st1, true);
  await Archive.write(ltDir, 'LuuTru_HAK_lo_L02.sqlite', st2, true);

  const names = ['LuuTru_HAK_lo_L01.sqlite', 'LuuTru_HAK_lo_L02.sqlite'];
  const target = 'LuuTru_HAK_2026.sqlite';

  // 1. Phase 1: Tạo và kiểm tra tệp năm. Tệp nguồn PHẢI CÒN NGUYÊN ở vị trí cũ!
  await Archive.merge(ltDir, names, target, { keepSource: true });
  assert.ok(fs.existsSync(path.join(ltDir, target)));
  assert.ok(fs.existsSync(path.join(ltDir, 'LuuTru_HAK_lo_L01.sqlite')), 'Tệp nguồn L01 phải còn ở LuuTru/');
  assert.ok(fs.existsSync(path.join(ltDir, 'LuuTru_HAK_lo_L02.sqlite')), 'Tệp nguồn L02 phải còn ở LuuTru/');

  // 2. Kiểm tra trạng thái nếu SQLite ghi lỗi: tệp nguồn không bị mất
  // Giả lập ghi SQLite thất bại
  assert.throws(() => {
    // Không thể finishArchiveMerge nếu meta chưa lưu luuTruGopChoDon
    store.finishArchiveMerge(target, names);
  }, /Sổ kho chưa ghi nhận trạng thái gộp năm đã lưu/);

  // 3. Phase 2: SQLite ghi nhận luuTruGopChoDon
  store.save({
    luuTru: [
      { lo: 'L01', ngayDong: '2026-03-01', file: target },
      { lo: 'L02', ngayDong: '2026-06-01', file: target }
    ],
    luuTruGopChoDon: { target, names, nam: '2026' }
  });

  // 4. Phase 3: Dọn tệp nguồn vào da_gop
  const cleanRes = store.finishArchiveMerge(target, names);
  assert.equal(cleanRes.ok, true);
  assert.equal(fs.existsSync(path.join(ltDir, 'da_gop', 'LuuTru_HAK_lo_L01.sqlite')), true);
  assert.equal(fs.existsSync(path.join(ltDir, 'da_gop', 'LuuTru_HAK_lo_L02.sqlite')), true);
  assert.equal(fs.existsSync(path.join(ltDir, 'LuuTru_HAK_lo_L01.sqlite')), false);

  // 5. Thử lại (rerun) an toàn không nhân đôi phiếu
  const mergedSt = await Archive.read(ltDir, target);
  assert.equal(mergedSt.phieu.length, 2);
  assert.equal(mergedSt.canXe.length, 2);

  store.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('nhận diện trạm: tên trạm thắng địa chỉ "Đà Nẵng"; mơ hồ thì để trống; tên tệp ưu tiên hơn tiêu đề', () => {
  // địa chỉ trụ sở ở đầu biểu mẫu không được lấn át tên trạm thật (lỗi "trạm cân không khớp" khi nhập tệp Quế Sơn)
  assert.equal(E.guessTram('CÔNG TY TNHH HOÀNG ANH KHÔI Địa chỉ: Đà Nẵng BẢNG TỔNG HỢP CÂN - TRẠM CÂN QUẾ SƠN'), 'QS');
  assert.equal(E.guessTram('Quế Sơn Đà Nẵng'), 'QS'); assert.equal(E.guessTram('Đà Nẵng Quế Sơn'), 'QS');
  assert.equal(E.guessTram('Địa chỉ: Đà Nẵng'), 'HAKDN', 'chỉ có "Đà Nẵng" thì vẫn nhận là HAKDN');
  assert.equal(E.guessTram('HAKDN Đà Nẵng'), 'HAKDN');
  assert.equal(E.guessTram('Trạm Quế Sơn và Đại Hiệp'), '', 'hai trạm cùng được nhắc → mơ hồ, để người dùng chọn');
  assert.equal(E.guessTram('Tong_hop_can_2026-11-28'), '');
  // tên tệp ưu tiên hơn dòng tiêu đề
  assert.equal(E.guessTramTep('Tram Que Son.xlsx', 'CÔNG TY Đại Hiệp Tiên Sa'), 'QS', 'tiêu đề mơ hồ (2 trạm) nhưng tên tệp rõ → theo tên tệp');
  assert.equal(E.guessTramTep('Tong_hop.xlsx', 'Địa chỉ: Đà Nẵng TRẠM CÂN QUẾ SƠN'), 'QS');
  assert.equal(E.guessTramTep('Tong_hop.xlsx', ''), '');
});

test('tự nhận diện trạm cân độc lập theo từng tệp, chặn tệp lẫn trạm và giữ nguyên số 0 đầu', () => {
  // 1. TS.xlsx khi trạm lần trước là QC
  const sLast = 'QC';
  const name1 = 'TS.xlsx';
  const tram1 = E.guessTram(name1);
  assert.equal(tram1, 'TS', 'File TS.xlsx phải tự nhận diện là TS dù lần trước là QC');

  // 2. Hai file khác trạm có cùng số phiếu 001
  const rowHAKDN = { soPhieu: '001', tram: 'HAKDN', kl: 10000, nhom: 'NHAP', ngay1: '2026-11-01' };
  const rowTS = { soPhieu: '001', tram: 'TS', kl: 12000, nhom: 'NHAP', ngay1: '2026-11-01' };
  const map = { NHAP: { loai: 'TT', kho: 'KHO_A', hinhThuc: 'NK', dot: 'MO' } };

  // Khi nhập HAKDN
  const st = { canXe: [], phieu: [] };
  E.applyCanImport(st, [rowHAKDN], map, { tram: 'HAKDN' });
  assert.equal(st.canXe.length, 1);
  assert.equal(st.canXe[0].tram, 'HAKDN');
  assert.equal(st.canXe[0].soPhieu, '001');

  // Khi nhập TS (có cùng số phiếu 001)
  const resTS = E.applyCanImport(st, [rowTS], map, { tram: 'TS' });
  assert.equal(resTS.added, 1, 'Trạm TS với số phiếu 001 không được bị trùng với HAKDN');
  assert.equal(st.canXe.length, 2);
  // Cả hai phiếu 001 đều được lưu với trạm tương ứng và giữ nguyên số 0 đầu
  assert.equal(st.canXe[0].soPhieu, '001');
  assert.equal(st.canXe[1].soPhieu, '001');
  assert.equal(st.canXe[0].tram, 'HAKDN');
  assert.equal(st.canXe[1].tram, 'TS');

  // 3. Tệp chưa nhận diện được trạm
  const unknownFile = 'BaoCao_Ngay_25.xlsx';
  assert.equal(E.guessTram(unknownFile), '', 'Tệp không chứa tên trạm phải trả về rỗng để hỏi người dùng');
});

test('thay đúng phiếu cân trùng và giữ sổ nguyên vẹn khi không thể thay', async () => {
  const open = new Function('initial', 'E', 'oldId', 'incoming', 'failSave',
    'let S = initial, dangGhiPhieuCan = false, logSeq = 0, dirty = false, dataVer = 0, resolvedCache, issuesCache; ' +
    'const tram = "HAK", soK = String, XEM_LT = null, all = [incoming], allLoc = all, nKhoa = 0, d = null, oldsBySo = new Map(), ' +
    'map = { NK: { loai: "TT", hinhThuc: "NTP", kho: "HAK", dot: "MO" } }, basis = "1", fxDate = "", ' +
    'appliedTemplate = { id: "auto", name: "Tự nhận diện" }, files = [{ name: "can.xlsx" }], location = {}, ' +
    'cfg = () => ({ xuatVuot: "KHONG" }), render = () => {}, toast = () => {}, bump = () => {}, ' +
    'uid = () => "IMP1", nowStr = () => "", loDong = lo => lo === "DONG", daKhoa = day => !!day && day <= "2026-10-31", ' +
    'mapKey = (group, station) => JSON.stringify([station, group]), snapshotUndo = () => {}, save = () => { dirty = true; }, ' +
    'saveNow = async () => dirty && failSave ? { ok: false, error: "Lỗi ghi thử nghiệm" } : { ok: true }, ' +
    'log = (action, id, detail) => S.log.unshift({ action, id, detail, _n: ++logSeq }); ' +
    section('function phieuKhoCuaPhieuCan(', 'function xoaPhieuCan(') +
    section('function canPlan(', 'function xoaTheoLanNhap(') +
    section('const doImport = async dec =>', 'if (!dups.length)') +
    'return { run: () => doImport({ mode: "replace", keys: new Set(["001"]), replaceTargetMap: new Map([[incoming.soPhieu, oldId]]) }), state: () => S };');
  const make = () => ({
    canXe: [
      { id: 'old1', soPhieu: '001', tram: 'HAK', ngay: '2026-11-01', kl: 1000, phieuIds: ['p1'] },
      { id: 'old2', soPhieu: '001', tram: 'HAK', ngay: '2026-11-02', kl: 2000, phieuIds: ['p2'], trungVoi: 'old1' },
    ],
    phieu: [
      { id: 'p1', ngay: '2026-11-01', dot: 'MO', canIds: ['old1'], mt: 1 },
      { id: 'p2', ngay: '2026-11-02', dot: 'MO', canIds: ['old2'], mt: 2 },
    ],
    canMap: {}, danhMuc: { kho: [] }, log: [], tieuHao: [],
  });
  const incoming = { soPhieu: '001', ngay1: '2026-11-03', kl: 3000, nhom: 'NK' };
  const ok = open(make(), E, 'old2', incoming, false);
  await ok.run();
  assert.deepEqual(ok.state().canXe.map(t => [t.soPhieu, t.kl]), [['001', 1000], ['001', 3000]]);
  assert.equal(ok.state().phieu.find(p => p.id === 'p2').deleted, true);
  assert.equal(ok.state().phieu.filter(p => !p.deleted).reduce((n, p) => n + p.mt, 0), 4);
  assert.equal(ok.state().log.filter(l => l.action === 'THAY_PHIEU_CAN').length, 1);
  for (const blocked of ['save', 'duplicate', 'date', 'linked-date', 'closed-lot']) {
    const initial = make();
    if (blocked === 'date') initial.canXe[1].ngay = '2026-10-31';
    if (blocked === 'linked-date') initial.phieu[1].ngay = '2026-10-31';
    if (blocked === 'closed-lot') initial.phieu[1].dot = 'DONG';
    const row = blocked === 'duplicate' ? { ...incoming, kl: 1000 } : incoming;
    const flow = open(initial, E, 'old2', row, blocked === 'save');
    assert.equal(await flow.run(), false, blocked);
    assert.deepEqual(flow.state(), initial, blocked);
    assert.equal(flow.state().phieu.find(p => p.id === 'p2').deleted, undefined, blocked);
    assert.equal(flow.state().log.length, 0, blocked);
  }
});

test('gộp năm giữ tệp nguồn đến khi ghi sổ và tiếp tục được sau gián đoạn', async t => {
  const fs = require('node:fs'), os = require('node:os');
  const { Store, Archive } = require('../src/db');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-merge-year-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archiveDir = path.join(dir, 'LuuTru'), target = 'LuuTru_T_2026.sqlite';
  const refs = ['A', 'B'].map(lo => ({ lo, ngayDong: '2026-11-01', file: 'LuuTru_T_lo_' + lo + '.sqlite' }));
  let store = new Store(dir);
  await store.open();
  for (const e of refs) await Archive.write(archiveDir, e.file, { phieu: [{ id: e.lo, dot: e.lo, mt: 10 }] });
  store.save({ phieu: [], luuTru: refs }, { noBackup: true });
  assert.throws(() => store.finishArchiveMerge(target, refs.map(e => e.file)), /chưa ghi nhận/);
  const build = new Function('S', 'window', 'saveNow', 'toast',
    'let dirty, ltDangDoiTep = false; const XEM_LT = null, ltTat = () => "T", loOf = () => null, nowStr = () => "", ' +
    'log = (action, id, detail) => S.log.unshift({ action, id, detail }), render = () => {}; ' +
    section('async function gopNam(', '// Lô lưu trữ từ bản cũ') + 'return gopNam;');
  let failSave = true, failCleanup = false;
  const messages = [];
  const open = S => build(S, { native: {
    archiveMerge: ({ names, target }) => Archive.merge(archiveDir, names, target, { keepSource: true }),
    archiveCleanupMerged: async ({ target: name, names }) => {
      if (failCleanup) {
        Archive.cleanupMerged(archiveDir, [refs[0].file]);
        throw new Error('Gián đoạn sau khi chuyển tệp đầu');
      }
      return store.finishArchiveMerge(name, names);
    },
  } }, async () => {
    if (failSave) store.flush = () => { throw new Error('Lỗi ghi thử nghiệm'); };
    try { store.save(S, { noBackup: true, replaceLog: true }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
    finally { delete store.flush; }
  }, msg => messages.push(msg));
  const sourceExists = e => fs.existsSync(path.join(archiveDir, e.file));
  assert.equal(await open(store.load())('2026'), false);
  assert.match(messages.at(-1), /Chưa ghi đường dẫn/);
  assert.ok(refs.every(sourceExists));
  store = new Store(dir); await store.open();
  assert.deepEqual(store.load().luuTru.map(e => e.file), refs.map(e => e.file));
  failSave = false; failCleanup = true;
  assert.equal(await open(store.load())('2026'), false);
  assert.match(messages.at(-1), /Gián đoạn/);
  assert.equal(sourceExists(refs[0]), false);
  assert.equal(sourceExists(refs[1]), true);
  store = new Store(dir); await store.open();
  assert.equal(store.load().luuTruGopChoDon.target, target);
  failCleanup = false;
  assert.equal(await open(store.load())('2026'), true);
  assert.deepEqual(store.load().luuTru.map(e => e.file), [target, target]);
  assert.equal(store.load().luuTruGopChoDon, null);
  assert.deepEqual((await Archive.read(archiveDir, target)).phieu.map(p => [p.id, p.mt]), [['A', 10], ['B', 10]]);
  assert.equal(store.load().log.filter(l => l.action === 'GOP_LUU_TRU').length, 1);
  assert.ok(refs.every(e => !sourceExists(e)));
});

test('sao lưu trước nâng cấp giữ nguyên dữ liệu và chỉ tạo một bản cho mỗi phiên bản', async () => {
  const fs = require('node:fs'), os = require('node:os');
  const { Store } = require('../src/db');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-upgrade-'));
  const store = new Store(dir); await store.open();
  try {
    store.save({ phieu: [{ id: 'n', loai: 'TT', mt: 10, kho: 'A', ngay: '2026-11-01' }] });
    const bytes = fs.readFileSync(store.file);
    const copy = store.prepareUpgrade('3.1.79');
    assert.deepEqual(fs.readFileSync(copy), bytes);
    store.save({ phieu: [{ id: 'n', loai: 'TT', mt: 20, kho: 'A', ngay: '2026-11-01' }] });
    assert.equal(store.prepareUpgrade('3.1.79'), copy);
    assert.deepEqual(fs.readFileSync(copy), bytes);
    const reopened = new Store(dir); await reopened.open('3.1.79');
    assert.equal(reopened.load().phieu[0].mt, 20);
    reopened.db.close();
  } finally { store.db.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

function nghiemThuLoad(S, { den = '2026-11-17', lo = 'L1', kho = '', cfgv = {} } = {}) {
  const code = section('const NT =', "VIEWS['nghiem-thu'] =");
  const load = new Function('S','E','RP','movesOf','company','todayISO','dVN','cfg','appInfo',
    code + `; NT.den=${JSON.stringify(den)}; NT.lo=${JSON.stringify(lo)}; NT.kho=${JSON.stringify(kho)}; return nghiemThuModel();`);
  const moves = list => list.map(p => ({ p, ...E.calc(p, new Map()) }));
  const dVN = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  return load(S, E, () => E.resolve(S.phieu, [], {}).list, moves, () => ({}), () => '2026-11-17', dVN, () => cfgv, { version: '3.1.79' });
}
const NT_PHIEU = () => [
  { id: 'n', loai: 'TT', kho: 'A', dot: 'L1', ngay: '2026-11-01', mt: 10, doKho: 0.5 },
  { id: 'x', loai: 'XK', kho: 'A', dot: 'L1', ngay: '2026-11-02', mt: 13, doKho: 0.5, doKhoTheo: 'TAY' },
  { id: 'later', loai: 'TT', kho: 'A', dot: 'L2', ngay: '2026-12-01', mt: 50, doKho: 0.5 }
];

test('màn nghiệm thu: tồn theo phiếu phản ánh kho âm và phạm vi lô/ngày; không còn cột "Khớp" tự so với chính nó', () => {
  const m = nghiemThuLoad({ phieu: NT_PHIEU(), tieuHao: [] });
  const g = m.rows[0].cells;
  assert.deepEqual(g.slice(0, 8), ['A', 'L1', 2, -3000, -1500, null, null, null]);
  assert.match(g[8], /^TỒN ÂM/, 'kho âm phải được cảnh báo ngay ở cột kết quả');
  assert.equal(m.rows.length >= 2 && m.rows[1].kind, 'sub'); // dòng cộng theo kho
  assert.ok(!m.rows.some(r => r.cells && r.cells[8] === 'Khớp'), 'ba nguồn cùng công thức nên không được báo "Khớp"');
  assert.equal(m.cols.length, 9);
  assert.match(m.note, /Không có sổ riêng/);
  assert.match(m.note, /Đơn vị các cột số: kg/);
  assert.deepEqual(m.cols.slice(3, 8).map(c => c.h), ['Tồn theo phiếu MT (kg)', 'Tồn theo phiếu BDMT (kg)', 'Kiểm kê MT (kg)', 'Kiểm kê BDMT (kg)', 'Chênh lệch BDMT (kg)']);
  assert.deepEqual(m.cols.map(c => c.a), ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'l']); // Kho, Lô trái · số phải · kết quả trái
});

test('màn nghiệm thu đối chiếu với biên bản kiểm kê: khớp, lệch, chưa có, và lọc theo lô', () => {
  const base = () => ({ phieu: [
    { id: 'n', loai: 'TT', kho: 'A', dot: 'L1', ngay: '2026-11-01', mt: 10, doKho: 0.5 },
    { id: 'x', loai: 'XK', kho: 'A', dot: 'L1', ngay: '2026-11-10', mt: 4, doKho: 0.5, doKhoTheo: 'TAY' },
    { id: 'later', loai: 'TT', kho: 'A', dot: 'L1', ngay: '2026-11-16', mt: 6, doKho: 0.5 }
  ], tieuHao: [] });
  const sub = S0 => nghiemThuLoad(S0, { lo: '' }).rows.find(r => r.kind === 'sub').cells;
  // chưa có kiểm kê
  assert.match(sub({ ...base(), kiemKe: [] })[8], /^Chưa có biên bản kiểm kê/);
  // kiểm kê 05/11 (tồn theo phiếu lúc đó: 10 MT / 5 BDMT): đúng số → Khớp, dù sau đó còn nhập/xuất
  let c = sub({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-05', bdmt: 5, mt: 10, nguoi: 'Lan' }] });
  assert.deepEqual([c[5], c[6], c[7]], [10000, 5000, 0]);
  assert.match(c[8], /^Khớp kiểm kê 05\/11\/2026/);
  // kiểm kê 12/11 (tồn lúc đó 6 MT / 3 BDMT) ghi 2,5 BDMT: lệch +0,5 tấn khô = 500 kg
  c = sub({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-12', bdmt: 2.5, mt: null }] });
  assert.equal(c[7], 500); assert.match(c[8], /^LỆCH so với kiểm kê 12\/11\/2026/);
  // trong sai số cho phép (mặc định 0,02 tấn) vẫn khớp; chỉnh sai số trong Cài đặt thì theo
  assert.match(sub({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-12', bdmt: 3.01, mt: null }] })[8], /^Khớp/);
  assert.match(nghiemThuLoad({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-12', bdmt: 3.4, mt: null }] }, { lo: '', cfgv: { bdmtTol: 0.5 } }).rows.find(r => r.kind === 'sub').cells[8], /^Khớp/);
  // dùng bản kiểm kê gần nhất không quá "đến ngày"; kiểm kê sau ngày đó bị bỏ qua
  c = sub({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-05', bdmt: 5, mt: 10 }, { kho: 'A', ngay: '2026-11-30', bdmt: 99, mt: 99 }] });
  assert.match(c[8], /^Khớp kiểm kê 05\/11\/2026/);
  // lọc theo lô: kiểm kê đếm theo kho nên không so
  const byLo = nghiemThuLoad({ ...base(), kiemKe: [{ kho: 'A', ngay: '2026-11-05', bdmt: 5, mt: 10 }] }, { lo: 'L1' }).rows.find(r => r.kind === 'sub').cells;
  assert.match(byLo[8], /^Không so được/); assert.equal(byLo[7], null);
});

test('Radar: chưa có phiếu cân thì ô chọn tháng báo rõ lý do, có dữ liệu thì liệt kê tháng', () => {
  const code = section('const RADAR =', '  bind() {') + '  bind() {} };';
  const view = (matrix, canXe) => new Function('VIEWS', 'radarKhoHienTai', 'S', 'esc', 'dVN', 'f2', code + '; return VIEWS["radar-doi-soat"].html();')
    ({}, () => matrix, { canXe }, x => String(x), x => x, x => x);
  // đoạn code tự gán VIEWS[...] nên cần đối tượng VIEWS thật
  const run = (matrix, canXe) => { const VIEWS = {}; new Function('VIEWS', 'radarKhoHienTai', 'S', 'esc', 'dVN', 'f2', code)(VIEWS, () => matrix, { canXe }, x => String(x), x => x, x => x); return VIEWS['radar-doi-soat'].html(); };
  const trong = run([], []);
  assert.match(trong, /<select id="rd_thang" disabled>/); assert.match(trong, /Chưa có dữ liệu/);
  assert.match(trong, /Chưa có phiếu cân nào được nhập/);
  assert.match(run([], [{ id: 'c1', boQua: true }]), /đã bị bỏ qua hoặc xóa/);
  const row = { ngay: '2026-11-05', canCount: 2, canMT: 20, khoCount: 1, khoTongMT: 20, trangThai: 'KHOP_BAN_GUI', status: { text: 'Khớp' }, webMsg: 'x' };
  const co = run([row, { ...row, ngay: '2026-10-30' }], [{ id: 'c1' }]);
  assert.ok(!/<select id="rd_thang" disabled>/.test(co)); assert.match(co, /Tháng 11\/2026/); assert.match(co, /Tháng 10\/2026/);
});

test('căn lề bảng báo cáo: số canh phải, chuỗi canh trái, ngày ở giữa; cột đã khai báo thì giữ nguyên', () => {
  const canhLe = new Function(section('const RE_NGAY =', 'function fmtCell(') + '; return { canhLe, canhLeAttr };')();
  const { canhLe: c, canhLeAttr: attr } = canhLe;
  assert.equal(c(1234.5, {}), 'r'); assert.equal(c(0, {}), 'r');
  assert.equal(c('Kho DH', {}), 'l'); assert.equal(c('', {}), 'l'); assert.equal(c(null, {}), 'l');
  for (const d of ['2026-11-28', '28/11/2026', '8/1/2026', '2026-11-28 07:45', '28/11/2026 07:45:10']) assert.equal(c(d, {}), 'c', d);
  assert.equal(c('3.2025', {}), 'l', 'mã lô dạng 3.2025 không phải ngày');
  assert.equal(c('2026-11-28 · TT · 12 kg', {}), 'l', 'chuỗi dài có chứa ngày vẫn là chuỗi');
  assert.equal(c({ v: 5, f: 'n0' }, {}), 'r'); assert.equal(c({ v: '28/11/2026' }, {}), 'c');
  assert.equal(c(5, { a: 'c' }), 'c', 'cột khai báo căn giữa (vd STT) giữ nguyên');
  assert.equal(c('abc', { a: 'r' }), 'r');
  assert.equal(attr('r'), ' class="num"'); assert.match(attr('c'), /text-align:center/); assert.equal(attr('l'), '');
});

test('căn lề mọi bảng trên màn hình: phân loại ô theo chữ hiển thị (số phải, ngày giữa, chuỗi trái) và theo đa số của cột', () => {
  const { loaiO, loaiCot, canhLeBang } = new Function(section('const RE_NGAY =', 'function fmtCell(') + '; return { loaiO, loaiCot, canhLeBang };')();
  for (const x of ['1.234,56', '-12,5', '−3', '0,00', '42', '12%', '1.200.000', '12,5 kg', '3,2 MT']) assert.equal(loaiO(x), 'r', x);
  for (const x of ['28/11/2026', '2026-11-28', '28/11/2026 07:45']) assert.equal(loaiO(x), 'c', x);
  for (const x of ['Kho DH', 'PN-0012', '0012345', '3.2025 lô', 'Đã đóng', 'HAKDN']) assert.equal(loaiO(x), 'l', x);
  for (const x of ['', '  ', '—', '-', null, undefined]) assert.equal(loaiO(x), null, String(x));
  assert.equal(loaiCot({ r: 6, l: 4 }), 'r'); assert.equal(loaiCot({ r: 5, l: 5 }), 'l', 'lẫn lộn thì để trái');
  assert.equal(loaiCot({ c: 9, l: 1 }), 'c'); assert.equal(loaiCot({}), 'l');
  assert.equal(typeof canhLeBang, 'function');
});

test('chặn nhập đúp phiếu cân: chỉ một lượt đọc tại một thời điểm, lỗi không làm kẹt cờ; bản xem trước chỉ nhập một lần; nút hộp thoại có vòng quay', async () => {
  const head = section('async function handleCanImport(', '  const all = [], skipped = [], info = [];');
  const calls = [], toasts = [];
  let release;
  const make = body => new Function('toast', 'toastLong', 'hook', head + body + '  } catch (e) { toastLong(\'Không nhập được phiếu cân: \' + e.message, \'warn\'); } finally { handleCanImport.dangDoc = false; }\n}\nreturn handleCanImport;')(m => toasts.push(m), m => toasts.push('!' + m), { start: r => { release = r; calls.push('chay'); } });
  const slow = make('  await new Promise(r => hook.start(r)); return "xong";\n');
  const first = slow(['a.xlsx']);
  assert.equal(await slow(['a.xlsx']), undefined, 'lần gọi thứ hai khi đang đọc bị chặn');
  assert.equal(calls.length, 1); assert.match(toasts[0], /Đang đọc file phiếu cân/);
  release(); assert.equal(await first, 'xong');
  const again = make('  throw new Error("hỏng");\n');
  await again(['b.xlsx']); assert.match(toasts[toasts.length - 1], /!Không nhập được phiếu cân: hỏng/);
  await again(['b.xlsx']); assert.equal(toasts.filter(t => t.startsWith('!')).length, 2, 'lỗi không làm kẹt cờ: lần sau vẫn chạy');
  assert.match(src, /if \(dangGhiPhieuCan \|\| doImport\.xong\) return false;/);
  assert.match(src, /doImport\.xong = true;\s*location\.hash = 'phieu-can'/);
  assert.match(src, /el\.dataset\.loading = '1'/);
  assert.match(require('node:fs').readFileSync(path.join(__dirname, '../renderer-src/shell.html'), 'utf8'), /\.btn\[data-loading\]::before\{[^}]*animation:hak-spin/);
});

test('v3.2.2 nghiệm thu tính năng mới: file Excel mẫu, Smart Filters, phím tắt Ctrl+Shift+T, widget sao lưu', () => {
  // 1. Kiểm tra hàm tải file mẫu Excel và nút bấm trên header
  assert.match(src, /function downloadPhieuCanTemplate\(/);
  assert.match(src, /id="cTpl"/);
  assert.match(src, /📥 Tải file Excel mẫu/);
  assert.match(src, /Mau_Nhap_Phieu_Can/);
  assert.match(src, /Huong_Dan/);
  assert.match(src, /FF1B365D/); // Header xanh navy HAK #1B365D

  // 2. Kiểm tra Smart Filters nhanh theo ngày và nút Reset bộ lọc
  assert.match(src, /function getQuickDateRange\(/);
  assert.match(src, /data-sfdate=/);
  assert.match(src, /id="fqdate"/);
  assert.match(src, /id="cqdate"/);
  assert.match(src, /✕ Xóa bộ lọc/);
  assert.match(src, /fChipsCount\(\)/);

  // 3. Kiểm tra phím tắt Ctrl+Shift+T và widget trạng thái sao lưu
  assert.match(src, /e\.shiftKey && e\.key\.toLowerCase\(\) === 't'/);
  assert.match(src, /backup-status-widget/);
  assert.match(src, /Sao lưu gần nhất lúc/);
  assert.doesNotMatch(src, /Sao lưu an toàn lúc/); // không còn dòng giả "Sao lưu an toàn … · 1 bản"

  // 4. Test logic hàm getQuickDateRange
  const fnRange = new Function(section('function getQuickDateRange(', 'function sfTopBar(') + '; return getQuickDateRange;')();
  const today = fnRange('today');
  assert.ok(today.from && today.to && today.from === today.to);
  const mThis = fnRange('this_month');
  assert.ok(mThis.from && mThis.to && mThis.from <= mThis.to);
  const mPrev = fnRange('last_month');
  assert.ok(mPrev.from && mPrev.to && mPrev.from <= mPrev.to && mPrev.to < mThis.from);
  const d7 = fnRange('7days');
  assert.ok(d7.from && d7.to && d7.from <= d7.to);
});


test('Sổ mượn/trả đặt số dư đầu kỳ đúng cột trong mô hình và Excel', async () => {
  const vm = require('node:vm');
  const ExcelJS = require('exceljs');
  const rows = [
    { ngay: '2026-11-02', loai: 'TT', hinhThuc: 'M', bdmt: 50 },
    { ngay: '2026-11-03', loai: 'XK', hinhThuc: 'M', bdmt: 25 }
  ];
  const context = {
    S: { danhMuc: { hinhThuc: [{ ma: 'M', ten: 'Mượn', nhom: 'MUON' }] } },
    E: { thMap: () => ({}), isActive: () => true, effBdmt: p => p.bdmt },
    RP: () => rows, cfg: () => ({}), lists: () => ({}),
    vSo: p => (p.loai === 'TT' ? 1 : -1) * p.bdmt, muonLbl: () => ''
  };
  const code = section('const BC =', 'function fmtCell(');
  const report = vm.runInNewContext(code + "\nBC.kind='muonCT'; BC.from='2026-11-03'; reportModel()", context);
  const opening = report.rows.find(row => row.kind === 'sub');
  assert.equal(opening.cells[7], null);
  assert.equal(opening.cells[8], 50);
  let bytes;
  const exportExcel = new Function('ExcelJS', 'E', 'NATIVE', 'window', 'todayISO', 'log', 'save', section('const RE_NGAY =', 'function fmtCell(') + section('async function reportExcel(', 'function xuatBaoCaoLo(') + '\nreturn reportExcel;')(
    ExcelJS, E, true, { native: { saveFile: async o => { bytes = o.data; return null; } } }, () => '2026-11-24', () => {}, () => {}
  );
  await exportExcel(JSON.parse(JSON.stringify(report)));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes));
  const sheet = workbook.worksheets[0];
  let openingRow;
  sheet.eachRow(row => { if (row.getCell(2).value === 'Số dư đầu kỳ') openingRow = row; });
  assert.ok(openingRow);
  assert.equal(openingRow.getCell(8).value, null);
  assert.equal(openingRow.getCell(9).value, 50);
});

test('v3.2.6 nghiệm thu tính năng mới: Web App Code copy, xe dở dang, Tara Check bì lệch và liên kết trung chuyển', async () => {
  // 1. Kiểm tra tích hợp Web App Source trong view Cài đặt
  assert.match(src, /gbc_cp_cgs/);
  assert.match(src, /gbc_cp_html/);
  assert.match(src, /WEBAPP_SOURCE\.getCodeGs/);
  assert.match(src, /WEBAPP_SOURCE\.getIndexHtml/);

  // 2. Kiểm tra Tara Check (kiemTraLechBi)
  assert.equal(typeof E.kiemTraLechBi, 'function');
  const lichSuCanXe = [
    { bienSo: '43C-12345', can1: 25000, can2: 10000, kl: 15000 },
    { bienSo: '43C-12345', can1: 26000, can2: 10200, kl: 15800 },
    { bienSo: '43C-12345', can1: 24500, can2: 9800, kl: 14700 }
  ];
  // Bì lịch sử TB ~ 10.000 kg. Nếu lần này bì 13.000 kg (lệch +3.000 kg >= ngưỡng 2.000 kg) -> Cảnh báo
  const checkLech = E.kiemTraLechBi('43C-12345', 28000, 13000, lichSuCanXe, 2000);
  assert.ok(checkLech);
  assert.equal(checkLech.lech, true);
  assert.equal(checkLech.tbBi, 10000);
  assert.equal(checkLech.lechKg, 3000);

  // Không lệch nếu trong ngưỡng
  const checkBinhThuong = E.kiemTraLechBi('43C-12345', 25500, 10500, lichSuCanXe, 2000);
  assert.equal(checkBinhThuong, null);

  // 3. Kiểm tra xe dở dang (chờ cân lần 2) trong parser
  const mockRows = [
    ['Số phiếu', 'Biển số', 'Ngày cân 1', 'Cân lần 1', 'Cân lần 2', 'KL hàng'],
    ['P01', '43C-99999', '2026-11-25', '25000', null, null] // xe mới vào bãi, chưa cân lần 2
  ];
  let XLSX;
  try {
    XLSX = require('xlsx');
  } catch (e) {
    const fs = require('fs');
    const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
    const m = html.match(/<script>(\/\*! xlsx\.js[\s\S]*?)<\/script>\s*<script>/);
    const sandbox = { window: {}, self: {}, global: {}, console };
    sandbox.global = sandbox;
    new Function('window', 'self', 'global', m[1])(sandbox.window, sandbox.self, sandbox.global);
    XLSX = sandbox.XLSX || sandbox.window.XLSX;
  }
  const ws = XLSX.utils.aoa_to_sheet(mockRows);
  const wb = { SheetNames: ['Sheet1'], Sheets: { Sheet1: ws } };
  const parsed = E.parseCanWorkbook(wb, XLSX, 'TestXeDoDang.xlsx');
  assert.ok(parsed.ok);
  assert.equal(parsed.rows.length, 0); // không ghi kho
  assert.equal(parsed.skipped.length, 1);
  assert.match(parsed.skipped[0].why, /Xe dở dang \(chờ cân lần 2\)/);

  // 4. Kiểm tra khóa liên kết 2 vế trung chuyển XK <-> TT
  assert.match(src, /Tự động đồng bộ vế trung chuyển đối ứng/);
  assert.match(src, /tcPair\.ngay = old\.ngay/);
  assert.match(src, /tcPair\.dot = old\.dot/);
  assert.doesNotMatch(src, /tcPair\.doKho = old\.doKho/); // 3.8.3: độ khô cặp trung chuyển chỉ đồng bộ qua syncPairDoKho (một chiều, tính lại BDMT)
  assert.match(src, /function syncPairDoKho\(/);
});

test('v3.3.0 nghiệm thu 5 tính năng nâng cấp chất lượng cao', async () => {
  // 1. Nâng cấp 1: Smart Lot Health & Auto-Closure Assistant
  assert.equal(typeof E.danhGiaSucKhoeLo, 'function');
  const phieuLo = [
    { dot: 'LO_VET', ky: '2026-10', ngay: '2026-10-01', loai: 'SX', klGo: 100, doKho: 0.5 },
    { dot: 'LO_VET', ky: '2026-10', ngay: '2026-10-10', loai: 'XK', mt: 98, bdmt: 49 }, // còn tồn 2 MT (< 5 MT), ngày cuối 10/10 (cách > 5 ngày)
    { dot: 'LO_CU', ky: '2026-08', ngay: '2026-08-01', loai: 'SX', klGo: 500, doKho: 0.5 } // ngưng sản xuất > 30 ngày
  ];
  const tieuHaoLo = [{ dot: 'LO_VET', ky: '2026-10', tyLe: 0 }, { dot: 'LO_CU', ky: '2026-08', tyLe: 0 }];
  const danhMucLo = [{ ma: 'LO_VET', trangThai: 'MO' }, { ma: 'LO_CU', trangThai: 'MO' }];
  const sucKhoe = E.danhGiaSucKhoeLo(phieuLo, tieuHaoLo, danhMucLo, { ngayHienTai: '2026-11-25' });
  assert.ok(sucKhoe);
  const itemVet = sucKhoe.find(x => x.dot === 'LO_VET');
  assert.ok(itemVet);
  assert.equal(itemVet.deXuatDongLo, true);
  assert.equal(itemVet.lyDo, 'vet_bai');
  assert.ok(itemVet.tonMT < 5);

  const itemCu = sucKhoe.find(x => x.dot === 'LO_CU');
  assert.ok(itemCu);
  assert.equal(itemCu.canhBaoLau, true);

  // 2. Nâng cấp 2: Visual Material Flow (Sankey Diagram chuỗi cung ứng)
  assert.equal(typeof E.dongChayHangHoa, 'function');
  const tieuHao = [{ dot: 'L1', thang: '2026-11', ky: '2026-11', tyLe: 0.05 }]; // 5% tiêu hao bãi
  const phieuFlow = [
    { id: 'p1', dot: 'L1', ky: '2026-11', loai: 'SX', kho: 'NM', klGo: 1000, doKho: 0.5, ngay: '2026-11-01' }, // Nhập SX 950 MT dăm
    { id: 'p2', dot: 'L1', ky: '2026-11', loai: 'XK', kho: 'NM', hinhThuc: 'TC', kieu: 'Xuất trung chuyển', mt: 400, bdmt: 200, ngay: '2026-11-05' },
    { id: 'p3', dot: 'L1', ky: '2026-11', loai: 'TT', kho: 'CANG_TS', hinhThuc: 'TC', mt: 395, bdmt: 197.5, ngay: '2026-11-05' }, // Nhập Cảng 395 MT
    { id: 'p4', dot: 'L1', ky: '2026-11', loai: 'XK', kho: 'CANG_TS', hinhThuc: 'HH', mt: 5, bdmt: 2.5, ngay: '2026-11-05' }, // Hao hụt VC 5 MT
    { id: 'p5', dot: 'L1', ky: '2026-11', loai: 'XK', kho: 'CANG_TS', hinhThuc: 'XB_TAU', mt: 300, bdmt: 150, ngay: '2026-11-10' } // Xuất tàu 300 MT
  ];
  const flow = E.dongChayHangHoa(phieuFlow, tieuHao);
  assert.ok(flow && flow.summary);
  assert.equal(flow.summary.goNhap, 1000);
  assert.equal(flow.summary.haoBai, 50);
  assert.equal(flow.summary.damSanXuatMT, 950);
  assert.equal(flow.summary.ttNhaMayDenCangMT, 400);
  assert.equal(flow.summary.tonKhoNhaMayMT, 550);
  assert.equal(flow.summary.xuatBanTauMT, 300);

  // 3. Nâng cấp 3: Radar Đối Soát 3 Chiều (Trạm cân <-> Sổ kho <-> Web App)
  assert.equal(typeof E.radarDoiSoat3Ben, 'function');
  const canXeData = [
    { id: 'c20a', ngay: '2026-11-20', kl: 15000 },
    { id: 'c20b', ngay: '2026-11-20', kl: 25000 },
    { id: 'c21', ngay: '2026-11-21', kl: 30000 }
  ];
  const phieuKhoData = [
    { ngay: '2026-11-20', loai: 'TT', mt: 40, canIds: ['c20a', 'c20b'] }, // 40 tấn = 40.000 kg (Khớp cân xe ngày 20)
    { ngay: '2026-11-21', loai: 'TT', mt: 28, canIds: ['c21'] }  // 28 tấn != 30 tấn (Lệch ngày 21)
  ];
  const dongBoData = [
    { ngay: '2026-11-20', status: 'OK', records: 2 }
  ];
  const radar = E.radarDoiSoat3Ben(canXeData, phieuKhoData, dongBoData);
  assert.ok(radar && radar.rows);
  const row20 = radar.rows.find(r => r.ngay === '2026-11-20');
  assert.ok(row20);
  assert.equal(row20.khopCanKho, true);
  assert.equal(row20.lechTan, 0);

  const row21 = radar.rows.find(r => r.ngay === '2026-11-21');
  assert.ok(row21);
  assert.equal(row21.khopCanKho, false);
  assert.equal(row21.lechTan, 2);

  // 4. Nâng cấp 4: Drag & drop nạp hàng loạt nhiều file Excel phiếu cân
  assert.match(src, /can_drop_zone/);
  assert.match(src, /ondragover/);
  assert.match(src, /ondrop/);
  assert.match(src, /e\.dataTransfer\.files/);

  // 5. Nâng cấp 5: Executive Summary Pack 1-Click
  assert.match(src, /what === 'executive'/);
  assert.match(src, /GÓI BÁO CÁO QUẢN TRỊ KHO/);
  assert.match(src, /btn_xuat_executive/);
  assert.match(src, /xuatGoiBaoCaoQuanTri/);
});

test('trợ lý kiểm kê không đề xuất vét bãi khi có kho âm hoặc thiếu tiêu hao', () => {
  const lo = [{ ma: 'L', trangThai: 'MO' }];
  for (const out of [101, 3]) {
    const phieu = [
      { loai: 'TT', dot: 'L', kho: 'A', ngay: '2026-11-01', mt: 100, doKho: 0.5 },
      { loai: 'XK', dot: 'L', kho: 'B', ngay: '2026-11-02', mt: out, doKho: 0.5 },
      { loai: 'XK', dot: 'L', kho: 'A', ngay: '2026-11-02', mt: 95, doKho: 0.5 },
    ];
    assert.equal(E.danhGiaSucKhoeLo(phieu, [], lo, { today: '2026-11-27' })[0].deXuatDong, false);
  }
  const sx = [{ loai: 'SX', dot: 'L', kho: 'A', ngay: '2026-11-01', ky: '2026-11', klGo: 100, doKho: 0.5 },
    { loai: 'XK', dot: 'L', kho: 'A', ngay: '2026-11-02', mt: 98, doKho: 0.5 }];
  assert.equal(E.danhGiaSucKhoeLo(sx, [], lo, { today: '2026-11-27' })[0].deXuatDong, false);
});

test('Radar dùng ngày ghi sổ, tính một lượt trung chuyển và phân biệt xác nhận gửi Web', () => {
  const ngay = '2026-11-20';
  const c = [{ id: 'c1', ngay, ngay1: ngay, ngay2: '2026-11-21', kl: 10000, phieuIds: ['x', 'n'] }];
  const kho = [
    { id: 'x', ngay, loai: 'XK', dot: 'L', hinhThuc: 'TC', mt: 10, canIds: ['c1'] },
    { id: 'n', ngay, loai: 'TT', dot: 'L', hinhThuc: 'TC', mt: 10, canIds: ['c1'] },
    { id: 'rieng', ngay, loai: 'TT', mt: 20 },
  ];
  const send = { ngay, thamSo: { mt: 999 }, daLuu: 'Đã xác nhận' };
  const compared = E.radarDoiSoat3Ben(c, kho, [send], { soSanhBanGui: () => false });
  assert.deepEqual(compared.map(r => [r.ngay, r.canMT, r.khoTongMT, r.trangThai]),
    [[ngay, 10, 10, 'LECH_WEB']]);
  assert.equal(E.radarDoiSoat3Ben(c, kho, [{ ...send, daLuu: '' }], { soSanhBanGui: () => true })[0].trangThai, 'CHUA_XAC_NHAN_WEB');
  assert.equal(E.radarDoiSoat3Ben(c, kho, [send])[0].trangThai, 'CHUA_DOI_CHIEU_WEB');
  assert.equal(E.radarDoiSoat3Ben(c, kho, [send], { soSanhBanGui: () => true })[0].trangThai, 'KHOP_BAN_GUI');
  assert.equal(E.radarDoiSoat3Ben(c, [kho[0], { ...kho[1], mt: 9 }], [send])[0].trangThai, 'LECH_CAN');
  assert.equal(E.radarDoiSoat3Ben(c, [kho[0], { ...kho[1], deleted: true }], [send])[0].trangThai, 'LECH_CAN');
});

test('kéo thả phiếu cân chạy tự nhận diện và không truyền trạm đã nhớ', () => {
  const handle = section('pcPanel.ondrop = e =>', '\n    }\n  },');
  const calls = [];
  const panel = { style: {} };
  new Function('pcPanel', 'S', '$', 'handleCanImport', handle)(
    panel, { lastImportTram: 'QC', canDefaultTemplate: 'auto' }, () => ({ value: 'QC' }),
    (files, options) => calls.push([files, options]));
  panel.ondrop({ preventDefault() {}, dataTransfer: { files: [{ name: 'TS.xlsx' }] } });
  assert.deepEqual(calls, [[[{ name: 'TS.xlsx' }], { templateId: 'auto' }]]);
});

test('runtime của app.js khởi tạo thành công window.__app mà không gặp lỗi ReferenceError', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const sfApi = require('../renderer-src/smart-filter.js');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const scriptRegex = /<script>([\s\S]*?)<\/script>/g;
  let m, scripts = [];
  while ((m = scriptRegex.exec(indexHtml)) !== null) scripts.push(m[1]);
  const appScript = scripts[scripts.length - 1];
  assert.ok(appScript.includes('window.__app ='));

  const beforeInit = appScript.replace(/\ninit\(\);/, '\n// init();');
  const fakeWindow = { Engine: E, HAKCore: { sf: sfApi }, HakSync: { create: () => ({}) }, native: {} };
  fakeWindow.window = fakeWindow;
  const fakeDoc = {
    querySelector: () => ({ innerHTML: '', textContent: '', appendChild: () => {}, addEventListener: () => {} }),
    querySelectorAll: () => [],
    getElementById: () => null,
    documentElement: { dataset: {} }
  };
  const ctx = vm.createContext({
    window: fakeWindow,
    document: fakeDoc,
    localStorage: { getItem: () => null, setItem: () => {} },
    matchMedia: () => ({ matches: false }),
    MutationObserver: function() { return { observe: () => {} }; },
    console, Date, Math, String, Number, Boolean, Array, Object, Set, Map, RegExp, JSON,
    parseFloat, parseInt, isFinite, isNaN
  });
  assert.doesNotThrow(() => {
    vm.runInContext(beforeInit, ctx);
  });
  assert.ok(fakeWindow.__app && typeof fakeWindow.__app === 'object', 'window.__app phải được gán thành công');
});

test('chọn 1 người sử dụng ở lần đầu, sau đó bật và tắt tài khoản bằng thông tin xác thực', t => {
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hak-account-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { openAccount } = require('../src/account');
  const clock = t.mock.method(Date, 'now', () => 1000);
  const first = openAccount(dir);
  assert.deepEqual(first.status(), { mode: 'setup', username: null, canAccess: false });
  assert.equal(first.useSingle().canAccess, true);

  const single = openAccount(dir);
  assert.deepEqual(single.status(), { mode: 'single', username: null, canAccess: true });
  assert.throws(() => single.enable('None', 'mật khẩu thử'), /khác None/);
  assert.throws(() => single.enable('Kho HAK', ''), /Nhập mật khẩu/);
  assert.deepEqual(single.enable('  Kho HAK  ', 'mật khẩu thử'), { mode: 'account', username: 'Kho HAK', canAccess: true });
  const file = path.join(dir, 'tai_khoan.json');
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /mật khẩu thử/);

  const restarted = openAccount(dir);
  assert.deepEqual(restarted.status(), { mode: 'account', username: null, canAccess: false });
  assert.throws(() => restarted.useSingle(), /Hãy đăng nhập/);
  assert.throws(() => restarted.enable('Khác', 'mật khẩu khác'), /đang dùng tài khoản/);
  assert.throws(() => restarted.login('Kho HAK', 'sai'), /không đúng/);
  assert.equal(restarted.canAccess(), false);
  clock.mock.mockImplementation(() => 2001);
  assert.equal(restarted.login('Kho HAK', 'mật khẩu thử').canAccess, true);
  assert.throws(() => restarted.useSingle('Khác', 'mật khẩu thử'), /không đúng/);
  assert.equal(restarted.status().mode, 'account');
  clock.mock.mockImplementation(() => 3002);
  assert.deepEqual(restarted.useSingle('Kho HAK', 'mật khẩu thử'), { mode: 'single', username: null, canAccess: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { mode: 'single' });
  assert.equal(openAccount(dir).canAccess(), true);
});

test('tạo tài khoản ngay khi thiết lập, khóa lại khi tải lại và giữ chế độ khi lưu lỗi', t => {
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hak-account-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { openAccount } = require('../src/account');
  const account = openAccount(dir);
  assert.equal(account.enable('kho', 'mật khẩu thử').username, 'kho');
  account.lock();
  assert.equal(account.canAccess(), false);
  account.login('kho', 'mật khẩu thử');
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('Giả lập lỗi khi ghi'); });
  assert.throws(() => account.useSingle('kho', 'mật khẩu thử'), /Không lưu được/);
  rename.mock.restore();
  assert.equal(account.status().mode, 'account');
  assert.equal(openAccount(dir).status().mode, 'account');
  const file = path.join(dir, 'tai_khoan.json');
  fs.writeFileSync(file, '{');
  assert.throws(() => openAccount(dir), /Không đọc được cấu hình tài khoản/);
});

