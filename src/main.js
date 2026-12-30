'use strict';
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Store, Archive } = require('./db');
const PATHS = require('./paths');
const { openWithRecovery } = require('./startup');
const { openAccount } = require('./account');
const { CompanyRegistry } = require('./company-registry');
const { acquireDataLock } = require('./process-lock');
const { preflightDatabase } = require('./preflight');
const { TaskRegistry } = require('./task-registry');
const PortableMove = require('./portable-di-chuyen');
const SL = require('./saoluu');
const License = require('./license');
const Launcher = require('./license/launcher');
const { apDungBaoVeCuaSo, webPrefsBaoVe } = require('./bao-ve-cua-so');
const { xuLyMoCuaSo } = require('./lien-ket-ngoai');
apDungBaoVeCuaSo(app); // bản phát hành: tắt DevTools, cấm <webview>, chặn F12 / Ctrl+Shift+I…
app.on('before-quit', () => {
  try { require('./ocr').shutdown(); } catch (e) { /* chưa dùng OCR */ }
  try { dataLock && dataLock.release(); dataLock = null; } catch (_) {}
});

const APP_NAME = 'Kho dăm keo HAK';
let win = null, store = null, quitting = false, closing = false, tamThoiDir = false;
let account;
let registry = null;
let activeCompany = null;
let dataLock = null;
const taskRegistry = new TaskRegistry();

const gotInstanceLock = app.requestSingleInstanceLock();
if (!gotInstanceLock) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const rendererFile = path.join(__dirname, 'renderer', 'index.html');
const rendererUrl = pathToFileURL(rendererFile).href;
const isRendererUrl = url => url.split('#', 1)[0] === rendererUrl;
const fromMain = e => !!(win && e.sender === win.webContents &&
  e.senderFrame && e.senderFrame === win.webContents.mainFrame && isRendererUrl(e.senderFrame.url));
const checkSender = e => { if (!fromMain(e)) throw new Error('Yêu cầu không hợp lệ'); };
const chk = e => {
  checkSender(e);
  if (!account.canAccess()) throw new Error('Hãy hoàn tất thiết lập hoặc đăng nhập trước.');
};
function assertLicenseActive() {
  if (!licenseInfo || !licenseInfo.expiresAt) return;
  const cs = assessMainClock(licenseInfo.record || { activatedAt: licenseInfo.activatedAt || 1 });
  if (cs.anomaly) {
    const err = new Error(cs.message);
    err.code = 'CLOCK_ANOMALY';
    throw err;
  }
  const eff = Math.max(Math.floor(Date.now() / 1000), cs.t || readClock());
  if (eff >= licenseInfo.expiresAt) {
    const err = new Error('Giấy phép HAK đã hết hạn trong phiên làm việc. Vui lòng gia hạn để tiếp tục ghi dữ liệu mới.');
    err.code = 'LICENSE_EXPIRED_MID_SESSION';
    throw err;
  }
}
const chkWrite = e => {
  chk(e);
  if (!account.canWrite()) throw new Error('Tài khoản chỉ xem (VIEW) không có quyền thay đổi dữ liệu.');
  assertLicenseActive();
  if (!taskRegistry.isAcceptingNewTasks()) throw new Error('Đang chuyển công ty hoặc đóng ứng dụng.');
};
const chkAdmin = e => {
  chk(e);
  if (!account.isAdmin()) throw new Error('Thao tác này yêu cầu quyền Quản trị (ADMIN).');
};
// Ghi dữ liệu có thao tác chỉ ADMIN được làm (mở khóa sổ, xóa hẳn phiếu đã xóa, xóa toàn bộ phiếu): ENTRY bị từ chối ở đây, không dựa vào giao diện.
const chkAdminNeuCan = lyDo => {
  if (lyDo && !account.isAdmin()) throw new Error(`${lyDo}: thao tác này yêu cầu quyền Quản trị (ADMIN).`);
};

function currentProfileDir() {
  return (activeCompany && activeCompany.profileDir) || app.getPath('userData');
}

function dataDir() {
  if (activeCompany && activeCompany.dataDir) return activeCompany.dataDir;
  // Thư mục người dùng chọn (Cài đặt) > bản portable (cạnh file exe) > mặc định
  return PATHS.resolveDataDir({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR, userDataDir: app.getPath('userData') });
}
const defaultDir = () => PATHS.defaultDataDir({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR, userDataDir: app.getPath('userData') });

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, show: false,
    title: APP_NAME, backgroundColor: '#EEF1EE',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, ...webPrefsBaoVe(app) },
  });
  win.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) account.lock();
  });
  win.webContents.on('render-process-gone', () => account.lock());
  win.loadFile(rendererFile);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => xuLyMoCuaSo(url, { openExternal: u => shell.openExternal(u), ghiLoi })); // chỉ https://, giao thức khác bị từ chối và ghi loi.log
  win.webContents.on('will-navigate', (e, url) => { if (!isRendererUrl(url)) e.preventDefault(); });
  win.on('close', e => {
    if (quitting) return;
    e.preventDefault();
    if (closing) return;
    closing = true;
    const finish = () => {
      quitting = true;
      try { store && store.dailyBackup(); } catch (x) { /* đã ghi nhận trong store.backupError */ }
      try { store && store.db && store.db.close(); } catch (x) {}
      try { dataLock && dataLock.release(); } catch (x) {}
      win.destroy();
    };
    if (!account.canAccess()) { finish(); return; }
    // Giao diện ghi nốt thay đổi chưa lưu và báo kết quả. Chỉ thoát khi đã lưu xong; lỗi / quá hạn thì hỏi, không thoát im lặng.
    const ask = msg => {
      const c = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Thử lưu lại', 'Thoát không lưu', 'Ở lại'], defaultId: 0, cancelId: 2, title: APP_NAME,
        message: 'Chưa lưu được dữ liệu', detail: `${msg}\n\nChọn "Thoát không lưu" sẽ mất các thay đổi gần nhất chưa ghi vào file.` });
      if (c === 0) attempt(); else if (c === 1) finish(); else closing = false;
    };
    const attempt = () => {
      let settled = false;
      const onDone = (ev, r) => {
        if (settled || !fromMain(ev)) return;
        settled = true; clearTimeout(t); ipcMain.removeListener('app:flushed', onDone);
        if (r && r.ok === false) ask(r.error || 'Không rõ nguyên nhân.'); else finish();
      };
      const t = setTimeout(() => { if (settled) return; settled = true; ipcMain.removeListener('app:flushed', onDone); ask('Quá 15 giây không nhận được xác nhận đã lưu.'); }, 15000);
      ipcMain.on('app:flushed', onDone);
      win.webContents.send('app:flush');
    };
    attempt();
  });
  buildMenu();
}

