'use strict';
// KHO-27 sao lưu/khôi phục đồng bộ DB + ChungThu + LuuTru; KHO-28 migration schema v1→v2; KHO-29 crash khi lưu sql.js;
// KHO-30 đối chiếu tổng thể trước/sau nâng cấp. Dùng Store/Archive thật (sql.js) trên thư mục tạm, fixture tổng hợp.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const { Store, Archive } = require('../../src/db');
const E = require('../../renderer-src/engine');

const near = (a, b, eps = 1e-6, m) => H.near(assert, a, b, eps, m);
const FX = H.loadFixture();
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const treeSha = d => { const o = {}; const w = (x, rel) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name), r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) w(p, r); else o[r] = sha(p); } }; if (fs.existsSync(d)) w(d, ''); return o; };
// POSIX: signal === 'SIGKILL'. Windows: process.kill(SIGKILL) = TerminateProcess, Node báo signal null + mã thoát khác 0;
// khi đó coi là bị kill nếu không in KHONG-BI-KILL và không thoát bằng lỗi chủ động (mã 3 / 'LOI ').
const biKill = r => r.signal === 'SIGKILL' || (process.platform === 'win32' && r.signal == null && r.status != null && r.status !== 0 && r.status !== 3 && !/KHONG-BI-KILL/.test(r.stdout || '') && !/LOI /.test(r.stderr || ''));
const tong = ps => ps.filter(p => !p.deleted).reduce((s, p) => s + (+p.mt || 0) + (+p.klGo || 0), 0);
const canXe = () => FX.phieuCan.rows.map((r, i) => ({ id: 'cx' + i, tram: 'T1', soPhieu: String(r[0]), ngay: i < 2 ? '2026-11-20' : '2026-11-21', bienSo: r[1], kl: r[3], kieuCan: 'NHAP', loaiHang: 'Dăm', nhom: 'N' + i, phieuIds: i === 0 ? ['a1'] : [], boQua: false, src: { file: 'tong-hop.xlsx', row: i + 2 }, importedAt: '2026-11-22T01:00:00.000Z' }));
const trangThaiDay = () => H.stateOf(H.clone(FX.phieu), FX.tieuHao, {
  canXe: canXe(), kiemKe: [{ id: 'kk1', ngay: '2025-12-31', kho: 'K1', bdmt: 54, mt: 120, nguoi: 'thử', ghiChu: 'tổng hợp' }],
  snapshots: [{ id: 's1', ten: 'Trước chuyển lô', createdAt: '2025-12-30T00:00:00.000Z', source: 'tay', phieu: FX.phieu.slice(0, 2), tieuHao: [] }],
  log: [{ at: '2026-03-20T00:00:00.000Z', action: 'TAO', id: 'b6', detail: 'tổng hợp' }], cfg: { khoXuatBan: ['K1'] }, khoaSo: { den: '2025-12-31' },
  danhMuc: { kho: [{ ma: 'K1' }, { ma: 'K2' }], lo: [{ ma: 'L25', trangThai: 'DONG' }, { ma: 'L26', trangThai: 'MO' }], hinhThuc: [], doiTac: [] } });
const bo = st => { const o = JSON.parse(JSON.stringify(st)); delete o._meta; if (o.log) o.log = o.log.map(l => ({ at: l.at, action: l.action, id: l.id, detail: l.detail })); return o; };
async function taoDuLieu(dir, withFiles) {
  const st = new Store(dir); await st.open('3.8.0'); st.save(trangThaiDay());
  if (withFiles) {
    fs.mkdirSync(path.join(dir, 'ChungThu'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'ChungThu', 'ct-001.pdf'), H.miniPdf(['CHUNG THU TONG HOP 001', 'MT 8000']));
    fs.writeFileSync(path.join(dir, 'ChungThu', 'ct-002.pdf'), H.miniPdf(['CHUNG THU TONG HOP 002']));
    await Archive.write(path.join(dir, 'LuuTru'), 'lo-L25.sqlite', H.stateOf(FX.phieu.filter(p => p.dot === 'L25'), []));
  }
  return st;
}

