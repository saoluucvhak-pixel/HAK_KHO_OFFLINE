# HAK_KHO_OFFLINE — MA TRẬN NGHIỆM THU V3.3 (210 TIÊU CHÍ)

- **Tổng số tiêu chí chuẩn:** **210** = **TC (72)** + **LC (48)** + **KHO (30)** + **RC (60 DRAFT)**
- **Phiên bản mục tiêu:** `3.8.0` (phê duyệt theo **KHO-D06**) | **Production liền trước:** `3.7.1`
- **Nhánh:** `feat/v3.3-kho-acceptance`

## 1. Tổng hợp trạng thái trên phiên bản `3.8.0`
| Nhóm | Tổng | PASS | PARTIAL | BLOCKED | N/A | Ghi chú |
|---|---:|---:|---:|---:|---|---|
| **TC (01–72)** | 72 | 67 | 3 | 2 | 0 | `TC-70` (kiểm tra ASAR `3.8.0`, khóa ghim, `hakr1Packaged=false`) PASS; `TC-27/28 (wizard/W02)`, `TC-30`, `TC-66` PARTIAL; `TC-56` BLOCKED (O04 B05) |
| **LC (01–48)** | 48 | 44 | 2 | 2 | 0 | `LC-39, LC-40` E2E RC1 HTML thật PASS (test key), bản cài Windows production `3.8.0` PARTIAL; `LC-43..45` QA PASS, production OFF theo KHO-D08 (**BLOCKED O04 B05**) |
| **KHO (01–30)** | 30 | 28 | 2 | 0 | 0 | Golden MT/BDMT/SX/FIFO/SQLite/Excel/Electron E2E PASS; `KHO-02` (di chuyển Portable có dữ liệu thực), `KHO-30` (đối chiếu tổng thể nâng cấp `3.7.1 -> 3.8.0`) PARTIAL |
| **RC (01–60 DRAFT)** | 60 | 50 | 0 | 10 | 0 | Toàn bộ logic crypto/replay/expiry/scope QA PASS (`recovery-o04.js`); 10 mục `RC-51..RC-60` giữ **BLOCKED (O04 B05 / KHO-D08)** |
| **TỔNG** | **210** | **189** | **7** | **14** | **0** | Không tự chuyển BLOCKED O04 thành PASS/DEFERRED; giữ nguyên phân loại trung thực theo KHO-D08 |

## 2. Danh sách chi tiết 22 tiêu chí chưa PASS từ checkpoint `8eb283e` & trạng thái trên `3.8.0`

### A. 12 tiêu chí ngoài nhóm `RC-51..60`
| STT | Mã | Nội dung tiêu chí | Trạng thái `8eb283e` | Trạng thái `3.8.0` | Căn cứ & Hành động |
|---:|---|---|---|---|---|
| 1 | **TC-27** | Build NSIS `-WX` & tương tác wizard NSIS | PARTIAL | **PARTIAL** | Build NSIS `-WX` PASS; kiểm tra tương tác UI wizard thủ công (Cancel/Back/Chọn thư mục) chờ xác nhận trực quan trên UI Windows |
| 2 | **TC-28** | Silent install/argv/log & Registry `InstallLocation` | PARTIAL | **PARTIAL** | `scripts/test-windows-installer.ps1` `W01/W03/W05/W06` PASS trên `3.8.0`; `W02` Registry `InstallLocation` ghi nhận trống (`InstallLocation=`) |
| 3 | **TC-30** | Windows sạch: new/update/uninstall/reinstall | BLOCKED | **PARTIAL** | `W01, W03, W05, W06` trên `KhoDamKeoHAK-Setup-3.8.0.exe` PASS tự động; phần UI tương tác thủ công & kích hoạt license sau nâng cấp trên `3.8.0` chưa chạy |
| 4 | **TC-56** | E2E app và CapPhep chính thức cho recovery O04 | BLOCKED | **BLOCKED (KHO-D08)** | HAKR1/HAKRA1 production giữ **OFF** theo quyết định KHO-D08 (`isHakr1Enabled({ packaged: true }) === false`) |
| 5 | **TC-66** | Nâng cấp bộ cài thực từ bản production liền trước (`3.7.1`) | BLOCKED | **PARTIAL (B01 `3.8.0`)** | Đã xác minh nâng cấp thực với `HAKA4.` thật từ `v3.7.1` lên `8eb283e` (`135 MT / 66.3 BDMT` nguyên vẹn); cần xác nhận lại luồng nâng cấp trực tiếp `3.7.1 -> 3.8.0` với giấy phép production nếu Chủ sở hữu yêu cầu |
| 6 | **TC-70** | Build QA và production (khóa ghim, không bypass) | BLOCKED | **PASS** | Đã giải nén & kiểm tra `dist/win-unpacked/resources/app.asar` bản `3.8.0`: `version=3.8.0`, `hakr1Packaged=false`, `hasTests=false`, `hasPriv=false`, `PINNED_SHA256=d30874...7b34a` |
| 7 | **LC-39** | E2E CapPhep ↔ app bằng test key & production tách biệt | PARTIAL | **PARTIAL** | `tests/v33-rc1-real.test.js` (RC1 HTML thật ↔ verifier KHO) PASS; phần production tách biệt trên `3.8.0` chờ cấp phép kiểm thử `3.8.0` |
| 8 | **LC-40** | Chrome/Edge Web Crypto, reload/mất storage/bản cài Windows | PARTIAL | **PARTIAL** | WebCrypto trên Electron Chromium PASS (`v33-rc1-real.test.js`); phần bản cài Windows `3.8.0` với issuer thật chờ B01 `3.8.0` |
| 9 | **LC-43** | Từ chối `HAKA4` thường đưa vào recovery O04 | BLOCKED | **BLOCKED (KHO-D08)** | Logic QA trong `recovery-o04.js` + `v33-security-ownership.test.js` PASS; production O04 OFF theo KHO-D08 |
| 10 | **LC-44** | Từ chối chéo scope Install Admin ↔ Company Admin O04 | BLOCKED | **BLOCKED (KHO-D08)** | Logic QA trong `recovery-o04.js` + `v33-security-ownership.test.js` PASS; production O04 OFF theo KHO-D08 |
| 11 | **KHO-02** | Setup và Portable (đổi vị trí exe không mất dữ liệu) | PARTIAL | **PARTIAL** | `W04` layout `KhoDamKeo-Portable-3.8.0.exe` (`KhoDamKeo_DuLieu`) PASS; cần xác nhận thực tế người dùng di chuyển thư mục Portable có dữ liệu thật |
| 12 | **KHO-30** | Đối chiếu tổng thể giao dịch, MT/BDMT trước/sau nâng cấp | PARTIAL | **PARTIAL** | Đã đối chiếu nâng cấp `3.7.1 -> 8eb283e` (`3/3` phiếu, `135 MT / 66.3 BDMT`); chờ đối chiếu tương đương trên bản `3.8.0` khi nghiệm thu B01/chứng từ thật |

