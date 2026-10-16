# Bộ lọc thông minh kho và giao diện V10.3

Nguồn dùng lại: LUONG_HAK commit 4576259a2f7d079b91a915abeeec54cdd4e82d64, core/smart-filter.js, ui/smart-filter.js và ui/filter-popover.js. Áp dụng cho màn hình Sổ phiếu nhập – xuất của HAK_KHO_OFFLINE.

Chức năng: tìm không dấu, chọn nhiều kho/lô/hình thức/đối tác, trạng thái, nghi vấn, kỳ hoặc khoảng ngày; ngăn kéo giữ bản nháp đến khi Áp dụng; Hủy không thay đổi bộ lọc; chip gỡ từng điều kiện; bộ lọc lưu riêng trong hak.kho.sf.presets. Chặn tên preset liên quan prototype. Ngày ngược không được áp dụng.

Tổng MT và BDMT ghi sổ lấy từ cùng các dòng đang lọc, chỉ cộng phiếu ghi sổ đang hoạt động. Đây là tổng khối lượng các phiếu, không phải tồn kho ròng. Báo cáo Excel/PDF dùng st.rows của bảng và cùng chuỗi phạm vi lọc; giữ bộ lọc theo cột và nhóm. Bộ lọc không sửa các phiếu gốc và không đổi công thức nghiệp vụ.

Thay đổi giao diện: tiêu đề sổ phiếu, 3 ô tổng theo bộ lọc, thanh lọc nhanh, ngăn nâng cao, các điều kiện hiện hành. Phần còn lại của ứng dụng giữ cấu trúc hiện tại. Thư viện UI được ghép vào index.html để chạy offline; không tải mã từ CDN.

Kiểm thử: bộ kiểm thử lõi V10.3 được điều chỉnh khóa lưu riêng; 4 bài cho adapter kho. scripts/test-smart-filter-ui.cjs chạy trên Chromium, kiểm tra tìm kiếm, tổng/phạm vi báo cáo, Áp dụng/Hủy, preset, ngày ngược và tính bất biến dữ liệu, đồng thời chụp giao diện 1600/1366px. Dữ liệu ảnh từ tests/fixtures/warehouse-ui-demo.js là giả lập.

Bản xem trước chỉ dùng dữ liệu minh họa; chưa gộp vào main. Thay đổi dựa trên nhánh audit/hak-kho-quality, đã bao gồm các sửa bảo vệ HTML trước đó.
