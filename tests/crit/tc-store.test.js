'use strict';
// Bằng chứng theo tiêu chí TC: kho dữ liệu SQLite (sql.js), preflight, backup/restore, migration, trường khóa, cô lập theo công ty.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const { Store } = require('../../src/db');
const SL = require('../../src/saoluu');
const { preflightDatabase } = require('../../src/preflight');
const { openWithRecovery } = require('../../src/startup');
const { CompanyRegistry } = require('../../src/company-registry');
const CC = require('../../src/license/company-check');

const MST_A = '0101111111', MST_B = '0202222222';
const mk = p => fs.mkdtempSync(path.join(os.tmpdir(), p || 'tc-store-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const STATE = (n = 3, extra = {}) => ({ phieu: Array.from({ length: n }, (_, i) => ({ id: 'P' + i, loai: 'TT', ngay: '2026-10-0' + (i + 1), ky: '2026-10', dot: 'L1', hinhThuc: 'NK', kho: 'K', mt: 10 + i, doKho: 0.5, bdmt: 5 + i, bdmtTay: true })), canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], ...extra });
const sum = st => st.phieu.reduce((a, p) => a + p.mt, 0);
async function mkStore(dir, { mst = MST_A, ten = 'Cty A', dbId = null, n = 3, bind = true, extra = {} } = {}) {
  const st = new Store(dir); await st.open('3.8.0');
  st.ensureDatabaseId(dbId);
  if (bind) st.applyLicensedCompany({ TenCty: ten, MST: mst, DiaChi: 'Hà Nội' }, { mode: 'new' });
  st.save(STATE(n, extra));
  return st;
}
const pkgOf = (st, over = {}) => SL.taoGoi(st.dir, st.load(), '3.8.0', { productId: SL.PRODUCT_ID, companyId: 'c', mst: st.getCompanyBinding() && st.getCompanyBinding().mst, databaseId: st.getDatabaseId(), schemaVersion: 2, ...over });
const rebuild = (buf, edit) => { const m = SL.zipRead(buf); edit(m); return SL.zipBuild([...m].map(([name, data]) => ({ name, data }))); };
const editManifest = (buf, fn) => rebuild(buf, m => { const man = JSON.parse(m.get('manifest.json').toString('utf8')); fn(man); m.set('manifest.json', Buffer.from(JSON.stringify(man))); });
const files = d => fs.existsSync(d) ? fs.readdirSync(d).sort() : [];
const state0 = st => JSON.stringify([st.load().phieu, st.load().canXe, st.getMeta('giayPhepCongTy'), st.getDatabaseId()]);

crit('TC-11', 'Restore gói/backup khác MST (kể cả chi nhánh 10-3 so với công ty mẹ) bị MST_MISMATCH trước khi ghi; DB đích không đổi', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { mst: MST_A, n: 3 });
    const B = await mkStore(path.join(root, 'B'), { mst: MST_B, n: 5 });
    const branch = await mkStore(path.join(root, 'C'), { mst: MST_A + '-001', n: 4 });
    for (const target of [B, branch]) {
      const before = sha(target.file), snap = state0(target), bks = files(target.backupDir);
      assert.throws(() => target.restoreBundle(SL.moGoi(pkgOf(A).buffer), 'ZIP A'), e => e.code === 'MST_MISMATCH');
      assert.equal(sha(target.file), before); assert.equal(state0(target), snap); assert.deepEqual(files(target.backupDir), bks, 'không tạo bản an toàn/không ghi gì');
      // bản sao lưu SQLite của A đặt vào thư mục backups của đích
      A.dailyBackup(true); const name = 'kho-2026-01-01.sqlite'; fs.copyFileSync(path.join(A.backupDir, files(A.backupDir).find(f => /^kho-\d{4}-\d{2}-\d{2}-\d+\.sqlite$/.test(f))), path.join(target.backupDir, name));
      assert.throws(() => target.restoreBackup(name), e => e.code === 'MST_MISMATCH');
      assert.equal(sha(target.file), before); assert.equal(state0(target), snap);
    }
    // cùng MST: được phép (đối chứng, tránh test luôn từ chối)
    const A2 = await mkStore(path.join(root, 'A2'), { mst: MST_A, n: 2, dbId: A.getDatabaseId() });
    assert.ok(A2.restoreBundle(SL.moGoi(pkgOf(A).buffer), 'ZIP A').backup);
    assert.equal(A2.load().phieu.length, 3);
  } finally { rm(root); }
});

