# Nguồn ảnh nền theme Kính (làm mờ nhẹ, chỉnh tông, nén; mỗi bộ có 3 tông Sương / Lục / Đêm)
- Bộ `keo` (`kinh-keo-*.jpg`): ảnh rừng keo phủ sương do chủ dự án cung cấp.
- Bộ `thung` (`kinh-thung-*.jpg`): ảnh thung lũng rừng phủ sương `forest-mist.webp` lấy từ repo HAK_BAOCAONGAY (cùng chủ sở hữu).
Tạo lại: `python scripts/xu-ly-anh-nen.py <ảnh-gốc> <keo|thung> <suong|luc|dem>` rồi `npm run build:renderer`.
Nếu thiếu file ảnh, app dùng màu nền dự phòng.
