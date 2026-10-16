# Phần mềm Quản lý kho dăm HAK – mã nguồn (bản 3.1.45)

Ứng dụng máy tính Windows chạy offline (Electron + SQLite qua sql.js), quản lý khối lượng dăm keo theo MT và BDMT.

## Cấu trúc thư mục

| Thư mục / file | Nội dung |
| --- | --- |
| `src/main.js` | Tiến trình chính Electron: cửa sổ, menu, hộp thoại lưu file, in / xuất PDF, sao lưu |
| `src/preload.js` | Cầu nối an toàn giữa giao diện và tiến trình chính (`window.native`) |
| `src/db.js` | Lưu dữ liệu SQLite (sql.js, WebAssembly) schema v2: ghi theo thay đổi (`applyDelta`), tự nâng cấp v1→v2 có đối chiếu, nhật ký đầy đủ, ghi nguyên tử, sao lưu tự động 60 bản |
| `renderer-src/engine.js` | Lõi tính toán thuần (không phụ thuộc giao diện): FIFO, độ khô, tiêu hao, cân đối, kiểm tra nghi vấn, đối chiếu phiên bản, đọc file Excel |
| `renderer-src/app.js` | Toàn bộ giao diện và nghiệp vụ màn hình |
| `renderer-src/shell.html` | Khung HTML + CSS (giao diện theo style HAK) |
| `renderer-src/huong_dan.md`, `hd_*.jpg` | Nội dung hướng dẫn sử dụng hiển thị trong phần mềm (F1) |
| `scripts/build-renderer.js` | Ghép shell + engine + app + thư viện + hướng dẫn thành `src/renderer/index.html` |
| `scripts/test-engine.js` | Kiểm tra nhanh lõi tính toán |
| `build/icon.*` | Biểu tượng phần mềm |

## Yêu cầu

- Node.js 18 trở lên (khuyến nghị 20 LTS), Windows 10/11 64-bit.
- Mạng internet khi chạy `npm install` lần đầu (tải Electron, thư viện).

## Lệnh thường dùng

```
npm install            # cài thư viện (một lần)
npm test               # kiểm tra lõi tính toán
npm start              # ghép giao diện rồi chạy thử phần mềm
npm run dist           # ghép giao diện rồi đóng gói ra dist/ (bản cài + bản portable)
```

Sửa giao diện hoặc nghiệp vụ: chỉnh file trong `renderer-src/`, chạy lại `npm start`. Tăng `version` trong `package.json` mỗi lần phát hành.

## Dữ liệu

- Bản cài: `%APPDATA%\kho-dam-keo-hak\DuLieu\kho.sqlite` (kèm thư mục `backups`).
- Bản portable: thư mục `KhoDamKeo_DuLieu` cạnh file exe.
- Sao lưu / chuyển máy: Cài đặt & sao lưu → Sao lưu ra file (.json) / Khôi phục từ file.

## Thư viện dùng

Electron, electron-builder, sql.js (SQLite WebAssembly, lưu theo thay đổi – schema v2), SheetJS xlsx 0.18.5 (đọc / ghi Excel), ExcelJS 4.4 (xuất Excel có định dạng), marked (Markdown → HTML cho hướng dẫn).
