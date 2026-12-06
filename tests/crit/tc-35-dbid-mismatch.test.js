'use strict';
// TC-35: Hộp thoại xác nhận quản trị khi cơ sở dữ liệu cùng MST nhưng khác databaseId (Electron thật + src/main.js).
// Kiểm tra cả nhánh Hủy/Thoát (giữ nguyên dữ liệu & registry, không mở app) và nhánh Xác nhận gắn lại (cập nhật databaseId, mở app).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const electronPath = require('electron');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const { CompanyRegistry } = require('../../src/company-registry');
const { Store } = require('../../src/db');

const ROOT = path.join(__dirname, '..', '..');
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc35-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function runMainWithDialogChoice(ud, choice, outFile) {
  const driver = path.join(ud, `tc35-driver-${choice}-${Date.now()}.js`);
  fs.writeFileSync(driver, `
    const { app, dialog, BrowserWindow } = require('electron');
    const fs = require('fs');
    const path = require('path');
    app.setPath('userData', ${JSON.stringify(ud)});
    process.argv.push('--no-launcher', '--disable-gpu');
    let dialogOpts = null;
    let mainWinCreated = false;
    let finished = false;
    function writeOut(extra) {
      if (finished) return;
      finished = true;
      fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({
        ok: true,
        dialogOpts,
        mainWinCreated,
        ...extra,
      }));
    }
    dialog.showMessageBoxSync = (opts) => {
      dialogOpts = { type: opts.type, title: opts.title, message: opts.message, detail: opts.detail, buttons: opts.buttons, defaultId: opts.defaultId, cancelId: opts.cancelId };
      return ${Number(choice)};
    };
    app.on('browser-window-created', (_ev, win) => {
      mainWinCreated = true;
      win.webContents.once('did-finish-load', () => {
        writeOut({ loaded: true });
        app.exit(0);
      });
    });
    app.on('will-quit', () => {
      writeOut({ quitBeforeWindow: !mainWinCreated });
    });
    require(${JSON.stringify(path.join(ROOT, 'src', 'main.js'))});
  `);
  runElectron(electronPath, [driver], { timeout: 30000 });
  return JSON.parse(fs.readFileSync(outFile, 'utf8'));
}

crit('TC-35', 'Xác nhận quản trị khi khôi phục/mở DB cùng MST nhưng khác databaseId: từ chối giữ nguyên dữ liệu, xác nhận gắn lại tiếp tục', async () => {
  const ud = mk();
  try {
    const reg = new CompanyRegistry(ud);
    const dataA = path.join(ud, 'dataA'), profA = path.join(ud, 'profA');
    const cA = reg.register({ mst: '0401447476', tenCty: 'CÔNG TY DBID', dataDir: dataA, profileDir: profA }).company;
    reg.updateCompany(cA.companyId, { databaseId: 'dbid-expected-A' });
    reg.setActive(cA.companyId);

    // Tạo DB có cùng MST 0401447476 nhưng databaseId khác (mô phỏng DB khôi phục từ bản sao khác)
    const st = new Store(dataA);
    await st.open('3.8.0');
    st.applyLicensedCompany({ TenCty: 'CÔNG TY DBID', MST: '0401447476' });
    st.ensureDatabaseId('dbid-restored-B');
    st.save({ phieu: [{ id: 'RESTORED-1', loai: 'TT', ngay: '2026-12-01', dot: 'L1', kho: 'K1', mt: 321 }], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });
    st.db.close();

    const dbPath = path.join(dataA, 'kho.sqlite');
    const dbShaBefore = sha(dbPath);

    // 1. Nhánh Từ chối / Hủy (button index 1 = 'Thoát')
    const outCancel = path.join(ud, 'out-cancel.json');
    const rCancel = runMainWithDialogChoice(ud, 1, outCancel);
    assert.equal(rCancel.ok, true);
    assert.ok(rCancel.dialogOpts, 'phải hiện hộp thoại cảnh báo DATABASE_ID_MISMATCH');
    assert.deepEqual(rCancel.dialogOpts.buttons, ['Xác nhận gắn lại và tiếp tục', 'Thoát']);
    assert.equal(rCancel.dialogOpts.cancelId, 1);
    assert.equal(rCancel.mainWinCreated, false, 'từ chối thì không được mở cửa sổ chính');
    assert.equal(new CompanyRegistry(ud).load().companies[0].databaseId, 'dbid-expected-A', 'registry giữ nguyên databaseId cũ');
    assert.equal(sha(dbPath), dbShaBefore, 'từ chối phải giữ nguyên tệp DB không sửa đổi');

    // 2. Nhánh Xác nhận gắn lại (button index 0 = 'Xác nhận gắn lại và tiếp tục')
    const outConfirm = path.join(ud, 'out-confirm.json');
    const rConfirm = runMainWithDialogChoice(ud, 0, outConfirm);
    assert.equal(rConfirm.ok, true);
    assert.ok(rConfirm.dialogOpts, 'phải hiện hộp thoại cảnh báo trước khi gắn lại');
    assert.equal(rConfirm.mainWinCreated, true, 'xác nhận gắn lại thì mở được cửa sổ chính');
    assert.equal(new CompanyRegistry(ud).load().companies[0].databaseId, 'dbid-restored-B', 'registry cập nhật sang databaseId mới sau xác nhận');
  } finally {
    rm(ud);
  }
});
