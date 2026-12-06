# RELEASE NOTES — KHO DĂM KEO HAK v3.8.0

- **Phiên bản:** `3.8.0` (nâng cấp từ `3.7.1`)
- **App ID:** `vn.hak.khodamkeo` | **Product ID:** `com.hakgroup.khodamkeo`

## Điểm mới & Cải tiến chính (Chuẩn HAK Group Master V3.3)
1. **Bảo toàn Installation ID & Giấy phép khi nâng cấp (`3.7.1 -> 3.8.0`):**
   - `build/hak-license.nsh` giữ nguyên `hak-install-id.txt` khi chọn chế độ **Cập nhật (`update`)**, giúp giữ nguyên giấy phép hợp lệ sau nâng cấp mà không cần cấp lại.
   - Ghi đầy đủ `InstallLocation` vào cả `Uninstall` registry lẫn `INSTALL_REGISTRY_KEY`.
2. **Đa công ty & An toàn dữ liệu:**
   - `CompanyRegistry` (`companyId`, `databaseId`, chuẩn hóa MST 10/13 số không gộp chi nhánh, chống chồng lấn đường dẫn, `TOMBSTONE` giữ dữ liệu/identity, `LKG` + `journal`).
   - `ProcessLock` (`kho.lock`) chống 2 tiến trình ghi đè cùng thư mục dữ liệu, tự thu hồi stale lock.
   - `Preflight` chỉ đọc trước khi mở DB (chặn thiếu ổ ngoài, DB hỏng, schema lạ, sai MST/databaseId; không tự tạo DB trắng).
   - `TaskRegistry` quản lý `contextGeneration` và drain tác vụ nền khi chuyển công ty.
3. **Phân quyền & Bảo mật IPC:**
   - RBAC 3 vai trò (`ADMIN`, `ENTRY`, `VIEW`), `sessionId`, `stepUpVerify`, bảo vệ admin cuối (`LAST_ADMIN_PROTECTED`), tách biệt `InstallAdmin`.
   - Default-deny trên toàn bộ IPC (`chk`, `chkWrite`, `chkAdmin`), chặn ghi khi `VIEW` hoặc khi giấy phép hết hạn giữa phiên.
4. **Sao lưu & Khôi phục Manifest V2:**
   - Gói sao lưu bổ sung Manifest V2 (`productId`, `companyId`, `mst`, `databaseId`, `schemaVersion`, `provenance`), kiểm tra binding trước khi khôi phục, giao dịch restore theo pha kèm `restore.journal.json` và rollback khi lỗi.
5. **Chính sách O04 (`HAKR1/HAKRA1`):**
   - Giao thức `HAKR1/HAKRA1` ở chế độ **OFF** trên bản đóng gói production (`3.8.0`), giữ nguyên luồng cấp phép/khôi phục HAK V4 hiện hành.
