'use strict';
// TC-17: Không mất nội dung chưa lưu khi đổi công ty — chạy Electron thật (src/main.js + src/preload.js + src/renderer/index.html) với >= 2 công ty.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electronPath = require('electron');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const { CompanyRegistry } = require('../../src/company-registry');
const { openAccount } = require('../../src/account');
const { Store } = require('../../src/db');

const ROOT = path.join(__dirname, '..', '..');
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc17-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });

async function readPhieu(dir) {
  const st = new Store(dir);
  await st.open('3.8.0');
  const rows = st.load().phieu.map(p => ({ id: p.id, mt: p.mt, kho: p.kho }));
  try { st.db.close(); } catch (_) {}
  return rows;
}

function runScenario(ud, scenarioJs, outFile) {
  const driver = path.join(ud, 'tc17-driver-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.js');
  fs.writeFileSync(driver, `
    const { app, BrowserWindow, ipcMain } = require('electron');
    const fs = require('fs');
    const path = require('path');
    app.setPath('userData', ${JSON.stringify(ud)});
    process.argv.push('--no-launcher', '--disable-gpu');
    let relaunchCount = 0;
    let resultWritten = false;
    function writeOut(obj) {
      if (resultWritten) return;
      resultWritten = true;
      fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify(obj));
    }
    app.relaunch = () => {
      relaunchCount++;
      writeOut({ ok: true, switched: true, relaunchCount });
    };
    app.on('browser-window-created', (_ev, win) => {
      win.webContents.once('did-finish-load', async () => {
        try {
          // Chờ window.__app và hộp thoại đăng nhập sẵn sàng
          await win.webContents.executeJavaScript(\`(async () => {
            window.__testLogin = async (user, pass) => {
              for (let i = 0; i < 60; i++) {
                const u = document.getElementById('account_username');
                const p = document.getElementById('account_password');
                const f = u && u.closest('form');
                if (u && p && f) {
                  u.value = user;
                  p.value = pass;
                  f.querySelector('button[type="submit"]').click();
                  for (let j = 0; j < 60; j++) {
                    const dlg = u.closest('dialog');
                    if (!dlg || !dlg.open) break;
                    await new Promise(r => setTimeout(r, 50));
                  }
                  await new Promise(r => setTimeout(r, 150));
                  return true;
                }
                await new Promise(r => setTimeout(r, 50));
              }
              throw new Error('Không thấy form đăng nhập');
            };
            for (let i = 0; i < 60; i++) {
              if (window.__app && typeof window.__app.switchCompanySafe === 'function') return true;
              await new Promise(r => setTimeout(r, 50));
            }
            throw new Error('window.__app chưa sẵn sàng');
          })()\`);
          ${scenarioJs}
        } catch (err) {
          if (!resultWritten) {
            writeOut({ ok: false, error: err && err.stack ? err.stack : String(err), relaunchCount });
            app.exit(1);
          }
        }
      });
    });
    require(${JSON.stringify(path.join(ROOT, 'src', 'main.js'))});
  `);
  try {
    runElectron(electronPath, [driver], { timeout: 45000 });
  } catch (e) {
    if (fs.existsSync(outFile)) throw new Error('Electron scenario failed: ' + fs.readFileSync(outFile, 'utf8'));
    throw e;
  }
  return JSON.parse(fs.readFileSync(outFile, 'utf8'));
}

