# HAK_KHO_OFFLINE — BÁO CÁO TUÂN THỦ TIÊU CHUẨN V3.3 (CONFORMANCE REPORT)

- **Phiên bản mục tiêu:** `3.8.0` (chỉ đạo KHO-D06) | **Production liền trước:** `3.7.1`
- **Product ID:** `com.hakgroup.khodamkeo` | **App ID:** `vn.hak.khodamkeo`
- **Public Key Fingerprint (SHA-256):** `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`

## 1. Tuân thủ Bất biến riêng KHO
- Giữ nguyên `Electron + SQLite WASM (sql.js, schema 2)`, không ép đổi engine.
- Giữ nguyên công thức MT, BDMT, độ khô, tiêu hao SX (`klGo * (1 - th)`), FIFO / BQ_TT, chứng thư `ChungThu`, lưu trữ `LuuTru`, OCR tiếng Việt (`tesseract.js`), đồng bộ Web App.
- Giữ nguyên đường dẫn legacy `%APPDATA%\kho-dam-keo-hak\DuLieu\kho.sqlite` và Portable `KhoDamKeo_DuLieu`.

## 2. Tuân thủ Kiến trúc Đa công ty & Bảo mật (V3.3)
- **Company Registry & Context (`src/company-registry.js`, `src/main.js`):** Mỗi công ty có `companyId`, `databaseId` (UUID), canonical MST 10/13 số (không gộp chi nhánh), kiểm tra chồng lấn đường dẫn, hỗ trợ `TOMBSTONE` và phục hồi `LKG`.
- **Preflight & Khóa liên tiến trình (`src/preflight.js`, `src/process-lock.js`):** Kiểm tra file, integrity, schema, MST và `databaseId` trước khi mở `Store`; chặn 2 tiến trình ghi cùng thư mục dữ liệu; không tự tạo kho trắng khi mất ổ đĩa ngoài.
- **Task Drain (`src/task-registry.js`):** Quản lý tác vụ theo `contextGeneration`; từ chối callback muộn sau chuyển công ty (`STALE_CONTEXT_REJECTED`).
- **RBAC & IPC Default-Deny (`src/account.js`, `src/install-admin.js`, `src/main.js`):** Phân quyền `ADMIN` / `ENTRY` / `VIEW`, bảo vệ admin cuối (`LAST_ADMIN_PROTECTED`), `stepUpVerify`, `InstallAdmin` cô lập không truy cập dữ liệu nghiệp vụ công ty, kiểm tra hạn giấy phép giữa phiên (`LICENSE_EXPIRED_MID_SESSION`).

## 3. Tuân thủ License V1.1 & O04 Recovery
- Giao thức HAK V4 (`HAK4`/`HAKA4`/`.haksetup`), kiểm tra chữ ký Ed25519 + X25519 + AES-256-GCM, chống lùi đồng hồ (`clock.json` + `meta.dongHoCuoi`, `CLOCK_TOL = 86400`), cảnh báo sớm hết hạn.
- O04 Recovery (`src/license/recovery-o04.js`): triển khai cho QA (`HAKR1`/`HAKRA1`), **production (`packaged: true`) luôn OFF** theo chỉ đạo O04; giữ nguyên đường khôi phục V4 hiện hành.

## 4. Tuân thủ Backup Manifest V2 & Giao dịch Restore
- `src/saoluu.js` & `src/db.js`: Manifest V2 (`productId`, `mst`, `databaseId`, `schemaVersion`, `provenance`, SHA-256 từng tệp), `verifyRestoreBinding` từ chối khác MST / productId / databaseId, restore journal (`PREFLIGHT → STAGING → VERIFY → COMMIT → POST_CHECK`), bảo toàn auth/license/clock.

## 5. Trạng thái Hậu kiểm & Ứng viên PR #50 (`claude/kho-postrelease-3.8.0` @ `88acf16`)
- **CI (`47638665393`):** `test-build` (Windows `146047739402`), `criteria-linux` (Linux `146047739133`), `nsis-compile` (`146047739361`) đều **SUCCESS** (`503` tests, `0` FAIL, `2` SKIP; `175` IDs).
- **KCS Windows (`47638665341`):** Ứng viên đạt **W01-W06**, **15/15 Install cases (strict)**, `kho-real-e2e.json` **92/92 PASS**, nâng cấp `3.7.1 -> ứng viên` **SUCCESS** (Setup `a14a400a...`, Portable `0e055534...`); tách biệt hoàn toàn với kết quả production `v3.8.0` (`Cases: 10, FAIL: 3` tái hiện W01-C2/C3/C4).
- **TC-31, LC-48, TC-17, TC-69, TC-35, KHO-24:** Đã hoàn thiện và xác nhận `CONFIRMED PASS` bởi KCS độc lập (`docs/evidence/kcs-3.8.0/kcs-independent-review.md`).
- **Ma trận 210 tiêu chí:** `179 PASS | 8 APPROVED EXCEPTION (KHO-D09) | 18 PARTIAL | 0 BLOCKED | 0 FAIL | 0 GROUP-ONLY | 0 NOT_RUN | 5 N/A`. KCS độc lập hoàn thành tại `docs/evidence/kcs-3.8.0/kcs-independent-review.md`.
