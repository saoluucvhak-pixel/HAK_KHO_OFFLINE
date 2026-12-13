# SheetJS 0.20.3 (đóng gói cố định)

- Tệp: `xlsx.full.min.js`, SheetJS Community Edition **0.20.3**, giấy phép Apache-2.0 (https://sheetjs.com, https://git.sheetjs.com/sheetjs/sheetjs).
- SHA-256: `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`
- Nguồn: lấy đúng bản đã nhúng trong `src/renderer/index.html` của phần mềm 3.8.2 (bản đang chạy thực tế). Bản trên npm (`xlsx@0.18.5`) có lỗ hổng đã công bố và không được dùng.
- `package.json` gốc khai báo `"xlsx": "file:vendor/sheetjs"`: `npm install` / `npm ci` lấy bản này, kiểm thử `require('xlsx')` cũng dùng bản này.
- `scripts/build-renderer.js` kiểm tra SHA-256 trước khi nhúng; sai hoặc thiếu tệp thì dừng dựng bản (không lấy bản khác thay thế).
- Nâng phiên bản: tải bản chính thức từ https://cdn.sheetjs.com/, thay tệp, cập nhật `version`, SHA-256 ở đây và trong `scripts/build-renderer.js`.
