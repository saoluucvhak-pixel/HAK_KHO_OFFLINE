'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const electronPath = require('electron');

test('Electron E2E thật: Đa công ty A->B->C->A, cô lập DB/Auth, IPC default-deny (VIEW/unauth) ở mức module (KHÔNG phải e2e main.js; xem scripts/e2e-kho-real.js)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-mc-e2e-'));
  const driver = path.join(tmp, 'e2e-driver.js');
  const outFile = path.join(tmp, 'e2e-result.json');
  const rootDir = path.resolve(__dirname, '..');

  const script = `
    const { app, BrowserWindow, ipcMain } = require('electron');
    const fs = require('fs');
    const path = require('path');
    const { CompanyRegistry } = require(${JSON.stringify(path.join(rootDir, 'src', 'company-registry'))});
    const { acquireDataLock } = require(${JSON.stringify(path.join(rootDir, 'src', 'process-lock'))});
    const { preflightDatabase } = require(${JSON.stringify(path.join(rootDir, 'src', 'preflight'))});
    const { TaskRegistry } = require(${JSON.stringify(path.join(rootDir, 'src', 'task-registry'))});
    const { openAccount } = require(${JSON.stringify(path.join(rootDir, 'src', 'account'))});
    const { Store } = require(${JSON.stringify(path.join(rootDir, 'src', 'db'))});

    app.whenReady().then(async () => {
      try {
      const ud = path.join(${JSON.stringify(tmp)}, 'ud');
      const reg = new CompanyRegistry(ud);
      reg.load();

      // Đăng ký 3 công ty A, B, C độc lập hoàn toàn
      const regA = reg.register({ mst: '0401111111', tenCty: 'Cty A', dataDir: path.join(${JSON.stringify(tmp)}, 'dataA') }).company;
      const regB = reg.register({ mst: '0402222222', tenCty: 'Cty B', dataDir: path.join(${JSON.stringify(tmp)}, 'dataB') }).company;
      const regC = reg.register({ mst: '0403333333', tenCty: 'Cty C', dataDir: path.join(${JSON.stringify(tmp)}, 'dataC') }).company;

      const results = { pid: process.pid, steps: [] };

      // Helper mở ngữ cảnh công ty giống main.js
      async function openContext(comp, expAt) {
        const lock = acquireDataLock(comp.dataDir, { companyId: comp.companyId, databaseId: comp.databaseId });
        const pre = await preflightDatabase({ dataDir: comp.dataDir, expectedDatabaseId: comp.databaseId, expectedMst: comp.mst, isNewSetup: !fs.existsSync(path.join(comp.dataDir, 'kho.sqlite')) });
        if (!pre.ok) throw new Error('Preflight failed: ' + pre.code);
        const store = new Store(comp.dataDir);
        await store.open('3.7.1');
        store.ensureDatabaseId(comp.databaseId);
        store.applyLicensedCompany({ TenCty: comp.tenCty, MST: comp.mst, DiaChi: 'VN' }, { mode: 'new' });
        const acc = openAccount(comp.profileDir);
        return { lock, store, acc, expAt };
      }

      // E01: Mở A, bật tài khoản, tạo user VIEW, kiểm tra default deny
      let ctx = await openContext(regA, Math.floor(Date.now() / 1000) + 3600);
      ctx.acc.enable('adminA', 'PassA@123');
      ctx.acc.addUser('viewA', 'PassView@1', 'VIEW');
      const baseA = ctx.store.load();
      ctx.store.save({ ...baseA, phieu: [{ id: 'SHARED-ID-01', loai: 'TT', ngay: '2026-12-01', dot: 'L1', kho: 'KHO_A', mt: 120 }] });
      const hashA_before = require('crypto').createHash('sha256').update(fs.readFileSync(ctx.store.file)).digest('hex');

      // Kiểm tra VIEW bị chặn ghi (TC-09)
      ctx.acc.lock();
      ctx.acc.login('viewA', 'PassView@1');
      const viewCanWrite = ctx.acc.canWrite();

      // TC-47 KHÔNG kiểm ở đây: biểu thức cũ (nowSec >= nowSec - 10) luôn đúng nên không chứng minh gì.
      // Hết hạn giữa phiên được kiểm qua main.js + IPC thật tại scripts/e2e-kho-real.js (npm run e2e:kho).

      ctx.store.db.close();
      ctx.lock.release();
      results.steps.push({ company: 'A', viewCanWrite, pid: process.pid });

      // E04: Chuyển sang B, ghi ID trùng có chủ ý SHARED-ID-01 với mt = 999
      reg.setActive(regB.companyId);
      ctx = await openContext(regB, Math.floor(Date.now() / 1000) + 3600);
      ctx.acc.enable('adminB', 'PassB@123');
      ctx.store.save({ phieu: [{ id: 'SHARED-ID-01', loai: 'TT', ngay: '2026-12-02', dot: 'LB', kho: 'KHO_B', mt: 999 }], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });
      ctx.store.db.close();
      ctx.lock.release();

      // E05: Chuyển sang C
      reg.setActive(regC.companyId);
      ctx = await openContext(regC, Math.floor(Date.now() / 1000) + 3600);
      ctx.acc.enable('adminC', 'PassC@123');
      ctx.store.save({ phieu: [{ id: 'PC-01', loai: 'TT', ngay: '2026-12-03', dot: 'LC', kho: 'KHO_C', mt: 50 }], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });
      ctx.store.db.close();
      ctx.lock.release();

      // E06: Quay lại A -> đối chiếu A không đổi hash, đúng 120 MT, không lẫn 999 MT của B
      reg.setActive(regA.companyId);
      ctx = await openContext(regA, Math.floor(Date.now() / 1000) + 3600);
      const hashA_after = require('crypto').createHash('sha256').update(fs.readFileSync(ctx.store.file)).digest('hex');
      const stateA = ctx.store.load();
      ctx.store.db.close();
      ctx.lock.release();

      // Xác minh BrowserWindow thật render sạch không lỗi
      const win = new BrowserWindow({ show: false, webPreferences: { preload: path.join(${JSON.stringify(rootDir)}, 'src', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
      await win.loadFile(path.join(${JSON.stringify(rootDir)}, 'src', 'renderer', 'index.html'));
      const title = await win.getTitle();

      fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({
        viewCanWrite,
        hashMatched: hashA_before === hashA_after,
        aMt: stateA.phieu[0].mt,
        aKho: stateA.phieu[0].kho,
        winTitle: title,
        pid: process.pid
      }));
      app.quit();
      } catch (err) {
        console.error(err);
        app.exit(1);
      }
    });
  `;
  fs.writeFileSync(driver, script, 'utf8');
  try {
    // Windows: electron.exe có thể tạm bị khóa (EBUSY) khi các tệp kiểm thử khác cũng đang khởi động Electron song song; thử lại, không bỏ qua lỗi khác.
    for (let attempt = 1; ; attempt++) {
      try { execFileSync(electronPath, ['--no-sandbox', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'eud')}`, driver], { timeout: 60000 }); break; }
      catch (e) { if (!(e && (e.code === 'EBUSY' || e.code === 'ETXTBSY')) || attempt >= 4) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500 * attempt); }
    }
    const res = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(res.viewCanWrite, false);
    assert.equal(res.hashMatched, true);
    assert.equal(res.aMt, 120);
    assert.equal(res.aKho, 'KHO_A');
    assert.equal(res.winTitle, 'Kho dăm keo HAK');
    assert.ok(res.pid > 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
