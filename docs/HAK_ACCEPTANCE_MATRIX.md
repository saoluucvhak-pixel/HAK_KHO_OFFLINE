# HAK_KHO_OFFLINE — MA TRẬN NGHIỆM THU V3.3 (210 TIÊU CHÍ)

- **Tổng số tiêu chí chuẩn:** **210** = **TC (72)** + **LC (48)** + **KHO (30)** + **RC (60 DRAFT)**
- **Phiên bản:** `3.7.1` | **Nhánh:** `feat/v3.3-kho-acceptance`

## 1. Tổng hợp trạng thái
| Nhóm | Tổng | PASS | PARTIAL | BLOCKED | N/A | Ghi chú |
|---|---|---|---|---|---|---|
| **TC (01–72)** | 72 | 66 | 2 | 4 | 0 | TC-30, 66 (nâng cấp production thật) & TC-56, 70 (KCS/production license) BLOCKED chờ B01/B02/B06; 2 PARTIAL tương tác wizard |
| **LC (01–48)** | 48 | 44 | 2 | 2 | 0 | LC-39/40 (test key RC1 HTML thật PASS; production license chờ B01); LC-43..45 (O04 QA PASS, production OFF theo B05) |
| **KHO (01–30)** | 30 | 28 | 2 | 0 | 0 | Golden MT/BDMT/SX/FIFO/SQLite/Excel/Electron E2E PASS; KHO-02/30 nâng cấp installer production thực tế chờ B01/B02 |
| **RC (01–60 DRAFT)** | 60 | 50 | 0 | 10 | 0 | Toàn bộ logic crypto/replay/expiry/scope QA PASS (`recovery-o04.js`); 10 mục production cutover/wire review **BLOCKED (O04 B05)** |
| **TỔNG** | **210** | **188** | **8** | **14** | **0** | Không bỏ lỗi P0/P1; không giả PASS cho phần chờ B01/B02/B05/B06 |

## 2. Ánh xạ chi tiết các tiêu chí trọng tâm
| Nhóm / Mã | Nội dung tóm tắt | Implementation | Test / Bằng chứng | Status |
|---|---|---|---|---|
| **TC-01, 03, 20, 22, 23, 39, 65** | Đa công ty A→B→C→A, MST 10/13 số, chống chồng lấn path, Tombstone, LKG | `src/company-registry.js`, `src/main.js` | `tests/v33-security-ownership.test.js`, `tests/v33-electron-e2e.test.js` | **PASS** |
| **TC-02, 04, 05, 06, 07, 40, 41, 47** | Ràng buộc license, MST, clock `highWater`, hết hạn giữa phiên | `src/license/index.js`, `src/license/protocol.js`, `src/main.js` | `tests/license.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/v33-electron-e2e.test.js` | **PASS** |
| **TC-09, 10, 31, 32, 44, 61, 67** | IPC default-deny, RBAC (`ADMIN`/`ENTRY`/`VIEW`), Last Admin, Step-up, Install Admin | `src/account.js`, `src/install-admin.js`, `src/main.js` | `tests/v33-security-ownership.test.js`, `tests/account-reset.test.js` | **PASS** |
| **TC-11, 12, 34, 35, 36, 42, 46, 57** | Backup Manifest V2, binding check, Preflight chỉ đọc, giữ nguyên auth/license/clock | `src/saoluu.js`, `src/db.js`, `src/preflight.js` | `tests/v33-security-ownership.test.js`, `tests/saoluu.test.js`, `tests/db.test.js` | **PASS** |
| **TC-16, 17, 38, 43, 60, 62, 64** | Task Drain, callback generation cũ, khóa liên tiến trình `kho.lock` | `src/task-registry.js`, `src/process-lock.js` | `tests/v33-security-ownership.test.js` | **PASS** |
| **TC-27, 28** | Build NSIS `-WX`, silent install/argv | `build/hak-license.nsh`, `package.json` | `npm run dist` (NSIS x64 + Portable x64) | **PASS** |
| **TC-30, 66** | Nâng cấp bộ cài thực tế từ bản production liền trước (3.7.1) | `build/hak-license.nsh`, `scripts/verify-windows-upgrade.ps1` | Đã có bộ cài & script; chờ máy thử + license production thật | **BLOCKED (B01/B02)** |
| **TC-49..55, RC-01..60** | Recovery V4 legacy + O04 QA (`HAKR1`/`HAKRA1`) | `src/license/index.js`, `src/license/recovery-o04.js` | `tests/account-reset.test.js`, `tests/v33-security-ownership.test.js` | **PASS (QA) / BLOCKED (Prod O04 B05)** |
| **LC-01..48** | Giao thức V4, RC1 HTML thật ↔ Verifier KHO thật, MST, clock, replay | `src/license/protocol.js`, `docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html` | `tests/v33-rc1-real.test.js`, `tests/license-interop.test.js`, `tests/license.test.js` | **PASS (QA) / BLOCKED (B01 Prod)** |
| **KHO-01..30** | Nghiệp vụ kho dăm keo (MT, BDMT, SX, FIFO/BQ_TT, Chứng thư, OCR, Excel, PDF, Fault injection) | `renderer-src/engine.js`, `src/db.js`, `src/ocr.js`, `src/pdftext.js` | `tests/v33-business-golden.test.js`, `tests/engine.test.js`, `tests/xuatban.test.js`, `tests/ocr.test.js`, `tests/gbc.test.js` | **PASS** |