crit('KHO-27', 'Sao lưu chứng thư: khôi phục bản sao lưu đưa DB, ChungThu và LuuTru về đồng bộ (đủ tệp, đúng SHA-256), không ghi đè tệp đang có; bản chứng thư hỏng bị loại', async () => {
  const dir = H.tmpDir('kho27-');
  try {
    const st = await taoDuLieu(dir, true);
    const goc = { ct: treeSha(path.join(dir, 'ChungThu')), lt: treeSha(path.join(dir, 'LuuTru')), n: st.load().phieu.length };
    const bak = st.dailyBackup(true); assert.ok(bak, 'sao lưu tạo được'); assert.ok(st.lastBackup.pdf >= 0 && !st.lastBackup.pdfError && !st.lastBackup.luuTruError);
    assert.deepEqual(treeSha(path.join(st.backupDir, 'ChungThu')), goc.ct, 'bản phản chiếu chứng thư đúng SHA-256'); assert.ok(fs.existsSync(path.join(st.backupDir, 'ChungThu.manifest.json')) && fs.existsSync(path.join(st.backupDir, 'LuuTru.manifest.json')));
    // sự cố: dữ liệu bị đổi, mất thư mục ChungThu và LuuTru, một tệp chứng thư còn nhưng bị sửa (không được ghi đè)
    st.save(H.stateOf(FX.phieu.slice(0, 2), []), { allowEmpty: true });
    fs.rmSync(path.join(dir, 'LuuTru'), { recursive: true }); fs.rmSync(path.join(dir, 'ChungThu', 'ct-001.pdf'));
    fs.writeFileSync(path.join(dir, 'ChungThu', 'ct-002.pdf'), 'BAN DANG DUNG – KHONG DUOC GHI DE');
    const kq = st.restoreBackup(bak);
    assert.equal(kq.phieu.length, goc.n, 'DB về đúng bản sao lưu');
    assert.equal(kq._meta.chungThuKhoiPhuc.restored, 1, 'khôi phục tệp chứng thư đã mất'); assert.ok(kq._meta.luuTruKhoiPhuc.restored >= 1, 'khôi phục tệp lưu trữ đã mất'); assert.deepEqual(kq._meta.chungThuKhoiPhuc.bad, []);
    assert.equal(sha(path.join(dir, 'ChungThu', 'ct-001.pdf')), goc.ct['ct-001.pdf']); assert.deepEqual(treeSha(path.join(dir, 'LuuTru')), goc.lt);
    assert.equal(fs.readFileSync(path.join(dir, 'ChungThu', 'ct-002.pdf'), 'utf8'), 'BAN DANG DUNG – KHONG DUOC GHI DE', 'không ghi đè tệp đang có');
    assert.ok(st.listBackups().some(b => b.name.startsWith('kho-truoc-khoi-phuc-')), 'có bản an toàn trước khi khôi phục');
    // đồng bộ: mở lại bằng Store mới đọc được đủ DB + lưu trữ còn mở được
    const st2 = new Store(dir); await st2.open('3.8.0'); assert.equal(st2.load().phieu.length, goc.n); const ar = await Archive.read(path.join(dir, 'LuuTru'), 'lo-L25.sqlite'); assert.equal(ar.phieu.length, FX.phieu.filter(p => p.dot === 'L25').length); st2.db.close(); st.db.close();
  } finally { H.rmDir(dir); }
});

