'use strict';
// Khởi động an toàn: mở CSDL; nếu file hỏng / mất / thư mục tùy chọn không truy cập được thì HỎI người dùng,
// không bao giờ âm thầm mở dữ liệu trống. ui.choose({title, message, detail, buttons}) trả về chỉ số nút (async hoặc sync).
const fmt = b => `• ${b.name} — ${new Date(b.mtime).toLocaleString('vi-VN')}${b.phieu != null ? ' — ' + b.phieu + ' phiếu' : ''}`;

async function openWithRecovery({ Store, dir, defaultDir, custom, ui, openFolder, version }) {
  let cur = dir;
  for (;;) {
    let store = null;
    try {
      store = new Store(cur);
      await store.open(version);
      return { store, dir: cur, tamThoi: cur !== dir };
    } catch (e) {
      if (e && e.code === 'DB_HONG') {
        const bk = e.backups || [];
        const dau = e.kind === 'mat' ? 'Không thấy file dữ liệu kho.sqlite trong thư mục:' : 'File dữ liệu bị hỏng:';
        const ds = bk.length ? '\n\nCác bản sao lưu đọc được (mới nhất trước):\n' + bk.slice(0, 5).map(fmt).join('\n') : '\n\nKhông có bản sao lưu nào đọc được.';
        const buttons = bk.length ? ['Khôi phục từ bản sao lưu mới nhất', 'Mở thư mục dữ liệu rồi thoát', 'Thoát'] : ['Mở thư mục dữ liệu rồi thoát', 'Thoát', 'Bắt đầu dữ liệu trống (không khuyến nghị)'];
        const i = await ui.choose({ title: 'Dữ liệu cần phục hồi', message: 'Phần mềm chưa mở dữ liệu để tránh ghi đè', detail: `${dau}\n${e.file}${ds}\n\nFile hỏng (nếu có) sẽ được giữ lại, không bị xóa.`, buttons });
        const b = buttons[i];
        if (b === buttons[0] && bk.length) { const r = store.recover(bk[0].name); return { store, dir: cur, recovered: r }; }
        if (b === 'Bắt đầu dữ liệu trống (không khuyến nghị)') {
          const j = await ui.choose({ title: 'Xác nhận', message: 'Bắt đầu với dữ liệu trống?', detail: 'Mọi số liệu cũ sẽ không hiện trong phần mềm (file hỏng vẫn được giữ lại để nhờ khôi phục). Chỉ chọn khi chắc chắn.', buttons: ['Quay lại', 'Bắt đầu dữ liệu trống'] });
          if (j === 1) { const r = store.recover(null); return { store, dir: cur, recovered: r }; }
          continue;
        }
        if (b && b.startsWith('Mở thư mục') && openFolder) await openFolder(cur);
        return null;
      }
      // lỗi khác: thư mục không truy cập được (ổ rời chưa cắm, không đủ quyền…)
      if (custom && cur === dir && defaultDir && defaultDir !== dir) {
        const i = await ui.choose({ title: 'Không mở được thư mục dữ liệu', message: 'Không mở được thư mục dữ liệu đã chọn', detail: `${dir}\n\n${e.message}\n\nNếu là ổ đĩa rời, hãy cắm lại rồi chọn "Thử lại". Thư mục mặc định có thể chứa dữ liệu cũ hơn; chọn "Dùng thư mục mặc định lần này" chỉ khi hiểu rõ điều đó (cài đặt thư mục đã chọn vẫn được giữ).`, buttons: ['Thử lại', 'Dùng thư mục mặc định lần này', 'Thoát'] });
        if (i === 0) continue;
        if (i === 1) { cur = defaultDir; continue; }
        return null;
      }
      const i = await ui.choose({ title: 'Không mở được dữ liệu', message: 'Không mở được dữ liệu', detail: `${cur}\n\n${e.message}`, buttons: ['Thử lại', 'Thoát'] });
      if (i === 0) continue;
      return null;
    }
  }
}
module.exports = { openWithRecovery };
