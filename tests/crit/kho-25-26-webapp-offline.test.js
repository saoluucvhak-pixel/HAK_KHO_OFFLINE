'use strict';
// KHO-25 đồng bộ Web App (liên kết gửi báo cáo tồn ngày: đúng công ty, nguồn, phát hiện xung đột với lần gửi trước);
// KHO-26 mất mạng (ứng dụng không cần mạng, không mất dữ liệu, bản cũ không ghi đè bản mới).
// Hàm gbc* là mã giao diện thật cắt từ bản ghép; Store/SQLite thật với mọi đường mạng bị chặn.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const AH = require('../fixtures/kho-synth/app-harness');
const { Store, Archive } = require('../../src/db');
const E = require('../../renderer-src/engine');

const ROOT = path.join(__dirname, '..', '..');
const src = AH.src;
const A = src.indexOf('const GBC_DONVI'), Z = src.indexOf('function gbcCaiDatBind');
assert.ok(A > 0 && Z > A, 'không tìm thấy khối gbc');
const P = o => Object.assign({ dot: 'L1', ky: '112026', trangThai: 'THUC_TE', deleted: false }, o);
const nhom = { NK: 'NHAP', XB: 'XUAT_BAN', TT: 'CHUYEN_KHO', NTP: 'SAN_XUAT' };
const phieu = (mt = 600, dk = 0.4637) => [P({ id: 'n1', kho: 'HAKDN', ngay: '2026-11-01', loai: 'SX', hinhThuc: 'NTP', klGo: 2000, doKho: 0.47 }),
  P({ id: 'tx', kho: 'HAKDN', ngay: '2026-11-10', loai: 'XK', hinhThuc: 'TT', mt, doKho: 0.47, doKhoTheo: 'TAY', pairId: 'tn' }), P({ id: 'tn', kho: 'TS', ngay: '2026-11-10', loai: 'TT', hinhThuc: 'TT', mt, doKho: 0.47, doKhoTheo: 'TAY', pairId: 'tx' }),
  P({ id: 'x', kho: 'TS', ngay: '2026-11-15', loai: 'XK', hinhThuc: 'XB', mt, doKho: dk, doKhoTheo: 'TAY' })];
const mk = (ph, company) => {
  const S = { company, tieuHao: [{ thang: '112026', dot: 'L1', tyLe: 0.02 }], danhMuc: { kho: [{ ma: 'HAKDN', vaiTro: 'NHA_MAY' }, { ma: 'TS', vaiTro: 'XUAT_HANG' }], lo: [] } };
  const list = E.resolve(ph, S.tieuHao, {}).list, id = x => String(x);
  const o = new Function('E', 'S', 'RP', 'nhomHT', 'appInfo', 'company', 'esc', 'f2', 'f4', src.slice(A, Z) + '; return { gbcTinh, gbcCfg, gbcLink, gbcThamSo, gbcLanTruoc, gbcKhac, gbcLichSu };')(E, S, () => list, ma => nhom[ma], { version: '3.8.0' }, () => S.company, id, id, id);
  o.S = S; return o;
};
const cty = (tat, donVi, url) => ({ tat, ten: 'Công ty ' + tat, dongBo: { url: url || 'https://script.google.com/macros/s/' + tat + '/exec', donVi } });

