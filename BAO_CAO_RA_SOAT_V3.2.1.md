# Báo cáo rà soát và prompt nâng cấp – HAK_KHO_OFFLINE (mốc v3.2.0, nhánh `audit/3.2-ra-soat`)

Ngày rà soát: 22/11/2026 · Mốc mã: `main` của HAK_KHO_OFFLINE = `286fd76` (v3.2.0 + đồng bộ Web App) · Web App `TH_NHAPKHO_HAK` main = `52b7564`.
Mọi kiểm tra chạy trên **dữ liệu mẫu tự tạo**; không đọc, không ghi dữ liệu kho thật. Không gộp vào `main`.

## 0. Cách rà soát và công cụ đã dùng

| Công cụ / repo | Dùng để | Kết quả |
|---|---|---|
| `HAK_CODE_QUALITY_TEST` (CLI `hak-quality`) | Quét tĩnh mã app và Web App | App: 94 tệp, 1 lỗi (giả, xem L-12), 3 cảnh báo. Web App: 3 tệp, 0 lỗi, 2 cảnh báo (tệp dài). Liên kết `Code.gs` ↔ `Index.html` đủ. |
| `HAK_SMART_FILTER` | Đối chiếu lõi bộ lọc | Lõi trong app **giống hệt** bản gốc `555d29c` (khác 1 dòng ghi chú). |
| `HAK-Enterprise-Design-System` | Tiêu chí bố cục 1366×768 / 1920×1080, mẫu tab | Dùng làm chuẩn đo (mục 4). |
| Electron + Playwright (dữ liệu mẫu) | Chạy thật: Cài đặt theo tab, chống trùng phiếu, quét 31 màn × 2 khung hình | Số liệu ở các mục dưới. |
| `ruflo` | Bộ điều phối agent cho Claude Code | **Chưa dùng cho việc rà soát này**: chỉ đọc README, đây là công cụ điều phối agent, không có bộ kiểm tra mã kho. Không áp dụng mã nào từ repo này. |
| `HAK_AI_SKILLS` | Danh mục kỹ năng | Mới là danh sách đề xuất, chưa có skill nào xây dựng. Không dùng. |

**Lưu ý đồng bộ:** bản mã Web App tôi gửi trước đó (commit `ee67337`) đã **cũ**. Web App `main` nay là `52b7564` (thêm "Đối chiếu App – Web", `candoiBDMTThucTe`, `loVetBaiApp`). Hãy dùng bản `main` mới.

## 1. Đã sửa trong nhánh này (kèm kiểm chứng)

1. **Cài đặt chia 5 tab** (trước: 9 khối dồn một trang): *Quy tắc & tính toán · Sao lưu & dữ liệu · Lưu trữ lô / năm · Gửi báo cáo & Web App · Đơn vị & người dùng*. Tab chọn được nhớ trong phiên; mọi ô và nút giữ nguyên mã nên các chức năng cũ không đổi. Kiểm chứng: 5 tab chuyển đúng, 0 cuộn ngang, bấm "Lưu quy tắc" vẫn ở đúng tab.
2. **Chống nhập trùng phiếu lập tay** (`view-lap-phieu.js`): phiếu cùng loại, kho, ngày, hình thức, lô, khối lượng với phiếu lập tay đã có → cảnh báo, bấm Lưu lần nữa mới ghi. Phiếu từ phiếu cân và phiếu hệ thống không xét (nhiều xe cùng số cân là bình thường). Kiểm chứng trên Electron: lần 2 hiện cảnh báo nêu mã phiếu trùng, xác nhận thì ghi (2 phiếu).
3. Menu "Đối chiếu nghiệm thu" thiếu biểu tượng → thêm.
4. `.gitignore`: chặn tệp tạm kiểm thử ở thư mục gốc (`web*.html`, `test*.html`, `*.png`).
5. Test mới `tests/nhap-lieu.test.js` (3 ca). `npm test`: **195 đạt, 0 lỗi, 1 bỏ qua** (ca hồi quy `KHO_XLSX` thiếu file kho thật, chưa chạy).

