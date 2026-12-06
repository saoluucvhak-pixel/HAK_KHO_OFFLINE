# HAK_KHO_OFFLINE — KHẮC PHỤC SAU PHÁT HÀNH 3.8.0 (ứng viên, chờ chủ sở hữu quyết định)

Nhánh `claude/kho-postrelease-3.8.0` (từ main `fbdb1ab`, tag production `v3.8.0` = `f57e2c1`). Không đổi phiên bản, Product ID, App ID, public key, HAK V4; không merge main, không tag, không ký, không phát hành, không ghi đè Release 3.8.0. HAKR1/HAKRA1 production vẫn OFF. SQLite WASM/sql.js, scrypt và 8 ngoại lệ KHO-D09 giữ nguyên. Không đổi dữ liệu kho hay quy tắc nghiệp vụ.

## 1. Kết quả

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| W01 (cài mới bị coi là cập nhật) | **Tái hiện trên EXE chính thức, đã sửa ở ứng viên** | Production: W01-C2/C3/C4 FAIL (`mode=update`). Ứng viên: cùng ca PASS với `reason=stale-registry/interrupted`, dữ liệu lạ còn nguyên. Run KCS `47616048659` (job production và job ứng viên tách riêng). |
| `hak.sf.presets` lẫn giữa công ty | **Đã sửa** | Khóa gắn `companyId.databaseId`; khóa cũ chỉ chuyển cho hồ sơ mặc định; A→B→C→A, tải lại, tiến trình mới đều đúng (scenario `presets`, 14 kiểm tra). |
| TC-47, TC-01/09/61/65, TC-38 | Bằng chứng IPC/main.js thật | `docs/evidence/kcs-3.8.0/kho-real-e2e.json`: 92/92 trên Linux và trên Windows CI. |
| TC-66 nâng cấp từ 3.7.1 | **PASS trên Windows** | `verify-windows-upgrade.ps1`: mode=update, dữ liệu kho còn nguyên, bản sao lưu `kho-truoc-app-3.8.0.sqlite` được tạo. |
| Cài mới / cập nhật / sửa chữa / gỡ / cài lại / rollback / Portable | **15/15 PASS (ứng viên)** | `install-cases-candidate.json` trong artifact `kcs-windows-candidate`. |
| `npm test` trên Windows & Linux (`test:criteria`) | **503 tests, 0 FAIL, 2 SKIP** (`175` IDs trong `criteria-results.json` + `TC-31`, `LC-48`, `TC-17`, `TC-69`, `TC-35`, `KHO-24`, `TC-66`) | CI Runs `4766577424` & `4766582191` (`1ea4747`). |
| KCS Windows ứng viên `3.8.1` (`1ea4747`) | **W01-W06 PASS; 15/15 install-cases (strict) PASS; TC-66 `3.8.0 -> 3.8.1` upgrade PASS; e2e 92/92 PASS** | Run `4766577431`, job `146135807691`, artifact `kcs-windows-candidate` (`15995266714`) & `ban-cai` (`15994822400`). Setup `eb59b42a...`, Portable `7a4074fb...`. *(Các mốc trước: `88acf16` Run `47638665341`; `b70b7e7` Run `47635759382`.)* |

## 2. Xác minh Release chính thức (job `production`)

Tải qua `gh release download v3.8.0`, tính SHA-256 độc lập và đối chiếu với giá trị chỉ đạo; lệch thì job dừng:

- Setup `00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76`
- Portable `70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5`

Kết quả production (không trộn với ứng viên): W01–W06 PASS; install-cases 10 ca, 4 FAIL = W01-C2, C3, C4 (lỗi sản phẩm, đã sửa ở ứng viên) và W04-P (lỗi của script đo, đã sửa: Portable bung ra tiến trình con). Không dùng kết quả của EXE có checksum khác thay thế.

Ghi chú: artifact (log, JSON, BUILD_INFO, SHA256SUMS) nằm ở các artifact `kcs-windows-production` và `kcs-windows-candidate` của run; môi trường soạn thảo này không tải được artifact, chỉ đọc được log job.

