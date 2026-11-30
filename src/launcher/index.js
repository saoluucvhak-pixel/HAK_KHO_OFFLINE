'use strict';
// Màn hình khởi động của app (trước màn hình chính), hai chế độ dùng chung một cửa sổ:
//  - 'pick'   : chọn dữ liệu của công ty nào để mở (hoặc thêm công ty mới / mở thư mục dữ liệu có sẵn).
//  - 'create' : tạo dữ liệu mới theo công ty trong giấy phép đang nhập; người dùng chọn thư mục lưu.
// show() trả về dữ liệu người dùng gửi lên (đã được `validate` chấp nhận) hoặc null nếu đóng cửa sổ / bấm Hủy.
const path = require('path');

function show({ BrowserWindow, ipcMain, dialog, parent, title }, init, { validate, remove, relocate } = {}) {
  const win = new BrowserWindow({
    width: 720, height: 640, minWidth: 520, minHeight: 480, show: false, parent: parent || undefined, modal: !!parent, title: title || 'Kho dăm keo HAK', backgroundColor: '#EEF1EE',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'launcher-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.setMenuBarVisibility(false);
  win.on('page-title-updated', e => e.preventDefault());
  const mine = e => e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
  const guard = fn => async (e, ...a) => { if (!mine(e)) throw new Error('Yêu cầu không hợp lệ'); return fn(...a); };
  return new Promise(resolve => {
    let done = false;
    const channels = ['ln:init', 'ln:browse', 'ln:submit', 'ln:remove', 'ln:relocate'];
    const finish = v => { if (done) return; done = true; for (const c of channels) ipcMain.removeHandler(c); resolve(v); if (!win.isDestroyed()) win.destroy(); };
    ipcMain.handle('ln:init', guard(() => init));
    ipcMain.handle('ln:browse', guard(async o => {
      const r = await dialog.showOpenDialog(win, { title: String((o && o.title) || 'Chọn thư mục'), defaultPath: o && typeof o.defaultPath === 'string' && path.isAbsolute(o.defaultPath) ? o.defaultPath : undefined, properties: ['openDirectory', 'createDirectory'] });
      return r.canceled || !r.filePaths[0] ? null : { path: path.normalize(r.filePaths[0]) };
    }));
    ipcMain.handle('ln:submit', guard(async p => {
      if (!p || typeof p !== 'object') throw new Error('Yêu cầu không hợp lệ');
      if (p.action === 'cancel') { finish(null); return { ok: true }; }
      const v = validate ? await validate(p) : { ok: true };
      if (!v || !v.ok) return { ok: false, error: (v && v.error) || 'Không thực hiện được.' };
      finish(p); return { ok: true };
    }));
    ipcMain.handle('ln:relocate', guard(async (mst, dir) => (relocate ? relocate(mst, dir) : { ok: false, error: 'Không hỗ trợ.' })));
    ipcMain.handle('ln:remove', guard(async mst => (remove ? remove(mst) : [])));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.loadFile(path.join(__dirname, 'launcher.html'));
    win.once('ready-to-show', () => win.show());
    win.on('closed', () => finish(null));
  });
}
module.exports = { show };
