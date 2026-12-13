'use strict';
// Launcher chọn hồ sơ công ty trước xác thực (Master V3.3 mục 06 & 07).
// Chỉ đọc metadata tối thiểu từ CompanyRegistry, tai_khoan.json và license.json — KHÔNG mở kho.sqlite trước khi người dùng chọn và xác thực.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./protocol');
const L = require('./index');
const { openAccount } = require('../account');

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v)); fs.renameSync(tmp, f); };

function companyLicenseDir(c, userDataDir) {
  return c && !c.legacy ? path.join(c.profileDir, 'license') : path.join(userDataDir, 'license');
}

function readAccountMode(profileDir) {
  const cfg = readJson(path.join(profileDir, 'tai_khoan.json'));
  if (!cfg || !cfg.mode) return 'single';
  return cfg.mode === 'account' ? 'account' : 'single';
}

function inspectProfileMetadata(c, { userDataDir, now = Math.floor(Date.now() / 1000) }) {
  const licDir = companyLicenseDir(c, userDataDir);
  const licFile = path.join(licDir, 'license.json');
  const rec = readJson(licFile);
  const clockFilePath = path.join(userDataDir, 'license', 'clock.json');
  let licenseStatus = 'missing';
  let expiresAt = null;
  let tenCty = c.tenCty || 'Chưa đặt tên';
  let mst = c.mst || '';

  if (rec) {
    let clockT = 0, clockSuaTay = false;
    try {
      // cùng quy tắc với assessClock: chữ ký đúng hoặc tệp cũ chưa ký thì dùng; chữ ký sai (sửa tay) thì bỏ qua giá trị
      const clk = require('./clock-sign').docTep(clockFilePath);
      if (clk.status === 'ok' || clk.status === 'legacy_unsigned') clockT = clk.t;
      else if (clk.status === 'tampered') clockSuaTay = true;
    } catch (_) {}
    const effNow = Math.max(now, clockT, Number(rec.activatedAt) || 0);
    try {
      if (rec.setup) {
        const env = JSON.parse(rec.setup);
        const body = JSON.parse(Buffer.from(env.body, 'base64url').toString('utf8'));
        if (Number.isSafeInteger(body.expiresAt)) expiresAt = body.expiresAt;
      }
    } catch (_) {}
    if (!clockT && (clockSuaTay || !fs.existsSync(clockFilePath))) {
      // Nếu thiếu clock.json ở Launcher, ghi nhận nghi ngờ; kiểm tra đầy đủ (kèm dongHoCuoi) diễn ra khi mở hồ sơ
      licenseStatus = expiresAt && effNow >= expiresAt ? 'license_expired' : 'clock_anomaly';
    } else if (expiresAt !== null) {
      if (effNow >= expiresAt) licenseStatus = 'license_expired';
      else if (expiresAt - effNow <= 7 * 86400) licenseStatus = 'expiring_soon';
      else licenseStatus = 'active';
    } else {
      licenseStatus = 'invalid';
    }
  }

  return {
    companyId: c.companyId,
    tenCty,
    mst,
    expiresAt,
    licenseStatus,
    accountMode: readAccountMode(c.profileDir),
    lastUsedAt: c.lastUsedAt || 0,
    legacy: !!c.legacy,
  };
}

function listLauncherProfiles({ registry, userDataDir, search = '', now = Math.floor(Date.now() / 1000) }) {
  const q = String(search || '').trim().toLowerCase();
  const list = registry.list()
    .filter(c => c.status !== 'TOMBSTONE')
    .map(c => inspectProfileMetadata(c, { userDataDir, now }))
    .filter(p => !q || p.tenCty.toLowerCase().includes(q) || p.mst.toLowerCase().includes(q));
  list.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  return list;
}

/** Xác thực quyền quản trị hồ sơ tại Launcher (cho phép ngay cả khi giấy phép đã hết hạn để phục vụ gia hạn). */
function authenticateProfileAdmin(c, { username, password }) {
  const acc = openAccount(c.profileDir);
  const st = acc.status();
  if (st.mode === 'single') {
    return { ok: true, mode: 'single', username: null };
  }
  const res = acc.login(username, password);
  if (!res.canAccess || !acc.isAdmin()) {
    throw new Error('Thao tác gia hạn tại Launcher yêu cầu tài khoản Quản trị (ADMIN) của hồ sơ.');
  }
  return { ok: true, mode: 'account', username: res.username };
}

