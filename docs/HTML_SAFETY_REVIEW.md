# Rà soát hiển thị HTML

## Phạm vi và cách hiểu báo cáo

Bộ quét đánh dấu 58 lệnh gán innerHTML trong renderer-src/app.js. Đây là danh sách vị trí cần xem xét, không phải số lỗ hổng đã xác nhận. Các vị trí gọi v.html(), modal body và bảng ghép HTML cần lần theo nơi tạo chuỗi; không thể kết luận an toàn chỉ bằng đếm innerHTML.

## Các vấn đề đã tái hiện và sửa

- Thông báo trùng mã tại 5 màn hình danh mục (lô, trạm cân, đối tác, kho, hình thức) đưa mã nhập trực tiếp vào HTML. Nay escape toàn bộ thông báo dạng chữ.
- Cảnh báo vượt tồn/đóng lô/thiếu tỷ lệ tiêu hao và tháng vận chuyển có trường kho/lô/tháng chưa escape. Nay escape dữ liệu ở nơi ghép, giữ thẻ định dạng cố định.
- ID phiếu và dữ liệu thô từ trường số nhập tệp có thể chứa dấu nháy và thoát khỏi thuộc tính HTML. Nay escape giá trị thuộc tính; dữ liệu gốc trong state không bị đổi.
- Gia cố nhãn kỳ, ngày hiển thị trực tiếp, thông tin nguồn phiếu, mã hình thức và tên kho trong phần xem trước.
- Đồng bộ mã app đã sửa vào src/renderer/index.html để bản giao diện ghép sẵn cũng được bảo vệ. npm build:renderer vẫn là cách dựng chính thức.

## Bằng chứng kiểm thử

10 kiểm thử trong tests/html-safety.test.js chạy các callback/đoạn dựng giao diện thực của app với dữ liệu giả lập: dấu nháy, <img>, dấu &, mã và tên tiếng Việt. Cả 10 thất bại khi chạy trên mã trước sửa và cả 10 đạt sau sửa. Kiểm tra giữ nguyên số lượng thông thường và các thẻ in đậm cố định trong cảnh báo.

Các bài kiểm thử này kiểm tra chuỗi HTML tạo ra, không chạy trình duyệt hay chứng minh thực thi script trong ứng dụng Electron. Không dùng dữ liệu kho thật.

## Những vị trí tiếp tục được đánh dấu

Các thông báo cố định, số đã định dạng, dữ liệu đã qua esc() và các khối HTML do ứng dụng tự dựng vẫn dùng innerHTML, nên bộ quét vẫn báo 58 vị trí. Không tắt luật hoặc thêm bỏ qua để làm giảm số cảnh báo. Đây là lớp bảo vệ đầu ra cho các luồng đã nêu, chưa phải chứng nhận an toàn toàn bộ ứng dụng hoặc kiểm thử giao diện/cài đặt tương tác.
