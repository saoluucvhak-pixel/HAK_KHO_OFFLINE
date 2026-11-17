'use strict';
// Nạp hàm syncChenhLech (phiếu chênh lệch tự động) từ renderer-src/app.js để kiểm thử mà không cần giao diện.
// Lấy đoạn mã từ "let clBusy" đến "// Cân đối xuất bán theo tàu"; các phụ thuộc (S, cfg, RS…) được truyền vào.
const fs = require('fs'), path = require('path');
const E = require('../../renderer-src/engine.js');
const SRC = require('../../scripts/build-renderer.js').assembleApp(path.join(__dirname, '../../renderer-src')); // mã giao diện đã ghép các mô-đun
const A = SRC.indexOf('let clBusy = false;'), B = SRC.indexOf('// Cân đối xuất bán theo tàu');
if (A < 0 || B < 0 || B <= A) throw new Error('Không tìm thấy khối syncChenhLech trong app.js (đã đổi cấu trúc?)');
const BLOCK = SRC.slice(A, B);
function load(S, cfgExtra, hooks) {
  hooks = hooks || {};
  S.danhMuc = S.danhMuc || {}; S.cfg = S.cfg || {};
  const cfgObj = Object.assign({}, E.DEFAULT_CFG, S.cfg, cfgExtra || {});
  const f2 = x => E.fmt(x, 2), f4 = x => E.fmt(x, 4), nowStr = () => '01/01/2026 00:00:00';
  const bump = p => { p.version = (p.version || 1) + 1; p.updatedAt = nowStr(); };
  const RS = () => E.resolve(S.phieu, S.tieuHao, cfgObj);
  const nhomHT = ma => ((S.danhMuc.hinhThuc || []).find(x => x.ma === ma) || {}).nhom;
  const run = new Function('E', 'S', 'f2', 'f4', 'nowStr', 'daKhoa', 'loDong', 'bump', 'cfg', 'RS', 'nhomHT', 'log',
    'let dataVer = 0, resolvedCache = null, issuesCache = null, XEM_LT = false;\n' + BLOCK + '\n;return { syncChenhLech };');
  return run(E, S, f2, f4, nowStr, hooks.daKhoa || (() => false), hooks.loDong || (() => false), bump, () => cfgObj, RS, nhomHT, hooks.log || (() => {}));
}
module.exports = { load, E };
