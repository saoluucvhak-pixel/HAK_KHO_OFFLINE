'use strict';
// Khóa liên tiến trình trên thư mục dữ liệu (kho.lock) để chặn hai tiến trình cùng mở/ghi vào một DB.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Tên máy ghi trong khóa: PID chỉ có nghĩa trên CÙNG một máy. Thư mục dữ liệu nằm trên ổ mạng thì máy B không thể kiểm tra PID của
// máy A (process.kill báo "không tồn tại") nên trước đây máy B coi khóa của máy A là khóa cũ, chiếm khóa, rồi hai máy cùng ghi đè kho.sqlite.
const hostName = () => { try { return String(os.hostname() || '').trim().toLowerCase(); } catch (_) { return ''; } };

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

const sleepMs = ms => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_) { const t = Date.now() + ms; while (Date.now() < t) { /* chờ */ } } };

// Đọc nội dung khóa. Tiến trình thắng 'wx' tạo tệp RỖNG trước khi ghi payload: tệp rỗng/ghi dở KHÔNG phải khóa cũ.
// Chờ ngắn cho payload hoàn tất; chỉ coi là hỏng (có thể thu hồi) khi vẫn không đọc được sau thời gian chờ và tệp đã cũ.
function readLockStable(lockFile) {
  for (let i = 0; i < 100; i++) {
    try { const j = JSON.parse(fs.readFileSync(lockFile, 'utf8')); if (j && typeof j === 'object') return { existing: j, torn: false }; } catch (_) { /* rỗng/ghi dở/đã bị xóa */ }
    if (!fs.existsSync(lockFile)) return { existing: null, torn: false };
    sleepMs(20);
  }
  let old = false;
  try { old = Date.now() - fs.statSync(lockFile).mtimeMs > 10000; } catch (_) { /* đã mất */ }
  return { existing: null, torn: !old };
}

function acquireDataLock(dataDir, meta = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const lockFile = path.join(dataDir, 'kho.lock');
  const payload = {
    pid: process.pid,
    host: hostName(),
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
      const rd = readLockStable(lockFile);
      const existing = rd.existing;
      if (rd.torn) {
        const err = new Error('Thư mục dữ liệu đang được tiến trình khác khóa (tệp khóa đang được ghi). Hãy thử lại sau giây lát.');
        err.code = 'DATA_DIR_LOCKED';
        throw err;
      }
      // Khóa do MÁY KHÁC giữ: không bao giờ tự coi là khóa cũ. Chỉ thu hồi khi người dùng xác nhận máy kia đã tắt
      // (meta.takeoverHost = đúng tên máy trong khóa).
      const otherHost = existing && existing.host && hostName() && String(existing.host).toLowerCase() !== hostName();
      if (otherHost && String(meta.takeoverHost || '').toLowerCase() !== String(existing.host).toLowerCase()) {
        const err = new Error(`Thư mục dữ liệu đang được mở trên máy "${existing.host}" (từ ${existing.startedAt || 'không rõ thời điểm'}). Hai máy cùng mở một thư mục dữ liệu sẽ ghi đè mất dữ liệu của nhau.`);
        err.code = 'DATA_DIR_LOCKED_OTHER_HOST';
        err.holder = existing;
        throw err;
      }
      if (!otherHost && existing && existing.pid && existing.pid !== process.pid && isPidAlive(existing.pid)) {
        const err = new Error(`Thư mục dữ liệu đang được tiến trình khác sử dụng (PID ${existing.pid}). Hãy đóng cửa sổ kia trước khi mở lại.`);
        err.code = 'DATA_DIR_LOCKED';
        err.holder = existing;
        throw err;
      }
      // Lock cũ từ tiến trình đã tắt đột ngột (stale lock): thu hồi an toàn
      try {
        const again = JSON.parse(fs.readFileSync(lockFile, 'utf8'));   // chỉ xóa nếu vẫn là đúng khóa cũ đó (tránh xóa khóa vừa được tiến trình khác tạo)
        if (!existing || again.pid === existing.pid) fs.unlinkSync(lockFile);
      } catch (_) { try { if (!existing) fs.unlinkSync(lockFile); } catch (_e) { /* thử lại ở vòng sau */ } }
    }
  }
  const err = new Error('Không thể khóa thư mục dữ liệu để đảm bảo an toàn ghi.');
  err.code = 'DATA_DIR_LOCKED';
  throw err;
}

module.exports = { acquireDataLock, isPidAlive, hostName };
