// Gửi báo cáo tồn ngày lên Web App: tồn đầu ngày gồm kho xuất hàng, độ vênh làm tròn – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../renderer-src/engine.js');
const src = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
const A = src.indexOf('const GBC_DONVI'), B = src.indexOf('function gbcCfg'), C = src.indexOf('function gbcTinh('), D = src.indexOf('function gbcLink(');
assert.ok(A > 0 && B > A && C > B && D > C, 'không tìm thấy khối gbc trong mã giao diện');
const P = o => Object.assign({ dot: 'L1', ky: '112026', trangThai: 'THUC_TE', deleted: false }, o);
const nhom = { NK: 'NHAP', XB: 'XUAT_BAN', TT: 'CHUYEN_KHO', NTP: 'SAN_XUAT' };
const mk = ph => { const S = { tieuHao: [{ thang: '112026', dot: 'L1', tyLe: 0.02 }], danhMuc: { lo: [] } }, list = E.resolve(ph, S.tieuHao, {}).list;
  return new Function('E', 'S', 'RP', 'nhomHT', src.slice(A, B) + src.slice(C, D) + '; return { gbcTinh, GBC_COT };')(E, S, () => list, ma => nhom[ma]); };
const MAP = { HAKDN: 'hoaNhon', TS: 'tienSa' };
const base = (mt, dk) => [P({ id: 'n1', kho: 'HAKDN', ngay: '2026-11-01', loai: 'SX', hinhThuc: 'NTP', klGo: 2000, doKho: 0.47 }),
  P({ id: 'tx', kho: 'HAKDN', ngay: '2026-11-10', loai: 'XK', hinhThuc: 'TT', mt, doKho: 0.47, doKhoTheo: 'TAY', pairId: 'tn' }), P({ id: 'tn', kho: 'TS', ngay: '2026-11-10', loai: 'TT', hinhThuc: 'TT', mt, doKho: 0.47, doKhoTheo: 'TAY', pairId: 'tx' }),
  P({ id: 'x', kho: 'TS', ngay: '2026-11-15', loai: 'XK', hinhThuc: 'XB', mt, doKho: dk, doKhoTheo: 'TAY' })];

test('Tồn đầu ngày gửi Web App gồm MT kho Tiên Sa còn hàng (= Đầu kỳ dự kiến của Web App), không chỉ kho nhà máy', () => {
  const { gbcTinh } = mk(base(600, 0.4637));
  for (const d of ['2026-11-11', '2026-11-14', '2026-11-15']) assert.equal(gbcTinh(d, MAP).tonDauNgay, 1960, d + ': 1.360 nhà máy + 600 Tiên Sa');
  const v16 = gbcTinh('2026-11-16', MAP); assert.equal(v16.tonDauNgay, 1360, 'sau khi bán hết Tiên Sa về 0');
  // đối chiếu công thức Web App: Đầu kỳ dự kiến ngày 16 = Tồn CK 15 (nhà máy + TS trước bán) − MT thực tế
  const v15 = gbcTinh('2026-11-15', MAP); assert.equal(v15.cot.hoaNhon.mt + v15.cot.tienSa.mt - v15.candoi.mtThucTe, v16.tonDauNgay);
});
test('Độ vênh làm tròn độ ẩm: bán 3.000 MT độ khô 0,46543 → Web App (làm tròn 2 số) lệch −90 kg khô; gửi đủ độ chính xác (6 số)', () => {
  const { gbcTinh } = mk(base(3000, 0.46543)), v = gbcTinh('2026-11-15', MAP), c = v.candoi;
  assert.ok(Math.abs(c.venh.venh - (-0.0896)) < 5e-4 || Math.round(c.venh.venh * 1000) === -90 || Math.round(c.venh.venh * 1000) === -89, 'venh ' + c.venh.venh);
  assert.equal(c.doAmGui, 53.457); assert.equal(c.mtThucTeGui, 3000); assert.equal(c.doAm, 53.46, 'hiển thị vẫn 2 số');
  assert.ok(Math.abs(c.mtThucTeGui * (100 - c.doAmGui) / 100 - c.bdThucTe) < 1e-6, 'gửi đủ chính xác thì Web App tính lại ra đúng BDMT');
});
test('gbcVenhWeb: không vênh khi số tròn; vênh tỉ lệ với MT', () => {
  assert.equal(E.gbcVenhWeb(100, 50, 2).venh, 0); assert.equal(E.gbcVenhWeb(0, 0, 2).venh, 0);
  const a = E.gbcVenhWeb(1000, 465.43, 2), b = E.gbcVenhWeb(3000, 1396.29, 2); assert.ok(Math.abs(b.venh) > Math.abs(a.venh));
  assert.equal(Math.round(E.gbcVenhWeb(3000, 1396.29, 2).venh * 1000), -90); assert.ok(Math.abs(E.gbcVenhWeb(3000, 1396.29, 6).venh) < 1e-6, 'làm tròn 6 số thì hết vênh');
});

