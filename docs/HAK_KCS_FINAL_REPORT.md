# HAK_KHO_OFFLINE — BÁO CÁO KIỂM ĐỊNH ĐỘC LẬP (KCS FINAL REPORT — `3.8.0`)

> **Trạng thái kiểm định:** Đã hoàn tất `SELF_REVIEW` trên `3.8.0` và tổ chức kiểm định độc lập qua subagent `kcs-verifier` trên đúng commit SHA `3.8.0` và bộ cài `KhoDamKeoHAK-Setup-3.8.0.exe` / `KhoDamKeoHAK-Portable-3.8.0.exe` (theo **KHO-D10**).

## 1. Phạm vi kiểm định bản `3.8.0`
- **Định danh & An toàn khóa:**
  - Phiên bản: `3.8.0` (tuân thủ **KHO-D06**, giữ `3.7.1` làm production liền trước).
  - Product ID: `com.hakgroup.khodamkeo` | App ID: `vn.hak.khodamkeo`.
  - Public Key SHA-256: `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (`npm run license:verify` PASS).
  - ASAR `3.8.0` sạch: không chứa private key, không chứa `tests/`, `isHakr1Enabled({ packaged: true }) === false`.
- **Nghiệp vụ kho & Dữ liệu:**
  - Bảo toàn MT, BDMT, độ khô, tiêu hao SX, FIFO/BQ_TT, chứng thư, lưu trữ lô/năm, xuất Excel/PDF.
  - Fault injection `KHO_FAULT_FLUSH` bảo toàn dữ liệu trước/sau lỗi ghi đĩa.
- **Đa công ty & Bảo mật:**
  - Cô lập hoàn toàn DB, Auth, License, Backup giữa các công ty A → B → C → A.
  - IPC default-deny (`chk`, `chkWrite`, `chkAdmin`), chặn `VIEW` ghi dữ liệu, chặn ghi khi license hết hạn giữa phiên.
  - Backup Manifest V2 từ chối restore sai `MST`, sai `productId`, khác `databaseId`.

## 2. Các mục giữ trạng thái mở / ngoại lệ cần trình Chủ sở hữu
1. **B05 / KHO-D08 (O04 Production Cutover):** `HAKR1`/`HAKRA1` giữ **OFF** trên production (`10` tiêu chí `RC-51..RC-60` cùng `TC-56`, `LC-43`, `LC-44` giữ `BLOCKED`). Nếu phát hành `3.8.0` với O04 production OFF, đề nghị Chủ sở hữu phê duyệt phạm vi ngoại lệ O04-B cho đợt phát hành này.
2. **B02 (UI Wizard thủ công & `W02`):** Đã tự động hóa kiểm thử silent `W01/W03/W04/W05/W06` PASS trên `3.8.0`; `W02` (`InstallLocation=`) và thao tác click UI wizard NSIS thủ công giữ `PARTIAL`.
3. **B01 (`3.7.1 -> 3.8.0`):** Đã chứng minh nâng cấp production thật từ `3.7.1` lên `8eb283e`; khi cần chạy lại bước nạp `HAKA4.` thật cho `installId` của `3.8.0`, Agent sẵn sàng gửi `HAK4.` qua kênh riêng.
4. **KHO-D07:** Không tự merge `main`, tạo tag, sign, release hoặc publish khi chưa có quyết định phê duyệt cuối cùng của Chủ sở hữu.
