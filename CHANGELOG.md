# CHANGELOG

## 3.8.12 (Sửa lỗi rà mã: tệp ngoài, MST trao đổi, quyền ADMIN)
Nâng cấp trực tiếp từ 3.8.11, không đổi cấu trúc dữ liệu.
- **An toàn khi đọc tệp ngoài:** file phiếu mượn của đối tác và file "Nhập dữ liệu trao đổi" được kiểm từng dòng (mã phiếu / phiếu cân không chứa ký tự HTML, ngày `yyyy-mm-dd` có thật, loại phiếu, mã kho / lô / hình thức, khối lượng là số). Tệp trao đổi sai bị từ chối cả tệp; màn Đối chiếu bỏ dòng sai và báo số dòng bỏ. Mã phiếu in vào giao diện luôn được thoát ký tự; ngày không đúng dạng hiện nguyên văn nhưng không còn chạy được mã.
- **Nhập dữ liệu trao đổi:** so mã số thuế trong tệp với công ty theo giấy phép (không có giấy phép thì theo thông tin đơn vị). Khác MST thì không nhập; tệp không ghi MST thì hiện cảnh báo trước khi nhập.
- **Phân quyền:** mở khóa sổ (kể cả hoàn tác lần khóa sổ), dọn phiếu đã xóa và xóa toàn bộ dữ liệu chỉ tài khoản Quản trị (ADMIN) làm được. Main process từ chối khi ghi; giao diện báo ngay khi bấm. Chế độ một người dùng không đổi.

## 3.8.11 (Vá thư viện công cụ dựng)
Nâng cấp trực tiếp từ 3.8.10, không đổi cấu trúc dữ liệu, không đổi chức năng.
- **Công cụ dựng bộ cài:** semver lên 7.8.6 (gốc và trong app-builder-lib), vá lỗi ReDoS GHSA-rfgr-cjwv-66j6. `npm audit` theo package-lock: 0 lỗ hổng. Mã app không đổi.

## 3.8.10 (Di chuyển thư mục bản portable)
Nâng cấp trực tiếp từ 3.8.9, không đổi cấu trúc dữ liệu.
- **Bản portable:** di chuyển cả thư mục sang chỗ khác thì lần mở sau tự nhận dữ liệu trong thư mục `KhoDamKeo_DuLieu` cạnh tệp chạy, không còn báo "Không tìm thấy thư mục dữ liệu". Chỉ tự nhận khi thư mục cũ không còn và đúng mã kho của hồ sơ. Nếu là bản chép, kho khác hoặc thư mục dữ liệu chọn riêng trong Cài đặt thì giữ cách hỏi như cũ và không tạo kho trống. Bản cài đặt không đổi.

## 3.8.9 (Đối chiếu liên kho nhanh hơn)
Nâng cấp trực tiếp từ 3.8.8, không đổi cấu trúc dữ liệu.
- **Đối chiếu liên kho:** ghép phiếu xuất với phiếu nhập bằng bảng tra thay vì quét lại toàn bộ danh sách cho từng phiếu, nên không chậm dần khi nhiều phiếu. Kết quả không đổi.

## 3.8.8 (Electron và kiểm thử bộ cài Windows)
Nâng cấp trực tiếp từ 3.8.7.
- Nâng Electron từ 45.7.0 lên 45.8.2 và ghim phiên bản.
- Đồng bộ công cụ cấp phép HAK với bản gốc trong HAK_BAOCAONGAY.
- Quy trình phát hành dùng bộ cài từ lượt CI trên `main` đã thử nâng cấp Windows và đối chiếu SHA-256 của Setup và Portable.

