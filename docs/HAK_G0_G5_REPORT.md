# HAK_KHO_OFFLINE — BÁO CÁO GATE G0–G5 (`3.8.0`)

- **Nhánh:** `feat/v3.3-kho-acceptance`
- **Phiên bản mục tiêu:** `3.8.0` (KHO-D06) | **Production liền trước:** `3.7.1`

| Gate | Điều kiện | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| **G0 — Baseline & Nguồn chuẩn** | Hợp nhất nguồn tiêu chuẩn V3.3, kiểm kê toàn cây + SHA, audit code/quyền, xác minh khóa ghim | **PASS** | `docs/standards/` (30 file), `docs/HAK_REPOSITORY_INVENTORY.json`, `npm run license:verify` PASS (`d30874...7b34a`) |
| **G1 — Triển khai & Bảo mật** | Đa công ty Registry/Context, Lock, Preflight, Task Drain, RBAC, IPC Default-Deny, Backup Manifest V2, Restore Transaction, O04 QA (prod OFF) | **PASS** | `tests/v33-security-ownership.test.js`, `tests/account-reset.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/license.test.js` |
| **G2 — E2E thật & Nghiệp vụ** | Electron E2E `A→B→C→A`, `HAK_LICENSE_CENTER_V2.0_RC1.html` thật ↔ Verifier KHO thật, Golden nghiệp vụ kho + Portable move | **PASS** | `tests/v33-electron-e2e.test.js`, `tests/v33-rc1-real.test.js`, `tests/v33-business-golden.test.js`, `tests/v33-portable-move.test.js`, `npm run verify:flow` |
| **G3 — Bộ cài Windows & Upgrade** | NSIS Setup & Portable `3.8.0`, `W01`–`W06` PASS, NSIS Wizard UI check, nâng cấp thật `3.7.1 -> 3.8.0` (B01) | **PASS** | `W01`–`W06` **6/6 PASS** (`installId` giữ nguyên khi `update`, `W02` PASS); Win32 Wizard `Next/Destination/HakModePage/Back/Cancel->Yes` PASS; Portable `KHO-02` PASS; **B01 `3.7.1 -> 3.8.0` PASS** (giữ nguyên `installId {C380C1AD-...}`, giữ nguyên giấy phép production thật, `3.8.0` EXE mở thẳng vào app) |
| **G4 — Full CI đúng SHA** | Toàn bộ test suite (`npm test` / `test:criteria` / `e2e:kho` / GitHub Actions CI) PASS & rà soát test skipped | **PASS (CI 47630592357)** | `497` tests (`0` FAIL, `2` SKIPPED trên Windows `146022005517` & Linux `146022005674`; `nsis-compile` `146022005666` PASS); `171` ID có test gắn thẻ (`criteria-results-windows` `15979706986`). |
| **G5 — Kiểm định độc lập & Phê duyệt** | KCS độc lập (`docs/evidence/kcs-3.8.0/kcs-independent-review.md`), KCS Windows (`47630592344`), ma trận 210 ID & trình chủ sở hữu PR #50 | **READY FOR OWNER RELEASE DECISION (PR #50)** | Production `v3.8.0` (`f57e2c1`) tách riêng (`Cases: 10, FAIL: 3` tái hiện W01-C2/C3/C4); Ứng viên PR #50 (`87cbea2`) đạt `15/15 PASS` trên Windows; ma trận `173 PASS \| 8 APPROVED EXCEPTION (KHO-D09) \| 22 PARTIAL \| 0 BLOCKED \| 0 FAIL \| 0 GROUP-ONLY \| 2 NOT_RUN \| 5 N/A`; KCS độc lập đã đối chiếu 68 ID + đột biến 8 ID + `git diff src/`. |
