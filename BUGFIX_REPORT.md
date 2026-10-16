# BUGFIX_REPORT – v3.1.33

Mã lỗi theo CODE_AUDIT_V3.1.33.md. Mọi mục "Đã sửa" có test tự động (69 test, `npm test`) và/hoặc chạy thử app Electron thật (Linux, xvfb) — chưa chạy trên Windows.

| Mã | File / hàm | Nguyên nhân | Cách sửa | Bằng chứng |
|---|---|---|---|---|
| A1 | `db.js` open/inspect/recover/corruptError; `startup.js` | Mở CSDL rỗng khi file hỏng/thiếu | Ném `DB_HONG` (kind `hong`/`mat`); không bao giờ mở rỗng. Giao diện hỏi: khôi phục bản sao lưu hợp lệ mới nhất / mở thư mục rồi thoát / thoát. Không có sao lưu: "bắt đầu rỗng" phải xác nhận 2 lần. File hỏng được đổi tên `.hong-<giờ>`, không xóa. | `db.test.js` (hỏng có/không sao lưu, file thiếu, lần đầu), `startup.test.js` (6) |
| A2/A3 | `app.js` saveNow, `preload.js` onFlush, `main.js` đóng | "Đã lưu" gửi vô điều kiện; lưu chồng | Chuỗi lưu tuần tự; trả `{ok}`/`{ok:false,error}`; đóng chỉ khi `ok`, lỗi thì hỏi người dùng; hạn 15 giây | Chạy app thật: lưu, đóng, DB nguyên vẹn. **Chưa thấy hộp thoại lỗi khi đóng trên màn hình** (chỉ quan sát tiến trình còn sống sau 8 giây, DB nguyên vẹn) |
| A4 | `db.js` save | Ghi rỗng xóa hết | Từ chối khi gửi 0 phiếu mà DB có phiếu; sao lưu `kho-truoc-ghi-toan-bo` khi đổi ≥ max(20, 10%) | `db.test.js` |
| A5 | `main.js` dir:pick/dir:apply/dir:restart | Hủy khởi động lại → ghi lệch; chép thiếu | Tách chọn / áp dụng; chép ChungThu, LuuTru, backups, `kho.sqlite` sau cùng; tự khởi động lại | Chạy app thật đổi và đặt lại thư mục |
| A6 | `startup.js` | Ổ không truy cập → thoát | Thử lại / dùng mặc định lần này (cảnh báo `tamThoi`) / thoát | `startup.test.js` |
| A7 | `db.js` restoreBackup | Không kiểm tra | Kiểm tra bản sao lưu, sao lưu `kho-truoc-khoi-phuc` bắt buộc, hoàn nguyên khi lỗi | `db.test.js` |
| B1 | `db.js` dailyBackup, `main.js` | Lỗi sao lưu bị nuốt | Mở thử bản vừa tạo; ghi `lastBackup`/`backupError`; báo `app:notice` | `db.test.js` |
| B2/B3 | `db.js` rotateBackups, localDay | Quay vòng gộp; ngày UTC | Giữ riêng 60 bản ngày + 30 bản `kho-truoc-*`; ngày giờ địa phương | `db.test.js` |
| B4 | `db.js` applyDelta | Thiếu id | Từ chối, báo "Dòng … thiếu …"; sao lưu khi xóa ≥20 hoặc ghi ≥300 | `db.test.js` |
| B5 | `main.js` | Thiếu kiểm tra nguồn gọi | `chk(e)` + kiểm kiểu đối số mọi kênh IPC | Rà mã; app thật chạy bình thường |
| B6 | `app.js` esc | Thiếu thoát `'` | Thoát thêm `'`; sửa chỗ `${r.ten}` | Rà mã (chỉ 2 chỗ) |
| B8 | `engine.test.js` | Test đạt giả | Bỏ qua có ghi rõ lý do | Chạy: 25 đạt, 0 bỏ qua, tái tạo clBD −706,5587 |
| C1/C2 | `main.js`, `scripts/check-deps.js` | — | Đổi lời; `pretest` báo thiếu `npm install` | Cài sạch từ zip 3.1.32: 41/41 |

## Thay đổi hành vi có chủ đích
Test cũ "file hỏng → tự mở bản sao lưu" **không còn đúng** và đã được thay bằng các test DB_HONG/recover: app không còn tự khôi phục âm thầm, mà hỏi người dùng. Đây là thay đổi thiết kế, không phải sửa test cho qua.

## Khác
* Đọc số liệu từ PDF chứng thư (pdfjs-dist): 19 file thật, chỉ ~10 đọc đủ trường ⇒ luôn hiện giá trị để người dùng xác nhận, không tự điền.
* THEO_XUAT dùng `dkThucTe` làm chuẩn; `DK_CHENH_LO` bỏ qua XB có `dkThucTe`.
