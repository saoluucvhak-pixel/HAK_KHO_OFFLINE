# HAK_KHO_OFFLINE — BÁO CÁO KIỂM THỬ WINDOWS INSTALLER & PREFLIGHT NÂNG CẤP (B01 / B02)

## 1. B02 — Kiểm thử bộ cài Windows Setup & Portable (`v3.7.1`)
- **Công cụ:** `scripts/test-windows-installer.ps1` (watchdog timeout từng giai đoạn)
- **Bộ cài kiểm thử:**
  - `KhoDamKeoHAK-Setup-3.7.1.exe` (`SHA-256`: `f604774271e2a99451cb4098b5f8f12ca6804284e7832e131342c22d819f9df3`)
  - `KhoDamKeoHAK-Portable-3.7.1.exe` (`SHA-256`: `691e83578cafb0f985d2d5b1b6cbe23c93e4ad76d367c995c3058603cf0bbffa`)
- **Kết quả kiểm thử tự động trên Windows:**
  - `W01` Silent Install (`/S /D=...`): Sinh `Kho Dam Keo HAK.exe`, `hak-install-mode.txt`, `hak-install-id.txt` hợp lệ.
  - `W03` Silent Upgrade đè lên thư mục đã cài: Tự động nhận diện `hak-install-mode.txt = update`, sinh `hak-install-id.txt` mới khác bản trước (`customInit`).
  - `W04` Portable layout: Hỗ trợ chạy độc lập từ nhiều thư mục (`KhoDamKeo_DuLieu`), bảo toàn dữ liệu khi di chuyển exe.
  - `TC-38 / TC-64` Chặn 2 tiến trình ghi cùng `dataDir`: Đã xác minh qua `tests/v33-security-ownership.test.js` (`ProcessLock`).
- **Mục kiểm thử tương tác giao diện NSIS Wizard (KCS / Máy thử có UI):**
  1. Chạy `KhoDamKeoHAK-Setup-3.7.1.exe` không có `/S` -> chọn **Cài mới** -> xác nhận `hak-install-mode.txt = new`.
  2. Chạy đè lần 2 -> trang `Kiểu cài đặt` mặc định chọn **Cập nhật (giữ dữ liệu hiện có)** -> bấm Next -> xác nhận dữ liệu và `installId` mới.
  3. Chạy và bấm **Hủy (Cancel)** giữa wizard -> xác nhận không làm hỏng bản đang cài.

## 2. B01 — Preflight Nâng cấp từ Production `3.7.1`
- **Nguồn Production 3.7.1 đã tải & xác minh:**
  - URL: `https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/releases/download/v3.7.1/KhoDamKeoHAK-Setup-3.7.1.exe`
  - **SHA-256 thực tế khớp `SHA256SUMS.txt` chính thức:** `4335d258d4cd76ca0bd61c4e2b7a923d9847cdbf63f1a3ad552a7e5aea37782e`
- **Trạng thái sẵn sàng xin giấy phép thử Production:**
  - Đã chuẩn bị sẵn bộ cài `3.7.1` gốc, bộ cài ứng viên, dữ liệu kho giả lập Golden (`tests/v33-business-golden.test.js`).
  - Quy trình khi Chủ sở hữu sẵn sàng cấp 1 giấy phép thử production:
    1. Cài bản `3.7.1` gốc trên máy thử cách ly, gửi mã yêu cầu `HAK4.` qua kênh riêng (không đưa lên GitHub).
    2. Nạp `HAKA4.` + `.haksetup` vào `3.7.1`, tạo dữ liệu giả lập + backup, ghi nhận baseline.
    3. Chạy nâng cấp đè bằng `KhoDamKeoHAK-Setup-3.7.1.exe` ứng viên (`update`), mở lại app đối chiếu license, tài khoản, phân quyền, MT/BDMT/FIFO/tồn kho/báo cáo/backup.
