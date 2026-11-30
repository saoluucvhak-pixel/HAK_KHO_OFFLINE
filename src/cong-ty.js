'use strict';
// Danh sách công ty (mỗi công ty = một thư mục dữ liệu + một giấy phép riêng) lưu trong cai_dat_may.json của máy.
// Không phụ thuộc Electron để kiểm thử được. Cấu trúc trong file cài đặt:
//   congTy:     [{ mst, ten, dir }]   — đường dẫn dữ liệu được lưu khi cấp phép / tạo mới
//   congTyCuoi: mst                    — công ty mở gần nhất (được chọn sẵn ở màn chọn)
//   hoiCongTy:  true                   — lần mở sau luôn hiện màn chọn (menu "Đổi công ty")
const fs = require('fs');
const path = require('path');

const normMst = s => String(s == null ? '' : s).replace(/[^0-9A-Za-z-]/g, '');

function list(settings) {
  const a = settings && Array.isArray(settings.congTy) ? settings.congTy : [];
  const seen = new Set(), out = [];
  for (const c of a) {
    if (!c || typeof c !== 'object') continue;
    const mst = normMst(c.mst), dir = typeof c.dir === 'string' ? c.dir.trim() : '';
    if (!mst || !dir || !path.isAbsolute(dir) || seen.has(mst)) continue;
    seen.add(mst); out.push({ mst, ten: String(c.ten || '').trim(), dir: path.normalize(dir) });
  }
  return out;
}
const find = (settings, mst) => list(settings).find(c => c.mst === normMst(mst)) || null;

/** Thêm / cập nhật một công ty (khóa theo MST). Trả chính settings. */
function upsert(settings, { mst, ten, dir }) {
  const m = normMst(mst);
  if (!m || typeof dir !== 'string' || !path.isAbsolute(dir)) throw new Error('Thông tin công ty không hợp lệ.');
  const a = list(settings).filter(c => c.mst !== m);
  a.push({ mst: m, ten: String(ten || '').trim(), dir: path.normalize(dir) });
  settings.congTy = a; settings.congTyCuoi = m;
  return settings;
}
function remove(settings, mst) {
  const m = normMst(mst);
  settings.congTy = list(settings).filter(c => c.mst !== m);
  if (settings.congTyCuoi === m) delete settings.congTyCuoi;
  return settings;
}
/** Có cần hiện màn chọn công ty không: từ 2 công ty trở lên, hoặc người dùng chọn "Đổi công ty". */
const needPicker = settings => list(settings).length >= 2 || !!(settings && settings.hoiCongTy);
/** Công ty mở sẵn khi không cần hỏi: công ty mở gần nhất, nếu không thì công ty đầu tiên. */
function preferred(settings) {
  const a = list(settings);
  return a.find(c => c.mst === (settings && settings.congTyCuoi)) || a[0] || null;
}

/** Thư mục giấy phép riêng của một công ty (mỗi công ty một giấy phép). */
const licenseDir = (userDataDir, mst) => path.join(userDataDir, 'license', 'c-' + (normMst(mst) || 'khong-ro'));

/** Giấy phép của bản cũ nằm thẳng trong userData/license/: chuyển vào thư mục riêng của công ty. Không ghi đè nếu đã có. */
function migrateLegacyLicense(userDataDir, mst) {
  const from = path.join(userDataDir, 'license'), to = licenseDir(userDataDir, mst), moved = [];
  if (!fs.existsSync(path.join(from, 'license.json')) || fs.existsSync(path.join(to, 'license.json'))) return moved;
  fs.mkdirSync(to, { recursive: true });
  for (const n of ['license.json', 'reset-pending.json']) {
    const f = path.join(from, n);
    if (fs.existsSync(f)) { fs.renameSync(f, path.join(to, n)); moved.push(n); }
  }
  return moved;
}

/** Hồ sơ tài khoản đăng nhập riêng của một công ty (tách quyền giữa các công ty trên cùng máy). */
const accountDir = (userDataDir, mst) => path.join(userDataDir, 'tai-khoan', 'c-' + (normMst(mst) || 'khong-ro'));

/** Bản cũ lưu tài khoản thẳng trong userData: giao cho công ty ĐẦU TIÊN được đăng ký (bản cũ chỉ có một công ty); công ty sau bắt đầu trống. */
function migrateLegacyAccount(userDataDir, mst) {
  const to = accountDir(userDataDir, mst), moved = [];
  if (fs.existsSync(path.join(to, 'tai_khoan.json'))) return moved;
  for (const n of ['tai_khoan.json', 'dang_nhap_sai.json']) {
    const f = path.join(userDataDir, n);
    if (!fs.existsSync(f)) continue;
    fs.mkdirSync(to, { recursive: true }); fs.renameSync(f, path.join(to, n)); moved.push(n);
  }
  return moved;
}

/** Kiểm tra thư mục chọn để TẠO dữ liệu mới: phải ghi được và chưa có dữ liệu kho. → null nếu dùng được, ngược lại là câu báo lỗi. */
function checkNewDir(dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return 'Thư mục không hợp lệ.';
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
  } catch (e) { return 'Không ghi được vào thư mục này. Chọn thư mục khác.'; }
  if (fs.existsSync(path.join(dir, 'kho.sqlite'))) return 'Thư mục này đã có dữ liệu kho. Chọn thư mục trống để tạo mới, hoặc dùng "Mở dữ liệu có sẵn" ở màn chọn công ty.';
  return null;
}

module.exports = { list, find, upsert, remove, needPicker, preferred, licenseDir, migrateLegacyLicense, accountDir, migrateLegacyAccount, checkNewDir, normMst };
