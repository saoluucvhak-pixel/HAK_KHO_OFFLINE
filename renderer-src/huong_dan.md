Phần mềm Kho dăm keo HAK chạy offline trên Windows 10/11 64-bit. Phần mềm chỉ theo dõi **khối lượng**: MT (tấn tươi) và BDMT (tấn khô), không có giá hay tiền. Hướng dẫn này áp dụng cho **bản 3.1.33**. Các ví dụ lấy từ dữ liệu thật của đơn vị (bản sao lưu 06/10/2026).

## 1. Cài đặt và dữ liệu

| Việc | Cách làm |
| --- | --- |
| Nhận bộ cài | Bộ cài lớn hơn 30 MB nên được gửi thành 4 phần **KhoDamKeoHAK-Setup-3.1.39.exe.00.part … .03.part** (bản Portable tương tự) và file **ghep_file_cai_dat.bat** |
| Ghép bộ cài | Chép **tất cả** các file vào **cùng một thư mục**, bấm đúp **ghep_file_cai_dat.bat**. File .bat kiểm tra đủ phần, ghép rồi kiểm tra mã SHA-256; báo sai mã thì tải lại các phần |
| Cài lần đầu / nâng cấp | Chạy file Setup → chọn thư mục → Install. Nếu Windows báo "Windows protected your PC", bấm **More info → Run anyway**. Cài đè lên bản cũ thì **dữ liệu giữ nguyên** |
| Nơi lưu dữ liệu | `%APPDATA%\kho-dam-keo-hak\DuLieu\kho.sqlite`. Mở nhanh ở **Cài đặt & sao lưu → Mở thư mục dữ liệu** |
| Lưu | Phần mềm tự lưu sau mỗi thao tác. Chân menu trái hiện "Đã lưu lúc …" và ngày khóa sổ (nếu có) |
| Sao lưu tự động | Mỗi ngày một bản (theo giờ máy), giữ 60 bản; ngoài ra giữ riêng một **bản chốt cho từng năm** (`kho-nam-YYYY`, ghi đè bằng bản mới nhất của năm, không bao giờ tự xóa). Mỗi bản vừa tạo được mở thử để chắc chắn đọc được. Khôi phục ở **Cài đặt & sao lưu → Dữ liệu trên máy**: chọn bản trong danh sách thả xuống (nhóm theo ngày / sao lưu an toàn) rồi bấm **Khôi phục bản đã chọn** |
| Sao lưu thủ công | **Ctrl+B**, hoặc **Cài đặt & sao lưu → Sao lưu ra file (.json)**. Nên làm trước mỗi lần nâng cấp, mở lại lô hay dọn dữ liệu |
| Chuyển sang máy khác | Máy cũ: **Sao lưu ra file (.json)**. Máy mới: **Khôi phục từ file** |

**Dùng cho nhà máy khác (CNHAK, HAKQN…):** cài cùng bộ cài trên máy của nhà máy, rồi **Cài đặt & sao lưu → Khôi phục từ file** chọn file dữ liệu của nhà máy (VD `Du_lieu_kho_CNHAK_07-10-2026.json`). File đã có sẵn danh mục kho, hình thức, đối tác, lô, tỷ lệ tiêu hao và toàn bộ số liệu chuyển từ file Excel theo dõi dăm. Mỗi nhà máy dùng một máy / một bộ dữ liệu riêng. Thanh trái, sổ mượn và tên mẫu độ khô tự đổi theo **Thông tin đơn vị** (mục 13).

> **Khôi phục từ file** thay **toàn bộ** dữ liệu trên máy. Muốn gộp dữ liệu từ máy khác thì dùng **Nhập dữ liệu trao đổi (JSON)** (mục 13).

**Lần đầu mở:**
1. Chọn **Bỏ qua · 1 người sử dụng** để vào thẳng ứng dụng. Thanh trên cùng hiện **None**. Nếu chọn **Sử dụng tài khoản đăng nhập**, hãy tạo tên và mật khẩu. Ứng dụng sẽ yêu cầu đăng nhập ở các lần mở sau.
2. Vào **Thông tin đơn vị trên báo cáo**, kiểm tra tên công ty, địa chỉ, MST và người ký.
3. Đổi chế độ ở **Cài đặt & sao lưu → Đơn vị & tài khoản**. Khi chuyển về một người sử dụng, nhập lại tên đăng nhập và mật khẩu hiện tại.

### Thư mục lưu dữ liệu, sao lưu an toàn và phục hồi (bản 3.1.33)

| Tình huống | Phần mềm làm gì |
| --- | --- |
| Đổi thư mục lưu dữ liệu | **Cài đặt & sao lưu → Thư mục lưu dữ liệu → Đổi thư mục…**. Thư mục mới chưa có dữ liệu: phần mềm chép dữ liệu, chứng thư, tệp lưu trữ lô và bản sao lưu sang. Thư mục đã có `kho.sqlite`: chỉ chuyển sang dùng, **không ghi đè**. Phần mềm **tự khởi động lại ngay** để không ghi tiếp vào thư mục cũ |
| Thư mục đã chọn không mở được (ổ rời chưa cắm…) | Hộp thoại hỏi: **Thử lại** / **Dùng thư mục mặc định lần này** / **Thoát**. Dùng mặc định chỉ tạm thời, dữ liệu ở đó có thể cũ hơn |
| File dữ liệu hỏng hoặc mất | Phần mềm **không tự mở dữ liệu trống**. Hộp thoại liệt kê các bản sao lưu đọc được và cho chọn: khôi phục từ bản mới nhất, mở thư mục dữ liệu, hoặc thoát. File hỏng luôn được giữ lại (đổi tên `kho.sqlite.hong-…`), không bị xóa |
| Không có bản sao lưu nào | Chỉ bắt đầu dữ liệu trống sau khi bạn xác nhận hai lần; file hỏng vẫn được giữ để nhờ khôi phục |
| Trước thao tác nguy hiểm | Tự tạo bản **kho-truoc-…** (không bị xóa bởi vòng giữ 60 bản, giữ tối đa 30): trước nâng cấp cấu trúc, trước khôi phục, khi xóa từ 20 dòng trở lên, khi nhập/sửa từ 300 dòng trở lên một lần |
| Sao lưu thất bại (đĩa đầy, thư mục bị khóa) | Hiện thông báo màu đỏ 20 giây (bấm để đóng). Việc lưu dữ liệu vẫn tiếp tục bình thường |
| Đóng phần mềm khi lưu lỗi | Phần mềm **không thoát im lặng**: hỏi **Thử lưu lại** / **Thoát không lưu** / **Ở lại** |
| Khôi phục bản sao lưu | Bản được chọn phải mở thử được, và dữ liệu hiện tại được sao lưu trước. Không sao lưu được thì dừng, không khôi phục |

## 2. Khái niệm cần nắm

| Khái niệm | Ý nghĩa trong phần mềm |
| --- | --- |
| MT | Tấn tươi, lấy từ phiếu cân (KL hàng kg ÷ 1.000) hoặc mớn nước tàu |
| Độ khô | Tỷ lệ chất khô = BDMT ÷ MT, ghi 4–6 số lẻ (VD 0,4773) |
| BDMT | Tấn khô = MT × độ khô. Đây là **số quản trị**: tồn kho, mượn trả, trao đổi, hao hụt đều tính theo BDMT |
| Lô | Đợt vét bãi (12026, 22026, T2026…). Mọi phiếu thuộc một lô; lô đóng bằng kiểm kê |
| Hình thức | Loại nghiệp vụ: NTP (nhập sản xuất), TT (trung chuyển), TTXB (trung chuyển xuất bán), TĐ (trao đổi HAKQN), MUON\_QS / QC / DH (mượn trả), DC (điều chỉnh), XB (xuất bán) |
| Phiếu tự động | Phần mềm tự lập, không sửa tay: **CL** (phiếu chênh lệch), **KQK** (kết quả chốt kho), **KQL** (kết quả lô), **TON\_DAU** (tồn đầu lô sau), **CDXB** (cân đối tàu cũ, giữ lại) |
| Trạng thái phiếu | **Ghi sổ** (tính vào tồn), **Nháp** hoặc **Kế hoạch** (hiện trong danh sách nhưng không tính) |

### Hai độ khô trên một phiếu

Mỗi phiếu chỉ có **một độ khô ghi sổ**. Phần mềm dùng độ khô này để tính BDMT và trừ tồn kho. Một số phiếu xuất có thêm **độ khô thực tế**: độ khô đo ở kho nhận, độ khô giao dịch đối tác xác nhận, hoặc chứng thư. Độ khô thực tế dùng để tính phiếu chênh lệch, không dùng để tính tồn.

### Cách tính độ khô xuất của kho

Phần mềm chỉ dùng **hai** cách tính (không còn FIFO / nhập trước xuất trước, không còn bình quân tháng). Mỗi kho chọn một cách, đặt ở **Danh mục → Kho**:

| Cách tính | Ý nghĩa |
| --- | --- |
| **Bình quân thời điểm** | Độ khô xuất = BDMT tồn ÷ MT tồn của kho ngay lúc xuất. Mỗi lần xuất lấy đều theo tỷ lệ từ toàn bộ tồn, nên tồn còn lại giữ nguyên độ khô bình quân. Hiện tất cả các kho (HAKDN, TS…) dùng cách này |
| **Thực tế** | Kho ghi độ khô đo / giám định trên từng phiếu xuất. Phiếu không nhập tay thì tạm tính bình quân thời điểm |

Phiếu cũ ghi cách tính FIFO / bình quân tháng đã được tự chuyển sang bình quân thời điểm ở lần đầu mở bản mới. Phiếu thuộc kỳ đã khóa sổ giữ nguyên, hiện là "FIFO (cách tính cũ)".

Thứ tự xử lý trong một ngày: phiếu nhập → phiếu xuất → phiếu chênh lệch, chốt kho, kết quả lô. Vì vậy phiếu chênh lệch chỉ ảnh hưởng độ khô bình quân của các **ngày sau**, không quay lại làm đổi chính phiếu đã sinh ra nó.

## 3. Màn hình chính

[image: Màn hình Tổng quan]

Thanh trên cùng hiển thị **Tài khoản** hiện tại, nút **Nhập phiếu cân**, **Xuất Excel**, **Xuất PDF** (xuất đúng bảng đang xem) và nút đổi giao diện sáng / tối. Menu trái có 4 nhóm:

