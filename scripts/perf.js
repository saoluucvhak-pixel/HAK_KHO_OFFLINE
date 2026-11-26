'use strict';
// Đo hiệu năng lõi trên dữ liệu GIẢ LẬP (sinh ngẫu nhiên có hạt giống). Chạy: node scripts/perf.js [1000,10000,50000,100000] [file-ket-qua.json]
// In cấu hình máy và thời gian đo thực tế; không phải cam kết hiệu năng trên máy khác.
const os = require('os'), fs = require('fs'), path = require('path'), vm = require('node:vm');
const E = require('../renderer-src/engine.js');
const { Store } = require('../src/db.js');
const sizes = (process.argv[2] || '1000,10000,50000,100000').split(',').map(Number);
const output = process.argv[3] || path.join(__dirname, '..', 'perf-result.json');
const coreState = fs.readFileSync(path.join(__dirname, '../renderer-src/modules/core-state.js'), 'utf8');
const createDelta = new vm.Script(coreState + `
  (state, updates) => {
    S = state;
    savedSig = sigSnapshot();
    S.phieu = updates.concat(state.phieu.slice(updates.length));
    return () => buildDelta().dl;
  };
`, { filename: 'core-state.js' }).runInNewContext({
  window: { HakSync: { create: () => ({}) } }, E, f2: E.fmt, f4: E.fmt, nowStr: () => '',
});
const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const TH = [{ thang: '102026', dot: 'L1', tyLe: 0.0315 }];
function sinh(n) {
  const r = rng(2026), ps = [], khos = ['HAKDN', 'TS', 'HAKQN', 'CNHAK'];
  for (let i = 0; i < n; i++) {
    const nhap = i % 5 !== 4, kho = khos[Math.floor(r() * 4)], day = 1 + Math.floor(i / n * 28);
    ps.push({ id: 'p' + i, loai: nhap ? 'TT' : 'XK', ngay: `2026-10-${String(day).padStart(2, '0')}`, ky: '102026', dot: 'L1', kho, hinhThuc: nhap ? 'MUON_QS' : 'XB', trangThai: 'THUC_TE', deleted: false,
      mt: 20 + r() * 40, doKho: nhap ? 0.42 + r() * 0.12 : undefined, doKhoTheo: nhap ? 'TAY' : 'FIFO', ghiChu: 'dữ liệu giả lập', version: 1 });
  }
  return ps;
}
const t = fn => { const a = process.hrtime.bigint(); const v = fn(); return [Number(process.hrtime.bigint() - a) / 1e6, v]; };
function doGhi(st, dl) {
  const flush = st.flush.bind(st), dailyBackup = st.dailyBackup.bind(st);
  let ghiFile = 0, saoLuu = 0;
  st.flush = () => { [ghiFile] = t(flush); };
  st.dailyBackup = () => { [saoLuu] = t(dailyBackup); };
  try {
    const [tong] = t(() => st.applyDelta(dl));
    return { tong, sql: tong - ghiFile - saoLuu, ghiFile, saoLuu };
  } finally {
    delete st.flush;
    delete st.dailyBackup;
  }
}
const mb = () => Math.round(process.memoryUsage().rss / 1048576);
(async () => {
  console.log(`Máy: ${os.cpus()[0].model} × ${os.cpus().length} luồng, RAM ${Math.round(os.totalmem() / 1073741824)} GB, Node ${process.version}, ${os.platform()} ${os.release()}`);
  const rows = [];
  for (const n of sizes) {
    const ps = sinh(n), o = { n };
    [o.resolve] = t(() => E.resolve(ps, TH, {}));
    const R = E.resolve(ps, TH, {});
    [o.validate] = t(() => E.validate(R.list, TH, { _meta: R.meta }, '2026-12-01'));
    [o.tonKho] = t(() => ['HAKDN', 'TS', 'HAKQN', 'CNHAK'].map(k => E.tonKho(R.list, TH, k, '2026-12-31')));
    [o.loc] = t(() => R.list.filter(p => p.kho === 'TS' && p.ngay >= '2026-10-10' && p.loai === 'XK'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdk-perf'));
    const st = new Store(dir), st2 = new Store(dir);
    try {
      await st.open();
      const stt = { phieu: ps, canXe: [], tieuHao: TH, kiemKe: [], snapshots: [], log: [] };
      [o.ghiToanBo] = t(() => st.save(stt, { noBackup: true }));
      const changes = note => ps.slice(0, 100).map(p => ({ ...p, ghiChu: note }));
      const taoDelta = createDelta({ ...stt }, changes('sửa lần 1'));
      let delta;
      [o.taoDelta100, delta] = t(taoDelta);
      o.ghiLanDau = doGhi(st, delta);
      o.ghiThayDoi100 = o.ghiLanDau.tong;
      o.ghiKhiDaSaoLuu = doGhi(st, { tables: { phieu: { upsert: changes('sửa lần 2') } } });
      o.file = Math.round(fs.statSync(st.file).size / 1048576 * 10) / 10;
      [o.docLai] = t(() => st.load());
      const batDauMo = process.hrtime.bigint();
      await st2.open();
      o.moFile = Number(process.hrtime.bigint() - batDauMo) / 1e6;
      o.ram = mb();
      rows.push(o);
    } finally {
      st2.db?.close();
      st.db?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
    console.log(JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' && k !== 'n' && k !== 'ram' && k !== 'file' ? Math.round(v) : v]))));
  }
  console.log('Đơn vị: ms (trừ n = số phiếu, file = MB, ram = MB tiến trình). Ghi file gồm xuất dữ liệu SQLite và thay tệp.');
  fs.writeFileSync(output, JSON.stringify({ may: { cpu: os.cpus()[0].model, luong: os.cpus().length, ramGB: Math.round(os.totalmem() / 1073741824), node: process.version, os: os.platform() + ' ' + os.release() }, ketqua: rows }, null, 1));
})();
