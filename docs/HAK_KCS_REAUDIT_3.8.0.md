# HAK_KHO_OFFLINE — HẬU KIỂM KCS ĐỘC LẬP 3.8.0

- Mốc production: tag `v3.8.0` tại `f57e2c1`. Main khi hậu kiểm: `fbdb1ab`.
- Không đổi phiên bản, Product ID, public key, giao thức HAK V4; không bật HAKR1/HAKRA1; không ghi đè Release 3.8.0; 8 ngoại lệ KHO-D09 và kiến trúc SQLite WASM giữ nguyên.
- Bằng chứng máy đọc được: `docs/evidence/kcs-3.8.0/kho-real-e2e.json` (78 assertion, PID/SHA-256/thông báo lỗi thật). Chạy lại: `xvfb-run -a npm run e2e:kho` (Linux) hoặc `npm run e2e:kho` (Windows).

## 1. Kết luận ngắn

| Hạng mục chỉ đạo | Kết quả |
|---|---|
| 1. TC-47 | **Đã sửa.** Test cũ dùng `nowSec >= nowSec - 10` (luôn đúng). Thay bằng e2e Electron thật, giấy phép QA ép hết hạn giữa phiên, gọi IPC thật. 13 assertion PASS. |
| 2. TC-01/09/61/65 | **Đã làm qua main.js + IPC thật** (A→B→C→A bằng 6 tiến trình Electron, PID khác nhau). 57 assertion PASS. Có 1 quan sát sản phẩm cần chủ sở hữu quyết định (mục 4). |
| 3. TC-38 | **Đã bổ sung.** Hai tiến trình Electron độc lập + kill -9 + đua 8 tiến trình. 8 assertion PASS. |
| 4. TC-66 | **Đã sửa quy trình** (`scripts/verify-windows-upgrade.ps1` dùng `3.3.0` → nay tự tra bản production liền trước, ép khớp `3.7.1`). **Chưa chạy được**: cần Windows (CI `windows-latest`). |
| 5. Tải EXE, checksum | **Đã làm trên Linux** (mục 3). Hậu kiểm Windows sạch: **chưa làm được** (container Linux, không có Windows). |
| 6. W01 | **Chưa tái hiện** (cần Windows). Đã phân tích mã NSIS; kết luận mục 5. |
| 7. Đối chiếu 210 ID | **Đã hoàn thành trên SHA `1ea4747` (0 GROUP-ONLY, 0 NOT_RUN)** | `180 PASS`, `8 APPROVED EXCEPTION`, `17 PARTIAL`, `0 FAIL`, `0 GROUP-ONLY`, `0 NOT_RUN`, `5 N/A`; KCS độc lập tại `docs/evidence/kcs-3.8.0/kcs-independent-review.md` (`TC-31`, `LC-48`, `TC-17`, `TC-69`, `TC-35`, `KHO-24`, `TC-66` đều `CONFIRMED PASS`; `KHO-02`, `KHO-25` giữ `PARTIAL`). |
| 8. Đồng bộ manifest/báo cáo | **Đã sửa** manifest, tiêu đề ma trận, ghi chú SHA trong báo cáo Windows. |
| 9. Ràng buộc | Giữ nguyên. |

## 2. Đối chiếu 210 ID (không gán PASS theo tên nhóm)

Ma trận cũ gán trạng thái bằng khoảng số ID trong `scripts/generate-acceptance-matrix.js` (ví dụ mọi TC-9/10/31/32/44/61/67 = "PASS (RBAC / IPC / InstallAdmin)"). Chỉ **12/210 ID** có tên xuất hiện trong test/script, và trong đó TC-47 là biểu thức luôn đúng.

Sau hậu kiểm, ma trận được sinh lại theo quy tắc: PASS chỉ khi có assertion riêng.

| Trạng thái | Số ID | Ý nghĩa |
|---|---:|---|
| PASS (assertion riêng) | 6 | TC-01, TC-09, TC-38, TC-47, TC-61, TC-65 |
| APPROVED EXCEPTION | 8 | KHO-D09, không đổi |
| PARTIAL | 17 | Chỉ dựa vào B01/W01–W06; SHA trong báo cáo khác Release |
| GROUP-ONLY | 179 | Có nhóm test liên quan nhưng chưa chứng minh riêng từng ID |

GROUP-ONLY **không phải FAIL**: chưa có bằng chứng ngược lại, nhưng cũng chưa đủ để ghi PASS. Muốn nâng 179 ID này cần viết assertion theo từng ID; đề nghị làm theo nhóm (O04 QA 30 ID, Account Reset 20 ID, TaskDrain 13 ID…) sau khi chủ sở hữu duyệt phạm vi.

Kiểm đột biến (cố ý làm hỏng sản phẩm, test phải FAIL): bỏ kiểm tra hết hạn, bỏ chặn VIEW, bỏ khóa tiến trình, bỏ chặn khi drain, bỏ kiểm tra sender → **cả 5 đều làm e2e FAIL đúng assertion**. Mã sản phẩm đã được khôi phục sau mỗi lần.

## 3. Release v3.8.0 (đã tải và đối chiếu)

| Tệp | SHA-256 (khớp `SHA256SUMS.txt` và digest của GitHub) |
|---|---|
| KhoDamKeoHAK-Setup-3.8.0.exe | `00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76` |
| KhoDamKeoHAK-Portable-3.8.0.exe | `70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5` |

