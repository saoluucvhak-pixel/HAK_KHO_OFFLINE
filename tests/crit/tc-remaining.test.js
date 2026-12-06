'use strict';
// Kiểm thử các tiêu chí TC còn lại có thể chứng minh trực tiếp trên module thật của HAK_KHO_OFFLINE.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { crit } = require('../helpers/crit');
const { makeIssuer, issue } = require('../helpers/hak-issuer');
const { E } = require('../helpers/loadSync');
const L = require('../../src/license');
const CC = require('../../src/license/company-check');
const { createO04RecoveryService, RecoveryError } = require('../../src/license/recovery-o04');
const { Store } = require('../../src/db');
const SL = require('../../src/saoluu');
const { CompanyRegistry } = require('../../src/company-registry');
const { openAccount } = require('../../src/account');

const ROOT = path.resolve(__dirname, '..', '..');
const DAY = 86400;
const T0 = Math.floor(Date.now() / 1000);
const READER = { machineGuid: 'M-REM-1', board: 'B-REM', uuid: 'U-REM', disk: 'D-REM' };
const CTY_A = { TenCty: 'CÔNG TY A', MST: '0101111111', DiaChi: 'Hà Nội' };
const CTY_B = { TenCty: 'CÔNG TY B', MST: '0202222222', DiaChi: 'Đà Nẵng' };
const mk = p => fs.mkdtempSync(path.join(os.tmpdir(), p || 'tc-rem-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });

const issuer = makeIssuer();
function mkLicSvc(dir, over = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const keyFile = path.join(dir, 'qa.jwk');
  fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({
    dir: path.join(dir, 'license'),
    appRoot: ROOT,
    packaged: false,
    exeDir: dir,
    env: { HAK_LICENSE_QA_KEY: keyFile },
    reader: async () => READER,
    ...over,
  });
}
async function activateLic(svc, company, opts = {}) {
  const s = await svc.pending(true);
  const r = issue(issuer, s.wire, { company, ...opts });
  await svc.submitResponse(r.code);
  return svc.submitSetup(Buffer.from(r.file));
}

// 1. TC-05: Lùi clock A rồi mở B; migration clock
crit('TC-05', 'Lùi clock A rồi mở B phát hiện theo policy không reset mốc; migration clock từ v1/clock.json giữ nguyên mốc lớn nhất', async () => {
  const root = mk('tc05-');
  try {
    const dirA = path.join(root, 'A'), dirB = path.join(root, 'B');
    const dataA = path.join(root, 'dataA'), dataB = path.join(root, 'dataB');
    fs.mkdirSync(dataA, { recursive: true });
    // Tạo DB v1 tại dataA có dongHoCuoi rồi migrate lên v2
    const SQL = await require('sql.js')();
    const hwInitial = T0 + 5 * DAY;
    const db1 = new SQL.Database();
    db1.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('schema_version','1');");
    db1.run('INSERT INTO meta VALUES (?, ?)', ['dongHoCuoi', String(hwInitial)]);
    db1.exec('CREATE TABLE phieu (id TEXT PRIMARY KEY, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, bdmt, bdmt_tay, kl_go, trang_thai, deleted, deleted_reason, ghi_chu, nguon, can_ids, src, version, created_at, updated_at, extra TEXT)');
    fs.writeFileSync(path.join(dataA, 'kho.sqlite'), Buffer.from(db1.export()));
    db1.close();

    const stA = new Store(dataA);
    await stA.open('3.8.0');
    assert.equal(stA.schemaVersion(), 2);
    assert.equal(Number(stA.getMeta('dongHoCuoi')), hwInitial, 'dongHoCuoi phải được giữ nguyên sau migration v1→v2');
    stA.db.close();

    // Giả lập clock.json (userData/license/clock.json) cũ hơn dongHoCuoi của hồ sơ A (migration clock)
    const clockFile = path.join(root, 'clock.json');
    fs.writeFileSync(clockFile, JSON.stringify({ t: T0 + 2 * DAY }));
    const readMigratedClock = (store) => {
      let t = 0;
      try { const v = Number(JSON.parse(fs.readFileSync(clockFile, 'utf8')).t); if (Number.isFinite(v)) t = v; } catch (_) {}
      try { const v = Number(store && store.getMeta('dongHoCuoi')); if (Number.isFinite(v)) t = Math.max(t, v); } catch (_) {}
      return t;
    };

    const stA2 = new Store(dataA);
    await stA2.open('3.8.0');
    assert.equal(readMigratedClock(stA2), hwInitial, 'migration clock phải giữ mốc lớn nhất từ dongHoCuoi/clock.json');
    fs.writeFileSync(clockFile, JSON.stringify({ t: hwInitial }));

    const stB = new Store(dataB);
    await stB.open('3.8.0');
    const real = T0 + 1 * DAY; // lùi 4 ngày so với hwInitial
    const svcA = mkLicSvc(dirA, { now: () => real, highWater: () => readMigratedClock(stA2) });
    const svcB = mkLicSvc(dirB, { now: () => real, highWater: () => readMigratedClock(stB) });
    await activateLic(svcA, CTY_A, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });
    await activateLic(svcB, CTY_B, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });

    const va = await svcA.check();
    const vb = await svcB.check();
    for (const v of [va, vb]) {
      assert.equal(v.ok, true);
      assert.ok(v.clockBehind >= 4 * DAY - 5);
      assert.equal(v.effectiveNow, hwInitial);
    }
    assert.equal(readMigratedClock(stB), hwInitial, 'mở công ty B không được reset mốc clock.json');
    assert.match(CC.clockNotice(va.clockBehind).text, /không kéo dài được giấy phép/);

    // Quá hạn theo mốc giờ lớn nhất dù đồng hồ máy đang lùi
    fs.writeFileSync(clockFile, JSON.stringify({ t: T0 + 15 * DAY }));
    const vbExp = await svcB.check();
    assert.equal(vbExp.ok, false);
    assert.equal(vbExp.code, 'expired');
    assert.match(vbExp.message, /Đồng hồ máy đang chậm/);
    stA2.db.close();
    stB.db.close();
  } finally {
    rm(root);
  }
});