const MENU_HE_THONG = [['huong-dan', 'Hướng dẫn & quy trình'], ['danh-muc', 'Danh mục'], ['cai-dat', 'Cài đặt & sao lưu']];
function send(cmd) { if (win && account.canAccess()) win.webContents.send('menu', cmd); }
function buildMenu() {
  const isDev = !app.isPackaged;
  const tpl = [
    { label: 'Tệp', submenu: [
      { label: 'Nhập phiếu cân…', accelerator: 'CmdOrCtrl+O', click: () => send('import-can') },
      { label: 'Xuất Excel…', accelerator: 'CmdOrCtrl+E', click: () => send('export') },
      { type: 'separator' },
      { label: 'Sao lưu ngay', accelerator: 'CmdOrCtrl+B', click: () => send('backup-now') },
      { label: 'Sao lưu đầy đủ (.zip)…', click: () => send('backup-full') },
      { label: 'Sao lưu ra file (.json)…', click: () => send('backup-file') },
      { label: 'Khôi phục từ file (.json / .zip)…', click: () => send('restore-file') },
      { label: 'Khôi phục từ bản sao lưu…', click: () => send('restore-backup') },
      { label: 'Mở thư mục dữ liệu', click: () => { if (account.canAccess()) shell.openPath(store.dir); } },
      { type: 'separator' },
      { label: 'Thoát', accelerator: 'Alt+F4', click: () => win && win.close() },
    ] },
    { label: 'Sửa', submenu: [
      { label: 'Hoàn tác thao tác', accelerator: 'CmdOrCtrl+Shift+Z', click: () => send('undo') },
      { type: 'separator' },
      { role: 'cut', label: 'Cắt' }, { role: 'copy', label: 'Sao chép' }, { role: 'paste', label: 'Dán' }, { role: 'selectAll', label: 'Chọn tất cả' },
    ] },
    { label: 'Xem', submenu: [
      { label: 'Tổng quan', accelerator: 'CmdOrCtrl+1', click: () => send('go:tong-quan') },
      { label: 'Phiếu cân', accelerator: 'CmdOrCtrl+2', click: () => send('go:phieu-can') },
      { label: 'Phiếu nhập / xuất', accelerator: 'CmdOrCtrl+3', click: () => send('go:phieu') },
      { label: 'Dòng nghi vấn', accelerator: 'CmdOrCtrl+4', click: () => send('go:nghi-van') },
      { type: 'separator' },
      { label: 'Phóng to', accelerator: 'CmdOrCtrl+=', role: 'zoomIn' }, { label: 'Thu nhỏ', role: 'zoomOut' }, { label: 'Cỡ chữ mặc định', role: 'resetZoom' },
      { label: 'Toàn màn hình', role: 'togglefullscreen' },
      ...(isDev ? [{ role: 'toggleDevTools' }, { role: 'reload' }] : []),
    ] },
    { label: 'Hệ thống', submenu: MENU_HE_THONG.map(([k, t]) => ({ label: t, click: () => send('go:' + k) })) },
    { label: 'Trợ giúp', submenu: [
      { label: 'Giới thiệu', click: () => dialog.showMessageBox(win, { type: 'info', title: APP_NAME, message: `${APP_NAME} ${app.getVersion()}`,
        detail: `Quản lý kho dăm keo, chạy offline.\nDữ liệu: ${store ? store.file : ''}\nElectron ${process.versions.electron}` }) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

// ---------- IPC ----------
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
ipcMain.handle('account:status', e => { checkSender(e); return account.status(); });
ipcMain.handle('account:isAdmin', e => { checkSender(e); return account.isAdmin(); });   // giao diện hỏi trước thao tác chỉ ADMIN; main vẫn chặn khi ghi
ipcMain.handle('account:login', (e, username, password) => { checkSender(e); return account.login(username, password); });
ipcMain.handle('account:enable', (e, username, password) => { checkSender(e); return account.enable(username, password); });
ipcMain.handle('account:single', (e, username, password) => { checkSender(e); return account.useSingle(username, password); });
ipcMain.handle('auth:stepUp', (e, password) => { chk(e); return account.stepUpVerify(password); });
ipcMain.handle('auth:listUsers', e => { chkAdmin(e); return account.listUsers(); });
ipcMain.handle('auth:addUser', (e, username, password, role) => { chkAdmin(e); return account.addUser(username, password, role); });
ipcMain.handle('auth:setRole', (e, username, role) => { chkAdmin(e); return account.setUserRole(username, role); });
ipcMain.handle('auth:setDisabled', (e, username, disabled) => { chkAdmin(e); return account.setUserDisabled(username, disabled); });
ipcMain.handle('auth:removeUser', (e, username) => { chkAdmin(e); return account.removeUser(username); });

ipcMain.handle('task:status', e => { chk(e); return { state: taskRegistry.getState(), generation: taskRegistry.getGeneration(), active: taskRegistry.listActive() }; });
ipcMain.handle('company:context', e => { chk(e); return activeCompany ? { companyId: activeCompany.companyId, mst: activeCompany.mst, tenCty: activeCompany.tenCty, databaseId: activeCompany.databaseId, dataDir: activeCompany.dataDir, legacy: !!activeCompany.legacy } : null; });
ipcMain.handle('company:list', e => { chk(e); return registry ? registry.list() : []; });
ipcMain.handle('company:register', async (e, opts) => {
  chkAdmin(e);
  if (!isObj(opts)) throw new Error('Yêu cầu không hợp lệ');
  const regDir = opts.dataDir || path.join(app.getPath('userData'), 'companies', require('crypto').randomUUID(), 'DuLieu');
  const out = registry.register({ mst: opts.mst || '', tenCty: opts.tenCty || '', dataDir: regDir });
  return out;
});
ipcMain.handle('company:remove', async (e, companyId) => {
  chkAdmin(e);
  if (activeCompany && activeCompany.companyId === companyId) throw new Error('Không thể gỡ hồ sơ công ty đang mở. Hãy chuyển sang công ty khác trước.');
  return registry.tombstone(companyId);
});
ipcMain.handle('company:switch', async (e, companyId) => {
  chk(e);
  if (!registry) throw new Error('Chưa khởi tạo danh sách công ty.');
  const target = registry.getById(companyId);
  if (!target || target.status === 'TOMBSTONE') throw new Error('Không tìm thấy hồ sơ công ty.');
  if (activeCompany && activeCompany.companyId === companyId) return { ok: true, same: true };

  const drainRes = await taskRegistry.drain({ timeoutMs: 10000 });
  if (!drainRes.ok) return { ok: false, code: drainRes.code, blocking: drainRes.blocking };

  try {
    try { store && store.flush(); } catch (_) {}
    try { store && store.db && store.db.close(); } catch (_) {}
    try { dataLock && dataLock.release(); dataLock = null; } catch (_) {}
    account.lock();
    licSvc = null;
    licenseInfo = null;
    taskRegistry.advanceGeneration();

    registry.setActive(companyId);
    try { const sf = switchFlagFile(); fs.mkdirSync(path.dirname(sf), { recursive: true }); fs.writeFileSync(sf, String(companyId)); } catch (_) {}
    app.relaunch();
    app.exit(0);
    return { ok: true, relaunching: true };
  } catch (err) {
    taskRegistry.abortDrain();
    throw err;
  }
});
ipcMain.handle('company:open-launcher', async e => {
  chk(e);
  const drainRes = await taskRegistry.drain({ timeoutMs: 10000 });
  if (!drainRes.ok) return { ok: false, code: drainRes.code, blocking: drainRes.blocking };
  try { store && store.flush(); } catch (_) {}
  try { store && store.db && store.db.close(); } catch (_) {}
  try { dataLock && dataLock.release(); dataLock = null; } catch (_) {}
  account.lock();
  licSvc = null;
  licenseInfo = null;
  taskRegistry.advanceGeneration();
  try { const lf = launcherFlagFile(); fs.mkdirSync(path.dirname(lf), { recursive: true }); fs.writeFileSync(lf, String(Date.now())); } catch (_) {}
  app.relaunch();
  app.exit(0);
  return { ok: true, relaunching: true };
});
ipcMain.handle('license:info', e => { chk(e); return { enforced: !!licenseInfo, company: licenseInfo ? licenseInfo.company : null, expiresAt: licenseInfo ? licenseInfo.expiresAt : null, installMode: installMode(), notices: licenseNotices.splice(0) }; });
// Thông tin công ty thay đổi ở HAK = cấp lại mã + file: mở lại màn kích hoạt (giữ giấy phép cũ nếu người dùng đóng màn đó)
ipcMain.handle('license:renew', e => { chkAdmin(e); const f = renewFlagFile(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, String(Date.now())); app.relaunch(); app.exit(0); return true; });
// ---- Quên mật khẩu quản trị → khôi phục bằng cấp phép HAK (HAK4 → HAKA4 + .haksetup). Chỉ ở màn đăng nhập (chưa vào được app).
let licSvc = null;
const licenseDir = () => (activeCompany && !activeCompany.legacy ? path.join(currentProfileDir(), 'license') : path.join(app.getPath('userData'), 'license'));
// Trước 3.8.3 cổng giấy phép lúc khởi động luôn đọc / ghi userData/license, còn Launcher dùng thư mục hồ sơ công ty → công ty thêm sau
// báo thiếu giấy phép, kích hoạt công ty B ghi đè giấy phép công ty A. Nay cả hai dùng thư mục hồ sơ; hồ sơ chưa có giấy phép thì
// chép bản cũ ở userData/license sang (giấy phép vẫn được kiểm chữ ký và đối chiếu mã số thuế của dữ liệu như thường, sai công ty thì mở màn kích hoạt).
async function chuyenGiayPhepCu() {
  const moi = licenseDir(), cu = path.join(app.getPath('userData'), 'license'), dich = path.join(moi, 'license.json');
  let daChep = false;
  try {
    if (path.resolve(moi) === path.resolve(cu) || fs.existsSync(dich) || !fs.existsSync(path.join(cu, 'license.json'))) return;
    fs.mkdirSync(moi, { recursive: true });
    fs.copyFileSync(path.join(cu, 'license.json'), dich, fs.constants.COPYFILE_EXCL); daChep = true;
    // giấy phép cũ là của công ty khác (đã kích hoạt cho hồ sơ khác): bỏ bản chép, hồ sơ này kích hoạt riêng
    const v = await licenseService().check();
    if (!v.ok && v.code === 'company-mismatch') fs.rmSync(dich, { force: true });
  } catch (e) { ghiLoi(e); if (daChep) { try { fs.rmSync(dich, { force: true }); } catch (_) {} } }
  finally { licSvc = null; }
}
const licenseService = () => licSvc || (licSvc = License.createService({ dir: licenseDir(), appRoot: app.getAppPath(), packaged: app.isPackaged, exeDir: path.dirname(process.execPath), reader: License.qaReader({ packaged: app.isPackaged }), dataCompany: () => store.getCompanyBinding() }));
const resetGate = e => { checkSender(e); if (account.status().mode !== 'account' || account.canAccess()) throw new Error('Chỉ khôi phục được khi đang ở màn đăng nhập bằng tài khoản.'); };
let lastResetNew = 0;
ipcMain.handle('account:reset-request', async (e, forceNew) => {
  resetGate(e);
  if (forceNew) { // tạo mã MỚI làm mất mã HAK đang xử lý: cách nhau ít nhất 30 giây
    const wait = 30000 - (Date.now() - lastResetNew);
    if (lastResetNew && wait > 0) throw new Error(`Vừa tạo mã yêu cầu mới. Đợi ${Math.ceil(wait / 1000)} giây rồi tạo lại (tạo liên tục làm mất mã mà HAK đang xử lý).`);
    lastResetNew = Date.now();
  }
  const svc = licenseService(), s = await svc.resetPending(!!forceNew);
  return { request: s.wire, unlocked: !!s.unlocked, machine: await svc.machine() };
});
ipcMain.handle('account:reset-response', async (e, code) => { resetGate(e); return licenseService().resetSubmitResponse(String(code || '')); });
ipcMain.handle('account:reset-setup', async e => {
  resetGate(e);
  const test = !app.isPackaged && process.env.KHO_TEST_HAKSETUP; // chỉ để chạy thử từ mã nguồn
  const r = test ? { canceled: false, filePaths: [test] } : await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK', extensions: ['haksetup'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  if (fs.statSync(r.filePaths[0]).size > 65536) throw new Error('Chọn file .haksetup do HAK cấp cho bản này.');
  const out = await licenseService().resetSubmitSetup(fs.readFileSync(r.filePaths[0]));
  account.allowReset();
  return { ok: true, expiresAt: out.expiresAt };
});
ipcMain.handle('account:reset-password', (e, password) => {
  resetGate(e);
  if (!account.canReset()) throw new Error('Chưa có xác nhận khôi phục từ giấy phép HAK hoặc đã hết hiệu lực. Hãy làm lại từ bước tạo mã yêu cầu.');
  account.checkNewPassword(password); // mật khẩu không hợp lệ thì không để lại dòng nhật ký 'đã đặt lại'
  // Ghi nhật ký TRƯỚC khi đổi: không ghi được nhật ký thì không đặt lại (không có lần đặt lại nào mà không để lại dấu vết).
  store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: 'AUTH_RESET_BY_LICENSE', id: null, detail: 'Đặt lại mật khẩu quản trị bằng cấp phép HAK (yêu cầu HAK4 mới, mã HAKA4 và file .haksetup đã xác minh); tài khoản và dữ liệu giữ nguyên.' });
  return account.resetPassword(password);
});
ipcMain.handle('state:load', e => { chk(e); const st = store.load(); st._meta.tamThoi = tamThoiDir; return st; });
ipcMain.handle('state:save', (e, st) => {
  chkWrite(e);
  if (!isObj(st)) throw new Error('Yêu cầu không hợp lệ');
  const gen = taskRegistry.getGeneration();
  taskRegistry.assertContext(gen);
  chkAdminNeuCan(store.lyDoCanAdminSave(st));
  return store.save(st);
});
ipcMain.handle('state:delta', (e, dl) => {
  chkWrite(e);
  if (!isObj(dl)) throw new Error('Yêu cầu không hợp lệ');
  const gen = taskRegistry.getGeneration();
  taskRegistry.assertContext(gen);
  chkAdminNeuCan(store.lyDoCanAdminDelta(dl));
  return store.applyDelta(dl);
});
// Sao lưu thủ công tạo tệp và xoay vòng (xóa bản cũ) nên tài khoản chỉ xem không được gọi; KHÔNG chặn khi giấy phép hết hạn (vẫn phải sao lưu được dữ liệu).
ipcMain.handle('backup:now', e => { chk(e); if (!account.canWrite()) throw new Error('Tài khoản chỉ xem (VIEW) không tạo được bản sao lưu.'); return store.dailyBackup(true); });
ipcMain.handle('backup:list', e => { chk(e); return store.listBackups(); });
ipcMain.handle('backup:restore', (e, name, opts) => { chkAdmin(e); if (typeof name !== 'string' || !name || name.length > 200) throw new Error('Yêu cầu không hợp lệ'); return store.restoreBackup(name, isObj(opts) ? opts : {}); });
// Bản an toàn trước khi khôi phục từ file JSON / gói: bắt buộc thành công, nếu không thì giao diện dừng lại
ipcMain.handle('backup:safety', (e, tag) => { chkAdmin(e); if (!/^[a-z0-9-]{1,40}$/.test(String(tag))) throw new Error('Yêu cầu không hợp lệ'); const n = store.safetyBackup(tag); if (!n) throw new Error('Không sao lưu được dữ liệu hiện tại trước khi khôi phục: ' + (store.backupError || 'không rõ nguyên nhân')); return n; });
ipcMain.handle('backup:inspect', (e, name) => { chk(e); if (typeof name !== 'string' || !name || name.length > 200) throw new Error('Yêu cầu không hợp lệ'); return store.inspectBackup(name); });
// Gói sao lưu đầy đủ (.zip): trạng thái JSON + ChungThu + LuuTru + manifest.json V2 (SHA-256 + binding). Giao diện gửi trạng thái đang dùng (đã lưu xong).
ipcMain.handle('backup:full', async (e, o) => {
  chk(e); if (!isObj(o) || !isObj(o.state)) throw new Error('Yêu cầu không hợp lệ');
  return taskRegistry.run({ type: 'backup', cancellable: false }, async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), safeName(o.defaultName || 'Sao_luu_day_du.zip')), filters: [{ name: 'Gói sao lưu đầy đủ', extensions: ['zip'] }] });
    if (r.canceled || !r.filePath) return null;
    const binding = store.getCompanyBinding();
    const g = SL.taoGoi(store.dir, o.state, app.getVersion(), {
      productId: SL.PRODUCT_ID,
      companyId: activeCompany ? activeCompany.companyId : null,
      mst: binding ? binding.mst : null,
      databaseId: store.getDatabaseId(),
      schemaVersion: 2,
      provenance: 'manual-zip',
    });
    const chkBack = SL.moGoi(g.buffer);   // kiểm đọc lại ngay trong bộ nhớ trước khi ghi
    if (!chkBack.ok) throw new Error('Gói vừa tạo không qua kiểm tra: ' + chkBack.problems.slice(0, 3).join('; '));
    fs.writeFileSync(r.filePath, g.buffer);
    if (SL.sha256(fs.readFileSync(r.filePath)) !== SL.sha256(g.buffer)) throw new Error('Ghi tệp gói không khớp khi đọc lại: ' + r.filePath);
    return { path: r.filePath, files: g.files, size: g.buffer.length, tong: g.manifest.tong };
  });
});
const bundles = new Map();   // gói đang chờ xác nhận khôi phục (giữ ở tiến trình chính)
ipcMain.handle('bundle:open', (e, bytes) => {
  chkAdmin(e); if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 1024 * 1024 * 1024) throw new Error('Yêu cầu không hợp lệ');
  const g = SL.moGoi(Buffer.from(bytes)), token = 'GB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  bundles.set(token, g); if (bundles.size > 2) bundles.delete(bundles.keys().next().value);
  return { token, ok: g.ok, problems: g.problems, payload: g.payload, tomTat: g.tomTat, manifest: { createdAt: g.manifest.createdAt, appVersion: g.manifest.appVersion, mst: g.manifest.mst, databaseId: g.manifest.databaseId, tong: g.manifest.tong }, nChungThu: g.manifest.files.filter(f => f.path.startsWith('ChungThu/')).length, nLuuTru: g.manifest.files.filter(f => f.path.startsWith('LuuTru/')).length };
});
ipcMain.handle('bundle:apply', (e, token, label, opts) => {
  chkAdmin(e);
  const bundle = bundles.get(token);
  if (!bundle) throw new Error('Gói đã hết hạn, hãy chọn lại tệp');
  const result = store.restoreBundle(bundle, typeof label === 'string' ? label.slice(0, 255) : 'ZIP', isObj(opts) ? opts : {});
  bundles.delete(token);
  result.state._meta.tamThoi = tamThoiDir;
  return result;
});
ipcMain.handle('lt:bundle', e => { chk(e); return SL.luuTruChoJson(store.dir); });
ipcMain.handle('lt:restore', (e, map) => { chkWrite(e); if (!isObj(map)) throw new Error('Yêu cầu không hợp lệ'); return SL.khoiPhucLuuTruJson(store.dir, map); });
ipcMain.handle('app:info', e => { chk(e); return { version: app.getVersion(), dataDir: store.dir, file: store.file, portable: !!process.env.PORTABLE_EXECUTABLE_DIR, custom: !!(PATHS.readSettings(app.getPath('userData')).duLieuDir), tamThoi: tamThoiDir, backup: { last: store.lastBackup || null, error: store.backupError || null } }; });
ipcMain.handle('app:openDataDir', e => { chk(e); return shell.openPath(store.dir); });
// ---------- lưu trữ theo lô / năm ----------
const ltDir = () => path.join(store.dir, 'LuuTru');
ipcMain.handle('archive:write', (e, o) => { chkWrite(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return Archive.write(ltDir(), o.name, o.state, false); });
ipcMain.handle('archive:read', (e, name) => { chk(e); return Archive.read(ltDir(), name); });
ipcMain.handle('archive:list', e => { chk(e); return Archive.list(ltDir()); });
ipcMain.handle('archive:merge', (e, o) => { chkWrite(e); if (!isObj(o) || !Array.isArray(o.names)) throw new Error('Yêu cầu không hợp lệ'); return Archive.merge(ltDir(), o.names, o.target, { keepSource: true }); });
ipcMain.handle('archive:cleanupMerged', (e, o) => { chkWrite(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return store.finishArchiveMerge(o.target, o.names); });
ipcMain.handle('archive:removeLo', (e, o) => { chkWrite(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return store.finishArchiveRestore(o.name, o.lo); });
ipcMain.handle('archive:openDir', e => { chk(e); fs.mkdirSync(ltDir(), { recursive: true }); return shell.openPath(ltDir()); });
const safeName = n => path.basename(String(n || 'tep')).replace(/[<>:"|?*\x00-\x1f]/g, '_').slice(0, 120);
ipcMain.handle('file:save', async (e, { defaultName, data, kind }) => {
  chk(e);
  if (!['json', 'xlsx'].includes(kind || 'xlsx')) throw new Error('Yêu cầu không hợp lệ');
  defaultName = safeName(defaultName);
  const filters = kind === 'json' ? [{ name: 'Sao lưu JSON', extensions: ['json'] }] : [{ name: 'Excel', extensions: ['xlsx'] }];
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), defaultName), filters });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, typeof data === 'string' ? data : Buffer.from(data));
  return r.filePath;
});
// ---------- Thư mục dữ liệu & chứng thư PDF ----------
const userDir = () => app.getPath('userData');
ipcMain.handle('dir:get', e => { chk(e); const s = PATHS.readSettings(userDir()); return { current: dataDir(), def: defaultDir(), custom: !!(s.duLieuDir && String(s.duLieuDir).trim()) }; });
ipcMain.handle('dir:pick', async e => {
  chk(e);
  const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục lưu dữ liệu', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const target = path.normalize(r.filePaths[0]);
  return { path: target, same: target === path.normalize(dataDir()), hasDb: fs.existsSync(path.join(target, 'kho.sqlite')) };
});
ipcMain.handle('dir:apply', async (e, target) => {
  chkAdmin(e);
  if (typeof target !== 'string' || !path.isAbsolute(target)) throw new Error('Thư mục không hợp lệ');
  target = path.normalize(target);
  if (target === path.normalize(dataDir())) return { same: true };
  // hồ sơ công ty từ chối thư mục (chồng lấn hồ sơ khác…) thì báo ngay, trước khi chép dữ liệu hay ghi cài đặt
  if (activeCompany && registry) registry.kiemTraDataDir(activeCompany.companyId, target);
  fs.mkdirSync(target, { recursive: true });
  try { fs.accessSync(target, fs.constants.W_OK); } catch (err) { throw new Error('Không ghi được vào thư mục này. Chọn thư mục khác.'); }
  // Thư mục mới chưa có dữ liệu thì chép dữ liệu hiện tại (kèm chứng thư) sang; đã có thì chỉ trỏ tới, không ghi đè.
  const cur = dataDir();
  let copied = false;
  if (!fs.existsSync(path.join(target, 'kho.sqlite')) && fs.existsSync(path.join(cur, 'kho.sqlite'))) {
    // chép đủ: chứng thư PDF, tệp lưu trữ lô / năm (LuuTru) và các bản sao lưu; file dữ liệu chép sau cùng để thư mục đích không bao giờ có kho.sqlite khi chưa chép xong phần còn lại
    for (const sub of ['ChungThu', 'LuuTru', 'backups']) { const from = path.join(cur, sub); if (fs.existsSync(from)) fs.cpSync(from, path.join(target, sub), { recursive: true }); }
    fs.copyFileSync(path.join(cur, 'kho.sqlite'), path.join(target, 'kho.sqlite'));
    copied = true;
  }
  if (activeCompany && registry) activeCompany = registry.updateCompany(activeCompany.companyId, { dataDir: target });
  const s = PATHS.readSettings(userDir()); s.duLieuDir = target; PATHS.writeSettings(userDir(), s);
  return { path: target, copied };
});
ipcMain.handle('dir:reset', e => {
  chkAdmin(e);
  // hồ sơ công ty có thư mục riêng: phần mềm mở theo hồ sơ, xóa cài đặt chung không có tác dụng → báo rõ thay vì khởi động lại vô ích
  if (activeCompany && activeCompany.dataDir) throw new Error(`Hồ sơ công ty "${activeCompany.tenCty || activeCompany.companyId}" dùng thư mục riêng (${activeCompany.dataDir}). Đổi thư mục bằng nút "Đổi thư mục…".`);
  const s = PATHS.readSettings(userDir()); delete s.duLieuDir; PATHS.writeSettings(userDir(), s); return { path: defaultDir() }; });