| Nhóm | Mục | Dùng để |
| --- | --- | --- |
| Số liệu | Tổng quan | Tồn BDMT, MT theo kho – lô, hàng tồn lâu, số nghi vấn. Ô **Lô** trên cùng để xem riêng một lô |
|  | Tại bãi (tablet) | Ghi độ khô nhận hàng trung chuyển, mẫu ĐN / ĐH, kiểm kê nhanh bằng màn hình cảm ứng |
|  | Phiếu cân | Từng xe đã nhập từ 2 trạm cân |
|  | **Phiếu theo nghiệp vụ** | Lập và xem phiếu theo 7 khối nghiệp vụ (mục 5) |
|  | Tất cả phiếu | Lưới toàn bộ phiếu: lọc, nhóm, sao chép, in, xóa |
|  | Sổ mượn / trả / trao đổi | Số dư BDMT theo đối tác, bù trừ định kỳ |
|  | Cân đối kho định kỳ | Đánh giá lại MT theo giám định, khóa sổ tháng |
|  | Tỷ lệ tiêu hao | Tỷ lệ tiêu hao gỗ keo → dăm theo tháng – lô |
|  | **Kiểm kê & đóng lô** | Chốt kho sau tàu, kiểm kê, đóng lô, mở lại lô |
| Báo cáo | Nhập – xuất theo kho, Tra cứu nhiều cấp, Sổ nhật ký kho, **Gửi báo cáo tồn ngày**, Thống kê độ khô, Báo cáo pivot, Báo cáo in ấn | Xem, in, xuất Excel; gửi báo cáo tồn ngày lên Web App (mục 11) |
| Kiểm soát | **Kiểm tra tồn kho**, Tồn kho theo lô, Hao hụt theo lô, Dòng nghi vấn, Đối chiếu phiên bản, Nhật ký | Phát hiện và truy vết sai lệch (mục 12) |
| Hệ thống | Hướng dẫn & quy trình, Danh mục, Cài đặt & sao lưu | Mục 13 |

**Tổng quan theo lô:** chọn một lô ở ô **Lô** thì tồn BDMT / MT, tồn lũy kế, hàng tồn lâu và danh sách nghi vấn chỉ tính phiếu của lô đó. Ô "Lệch so với kiểm kê" luôn tính trên toàn kho nên hiện "Theo toàn kho"; chọn **Mọi lô** để xem lại toàn bộ.

## 4. Hằng ngày: nhập phiếu cân

Mỗi ngày, xuất file **báo cáo xe đã cân** từ phần mềm của 2 trạm cân (Excel hoặc CSV, không cần sửa file) rồi nhập vào. Phần mềm tự lấy kg và gộp các xe cùng ngày, cùng kho, cùng hình thức thành một phiếu kho.

1. Bấm **Nhập phiếu cân** (**Ctrl+O**), chọn một hoặc nhiều file của cùng một trạm.
2. Kiểm tra dòng đầu: số phiếu hợp lệ, số dòng bị bỏ (bỏ cân, KL = 0).
3. Chọn **Trạm cân** (HAKDN hoặc TS). Phần mềm báo trước số phiếu đã nhập rồi và sẽ bỏ qua.
4. Chọn **Ngày ghi sổ theo** ngày cân lần 1 hoặc lần 2.
5. Gán từng **kiểu cân** vào kho:
   - **Ghi vào**: nhập kho, nhập sản xuất (gỗ keo), xuất kho, trung chuyển (xuất → nhập), hoặc không ghi.
   - **Hình thức**, **Kho**, **kho đến** (nếu trung chuyển), **Lô**.
6. Bấm **Nhập vào kho**. Lựa chọn được nhớ cho lần sau.

**Số phiếu cân trùng:** nếu trạm cân dùng lại số phiếu (VD phiếu xuất), hộp thoại báo trùng cho chọn **Thay phiếu cũ**, **Nhập thêm** (đánh dấu cảnh báo) hoặc **Đổi số phiếu** – thêm hậu tố phía sau (VD 12345 → 12345-B, trùng nữa thì -B2…). Tích các dòng cần đổi, nhập hậu tố rồi bấm Nhập; số gốc được ghi trong Nhật ký. Phiếu cân **đã nhập** cũng đổi số được: ở màn **Phiếu cân** bấm **Đổi số** cạnh số phiếu, sửa số (gợi ý sẵn hậu tố -B) rồi bấm Đổi số phiếu; không được trùng số phiếu khác của cùng trạm, và chỉ đổi mã tra cứu chứ không đổi số lượng. Kỳ đã khóa sổ hoặc lô đã đóng thì phải ghi lý do. Danh sách lọc được theo trạm, kiểu cân, ngày, cảnh báo và **lần nhập** (thời điểm nhập file; mới nhất trước) – chọn một lần nhập rồi tích chọn tất cả để xóa hoặc đổi số đúng các phiếu của lần đó. Muốn đổi nhiều phiếu một lần: tích chọn các phiếu trong danh sách rồi bấm **Thêm hậu tố cho … phiếu đã chọn**, nhập hậu tố (xem trước số mới ngay khi gõ). Nhập lại file cân cũ sau khi đã đổi số thì phần mềm nhận ra các dòng đã nhập (theo số gốc, biển số, KL) và bỏ qua, không nhập đôi.

| Tình huống | Cách xử lý |
| --- | --- |
| File có phiếu trùng số với phiếu đã nhập | Bảng cảnh báo từng phiếu. Mặc định **bỏ qua**; tích phiếu muốn nhập rồi chọn **Thay phiếu cũ** hoặc **Nhập thêm, giữ cả hai** |
| Nhập nhầm file | **Phiếu cân** → tích phiếu sai → **Xóa phiếu cân đã chọn**, hoặc **Xóa theo lần nhập…**. Phần mềm hiện trước các phiếu kho bị ảnh hưởng. Lỡ tay thì **Ctrl+Z** |
| Nhập lại cùng file | Được. Phiếu đã có tự bỏ qua |
| Phiếu cân thuộc lô đã đóng / kỳ đã khóa | Không xóa được; phải mở lại lô / mở khóa sổ trước |

Phiếu kho tạo từ phiếu cân có **MT bị khóa** (chỉ đổi theo phiếu cân). Độ khô bổ sung sau, xem mục 5.

## 5. Lập phiếu theo nghiệp vụ

Menu **Phiếu theo nghiệp vụ** hiện 7 khối. Mỗi khối ghi rõ độ khô ghi sổ, độ khô đối chiếu, số phiếu, MT, BDMT và cảnh báo (VD chưa có độ khô). Bấm **+ Lập phiếu** để mở đúng mẫu phiếu của khối; bấm vào khối để xem bảng phiếu riêng với các cột đặc thù.

[image: Phiếu theo nghiệp vụ]

| Khối | Hình thức | Độ khô ghi sổ | Độ khô thực tế / đối chiếu | Phiếu chênh lệch |
| --- | --- | --- | --- | --- |
| Nhập sản xuất | NTP | Mẫu ĐN → mẫu ĐH → tạm bình quân tháng | – | Không |
| Nhập mượn | MUON\_QS / QC / DH | Độ khô thực tế bên đối tác giao | – | Không |
| Nhập khác | DC | Theo biên bản | – | Không |
| **Xuất bán** | XB | **Độ khô chứng thư** | – | **Không** |
| Xuất trung chuyển / trao đổi | TT, TTXB, TĐ | Bình quân thời điểm của kho xuất | Độ khô nhập thực tế (phiếu nhập đi cặp) | Có, tại kho xuất |
| Xuất mượn (trả mượn) | MUON\_QS / QC / DH | Bình quân thời điểm của kho xuất | Độ khô giao dịch đối tác xác nhận | Có, tại kho xuất |
| Xuất khác | DC | Bình quân thời điểm, hoặc nhập tay | – | Không |

**Các ô trên phiếu:**

| Ô | Ghi chú |
| --- | --- |
| Ngày, Lô | Chỉ chọn được lô đang mở và ngày chưa khóa sổ |
| Kho, Kho nhập | Phiếu trung chuyển / trao đổi chọn cả kho xuất và kho nhận; phần mềm tạo **cùng lúc** phiếu xuất và phiếu nhập đi cặp |
| Sản lượng MT | Phiếu từ phiếu cân thì bị khóa |
| Nhập sản xuất | Ghi **KL gỗ keo**, **Mẫu ĐN**, **Mẫu ĐH**. MT dăm = KL gỗ × (1 − tỷ lệ tiêu hao tháng – lô) |
| Độ khô thực tế + ô **Lấy theo độ khô xuất** | Ở phiếu xuất trung chuyển / trao đổi / trả mượn. Không có số thực tế thì tích ô này: không phát sinh chênh lệch |
| Độ khô chứng thư | Ở phiếu xuất bán. Chưa có chứng thư thì phiếu tạm tính bình quân kho; nhập chứng thư xong, phiếu ghi lại theo chứng thư |
| Lý do, Tham chiếu | Bắt buộc với phiếu DC |
| Trạng thái | Ghi sổ / Nháp / Kế hoạch |

Hộp thoại lập phiếu có ô **Quy tắc độ khô**, ghi rõ độ khô nào ghi sổ, độ khô nào đối chiếu và phiếu chênh lệch sinh ở đâu. Nút **Lưu & lập tiếp** lưu phiếu rồi mở ngay phiếu mới cùng kiểu, giữ ngày, lô, kho, đối tác.

**Nhập số:** dấu **phẩy** là phần thập phân (0,4773; 78,861). Gõ **một** dấu chấm cũng hiểu là thập phân (0.4773). Có cả hai dấu thì dấu đứng sau là thập phân (1.234,56). Mở phiếu rồi lưu mà không sửa ô số nào thì số giữ nguyên tuyệt đối.

**Cảnh báo phiếu lùi ngày:** thêm hoặc sửa phiếu có ngày trước các phiếu đã ghi thì phần mềm tính trước và báo số phiếu xuất phía sau bị đổi độ khô, tồn thay đổi, số dư mượn / trao đổi thay đổi. Bấm **Lưu** lần nữa mới ghi.

**Số phiếu và in phiếu:** số chứng từ tự cấp theo ngày: **PN-YYMM-####** (nhập), **PX-YYMM-####** (xuất), **PSX-YYMM-####** (nhập sản xuất). Trong phiếu bấm **In phiếu** / **Xuất PDF** (khổ A5 ngang). Trên lưới chọn nhiều phiếu → chuột phải → **In … phiếu**.

