'use strict';
// Quản trị bản cài (Install Admin) độc lập theo kiến trúc HAK Group Master V3.3:
// Chỉ quản lý thiết lập cấp bản cài (registry, đường dẫn), KHÔNG cấp quyền đọc/ghi dữ liệu nghiệp vụ công ty.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');

function openInstallAdmin(userDataDir) {
  const file = path.join(userDataDir, 'install_admin.json');
  let state = { enabled: false };
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object') state = parsed;
    }
  } catch (e) {
    throw new Error('Không đọc được cấu hình quản trị bản cài.', { cause: e });
  }

  let authenticated = false;

  function save(next) {
    fs.mkdirSync(userDataDir, { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
    state = next;
  }

  return {
    isEnabled: () => !!state.enabled,
    isAuthenticated: () => !state.enabled || authenticated,
    status: () => ({ enabled: !!state.enabled, username: state.username || null, authenticated: !state.enabled || authenticated }),
    setup(username, password) {
      if (typeof username !== 'string' || !username.trim()) throw new Error('Tên quản trị bản cài không hợp lệ.');
      if (typeof password !== 'string' || password.length < 4) throw new Error('Mật khẩu quản trị bản cài tối thiểu 4 ký tự.');
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(password, salt, 64).toString('hex');
      save({ enabled: true, username: username.trim(), salt, hash });
      authenticated = true;
      return this.status();
    },
    login(username, password) {
      if (!state.enabled) return this.status();
      if (typeof username === 'string' && username.trim() === state.username && typeof password === 'string' &&
        timingSafeEqual(scryptSync(password, state.salt, 64), Buffer.from(state.hash, 'hex'))) {
        authenticated = true;
        return this.status();
      }
      throw new Error('Sai thông tin quản trị bản cài.');
    },
    logout() {
      authenticated = false;
    },
    resetPassword(newPassword) {
      if (!state.enabled) throw new Error('Chưa bật quản trị bản cài.');
      if (typeof newPassword !== 'string' || newPassword.length < 4) throw new Error('Mật khẩu mới tối thiểu 4 ký tự.');
      const salt = randomBytes(16).toString('hex');
      const hash = scryptSync(newPassword, salt, 64).toString('hex');
      save({ enabled: true, username: state.username, salt, hash });
      authenticated = false; // thu hồi phiên sau khi đổi mật khẩu
      return this.status();
    },
    // Tuyệt đối không cấp quyền nghiệp vụ công ty từ Install Admin
    canAccessCompanyBusinessData: () => false,
  };
}

module.exports = { openInstallAdmin };
