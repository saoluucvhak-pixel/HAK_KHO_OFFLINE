# HAK_KHO_OFFLINE — BÁO CÁO KIỂM THỬ WINDOWS INSTALLER & PREFLIGHT NÂNG CẤP (`3.8.0`)

## 1. B02 — Kiểm thử bộ cài Windows Setup & Portable (`v3.8.0`)
- **Công cụ:** `scripts/test-windows-installer.ps1`
- **Bộ cài kiểm thử (`3.8.0`):**
  - `KhoDamKeoHAK-Setup-3.8.0.exe` (`SHA-256`: `E94F6FA7A25CBC6C73D82AB00323592862630F5BEA4D404CE3B02DFC75F29B5B`)
  - `KhoDamKeoHAK-Portable-3.8.0.exe` (`SHA-256`: `602584EDCE3DD67B0D4A1D01F124392481A879EC27ED6A94FC365935410711FC`)
- **Kết quả chạy tự động trên Windows (`dist/acceptance/windows-installer-report.json`):**
  - `W01` Silent Clean Install: **PASS** (`mode=new`, sinh `hak-install-id.txt`)
  - `W02` Registry `InstallLocation`: **PARTIAL** (`InstallLocation=`)
  - `W03` Silent Upgrade: **PASS** (`mode=update`, cấp `installId` mới khác bản cũ)
  - `W04` Portable Layout Ready: **PASS** (`KhoDamKeo_DuLieu` được hỗ trợ độc lập theo thư mục chạy exe)
  - `W05` Silent Uninstall & Data Preservation: **PASS** (`rc=0`, `installIdRemoved=True`)
  - `W06` Reinstall After Uninstall: **PASS** (`rc=0`, `mode=new`)
- **Kiểm tra `app.asar` bản `3.8.0` (`dist/win-unpacked/resources/app.asar`):**
  - `version`: `"3.8.0"`
  - `isHakr1Enabled({ packaged: true })`: `false` (O04 production **OFF** theo KHO-D08)
  - `PINNED_SHA256`: `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`
  - `hasTests`: `false`, `hasPriv`: `false`, `totalFiles`: `493`
- **Mục kiểm thử tương tác giao diện NSIS Wizard (UI thủ công):**
  1. Chạy `KhoDamKeoHAK-Setup-3.8.0.exe` có UI -> chọn **Cài mới** -> xác nhận `hak-install-mode.txt = new`.
  2. Chạy đè lên `3.7.1` -> trang `Kiểu cài đặt` mặc định chọn **Cập nhật (giữ dữ liệu hiện có)** -> bấm Next -> xác nhận dữ liệu kho và `installId` mới.
  3. Chạy và bấm **Hủy (Cancel)** giữa wizard -> xác nhận không làm hỏng bản đang cài.

## 2. B01 — Nâng cấp từ Production `3.7.1`
- **Nguồn Production `3.7.1` đã tải & xác minh:**
  - URL: `https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/releases/download/v3.7.1/KhoDamKeoHAK-Setup-3.7.1.exe`
  - **SHA-256 khớp `SHA256SUMS.txt` chính thức:** `4335d258d4cd76ca0bd61c4e2b7a923d9847cdbf63f1a3ad552a7e5aea37782e`
- **Kết quả nâng cấp production đã chạy trước đó (`v3.7.1` -> `8eb283e`):**
  - Kích hoạt thành công `v3.7.1` gốc bằng phản hồi `HAKA4.` + `.haksetup` thật cho MST `0401447476`.
  - Nâng cấp đè bảo toàn `phieuCount: 3/3`, `KHO_CHINH: 135 MT / 66.3 BDMT`, tài khoản `b01admin`, `hak-install-mode.txt = update` và buộc kích hoạt lại theo `installId` mới.
- **Trạng thái đối với bản `3.8.0`:**
  - Bộ cài `KhoDamKeoHAK-Setup-3.8.0.exe` đã sẵn sàng cùng quy trình nâng cấp `3.7.1 -> 3.8.0` trên máy thử cách ly; nếu Chủ sở hữu cần cấp phép lại cho `installId` mới của `3.8.0`, Agent sẽ gửi mã yêu cầu `HAK4.` riêng qua kênh bảo mật (không đưa lên GitHub).
