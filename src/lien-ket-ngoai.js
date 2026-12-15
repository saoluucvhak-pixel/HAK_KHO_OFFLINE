'use strict';
// Liên kết ngoài mở bằng trình duyệt hệ thống (shell.openExternal): chỉ cho https://.
// Ứng dụng không dùng mailto: nên không mở. Mọi giao thức khác (http, file, javascript, smb, ms-*, …) bị từ chối;
// trang trắng about:blank của các cửa sổ in nội bộ cũng bị từ chối nhưng không ghi nhật ký vì không phải liên kết ngoài.

const GIAO_THUC_CHO_PHEP = new Set(['https:']);

function kiemTraLienKetNgoai(url) {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s || s === 'about:blank') return { mo: false, ghiLog: false, lyDo: 'trang trắng' };
  let u;
  try { u = new URL(s); } catch (e) { return { mo: false, ghiLog: true, lyDo: 'địa chỉ không hợp lệ' }; }
  if (!GIAO_THUC_CHO_PHEP.has(u.protocol)) return { mo: false, ghiLog: true, lyDo: 'giao thức ' + u.protocol + ' không được phép' };
  if (!u.hostname) return { mo: false, ghiLog: true, lyDo: 'thiếu tên máy chủ' };
  if (u.username || u.password) return { mo: false, ghiLog: true, lyDo: 'địa chỉ chứa tên đăng nhập / mật khẩu' };
  return { mo: true, ghiLog: false, url: u.href };
}

// Ẩn tham số truy vấn khi ghi nhật ký (có thể chứa số liệu), chỉ giữ giao thức + máy chủ + đường dẫn, tối đa 200 ký tự.
function rutGonDeGhi(url) {
  const s = String(url == null ? '' : url).replace(/[\r\n]/g, ' ');
  return s.replace(/[?#].*$/, '').slice(0, 200);
}

// Dùng trong setWindowOpenHandler: mở https bằng openExternal, từ chối phần còn lại và ghi nhật ký. Luôn trả { action: 'deny' }.
function xuLyMoCuaSo(url, { openExternal, ghiLoi }) {
  const kq = kiemTraLienKetNgoai(url);
  if (kq.mo) {
    try { const p = openExternal(kq.url); if (p && typeof p.catch === 'function') p.catch(e => ghiLoi && ghiLoi(e)); } catch (e) { ghiLoi && ghiLoi(e); }
  } else if (kq.ghiLog && ghiLoi) {
    ghiLoi(`Từ chối mở liên kết ngoài (${kq.lyDo}): ${rutGonDeGhi(url)}`);
  }
  return { action: 'deny' };
}

module.exports = { kiemTraLienKetNgoai, xuLyMoCuaSo, rutGonDeGhi };
