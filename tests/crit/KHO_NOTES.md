# KHO-01..30: ghi chú nghiệm thu (đề xuất trạng thái)

Nguồn tiêu chí: `docs/standards/09_KHO/HAK_KHO_OFFLINE_ACCEPTANCE_CHECKLIST.md`. Mỗi test dùng `crit('KHO-nn', …)` và chỉ gắn thẻ khi chính test đó khẳng định cột Expected.
Dữ liệu: fixture TỔNG HỢP `tests/fixtures/kho-synth/` (không dữ liệu thật). Số `expected` trong `kho_tonghop.json` do người tính tay từ danh sách phiếu, không sinh từ engine.
Không đổi công thức hay quy tắc nghiệp vụ. Ca dữ liệu thật (`KHO_XLSX`) vẫn skip, không tính PASS.

| ID | Trạng thái đề xuất | Lý do / phạm vi chứng minh | Tệp test |
|---|---|---|---|
| KHO-01 | PASS | Ba công ty A/B/C mở luân phiên: DB, ChungThu, LuuTru độc lập, hash DB không đổi; khôi phục bản của công ty khác bị chặn (`MST_MISMATCH`). | tests/crit/kho-01-02-co-lap-vi-tri.test.js |
| KHO-02 | PASS (phần logic) | Đổi tên thư mục Portable giữ DB; chỉ chép EXE không tạo DB trắng; Setup dùng userData/DuLieu; `duLieuDir` do người dùng chọn được ưu tiên. Trình cài Setup thật và Electron E2E nằm ở `tests/v33-*` / script e2e (Agent D), không chạy ở đây. | tests/crit/kho-01-02-co-lap-vi-tri.test.js |
| KHO-03 | PASS | Số phiếu và tổng nhập MT/BDMT khớp fixture sau khi lưu SQLite và mở lại; phiếu xóa/kế hoạch không tính. | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-04 | PASS | Xuất kho tương tự KHO-03 (theo kho, nghiệp vụ XB và mọi XK). | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-05 | PASS | Tồn đầu lô/kỳ (TON_DAU/CHUYEN_LO) khớp số tính tay. | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-06 | PASS | Tồn cuối theo kho, lô, kỳ khớp baseline. | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-07 | PASS | MT theo kho/lô/tháng. | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-08 | PASS | BDMT (độ khô, tiêu hao sản xuất). | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-09 | PASS | Độ ẩm/độ khô bình quân và biên 0–1. | tests/crit/kho-03-09-so-lieu-kho.test.js |
| KHO-10 | PASS | Chứng thư: SHA-256 + manifest, khôi phục khi mất thư mục, bản phản chiếu bị sửa bị loại, gói zip. Đã sửa lỗi sản phẩm (xem bên dưới). | tests/crit/kho-10-12-chung-thu.test.js |
| KHO-11 | PASS | OCR tesseract thật trên ảnh chứng thư tổng hợp (cả ảnh xoay 90°) đọc đúng trường. Không thay thế OCR trên chứng thư thật. | tests/crit/kho-10-12-chung-thu.test.js |
| KHO-12 | PASS | `pdfText` trên PDF tổng hợp; đọc chứng thư không tự ghi vào phiếu (`ct:readText` không ghi, `p.ct` chỉ đặt khi bấm áp dụng). | tests/crit/kho-10-12-chung-thu.test.js |
| KHO-13 | PASS | Form lập phiếu thật: từ chối thiếu trường/độ khô ngoài 0–1/lô đóng/khóa sổ; nhập đúng ghi đúng số. | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-14 | PASS | Nhập Excel qua tệp .xlsx thật (ngày serial lẫn chuỗi, dòng Total, dòng thiếu ngày, phiếu cân mã giữ số 0). | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-15 | PASS | Chống trùng (lập tay, nhập lại phiếu cân, nhập lại sổ kho). | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-16 | PASS | Mã lô và liên kết chứng từ bảo toàn qua SQLite, lưu trữ lô, gộp năm. | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-17 | PASS | Báo cáo theo lô/kho (hàm báo cáo thật) khớp số tính tay. | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-18 | PASS | Xuất bán: MT, độ khô, BDMT, chênh, liên kết chứng từ qua SQLite. | tests/crit/kho-13-18-nhap-lieu-lo-xuat-ban.test.js |
| KHO-19 | PASS | `doiSoatLo` không lệch, `bckk` theo lô/kho, tồn theo kỳ, `runningBalance`, `canDoiXuatBan` đúng phần còn lệch. | tests/crit/kho-19-22-can-doi-nam.test.js |
| KHO-20 | PASS | So sánh năm thật (`ltTongThang` + `ssNam`): tổng năm tính tay, lọc tháng/kho/năm/mùa. | tests/crit/kho-19-22-can-doi-nam.test.js |
| KHO-21 | PASS | Kết quả so sánh năm trước/sau nâng cấp schema v1→v2 bằng nhau từng số (tất cả kho, K1, K2). | tests/crit/kho-19-22-can-doi-nam.test.js |
| KHO-22 | PASS | Chuyển năm = chuyển lô cuối năm → tồn đầu lô mới + lưu trữ lô: tồn đầu = tồn cuối, tổng năm và tồn toàn kho không đổi, lịch sử đọc lại từng trường, gộp năm/da_gop/removeLo. Quy trình "chuyển năm" trong ứng dụng là chuỗi này, không có chức năng riêng. | tests/crit/kho-19-22-can-doi-nam.test.js |
| KHO-23 | PASS | `reportExcel` thật: đọc lại .xlsx bằng ExcelJS (khổ A4, hướng, fitToPage, lặp dòng tiêu đề, chân trang, định dạng số, viền dòng tổng, số liệu = mô hình = số tính tay); xuất mẫu nhập `toSheetsAOA` → .xlsx → `parseWorkbook` khớp từng phiếu. Không mở bằng Excel thật. | tests/crit/kho-23-24-xuat-excel-in.test.js |
| KHO-24 | PASS (phần HTML) | `reportHtml` thật: `@page A4`, thead lặp, không cắt dòng, tổng khớp, escape HTML. Việc in ra giấy/PDF bằng Chromium (số trang thực tế) là E2E, không kiểm ở đây. | tests/crit/kho-23-24-xuat-excel-in.test.js |
| KHO-25 | PASS (phía ứng dụng) | Liên kết gửi Web App: đúng đơn vị/nguồn `app_kho`/địa chỉ riêng từng công ty, số liệu khớp sổ, so với lần gửi trước phát hiện đúng phần khác (`gbcKhac`), lịch sử lọc theo đơn vị. Đồng bộ chỉ là liên kết mở trình duyệt (không có kênh mạng). Quy tắc hợp nhất phía Google Apps Script (Web App) nằm ngoài repo nên không kiểm được. | tests/crit/kho-25-26-webapp-offline.test.js |
| KHO-26 | PASS | CSP `connect-src 'none'`, không mã gọi mạng trong src/renderer-src, chặn fetch/http/net/dns vẫn lưu/sao lưu/khôi phục; lỗi ghi giữa chừng không hỏng dữ liệu; khôi phục bản cũ sinh bản an toàn chứa dữ liệu mới. | tests/crit/kho-25-26-webapp-offline.test.js |
| KHO-27 | PASS | `restoreBackup` đưa DB + ChungThu + LuuTru về đồng bộ, đúng SHA-256, không ghi đè tệp đang có. | tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js |
| KHO-28 | PASS | v1→v2: từng trường giữ nguyên, bản sao lưu nguồn giữ nguyên byte, mở lại không nâng cấp lần nữa (đã sửa lỗi sản phẩm), schema mới hơn bị từ chối. | tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js |
| KHO-29 | PASS | Tiến trình con tự SIGKILL ở 4 pha lưu CSDL (trước tmp, giữa tmp, sau tmp trước đổi tên, sau đổi tên) và 3 pha ghi lưu trữ: mở lại nhất quán (bản cũ nguyên byte hoặc bản mới đầy đủ), lưu lại được. Mô phỏng ở mức `fs` (kill tiến trình), không mô phỏng mất điện/ổ đĩa. | tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js (+ tests/fixtures/kho-synth/crash-child.js) |
| KHO-30 | PASS | Nâng cấp 3.8.0 → 3.9.0 + schema v1→v2: mọi phiếu/cân xe/kiểm kê/ảnh chụp/cấu hình giống từng trường, tổng MT/BDMT, tồn từng kho/lô, tệp chứng thư và lưu trữ nguyên byte, bản sao lưu trước nâng cấp. | tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js |

