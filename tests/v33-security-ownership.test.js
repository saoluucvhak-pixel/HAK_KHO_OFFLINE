'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { CompanyRegistry } = require('../src/company-registry');
const { acquireDataLock } = require('../src/process-lock');
const { preflightDatabase } = require('../src/preflight');
const { TaskRegistry } = require('../src/task-registry');
const { openAccount } = require('../src/account');
const { openInstallAdmin } = require('../src/install-admin');
const { Store } = require('../src/db');
const SL = require('../src/saoluu');
const { createO04RecoveryService, HAKRA1_PREFIX, RECOVERY_DOMAIN } = require('../src/license/recovery-o04');
const P = require('../src/license/protocol');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('CompanyRegistry: chuẩn hóa MST 10/13 số không gộp chi nhánh, chống chồng lấn path, tombstone và LKG recovery', () => {
  const root = mkTmp('hak-reg-');
  try {
    const reg = new CompanyRegistry(root);
    reg.load();
    // 10 số và 10-3 là hai pháp nhân/chi nhánh khác nhau -> cho phép đăng ký cả hai
    const a = reg.register({ mst: '0101234567', tenCty: 'Công ty Mẹ A', dataDir: path.join(root, 'A') });
    const b = reg.register({ mst: '0101234567-001', tenCty: 'Chi nhánh A1', dataDir: path.join(root, 'B') });
    assert.equal(a.company.mst, '0101234567');
    assert.equal(b.company.mst, '0101234567-001');

    // Trùng MST 13 số viết liền -> chặn DUPLICATE_MST
    assert.throws(() => {
      reg.register({ mst: '0101234567001', tenCty: 'Trùng B', dataDir: path.join(root, 'C') });
    }, err => err.code === 'DUPLICATE_MST');

    // Chồng lấn thư mục -> chặn OVERLAPPING_PATH
    assert.throws(() => {
      reg.register({ mst: '0999999999', tenCty: 'Chồng lấn', dataDir: path.join(root, 'A', 'sub') });
    }, err => err.code === 'OVERLAPPING_PATH');

    // Tombstone giữ identity và đăng ký lại không mất companyId/databaseId
    const origId = b.company.companyId;
    const origDbId = b.company.databaseId;
    reg.tombstone(origId);
    assert.equal(reg.list().length, 1);
    const re = reg.register({ mst: '0101234567-001', tenCty: 'Chi nhánh A1 Khôi Phục', dataDir: path.join(root, 'B') });
    assert.equal(re.reactivated, true);
    assert.equal(re.company.companyId, origId);
    assert.equal(re.company.databaseId, origDbId);

    // Registry hỏng -> khôi phục từ LKG
    fs.writeFileSync(reg.file, '{corrupt-json', 'utf8');
    const reg2 = new CompanyRegistry(root);
    assert.throws(() => reg2.load(), err => err.code === 'REGISTRY_CORRUPT' && err.hasLkg);
    reg2.recoverFromLkg();
    assert.ok(reg2.list().length >= 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('ProcessLock: chặn 2 tiến trình ghi cùng thư mục, thu hồi stale lock', () => {
  const dir = mkTmp('hak-lock-');
  try {
    const lock1 = acquireDataLock(dir, { companyId: 'A' });
    // Giả lập lock thuộc tiến trình khác đang sống (ghi PID khác nhưng sống? Dùng chính PID hiện tại thì được phép nếu cùng PID? Kiểm tra khác PID sống!)
    const fakeOther = JSON.parse(fs.readFileSync(lock1.lockFile, 'utf8'));
    // Dùng process.ppid (tiến trình cha đang sống) để kiểm tra chặn tiến trình khác
    if (process.ppid && process.ppid !== process.pid) {
      fs.writeFileSync(lock1.lockFile, JSON.stringify({ ...fakeOther, pid: process.ppid }), 'utf8');
      assert.throws(() => acquireDataLock(dir, { companyId: 'A' }), err => err.code === 'DATA_DIR_LOCKED');
    }
    // Stale lock (PID không tồn tại) -> thu hồi tự động
    fs.writeFileSync(lock1.lockFile, JSON.stringify({ ...fakeOther, pid: 999999 }), 'utf8');
    const lock2 = acquireDataLock(dir, { companyId: 'A' });
    lock2.release();
    assert.equal(fs.existsSync(lock2.lockFile), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Preflight chỉ đọc: chặn thiếu ổ, DB hỏng, schema lạ, sai MST, khác databaseId', async () => {
  const dir = mkTmp('hak-pre-');
  try {
    // 1. Mất thư mục dữ liệu khi đã có binding -> MISSING_DATA_DIR, không tạo DB trắng
    const missing = await preflightDatabase({ dataDir: path.join(dir, 'khong-ton-tai'), expectedDatabaseId: 'db-1', expectedMst: '0101234567' });
    assert.equal(missing.ok, false);
    assert.equal(missing.code, 'MISSING_DATA_DIR');

    // 2. Tạo Store thật với MST A và databaseId A
    const storeDir = path.join(dir, 'A');
    const st = new Store(storeDir);
    await st.open('3.7.1');
    const dbId = st.ensureDatabaseId('db-uuid-a');
    st.applyLicensedCompany({ TenCty: 'Cty A', MST: '0101234567', DiaChi: 'HN' }, { mode: 'new' });
    st.db.close();

    // Đúng binding -> OK
    const ok = await preflightDatabase({ dataDir: storeDir, expectedDatabaseId: dbId, expectedMst: '0101234567' });
    assert.equal(ok.ok, true);
    assert.equal(ok.databaseId, dbId);

    // Sai MST -> MST_MISMATCH
    const badMst = await preflightDatabase({ dataDir: storeDir, expectedDatabaseId: dbId, expectedMst: '0999999999' });
    assert.equal(badMst.ok, false);
    assert.equal(badMst.code, 'MST_MISMATCH');

    // Khác databaseId cùng MST -> DATABASE_ID_MISMATCH
    const badDb = await preflightDatabase({ dataDir: storeDir, expectedDatabaseId: 'db-uuid-other', expectedMst: '0101234567' });
    assert.equal(badDb.ok, false);
    assert.equal(badDb.code, 'DATABASE_ID_MISMATCH');

    // Schema cao hơn hỗ trợ -> UNSUPPORTED_SCHEMA
    const st2 = new Store(storeDir);
    await st2.open();
    st2.db.exec('PRAGMA user_version = 99');
    st2.flush();
    st2.db.close();
    const badSch = await preflightDatabase({ dataDir: storeDir });
    assert.equal(badSch.ok, false);
    assert.equal(badSch.code, 'UNSUPPORTED_SCHEMA');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('TaskRegistry: chặn callback muộn sau chuyển công ty (STALE_CONTEXT_REJECTED) và drain timeout', async () => {
  const tr = new TaskRegistry();
  const gen1 = tr.getGeneration();
  const handle = tr.register({ type: 'ocr', cancellable: true });
  assert.equal(handle.isCurrent(), true);
  handle.complete();

  const drainOk = await tr.drain({ timeoutMs: 500 });
  assert.equal(drainOk.ok, true);
  tr.advanceGeneration();

  assert.throws(() => tr.assertContext(gen1), err => err.code === 'STALE_CONTEXT_REJECTED');

  // Task chưa xong -> drain timeout không báo thành công giả
  const stuck = tr.register({ type: 'backup', cancellable: false, criticalCommit: true });
  const drainTimeout = await tr.drain({ timeoutMs: 50 });
  assert.equal(drainTimeout.ok, false);
  assert.equal(drainTimeout.code, 'DRAIN_TIMEOUT');
  stuck.complete();
});

test('Account RBAC & InstallAdmin: phân quyền ADMIN/ENTRY/VIEW, bảo vệ admin cuối và cô lập InstallAdmin', () => {
  const dir = mkTmp('hak-rbac-');
  try {
    const acc = openAccount(dir);
    acc.enable('admin1', 'PassAdmin@1');
    assert.equal(acc.isAdmin(), true);
    assert.equal(acc.canWrite(), true);

    // Không thể xóa/hạ quyền admin cuối cùng
    assert.throws(() => acc.setUserRole('admin1', 'VIEW'), err => err.code === 'LAST_ADMIN_PROTECTED');
    assert.throws(() => acc.setUserDisabled('admin1', true), err => err.code === 'LAST_ADMIN_PROTECTED');
    assert.throws(() => acc.removeUser('admin1'), err => err.code === 'LAST_ADMIN_PROTECTED');

    // Thêm ENTRY và VIEW
    acc.addUser('nhap1', 'PassNhap@1', 'ENTRY');
    acc.addUser('xem1', 'PassXem@1', 'VIEW');

    // Đăng nhập VIEW -> canAccess = true, canWrite = false, isAdmin = false
    acc.lock();
    acc.login('xem1', 'PassXem@1');
    const stView = acc.accessDetails();
    assert.equal(stView.canAccess, true);
    assert.equal(stView.canWrite, false);
    assert.equal(stView.isAdmin, false);
    assert.ok(stView.sessionId);
    assert.throws(() => acc.addUser('hack', '1234', 'ADMIN'));

    // Đăng nhập ENTRY -> canWrite = true, isAdmin = false
    acc.lock();
    acc.login('nhap1', 'PassNhap@1');
    const stEntry = acc.accessDetails();
    assert.equal(stEntry.canWrite, true);
    assert.equal(stEntry.isAdmin, false);

    // InstallAdmin độc lập, không cấp quyền nghiệp vụ công ty
    const ia = openInstallAdmin(dir);
    ia.setup('instadmin', 'InstPass@1');
    assert.equal(ia.isAuthenticated(), true);
    assert.equal(ia.canAccessCompanyBusinessData(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Backup Manifest V2 & Restore Transaction: từ chối khác MST/product/databaseId, giữ nguyên auth/license/clock', async () => {
  const root = mkTmp('hak-bkv2-');
  try {
    const dirA = path.join(root, 'A');
    const dirB = path.join(root, 'B');
    const stA = new Store(dirA);
    await stA.open('3.7.1');
    const dbIdA = stA.ensureDatabaseId('db-a');
    stA.applyLicensedCompany({ TenCty: 'Cty A', MST: '0101111111', DiaChi: 'HN' }, { mode: 'new' });
    const stateA = stA.load();

    // Tạo file bảo mật trong dirA để kiểm chứng không bị ghi đè khi restore
    fs.writeFileSync(path.join(dirA, 'tai_khoan.json'), '{"keep":"auth"}', 'utf8');

    const pkgA = SL.taoGoi(dirA, stateA, '3.7.1', {
      productId: 'com.hakgroup.khodamkeo',
      companyId: 'comp-a',
      mst: '0101111111',
      databaseId: dbIdA,
      schemaVersion: 2,
    });
    assert.equal(pkgA.manifest.manifestVersion, 2);
    assert.equal(pkgA.manifest.mst, '0101111111');
    assert.equal(pkgA.manifest.databaseId, dbIdA);

    // Thử restore gói A vào kho B (MST khác) -> từ chối MST_MISMATCH
    const stB = new Store(dirB);
    await stB.open('3.7.1');
    stB.ensureDatabaseId('db-b');
    stB.applyLicensedCompany({ TenCty: 'Cty B', MST: '0202222222', DiaChi: 'HCM' }, { mode: 'new' });
    const openedA = SL.moGoi(pkgA.buffer);
    assert.throws(() => stB.restoreBundle(openedA, 'ZIP A'), err => err.code === 'MST_MISMATCH');

    // Khôi phục đúng vào A (cùng MST, cùng databaseId) -> thành công và giữ nguyên tai_khoan.json
    const res = stA.restoreBundle(openedA, 'ZIP A');
    assert.ok(res.backup);
    assert.equal(fs.readFileSync(path.join(dirA, 'tai_khoan.json'), 'utf8'), '{"keep":"auth"}');

    stA.db.close();
    stB.db.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('O04 Recovery QA (HAKR1/HAKRA1): tắt ở production, hoạt động đúng vòng đời & chống replay ở QA', () => {
  const dir = mkTmp('hak-o04-');
  try {
    // 1. Packaged (production) -> OFF hoàn toàn
    const prodSvc = createO04RecoveryService({ profileDir: dir, packaged: true, env: { HAK_RECOVERY_O04_QA: '1' } });
    assert.equal(prodSvc.isEnabled(), false);
    assert.throws(() => prodSvc.createRequest({ scope: 'COMPANY_ADMIN', accountId: 'admin', mst: '0101111111', machineId: 'm1', installId: 'i1' }), err => err.code === 'O04_PRODUCTION_OFF');

    // 2. QA mode -> chạy đầy đủ HAKR1 -> HAKRA1 -> one-time consume
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const qaSvc = createO04RecoveryService({ profileDir: dir, packaged: false, env: { HAK_RECOVERY_O04_QA: '1' } });
    const now = 1796500000;
    const req = qaSvc.createRequest({ scope: 'COMPANY_ADMIN', accountId: 'admin1', companyId: 'c1', mst: '0101111111', machineId: 'm1', installId: 'i1', now });

    const signResp = bodyObj => {
      const bodyB64 = P.encode(Buffer.from(JSON.stringify(bodyObj), 'utf8'));
      const sig = P.encode(crypto.sign(null, Buffer.from(RECOVERY_DOMAIN + bodyB64, 'utf8'), privateKey));
      return HAKRA1_PREFIX + P.encode(Buffer.from(JSON.stringify({ body: bodyB64, signature: sig }), 'utf8'));
    };

    // Sai scope (INSTALL_ADMIN thay vì COMPANY_ADMIN) -> từ chối
    const badScope = signResp({
      purpose: 'RESET_ADMIN_PASSWORD', product: 'com.hakgroup.khodamkeo', scope: 'INSTALL_ADMIN',
      accountId: 'admin1', mst: '0101111111', machine: 'm1', installId: 'i1',
      requestId: req.requestId, requestHash: req.requestHash, responseId: 'resp-1', issuedAt: now, expiresAt: now + 600,
    });
    assert.throws(() => qaSvc.verifyResponse(badScope, { issuerKey: publicKey, scope: 'COMPANY_ADMIN', accountId: 'admin1', mst: '0101111111', machineId: 'm1', installId: 'i1', now }), err => err.code === 'WRONG_SCOPE');

    // Hợp lệ -> commit -> phát lại bị chặn REPLAY_REJECTED
    const goodResp = signResp({
      purpose: 'RESET_ADMIN_PASSWORD', product: 'com.hakgroup.khodamkeo', scope: 'COMPANY_ADMIN',
      accountId: 'admin1', mst: '0101111111', machine: 'm1', installId: 'i1',
      requestId: req.requestId, requestHash: req.requestHash, responseId: 'resp-ok-1', issuedAt: now, expiresAt: now + 600,
    });
    const ver = qaSvc.verifyResponse(goodResp, { issuerKey: publicKey, scope: 'COMPANY_ADMIN', accountId: 'admin1', mst: '0101111111', machineId: 'm1', installId: 'i1', now });
    assert.equal(ver.ok, true);

    let committed = false;
    qaSvc.consumeAndCommit(() => { committed = true; }, now + 10);
    assert.equal(committed, true);

    // Tạo request mới và thử phát lại response cũ -> bị chặn
    qaSvc.createRequest({ scope: 'COMPANY_ADMIN', accountId: 'admin1', companyId: 'c1', mst: '0101111111', machineId: 'm1', installId: 'i1', now: now + 20 });
    assert.throws(() => qaSvc.verifyResponse(goodResp, { issuerKey: publicKey, scope: 'COMPANY_ADMIN', accountId: 'admin1', mst: '0101111111', machineId: 'm1', installId: 'i1', now: now + 20 }), err => err.code === 'REQUEST_MISMATCH');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