**Thao tác trên lưới (Tất cả phiếu, bảng của từng khối):**

[image: Lưới Tất cả phiếu]

- Lọc **Từ – đến ngày** (gõ đủ ngày rồi Enter, hoặc chọn từ lịch). Dòng Tổng tính theo kết quả lọc.
- Bấm tiêu đề cột để sắp xếp. Ô dưới tiêu đề để lọc từng cột; cột số gõ `>5000`, `<0,45`, `=100`.
- **Nhóm theo** kho, lô, hình thức, tháng, trạng thái. **Cột ▾** ẩn / hiện cột.
- Tích ô đầu dòng để chọn (giữ **Shift** chọn liền mạch). **Ctrl+A** chọn tất cả, **Ctrl+C** sao chép để dán vào Excel.
- **Chuột phải**: mở phiếu, sao chép, xuất Excel dòng chọn, gán độ khô, in, hủy bằng phiếu đảo.
- Trong hộp thoại phiếu, **Ctrl+S** để lưu.

## 6. Phiếu chênh lệch: khi nào có, tính thế nào

Nguyên tắc: **mỗi phần chênh chỉ được tính một lần**, và tính ngay ở **kho xuất**.

**Phiếu chênh lệch (CL)** gắn với phiếu xuất:
- BDMT chênh = BDMT xuất ghi sổ − BDMT thực tế.
- Chênh **dương** → phiếu CL **nhập lại** kho xuất. Chênh **âm** → phiếu CL **xuất thêm** ở kho xuất.
- MT của phiếu CL = BDMT chênh ÷ độ khô xuất ghi sổ.

Sửa phiếu xuất hoặc phiếu nhập đi cặp thì phiếu CL tự cập nhật. Xóa phiếu xuất, hoặc tích "Lấy theo độ khô xuất", thì phiếu CL tự hủy. Mọi lần phần mềm tự tạo / sửa / hủy phiếu CL đều ghi vào **Nhật ký** (thao tác TU\_DONG, số trước → sau).

| Trường hợp | BDMT thực tế | Phiếu CL | Ví dụ từ dữ liệu |
| --- | --- | --- | --- |
| Trao đổi HAKDN → TS | BDMT phiếu nhập đi cặp ở kho nhận | Tại kho xuất | **PX-2605-0084** (TĐ, 24/05): 7.172,86 MT. Xuất HAKDN ghi sổ 3.356,25 BDMT (bình quân thời điểm). Nhập TS độ khô thực tế 0,53386 = 3.829,30 BDMT. Chênh 3.356,25 − 3.829,30 = **−473,05** → phiếu CL xuất thêm 473,05 BDMT ở HAKDN |
| Trung chuyển TT / TTXB | Như trao đổi | Tại kho xuất | Cách tính giống dòng trên |
| Trả mượn | MT × độ khô giao dịch đối tác xác nhận | Tại kho xuất | **PX-2609-0007** (trả QS, 23/09): 1.406,47 MT. Ghi sổ HAKDN 679,49 BDMT. Độ khô giao dịch 0,437816 → thực tế 615,78. Chênh **+63,71** → phiếu CL nhập lại 63,71 BDMT ở HAKDN. Sổ mượn QS giảm đúng **615,78** |
| **Xuất bán** | – | **Không có** | **PX-2610-0004** (TS, 05/10): 6.573,13 MT × chứng thư 0,489008 = **3.214,31 BDMT**. Ghi sổ đúng số chứng thư |
| Xuất có tích "Lấy theo độ khô xuất" | = ghi sổ | Không có | – |

### Xuất bán: chênh lệch nằm ở đâu?

Phiếu xuất bán **ghi sổ theo chứng thư**, nên kho TS bị trừ đúng lượng đã bán. Phần chênh giữa độ khô hàng nhập vào TS và chứng thư **tự còn lại trong tồn sổ của TS**. Phần này được xử lý **một lần duy nhất**:
- khi **chốt kho TS sau tàu** (mục 9): chuyển về HAKDN; hoặc
- khi **kiểm kê / đóng lô** (mục 10), nếu không chốt.

Phần mềm **không** tạo phiếu CL cho xuất bán, nên không có chuyện chênh bị tính hai lần (một lần lúc xuất bán, một lần lúc chốt).

### Đọc số liệu trực tiếp từ file PDF và đính kèm chứng thư (bản 3.1.32)

Trong khung **Chứng thư giám định** có nút **Đọc số liệu từ file PDF…**: chọn file PDF, phần mềm lấy chữ trong file đưa vào ô phân tích và phân tích ngay. **Luôn kiểm tra số liệu hiện ra** (tàu, MT ướt, KL khô, độ ẩm) rồi mới bấm **Điền vào phiếu**. Chứng thư là **ảnh quét** (không có chữ) hoặc lớp chữ bị hỏng thì phần mềm tự **nhận dạng chữ (OCR) ngay trên máy, không cần mạng**: mất khoảng 10–30 giây mỗi file và có thể sai 1–2 chữ số, nên luôn đối chiếu số hiện ra với file gốc (phần mềm cảnh báo khi KL khô ÷ ướt lệch độ ẩm hoặc ngày chứng thư lệch ngày kết thúc giám định). Không đọc được thì dùng cách bôi đen – dán như dưới đây.

**Chọn nội dung điền.** Sau khi đọc, phần mềm liệt kê các mục có thể điền: ngày xuất (= ngày chứng thư), số lượng MT (= MT ướt), độ khô thực tế (làm tròn 6 số thập phân), đối tác (người mua – tự khớp danh mục đối tác), tham chiếu chứng từ, ghi chú tàu và đính kèm file. **Chỉ các mục đã tích mới được điền.** Phiếu có sẵn MT khác chứng thư thì mục MT mặc định không tích.

**Đối chiếu liên kho & đối tác (bản 3.1.45).** Vào *Kiểm soát → Đối chiếu liên kho & đối tác*.

- **Cặp xuất – nhập liên kho:** mỗi phiếu xuất chuyển kho (TTXB, TC, TĐ…) một dòng với phiếu nhập kho đến, BDMT ghi sổ, BDMT thực tế, chênh lệch và phiếu chênh lệch (CL). Trạng thái: Khớp, Đã có phiếu CL, THIẾU phiếu CL, CL sai số, CL thừa, Thiếu phiếu nhập / xuất, Khác đợt, Chưa có độ khô nhập. Bấm dòng để mở phiếu; nút *↻ Tính lại phiếu CL* sửa các dòng thiếu / sai; *Xuất Excel* lấy toàn bộ bảng.
- **So với dữ liệu đối tác:** chọn file *Phiếu_muon_…json* do đối tác xuất (Sổ mượn → Xuất phiếu mượn), chọn hình thức tương ứng. Phần mềm so từng phiếu theo mã, ngày, MT, BDMT với sổ của mình và liệt kê phiếu lệch, thiếu bên mình, thiếu bên đối tác. Chỉ so sánh, không ghi sổ; muốn nhận phiếu thì dùng Sổ mượn → Nhập phiếu mượn.
- **Chạy thử xuất – nhập:** nhập kho, MT, độ khô xuất / nhập để xem trước BDMT, chênh lệch và phiếu CL sẽ sinh ra. Không lưu gì vào sổ.

**Chứng thư có người mua chưa có trong danh mục (bản 3.1.43).** Phần mềm cảnh báo và hiện nút **➕ Thêm đối tác…**: sửa mã, tên, loại (mặc định Khách mua) rồi **Lưu đối tác**. Đối tác mới được tích chọn sẵn để điền vào phiếu. Chứng thư không ghi người mua thì chọn đối tác tay ở phiếu.

**Tạo phiếu xuất bán từ chứng thư.** Ở màn **Tất cả phiếu → Thêm phiếu ▾ → Phiếu xuất bán từ chứng thư (PDF)…**: chọn file, tích nội dung cần điền, bấm **Tạo phiếu**. Phiếu xuất bán mở sẵn các nội dung đã chọn; bạn chọn **kho xuất và lô** (chứng thư không ghi) rồi bấm **Thêm phiếu**. File chứng thư được đính kèm khi phiếu được lưu.

Phiếu xuất đã lưu có mục **File chứng thư (PDF)**: **Đính kèm PDF…** (tối đa 20 MB) lưu một bản sao vào thư mục `ChungThu` trong thư mục dữ liệu; **Mở** để xem lại; **Gỡ** (có lý do, ghi nhật ký) nếu đính sai. Phiếu đã khóa sổ chỉ xem được file, không đính kèm thêm.

### Đọc chứng thư giám định và nhân bản phiếu (bản 3.1.31)

**Đọc chứng thư (phiếu xuất bán):** mở phiếu XB, bấm **Đọc chứng thư…** trong khung "Chứng thư giám định". Mở file PDF của Vinacontrol, bôi đen toàn bộ nội dung, Ctrl+C rồi dán vào ô, bấm **Phân tích**. Phần mềm lấy các số liệu sau và hiện lên để kiểm tra:

| Trường | Lấy từ dòng trên chứng thư | Điền vào đâu |
|---|---|---|
| Tàu | "Tên tàu" | Ghi chú: *Tàu MV. DEMO A V.42* |
| Số chứng thư | "Số: 99E04GPT00901-01" | Ghi chú và Tham chiếu chứng từ |
| B/L | "B/L số" | Tham chiếu chứng từ |
| MT ướt | Khối lượng **TẤN ƯỚT** | Chỉ để đối chiếu với MT trên phiếu |
| KL khô | Khối lượng **TẤN KHÔ** | Dùng tính độ khô |
| Độ ẩm | "Ẩm: 46,6141%" | Dùng tính độ khô khi không có KL khô |

Độ khô = **KL khô ÷ MT ướt** (ví dụ 10.826,47 ÷ 20.279,64 = 0,533859). Phần mềm cũng kiểm tra bằng **1 − độ ẩm** (1 − 0,466141 = 0,533859). Hai cách khớp nhau thì không có cảnh báo; nếu lệch thì phần mềm dùng KL khô ÷ MT ướt và báo lệch.

Bấm **Điền vào phiếu** để đưa độ khô vào ô "Độ khô thực tế (chứng thư)", tắt "Lấy độ khô xuất", điền tham chiếu và ghi chú. Phiếu **chưa ghi sổ** cho đến khi bấm **Lưu thay đổi**. Nếu MT trên phiếu khác MT ướt của chứng thư, phần mềm cảnh báo: thường là phiếu cân gộp chưa đủ hoặc chứng thư của tàu khác.

