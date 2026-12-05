# HAK_KHO_OFFLINE — BÁO CÁO GATE G0–G5

- **Nhánh:** `feat/v3.3-kho-acceptance`
- **Phiên bản:** `3.7.1`

| Gate | Điều kiện | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| **G0 — Baseline & Nguồn chuẩn** | Hợp nhất nguồn tiêu chuẩn V3.3, kiểm kê toàn cây + SHA, audit code/quyền, xác minh khóa ghim | **PASS** | `docs/standards/` (30 file từ `origin/handoff/v33-consolidated-20261202`), `docs/HAK_REPOSITORY_INVENTORY.json`, `npm run license:verify` PASS (`SHA-256 d30874...7b34a`) |
| **G1 — Triển khai & Bảo mật** | Đa công ty Registry/Context, Lock, Preflight, Task Drain, RBAC, IPC Default-Deny, Backup Manifest V2, Restore Transaction, O04 QA (prod OFF) | **PASS** | `tests/v33-security-ownership.test.js` (6/6 PASS), `tests/account-reset.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/license.test.js` |
| **G2 — E2E thật & Nghiệp vụ** | Electron E2E `A→B→C→A`, `HAK_LICENSE_CENTER_V2.0_RC1.html` thật ↔ Verifier KHO thật, Golden nghiệp vụ kho + Fault injection | **PASS** | `tests/v33-electron-e2e.test.js` PASS, `tests/v33-rc1-real.test.js` PASS, `tests/v33-business-golden.test.js` PASS, `npm run verify:flow` PASS |
| **G3 — Bộ cài Windows & Upgrade** | Đóng gói NSIS Setup x64 & Portable x64 (`-WX`), kiểm tra ASAR sạch không chứa secret/QA bypass, `BUILD_INFO.json`, `SHA256SUMS.txt` | **PARTIAL (QA Ready / B01-B02 Pending Owner)** | Đóng gói `npm run dist` thành công; kiểm tra tự động `license-windows.test.js` PASS. Còn mục tương tác wizard thủ công + nâng cấp với license production thật do chủ sở hữu cấp trên máy đích (Blocker B01/B02) |
| **G4 — Full CI đúng SHA** | Toàn bộ test suite (`npm test`) PASS trên SHA candidate | **PASS** | `npm test` (tổng 345 tests: 340 pass, 0 fail, 5 skip môi trường Linux/OCR tùy chọn) |
| **G5 — Kiểm định độc lập & Phê duyệt** | KCS độc lập thực sự trên đúng SHA & phê duyệt phát hành của Chủ sở hữu | **BLOCKED (B06 / Owner)** | Đã bàn giao hồ sơ `SELF_REVIEW` + đầy đủ artifact/hash để KCS độc lập kiểm định và trình Chủ sở hữu phê duyệt merge/tag/release |