crit('KHO-28', 'Migration schema v1→v2: trước/sau nâng cấp mọi phiếu, tiêu hao, cân xe giữ nguyên từng trường; bản sao lưu nguồn (v1) được giữ nguyên byte; mở lại không nâng cấp lần nữa; schema mới hơn bị từ chối, tệp không đổi', async () => {
  const dir = H.tmpDir('kho28-');
  try {
    const st = await taoDuLieu(dir, false); st.save(st.load()); const truoc = bo(st.load()); assert.equal(st.schemaVersion(), 2);
    H.haV1(st); st.db.close(); assert.equal(st.inspect(fs.readFileSync(path.join(dir, 'kho.sqlite'))).schema, 1, 'tệp nguồn ở schema v1');
    const nguon = sha(path.join(dir, 'kho.sqlite'));
    const st2 = new Store(dir); await st2.open('3.8.0');
    assert.ok(st2.migrated && st2.migrated.from === 1 && st2.migrated.to === 2); const bakF = path.join(dir, 'backups', st2.migrated.backup);
    assert.equal(sha(bakF), nguon, 'bản sao lưu nguồn giữ nguyên byte so với tệp v1 trước nâng cấp'); assert.equal(st2.inspect(fs.readFileSync(bakF)).schema, 1);
    assert.equal(st2.schemaVersion(), 2); const sau = bo(st2.load());
    assert.equal(sau.phieu.length, truoc.phieu.length); assert.equal(st2.migrated.check.n, truoc.phieu.length); near(st2.migrated.check.mt, truoc.phieu.reduce((s, p) => s + (+p.mt || 0), 0)); assert.equal(st2.migrated.check.can, 3);
    const ord = a => a.slice().sort((x, y) => String(x.id).localeCompare(String(y.id)));
    assert.deepEqual(ord(sau.phieu), ord(truoc.phieu), 'từng trường của từng phiếu giữ nguyên');
    assert.deepEqual(ord(sau.canXe), ord(truoc.canXe)); assert.deepEqual(sau.tieuHao, truoc.tieuHao);
    for (const k of ['cfg', 'khoaSo', 'danhMuc', 'kiemKe']) assert.deepEqual(sau[k], truoc[k], k);
    // trường lên cột thật (chỉ mục/cột v2 tồn tại và có dữ liệu): pairId của b0 nằm ở cột pair_id
    assert.equal(st2.db.exec("SELECT pair_id FROM phieu WHERE id='b0'")[0].values[0][0], 'c0'); assert.equal(st2.db.exec("SELECT do_kho_theo FROM phieu WHERE id='a1'")[0].values[0][0], 'TAY');
    st2.db.close();
    // mở lại: không nâng cấp lần nữa, không thêm bản sao lưu "truoc-v2"
    const n0 = fs.readdirSync(path.join(dir, 'backups')).filter(f => f.startsWith('kho-truoc-v2-')).length; const st3 = new Store(dir); await st3.open('3.8.0'); assert.equal(st3.migrated || null, null); assert.equal(fs.readdirSync(path.join(dir, 'backups')).filter(f => f.startsWith('kho-truoc-v2-')).length, n0); st3.db.close();
    // schema mới hơn bản này hỗ trợ: từ chối mở, tệp không đổi
    const st4 = new Store(dir); await st4.open('3.8.0'); st4.db.run("UPDATE meta SET value='99' WHERE key='schema_version'"); st4.flush(); st4.db.close(); const h = sha(path.join(dir, 'kho.sqlite'));
    await assert.rejects(async () => { const s = new Store(dir); await s.open('3.8.0'); }, /schema v99/); assert.equal(sha(path.join(dir, 'kho.sqlite')), h);
  } finally { H.rmDir(dir); }
});

