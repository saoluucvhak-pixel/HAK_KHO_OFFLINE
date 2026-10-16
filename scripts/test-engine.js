// Kiểm tra nhanh lõi tính toán (không cần Electron): node scripts/test-engine.js
const E = require('../renderer-src/engine.js');
const th = [{ thang: '102026', dot: 'L1', tyLe: 0.0315 }];
const P = [
  { id: 's1', loai: 'SX', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NTP', kho: 'HAKDN', klGo: 1000, doKho: 0.452 },
  { id: 'x1', loai: 'XK', ngay: '2026-10-02', ky: '102026', dot: 'L1', hinhThuc: 'TTXB', kho: 'HAKDN', mt: 500, doKhoTheo: 'FIFO' },
  { id: 'n1', loai: 'TT', ngay: '2026-10-02', ky: '102026', dot: 'L1', hinhThuc: 'TTXB', kho: 'TS', mt: 500, doKhoTheo: 'THEO_XUAT', pairId: 'x1' },
];
const R = E.resolve(P, th);
const ok = (name, cond) => { console.log((cond ? 'ĐẠT ' : 'LỖI ') + name); if (!cond) process.exitCode = 1; };
const sx = E.calc(R.list[0], E.thMap(th));
ok('NTP: MT sau tiêu hao 968,50', Math.abs(sx.sMT - 968.5) < 1e-6);
ok('NTP: BDMT 437,76', Math.abs(sx.sBD - 437.762) < 1e-3);
ok('FIFO: độ khô xuất = 0,452', Math.abs(R.list[1].doKho - 0.452) < 1e-9);
ok('Nhập theo xuất: BDMT = 226,00', Math.abs(R.list[2].bdmt - 226) < 1e-6);
ok('fmt kiểu Việt Nam', E.fmt(1234567.891) === '1.234.567,89');
ok('toNum dấu phẩy thập phân', E.toNum('0,4773') === 0.4773 && E.toNum('1.807,29') === 1807.29);