**Nhân bản phiếu:** mở một phiếu đã có, bấm **Nhân bản**. Form mới có sẵn kho, lô, hình thức, MT, độ khô, cách tính độ khô và đối tác của phiếu gốc. Ngày là hôm nay, số chứng từ và liên kết cặp / cân đối không được sao, tham chiếu chứng thư để trống để nhập lại. Ghi chú ghi "Nhân bản từ phiếu …". Không nhân bản được các phiếu tự động (chênh lệch, cân đối, kiểm kê, chốt kho, cân xe).

### Cân đối tàu cũ (11/2025 – 30/09/2026)

Các phiếu **cân đối tàu (CDXB)** đã lập cho 11 tàu cũ được **giữ nguyên**. Phần mềm tự tính lại các phiếu này theo số liệu hiện tại của các phiếu thành phần. Tàu mới **không** lập cân đối tàu nữa mà dùng **chốt kho**. Phiếu xuất bán nằm trong cân đối tàu cũ và có độ khô chứng thư thì cũng ghi sổ theo chứng thư.

**Nút "↻ Tính lại phiếu chênh lệch"** (khối xuất, Cài đặt): tính lại toàn bộ phiếu CL và cân đối tàu cũ, rồi báo số phiếu tạo mới / cập nhật / hủy. Phần mềm vẫn tự tính lại mỗi khi lưu phiếu; nút này chỉ để kiểm tra. Kỳ đã khóa sổ giữ nguyên.

## 7. Trung chuyển, trao đổi và làm việc tại bãi

Xe trung chuyển cân ở trạm kho đi. Khi nhập phiếu cân với kiểu cân gán "Trung chuyển (xuất → nhập)", phần mềm tự sinh **phiếu xuất kho đi** và **phiếu nhập kho đến** cùng MT, cùng lô. Lập tay ở khối **Xuất trung chuyển / trao đổi** cũng vậy.

| Bên | Độ khô |
| --- | --- |
| Phiếu xuất (kho đi) | Tự tính bình quân thời điểm của kho đi |
| Phiếu nhập (kho đến) | Độ khô thực tế đo khi nhận hàng, hoặc chứng thư, hoặc tích "Lấy theo độ khô xuất" |

Sửa MT / ngày / lô ở một phiếu thì phiếu đi cặp tự đồng bộ. Chênh giữa hai bên thành phiếu CL ở kho đi (mục 6).

**Màn hình Tại bãi (tablet):** chọn kho, rồi:
1. **Xác nhận nhận hàng**: danh sách phiếu nhập trung chuyển / trao đổi chưa có độ khô → gõ độ khô (VD `0,4580`) → **Xác nhận**.
2. **Ghi mẫu độ khô sản xuất (NTP)**: mẫu ĐN / ĐH cho phiếu sản xuất.
3. **Kiểm kê nhanh**: ghi tồn thực tế của kho.

**Trao đổi với HAKQN (TĐ):** HAK giao dăm cho HAKQN (phiếu xuất TĐ) và HAKQN giao lại (phiếu nhập TĐ). Đối tác HAKQN tự điền khi chọn TĐ. Số dư trao đổi = BDMT nhận − BDMT giao theo độ khô giao dịch, xem ở **Sổ mượn / trả / trao đổi**. Dương là HAK đang nợ HAKQN, âm là HAKQN đang nợ HAK.

## 8. Mượn / trả theo đối tác

Hình thức MUON\_QS / MUON\_QC / MUON\_DH. Phần mềm theo dõi chung: **phiếu nhập = nhận mượn**, **phiếu xuất = trả mượn**.

| Phiếu | Số ghi vào sổ mượn |
| --- | --- |
| Nhận mượn | BDMT phiếu nhập (độ khô bên đối tác giao) |
| Trả mượn | MT × **độ khô giao dịch** điền tay (đối tác xác nhận). Tích "Lấy theo độ khô xuất" thì theo BDMT xuất ghi sổ |

Độ khô xuất ghi sổ thay đổi (do hàng nhập trước đó thay đổi) **chỉ làm đổi phiếu CL**, không làm đổi số dư mượn. Lập phiếu trả mượn bắt buộc nhập độ khô giao dịch, hoặc tích "Lấy theo độ khô xuất".

**Xem sổ:** **Sổ mượn / trả / trao đổi**, chọn "Đến ngày". Mỗi đối tác có:
- số dư đầu kỳ (lần bù trừ trước);
- nhận mượn và trả mượn chưa bù trừ;
- điều chỉnh độ khô (phiếu CL đi kèm);
- số dư hiện tại và kết luận: **HAK còn mượn** (dương) hoặc **HAK cho mượn** (âm).

Ví dụ số dư theo dữ liệu 06/10/2026: QS **20.510,52**, QC **−293,64**, ĐH **280,79**, cộng **20.497,67 BDMT** HAK đang nợ. Trao đổi HAKQN **0,00**.

[image: Sổ mượn / trả / trao đổi]

**Bù trừ định kỳ** (cuối tháng hoặc khi đối chiếu với đối tác):
1. Chọn "Đến ngày", bấm **Lập phiếu bù trừ** ở dòng đối tác.
2. Phần mềm tính số dư đầu kỳ + nhận − trả = **số dư cuối kỳ**.
3. Ghi số đối tác xác nhận và số biên bản, bấm **Lập phiếu bù trừ**.
4. Số dư cuối kỳ thành số dư đầu kỳ lần sau. Bấm **In** để lưu biên bản ra PDF. Phiếu bù trừ gần nhất xóa được để làm lại.

### Xuất / nhập phiếu mượn giữa các đơn vị

Để hai bên luôn cùng một số dư, **đơn vị giữ sổ gốc** (thường là HAK) xuất phiếu mượn / trả ra file, đơn vị kia nhập file vào app của mình.

**Bên xuất** (VD HAK, mỗi tháng hoặc sau mỗi đợt giao / trả):
1. **Sổ mượn / trả / trao đổi → Xuất phiếu mượn cho đối tác**.
2. Chọn đối tác (VD QS), khoảng ngày (VD từ 21/11/2025 đến hôm nay). Hộp thoại hiện số phiếu nhận, trả và số dư trong kỳ.
3. **Xuất file** `Phieu_muon_HAK_gui_QS_….json`, gửi cho đối tác. BDMT trong file theo **độ khô giao dịch** (đúng số trên sổ mượn).

**Bên nhập** (VD CNHAK):
1. **Sổ mượn / trả / trao đổi → Nhập phiếu mượn của đối tác**, chọn file.
2. Kiểm tra: hình thức ghi vào (VD MUON\_DN – HAK), **kho xuất** khi HAK nhận mượn (VD QS), **kho nhập** khi HAK trả (theo từng kho HAK giao, VD TS). Lần sau phần mềm nhớ kho đã dùng.
3. Tích **Bỏ các phiếu mượn tự lập…** nếu đơn vị đã tự ghi các lần mượn này (phiếu tự lập trong kỳ sẽ được thay bằng phiếu của HAK).
4. Xem trước: số phiếu thêm mới, cập nhật, bỏ; **số dư trong kỳ theo HAK** và **số dư trên sổ đơn vị sau khi nhập** – hai số phải bằng nhau, ngược dấu (✓ khớp).
5. Bấm **Nhập phiếu**.

Phiếu nhập từ file ghi rõ "Theo phiếu HAK PX-…". Nhập lại file cùng kỳ (hoặc file mới hơn) thì phiếu đã có được **cập nhật** theo HAK, phiếu HAK đã bỏ được **bỏ** theo, không nhập trùng. Phiếu thuộc kỳ đã khóa sổ / lô đã đóng không ghi được và được báo riêng.

Ví dụ thử: file HAK gửi QS từ 21/11/2025 có 31 phiếu (HAK nhận 53.552,61, trả 33.042,09 BDMT); nhập vào CNHAK → sổ CNHAK trong kỳ −20.510,52 BDMT, khớp HAK 20.510,52.

Phiếu bù trừ **không** làm thay đổi tồn kho. Đối chiếu với đối tác bằng **BDMT**; MT chênh nhiều là bình thường. In sổ chi tiết ở **Báo cáo in ấn → Sổ chi tiết mượn / trả / trao đổi**.

## 9. Sau mỗi tàu: chốt kho TS về HAKDN

Chốt kho là **kiểm kê nhanh, không đóng lô**. Sau mỗi tàu, chốt kho xuất bán TS để tàu sau bắt đầu từ kho sạch.

1. **Kiểm kê & đóng lô → + Chốt kho**.
2. Chọn **Kho** (TS), **Ngày chốt** (sau ngày xuất tàu), **Lô** (đúng lô của hàng còn lại).
3. Nhập **thực tế MT và BDMT** của kho. Xuất hết hàng thì nhập 0 / 0.
4. Ô **Ghi kết quả vào kho**: mặc định **HAKDN – chuyển về kho nhà máy**.
5. Bấm **Ghi phiếu chốt kho**.

[image: Chốt kho và lô đã đóng]

**Phần mềm làm gì:**
- TS về **đúng số thực tế**.
- Chênh **BDMT** = sổ − thực tế được chuyển về HAKDN bằng một cặp phiếu (TS ↔ HAKDN, độ khô theo bình quân HAKDN ngày chốt). HAKDN gánh phần chênh này và xác nhận khi kiểm kê / đóng lô HAKDN.
- Chênh **MT** (do cân – giám định, BDMT 0) đưa về 0 tại TS.
- Nếu chọn ghi kết quả vào **TS**, phần chênh thành thừa / hao hụt của TS ngay.

**Ví dụ:** sau tàu 30/09/2026 (lô 12026), sổ TS còn **896,99 MT / 0,00 BDMT**. Chốt TS thực tế 0 / 0 thì chênh BDMT bằng 0 (không chuyển gì về HAKDN); 896,99 MT là chênh cân – giám định, đưa về 0 tại TS.

**Lưu ý:**
- Lần chốt lưu **số thực tế**. Nếu sau đó sửa phiếu trước ngày chốt, phiếu chốt tự tính lại để TS vẫn đúng bằng thực tế.
- Bảng **Chốt kho** liệt kê từng lần chốt: ngày, kho, lô, thực tế, chênh MT, chênh BDMT, nơi ghi kết quả. Nút **Xem** mở các phiếu của lần chốt; **Hủy** bỏ cả lần chốt (ghi lý do). Chốt nhầm lô thì hủy rồi chốt lại.

