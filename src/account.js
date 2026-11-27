'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');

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
  let retryAt = 0;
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
    retryAt = 0;
    return status();
  }

  function verify(username, password) {
    if (Date.now() < retryAt) throw new Error('Vui lòng đợi một chút rồi thử lại.');
    if (validPassword(password) && typeof username === 'string' && username.trim() === config.username &&
      timingSafeEqual(scryptSync(password, config.salt, 64), Buffer.from(config.hash, 'hex'))) return;
    retryAt = Date.now() + 1000;
    throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
  }

  return {
    canAccess,
    status,
    lock() { authenticated = false; },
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