const mkFull = (ph, S_company) => {
  const S = {
    company: S_company || { tat: 'HAK', dongBo: { url: 'https://script.google.com/macros/s/xyz/exec', donVi: 'HAK (Bà Nà)' } },
    tieuHao: [{ thang: '112026', dot: 'L1', tyLe: 0.02 }],
    danhMuc: {
      kho: [{ ma: 'HAKDN', vaiTro: 'NHA_MAY' }, { ma: 'TS', vaiTro: 'XUAT_HANG' }],
      lo: [{ ma: 'L-VET', kiemKe: { ngay: '2026-11-15', rows: [{ kho: 'HAKDN', dk: 0.47, bd: 47, sbd: 40 }] } }]
    }
  };
  const list = E.resolve(ph, S.tieuHao, {}).list;
  const appInfo = { version: '3.2.0' };
  const company = () => S.company;
  const esc = s => String(s);
  const f2 = v => String(v);
  const f4 = v => String(v);
  const fn = new Function('E', 'S', 'RP', 'nhomHT', 'appInfo', 'company', 'esc', 'f2', 'f4',
    src.slice(A, src.indexOf('function gbcCaiDatBind')) + '; return { gbcTinh, GBC_COT, gbcCfg, gbcLink, gbcVenhHtml };');
  return fn(E, S, () => list, ma => nhom[ma], appInfo, company, esc, f2, f4);
};

test('gbcLink gửi đầy đủ tham số: candoiBDMTThucTe, candoiDoAm, candoiMTThucTe, loVetBaiApp, tonDauNgayApp, soPhieuApp, phienBanApp', () => {
  const env = mkFull(base(3000, 0.46543));
  const cf = env.gbcCfg();
  const v = env.gbcTinh('2026-11-15', cf.map);
  const link = env.gbcLink(cf, '2026-11-15', v);
  const u = new URL(link);
  assert.equal(u.searchParams.get('nguon'), 'app_kho');
  assert.equal(u.searchParams.get('donVi'), 'HAK (Bà Nà)');
  assert.equal(u.searchParams.get('ngayTonKho'), '2026-11-15');
  assert.equal(u.searchParams.get('candoiCo'), '1');
  assert.equal(u.searchParams.get('candoiKho'), 'Kho Tiên Sa');
  assert.equal(u.searchParams.get('candoiBDMTThucTe'), String(v.candoi.bdThucTe));
  assert.equal(u.searchParams.get('candoiDoAm'), String(v.candoi.doAmGui));
  assert.equal(u.searchParams.get('candoiMTThucTe'), String(v.candoi.mtThucTeGui));
  assert.equal(u.searchParams.get('tonDauNgayApp'), String(v.tonDauNgay));
  assert.equal(u.searchParams.get('soPhieuApp'), String(v.soPhieu));
  assert.equal(u.searchParams.get('phienBanApp'), '3.2.0');
  assert.equal(u.searchParams.get('kiemKeVetBai'), '1');
  assert.equal(u.searchParams.get('loVetBaiApp'), 'L-VET');
});

test('webChinhXac: mặc định true không cảnh báo vênh giả; tắt đi (false) mới hiện cảnh báo vênh', () => {
  // Mặc định: webChinhXac = true
  const envDefault = mkFull(base(3000, 0.46543));
  const cfDef = envDefault.gbcCfg();
  assert.equal(cfDef.webChinhXac, true, 'mặc định webChinhXac phải là true');
  const v = envDefault.gbcTinh('2026-11-15', cfDef.map);
  assert.equal(envDefault.gbcVenhHtml(v, cfDef), '', 'mặc định không hiện cảnh báo vênh');

  // Khi người dùng tắt webChinhXac (Web App cũ)
  const envOld = mkFull(base(3000, 0.46543), { tat: 'HAK', dongBo: { url: 'https://script.google.com/macros/s/xyz/exec', donVi: 'HAK (Bà Nà)', webChinhXac: false } });
  const cfOld = envOld.gbcCfg();
  assert.equal(cfOld.webChinhXac, false);
  const warn = envOld.gbcVenhHtml(v, cfOld);
  assert.ok(warn.includes('Độ vênh khi gửi'), 'phải có cảnh báo khi webChinhXac = false');
  assert.ok(warn.includes('kg khô'), 'cảnh báo phải nêu rõ số kg khô');
});
