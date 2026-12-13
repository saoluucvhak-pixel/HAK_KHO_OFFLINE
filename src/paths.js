'use strict';
// Xác định thư mục dữ liệu và file cài đặt theo máy (không phụ thuộc Electron để kiểm thử được).
const fs = require('fs');
const path = require('path');

const SETTINGS_FILE = 'cai_dat_may.json';

function readSettings(userDataDir) {
  try {
    const f = path.join(userDataDir, SETTINGS_FILE);
    if (!fs.existsSync(f)) return {};
    const o = JSON.parse(fs.readFileSync(f, 'utf8'));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (e) { return {}; }
}

function writeSettings(userDataDir, obj) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const f = path.join(userDataDir, SETTINGS_FILE);
  require('./ghi-an-toan').ghiNguyenTu(f, JSON.stringify(obj, null, 2), { mkdir: false });
}

// Ưu tiên: thư mục người dùng chọn > bản portable (cạnh file exe) > thư mục mặc định của Electron.
function defaultDataDir({ portableDir, userDataDir }) {
  if (portableDir) return path.join(portableDir, 'KhoDamKeo_DuLieu');
  return path.join(userDataDir, 'DuLieu');
}

function resolveDataDir({ portableDir, userDataDir }) {
  const s = readSettings(userDataDir);
  if (typeof s.duLieuDir === 'string' && s.duLieuDir.trim() && path.isAbsolute(s.duLieuDir.trim())) return path.normalize(s.duLieuDir.trim());
  return defaultDataDir({ portableDir, userDataDir });
}

// Tên file an toàn trong thư mục chứng thư: không cho phép thoát thư mục.
const safeName = n => path.basename(String(n || 'tep')).replace(/[<>:"|?*\x00-\x1f]/g, '_').slice(0, 120);

// Đường dẫn tương đối "ChungThu/<file>" → đường dẫn tuyệt đối nằm trong thư mục chứng thư, hoặc null nếu không hợp lệ.
function chungThuPath(dataDir, rel) {
  if (typeof rel !== 'string' || !rel.startsWith('ChungThu/')) return null;
  const base = path.resolve(dataDir, 'ChungThu');
  const full = path.resolve(dataDir, rel);
  if (!full.startsWith(base + path.sep)) return null;
  // Liên kết (symlink / junction) nằm trong ChungThu nhưng trỏ ra ngoài thư mục chứng thư: chặn
  try {
    if (!fs.existsSync(base)) return full;
    const realBase = fs.realpathSync(base);
    const probe = fs.existsSync(full) ? full : path.dirname(full);
    if (fs.existsSync(probe)) {
      const real = fs.realpathSync(probe);
      if (real !== realBase && !real.startsWith(realBase + path.sep)) return null;
    }
  } catch (e) { return null; }
  return full;
}

// Chứng thư đính kèm chỉ là PDF: đuôi .pdf và nội dung bắt đầu bằng "%PDF-" (chặn tệp .exe/.lnk trong gói sao lưu lạ bị mở bằng Windows)
function duoiPdf(rel) { return typeof rel === 'string' && /\.pdf$/i.test(rel); }
function laNoiDungPdf(buf) { return Buffer.isBuffer(buf) && buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-'; }
function laTepPdf(f) {
  if (!duoiPdf(f)) return false;
  let fd = null;
  try { fd = fs.openSync(f, 'r'); const b = Buffer.alloc(5); return fs.readSync(fd, b, 0, 5, 0) === 5 && laNoiDungPdf(b); } catch (e) { return false; } finally { if (fd != null) try { fs.closeSync(fd); } catch (e) { /* bỏ qua */ } }
}
module.exports = { SETTINGS_FILE, readSettings, writeSettings, defaultDataDir, resolveDataDir, safeName, chungThuPath, duoiPdf, laNoiDungPdf, laTepPdf };
