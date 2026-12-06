# HAK_KHO_OFFLINE — BÁO CÁO GATE G0–G5 (`3.8.0`)

- **Nhánh:** `feat/v3.3-kho-acceptance`
- **Phiên bản mục tiêu:** `3.8.0` (chính thức theo KHO-D06) | **Production liền trước:** `3.7.1`

| Gate | Điều kiện | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| **G0 — Baseline & Nguồn chuẩn** | Hợp nhất nguồn tiêu chuẩn V3.3, kiểm kê toàn cây + SHA, audit code/quyền, xác minh khóa ghim | **PASS** | `docs/standards/` (30 file), `docs/HAK_REPOSITORY_INVENTORY.json`, `npm run license:verify` PASS (`SHA-256 d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`) |
| **G1 — Triển khai & Bảo mật** | Đa công ty Registry/Context, Lock, Preflight, Task Drain, RBAC, IPC Default-Deny, Backup Manifest V2, Restore Transaction, O04 QA (prod OFF) | **PASS** | `tests/v33-security-ownership.test.js`, `tests/account-reset.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/license.test.js` |
| **G2 — E2E thật & Nghiệp vụ** | Electron E2E `A→B→C→A`, `HAK_LICENSE_CENTER_V2.0_RC1.html` thật ↔ Verifier KHO thật, Golden nghiệp vụ kho + Fault injection | **PASS** | `tests/v33-electron-e2e.test.js` PASS, `tests/v33-rc1-real.test.js` PASS, `tests/v33-business-golden.test.js` PASS, `npm run verify:flow` PASS |
| **G3 — Bộ cài Windows & Upgrade** | Đóng gói `KhoDamKeoHAK-Setup-3.8.0.exe` & `KhoDamKeoHAK-Portable-3.8.0.exe`, kiểm tra ASAR `3.8.0` sạch, chạy `scripts/test-windows-installer.ps1` | **PARTIAL (Tự động PASS / B01-B02 UI chờ chốt)** | `W01, W03, W04, W05, W06` PASS, `W02` PARTIAL (`InstallLocation=`); ASAR `3.8.0` xác nhận `hakr1Packaged=false`, `hasTests=false`, `hasPriv=false`. Mục tương tác wizard NSIS thủ công & nâng cấp `3.7.1 -> 3.8.0` với license production thật do Chủ sở hữu phê duyệt riêng |
| **G4 — Full CI đúng SHA** | Toàn bộ test suite (`npm run acceptance`) PASS trên bản `3.8.0` | **PASS** | `npm run acceptance` (`345` tests: `340` pass, `0` fail, `5` skipped môi trường Linux/OCR tùy chọn) |
| **G5 — Kiểm định độc lập & Phê duyệt** | KCS độc lập (`kcs-verifier`) kiểm định trên đúng SHA `3.8.0` & trình Chủ sở hữu phê duyệt phát hành | **IN PROGRESS / PENDING OWNER** | Đang kích hoạt `kcs-verifier` độc lập trên commit SHA `3.8.0` cuối cùng; không tự merge `main`, tag, sign hay publish (KHO-D07) |
