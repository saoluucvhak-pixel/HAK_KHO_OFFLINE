# ROADMAP (việc chưa làm trong 3.1.33)

1. Tách `app.js` (4.7k dòng) thành module; đưa `syncChenhLech`, `bdSoMuon`, `tonMTNgay`, `kiemXuatVuot` về lõi để test trực tiếp; thêm test mượn một lần trả nhiều lần.
2. Sổ theo dõi chênh lệch riêng (bảng riêng, phân loại, người duyệt) – hiện chỉ có phiếu CL tự động.
3. Dashboard và bảng dữ liệu mới (cố định cột, cuộn ảo), đo độ phản hồi trên Windows.
4. Rà đủ 49 vị trí `innerHTML`; bỏ `'unsafe-inline'` khi tách script khỏi HTML.
5. Sửa chi phí hàng đợi lô `L.q.shift()` trong `resolve` (100k phiếu ≈ 3 giây) bằng con trỏ đầu hàng, kèm test đối chiếu kết quả cũ.
6. Chạy kiểm thử trên Windows thật (Setup/Portable), kiểm thử đóng app khi lưu lỗi.
7. Đo nhập/xuất Excel ở quy mô lớn.