crit('TC-12', 'Restore gói khác product bị từ chối trước khi ghi; DB và thư mục chứng thư không đổi', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'));
    fs.mkdirSync(path.join(A.dir, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(A.dir, 'ChungThu', 'ct.pdf'), 'pdf');
    const pkg = pkgOf(A);
    const before = sha(A.file), snap = state0(A), bks = files(A.backupDir), ct = files(path.join(A.dir, 'ChungThu'));
    // (1) gói có manifest.productId khác → moGoi từ chối ngay khi mở
    const foreign = editManifest(pkg.buffer, man => { man.productId = 'com.hakgroup.baocaongay'; });
    assert.throws(() => SL.moGoi(foreign), /ứng dụng khác/);
    // (2) đã qua bước mở (đối tượng gói giả) → Store.restoreBundle/verifyRestoreBinding từ chối WRONG_PRODUCT_ID
    const opened = SL.moGoi(pkg.buffer); opened.manifest.productId = 'com.hakgroup.baocaongay';
    assert.throws(() => A.restoreBundle(opened, 'ZIP lạ'), e => e.code === 'WRONG_PRODUCT_ID');
    assert.throws(() => SL.verifyRestoreBinding({ productId: 'vn.hak.khodamkeo' }, { mst: MST_A }), e => e.code === 'WRONG_PRODUCT_ID');
    assert.equal(sha(A.file), before); assert.equal(state0(A), snap);
    assert.deepEqual(files(A.backupDir), bks); assert.deepEqual(files(path.join(A.dir, 'ChungThu')), ct);
    assert.equal(SL.verifyRestoreBinding({ productId: SL.PRODUCT_ID, mst: MST_A }, { mst: MST_A }).ok, true);
  } finally { rm(root); }
});

crit('TC-13', 'Crash ở từng pha migration v1→v2 (sao lưu, ghi, flush, tệp .tmp dở): file nguồn nguyên vẹn, mở lại tiếp tục được, số liệu khớp', async () => {
  const root = mk();
  const realCopy = fs.copyFileSync;
  try {
    const SQL = await require('sql.js')();
    const mkV1 = dir => {
      fs.mkdirSync(dir, { recursive: true });
      const db = new SQL.Database();
      db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('schema_version','1');");
      db.exec('CREATE TABLE phieu (id TEXT PRIMARY KEY, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, bdmt, bdmt_tay, kl_go, trang_thai, deleted, deleted_reason, ghi_chu, nguon, can_ids, src, version, created_at, updated_at, extra TEXT)');
      for (let i = 0; i < 20; i++) db.run('INSERT INTO phieu (id, loai, ngay, mt, extra) VALUES (?,?,?,?,?)', ['p' + i, 'TT', '2026-10-01', 1.5 * (i + 1), JSON.stringify({ doiTac: 'QS' + i })]);
      fs.writeFileSync(path.join(dir, 'kho.sqlite'), Buffer.from(db.export()));
      return { n: 20, mt: 1.5 * 210 };
    };
    const faultsBefore = process.env.KHO_FAULT_FLUSH;
    const phases = [
      ['sao lưu nâng cấp ứng dụng', dir => { fs.copyFileSync = (a, b, ...r) => { if (String(b).includes('kho-truoc-app-')) { fs.copyFileSync = realCopy; throw new Error('EIO backup-app'); } return realCopy(a, b, ...r); }; }],
      ['sao lưu trước migration', dir => { fs.copyFileSync = (a, b, ...r) => { if (String(b).includes('kho-truoc-v2-')) { fs.copyFileSync = realCopy; throw new Error('EIO backup-v2'); } return realCopy(a, b, ...r); }; }],
      ['ghi file sau migration (flush)', dir => { const flag = path.join(dir, 'fault.flag'); fs.writeFileSync(flag, '1'); process.env.KHO_FAULT_FLUSH = flag; }],
    ];
    for (const [label, arm] of phases) {
      const dir = path.join(root, label.replace(/\W+/g, '_')), exp = mkV1(dir), before = sha(path.join(dir, 'kho.sqlite'));
      arm(dir);
      await assert.rejects(new Store(dir).open('3.8.0'), /EIO|giả lập|Không ghi/, label);
      fs.copyFileSync = realCopy; if (faultsBefore === undefined) delete process.env.KHO_FAULT_FLUSH; else process.env.KHO_FAULT_FLUSH = faultsBefore;
      assert.equal(sha(path.join(dir, 'kho.sqlite')), before, 'file v1 nguyên vẹn sau crash: ' + label);
      const st = new Store(dir); await st.open('3.8.0'); // resume
      assert.equal(st.schemaVersion(), 2); assert.equal(st.load().phieu.length, exp.n); assert.ok(Math.abs(sum(st.load()) - exp.mt) < 1e-9, 'tổng MT khớp: ' + label);
      assert.equal(st.load().phieu.find(p => p.id === 'p3').doiTac, 'QS3', 'trường extra lên cột thật');
      st.db.close();
    }
    // tệp .tmp dở dang do crash khi ghi (mất điện giữa flush): bị bỏ qua, không thay thế file thật
    const dir = path.join(root, 'tmp_dang'), exp = mkV1(dir);
    fs.writeFileSync(path.join(dir, 'kho.sqlite.tmp'), Buffer.from('nua-chung'));
    const st = new Store(dir); await st.open('3.8.0');
    assert.equal(st.load().phieu.length, exp.n); assert.equal(st.schemaVersion(), 2);
    const backups = files(st.backupDir).filter(f => f.startsWith('kho-truoc-v2-'));
    assert.ok(backups.length >= 1);
    const bk = new Store(dir, 'x'); bk.SQL = st.SQL; assert.equal(bk.inspect(fs.readFileSync(path.join(st.backupDir, backups[0]))).phieu, exp.n, 'bản sao lưu v1 đọc được, đủ số phiếu');
    st.db.close();
  } finally { fs.copyFileSync = realCopy; rm(root); }
});

