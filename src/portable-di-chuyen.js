'use strict';
// Bản portable bị di chuyển CẢ thư mục (A → B): registry trong %APPDATA% vẫn giữ đường dẫn tuyệt đối cũ A\KhoDamKeo_DuLieu,
// nên lần mở sau báo "Không tìm thấy thư mục dữ liệu" dù dữ liệu nằm ngay cạnh file exe ở B.
// Chỉ gắn lại hồ sơ sang B\KhoDamKeo_DuLieu khi CHẮC CHẮN đó là đúng kho của hồ sơ (cùng databaseId đọc từ kho.sqlite);
// mọi trường hợp khác giữ nguyên hành vi cũ (hỏi Thử lại / Thoát, không tự tạo kho trống).
const fs = require('fs');
const path = require('path');

const TEN_THU_MUC_PORTABLE = 'KhoDamKeo_DuLieu';
const TEN_TEP_DB = 'kho.sqlite';

// Tên thư mục cuối (tách cả "\" lẫn "/": registry có thể lưu đường dẫn Windows)
const tenCuoi = p => String(p || '').split(/[\\/]+/).filter(Boolean).pop() || '';
// Windows không phân biệt hoa thường
const giongNhau = (a, b) => path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();

/**
 * Quyết định thuần (chưa đọc kho): có nên thử gắn lại hồ sơ sang thư mục dữ liệu cạnh exe portable hay không.
 * @returns {{ ungVien: string|null, lyDo: string }}
 */
function xetUngVienPortable({ portableDir, hoSo, thuMucTuChon = false, tonTai = fs.existsSync } = {}) {
  if (!portableDir || typeof portableDir !== 'string' || !portableDir.trim()) return { ungVien: null, lyDo: 'khong-phai-portable' };
  if (!hoSo || !hoSo.dataDir) return { ungVien: null, lyDo: 'khong-co-ho-so' };
  if (!hoSo.daCoDuLieuLuc) return { ungVien: null, lyDo: 'ho-so-chua-co-du-lieu' };
  if (!hoSo.databaseId) return { ungVien: null, lyDo: 'khong-co-database-id' };
  if (thuMucTuChon) return { ungVien: null, lyDo: 'thu-muc-tu-chon' }; // người dùng chọn thư mục riêng trong Cài đặt: không đoán
  if (tonTai(hoSo.dataDir)) return { ungVien: null, lyDo: 'thu-muc-cu-con' }; // trường hợp chép (bản cũ còn nguyên): không đổi
  if (tenCuoi(hoSo.dataDir).toLowerCase() !== TEN_THU_MUC_PORTABLE.toLowerCase()) return { ungVien: null, lyDo: 'khong-phai-thu-muc-portable' };
  const ungVien = path.join(portableDir.trim(), TEN_THU_MUC_PORTABLE);
  if (giongNhau(ungVien, hoSo.dataDir)) return { ungVien: null, lyDo: 'cung-thu-muc' };
  if (!tonTai(ungVien) || !tonTai(path.join(ungVien, TEN_TEP_DB))) return { ungVien: null, lyDo: 'khong-co-du-lieu-canh-exe' };
  return { ungVien, lyDo: 'ung-vien' };
}

// Đọc databaseId của kho trong thư mục (qua preflight chỉ đọc). Không xác minh được → null (không gắn lại).
async function docDatabaseIdMacDinh(dir, hoSo) {
  const { preflightDatabase } = require('./preflight'); // nạp muộn: preflight cần sql.js
  const pre = await preflightDatabase({ dataDir: dir, expectedDatabaseId: hoSo.databaseId, expectedMst: hoSo.mst || null, isNewSetup: false });
  return pre && pre.ok && pre.exists ? (pre.databaseId || null) : null;
}

/**
 * Gắn lại thư mục dữ liệu của hồ sơ sau khi bản portable bị di chuyển cả thư mục.
 * Ghi registry qua updateCompany (ghi nguyên tử + journal, có kiểm tra chồng lấn).
 * @returns {Promise<{ hoSo: object|null, tu?: string, den?: string, lyDo: string }>} hoSo = hồ sơ đã cập nhật, null = không đổi
 */
async function ganLaiThuMucPortable({ registry, hoSo, portableDir, thuMucTuChon = false, tonTai = fs.existsSync, docDatabaseId = docDatabaseIdMacDinh } = {}) {
  const x = xetUngVienPortable({ portableDir, hoSo, thuMucTuChon, tonTai });
  if (!x.ungVien) return { hoSo: null, lyDo: x.lyDo };
  let dbId = null;
  try { dbId = await docDatabaseId(x.ungVien, hoSo); } catch (_) { dbId = null; }
  if (!dbId) return { hoSo: null, lyDo: 'khong-xac-minh-duoc' };
  if (dbId !== hoSo.databaseId) return { hoSo: null, lyDo: 'khac-database-id' };
  const capNhat = registry.updateCompany(hoSo.companyId, { dataDir: x.ungVien });
  return { hoSo: capNhat, tu: hoSo.dataDir, den: capNhat.dataDir, lyDo: 'da-gan-lai' };
}

module.exports = { TEN_THU_MUC_PORTABLE, xetUngVienPortable, ganLaiThuMucPortable, docDatabaseIdMacDinh };