- Giải nén Setup (NSIS) → `app.asar`: `version 3.8.0`; toàn bộ tệp `src/`, `renderer-src/`, `licensing/` khớp mã nguồn tag `v3.8.0` sau khi bỏ khác biệt CRLF (chỉ `package.json` khác do electron-builder rút gọn).
- `acceptance.json` của Release ghi commit `f57e2c1`, 346 test, 341 pass, 5 skipped.
- **Sai lệch tài liệu:** `docs/HAK_WINDOWS_INSTALLER_REPORT.md` ghi Setup `a38d29be…f153` và Portable `b1c49131…d9c4`. Đây là bản dựng kiểm thử, không phải EXE phát hành. Đã gắn cảnh báo vào báo cáo đó. `docs/HAK_PROGRESS.md` thì ghi đúng SHA Release.
- **Chưa thực hiện được:** cài và chạy hai EXE trên Windows sạch. Đây là việc phải chạy trên máy Windows thật (hoặc job `windows-latest`).

## 4. Phát hiện cần chủ sở hữu quyết định (chưa sửa sản phẩm)

1. **Rò bộ nhớ đệm giao diện giữa các công ty (TC-65, cache/draft).** Bộ lọc đã lưu `hak.sf.presets` (localStorage) ghi khi làm việc ở công ty A **vẫn hiển thị khi mở công ty B** (cùng thư mục userData). Bộ lọc có thể chứa từ khóa tìm kiếm riêng của công ty. Dữ liệu nghiệp vụ không bị lẫn (đã kiểm SQLite/SHA). Đề xuất ứng viên sửa: gắn khóa localStorage theo `companyId` hoặc xóa khóa `hak.*` khi đổi công ty. **Chưa sửa**, chờ phê duyệt.
2. **Không có cửa sổ Launcher riêng trong KHO 3.8.0.** Chuẩn mô tả "Launcher chọn hồ sơ trước khi mở dữ liệu". Thực tế: hồ sơ hoạt động nằm trong `company_registry.json`; đổi công ty = `company:switch` (drain → đóng DB → ghi registry → relaunch) và tiến trình mới mở công ty đó. Các test TC-01/65 kiểm đúng hành vi thực tế này, không phải một Launcher UI. Nếu chủ sở hữu yêu cầu Launcher UI đúng chuẩn thì đó là hạng mục phát triển mới.
3. **Giấy phép hết hạn khi khởi động: đóng màn kích hoạt = thoát app** (không có chế độ chỉ xem). Giữa phiên thì ghi bị chặn, đọc và sao lưu vẫn dùng được (đã kiểm). Hành vi chỉ xem có ở nhánh khác, không có ở 3.8.0.
4. **Thông báo lỗi ghi hết hạn** chỉ nằm trong chuỗi lỗi IPC (`code` không qua được ranh giới IPC). Giao diện nhận dạng bằng chuỗi. Không phải lỗi, chỉ ghi nhận.

## 5. W01 — phân biệt lỗi sản phẩm và tồn dư môi trường (phân tích mã, chưa chạy)

`build/hak-license.nsh`, macro `customInit`: nếu `SHELL_CONTEXT\${INSTALL_REGISTRY_KEY}\InstallLocation` có giá trị thì `HakMode` = `update`, **bất kể thư mục cài hiện tại có dữ liệu hay không**. Hệ quả:

- Máy còn khóa registry sót (lần thử trước bị ngắt, gỡ cài lỗi, xóa thư mục thủ công) → cài im lặng vào thư mục mới ra `mode=update` thay vì `new` → W01 báo FAIL.
- Đó là **tồn dư môi trường** khi nguyên nhân là khóa sót từ lần chạy trước. `scripts/test-windows-installer.ps1` đã có bước dọn trước khi chạy W01 chính vì lý do này.
- Điểm yếu thuộc về sản phẩm nhưng mức nhẹ: khóa registry trỏ tới thư mục **không còn tồn tại** vẫn khiến bộ cài coi là "cập nhật". Đề xuất ứng viên: chỉ coi là cập nhật khi `$R0\hak-install-id.txt` (hoặc exe) còn tồn tại. **Chưa sửa**, chờ phê duyệt; cần build NSIS và chạy trên Windows để kiểm.
- Để kết luận chắc W01 cần chạy lại trên Windows sạch bằng hai EXE chính thức, ghi lại trạng thái registry trước và sau.

## 6. Việc còn lại (cần Windows hoặc cần phê duyệt)

1. Chạy job `windows-latest` (đã thêm `npm run e2e:kho` và `KHO_PREVIOUS_PRODUCTION=3.7.1`) và ghi lại log.
2. Chạy W01–W06 và B01 bằng đúng hai EXE Release trên Windows sạch, kèm giấy phép production do chủ sở hữu cấp.
3. Phê duyệt phạm vi nâng 179 ID GROUP-ONLY.
4. Quyết định ứng viên sửa lỗi ở mục 4.1 và mục 5.

## 7. Thay đổi đã làm trong đợt hậu kiểm

- `scripts/e2e-kho-real.js` (mới), `npm run e2e:kho`, devDependency `playwright-core@1.49.1` (chỉ dev, không vào `app.asar`).
- `tests/v33-electron-e2e.test.js`: bỏ biểu thức luôn đúng của TC-47, ghi rõ test này chỉ ở mức module.
- `scripts/verify-windows-upgrade.ps1`: bản production liền trước, chấp nhận màn kích hoạt khi chưa có giấy phép; `.github/workflows/ci.yml`: bước e2e + `KHO_PREVIOUS_PRODUCTION`.
- `scripts/generate-acceptance-matrix.js` + `docs/HAK_ACCEPTANCE_MATRIX.md`: phân tầng bằng chứng.
- `docs/HAK_IMPLEMENTATION_MANIFEST.json`, `docs/HAK_WINDOWS_INSTALLER_REPORT.md`: đồng bộ với Release.
- Không đổi file nào trong `src/` hoặc `renderer-src/`.
