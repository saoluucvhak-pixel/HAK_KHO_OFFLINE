'use strict';
// Bằng chứng RC-42, RC-43, RC-45, RC-46: ủy quyền IPC thật trong src/main.js, chặn renderer tự khai admin, xóa lockout đích sau commit và thu hồi phiên cũ khi reset.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { pathToFileURL } = require('node:url');
const { crit } = require('../helpers/crit');
const { openAccount } = require('../../src/account');
const L = require('../../src/license');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-rem-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const CTY = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476' };

function loadMainWithMockElectron(userDataDir) {
  const handlers = new Map();
  const mainFrame = { url: pathToFileURL(path.join(ROOT, 'src', 'renderer', 'index.html')).href };
  const fakeWebContents = {
    mainFrame,
    send() {},
    on() {},
    setWindowOpenHandler() {},
    isDestroyed: () => false,
  };
  let winInstance = null;
  class FakeBrowserWindow {
    constructor() {
      winInstance = this;
      this.webContents = fakeWebContents;
    }
    loadFile() { return Promise.resolve(); }
    on() {}
    once() {}
    isMinimized() { return false; }
    restore() {}
    focus() {}
    destroy() {}
    close() {}
  }
  const appListeners = new Map();
  const fakeElectron = {
    app: {
      isPackaged: false,
      getPath: name => (name === 'userData' ? userDataDir : userDataDir),
      getVersion: () => '3.8.0',
      requestSingleInstanceLock: () => true,
      on: (ev, fn) => {
        if (!appListeners.has(ev)) appListeners.set(ev, []);
        appListeners.get(ev).push(fn);
      },
      whenReady: () => Promise.resolve(),
      quit() {},
      exit() {},
      relaunch() {},
    },
    BrowserWindow: FakeBrowserWindow,
    ipcMain: {
      handle: (ch, fn) => handlers.set(ch, fn),
      once() {},
      removeHandler() {},
    },
    dialog: {
      showErrorBox() {},
      showMessageBoxSync: () => 0,
      showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
      showSaveDialog: async () => ({ canceled: true }),
    },
    Menu: { buildFromTemplate: () => ({}), setApplicationMenu() {} },
    shell: { openPath: async () => '', showItemInFolder() {} },
  };

  const mainPath = require.resolve('../../src/main.js');
  const origLoad = Module._load;
  delete require.cache[mainPath];
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return fakeElectron;
    return origLoad.call(this, request, parent, isMain);
  };
  try {
    require(mainPath);
  } finally {
    Module._load = origLoad;
  }

  const ready = async () => {
    for (let i = 0; i < 40 && !winInstance; i++) {
      await new Promise(r => setTimeout(r, 25));
    }
    assert.ok(winInstance, 'main.js khởi tạo cửa sổ và đăng ký IPC');
  };
  const trustedEvent = () => ({ sender: fakeWebContents, senderFrame: mainFrame });
  return { handlers, ready, trustedEvent, mainFrame, fakeWebContents, cleanup: () => delete require.cache[mainPath] };
}