crit('KHO-29', 'Crash khi lưu sql.js: kill tiến trình trước/giữa/sau khi ghi tệp tạm và sau khi đổi tên → mở lại luôn nhất quán (bản cũ nguyên vẹn hoặc bản mới đầy đủ, không nửa vời), lưu lại được; crash khi ghi tệp lưu trữ không tạo tệp hỏng', async () => {
  const child = path.join(__dirname, '..', 'fixtures', 'kho-synth', 'crash-child.js');
  const cu = H.stateOf(FX.phieu.filter(p => p.dot === 'L25'), []), moi = H.stateOf(H.clone(FX.phieu), FX.tieuHao);
  const chay = (dir, mode, pha, state) => { const f = path.join(dir, '..', path.basename(dir) + '-state.json'); fs.writeFileSync(f, JSON.stringify(state)); try { return spawnSync(process.execPath, [child, dir, mode, pha, f], { encoding: 'utf8', timeout: 90000 }); } finally { fs.rmSync(f, { force: true }); } };
  for (const [pha, ketQua] of [['truoc-tmp', 'cu'], ['giua-tmp', 'cu'], ['sau-tmp', 'cu'], ['sau-rename', 'moi']]) {
    const dir = H.tmpDir('kho29-');
    try {
      const st = new Store(dir); await st.open('3.8.0'); st.save(cu); st.db.close();
      const goc = sha(path.join(dir, 'kho.sqlite')), r = chay(dir, 'db', pha, moi);
      assert.ok(biKill(r), `pha ${pha}: tiến trình phải bị kill (${r.stdout}${r.stderr})`);
      if (ketQua === 'cu') assert.equal(sha(path.join(dir, 'kho.sqlite')), goc, `pha ${pha}: tệp chính nguyên byte`);
      const s2 = new Store(dir); await s2.open('3.8.0');   // mở lại bình thường, không báo hỏng
      const L = s2.load(), ds = ketQua === 'cu' ? cu.phieu : moi.phieu;
      assert.equal(L.phieu.length, ds.length, `pha ${pha}: số phiếu`); near(tong(L.phieu), tong(ds), 1e-9, `pha ${pha}: tổng MT`);
      assert.ok(s2.inspect(fs.readFileSync(path.join(dir, 'kho.sqlite'))).ok, 'integrity_check ok'); assert.equal(L.phieu.filter(p => p.deleted).length, ds.filter(p => p.deleted).length);
      // lưu tiếp được (tệp .tmp còn sót không cản trở) và kết quả bền
      s2.save(moi); s2.db.close(); const s3 = new Store(dir); await s3.open('3.8.0'); assert.equal(s3.load().phieu.length, moi.phieu.length); near(tong(s3.load().phieu), tong(moi.phieu), 1e-9); s3.db.close();
    } finally { H.rmDir(dir); }
  }
  // crash khi ghi tệp lưu trữ: không bao giờ có tệp lưu trữ cuối cùng hỏng/nửa vời; ghi lại được
  for (const pha of ['giua-tmp', 'truoc-promote', 'sau-promote']) {
    const dir = H.tmpDir('kho29a-');
    try {
      const r = chay(dir, 'archive', pha, H.stateOf(FX.phieu.filter(p => p.dot === 'L25'), []));
      assert.ok(biKill(r), `lưu trữ ${pha}: ${r.stdout}${r.stderr}`);
      const ds = await Archive.list(dir); assert.ok(ds.every(x => !x.loi), 'mọi tệp lưu trữ liệt kê được đều đọc được');
      if (pha === 'sau-promote') assert.deepEqual(ds.map(x => x.name), ['lo-crash.sqlite']); else assert.deepEqual(ds, [], 'chưa có tệp lưu trữ chính thức');
      const w = await Archive.write(dir, 'lo-crash.sqlite', H.stateOf(FX.phieu.filter(p => p.dot === 'L25'), []), true); assert.equal(w.check.phieu, FX.phieu.filter(p => p.dot === 'L25').length);
      assert.equal((await Archive.read(dir, 'lo-crash.sqlite')).phieu.length, w.check.phieu);
    } finally { H.rmDir(dir); }
  }
});

