'use strict';
// TC-31: Launcher trước xác thực hồ sơ (Master V3.3 mục 06 & 07) — giữ kiến trúc Drain -> Registry -> Relaunch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const electronPath = require('electron');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const { CompanyRegistry } = require('../../src/company-registry');
const { openAccount } = require('../../src/account');
const { Store } = require('../../src/db');
const L = require('../../src/license');
const Launcher = require('../../src/license/launcher');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const CTY_A = { TenCty: 'CÔNG TY LAUNCHER A', DiaChi: '1 A', MST: '0401447476', SDT: '0236111' };
const CTY_B = { TenCty: 'CÔNG TY LAUNCHER B', DiaChi: '2 B', MST: '0312345678', SDT: '0283888' };
const DAY = 86400;
const T0 = Math.floor(Date.now() / 1000);
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc31-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

crit('TC-31', 'Launcher trước xác thực: hiển thị danh mục/hạn/mode, tìm kiếm, không tự mở hay đọc DB trước auth, gia hạn từ Launcher khi hết hạn với quyền ADMIN, hủy giữ nguyên trạng thái', async () => {
  const ud = mk();
  try {
    const keyFile = path.join(ud, 'qa.jwk');
    fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));

    // Đăng ký 2 công ty A (hợp lệ) và B (hết hạn)
    const reg = new CompanyRegistry(ud);
    const dataA = path.join(ud, 'dataA'), profA = path.join(ud, 'profA');
    const dataB = path.join(ud, 'dataB'), profB = path.join(ud, 'profB');
    const cA = reg.register({ mst: CTY_A.MST, tenCty: CTY_A.TenCty, dataDir: dataA, profileDir: profA }).company;
    const cB = reg.register({ mst: CTY_B.MST, tenCty: CTY_B.TenCty, dataDir: dataB, profileDir: profB }).company;

    const stA = new Store(dataA); await stA.open('3.8.0'); stA.applyLicensedCompany(CTY_A); stA.db.close();
    const stB = new Store(dataB); await stB.open('3.8.0'); stB.applyLicensedCompany(CTY_B); stB.db.close();

    const accA = openAccount(profA); accA.enable('adminA', 'PassA@123'); accA.lock();
    const accB = openAccount(profB); accB.enable('adminB', 'PassB@123'); accB.addUser('entryB', 'EntryB@123', 'ENTRY'); accB.lock();

    // Ghi clock.json và license.json (A còn hạn, B đã hết hạn)
    fs.mkdirSync(path.join(ud, 'license'), { recursive: true });
    fs.writeFileSync(path.join(ud, 'license', 'clock.json'), JSON.stringify({ t: T0 }));

    const svcA = L.createService({ dir: path.join(profA, 'license'), appRoot: ROOT, packaged: false, exeDir: ud, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, now: () => T0 });
    const pA = await svcA.pending(true);
    const rA = issue(issuer, pA.wire, { company: CTY_A, issuedAt: T0 - 60, expiresAt: T0 + 30 * DAY });
    await svcA.submitResponse(rA.code);
    await svcA.submitSetup(Buffer.from(rA.file));

    const svcB = L.createService({ dir: path.join(profB, 'license'), appRoot: ROOT, packaged: false, exeDir: ud, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, now: () => T0 - 10 * DAY });
    const pB = await svcB.pending(true);
    const rB = issue(issuer, pB.wire, { company: CTY_B, issuedAt: T0 - 10 * DAY, expiresAt: T0 - 60 });
    await svcB.submitResponse(rB.code);
    await svcB.submitSetup(Buffer.from(rB.file));
    const licBSha = sha(svcB.files.license);
    const dbBSha = sha(path.join(dataB, 'kho.sqlite'));

    // 1. Metadata & tìm kiếm ở Launcher (không mở DB)
    const profiles = Launcher.listLauncherProfiles({ registry: reg, userDataDir: ud, now: T0 });
    assert.equal(profiles.length, 2);
    assert.equal(profiles.find(p => p.companyId === cA.companyId).licenseStatus, 'active');
    assert.equal(profiles.find(p => p.companyId === cB.companyId).licenseStatus, 'license_expired');
    assert.equal(profiles.find(p => p.companyId === cB.companyId).accountMode, 'account');
    assert.equal(Launcher.listLauncherProfiles({ registry: reg, userDataDir: ud, search: CTY_B.MST, now: T0 }).length, 1);

    // 2. Xác thực gia hạn từ Launcher: giấy phép hết hạn KHÔNG chặn ADMIN xác thực; chặn ENTRY & sai mật khẩu
    assert.throws(() => Launcher.authenticateProfileAdmin(cB, { username: 'entryB', password: 'EntryB@123' }), /Quản trị/);
    const authOk = Launcher.authenticateProfileAdmin(cB, { username: 'adminB', password: 'PassB@123' });
    assert.equal(authOk.ok, true);
    assert.equal(authOk.username, 'adminB');
    assert.throws(() => Launcher.authenticateProfileAdmin(cB, { username: 'adminB', password: 'sai' }), /không đúng|đợi/);

    // 3. Hủy / lỗi gia hạn giữ nguyên license cũ & DB cũ
    const svcBRenew = L.createService({ dir: path.join(profB, 'license'), appRoot: ROOT, packaged: false, exeDir: ud, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, dataCompany: () => ({ mst: CTY_B.MST, ten: CTY_B.TenCty }), now: () => T0 });
    const pendRenew = await svcBRenew.pending(true);
    const wrongMst = issue(issuer, pendRenew.wire, { company: CTY_A, issuedAt: T0 - 60, expiresAt: T0 + 60 * DAY });
    await svcBRenew.submitResponse(wrongMst.code);
    await assert.rejects(svcBRenew.submitSetup(Buffer.from(wrongMst.file)), e => e.code === 'company-mismatch');
    assert.equal(sha(svcB.files.license), licBSha);
    assert.equal(sha(path.join(dataB, 'kho.sqlite')), dbBSha);

    // 4. Kiểm tra Electron thật: khởi động với 2 công ty -> hiện Launcher UI trước auth, KHÔNG mở kho.lock trước khi chọn
    const driver = path.join(ud, 'launcher-e2e.js');
    const outFile = path.join(ud, 'launcher-e2e.json');
    fs.writeFileSync(driver, `
      const { app, BrowserWindow, ipcMain, dialog } = require('electron');
      const fs = require('fs');
      const path = require('path');
      const Launcher = require(${JSON.stringify(path.join(ROOT, 'src', 'license', 'launcher.js'))});
      const { CompanyRegistry } = require(${JSON.stringify(path.join(ROOT, 'src', 'company-registry.js'))});
      app.setPath('userData', ${JSON.stringify(ud)});
      app.whenReady().then(async () => {
        try {
          const reg = new CompanyRegistry(${JSON.stringify(ud)});
          reg.load();
          const p = Launcher.openLauncherWindow({
            app, BrowserWindow, ipcMain, dialog, registry: reg,
            userDataDir: ${JSON.stringify(ud)}, appRoot: ${JSON.stringify(ROOT)}, exeDir: ${JSON.stringify(ud)},
          });
          // Chờ cửa sổ Launcher sẵn sàng
          const win = BrowserWindow.getAllWindows()[0];
          await new Promise(r => win.webContents.once('did-finish-load', r));
          const title = win.getTitle();
          const rowCount = await win.webContents.executeJavaScript(\`(async () => {
            for (let i = 0; i < 40; i++) {
              const n = document.querySelectorAll('#rows tr').length;
              if (n === 2) return n;
              await new Promise(r => setTimeout(r, 50));
            }
            return document.querySelectorAll('#rows tr').length;
          })()\`);
          const lockAExists = fs.existsSync(${JSON.stringify(path.join(dataA, 'kho.lock'))});
          const lockBExists = fs.existsSync(${JSON.stringify(path.join(dataB, 'kho.lock'))});
          // Tìm kiếm và bấm Mở hồ sơ A
          await win.webContents.executeJavaScript(\`
            document.getElementById('search').value = ${JSON.stringify(CTY_A.MST)};
            document.getElementById('search').dispatchEvent(new Event('input'));
          \`);
          await new Promise(r => setTimeout(r, 150));
          const filteredCount = await win.webContents.executeJavaScript('document.querySelectorAll("#rows tr").length');
          await win.webContents.executeJavaScript('document.querySelector("#rows tr").click(); document.getElementById("btnOpen").click();');
          const res = await p;
          fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: true, title, rowCount, filteredCount, lockAExists, lockBExists, res }));
        } catch (err) {
          fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: false, error: err && err.stack ? err.stack : String(err) }));
        } finally {
          app.exit(0);
        }
      });
    `);
    runElectron(electronPath, [driver], { timeout: 45000 });
    const e2eOut = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(e2eOut.ok, true, e2eOut.error);
    assert.match(e2eOut.title, /Launcher/);
    assert.equal(e2eOut.rowCount, 2);
    assert.equal(e2eOut.filteredCount, 1);
    assert.equal(e2eOut.lockAExists, false, 'không mở khóa DB A trước khi chọn');
    assert.equal(e2eOut.lockBExists, false, 'không mở khóa DB B trước khi chọn');
    assert.equal(e2eOut.res.action, 'open');
    assert.equal(e2eOut.res.companyId, cA.companyId);
  } finally {
    rm(ud);
  }
});
