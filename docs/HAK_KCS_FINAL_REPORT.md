# HAK_KHO_OFFLINE — BÁO CÁO KIỂM ĐỊNH ĐỘC LẬP (KCS FINAL REPORT)

> **Trạng thái kiểm định:** `SELF_REVIEW` (Agent KHO_OFFLINE tự rà soát; **không giả mạo KCS độc lập** theo quy định Mục XIX & B06).  
> Phần kiểm định độc lập thực sự trên đúng SHA candidate và bộ cài cuối cùng đang chờ KCS được Chủ sở hữu chỉ định.

## 1. Phạm vi đã tự kiểm định (SELF_REVIEW)
- **Định danh & An toàn khóa:**
  - Product ID: `com.hakgroup.khodamkeo` (giữ nguyên).
  - App ID: `vn.hak.khodamkeo` (giữ nguyên).
  - Public Key SHA-256: `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (`npm run license:verify` PASS).
  - Không chứa private key, test key production, QA bypass trong bản đóng gói (`enforced({ packaged: true }) === true`, `isHakr1Enabled({ packaged: true }) === false`).
- **Nghiệp vụ kho & Dữ liệu:**
  - Bảo toàn MT, BDMT, độ khô, tiêu hao SX, FIFO/BQ_TT, chứng thư, lưu trữ lô/năm, xuất Excel/PDF.
  - Fault injection `KHO_FAULT_FLUSH` bảo toàn dữ liệu trước/sau lỗi ghi đĩa.
- **Đa công ty & Bảo mật:**
  - Cô lập hoàn toàn DB, Auth, License, Backup giữa các công ty A → B → C → A.
  - IPC default-deny (`chk`, `chkWrite`, `chkAdmin`), chặn `VIEW` ghi dữ liệu, chặn ghi khi license hết hạn giữa phiên.
  - Backup Manifest V2 từ chối restore sai `MST`, sai `productId`, khác `databaseId`.

## 2. Các mục chờ KCS độc lập & Chủ sở hữu (Blocker B01, B02, B05, B06)
1. **B01 (Production License Upgrade):** Cần Chủ sở hữu cấp giấy phép thử production qua issuer chính thức cho máy kiểm thử đích để chạy xác minh nâng cấp từ 3.7.1 lên candidate.
2. **B02 (Windows Interactive Wizard):** Cần người kiểm trên máy Windows thực tế xác nhận các bước tương tác NSIS wizard (Cài mới / Cập nhật / Thay thư mục / Hủy / Repair) và Portable di chuyển vị trí exe.
3. **B05 (O04 Production Cutover):** `HAKR1` hiện để **OFF** trên production; chỉ bật sau khi hoàn tất review wire/trust policy và có phê duyệt riêng.
4. **B06 (KCS độc lập):** KCS độc lập đối chiếu diff, checksum EXE, ASAR và xác nhận trên đúng SHA candidate trước khi merge `main`, tag và publish release.