crit('KHO-25', 'Đồng bộ Web App (liên kết gửi báo cáo tồn): đúng công ty/đơn vị và nguồn, đúng địa chỉ riêng từng công ty, số liệu khớp sổ; so với lần gửi trước phát hiện đúng phần xung đột, không tính lệch nhỏ; ứng dụng không tự gọi mạng', () => {
  const ngay = '2026-11-15';
  const hak = mk(phieu(), cty('HAK', 'HAK (Bà Nà)')), qs = mk(phieu(), cty('CNHAK', 'CNHAK (QS)'));
  const th = (e, d = ngay) => { const cf = e.gbcCfg(), v = e.gbcTinh(d, cf.map); return { cf, v, u: new URL(e.gbcLink(cf, d, v)) }; };
  const a = th(hak), b = th(qs);
  // đúng công ty + nguồn + ngày
  assert.equal(a.u.searchParams.get('nguon'), 'app_kho'); assert.equal(b.u.searchParams.get('nguon'), 'app_kho');
  assert.equal(a.u.searchParams.get('donVi'), 'HAK (Bà Nà)'); assert.equal(b.u.searchParams.get('donVi'), 'CNHAK (QS)');
  assert.equal(a.u.origin + a.u.pathname, 'https://script.google.com/macros/s/HAK/exec'); assert.equal(b.u.origin + b.u.pathname, 'https://script.google.com/macros/s/CNHAK/exec');
  assert.equal(a.u.searchParams.get('ngayTonKho'), ngay); assert.equal(a.u.searchParams.get('phienBanApp'), '3.8.0');
  // cột nhà máy theo công ty (HAK → Hòa Nhơn, CNHAK → Quế Sơn); kho xuất hàng TS → Tiên Sa
  assert.equal(a.cf.map.HAKDN, 'hoaNhon'); assert.equal(b.cf.map.HAKDN, 'queSon'); assert.equal(a.cf.map.TS, 'tienSa');
  assert.ok(a.u.searchParams.has('hoaNhonMT') && !a.u.searchParams.has('queSonMT')); assert.ok(b.u.searchParams.has('queSonMT') && !b.u.searchParams.has('hoaNhonMT'));
  // số liệu gửi = số sổ (tồn đầu ngày: nhà máy 1960 − 600 trung chuyển… tính tay: 2000 gỗ × 0,98 = 1960; TS 600 trước bán)
  assert.equal(a.v.tonDauNgay, 1960); assert.equal(+a.u.searchParams.get('tonDauNgayApp'), 1960); assert.equal(+a.u.searchParams.get('soPhieuApp'), a.v.soPhieu);
  assert.equal(+a.u.searchParams.get('candoiMTThucTe'), 600); assert.equal(+a.u.searchParams.get('candoiBDMTThucTe'), a.v.candoi.bdThucTe);
  // không lộ dữ liệu nhạy cảm: liên kết chỉ có tham số số liệu, không có khóa/mật khẩu/mã giấy phép
  for (const k of a.u.searchParams.keys()) assert.ok(!/pass|mat.?khau|token|secret|licen|key/i.test(k), 'tham số lạ: ' + k);
  // lịch sử lần gửi: lọc đúng ngày + đơn vị (hai công ty cùng ngày không lẫn)
  const ls = [{ id: 'g1', ngay, donVi: 'HAK (Bà Nà)', lan: 1, thamSo: hak.gbcThamSo(a.cf, ngay, a.v) }, { id: 'g2', ngay, donVi: 'CNHAK (QS)', lan: 1, thamSo: {} }, { id: 'g3', ngay: '2026-11-14', donVi: 'HAK (Bà Nà)', lan: 1, thamSo: {} }, { id: 'g4', ngay, donVi: 'HAK (Bà Nà)', lan: 2, thamSo: {} }];
  hak.S.company.dongBo.lichSuGui = ls;
  assert.deepEqual(hak.gbcLanTruoc(ngay, 'HAK (Bà Nà)').map(x => x.id), ['g1', 'g4']); assert.deepEqual(hak.gbcLanTruoc(ngay, 'CNHAK (QS)').map(x => x.id), ['g2']); assert.deepEqual(hak.gbcLanTruoc('2026-12-31', 'HAK (Bà Nà)'), []);
  // xung đột với lần trước: giống hệt → không khác; sửa một phiếu → chỉ các mục liên quan khác, nêu rõ trước/nay
  const truoc = ls[0].thamSo;
  assert.deepEqual(hak.gbcKhac(truoc, hak.gbcThamSo(a.cf, ngay, a.v)), []);
  const hak2 = mk(phieu(500, 0.4637), cty('HAK', 'HAK (Bà Nà)')), c2 = hak2.gbcCfg(), v2 = hak2.gbcTinh(ngay, c2.map);
  const kh = hak.gbcKhac(truoc, hak2.gbcThamSo(c2, ngay, v2)), keys = kh.map(x => x.k);
  assert.ok(keys.includes('candoiMTThucTe') && keys.includes('candoiBDMTThucTe'), 'phát hiện MT/BDMT thực tế đổi: ' + keys);
  const mtk = kh.find(x => x.k === 'candoiMTThucTe'); assert.equal(+mtk.truoc, 600); assert.equal(+mtk.nay, 500);
  assert.ok(!keys.includes('nhapGo') && !keys.includes('muonTra'), 'mục không đổi không bị báo');
  // lệch nhỏ hơn 0,005 không tính; chuỗi khác nhau, khóa thêm/bớt đều tính
  assert.deepEqual(hak.gbcKhac({ x: '10.001' }, { x: '10.004' }), []); assert.equal(hak.gbcKhac({ x: '10' }, { x: '10.01' }).length, 1);
  assert.deepEqual(hak.gbcKhac({ l: 'A' }, { l: 'B', moi: '1' }).map(x => x.k).sort(), ['l', 'moi']);
  // phía ứng dụng chỉ mở liên kết (window.open → trình duyệt ngoài), không tự gửi qua mạng
  const gbc = src.slice(A, src.indexOf('function gbcCaiDatBind')), bind = fs.readFileSync(path.join(ROOT, 'renderer-src', 'modules', 'gui-bao-cao.js'), 'utf8');
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon/.test(gbc + bind), 'gửi báo cáo không dùng fetch/XHR'); assert.match(bind, /window\.open\(gbcLink\(cf, ngay, v\), '_blank'\)/);
  assert.match(bind, /Số liệu khác lần trước/); assert.match(bind, /đã mở Web App <b>/, 'cảnh báo gửi lại ngày đã gửi (bản sửa)');
});

