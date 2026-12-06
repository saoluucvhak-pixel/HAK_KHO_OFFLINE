# PROMPT BÀN GIAO — HOÀN THÀNH HẬU KIỂM VÀ NGHIỆM THU KHO (PR #50)

Dán nguyên văn phần dưới vào phiên Agent mới. Bàn giao tại HEAD nhánh `claude/kho-postrelease-3.8.0` (commit chứa tệp này).

---

Bạn tiếp quản nhiệm vụ "HOÀN THÀNH HẬU KIỂM VÀ NGHIỆM THU KHO" cho repo `saoluucvhak-pixel/HAK_KHO_OFFLINE` (Issue #48, Draft PR #50, nhánh `claude/kho-postrelease-3.8.0`, production 3.8.0 = tag `v3.8.0` tại `f57e2c1`, main `fbdb1ab`). Việc đầu tiên: refresh main, HEAD PR #50, các run CI mới nhất và đọc lại chỉ đạo của chủ sở hữu trong Issue #48.

## 1. Quyền và ràng buộc (giữ nguyên)
- Được sửa code, test, workflow, tài liệu, commit, push, chạy CI trên nhánh PR #50; không xin duyệt từng bước; được phân công Agent chuyên trách.
- Đã phê duyệt hoàn thiện toàn bộ 210 tiêu chí (72 TC, 48 LC, 30 KHO, 60 RC), gồm 179 ID đang GROUP-ONLY.
- KHÔNG: tăng version, merge main, tag, ký, publish, ghi đè Release 3.8.0, tạo cửa sổ Launcher riêng, mở rộng 8 ngoại lệ KHO-D09 (TC-56, LC-43, LC-44, RC-51, RC-52, RC-53, RC-54, RC-56), đổi công thức/quy tắc nghiệp vụ, bật HAKR1/HAKRA1 production. Giữ SQLite WASM/sql.js, scrypt, Product ID, App ID, public key, HAK V4. Kiến trúc đa công ty: Drain → ghi Registry → Relaunch.
- Không gán PASS theo tên nhóm; không đổi GROUP-ONLY → PASS bằng cách sửa tài liệu; test SKIP không phải PASS. Phát hiện lỗi sản phẩm thì sửa ngay.
- GitHub chỉ qua `gh api` REST (GraphQL/porcelain bị từ chối). Không có Windows local: dùng GitHub Actions `windows-latest`. Không tải được artifact của workflow trong sandbox, chỉ đọc log job (`gh api .../actions/jobs/<id>/logs`).
- Commit kết thúc bằng dòng `Co-Authored-By` và `Claude-Session` theo hướng dẫn của môi trường; PR body kết thúc bằng dòng Generated with Claude Code.

## 2. Đã đạt (kế thừa, không làm lại — chỉ chạy hồi quy trên SHA cuối)
- W01 đã sửa (`build/hak-license.nsh`: new/update/repair/stale-registry/interrupted). Production 3.8.0 tái hiện lỗi ở W01-C2/C3/C4 (job production có `continue-on-error`, workflow xanh nhưng ba ca FAIL là CÓ CHỦ ĐÍCH và phải ghi rõ trong báo cáo); ứng viên 15/15 PASS.
- `hak.sf.presets` đã cách ly theo `companyId.databaseId` (`renderer-src/modules/view-phieu.js`, `renderer-src/app.js`, `src/main.js` company:context.legacy).
- Checksum hai EXE production khớp (Setup `00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76`, Portable `70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5`).
- `scripts/e2e-kho-real.js`: 92 kiểm tra Electron thật (expiry TC-47, multi-company TC-01/09/61/65, presets, two-process TC-38) — chạy Linux (`xvfb-run -a npm run e2e:kho`) và Windows CI.
- Nâng cấp 3.7.1 → ứng viên PASS, rollback PASS, Portable PASS (harness đã sửa), `npm test` Windows 347 pass/0 fail/2 skipped (run `47614799092`). Workflow Windows: `.github/workflows/kcs-windows.yml` (job `production` tách riêng job `candidate`; kích hoạt thủ công bằng `workflow_dispatch`, vì commit chỉ đụng test/docs không tự chạy).
- Báo cáo hiện có: `docs/HAK_POSTRELEASE_FIX_3.8.0.md`, `docs/HAK_KCS_REAUDIT_3.8.0.md`, `docs/evidence/kcs-3.8.0/kho-real-e2e.json`.

## 3. Trạng thái dở dang tại thời điểm bàn giao
1. **Run KCS Windows `47616723335` (HEAD `8d09df5`)**: job production xanh; job ứng viên đỏ ở `npm test` vì `EBUSY` khi spawn `electron.exe` trong `tests/v33-rc1-real.test.js` (electron đang tải/giải nén). Đã sửa bằng `tests/helpers/run-electron.js` (retry EBUSY/EPERM/ETXTBSY), dùng cho `v33-rc1-real` và `v33-electron-e2e`; **đã push, chưa có run Windows xác nhận**. Việc cần làm ngay: kích hoạt lại KCS + xem Full CI trên HEAD mới, sửa tới khi xanh.
2. **Hạ tầng bằng chứng theo từng ID — mới dựng, chưa commit tới lúc viết tệp này (kiểm tra `git status`)**:
   - `tests/helpers/crit.js`: `crit('TC-12', 'mô tả', fn)` / `crit(['TC-12','LC-03'], ...)` đặt tên test `[TC-12] mô tả`. Chỉ gắn thẻ khi chính test đó assert đúng cột "Expected" của tiêu chí trong `docs/standards/09_KHO/HAK_KHO_OFFLINE_ACCEPTANCE_CHECKLIST.md`.
   - `scripts/run-criteria.js` (`npm run test:criteria`): chạy đúng danh sách `npm test` (đã thêm glob `"tests/crit/*.test.js"`), đọc TAP, gom theo thẻ, ghi `docs/evidence/kcs-3.8.0/criteria-results.json` (+ `.tap.log`) kèm SHA/CI run/nền tảng.
   - `tests/crit/_smoke.test.js` kiểm hạ tầng.
   - Lưu ý chạy cục bộ: hai test Electron (`v33-electron-e2e`, `v33-rc1-real`) cần màn hình ảo — dùng `xvfb-run -a npm run test:criteria`; không có xvfb chúng báo FAIL (không phải lỗi sản phẩm).
   - **Chưa làm**: nối `scripts/generate-acceptance-matrix.js` đọc `criteria-results.json` (PASS khi có ≥1 test gắn thẻ PASS và không test gắn thẻ nào FAIL; kèm tên test, SHA, CI run/job trong cột bằng chứng); thêm bước `npm run test:criteria` vào `.github/workflows/ci.yml` (Windows) và job Ubuntu; ghi evidence JSON đúng SHA cuối.
3. Ma trận hiện tại (`docs/HAK_ACCEPTANCE_MATRIX.md`): 6 PASS bằng assertion riêng (TC-01, 09, 38, 47, 61, 65), 8 APPROVED EXCEPTION, 17 PARTIAL, 179 GROUP-ONLY. Mục tiêu là đưa 179 + 17 ID lên PASS có bằng chứng thật, hoặc ghi rõ NOT_RUN/BLOCKED/N/A có lý do.

## 4. Việc phải làm (theo thứ tự)
A. Hoàn thiện nối ma trận ↔ `criteria-results.json` (mục 3.2) và CI; chạy xanh Full CI + KCS Windows.
B. Đối chiếu từng ID trong 210 ID: đọc yêu cầu ở checklist, tìm assertion hiện có (nhiều test đã có sẵn: `tests/v33-security-ownership.test.js`, `account-reset.test.js`, `license*.test.js`, `v33-business-golden.test.js`, `saoluu.test.js`, `sync.test.js`, `mau-excel.test.js`, `ocr.test.js`, `pdftext.test.js`, `db.test.js`, …); đánh giá có thật sự chứng minh Expected không; nếu có thì đổi tên test thêm thẻ `[ID]` (không gắn bừa), nếu thiếu thì viết test mới trong `tests/crit/` hoặc sửa code. Chia theo nhóm Agent song song (tránh sửa cùng một tệp):
   - Agent A: 72 TC (bảo mật, đa công ty, installer, migration/crash).
   - Agent B: 48 LC + 60 RC (cấp phép, recovery QA bằng test key; RC trong KHO-D09 giữ nguyên ngoại lệ).
   - Agent C: 30 KHO nghiệp vụ; tạo fixture tổng hợp cho `KHO_XLSX` (import, số liệu kho, chứng từ), ca dữ liệu thật để NOT_RUN nếu chưa có tệp gốc; không đổi công thức.
   - Agent D: Windows/installer/CI/artifact, SHA256SUMS, BUILD_INFO, đối chiếu EXE ↔ source SHA.
   - Agent KCS độc lập (khác các agent trên): đọc mã, assertion, CI log, checksum, ma trận; không tự xác nhận phần mình làm.
   Mỗi agent chỉ tạo/sửa tệp của mình, không `git stash/reset/checkout`, không commit; Agent chính tích hợp và commit.
C. Rà toàn bộ `localStorage`/`sessionStorage`/IndexedDB/cache/draft/cấu hình trong `renderer-src` để tìm lỗi cùng loại `hak.sf.presets` (ghi kết quả vào báo cáo; hiện mới biết `hak.sf.presets` và `hak.rf.*` gắn công ty).
D. Test SKIPPED: hiện 2 skip trên Windows (test cần `KHO_XLSX` dữ liệu thật; test chỉ chạy non-Windows → phải chạy ở job Linux). Không coi SKIPPED là PASS.
E. Launcher/TC-31: giữ kiến trúc. Đối chiếu chính xác TC-31, E01 (`docs/standards/11_ACCEPTANCE_EXECUTION/HAK_E2E_MULTI_COMPANY_STANDARD.md`), W04 (`HAK_WINDOWS_MANUAL_ACCEPTANCE.md`), Master V3.3 mục 06. IPC từ chối truy cập trái phép không đủ cho mọi yêu cầu Launcher; nếu còn điều khoản bắt buộc về giao diện thì trình riêng đúng điều khoản cần chủ sở hữu quyết định, không chặn việc khác.
F. Đồng bộ hồ sơ: `HAK_ACCEPTANCE_MATRIX.md`, `HAK_IMPLEMENTATION_MANIFEST.json`, `HAK_CONFORMANCE_REPORT.md`, `HAK_PROGRESS.md`, `HAK_G0_G5_REPORT.md`, `HAK_KCS_REAUDIT_3.8.0.md`, `HAK_POSTRELEASE_FIX_3.8.0.md`, `HAK_WINDOWS_INSTALLER_REPORT.md`, BUILD_INFO, SHA256SUMS, CHANGELOG. Tách rõ production 3.8.0 và ứng viên; mỗi kết luận gắn đúng SHA, run, job. Không "làm đẹp" trạng thái.
G. Chỉ trình nghiệm thu khi: không còn lỗi sản phẩm chưa xử lý; Full CI xanh trên SHA cuối; bộ cài ứng viên đã kiểm chứng; 210 ID đã đối chiếu; ngoại lệ đúng 8; KCS độc lập xong; G0–G5 đủ bằng chứng. Quyết định phiên bản/phát hành thuộc chủ sở hữu.

## 5. Chống tắc nghẽn
Thiếu Windows → Actions; CI đỏ → đọc log, sửa, chạy lại; thiếu bằng chứng → viết test; thiếu dữ liệu thật → fixture + NOT_RUN cho ca thật; chờ quyết định chính sách → làm tiếp việc không phụ thuộc. Chỉ báo chủ sở hữu blocker thật sự vượt thẩm quyền.

## 6. Bài học cần nhớ
- Production workflow xanh vẫn chứa FAIL có chủ đích (W01-C2/C3/C4): đọc `Cases: N, FAIL: M` trong log, đừng chỉ nhìn màu.
- Runner Windows dùng chung hồ sơ `%APPDATA%\kho-dam-keo-hak` giữa các bước: script đã dọn khi `GITHUB_ACTIONS=true`; test mới phải tự cô lập.
- Dữ liệu tổng hợp tối thiểu làm engine báo lỗi hiển thị (ví dụ phiếu thiếu trường): test UI dùng thư mục dữ liệu riêng.
- `app.process()` ném lỗi sau khi app thoát; `app.close()` treo ở hộp thoại flush → dùng `app.exit(0)`.
