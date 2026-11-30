'use strict';
// Quyết định khi khởi động (thuần, không phụ thuộc Electron nên kiểm thử được): mở dữ liệu nào, giấy phép nằm ở đâu,
// và những gì cần ghi nhớ sau khi giấy phép hợp lệ. main.js chỉ thực hiện kế hoạch này (hiện hộp thoại, mở file).
const path = require('path');
const CT = require('./cong-ty');

/** Kế hoạch mở dữ liệu.
 *  kind: 'plain'  — không bắt buộc cấp phép (chạy từ mã nguồn): mở thư mục dữ liệu mặc định / đã chọn
 *        'pick'   — hỏi người dùng chọn công ty (≥ 2 công ty, hoặc menu "Đổi công ty")
 *        'single' — đúng một công ty: mở thẳng
 *        'legacy' — chưa có công ty nào trong danh sách nhưng thư mục dữ liệu đã có kho.sqlite (bản cũ chưa kích hoạt)
 *        'none'   — chưa có dữ liệu nào: nhập giấy phép rồi tạo dữ liệu mới (chọn thư mục lưu) */
function planStart({ settings, enforced, dataDir, fileExists }) {
  if (!enforced) return { kind: 'plain', dir: dataDir };
  if (CT.needPicker(settings)) return { kind: 'pick' };
  const entries = CT.list(settings);
  if (entries.length === 1) return { kind: 'single', entry: entries[0], dir: entries[0].dir };
  if (fileExists(path.join(dataDir, 'kho.sqlite'))) return { kind: 'legacy', dir: dataDir };
  return { kind: 'none' };
}

/** Thư mục giấy phép dùng cho lần khởi động này. */
function licenseDirFor({ userDataDir, entry, binding, opened }) {
  const root = path.join(userDataDir, 'license');
  if (entry) return CT.licenseDir(userDataDir, entry.mst);
  if (binding && binding.mst) return CT.licenseDir(userDataDir, binding.mst);
  return opened ? root : path.join(root, 'them-moi'); // chưa mở dữ liệu: yêu cầu của công ty mới nằm riêng
}

/** Sau khi giấy phép hợp lệ và dữ liệu đã gắn công ty: ghi nhớ công ty (MST, tên, đường dẫn dữ liệu), chuyển giấy phép /
 *  tài khoản của bản cũ vào đúng công ty, và trả thư mục hồ sơ tài khoản + giấy phép của công ty. */
function registerCompany({ userDataDir, settings, company, dataDir, licenseDirUsed }) {
  const mst = CT.normMst(company.MST), licDir = CT.licenseDir(userDataDir, mst);
  if (licenseDirUsed && licenseDirUsed !== licDir) CT.migrateLegacyLicense(userDataDir, mst);
  CT.migrateLegacyAccount(userDataDir, mst);
  CT.upsert(settings, { mst, ten: company.TenCty, dir: dataDir }); delete settings.hoiCongTy;
  return { mst, settings, licenseDir: licDir, accountDir: CT.accountDir(userDataDir, mst) };
}
module.exports = { planStart, licenseDirFor, registerCompany };