async function openLauncherWindow({ app, BrowserWindow, ipcMain, dialog, registry, userDataDir, appRoot, exeDir, writeClock }) {
  const win = new BrowserWindow({
    width: 860, height: 680, minWidth: 680, minHeight: 520, show: false,
    title: 'Kho dăm keo HAK – Chọn hồ sơ (Launcher)',
    backgroundColor: '#EEF1EE',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'launcher-preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      ...require('../bao-ve-cua-so').webPrefsBaoVe(app),
    },
  });
  win.setMenuBarVisibility(false);
  win.on('page-title-updated', e => e.preventDefault());

  const mine = e => e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
  const authGrants = new Map(); // companyId -> { token, expiresAt }
  const makeSvc = c => L.createService({
    dir: companyLicenseDir(c, userDataDir),
    appRoot,
    packaged: app.isPackaged,
    exeDir,
    reader: L.qaReader({ packaged: app.isPackaged }),
    dataCompany: () => (c.mst ? { mst: c.mst, ten: c.tenCty } : null),
  });
  const requireGrant = (companyId, token) => {
    const g = authGrants.get(companyId);
    if (!g || g.token !== token || Date.now() > g.expiresAt) {
      throw new Error('Phiên xác thực quản trị tại Launcher đã hết hạn. Vui lòng xác thực lại.');
    }
  };

  return new Promise(resolve => {
    let finished = false;
    const handlers = {
      'launcher:list': (_e, search) => listLauncherProfiles({ registry, userDataDir, search }),
      'launcher:open': (_e, companyId) => {
        const c = registry.getById(companyId);
        if (!c || c.status === 'TOMBSTONE') throw new Error('Không tìm thấy hồ sơ hợp lệ.');
        registry.setActive(companyId);
        finish({ action: 'open', companyId });
        return { ok: true };
      },
      'launcher:renew-auth': (_e, { companyId, username, password }) => {
        const c = registry.getById(companyId);
        if (!c || c.status === 'TOMBSTONE') throw new Error('Không tìm thấy hồ sơ.');
        authenticateProfileAdmin(c, { username, password });
        const token = crypto.randomBytes(16).toString('hex');
        authGrants.set(companyId, { token, expiresAt: Date.now() + 10 * 60 * 1000 });
        return { ok: true, token };
      },
      'launcher:renew-start': async (_e, { companyId, token }) => {
        requireGrant(companyId, token);
        const c = registry.getById(companyId);
        const svc = makeSvc(c);
        const s = await svc.pending(true);
        return { ok: true, request: s.wire, mst: c.mst, tenCty: c.tenCty };
      },
      'launcher:renew-response': async (_e, { companyId, token, code }) => {
        requireGrant(companyId, token);
        const c = registry.getById(companyId);
        const svc = makeSvc(c);
        try { return await svc.submitResponse(code); }
        catch (err) { if (err instanceof P.LicenseError) return { ok: false, error: err.message, code: err.code }; throw err; }
      },
      'launcher:renew-setup': async (_e, { companyId, token }) => {
        requireGrant(companyId, token);
        const c = registry.getById(companyId);
        const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup gia hạn', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK', extensions: ['haksetup'] }] });
        if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
        const stat = fs.statSync(r.filePaths[0]);
        if (stat.size > 65536) return { ok: false, error: 'File .haksetup không hợp lệ.' };
        const svc = makeSvc(c);
        try {
          const out = await svc.submitSetup(fs.readFileSync(r.filePaths[0]));
          if (writeClock) writeClock(Math.floor(Date.now() / 1000));
          if (out.company && out.company.TenCty) {
            try { registry.updateCompany(c.companyId, { tenCty: out.company.TenCty, mst: out.company.MST }); } catch (_) {}
          }
          authGrants.delete(companyId);
          return { ok: true, expiresAt: out.expiresAt, company: out.company };
        } catch (err) {
          if (err instanceof P.LicenseError) return { ok: false, error: err.message, code: err.code };
          throw err;
        }
      },
      'launcher:renew-cancel': (_e, { companyId }) => {
        authGrants.delete(companyId);
        return { ok: true };
      },
      'launcher:quit': () => { finish({ action: 'quit' }); return true; },
    };
    const finish = result => {
      if (finished) return;
      finished = true;
      for (const ch of Object.keys(handlers)) ipcMain.removeHandler(ch);
      try { if (!win.isDestroyed()) win.destroy(); } catch (_) {}
      resolve(result);
    };
    for (const [ch, fn] of Object.entries(handlers)) {
      ipcMain.handle(ch, async (e, ...a) => {
        if (!mine(e)) throw new Error('Yêu cầu không hợp lệ');
        return fn(e, ...a);
      });
    }
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.on('closed', () => finish({ action: 'quit' }));
    win.loadFile(path.join(__dirname, 'launcher.html'));
    win.once('ready-to-show', () => win.show());
  });
}

module.exports = {
  inspectProfileMetadata,
  listLauncherProfiles,
  authenticateProfileAdmin,
  openLauncherWindow,
  companyLicenseDir,
};
