# TEST_REPORT – v3.1.33

## 1. Kết quả `npm test`
69 test: engine 25, db 15, paths 7, pdftext 2, startup 6, regression 14. Kết quả cuối cùng ghi ở cuối file sau lần chạy build chính thức (mục 6).

Dữ liệu trong `regression.test.js` là **giả lập** (bộ ngẫu nhiên cố định), không phải dữ liệu kho thật. Test Excel đối chiếu dùng file kho 18/09 thật của người dùng; khi thiếu file/thư viện sẽ bỏ qua có báo.

## 2. Phạm vi kiểm
* BDMT = MT × độ khô; không độ khô mặc định; không làm tròn sớm; bất biến; FIFO nhiều lô; phiếu chênh lệch idempotent, không trùng CL, không đụng kỳ khóa (14 test hồi quy).
* DB: hỏng/thiếu/lần đầu, sao lưu có xác minh, quay vòng, khôi phục, chặn ghi rỗng, chặn thiếu id.
* Khởi động (`startup.js`): các nhánh hộp thoại.
* Đường dẫn (`paths`), đọc PDF (`pdftext`).

## 3. Kiểm thử đột biến (mutation)
Chủ động chèn 3 lỗi vào bản sao để xem bộ test có bắt không: lỗi 1 làm 7/14 test hồi quy fail; lỗi 2 và 3 mỗi lỗi làm 2 test fail. Bộ test có hiệu lực với phần chênh lệch tự động.

## 4. Chạy thật Electron (Linux, xvfb, CDP)
Lưu → đóng app → mở lại; đổi/đặt lại thư mục dữ liệu; đọc PDF trong Electron 31.7.7; `require`/`process` không tồn tại ở renderer.

## 5. Hiệu năng
Bảng ở CODE_AUDIT_V3.1.33.md mục 3 (1k/10k/50k/100k phiếu, dữ liệu giả lập, 2 luồng CPU, 8 GB RAM).

## 6. Giới hạn trung thực
* Chưa chạy file .exe trên Windows; chỉ chạy cùng mã nguồn trên Electron Linux.
* Chưa thấy hộp thoại lỗi khi đóng app trên màn hình.
* Không đo độ phản hồi giao diện; không test "mượn một lần trả nhiều lần" (`bdSoMuon` còn trong `app.js`).
* Cài sạch từ zip: phải `npm install` trước `npm test`.

## 7. Kết quả chạy chính thức trước khi build
`npm test`: tests 69, pass 69, fail 0, skipped 0 (11/10/2026, Node 22, Linux). SHA-256 Setup: ef450bef…830738d; Portable: e3c12113…6001d8d (đã đối chiếu sau khi chia/ghép).
