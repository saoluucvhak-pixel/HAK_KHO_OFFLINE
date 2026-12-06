'use strict';
// Tiến trình con cho KHO-29: ghi CSDL bằng Store/Archive thật rồi TỰ KILL (SIGKILL) đúng pha ghi tệp.
// Dùng: node crash-child.js <dir> <db|archive> <pha> <tệp-trạng-thái.json>
//   db:      truoc-tmp | giua-tmp | sau-tmp (đã ghi .tmp, chưa đổi tên) | sau-rename
//   archive: giua-tmp | truoc-promote | sau-promote
const fs = require('node:fs');
const path = require('node:path');
const { Store, Archive } = require('../../../src/db');
const [, , dir, mode, phase, stateFile] = process.argv;
const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
const kill = () => process.kill(process.pid, 'SIGKILL');
const W = fs.writeFileSync, R = fs.renameSync;
const tmpOf = f => /\.sqlite\.tmp$/.test(String(f)) && (mode === 'db' ? /kho\.sqlite\.tmp$/.test(String(f)) : /\.dang-ghi\.sqlite\.tmp$/.test(String(f)));
fs.writeFileSync = function (f, d, ...a) {
  if (tmpOf(f)) {
    if (phase === 'truoc-tmp') kill();
    if (phase === 'giua-tmp') { W.call(fs, f, d.subarray(0, Math.floor(d.length / 2))); kill(); }
    W.call(fs, f, d, ...a); if (phase === 'sau-tmp') kill(); return undefined;
  }
  return W.call(fs, f, d, ...a);
};
fs.renameSync = function (a, b) {
  if (mode === 'db' && tmpOf(a)) { if (phase === 'sau-tmp') kill(); R.call(fs, a, b); if (phase === 'sau-rename') kill(); return undefined; }
  if (mode === 'archive' && /\.dang-ghi\.sqlite$/.test(String(a))) { if (phase === 'truoc-promote') kill(); R.call(fs, a, b); if (phase === 'sau-promote') kill(); return undefined; }
  return R.call(fs, a, b);
};
(async () => {
  if (mode === 'db') { const st = new Store(dir); await st.open(); st.save(state); }
  else await Archive.write(dir, 'lo-crash.sqlite', state);
  process.stdout.write('KHONG-BI-KILL\n');   // đến đây nghĩa là pha không được kích hoạt
})().catch(e => { process.stderr.write('LOI ' + e.message + '\n'); process.exit(3); });
