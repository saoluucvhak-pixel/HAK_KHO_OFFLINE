# CODE_AUDIT_V3.1.33 – Kết quả rà soát mã nguồn Kho dăm keo HAK v3.1.32

Ngày rà soát: 11/10/2026. Phạm vi đã đọc kỹ: `src/main.js`, `src/db.js`, `src/preload.js`, `src/paths.js`, `src/pdftext.js`, `package.json`, cấu hình đóng gói, `tests/`, khối `syncChenhLech` và luồng lưu / đóng / khôi phục trong `renderer-src/app.js`, các hàm `calc`, `effBdmt`, `tonKho`, `resolve` (phần FIFO), `validate` trong `renderer-src/engine.js`. **Chưa đọc từng dòng** toàn bộ `app.js` (4.748 dòng); các mục về giao diện là rà soát mẫu và tìm kiếm có chủ đích, không phải kiểm toán đầy đủ.

Mức độ: Critical > High > Medium > Low. Trạng thái: **Đã sửa** (bằng chứng ở BUGFIX_REPORT.md) hoặc **Mở** (ghi ở ROADMAP.md).

## 1. Phát hiện

| # | Mức | Vị trí | Phát hiện | Trạng thái |
|---|---|---|---|---|
| A1 | **Critical** | `db.js` `Store.open()` | File `kho.sqlite` hỏng: tự đổi tên rồi mở bản sao lưu mới nhất **không kiểm tra bản đó đọc được**; không có sao lưu thì **tạo CSDL rỗng** và cho chạy tiếp. File **thiếu** mà còn bản sao lưu cũng mở rỗng, không báo. | Đã sửa |
| A2 | High | `preload.js` `onFlush`, `app.js` `saveNow` | Khi đóng app luôn gửi "đã lưu" dù `saveNow()` lỗi (`dirty` vẫn true) ⇒ thoát im lặng, mất thay đổi chưa ghi. | Đã sửa |
| A3 | High | `app.js` `saveNow` | Hai lần gọi chồng nhau: lần hai thấy `dirty=false` nên trả về sớm trong khi lần một còn đang ghi (race). | Đã sửa |
| A4 | High | `main.js` `state:save`, `db.js` `save()` | Ghi toàn bộ thay thế mọi bảng; trạng thái rỗng gửi lên sẽ xóa sạch phiếu không cảnh báo, không sao lưu. | Đã sửa |
| A5 | High | `main.js` `dir:apply` | Đổi thư mục dữ liệu rồi bấm Hủy khi hỏi khởi động lại ⇒ tiếp tục ghi thư mục cũ, dữ liệu lệch hai nơi. Chỉ chép `kho.sqlite`/`ChungThu`, bỏ sót `LuuTru` và `backups`. | Đã sửa |
| A6 | High | `main.js` khởi động | Thư mục dữ liệu tùy chọn không truy cập được (ổ rời chưa cắm) ⇒ hộp thoại lỗi rồi thoát, không có lối ra. | Đã sửa |
| A7 | High | `db.js` `restoreBackup()` | Không kiểm tra bản sao lưu đọc được trước khi thay dữ liệu; sao lưu hiện tại thất bại vẫn khôi phục tiếp. | Đã sửa |
| B1 | Medium | `db.js` `dailyBackup()` | Lỗi sao lưu (đĩa đầy, thư mục khóa) bị nuốt hoặc ném sau khi đã COMMIT; người dùng không được báo; bản vừa tạo không được mở thử. | Đã sửa |
| B2 | Medium | `db.js` | Quay vòng giữ 60 bản gộp chung bản theo ngày với bản "trước nâng cấp / trước khôi phục" ⇒ bản an toàn có thể bị xóa. | Đã sửa |
| B3 | Medium | `db.js` | Tên bản sao lưu theo ngày dùng `toISOString()` (UTC): ở Việt Nam 0–7 giờ sáng vẫn tính ngày hôm trước. | Đã sửa |
| B4 | Medium | `db.js` `applyDelta()` | Dòng thiếu `id` vẫn được `INSERT OR REPLACE`. | Đã sửa |
| B5 | Medium | `main.js` | `state:*`, `backup:*`, `app:*`, `report:print` không kiểm tra nguồn gọi và kiểu đối số. | Đã sửa |
| B6 | Medium | `app.js` `esc()` | Không thoát dấu `'`; một chỗ chèn tên kho thô vào HTML. | Đã sửa 2 chỗ; rà đủ 49 vị trí `innerHTML`: **Mở** |
| B7 | Medium | CSP | `script-src 'self' 'unsafe-inline'` (do giao diện là một file HTML gộp). `connect-src 'none'`, `contextIsolation`, `sandbox`, `nodeIntegration:false` đúng. | Mở |
| B8 | Medium | `tests/engine.test.js` | Test hồi quy file kho 18/09 `return` im lặng khi thiếu `xlsx` ⇒ đạt giả. | Đã sửa (bỏ qua có ghi lý do) |
| B9 | Medium | `engine.js` `resolve` (`L.q.shift()`) | Chi phí tăng nhanh khi hàng đợi lô dài: 100.000 phiếu ≈ 3 giây (mục 3). | Mở |
| B10 | Medium | Cấu trúc | `app.js` 4.748 dòng chứa logic nghiệp vụ (`syncChenhLech`, `tonMTNgay`, `kiemXuatVuot`, `bdSoMuon`…); test phải trích khối mã (`tests/helpers/loadSync.js`) — giải pháp tạm. | Mở |
| C1 | Low | `main.js` | Hộp thoại lỗi chưa bắt khẳng định "dữ liệu không bị ảnh hưởng" không kiểm chứng. | Đã sửa (đổi lời) |
| C2 | Low | `package.json` | Chạy `npm test` khi chưa `npm install` báo lỗi khó hiểu (zip không có `node_modules`). | Đã sửa (`pretest` báo rõ) |
| C3 | Low | `app.js` | `window.open().document.write` ở nhánh trình duyệt (bản Electron không dùng). | Ghi nhận |