crit('TC-17', 'Chuyển công ty khi form có dữ liệu chưa lưu trên Electron thật: Lưu / Bỏ thay đổi / Hủy / Lưu lỗi / Chuyển sạch & quay lại công ty nguồn', async () => {
  const ud = mk();
  try {
    const reg = new CompanyRegistry(ud);
    const dataA = path.join(ud, 'dataA'), profA = path.join(ud, 'profA');
    const dataB = path.join(ud, 'dataB'), profB = path.join(ud, 'profB');
    const cA = reg.register({ mst: '0401447476', tenCty: 'CÔNG TY A', dataDir: dataA, profileDir: profA }).company;
    const cB = reg.register({ mst: '0312345678', tenCty: 'CÔNG TY B', dataDir: dataB, profileDir: profB }).company;
    reg.setActive(cA.companyId);

    const stA = new Store(dataA); await stA.open('3.8.0');
    stA.applyLicensedCompany({ TenCty: 'CÔNG TY A', MST: '0401447476' });
    stA.save({ phieu: [{ id: 'A-INIT', loai: 'TT', ngay: '2026-12-01', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'K1', mt: 120, bdmt: 60, doKho: 50 }], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });
    stA.db.close();

    const stB = new Store(dataB); await stB.open('3.8.0');
    stB.applyLicensedCompany({ TenCty: 'CÔNG TY B', MST: '0312345678' });
    stB.save({ phieu: [{ id: 'B-INIT', loai: 'TT', ngay: '2026-12-01', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'K1', mt: 999, bdmt: 499.5, doKho: 50 }], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });
    stB.db.close();

    const accA = openAccount(profA); accA.enable('adminA', 'PassA@123'); accA.lock();
    const accB = openAccount(profB); accB.enable('adminB', 'PassB@123'); accB.lock();

    // 1. Form sạch -> chuyển thẳng A -> B không hiện hộp thoại
    const out1 = path.join(ud, 'out1.json');
    const r1 = runScenario(ud, `
      const p = await win.webContents.executeJavaScript(\`(async () => {
        await window.__testLogin('adminA', 'PassA@123');
        window.__app.dirty = false;
        window.__app.setFormDirty(false);
        const dlgBefore = !!document.getElementById('unsavedSwitchDlg');
        const res = await window.__app.switchCompanySafe(${JSON.stringify(cB.companyId)});
        return { dlgBefore, res };
      })()\`);
      writeOut({ ok: true, step: 1, p, relaunchCount });
      app.exit(0);
    `, out1);
    assert.equal(r1.ok, true, r1.error);
    assert.equal(r1.relaunchCount, 1);
    assert.equal(new CompanyRegistry(ud).load().activeCompanyId, cB.companyId);

    // 2. Trên B: form có thay đổi chưa lưu -> bấm Hủy (giữ nguyên B & nội dung form) và Lưu lỗi (giữ nguyên B & nội dung đang sửa)
    const out2 = path.join(ud, 'out2.json');
    const r2 = runScenario(ud, `
      const rCancel = await win.webContents.executeJavaScript(\`(async () => {
        await window.__testLogin('adminB', 'PassB@123');
        window.__app.dirty = false;
        window.__app.setFormDirty(false);
        window.__app.S.phieu.push({ id: 'B-UNSAVED', loai: 'TT', ngay: '2026-12-02', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'K1', mt: 55, bdmt: 27.5, doKho: 50 });
        window.__app.dirty = true;
        window.__app.setFormDirty(true);
        const pSwitch = window.__app.switchCompanySafe(${JSON.stringify(cA.companyId)});
        await new Promise(r => setTimeout(r, 80));
        const dlg = document.getElementById('unsavedSwitchDlg');
        const btnText = dlg ? [
          document.getElementById('btnSwitchSave')?.textContent?.trim(),
          document.getElementById('btnSwitchDiscard')?.textContent?.trim(),
          document.getElementById('btnSwitchCancel')?.textContent?.trim(),
        ] : [];
        document.getElementById('btnSwitchCancel').click();
        const res = await pSwitch;
        return {
          hasDlg: !!dlg, btnText, res,
          stillDirty: window.__app.hasUnsavedChanges(),
          phieuCount: window.__app.S.phieu.length,
          hasUnsavedItem: window.__app.S.phieu.some(x => x.id === 'B-UNSAVED')
        };
      })()\`);

      // Ép state:save và state:delta lỗi ở main process để kiểm tra Lưu lỗi ở lại B và giữ nội dung đang sửa
      ipcMain.removeHandler('state:save');
      ipcMain.handle('state:save', () => { throw new Error('IO_DISK_FULL_TEST'); });
      ipcMain.removeHandler('state:delta');
      ipcMain.handle('state:delta', () => { throw new Error('IO_DISK_FULL_TEST'); });
      const rSaveFail = await win.webContents.executeJavaScript(\`(async () => {
        const pSwitch = window.__app.switchCompanySafe(${JSON.stringify(cA.companyId)});
        await new Promise(r => setTimeout(r, 80));
        document.getElementById('btnSwitchSave').click();
        const res = await pSwitch;
        return {
          res,
          stillDirty: window.__app.hasUnsavedChanges(),
          hasUnsavedItem: window.__app.S.phieu.some(x => x.id === 'B-UNSAVED')
        };
      })()\`);

      writeOut({ ok: true, rCancel, rSaveFail, relaunchCount });
      app.exit(0);
    `, out2);
    assert.equal(r2.ok, true, r2.error);
    assert.ok(r2.rCancel, 'r2 thiếu rCancel: ' + JSON.stringify(r2));
    assert.equal(r2.rCancel.hasDlg, true);
    assert.deepEqual(r2.rCancel.btnText, ['Lưu', 'Bỏ thay đổi', 'Hủy']);
    assert.equal(r2.rCancel.res.canceled, true);
    assert.equal(r2.rCancel.stillDirty, true);
    assert.equal(r2.rCancel.hasUnsavedItem, true);
    assert.equal(r2.rSaveFail.res.ok, false);
    assert.equal(r2.rSaveFail.res.saveFailed, true);
    assert.equal(r2.rSaveFail.stillDirty, true);
    assert.equal(r2.rSaveFail.hasUnsavedItem, true);
    assert.equal(r2.relaunchCount, 0, 'Hủy và Lưu lỗi không được chuyển công ty');
    assert.equal(new CompanyRegistry(ud).load().activeCompanyId, cB.companyId);
    assert.deepEqual(await readPhieu(dataB), [{ id: 'B-INIT', mt: 999, kho: 'K1' }]);

    // 3. Quay về A sạch -> trên A sửa dữ liệu -> bấm Lưu -> ghi xong vào A rồi mới chuyển sang B
    reg.setActive(cA.companyId);
    const out3 = path.join(ud, 'out3.json');
    const r3 = runScenario(ud, `
      await win.webContents.executeJavaScript(\`(async () => {
        await window.__testLogin('adminA', 'PassA@123');
        for (let i = 0; i < 60 && !window.__app.S.phieu.some(x => x.id === 'A-INIT'); i++) {
          await new Promise(r => setTimeout(r, 50));
        }
        window.__app.S.phieu.push({ id: 'A-SAVED-ON-SWITCH', loai: 'TT', ngay: '2026-12-03', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'K1', mt: 250, bdmt: 125, doKho: 50 });
        window.__app.dirty = true;
        window.__app.setFormDirty(true);
        const pSwitch = window.__app.switchCompanySafe(${JSON.stringify(cB.companyId)});
        await new Promise(r => setTimeout(r, 80));
        document.getElementById('btnSwitchSave').click();
        return await pSwitch;
      })()\`);
      writeOut({ ok: true, step: 3, relaunchCount });
    `, out3);
    assert.equal(r3.ok, true, r3.error);
    assert.equal(r3.relaunchCount, 1);
    assert.equal(new CompanyRegistry(ud).load().activeCompanyId, cB.companyId);
    assert.deepEqual(await readPhieu(dataA), [
      { id: 'A-INIT', mt: 120, kho: 'K1' },
      { id: 'A-SAVED-ON-SWITCH', mt: 250, kho: 'K1' },
    ]);
    assert.deepEqual(await readPhieu(dataB), [{ id: 'B-INIT', mt: 999, kho: 'K1' }], 'không lọt dữ liệu từ A sang B');

    // 4. Từ B quay lại A sạch -> trên A sửa dữ liệu -> bấm Bỏ thay đổi -> chuyển sang B, KHÔNG lưu bản nháp vào A hoặc B
    const out4 = path.join(ud, 'out4.json');
    const r4 = runScenario(ud, `
      await win.webContents.executeJavaScript(\`(async () => {
        await window.__testLogin('adminB', 'PassB@123');
        window.__app.dirty = false;
        window.__app.setFormDirty(false);
        return await window.__app.switchCompanySafe(${JSON.stringify(cA.companyId)});
      })()\`);
      writeOut({ ok: true, step: 4, relaunchCount });
    `, out4);
    assert.equal(r4.ok, true, r4.error);
    assert.equal(new CompanyRegistry(ud).load().activeCompanyId, cA.companyId);

    const out5 = path.join(ud, 'out5.json');
    const r5 = runScenario(ud, `
      await win.webContents.executeJavaScript(\`(async () => {
        await window.__testLogin('adminA', 'PassA@123');
        for (let i = 0; i < 60 && !window.__app.S.phieu.some(x => x.id === 'A-INIT'); i++) {
          await new Promise(r => setTimeout(r, 50));
        }
        window.__app.S.phieu.push({ id: 'A-DISCARD-ME', loai: 'TT', ngay: '2026-12-04', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'K1', mt: 888, bdmt: 444, doKho: 50 });
        window.__app.dirty = true;
        window.__app.setFormDirty(true);
        const pSwitch = window.__app.switchCompanySafe(${JSON.stringify(cB.companyId)});
        await new Promise(r => setTimeout(r, 80));
        document.getElementById('btnSwitchDiscard').click();
        return await pSwitch;
      })()\`);
      writeOut({ ok: true, step: 5, relaunchCount });
    `, out5);
    assert.equal(r5.ok, true, r5.error);
    assert.equal(r5.relaunchCount, 1);
    assert.equal(new CompanyRegistry(ud).load().activeCompanyId, cB.companyId);
    assert.deepEqual(await readPhieu(dataA), [
      { id: 'A-INIT', mt: 120, kho: 'K1' },
      { id: 'A-SAVED-ON-SWITCH', mt: 250, kho: 'K1' },
    ], 'Bỏ thay đổi không được ghi bản nháp vào công ty nguồn A');
    assert.deepEqual(await readPhieu(dataB), [{ id: 'B-INIT', mt: 999, kho: 'K1' }], 'Bỏ thay đổi không được lọt dữ liệu sang B');
  } finally {
    rm(ud);
  }
});