## 2. Lỗi và rủi ro còn lại (chưa sửa) – có hướng sửa

| Mã | Mức | Vấn đề và bằng chứng | Hướng sửa |
|---|---|---|---|
| **B-1** | **Cao** | **Thư mục `LuuTru` (tệp lưu trữ lô / năm) không nằm trong sao lưu.** `db.js › dailyBackup` chỉ chép `kho.sqlite` và phản chiếu `ChungThu`. Gói JSON (`export-du-lieu.js › backupPayload`) chỉ có trạng thái và chứng thư. Phiếu đã lưu trữ bị chuyển khỏi CSDL chính nên mất ổ đĩa là mất lô đã lưu trữ. | Phản chiếu `LuuTru` vào `backups/LuuTru` giống `mirrorChungThu`; thêm tùy chọn "kèm lưu trữ" cho gói JSON; kiểm tra băm khi sao lưu. |
| **B-2** | Trung bình | **Khôi phục JSON yếu hơn khôi phục SQLite.** `restore()` chỉ kiểm cờ `app`; thiếu `state.phieu` hoặc `snapshots` thì ném lỗi chung; không kiểm `version`, trùng id. Không tạo bản an toàn riêng trước khi thay (chỉ có bản `ghi-toan-bo` khi số lượng chênh lớn). Khôi phục SQLite thì có bản `kho-truoc-khoi-phuc`. | Gọi `safetyBackup('khoi-phuc-json')`; kiểm cấu trúc, `version`, id duy nhất; hiện so sánh trước / sau (số phiếu, lô, ngày cuối) trước khi xác nhận. |
| **B-3** | Trung bình | Ba kênh dữ liệu tên gần nhau: "Sao lưu ra file (.json)", "Xuất dữ liệu trao đổi (JSON)", bản SQLite tự động. Người dùng dễ nhầm đâu là bản khôi phục đầy đủ. | Đặt tên theo mục đích: *Sao lưu đầy đủ (.zip: SQLite + JSON + ChungThu + LuuTru + manifest SHA-256)*, *Trao đổi với Web App / máy khác (JSON)*. Thêm "kiểm thử khôi phục thử" (mở bản sao ở bộ nhớ, không ghi đè). |
| **D-1** | Thấp | Chỉ `dcam-ui.js` có cờ `busy` chống bấm đúp. Các hộp thoại khác dựa vào việc hộp thoại đóng ngay khi lưu. Luồng bất đồng bộ (nhập phiếu cân, đóng lô lớn) chưa bảo vệ chung. | Bọc chung ở `modal()`: khóa nút chính khi hàm xử lý đang chạy (trả `Promise`). |
| **Q-1** | Thấp | `view-phieu-cho-duyet.js` dòng 51–53: "Trả lại" phiếu chờ duyệt xóa mềm phiếu `DAO` / `CDTC` / `KQL` mà không kiểm khóa sổ hoặc lô đã đóng. | Gọi `chanKhoa(p.ngay)` và `loDong(p.dot)` như các luồng xóa khác. |
| **L-1** | Thấp | Màn "Tất cả phiếu": ô ghi chú dài của phiếu DCAM bị cắt `…` (2/62 phép đo). | Thêm `title` (tooltip) hoặc cho xuống dòng tối đa 2 dòng. |
| **L-12** | Thông tin | Công cụ chất lượng báo "lỗi cú pháp" ở `scripts/build-renderer.js:15` (`return` cấp mô-đun). Là **báo động giả**: Node bọc CommonJS trong hàm. | Đổi thành `if (require.main === module) main();` để quét sạch. |
| **L-2** | Thông tin | `engine.js` 1.735 dòng, `Code.gs` 5.511 dòng, `Index.html` 3.017 dòng (cảnh báo tệp dài). | Tách tiếp như đã làm với giao diện (42 mô-đun); Web App: chia theo nhóm hàm (báo cáo, đối chiếu, phân quyền). |
| **H-1** | Thông tin | Từng đưa nhầm `web1.html` (2,9 MB) vào lịch sử ở 3.1.73 (đã gỡ ở v3.2.0, nhưng vẫn nằm trong lịch sử). | Đã thêm `.gitignore`; đề xuất kiểm tra CI chặn tệp > 1 MB ngoài `src/renderer`. |