## 3. Thay đổi mã sản phẩm

- `build/hak-license.nsh`: `customInit` không còn quyết định chỉ bằng registry `InstallLocation`; kiểm tra thư mục, mã lần cài/exe, dấu hiệu bị gián đoạn; phân biệt `new / update / repair / stale-registry / interrupted`; chỉ đọc, không xóa dữ liệu người dùng hay registry của bên khác. Ghi `hak-install-reason.txt`, `hak-install-version.txt` (xóa khi gỡ).
- `renderer-src/modules/view-phieu.js`, `renderer-src/app.js`, `src/main.js` (`company:context` thêm `legacy`): kho bộ lọc đã lưu theo công ty; không có phạm vi → không đọc/ghi.
- Không đụng `src/db.js`, engine, sổ kho, giấy phép.

Rà soát localStorage/cache/draft/cấu hình: chỉ `hak.sf.presets` và bản sao `hak.rf.*` liên quan tới công ty; các khóa còn lại là cài đặt giao diện của máy (theme…), không chứa dữ liệu công ty.

## 4. Test thêm

`scripts/e2e-kho-real.js` (4 kịch bản, Electron thật), `tests/nsis-install-mode.test.js` (tĩnh, trong `npm test`), `tests/nsis-compile.test.js` (biên dịch `makensis -WX`, job `nsis-compile` trên Ubuntu), `scripts/test-windows-install-cases.ps1`, workflow `.github/workflows/kcs-windows.yml`.

Sửa hạ tầng test: bỏ biểu thức luôn đúng của TC-47; retry EBUSY khi khởi động `electron.exe`; `license-interop` chạy trên Windows bằng Chrome/Edge có sẵn (không còn bị skip 3 test).

## 5. Test bị bỏ qua (còn 2/5)

| Test | Trạng thái |
|---|---|
| 3 test `license-interop` (trước đây "không có playwright") | **Đã chạy lại trên Windows CI**, không còn skip. |
| Test cần dữ liệu thật `KHO_XLSX` (#97) | Vẫn skip: cần tệp dữ liệu thật của chủ sở hữu. |
| Test chỉ dành cho nền tảng không phải Windows (#165) | Vẫn skip trên Windows (chạy ở job Linux). |

## 6. Launcher (`TC-31`)

Đã triển khai Launcher trước xác thực (`src/license/launcher.js`, `src/license/launcher-preload.js`, `src/license/launcher.html`) giữ nguyên kiến trúc `Drain → Registry → Relaunch`: hiển thị danh mục hồ sơ, tìm kiếm, không tự mở hay đọc DB trước xác thực, cho phép gia hạn từ Launcher với xác thực `ADMIN` khi hết hạn, được KCS độc lập xác nhận `CONFIRMED PASS` (`tests/crit/tc-31-launcher.test.js`).

## 7. Trạng thái hiện tại (trước merge & phát hành `3.8.1`)

1. Ma trận 210 tiêu chí (`docs/HAK_ACCEPTANCE_MATRIX.md`): **`180/210 PASS (85,7%)` | `17 PARTIAL` | `8 APPROVED EXCEPTION` (KHO-D09) | `5 N/A` | `0 GROUP-ONLY` | `0 NOT_RUN` | `0 FAIL` | `0 BLOCKED`**.
2. KCS độc lập hoàn thành tại `docs/evidence/kcs-3.8.0/kcs-independent-review.md` (`TC-31`, `LC-48`, `TC-17`, `TC-69`, `TC-35`, `KHO-24`, `TC-66` đều `CONFIRMED PASS`); G0–G5 theo dõi trong `docs/HAK_G0_G5_REPORT.md`.
3. Phiên bản đã nâng lên `3.8.1` (`package.json`) theo phê duyệt chủ sở hữu; chờ chủ sở hữu duyệt merge PR #50, dựng và ghim một cặp Setup/Portable `3.8.1` trên `main`, KCS xác nhận `W01` và `TC-66` trên đúng bộ cài sẽ đưa lên Release `v3.8.1` (giữ nguyên Release `3.8.0`).