crit('TC-15', 'Migration/đăng ký lặp lại không nhân đôi: mở lại nhiều lần, gắn công ty lặp, đăng ký hồ sơ legacy lặp', async () => {
  const root = mk();
  try {
    const SQL = await require('sql.js')();
    const dir = path.join(root, 'D'); fs.mkdirSync(dir);
    const db = new SQL.Database();
    db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('schema_version','1');");
    db.exec('CREATE TABLE phieu (id TEXT PRIMARY KEY, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, bdmt, bdmt_tay, kl_go, trang_thai, deleted, deleted_reason, ghi_chu, nguon, can_ids, src, version, created_at, updated_at, extra TEXT)');
    for (let i = 0; i < 12; i++) db.run('INSERT INTO phieu (id, loai, mt, extra) VALUES (?,?,?,?)', ['p' + i, 'TT', i + 1, '{}']);
    fs.writeFileSync(path.join(dir, 'kho.sqlite'), Buffer.from(db.export()));
    let snap = null;
    for (let round = 0; round < 4; round++) {
      const st = new Store(dir); await st.open('3.8.0');
      if (round === 0) assert.ok(st.migrated && st.migrated.from === 1); else assert.ok(!st.migrated, 'không migrate lại ở vòng ' + round);
      const s = st.load(), cur = { n: s.phieu.length, ids: new Set(s.phieu.map(p => p.id)).size, mt: sum(s), logTotal: s._meta.logTotal, mig: files(st.backupDir).filter(f => f.startsWith('kho-truoc-v2-')).length };
      if (round === 0) snap = cur; else assert.deepEqual(cur, snap, 'vòng ' + round);
      assert.equal(cur.n, 12); assert.equal(cur.ids, 12);
      st.applyLicensedCompany({ TenCty: 'Cty A', MST: MST_A, DiaChi: 'HN' }, { mode: 'update' }); // gắn lặp lại
      st.ensureDatabaseId(); st.db.close();
      snap = { ...snap, logTotal: snap.logTotal };
    }
    const st = new Store(dir); await st.open('3.8.0');
    assert.equal(st.applyLicensedCompany({ TenCty: 'Cty A', MST: MST_A, DiaChi: 'HN' }, {}).changed, false, 'gắn lại cùng công ty không đổi gì');
    st.db.close();
    // đăng ký hồ sơ legacy lặp lại không tạo hồ sơ thứ hai
    const reg = new CompanyRegistry(path.join(root, 'userData')); reg.load();
    reg.register({ mst: '', tenCty: 'Mặc định', dataDir: dir, profileDir: path.join(root, 'userData'), legacy: true });
    assert.throws(() => reg.register({ mst: '', tenCty: 'Mặc định', dataDir: dir, profileDir: path.join(root, 'userData'), legacy: true }), e => e.code === 'OVERLAPPING_PATH');
    assert.equal(reg.list().length, 1); assert.equal(new CompanyRegistry(path.join(root, 'userData')).load().companies.length, 1);
  } finally { rm(root); }
});

crit('TC-18', 'Rút ổ dữ liệu ngoài: thiếu thư mục/tệp bị chặn, không tạo DB trắng, người dùng được hỏi (không mở im lặng)', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'));
    const dbId = A.getDatabaseId(); A.dailyBackup(true); A.db.close();
    // thư mục dữ liệu biến mất (ổ rút)
    const gone = path.join(root, 'o-ngoai', 'KhoDuLieu');
    const p1 = await preflightDatabase({ dataDir: gone, expectedDatabaseId: dbId, expectedMst: MST_A });
    assert.equal(p1.code, 'MISSING_DATA_DIR'); assert.equal(fs.existsSync(gone), false, 'không tạo thư mục/DB trống');
    // thư mục còn nhưng tệp kho.sqlite mất
    const half = path.join(root, 'half'); fs.mkdirSync(half);
    const p2 = await preflightDatabase({ dataDir: half, expectedDatabaseId: dbId, expectedMst: MST_A });
    assert.equal(p2.code, 'MISSING_DB_FILE'); assert.deepEqual(files(half), []);
    // thiếu tệp nhưng còn backups → Store không mở dữ liệu trắng
    const lost = path.join(root, 'A2'); fs.cpSync(path.join(root, 'A'), lost, { recursive: true }); fs.rmSync(path.join(lost, 'kho.sqlite'));
    await assert.rejects(new Store(lost).open('3.8.0'), e => e.code === 'DB_HONG' && e.kind === 'mat' && e.backups.length >= 1);
    assert.equal(fs.existsSync(path.join(lost, 'kho.sqlite')), false);
    // quy trình khởi động: store lỗi truy cập → hỏi người dùng, chọn Thoát thì không mở gì
    const asked = [];
    class Unplugged { constructor(d) { this.d = d; } async open() { const e = new Error('ENOENT: ổ đĩa không còn'); e.code = 'ENOENT'; throw e; } }
    const r = await openWithRecovery({ Store: Unplugged, dir: gone, defaultDir: path.join(root, 'mac-dinh'), custom: true, version: '3.8.0', ui: { choose: async o => { asked.push(o); return o.buttons.indexOf('Thoát'); } }, openFolder: () => {} });
    assert.equal(r, null); assert.equal(asked.length, 1);
    assert.ok(asked[0].buttons.includes('Thử lại') && asked[0].buttons.includes('Dùng thư mục mặc định lần này'));
    assert.equal(fs.existsSync(path.join(root, 'mac-dinh')), false, 'không tự dùng/tạo thư mục mặc định');
  } finally { rm(root); }
});

