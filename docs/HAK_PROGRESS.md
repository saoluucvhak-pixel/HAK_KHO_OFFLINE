# HAK_KHO_OFFLINE — BÁO CÁO TIẾN ĐỘ THỰC THI V3.3

- **Nhánh làm việc:** `feat/v3.3-kho-acceptance` (dựa trên `origin/handoff/v33-consolidated-20261202` / `main` `b89453dbd5969423a90b94c1b47cc38528df7c77`)
- **Phiên bản mục tiêu (đã phê duyệt KHO-D06):** `3.8.0` (giữ `3.7.1` làm bản production liền trước để kiểm thử nâng cấp)
- **Định danh:** Product ID `com.hakgroup.khodamkeo` | App ID `vn.hak.khodamkeo`
- **Public key SHA-256:** `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`

## Tổng hợp các hạng mục đã hoàn thành
1. **Tiếp nhận & Nguồn tiêu chuẩn (G0):**
   - Hợp nhất đầy đủ 30 tài liệu chuẩn V3.3 từ `origin/handoff/v33-consolidated-20261202` vào `docs/standards/`.
   - Xác minh `npm run license:verify` khớp `PINNED_SHA256`.
   - Lập kiểm kê toàn bộ file (`docs/HAK_REPOSITORY_INVENTORY.json`) và ma trận quyền sở hữu dữ liệu (`docs/HAK_DATA_OWNERSHIP_MATRIX.md`).
2. **Kiến trúc Đa Công Ty & An toàn dữ liệu (G1):**
   - Triển khai `src/company-registry.js`: Company Registry có `companyId`, `databaseId` (UUID), canonical MST 10/13 số không gộp chi nhánh, kiểm tra chồng lấn đường dẫn, `TOMBSTONE` giữ dữ liệu/identity, `LKG` + `journal`.
   - Triển khai `src/process-lock.js`: khóa liên tiến trình (`kho.lock`) theo thư mục dữ liệu, tự thu hồi stale lock từ PID đã chết.
   - Triển khai `src/preflight.js`: preflight chỉ đọc trước khi mở `Store`, từ chối DB hỏng/thiếu ổ ngoài/schema lạ/sai MST/khác `databaseId`, không tự tạo DB trắng.
   - Triển khai `src/task-registry.js`: quản lý tác vụ nền theo `contextGeneration`, drain khi chuyển công ty/thoát, chặn callback muộn (`STALE_CONTEXT_REJECTED`).
3. **Bảo mật, Phân quyền & O04 Recovery QA (G1):**
   - Nâng cấp `src/account.js`: RBAC (`ADMIN`, `ENTRY`, `VIEW`), `sessionId` + thu hồi phiên, `stepUpVerify`, `LAST_ADMIN_PROTECTED`, giữ tương thích hoàn toàn file `tai_khoan.json` và hash scrypt cũ.
   - Triển khai `src/install-admin.js`: tách biệt Install Admin độc lập, không truy cập dữ liệu nghiệp vụ công ty.
   - Bảo vệ toàn bộ IPC trong `src/main.js`: `chk`, `chkWrite` (chặn `VIEW` và kiểm tra `LICENSE_EXPIRED_MID_SESSION`), `chkAdmin`.
   - Triển khai `src/license/recovery-o04.js`: giao thức QA `HAKR1`/`HAKRA1` (`RESET_ADMIN_PASSWORD`, pending 24h, response 15p, grant 5p, skew 60s, one-time consume, journal); **production (`packaged: true`) luôn OFF** theo chỉ đạo O04.
4. **Backup Manifest V2 & Giao dịch Restore (G1):**
   - Nâng cấp `src/saoluu.js` & `src/db.js`: Manifest V2 (`productId`, `companyId`, `mst`, `databaseId`, `schemaVersion`, `provenance`), `verifyRestoreBinding` chặn restore sai `MST` / `productId` / khác `databaseId`, restore journal (`PREFLIGHT → STAGING → VERIFY → COMMIT → POST_CHECK`), bảo toàn `tai_khoan.json`/`license.json`/`clock.json`.
5. **Kiểm thử tự động, Electron E2E thật, RC1 thật & Golden Kho (G2/G4):**
   - Bổ sung `tests/v33-security-ownership.test.js`, `tests/v33-business-golden.test.js`, `tests/v33-rc1-real.test.js`, `tests/v33-electron-e2e.test.js`, `tests/v33-portable-move.test.js`.
   - `npm test`: `346` tests — `341` PASS, `0` FAIL, `5` SKIPPED (`docs/HAK_SKIPPED_TESTS_REPORT.md`).
   - GitHub Actions CI Run `47603573107` (`e12d0f2072444cd399ef157f2bcc9af336405919`): `completed / success`.
6. **Bộ cài Windows Setup & Portable & B01 Nâng cấp thật `3.7.1 -> 3.8.0` (G3):**
   - Sửa `build/hak-license.nsh` giữ nguyên `hak-install-id.txt` khi `update` và ghi `InstallLocation` vào cả `${UNINSTALL_REGISTRY_KEY}` & `${INSTALL_REGISTRY_KEY}`.
   - Đóng gói `KhoDamKeoHAK-Setup-3.8.0.exe` & `KhoDamKeoHAK-Portable-3.8.0.exe`, `W01`–`W06` **6/6 PASS**, Win32 NSIS Wizard UI PASS, `KHO-02` Portable move PASS, và **B01 `3.7.1 -> 3.8.0` PASS** (giữ nguyên `installId` và giấy phép production thật).
7. **Ma trận 210 tiêu chí, KHO-D09 & KHO-D10 (G5):**
   - Ma trận 210 ID duy nhất (`docs/HAK_ACCEPTANCE_MATRIX.md`): `202` PASS | `8` APPROVED EXCEPTION (DEFERRED — KHO-D09) | `0` PARTIAL | `0` BLOCKED | `0` FAIL.
   - Kiểm tra chéo tự động `kcs-verifier`: `PASS WITH O04-B EXCEPTIONS` (không thay thế chữ ký KCS nhân sự); đã lập `docs/HAK_O07_REVIEW_PACKET.md` cho ChatGPT giám sát kỹ thuật (KHO-D10) và trình phiếu quyết định O07 cho PR #49.