**Đã kiểm và ổn:** ghi tệp nguyên tử (`.tmp` + `rename`), kiểm tra bản sao lưu vừa tạo, xoay vòng 60 bản ngày, bản an toàn trước thao tác lớn, bản chốt từng năm, tự nạp lại khi ghi lỗi (đã thử bằng giả lập lỗi). Mã danh mục (lô, trạm, đối tác, kho, hình thức) đều kiểm trùng. Phiếu cân chống nhập trùng theo trạm + số phiếu. Không thấy ô sửa tay số chứng từ trong form sửa phiếu (số do hệ thống sinh). Xóa phiếu là xóa mềm kèm lý do và có hoàn tác.

## 3. Bộ lọc thông minh (mục 5)
- Lõi giống hệt `HAK_SMART_FILTER@555d29c`; dùng ở 7 màn (xuất bán, sổ nhật ký, phiếu cân, nghi vấn, sổ mượn, thống kê độ khô, tra cứu) và Tất cả phiếu.
- **Chưa dùng ở** Tồn kho theo lô, Nhập – xuất theo kho, Hao hụt theo lô, Đối chiếu liên kho, Phiếu theo nghiệp vụ, Pivot tùy biến, Tổng quan, Cân đối: các màn này vẫn dùng ô chọn rời, không có chip điều kiện, bộ lọc đã lưu, lọc theo kỳ.
- Repo gốc có `ui/filter-popover.js`; app đang dùng thanh `sfTopBar` riêng, chưa dùng popover.
- **Đề xuất:** đưa bộ lọc vào Tồn kho theo lô, Hao hụt, Nhập – xuất theo kho, Phiếu theo nghiệp vụ trước (cùng `screenId`, bộ lọc đã lưu theo màn); thêm kỳ (`ky`) mặc định là lô đang mở; khi sửa lõi thì sửa ở repo gốc rồi sao chép lại (đúng ghi chú đầu tệp).

## 4. Bố cục (mục 4)
Quét tự động 31 màn × 2 khung (1366×768, 1920×1080), đo: cuộn ngang trang, chữ bị cắt, từ bị bẻ giữa chừng, nút tràn khỏi khung cha → **60/62 phép đo sạch**; 2 phép còn lại là L-1. Tiêu đề cột "STT" bị bẻ (ST/T) đã sửa ở 3.1.77. Giới hạn: bộ dữ liệu mẫu nhỏ nên chưa phản ánh bảng rất dài; cần chạy lại với dữ liệu lớn.

## 5. Đồng bộ với Web App `TH_NHAPKHO_HAK`
- Đã đồng bộ (do bạn làm ở 3.2.0 / Web 52b7564): `candoiBDMTThucTe`, `loVetBaiApp`, Đối chiếu App – Web.
- **Chưa có ở Web App:** các báo cáo theo lô, đơn vị kg (đóng lô, hao hụt, thực hiện đơn hàng, cân đối theo lô, DGL 3.1.74–3.1.77) và cảnh báo "cần đánh giá lại DGL".
- Đề xuất: app gửi bảng tổng hợp theo lô (kg) kèm mã lô; Web App thêm trang chỉ đọc "Báo cáo theo lô" dùng đúng cột và đơn vị như app; thêm test hợp đồng JSON giữa hai bên (`tests/sync.test.js` đã có nền).

## 6. Nhánh nên xóa để gọn GitHub

**HAK_KHO_OFFLINE** (`main` + các nhánh còn lại)

