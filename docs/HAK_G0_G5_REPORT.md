# HAK_KHO_OFFLINE — BÁO CÁO GATE G0–G5 (`3.8.0`)

- **Nhánh:** `feat/v3.3-kho-acceptance`
- **Phiên bản mục tiêu:** `3.8.0` (KHO-D06) | **Production liền trước:** `3.7.1`

| Gate | Điều kiện | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| **G0 — Baseline & Nguồn chuẩn** | Hợp nhất nguồn tiêu chuẩn V3.3, kiểm kê toàn cây + SHA, audit code/quyền, xác minh khóa ghim | **PASS** | `docs/standards/` (30 file), `docs/HAK_REPOSITORY_INVENTORY.json`, `npm run license:verify` PASS (`d30874...7b34a`) |
| **G1 — Triển khai & Bảo mật** | Đa công ty Registry/Context, Lock, Preflight, Task Drain, RBAC, IPC Default-Deny, Backup Manifest V2, Restore Transaction, O04 QA (prod OFF) | **PASS** | `tests/v33-security-ownership.test.js`, `tests/account-reset.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/license.test.js` |
| **G2 — E2E thật & Nghiệp vụ** | Electron E2E `A→B→C→A`, `HAK_LICENSE_CENTER_V2.0_RC1.html` thật ↔ Verifier KHO thật, Golden nghiệp vụ kho + Portable move | **PASS** | `tests/v33-electron-e2e.test.js`, `tests/v33-rc1-real.test.js`, `tests/v33-business-golden.test.js`, `tests/v33-portable-move.test.js`, `npm run verify:flow` |
| **G3 — Bộ cài Windows & Upgrade** | NSIS Setup & Portable `3.8.0`, `W01`–`W06` PASS, NSIS Wizard UI check, nâng cấp thật `3.7.1 -> 3.8.0` (B01) | **PASS** | `W01`–`W06` **6/6 PASS** (`installId` giữ nguyên khi `update`, `W02` PASS); Win32 Wizard `Next/Destination/HakModePage/Back/Cancel->Yes` PASS; Portable `KHO-02` PASS; **B01 `3.7.1 -> 3.8.0` PASS** (giữ nguyên `installId {C380C1AD-...}`, giữ nguyên giấy phép production thật, `3.8.0` EXE mở thẳng vào app) |
| **G4 — Full CI đúng SHA** | Toàn bộ test suite (`npm test` / GitHub Actions CI) PASS & rà soát 5 test skipped | **PASS** | `346` tests: `341` PASS, `0` FAIL, `5` SKIPPED (`docs/HAK_SKIPPED_TESTS_REPORT.md`); GitHub Actions Run `47603573107` (`completed / success`) |
| **G5 — Kiểm định độc lập & Phê duyệt** | KCS (`kcs-verifier` + ChatGPT giám sát kỹ thuật KHO-D10), ngoại lệ KHO-D09, O07 & O08 phát hành `v3.8.0` | **PASS (RELEASED v3.8.0)** | 8 ngoại lệ O04-B duyệt theo **KHO-D09** (`APPROVED EXCEPTION / DEFERRED`); `kcs-verifier` PASS WITH O04-B EXCEPTIONS; chủ sở hữu phân quyền & ChatGPT xác nhận `main` (`f57e2c1`), tag `v3.8.0`, workflow `47607620266` và Release `v3.8.0` (`SHA256SUMS.txt` khớp 2 EXE). |