## 10. Cuối tháng và cuối lô

### Tỷ lệ tiêu hao

Mục **Tỷ lệ tiêu hao**: **Thêm tỷ lệ**, **Sửa**, **Xóa** từng dòng tháng – lô. Khi lưu, phần mềm hiện trước số phiếu sản xuất bị tính lại, MT / BDMT trước – sau; bấm **Lưu** lần nữa để xác nhận. Thiếu tỷ lệ thì phiếu sản xuất của tháng – lô đó **không** được tính vào tồn.

### Cân đối kho định kỳ (khi có giám định tồn kho)

1. **Cân đối kho định kỳ**, chọn tháng.
2. Mỗi kho hiện tồn sổ MT, BDMT, độ khô sổ. Gõ **độ khô giám định** của kho.
3. Phần mềm **giữ nguyên BDMT**, tính MT đánh giá = BDMT ÷ độ khô giám định và chênh lệch MT.
4. Bấm **Ghi phiếu DGL**, ghi số chứng thư giám định.

Kho đang tồn BDMT âm thì không làm được; xử lý tồn âm trước.

### Khóa sổ tháng

Sau khi kiểm tra tồn kho, bù trừ mượn và in báo cáo: **Cân đối kho định kỳ → Khóa sổ đến hết tháng …**. Từ đó, phiếu có ngày ≤ ngày khóa chỉ xem được: không thêm / sửa / xóa phiếu, không nhập phiếu cân, không chốt kho, không bù trừ, không kiểm kê vào kỳ đã khóa. Cần sửa thì bấm **Mở khóa…**, ghi lý do (bắt buộc) và chọn ngày khóa mới. Mọi lần khóa / mở đều ghi nhật ký.

Khi khóa, phần mềm **cố định độ khô** của các phiếu tự tính trong kỳ (xuất FIFO / bình quân, nhập lấy theo độ khô xuất, nhập sản xuất lấy bình quân tháng) theo số đang tính, nên phiếu lùi ngày hay hàng về bù sau này không làm đổi số liệu kỳ đã khóa. Mở khóa thì các phiếu sau ngày khóa mới trở lại tự tính.

### Kiểm kê và đóng lô

1. **Kiểm kê & đóng lô**, chọn lô.
2. Xem **danh sách giải trình**: phiếu nghi vấn, phiếu DC của lô.
3. Nhập **ngày kiểm kê**, **lô kế tiếp**, rồi cho từng kho: **tồn thực tế BDMT**, **độ khô thực tế**, **giải trình** (bắt buộc khi có chênh).
4. Bấm **Đóng lô**. Phần mềm:
   - ghi **phiếu kết quả lô** cho từng kho = thực tế − sổ (âm là hao hụt, dương là thừa);
   - đưa **cả MT và BDMT** của từng kho trong lô về 0 (MT còn lại là chênh cân – giám định);
   - chuyển tồn thực tế thành **tồn đầu lô kế tiếp**;
   - khóa mọi phiếu của lô.

**Ví dụ lô 12026 (kiểm kê 30/09/2026):**

| Kho | Tồn sổ BDMT | Thực tế BDMT | Kết quả lô | MT còn lại đưa về 0 |
| --- | --- | --- | --- | --- |
| HAKDN | 1.022,16 | 574,00 | **−448,16** (hao hụt) | −9,91 |
| TS | 0,00 | 0,00 | 0,00 | 896,99 |

Tồn đầu lô 22026 ở HAKDN: **574,00 BDMT** (1.202,60 MT). In ở **Báo cáo in ấn → Báo cáo kết quả lô**.

### Mở lại lô, tính lại kết quả lô

Bảng **Lô đã đóng** có hai nút:

| Nút | Dùng khi | Phần mềm làm gì |
| --- | --- | --- |
| **Mở lại lô** | Cần sửa phiếu trong lô đã đóng | Ghi lý do → bỏ phiếu kết quả lô và phiếu chuyển tồn → lô về *đang mở*. Sửa phiếu xong bấm **Đóng lô** lại: ngày kiểm kê, lô kế tiếp, số thực tế, độ khô, giải trình cũ được **điền sẵn** |
| **Tính lại kết quả lô** | Số liệu trong lô đã thay đổi nhưng số thực tế kiểm kê không đổi | Tự mở lại, tính lại phiếu CL, đóng lại với **đúng số thực tế cũ**. Kết quả lô = thực tế − sổ mới; tồn đầu lô sau giữ nguyên |

Ngày kiểm kê thuộc kỳ đã khóa sổ thì phải **mở khóa sổ** trước. Nên **sao lưu ra file** trước khi mở lại lô.

### Lưu trữ lô và gộp theo năm

Khi dữ liệu nhiều lên, chuyển các lô đã đóng ra **tệp lưu trữ riêng** để dữ liệu đang dùng luôn gọn và nhanh.

1. **Kiểm kê & đóng lô** → bảng **Lô đã đóng** → **Lưu trữ lô**.
2. Phần mềm kiểm tra trước, không đạt thì báo lý do và không tách:
   - lô đã đóng, không có phiếu sau ngày đóng lô;
   - không có phiếu của lô liên kết với phiếu lô khác (trừ cặp chuyển tồn → tồn đầu lô sau);
   - tính thử: mọi phiếu còn lại giữ nguyên số liệu;
   - Kiểm tra tồn kho không lệch.
3. Bấm **Lưu trữ lô**. Phần mềm:
   - sao lưu đầy đủ ngay trước khi tách, rồi ghi tệp `LuuTru\LuuTru_<tên tắt>_lo_<lô>.sqlite` và đối chiếu số phiếu;
   - khóa sổ đến ngày đóng lô (nếu chưa khóa);
   - chuyển phiếu của lô (kể cả phiếu đã xóa), phiếu cân của lô và các bản chốt dữ liệu cũ (giữ bản mới nhất) sang tệp lưu trữ;
   - giữ lại trong dữ liệu đang dùng: tồn đầu lô sau, **tổng theo tháng** của lô (nên Kiểm tra tồn kho, Đối soát nhanh vẫn ra đủ số), và lập **phiếu bù trừ mượn / trao đổi** đến ngày đóng lô để số dư mượn không đổi;
   - báo kết quả kiểm tra sau khi tách (tồn theo sổ, lệch bảo toàn trước – sau).
4. **Cài đặt & sao lưu → Lưu trữ theo lô / năm**:
   - **Xem**: mở tệp lưu trữ ở chế độ chỉ xem (dải vàng trên cùng), dùng mọi màn hình, báo cáo, xuất Excel; bấm **Thoát xem lưu trữ** để quay lại.
   - **Khôi phục lô**: đưa phiếu của lô trở lại dữ liệu đang dùng (lô vẫn đã đóng; muốn sửa thì Mở lại lô). Tệp cũ được giữ một bản trong `LuuTru\da_khoi_phuc`.
   - **Lưu trữ cả năm …**: lần lượt lưu trữ mọi lô đã đóng trong năm chưa lưu trữ rồi tự gộp thành tệp năm; gặp lô không tách được thì dừng và báo lý do, các lô đã tách vẫn giữ.
   - **Gộp các tệp lô năm …**: gộp các tệp lô cùng năm (theo ngày đóng lô) thành `LuuTru_<tên tắt>_<năm>.sqlite`; tệp lô gốc chuyển vào `LuuTru\da_gop`.

Ví dụ thử trên dữ liệu HAK: lưu trữ lô 12026 chuyển 1.046 phiếu sang tệp lưu trữ, dữ liệu đang dùng còn 89 phiếu; tồn theo sổ 574,00 BDMT, Đối soát nhanh và sổ mượn (QS 20.510,52, QC −293,64, ĐH 280,79) giữ nguyên.

> Riêng **Báo cáo → So sánh nhiều năm** gồm cả số theo tháng của lô đã lưu trữ (xem mục dưới). Màn hình báo cáo theo kỳ (Nhập – xuất theo kho, Sổ nhật ký, Báo cáo in…) chỉ có số liệu đang dùng; kỳ thuộc lô đã lưu trữ xem bằng **Xem** tệp lưu trữ. **Sao lưu ra file (.json) không gồm tệp lưu trữ** – khi chuyển máy, chép cả thư mục `LuuTru` trong thư mục dữ liệu.

## 11. Tra cứu và báo cáo

**Xuất Excel / Xuất PDF** trên thanh trên cùng xuất **đúng bảng đang xem, đúng bộ lọc**. File có tên công ty, tiêu đề, dòng bộ lọc, ngày lập, bảng kẻ khung, dòng cộng và chỗ ký (người lập biểu, kế toán trưởng, giám đốc). Excel có định dạng số, cố định dòng tiêu đề, in vừa A4 ngang. Màn hình không có bảng thì phần mềm hỏi xuất toàn bộ dữ liệu (nhiều sheet).

