# KẾ HOẠCH ROLLBACK HAK_KHO_OFFLINE (`3.8.0` -> `3.7.1`)

## 1. Nguyên tắc bảo toàn dữ liệu khi Rollback
- Cơ sở dữ liệu kho (`kho.sqlite`), chứng thư (`ChungThu/`), lưu trữ (`LuuTru/`), tài khoản (`tai_khoan.json`), giấy phép (`userData/license/license.json`) và mốc chống lùi đồng hồ (`userData/license/clock.json`) **nằm ngoài thư mục cài đặt chương trình** và **không bị xóa** khi gỡ cài đặt hoặc cài lại `3.7.1`.
- Bản `3.8.0` giữ tương thích cấu trúc schema `kho.sqlite` (`schemaVersion <= 2`) và giữ nguyên `hak-install-id.txt` khi nâng cấp từ `3.7.1`.

## 2. Quy trình Rollback từng bước
1. **Sao lưu trước khi rollback:** Mở `3.8.0` (hoặc copy trực tiếp thư mục dữ liệu `DuLieu` / `KhoDamKeo_DuLieu` + `%APPDATA%\kho-dam-keo-hak\license`) để tạo bản sao lưu an toàn.
2. **Đóng ứng dụng hoàn toàn:** Đảm bảo không còn tiến trình `Kho Dam Keo HAK.exe` đang chạy (`kho.lock` đã giải phóng).
3. **Gỡ bản `3.8.0`:** Chạy `Uninstall Kho Dam Keo HAK.exe` (hoặc qua Windows Settings → Apps). Thao tác gỡ cài đặt **không** xóa thư mục dữ liệu kho hay `userData\license`.
4. **Cài lại bản Production `3.7.1` chính thức:**
   - Tải `KhoDamKeoHAK-Setup-3.7.1.exe` từ release `v3.7.1` (`SHA-256: 4335d258d4cd76ca0bd61c4e2b7a923d9847cdbf63f1a3ad552a7e5aea37782e`).
   - Chọn chế độ **Cập nhật (giữ dữ liệu hiện có)** để gắn lại đúng thư mục dữ liệu cũ.
   - *Lưu ý cấp phép:* Do `Uninstall` xóa `hak-install-id.txt` theo quy chuẩn cài đặt sạch của `3.7.1`, khi cài lại `3.7.1` sau khi gỡ hoàn toàn sẽ phát sinh `installId` mới (hoặc khôi phục bản backup `hak-install-id.txt` đã lưu trước khi gỡ nếu cùng máy/cùng thư mục cài đặt).
5. **Đối chiếu sau rollback:** Mở `3.7.1`, đăng nhập tài khoản quản trị, kiểm tra số phiếu, tổng MT/BDMT và `LuuTru` khớp với bản sao lưu trước nâng cấp.