crit(['RC-42', 'RC-43'], 'Gọi IPC trực tiếp và renderer tự khai admin: checkSender chặn nguồn lạ, chkAdmin/chkWrite từ chối VIEW/ENTRY tự khai isAdmin', async () => {
  const dir = mk();
  const harness = loadMainWithMockElectron(dir);
  try {
    await harness.ready();
    const { handlers, trustedEvent, mainFrame, fakeWebContents } = harness;
    const trusted = trustedEvent();

    // 1. Nguồn gửi không tin cậy (frame khác, URL khác, hoặc webContents khác) bị chặn trên mọi kênh
    const foreignOrigin = { sender: fakeWebContents, senderFrame: { url: 'https://evil.example/index.html' } };
    const subFrame = { sender: fakeWebContents, senderFrame: { url: mainFrame.url } }; // !== mainFrame
    const foreignSender = { sender: {}, senderFrame: mainFrame };
    for (const badEvt of [foreignOrigin, subFrame, foreignSender]) {
      assert.throws(() => handlers.get('account:status')(badEvt), /Yêu cầu không hợp lệ/);
      assert.throws(() => handlers.get('auth:listUsers')(badEvt), /Yêu cầu không hợp lệ/);
      assert.throws(() => handlers.get('account:reset-password')(badEvt, 'Hack#1'), /Yêu cầu không hợp lệ/);
    }

    // 2. Bật chế độ tài khoản (admin) + thêm tài khoản VIEW và ENTRY
    const enabled = handlers.get('account:enable')(trusted, 'admin', 'Admin#1');
    assert.equal(enabled.canAccess, true);
    handlers.get('auth:addUser')(trusted, 'viewer', 'View#1', 'VIEW');
    handlers.get('auth:addUser')(trusted, 'clerk', 'Clerk#1', 'ENTRY');

    // 3. Đăng nhập lại bằng tài khoản VIEW; renderer gửi kèm claim giả { isAdmin: true, role: 'ADMIN' } -> vẫn bị từ chối
    // Tạo hồ sơ mới chưa đăng nhập để kiểm tra gọi trực tiếp khi chưa auth và khi là VIEW/ENTRY
    const loginView = handlers.get('account:login')(trusted, 'viewer', 'View#1');
    assert.equal(loginView.username, 'viewer');
    assert.throws(() => handlers.get('auth:listUsers')(trusted, { isAdmin: true, role: 'ADMIN' }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('auth:addUser')(trusted, 'rogue', 'Rogue#1', 'ADMIN', { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('auth:setRole')(trusted, 'viewer', 'ADMIN', { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('auth:removeUser')(trusted, 'admin', { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('license:renew')(trusted, { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('dir:reset')(trusted, { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('state:save')(trusted, { phieu: [] }), /chỉ xem \(VIEW\)/);
    // Khi đang đăng nhập, gọi thẳng account:reset-password hoặc account:reset-request đều bị resetGate chặn
    assert.throws(() => handlers.get('account:reset-password')(trusted, 'Moi#1'), /màn đăng nhập/);
    await assert.rejects(() => handlers.get('account:reset-request')(trusted, true), /màn đăng nhập/);

    // 4. Tài khoản ENTRY cũng bị từ chối mọi kênh ADMIN dù tự khai admin
    handlers.get('account:login')(trusted, 'clerk', 'Clerk#1');
    assert.throws(() => handlers.get('auth:addUser')(trusted, 'rogue', 'Rogue#1', 'ADMIN', { isAdmin: true }), /Quản trị \(ADMIN\)/);
    assert.throws(() => handlers.get('auth:setDisabled')(trusted, 'admin', true, { isAdmin: true }), /Quản trị \(ADMIN\)/);
  } finally {
    harness.cleanup();
    rm(dir);
  }
});

crit('RC-45', 'Reset khi lockout (đa tài khoản): trước commit không xóa lockout; sau commit CHỈ xóa lockout của tài khoản đích, lockout của tài khoản khác giữ nguyên', () => {
  const dir = mk();
  try {
    const acc = openAccount(dir);
    acc.enable('admin', 'Admin#1');
    acc.addUser('entry', 'Entry#1', 'ENTRY');
    acc.lock();

    // Cả admin và entry đều nhập sai 4 lần -> cả hai đều bị khóa tạm (lockout)
    for (let i = 0; i < 4; i++) assert.throws(() => acc.login('admin', 'sai'), /không đúng|đợi/);
    for (let i = 0; i < 4; i++) assert.throws(() => acc.login('entry', 'sai'), /không đúng|đợi/);
    assert.throws(() => acc.login('admin', 'Admin#1'), /đợi/, 'admin đang bị lockout');
    assert.throws(() => acc.login('entry', 'Entry#1'), /đợi/, 'entry đang bị lockout');

    // Cấp quyền reset cho admin, nhưng chưa commit (mật khẩu rỗng thất bại) -> lockout của admin vẫn còn
    acc.allowReset(Date.now(), 'admin');
    assert.throws(() => acc.resetPassword(''), /mật khẩu/i);
    assert.throws(() => acc.login('admin', 'Admin#1'), /đợi/, 'chưa commit nên lockout đích chưa bị xóa');

    // Commit reset thành công cho admin -> chỉ lockout của admin bị xóa, lockout của entry vẫn còn!
    acc.resetPassword('AdminMoi#1');
    acc.lock();
    assert.equal(acc.login('admin', 'AdminMoi#1').canAccess, true, 'tài khoản đích mở khóa ngay sau commit');
    assert.throws(() => acc.login('entry', 'Entry#1'), /đợi/, 'lockout của tài khoản khác vẫn được giữ nguyên');
    assert.throws(() => openAccount(dir).login('entry', 'Entry#1'), /đợi/, 'lockout của tài khoản khác bền trên đĩa');
  } finally {
    rm(dir);
  }
});

crit('RC-46', 'Reset thành công thu hồi phiên cũ của tài khoản đích (cấp sessionId mới, mật khẩu cũ không mở được phiên mới), giữ nguyên tài khoản khác', async () => {
  const dir = mk();
  try {
    const keyFile = path.join(dir, 'qa.jwk');
    fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
    const svc = L.createService({
      dir: path.join(dir, 'license'),
      appRoot: ROOT,
      packaged: false,
      exeDir: dir,
      env: { HAK_LICENSE_QA_KEY: keyFile },
      reader: async () => READER,
      dataCompany: () => ({ mst: CTY.MST, ten: CTY.TenCty }),
    });
    const act = await svc.pending(true);
    const ar = issue(issuer, act.wire, { company: CTY });
    await svc.submitResponse(ar.code);
    await svc.submitSetup(Buffer.from(ar.file));

    const acc = openAccount(dir);
    acc.enable('admin', 'Admin#1');
    acc.addUser('entry', 'Entry#1', 'ENTRY');
    const oldSessionId = acc.accessDetails().sessionId;
    assert.ok(oldSessionId, 'có sessionId trước khi reset');
    acc.lock();
    assert.equal(acc.accessDetails().sessionId, null);

    // Thực hiện recovery V4 hợp lệ
    const q = await svc.resetPending(true);
    const rr = issue(issuer, q.wire, { company: CTY });
    await svc.resetSubmitResponse(rr.code);
    await svc.resetSubmitSetup(Buffer.from(rr.file));
    acc.allowReset(Date.now(), 'admin');
    acc.resetPassword('AdminMoi#2');

    const newSessionId = acc.accessDetails().sessionId;
    assert.ok(newSessionId && newSessionId !== oldSessionId, 'phiên cũ đã bị thu hồi và thay bằng sessionId mới');
    assert.equal(acc.listUsers().find(u => u.username === 'entry').role, 'ENTRY', 'tài khoản khác giữ nguyên');
    acc.lock();
    const reLogin = acc.login('admin', 'AdminMoi#2');
    assert.equal(reLogin.canAccess, true);
    assert.notEqual(acc.accessDetails().sessionId, oldSessionId);
    acc.lock();
    assert.throws(() => acc.login('admin', 'Admin#1'), /không đúng/, 'mật khẩu cũ không thể tạo phiên');
  } finally {
    rm(dir);
  }
});