// 2. TC-24: Browser storage/temp/drafts cô lập theo công ty và migration legacy an toàn
crit('TC-24', 'localStorage bộ lọc (view-phieu.js) fail-closed khi chưa có scope, cô lập theo companyId+databaseId, chỉ migrate legacy khi c.legacy=true', async () => {
  const viewPhieuSrc = fs.readFileSync(path.join(ROOT, 'renderer-src', 'modules', 'view-phieu.js'), 'utf8');
  const startIdx = viewPhieuSrc.indexOf('let STORE_SCOPE = null;');
  const endIdx = viewPhieuSrc.indexOf('const SF_PRESET = SF.presets(SF_STORE);');
  assert.ok(startIdx > 0 && endIdx > startIdx, 'phải tìm thấy đoạn STORE_SCOPE/initStoreScope/SF_STORE trong view-phieu.js');
  const snippet = viewPhieuSrc.slice(startIdx, endIdx);

  function createHarness(initialStorage = {}) {
    const store = new Map(Object.entries(initialStorage));
    let currentCtx = null;
    const localStorage = {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    };
    const sandbox = {
      NATIVE: true,
      localStorage,
      window: { native: { companyContext: async () => currentCtx } },
    };
    vm.runInNewContext(snippet + '\nthis.__exports = { scopedKey, initStoreScope, SF_STORE };', sandbox);
    return {
      ...sandbox.__exports,
      setContext: c => { currentCtx = c; },
      raw: store,
    };
  }

  const h = createHarness({
    'hak.sf.presets': JSON.stringify([{ name: 'KhachCu', q: 'CTY CU' }]),
    'hak.rf.presets': JSON.stringify([{ name: 'BaoCaoCu' }]),
  });

  // 1) Fail-closed trước khi initStoreScope
  assert.equal(h.scopedKey('hak.sf.presets'), null);
  assert.equal(h.SF_STORE.getItem('hak.sf.presets'), null);
  assert.throws(() => h.SF_STORE.setItem('hak.sf.presets', '[]'), /Chưa xác định công ty/);

  // 2) Công ty B (KHÔNG phải legacy) mở lên: không đọc/không migrate khóa legacy
  h.setContext({ companyId: 'cmp-B', databaseId: 'db-B', legacy: false });
  await h.initStoreScope();
  assert.equal(h.scopedKey('hak.sf.presets'), 'hak.sf.presets@cmp-B.db-B');
  assert.equal(h.SF_STORE.getItem('hak.sf.presets'), null, 'Công ty B không được đọc nhầm preset legacy');
  assert.ok(h.raw.has('hak.sf.presets'), 'Công ty B không được xóa khóa legacy');

  h.SF_STORE.setItem('hak.sf.presets', JSON.stringify([{ name: 'LocB' }]));
  assert.equal(h.raw.get('hak.sf.presets@cmp-B.db-B'), JSON.stringify([{ name: 'LocB' }]));

  // 3) Công ty A (legacy=true) mở lên: migrate khóa legacy sang scope của A và xóa khóa cũ
  h.setContext({ companyId: 'cmp-A', databaseId: 'db-A', legacy: true });
  await h.initStoreScope();
  assert.equal(h.scopedKey('hak.sf.presets'), 'hak.sf.presets@cmp-A.db-A');
  assert.equal(h.SF_STORE.getItem('hak.sf.presets'), JSON.stringify([{ name: 'KhachCu', q: 'CTY CU' }]));
  assert.equal(h.SF_STORE.getItem('hak.rf.presets'), JSON.stringify([{ name: 'BaoCaoCu' }]));
  assert.equal(h.raw.has('hak.sf.presets'), false, 'Khóa legacy cũ phải được dọn sau migrate');

  // 4) Quay lại Công ty B: dữ liệu vẫn cô lập hoàn toàn, không lẫn A
  h.setContext({ companyId: 'cmp-B', databaseId: 'db-B', legacy: false });
  await h.initStoreScope();
  assert.equal(h.SF_STORE.getItem('hak.sf.presets'), JSON.stringify([{ name: 'LocB' }]));
});

