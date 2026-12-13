'use strict';
// Ghi tệp nguyên tử và bền: ghi tệp tạm → fsync → đổi tên (thử lại khi Windows báo khóa tạm) → fsync thư mục.
// - fsync: không có bước này, mất điện ngay sau khi đổi tên có thể để lại kho.sqlite rỗng / ghi dở (NTFS, ổ USB, ổ mạng).
// - Thử lại EPERM/EBUSY/EACCES: trên Windows phần mềm diệt virus, Windows Search hoặc OneDrive/Google Drive giữ tệp vài chục mili giây
//   làm renameSync thất bại → trước đây báo "Không ghi được file dữ liệu" dù chỉ cần thử lại.
const fs = require('fs');
const path = require('path');

const MA_THU_LAI = new Set(['EPERM', 'EBUSY', 'EACCES']);
const sleepMs = ms => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_) { const t = Date.now() + ms; while (Date.now() < t) { /* chờ */ } } };

function thuLai(fn, opt = {}) {
  const lan = opt.lan || 8, cho = opt.cho || 40;
  for (let k = 1; ; k++) {
    try { return fn(); } catch (e) {
      if (!MA_THU_LAI.has(e && e.code) || k >= lan) throw e;
      sleepMs(cho * k);
    }
  }
}

function fsyncThuMuc(dir) {
  // Windows không cho mở thư mục để fsync; trên Linux/macOS bước này đảm bảo mục đổi tên đã xuống đĩa.
  if (process.platform === 'win32') return;
  let fd = null;
  try { fd = fs.openSync(dir, 'r'); fs.fsyncSync(fd); } catch (_) { /* hệ thống tệp không hỗ trợ */ } finally { if (fd != null) try { fs.closeSync(fd); } catch (_) { /* bỏ qua */ } }
}

function ghiNguyenTu(file, data, opt = {}) {
  const dir = path.dirname(file);
  if (opt.mkdir !== false) fs.mkdirSync(dir, { recursive: true });
  const tmp = opt.tmp || (file + '.tmp');
  try {
    // Ghi theo đường dẫn (không qua fd) để các kiểm thử giả lập lỗi đĩa / crash theo tên tệp tạm vẫn bắt được bước này
    fs.writeFileSync(tmp, data, typeof data === 'string' ? { encoding: opt.encoding || 'utf8', mode: opt.mode } : { mode: opt.mode });
    const fd = fs.openSync(tmp, 'r+');
    try { fs.fsyncSync(fd); } catch (e) { if (e && e.code !== 'EINVAL' && e.code !== 'ENOTSUP') throw e; } finally { fs.closeSync(fd); }
    thuLai(() => fs.renameSync(tmp, file), opt);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch (_) { /* bỏ qua */ }
    throw e;
  }
  fsyncThuMuc(dir);
}

// Đổi tên một tệp đã ghi đủ (VD tệp lưu trữ vừa đối chiếu xong) với thử lại + fsync thư mục.
function doiTenBen(tu, den, opt = {}) {
  thuLai(() => fs.renameSync(tu, den), opt);
  fsyncThuMuc(path.dirname(den));
}

module.exports = { ghiNguyenTu, doiTenBen, thuLai, MA_THU_LAI };