| Màn hình | Nội dung |
| --- | --- |
| Nhập – xuất theo kho | Tồn đầu, nhập, xuất, tồn cuối (BDMT, MT, độ khô) theo kho, kỳ, lô; nhập / xuất cộng theo hình thức; bảng theo tháng → ngày → phiếu |
| Báo cáo xuất bán | Mỗi đơn hàng xuất bán (phiếu XB) một dòng: ngày, số phiếu, **tàu**, khách, kho xuất · lô, **hàng đi từ đâu** (cơ cấu hàng tồn trong kho lúc xuất, gộp theo đối tác / kho nguồn), MT, độ khô ghi sổ, **độ khô và độ ẩm chứng thư**, BDMT chứng thư, BDMT theo độ khô trung bình kho lúc xuất, **chênh BDMT**, tình trạng chứng thư. Lọc theo ngày, kho, lô, tàu, khách, "chưa có chứng thư", "chưa đính kèm file", "có cảnh báo", "có chênh lệch"; nhóm theo tàu có dòng cộng. **Bấm một dòng** để xem chi tiết (lô nguồn, so sánh chứng thư – ghi sổ – lô kho, số liệu đọc từ chứng thư, cảnh báo) và bấm **Mở file chứng thư** để xem PDF đính kèm. Tên tàu lấy từ chứng thư đã đọc, hoặc từ ghi chú / tham chiếu dạng "Tàu …". Phiếu chưa nhập độ khô chứng thư thì để trống phần chứng thư, không tự suy ra |
| Tra cứu nhiều cấp | Chọn thứ tự (Kho → Lô → Hình thức…), bấm dòng để đào sâu đến từng phiếu. Dùng để tìm nguồn gốc tồn âm, chênh lệch |
| Sổ nhật ký kho | Mọi phiếu đã ghi sổ theo thứ tự ngày với **tồn BDMT lũy kế**; lọc kỳ, kho, lô, hình thức; bấm dòng mở phiếu |
| Thống kê độ khô | So sánh độ khô nhập và xuất bán (chứng thư) theo tháng / quý / năm: bình quân gia quyền, thấp – cao nhất, chênh, diễn giải tự động, biểu đồ |
| So sánh nhiều năm | So sánh các năm với nhau. **Chỉ số chính theo năm**: nhập, xuất, **độ khô nhập / xuất bình quân**, chênh độ khô, **hao hụt bãi** (kết quả kiểm kê lô) và **hao hụt vận chuyển** (phiếu HH), kèm tỷ lệ hao hụt % so với nhập từ ngoài. Bảng và biểu đồ theo từng chỉ tiêu, chia **theo tháng hoặc theo 4 mùa** (xuân T1–3, hạ T4–6, thu T7–9, đông T10–12); bảng **So sánh theo mùa** cho thấy độ khô nhập / xuất và tỷ lệ hao hụt từng mùa giữa các năm. Lọc theo kho, khoảng tháng, chọn năm; ô **Chỉ tháng có số ở mọi năm** để so cùng kỳ. Hao hụt bãi tính vào tháng kiểm kê lô nên theo mùa chỉ để tham khảo. Các bảng có cột **Bình quân các năm** (gia quyền), và bảng **Hao hụt so với mức bình quân các năm** tự ước tính hao hụt từng năm theo tỷ lệ bình quân để thấy năm nào hao nhiều hơn mức thường – **chỉ để tham khảo, không tạo phiếu và không đổi số liệu đang quản lý**. Có biểu đồ, Xuất PDF, Xuất Excel (gồm cả ba phần). Số liệu gồm dữ liệu đang dùng và tổng theo tháng của lô đã lưu trữ. Lô lưu trữ cũ chưa có số theo kho / hao hụt theo kho: bấm **Tự bổ sung số theo kho** khi lọc kho (chỉ ghi khi số tính lại khớp số đã lưu) |
| Báo cáo pivot tùy biến | Thay 3 pivot BCKK, NXT\_HTNX, TH\_NXT của file Excel cũ (xem dưới) |
| Báo cáo in ấn | Mẫu in A4 có chỗ ký (xem dưới) |

**Báo cáo pivot:**
1. Chọn **Mẫu** có sẵn (Tồn theo lô – kho, Nhập xuất theo hình thức, Tổng hợp lô × kho × hình thức, Theo tháng × kho, Mượn trả theo đối tác, Độ khô bình quân…) hoặc mẫu đã lưu.
2. Đổi **Hàng** (tối đa 3 cấp) và **Cột**: kho, lô, hình thức, nhóm, loại phiếu, năm, quý, tháng, ngày, đối tác…
3. **Chỉ tiêu ▾**: tồn đầu, nhập, xuất, chênh lệch, tồn cuối (MT, BDMT), độ khô, số phiếu.
4. **Lọc** kỳ và các giá trị; **Ẩn dòng bằng 0**.
5. **Lưu mẫu…** để dùng lại; **Xuất Excel**, **Xuất PDF**.

### Gửi báo cáo tồn kho ngày lên Web App

Báo cáo tồn kho hằng ngày của công ty nằm trên Web App **Quản lý tồn kho dăm** (Google Sheet "Cập nhật tồn kho dăm hàng ngày", sheet Form Responses 1). Phần mềm **không ghi thẳng** vào Google Sheet: phần mềm tính số, mở Web App trên trình duyệt với số liệu **điền sẵn**, người dùng đăng nhập Google, xem lại rồi bấm **Lưu** trên Web App. Web App vẫn kiểm tra phân quyền, lệch đầu kỳ, định mức, phiếu cân như khi nhập tay.

**Cài đặt một lần** (phần dưới của màn hình):
1. **Địa chỉ Web App**: trong Apps Script → Triển khai → Quản lý triển khai → sao chép URL ứng dụng web (kết thúc bằng `/exec`).
2. **Đơn vị báo cáo**: HAK (Bà Nà), CNHAK (QS), Đại Hiệp (Đại Lộc) hoặc HAKQN (QS Trung). Phần mềm tự gợi ý theo tên viết tắt trong Thông tin đơn vị.
3. **Kho → cột trên Web App**: kho nhà máy (VD HAKDN) → Hòa Nhơn / Quế Sơn / Đại Hiệp / HAKQN; TS → Kho Tiên Sa; CANG\_DQ → Kho Dung Quất; kho khác → Không gửi. Bấm **Lưu cài đặt**.

Địa chỉ Web App và ánh xạ kho → cột nằm ở **Cài đặt & sao lưu → Cài đặt gửi báo cáo tồn ngày lên Web App** (bấm mũi tên để mở).

**Hằng ngày:** **Báo cáo → Gửi báo cáo tồn ngày** → chọn **Ngày tồn kho** (mặc định hôm qua) → xem bảng số liệu → **Mở Web App để gửi** → kiểm tra trên trình duyệt → **Lưu**. Ngày đã mở gửi thì phần mềm nhắc trước khi gửi lại và **liệt kê các số liệu đã đổi so với lần mở gửi trước** (gửi lại thành bản **sửa** báo cáo ngày đó: Web App chỉ giữ một dòng cho mỗi đơn vị + ngày, các lần nộp trước vẫn nằm trong nhật ký thô của Web App). Mỗi lần mở gửi, phần mềm **lưu lại đúng số liệu đã điền** ở mục **Lịch sử đã mở gửi** cuối màn hình (bấm **Xem số liệu** để xem lại). Phần mềm chỉ biết bạn đã *mở* Web App, không biết bạn đã bấm Lưu hay chưa – sau khi lưu xong trên Web App, bấm **Đã lưu** ở dòng đó để đánh dấu.

| Ô trên Web App | Phần mềm lấy |
| --- | --- |
| Hòa Nhơn / Quế Sơn… MT, BDMT | Tồn **cuối ngày** của kho nhà máy |
| Kho Tiên Sa / Dung Quất MT, BDMT | Tồn cuối ngày. Ngày có xuất bán: tồn cuối ngày **cộng lượng xuất bán** (Web App lấy làm "MT kho" để cân đối, ngày sau trừ KL thực tế ra đúng tồn thật) |
| Nhập gỗ keo trong ngày | Tổng KL gỗ keo của phiếu NTP trong ngày |
| Mượn / trả | MT cho mượn / trả đi − MT nhận mượn / được trả (dương = hàng ra, âm = hàng vào) |
| Điều chỉnh KL | −(MT thay đổi do phiếu điều chỉnh, chênh lệch, chốt kho, kết quả lô, cân đối trong ngày) – để "Nhập trong kỳ" của Web App ra đúng sản lượng dăm, định mức không bị lệch |
| Tồn kho đầu ngày | **Không ghi đè**: Web App giữ số đầu kỳ dự kiến của nó; số của phần mềm chỉ hiện để so |
| Cân đối BDMT xuất hàng | Ngày có phiếu xuất bán (XB) ở Tiên Sa / Dung Quất: tick sẵn, KL thực tế MT = MT xuất bán, độ ẩm cân đối = 100% − độ khô xuất bán. Chênh lệch đã tất toán trong phần mềm (chốt kho, kết quả lô, cân đối tàu cũ) nên Web App ghi **Điều chỉnh MT / BDMT = 0** |
| Kiểm kê vét bãi | Ngày có biên bản kiểm kê đóng lô: tick sẵn, thời điểm = ngày kiểm kê, KL còn lại và chênh lệch (thực tế − sổ) theo MT. Số BDMT xem trong phần mềm |

**Ví dụ ngày 30/09/2026 (HAK):** Hòa Nhơn 1.202,60 MT / 574,00 BDMT; Tiên Sa 18.850,00 / 8.416,26 (tồn cuối 0 + xuất bán PX-2609-0038); gỗ keo 524,18; mượn −4.763,99; Điều chỉnh KL +549,81; cân đối Tiên Sa KL thực tế 18.850,00, độ ẩm 55,35%; vét bãi lô 12026 còn 1.202,60 MT, chênh −938,95 MT. Nhập trong kỳ trên Web App = 507,67 MT = 524,18 × (1 − 3,15%).

> Máy cần có mạng lúc mở Web App. Ngày chưa có phiếu hoặc kho đang tồn âm thì phần mềm cảnh báo (Web App không nhận số âm). Mỗi lần Web App chỉ cân đối được **một** kho xuất hàng; ngày xuất bán ở cả hai kho thì kho còn lại nhập tay trên Web App.

**Báo cáo in ấn:** chọn mẫu và bộ lọc → xem trước A4 → **In…**, **Xuất PDF** hoặc **Xuất Excel**.

| Mẫu | Dùng khi |
| --- | --- |
| Sổ nhật ký kho | Toàn bộ phiếu theo ngày |
| Báo cáo nhập – xuất – tồn kho | Tổng hợp theo kho, cộng theo hình thức |
| Bảng kê chi tiết phiếu nhập / xuất | Từng phiếu, lọc kho, lô, hình thức |
| Thẻ kho | Từng phiếu của một kho với số dư lũy kế |
| Bảng kê chi tiết phiếu cân, Tổng hợp phiếu cân | Từng xe / tổng theo ngày và kiểu cân |
| Sổ chi tiết mượn / trả / trao đổi | Số dư đầu kỳ, từng lần, số dư cuối kỳ theo đối tác |
| Bảng kê điều chỉnh (DC) | Lý do, tham chiếu, người tạo |
| Báo cáo kết quả lô | Tồn sổ, thực tế, kết quả lô, giải trình |
| Báo cáo cân đối kho định kỳ | Tồn sổ, độ khô giám định, chênh MT |
| Cân đối kho theo kho xuất bán | Xem lại cân đối các tàu cũ |
| Tồn kho theo lô | Bảng kê tồn kho theo phiếu nhập còn tồn: phần còn lại của từng phiếu nhập sau các lần xuất (lấy đều theo tỷ lệ), độ khô từng phiếu |

## 12. Kiểm soát

### Hao hụt kho và hao hụt chuyển kho (bản 3.1.46)

Phần mềm không còn gọi phần chênh lệch chung chung. Mọi kg chênh được phân loại thành hai loại:

- **Hao hụt kho:** phần hao hụt kiểm kê nằm trong định mức bãi. Định mức bãi là tỷ lệ BDMT mỗi tháng (Cài đặt → *Định mức hao hụt (% BDMT tồn / tháng)*, mặc định 0,3), áp dụng cho tồn bình quân từng tháng và số ngày tồn: định mức = tồn bình quân × tỷ lệ × số ngày ÷ 30.
- **Hao hụt chuyển kho:** phần còn lại, gồm (a) phần kiểm kê vượt định mức bãi, (b) hao hụt do chuyển độ khô giữa hai kho (phiếu CL, nhãn mới "Hao hụt chuyển kho"), và (c) hao hụt định kỳ đã lập thành phiếu HH.

**Định mức hao hụt vận chuyển.** Cài đặt → *Định mức hao hụt vận chuyển (% BDMT mỗi lần bốc xếp)*. Mỗi lần bốc xếp hao theo tỷ lệ này trên BDMT của phiếu. Áp dụng cho phiếu xuất hình thức **TC** (trung chuyển, chưa bán), **TTXB** (trung chuyển xuất bán, đã bán) và phiếu xuất cho mượn **MUON_\*** (đối tác). Phiếu **XB** tại kho bán không tính. Mặc định là 0; bạn đặt tỷ lệ theo kết quả đo thực tế thì định mức mới có hiệu lực. Mỗi lần chở rời kho là một lần bốc xếp, nên một khối lượng đi qua nhiều bước sẽ được tính nhiều lần.

**Báo cáo.** Màn **Kiểm soát → Kiểm tra tồn kho**, dòng kết quả kiểm kê được tách thành:
- *(7a) Hao hụt kho – kiểm kê trong định mức bãi*
- *(7b) Hao hụt chuyển kho – kiểm kê vượt định mức bãi*
- *(7c) Hao hụt chuyển kho định kỳ (phiếu HH đã lập)*

Màn **Kiểm soát → Hao hụt theo lô** có thêm bảng *Hao hụt vận chuyển theo tháng*: mỗi tháng, mỗi kho cho biết số phiếu, BDMT áp dụng, hao hụt định mức, và phiếu xuất đã lập hay chưa.

**Lập phiếu xuất hao hụt hằng tháng.** Ở bảng hao hụt vận chuyển theo tháng, bấm *Lập phiếu xuất hao hụt* cho tháng cần lập. Phần mềm hiện hộp xác nhận với BDMT và ngày; chỉ ghi phiếu khi bạn bấm *Lập phiếu*. Phiếu có hình thức **HH** (hao hụt chuyển kho định kỳ), loại xuất, ngày cuối tháng, làm giảm tồn kho của lô tại kho đó, và được ghi vào nhật ký. Mỗi lô, kho, tháng chỉ lập được một phiếu HH.

**Nhắc nhở tự động.**
- *Khi chốt kho:* nếu còn tháng hao hụt chưa lập phiếu, phần mềm hiện hộp nhắc liệt kê các tháng đó, bấm *Mở màn hình hao hụt* để lập.
- *Mỗi ngày mở app:* nếu có tháng đã qua (hoặc tháng hiện tại từ ngày 25 trở đi) còn hao hụt chưa lập phiếu, phần mềm nhắc một lần mỗi ngày cho đến khi lập đủ phiếu. Nhắc này không tự lập phiếu.

### Kiểm tra tồn kho

Menu **Kiểm soát → Kiểm tra tồn kho**. Màn hình có 3 phần.

[image: Kiểm tra tồn kho]

**1. Đối soát nhanh** (bảng thứ hai trên màn hình) – kiểm theo cách kế toán kho, trên toàn bộ dữ liệu:

| Dòng | Theo dữ liệu 06/10/2026 (BDMT) |
| --- | --- |
| (1) Nhập sản xuất (NTP) | 75.792,19 |
| (3) Số dư mượn đang nợ (theo độ khô giao dịch) | 20.497,67 |
| (4) Số dư trao đổi | 0,00 |
| (5) Xuất bán (**theo chứng thư**) | −95.267,70 |
| Tồn phải có (chưa tính hao hụt) | **1.022,16** |
| (7) Kết quả kiểm kê / đóng lô | −448,16 |
| Tồn sau hao hụt | **574,00** |
| Tồn theo sổ (mọi kho) | 574,00 ✓ khớp |

Nếu "Tồn sau hao hụt" khác "Tồn theo sổ", phần lệch nằm ở các phiếu liệt kê trong phần 3.

**2. Kiểm tra tính đúng của tồn kho – bảo toàn** (bảng đầu màn hình, góc phải hiện "✓ Đúng – bảo toàn và khớp sổ – lô" khi không có lỗi). Tồn BDMT toàn hệ thống phải bằng: nhập từ ngoài − xuất ra ngoài **theo thực tế** + kết quả kiểm kê / chốt kho. Mọi phiếu nội bộ (trung chuyển, trao đổi, phiếu CL, cân đối tàu cũ, chốt kho, chuyển tồn lô) cộng lại phải bằng 0. Phần mềm còn kiểm từng phiếu:
- mỗi cặp xuất – nhập: xuất − nhập − phiếu CL = 0;
- mỗi phiếu xuất có độ khô thực tế: ghi sổ − phiếu CL = thực tế;
- phiếu CL phải có phiếu gốc;
- tồn sổ từng kho khớp tổng phần còn lại của các phiếu nhập; có bảng **theo từng tháng** cho biết tháng bắt đầu lệch.

**3. Phiếu gây lệch.** Danh sách phiếu cụ thể làm sai các đẳng thức trên; bấm dòng để mở phiếu sửa.

### Điều chỉnh âm kho giữa hai kho (bản 3.1.67)

Menu **Cân đối & điều chỉnh → Điều chỉnh âm kho** (cũng có nút ở Dòng nghi vấn "Kho âm BDMT", Kiểm tra tồn kho và Gửi báo cáo tồn ngày).

Dùng khi sau mưa MT tăng, độ khô giảm làm **một kho âm BDMT còn kho kia dương BDMT** và có chứng từ cho thấy hai số này cùng do một chênh quy đổi. Phiếu chỉ **chuyển BDMT** từ kho đang dương sang kho đang âm; **MT hai kho và tổng BDMT không đổi**. BDMT âm chỉ là gợi ý – chỉ ghi phần đã có chứng từ xác nhận (VD âm 5.000 kg khô nhưng chỉ xác nhận 3.000 kg thì ghi 3.000 kg, còn −2.000 / +2.000).

1. Chọn ngày ghi sổ, kho nhận (đang âm), kho giảm (đang dương), **lô của từng vế**, số kg khô, chứng từ tham chiếu và lý do. Có thể nhập thêm "chênh đã xác nhận" bằng kg.
2. Bảng xem trước hiện số dư **theo kho + lô + ngày** của từng vế (trước / điều chỉnh / sau) và dòng tổng toàn kho để đối chiếu. Lô của kho giảm không đủ BDMT thì bị chặn, không lấy số dương của lô khác bù sang.
3. **Lưu nháp** (chưa ảnh hưởng tồn, được thiếu kho / lô) hoặc **Ghi sổ** (đủ hai vế, cùng mã chứng từ, cùng ngày, cùng độ lớn, ngược dấu). Chứng từ đã ghi sổ chỉ **Cập nhật** hoặc **Hủy cả cặp**, không đưa về nháp và không hủy / đảo riêng một vế.
4. Chặn khi: kỳ đã khóa sổ, lô đã đóng (kể cả khi sửa từ lô đóng sang lô mở), vượt chênh đã xác nhận, kho giảm thành âm, chứng từ tham chiếu đã được điều chỉnh. Số dư đổi sau khi xem trước thì phải tick xác nhận lại.
5. Chứng từ có hai vế ở hai lô khác nhau thì **không lưu trữ riêng từng lô** được – lưu trữ cả hai lô cùng lúc hoặc hủy chứng từ trước. Khi đóng lô, kết quả lô ghi chú phần đã điều chỉnh bằng DCAM; chênh kiểm kê trùng đúng khoản DCAM bị chặn (giải trình phải nêu rõ phần chênh khác DCAM).
6. Báo cáo xếp phiếu này vào nhóm **Điều chỉnh âm kho (nội bộ)**: không tính vào nhập / xuất thực tế, phiếu cân hay sản lượng; Kiểm tra tồn kho kiểm tổng các vế bằng 0.

### Tồn kho theo lô

Menu **Kiểm soát → Tồn kho theo lô**. Chọn **Đến ngày**, **Lô** (đợt vét bãi; "Mọi lô" để xem toàn bộ) và **Kho**. Mỗi kho hiện:
- **Tồn theo sổ** (cộng trừ mọi phiếu của lô đã chọn) và **tồn theo phiếu nhập còn tồn**, hai số phải bằng nhau ("Sổ khớp phiếu nhập ✓");
- BDMT dư không còn MT (chênh chứng thư / thực tế), xuất vượt tồn chờ bù, phiếu nhập còn chờ độ khô;
- danh sách phiếu nhập còn tồn: ngày nhập, số phiếu, hình thức, lô, MT còn, độ khô, BDMT còn, tuổi (ngày). Bấm dòng để mở phiếu.

Với cách tính bình quân thời điểm, mỗi lần xuất lấy đều theo tỷ lệ từ mọi phiếu nhập còn tồn, nên phần còn lại của từng phiếu giảm cùng tỷ lệ. Danh sách dùng để xem hàng tồn từ ngày nào và đối soát sổ, **không** phải nhập trước xuất trước.

### Dòng nghi vấn

Phần mềm tự quét mọi phiếu, chia 3 mức **Cao / Trung bình / Thấp**; lọc theo mức, loại lỗi; bấm dòng để mở phiếu. Kiểm tra xong mà số liệu đúng thì bấm **Đánh dấu đã xem** và ghi kết luận.

| Cảnh báo thường gặp | Cách xử lý |
| --- | --- |
| Độ khô ngoài khoảng cho phép, BDMT > MT | Kiểm tra nhập nhầm cột MT / BDMT, sửa theo chứng từ |
| Thiếu độ khô, thiếu mẫu, thiếu tỷ lệ tiêu hao | Bổ sung (mục 5, 7, 10) |
| Phiếu nội bộ không có đối ứng, hai chân khác lô / cùng kho / khác hình thức | Sửa phiếu đi cặp hoặc xóa phiếu sai |
| Phiếu CL thừa / trùng / mất phiếu gốc | Bấm **↻ Tính lại phiếu chênh lệch**; còn lỗi thì báo lại |
| Phiếu nằm trong 2 phiếu bù trừ / 2 cân đối tàu, xe cân nằm trong nhiều phiếu, phiếu nhập trùng hệt | Xóa phiếu trùng, làm lại bù trừ |
| Lệch bảo toàn, sổ – lô lệch | Xem **Kiểm tra tồn kho → Phiếu gây lệch** |
| DC vượt ngưỡng | Xem **Bảng kê điều chỉnh (DC)**, giải trình |