ipcMain.handle('dir:restart', e => { chk(e); app.relaunch(); app.exit(0); return true; });
// file chứng thư vừa chọn để đọc: giữ đường dẫn trong tiến trình chính (giao diện chỉ nhận mã), để đính kèm sau khi đọc xong
const ctPicked = new Map();
function ctCopyIn(phieuId, src) {
  if (!PATHS.laTepPdf(src)) throw new Error('File chọn không phải PDF hợp lệ (đuôi .pdf, nội dung PDF).');
  const dir = path.join(dataDir(), 'ChungThu'); fs.mkdirSync(dir, { recursive: true });
  const name = PATHS.safeName(phieuId.replace(/[^\w-]/g, '_') + '__' + path.basename(src));
  fs.copyFileSync(src, path.join(dir, name));
  return { file: 'ChungThu/' + name, name: path.basename(src) };
}
ipcMain.handle('ct:attach', async (e, o) => {
  chkWrite(e); const phieuId = isObj(o) ? o.phieuId : null;
  if (typeof phieuId !== 'string' || !phieuId || phieuId.length > 200) throw new Error('Yêu cầu không hợp lệ');
  if (typeof o.token === 'string' && ctPicked.has(o.token)) return ctCopyIn(phieuId, ctPicked.get(o.token));   // file đã chọn lúc đọc số liệu
  const r = await dialog.showOpenDialog(win, { title: 'Chọn file chứng thư (PDF)', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0];
  if (fs.statSync(src).size > 20 * 1024 * 1024) throw new Error('File lớn hơn 20 MB, không đính kèm.');
  return ctCopyIn(phieuId, src);
});
ipcMain.handle('ct:readText', async e => {
  chk(e);
  return taskRegistry.run({ type: 'ocr', cancellable: true }, async handle => {
    // KHO_TEST_PDF: chỉ dùng khi kiểm thử tự động (bỏ qua hộp thoại chọn file)
    const r = (!app.isPackaged && process.env.KHO_TEST_PDF) ? { canceled: false, filePaths: [process.env.KHO_TEST_PDF] } : await dialog.showOpenDialog(win, { title: 'Chọn file chứng thư (PDF) để đọc số liệu', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePaths[0] || !handle.isCurrent()) return null;
    const src = r.filePaths[0];
    if (fs.statSync(src).size > 20 * 1024 * 1024) throw new Error('File lớn hơn 20 MB.');
    const prog = m => { if (!handle.isCurrent()) return; try { win.webContents.send('ct:progress', m); } catch (e) { /* cửa sổ đã đóng */ } };
    prog('Đang đọc file chứng thư…');
    const buf = fs.readFileSync(src), { pdfText } = require('./pdftext');
    let text = '', ocr = false, ocrInfo = null;
    try { text = await pdfText(buf); } catch (err) { throw new Error('Không mở được file PDF: ' + (err && err.message || err)); }
    if (!handle.isCurrent()) return null;
    const E = require('../renderer-src/engine.js'), thieu = t => { const r = E.parseChungThu(t); return [r.mtUot, r.klKho, r.doAm, r.ngayCT, r.soCT, r.muaHang].filter(v => v == null).length; };
    const sparse = text.replace(/\s/g, '').length < 30;
    if (sparse || thieu(text) > 0) {   // PDF ảnh scan, hoặc lớp chữ của PDF thiếu/hỏng số liệu → nhận dạng chữ (OCR) offline, lấy bản đọc được nhiều trường hơn
      try { const o = await require('./ocr').ocrPdf(buf, { onProgress: prog }); if (sparse || thieu(o.text) < thieu(text)) { text = o.text; ocr = true; ocrInfo = { read: o.read, total: o.pages, conf: o.conf }; } }
      catch (err) { if (sparse) throw new Error('Không nhận dạng được chữ trong file scan: ' + (err && err.message || err)); }
    }
    if (!handle.isCurrent()) return null;
    const token = 'CT' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    ctPicked.set(token, src); if (ctPicked.size > 20) ctPicked.delete(ctPicked.keys().next().value);
    return { name: path.basename(src), text, ocr, ocrInfo, token };
  });
});
ipcMain.handle('ct:open', (e, rel) => { chk(e); if (typeof rel !== 'string') return 'Yêu cầu không hợp lệ'; const f = PATHS.chungThuPath(dataDir(), rel); if (!f || !fs.existsSync(f)) return 'Không tìm thấy file chứng thư.'; if (!PATHS.laTepPdf(f)) return 'File đính kèm không phải PDF hợp lệ, phần mềm không mở.'; return shell.openPath(f); });
ipcMain.handle('ct:remove', (e, rel) => { chkWrite(e); if (typeof rel !== 'string') throw new Error('Yêu cầu không hợp lệ'); const f = PATHS.chungThuPath(dataDir(), rel); if (f && fs.existsSync(f)) fs.unlinkSync(f); return true; });
// Sao lưu / khôi phục kèm file chứng thư (PDF) dạng base64, để chuyển sang máy mới cùng file JSON
ipcMain.handle('ct:bundle', (e, rels) => { chk(e); if (!Array.isArray(rels)) throw new Error('Yêu cầu không hợp lệ'); const out = {}; for (const rel of rels.slice(0, 5000)) { if (typeof rel !== 'string') continue; const f = PATHS.chungThuPath(dataDir(), rel); if (f && fs.existsSync(f) && fs.statSync(f).size <= 20 * 1024 * 1024) out[rel] = fs.readFileSync(f).toString('base64'); } return out; });
// Khôi phục chứng thư từ gói: chỉ nhận PDF thật (đuôi .pdf, nội dung "%PDF-", ≤ 20 MB) và không ghi đè file đang có
ipcMain.handle('ct:restore', (e, map) => {
  chkWrite(e); if (!isObj(map)) throw new Error('Yêu cầu không hợp lệ'); let n = 0;
  for (const [rel, b64] of Object.entries(map).slice(0, 5000)) {
    const f = PATHS.chungThuPath(dataDir(), rel); if (!f || typeof b64 !== 'string' || !PATHS.duoiPdf(rel)) continue;
    const buf = Buffer.from(b64, 'base64'); if (!PATHS.laNoiDungPdf(buf) || buf.length > 20 * 1024 * 1024) continue;
    if (fs.existsSync(f)) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf, { flag: 'wx' }); n++;
  }
  return n;
});
ipcMain.handle('file:reveal', (e, p) => { chk(e); if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) return false; shell.showItemInFolder(p); return true; });
function reportWindow(html) {
  const w = new BrowserWindow({ show: false, width: 1123, height: 794, webPreferences: { sandbox: true, javascript: false, ...webPrefsBaoVe(app) } });
  return w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => w);
}
ipcMain.handle('report:pdf', async (e, { html, landscape, defaultName }) => {
  chk(e);
  if (typeof html !== 'string' || html.length > 50e6) throw new Error('Yêu cầu không hợp lệ');
  defaultName = safeName(defaultName);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), defaultName), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const w = await reportWindow(html);
  try {
    const data = await w.webContents.printToPDF({ landscape: !!landscape, pageSize: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: '<div style="font-size:8px;width:100%;text-align:right;padding:0 12mm;font-family:Times New Roman,serif;color:#444">Trang <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
    fs.writeFileSync(r.filePath, data); return r.filePath;
  } finally { w.destroy(); }
});
ipcMain.handle('report:print', async (e, { html, landscape }) => {
  chk(e);
  if (typeof html !== 'string' || html.length > 50e6) throw new Error('Yêu cầu không hợp lệ');
  const w = await reportWindow(html);
  return new Promise(res => w.webContents.print({ silent: false, printBackground: true, landscape: !!landscape }, ok => { w.destroy(); res(ok); }));
});