| Nhánh | Tình trạng | Đề xuất |
|---|---|---|
| `v3.2.0` | Đã gộp vào `main` (PR #21), không còn commit riêng | **Xóa** |
| `codex/acceptance-3.1.78`, `codex/handover-3.1.79` | Chứa công việc 3.1.78 / 3.1.79 (nghiệm thu, đối chiếu nghiệm thu, sao lưu nâng cấp). `main` đã có `nghiem-thu.js` và `tests/release-acceptance.test.js`, commit v3.2.0 ghi "tích hợp 3.1.79". Hai commit chưa trùng mã băm | **Xóa sau khi bạn xác nhận** đã tích hợp đủ (so thử bằng `git diff main...origin/codex/handover-3.1.79`) |
| `audit/3.2-ra-soat` (nhánh này) | Chờ bạn quyết | Mở PR hoặc bỏ |

**TH_NHAPKHO_HAK** (`main` + 6 nhánh)

| Nhánh | Tình trạng | Đề xuất |
|---|---|---|
| `app-kho-dien-san-bao-cao` | Đã gộp (PR #1), 0 commit riêng | **Xóa** |
| `go-thu-nghiem-dong-bo-app` | Đã gộp (PR #2, squash) | **Xóa** |
| `fix/phan-quyen` | 0 commit riêng, đã nằm trong `main` | **Xóa** |
| `feature/dong-bo-cl-do-am-can-bdmt-doi-chieu` | 0 commit riêng | **Xóa** |
| `claude/email-validation-testing-53tbng` | Tháng 9, 5 commit chưa gộp, liên quan hệ thống Nghiệp vụ kho thử nghiệm (đã gỡ khỏi `main`) | **Xóa** |
| `claude/test-code-bug-refinement-g5hi88` | 7 commit chưa gộp (có merge `main` cũ) | **Xem lại** rồi xóa nếu không còn việc dở |

Xóa nhánh: GitHub › Branches › biểu tượng thùng rác, hoặc `git push origin --delete <tên>` trên máy bạn (phiên này bị proxy chặn lệnh xóa).

## 7. Prompt tiếp theo (sao chép dùng)

**P-A (sao lưu, mức cao):** "Trong HAK_KHO_OFFLINE nhánh từ `main`: (1) phản chiếu `LuuTru` vào `backups/LuuTru` giống `mirrorChungThu`, kèm băm SHA-256 và kiểm đọc lại; (2) thêm `safetyBackup('khoi-phuc-json')` và kiểm cấu trúc / `version` / id trùng trước khi khôi phục JSON, hiện so sánh trước – sau; (3) gói sao lưu đầy đủ `.zip` có `manifest.json`; (4) thử khôi phục khô (dry-run) không ghi đè. Test: lỗi ghi giữa chừng, tệp JSON hỏng, thiếu lưu trữ. Không dùng dữ liệu thật."

**P-B (nhập liệu):** "Bọc chung `modal()` chống bấm đúp khi hàm xử lý trả `Promise`; thêm kiểm khóa sổ / lô đóng ở `view-phieu-cho-duyet.js` 51–53; thêm tooltip cho ô ghi chú bị cắt ở Tất cả phiếu; chạy lại quét bố cục với bộ dữ liệu lớn (≥ 5.000 phiếu)."

**P-C (bộ lọc):** "Đưa `HAK_SMART_FILTER` vào Tồn kho theo lô, Hao hụt theo lô, Nhập – xuất theo kho, Phiếu theo nghiệp vụ; bộ lọc đã lưu theo `screenId`; kỳ mặc định theo lô đang mở; test: không kết quả, ngày sai, lưu / tải bộ lọc."

**P-D (Web App):** "Trong `TH_NHAPKHO_HAK` (nhánh từ `main` 52b7564): thêm trang chỉ đọc Báo cáo theo lô (kg) lấy từ bảng tổng hợp theo lô app gửi; cùng cột và đơn vị như app; thêm test hợp đồng JSON hai chiều."
