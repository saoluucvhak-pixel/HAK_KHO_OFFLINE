'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID, scryptSync, timingSafeEqual } = require('node:crypto');

const RESET_WINDOW_MS = 10 * 60 * 1000;
const ROLES = new Set(['ADMIN', 'ENTRY', 'VIEW']);
const validName = name => typeof name === 'string' && name.length > 0 && name.length <= 64 && !/[\x00-\x1f\x7f]/.test(name) && name.toLowerCase() !== 'none';
const validPassword = password => typeof password === 'string' && password.length > 0 && password.length <= 256;

function validUserEntry(u) {
  return u && typeof u === 'object' && validName(u.username) &&
    typeof u.salt === 'string' && /^[\da-f]{32}$/.test(u.salt) &&
    typeof u.hash === 'string' && /^[\da-f]{128}$/.test(u.hash) &&
    ROLES.has(u.role || 'ADMIN');
}

function cauHinhTaiKhoanHopLe(raw) {
  if (!raw || raw.mode !== 'account') return false;
  if (Array.isArray(raw.users) && raw.users.length > 0 && raw.users.every(validUserEntry)) return true;
  // định dạng cũ (tài khoản đơn = ADMIN)
  return validName(raw.username) && typeof raw.salt === 'string' && /^[\da-f]{32}$/.test(raw.salt) &&
    typeof raw.hash === 'string' && /^[\da-f]{128}$/.test(raw.hash);
}

