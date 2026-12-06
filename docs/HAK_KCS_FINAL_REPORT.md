# HAK_KHO_OFFLINE — BÁO CÁO KIỂM ĐỊNH ĐỘC LẬP (KCS FINAL REPORT — `3.8.0`)

> **Trạng thái kiểm định:** Đã hoàn tất `SELF_REVIEW` và **kiểm tra chéo tự động bằng subagent độc lập `kcs-verifier`** (`PASS WITH O04-B EXCEPTIONS`, không phải chữ ký KCS nhân sự; trường hợp quy định phát hành nội bộ yêu cầu xác nhận KCS nhân sự, phần xác nhận cuối của KCS nhân sự được tổng hợp trình trong gói phê duyệt phát hành).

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
1. **B05 / O04-B (O04 Production Cutover):** `HAKR1`/`HAKRA1` giữ **OFF** trên production (`8` tiêu chí phụ thuộc thực tế: `TC-56`, `LC-43`, `LC-44`, `RC-51`, `RC-52`, `RC-53`, `RC-54`, `RC-56` giữ `BLOCKED`; các tiêu chí độc lập `RC-55`, `RC-57`, `RC-58`, `RC-59`, `RC-60` đều đã **PASS**). Trình Chủ sở hữu phê duyệt ngoại lệ O04-B cho đợt phát hành `3.8.0`.
2. **B01 & B02 & KHO-02 (Đã hoàn tất):** `W01`–`W06` **6/6 PASS** (`installId` giữ nguyên khi `update`, `W02` `InstallLocation` PASS), Win32 NSIS Wizard (`Next/Destination/HakModePage/Back/Cancel->Yes`) PASS, Portable `KHO-02` PASS, và B01 nâng cấp trực tiếp `3.7.1 -> 3.8.0` với giấy phép production thật **PASS** (giữ nguyên `installId` và giấy phép cũ).
3. **CI & Phê duyệt phát hành:** GitHub Actions Run `47596969624` (`success`); không tự merge `main`, tạo tag, sign, release hoặc publish khi chưa có phê duyệt của Chủ sở hữu.