test('một phần TC-19: hết dung lượng khi backup/ghi/khôi phục giữ dữ liệu nguồn và backup tốt (chưa kiểm tra di chuyển thư mục dữ liệu)', async () => {
  const root = mk();
  const realCopy = fs.copyFileSync, realWrite = fs.writeFileSync, realRename = fs.renameSync;
  const enospc = () => { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; return e; };
  try {
    const A = await mkStore(path.join(root, 'A'), { n: 4 });
    const goodBk = A.dailyBackup(true); const goodSha = sha(path.join(A.backupDir, goodBk));
    const dbSha = sha(A.file), snap = state0(A);
    fs.copyFileSync = () => { throw enospc(); };
    assert.throws(() => A.dailyBackup(true), /ENOSPC/);
    assert.equal(A.safetyBackup('x'), null);
    assert.throws(() => A.restoreBackup(goodBk), /dừng lại để không mất dữ liệu|ENOSPC/);
    fs.copyFileSync = realCopy;
    assert.equal(sha(A.file), dbSha); assert.equal(sha(path.join(A.backupDir, goodBk)), goodSha); assert.equal(state0(A), snap);
    // ghi file dữ liệu hết chỗ: báo lỗi, đĩa vẫn bản cũ, bộ nhớ nạp lại từ đĩa
    fs.writeFileSync = (f, ...r) => { if (String(f).endsWith('kho.sqlite.tmp')) throw enospc(); return realWrite(f, ...r); };
    assert.throws(() => A.save(STATE(9), { noBackup: true }), /Không ghi được file dữ liệu/);
    fs.writeFileSync = realWrite;
    assert.equal(sha(A.file), dbSha); assert.equal(A.load().phieu.length, 4);
    // khôi phục gói hết chỗ: dừng trước khi thay dữ liệu
    const pkg = SL.moGoi(pkgOf(A).buffer);
    fs.copyFileSync = () => { throw enospc(); };
    assert.throws(() => A.restoreBundle(pkg, 'ZIP'), /Không tạo được bản sao an toàn/);
    fs.copyFileSync = realCopy;
    assert.equal(sha(A.file), dbSha);
  } finally { fs.copyFileSync = realCopy; fs.writeFileSync = realWrite; fs.renameSync = realRename; rm(root); }
});

crit('TC-26', 'Mẫu Excel/mapping/mặc định của công ty A và B tách biệt: lưu A không làm đổi B, mở lại vẫn độc lập', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { mst: MST_A, extra: { canTemplates: [{ id: 'tA', ten: 'Mẫu A', cot: { soPhieu: 'B' } }], canDefaultTemplate: 'tA', canMap: { soPhieu: 'B', kl: 'H' } } });
    const B = await mkStore(path.join(root, 'B'), { mst: MST_B, extra: { canTemplates: [{ id: 'tB', ten: 'Mẫu B', cot: { soPhieu: 'C' } }], canDefaultTemplate: 'tB', canMap: { soPhieu: 'C', kl: 'K' } } });
    A.applyDelta({ meta: { canTemplates: [{ id: 'tA', ten: 'Mẫu A', cot: { soPhieu: 'B' } }, { id: 'tA2', ten: 'Mẫu A2' }], canDefaultTemplate: 'tA2' } });
    for (const s of [A, B]) s.db.close();
    const A2 = new Store(path.join(root, 'A')), B2 = new Store(path.join(root, 'B')); await A2.open('3.8.0'); await B2.open('3.8.0');
    const a = A2.load(), b = B2.load();
    assert.deepEqual(a.canTemplates.map(t => t.id), ['tA', 'tA2']); assert.equal(a.canDefaultTemplate, 'tA2'); assert.deepEqual(a.canMap, { soPhieu: 'B', kl: 'H' });
    assert.deepEqual(b.canTemplates.map(t => t.id), ['tB']); assert.equal(b.canDefaultTemplate, 'tB'); assert.deepEqual(b.canMap, { soPhieu: 'C', kl: 'K' });
    // gói sao lưu của A không mang mẫu sang B (B từ chối vì khác MST) và B không bị đổi mẫu
    assert.throws(() => B2.restoreBundle(SL.moGoi(pkgOf(A2).buffer), 'ZIP A'), e => e.code === 'MST_MISMATCH');
    assert.deepEqual(B2.load().canTemplates.map(t => t.id), ['tB']);
  } finally { rm(root); }
});