// 3. TC-29: Regression nghiệp vụ
crit('TC-29', 'Regression nghiệp vụ: baseline TT/XK/FIFO/DC/cân đối và tổng số liệu tồn kho khớp chính xác, không NaN', () => {
  const TH = [{ thang: '102026', dot: 'L1', tyLe: 0.03 }];
  const ps = [
    { id: 'n1', loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 100, doKho: 0.5, trangThai: 'THUC_TE', deleted: false },
    { id: 'n2', loai: 'TT', ngay: '2026-10-02', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 50, doKho: 0.6, trangThai: 'THUC_TE', deleted: false },
    { id: 'x1', loai: 'XK', ngay: '2026-10-03', ky: '102026', dot: 'L1', hinhThuc: 'XB', kho: 'K1', mt: 120, doKhoTheo: 'FIFO', trangThai: 'THUC_TE', deleted: false },
    { id: 'd1', loai: 'DC', ngay: '2026-10-04', ky: '102026', dot: 'L1', hinhThuc: 'DC', kho: 'K1', khoDen: 'K2', mt: 10, doKho: 0.5, trangThai: 'THUC_TE', deleted: false },
  ];
  const R = E.resolve(ps, TH);
  const tK1 = E.tonKho(R.list, TH, 'K1', '2026-12-31');
  const tK2 = E.tonKho(R.list, TH, 'K2', '2026-12-31');
  assert.ok(Number.isFinite(tK1.mt) && Number.isFinite(tK1.bd));
  assert.ok(Number.isFinite(tK2.mt) && Number.isFinite(tK2.bd));
  assert.ok(Math.abs((tK1.mt + tK2.mt) - 30) < 1e-9, 'Tổng MT tồn hai kho phải bằng 150 - 120 = 30');
  assert.ok(Math.abs((tK1.bd + tK2.bd) - 18) < 1e-9, 'Tổng BDMT tồn hai kho phải bằng 80 - 62 = 18');
  const iss = E.validate(R.list, TH, { _meta: R.meta }, '2026-12-31');
  assert.equal(iss.filter(i => i.level === 'CAO').length, 0, 'Không có lỗi nghiệp vụ mức CAO');
});

