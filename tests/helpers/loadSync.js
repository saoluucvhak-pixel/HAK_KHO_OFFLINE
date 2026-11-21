'use strict';
// Nạp module sync từ renderer-src/sync.js để kiểm thử mà không cần giao diện.
const E = require('../../renderer-src/engine.js');
const HakSync = require('../../renderer-src/sync.js');

function load(S, cfgExtra, hooks) {
  hooks = hooks || {};
  S.danhMuc = S.danhMuc || {}; S.cfg = S.cfg || {};
  const cfgObj = Object.assign({}, E.DEFAULT_CFG, S.cfg, cfgExtra || {});
  const f2 = x => E.fmt(x, 2), f4 = x => E.fmt(x, 4), nowStr = () => '01/01/2026 00:00:00';
  const bump = p => { p.version = (p.version || 1) + 1; p.updatedAt = nowStr(); };
  const RS = () => E.resolve(S.phieu, S.tieuHao, cfgObj);
  const nhomHT = ma => ((S.danhMuc.hinhThuc || []).find(x => x.ma === ma) || {}).nhom;
  return HakSync.create({
    E,
    S: () => S,
    cfg: () => cfgObj,
    RS,
    nhomHT,
    daKhoa: hooks.daKhoa || (() => false),
    loDong: hooks.loDong || (() => false),
    bump,
    log: hooks.log || (() => {}),
    f2, f4, nowStr,
    dVN: iso => iso || '',
    xuatMethod: () => 'BQ_TT',
    syncChotKho: () => 0,
    syncHHPhieu: () => 0,
    invalidate: () => {},
  });
}

module.exports = { load, E };