crit('TC-34', 'Gói backup hỏng/cắt dở/traversal/sai băm/schema mới bị từ chối trước khi hoán đổi: DB, chứng thư, lưu trữ không đổi, không để lại tệp dở', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { n: 4 });
    fs.mkdirSync(path.join(A.dir, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(A.dir, 'ChungThu', 'ct.pdf'), 'pdf-goc');
    fs.mkdirSync(path.join(A.dir, 'LuuTru'), { recursive: true }); fs.writeFileSync(path.join(A.dir, 'LuuTru', 'lt.txt'), 'lt-goc');
    const good = pkgOf(A).buffer;
    const before = sha(A.file), snap = state0(A), ct = files(path.join(A.dir, 'ChungThu')), lt = files(path.join(A.dir, 'LuuTru')), top = files(A.dir);
    const check = () => { assert.equal(sha(A.file), before); assert.equal(state0(A), snap); assert.deepEqual(files(path.join(A.dir, 'ChungThu')), ct); assert.deepEqual(files(path.join(A.dir, 'LuuTru')), lt); assert.deepEqual(files(A.dir).filter(f => f.startsWith('.khoi-phuc') || f === 'restore.journal.json'), []); assert.equal(fs.readFileSync(path.join(A.dir, 'ChungThu', 'ct.pdf'), 'utf8'), 'pdf-goc'); };
    // 1. cắt dở / hỏng cấu trúc / sai CRC / thiếu manifest
    assert.throws(() => SL.moGoi(good.subarray(0, good.length - 40)), /không phải tệp gói|cắt dở|hỏng/);
    const flipped = Buffer.from(good); flipped[30 + 'kho.json'.length + 1] ^= 0xff;
    assert.throws(() => SL.moGoi(flipped));
    assert.throws(() => SL.moGoi(rebuild(good, m => m.delete('manifest.json'))), /manifest/);
    assert.throws(() => SL.moGoi(Buffer.from('khong phai zip')));
    // 2. traversal / tên tệp không an toàn
    for (const name of ['../evil.txt', 'ChungThu/../../evil.txt', '/abs.txt', 'ChungThu/CON']) assert.throws(() => SL.moGoi(SL.zipBuild([{ name, data: Buffer.from('x') }])), /không an toàn|manifest/, name);
    assert.throws(() => SL.zipRead(SL.zipBuild([{ name: '../evil.txt', data: Buffer.from('x') }])), /không an toàn/);
    // 3. sai băm / thiếu tệp / thừa tệp: moGoi báo ok=false, apDungGoi/restoreBundle từ chối
    for (const edit of [m => m.set('ChungThu/ct.pdf', Buffer.from('bi-sua')), m => m.delete('ChungThu/ct.pdf'), m => m.set('ChungThu/thua.pdf', Buffer.from('thua')), m => m.set('kho.json', Buffer.from('{hong'))]) {
      const o = SL.moGoi(rebuild(good, edit));
      assert.equal(o.ok, false); assert.ok(o.problems.length >= 1);
      assert.throws(() => A.restoreBundle(o, 'ZIP hỏng'), /không hợp lệ/);
      check();
    }
    // 4. schema mới hơn app hỗ trợ
    const newer = SL.moGoi(editManifest(good, man => { man.schemaVersion = 3; }));
    assert.throws(() => A.restoreBundle(newer, 'ZIP schema mới'), e => e.code === 'UNSUPPORTED_SCHEMA');
    check();
    // 5. hợp lệ vẫn khôi phục được (đối chứng)
    assert.ok(A.restoreBundle(SL.moGoi(good), 'ZIP tốt').backup);
    assert.deepEqual(files(A.dir).filter(f => !top.includes(f)).filter(f => f.startsWith('.khoi-phuc')), []);
  } finally { rm(root); }
});

crit('TC-35', 'DB/gói cùng MST nhưng khác databaseId: bị DATABASE_ID_MISMATCH, chỉ thay thế khi quản trị xác nhận (confirmDatabaseIdMismatch)', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { n: 3, dbId: 'db-id-A' });
    const other = await mkStore(path.join(root, 'O'), { n: 7, dbId: 'db-id-OTHER' }); // cùng MST_A
    // preflight cấp tệp: cùng MST khác databaseId
    other.db.close();
    const pre = await preflightDatabase({ dataDir: path.join(root, 'O'), expectedDatabaseId: 'db-id-A', expectedMst: MST_A });
    assert.equal(pre.code, 'DATABASE_ID_MISMATCH'); assert.match(pre.message, /quản trị viên/);
    const O = new Store(path.join(root, 'O')); await O.open('3.8.0');
    const before = sha(A.file), snap = state0(A);
    const bundle = () => SL.moGoi(pkgOf(O).buffer);
    assert.throws(() => A.restoreBundle(bundle(), 'ZIP O'), e => e.code === 'DATABASE_ID_MISMATCH');
    assert.throws(() => A.restoreBundle(bundle(), 'ZIP O', { confirmDatabaseIdMismatch: false }), e => e.code === 'DATABASE_ID_MISMATCH');
    assert.equal(sha(A.file), before); assert.equal(state0(A), snap);
    // backup SQLite
    O.dailyBackup(true); const bk = files(O.backupDir).find(f => /^kho-\d{4}-\d{2}-\d{2}-\d+\.sqlite$/.test(f)); fs.copyFileSync(path.join(O.backupDir, bk), path.join(A.backupDir, 'kho-2026-02-02.sqlite'));
    assert.throws(() => A.restoreBackup('kho-2026-02-02.sqlite'), e => e.code === 'DATABASE_ID_MISMATCH');
    assert.equal(sha(A.file), before);
    // quản trị xác nhận → được thay thế
    const res = A.restoreBundle(bundle(), 'ZIP O', { confirmDatabaseIdMismatch: true });
    assert.equal(res.state.phieu.length, 7); assert.ok(res.backup, 'có bản an toàn trước khi thay');
  } finally { rm(root); }
});

