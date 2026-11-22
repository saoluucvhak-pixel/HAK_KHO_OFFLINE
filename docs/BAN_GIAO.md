# Bàn giao HAK Kho (từ 3.1.79, cập nhật cho 3.2.1)

## Đối chiếu nghiệm thu
Mở Kiểm soát & đóng lô → Đối chiếu nghiệm thu. Chọn ngày, kho và lô rồi xuất Excel. Bảng so nguồn Sổ kho, Nhập–Xuất–Tồn và chi tiết chứng từ, quy về kg. Dòng Khớp xác nhận các nguồn tính nhất quán. Người nghiệm thu đối chiếu tiếp với phiếu cân và biên bản kiểm kê.

## Biên bản kiểm thử
Chạy npm run acceptance. Kết quả ở dist/acceptance/acceptance.json và tests.tap, có phiên bản, commit, trạng thái mã chưa commit, số test đạt/lỗi/bỏ qua và các bước còn cần xác minh.

## Trước và sau nâng cấp
Đóng app cũ. Sao chép cả thư mục dữ liệu gồm kho.sqlite, ChungThu và LuuTru ra nơi an toàn. Bản mới tự tạo backups/kho-truoc-app-<số phiên bản mới>.sqlite (ví dụ kho-truoc-app-3.2.1.sqlite) trước khi nâng cấp cấu trúc SQLite. Nếu sao lưu thất bại, ứng dụng báo lỗi mở dữ liệu. Bản sao SQLite này chứa số liệu kho; chứng thư và tệp lưu trữ vẫn cần bản sao thư mục đầy đủ.

Cài Setup hoặc chạy Portable, kiểm tra đường dẫn dữ liệu và số phiếu. Chạy đối chiếu cùng phạm vi trước và sau nâng cấp. Kiểm tra một báo cáo PDF nhiều trang và Excel.

## Khôi phục
Dừng nhập liệu khi thấy số liệu khác dự kiến. Giữ bản sao thư mục hiện tại. Vào Cài đặt & sao lưu → Khôi phục từ bản sao lưu, chọn đúng tệp trước nâng cấp. Sau khôi phục, đối chiếu số phiếu, tồn MT/BDMT, chứng thư và lô. Nếu cần chạy lại app cũ, dùng bản sao thư mục dữ liệu trước nâng cấp cùng bộ cài cũ và xác nhận lại đường dẫn.

### Sao lưu và khôi phục từ bản 3.2.1
- **Sao lưu đầy đủ (.zip)** (Cài đặt → Sao lưu & dữ liệu, hoặc menu Tệp): một tệp gồm trạng thái, `ChungThu`, `LuuTru` và `manifest.json` (SHA-256). Gói tự kiểm đọc lại trước khi ghi ra đĩa.
- **Bản tự động** vẫn do app tạo mỗi ngày; thư mục `LuuTru` nay được phản chiếu sang `backups/LuuTru` kèm manifest SHA-256.
- **Kiểm tra bản sao lưu (không ghi đè)**: mở tệp .json / .zip hoặc bản tự động đã chọn, xem số phiếu, số lô, ngày phiếu cuối và tính toàn vẹn mà không đổi dữ liệu hiện tại.
- **Khôi phục từ JSON hoặc .zip**: kiểm cấu trúc trước, hiện bảng so sánh trước / sau, tạo bản an toàn `kho-truoc-khoi-phuc-json-...` trước khi thay; không ghi đè tệp đang có ở `ChungThu` và `LuuTru`.

## Các mục cần ký xác nhận
- Một lô thật đã kết thúc được đối chiếu đến từng chứng từ.
- Đồng bộ Web App, gửi lại cùng ngày, bấm gửi hai lần, mất mạng.
- Cài mới và nâng cấp tương tác trên máy bàn giao.
- PDF nhiều trang, Excel, tiếng Việt, dấu âm và đơn vị kg.
- Chọn người lập, người kiểm tra, người nhận bàn giao và ghi ngày xác nhận.

Các tệp Setup/Portable hiện chưa ký số. Kiểm tra SHA256SUMS.txt đi kèm khi nhận bộ cài.
