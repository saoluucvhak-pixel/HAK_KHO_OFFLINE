const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require('../renderer-src/engine');
const { assembleApp } = require('../scripts/build-renderer');

const src = assembleApp(path.join(__dirname, '../renderer-src'));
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
    section('async function reportExcel(', '// Xuất nhanh Excel') + 'return reportExcel;')(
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

test('thay phiếu cân trùng giữ phiếu cũ trong kỳ khóa và các phiếu kho liên kết đã khóa', () => {
  const replace = new Function('S', 'tram', 'soK', 'dec', 'loDong', 'daKhoa', 'log', 'bump',
    'let replaced = 0, keptOld = 0; ' +
    section('function phieuKhoCuaPhieuCan(', 'function xoaPhieuCan(') +
    section('function canPlan(', 'function xoaTheoLanNhap(') +
    section("if (dec.mode === 'replace' && dec.keys.size)", 'const dkMethod =') +
    'return { replaced, keptOld };');
  const phieu = [
    { id: 'p2', ngay: '2026-10-31', dot: 'MO', canIds: ['c2'] },
    { id: 'p3', ngay: '2026-11-01', dot: 'DONG', canIds: ['c3'] },
    { id: 'p4', ngay: '2026-11-01', dot: 'MO', canIds: ['c4'] },
  ];
  const old = (id, soPhieu, ngay, phieuIds = []) => ({ id, soPhieu, ngay, phieuIds, tram: 'HAK' });
  const canXe = [
    old('c1', '001', '2026-10-31'), old('c2', '002', '2026-11-01', ['p2']),
    old('c3', '003', '2026-11-01', ['p3']), old('c4', '004', '2026-11-01', ['p4']),
    old('c5', '001', '2026-11-01'),
  ];
  const S = { canXe, phieu };
  const haveK = new Map(canXe.map(t => [t.soPhieu, t]));
  const actions = [];
  const result = replace(S, 'HAK', String, { mode: 'replace', keys: new Set(haveK.keys()) },
    lo => lo === 'DONG', day => day <= '2026-10-31', action => actions.push(action), () => {});
  assert.deepEqual(result, { replaced: 1, keptOld: 3 });
  assert.deepEqual(S.canXe.map(t => t.id), ['c1', 'c2', 'c3', 'c5']);
  assert.deepEqual(S.phieu.filter(p => p.deleted).map(p => p.id), ['p4']);
  assert.deepEqual(actions, ['HUY', 'THAY_PHIEU_CAN']);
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

test('màn nghiệm thu phản ánh điều chỉnh, kho âm và phạm vi lô/ngày', () => {
  const S = { phieu: [
    { id: 'n', loai: 'TT', kho: 'A', dot: 'L1', ngay: '2026-11-01', mt: 10, doKho: 0.5 },
    { id: 'x', loai: 'XK', kho: 'A', dot: 'L1', ngay: '2026-11-02', mt: 13, doKho: 0.5, doKhoTheo: 'TAY' },
    { id: 'later', loai: 'TT', kho: 'A', dot: 'L2', ngay: '2026-12-01', mt: 50, doKho: 0.5 }
  ], tieuHao: [] };
  const code = section('const NT =', "VIEWS['nghiem-thu'] =");
  const load = new Function('S','E','RP','movesOf','company','todayISO','dVN','cfg','appInfo',
    code + "; NT.den='2026-11-17'; NT.lo='L1'; return nghiemThuModel();");
  const moves = list => list.map(p => ({ p, ...E.calc(p, new Map()) }));
  const m = load(S, E, () => E.resolve(S.phieu, [], {}).list, moves, () => ({}),
    () => '2026-11-17', x => x, () => ({}), { version: '3.1.79' });
  assert.deepEqual(m.rows[0].cells.slice(0, 9), ['A','L1',2,-3000,-1500,-3000,-1500,0,'Khớp']);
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
  assert.match(src, /Sao lưu an toàn lúc/);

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
  const exportExcel = new Function('ExcelJS', 'E', 'NATIVE', 'window', 'todayISO', 'log', 'save', section('async function reportExcel(', 'function xuatBaoCaoLo(') + '\nreturn reportExcel;')(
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