crit('TC-36', 'DB chưa rõ binding: preflight/mở không tự gán MST; gắn công ty phải qua xác nhận (confirm/warn), không âm thầm', async () => {
  const root = mk();
  try {
    const U = await mkStore(path.join(root, 'U'), { bind: false, n: 5 }); U.db.close();
    const before = sha(path.join(root, 'U', 'kho.sqlite'));
    const pre = await preflightDatabase({ dataDir: path.join(root, 'U'), expectedMst: MST_A });
    assert.equal(pre.ok, true); assert.equal(pre.binding, null); assert.equal(pre.actualMst, null);
    assert.equal(sha(path.join(root, 'U', 'kho.sqlite')), before, 'preflight chỉ đọc');
    const st = new Store(path.join(root, 'U')); await st.open('3.8.0');
    assert.equal(st.getCompanyBinding(), null, 'mở dữ liệu không tự gán MST');
    assert.equal(st.hasBusinessData(), true);
    const company = { TenCty: 'CTY A', MST: MST_A };
    for (const mode of [null, 'update']) assert.equal(CC.assess({ binding: null, old: {}, company, hasData: st.hasBusinessData(), mode }).action, 'confirm', 'cần người dùng xác nhận trước khi gắn: ' + mode);
    assert.equal(CC.assess({ binding: null, old: { mst: MST_B, ten: 'Khác' }, company, hasData: true, mode: 'update' }).action, 'warn');
    assert.equal(CC.assess({ binding: null, old: { ten: 'Tên khác' }, company, hasData: true, mode: null }).action, 'warn');
    assert.equal(st.getCompanyBinding(), null, 'chưa xác nhận thì chưa gắn');
    // gói của công ty có MST nhập vào DB chưa binding: không đổi binding (chỉ cho khôi phục theo luồng admin)
    st.db.close();
  } finally { rm(root); }
});

crit('TC-42', 'Schema mới hơn app hỗ trợ: Store/preflight/restore chặn ghi, thông báo hướng dẫn dùng bản mới hơn; dữ liệu không đổi', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { n: 4 });
    const current = fs.readFileSync(A.file);
    A.db.run("UPDATE meta SET value = '3' WHERE key = 'schema_version'"); A.flush(); A.db.close();
    const newer = fs.readFileSync(A.file), bks = files(A.backupDir);
    const pre = await preflightDatabase({ dataDir: A.dir });
    assert.equal(pre.ok, false); assert.equal(pre.code, 'UNSUPPORTED_SCHEMA'); assert.match(pre.message, /cao hơn phiên bản ứng dụng hỗ trợ/);
    await assert.rejects(new Store(A.dir).open('3.8.0'), /mới hơn/);
    await assert.rejects(new Store(A.dir).open(), /bản này hỗ trợ đến v2/);
    assert.deepEqual(fs.readFileSync(A.file), newer, 'không ghi gì vào file');
    assert.deepEqual(files(A.backupDir), bks, 'không tạo bản sao lưu nâng cấp');
    // luồng khởi động: hỏi người dùng (Thử lại / Thoát), không mở dữ liệu
    const asked = [];
    const r = await openWithRecovery({ Store, dir: A.dir, defaultDir: A.dir, custom: false, version: '3.8.0', ui: { choose: async o => { asked.push(o); return o.buttons.indexOf('Thoát'); } } });
    assert.equal(r, null); assert.match(asked[0].detail, /mới hơn/);
    // PRAGMA user_version cao hơn cũng bị chặn
    const B = await mkStore(path.join(root, 'B')); B.db.exec('PRAGMA user_version = 99'); B.flush(); B.db.close();
    assert.equal((await preflightDatabase({ dataDir: path.join(root, 'B') })).code, 'UNSUPPORTED_SCHEMA');
    // restore bản sao lưu / gói có schema mới
    fs.writeFileSync(A.file, current);
    const R = new Store(A.dir); await R.open('3.8.0');
    fs.writeFileSync(path.join(R.backupDir, 'future.sqlite'), newer);
    assert.throws(() => R.restoreBackup('future.sqlite'), /mới hơn/);
    assert.throws(() => R.restoreBundle(SL.moGoi(editManifest(pkgOf(R).buffer, man => { man.schemaVersion = 9; })), 'ZIP'), e => e.code === 'UNSUPPORTED_SCHEMA');
    assert.deepEqual(fs.readFileSync(R.file), current);
  } finally { rm(root); }
});

crit('TC-45', 'MST đối tác khác trên phiếu/phiếu cân: lưu và đọc đúng trong context công ty; không đổi owner binding, không làm backup/restore báo MST_MISMATCH', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { mst: MST_A, n: 2 });
    const phieu = [...STATE(2).phieu, { id: 'PD', loai: 'TT', ngay: '2026-10-09', ky: '2026-10', dot: 'L1', hinhThuc: 'NK', kho: 'K', mt: 30, doKho: 0.5, doiTac: 'CÔNG TY ĐỐI TÁC · MST 0309999999-002', ghiChu: 'MST ' + MST_B }];
    const canXe = [{ id: 'CX1', tram: 'T1', soPhieu: '123', ngay: '2026-10-09', kl: 31.2, khachHang: 'MST ' + MST_B, nguonGoc: 'MST 0303333333' }];
    A.save({ ...STATE(2), phieu, canXe });
    const s = A.load();
    assert.equal(s.phieu.find(p => p.id === 'PD').doiTac, 'CÔNG TY ĐỐI TÁC · MST 0309999999-002');
    assert.equal(s.canXe[0].khachHang, 'MST ' + MST_B);
    assert.equal(A.getCompanyBinding().mst, MST_A, 'owner binding không đổi vì MST đối tác');
    const pre = await preflightDatabase({ dataDir: A.dir, expectedDatabaseId: A.getDatabaseId(), expectedMst: MST_A });
    assert.equal(pre.ok, true); assert.equal(pre.actualMst, MST_A);
    const pkg = pkgOf(A); assert.equal(pkg.manifest.mst, MST_A);
    const res = A.restoreBundle(SL.moGoi(pkg.buffer), 'ZIP A'); // không MST_MISMATCH dù dữ liệu chứa MST khác
    assert.equal(res.state.phieu.length, 3); assert.equal(A.getCompanyBinding().mst, MST_A);
    A.dailyBackup(true); const bk = files(A.backupDir).find(f => /^kho-\d{4}-\d{2}-\d{2}-\d+\.sqlite$/.test(f));
    assert.equal(A.restoreBackup(bk).canXe.length, 1);
  } finally { rm(root); }
});

