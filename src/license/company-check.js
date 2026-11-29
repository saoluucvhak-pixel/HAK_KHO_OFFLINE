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

const fs = require('fs');
const path = require('path');
/** Tách dữ liệu của công ty cũ sang một thư mục riêng cạnh nó (KHÔNG xóa gì): chuyển kho.sqlite, backups, ChungThu, LuuTru vào
 *  DuLieuCu_<MST>_<yyyymmdd-hhmmss>/ trong thư mục dữ liệu. Trả đường dẫn thư mục mới. Có thể khôi phục bằng cách chuyển các mục đó ra lại. */
function separateDataDir(dir, mst, now = new Date()) {
  const p2 = n => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
  const safe = String(mst || 'khong-ro-mst').replace(/[^0-9A-Za-z-]/g, '');
  const dest = path.join(dir, `DuLieuCu_${safe}_${stamp}`);
  fs.mkdirSync(dest, { recursive: false });
  const moved = [];
  try {
    for (const name of ['kho.sqlite', 'kho.sqlite.tmp', 'backups', 'ChungThu', 'LuuTru']) {
      const from = path.join(dir, name);
      if (!fs.existsSync(from)) continue;
      fs.renameSync(from, path.join(dest, name)); moved.push(name);
    }
    if (!moved.includes('kho.sqlite')) throw new Error('Không tìm thấy file dữ liệu kho.sqlite để tách.');
  } catch (e) {
    undoSeparation(dir, dest, moved); // lỗi giữa chừng (tệp đang bị khóa, hết đĩa…): trả mọi thứ về chỗ cũ, không để thư mục dữ liệu ở trạng thái nửa vời
    throw new Error('Không tách được dữ liệu cũ, dữ liệu được giữ nguyên: ' + e.message, { cause: e });
  }
  return { dest, moved };
}
/** Hoàn tác việc tách: chuyển các mục đã chuyển về thư mục dữ liệu và xóa thư mục tách (chỉ khi đã trống). */
function undoSeparation(dir, dest, moved) {
  for (const name of moved.slice().reverse()) { try { fs.renameSync(path.join(dest, name), path.join(dir, name)); } catch (e) { /* cố gắng hết sức; thư mục tách còn giữ phần chưa trả về được */ } }
  try { fs.rmdirSync(dest); } catch (e) { /* còn tệp chưa trả về được: giữ thư mục để không mất dữ liệu */ }
}

/** Câu hỏi xác nhận khi cài MỚI cho công ty khác với dữ liệu đang có. */
function separateText({ company, data }) {
  return {
    message: 'Cài mới cho công ty khác',
    detail: `Dữ liệu hiện tại thuộc công ty ${data.ten || 'không rõ tên'} (MST ${data.mst}).\n` +
      `Cài mới cho công ty ${company.TenCty} (MST ${company.MST}) sẽ TÁCH dữ liệu cũ sang một thư mục riêng trong thư mục dữ liệu (không xóa), ` +
      'rồi bắt đầu với dữ liệu trống cho công ty mới.\n\nTiếp tục?',
  };
}

/** Thông báo cho người dùng sau khi app gắn / cập nhật công ty theo giấy phép (hiện trong app, không chỉ ghi nhật ký). */
function noticeFor({ firstBind, diffs, changedFrom, separated, company }) {
  const lines = [];
  if (separated) lines.push(`Đã tách dữ liệu của công ty cũ sang thư mục: ${separated}\nDữ liệu cũ không bị xóa; bạn có thể chuyển các mục trong thư mục đó ra lại để dùng.`);
  if (firstBind) lines.push(`Dữ liệu trên máy đã được gắn với công ty trong giấy phép: ${company.TenCty} · MST ${company.MST}.${changedFrom ? `\nThông tin công ty cũ trong dữ liệu đã được thay: ${changedFrom}.` : ''}`);
  else if (diffs && diffs.length) lines.push('Thông tin công ty đã được cập nhật theo giấy phép mới:\n' + diffs.map(d => `• ${d.label}: ${d.old || '(trống)'} → ${d.new || '(trống)'}`).join('\n'));
  return lines.length ? { title: 'Thông tin công ty theo giấy phép', text: lines.join('\n\n') } : null;
}

/** Cảnh báo SỚM trước khi giấy phép hết hạn (mặc định 7 ngày), tối đa một lần mỗi ngày. warnedOn = ngày đã cảnh báo gần nhất (yyyy-mm-dd, giờ máy). */
function expiryNotice({ expiresAt, now, warnedOn, days = 7 }) {
  const left = expiresAt - now;
  if (!(left > 0) || left > days * 86400) return null;
  const d = new Date(now * 1000), p2 = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  if (warnedOn === today) return null;
  const n = Math.ceil(left / 86400);
  return { today, notice: { title: 'Giấy phép sắp hết hạn', text: `Giấy phép HAK sẽ hết hạn vào ngày ${new Date(expiresAt * 1000).toLocaleDateString('vi-VN')} (còn ${n} ngày).\nNhờ HAK cấp lại mã phản hồi và file .haksetup, rồi vào Cài đặt → Đơn vị → "Cập nhật giấy phép" trước ngày đó để ứng dụng không bị dừng.` } };
}
/** Đồng hồ máy chậm hơn lần dùng gần nhất của app (nghi lùi đồng hồ): hạn giấy phép vẫn tính theo mốc giờ lớn nhất đã thấy. */
function clockNotice(behindSec) {
  const days = Math.max(1, Math.round(behindSec / 86400));
  return { title: 'Đồng hồ máy bị lùi', text: `Ngày giờ của máy đang chậm hơn lần dùng gần nhất của ứng dụng khoảng ${days} ngày. Hạn giấy phép vẫn được tính theo mốc thời gian lớn nhất đã ghi nhận, nên lùi đồng hồ không kéo dài được giấy phép. Hãy chỉnh lại ngày giờ máy cho đúng.` };
}
module.exports = { assess, warnText, separateDataDir, undoSeparation, separateText, noticeFor, expiryNotice, clockNotice };