## Ca dữ liệu thật (NOT_RUN)
- `KHO_XLSX` (hồi quy trên sổ kho thật trong `tests/engine.test.js` và các tệp thật khác) vẫn skip khi thiếu tệp; trạng thái NOT_RUN, không tính PASS. Bằng chứng PASS ở trên đến từ fixture tổng hợp, chưa thay được đối chiếu số liệu thật của kế toán.
- Setup installer thật, Electron E2E, in giấy/PDF thật, Excel thật, OCR trên chứng thư thật: NOT_RUN ở nhóm test này.

## Lỗi sản phẩm đã sửa (src/db.js)
1. `restoreChungThu()` chép lại chứng thư từ bản phản chiếu mà không kiểm SHA-256, nên bản phản chiếu bị sửa/hỏng vẫn được khôi phục. Nay dùng `restoreMissing` với manifest: tệp sai mã bị bỏ qua và liệt kê ở `bad`; kết quả lưu ở `lastChungThuRestore` và `_meta.chungThuKhoiPhuc`. (KHO-10, KHO-27)
2. `migrate()` nâng cấp schema trong bộ nhớ nhưng không ghi dấu `schema_version = 2` xuống đĩa; mở lại lần sau nâng cấp lại từ v1 và sinh thêm một bản `kho-truoc-v2-*`. Nay ghi ngay sau khi nâng cấp. (KHO-28)

## Cách chạy
`node --test tests/crit/kho-*.test.js`