crit('KHO-30', 'Đối chiếu tổng thể trước/sau nâng cấp (app 3.8.0 → 3.9.0, schema v1→v2): toàn bộ phiếu/cân xe/kiểm kê/ảnh chụp/cấu hình giống từng trường, tổng MT/BDMT/tồn từng kho/lô và tệp chứng thư, lưu trữ nguyên byte; có bản sao lưu trước nâng cấp', async () => {
  const dir = H.tmpDir('kho30-');
  try {
    const st = await taoDuLieu(dir, true); st.save(st.load());
    const truoc = bo(st.load()), R0 = E.resolve(truoc.phieu, truoc.tieuHao, {}).list;
    const tong0 = E.sumRows(E.thNxt(R0, truoc.tieuHao)), ton0 = E.doiSoatLo(E.resolve(truoc.phieu, truoc.tieuHao, {}), truoc.tieuHao).map(r => [r.kho, r.soMT, r.soBD]), bc0 = JSON.stringify(E.bckk(R0, truoc.tieuHao).groups.map(g => [g.key, g.kids.map(k => [k.key, k.clMT, k.clBD])]));
    const files0 = { ct: treeSha(path.join(dir, 'ChungThu')), lt: treeSha(path.join(dir, 'LuuTru')) };
    H.haV1(st); st.db.close(); const v1 = sha(path.join(dir, 'kho.sqlite'));
    const st2 = new Store(dir); await st2.open('3.9.0');   // phiên bản ứng dụng mới → bản sao lưu trước nâng cấp ứng dụng + nâng cấp schema
    assert.ok(st2.migrated && st2.migrated.from === 1); assert.equal(sha(path.join(dir, 'backups', st2.migrated.backup)), v1, 'giữ bản nguồn');
    assert.ok(fs.existsSync(path.join(dir, 'backups', 'kho-truoc-app-3.9.0.sqlite')), 'có bản sao lưu trước khi nâng cấp ứng dụng');
    const sau = bo(st2.load());
    // 1) toàn bộ giao dịch: từng phiếu / cân xe / kiểm kê / ảnh chụp / cấu hình giống từng trường
    const ord = a => a.slice().sort((x, y) => String(x.id).localeCompare(String(y.id)));
    for (const k of ['phieu', 'canXe', 'kiemKe', 'snapshots']) assert.deepEqual(ord(sau[k]), ord(truoc[k]), k);
    for (const k of ['tieuHao', 'cfg', 'khoaSo', 'danhMuc', 'log']) assert.deepEqual(sau[k], truoc[k], k);
    // 2) tổng MT/BDMT, tồn từng kho/lô, bảng nhập–xuất–tồn: giống hệt (so cả chữ số)
    const R1 = E.resolve(sau.phieu, sau.tieuHao, {}).list, tong1 = E.sumRows(E.thNxt(R1, sau.tieuHao));
    assert.deepEqual(tong1, tong0); assert.deepEqual(E.doiSoatLo(E.resolve(sau.phieu, sau.tieuHao, {}), sau.tieuHao).map(r => [r.kho, r.soMT, r.soBD]), ton0);
    assert.equal(JSON.stringify(E.bckk(R1, sau.tieuHao).groups.map(g => [g.key, g.kids.map(k => [k.key, k.clMT, k.clBD])])), bc0);
    near(tong1.nMT + tong1.sMT - tong1.xMT, FX.expected.tonCuoiToanKho.mt, 1e-9); near(tong1.nBD + tong1.sBD - tong1.xBD, FX.expected.tonCuoiToanKho.bdmt, 1e-9);
    assert.equal(sau.canXe.reduce((s, t) => s + t.kl, 0), FX.phieuCan.expected.tongKg);
    // 3) tệp kèm (chứng thư, lưu trữ) không bị động tới
    assert.deepEqual(treeSha(path.join(dir, 'ChungThu')), files0.ct); assert.deepEqual(treeSha(path.join(dir, 'LuuTru')), files0.lt);
    // 4) dữ liệu sau nâng cấp ghi lại và mở lại vẫn giống: không trôi số
    st2.save(st2.load()); st2.db.close(); const st3 = new Store(dir); await st3.open('3.9.0'); const lai = bo(st3.load()); for (const k of ['phieu', 'canXe', 'kiemKe', 'snapshots']) assert.deepEqual(ord(lai[k]), ord(truoc[k]), 'sau ghi lại: ' + k); st3.db.close();
  } finally { H.rmDir(dir); }
});