// Cấu hình này thuộc hồ sơ ứng dụng trên máy, tách khỏi SQLite và bản sao lưu kho.
// opts0.onSave(banSao): gọi sau mỗi lần lưu cấu hình (main.js ghi bản sao vào kho để xóa / sửa tai_khoan.json không mở lại được chế độ thiết lập).
function openAccount(profileDir, opts0 = {}) {
  const file = path.join(profileDir, 'tai_khoan.json');
  let config = { mode: 'setup' };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw?.mode === 'single' || raw?.mode === 'setup') {
      config = raw;
    } else if (raw?.mode === 'account') {
      if (cauHinhTaiKhoanHopLe(raw)) config = raw;
      else throw new Error('Định dạng không hợp lệ.');
    } else {
      throw new Error('Định dạng không hợp lệ.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Không đọc được cấu hình tài khoản.', { cause: error });
  }

  let authenticated = false;
  let currentUsername = null;
  let currentRole = null;
  let sessionId = null;

  // Số lần nhập sai liên tiếp theo từng tài khoản → thời gian chờ tăng dần (1 giây … 15 phút). Lưu vào đĩa để khởi động lại app không đặt lại bộ đếm.
  const failFile = path.join(profileDir, 'dang_nhap_sai.json');
  let globalRetryAt = 0, globalFailures = 0;
  let byUser = {};
  let failRaw = null, penalised = false;
  try { failRaw = fs.readFileSync(failFile, 'utf8'); } catch (e) { /* chưa có: coi như chưa sai lần nào */ }
  const isValidFailEntry = e => e && Number.isInteger(e.failures) && e.failures > 0 && Number.isFinite(e.retryAt);
  if (failRaw !== null) {
    let f = null;
    try { f = JSON.parse(failRaw); } catch (e) { f = null; }
    let valid = false;
    if (f && typeof f === 'object' && !Array.isArray(f)) {
      if (f.users && typeof f.users === 'object' && !Array.isArray(f.users)) {
        const entries = Object.entries(f.users);
        if (entries.length > 0 && entries.every(([k, v]) => typeof k === 'string' && k.length > 0 && isValidFailEntry(v))) {
          for (const [k, v] of entries) byUser[k] = { failures: Math.min(v.failures, 1000), retryAt: v.retryAt };
          valid = true;
        }
      }
      if (isValidFailEntry(f)) {
        globalFailures = Math.min(f.failures, 1000);
        globalRetryAt = f.retryAt;
        valid = true;
      }
    }
    if (!valid) {
      // Tệp bộ đếm có mà hỏng / sai cấu trúc: KHÔNG coi là "chưa sai lần nào" (kẻ tấn công có thể cố ý làm hỏng để xóa thời gian chờ).
      // Fail closed: áp mức chờ cao, bắt đầu tính từ bây giờ; đăng nhập đúng sau thời gian chờ sẽ xóa bộ đếm.
      globalFailures = 10; penalised = true;
      globalRetryAt = Date.now() + Math.min(900000, 1000 * 2 ** (globalFailures - 1));
    }
  }

  const saveFailures = () => {
    try {
      const hasUsers = Object.keys(byUser).length > 0;
      if (globalFailures > 0 || hasUsers) {
        fs.mkdirSync(profileDir, { recursive: true });
        const tmp = failFile + '.tmp';
        const payload = {};
        if (globalFailures > 0) { payload.failures = globalFailures; payload.retryAt = globalRetryAt; }
        if (hasUsers) payload.users = byUser;
        fs.writeFileSync(tmp, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmp, failFile);
      } else {
        fs.rmSync(failFile, { force: true });
      }
    } catch (e) { /* không ghi được: giữ trong bộ nhớ */ }
  };
  if (penalised) saveFailures(); // ghi mức chờ mới đè tệp hỏng để khởi động lại không đặt lại thời gian chờ

  let resetUntil = 0; // quyền đặt lại mật khẩu: chỉ do cổng cấp phép HAK cấp (allowReset), dùng một lần, ngắn hạn
  let resetTargetUser = null;

  function getUsersList() {
    if (config.mode !== 'account') return [];
    if (Array.isArray(config.users) && config.users.length > 0) {
      return config.users.map(u => ({ ...u, role: u.role || 'ADMIN', disabled: !!u.disabled }));
    }
    if (config.username && config.salt && config.hash) {
      return [{ username: config.username, salt: config.salt, hash: config.hash, role: 'ADMIN', disabled: false }];
    }
    return [];
  }

  function findUser(username) {
    const uName = typeof username === 'string' ? username.trim() : '';
    return getUsersList().find(u => u.username === uName) || null;
  }

  function activeAdminCount(list = getUsersList()) {
    return list.filter(u => !u.disabled && (u.role || 'ADMIN') === 'ADMIN').length;
  }

  const canAccess = () => config.mode === 'single' || authenticated;
  const effectiveRole = () => (config.mode === 'single' ? 'ADMIN' : (authenticated ? (currentRole || 'ADMIN') : null));
  const canWrite = () => canAccess() && ['ADMIN', 'ENTRY'].includes(effectiveRole());
  const isAdmin = () => canAccess() && effectiveRole() === 'ADMIN';

  const status = () => ({
    mode: config.mode,
    username: authenticated ? currentUsername : null,
    canAccess: canAccess(),
  });
  const accessDetails = () => ({
    ...status(),
    role: effectiveRole(),
    sessionId: authenticated ? sessionId : null,
    canWrite: canWrite(),
    isAdmin: isAdmin(),
  });

  function save(next, opts = {}) {
    fs.mkdirSync(profileDir, { recursive: true });
    const temporary = file + '.tmp';
    try {
      require('./ghi-an-toan').ghiNguyenTu(file, JSON.stringify(next), { tmp: temporary, mode: 0o600, mkdir: false });
    } catch (error) {
      fs.rmSync(temporary, { force: true });
      throw new Error('Không lưu được cấu hình tài khoản.', { cause: error });
    }
    config = next;
    if (typeof opts0.onSave === 'function') { try { opts0.onSave(banSao()); } catch (e) { /* ghi bản sao vào kho lỗi: không chặn việc đổi tài khoản */ } }
    if (opts.keepSession) {
      // giữ nguyên session đang đăng nhập của admin
    } else if (next.mode === 'account') {
      authenticated = true;
      currentUsername = opts.username || next.username || (next.users && next.users[0] && next.users[0].username) || null;
      const u = findUser(currentUsername);
      currentRole = u ? u.role : 'ADMIN';
      sessionId = randomUUID();
    } else {
      authenticated = false;
      currentUsername = null;
      currentRole = null;
      sessionId = null;
    }
    if (!opts.keepFailures) {
      if (opts.clearUser) {
        delete byUser[opts.clearUser];
        if (Object.keys(byUser).length === 0) { globalRetryAt = 0; globalFailures = 0; }
      } else {
        byUser = {}; globalRetryAt = 0; globalFailures = 0;
      }
      saveFailures();
    }
    return status();
  }

  // Bản sao cấu hình (chỉ salt + hash scrypt, không có mật khẩu) để gắn chế độ tài khoản với dữ liệu kho
  function banSao() { return config.mode === 'account' ? JSON.parse(JSON.stringify(config)) : { mode: config.mode }; }

  function verify(username, password) {
    const uName = typeof username === 'string' ? username.trim() : '';
    const userFail = uName ? byUser[uName] : null;
    const effectiveRetryAt = Math.max(globalRetryAt, userFail ? userFail.retryAt : 0);
    if (Date.now() < effectiveRetryAt) throw new Error('Vui lòng đợi một chút rồi thử lại.');
    const u = findUser(username);
    if (u && !u.disabled && validPassword(password) &&
      timingSafeEqual(scryptSync(password, u.salt, 64), Buffer.from(u.hash, 'hex'))) {
      if (uName) delete byUser[uName];
      globalFailures = 0; globalRetryAt = 0; saveFailures();
      return u;
    }
    if (uName) {
      const nextF = (userFail ? userFail.failures : 0) + 1;
      byUser[uName] = { failures: nextF, retryAt: Date.now() + Math.min(900000, 1000 * 2 ** Math.min(nextF - 1, 10)) };
    } else {
      globalFailures++;
      globalRetryAt = Date.now() + Math.min(900000, 1000 * 2 ** Math.min(globalFailures - 1, 10));
    }
    saveFailures();
    throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
  }

  return {
    canAccess,
    canWrite,
    isAdmin,
    effectiveRole,
    status,
    accessDetails,
    banSao,
    /** Kho đã gắn chế độ tài khoản mà tai_khoan.json trên máy bị xóa / sửa thành chế độ thiết lập / một người: khôi phục từ bản sao
     *  trong kho (KHÔNG đăng nhập sẵn). Trả về true nếu đã khôi phục. */
    khoiPhucTuKho(snap) {
      if (config.mode === 'account' || !cauHinhTaiKhoanHopLe(snap)) return false;
      save(JSON.parse(JSON.stringify(snap)), { keepSession: true, keepFailures: true });
      authenticated = false; currentUsername = null; currentRole = null; sessionId = null;
      return true;
    },
    lock() {
      authenticated = false;
      currentUsername = null;
      currentRole = null;
      sessionId = null;
      resetUntil = 0;
      resetTargetUser = null;
    },
    login(username, password) {
      if (config.mode !== 'account') throw new Error('Ứng dụng chưa bật đăng nhập.');
      const u = verify(username, password);
      authenticated = true;
      currentUsername = u.username;
      currentRole = u.role || 'ADMIN';
      sessionId = randomUUID();
      return status();
    },
    stepUpVerify(password) {
      if (config.mode === 'single') return true;
      if (!authenticated || !currentUsername) throw new Error('Chưa đăng nhập.');
      verify(currentUsername, password);
      return true;
    },
    enable(username, password) {
      if (config.mode === 'account') throw new Error('Ứng dụng đang dùng tài khoản đăng nhập.');
      username = typeof username === 'string' ? username.trim() : '';
      if (!validName(username)) throw new Error('Nhập tên đăng nhập hợp lệ, tối đa 64 ký tự và khác None.');
      if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.');
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(password, salt, 64).toString('hex');
      return save({ mode: 'account', username, salt, hash, users: [{ username, salt, hash, role: 'ADMIN', disabled: false }] }, { username });
    },
    /** Gọi DUY NHẤT sau khi giấy phép HAK đã xác minh yêu cầu khôi phục (chữ ký, đúng máy, còn hạn). Có hiệu lực 10 phút, dùng một lần. */
    allowReset(now = Date.now(), targetUsername = null) {
      if (config.mode !== 'account') throw new Error('Ứng dụng chưa bật đăng nhập bằng tài khoản.');
      const list = getUsersList();
      const target = targetUsername ? list.find(u => u.username === targetUsername && (u.role || 'ADMIN') === 'ADMIN') : list.find(u => (u.role || 'ADMIN') === 'ADMIN');
      if (!target) throw new Error('Không tìm thấy tài khoản quản trị để khôi phục.');
      resetUntil = now + RESET_WINDOW_MS;
      resetTargetUser = target.username;
    },
    canReset(now = Date.now()) { return config.mode === 'account' && now < resetUntil; },
    checkNewPassword(password) { if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.'); },
    resetPassword(password, now = Date.now()) {
      if (config.mode !== 'account' || !(now < resetUntil)) throw new Error('Chưa có xác nhận khôi phục từ giấy phép HAK hoặc đã hết hiệu lực. Hãy làm lại từ bước tạo mã yêu cầu.');
      if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.');
      const list = getUsersList();
      const targetName = resetTargetUser || (list.find(u => (u.role || 'ADMIN') === 'ADMIN') || {}).username || config.username;
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(password, salt, 64).toString('hex');
      const updatedUsers = list.map(u => u.username === targetName ? { ...u, salt, hash, disabled: false } : u);
      const primary = updatedUsers.find(u => (u.role || 'ADMIN') === 'ADMIN') || updatedUsers[0];
      const next = { mode: 'account', username: primary.username, salt: primary.salt, hash: primary.hash, users: updatedUsers };
      resetUntil = 0;
      resetTargetUser = null;
      return save(next, { username: targetName, clearUser: targetName });
    },
    useSingle(username, password) {
      if (config.mode === 'account') {
        if (!authenticated) throw new Error('Hãy đăng nhập trước khi đổi chế độ sử dụng.');
        if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị (ADMIN) mới được đổi chế độ sử dụng.');
        verify(username, password);
      }
      if (config.mode === 'single') return status();
      return save({ mode: 'single' });
    },
    // ---- Quản lý đa tài khoản (RBAC) trong cùng hồ sơ công ty ----
    listUsers() {
      if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị mới được xem danh sách tài khoản.');
      return getUsersList().map(u => ({ username: u.username, role: u.role || 'ADMIN', disabled: !!u.disabled }));
    },
    addUser(username, password, role = 'ENTRY') {
      if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị mới được thêm người dùng.');
      if (config.mode !== 'account') throw new Error('Hãy bật chế độ đăng nhập bằng tài khoản trước.');
      username = typeof username === 'string' ? username.trim() : '';
      if (!validName(username)) throw new Error('Tên đăng nhập không hợp lệ.');
      if (!ROLES.has(role)) throw new Error('Vai trò không hợp lệ (ADMIN, ENTRY, VIEW).');
      if (!validPassword(password) || !password.trim()) throw new Error('Mật khẩu không hợp lệ.');
      const list = getUsersList();
      if (list.some(u => u.username === username)) throw new Error(`Tài khoản "${username}" đã tồn tại.`);
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(password, salt, 64).toString('hex');
      const nextUsers = [...list, { username, salt, hash, role, disabled: false }];
      const primary = nextUsers.find(u => u.role === 'ADMIN') || nextUsers[0];
      return save({ mode: 'account', username: primary.username, salt: primary.salt, hash: primary.hash, users: nextUsers }, { keepSession: true });
    },
    setUserRole(username, role) {
      if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị mới được phân quyền.');
      if (!ROLES.has(role)) throw new Error('Vai trò không hợp lệ.');
      const list = getUsersList();
      const target = list.find(u => u.username === username);
      if (!target) throw new Error('Không tìm thấy tài khoản.');
      if (target.role === 'ADMIN' && role !== 'ADMIN' && activeAdminCount(list) <= 1) {
        const err = new Error('Không thể hạ quyền quản trị viên cuối cùng đang hoạt động.');
        err.code = 'LAST_ADMIN_PROTECTED';
        throw err;
      }
      const nextUsers = list.map(u => u.username === username ? { ...u, role } : u);
      if (currentUsername === username) currentRole = role;
      const primary = nextUsers.find(u => u.role === 'ADMIN') || nextUsers[0];
      return save({ mode: 'account', username: primary.username, salt: primary.salt, hash: primary.hash, users: nextUsers }, { keepSession: true });
    },
    setUserDisabled(username, disabled) {
      if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị mới được khóa/mở tài khoản.');
      const list = getUsersList();
      const target = list.find(u => u.username === username);
      if (!target) throw new Error('Không tìm thấy tài khoản.');
      if (disabled && target.role === 'ADMIN' && !target.disabled && activeAdminCount(list) <= 1) {
        const err = new Error('Không thể khóa quản trị viên cuối cùng đang hoạt động.');
        err.code = 'LAST_ADMIN_PROTECTED';
        throw err;
      }
      const nextUsers = list.map(u => u.username === username ? { ...u, disabled: !!disabled } : u);
      const primary = nextUsers.find(u => u.role === 'ADMIN') || nextUsers[0];
      return save({ mode: 'account', username: primary.username, salt: primary.salt, hash: primary.hash, users: nextUsers }, { keepSession: true });
    },
    removeUser(username) {
      if (!isAdmin()) throw new Error('Chỉ tài khoản quản trị mới được xóa tài khoản.');
      const list = getUsersList();
      const target = list.find(u => u.username === username);
      if (!target) throw new Error('Không tìm thấy tài khoản.');
      if (target.role === 'ADMIN' && !target.disabled && activeAdminCount(list) <= 1) {
        const err = new Error('Không thể xóa quản trị viên cuối cùng đang hoạt động.');
        err.code = 'LAST_ADMIN_PROTECTED';
        throw err;
      }
      const nextUsers = list.filter(u => u.username !== username);
      const primary = nextUsers.find(u => u.role === 'ADMIN') || nextUsers[0];
      return save({ mode: 'account', username: primary.username, salt: primary.salt, hash: primary.hash, users: nextUsers }, { keepSession: true });
    },
  };
}

module.exports = { openAccount, ROLES };