// Chế độ tài khoản gắn với dữ liệu kho: kho lưu bản sao cấu hình (salt + hash, không có mật khẩu). Trước đây xóa / sửa tai_khoan.json
// là vào lại chế độ thiết lập → nhân viên quyền Xem / Nhập tự tạo được tài khoản quản trị.
function ganTaiKhoanVoiKho() {
  try {
    let bs = null; try { bs = JSON.parse(store.getMeta('taiKhoanBanSao') || 'null'); } catch (_) { bs = null; }
    const cur = account.banSao();
    if (cur.mode === 'account') { if (JSON.stringify(bs) !== JSON.stringify(cur)) store.setMeta('taiKhoanBanSao', JSON.stringify(cur)); return; }
    if (bs && bs.mode === 'account' && account.khoiPhucTuKho(bs)) {
      dialog.showMessageBoxSync({ type: 'warning', title: APP_NAME, message: 'Dữ liệu kho này dùng tài khoản đăng nhập',
        detail: 'Tệp cấu hình tài khoản trên máy bị thiếu hoặc đã bị đổi sang chế độ không đăng nhập. Phần mềm đã khôi phục danh sách tài khoản từ dữ liệu kho: đăng nhập bằng tài khoản và mật khẩu cũ. Quên mật khẩu thì dùng chức năng khôi phục mật khẩu có xác nhận của HAK.',
        buttons: ['Đồng ý'], noLink: true });
    }
  } catch (e) { ghiLoi(e); }
}
function ghiLoi(err) {
  try {
    const f = path.join(dataDir(), 'loi.log');
    if (fs.existsSync(f) && fs.statSync(f).size > 5 * 1024 * 1024) fs.renameSync(f, f + '.1'); // xoay vòng 5 MB
    fs.appendFileSync(f, `[${new Date().toISOString()}] ${err && err.stack || err}\n`);
  } catch (e) { console.error('Không ghi được loi.log', e); }
}
let booting = true; // còn đang khởi động (màn kích hoạt đóng trước khi cửa sổ chính mở thì chưa được thoát)
process.on('unhandledRejection', err => ghiLoi(err));
process.on('uncaughtException', err => {
  ghiLoi(err);
  dialog.showErrorBox(APP_NAME, 'Có lỗi không mong muốn:\n' + err.message + '\n\nChi tiết ghi trong loi.log ở thư mục dữ liệu. Nếu vừa thao tác dữ liệu, hãy kiểm tra lại số liệu.');
});

