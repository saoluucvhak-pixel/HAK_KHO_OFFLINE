'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');

const RESET_WINDOW_MS = 10 * 60 * 1000;
const validName = name => typeof name === 'string' && name.length > 0 && name.length <= 64 && !/[\x00-\x1f\x7f]/.test(name) && name.toLowerCase() !== 'none';
const validPassword = password => typeof password === 'string' && password.length > 0 && password.length <= 256;

// Cấu hình này thuộc hồ sơ ứng dụng trên máy, tách khỏi SQLite và bản sao lưu kho.
function openAccount(profileDir) {
  const file = path.join(profileDir, 'tai_khoan.json');
  let config = { mode: 'setup' };
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (config?.mode !== 'single' && !(config?.mode === 'account' && validName(config.username) &&
      typeof config.salt === 'string' && /^[\da-f]{32}$/.test(config.salt) &&
      typeof config.hash === 'string' && /^[\da-f]{128}$/.test(config.hash))) {
      throw new Error('Định dạng không hợp lệ.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Không đọc được cấu hình tài khoản.', { cause: error });
  }

  let authenticated = false;
  // Số lần nhập sai liên tiếp → thời gian chờ tăng dần (1 giây … 15 phút). Lưu vào đĩa để khởi động lại app không đặt lại bộ đếm.
  const failFile = path.join(profileDir, 'dang_nhap_sai.json');
  let retryAt = 0, failures = 0;
  try { const f = JSON.parse(fs.readFileSync(failFile, 'utf8')); if (Number.isInteger(f.failures) && f.failures > 0 && Number.isFinite(f.retryAt)) { failures = Math.min(f.failures, 1000); retryAt = f.retryAt; } } catch (e) { /* chưa có / không đọc được: coi như chưa sai lần nào */ }
  const saveFailures = () => { try { if (failures > 0) { fs.mkdirSync(profileDir, { recursive: true }); fs.writeFileSync(failFile, JSON.stringify({ failures, retryAt }), { encoding: 'utf8', mode: 0o600 }); } else fs.rmSync(failFile, { force: true }); } catch (e) { /* không ghi được: giữ trong bộ nhớ */ } };
  let resetUntil = 0; // quyền đặt lại mật khẩu: chỉ do cổng cấp phép HAK cấp (allowReset), dùng một lần, ngắn hạn
  const canAccess = () => config.mode === 'single' || authenticated;
  const status = () => ({ mode: config.mode, username: authenticated ? config.username : null, canAccess: canAccess() });

  function save(next) {
    fs.mkdirSync(profileDir, { recursive: true });
    const temporary = file + '.tmp';
    try {
      fs.writeFileSync(temporary, JSON.stringify(next), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(temporary, file);
    } catch (error) {
      fs.rmSync(temporary, { force: true });
      throw new Error('Không lưu được cấu hình tài khoản.', { cause: error });
    }
    config = next;
    authenticated = next.mode === 'account';
    retryAt = 0; failures = 0; saveFailures();
    return status();
  }

  function verify(username, password) {
    if (Date.now() < retryAt) throw new Error('Vui lòng đợi một chút rồi thử lại.');
    if (validPassword(password) && typeof username === 'string' && username.trim() === config.username &&
      timingSafeEqual(scryptSync(password, config.salt, 64), Buffer.from(config.hash, 'hex'))) { failures = 0; retryAt = 0; saveFailures(); return; }
    failures++;
    retryAt = Date.now() + Math.min(900000, 1000 * 2 ** Math.min(failures - 1, 10));
    saveFailures();
    throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
  }

  return {
    canAccess,
    status,
    lock() { authenticated = false; resetUntil = 0; }, // tải lại cửa sổ: hủy luôn quyền khôi phục đang mở
    login(username, password) {
      if (config.mode !== 'account') throw new Error('Ứng dụng chưa bật đăng nhập.');
      verify(username, password);
      authenticated = true;
      return status();
    },
    enable(username, password) {
      if (config.mode === 'account') throw new Error('Ứng dụng đang dùng tài khoản đăng nhập.');
      username = typeof username === 'string' ? username.trim() : '';
      if (!validName(username)) throw new Error('Nhập tên đăng nhập hợp lệ, tối đa 64 ký tự và khác None.');
      if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.');
      const salt = randomBytes(16).toString('hex');
      return save({ mode: 'account', username, salt, hash: scryptSync(password, salt, 64).toString('hex') });
    },
    /** Gọi DUY NHẤT sau khi giấy phép HAK đã xác minh yêu cầu khôi phục (chữ ký, đúng máy, còn hạn). Có hiệu lực 10 phút, dùng một lần. */
    allowReset(now = Date.now()) {
      if (config.mode !== 'account') throw new Error('Ứng dụng chưa bật đăng nhập bằng tài khoản.');
      resetUntil = now + RESET_WINDOW_MS;
    },
    canReset(now = Date.now()) { return config.mode === 'account' && now < resetUntil; },
    /** Kiểm tra mật khẩu mới trước khi ghi nhật ký / đổi (cùng quy tắc với resetPassword). */
    checkNewPassword(password) { if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.'); },
    /** Đặt mật khẩu quản trị mới (giữ nguyên tên đăng nhập) khi đã được cấp quyền khôi phục; xong là đăng nhập luôn. */
    resetPassword(password, now = Date.now()) {
      if (config.mode !== 'account' || !(now < resetUntil)) throw new Error('Chưa có xác nhận khôi phục từ giấy phép HAK hoặc đã hết hiệu lực. Hãy làm lại từ bước tạo mã yêu cầu.');
      if (!validPassword(password) || !password.trim()) throw new Error('Nhập mật khẩu từ 1 đến 256 ký tự.');
      const salt = randomBytes(16).toString('hex');
      const next = { mode: 'account', username: config.username, salt, hash: scryptSync(password, salt, 64).toString('hex') };
      resetUntil = 0;
      return save(next);
    },
    useSingle(username, password) {
      if (config.mode === 'account') {
        if (!authenticated) throw new Error('Hãy đăng nhập trước khi đổi chế độ sử dụng.');
        verify(username, password);
      }
      if (config.mode === 'single') return status();
      return save({ mode: 'single' });
    },
  };
}

module.exports = { openAccount };