crit('KHO-26', 'Mất mạng: ứng dụng không phụ thuộc/không gọi mạng (CSP chặn kết nối, không mã gọi mạng, mọi đường mạng bị chặn vẫn lưu/sao lưu/khôi phục); dữ liệu không mất và bản sao lưu cũ không ghi đè bản mới (có bản an toàn)', async () => {
  // 1) cấu hình: CSP connect-src 'none'; tải trang chỉ từ tệp cục bộ; chỉ mở trình duyệt ngoài cho liên kết Web App do người dùng bấm
  for (const f of ['src/renderer/index.html', 'renderer-src/shell.html']) { const h = fs.readFileSync(path.join(ROOT, f), 'utf8'); assert.match(h, /Content-Security-Policy[^>]*connect-src 'none'/, f); assert.ok(!/<(script|link|img)[^>]+(src|href)="https?:/i.test(h), f + ' không nạp tài nguyên từ mạng'); }
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? (x.name === 'lang' || x.name === 'node_modules' ? [] : walk(path.join(d, x.name))) : /\.js$/.test(x.name) ? [path.join(d, x.name)] : []);
  const NET = /\bfetch\(|XMLHttpRequest|new WebSocket|require\(['"](https?|net|tls|dns|dgram|http2)['"]\)|sendBeacon|autoUpdater/;
  const bad = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'renderer-src'))].filter(f => NET.test(fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '')));
  assert.ok(walk(path.join(ROOT, 'src')).length >= 8 && walk(path.join(ROOT, 'renderer-src')).length >= 10, 'quét đủ tệp');
  assert.deepEqual(bad, [], 'mã nguồn không gọi mạng: ' + bad.join(', '));
  // 2) chặn mọi đường mạng rồi chạy lưu / sao lưu / lưu trữ / khôi phục thật
  const calls = [], http = require('node:http'), https = require('node:https'), net = require('node:net'), dns = require('node:dns');
  const keep = { fetch: globalThis.fetch, hr: http.request, hsr: https.request, nc: net.connect, dl: dns.lookup };
  const boom = n => () => { calls.push(n); throw new Error('Mạng bị chặn trong thử nghiệm: ' + n); };
  globalThis.fetch = boom('fetch'); http.request = boom('http.request'); https.request = boom('https.request'); net.connect = boom('net.connect'); dns.lookup = boom('dns.lookup');
  const dir = H.tmpDir('kho26-');
  try {
    const fx = H.loadFixture(), cu = fx.phieu.filter(p => p.dot === 'L25'), tat = H.clone(fx.phieu);
    const st = new Store(dir); await st.open('3.8.0');
    st.save(H.stateOf(cu, [])); const bakCu = st.dailyBackup(true);       // bản sao lưu "cũ": chỉ có dữ liệu L25
    st.save(H.stateOf(tat, fx.tieuHao)); st.dailyBackup(true);              // dữ liệu mới: đủ phiếu
    assert.equal(st.load().phieu.length, tat.length); assert.ok(bakCu);
    const w = await Archive.write(path.join(dir, 'LuuTru'), 'lo-L25.sqlite', H.stateOf(cu, [])); assert.equal(w.check.phieu, cu.length);
    // mất kết nối giữa chừng: ghi tệp lỗi một lần → báo lỗi, dữ liệu đang có không hỏng
    const co = path.join(dir, 'co-loi'); fs.writeFileSync(co, 'x'); process.env.KHO_FAULT_FLUSH = co;
    try { assert.throws(() => st.save(H.stateOf(tat.slice(0, 5), fx.tieuHao), { allowEmpty: true }), /Lỗi ghi tệp/); } finally { delete process.env.KHO_FAULT_FLUSH; }
    const st2 = new Store(dir); await st2.open('3.8.0'); assert.equal(st2.load().phieu.length, tat.length, 'dữ liệu trên đĩa còn nguyên sau lỗi ghi'); st2.db.close();
    // khôi phục bản cũ KHÔNG mất bản mới: có bản an toàn chứa đủ dữ liệu mới
    const st3 = new Store(dir); await st3.open('3.8.0'); const kq = st3.restoreBackup(bakCu);
    assert.equal(kq.phieu.length, cu.length, 'đã về dữ liệu bản cũ');
    const an = st3.listBackups().find(b => b.name.startsWith('kho-truoc-khoi-phuc-')); assert.ok(an, 'có bản an toàn trước khi khôi phục');
    const info = st3.inspect(fs.readFileSync(path.join(st3.backupDir, an.name))); assert.ok(info.ok); assert.equal(info.phieu, tat.length, 'bản an toàn giữ nguyên dữ liệu mới');
    st3.db.close();
    assert.deepEqual(calls, [], 'không có lệnh gọi mạng nào');
  } finally { Object.assign(globalThis, { fetch: keep.fetch }); http.request = keep.hr; https.request = keep.hsr; net.connect = keep.nc; dns.lookup = keep.dl; H.rmDir(dir); }
});