const onBackupError = err => { try { if (win) win.webContents.send('app:notice', { level: 'warn', msg: 'Sao lưu thất bại: ' + err.message }); } catch (x) { /* bỏ qua */ } ghiLoi(err); };
// ---- Công ty theo giấy phép HAK: giấy phép là nguồn thông tin công ty; dữ liệu trên máy gắn với MỘT mã số thuế.
let licenseInfo = null;
const licenseNotices = []; // thông báo cho người dùng (hiện trong app một lần): đã gắn / cập nhật công ty, đã tách dữ liệu cũ
let separatedTo = null;
/** Cài MỚI cho công ty khác với dữ liệu đang gắn công ty cũ: hỏi, rồi TÁCH dữ liệu cũ (không xóa) và mở dữ liệu trống cho công ty mới. */
async function separateForNewCompany({ company, data }) {
  if (!data || !data.mst) return false;
  const CC = require('./license/company-check'), t = CC.separateText({ company, data });
  const c = dialog.showMessageBoxSync({ type: 'warning', buttons: ['Tách dữ liệu cũ và tiếp tục', 'Hủy'], defaultId: 1, cancelId: 1, title: APP_NAME, message: t.message, detail: t.detail });
  if (c !== 0) return false;
  try { store.flush(); } catch (e) { ghiLoi(e); }
  let r;
  try { r = CC.separateDataDir(store.dir, data.mst); }
  catch (e) { ghiLoi(e); dialog.showErrorBox(APP_NAME, e.message); return false; } // đã hoàn tác trong separateDataDir
  let fresh;
  try { fresh = new Store(store.dir); await fresh.open(app.getVersion()); }
  catch (e) { // không mở được dữ liệu trống: trả dữ liệu cũ về chỗ cũ, giữ nguyên store đang dùng
    ghiLoi(e); CC.undoSeparation(store.dir, r.dest, r.moved); dialog.showErrorBox(APP_NAME, 'Không tạo được dữ liệu mới nên đã giữ nguyên dữ liệu cũ: ' + e.message); return false;
  }
  fresh.onBackupError = onBackupError; store = fresh;
  separatedTo = r.dest;
  try { store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: 'DATA_SEPARATED_FOR_NEW_COMPANY', id: null, detail: `Cài mới cho ${company.TenCty} (MST ${company.MST}): tách dữ liệu của ${data.ten || 'công ty cũ'} (MST ${data.mst}) sang ${r.dest}.` }); } catch (e) { ghiLoi(e); }
  return true;
}
const renewFlagFile = () => path.join(app.getPath('userData'), 'license', 'renew.flag');
const switchFlagFile = () => path.join(app.getPath('userData'), 'switch-selected.flag');
const launcherFlagFile = () => path.join(app.getPath('userData'), 'launcher.flag');
function consumeFlag(file) {
  try {
    if (!fs.existsSync(file)) return null;
    const v = fs.readFileSync(file, 'utf8').trim();
    fs.unlinkSync(file);
    return v || '1';
  } catch (_) { return null; }
}
/** Chế độ do bộ cài ghi: 'new' (cài mới) | 'update' (cập nhật). Bản portable / chạy từ mã nguồn không có file này → null. */
// ---- Mốc giờ lớn nhất đã thấy (chống lùi đồng hồ kéo dài giấy phép): file userData/license/clock.json + meta 'dongHoCuoi' trong dữ liệu.
const clockFile = () => path.join(app.getPath('userData'), 'license', 'clock.json');
function assessMainClock(record = null) {
  let dbClock = null, dbSig = null;
  try { dbClock = store ? store.getMeta('dongHoCuoi') : null; dbSig = store ? store.getMeta('dongHoCuoiSig') : null; } catch (_) {}
  const r = License.assessClock({
    clockFilePath: clockFile(),
    dbClock,
    dbSig,
    activatedAt: record && record.activatedAt,
    hasLicense: !!record,
    now: Math.floor(Date.now() / 1000),
  });
  if (r.tampered && !assessMainClock.daGhiNhan) { // mốc giờ bị sửa tay: bỏ qua nguồn đó, ghi nhật ký một lần mỗi phiên
    assessMainClock.daGhiNhan = true;
    try { store && store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: 'CLOCK_TAMPERED', id: null, detail: `clock.json: ${r.fileStatus} · dongHoCuoi: ${r.dbStatus}` }); } catch (e) { ghiLoi(e); }
  }
  return r;
}
function readClock() {
  // chỉ lấy nguồn có chữ ký đúng hoặc dạng cũ chưa ký (chưa chuyển đổi); nguồn sửa tay bị bỏ qua (cùng quy tắc với assessClock)
  const r = assessMainClock(null);
  return Math.max(0, r.ok ? r.t : 0);
}
function writeClock(t) {
  try {
    require('./license/clock-sign').ghiTep(clockFile(), t); // { v:1, t, seq, sig }; tệp cũ { t } được chuyển sang dạng ký ở lần ghi này
  } catch (e) { ghiLoi(e); }
  try { if (store) { store.setMeta('dongHoCuoi', String(t)); store.setMeta('dongHoCuoiSig', require('./license/clock-sign').kyDb(t)); } } catch (e) { ghiLoi(e); }
}
const expiryWarnedFile = () => path.join(app.getPath('userData'), 'license', 'expiry-warned.txt');
const modeUsedFile = () => path.join(app.getPath('userData'), 'license', 'install-mode-used.txt');
const currentInstallIdOf = () => License.currentInstallId({ exeDir: path.dirname(process.execPath), dir: path.join(app.getPath('userData'), 'license') });
function installMode() {
  try {
    const t = fs.readFileSync(path.join(path.dirname(process.execPath), 'hak-install-mode.txt'), 'utf8').trim().toLowerCase();
    if (t !== 'new' && t !== 'update') return null;
    // chế độ do bộ cài ghi chỉ áp dụng cho lần cài đó: đã dùng xong (kích hoạt + gắn công ty lần đầu) thì coi như không có,
    // để về sau (cập nhật giấy phép, hết hạn rồi cấp lại…) không bị hỏi "tách dữ liệu" nữa
    try { if (fs.readFileSync(modeUsedFile(), 'utf8').trim() === currentInstallIdOf()) return null; } catch (e) { /* chưa dùng */ }
    return t;
  } catch (e) { return null; }
}
function markInstallModeUsed() { try { fs.mkdirSync(path.dirname(modeUsedFile()), { recursive: true }); fs.writeFileSync(modeUsedFile(), currentInstallIdOf()); } catch (e) { ghiLoi(e); } }
function bindLicensedCompany(company) {
  const CC = require('./license/company-check');
  const mode = installMode(), binding = store.getCompanyBinding();
  let old = {}; try { old = JSON.parse(store.getMeta('company') || '{}') || {}; } catch (e) { old = {}; }
  const a = CC.assess({ binding, old, company, hasData: store.hasBusinessData(), mode });
  let changedFrom = null;
  if (a.action === 'warn') {
    // MST (hoặc tên, nếu dữ liệu chưa có MST) trong giấy phép khác thông tin công ty cũ trong dữ liệu: bắt buộc người dùng xác nhận
    const t = CC.warnText({ company, oldMst: a.oldMst, oldTen: a.oldTen });
    const c = dialog.showMessageBoxSync({ type: 'warning', buttons: ['Tiếp tục theo giấy phép', 'Thoát và xin cấp lại'], defaultId: 1, cancelId: 1, title: APP_NAME, message: t.message, detail: t.detail });
    if (c !== 0) return false;
    changedFrom = `${a.oldTen || 'chưa có tên'} · MST ${a.oldMst || 'chưa có'}`;
  } else if (a.action === 'confirm') {
    // Dữ liệu cũ chưa gắn công ty và chưa có thông tin công ty để đối chiếu: hỏi trước khi gắn
    const c = dialog.showMessageBoxSync({ type: 'question', buttons: ['Gắn và tiếp tục', 'Thoát'], defaultId: 1, cancelId: 1, title: APP_NAME, message: 'Gắn dữ liệu này với công ty trong giấy phép?',
      detail: `Dữ liệu trên máy chưa gắn với công ty nào.\nGiấy phép cấp cho: ${company.TenCty}\nMã số thuế: ${company.MST}\n\nChỉ chọn "Gắn và tiếp tục" nếu đây đúng là dữ liệu của công ty này. Sau khi gắn, giấy phép của công ty khác sẽ không mở được dữ liệu.` });
    if (c !== 0) return false;
  }
  const r = store.applyLicensedCompany(company, { mode });
  const note = CC.noticeFor({ firstBind: r.firstBind, diffs: r.diffs, changedFrom, separated: separatedTo, company });
  if (note) licenseNotices.push(note);
  if (r.changed) {
    try { store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: changedFrom ? 'COMPANY_CHANGED_BY_LICENSE' : r.firstBind ? 'COMPANY_BOUND_BY_LICENSE' : 'COMPANY_UPDATED_BY_LICENSE', id: null, detail: `${company.TenCty} · MST ${company.MST} (chế độ cài: ${mode || 'không rõ'})${changedFrom ? `; thay thông tin công ty cũ trong dữ liệu: ${changedFrom}` : ''}.` }); } catch (e) { ghiLoi(e); }
  }
  return true;
}

