'use strict';
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Store, Archive } = require('./db');
const PATHS = require('./paths');
const { openWithRecovery } = require('./startup');
const { openAccount } = require('./account');
const SL = require('./saoluu');
const License = require('./license');
const CT = require('./cong-ty');
const Launcher = require('./launcher');
const Boot = require('./boot');
app.on('before-quit', () => { try { require('./ocr').shutdown(); } catch (e) { /* chưa dùng OCR */ } });

const APP_NAME = 'Kho dăm keo HAK';
let win = null, store = null, quitting = false, closing = false, tamThoiDir = false;
let readOnly = false; // giấy phép hết hạn, người dùng chọn chỉ xem: mọi thao tác ghi dữ liệu bị chặn ở tiến trình chính
let selEntry = null;
let activeDir = null, activeLicenseDir = null; // thư mục dữ liệu / giấy phép của công ty đang mở
let account;

const gotInstanceLock = app.requestSingleInstanceLock();
if (!gotInstanceLock) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const rendererFile = path.join(__dirname, 'renderer', 'index.html');
const rendererUrl = pathToFileURL(rendererFile).href;
const isRendererUrl = url => url.split('#', 1)[0] === rendererUrl;
const fromMain = e => !!(win && e.sender === win.webContents &&
  e.senderFrame && e.senderFrame === win.webContents.mainFrame && isRendererUrl(e.senderFrame.url));
const checkSender = e => { if (!fromMain(e)) throw new Error('Yêu cầu không hợp lệ'); };
const chkW = e => { chk(e); if (readOnly) throw new Error('Giấy phép đã hết hạn nên dữ liệu chỉ xem được, không sửa được. Nhờ HAK cấp lại giấy phép (Cài đặt → Đơn vị → Cập nhật giấy phép), hoặc đổi sang công ty khác.'); };
const chk = e => {
  checkSender(e);
  if (!account.canAccess()) throw new Error('Hãy hoàn tất thiết lập hoặc đăng nhập trước.');
};