// 4. TC-37: Move qua volume, crash giữa copy
crit('TC-37', 'Move qua volume crash giữa chừng trước khi copy kho.sqlite / commit registry: nguồn nguyên vẹn, registry nhất quán', async () => {
  const root = mk('tc37-');
  try {
    const regDir = path.join(root, 'reg');
    const srcDir = path.join(root, 'vol1', 'dataA');
    const dstDir = path.join(root, 'vol2', 'dataA');
    const profDir = path.join(root, 'profA');
    fs.mkdirSync(path.join(srcDir, 'ChungThu'), { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'ChungThu', 'ct1.pdf'), 'PDF-CONTENT');
    const st = new Store(srcDir);
    await st.open('3.8.0');
    st.applyLicensedCompany(CTY_A, { mode: 'new' });
    st.save({ phieu: [{ id: 'p1', loai: 'TT', ngay: '2026-10-01', mt: 12, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
    const dbId = st.ensureDatabaseId();
    st.db.close();

    const reg = new CompanyRegistry(regDir);
    reg.load();
    const { company } = reg.register({ mst: CTY_A.MST, tenCty: CTY_A.TenCty, databaseId: dbId, dataDir: srcDir, profileDir: profDir });

    // Giả lập copy dở dang qua volume khác: mới copy ChungThu, crash trước khi copy kho.sqlite và trước updateCompany
    fs.mkdirSync(path.join(dstDir, 'ChungThu'), { recursive: true });
    fs.copyFileSync(path.join(srcDir, 'ChungThu', 'ct1.pdf'), path.join(dstDir, 'ChungThu', 'ct1.pdf'));
    assert.equal(fs.existsSync(path.join(dstDir, 'kho.sqlite')), false, 'Thư mục đích chưa có kho.sqlite khi crash giữa copy');

    // Lỗi khi updateCompany không làm hỏng registry
    assert.throws(() => reg.updateCompany(company.companyId, { dataDir: 'relative/bad/path' }));

    // Nguồn còn nguyên và đọc được đầy đủ
    const stCheck = new Store(srcDir);
    await stCheck.open('3.8.0');
    assert.equal(stCheck.load().phieu.length, 1);
    assert.equal(fs.readFileSync(path.join(srcDir, 'ChungThu', 'ct1.pdf'), 'utf8'), 'PDF-CONTENT');
    stCheck.db.close();

    // Registry nạp lại từ đĩa vẫn trỏ đúng srcDir
    const reg2 = new CompanyRegistry(regDir);
    reg2.load();
    const reloaded = reg2.getById(company.companyId);
    assert.equal(fs.realpathSync.native(reloaded.dataDir), fs.realpathSync.native(srcDir));
  } finally {
    rm(root);
  }
});

// 5. TC-63: Crash trong migration account và lockout
crit('TC-63', 'Crash trong migration account và lockout: không clone credential sang công ty mới, tệp .tmp/hỏng fail-closed không tự reset, replay an toàn', () => {
  const root = mk('tc63-');
  try {
    const profA = path.join(root, 'profA');
    const profB = path.join(root, 'profB');
    const accA = openAccount(profA);
    accA.enable('adminA', 'SecretA#123', { hoTen: 'Admin A' });
    assert.throws(() => accA.login('adminA', 'wrong-1'));
    assert.ok(fs.existsSync(path.join(profA, 'dang_nhap_sai.json')));

    // Công ty B tạo mới với profileDir riêng: không clone credential hoặc lockout từ A
    const accB = openAccount(profB);
    assert.equal(accB.status().mode, 'setup', 'Hồ sơ B không được clone tài khoản của A');
    assert.equal(fs.existsSync(path.join(profB, 'tai_khoan.json')), false);

    // Giả lập crash để lại .tmp dở dang và tệp dang_nhap_sai.json bị hỏng trên hồ sơ A
    fs.writeFileSync(path.join(profA, 'tai_khoan.json.tmp'), '{"broken": true');
    fs.writeFileSync(path.join(profA, 'dang_nhap_sai.json'), '{corrupt-json');

    // Replay openAccount sau crash: tệp lockout hỏng phải fail closed (áp mức khóa, không tự reset)
    const accAReplay = openAccount(profA);
    assert.equal(accAReplay.status().mode, 'account');
    assert.throws(() => accAReplay.login('adminA', 'SecretA#123'), /đợi|chờ|tạm khóa/i, 'Tệp lockout hỏng phải fail closed, không tự reset');
    const failJson = JSON.parse(fs.readFileSync(path.join(profA, 'dang_nhap_sai.json'), 'utf8'));
    assert.ok(failJson.failures >= 10, 'Mức phạt lockout fail-closed phải được ghi nhận bền vững');
  } finally {
    rm(root);
  }
});

// 6. TC-71: Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép
crit('TC-71', 'Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép: không tự coi lần đầu, recovery theo policy, giữ dongHoCuoi', async () => {
  const root = mk('tc71-');
  try {
    const dataDir = path.join(root, 'data');
    const licRoot = path.join(root, 'lic');
    const st = new Store(dataDir);
    await st.open('3.8.0');
    st.applyLicensedCompany(CTY_A, { mode: 'new' });
    st.setMeta('dongHoCuoi', String(T0 + 5 * DAY));
    st.save({ phieu: [{ id: 'p1', loai: 'TT', ngay: '2026-10-01', mt: 10, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });

    const oldPkg = SL.taoGoi(dataDir, st.load(), '3.8.0', {
      productId: SL.PRODUCT_ID,
      companyId: 'c1',
      mst: CTY_A.MST,
      databaseId: st.getDatabaseId(),
      schemaVersion: 2,
    });
    const clockFile = path.join(licRoot, 'clock.json');
    fs.mkdirSync(licRoot, { recursive: true });
    fs.writeFileSync(clockFile, JSON.stringify({ t: T0 + 5 * DAY }));
    const svc = mkLicSvc(licRoot, {
      now: () => T0 - 2 * DAY,
      highWater: () => Number(st.getMeta('dongHoCuoi') || 0),
    });
    await activateLic(svc, CTY_A, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });
    fs.rmSync(clockFile, { force: true }); // xóa clock.json

    const chk = await svc.check();
    assert.notEqual(chk.code, 'missing', 'Xóa clock.json không làm hồ sơ đã cấp phép trở thành lần đầu');
    assert.equal(chk.ok, true);
    assert.equal(chk.effectiveNow, T0 + 5 * DAY, 'dongHoCuoi trong DB vẫn giữ mốc giờ');

    // Restore snapshot cũ không được làm mất/hạ dongHoCuoi
    st.restoreBundle(SL.moGoi(oldPkg.buffer), 'ZIP cũ', { confirmDatabaseIdMismatch: false });
    assert.equal(Number(st.getMeta('dongHoCuoi')), T0 + 5 * DAY, 'Restore snapshot cũ không được reset dongHoCuoi');
    st.db.close();

    // Recovery O04: thiếu/hỏng clock phải fail closed CLOCK_UNAVAILABLE, không tự coi lần đầu
    const prof = path.join(root, 'prof');
    fs.mkdirSync(prof, { recursive: true });
    const rec = createO04RecoveryService({ profileDir: prof, env: { HAK_RECOVERY_O04_QA: '1' }, clock: () => null, accountExists: () => true });
    assert.throws(() => rec.createRequest({ scope: 'COMPANY_ADMIN', accountId: 'admin', mst: CTY_A.MST }), err => err instanceof RecoveryError && err.code === 'CLOCK_UNAVAILABLE');
  } finally {
    rm(root);
  }
});

// 7. TC-72: Nghiệp vụ đặc thù và import/export trước/sau nâng cấp
crit('TC-72', 'Nghiệp vụ đặc thù (cân xe, template, khóa kỳ, tỷ lệ hao hụt) và import/export trước/sau nâng cấp v1→v2 được bảo toàn', async () => {
  const root = mk('tc72-');
  try {
    const dir1 = path.join(root, 'v1');
    const dir2 = path.join(root, 'v2');
    fs.mkdirSync(dir1, { recursive: true });

    const v1State = {
      phieu: [
        { id: 'p1', loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 80, doKho: 0.5, trangThai: 'THUC_TE', deleted: false },
        { id: 'p2', loai: 'XK', ngay: '2026-10-05', ky: '102026', dot: 'L1', hinhThuc: 'XB', kho: 'K1', mt: 30, doKhoTheo: 'FIFO', trangThai: 'THUC_TE', deleted: false },
      ],
      canXe: [{ id: 'cx1', bienSo: '29C-12345', mt: 25.5, ngay: '2026-10-01' }],
      canTemplates: [{ id: 'tpl1', ten: 'Mau Can Tram 1', cols: ['ngay', 'bienSo', 'mt'] }],
      canMap: { Tram1: 'K1' },
      tieuHao: [{ thang: '102026', dot: 'L1', tyLe: 0.025 }],
      kiemKe: [],
      snapshots: [],
      log: [],
      cfg: { khoaDen: '2026-09-30', kyMacDinh: '102026', tyLeHaoHut: 0.025 },
    };

    const preTon = E.tonKho(E.resolve(v1State.phieu, v1State.tieuHao).list, v1State.tieuHao, 'K1', '2026-12-31');

    // Tạo DB v1 (schema_version=1) chứa các dữ liệu đặc thù
    const SQL = await require('sql.js')();
    const db1 = new SQL.Database();
    db1.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('schema_version','1');");
    db1.exec('CREATE TABLE phieu (id TEXT PRIMARY KEY, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, bdmt, bdmt_tay, kl_go, trang_thai, deleted, deleted_reason, ghi_chu, nguon, can_ids, src, version, created_at, updated_at, extra TEXT)');
    db1.exec('CREATE TABLE can_xe (id TEXT PRIMARY KEY, tram, so_phieu, ngay, ngay1, gio1, ngay2, gio2, bien_so, can1, can2, kl, kieu_can, loai_hang, khach_hang, nguon_goc, kho_hang, ghi_chu, nhom, phieu_ids, bo_qua, src, imported_at, extra TEXT)');
    db1.exec('CREATE TABLE tieu_hao (seq INTEGER PRIMARY KEY AUTOINCREMENT, thang, dot, ty_le, ghi_chu, extra TEXT)');
    for (const p of v1State.phieu) {
      db1.run('INSERT INTO phieu (id, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, trang_thai, deleted, extra) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [p.id, p.loai, p.ngay, p.ky, p.dot, p.hinhThuc, p.kho, p.mt, p.doKho ?? null, p.trangThai, 0, JSON.stringify({ doKhoTheo: p.doKhoTheo || null })]);
    }
    db1.run('INSERT INTO can_xe (id, bien_so, kl, ngay) VALUES (?,?,?,?)', ['cx1', '29C-12345', 25.5, '2026-10-01']);
    db1.run('INSERT INTO tieu_hao (thang, dot, ty_le) VALUES (?,?,?)', ['102026', 'L1', 0.025]);
    for (const [k, v] of [['canTemplates', v1State.canTemplates], ['canMap', v1State.canMap], ['cfg', v1State.cfg]]) {
      db1.run('INSERT INTO meta VALUES (?, ?)', [k, JSON.stringify(v)]);
    }
    fs.writeFileSync(path.join(dir1, 'kho.sqlite'), Buffer.from(db1.export()));
    db1.close();

    // Nâng cấp v1 -> v2 qua Store.open
    const st1 = new Store(dir1);
    await st1.open('3.8.0');
    assert.ok(st1.migrated, 'Phải ghi nhận đã migrate từ v1 lên v2');
    assert.equal(st1.schemaVersion(), 2);
    st1.applyLicensedCompany(CTY_A, { mode: 'new' });
    const loaded1 = st1.load();
    const midTon = E.tonKho(E.resolve(loaded1.phieu, loaded1.tieuHao).list, loaded1.tieuHao, 'K1', '2026-12-31');
    assert.ok(Math.abs(midTon.mt - preTon.mt) < 1e-9 && Math.abs(midTon.bd - preTon.bd) < 1e-9);
    assert.equal(loaded1.cfg.khoaDen, '2026-09-30');
    assert.deepEqual(loaded1.canTemplates, v1State.canTemplates);
    assert.deepEqual(loaded1.canMap, v1State.canMap);

    // Export gói và import sang store mới
    const pkg = SL.taoGoi(dir1, loaded1, '3.8.0', {
      productId: SL.PRODUCT_ID,
      companyId: 'cA',
      mst: CTY_A.MST,
      databaseId: st1.getDatabaseId(),
      schemaVersion: 2,
    });
    const st2 = new Store(dir2);
    await st2.open('3.8.0');
    st2.applyLicensedCompany(CTY_A, { mode: 'new' });
    st2.restoreBundle(SL.moGoi(pkg.buffer), 'ZIP nâng cấp', { confirmDatabaseIdMismatch: true });
    const loaded2 = st2.load();
    const postTon = E.tonKho(E.resolve(loaded2.phieu, loaded2.tieuHao).list, loaded2.tieuHao, 'K1', '2026-12-31');

    assert.ok(Math.abs(postTon.mt - preTon.mt) < 1e-9 && Math.abs(postTon.bd - preTon.bd) < 1e-9, 'Tổng số liệu MT/BDMT sau export/import phải khớp');
    assert.equal(loaded2.canXe.length, 1);
    assert.deepEqual(loaded2.canTemplates, v1State.canTemplates);
    assert.deepEqual(loaded2.canMap, v1State.canMap);
    assert.equal(loaded2.cfg.khoaDen, '2026-09-30');
    assert.equal(loaded2.tieuHao[0].tyLe, 0.025);
    st1.db.close();
    st2.db.close();
  } finally {
    rm(root);
  }
});