app.whenReady().then(async () => {
  if (!gotInstanceLock) return; // bản chạy thứ hai chỉ thoát, không mở dữ liệu / màn kích hoạt chồng lên bản đang chạy
  try {
    registry = new CompanyRegistry(app.getPath('userData'));
    try {
      registry.load();
    } catch (regErr) {
      if (regErr.code === 'REGISTRY_CORRUPT' && regErr.hasLkg) registry.recoverFromLkg();
      else throw regErr;
    }
    const switchFlag = consumeFlag(switchFlagFile());
    const noLauncher = process.argv.includes('--no-launcher') || process.env.HAK_NO_LAUNCHER === '1';
    const forceLauncher = process.argv.includes('--launcher') || process.env.HAK_LAUNCHER === '1' || !!consumeFlag(launcherFlagFile());
    const activeProfiles = registry.list().filter(c => c.status !== 'TOMBSTONE');
    if (forceLauncher || (!noLauncher && activeProfiles.length >= 2 && !switchFlag)) {
      const lres = await Launcher.openLauncherWindow({
        app, BrowserWindow, ipcMain, dialog, registry,
        userDataDir: app.getPath('userData'),
        appRoot: app.getAppPath(),
        exeDir: path.dirname(process.execPath),
        writeClock,
      });
      if (!lres || lres.action !== 'open') {
        booting = false;
        app.quit();
        return;
      }
      activeCompany = registry.getActive();
    } else if (!registry.getActive()) {
      const legacyDir = PATHS.resolveDataDir({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR, userDataDir: app.getPath('userData') });
      const { company } = registry.register({ mst: '', tenCty: 'Mặc định', dataDir: legacyDir, profileDir: app.getPath('userData'), legacy: true });
      activeCompany = company;
    } else {
      activeCompany = registry.getActive();
    }
    account = openAccount(currentProfileDir(), { onSave: bs => { if (store) store.setMeta('taiKhoanBanSao', JSON.stringify(bs)); } });
  } catch (error) {
    dialog.showErrorBox(APP_NAME, error.message);
    app.quit();
    return;
  }
  // Bản portable bị di chuyển CẢ thư mục (A → B): registry còn trỏ A\KhoDamKeo_DuLieu đã mất. Chỉ gắn lại sang thư mục cạnh exe
  // khi kho ở đó đúng databaseId của hồ sơ; thư mục cũ còn (bản chép), cài thường, thư mục tự chọn hay kho khác → giữ nguyên, hỏi như cũ.
  let portableGanLai = null;
  try {
    const sPortable = PATHS.readSettings(app.getPath('userData'));
    const kq = await PortableMove.ganLaiThuMucPortable({ registry, hoSo: activeCompany, portableDir: process.env.PORTABLE_EXECUTABLE_DIR,
      thuMucTuChon: !!(sPortable.duLieuDir && String(sPortable.duLieuDir).trim()) });
    if (kq.hoSo) { activeCompany = kq.hoSo; portableGanLai = kq; }
  } catch (e) { ghiLoi(e); }
  const targetDir = dataDir();
  // Hồ sơ đã từng mở được dữ liệu (registry có daCoDuLieuLuc) mà thư mục dữ liệu không còn (bị đổi tên / di chuyển / ổ ngoài chưa cắm):
  // không tạo lại thư mục và kho trống. Trước đây acquireDataLock tạo lại thư mục, preflight coi là "cài mới" và phần mềm mở kho
  // trống mang đúng databaseId cũ → người dùng nhập tiếp, sinh hai bản dữ liệu song song.
  // (databaseId được cấp ngay lúc đăng ký hồ sơ nên KHÔNG dùng làm dấu hiệu "đã có dữ liệu".)
  const hoSoDaCoDuLieu = !!activeCompany.daCoDuLieuLuc;
  while (hoSoDaCoDuLieu && !fs.existsSync(targetDir)) {
    const chon = dialog.showMessageBoxSync({
      type: 'warning', title: APP_NAME, message: 'Không tìm thấy thư mục dữ liệu',
      detail: `${targetDir}\n\nNếu là ổ đĩa rời / ổ mạng, hãy cắm lại hoặc kết nối lại rồi chọn "Thử lại". Nếu thư mục đã bị đổi tên / di chuyển, hãy đưa về đúng chỗ. Phần mềm không tự tạo kho trống để tránh tách thành hai bản dữ liệu.`,
      buttons: ['Thử lại', 'Thoát'], defaultId: 0, cancelId: 1, noLink: true,
    });
    if (chon !== 0) { app.quit(); return; }
  }
  try {
    dataLock = acquireDataLock(targetDir, { companyId: activeCompany.companyId, databaseId: activeCompany.databaseId });
  } catch (lockErr) {
    // Khóa của máy khác: chỉ mở tiếp khi người dùng xác nhận máy kia đã tắt phần mềm (VD máy đó bị mất điện, khóa còn sót).
    let taken = false;
    if (lockErr.code === 'DATA_DIR_LOCKED_OTHER_HOST' && lockErr.holder) {
      const choice = dialog.showMessageBoxSync({
        type: 'warning', title: APP_NAME, message: lockErr.message,
        detail: `Chỉ chọn "Máy kia đã tắt – mở tiếp" khi chắc chắn phần mềm trên máy "${lockErr.holder.host}" đã đóng (máy bị tắt đột ngột nên khóa còn sót). Nếu máy kia vẫn đang mở, dữ liệu nhập trên một trong hai máy sẽ bị mất.`,
        buttons: ['Thoát', 'Máy kia đã tắt – mở tiếp'], defaultId: 0, cancelId: 0, noLink: true,
      });
      if (choice === 1) {
        try { dataLock = acquireDataLock(targetDir, { companyId: activeCompany.companyId, databaseId: activeCompany.databaseId, takeoverHost: lockErr.holder.host }); taken = true; } catch (e2) { lockErr = e2; }
      }
      if (!taken && choice !== 1) { app.quit(); return; }
    }
    if (!taken) {
      dialog.showErrorBox(APP_NAME, lockErr.message);
      app.quit();
      return;
    }
  }
  const pre = await preflightDatabase({
    dataDir: targetDir,
    expectedDatabaseId: activeCompany.databaseId,
    expectedMst: activeCompany.mst || null,
    isNewSetup: !hoSoDaCoDuLieu,
  });
  // Thư mục còn nhưng mất tệp kho.sqlite: có bản sao lưu thì openWithRecovery hỏi khôi phục như cũ; KHÔNG có bản sao lưu thì
  // chỉ tạo kho trống khi người dùng xác nhận, và kho mới nhận databaseId MỚI (không đóng dấu mã của kho đã mất).
  let khoMoiThayKhoMat = false;
  if (!pre.ok && pre.code === 'MISSING_DB_FILE') {
    let coSaoLuu = false;
    try { coSaoLuu = fs.readdirSync(path.join(targetDir, 'backups')).some(n => n.endsWith('.sqlite')); } catch (_) { /* không có thư mục sao lưu */ }
    if (!coSaoLuu) {
      const choice = dialog.showMessageBoxSync({
        type: 'warning', title: APP_NAME, message: pre.message,
        detail: `Thư mục ${targetDir} không có tệp dữ liệu và không có bản sao lưu. Nếu dữ liệu đã được chuyển sang thư mục khác, hãy thoát và chọn lại thư mục (hoặc khôi phục từ tệp sao lưu). Chỉ tạo kho trống khi chắc chắn muốn bắt đầu lại từ đầu.`,
        buttons: ['Thoát', 'Tạo kho trống mới'], defaultId: 0, cancelId: 0, noLink: true,
      });
      if (choice !== 1) { try { dataLock && dataLock.release(); } catch (_) {} app.quit(); return; }
      khoMoiThayKhoMat = true;
    }
  }
  if (!pre.ok && pre.code === 'DATABASE_ID_MISMATCH') {
    const choice = dialog.showMessageBoxSync({
      type: 'warning',
      title: APP_NAME,
      message: 'Dữ liệu kho có mã định danh (databaseId) khác hồ sơ đã đăng ký.',
      detail: `${pre.message}\n\nXác nhận của quản trị viên trước khi thay thế/gắn lại hồ sơ này?`,
      buttons: ['Xác nhận gắn lại và tiếp tục', 'Thoát'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (choice !== 0) {
      try { dataLock && dataLock.release(); } catch (_) {}
      app.quit();
      return;
    }
  }
  if (!pre.ok && ['MST_MISMATCH', 'UNSUPPORTED_SCHEMA', 'MISSING_DATA_DIR'].includes(pre.code)) {
    dialog.showErrorBox(APP_NAME, pre.message);
    try { dataLock && dataLock.release(); } catch (_) {}
    app.quit();
    return;
  }
  const settings = PATHS.readSettings(app.getPath('userData'));
  const r = await openWithRecovery({
    Store, version: app.getVersion(), dir: targetDir, defaultDir: defaultDir(), custom: !!(settings.duLieuDir && String(settings.duLieuDir).trim()),
    ui: { choose: async o => dialog.showMessageBoxSync({ type: 'warning', title: o.title || APP_NAME, message: o.message, detail: o.detail, buttons: o.buttons, defaultId: 0, cancelId: o.buttons.length - 1, noLink: true }) },
    openFolder: d => shell.openPath(d),
  });
  if (!r) { try { dataLock && dataLock.release(); } catch (_) {} app.quit(); return; }
  store = r.store; tamThoiDir = !!r.tamThoi;
  // openWithRecovery có thể chuyển sang thư mục khác (thư mục mặc định / tạm). Khóa phải nằm trên thư mục THỰC SỰ đang mở,
  // nếu không thư mục đó không được bảo vệ khỏi tiến trình / máy thứ hai.
  if (store.dir && path.resolve(store.dir) !== path.resolve(targetDir)) {
    try {
      const lock2 = acquireDataLock(store.dir, { companyId: activeCompany.companyId, databaseId: activeCompany.databaseId });
      try { dataLock && dataLock.release(); } catch (_) {}
      dataLock = lock2;
    } catch (lockErr2) {
      dialog.showErrorBox(APP_NAME, lockErr2.message);
      try { store.close && store.close(); } catch (_) {}
      try { dataLock && dataLock.release(); } catch (_) {}
      app.quit();
      return;
    }
  }
  const dbId = store.ensureDatabaseId(khoMoiThayKhoMat ? null : activeCompany.databaseId);
  if (!activeCompany.daCoDuLieuLuc || khoMoiThayKhoMat) {
    try { activeCompany = registry.updateCompany(activeCompany.companyId, { daCoDuLieuLuc: new Date().toISOString() }); } catch (e) { ghiLoi(e); }
  }
  if (activeCompany.databaseId !== dbId) {
    activeCompany = registry.updateCompany(activeCompany.companyId, { databaseId: dbId });
  }
  if (portableGanLai) {
    try { store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: 'DATA_DIR_RELOCATED_PORTABLE', id: null, detail: `Bản portable đã được di chuyển: thư mục dữ liệu ${portableGanLai.tu} → ${portableGanLai.den} (cùng databaseId).` }); } catch (e) { ghiLoi(e); }
  }
  ganTaiKhoanVoiKho();
  // sao lưu lỗi (đĩa đầy, thư mục bị khóa…) phải báo cho người dùng, không im lặng
  store.onBackupError = onBackupError;
  // Cấp phép HAK: dữ liệu đã mở xong (kể cả bản sao lưu an toàn khi nâng cấp) nhưng cửa sổ chính CHƯA tạo, nên chưa có gì truy cập được
  // dữ liệu. Giấy phép không hợp lệ thì mở màn kích hoạt; đóng màn đó = thoát app. Chỉ khi hợp lệ mới vào màn hình chính.
  await chuyenGiayPhepCu();
  const passed = await License.gate({ app, BrowserWindow, ipcMain, dialog, shell, dir: licenseDir(), dataCompany: () => store.getCompanyBinding(), renewFlag: renewFlagFile(), onCompanyMismatch: installMode() === 'new' ? separateForNewCompany : undefined,
    highWater: readClock, clockState: assessMainClock, onActivated: () => writeClock(Math.floor(Date.now() / 1000)) }); // kích hoạt / cấp lại giấy phép mới: HAK đã xác nhận → đặt lại mốc giờ
  if (!passed) { app.quit(); return; }
  licenseInfo = passed.skipped ? null : { company: passed.company, expiresAt: passed.expiresAt, activatedAt: passed.activatedAt || Math.floor(Date.now() / 1000) };
  // Gắn dữ liệu với công ty của giấy phép (mã số thuế) và đồng bộ thông tin công ty. Không cho vào app nếu người dùng từ chối gắn.
  if (!passed.skipped && !bindLicensedCompany(passed.company)) { app.quit(); return; }
  if (!passed.skipped && passed.company && activeCompany) {
    try { activeCompany = registry.updateCompany(activeCompany.companyId, { mst: passed.company.MST, tenCty: passed.company.TenCty }); } catch (_) {}
  }
  if (!passed.skipped) {
    markInstallModeUsed();
    // Cảnh báo sớm trước khi hết hạn (tối đa một lần mỗi ngày) và nhắc khi đồng hồ máy bị lùi; cập nhật mốc giờ lớn nhất
    const CC2 = require('./license/company-check'), real = Math.floor(Date.now() / 1000), eff = passed.effectiveNow || real;
    let warnedOn = ''; try { warnedOn = fs.readFileSync(expiryWarnedFile(), 'utf8').trim(); } catch (e) { /* chưa cảnh báo */ }
    const en = CC2.expiryNotice({ expiresAt: passed.expiresAt, now: eff, warnedOn });
    if (en) { licenseNotices.push(en.notice); try { fs.writeFileSync(expiryWarnedFile(), en.today); } catch (e) { ghiLoi(e); } }
    if (passed.clockBehind) licenseNotices.push(CC2.clockNotice(passed.clockBehind));
    writeClock(Math.max(real, eff));
  }
  createWindow();
  booting = false;
});
app.on('window-all-closed', () => { if (!booting) app.quit(); });