function dataDir() {
  // Công ty đang mở > thư mục người dùng chọn (Cài đặt) > bản portable (cạnh file exe) > mặc định
  if (activeDir) return activeDir;
  return PATHS.resolveDataDir({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR, userDataDir: app.getPath('userData') });
}
const defaultDir = () => PATHS.defaultDataDir({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR, userDataDir: app.getPath('userData') });

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, show: false,
    title: APP_NAME, backgroundColor: '#EEF1EE',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) account.lock();
  });
  win.webContents.on('render-process-gone', () => account.lock());
  win.loadFile(rendererFile);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!isRendererUrl(url)) e.preventDefault(); });
  win.on('close', e => {
    if (quitting) return;
    e.preventDefault();
    if (closing) return;
    closing = true;
    const finish = () => { quitting = true; try { store && !readOnly && store.dailyBackup(); } catch (x) { /* đã ghi nhận trong store.backupError */ } win.destroy(); };
    if (!account.canAccess() || readOnly) { finish(); return; } // chỉ xem: không có gì để lưu, không hỏi "chưa lưu được"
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
/** Quay lại màn chọn công ty: đặt cờ rồi mở lại app (đóng cửa sổ chính qua đường lưu an toàn nên dữ liệu đang sửa được ghi nốt). */
function switchCompany() {
  if (!win || !account || !account.canAccess()) return false;
  const s = PATHS.readSettings(userDir()); s.hoiCongTy = true; PATHS.writeSettings(userDir(), s);
  if (!(process.env.KHO_E2E === '1' && !app.isPackaged)) app.relaunch(); // kiểm thử tự động (chưa đóng gói) tự mở lại để quan sát được
  win.close(); return true;
}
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
      { label: 'Đổi công ty / thêm công ty…', click: () => switchCompany() },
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
ipcMain.handle('company:switch', e => { chk(e); if (!activeCompany) throw new Error('Chỉ dùng được khi bật cấp phép.'); return switchCompany(); });
ipcMain.handle('account:status', e => { checkSender(e); return account.status(); });
ipcMain.handle('account:login', (e, username, password) => { checkSender(e); return account.login(username, password); });
ipcMain.handle('account:enable', (e, username, password) => { checkSender(e); return account.enable(username, password); });
ipcMain.handle('account:single', (e, username, password) => { checkSender(e); return account.useSingle(username, password); });
ipcMain.handle('license:info', e => { chk(e); return { enforced: !!licenseInfo, company: licenseInfo ? licenseInfo.company : null, expiresAt: licenseInfo ? licenseInfo.expiresAt : null, installMode: installMode(), readOnly, companyName: activeCompany ? activeCompany.ten : null, notices: licenseNotices.splice(0) }; });
// Thông tin công ty thay đổi ở HAK = cấp lại mã + file: mở lại màn kích hoạt (giữ giấy phép cũ nếu người dùng đóng màn đó)
ipcMain.handle('license:renew', e => { chk(e); const f = renewFlagFile(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, String(Date.now())); app.relaunch(); app.exit(0); return true; });
// ---- Quên mật khẩu quản trị → khôi phục bằng cấp phép HAK (HAK4 → HAKA4 + .haksetup). Chỉ ở màn đăng nhập (chưa vào được app).
let licSvc = null;
const licenseService = () => licSvc || (licSvc = License.createService({ dir: activeLicenseDir || path.join(app.getPath('userData'), 'license'), idDir: path.join(app.getPath('userData'), 'license'), appRoot: app.getAppPath(), packaged: app.isPackaged, exeDir: path.dirname(process.execPath), reader: License.qaReader({ packaged: app.isPackaged }), dataCompany: () => store.getCompanyBinding() }));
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
ipcMain.handle('state:save', (e, st) => { chkW(e); if (!isObj(st)) throw new Error('Yêu cầu không hợp lệ'); return store.save(st); });
ipcMain.handle('state:delta', (e, dl) => { chkW(e); if (!isObj(dl)) throw new Error('Yêu cầu không hợp lệ'); return store.applyDelta(dl); });
ipcMain.handle('backup:now', e => { chk(e); return store.dailyBackup(true); });
ipcMain.handle('backup:list', e => { chk(e); return store.listBackups(); });
ipcMain.handle('backup:restore', (e, name) => { chkW(e); if (typeof name !== 'string' || !name || name.length > 200) throw new Error('Yêu cầu không hợp lệ'); return store.restoreBackup(name); });
// Bản an toàn trước khi khôi phục từ file JSON / gói: bắt buộc thành công, nếu không thì giao diện dừng lại
ipcMain.handle('backup:safety', (e, tag) => { chkW(e); if (!/^[a-z0-9-]{1,40}$/.test(String(tag))) throw new Error('Yêu cầu không hợp lệ'); const n = store.safetyBackup(tag); if (!n) throw new Error('Không sao lưu được dữ liệu hiện tại trước khi khôi phục: ' + (store.backupError || 'không rõ nguyên nhân')); return n; });
ipcMain.handle('backup:inspect', (e, name) => { chk(e); if (typeof name !== 'string' || !name || name.length > 200) throw new Error('Yêu cầu không hợp lệ'); return store.inspectBackup(name); });
// Gói sao lưu đầy đủ (.zip): trạng thái JSON + ChungThu + LuuTru + manifest.json (SHA-256). Giao diện gửi trạng thái đang dùng (đã lưu xong).
ipcMain.handle('backup:full', async (e, o) => {
  chk(e); if (!isObj(o) || !isObj(o.state)) throw new Error('Yêu cầu không hợp lệ');
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), safeName(o.defaultName || 'Sao_luu_day_du.zip')), filters: [{ name: 'Gói sao lưu đầy đủ', extensions: ['zip'] }] });
  if (r.canceled || !r.filePath) return null;
  const g = SL.taoGoi(store.dir, o.state, app.getVersion());
  const chkBack = SL.moGoi(g.buffer);   // kiểm đọc lại ngay trong bộ nhớ trước khi ghi
  if (!chkBack.ok) throw new Error('Gói vừa tạo không qua kiểm tra: ' + chkBack.problems.slice(0, 3).join('; '));
  fs.writeFileSync(r.filePath, g.buffer);
  if (SL.sha256(fs.readFileSync(r.filePath)) !== SL.sha256(g.buffer)) throw new Error('Ghi tệp gói không khớp khi đọc lại: ' + r.filePath);
  return { path: r.filePath, files: g.files, size: g.buffer.length, tong: g.manifest.tong };
});
const bundles = new Map();   // gói đang chờ xác nhận khôi phục (giữ ở tiến trình chính)
ipcMain.handle('bundle:open', (e, bytes) => {
  chk(e); if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 1024 * 1024 * 1024) throw new Error('Yêu cầu không hợp lệ');
  const g = SL.moGoi(Buffer.from(bytes)), token = 'GB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  bundles.set(token, g); if (bundles.size > 2) bundles.delete(bundles.keys().next().value);
  return { token, ok: g.ok, problems: g.problems, payload: g.payload, tomTat: g.tomTat, manifest: { createdAt: g.manifest.createdAt, appVersion: g.manifest.appVersion, tong: g.manifest.tong }, nChungThu: g.manifest.files.filter(f => f.path.startsWith('ChungThu/')).length, nLuuTru: g.manifest.files.filter(f => f.path.startsWith('LuuTru/')).length };
});
ipcMain.handle('bundle:apply', (e, token, label) => {
  chkW(e);
  const bundle = bundles.get(token);
  if (!bundle) throw new Error('Gói đã hết hạn, hãy chọn lại tệp');
  const result = store.restoreBundle(bundle, typeof label === 'string' ? label.slice(0, 255) : 'ZIP');
  bundles.delete(token);
  result.state._meta.tamThoi = tamThoiDir;
  return result;
});
ipcMain.handle('lt:bundle', e => { chk(e); return SL.luuTruChoJson(store.dir); });
ipcMain.handle('lt:restore', (e, map) => { chkW(e); if (!isObj(map)) throw new Error('Yêu cầu không hợp lệ'); return SL.khoiPhucLuuTruJson(store.dir, map); });
ipcMain.handle('app:info', e => { chk(e); return { version: app.getVersion(), dataDir: store.dir, file: store.file, portable: !!process.env.PORTABLE_EXECUTABLE_DIR, custom: !!(PATHS.readSettings(app.getPath('userData')).duLieuDir), tamThoi: tamThoiDir, backup: { last: store.lastBackup || null, error: store.backupError || null } }; });
ipcMain.handle('app:openDataDir', e => { chk(e); return shell.openPath(store.dir); });
// ---------- lưu trữ theo lô / năm ----------
const ltDir = () => path.join(store.dir, 'LuuTru');
ipcMain.handle('archive:write', (e, o) => { chkW(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return Archive.write(ltDir(), o.name, o.state, false); });
ipcMain.handle('archive:read', (e, name) => { chk(e); return Archive.read(ltDir(), name); });
ipcMain.handle('archive:list', e => { chk(e); return Archive.list(ltDir()); });
ipcMain.handle('archive:merge', (e, o) => { chkW(e); if (!isObj(o) || !Array.isArray(o.names)) throw new Error('Yêu cầu không hợp lệ'); return Archive.merge(ltDir(), o.names, o.target, { keepSource: true }); });
ipcMain.handle('archive:cleanupMerged', (e, o) => { chkW(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return store.finishArchiveMerge(o.target, o.names); });
ipcMain.handle('archive:removeLo', (e, o) => { chkW(e); if (!isObj(o)) throw new Error('Yêu cầu không hợp lệ'); return store.finishArchiveRestore(o.name, o.lo); });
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
  chkW(e);
  if (typeof target !== 'string' || !path.isAbsolute(target)) throw new Error('Thư mục không hợp lệ');
  target = path.normalize(target);
  if (target === path.normalize(dataDir())) return { same: true };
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
  const s = PATHS.readSettings(userDir()); s.duLieuDir = target;
  if (activeCompany) CT.upsert(s, { mst: activeCompany.mst, ten: activeCompany.ten, dir: target }); // đường dẫn của công ty đang mở được ghi nhớ theo công ty
  PATHS.writeSettings(userDir(), s);
  return { path: target, copied };
});
ipcMain.handle('dir:reset', e => {
  chkW(e); const s = PATHS.readSettings(userDir()); delete s.duLieuDir;
  if (activeCompany) {
    if (CT.list(s).some(c => c.mst !== activeCompany.mst && path.normalize(c.dir) === path.normalize(defaultDir()))) throw new Error('Thư mục mặc định đang là nơi lưu dữ liệu của công ty khác. Hãy chọn một thư mục riêng cho công ty này.');
    CT.upsert(s, { mst: activeCompany.mst, ten: activeCompany.ten, dir: defaultDir() });
  }
  PATHS.writeSettings(userDir(), s); return { path: defaultDir() };
});
ipcMain.handle('dir:restart', e => { chk(e); app.relaunch(); app.exit(0); return true; });
// file chứng thư vừa chọn để đọc: giữ đường dẫn trong tiến trình chính (giao diện chỉ nhận mã), để đính kèm sau khi đọc xong
const ctPicked = new Map();
function ctCopyIn(phieuId, src) {
  const dir = path.join(dataDir(), 'ChungThu'); fs.mkdirSync(dir, { recursive: true });
  const name = PATHS.safeName(phieuId.replace(/[^\w-]/g, '_') + '__' + path.basename(src));
  fs.copyFileSync(src, path.join(dir, name));
  return { file: 'ChungThu/' + name, name: path.basename(src) };
}
ipcMain.handle('ct:attach', async (e, o) => {
  chkW(e); const phieuId = isObj(o) ? o.phieuId : null;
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
  // KHO_TEST_PDF: chỉ dùng khi kiểm thử tự động (bỏ qua hộp thoại chọn file)
  const r = (!app.isPackaged && process.env.KHO_TEST_PDF) ? { canceled: false, filePaths: [process.env.KHO_TEST_PDF] } : await dialog.showOpenDialog(win, { title: 'Chọn file chứng thư (PDF) để đọc số liệu', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0];
  if (fs.statSync(src).size > 20 * 1024 * 1024) throw new Error('File lớn hơn 20 MB.');
  const prog = m => { try { win.webContents.send('ct:progress', m); } catch (e) { /* cửa sổ đã đóng */ } };
  prog('Đang đọc file chứng thư…');
  const buf = fs.readFileSync(src), { pdfText } = require('./pdftext');
  let text = '', ocr = false, ocrInfo = null;
  try { text = await pdfText(buf); } catch (err) { throw new Error('Không mở được file PDF: ' + (err && err.message || err)); }
  const E = require('../renderer-src/engine.js'), thieu = t => { const r = E.parseChungThu(t); return [r.mtUot, r.klKho, r.doAm, r.ngayCT, r.soCT, r.muaHang].filter(v => v == null).length; };
  const sparse = text.replace(/\s/g, '').length < 30;
  if (sparse || thieu(text) > 0) {   // PDF ảnh scan, hoặc lớp chữ của PDF thiếu/hỏng số liệu → nhận dạng chữ (OCR) offline, lấy bản đọc được nhiều trường hơn
    try { const o = await require('./ocr').ocrPdf(buf, { onProgress: prog }); if (sparse || thieu(o.text) < thieu(text)) { text = o.text; ocr = true; ocrInfo = { read: o.read, total: o.pages, conf: o.conf }; } }
    catch (err) { if (sparse) throw new Error('Không nhận dạng được chữ trong file scan: ' + (err && err.message || err)); }
  }
  const token = 'CT' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  ctPicked.set(token, src); if (ctPicked.size > 20) ctPicked.delete(ctPicked.keys().next().value);
  return { name: path.basename(src), text, ocr, ocrInfo, token };
});
ipcMain.handle('ct:open', (e, rel) => { chk(e); if (typeof rel !== 'string') return 'Yêu cầu không hợp lệ'; const f = PATHS.chungThuPath(dataDir(), rel); if (!f || !fs.existsSync(f)) return 'Không tìm thấy file chứng thư.'; return shell.openPath(f); });
ipcMain.handle('ct:remove', (e, rel) => { chkW(e); if (typeof rel !== 'string') throw new Error('Yêu cầu không hợp lệ'); const f = PATHS.chungThuPath(dataDir(), rel); if (f && fs.existsSync(f)) fs.unlinkSync(f); return true; });
// Sao lưu / khôi phục kèm file chứng thư (PDF) dạng base64, để chuyển sang máy mới cùng file JSON
ipcMain.handle('ct:bundle', (e, rels) => { chk(e); if (!Array.isArray(rels)) throw new Error('Yêu cầu không hợp lệ'); const out = {}; for (const rel of rels.slice(0, 5000)) { if (typeof rel !== 'string') continue; const f = PATHS.chungThuPath(dataDir(), rel); if (f && fs.existsSync(f) && fs.statSync(f).size <= 20 * 1024 * 1024) out[rel] = fs.readFileSync(f).toString('base64'); } return out; });
ipcMain.handle('ct:restore', (e, map) => { chkW(e); if (!isObj(map)) throw new Error('Yêu cầu không hợp lệ'); let n = 0; for (const [rel, b64] of Object.entries(map).slice(0, 5000)) { const f = PATHS.chungThuPath(dataDir(), rel); if (!f || typeof b64 !== 'string') continue; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); n++; } return n; });
ipcMain.handle('file:reveal', (e, p) => { chk(e); if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) return false; shell.showItemInFolder(p); return true; });
function reportWindow(html) {
  const w = new BrowserWindow({ show: false, width: 1123, height: 794, webPreferences: { sandbox: true, javascript: false } });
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
let accountProfile = null; // thư mục hồ sơ tài khoản đăng nhập của công ty đang mở (mỗi công ty một bộ tài khoản)
let activeCompany = null; // {mst, ten} của công ty đang mở (đã ghi vào danh sách công ty)
/** Mở / tạo dữ liệu ở một thư mục: dùng đường phục hồi khi file hỏng hoặc mất. */
const openStoreAt = (dir, custom) => openWithRecovery({
  Store, version: app.getVersion(), dir, defaultDir: defaultDir(), custom,
  ui: { choose: async o => dialog.showMessageBoxSync({ type: 'warning', title: o.title || APP_NAME, message: o.message, detail: o.detail, buttons: o.buttons, defaultId: 0, cancelId: o.buttons.length - 1, noLink: true }) },
  openFolder: d => shell.openPath(d),
});
/** Giấy phép của công ty khác với dữ liệu đang mở (hoặc chưa mở dữ liệu nào): hiện màn TẠO MỚI theo giấy phép đang nhập, người dùng chọn thư mục lưu.
 *  Dữ liệu cũ KHÔNG bị di chuyển hay xóa. Trả true khi đã tạo xong dữ liệu mới và app đang dùng nó. */
let creatingNew = false;
async function createNewForCompany({ company, data }) {
  if (creatingNew) return false;
  creatingNew = true;
  try {
    const reason = data
      ? `Giấy phép đang nhập cấp cho công ty khác với dữ liệu đang mở (${data.ten || 'không rõ tên'} · MST ${data.mst}). Dữ liệu đó được giữ nguyên.`
      : 'Chưa có dữ liệu cho công ty trong giấy phép này. Hãy chọn nơi lưu dữ liệu.';
    let docs; try { docs = app.getPath('documents'); } catch (e) { docs = app.getPath('userData'); }
    const r = await Launcher.show({ BrowserWindow, ipcMain, dialog, parent: BrowserWindow.getFocusedWindow(), title: APP_NAME + ' – Tạo dữ liệu mới' },
      { mode: 'create', company: { TenCty: company.TenCty, MST: company.MST, DiaChi: company.DiaChi || '' }, reason, suggested: path.join(docs, 'KhoDamKeo_' + CT.normMst(company.MST)) },
      { validate: async p => { if (p.action !== 'create') return { ok: false, error: 'Yêu cầu không hợp lệ.' }; const err = CT.checkNewDir(p.dir); return err ? { ok: false, error: err } : { ok: true }; } });
    if (!r) return false;
    let fresh;
    try { fresh = new Store(path.normalize(r.dir)); await fresh.open(app.getVersion()); }
    catch (e) { ghiLoi(e); dialog.showErrorBox(APP_NAME, 'Không tạo được dữ liệu mới ở thư mục đã chọn: ' + e.message); return false; }
    if (store) { try { store.flush(); } catch (e) { ghiLoi(e); } }
    fresh.onBackupError = onBackupError; store = fresh; activeDir = fresh.dir; tamThoiDir = false;
    try { store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: 'DATA_CREATED_FOR_NEW_COMPANY', id: null, detail: `Tạo dữ liệu mới cho ${company.TenCty} (MST ${company.MST}) tại ${fresh.dir}${data ? `; dữ liệu của ${data.ten || 'công ty cũ'} (MST ${data.mst}) giữ nguyên ở chỗ cũ` : ''}.` }); } catch (e) { ghiLoi(e); }
    return true;
  } finally { creatingNew = false; }
}
const renewFlagFile = () => path.join(app.getPath('userData'), 'license', 'renew.flag');
/** Chế độ do bộ cài ghi: 'new' (cài mới) | 'update' (cập nhật). Bản portable / chạy từ mã nguồn không có file này → null. */
// ---- Mốc giờ lớn nhất đã thấy (chống lùi đồng hồ kéo dài giấy phép): file userData/license/clock.json + meta 'dongHoCuoi' trong dữ liệu.
const clockFile = () => path.join(app.getPath('userData'), 'license', 'clock.json');
function readClock() {
  let t = 0;
  try { const v = Number(JSON.parse(fs.readFileSync(clockFile(), 'utf8')).t); if (Number.isFinite(v)) t = v; } catch (e) { /* chưa có */ }
  try { const v = Number(store && store.getMeta('dongHoCuoi')); if (Number.isFinite(v)) t = Math.max(t, v); } catch (e) { /* chưa có */ }
  return t;
}
function writeClock(t) {
  try { fs.mkdirSync(path.dirname(clockFile()), { recursive: true }); fs.writeFileSync(clockFile(), JSON.stringify({ t })); } catch (e) { ghiLoi(e); }
  try { if (store) store.setMeta('dongHoCuoi', String(t)); } catch (e) { ghiLoi(e); }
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
  const note = CC.noticeFor({ firstBind: r.firstBind, diffs: r.diffs, changedFrom, company });
  if (note) licenseNotices.push(note);
  if (r.changed) {
    try { store.appendAudit({ at: new Date().toLocaleString('vi-VN'), action: changedFrom ? 'COMPANY_CHANGED_BY_LICENSE' : r.firstBind ? 'COMPANY_BOUND_BY_LICENSE' : 'COMPANY_UPDATED_BY_LICENSE', id: null, detail: `${company.TenCty} · MST ${company.MST} (chế độ cài: ${mode || 'không rõ'})${changedFrom ? `; thay thông tin công ty cũ trong dữ liệu: ${changedFrom}` : ''}.` }); } catch (e) { ghiLoi(e); }
  }
  return true;
}

