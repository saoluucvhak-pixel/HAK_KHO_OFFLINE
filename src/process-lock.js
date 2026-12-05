'use strict';
// Khóa liên tiến trình trên thư mục dữ liệu (kho.lock) để chặn hai tiến trình cùng mở/ghi vào một DB.
const fs = require('fs');
const path = require('path');

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

function acquireDataLock(dataDir, meta = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const lockFile = path.join(dataDir, 'kho.lock');
  const payload = {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    appId: meta.appId || 'vn.hak.khodamkeo',
    companyId: meta.companyId || null,
    databaseId: meta.databaseId || null,
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockFile, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, JSON.stringify(payload), 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      let released = false;
      return {
        lockFile,
        payload,
        release() {
          if (released) return;
          released = true;
          try {
            const cur = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
            if (cur && cur.pid === process.pid) fs.unlinkSync(lockFile);
          } catch (e) { /* đã dọn hoặc không thuộc tiến trình này */ }
        },
      };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let existing = null;
      try { existing = JSON.parse(fs.readFileSync(lockFile, 'utf8')); } catch (_) { existing = null; }
      if (existing && existing.pid && existing.pid !== process.pid && isPidAlive(existing.pid)) {
        const err = new Error(`Thư mục dữ liệu đang được tiến trình khác sử dụng (PID ${existing.pid}). Hãy đóng cửa sổ kia trước khi mở lại.`);
        err.code = 'DATA_DIR_LOCKED';
        err.holder = existing;
        throw err;
      }
      // Lock cũ từ tiến trình đã tắt đột ngột (stale lock): thu hồi an toàn
      try { fs.unlinkSync(lockFile); } catch (_) { /* thử lại ở vòng sau */ }
    }
  }
  const err = new Error('Không thể khóa thư mục dữ liệu để đảm bảo an toàn ghi.');
  err.code = 'DATA_DIR_LOCKED';
  throw err;
}

module.exports = { acquireDataLock, isPidAlive };
