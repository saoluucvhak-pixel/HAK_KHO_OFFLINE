'use strict';
// Quyết định khi gắn dữ liệu với công ty của giấy phép (tách riêng để kiểm thử được, không phụ thuộc Electron).
//  - Dữ liệu đã gắn công ty: giấy phép khác mã số thuế đã bị chặn ở bước kiểm tra giấy phép; cùng mã số thuế → cập nhật thông tin theo giấy phép.
//  - Dữ liệu CHƯA gắn nhưng đã có thông tin công ty cũ nhập tay: mã số thuế (hoặc, nếu chưa có mã số thuế, tên) khác giấy phép → CẢNH BÁO, người dùng phải xác nhận.
//  - Dữ liệu chưa có thông tin công ty: có nghiệp vụ mà không phải cài mới → hỏi xác nhận gắn; còn lại gắn luôn.
const P = require('./protocol');
const norm = s => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');

/** old = thông tin công ty cũ trong dữ liệu ({ten, mst}), company = công ty trong giấy phép (đã chuẩn hóa). → {action: 'refresh'|'bind'|'confirm'|'warn', diffs?} */
function assess({ binding, old, company, hasData, mode }) {
  if (binding) return { action: 'refresh' };
  const oldMst = P.normalizeMst(old && old.mst), oldTen = String((old && old.ten) || '').trim();
  const diffs = [];
  if (oldMst && oldMst !== company.MST) diffs.push({ field: 'mst', old: oldMst, license: company.MST });
  else if (!oldMst && oldTen && norm(oldTen) !== norm(company.TenCty)) diffs.push({ field: 'ten', old: oldTen, license: company.TenCty });
  if (diffs.length) return { action: 'warn', diffs, oldMst, oldTen };
  if (oldMst && oldMst === company.MST) return { action: 'bind' };
  if (hasData && mode !== 'new') return { action: 'confirm' };
  return { action: 'bind' };
}

/** Nội dung hộp thoại cảnh báo khi giấy phép khác thông tin công ty cũ trong dữ liệu. */
function warnText({ company, oldMst, oldTen }) {
  return {
    message: 'Giấy phép khác thông tin công ty cũ trong dữ liệu',
    detail: `Giấy phép: ${company.TenCty} · MST ${company.MST}\nDữ liệu hiện có: ${oldTen || 'chưa có tên'} · MST ${oldMst || 'chưa có'}\n\n` +
      'Nếu chọn "Tiếp tục theo giấy phép", tên, địa chỉ và mã số thuế công ty trong dữ liệu sẽ được thay bằng thông tin của giấy phép và dữ liệu này gắn với công ty đó (số liệu nghiệp vụ không đổi). ' +
      'Nếu giấy phép cấp nhầm công ty, chọn "Thoát và xin cấp lại" rồi nhờ HAK cấp lại đúng công ty.',
  };
}
module.exports = { assess, warnText };