crit('TC-46', 'Gói nghiệp vụ không ghi đè trạng thái bảo mật: tai_khoan/khóa đăng nhập/license/đồng hồ/databaseId/binding giữ nguyên dù gói cố tình chứa chúng', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { n: 3 });
    const decoys = { 'tai_khoan.json': '{"mode":"account","giu":"auth"}', 'dang_nhap_sai.json': '{"failures":2,"retryAt":1}', 'clock.json': '{"t":1999999999}', 'hakr1-consumed.json': '["r1"]', 'license/license.json': '{"giu":"license"}', 'license/clock.json': '{"t":1999999999}' };
    for (const [n, v] of Object.entries(decoys)) { fs.mkdirSync(path.dirname(path.join(A.dir, n)), { recursive: true }); fs.writeFileSync(path.join(A.dir, n), v); }
    A.setMeta('dongHoCuoi', '1999999999');
    const bindingBefore = A.getMeta('giayPhepCongTy'), dbId = A.getDatabaseId(), clock = A.getMeta('dongHoCuoi');
    const good = pkgOf(A).buffer;
    const names = [...SL.zipRead(good).keys()];
    assert.ok(names.every(n => n === 'kho.json' || n === 'manifest.json' || n.startsWith('ChungThu/') || n.startsWith('LuuTru/')), 'gói nghiệp vụ không chứa tệp bảo mật: ' + names.join(','));
    // gói độc hại: liệt kê tệp bảo mật trong manifest (băm hợp lệ) và đưa trạng thái bảo mật vào kho.json
    const evil = rebuild(good, m => {
      const man = JSON.parse(m.get('manifest.json').toString('utf8')); const payload = JSON.parse(m.get('kho.json').toString('utf8'));
      payload.state.giayPhepCongTy = { mst: '0999999999', ten: 'GIẢ' }; payload.state.dongHoCuoi = '1'; payload.state.databaseId = 'gia-mao'; payload.state.licenseKey = 'x';
      const kho = Buffer.from(JSON.stringify(payload)); m.set('kho.json', kho); man.files.find(f => f.path === 'kho.json').sha256 = SL.sha256(kho); man.files.find(f => f.path === 'kho.json').size = kho.length;
      for (const [n] of Object.entries({ 'tai_khoan.json': 1, 'license/license.json': 1, 'clock.json': 1, 'dang_nhap_sai.json': 1 })) { const d = Buffer.from('{"hacked":true}'); m.set(n, d); man.files.push({ path: n, size: d.length, sha256: SL.sha256(d) }); }
      m.set('manifest.json', Buffer.from(JSON.stringify(man)));
    });
    const opened = SL.moGoi(evil);
    A.restoreBundle(opened, 'ZIP độc hại');
    for (const [n, v] of Object.entries(decoys)) assert.equal(fs.readFileSync(path.join(A.dir, n), 'utf8'), v, n + ' không bị ghi đè');
    assert.equal(A.getMeta('giayPhepCongTy'), bindingBefore); assert.equal(A.getDatabaseId(), dbId); assert.equal(A.getMeta('dongHoCuoi'), clock);
    assert.equal(A.getMeta('licenseKey'), null);
  } finally { rm(root); }
});

