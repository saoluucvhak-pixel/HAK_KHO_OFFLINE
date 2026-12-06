'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { resolveDataDir, writeSettings } = require('../src/paths');
const { preflightDatabase } = require('../src/preflight');
const { Store } = require('../src/db');
const { CompanyRegistry } = require('../src/company-registry');
const { openAccount } = require('../src/account');

test('KHO-02 Portable: di chuyển cả thư mục giữ nguyên DB/tài khoản; di chuyển chỉ EXE không tự tạo DB trắng', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-port-'));
  try {
    const p1 = path.join(base, 'Portable1');
    const p2 = path.join(base, 'Portable2');
    const p3 = path.join(base, 'Portable3');
    const ud = path.join(base, 'userData');
    fs.mkdirSync(p1, { recursive: true });

    // 1. Tạo dữ liệu nghiệp vụ và tài khoản trong Portable1\KhoDamKeo_DuLieu
    const d1 = resolveDataDir({ portableDir: p1, userDataDir: ud });
    const st1 = new Store(d1);
    await st1.open('3.8.0');
    st1.ensureDatabaseId('port-db-001');
    st1.applyLicensedCompany({ TenCty: 'CTY PORTABLE', MST: '0401447476', DiaChi: 'QN' }, { mode: 'new' });
    st1.save({ phieu: [{ id: 1, loai: 'nhap', kho: 'KHO_A', mt: 50, bdmt: 25 }] }, 'test');

    const reg = new CompanyRegistry(ud);
    reg.load();
    reg.register({ tenCty: 'CTY PORTABLE', mst: '0401447476', dataDir: d1, mode: 'account' });

    const acc1 = openAccount(d1);
    acc1.enable('portadmin', 'Abc@12345');

    // 2. Đóng & di chuyển toàn bộ thư mục Portable1 -> Portable2
    fs.renameSync(p1, p2);
    const d2 = resolveDataDir({ portableDir: p2, userDataDir: ud });
    const pf2 = await preflightDatabase({ dataDir: d2, expectedMst: '0401447476', expectedDatabaseId: 'port-db-001' });
    assert.equal(pf2.ok, true);

    const st2 = new Store(d2);
    await st2.open('3.8.0');
    const loaded2 = st2.load();
    assert.equal((loaded2.phieu || []).length, 1);
    assert.equal(loaded2.phieu[0].mt, 50);

    const acc2 = openAccount(d2);
    acc2.login('portadmin', 'Abc@12345');
    assert.equal(acc2.accessDetails().role, 'ADMIN');

    // 3. Chỉ di chuyển EXE sang Portable3 (không mang theo dữ liệu) khi cấu hình trỏ tới d1 đã mất
    fs.mkdirSync(p3, { recursive: true });
    writeSettings(ud, { duLieuDir: d1 });
    const d3 = resolveDataDir({ portableDir: p3, userDataDir: ud });
    const pf3 = await preflightDatabase({ dataDir: d3, expectedMst: '0401447476', expectedDatabaseId: 'port-db-001' });
    assert.equal(pf3.ok, false);
    assert.equal(pf3.code, 'MISSING_DATA_DIR');
    assert.equal(fs.existsSync(path.join(p3, 'KhoDamKeo_DuLieu', 'kho.sqlite')), false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