app.whenReady().then(async () => {
  if (!gotInstanceLock) return; // bản chạy thứ hai chỉ thoát, không mở dữ liệu / màn kích hoạt chồng lên bản đang chạy
  const ud = app.getPath('userData'), rootLic = path.join(ud, 'license');
  const enforcedNow = License.enforced({ packaged: app.isPackaged });
  const settings = PATHS.readSettings(ud);
  let licDir = rootLic;
  if (!enforcedNow) {
    // chạy thử từ mã nguồn (không cấp phép): mở thư mục dữ liệu như trước
    const r = await openStoreAt(dataDir(), !!(settings.duLieuDir && String(settings.duLieuDir).trim()));
    if (!r) { app.quit(); return; }
    store = r.store; tamThoiDir = !!r.tamThoi; activeDir = store.dir;
  } else {
    // Bản cũ chỉ có MỘT công ty và giấy phép nằm thẳng trong license/: gom vào danh sách công ty (mỗi công ty một thư mục giấy phép riêng)
    if (!CT.list(settings).length && fs.existsSync(path.join(rootLic, 'license.json'))) {
      try {
        const v = await License.createService({ dir: rootLic, appRoot: app.getAppPath(), packaged: app.isPackaged, exeDir: path.dirname(process.execPath), reader: License.qaReader({ packaged: app.isPackaged }) }).check();
        if (v.company && v.company.MST) { CT.upsert(settings, { mst: v.company.MST, ten: v.company.TenCty, dir: dataDir() }); CT.migrateLegacyLicense(ud, v.company.MST); CT.migrateLegacyAccount(ud, v.company.MST); PATHS.writeSettings(ud, settings); }
      } catch (e) { ghiLoi(e); }
    }
    let sel = null, start = null; // sel: công ty chọn từ danh sách; start: thư mục dữ liệu cần mở (null = chưa mở dữ liệu nào)
    const plan = Boot.planStart({ settings, enforced: true, dataDir: dataDir(), fileExists: fs.existsSync });
    if (plan.kind === 'pick') {
      for (;;) {
        const fresh = () => CT.list(PATHS.readSettings(ud)).map(c => ({ ...c, exists: fs.existsSync(path.join(c.dir, 'kho.sqlite')) })); // đọc lại mỗi lần: người dùng có thể đã đổi đường dẫn / bỏ công ty ngay trong màn chọn
        const view = fresh();
        const pick = await Launcher.show({ BrowserWindow, ipcMain, dialog, title: APP_NAME + ' – Chọn dữ liệu công ty' }, { mode: 'pick', entries: view, last: settings.congTyCuoi || '' }, {
          validate: async p => {
            if (p.action === 'open') {
              const c = fresh().find(x => x.mst === p.mst);
              if (!c) return { ok: false, error: 'Hãy chọn một công ty.' };
              if (!c.exists) return { ok: false, error: `Không thấy dữ liệu ở ${c.dir}. Nếu là ổ đĩa rời, hãy cắm lại rồi chọn lại.` };
              return { ok: true };
            }
            if (p.action === 'existing') return typeof p.dir === 'string' && path.isAbsolute(p.dir) && fs.existsSync(path.join(p.dir, 'kho.sqlite')) ? { ok: true } : { ok: false, error: 'Thư mục này không có file dữ liệu kho.sqlite.' };
            return p.action === 'add' ? { ok: true } : { ok: false, error: 'Yêu cầu không hợp lệ.' };
          },
          relocate: async (mst, dir) => {
            if (typeof dir !== 'string' || !path.isAbsolute(dir) || !fs.existsSync(path.join(dir, 'kho.sqlite'))) return { ok: false, error: 'Thư mục này không có file dữ liệu kho.sqlite.' };
            const s2 = PATHS.readSettings(ud), c = CT.find(s2, mst); if (!c) return { ok: false, error: 'Không thấy công ty trong danh sách.' };
            if (CT.list(s2).some(x => x.mst !== c.mst && path.normalize(x.dir) === path.normalize(dir))) return { ok: false, error: 'Thư mục này đang là dữ liệu của công ty khác trong danh sách.' };
            CT.upsert(s2, { mst: c.mst, ten: c.ten, dir }); s2.congTyCuoi = settings.congTyCuoi || s2.congTyCuoi; PATHS.writeSettings(ud, s2);
            return { ok: true, entries: CT.list(s2).map(x => ({ ...x, exists: fs.existsSync(path.join(x.dir, 'kho.sqlite')) })) };
          },
          remove: async mst => { const s2 = PATHS.readSettings(ud); CT.remove(s2, mst); PATHS.writeSettings(ud, s2); return CT.list(s2).map(c => ({ ...c, exists: fs.existsSync(path.join(c.dir, 'kho.sqlite')) })); },
        });
        if (!pick) { app.quit(); return; }
        if (pick.action === 'open') { sel = fresh().find(x => x.mst === pick.mst); start = sel.dir; }
        else if (pick.action === 'existing') start = path.normalize(pick.dir);
        break; // 'add': chưa mở dữ liệu nào, nhập giấy phép của công ty mới rồi chọn nơi lưu
      }
    } else if (plan.kind === 'single') { sel = plan.entry; start = plan.dir; }
    else if (plan.kind === 'legacy') start = plan.dir; // đã có dữ liệu nhưng chưa có công ty nào trong danh sách (bản cũ chưa kích hoạt)
    if (start) {
      const r = await openStoreAt(start, !!sel);
      if (!r) { app.quit(); return; }
      store = r.store; tamThoiDir = !!r.tamThoi; activeDir = store.dir;
    }
    selEntry = sel;
    licDir = Boot.licenseDirFor({ userDataDir: ud, entry: sel, binding: store ? store.getCompanyBinding() : null, opened: !!store }); // dữ liệu mở bằng "Mở dữ liệu có sẵn" đã gắn công ty: dùng giấy phép riêng của công ty đó
  }
  // sao lưu lỗi (đĩa đầy, thư mục bị khóa…) phải báo cho người dùng, không im lặng
  if (store) store.onBackupError = onBackupError;
  // Cấp phép HAK: dữ liệu đã mở xong (kể cả bản sao lưu an toàn khi nâng cấp) nhưng cửa sổ chính CHƯA tạo, nên chưa có gì truy cập được
  // dữ liệu. Giấy phép không hợp lệ thì mở màn kích hoạt; đóng màn đó = thoát app. Chỉ khi hợp lệ mới vào màn hình chính.
  // Chưa mở dữ liệu nào (thêm công ty mới / cài lần đầu): dataCompany = undefined → khi nhập giấy phép app hiện màn tạo dữ liệu mới và cho chọn thư mục lưu.
  const passed = await License.gate({ app, BrowserWindow, ipcMain, dialog, shell, dataCompany: () => store ? store.getCompanyBinding() : undefined, renewFlag: renewFlagFile(), onCompanyMismatch: createNewForCompany,
    licenseDir: licDir, licenseDirFor: c => CT.licenseDir(ud, c.MST),
    highWater: readClock, onActivated: () => writeClock(Math.floor(Date.now() / 1000)) }); // kích hoạt / cấp lại giấy phép mới: HAK đã xác nhận → đặt lại mốc giờ
  if (passed && passed.readOnly) {
    // Giấy phép hết hạn và người dùng đóng màn kích hoạt: cho XEM dữ liệu (không sửa được) thay vì thoát; muốn sửa phải cấp lại giấy phép
    const c = store ? dialog.showMessageBoxSync({ type: 'warning', buttons: ['Mở dữ liệu để xem (chỉ đọc)', 'Thoát'], defaultId: 1, cancelId: 1, title: APP_NAME, message: 'Giấy phép đã hết hạn', detail: (passed.message || '') + '\n\nBạn có thể mở dữ liệu ở chế độ CHỈ XEM (không nhập, không sửa, không khôi phục được) hoặc thoát và xin HAK cấp lại giấy phép.' }) : 1;
    if (c !== 0) { app.quit(); return; }
    readOnly = true;
    const bnd = store.getCompanyBinding(); if (bnd && bnd.mst) activeCompany = { mst: CT.normMst(bnd.mst), ten: bnd.ten || '' };
    activeLicenseDir = licDir; accountProfile = bnd && bnd.mst ? CT.accountDir(ud, bnd.mst) : null;
    try { account = openAccount(accountProfile || ud); } catch (error) { dialog.showErrorBox(APP_NAME, error.message); app.quit(); return; }
    licenseNotices.push({ title: 'Chế độ chỉ xem', text: 'Giấy phép đã hết hạn nên dữ liệu chỉ xem được, không sửa được. Dùng menu Tệp → "Đổi công ty / thêm công ty…" để mở công ty khác, hoặc nhờ HAK cấp lại giấy phép.' });
    createWindow(); booting = false; return;
  }
  if (!passed) { app.quit(); return; }
  if (!store) { dialog.showErrorBox(APP_NAME, 'Chưa mở được dữ liệu của công ty.'); app.quit(); return; }
  licenseInfo = passed.skipped ? null : { company: passed.company, expiresAt: passed.expiresAt };
  // Gắn dữ liệu với công ty của giấy phép (mã số thuế) và đồng bộ thông tin công ty. Không cho vào app nếu người dùng từ chối gắn.
  if (!passed.skipped && !bindLicensedCompany(passed.company)) { app.quit(); return; }
  if (!passed.skipped) {
    // Ghi nhớ đường dẫn dữ liệu cùng công ty của giấy phép; lần mở sau chọn công ty là mở đúng thư mục này
    let reg;
    try { reg = Boot.registerCompany({ userDataDir: ud, settings: PATHS.readSettings(ud), company: passed.company, dataDir: store.dir, licenseDirUsed: passed.licenseDir }); PATHS.writeSettings(ud, reg.settings); }
    catch (e) { ghiLoi(e); dialog.showErrorBox(APP_NAME, 'Không ghi nhớ được công ty và đường dẫn dữ liệu: ' + e.message); app.quit(); return; }
    activeLicenseDir = reg.licenseDir; licSvc = null; accountProfile = reg.accountDir;
    const mst = reg.mst;
    activeCompany = { mst, ten: passed.company.TenCty };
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
  // Tài khoản đăng nhập riêng từng công ty: mở sau khi biết công ty (chạy thử không cấp phép dùng hồ sơ chung như trước)
  try { account = openAccount(accountProfile || ud); }
  catch (error) { dialog.showErrorBox(APP_NAME, error.message); app.quit(); return; }
  createWindow();
  booting = false;
});
app.on('window-all-closed', () => { if (!booting) app.quit(); });
