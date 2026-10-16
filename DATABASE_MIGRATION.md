# DATABASE_MIGRATION – v3.1.33

* **Schema giữ nguyên v2**, không có migration mới. Dữ liệu 3.1.x cũ mở được trực tiếp.
* Trường mới của phiếu `chungThuFile`, `chungThuTen` nằm trong cột JSON phụ (`extra`) ⇒ tương thích ngược; bản cũ bỏ qua.
* Tên file mới trong thư mục dữ liệu: `kho-truoc-<lý do>-<giờ>.sqlite` (an toàn, giữ 30 bản, tách khỏi 60 bản `kho-YYYY-MM-DD[...]`); `kho.sqlite.hong-<giờ>` (file hỏng được giữ lại); thư mục `ChungThu/`; `cai_dat_may.json` ở userData (khóa `duLieuDir`).
* Thứ tự chọn thư mục: tùy chọn > Portable (`KhoDamKeo_DuLieu` cạnh file exe) > `userData/DuLieu`.
* Hành vi mở mới: file hỏng/thiếu không còn mở CSDL rỗng; hỏi người dùng (xem BUGFIX_REPORT A1).
* Khuyến nghị trước khi nâng cấp: chép tay thư mục dữ liệu. Ngưỡng tự sao lưu an toàn: xóa ≥20 dòng, ghi ≥300 dòng, ghi toàn bộ đổi ≥ max(20, 10%), cách nhau ≥60 giây.
* Hạ cấp từ 3.1.33 về bản cũ: dữ liệu vẫn mở được (schema không đổi); bản cũ không hiển thị đính kèm chứng thư.
