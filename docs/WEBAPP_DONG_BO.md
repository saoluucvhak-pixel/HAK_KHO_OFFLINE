# Đồng bộ phần mềm Kho dăm keo HAK ↔ Web App "Quản lý tồn kho dăm"

Repo Web App: `saoluucvhak-pixel/TH_NHAPKHO_HAK` (Apps Script: `Code.gs`, `Index.html`). Bản dùng: nhánh `main` của Web App (đã gộp các bản vá đồng bộ; xem mục "Tình trạng" bên dưới).

## Nguyên tắc để số liệu không vênh
1. **Tồn kho đầu ngày** (`tonDauNgayApp`) = tổng tồn MT cuối ngày hôm trước của **mọi kho gửi**, kể cả Tiên Sa / Dung Quất còn hàng. Đây đúng là "Đầu kỳ dự kiến" của Web App (= Tồn CK hôm trước gồm Cộng MT nhà máy + MT Tiên Sa + MT Dung Quất − MT thực tế đã bán). Từ 3.1.73 phần mềm gửi đúng cơ sở này (trước đó chỉ cộng kho nhà máy nên lệch đúng bằng MT kho xuất hàng còn tồn).
2. **Cân đối BDMT xuất hàng**: Web App tự tính lại BDMT thực tế = MT thực tế × (100 − độ ẩm) / 100. Phần mềm gửi `candoiDoAm` và `candoiMTThucTe` đủ độ chính xác (6 chữ số); Web App **phải giữ đủ chữ số** (bản vá bên dưới), nếu làm tròn 2 số sẽ lệch ≈ MT × 0,00005 (VD bán 3.000 MT độ khô 0,46543: 1.396,29 → 1.396,20, lệch −90 kg khô).
3. Điều chỉnh MT / BDMT của cân đối từ phần mềm kho được Web App ghi bằng 0 (đã tất toán trong phần mềm bằng phiếu CDXB / kết quả lô).
4. Phiếu **điều chỉnh âm kho (DCAM)** chỉ chuyển BDMT giữa hai kho (MT không đổi) nên không đổi MT, Điều chỉnh KL hay Tồn đầu ngày gửi sang.
5. **Trung chuyển dăm & Điều chỉnh KL**: Khi phát sinh trung chuyển dăm đi kho khác hoặc chênh lệch trung chuyển/hao hụt (TC, TT, TTXB, TĐ, CL, HH), phần mềm tự động tính `dieuChinh` bù trừ chính xác phần biến động tồn kho để `Nhập trong kỳ` trên Web App luôn khớp đúng 100% sản lượng dăm sản xuất từ gỗ keo trong ngày (`damSX`), bảo toàn định mức tiêu hao không bị báo vượt chuẩn vô lý.

## Bản vá Web App (đã gộp vào `main`)
- `Code.gs` → `layPrefillTuThamSo_`: `candoiDoAm`, `candoiMTThucTe` làm tròn 6 số (các trường khác vẫn 2 số).
- `Index.html` → `collectCreateForm_`: nếu người dùng không sửa ô độ ẩm / MT thực tế (ô chỉ hiển thị 2 số) thì gửi lại số gốc từ phần mềm kho.
- Gỡ hệ thống **Nghiệp vụ kho (thử nghiệm)** (33 hàm, trang và menu, khóa CFG, tài liệu mục BB/BC). Dữ liệu các sheet `NghiepVuKho`, `ChitietKho_NVK`, `BaoCao_NVK`, `AuditNVK`, `NhapGoKeo_NVK` trong Google Sheet giữ nguyên, chỉ không còn được Web App đọc / ghi. Hàm dùng chung `timDieuKienDinhMucKhop_` được giữ lại.
- Đổi nhãn tab "Test Kho" thành "Kiểm tra đầu kỳ".

## Cách cập nhật Web App
1. Mở dự án Apps Script của Web App, thay nội dung `Code.gs` và `Index.html` bằng bản trên nhánh `main` của Web App.
2. Triển khai → Quản lý triển khai → Chỉnh sửa → Phiên bản mới → Triển khai.
3. Trong phần mềm kho: Cài đặt → tab **Gửi báo cáo & Web App** → kiểm tra ô **"Web App đã vá làm tròn"** (từ phần mềm 3.2.0 mặc định đã bật) để tắt cảnh báo độ vênh.

## Kiểm tra sau khi cập nhật
Gửi một ngày có bán hàng ở Tiên Sa: ô "BDMT thực tế" của Web App phải bằng BDMT xuất bán trong phần mềm (cùng đến kg); banner "Tồn kho đầu ngày theo phần mềm kho" không báo "khác" khi Tiên Sa còn hàng.

## Tình trạng (cập nhật cho phần mềm 3.2.1)
- Web App `main` đã nhận trực tiếp `candoiBDMTThucTe` từ phần mềm kho (BDMT thực tế đi nguyên vẹn, không tính lại), `loVetBaiApp` và có mục **Đối chiếu App – Web**.
- Màn **Lịch sử** của Web App (PR #3): hiện thời gian nộp, số bản "n/m" và nhãn bản mới nhất; bấm **Xem & duyệt** mở màn duyệt chi tiết (so với bản đang chính thức) rồi mới Duyệt / Từ chối; máy chủ chặn duyệt bản đã có bản nộp mới hơn.
- **Chưa có ở Web App:** các báo cáo theo lô, đơn vị kg (đóng lô, hao hụt, thực hiện đơn hàng, cân đối theo lô, DGL).
- Triển khai lên Apps Script là bước làm tay (dán mã, tạo phiên bản triển khai mới); chưa kiểm trên Apps Script thật.