## 3.8.7 (Kho cảng ngừng dùng, phiên bản phiếu chênh lệch)
Nâng cấp thẳng từ 3.8.6, không đổi cấu trúc dữ liệu.
- **Báo cáo dòng chảy hàng hóa:** kho cảng (kho trung chuyển hoặc đối tác) đã đánh dấu ngừng dùng trong Danh mục vẫn được tính là kho cảng, nên tồn của kho đó nằm ở dòng tồn cảng thay vì bị cộng vào tồn nhà máy (ở Tổng quan và tệp xuất dữ liệu). Danh sách chọn kho xuất bán khi nhập liệu không đổi, vẫn chỉ có kho đang dùng.
- **Đồng bộ chênh lệch độ khô:** khi dựng lại phiếu chênh lệch đã bị xóa, giữ số phiên bản và ngày tạo cũ (trước đây số phiên bản bị lùi lại).
- Kiểm thử: thêm 1 ca vào `tests/ton-kho-dong-lo-3-8-4.test.js` (PR #58).

## 3.8.6 (Vá thư viện dựng, cột khối lượng, liên kết ngoài)
Nâng cấp thẳng từ 3.8.5, không đổi cấu trúc dữ liệu.
- **Thư viện dựng (dev):** thêm `overrides` (unzipper ^0.12.5, tar ^8.1.5, glob ^14.0.8, cross-spawn ^7.1.2, uuid ^11.1.1, minimatch ^11.0.11 cho app-builder-lib và @electron/universal). `npm audit` từ 18 lỗ hổng (3 cao) còn 0; phần chạy thật vẫn 0.
- **Nhập phiếu cân:** tự nhận cột khối lượng đọc số bằng `toNum(v, true)` như lúc nhập, nên "12.340" (kiểu Việt Nam) được hiểu là 12.340 kg; "12,34" không còn bị nhận nhầm thành 1.234 kg.
- **Liên kết ngoài:** chỉ mở `https://` bằng trình duyệt hệ thống; `http://`, `file:`, `javascript:` và giao thức khác bị từ chối và ghi vào loi.log (không ghi tham số truy vấn).

## 3.8.5 (Hoàn thiện đóng lô, đồng bộ giao diện)
Bản này gồm cả các thay đổi của 3.8.4 (mục bên dưới; 3.8.4 không phát hành riêng). Nâng cấp thẳng từ 3.8.3.
- **Hoàn tất đóng lô:** chặn khi lô kế tiếp đã đóng, đang chờ duyệt đóng (đã kiểm kê) hoặc đã lưu trữ, và khi ngày kiểm kê thuộc kỳ đã khóa sổ – áp dụng ở nút "Hoàn tất đóng lô", khi duyệt phiếu kết quả lô và khi tính lại kết quả lô (trước đây có thể đổ thêm phiếu tồn đầu vào lô sau đã kiểm kê). Mở lại lô / tính lại kết quả lô cũng chặn khi lô kế tiếp đang chờ duyệt đóng; thông báo nói rõ lô kế tiếp đang ở trạng thái nào.
- **Báo cáo dòng chảy hàng hóa:** kho nhà máy (cấu hình) luôn là kho nhà máy; kho trung chuyển trong cấu hình (VD TS) và danh sách kho cảng truyền vào được tính là kho cảng trước khi đoán theo tên kho.
- **Hàm định dạng chung** `fmtTan` (2 số lẻ), `fmtKg` (số nguyên), `fmtPct` (1 số lẻ), `fmtSize` (B / KB / MB) trong `core-tien-ich.js`, ô trống hiện "—". Dùng ở Báo cáo cân hàng, tỷ lệ tiêu hao trong Đối chiếu hai bản dữ liệu (trước đây "45.12%" dấu chấm), dung lượng tệp sao lưu / lưu trữ.
- **Hộp thoại:** Enter bấm nút chính (giống Ctrl+S), trừ khi con trỏ ở ô nhiều dòng, nút, liên kết, ô có gợi ý, đang gõ dấu tiếng Việt, hoặc hộp có từ hai nút chính.
- **Nhãn nút:** mọi nút tạo tệp PDF dùng một nhãn "Xuất PDF" (trước đây "In / PDF", "🖨️ In / PDF", "Lưu PDF", "Xuất PDF"); nút in ra máy in giữ "In…".
- **Màu theo theme:** biến `--series-1..8` (biểu đồ so sánh nhiều năm, thống kê độ khô) và `--block-*` (khối phiếu theo nghiệp vụ) cho nền sáng, tối và Kính.
- **CSS:** thêm lớp tiện ích và thành phần (`.badge`, `.o-chi-so`, `.so-buoc`, `.the-buoc`, `.hang`, `.fs-*`, `.mt-*`…) trong `shell.html`; style nội tuyến ở 6 màn nhiều nhất giảm từ 318 xuống 204. Giữ nguyên `'unsafe-inline'` trong CSP cho tới khi tách script / style ra tệp riêng.
- Kiểm thử: `tests/cong-thuc-va-dong-lo-giao-dien-3-8-5.test.js` (10 ca, gồm quét lớp CSS không tồn tại trong mẫu HTML và kiểm tra `E.diff`).

## 3.8.4 (Sửa tồn kho, đánh giá lại, đóng lô)
- **Cân bằng MT về 0 khi kho còn BDMT:** lô hết MT mà còn BDMT không còn nằm lại trong hàng đợi lô (độ khô lô = BDMT ÷ 0 làm phiếu xuất FIFO sau đó ra NaN); BDMT chuyển vào phần dư của kho. Nhánh giảm MT vượt tồn ghi BDMT chênh (cbBD) vào phần xuất vượt như nhánh kho trống.
- **Xuất vượt rồi nhập bù:** phiếu nhập "lấy độ khô xuất" đi cặp nay nhận lại BDMT của phiếu xuất sau khi tính lại theo độ khô hàng bù (trước đây lệch khi phiếu nhập ghi trước phiếu xuất); phiếu xuất vượt khi kho chưa từng có độ khô được tính lại theo hàng bù thay vì để trống BDMT.
- **Báo cáo dòng chảy hàng hóa:** dùng mã chuyển kho và danh sách kho xuất bán trong cấu hình (không đoán theo tên kho); bỏ phiếu đảo và phiếu đã bị đảo.
- **Đánh giá lại (DGL):** phiếu nhận chênh lệch của kho nhà máy (OFFSET) luôn tính trước phiếu đánh giá chính cùng ngày, nên kho nhà máy giữ đúng độ khô giám định dù kho cảng được đánh giá trước hay sau. Đánh giá không chênh (MT = 0) không làm lệch MT sổ – lô.
- **Phiếu chênh lệch độ khô:** cập nhật khi MT hoặc độ khô đổi (trước đây chỉ khi BDMT đổi); phiếu đã xóa mềm được khôi phục không còn mang lý do xóa cũ.
- **Cân đối xuất bán theo tàu:** phiếu sản xuất trong cân đối tính đúng MT / BDMT như sổ kho (trước đây tính BDMT = 0); khi mọi phiếu xuất bán gốc đã có chứng thư, độ khô xuất bán của phiếu cân đối tính lại theo chứng thư (chỉ trong lô mở và kỳ chưa khóa).
- **Mở lại lô / tính lại kết quả lô:** bị chặn khi lô kế tiếp đã đóng hoặc đã lưu trữ (trước đây xóa mất phiếu tồn đầu của lô đã chốt).
- **Đóng lô:** kho đã ngưng dùng mà còn tồn (hoặc có phiếu) trong lô vẫn có trong bảng kiểm kê và được chuyển tồn sang lô sau; lô được khóa trước khi đồng bộ để đồng bộ không sửa phiếu của lô vừa kiểm kê. "Hoàn tất đóng lô" kiểm tra quyền ghi và tăng phiên bản phiếu kết quả lô.
- **Khóa sổ:** hộp thoại liệt kê phiếu tự tính độ khô trong kỳ chưa tính được độ khô (sau khi khóa sẽ vẫn trống).
- Kiểm thử: `tests/ton-kho-dong-lo-3-8-4.test.js` (12 ca).

## 3.8.3 (Sửa lỗi rà soát sau 3.8.2, khóa fuse Electron, ký tệp đồng hồ)
- **Nhập phiếu cân theo mẫu – khối lượng đơn vị tấn:** ô số định dạng 3 chữ số thập phân (VD 24,525 tấn) hoặc KL ghi dạng chữ ("25,480") trước đây bị đọc như kg rồi ×1000 lần nữa (24.525.000 kg). Nay ô số lấy giá trị gốc; quy tắc "1.234 = 1234 kg" chỉ áp dụng khi đơn vị là kg.
- **Nhập phiếu cân theo mẫu – ngày cân:** ô ngày đọc theo giá trị ô thay vì chữ hiển thị (định dạng ngắn m/d/yy trước đây làm bỏ dòng, định dạng m/d/yyyy h:mm đảo ngày/tháng); tệp lưu theo hệ ngày 1904 (Excel Mac) không còn lệch 4 năm; giờ 23:59:30–23:59:59 không còn thành "24:00".
- **Trùng số phiếu trong cùng tệp:** hai xe khác nhau cùng số phiếu trong một tệp – dòng sau không được ghi và nay được liệt kê riêng sau khi nhập (trước đây chỉ gộp vào số "phiếu trùng được bỏ qua", phiếu kho thiếu hàng mà không ai biết). Mẫu có cột Số phiếu: dòng trống số phiếu báo "Thiếu số phiếu".
- **Ngày không có thật:** "31/02/2026", "10/13/2026" bị từ chối thay vì thành "2026-02-31" / "2026-13-10"; cho phép ngày kèm giờ dạng chữ ("01/10/2026 08:30").
- **Phiếu cân đối thuộc kỳ đã khóa sổ:** không xóa / không mở lại để sửa được nữa (trước đây chỉ chặn lô đã đóng).
- **Sửa phiếu – độ khô thực tế (chứng thư):** chặn giá trị ngoài 0–1 như độ khô thường (gõ "47,73" làm BDMT xuất bán / trả mượn lớn ~100 lần).
- **Chốt kho:** danh sách kho đã chốt (`chotDa`) được lưu bền, không còn cảnh báo "chưa chốt kho trước" sai sau khi mở lại phần mềm.
- **Báo cáo dòng chảy hàng hóa:** phiếu cân đối CDXB không còn bị tính là xuất tàu; hao hụt vận chuyển lấy MT thật thay vì giả định độ khô 50%.
- **An toàn hiển thị:** hộp thoại "không xóa được phiếu cân" thoát ký tự HTML của số phiếu / lô lấy từ tệp nhập.
- Kiểm thử: `tests/ra-soat-3-8-3.test.js` (14 ca).

### Giai đoạn 1 – an toàn dữ liệu
- **Khóa thư mục dữ liệu khi dùng ổ mạng:** `kho.lock` ghi tên máy. Máy B không còn coi khóa của máy A là khóa cũ (trước đây PID của máy khác luôn "không tồn tại" nên máy B chiếm khóa, hai máy ghi đè `kho.sqlite` của nhau); phần mềm báo máy đang mở và chỉ mở tiếp khi người dùng xác nhận máy kia đã tắt.
- **Không tạo kho trống khi mất dữ liệu:** hồ sơ đã từng mở được dữ liệu (mốc `daCoDuLieuLuc` trong danh sách công ty) mà thư mục dữ liệu không còn (ổ ngoài chưa cắm, thư mục bị đổi tên) → hỏi "Thử lại / Thoát" (cắm lại ổ rồi thử lại), không tạo lại thư mục; còn thư mục nhưng mất `kho.sqlite` và không có bản sao lưu → hỏi "Thoát / Tạo kho trống mới", kho mới nhận mã định danh mới.
- **Ghi tệp bền:** `src/ghi-an-toan.js` – ghi tệp tạm, `fsync`, đổi tên có thử lại khi Windows báo EPERM/EBUSY/EACCES (diệt virus, OneDrive giữ tệp), `fsync` thư mục. Dùng cho `kho.sqlite`, khôi phục, gói sao lưu, tệp lưu trữ lô, danh sách công ty, tài khoản, cài đặt.
- **Xoay vòng sao lưu theo nhóm:** theo ngày (60), thủ công / trước tách lô (30), trước nâng cấp (10), trước khôi phục (20), trước xóa / nhập hàng loạt (30). Trước đây bản thủ công chung nhóm 60 với bản theo ngày nên lưu trữ cả năm hoặc bấm "Sao lưu ngay" nhiều lần xóa sạch lịch sử theo ngày. "Sao lưu ngay" cần quyền ghi (không chặn khi giấy phép hết hạn).
- **Đổi mã kho:** cập nhật trạm cân trỏ sang kho mới, kho chốt / kho đích của phiếu chốt kho, kiểm kê, `khoNhaMay` / `khoTrungChuyen` / `chotKhoTruoc`; không còn đổi mã trạm trên phiếu cân (khóa chống trùng "trạm|số phiếu", đổi làm lần nhập lại cùng tệp bị nhận thành phiếu mới). Không đổi được mã kho / hình thức khi có phiếu thuộc kỳ đã khóa sổ hoặc lô đã đóng.
- **Thao tác hàng loạt:** "Gán độ khô" và "Áp dụng cách tính độ khô theo kho" bỏ qua phiếu kỳ đã khóa / lô đã đóng; gán độ khô không sửa ngầm phiếu đi cặp đã khóa.
- **Lô gõ tay** (bảng ghi phiếu cân vào kho, lô kế tiếp khi đóng lô): khớp danh mục không phân biệt hoa/thường – gõ "l05" khi "L05" đã đóng bị chặn thay vì tạo lô "l05" mới; lô kế tiếp không được là lô đã đóng / đang chờ duyệt đóng.
- **Số kiểm kê:** chốt kho không nhận MT / BDMT âm hoặc BDMT > MT; đóng lô không nhận tồn thực tế âm.
- Kiểm thử: `tests/an-toan-du-lieu-3-8-3.test.js` (13 ca); `tests/db.test.js` cập nhật ca xoay vòng sao lưu theo nhóm mới.

### Sửa tiếp lỗi nhập liệu, phân quyền, giấy phép
- **Đọc chứng thư:** số mơ hồ ("826,470", "53,399 %") đọc theo kiểu số của cả chứng thư (tiếng Việt: dấu phẩy là thập phân); phần trăm luôn < 100. Trước đây độ ẩm 53,399 % bị đọc thành 53399 và bỏ, khối lượng 826,470 tấn thành 826 nghìn tấn.
- **Điều chỉnh âm kho:** ô kg "5.000" là 5000 kg (trước đây 5 kg); số điền sẵn dùng dấu phẩy; mã phiếu DCAM lấy ngày theo giờ máy (trước đây 00:00–07:00 mang ngày hôm trước).
- **Ngày tương lai:** lập phiếu / sửa phiếu với ngày sau hôm nay (thường do gõ nhầm năm) hiện cảnh báo, bấm Lưu lần nữa mới ghi.
- **Chứng thư đính kèm:** chỉ nhận, khôi phục và mở tệp PDF thật (đuôi `.pdf`, nội dung bắt đầu `%PDF-`); khôi phục từ gói không ghi đè tệp đang có.
- **Nhập file kho cũ "Dùng làm dữ liệu chính":** chặn khi đã khóa sổ hoặc có lô đóng; báo trước và gỡ bù trừ mượn / đánh dấu khớp cân đối trỏ tới phiếu cũ.
- **Thư mục dữ liệu:** đổi thư mục kiểm tra với danh sách công ty TRƯỚC khi chép (trước đây bị từ chối sau khi đã chép và ghi cài đặt dở dang); "Dùng thư mục mặc định" báo rõ khi hồ sơ công ty có thư mục riêng (trước đây khởi động lại mà không có tác dụng).
- **Tài khoản gắn với dữ liệu kho:** kho lưu bản sao cấu hình tài khoản (chỉ salt + mã băm scrypt). Xóa hoặc sửa `tai_khoan.json` sang chế độ không đăng nhập không còn mở lại màn thiết lập để tự tạo quản trị: phần mềm khôi phục danh sách tài khoản từ kho, người dùng đăng nhập lại.
- **Giấy phép theo hồ sơ công ty:** cổng giấy phép lúc khởi động dùng thư mục giấy phép của hồ sơ (giống màn chọn công ty). Hồ sơ chưa có thì chép giấy phép cũ ở `userData/license` sang nếu đúng công ty.
- **Sao lưu phản chiếu chứng thư / lưu trữ:** tệp không đổi (kích thước, mốc sửa) thì không đọc và băm lại; mỗi ngày vẫn băm kiểm toàn bộ một lần. Lần sao lưu đầu ngày không còn treo khi có nhiều PDF.

### Giai đoạn 4 – đồng bộ giao diện (phần đầu)
- **Hộp thoại:** nhấn Esc tương đương bấm Hủy. Trước đây Esc ở hộp thoại hỏi lý do (`confirmReason`) và hộp "Có thay đổi chưa lưu" làm nút gọi đứng im. Hộp "Có thay đổi chưa lưu" dùng cùng khung, kiểu nút với các hộp thoại khác.
- **Ngày:** nhật ký, nghi vấn, tổng quan, kiểm kê, hao hụt, danh mục, phiếu cân, đối chiếu hiện ngày dd/mm/yyyy thay cho yyyy-mm-dd.
- **Ô số:** bỏ `type="number"` ở Thử tính đối chiếu và lọc khối lượng Báo cáo cân hàng (Chromium từ chối dấu phẩy), đọc số kiểu Việt; Mẫu Excel định dạng số qua `E.fmt`.
- **CSS:** bảng gửi báo cáo dùng `table.g compact` (trước đây lớp `.tbl` không tồn tại); thêm `.btn.xs`, `.font-semibold`.
- **Nhãn:** thống nhất "Hủy", "Xóa" (trước đây lẫn "Huỷ", "Xoá"); có kiểm thử chặn viết lại kiểu cũ.
- Kiểm thử: `tests/sua-loi-nang-cap-3-8-3.test.js` (13 ca).

### Giai đoạn 4 – đồng bộ giao diện (phần tiếp)
- Mốc giờ lưu và hiện dạng ngày trước giờ `dd/mm/yyyy HH:mm:ss` (trước đây "09:05:03 3/12/2026"); giờ xuất / sao lưu / khôi phục / hạn giấy phép hiện cùng kiểu.
- Sửa lỗi: Cân đối kho định kỳ so mốc giờ dạng chữ nên có thể bỏ sót hoặc nhận nhầm chứng từ lùi ngày (so giờ trước ngày); nay so theo thời điểm thật, đọc được cả kiểu cũ và mới.
- Số trong Báo cáo cân hàng và đếm dòng dùng chung định dạng Việt (`E.fmt`); tổng Cân 1 / Cân 2 hiện 2 số lẻ tấn như các số tấn khác. Giữ có chủ ý 6 số lẻ độ khô ở hộp chứng thư và 3 số lẻ kg ở điều chỉnh âm.
- Ba hộp `confirm()` của trình duyệt (lượt cân nghi trùng, đổi / đặt lại thư mục dữ liệu) thay bằng hộp xác nhận cùng kiểu, có nút Hủy và Esc.
- 5 bảng danh mục trống có dòng "Chưa có…"; thêm nhãn cho ô nhập không có nhãn đọc được.
- Thang cỡ chữ `--fs-*` và thẻ số liệu `.kpi` dùng chung; Báo cáo cân hàng và Mẫu Excel dùng thẻ chung thay cho style viết thẳng.
- Gỡ workflow `publish-installer.yml` (phát hành bản 3.1.49 cũ, có quyền ghi Release).

### Giai đoạn 3 – thư viện (phần đầu)
- Electron 45.0.0 → 45.7.0 (bản vá bảo mật mới nhất cùng dòng 45, không đổi API).
- exceljs 3.4.0 → 4.4.0 (thư viện xuất Excel định dạng, nhúng lại vào `src/renderer/index.html`). Các kiểm thử xuất Excel, mẫu Excel và số liệu vàng đều đạt.
- SheetJS 0.20.3 đóng gói cố định ở `vendor/sheetjs` (lấy đúng bản đang nhúng trong 3.8.2) và khai báo `"xlsx": "file:vendor/sheetjs"`; dựng giao diện kiểm SHA-256, sai / thiếu thì dừng. Không còn nguy cơ `npm i xlsx` kéo bản 0.18.5 có lỗ hổng.
- `npm audit fix` (không nâng bản chính): gỡ lỗ hổng mức nghiêm trọng của `cross-spawn` và một số gói của công cụ dựng. Còn 18 cảnh báo nằm trong electron-builder và exceljs (đã là bản mới nhất); npm chỉ đề xuất hạ bản chính nên không áp dụng.

### Đợt 7 – P0 / P1 / P2 theo yêu cầu rà soát bổ sung
- **Hộp thoại lồng nhau:** mở hộp thoại cảnh báo từ nút của một hộp thoại khác (VD cảnh báo xuất vượt tồn khi nhập phiếu cân) không còn lỗi `InvalidStateError`.
- **Gán độ khô hàng loạt:** chạy được ở tab Tất cả / Nhập / Cân đối (trước đây lỗi), ngày hiện dd/mm/yyyy.
- **Cặp phiếu trung chuyển:** sửa phiếu nhập không còn ép độ khô ngược về phiếu xuất; độ khô đi một chiều qua đồng bộ cặp, BDMT tính lại; phiếu đối ứng đang tự tính không bị gán.
- **Cân đối xuất bán:** chặn chia cho 0 khi BDMT nền bằng 0 / độ khô không hợp lệ; sửa cân đối không xóa bản cũ trước khi người dùng xác nhận bản mới ("Thôi sửa" giữ nguyên bản cũ).
- **Kết quả lô:** độ khô suy từ BDMT/MT chỉ khi cả hai dương và tỷ lệ trong (0, 1); cột chênh lệch khi đóng lô cập nhật theo số mới.
- **Khóa sổ / lô đóng / xem lưu trữ:** kiểm tra tập trung trước khi hủy phiếu, tạo phiếu đảo, bỏ đánh dấu khớp, lưu biên bản kiểm kê, nhập dữ liệu trao đổi; Hoàn tác bị chặn khi xem lưu trữ và bị xóa sau lưu trữ lô / đặt lại dữ liệu.
- **Đổi mã danh mục:** đổi mã kho / lô / hình thức đi qua một hàm của engine, đổi đủ các trường liên quan (phiếu, trạm cân, kiểm kê, chốt kho, cấu hình, quy tắc trạm cân); chạy thử trước và không đổi gì nếu có phiếu kỳ khóa.
- **Nhập phiếu cân:** phiếu không có số phiếu được nhận diện theo ngày + giờ + biển số + khối lượng (trước đây dòng thứ hai bị coi là trùng); dòng "Tổng công ty…" không còn bị coi là dòng tổng; cặp chuyển kho được ghép pairId; mặc định cách tính độ khô là bình quân thời điểm.
- **Cài đặt:** độ khô tối thiểu / tối đa phải trong (0, 1) và nhỏ hơn lớn; ô để trống quay về mặc định thay vì lưu giá trị rỗng; đặt lại dữ liệu giữ thông tin công ty, mẫu phiếu cân và giao diện.
- **Giao diện:** bỏ ô "Nhập 1 chạm (Fast-Track)" chưa có chức năng, ô chiều mượn ẩn không lưu, datalist thừa; bỏ onclick nội tuyến; bảng chọn cột tự đóng đúng khi bấm ra ngoài; gộp 2 bộ theo dõi DOM thành 1; Kính Đêm chỉ lưu trên máy, không ghi vào dữ liệu.
- **Sao lưu:** dòng trạng thái lấy bản sao lưu thật gần nhất, đọc lại sau mỗi lần sao lưu, không còn dòng giả "Sao lưu an toàn … · 1 bản".
- **Cảnh báo chưa lưu khi chuyển công ty:** nhận biết cả nội dung đang nhập dở trong hộp thoại.
- **Bảo mật cửa sổ (bản phát hành):** tắt DevTools, cấm thẻ `<webview>`, chặn F12 / Ctrl+Shift+I; Launcher bỏ `unsafe-inline` cho script (mã tách ra `launcher-ui.js`).

## 3.8.2 (Giao diện đồng bộ và cảnh báo độ khô xuất nhập tay)
- **Nghi vấn mới `DK_XUAT_TAY_LECH`:** phiếu xuất (trung chuyển, mượn…) NHẬP TAY độ khô lệch bình quân tồn kho quá 3 điểm (cấu hình `dkXuatTayLech`) bị cảnh báo mức CAO kèm số BDMT rút thiếu / dư. Nguyên nhân: BDMT rút khỏi kho sai làm độ khô / độ ẩm phần tồn còn lại và số gửi Web App bị lệch.
- **Giao diện đồng bộ:** các màn Mẫu Excel, Báo cáo cân hàng, Tất cả phiếu, Nhập phiếu cân, Tổng quan, Thống kê độ khô dùng màu theo bảng màu (đúng chế độ tối / Kính); tài khoản hiện "1 người sử dụng" thay cho "None"; bỏ nút "Xóa bộ lọc" trùng và nhãn lọc kỹ thuật; số thập phân trong Cài đặt và tỷ trọng % dùng dấu phẩy.
- *Ghi chú phát hành:* nâng phiên bản lên `3.8.2` theo yêu cầu chủ sở hữu ngày 2026-12-13; kiểm thử nâng cấp bộ cài Windows tính từ production `3.8.1`.

## 3.8.1 (Phát hành bản vá hậu kiểm PR #50)
- **Bộ cài Windows (khắc phục W01):** `build/hak-license.nsh` kiểm tra thư mục cài, `hak-install-id.txt`/EXE và dấu hiệu cài gián đoạn; phân biệt `new / update / repair / stale-registry / interrupted`, không xóa nhầm dữ liệu người dùng khi registry tồn dư trỏ sang thư mục không còn hoặc thư mục lạ.
- **Launcher trước xác thực (`TC-31`):** `src/license/launcher.js`, `launcher.html`, `launcher-preload.js`, `src/main.js` bổ sung Launcher hiển thị danh mục hồ sơ (tên, MST, hạn, trạng thái, chế độ tài khoản, lần dùng), tìm kiếm, không mở DB trước xác thực, cho phép gia hạn từ Launcher với xác thực ADMIN ngay cả khi hết hạn, giữ nguyên `Drain -> Registry -> Relaunch`.
- **Cơ chế đồng hồ fail-closed (`LC-48`):** `src/license/index.js` (`assessClock`), `src/main.js` phân biệt cài mới vs hồ sơ đã kích hoạt; mất/hỏng cả `clock.json` và `dongHoCuoi` trên hồ sơ đã kích hoạt -> `clock_anomaly` khóa nghiệp vụ, bảo toàn dữ liệu/tài khoản/giấy phép, `activatedAt` chỉ làm sàn phụ trợ.
- **Xác nhận `DATABASE_ID_MISMATCH` (`TC-35`):** `src/main.js` bổ sung hộp thoại xác nhận quản trị trước khi gắn lại hồ sơ khác `databaseId`; kiểm thử Electron thật (`tests/crit/tc-35-dbid-mismatch.test.js`).
- **Cảnh báo chưa lưu khi chuyển công ty (`TC-17`) & Cổng chặn CI (`TC-69`):** `renderer-src/modules/core-state.js`, `renderer-src/app.js` bổ sung hộp thoại `#unsavedSwitchDlg` (`Lưu` / `Bỏ thay đổi` / `Hủy`); `scripts/verify-ci-gate.js` và `.github/workflows/ci-gate-self-test.yml` kiểm chứng 4 ca chặn CI + 1 ca đối chứng xanh.
- **Cách ly bộ lọc theo công ty (TC-24):** `renderer-src/modules/view-phieu.js`, `renderer-src/app.js`, `src/main.js` gắn `hak.sf.presets` và `hak.rf.presets` theo `companyId.databaseId` (fail-closed khi chưa có scope; migrate khóa legacy chỉ cho hồ sơ `legacy`).
- **Bảo mật, Khóa dữ liệu & Độ tin cậy (Hậu kiểm PR #50):**
  - `src/account.js` (**RC-45**): tách bộ đếm khóa đăng nhập sai theo từng tài khoản (`byUser`), khi reset mật khẩu chỉ xóa lockout của tài khoản đích sau khi commit; fail-closed khi `dang_nhap_sai.json` hỏng.
  - `src/company-registry.js` (**TC-20**): `canonicalForCompare` giải `realpath` tổ tiên tồn tại sâu nhất để chống lọt chồng lấn đường dẫn trên Windows 8.3 (`RUNNER~1`); bảo vệ LKG, quarantine journal hỏng, rollback giao dịch.
  - `src/process-lock.js` (**TC-38**): `readLockStable` chờ ghi payload khóa hoàn tất, tránh race condition khi nhiều tiến trình cùng tạo `kho.lock`.
  - `src/db.js`, `src/preflight.js`, `src/paths.js`, `src/license/index.js`, `src/license/recovery-o04.js`: từ chối DB 0 byte, ghi `schema_version` ngay khi migrate v1→v2, `restoreChungThu` kiểm tra SHA-256 theo manifest, `chungThuPath` chặn thoát thư mục qua symlink, tuần tự hóa `submitResponse`/`submitSetup`, và siết chặt journal/clock O04 QA (`HAKR1/HAKRA1` production vẫn **OFF**).
- *Ghi chú phát hành:* Nâng phiên bản lên `3.8.1` theo phê duyệt chủ sở hữu; giữ nguyên Product ID, App ID, public key, HAK V4, 8 ngoại lệ `KHO-D09` và `HAKR1`/`HAKRA1` production **OFF**. Không ghi đè bản phát hành `3.8.0`.

## 3.8.0
- **Kiến trúc Đa Công Ty & Cô lập dữ liệu (V3.3):** Bổ sung `CompanyRegistry` (`companyId`, `databaseId` UUID, canonical MST 10/13 số không gộp chi nhánh, chống chồng lấn đường dẫn, `TOMBSTONE` giữ identity/dữ liệu, `LKG` + `journal`), khóa liên tiến trình (`kho.lock`), `preflightDatabase` chỉ đọc trước khi mở `Store`, và `TaskRegistry` quản lý drain/hủy an toàn khi chuyển công ty `A → B → C → A`.
- **Xác thực, Phân quyền & Bảo mật IPC:** Bổ sung phân quyền vai trò `ADMIN` / `ENTRY` / `VIEW`, bảo vệ quản trị viên cuối (`LAST_ADMIN_PROTECTED`), `stepUpVerify`, `InstallAdmin` độc lập không truy cập dữ liệu nghiệp vụ công ty, và kiểm tra chặt `chk` / `chkWrite` / `chkAdmin` cùng `LICENSE_EXPIRED_MID_SESSION` trên toàn bộ IPC.
- **Backup Manifest V2 & Giao dịch Restore:** Nâng cấp `manifest.json` V2 (`productId`, `companyId`, `mst`, `databaseId`, `schemaVersion`, `provenance`, SHA-256), chặn khôi phục sai MST/productId/databaseId, có `restore.journal.json` rollback và giữ nguyên `tai_khoan.json`, `license.json`, `clock.json`.
- **O04 Recovery QA (`HAKR1`/`HAKRA1`):** Hoàn thiện quy trình Recovery QA trong `src/license/recovery-o04.js` (pending 24h, response 15p, grant 5p, skew 60s, one-time consume); giữ nguyên **HAKR1 production OFF** theo quyết định KHO-D08 và giữ nguyên đường recovery V4 legacy.

## 3.7.1
- **Cảnh báo sớm khi giấy phép sắp hết hạn:** từ 7 ngày trước hạn, mỗi ngày một lần app báo "còn N ngày" kèm cách xử lý (nhờ HAK cấp lại mã + file rồi bấm Cập nhật giấy phép); Cài đặt → Đơn vị cũng hiện số ngày còn lại. Trước đây giấy phép hết hạn là bị chặn đột ngột.
- **Chống chỉnh đồng hồ:** hạn giấy phép tính theo mốc giờ lớn nhất app từng thấy, không chỉ giờ máy; lùi đồng hồ không kéo dài được giấy phép và app báo khi giờ máy bị lùi. Cấp lại giấy phép mới (HAK xác nhận) thì đặt lại mốc giờ.
- **Đăng nhập:** thời gian chờ khi nhập sai mật khẩu lưu ra đĩa, khởi động lại app không đặt lại. Tạo mã yêu cầu khôi phục mật khẩu mới cách nhau ít nhất 30 giây. Nhận biết "dữ liệu đã có nghiệp vụ" rộng hơn (tiêu hao, sổ mượn, mẫu nhập, lưu trữ lô…).
- CI Windows kiểm tra bộ cài ghi kiểu cài "update" khi nâng cấp im lặng.
- **Bộ cài:** cài im lặng để NÂNG CẤP không còn bị ghi nhầm là "cài mới" (nhận biết bản đã cài qua registry trước khi gỡ bản cũ; gỡ để nâng cấp giữ file mã lần cài / kiểu cài).
- **Dữ liệu công ty:** không còn khôi phục được file sao lưu (JSON/ZIP) của công ty có mã số thuế khác giấy phép — bị chặn kèm lý do; trước đây dữ liệu công ty khác lọt vào và bị gắn nhãn công ty của máy. Mã số thuế 13 số liền (0401447476001) được coi cùng 10 số-3 số (0401447476-001), hết cảnh báo sai.
- **Cài mới cho công ty khác:** tách dữ liệu cũ nay hoàn tác hoàn toàn nếu lỗi giữa chừng (tệp đang bị khóa, hết đĩa…) và giữ nguyên dữ liệu; chế độ "cài mới" của bộ cài chỉ có tác dụng cho lần cài đó (cập nhật giấy phép về sau không còn bị hỏi tách dữ liệu).

## 3.7.0
- **Thông tin công ty lấy từ giấy phép HAK:** giấy phép (file `.haksetup`, đã ký và mã hóa) mang tên công ty, địa chỉ, mã số thuế… App đọc lại mỗi lần mở. Các trường **trùng** giữa công cụ cấp phép và app (tên, địa chỉ, mã số thuế) lấy theo giấy phép và khóa chỉ đọc; muốn đổi phải sửa ở công cụ cấp phép, cấp lại mã phản hồi + file, rồi bấm **Cập nhật giấy phép** (Cài đặt → Đơn vị). Các trường còn lại (người lập, kế toán, giám đốc, nơi lập, tên viết tắt, mẫu độ khô) sửa tay, lưu tay.
- **Dữ liệu gắn với một mã số thuế:** giấy phép khác mã số thuế (khi kích hoạt, mở app, khôi phục dữ liệu của công ty khác, hoặc đặt lại mật khẩu quản trị) bị từ chối, nêu rõ hai công ty và hai mã số thuế, đề nghị xin HAK cấp lại. So sánh đúng từng ký tự, kể cả đuôi chi nhánh (`0401447476-001` khác `0401447476`).
- **Bộ cài có trang chọn Cài mới / Cập nhật** (ghi `hak-install-mode.txt`): cài mới → thông tin công ty trong app theo giấy phép; cập nhật → đối chiếu mã số thuế, dữ liệu cũ chưa gắn công ty thì hỏi xác nhận trước khi gắn. Cài im lặng tự chọn theo thư mục cài đã có bản cài trước hay chưa.
- **Giấy phép đã cấp trước 3.7.0 không có thông tin công ty → cần cấp lại** bằng `licensing/HAK-CapPhep.html` (bản công cụ có thông tin công ty cho mọi app; Kho dăm keo bắt buộc tên công ty và mã số thuế đúng định dạng). Dữ liệu kho giữ nguyên.
- Nhật ký `COMPANY_BOUND_BY_LICENSE` / `COMPANY_UPDATED_BY_LICENSE` khi gắn / cập nhật công ty.

## 3.6.0
- **Quên mật khẩu quản trị → khôi phục bằng cấp phép HAK:** màn đăng nhập có nút **Quên mật khẩu quản trị**. App tạo yêu cầu `HAK4.` mới (riêng với yêu cầu kích hoạt); HAK cấp mã `HAKA4` và file `.haksetup` trên HTML quản trị như hiện nay. App xác minh bằng bộ xác minh cấp phép hiện có (chữ ký HAK, yêu cầu còn chờ, đúng ứng dụng và máy, còn hạn); hợp lệ thì cho đặt mật khẩu mới trong 10 phút, dùng một lần. Tên đăng nhập và dữ liệu giữ nguyên. Mỗi lần khôi phục ghi nhật ký `AUTH_RESET_BY_LICENSE`. Đã thử với `HAK-CapPhep.html` thật của HAK.
- **Bảo mật đăng nhập:** nhập sai mật khẩu nhiều lần thì thời gian chờ tăng dần (tối đa 15 phút); tải lại cửa sổ hủy quyền khôi phục đang mở.
- **Khởi động:** mở app lần hai khi app đang chạy chỉ thoát, không mở lại dữ liệu hay màn kích hoạt chồng lên bản đang chạy; biến thử nghiệm `KHO_TEST_PDF` chỉ còn tác dụng ở bản chưa đóng gói.
- **Giao diện:** nút hộp thoại đang xử lý có vòng quay (tắt chuyển động khi hệ thống chọn giảm chuyển động).
- **Nhập phiếu cân:** chặn nhập đúp — một lượt đọc / xem trước tại một thời điểm, mỗi bản xem trước chỉ nhập một lần.

## 3.5.1
- **Nhập phiếu cân:** cảnh báo lượt cân nghi trùng (cùng biển số, lệch tối đa 20 kg, cách nhau tối đa 30 phút, kể cả qua đêm) trước bước xem trước; không tự xóa lượt nào.
- **Chênh lệch GHI_CL:** khi độ khô không hợp lệ, thao tác báo lỗi và không còn đổi khối lượng phiếu nhập như trước.

## 3.5.0
- **Hai chế độ sử dụng:** lần mở đầu tiên chọn **dùng một người** (thanh trên hiển thị `None`) hoặc **nhiều tài khoản** bằng tên đăng nhập và mật khẩu. Cài đặt cho phép bật đăng nhập và xác thực lại trước khi chuyển về một người. Tài khoản cục bộ được lưu tách khỏi bản sao lưu kho; danh sách người dùng cũ và kiểm tra quyền theo tên cũ được bỏ. Dữ liệu kho giữ nguyên khi nâng cấp.
- **Căn lề mọi bảng dữ liệu** (Tất cả phiếu, Sổ mượn, Tra cứu, danh mục, Radar, kiểm kê…): số canh phải, ngày canh giữa, chuỗi canh trái, theo nội dung từng cột (cả tiêu đề và dòng cộng). Xuất màn hình ra Excel/in dùng cùng quy tắc.
- Kiểm thử bộ cài Windows: luồng tài khoản chạy bằng Electron + mã nguồn (bản đóng gói luôn bắt buộc giấy phép HAK thật). Cấp phép HAK, giao diện và các sửa lỗi của 3.4.0 giữ nguyên.

## 3.4.0
- **Cấp phép HAK** (mã `com.hakgroup.khodamkeo`): mỗi lần mở app, sau khi dữ liệu đã mở (có bản sao lưu an toàn khi nâng cấp) và trước khi tạo màn hình chính, xác minh giấy phép HAK: chữ ký Ed25519, mã sản phẩm, định danh máy thực tế, hạn dùng và lần cài. Chưa hợp lệ thì mở màn kích hoạt (yêu cầu `HAK4.` → mã phản hồi `HAKA4.` → file `.haksetup`).
- Bộ cài Windows ghi mã lần cài mới ở mỗi lần cài, cài lại hoặc nâng cấp nên mỗi lần phải tạo yêu cầu mới. **Người dùng hiện tại cần xin giấy phép sau khi nâng cấp lên bản này**; dữ liệu kho giữ nguyên.
- Đóng gói khóa công khai HAK chính thức (`licensing/HAK-PublicKey.jwk`, SHA-256 `d30874bf…7b34a`); `npm run dist` tải và kiểm tra khóa trước khi đóng gói, lỗi thì dừng. Chi tiết: `licensing/README.md`.
- **Giao diện:** thêm ba theme kính **Kính Sương** (mặc định cho người dùng mới), **Kính Lục** và **Kính Đêm** (tự bật chế độ tối), có ảnh nền nhúng sẵn dùng ngoại tuyến và chọn được giữa ảnh rừng keo / thung lũng sương ở Cài đặt → Giao diện. Giữ nguyên các bảng màu cũ và lựa chọn đã lưu. Chữ đạt tương phản WCAG AA; menu bên thu thành thanh biểu tượng khi cửa sổ hẹp hoặc phóng to.
- **Đối chiếu nghiệm thu:** bỏ ba cột tự so với chính nó (luôn "Khớp"); đối chiếu thật với biên bản kiểm kê theo kho tại đúng ngày kiểm kê (sai số theo Cài đặt), cảnh báo tồn âm, ghi rõ đơn vị kg ở tiêu đề cột (trước đây cột "MT" hiển thị số kg), căn lề số phải / chuỗi trái / ngày giữa cho màn hình, bản in và Excel. Biên bản Excel và bản in của màn này có cột và kết luận khác trước.
- **Nhập phiếu cân:** nhận diện trạm theo từ khóa mạnh (tên trạm); địa chỉ trụ sở "Đà Nẵng" không còn lấn át tên trạm thật nên hết báo "trạm cân không khớp" nhầm với tệp Quế Sơn có tiêu đề công ty; tên tệp ưu tiên hơn dòng tiêu đề; nhắc tới nhiều trạm thì hỏi người dùng.
- **Giao diện:** ô chọn không còn bị cắt chân chữ (hộp thoại Tải phiếu cân lên app và các ô chọn khác); Radar đối soát báo rõ lý do khi chưa có phiếu cân thay vì để ô chọn tháng trống.
- Sửa lỗi file Excel mẫu tạo từ mẫu ghép cột bị trùng tiêu đề (báo "Trùng tiêu đề cột" khi nhập lại) và gợi ý ghép "Cân lần 1" không còn nhầm với "Ngày cân 1". Mẫu đã lưu từ trước cần bấm "Gợi ý ghép cột tự động" rồi lưu lại.

## 3.3.2
- Khắc phục triệt để lỗi ReferenceError donTepGopNam khiến ứng dụng bị dừng luồng render và trắng màn hình khi khởi chạy sau khi cài đặt.
- Bổ sung kiểm thử tự động kiểm tra tính toàn vẹn runtime lúc khởi tạo renderer.

## 3.3.1
- Chặn đề xuất vét bãi khi một kho trong lô còn tồn âm hoặc thiếu số liệu. Người dùng nhập số kiểm kê thực tế.
- Radar và Excel đối soát theo ngày ghi sổ, dùng phiếu liên kết và tính một lượt trung chuyển một lần.
- Kéo thả nhận diện trạm từ từng tệp và chặn nhập khi trạm đã chọn xung đột với tệp.
- Điều chỉnh số liệu gửi Web App khi trung chuyển giữa kho để giữ đúng định mức.

## 3.2.6
- Báo cáo cân hàng lọc đúng mã kho, dùng ngày cân lần 1 để lọc và gom nhóm trên màn hình lẫn Excel.
- Giữ nguyên phiếu cũ và nhật ký khi ghi lượt nhập phiếu cân thất bại.
- Giữ tệp nguồn đến khi SQLite xác nhận đã lưu đường dẫn mới. Có thể hoàn tất gộp năm sau khi mở lại.
- Hiển thị mã nguồn Web App trong Cài đặt, thêm kiểm tra lệch bì và thông tin liên kết trung chuyển.

## 3.2.4
- Khôi phục ZIP báo hoàn tất sau khi ghi SQLite và các tệp phụ. Nếu ghi lỗi, hoàn tác các tệp vừa thêm.
- Kiểm tra SHA-256 khi sao lưu chứng thư PDF, kể cả khi tệp thay đổi nhưng giữ nguyên kích thước.
- Đặt số dư đầu kỳ đúng cột Số dư BDMT trên sổ mượn/trả và tệp Excel.

## 3.2.3
- Chặn ghi hàng loạt khi không tạo được bản sao SQLite an toàn.
- Chặn mở hoặc phục hồi cơ sở dữ liệu có schema mới hơn mức ứng dụng hỗ trợ.
- Tìm phiếu cân không dấu và giới hạn IPC ở renderer chính.
- Dùng tag phiên bản để phát hành bộ cài, kiểm tra SHA-256 và chạy thêm kiểm thử OCR thuần.

## 3.2.1
- **Sao lưu / khôi phục (B-1, B-2, B-3 của báo cáo rà soát)**:
  - **Phản chiếu `LuuTru`**: mỗi lần sao lưu, tệp lưu trữ lô / năm được chép bổ sung sang `backups/LuuTru` (không bao giờ xóa bản cũ), ghi `backups/LuuTru.manifest.json` (SHA-256 từng tệp) và đọc lại để kiểm băm; lỗi ở bước này chỉ báo cảnh báo, không làm hỏng bản sao lưu chính. Khôi phục bản sao lưu tự đưa lại các tệp lưu trữ còn thiếu (không ghi đè tệp đang có, bỏ qua tệp sai băm và tệp đã gộp `da_gop` / đã khôi phục `da_khoi_phuc` để tránh phiếu trùng).
  - **Khôi phục từ file JSON an toàn hơn**: kiểm cấu trúc (`app`, `version`, `state.phieu` / `state.snapshots` là mảng, mã phiếu duy nhất…) với thông báo tiếng Việt; tạo bản an toàn `kho-truoc-khoi-phuc-json-…` trước khi thay (không tạo được thì dừng); hộp thoại xác nhận có bảng so sánh trước / sau (số phiếu, số lô, ngày phiếu cuối, số bản chốt).
  - **Gói sao lưu đầy đủ (.zip)**: một tệp gồm trạng thái + `ChungThu` + `LuuTru` + `manifest.json` (SHA-256, phiên bản app, thời điểm); tự kiểm đọc lại trước khi ghi. File JSON thường có tùy chọn "kèm tệp lưu trữ lô / năm".
  - **Kiểm tra bản sao lưu (không ghi đè)**: mở file .json / .zip hoặc bản tự động đã chọn ở bộ nhớ, hiện số phiếu / lô / ngày cuối / tính toàn vẹn mà không thay dữ liệu hiện tại.
  - Giao diện tab "Sao lưu & dữ liệu" đặt lại tên theo mục đích: *Sao lưu đầy đủ*, *Khôi phục*, *Trao đổi dữ liệu (JSON) với máy khác / Web App*, *Bản tự động*; menu Tệp thêm "Sao lưu đầy đủ (.zip)…". Mã các nút giữ nguyên.
- **Nhập liệu và bố cục (D-1, Q-1, L-1 của báo cáo rà soát)**:
  - **D-1 – Chống bấm đúp dùng chung ở `modal()`**: nút của hộp thoại có hàm xử lý trả `Promise` bị khóa (`disabled`, nhãn "Đang xử lý…") đến khi xong; trả `false` hoặc lỗi thì mở lại, hộp thoại giữ nguyên. Hàm đồng bộ giữ hành vi cũ (trả `false` giữ hộp thoại, trả khác thì đóng); nút cũng chặn vào lại khi đang chạy.
  - **Q-1 – "Trả lại" phiếu chờ duyệt** (DAO / CDTC / KQL) nay kiểm khóa sổ (`daKhoa`) và lô đã đóng (`loDong`) trước khi hỏi lý do, báo rõ lý do không trả được (KQL kiểm cả các phiếu kết quả của lô).
  - **L-1 – Tất cả phiếu**: ô văn bản dài (ghi chú, đối tác / kho đối ứng) bị cắt `…` nay có `title` chứa toàn văn.
  - **Chống trùng mã danh mục**: so trùng không phân biệt hoa/thường và bỏ khoảng trắng đầu/cuối (`L1` = `l1` = ` L1 `) cho lô, trạm cân (kể cả thêm nhanh ở màn nhập phiếu cân), đối tác (kể cả thêm từ chứng thư), kho (kể cả "tạo kho trao đổi"), hình thức; nhập danh mục qua JSON trao đổi cũng so theo cách này.
  - **Thêm phiếu tay (hộp thoại Thêm phiếu)**: cảnh báo nghi nhập hai lần (cùng loại, kho, ngày, hình thức, lô, khối lượng) như màn Lập phiếu; bấm lần nữa nếu là phiếu khác.
  - **Cân đối kho (CĐXB)**: chặn ghi nếu có phiếu đã nằm trong phiếu cân đối khác tại thời điểm bấm ghi.
  - Kiểm thử: thêm 7 ca vào `tests/nhap-lieu.test.js` (khóa nút modal, Q-1, tooltip, chuẩn hóa trùng mã).
- **Cài đặt chia 5 tab**: *Quy tắc & tính toán*, *Sao lưu & dữ liệu*, *Lưu trữ lô / năm*, *Gửi báo cáo & Web App*, *Đơn vị & người dùng* (nhớ tab cuối trong phiên; mọi ô và nút giữ nguyên mã).
- **Chống nhập trùng phiếu lập tay** ở màn Lập phiếu (cảnh báo một lần, bấm Lưu lần nữa mới ghi); menu "Đối chiếu nghiệm thu" có biểu tượng; `.gitignore` chặn tệp tạm kiểm thử ở thư mục gốc.
- Báo cáo rà soát và prompt nâng cấp: `BAO_CAO_RA_SOAT_V3.2.1.md`.

## 3.2.0
- **Đối chiếu phiếu nhập – xuất trung chuyển và xử lý chênh lệch (nhập trước – xuất sau)**:
  - **Trong bộ máy tính toán (`E.resolve`)**: phiếu nhập trung chuyển lấy độ khô theo phiếu xuất (`THEO_XUAT`) nay lấy được chính xác độ khô của phiếu xuất đối ứng kể cả khi **phiếu nhập có ngày ghi sổ trước phiếu xuất (`n.ngay < x.ngay`)**.
  - **Đối chiếu & Gợi ý ghép cặp tự động (`E.goiYGhepCap`)**: tự động tìm và gợi ý ghép cặp các phiếu xuất trung chuyển chưa có phiếu nhập (`THIEU_NHAP`) và phiếu nhập trung chuyển chưa có phiếu xuất (`THIEU_XUAT`) nhập rời trước/sau trong phạm vi 31 ngày.
  - **Xử lý khoảng chênh lệch trung chuyển (`E.xuLyChenhLechCap` & giao diện Đối chiếu liên kho / Cân đối kho → Trung chuyển)**:
    - Hiển thị đầy đủ **Lệch ngày (Nhập trước / Xuất sau)**, **Lệch MT (tươi)**, **Chênh lệch BDMT (khô)** và trạng thái phiếu CL.
    - Hỗ trợ 5 phương án xử lý trực tiếp trên từng cặp và hàng loạt: (1) Ghi nhận / cập nhật phiếu chênh lệch chuyển kho (`CL`), (2) Chuẩn hóa phiếu nhập theo phiếu xuất, (3) Chuẩn hóa phiếu xuất theo phiếu nhập, (4) Đồng bộ Ngày ghi sổ & Đợt để xử lý lệch kỳ khi nhập trước – xuất sau, (5) Chuyển sang lập phiếu Điều chỉnh âm kho (`DCAM`) giữa hai kho.
    - Hỗ trợ tạo nhanh phiếu đối ứng còn thiếu ở cả hai chiều: **+ Tạo phiếu nhập** (từ phiếu xuất) và **+ Tạo phiếu xuất** (từ phiếu nhập khi nhập phiếu nhập trước).
- **Tối ưu hiệu năng FIFO (`E.resolve`)**: dùng con trỏ đầu hàng đợi `L.head` và bộ nhớ đệm tổng gộp gia tăng `aggOf`, giảm thời gian xử lý 100.000 phiếu xuống ~210 ms (< 500 ms).
- **Chuẩn hóa phân tích số (`E.toNum(v, isKg)`)**: nhận diện số nguyên kg có dấu chấm/phẩy phân cách hàng nghìn (`25,450` / `25.450` → `25450`) khi đọc phiếu cân xe.
- **Tách mô-đun đồng bộ (`renderer-src/sync.js`)**: đóng gói `syncChenhLech`, `syncCanDoiXB`, `syncDieuChinh`, `tonMTNgay`, `kiemXuatVuot` theo chuẩn Universal Module kèm bộ kiểm thử độc lập `tests/sync.test.js`.
- **Kiểm soát trạm cân khi nhập phiếu cân**: bắt buộc chọn trạm cân trước khi bấm "Nhập vào kho" và chuẩn hóa `trim()` mã số phiếu cân.
- **Đồng bộ và gửi báo cáo tồn ngày lên Web App**:
  - Gửi kèm tham số `candoiBDMTThucTe` (khối lượng BDMT thực tế xuất bán) sang Web App, giúp Web App nhận trực tiếp số BDMT không phải tính lại qua độ ẩm làm tròn, đảm bảo khớp 100% từng kg khô.
  - Đảm bảo `gbcLink` gửi đầy đủ: `candoiBDMTThucTe`, `candoiDoAm`, `candoiMTThucTe`, `loVetBaiApp`, `tonDauNgayApp`, `soPhieuApp`, `phienBanApp`.
  - Mặc định bật `webChinhXac` (Web App đã nâng cấp tiếp nhận BDMT thực tế và độ ẩm chính xác cao), triệt tiêu cảnh báo vênh giả khi gửi báo cáo; hỗ trợ tùy chọn trong Cài đặt gửi báo cáo nếu Web App chưa nâng cấp.

## 3.1.79
- Thêm đối chiếu nghiệm thu theo kho, lô, ngày và xuất Excel cùng danh sách chứng từ.
- Thêm biên bản kiểm thử tự động gắn phiên bản và commit.
- Sao lưu SQLite trước khi mở dữ liệu bằng phiên bản ứng dụng mới.

## 3.1.78
- Bảng kê tồn phân biệt phiếu nhập còn tồn theo lô và tồn sổ theo lô, gồm điều chỉnh BDMT và xuất vượt.
- Đánh giá lại kho kiểm tra lô của chứng từ cũ và lô ghi mới trước khi thay đổi.
- Lưu trữ lô kiểm tra kết quả lưu SQLite trước khi tách và trước khi báo thành công. Bản trình duyệt giữ trạng thái chờ lưu khi ghi thất bại.
- Thêm kiểm thử nghiệm thu nguồn báo cáo, đơn vị kg, khóa lô và trình tự lưu trữ.

## 3.1.77
- **Báo cáo cân đối kho định kỳ (DGL)** tách rõ ba lớp số liệu, đơn vị kg, cùng một nguồn cho xem trước / Excel / PDF và màn Cân đối kho định kỳ:
  - *Tại lần đánh giá*: tồn sau phiếu DGL đúng như số đã ghi (lưu cùng phiếu, không đổi khi có chứng từ lùi ngày).
  - *Sổ hiện tại*: tồn theo Sổ kho đến ngày đánh giá, kèm mức đổi so với lúc ghi.
  - *Tính lại theo độ khô giám định*: ghi rõ **chưa ghi sổ**.
  - Có chứng từ lùi ngày sau khi ghi DGL: hiện tác động (kg tươi / kg khô), liệt kê chứng từ và báo **cần đánh giá lại**; phiếu DGL cũ chưa có số lúc ghi được dựng lại theo thời điểm ghi.
  - Bảng kê tồn theo phiếu nhập còn tồn: dòng lệch Sổ kho − bảng kê nêu rõ kho có phiếu DGL (số quy MT theo độ khô giám định chưa ghi sổ).
- **Chốt kho / Đóng lô**: nhận diện chênh đã điều chỉnh bằng DCAM theo **liên kết chứng từ** (ô "Chứng từ / biên bản nguồn chênh" trùng chứng từ tham chiếu của DCAM) → chặn và nêu mã DCAM. Số kg bằng nhau chỉ còn là **gợi ý kiểm tra**, không chặn (chênh kiểm kê của chứng từ khác xử lý theo chứng từ kiểm kê). Bỏ cách vượt chặn bằng cụm "khác DCAM" trong giải trình; thay bằng ô xác nhận "chênh khác khoản DCAM" kèm lý do bắt buộc, ghi nhật ký `CHENH_KHAC_DCAM`.

## 3.1.76
- Vá an toàn hiển thị: thông báo lỗi trong các hộp thoại Lô, Trạm cân, Đối tác, Kho, Hình thức, Tỷ lệ tiêu hao, Lập phiếu, Sửa phiếu và Chốt kho nay **escape** mã / số người dùng gõ trước khi đưa vào trang (trước đây mã chứa ký tự HTML có thể làm vỡ khung thông báo hoặc chạy mã). Thêm test bảo vệ.

## 3.1.75
- Ba báo cáo **cân đối và tồn** chuyển sang **kg** và có **cột lô**:
  - *Cân đối kho theo kho xuất bán* nay cân đối **riêng từng lô** (Lô – Kho): nhập kho, xuất bán, xuất khác, đã cân đối, còn lệch, quy đổi MT; có dòng cộng các lô và liệt kê phiếu CDXB kèm lô. Có thể lọc theo lô.
  - *Cân đối kho định kỳ*: thêm cột lô ghi phiếu đánh giá, đơn vị kg.
  - *Tồn kho theo phiếu nhập còn tồn*: đơn vị kg, cột "Lô", thêm dòng "Trong đó lô" cho từng kho.

## 3.1.74
- **Báo cáo theo lô, đơn vị kg** (cùng mẫu in / PDF / Excel của mục Gửi báo cáo):
  - *Báo cáo đóng lô – kết quả lô*: từng lô và kho, gồm nhập, xuất, tồn sổ, thực tế, độ khô, kết quả lô (kg) và % so với nhập; cộng theo lô và cộng tất cả lô.
  - *Báo cáo hao hụt theo lô*: từng tháng của mỗi lô và kho (tồn đầu, nhập, xuất, tồn cuối, tồn bình quân, định mức, hao hụt thực, chênh), kèm kết quả sau kiểm kê.
  - *Thực hiện đơn hàng xuất bán theo lô*: từng phiếu xuất bán gom theo lô, có MT, độ khô ghi sổ / chứng thư, BDMT ghi sổ / chứng thư / theo kho, chênh kho, tình trạng chứng thư; cộng theo lô.
  - Các màn Hao hụt, Báo cáo xuất bán, Kiểm kê và đóng lô có nút **Xuất Excel (kg)** dùng đúng bộ lọc đang chọn.

## 3.1.73
- Sửa độ vênh khi **gửi báo cáo tồn ngày lên Web App**:
  - **Tồn kho đầu ngày** gửi sang nay gồm cả MT Kho Tiên Sa / Dung Quất còn hàng (đúng cơ sở "Đầu kỳ dự kiến" của Web App); trước đó chỉ cộng kho nhà máy nên lệch đúng bằng MT kho xuất hàng còn tồn trong các ngày chưa bán hết (thử với 600 MT: lệch 600 MT mỗi ngày).
  - **Độ ẩm cân đối và MT thực tế** gửi sang đủ độ chính xác (6 chữ số); trước đó làm tròn 2 số nên Web App tính lại BDMT thực tế lệch (3.000 MT độ khô 0,46543: −90 kg khô).
- Mới: cảnh báo **"Độ vênh khi gửi"** trên màn Gửi báo cáo tồn ngày khi Web App (chưa cập nhật bản vá) làm tròn độ ẩm làm BDMT thực tế lệch từ 5 kg khô; tick "Web App đã vá làm tròn" ở Cài đặt gửi báo cáo khi Web App đã cập nhật để tắt cảnh báo.
- Mới: `docs/WEBAPP_DONG_BO.md` – nguyên tắc đồng bộ phần mềm kho ↔ Web App và cách cập nhật Web App; bản vá Web App nằm ở repo `TH_NHAPKHO_HAK`, nhánh `go-thu-nghiem-dong-bo-app` (kèm gỡ hệ thống Nghiệp vụ kho thử nghiệm không còn dùng).

## 3.1.72
- Nội bộ: **tách phần lõi giao diện thành 42 mô-đun** trong `renderer-src/modules/` (STATE & lưu trữ, danh mục, tiện ích, chốt kho, kiểm tra tồn kho, điều hướng, từng màn hình, nhập / xuất…); `app.js` chỉ còn khung (khoảng 290 dòng: khai báo chung, thứ tự các mô-đun, khởi động). Mỗi khối được ghép **đúng vị trí cũ** nên thứ tự nạp không đổi.
- Kiểm chứng không đổi hành vi: bản build giống hệt bản 3.1.71 từng dòng (chỉ khác 9 dòng trống ở ranh giới mô-đun); mỗi mô-đun đều phân tích cú pháp được độc lập; `npm test` giữ nguyên 166 test; 29 màn và các luồng DCAM / lưu trữ / đóng lô / chốt kho / lỗi ghi tệp đã chạy lại trên Electron thật.
- Test đọc mã giao diện qua `assembleApp()` (build ghép mô-đun) thay vì đọc `app.js` rời; hàm này nằm ở `scripts/build-renderer.js`.

## 3.1.71
- Sửa bố cục: tiêu đề khối (panel) không còn bị bóp thành cột chữ hẹp khi có phần mô tả dài (thấy rõ ở màn Gửi báo cáo tồn ngày) – tiêu đề lấy đủ độ rộng, mô tả xuống dòng.
- Nội bộ: tách thêm 7 khối giao diện ra `renderer-src/modules/` (So sánh nhiều năm, Báo cáo xuất bán, Báo cáo in ấn, Gửi báo cáo tồn ngày, Danh mục, Kiểm kê & đóng lô, Phiếu cân + Nhập phiếu cân); `app.js` còn khoảng 4.100 dòng. Khối được ghép đúng vị trí cũ nên bản build **giống hệt** bản trước (đã so sánh từng dòng, chỉ khác dòng CSS tiêu đề ở trên); test đảm bảo mọi mô-đun cũng được quét danh sách phiếu hệ thống.
- Đã duyệt trực quan 29 màn trên Electron thật.

## 3.1.70
- Sửa bố cục màn **Điều chỉnh âm kho**: tiêu đề không còn bị bóp thành 4 dòng, bảng chứng từ gọn lại (không cuộn ngang), số kg hiện 3 chữ số thập phân (đến gam), có biểu tượng ở menu.
- Nội bộ: tách khối **Lưu trữ theo lô / năm** (234 dòng) ra `renderer-src/modules/luu-tru.js` (build ghép vào `app.js`; `app.js` còn khoảng 5.700 dòng). Hành vi không đổi: lưu trữ, khôi phục và gộp năm đã chạy lại trên Electron.
- Kiểm tra đã làm: số liệu nhất quán giữa engine, Tồn kho theo lô, Nhập–xuất theo kho và Kiểm tra tồn kho; chốt kho chặn ghi lại chênh đã xử lý bằng DCAM (đã thử trên Electron).

## 3.1.69
- Mới: **thứ tự menu theo quy trình** – Nhập liệu → Cân đối & điều chỉnh (Tỷ lệ tiêu hao, Cân đối kho định kỳ, Điều chỉnh âm kho) → Kiểm soát & đóng lô (có Kiểm kê & đóng lô) → Báo cáo → Hệ thống. Các màn không đổi, chỉ đổi nhóm và thứ tự.
- Sửa: hình thức **DCAM** không còn hiện trong danh sách chọn hình thức khi nhập tay hoặc nhập phiếu cân; không nhân bản, đổi kho hàng loạt hay xóa lẻ một vế điều chỉnh âm kho.
- Sửa: phiếu điều chỉnh âm kho hiện đúng là **"Điều chỉnh âm kho (nội bộ)"** ở Tất cả phiếu và các bảng kê, không còn lẫn "Nhập khác / Xuất khác".
- Mới: **một nguồn chung cho loại phiếu hệ thống** (`E.HE_THONG_NGUON`, `E.laHeThong`); các danh sách chép tay còn lại đã gồm DCAM và có test chặn việc thêm loại phiếu hệ thống mà thiếu DCAM.
- Mới: **chặn ghi lại ở Chốt kho / Kết quả lô** cùng một chênh đã xử lý bằng DCAM (chênh trùng đúng khoản DCAM ròng của kho trong lô); chênh khác thì ghi "khác DCAM" trong giải trình.
- Mới: hướng dẫn điều chỉnh âm kho (Hướng dẫn, USER_GUIDE, bước trong Quy trình – Cuối tháng).
- Nội bộ: tách giao diện DCAM thành mô-đun `renderer-src/modules/dcam-ui.js` (build ghép vào `app.js`); thêm biến môi trường kiểm thử `KHO_FAULT_FLUSH` giả lập lỗi ghi tệp một lần (không đặt thì không có tác dụng); xóa `test.html` lạc trong repo ở 3.1.67.

## 3.1.68
- Vá DCAM: số dư kiểm theo **kho + lô + ngày** của từng vế (không lấy số dương của lô này giảm ở lô khác); bảng xem trước hiện dòng từng lô và dòng tổng toàn kho; khi sửa, số dư tính trên dữ liệu đã loại cả hai vế cũ; chặn nêu rõ kho, lô, ngày, kg khô hiện có và kg yêu cầu.
- Vá nhập / thay phiếu cân: kiểm tồn âm theo mọi kho và ngày bị tác động ở cả trạng thái cũ và mới (nhập giảm, xóa, chuyển kho, dời ngày, thay phiếu trung chuyển) kể cả khi phiếu xuất giữ nguyên; Chặn thì giữ nguyên toàn bộ dữ liệu và nhật ký.
- Vá lưu trữ lô: chứng từ điều chỉnh âm kho có hai vế ở hai lô khác nhau bị chặn trước khi tạo tệp / đổi dữ liệu (nêu mã chứng từ, kho, lô của cả hai vế); thiếu vế hoặc lệch trạng thái thì báo cần đối soát; sau lưu trữ / khôi phục kiểm lại toàn vẹn chứng từ.

## 3.1.67
- Mới: **Lập phiếu điều chỉnh âm kho** (Kiểm soát → Điều chỉnh âm kho; nút cũng có ở Dòng nghi vấn "Kho âm BDMT", Kiểm tra tồn kho, Gửi báo cáo tồn ngày). Chuyển BDMT giữa hai kho khi cùng một chênh quy đổi (mưa làm MT tăng, độ khô giảm): kho nhận +, kho giảm −, **MT hai kho và tổng BDMT không đổi**. Bảng xem trước tồn trước / điều chỉnh / sau; điều chỉnh một phần (VD chỉ 3.000 kg trong 5.000 kg); lưu nháp không ảnh hưởng tồn.
- Ghi sổ luôn gồm đúng 2 vế (cùng mã chứng từ, cùng ngày, cùng độ lớn, ngược dấu, MT = 0), ghi / sửa / hủy cả hai vế cùng lúc, chỉ báo thành công sau khi lưu bền; lỗi lưu thì trả lại như cũ. Bấm Lưu hai lần không tạo cặp thứ hai. Chặn: cùng kho, kg không hợp lệ, thiếu lý do / chứng từ, vượt chênh đã xác nhận, kho giảm thành âm, khóa sổ, lô đã đóng, chứng từ đã được điều chỉnh; số dư đổi sau khi xem trước thì phải xác nhận lại. Nhật ký ghi người lập, chứng từ, lý do, số trước / sau. Kiểm tra tồn kho phân loại riêng "Điều chỉnh âm kho" (nội bộ, cộng = 0), không tính vào nhập / xuất thực tế.
- Sửa: lỗi ghi file sau khi đã COMMIT trong bộ nhớ – nay nạp lại bộ nhớ từ file bền và báo lỗi, thử lại không nhân đôi nhật ký.
- Sửa: hai lần nhập phiếu cân trong cùng một giây không còn bị gộp thành một "lần nhập" (mã lần nhập riêng).
- Sửa: kiểm tra xuất vượt tồn tính theo kg (dung sai 0,5 kg thay vì 5 kg), hiện số ba chữ số thập phân; phiếu Nháp chuyển sang Ghi sổ vẫn được kiểm vượt tồn.
- Sửa: nhập phiếu cân – số phiếu bị dùng lại cho xe / giờ cân khác không còn bị bỏ qua như "trùng"; chỉ cùng số + cùng KL + cùng biển số + cùng giờ mới là cùng một lượt cân.
- Sửa: **Bảng kê tồn theo phiếu nhập** hiện cả BDMT xuất vượt tồn chờ bù, BDMT dư và dòng tồn theo sổ kho để đối chiếu; **Bảng tổng hợp phiếu cân** tách theo kho nhận và tính bằng kg (không làm tròn tấn).
- Sửa: xóa phiếu cân thuộc kỳ đã khóa sổ bị chặn kể cả khi chưa ghi sang phiếu kho; sửa phiếu cặp mà phiếu đối ứng đã khóa / lô đã đóng bị chặn thay vì lệch ngầm; khôi phục phiếu kho từ phiếu cân phải còn đủ phiếu cân nguồn (nối lại liên kết) và không ở kỳ khóa / lô đóng.
- Sửa: đóng lô chặn khi còn phiếu của lô có ngày sau ngày kiểm kê hoặc còn phiếu điều chỉnh âm kho nháp, nêu rõ kho / chứng từ.
- Vá điều chỉnh âm kho: không hủy / đảo riêng một vế (gỡ khỏi menu chuột phải và chặn trong hàm xử lý); mọi ghi / sửa / hủy đi qua luồng dùng chung trong engine, kiểm cặp vế theo mã chứng từ (thiếu vế / khác trạng thái thì dừng và báo cần đối soát), kiểm khóa sổ / lô đóng của cả vế cũ lẫn vế mới (không sửa lô đóng sang lô mở); phiếu đã ghi sổ không bị Lưu nháp đưa về Nháp; nháp lưu được khi chưa có kho / lô đối ứng và không ảnh hưởng tồn; mã chứng từ cấp một lần khi mở form nên Lưu nhiều lần / thử lại chỉ ra một chứng từ; số dư đổi sau xem trước thì phải tick xác nhận lại.
- Vá nhập phiếu cân: mô phỏng cả lượt nhập (phiếu mới, phiếu kho cộng thêm, phiếu cũ bị thay, vế trung chuyển) và kiểm xuất vượt tồn cộng dồn theo kho / ngày tới kg; cấu hình Chặn thì không ghi gì và nêu kho, ngày, kg vượt; Cảnh báo thì hỏi, Huỷ không ghi.
- Vá Bảng kê tồn theo phiếu nhập: cùng công thức với bộ đối soát tồn theo lô (xuất vượt chưa bù cả MT và BDMT, BDMT dư, BDMT tạm), có dòng Tồn theo Sổ kho và dòng lệch, hiện kg tươi / kg khô (VD xuất 13.000 kg độ khô 50% khi kho 0: −13.000 kg tươi / −6.500 kg khô ở cả sổ và bảng kê).
- Vá đóng lô: tồn sổ tính đến đúng ngày kiểm kê, tự tính lại khi đổi ngày và khi bấm Đóng lô (cùng số cho bảng xem trước và phiếu kết quả lô); phiếu của lô sau ngày kiểm kê được liệt kê (mã phiếu, ngày, kho) và chặn đóng; kết quả lô ghi chú phần đã điều chỉnh bằng DCAM để không ghi hai lần.
- Đồng bộ bộ lọc thông minh theo repo gốc (chống ghi đè kho bộ lọc đã lưu bị lỗi).

## 3.1.66
- Mới: màn **Phiếu cân** – bộ lọc **Lần nhập** (thời điểm nhập file): mỗi lần bấm Nhập phiếu cân là một mục, ghi giờ nhập, trạm, số phiếu và số tấn, mới nhất trước. Chọn một lần nhập rồi **chọn tất cả** để xóa hoặc thêm hậu tố cho đúng các phiếu của lần đó; lọc này lưu được trong "Bộ lọc đã lưu". Hộp "Xóa theo lần nhập" cũng xếp theo thời gian đúng.
- Sửa: màn **Phiếu cân** – ô chọn đầu bảng ("chọn tất cả phiếu đang lọc") chỉ chọn phần đang hiện (tối đa 500 dòng) nên xóa hoặc thêm hậu tố theo bộ lọc bỏ sót phiếu. Nay chọn **toàn bộ phiếu đang lọc** (VD lọc trạm + kiểu cân ra 1.200 phiếu thì chọn đủ 1.200; tiêu đề ô ghi rõ số phiếu).
- Sửa: đổi bộ lọc không còn để lại phiếu đã chọn mà đang bị ẩn – phần chọn luôn chỉ gồm phiếu nằm trong bộ lọc hiện tại, nút Xóa / Thêm hậu tố đếm đúng số phiếu thấy được, tránh xóa nhầm phiếu không nhìn thấy.

## 3.1.65
- Mới: **Thêm hậu tố cho nhiều phiếu cân cùng lúc** – ở màn Phiếu cân tích chọn các phiếu rồi bấm **Thêm hậu tố cho X phiếu đã chọn**: nhập hậu tố (mặc định -B), xem trước số cũ → số mới (cập nhật ngay khi gõ), bấm Đổi số. Trùng số phiếu khác của cùng trạm thì tự thêm 2, 3… (12345-B2); hai phiếu cùng số trong một lần chọn ra hai số khác nhau. Giữ số gốc, một dòng Nhật ký cho cả lần đổi, hoàn tác (Ctrl+Z) được một lần; kỳ khóa sổ / lô đã đóng phải ghi lý do; chặn khi xem tệp lưu trữ. MT / BDMT không đổi.

## 3.1.64
Rà kỹ tính năng đổi số phiếu cân (3.1.62 – 3.1.63), sửa các lỗi tìm được:
- Sửa: **nhập lại file cân cũ sau khi đã đổi số** làm nhập đôi lượt cân đã đổi số (app chỉ nhận ra theo số phiếu hiện tại). Nay nhận ra theo số gốc + biển số + KL và tự bỏ qua, không hỏi lại; xe khác cùng số vẫn là phiếu mới.
- Sửa: **nhập dữ liệu trao đổi** từ máy khác có thể thêm lại lượt cân đã đổi số ở máy này (cùng mã, khác số) → hai dòng trùng mã. Nay bỏ theo mã hoặc theo số gốc + xe + KL.
- Sửa: hộp thoại "Đổi số phiếu" khi nhập: dòng **giống hệt** lượt đã nhập (cùng số, biển số, KL) không bị đổi số để nhập đôi, chỉ xe khác mới được đổi.
- Sửa: đổi số phiếu của bản gốc thì các phiếu từng bị đánh dấu "trùng số" với nó hết cờ nếu không còn trùng ai.
- Sửa: đổi số phiếu bị chặn khi đang xem tệp lưu trữ (chế độ chỉ xem).
- Mới: Excel xuất dữ liệu có thêm cột **Số phiếu gốc**.
- Đã kiểm tra thêm: lưu – đọc cơ sở dữ liệu giữ số gốc và cờ trùng; hoàn tác (Ctrl+Z) trả lại số cũ; kỳ khóa sổ bắt buộc ghi lý do và lý do vào Nhật ký.

## 3.1.63
- Mới: **Đổi số phiếu của phiếu cân đã nhập** – ở màn Phiếu cân, bấm **Đổi số** cạnh số phiếu: gợi ý sẵn hậu tố -B (trùng thì -B2, -B3…), sửa tùy ý. Không cho trùng số phiếu khác của cùng trạm; số gốc giữ lại (hiện "gốc …" trong danh sách, tìm theo số gốc được) và ghi trong Nhật ký; phiếu từng bị đánh dấu "trùng số" hết cảnh báo sau khi đổi. Chỉ đổi mã tra cứu, MT / BDMT các phiếu kho không đổi. Kỳ đã khóa sổ hoặc lô đã đóng: phải ghi lý do.

## 3.1.62
- Mới: **Nhập phiếu cân trùng số** – ngoài Thay phiếu cũ / Nhập thêm, có lựa chọn **Đổi số phiếu**: thêm hậu tố phía sau số phiếu mới (VD 12345 → 12345-B; trùng nữa thì -B2, -B3…). Phiếu mới nhập như phiếu cân bình thường (không đánh dấu trùng), số gốc lưu ở `soPhieuGoc` và ghi trong Nhật ký.

## 3.1.61
- Mới: **Gửi báo cáo tồn ngày** cảnh báo khi kho Tiên Sa / Dung Quất đã hết MT nhưng còn BDMT dư (bán theo độ khô chứng thư khác độ khô lô) – Web App sẽ báo tồn BDMT đó từ ngày sau; cảnh báo kèm gợi ý tất toán ở Cân đối kho định kỳ. Không chặn nút gửi.

## 3.1.60
- Sửa: **mở khóa sổ** không cho lùi ngày khóa về trước ngày đóng của lô đã lưu trữ (phiếu của lô đã tách ra tệp, tổng theo tháng đã chốt) – phải Khôi phục lô trước.
- Nhanh hơn: màn **Kiểm tra tồn kho** – bảng "Theo từng tháng" không còn tính lại toàn bộ độ khô cho mỗi tháng (đo với 8.000 phiếu / 24 tháng: 3,4 giây → 0,9 giây, kết quả bảng không đổi).
- Giao diện: màn Phiếu theo nghiệp vụ dùng biểu tượng nét thay emoji; nhãn nhóm menu, tiêu đề cột bảng và nhãn ô số liệu viết thường (không còn IN HOA giãn chữ, dễ đọc dấu tiếng Việt hơn); logo phẳng; bảng Chỉ số chính không in đậm đồng loạt; biểu đồ So sánh nhiều năm dùng màu chủ đạo của giao diện.
- Bảo mật: nâng thư viện đọc / ghi Excel **xlsx 0.18.5 → 0.20.3** (bản vá các lỗ hổng mức cao đã công bố; tải từ cdn.sheetjs.com vì nhà phát triển không còn phát hành trên npm). Đọc file kho và file phiếu cân cho kết quả giống bản cũ.

## 3.1.59
- Mới: **khóa sổ cố định độ khô** – khi khóa sổ, phiếu tự tính độ khô trong kỳ (xuất FIFO / bình quân, nhập lấy theo độ khô xuất, nhập sản xuất lấy bình quân tháng) được ghi cứng theo số đang tính, nên phiếu lùi ngày hay hàng về bù sau này không làm đổi số liệu kỳ đã khóa. Mở khóa thì các phiếu sau ngày khóa mới trở lại tự tính. Dữ liệu đã khóa sổ từ bản cũ được cố định một lần khi mở bản này (có ghi nhật ký).
- Mới: lập phiếu xuất **lùi ngày** – ngoài kiểm tra tồn tại ngày phiếu, cảnh báo (hoặc chặn, theo Cài đặt → Xuất vượt tồn) khi phiếu làm tồn MT các ngày sau bị âm.
- Sửa: nhập phiếu cân hai lần trong cùng một mili giây có thể sinh trùng mã lượt cân.
- Rà soát thêm bằng kịch bản ngẫu nhiên: lưu – đọc cơ sở dữ liệu (giữ đủ mọi trường, kể cả ký tự đặc biệt) và nhập phiếu cân chồng lấn nhiều lần (không trùng xe, không lệch MT) – không phát hiện lỗi khác.

## 3.1.58
- Sửa: **Kiểm tra tồn kho** báo lệch giả và liệt kê "phiếu gây lệch" không có thật sau khi hủy phiếu bằng phiếu đảo (cặp trung chuyển / trao đổi, phiếu trả mượn có độ khô thực tế). Nay phiếu đã đảo và phiếu đảo chỉ được kiểm tra là triệt tiêu nhau; nếu không triệt tiêu hết thì báo ở nhóm "Phiếu đảo".
- Sửa: **Đối chiếu liên kho & đối tác** và cảnh báo "cặp nội bộ mồ côi" không còn báo thiếu chênh lệch / thiếu đối ứng cho cặp đã hủy bằng phiếu đảo.
- Sửa: tổng theo tháng lưu khi lưu trữ lô tính đúng phần "ra ngoài" của phiếu đã đảo.

## 3.1.57
- Sửa: hủy cặp trung chuyển / trao đổi (hoặc phiếu trả mượn) bằng **phiếu đảo** mà phiếu chênh lệch tự động vẫn còn → kho xuất bị thừa BDMT. Nay phiếu chênh lệch được hủy theo (trừ kỳ đã khóa / lô đã đóng).
- Sửa: phiếu xuất đã hủy bằng phiếu đảo vẫn bị tính **hao hụt vận chuyển**. Nay phiếu đã đảo và phiếu đảo không tính định mức; phiếu HH tương ứng tự hủy.
- Sửa: form phiếu chặn BDMT nhập tay âm.
- Rà mã nguồn bằng công cụ phân tích tĩnh: không có biến chưa khai báo; dọn một khóa trùng.

## 3.1.56
Rà soát logic nhập – xuất kho (bộ tính độ khô FIFO / bình quân) bằng 1.500 kịch bản ngẫu nhiên, sửa các lỗi tìm được:
- Sửa: xuất theo **bình quân cả tháng** bị kéo độ khô xuống khi trong tháng (hoặc tồn đầu tháng) có phiếu nhập chưa có độ khô – trước đây cộng MT của lô chờ độ khô mà không cộng BDMT (VD ra 0,25 thay vì 0,50).
- Sửa: xuất bình quân (tức thời / tháng) khi kho còn lô chưa có độ khô – độ khô bình quân chỉ tính trên các lô đã có độ khô; lô chưa có độ khô không bị ghi thành BDMT = 0.
- Sửa: xuất bình quân khi kho chỉ có lô chưa có độ khô – MT không được rút khỏi lô, làm Tồn kho theo lô lệch sổ.
- Sửa: xuất bình quân tháng xuất hết kho – phần chênh BDMT bị mất, làm sổ lệch lô.
- Sửa: BDMT dư bị thất thoát khi rải vào kho còn lô chưa có độ khô.
- Sửa: xuất vượt tồn rồi hàng bù chưa có độ khô, và FIFO không xác định được độ khô mà còn vượt tồn – sổ lệch lô.
- Sửa: phiếu nhập "lấy theo độ khô xuất" dùng ngay độ khô thực tế của phiếu xuất, kể cả khi kho xuất chưa tính được độ khô.
- Mới: cảnh báo **Xuất vượt tồn** cho phiếu xuất nhập tay độ khô (xuất bán theo chứng thư) và **Kho âm MT kéo dài**; phiếu vừa có lô tạm vừa vượt tồn báo cả hai.
- Sửa: **phiếu đảo** của phiếu xuất tự tính độ khô (FIFO / bình quân) không còn triệt tiêu phiếu gốc khi phiếu gốc được tính lại sau ngày lập phiếu đảo (hàng về bù, bình quân tháng đổi) – làm tồn BDMT sai. Nay phiếu đảo luôn lấy đúng số phiếu gốc; phiếu đã đảo không bị định giá lại; phần xuất vượt còn treo của phiếu gốc được xóa khi đảo.
- Sửa: **đánh giá lại (DGL)** – kho đang có xuất vượt chờ bù, kho nhận chênh lệch bị giảm quá số còn tồn hoặc đang hết hàng, lô có BDMT âm: trước đây mất MT làm sổ lệch lô.
- Sửa: danh sách xuất vượt chờ bù không đồng bộ sau phiếu cân bằng / kiểm kê → lần hàng về bù sau định giá lại nhầm phiếu.
- Mới: màn Cân đối kho định kỳ chặn đánh giá lại khi kho còn phiếu nhập chưa có độ khô (MT đánh giá sẽ thiếu).
- Thêm kiểm thử bất biến "sổ khớp lô" và "phiếu đảo triệt tiêu phiếu gốc" (tests/khoinvariant.test.js).

## 3.1.55
- Mới: So sánh nhiều năm – cột **Bình quân các năm** (gia quyền) và bảng **Hao hụt so với mức bình quân các năm**: tự tính tỷ lệ hao hụt bãi / vận chuyển bình quân, ước tính hao hụt từng năm theo tỷ lệ đó và chênh so với thực tế. Chỉ để tham khảo: không tạo phiếu, không ghi vào dữ liệu đang quản lý. Xuất Excel / PDF có thêm phần D.
- Mới: So sánh nhiều năm – bảng **Chỉ số chính theo năm** (nhập, xuất, độ khô nhập / xuất bình quân, chênh độ khô, hao hụt bãi và vận chuyển kèm tỷ lệ % nhập ngoài), chia kỳ **theo mùa xuân hạ thu đông**, bảng **So sánh theo mùa** giữa các năm; thêm các chỉ tiêu hao hụt vào danh sách chỉ tiêu. Xuất Excel / PDF gồm cả ba phần. Lô lưu trữ từ nay lưu thêm hao hụt bãi / vận chuyển theo kho; nút Tự bổ sung số theo kho cũng cập nhật các lô lưu từ 3.1.54.
- Mới: Kiểm tra tồn kho – thêm lọc theo **Lô** (kết hợp với Tính đến ngày): bảo toàn, đối soát nhanh, bảng theo lô và kho, bảng theo tháng đều tính riêng một lô, gồm cả phần lô đã lưu trữ. Đối soát sổ – lô theo kho vẫn tính toàn bộ.
- Sửa: bỏ thanh Bộ lọc đã lưu ở Tồn kho theo lô và Hao hụt theo lô.

## 3.1.54
- Mới: **Báo cáo → So sánh nhiều năm** – so sánh theo tháng giữa các năm (nhập, xuất, nhập/xuất ngoài, nhập trừ xuất, độ khô bình quân), có biểu đồ, chênh và % giữa hai năm chọn cuối, In / PDF, Xuất Excel. Lọc theo kho, theo khoảng tháng trong năm và ô "Chỉ tháng có số ở mọi năm" để so cùng kỳ. Số liệu gồm dữ liệu đang dùng và tổng theo tháng của các lô đã lưu trữ.
- Mới: lưu trữ lô lưu thêm tổng theo tháng tách theo kho; lô lưu trữ từ bản cũ bổ sung bằng nút **Tự bổ sung số theo kho** (đọc lại tệp lưu trữ, chỉ ghi khi số tính lại khớp số đã lưu).
- Mới: nút **Lưu trữ cả năm …** (Cài đặt & sao lưu → Lưu trữ) – lưu trữ lần lượt các lô đã đóng trong năm rồi gộp thành tệp năm; dừng ở lô đầu tiên không tách được.
- Mới: sao lưu giữ riêng **bản chốt từng năm** `kho-nam-YYYY.sqlite` (ghi đè bằng bản mới nhất của năm, không bị xoay vòng xóa), hiện thành nhóm riêng trong danh sách bản sao lưu.
- Thêm kiểm thử cho phần tính So sánh nhiều năm và sao lưu theo năm.

## 3.1.53
- Sửa: Đối chiếu liên kho & đối tác – bỏ bộ lọc thông minh trong từng dòng, dùng bộ lọc thường.
- Gộp nhánh phát triển vào main.

## 3.1.52
- Mới: Tổng quan – kỳ mặc định theo lô: lô đã chốt hiện tháng chốt và không chọn được tháng khác; lô đang mở hiện tháng có phiếu gần nhất của lô; mọi lô hiện tháng hiện hành.
- Sửa: Tổng quan – khi chọn một lô, thẻ Lệch so với kiểm kê hiện hao hụt thực của lô (kết quả kiểm kê KQL, cộng các kho) thay vì "Theo toàn kho"; lô chưa kiểm kê hiện "Lô chưa kiểm kê".

## 3.1.51
- Sửa: Sổ nhật ký kho và Nhập – xuất theo kho – tồn đầu lô (chuyển tồn kiểm kê sang lô sau) là tồn đầu kỳ, không còn bị tính là nhập khi lọc theo lô.
- Sửa: Nhập – xuất theo kho – khi lọc lô, tồn đầu lô được cộng vào tồn đầu kỳ.

## 3.1.50
- Sửa: Nhập – xuất theo kho – chuyển tồn kiểm kê sang lô sau (cặp XK CHUYEN_LO + TT TON_DAU) không còn bị tính là nhập/xuất khi lọc theo kỳ.
- Sửa: Nhập – xuất theo kho – bỏ thanh bộ lọc đã lưu thừa trong từng nhóm hình thức; từ/đến mặc định là đầu và cuối tháng hiện tại.
- Mới: thanh bộ lọc đã lưu và chip điều kiện cho các màn hình còn lại (Hao hụt theo lô, Tk độ khô, Tra cứu nhiều cấp, Phiếu cân, Đối chiếu liên kho và đối tác, Sổ mượn / trả / trao đổi).
- Mới: hao hụt vận chuyển lập theo từng phiếu xuất; đồng bộ khi mở app, khi đóng lô và có nút tính lại.
- Mới: 7 bảng màu giao diện; hàng cha – con trong bảng được định dạng riêng.

## 3.1.49
- Mới: Nhập phiếu cân – mục "Ngày ghi sổ theo" có thêm **Ngày tự chọn** (ngoài cân lần 1 / cân lần 2). Ngày này áp cho cả phiếu cân và phiếu kho.
- Mới: Danh sách phiếu cân hiện thêm cột Ngày cân 1 và Ngày cân 2, đặt sau cột Ngày ghi sổ.
- Sửa: nút Xoá kho bị bỏ qua khi kho còn lượt cân (chỉ kiểm tra phiếu). Nay xóa kho bị chặn nếu còn phiếu hoặc lượt cân, có thông báo số lượng.
- Mới: Sao lưu JSON kèm file chứng thư PDF đính kèm phiếu; khôi phục từ file sẽ ghi lại các PDF vào thư mục chứng thư trên máy mới.
- Mới: sao lưu tự động hàng ngày và sao lưu ngay cũng chép bổ sung file chứng thư PDF vào thư mục backups\ChungThu (không xóa bản cũ); khôi phục bản sao lưu sẽ chép lại các PDF còn thiếu.

## 3.1.48
- Mới: Tồn kho theo lô tách hao hụt thành **HH chuyển kho** (phiếu HH đã lập) và **Thiệt hại tồn bãi – vượt định mức** (7b); phần trong định mức (7a) là hao hụt tồn bãi bình thường.
- Mới: khi chốt kho, kiểm tra trước: kho chốt sau (mặc định TS sau DQ, cấu hình chotKhoTruoc) chưa được chốt trong lô thì cảnh báo; còn tháng hao hụt vận chuyển chưa lập phiếu thì cảnh báo. Bấm Ghi lần 2 để chốt tiếp.
- Mới: nhắc hao hụt vận chuyển chưa lập phiếu khi mở app cũng áp dụng ở chế độ tự động (phiếu tự động đã hủy tay hoặc chưa lập).
- Mới: chế độ thủ công nhắc lập phiếu HH sau khi lưu phiếu xuất thuộc hình thức áp dụng định mức.

## 3.1.47
- Đóng gói lại toàn bộ thay đổi của 3.1.46 (bản 3.1.46 trước đó được build trước các thay đổi cấu hình hao hụt vận chuyển và khối XHH). Không có thay đổi nghiệp vụ mới so với nội dung dưới đây.

## 3.1.46
- Mới: bảng hao hụt vận chuyển theo tháng có dòng **Cộng** và nút **Lập tất cả phiếu chưa lập** (một lần xác nhận, lập mọi tháng còn thiếu).
- Mới: khối **Xuất hao hụt vận chuyển** trong Phiếu theo nghiệp vụ (không có nút lập tay). Phiếu HH hiện Kho đến là "— (hao hụt, không nhập kho nào)" trong Tất cả phiếu; hình thức HH đổi tên thành "HH – Hao hụt vận chuyển".
- Mới: Cài đặt → **Cách lập phiếu hao hụt vận chuyển**: *Thủ công định kỳ* (nhắc, lập từng tháng hoặc lập tất cả) hoặc *Tự động khi lập phiếu* (mỗi lần lưu phiếu TC/TTXB/xuất mượn, phiếu HH của tháng được cập nhật; phiếu tự động đã hủy tay không tự tạo lại).
- Mới: Cài đặt → **Phiếu áp dụng định mức vận chuyển** (chọn TC, TTXB, MUON_DN/QS/QC/DH). Khi định mức > 0 bắt buộc chọn ít nhất một hình thức.
- Sửa: nút **Lập phiếu xuất hao hụt** từng tháng không chạy được (lỗi gọi hàm từ bảng).
- Mới: menu ngang **Báo cáo**, **Kiểm soát**, **Hệ thống** (xổ xuống có từng mục con) đặt trước **Trợ giúp**. Thanh bên vẫn giữ đủ các nhóm như trước.
- Mới: menu **Tệp** có Sao lưu ra file, Khôi phục từ file và Khôi phục từ bản sao lưu.
- Chuyển: Sổ mượn / trả / trao đổi nằm trong nhóm Báo cáo.
- Mới: nút **Phiếu xuất bán từ chứng thư (PDF)** ngay trong màn Phiếu theo nghiệp vụ.
- Mới: phân loại kg chênh thành **hao hụt kho** (kiểm kê trong định mức bãi) và **hao hụt chuyển kho** (vượt định mức bãi, phiếu CL, phiếu HH định kỳ). Kiểm tra tồn kho tách dòng (7a)/(7b)/(7c).
- Mới: **định mức hao hụt vận chuyển** theo % BDMT mỗi lần bốc xếp, áp dụng cho TC, TTXB và xuất cho mượn (Cài đặt).
- Mới: bảng hao hụt vận chuyển theo tháng, nút **Lập phiếu xuất hao hụt** (hình thức HH) có xác nhận trước khi ghi.
- Mới: nhắc khi chốt kho và nhắc mỗi ngày mở app cho đến khi các tháng đến hạn đã lập phiếu.
- Đổi nhãn hình thức CL thành "Hao hụt chuyển kho".
- Sửa: phiếu chốt kho (KQK) bị tính như kiểm kê, làm hao hụt kiểm kê và định mức bãi bị lệch (ví dụ lô 4.2025 HAKQN hiện 1.560,37 thay vì 1.677,13; TS không còn thừa 116,76 giả). Bảng theo lô đưa KQK vào nhập/xuất như Sổ nhật ký.
- Mới: Kiểm tra tồn kho có ô **Tính đến ngày** (áp cho đối soát nhanh, kiểm tra bảo toàn và bảng theo lô) và bảng **Theo lô và kho** (nhập, xuất, tồn sổ, kiểm kê, định mức bãi, 7a, 7b, trạng thái từng lô; (7a) cộng theo lô được đối chiếu với đối soát nhanh).

## 3.1.45
- Mới: màn **Kiểm soát → Đối chiếu liên kho & đối tác**. (1) Bảng từng cặp xuất kho đi ↔ nhập kho đến: BDMT ghi sổ, BDMT thực tế, chênh lệch, phiếu chênh lệch (CL) đã có / thiếu / sai số / thừa, thiếu phiếu nhập hoặc xuất, khác đợt; lọc theo kho, đợt, ngày, trạng thái; nút Tính lại phiếu CL; xuất Excel. (2) So với dữ liệu đối tác gửi qua (file Phiếu mượn của đối tác): liệt kê phiếu lệch MT / BDMT / ngày, thiếu bên mình, thiếu bên đối tác; chỉ đọc, không ghi sổ. (3) Chạy thử xuất – nhập: xem trước chênh lệch và phiếu CL sẽ sinh ra mà không ghi sổ.
- Kiểm thử: thêm 4 kiểm thử lõi (doiChieuCap, soSanhDoiTac) trên dữ liệu tổng hợp.

## 3.1.44
- Sửa: màn **Hướng dẫn & quy trình → Quy trình làm việc** báo lỗi, không hiện được (một bước "Đổi thư mục lưu dữ liệu" nằm sai nhóm). Đã sửa và thêm kiểm thử để lỗi này không lặp lại.
- Quy trình "Khi có tàu xuất bán" thêm bước **Tạo phiếu từ chứng thư**: Tất cả phiếu → Thêm phiếu ▾ → Phiếu xuất bán từ chứng thư (PDF)…

## 3.1.43
- **Sửa lỗi nhận dạng chữ (OCR) trên Windows**: báo "Cannot find module tesseract.js-core/tesseract-core-simd" vì bộ cài thiếu biến thể lõi OCR dành cho CPU có SIMD. Bộ cài nay có đủ 4 biến thể; thiếu file nào thì báo lỗi rõ ràng.
- Sửa: đọc được ngày, số chứng thư khi lớp chữ của PDF bị chen khoảng trắng ("Ngay : 10/7 /2026", "99°E04GPT00904 -04"), VD chứng thư CONDOR EXPRESS V.2610 (ngày 10/07/2026, số 99E04GPT00904-04).
- Mới: chứng thư có người mua mà danh mục chưa có (hoặc không ghi người mua) thì hiện cảnh báo kèm nút "➕ Thêm đối tác…"; điền mã, tên, loại rồi lưu ngay tại chỗ, đối tác mới được tích chọn sẵn để điền vào phiếu. Dùng được ở cả "Phiếu xuất bán từ chứng thư" và "Đọc chứng thư" trong phiếu.

## 3.1.42
- Sửa: "Áp dụng cách tính độ khô theo kho" lần nào cũng báo 13 phiếu xuất bán (XB) "chưa theo cách tính của kho". Phiếu xuất bán ghi sổ theo độ khô chứng thư nên đã đúng, giờ không bị đưa vào danh sách; không còn phiếu nào cần áp dụng thì chỉ hiện thông báo "đã đúng".

## 3.1.41
- Sửa: phiếu trao đổi / trung chuyển cũ có độ khô thực tế ghi ở phiếu xuất nhưng phiếu nhập đi cặp vẫn "lấy theo độ khô xuất" thì không có phiếu chênh lệch. Phần mềm tự chuyển độ khô thực tế sang phiếu nhập (ghi Nhật ký TU_DONG) rồi lập phiếu chênh lệch ở kho xuất. Chỉ áp dụng cho lô chưa đóng và kỳ chưa khóa sổ. Dữ liệu HAKQN: PX-2511-0028 (22/11/2025) có thêm phiếu CL +113,87 BDMT; PX-2512-0005 (03/12/2025) chênh −0,38 BDMT.

## 3.1.40
- **Nhận dạng chữ (OCR) offline** cho chứng thư là ảnh scan (và khi lớp chữ của PDF bị hỏng): chạy ngay trên máy, tự xoay đúng hướng trang, có thông báo tiến độ. Ghép lại số khối lượng khớp với độ ẩm khi chữ nhận dạng sai chữ số; cảnh báo khi lệch lớn hoặc ngày chứng thư lệch ngày kết thúc giám định.
- **Chọn nội dung điền** từ chứng thư: ngày xuất (= ngày chứng thư), MT, độ khô thực tế, đối tác, tham chiếu, ghi chú tàu, đính kèm file – chỉ điền mục đã tích.
- **Tạo phiếu xuất bán từ chứng thư**: Thêm phiếu ▾ → Phiếu xuất bán từ chứng thư (PDF)…
- Đính kèm file chứng thư ngay khi đọc (không phải chọn file lần nữa).
- Sửa chữ "tính theo FIFO sau khi lưu" ở phiếu xuất (nay ghi đúng cách tính đang chọn).
- Gọn bộ cài: bỏ các thư viện không dùng (giảm khoảng 60 MB trong gói).

## 3.1.39
- Đọc chứng thư: lấy luôn **Người mua hàng** và tự chọn **Đối tác** khi tên khớp danh mục (không khớp thì báo để chọn tay). Độ khô từ chứng thư làm tròn **6 số thập phân** (lưu và hiển thị).

## 3.1.38
- Sửa lỗi đè chữ ở cột "Nhận xét" màn Kiểm tra (câu dài tràn lên nút "Đánh dấu đã xem"): nay tự xuống dòng.
- Chứng thư: đọc được ngày khi chữ OCR nhận dấu / thành số 1 (211812026 → 21/8/2026).

## 3.1.37
- Sửa đọc chứng thư PDF: trang xoay 90° bị ghép dòng sai (MT ướt 1,36, độ khô 5.394). Bộ phân tích nhận thêm chữ có dấu, tiếng Anh, số kiểu Anh, kg, chỉ có độ ẩm/độ khô; PDF ảnh scan báo rõ.

## 3.1.36
* "Cài đặt gửi báo cáo" chuyển từ màn Gửi báo cáo tồn ngày sang **Cài đặt & sao lưu** (thu gọn sẵn, bấm để mở); màn Gửi báo cáo có liên kết tới đó khi chưa có địa chỉ Web App.
* Khôi phục bản sao lưu: thay bảng dài bằng **danh sách thả xuống** (nhóm "Tự động theo ngày" và "Sao lưu an toàn trước thao tác lớn / khôi phục / nâng cấp") + nút "Khôi phục bản đã chọn".
* **Sửa lỗi**: bấm "Lưu thông tin" ở Thông tin đơn vị trước đây xóa luôn địa chỉ Web App, ánh xạ kho và (từ 3.1.35) lịch sử đã mở gửi; nay giữ nguyên.

## 3.1.35
* **Báo cáo xuất bán**: bỏ FIFO. Độ khô kho = độ khô trung bình thời điểm của kho ngay trước lúc xuất; chênh BDMT = BDMT ghi sổ (theo chứng thư) − MT × độ khô trung bình đó. "Hàng đi từ đâu" là cơ cấu hàng tồn trong kho lúc xuất (theo phiếu nhập còn tồn), chỉ để truy nguồn. Engine ghi nhận thêm độ khô trung bình kho trước mỗi phiếu xuất (`resolve().tb`), không đổi kết quả tính cũ.
* **Gửi báo cáo tồn ngày**: lưu lại từng lần mở gửi (số liệu đã điền, lần thứ mấy, thời điểm, bản phần mềm); khi gửi lại hiện các số liệu đã đổi so với lần trước; mục "Lịch sử đã mở gửi" có xem lại số liệu và đánh dấu "Đã lưu" trên Web App. Trước đây chỉ lưu thời điểm mở gần nhất theo ngày.

## 3.1.34
* Thêm **Báo cáo xuất bán** (Báo cáo → Báo cáo xuất bán): mỗi đơn hàng xuất bán một dòng với tàu, khách, kho xuất, lô nguồn FIFO (hàng đi từ đâu), độ khô / độ ẩm ghi sổ và chứng thư, BDMT chứng thư so với BDMT theo lô kho, chênh lệch, cảnh báo; màn hình chi tiết và nút mở file chứng thư PDF; lọc, nhóm theo tàu, xuất Excel/PDF.
* Khi bấm "Điền vào phiếu" từ chứng thư, phiếu lưu thêm số liệu đọc được (số chứng thư, B/L, ngày, tàu, MT ướt, KL khô, độ ẩm) trong trường phụ `ct` – tương thích ngược.
* Logic tính nằm ở `Engine.xuatBan` (có 5 test mới); tổng 74 test.

## 3.1.33
* An toàn dữ liệu: không mở CSDL rỗng khi file hỏng/thiếu; hộp thoại khôi phục; sao lưu có xác minh, giữ riêng bản an toàn; khôi phục có kiểm tra; chặn ghi rỗng; lưu tuần tự và báo lỗi khi đóng app; cảnh báo lỗi sao lưu.
* Đổi thư mục dữ liệu an toàn (chép đủ, khởi động lại tự động); xử lý ổ không truy cập.
* IPC: kiểm tra nguồn gọi và kiểu đối số mọi kênh; thoát thêm `'` trong `esc()`.
* Test: 69 test (trước 41), có hồi quy chênh lệch idempotent, DB, startup; `pretest` báo thiếu `npm install`; sửa test Excel đạt giả.
* Công cụ: `npm run perf`.

## 3.1.32
* Nút "Đọc số liệu từ file PDF…" (pdfjs-dist), người dùng xác nhận trước khi điền.
## 3.1.31
* Đính kèm file PDF chứng thư; cài đặt thư mục lưu dữ liệu; THEO_XUAT dùng dkThucTe làm chuẩn.

#### Đợt 7b – Khóa cấu hình Electron và ký tệp đồng hồ

- **Electron fuses (`scripts/afterPack.js`, `build.afterPack`):** sau khi electron-builder đóng gói, file chạy được khóa: tắt `RunAsNode` (biến `ELECTRON_RUN_AS_NODE`), tắt `NODE_OPTIONS`, tắt `--inspect`/`--inspect-brk`, bật mã hóa cookie, chỉ nạp mã từ `app.asar`. Thêm `@electron/fuses` 2.1.3 vào devDependencies (chủ dự án đồng ý cài). Chưa bật kiểm tra toàn vẹn asar nhúng (`EnableEmbeddedAsarIntegrityValidation`) vì chưa thử với bản nsis/portable không ký số.
- **Ký `clock.json` và `dongHoCuoi` (`src/license/clock-sign.js`):** tệp mới có dạng `{v, t, seq, sig}` (HMAC-SHA256), `dongHoCuoi` có thêm `dongHoCuoiSig`. Khóa ký cố định theo sản phẩm, không theo mã cài đặt / đường dẫn / phần cứng, nên cập nhật bản hay chuyển thư mục không làm hỏng chữ ký. Tệp cũ `{t}` vẫn đọc được và chuyển sang dạng ký ở lần ghi kế tiếp.
- **Quy tắc đọc (`assessClock`, Launcher):** nguồn có chữ ký sai bị **bỏ qua** (không dùng để kéo dài giấy phép), ghi nhật ký `CLOCK_TAMPERED` một lần mỗi phiên; khi đã có nguồn ký (đúng hoặc sai), nguồn chưa ký cũng không còn được tin. Vẫn chỉ khóa (`clock_anomaly`) khi hồ sơ đã kích hoạt không còn nguồn tin cậy nào, như trước. Đây là phát hiện sửa tay, không phải bảo vệ tuyệt đối: khóa nằm trong mã nguồn.
- Kiểm thử: thêm 2 tình huống vào `tests/ra-soat-dot-7-3-8-3.test.js` (ký đồng hồ 7 bước, cấu hình fuse).
