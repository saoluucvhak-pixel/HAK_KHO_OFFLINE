'use strict';
// Bảo vệ cửa sổ ứng dụng (bản phát hành): tắt DevTools, cấm thẻ <webview>, chặn phím tắt mở DevTools.
// Áp cho MỌI webContents qua 'web-contents-created' (cửa sổ chính, Launcher, kích hoạt giấy phép, cửa sổ in PDF ẩn),
// và bổ sung vào webPreferences từng cửa sổ (webPrefsBaoVe) để không phụ thuộc vào thứ tự đăng ký.
// Bản chạy thử (chưa đóng gói) vẫn mở được DevTools để phát triển.

function laPhimDevTools(input) {
  if (!input || input.type !== 'keyDown') return false;
  const k = String(input.key || '').toLowerCase(), code = String(input.code || '');
  if (k === 'f12' || code === 'F12') return true;
  const mod = input.control || input.meta;
  // Ctrl+Shift+I / J / C (Windows, Linux) và Cmd+Alt+I / J / C (macOS)
  if (mod && (input.shift || input.alt) && ['i', 'j', 'c'].includes(k)) return true;
  return false;
}

function webPrefsBaoVe(app) {
  return { devTools: !(app && app.isPackaged), webviewTag: false };
}

function apDungBaoVeCuaSo(app) {
  const phatHanh = !!app.isPackaged;
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', ev => ev.preventDefault()); // không cho nhúng <webview>
    if (!phatHanh) return;
    contents.on('before-input-event', (ev, input) => { if (laPhimDevTools(input)) ev.preventDefault(); });
    contents.on('devtools-opened', () => { try { contents.closeDevTools(); } catch (_) { /* cửa sổ đã đóng */ } });
  });
}

module.exports = { apDungBaoVeCuaSo, webPrefsBaoVe, laPhimDevTools };
