# PROMPT BÀN GIAO #2 — HOÀN THÀNH HẬU KIỂM VÀ NGHIỆM THU KHO (PR #50)

Dán nguyên văn phần dưới vào phiên Agent mới. Tiếp nối `docs/HANDOFF_PROMPT_KHO_NGHIEM_THU.md` (đọc trước; mọi ràng buộc ở mục 1 của tệp đó vẫn hiệu lực).

---

Bạn tiếp quản nhiệm vụ nghiệm thu KHO cho `saoluucvhak-pixel/HAK_KHO_OFFLINE` (Issue #48, Draft PR #50, nhánh `claude/kho-postrelease-3.8.0`, production 3.8.0 = tag `v3.8.0`). Việc đầu tiên: `git fetch`, xem HEAD nhánh, run CI/KCS mới nhất, đọc lại Issue #48.

## 1. Trạng thái bàn giao
- Production 3.8.0 giữ nguyên; mọi thay đổi là ứng viên sửa lỗi. KHÔNG tăng version, merge main, tag, ký, publish, ghi đè Release; giữ nguyên 8 ngoại lệ KHO-D09 (TC-56, LC-43, LC-44, RC-51..54, RC-56), HAKR1/HAKRA1 production OFF, sql.js, scrypt, Product ID, App ID, public key, HAK V4, kiến trúc Drain → Registry → Relaunch.
- Hạ tầng bằng chứng theo ID: `tests/helpers/crit.js` (`crit('TC-12', ...)`), `npm run test:criteria` → `docs/evidence/kcs-3.8.0/criteria-results.json`; `scripts/generate-acceptance-matrix.js` đọc file này (PASS khi có test gắn thẻ PASS và không FAIL) và `docs/evidence/kcs-3.8.0/criteria-decisions.json` (cho NOT_RUN/BLOCKED/N/A kèm lý do — **chưa tạo**).
- Đã thêm bước `npm run test:criteria` vào CI (job Windows `test-build` + job mới `criteria-linux`, có upload artifact). **Chưa có run CI nào trên SHA mới** — việc đầu tiên là xem CI xanh/đỏ.
- Chạy cục bộ Linux (`unset NODE_OPTIONS; xvfb-run -a npm run test:criteria`, trên cây làm việc chưa commit lúc đó): 480 test top-level, 0 FAIL, 2 SKIP, 128 ID có test gắn thẻ. Lưu ý: `criteria-results.json` đang commit là bản chạy cục bộ (platform linux, SHA = commit trước đó, không có CI run) → **phải thay bằng kết quả của CI trên SHA cuối** (đọc artifact không tải được trong sandbox; đọc log job bằng `gh api .../actions/jobs/<id>/logs`, hoặc chạy lại cục bộ trên đúng SHA cuối rồi commit evidence và ghi rõ nguồn).
- Ma trận sinh lại: **134 PASS, 8 APPROVED EXCEPTION, 14 PARTIAL, 54 GROUP-ONLY, 0 FAIL**. Các PASS mới đến từ test gắn thẻ do 3 Agent viết (`tests/crit/{tc,lc,rc,kho}-*.test.js`); ghi chú từng ID ở `tests/crit/TC_NOTES.md`, `LCRC_NOTES.md`, `KHO_NOTES.md`. **Chưa KCS độc lập** các PASS này — Agent KCS khác phải xem assertion có chứng minh đúng Expected không (đặc biệt các ID PASS có phạm vi hạn chế: KHO-02 chỉ logic, KHO-22 không có chức năng chuyển năm riêng, KHO-24 chỉ reportHtml, KHO-25 chỉ phía app, KHO-29 SIGKILL cấp tiến trình; RC-01..39 chỉ ở mức dịch vụ QA `createO04RecoveryService`, chưa nối `main.js`).
- Lỗi sản phẩm đã sửa trong đợt này (cần review diff, vì nhiều Agent cùng sửa `src/db.js` và `src/license/recovery-o04.js`, từng chồng lấn một lần): db.js (DB 0 byte thành DB trắng, LKG bị ghi đè, thiếu kiểm schema_version, restoreChungThu không kiểm SHA-256, migrate v1→v2 không ghi schema_version nên sinh backup lặp), preflight.js, account.js (reset kép, lockout hỏng fail-closed), license/index.js (hàng đợi tuần tự), company-registry.js/paths.js (rollback registry, trường khóa, symlink chungThuPath), recovery-o04.js (journal giả mạo, clock policy, cancel, ghi nguyên tử).

## 2. Việc phải làm (theo thứ tự)
A. **CI**: xem run CI/KCS trên HEAD; sửa đến khi xanh (đọc `Cases: N, FAIL: M` trong log KCS, đừng chỉ nhìn màu). Hai test Electron (`v33-electron-e2e`, `v33-rc1-real`) xanh trên CI Windows trước đây; kiểm tra không hồi quy do các sửa `src/` mới (đặc biệt `db.js`, `account.js`, `license/index.js`).
B. **Rà diff `src/`** toàn bộ thay đổi so với `2646041` (`git diff 2646041 -- src`), xác nhận không đổi công thức nghiệp vụ và không động tới sql.js/scrypt/ID/khóa/HAK V4.
C. **Đóng 54 GROUP-ONLY + 14 PARTIAL** (danh sách mục 3). Mỗi ID: viết test gắn thẻ nếu đo được; nếu không đo được thì ghi `criteria-decisions.json` với `status` (NOT_RUN/BLOCKED/N/A), `reason`, `evidence` thật — không để GROUP-ONLY tồn tại mà không có lý do, không gán PASS theo nhóm.
D. **Windows (Actions)**: TC-27/28/30/64/66, LC-40, RC-59/60, KHO-02 phần Setup — tái chạy `kcs-windows.yml` (workflow_dispatch) trên SHA cuối; tách kết quả production 3.8.0 và ứng viên; đối chiếu BUILD_INFO, SHA256SUMS, EXE, source SHA.
E. **Launcher/TC-31**: giữ kiến trúc; đối chiếu TC-31, E01, W04, Master V3.3 mục 06; điều khoản giao diện Launcher còn khác biệt thì trình chủ sở hữu riêng, không chặn việc khác.
F. **KCS độc lập** (Agent khác với các Agent viết test): kiểm mã, assertion, CI, checksum, bộ cài, ma trận.
G. **Đồng bộ hồ sơ**: HAK_ACCEPTANCE_MATRIX.md (chạy `node scripts/generate-acceptance-matrix.js`), HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_PROGRESS.md, HAK_G0_G5_REPORT.md, HAK_KCS_REAUDIT_3.8.0.md, HAK_POSTRELEASE_FIX_3.8.0.md, HAK_WINDOWS_INSTALLER_REPORT.md, BUILD_INFO, SHA256SUMS, CHANGELOG. Mỗi kết luận gắn đúng SHA/run/job; không làm đẹp trạng thái. Ghi kết quả rà `localStorage` (mục 4).
H. Chỉ trình nghiệm thu khi: Full CI xanh trên SHA cuối, bộ cài ứng viên kiểm chứng, 210 ID đối chiếu, 8 ngoại lệ đúng phạm vi, KCS độc lập xong, G0–G5 đủ bằng chứng. Quyết định phiên bản/phát hành thuộc chủ sở hữu.

## 3. ID còn lại (theo ma trận sinh lại; Agent đề xuất trạng thái dưới đây, chưa KCS)
- **TC GROUP-ONLY**: TC-05 (cần renderer), 17, 19 (đĩa đầy thật cần Windows), 24 (localStorage cô lập: cần Electron/browser — nên viết test jsdom/Playwright cho `scopedKey`/`initStoreScope`), 25 (N/A: repo không có Google Sheets/OAuth), 29, 31 (Launcher), 37, 59, 62, 63, 67, 69, 70, 71, 72.
- **TC PARTIAL (cần Windows thật)**: TC-08, 27, 28, 30, 64, 66.
- **LC GROUP-ONLY**: LC-05..12 (10–12 thuộc issuer, NOT_RUN), 20..24, 25..34 (License Center vault/sổ phát hành: Agent B đề xuất N/A hoặc cần Chrome — xác nhận), 35, 36, 37/38 (N/A: chưa hỗ trợ), 41, 42, 45..48 (LC-48 cần quyết định thiết kế: thiếu file clock hiện coi như lần đầu, chưa có sàn `activatedAt` — trình chủ sở hữu nếu cần đổi hành vi). LC PARTIAL: LC-13..17, LC-40.
- **RC GROUP-ONLY**: RC-42, 43 (cần IPC thật qua Electron), 45 (bộ đếm khóa đăng nhập toàn cục theo hồ sơ: reset xóa cả bộ đếm, không chỉ tài khoản đích — nếu Expected yêu cầu thì sửa code), 46, 58. RC PARTIAL: RC-59, 60.
- **KHO**: 30/30 đã có test gắn thẻ; ca dữ liệu thật `KHO_XLSX` giữ NOT_RUN (cần file gốc từ chủ sở hữu — chỉ xin khi thật sự cần).

## 4. Rà localStorage (đã làm, ghi vào báo cáo)
Chỉ `hak.sf.presets` và `hak.rf.presets` là dữ liệu công ty, đã gắn `companyId.databaseId` (view-phieu.js `scopedKey`, fail-closed khi chưa biết công ty; migration legacy chỉ cho công ty `legacy`). `hak.kho.*` (skin/ảnh/theme) và sessionStorage `hak_cd_tab` là tùy chọn giao diện máy. IndexedDB `kho-dam-keo-hak` chỉ dùng ở chế độ trình duyệt (không NATIVE). Chưa có test tự động cho TC-24 — nên thêm.

## 5. Bài học / lưu ý môi trường
- Test Electron cần `unset NODE_OPTIONS` (sandbox đặt `--use-openssl-ca`, Electron từ chối) và `xvfb-run -a`.
- Không tải được artifact workflow trong sandbox; chỉ đọc log job.
- Production workflow xanh vẫn chứa FAIL có chủ đích (W01-C2/C3/C4); runner Windows dùng chung hồ sơ `%APPDATA%\kho-dam-keo-hak`.
- Mỗi Agent chỉ sửa tệp của mình; Agent chính tích hợp và commit. Commit kết thúc bằng `Co-Authored-By` và `Claude-Session` theo môi trường.
- `main.js`: hộp thoại xác nhận DATABASE_ID_MISMATCH (TC-35 khi khởi động) chưa được thêm (TC-35 chỉ chứng minh ở mức Store); `src/install-admin.js` chưa nối vào main.js.