### B. 10 tiêu chí `RC-51..RC-60` (Phụ thuộc O04-B Production Cutover — KHO-D08)
Toàn bộ 10 tiêu chí `RC-51` đến `RC-60` giữ nguyên trạng thái **BLOCKED (O04-B Production Cutover / KHO-D08)** theo chỉ đạo giữ `HAKR1/HAKRA1` production **OFF** (không tự chuyển sang `PASS` hoặc `DEFERRED`):
- `RC-51`: Product chưa đăng ký — Từ chối ký (**BLOCKED — O04-B**)
- `RC-52`: Chưa xác minh quyền yêu cầu — Không phát hành (**BLOCKED — O04-B**)
- `RC-53`: Vault chưa xác thực lại — Không phát hành (**BLOCKED — O04-B**)
- `RC-54`: Lỗi ghi sổ phát hành — Không báo thành công (**BLOCKED — O04-B**)
- `RC-55`: Golden fixture HAK V4 — Vẫn tương thích (**BLOCKED — O04-B**)
- `RC-56`: Issuer mới, verifier chưa hỗ trợ — Capability bị chặn (**BLOCKED — O04-B**)
- `RC-57`: E2E License Center ↔ app — Đạt bằng khóa test (**BLOCKED — O04-B**)
- `RC-58`: Production artifact — Không bypass hoặc khóa test (**BLOCKED — O04-B**)
- `RC-59`: Nâng cấp từ bản production trước — Credential/license/dữ liệu giữ nguyên (**BLOCKED — O04-B**)
- `RC-60`: Kiểm thử hoàn chỉnh trên từng app — Bằng chứng đúng SHA (**BLOCKED — O04-B**)

## 3. Ánh xạ chi tiết các tiêu chí trọng tâm đã PASS
| Nhóm / Mã | Nội dung tóm tắt | Implementation | Test / Bằng chứng | Status |
|---|---|---|---|---|
| **TC-01, 03, 20, 22, 23, 39, 65** | Đa công ty A→B→C→A, MST 10/13 số, chống chồng lấn path, Tombstone, LKG | `src/company-registry.js`, `src/main.js` | `tests/v33-security-ownership.test.js`, `tests/v33-electron-e2e.test.js` | **PASS** |
| **TC-02, 04, 05, 06, 07, 40, 41, 47** | Ràng buộc license, MST, clock `highWater`, hết hạn giữa phiên | `src/license/index.js`, `src/license/protocol.js`, `src/main.js` | `tests/license.test.js`, `tests/cong-ty-giay-phep.test.js`, `tests/v33-electron-e2e.test.js` | **PASS** |
| **TC-09, 10, 31, 32, 44, 61, 67** | IPC default-deny, RBAC (`ADMIN`/`ENTRY`/`VIEW`), Last Admin, Step-up, Install Admin | `src/account.js`, `src/install-admin.js`, `src/main.js` | `tests/v33-security-ownership.test.js`, `tests/account-reset.test.js` | **PASS** |
| **TC-11, 12, 34, 35, 36, 42, 46, 57** | Backup Manifest V2, binding check, Preflight chỉ đọc, giữ nguyên auth/license/clock | `src/saoluu.js`, `src/db.js`, `src/preflight.js` | `tests/v33-security-ownership.test.js`, `tests/saoluu.test.js`, `tests/db.test.js` | **PASS** |
| **TC-16, 17, 38, 43, 60, 62, 64** | Task Drain, callback generation cũ, khóa liên tiến trình `kho.lock` | `src/task-registry.js`, `src/process-lock.js` | `tests/v33-security-ownership.test.js` | **PASS** |
| **KHO-01..29** | Nghiệp vụ kho dăm keo (MT, BDMT, SX, FIFO/BQ_TT, Chứng thư, OCR, Excel, PDF, Fault injection) | `renderer-src/engine.js`, `src/db.js`, `src/ocr.js`, `src/pdftext.js` | `tests/v33-business-golden.test.js`, `tests/engine.test.js`, `tests/xuatban.test.js`, `tests/ocr.test.js`, `tests/gbc.test.js` | **PASS** |