### Đối chiếu phiên bản và Nhật ký

**Đối chiếu phiên bản:** bấm **Chốt dữ liệu hiện tại** ở các mốc (cuối tháng, trước khi sửa lớn). Chọn hai bản để so; phần mềm liệt kê phiếu bị xóa, thêm, sửa và tổng ảnh hưởng tồn.

**Nhật ký:** mọi thao tác (thêm, sửa, xóa, nhập file, chốt kho, đóng / mở lô, khóa sổ, đổi cấu hình) kèm người, thời điểm, nội dung; không sửa, không xóa được. Khi sửa phiếu, nhật ký ghi số trước → sau của: ngày, lô, kho, MT, độ khô, BDMT, **độ khô thực tế / chứng thư**, cách tính độ khô, "lấy theo độ khô xuất", mẫu ĐN / ĐH, đối tác, loại phiếu. Phiếu tự động ghi với thao tác **TU\_DONG**. Lịch sử của từng phiếu xem ở cuối hộp thoại phiếu.

### Xóa và hủy phiếu

| Phiếu | Cách làm |
| --- | --- |
| Nháp, Kế hoạch | **Hủy phiếu**, ghi lý do |
| Phiếu đã ghi sổ | **Xóa phiếu** (trong phiếu, nút "Xóa … phiếu" trên lưới, hoặc chuột phải), ghi lý do. Phiếu đi cặp được hỏi xóa luôn; phiếu CL đi kèm tự hủy. Muốn giữ phiếu gốc thì chuột phải → **Hủy bằng phiếu đảo** |
| Phiếu tự động (CL, chốt kho, kết quả lô) | Không xóa tay. Sửa phiếu gốc, **Hủy** lần chốt, hoặc **Mở lại lô** |
| Thuộc lô đã đóng / kỳ đã khóa | Mở lại lô / mở khóa sổ trước |

Phiếu đã xóa vẫn giữ trong lịch sử (tích "Phiếu đã huỷ" ở lưới để xem và **Khôi phục**). **Ctrl+Z** hoàn tác thao tác gần nhất.

## 13. Danh mục và cài đặt

**Danh mục** (menu Hệ thống):

| Danh mục | Nội dung chính |
| --- | --- |
| Kho | Mã, tên, **vai trò** (kho nhà máy / kho xuất bán / khác), **cách tính độ khô** (bình quân thời điểm / thực tế) |
| Đối tác | QS, QC, ĐH, HAKQN, khách mua; liên kết hình thức mượn / trao đổi. Danh mục **trạm cân** (kho gắn với trạm) ngay trên bảng này |
| Lô | Mã lô, ngày mở, ngày đóng, trạng thái, số phiếu; **Thêm lô** khi mở đợt vét bãi mới; nút **Sửa** ở từng dòng (xem dưới) |
| Hình thức | Mã, tên, dùng cho nhập / xuất / cả hai, nhóm, cần phiếu đối ứng |

Đổi mã kho, hình thức, đối tác thì phiếu cũ tự cập nhật. Mục đang có phiếu chỉ **ngưng dùng**, không xóa.

**Sửa / xóa lô** (Danh mục → Lô → **Sửa**):

| Trạng thái lô | Sửa được | Xóa được |
| --- | --- | --- |
| Đang mở, chưa có phiếu | Mã, tên, ngày mở | Có |
| Đang mở, đã có phiếu | Mã (phiếu, tỷ lệ tiêu hao, phiếu cân, biên bản kiểm kê tự đổi theo), tên, ngày mở | Không – chuyển / xóa hết phiếu và tỷ lệ tiêu hao của lô trước |
| Có phiếu thuộc kỳ đã khóa sổ | Tên, ngày mở (không đổi mã) | Không |
| Chờ duyệt đóng / Đã đóng | Chỉ tên | Không |

Lô đang được lô khác dùng làm **lô kế tiếp** trong biên bản kiểm kê cũng không xóa được. Mọi lần sửa / xóa lô ghi nhật ký; **Ctrl+Z** để hoàn tác.

**Cài đặt & sao lưu:**

| Phần | Việc |
| --- | --- |
| Quy tắc kiểm tra | Khoảng độ khô hợp lệ, chênh độ khô theo lô, ngưỡng DC, dung sai mượn, hàng tồn lâu, xuất vượt tồn (cảnh báo / chặn), chặn ghi sổ khi lỗi mức Cao. Mọi ngưỡng đều sửa được |
| Đơn vị & tài khoản | Chế độ đăng nhập; tên công ty, địa chỉ, MST, người ký trên báo cáo; **tên viết tắt** (hiện ở thanh trái và câu sổ mượn "… còn mượn / cho mượn"); **tên mẫu độ khô ưu tiên 1, 2** (HAK: ĐN, ĐH; CNHAK: QS, QC; HAKQN: QC, QS) |
| Công cụ tính lại | **Áp dụng cách tính độ khô cho phiếu đã có…** (xem trước rồi áp dụng); **↻ Tính lại phiếu chênh lệch** |
| **Dọn phiếu đã xóa…** | Xóa hẳn các phiếu đã xóa mềm cho gọn dữ liệu; nhật ký vẫn giữ. Sao lưu trước khi dọn |
| Sao lưu và khôi phục | Sao lưu ra file .json, khôi phục, bản sao lưu tự động, mở thư mục dữ liệu |
| Trao đổi dữ liệu | **Xuất dữ liệu trao đổi (JSON)** theo khoảng ngày / kho; bên nhận **Nhập dữ liệu trao đổi** để gộp: phiếu mới được thêm, phiếu có phiên bản mới hơn được cập nhật, phiếu trùng nội dung bị bỏ qua |

## 14. Lịch công việc, phím tắt, câu hỏi thường gặp

| Khi nào | Việc | Mục |
| --- | --- | --- |
| Hằng ngày | Nhập file phiếu cân 2 trạm | 4 |
| Hằng ngày | Ghi độ khô nhận hàng trung chuyển / trao đổi, mẫu ĐN / ĐH, độ khô giao dịch trả mượn | 5, 7, 8 |
| Hằng ngày | Xem Dòng nghi vấn mức Cao | 12 |
| Hằng ngày | Gửi báo cáo tồn ngày hôm trước lên Web App | 11 |
| Khi có tàu | Lập phiếu xuất bán theo chứng thư | 5, 6 |
| Sau mỗi tàu | Chốt kho TS, ghi kết quả về HAKDN | 9 |
| Cuối tháng | HAK xuất phiếu mượn gửi nhà máy, nhà máy nhập file; tỷ lệ tiêu hao tháng sau; Kiểm tra tồn kho; bù trừ mượn; cân đối định kỳ (nếu có giám định); chốt dữ liệu; khóa sổ | 8, 10, 12 |
| Cuối lô | Kiểm kê, giải trình, đóng lô; gửi báo cáo tồn ngày kiểm kê (tự tick vét bãi); lô cũ đã ổn định thì Lưu trữ lô | 10, 11 |
| Cuối năm | Gộp các tệp lưu trữ lô thành tệp năm; chép thư mục LuuTru sang USB / ổ mạng | 10 |
| Hằng tuần | Sao lưu ra file .json, chép sang USB hoặc thư mục mạng | 1 |

**Phím tắt:** F1 mở hướng dẫn · Ctrl+O nhập phiếu cân · Ctrl+E xuất Excel · Ctrl+B sao lưu ngay · Ctrl+1 Tổng quan · Ctrl+2 Phiếu cân · Ctrl+3 Tất cả phiếu · Ctrl+4 Dòng nghi vấn · Ctrl+S lưu phiếu đang mở · Ctrl+Z hoàn tác · Ctrl+C / Ctrl+A trong lưới · Esc đóng hộp thoại.

**Câu hỏi thường gặp**

- **Vì sao xuất bán không có phiếu chênh lệch?** Xuất bán ghi sổ đúng theo chứng thư. Chênh giữa hàng nhập và chứng thư nằm lại trong tồn TS và được tính một lần khi chốt kho hoặc đóng lô (mục 6, 9).
- **Sửa độ khô một phiếu nhập cũ thì sao?** Các phiếu xuất phía sau đổi độ khô bình quân, phiếu CL tự cập nhật. Phần mềm báo trước khi lưu (cảnh báo lùi ngày). Số dư mượn không đổi vì tính theo độ khô giao dịch.
- **Phiếu đã lưu mà tồn không đổi?** Phiếu đang ở Nháp / Kế hoạch, hoặc phiếu sản xuất thiếu tỷ lệ tiêu hao.
- **Không sửa được phiếu?** Phiếu thuộc lô đã đóng hoặc kỳ đã khóa sổ, hoặc MT bị khóa theo phiếu cân. Mở lại lô / mở khóa sổ nếu thật cần sửa.
- **Chốt kho nhầm lô / nhầm số?** Bảng Chốt kho → **Hủy** (ghi lý do) rồi chốt lại.
- **Lưu phiếu báo "Lỗi mức Cao"?** Độ khô ngoài khoảng cho phép, BDMT > MT hoặc thiếu tỷ lệ tiêu hao. Sửa số liệu hoặc lưu ở trạng thái Nháp.
- **Tồn sổ không khớp đối soát?** Vào **Kiểm tra tồn kho → Phiếu gây lệch**, mở từng phiếu để sửa.
- **Mất dữ liệu?** Khôi phục bản sao lưu tự động gần nhất, hoặc từ file .json.
- **Phần mềm còn tính FIFO không?** Không. Chỉ còn bình quân thời điểm và thực tế (mục 2). Màn Tồn kho theo lô chỉ liệt kê phần còn lại của từng phiếu nhập để đối soát.
- **Gửi báo cáo xong nhưng Web App chưa hiện số?** Báo cáo có thể đang "Chờ duyệt" (lệch đầu kỳ / định mức / phiếu cân). Xem Lịch sử trên Web App; admin duyệt xong số mới vào Trang chủ và Báo cáo.
