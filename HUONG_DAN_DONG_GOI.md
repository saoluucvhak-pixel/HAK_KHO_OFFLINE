# Hướng dẫn đóng gói phần mềm Kho dăm keo HAK (bản 3.1.49)

## 1. Chuẩn bị (làm một lần)
1. Cài **Node.js 20 LTS** (bản Windows 64-bit) từ https://nodejs.org – chọn mặc định khi cài.
2. Giải nén file mã nguồn, ví dụ vào `D:\KhoDamKeoHAK`.
3. Mở **Command Prompt** (hoặc PowerShell) tại thư mục đó:
   ```
   cd /d D:\KhoDamKeoHAK
   npm install
   ```
   Lệnh này tải Electron, electron-builder và các thư viện (cần mạng, khoảng 200–300 MB).

## 2. Kiểm tra và chạy thử
```
npm test        # phải báo "fail 0" (bản 3.1.49)
npm start       # ghép giao diện rồi mở phần mềm để chạy thử
```

## 3. Đóng gói
```
npm run dist
```
Kết quả trong thư mục `dist\`:
- `KhoDamKeoHAK-Setup-3.1.49.exe` – bản cài đặt (cài đè lên bản cũ, giữ nguyên dữ liệu).
- `KhoDamKeoHAK-Portable-3.1.49.exe` – bản chạy không cần cài (dữ liệu ở thư mục `KhoDamKeo_DuLieu` cạnh file exe).

## 4. Phát hành bản mới
- Sửa nghiệp vụ / giao diện trong `renderer-src\` (`app.js`, `engine.js`, `shell.html`, `huong_dan.md`).
- Tăng số `version` trong `package.json` (ví dụ 3.1.20) trước khi `npm run dist`.
- Chạy lại `npm test` trước khi đóng gói.

## 5. Dữ liệu
- Bản cài: `%APPDATA%\kho-dam-keo-hak\DuLieu\kho.sqlite`, sao lưu tự động trong thư mục `backups`.
- Chuyển máy / sao lưu thủ công: trong phần mềm vào **Cài đặt & sao lưu → Sao lưu ra file (.json)** và **Khôi phục từ file**.

## 6. Lỗi thường gặp
| Hiện tượng | Cách xử lý |
| --- | --- |
| `npm` không nhận lệnh | Cài lại Node.js, mở Command Prompt mới |
| `npm install` báo lỗi mạng / proxy | Kiểm tra mạng; nếu công ty dùng proxy: `npm config set proxy http://...` |
| `Cannot find module 'xlsx/dist/xlsx.full.min.js'` | Chưa chạy `npm install` (hoặc chạy chưa xong) |
| Windows SmartScreen chặn file exe | Bấm "More info" → "Run anyway" (file chưa ký số) |
| Đóng gói chậm lần đầu | electron-builder tải thêm công cụ NSIS – chờ hoàn tất |