## 2. Phần kiểm chứng là đúng

* `BDMT = MT × độ khô` (`effBdmt`); BDMT nhập tay ưu tiên; không có độ khô mặc định ngầm (test riêng).
* Độ khô nội bộ là **phân số 0–1** (0,48), không phải %; không đổi để khỏi làm sai dữ liệu cũ. Tương đương: `BDMT = MT × (1 − ẩm/100)`.
* SX thiếu tỷ lệ tiêu hao bị loại khỏi tổng và có quy tắc `THIEU_TIEU_HAO`, không tự điền.
* `applyDelta` trong giao dịch, ghi file nguyên tử, `integrity_check` khi mở, nâng cấp schema có sao lưu trước.
* `audit_log` chỉ thêm; sửa/hủy/khôi phục/khóa sổ đều ghi log.
* Phiếu chênh lệch tự động idempotent (ID `CL-<id phiếu xuất>`, cập nhật tại chỗ, không đụng kỳ khóa) — 6 test.

## 3. Đo hiệu năng

Dữ liệu **giả lập** (sinh bằng bộ ngẫu nhiên cố định). Máy: Intel(R) Xeon(R) Processor @ 2.80GHz × 2 luồng, RAM 8 GB, Node v22.22.0, linux 6.18.44-fc-v114. Đơn vị ms.

| Số phiếu | resolve | validate | tồn kho | lọc | ghi toàn bộ | ghi 100 dòng sửa | đọc lại | mở file | cỡ file | RAM |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1.000 | 23 | 22 | 2 | 0 | 64 | 20 | 53 | 11 | 0.3 MB | 102 MB |
| 10.000 | 131 | 69 | 5 | 0 | 203 | 64 | 110 | 56 | 2.3 MB | 133 MB |
| 50.000 | 753 | 266 | 9 | 3 | 803 | 361 | 483 | 297 | 11.4 MB | 263 MB |
| 100.000 | 3.042 | 427 | 17 | 5 | 1.633 | 769 | 983 | 615 | 23 MB | 388 MB |


\* RAM là RSS của cả tiến trình, cộng dồn qua các lần đo liên tiếp. Chưa đo: nhập Excel phiếu cân, xuất báo cáo Excel, độ phản hồi giao diện (cần máy Windows thật).

## 4. Chưa làm trong 3.1.33

Xem ROADMAP.md: tách module, sổ chênh lệch 6 loại, dashboard/bảng mới, rà đủ `innerHTML`, bỏ `'unsafe-inline'`, sửa chi phí hàng đợi lô, đo giao diện trên Windows.
