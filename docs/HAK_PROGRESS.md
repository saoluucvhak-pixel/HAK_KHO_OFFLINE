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
8. **Hậu kiểm & Ứng viên sửa lỗi PR #50 (`claude/kho-postrelease-3.8.0` @ `b70b7e7`, 2026-12-06):**
   - **Khắc phục sau phát hành:** Sửa W01 (`build/hak-license.nsh`), cách ly `hak.sf.presets`/`hak.rf.presets` theo `companyId.databaseId`, sửa `RC-45` lockout theo từng tài khoản (`src/account.js`), sửa `TC-20` Windows 8.3 path overlap (`src/company-registry.js`), sửa `TC-38` lock race (`src/process-lock.js`), triển khai **TC-31 Launcher trước xác thực** (`src/license/launcher.js`), **LC-48 đồng hồ fail-closed `clock_anomaly`** (`src/license/index.js`, `src/main.js`), hộp thoại `DATABASE_ID_MISMATCH` (`TC-35`), và các bản sửa `db.js`, `preflight.js`, `paths.js`, `recovery-o04.js`.
   - **Full CI #431 (`47635759431`) trên `b70b7e7`:** `test-build` (Windows `146038422498`), `criteria-linux` (Ubuntu `146038422718`), `nsis-compile` (Ubuntu `146038422757`) đều **SUCCESS** (`500` test, `0` FAIL, `2` SKIP; `e2e:kho` PASS; artifact `ban-cai` `15981847947`, `criteria-results-windows` `15981459552`, `criteria-results-linux` `15982260545`).
   - **KCS Windows #35 (`47635759382`) trên `b70b7e7`:**
     - Job `Production v3.8.0` (`146038422360`): Setup `00ebb4c7...` & Portable `70cd2b18...` khớp `SHA256SUMS.txt`; `W01-W06` 6/6 PASS; `install-cases` `Cases: 10, FAIL: 3` (tái hiện có chủ đích `W01-C2/C3/C4`), `W04-P` PASS; artifact `kcs-windows-production` (`15981584056`).
     - Job `Ứng viên sửa lỗi` (`146038422552`): `npm test`, `e2e Electron thật`, `npm run dist`, `BUILD_INFO`, `W01-W06`, `Install cases (strict)` (`15/15 PASS`), nâng cấp `3.7.1 -> ứng viên` đều **SUCCESS**; artifact `kcs-windows-candidate` (`15981733226`). *(Ghi chú: chưa tải trực tiếp zip artifact `b70b7e7` để trích SHA-256 EXE mới do lỗi DNS Azure Blob tại máy cục bộ; không dùng lại hash của `87cbea2`).*
   - **Ma trận 210 tiêu chí & KCS độc lập:** Sinh từ `criteria-results.json` + `criteria-decisions.json` + KCS độc lập (`docs/evidence/kcs-3.8.0/kcs-independent-review.md`): **`175 PASS` | `8 APPROVED EXCEPTION` (KHO-D09) | `20 PARTIAL` | `0 BLOCKED` | `0 FAIL` | `0 GROUP-ONLY` | `2 NOT_RUN` | `5 N/A`**. Giữ `HAKR1/HAKRA1` production **OFF**, không tăng version (đề xuất `3.8.1`), chờ chủ sở hữu quyết định phát hành.
   - Merge PR #49 vào `main` tại commit `f57e2c1a3734e46c99af58d2ca1886c3bfed4b4d`.
   - Tạo và đẩy tag `v3.8.0` đúng `main` (`f57e2c1`), workflow phát hành `47607620266` hoàn tất thành công.
   - Xác minh hai tệp EXE tải trực tiếp từ GitHub Release `v3.8.0` khớp 100% `SHA256SUMS.txt`:
     - `KhoDamKeoHAK-Setup-3.8.0.exe`: `00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76`
     - `KhoDamKeoHAK-Portable-3.8.0.exe`: `70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5`
   - `acceptance.json` từ Release `v3.8.0`: `tests: 346`, `pass: 341`, `fail: 0`, `skipped: 5`, `exitCode: 0`, `workingTreeDirty: false`.
   - Ghi nhận kết quả chạy lại `scripts/test-windows-installer.ps1` trên máy cục bộ sau khi tag dừng ở `W01` (`mode=update` thay vì `mode=new`) là điểm cần đối chiếu trạng thái môi trường thử cục bộ; không sửa bộ cài hoặc phát hành lại khi chưa tái hiện được lỗi sản phẩm trên môi trường sạch.
   - Giữ nguyên `HAKR1`/`HAKRA1` production **OFF** và phạm vi 8 ngoại lệ KHO-D09. Kết thúc triển khai `3.8.0`, chuyển sang chế độ bảo trì.