crit('TC-57', 'Đọc DB lỗi / rỗng / schema lạ / MST sai trước Store/migrator: không ghi, không migrate, mã lỗi phân biệt, không tạo DB trắng', async () => {
  const root = mk();
  try {
    const mkDir = n => { const d = path.join(root, n); fs.mkdirSync(d, { recursive: true }); return d; };
    const good = await mkStore(mkDir('good'), { n: 6 }); good.db.close();
    const goodBuf = fs.readFileSync(path.join(root, 'good', 'kho.sqlite'));
    const variants = {
      zero: Buffer.alloc(0), garbage: Buffer.from('khong phai sqlite '.repeat(200)), truncated: goodBuf.subarray(0, Math.floor(goodBuf.length / 3)),
      damaged: (() => { const b = Buffer.from(goodBuf); for (let i = b.length >> 1; i < (b.length >> 1) + 4096 && i < b.length; i++) b[i] = 0xAB; return b; })(),
    };
    const codes = {};
    for (const [n, buf] of Object.entries(variants)) {
      const d = mkDir(n); fs.writeFileSync(path.join(d, 'kho.sqlite'), buf);
      const before = sha(path.join(d, 'kho.sqlite')), listing = files(d);
      const pre = await preflightDatabase({ dataDir: d, expectedMst: MST_A });
      assert.equal(pre.ok, false, n); codes[n] = pre.code; assert.equal(pre.code, 'DB_CORRUPT', n);
      await assert.rejects(new Store(d).open('3.8.0'), e => e.code === 'DB_HONG' && e.kind === 'hong', 'Store.open ' + n);
      assert.equal(sha(path.join(d, 'kho.sqlite')), before, 'không ghi/đổi: ' + n);
      assert.deepEqual(files(d).filter(f => f !== 'backups'), listing.filter(f => f !== 'backups'), 'không tạo tệp mới: ' + n);
    }
    // schema lạ
    const newer = mkDir('newer'); fs.cpSync(path.join(root, 'good'), newer, { recursive: true });
    const ns = new Store(newer); await ns.open(); ns.db.run("UPDATE meta SET value='7' WHERE key='schema_version'"); ns.flush(); ns.db.close();
    // MST sai (DB v1 có binding khác): preflight chặn trước khi Store/migrator chạm vào
    const wrong = mkDir('wrongmst'); fs.cpSync(path.join(root, 'good'), wrong, { recursive: true });
    const wb = sha(path.join(wrong, 'kho.sqlite'));
    const results = {
      schema: await preflightDatabase({ dataDir: newer, expectedMst: MST_A }),
      mst: await preflightDatabase({ dataDir: wrong, expectedMst: MST_B }),
      db: await preflightDatabase({ dataDir: wrong, expectedDatabaseId: 'db-khac', expectedMst: MST_A }),
    };
    assert.deepEqual([results.schema.code, results.mst.code, results.db.code], ['UNSUPPORTED_SCHEMA', 'MST_MISMATCH', 'DATABASE_ID_MISMATCH']);
    assert.equal(new Set([...Object.values(codes), ...Object.values(results).map(r => r.code)]).size, 4, 'DB_CORRUPT, UNSUPPORTED_SCHEMA, MST_MISMATCH, DATABASE_ID_MISMATCH phân biệt được');
    assert.equal(sha(path.join(wrong, 'kho.sqlite')), wb);
    // dữ liệu tốt vẫn qua
    assert.equal((await preflightDatabase({ dataDir: path.join(root, 'good'), expectedMst: MST_A })).ok, true);
  } finally { rm(root); }
});

crit('TC-40', 'Sửa trường công ty do giấy phép khóa (tên, MST, địa chỉ) bằng lưu toàn bộ/delta/khôi phục: bị từ chối giữ giá trị giấy phép, có ghi nhật ký; trường không khóa vẫn sửa được', async () => {
  const root = mk();
  try {
    const A = await mkStore(path.join(root, 'A'), { mst: MST_A, ten: 'Cty A' });
    const locked = JSON.parse(A.getMeta('company')); assert.equal(locked.mst, MST_A); assert.equal(locked.ten, 'Cty A');
    const hack = { ...locked, mst: '0999999999', ten: 'CTY GIẢ MẠO', diaChi: 'Địa chỉ giả', sdt: '0909' };
    // 1. lưu toàn bộ (state:save / nhập JSON)
    A.save({ ...A.load(), company: hack });
    let c = JSON.parse(A.getMeta('company'));
    assert.deepEqual([c.mst, c.ten, c.diaChi], [locked.mst, locked.ten, locked.diaChi]); assert.equal(c.sdt, '0909', 'trường không khóa vẫn lưu');
    assert.equal(A.getCompanyBinding().mst, MST_A);
    // 2. delta (state:delta)
    A.applyDelta({ meta: { company: { ...hack, mst: '0888888888' } } });
    c = JSON.parse(A.getMeta('company')); assert.deepEqual([c.mst, c.ten, c.diaChi], [locked.mst, locked.ten, locked.diaChi]);
    // 3. thiếu company trong trạng thái gửi lên: không làm mất thông tin công ty
    A.save({ ...A.load(), company: undefined });
    assert.equal(JSON.parse(A.getMeta('company')).mst, MST_A);
    // 4. khôi phục gói cùng MST nhưng tên khác
    const pkgState = A.load(); pkgState.company = { ...hack };
    const pkg = SL.taoGoi(A.dir, pkgState, '3.8.0', { productId: SL.PRODUCT_ID, mst: MST_A, databaseId: A.getDatabaseId(), schemaVersion: 2 });
    A.restoreBundle(SL.moGoi(pkg.buffer), 'ZIP');
    c = JSON.parse(A.getMeta('company')); assert.deepEqual([c.mst, c.ten, c.diaChi], [locked.mst, locked.ten, locked.diaChi]);
    // nhật ký
    const rows = A.db.exec("SELECT action, detail FROM audit_log WHERE action = 'TRUONG_KHOA_BI_TU_CHOI'")[0].values;
    assert.ok(rows.length >= 3); assert.match(rows[0][1], /mst/);
    // dữ liệu chưa gắn công ty: không khóa (giữ hành vi cũ)
    const U = await mkStore(path.join(root, 'U'), { bind: false });
    U.save({ ...U.load(), company: { ten: 'Tự nhập', mst: MST_B } });
    assert.equal(JSON.parse(U.getMeta('company')).mst, MST_B);
  } finally { rm(root); }
});
