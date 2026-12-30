'use strict';
// Thao tác ghi chỉ tài khoản Quản trị (ADMIN) được làm. Kiểm ở main process theo nội dung thay đổi gửi xuống,
// không dựa vào giao diện: tài khoản nhập liệu (ENTRY) vẫn ghi phiếu bình thường nhưng không được
//   - mở khóa sổ (lùi ngày khóa sổ hoặc bỏ khóa),
//   - xóa hẳn phiếu đã xóa (dọn phiếu xóa mềm khỏi CSDL),
//   - xóa toàn bộ phiếu.
// Các hàm ở đây thuần (không đọc CSDL); db.js đưa vào trạng thái hiện có.

const denKhoa = ks => (ks && typeof ks === 'object' && typeof ks.den === 'string' ? ks.den : '');

/** Ngày khóa sổ mới lùi so với ngày đang khóa? → thông báo lý do, hoặc null. */
function moKhoaSo(khoaSoMoi, denHienTai) {
  const cu = typeof denHienTai === 'string' ? denHienTai : '';
  const moi = denKhoa(khoaSoMoi);
  if (!cu || moi >= cu) return null;
  return moi ? `Mở khóa sổ (lùi ngày khóa từ ${cu} về ${moi})` : `Mở khóa toàn bộ sổ (đang khóa đến ${cu})`;
}

/**
 * Thay đổi theo lượt (state:delta) có thao tác chỉ ADMIN được làm không.
 * cur: { khoaSoDen: chuỗi ngày đang khóa, soPhieu: số dòng phiếu trong CSDL, laPhieuDaXoa: id => true nếu phiếu đang ở trạng thái xóa mềm }
 * → thông báo lý do (chuỗi) hoặc null.
 */
function lyDoCanAdminDelta(dl, cur) {
  if (!dl || typeof dl !== 'object') return null;
  const meta = dl.meta && typeof dl.meta === 'object' ? dl.meta : {};
  if (Object.prototype.hasOwnProperty.call(meta, 'khoaSo')) {
    const ly = moKhoaSo(meta.khoaSo, cur.khoaSoDen);
    if (ly) return ly;
  }
  const ch = dl.tables && dl.tables.phieu;
  const del = ch && Array.isArray(ch.del) ? [...new Set(ch.del)] : [];
  if (!del.length) return null;
  const up = ch && Array.isArray(ch.upsert) ? ch.upsert.length : 0;
  if (cur.soPhieu > 0 && up === 0 && del.length >= cur.soPhieu) return `Xóa toàn bộ ${cur.soPhieu} phiếu`;
  if (del.every(id => cur.laPhieuDaXoa(id))) return `Xóa hẳn ${del.length} phiếu đã xóa`;
  return null;
}

/** Ghi toàn bộ (state:save): chỉ cần kiểm mở khóa sổ (ghi rỗng đã bị db.save từ chối). */
function lyDoCanAdminSave(st, cur) {
  if (!st || typeof st !== 'object') return null;
  return moKhoaSo(st.khoaSo, cur.khoaSoDen);
}

module.exports = { moKhoaSo, lyDoCanAdminDelta, lyDoCanAdminSave, denKhoa };
