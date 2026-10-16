'use strict';
// Đo hiệu năng lõi trên dữ liệu GIẢ LẬP (sinh ngẫu nhiên có hạt giống). Chạy: node scripts/perf.js [1000,10000,50000,100000]
// In cấu hình máy và thời gian đo thực tế; không phải cam kết hiệu năng trên máy khác.
const os = require('os'), fs = require('fs'), path = require('path');
const E = require('../renderer-src/engine.js');
const { Store } = require('../src/db.js');
const sizes = (process.argv[2] || '1000,10000,50000,100000').split(',').map(Number);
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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdk-perf')), st = new Store(dir); await st.open();
    const stt = { phieu: ps, canXe: [], tieuHao: TH, kiemKe: [], snapshots: [], log: [] };
    [o.ghiToanBo] = t(() => st.save(stt, { noBackup: true }));
    [o.ghiThayDoi100] = t(() => st.applyDelta({ tables: { phieu: { upsert: ps.slice(0, 100).map(p => Object.assign({}, p, { ghiChu: 'sửa' })), del: [] } } }));
    o.file = Math.round(fs.statSync(dir + '/kho.sqlite').size / 1048576 * 10) / 10;
    [o.docLai] = t(() => st.load());
    const st2 = new Store(dir); [o.moFile] = await (async () => { const a = process.hrtime.bigint(); await st2.open(); return [Number(process.hrtime.bigint() - a) / 1e6]; })();
    o.ram = mb(); rows.push(o); fs.rmSync(dir, { recursive: true, force: true });
    console.log(JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' && k !== 'n' && k !== 'ram' && k !== 'file' ? Math.round(v) : v]))));
  }
  console.log('Đơn vị: ms (trừ n = số phiếu, file = MB, ram = MB tiến trình).');
  fs.writeFileSync(path.join(__dirname, '..', 'perf-result.json'), JSON.stringify({ may: { cpu: os.cpus()[0].model, luong: os.cpus().length, ramGB: Math.round(os.totalmem() / 1073741824), node: process.version, os: os.platform() + ' ' + os.release() }, ketqua: rows }, null, 1));
})();
