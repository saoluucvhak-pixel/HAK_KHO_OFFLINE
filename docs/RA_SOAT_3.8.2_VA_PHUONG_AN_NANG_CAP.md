# Rà soát HAK_KHO_OFFLINE 3.8.2 và phương án nâng cấp

Ngày rà soát: 13/12/2026. Phạm vi: mã nguồn nhánh `main` (commit `77d4d9d`, bản 3.8.2): lõi tính toán `renderer-src/engine.js`, các màn nhập liệu `renderer-src/modules/*`, tiến trình chính / lưu trữ / sao lưu (`src/*`), giao diện (`renderer-src/shell.html` + các màn).

Mức độ: **Cao** = có thể làm sai số liệu kho hoặc mất dữ liệu; **Trung bình** = sai trong tình huống cụ thể / lỗ hổng quyền; **Thấp** = hiển thị, tiện dụng.

Cột "Trạng thái": **Đã sửa** = sửa trong nhánh `claude/kho-ra-soat-sua-loi-3.8.3` kèm kiểm thử `tests/ra-soat-3-8-3.test.js`; **Đã sửa (GĐ1)** = sửa ở giai đoạn 1 cùng nhánh, kiểm thử `tests/an-toan-du-lieu-3-8-3.test.js`; **Đề xuất** = chưa sửa, nằm trong phương án nâng cấp bên dưới.

## 0. Tình trạng CI và kiểm thử

- Hai lần CI báo lỗi ngày 12/12 là ở các commit trung gian của PR #51 (bước "Verify Windows installation and upgrade": kiểm thử bộ cài chờ chữ "None" ở thanh trên, trong khi PR đã đổi thành "1 người sử dụng"). Commit `10c7cbc` đã sửa, PR #51 và #52 (3.8.2) đã gộp, CI trên `main` đang đạt. Không còn PR mở.
- `npm test` trên máy rà soát (Linux, không có Electron/Chrome thật): 501 đạt, 5 bỏ qua, 12 ca không chạy được vì cần Electron/Chrome thật (các ca này chạy trên CI). Không có ca nghiệp vụ nào hỏng.

## 1. Lỗi logic nhập liệu và tính toán

| # | Mức | Vị trí | Lỗi | Trạng thái |
|---|---|---|---|---|
| 1 | Cao | `engine.js` `parseCanWithTemplate` (getCellVal, phần Khối lượng) | Nhập phiếu cân theo mẫu, đơn vị **tấn**: ô số định dạng 3 số lẻ (24,525) hoặc KL dạng chữ ("25,480") bị đọc như kg rồi ×1000 lần nữa → 24.525.000 kg. | Đã sửa |
| 2 | Cao | `engine.js` `parseCanWithTemplate` | Ô ngày đọc theo **chữ hiển thị**: định dạng ngắn của Excel (m/d/yy) → bỏ dòng "Không đọc được ngày cân"; định dạng m/d/yyyy h:mm → đảo ngày/tháng (01/10 thành 10/01) không cảnh báo. | Đã sửa |
| 3 | Cao | `engine.js` `applyCanImport`; `phieu-can-nhap.js` (cảnh báo bị tắt bằng `&& false`) | Hai xe khác nhau **cùng số phiếu trong một tệp**, hoặc nhiều dòng trống số phiếu: dòng sau bị bỏ qua lặng lẽ, phiếu kho thiếu hàng (VD 4 xe chỉ ghi 2), thủ kho chỉ thấy "x phiếu trùng được bỏ qua". | Đã sửa (liệt kê riêng các dòng chưa ghi; mẫu có cột Số phiếu thì báo "Thiếu số phiếu") |
| 4 | Cao | `view-lap-phieu.js` `xoaCanDoi`, `suaCanDoi` | Phiếu cân đối (DGL / CDXB) **ngày thuộc kỳ đã khóa sổ** vẫn xóa / mở lại được (chỉ kiểm tra lô đã đóng); "Sửa" xóa phiếu và mở lại các phiếu đã cân đối ngay, không hỏi. | Đã sửa |
| 5 | Cao | `danh-muc.js` đổi mã kho (renameCode) | Đổi mã kho đổi luôn `canXe.tram` (mã trạm cân) nhưng không đổi danh mục trạm, `ckKho` / `ckDich`: nhập lại tệp trạm cân bị ghi trùng; lần lưu sau chốt kho chuyển phiếu về mã kho cũ. Không chặn kỳ đã khóa. | Đã sửa (GĐ1): đổi mã kho cập nhật trạm cân, chốt kho, kiểm kê, cấu hình; giữ mã trạm trên phiếu cân; chặn khi có phiếu kỳ khóa / lô đóng |
| 6 | Trung bình | `view-phieu.js` (form sửa phiếu) | Độ khô thực tế / chứng thư (`dkThucTe`) không kiểm tra 0–1; gõ "47,73" làm BDMT xuất bán / trả mượn lớn ~100 lần. Form lập mới có kiểm tra. | Đã sửa |
| 7 | Trung bình | `engine.js` `toISO` | Nhận ngày không có thật: "31/02/2026" → "2026-02-31", "10/13/2026" → "2026-13-10" (kỳ "132026"). | Đã sửa |
| 8 | Trung bình | `engine.js` `serialToISO` (mọi đường nhập Excel) | Tệp lưu theo hệ ngày 1904 (Excel Mac) lệch toàn bộ 4 năm 1 ngày. | Đã sửa |
| 9 | Trung bình | `engine.js` `dongChayHangHoa` | Báo cáo dòng chảy: regex `/XB/` khớp nhầm phiếu cân đối **CDXB** → cộng vào "xuất tàu"; hao hụt VC tính MT = BDMT ÷ 0,5 (giả định độ khô 50%). | Đã sửa. Còn lại: "Tiêu hao bãi" BDMT vẫn = MT × 0,5 – cần chủ sở hữu quyết định cách tính |
| 10 | Trung bình | `phieu-can-nhap.js` (ô lô khi nhập), `dong-lo.js` (lô sau khi đóng lô) | Mã lô gõ tự do: "l05" khi "L05" đã đóng, hoặc gõ nhầm "L5", tạo lô ảo đang mở; đóng lô có thể chuyển tồn sang lô đã đóng. | Đã sửa (GĐ1): khớp danh mục không phân biệt hoa/thường, chặn lô đã đóng / chờ duyệt; mã mới vẫn tạo lô mới như trước |
| 11 | Trung bình | `phieu-can-nhap.js` `convertFifo`, `view-phieu.js` `bulkDoKho` | Thao tác hàng loạt (chuyển FIFO, gán độ khô) không lọc phiếu thuộc kỳ khóa / lô đóng. | Đã sửa (GĐ1): bỏ qua phiếu kỳ khóa / lô đóng, không sửa ngầm phiếu đi cặp đã khóa |
| 12 | Trung bình | `import-kho-cu.js` "Dùng làm dữ liệu chính" | Thay toàn bộ phiếu, không chặn khóa sổ, để lại liên kết hỏng (phiếu cân, kiểm kê, bù trừ mượn). | Đã sửa: chặn khi đã khóa sổ / lô đóng; gỡ bù trừ, đánh dấu khớp trỏ phiếu cũ |
| 13 | Trung bình | `chot-kho.js`, `dong-lo.js` (kiểm kê) | MT / BDMT thực tế nhận số âm, BDMT > MT. | Đã sửa (GĐ1): chặn số âm, BDMT > MT |
| 14 | Trung bình | `engine.js` `parseChungThu` | Đọc chứng thư: "Độ ẩm: 53,399 %" thành 53399 (bị bỏ); "Khối lượng ướt: 826,470 tấn" thành 826.470 tấn và có thể được "Điền vào phiếu". | Đã sửa: đọc theo kiểu số của cả chứng thư; phần trăm < 100 |
| 15 | Thấp | `chot-kho.js` / `core-state.js` / `src/db.js` | Danh sách kho đã chốt (`chotDa`) không được lưu → sau khi mở lại luôn cảnh báo "chưa chốt kho trước". | Đã sửa |
| 16 | Thấp | `engine.js` `parseDT` | Giờ 23:59:30–59 làm tròn thành "24:00", kiểm tra xe trùng gần nửa đêm bỏ qua dòng đó. | Đã sửa |
| 17 | Thấp | `engine.js` `dcamTan`, `dcamMaMoi` | Ô kg của điều chỉnh âm kho đọc "5.000" thành 5 kg; mã phiếu DCAM lấy ngày UTC (00:00–07:00 giờ VN mang ngày hôm trước). | Đã sửa: "5.000" = 5000 kg; mã DCAM theo giờ máy |
| 18 | Thấp | `lapPhieu`, `chanLoiCao` | Ngày tương lai (gõ nhầm năm) không bị chặn khi lập phiếu, làm sai thứ tự FIFO / bình quân. | Đã sửa: cảnh báo, bấm Lưu lần nữa mới ghi |

## 2. Lưu trữ, sao lưu, bảo mật

| # | Mức | Vị trí | Lỗi | Trạng thái |
|---|---|---|---|---|
| 19 | Cao | `src/process-lock.js`, `src/main.js`, `src/startup.js` | Khóa thư mục dữ liệu chỉ dựa vào PID, không ghi tên máy: thư mục trên ổ mạng (Z:\) thì máy B coi khóa của máy A là "chết" và chiếm → hai máy cùng ghi, máy ghi sau đè mất dữ liệu máy kia. Khi khởi động chuyển sang thư mục mặc định thì thư mục đó không được khóa. | Đã sửa (GĐ1): khóa ghi tên máy; máy khác giữ khóa thì hỏi xác nhận máy kia đã tắt |
| 20 | Cao | `src/db.js` (xoay vòng 60 bản sao lưu), `luu-tru.js` | Lưu trữ cả năm (≥60 lô) mỗi lô tạo 1 bản sao lưu cưỡng bức → đẩy hết 60 ngày sao lưu, chỉ còn bản của 1 phút; 30 lô còn đẩy mất bản "trước nâng cấp / trước khôi phục". Người dùng chỉ xem cũng bấm Ctrl+B làm trôi lịch sử. | Đã sửa (GĐ1): 5 nhóm xoay vòng riêng; "Sao lưu ngay" cần quyền ghi. Giữ sao lưu mỗi lô khi lưu trữ cả năm (dữ liệu đổi sau mỗi lô) |
| 21 | Trung bình | `src/main.js`, `src/preflight.js`, `src/db.js` | Thư mục dữ liệu bị đổi tên / di chuyển → phần mềm mở kho **trống** và gắn đúng mã databaseId cũ, người dùng nhập tiếp tạo hai bản dữ liệu song song. | Đã sửa (GĐ1): mất thư mục → hỏi Thử lại / Thoát, không tạo lại thư mục; mất tệp không có bản sao lưu → hỏi, kho mới nhận mã mới |
| 22 | Trung bình | `src/db.js`, `src/saoluu.js` (ghi nguyên tử) | Ghi tệp tạm rồi đổi tên nhưng không `fsync`, không thử lại khi Windows báo EPERM/EBUSY (phần mềm diệt virus, chỉ mục): mất điện có thể làm hỏng `kho.sqlite`; lỗi khóa tệp làm lần lưu thất bại. | Đã sửa (GĐ1): `src/ghi-an-toan.js` |
| 23 | Trung bình | `src/account.js`, `main.js` | Xóa / sửa `tai_khoan.json` là vào lại chế độ thiết lập → nhân viên quyền xem / nhập có thể tự tạo quản trị. | Đã sửa: kho lưu bản sao tài khoản (salt + băm); mất / sửa tệp thì khôi phục, không vào chế độ thiết lập |
| 24 | Trung bình | `main.js` `ct:restore`, `ct:open` | Khôi phục chứng thư đính kèm nhận mọi loại tệp, ghi đè tệp cũ; nút "Mở" chạy tệp bằng Windows (tệp `.exe`/`.lnk` trong gói sao lưu lạ). | Đã sửa: chỉ PDF thật (.pdf + %PDF-), khôi phục không ghi đè |
| 25 | Trung bình | `src/license/index.js` vs `launcher.js` | Kiểm tra giấy phép lúc khởi động dùng `userData/license`, Launcher dùng thư mục hồ sơ công ty → công ty thêm sau luôn báo thiếu giấy phép; kích hoạt công ty B ghi đè giấy phép công ty A. | Đã sửa: cổng khởi động dùng thư mục giấy phép của hồ sơ; chép giấy phép cũ nếu đúng công ty |
| 26 | Trung bình | `src/saoluu.js` `mirrorWithManifest` | Mỗi lần sao lưu băm SHA-256 lại toàn bộ tệp đính kèm trong tiến trình chính → lần lưu đầu ngày treo vài giây đến vài phút khi có nhiều PDF. | Đã sửa: tệp không đổi không băm lại; băm đầy đủ mỗi ngày |
| 27 | Trung bình | `phieu-can-nhap.js` hộp thoại không xóa được phiếu cân | Số phiếu / lô từ tệp nhập chèn vào HTML không thoát ký tự (CSP cho phép script nội tuyến). | Đã sửa |
| 28 | Thấp | `scripts/build-renderer.js`, `package.json` | Thư viện SheetJS (xlsx) không khai báo trong `package.json`; bản dựng lấy lại từ `index.html` cũ. Nếu ai đó `npm i xlsx` sẽ kéo bản 0.18.5 có lỗ hổng đã công bố. exceljs `^3.4.0` (2019) đã cũ; Electron đang ở 45.0.0 (bản đầu dòng 45). | Đã sửa (3.8.3): Electron 45.7.0, exceljs 4.4.0; SheetJS 0.20.3 cố định ở `vendor/sheetjs` kèm SHA-256; `npm audit fix` (còn cảnh báo trong electron-builder / exceljs chỉ gỡ được bằng hạ bản) |
| 29 | Thấp | `main.js`, `license/index.js` | Mốc đồng hồ chống lùi giờ lưu dạng tệp thường (`clock.json`), không ký; chưa bật Electron fuses (RunAsNode, kiểm tra asar). | Đề xuất (3.8.3: chưa làm. Ký theo mã cài đặt sẽ đổi khóa sau mỗi lần cập nhật → máy đã kích hoạt có thể bị khóa nhầm; cần chọn nguồn khóa ổn định trước. Fuses cần cài `@electron/fuses`.) |
| 30 | Thấp | `main.js` `dir:reset`, `dir:apply` | "Đặt lại thư mục dữ liệu" không có tác dụng khi hồ sơ công ty có dataDir; đổi thư mục bị registry từ chối thì đã chép dữ liệu và ghi cài đặt dở dang. | Đã sửa: kiểm tra hồ sơ trước khi chép; đặt lại báo rõ khi hồ sơ có thư mục riêng |
| 31 | Thấp | `.github/workflows/kcs-windows.yml`, `publish-installer.yml` | Workflow hậu kiểm ghi cứng tên bộ cài 3.8.0/3.8.1; workflow phát hành 3.1.49 cũ vẫn còn. | Một phần (3.8.3): gỡ `publish-installer.yml`; `kcs-windows.yml` giữ làm bằng chứng hậu kiểm 3.8.0 (chỉ chạy trên nhánh hậu kiểm) |

## 3. Đồng bộ giao diện

PR #51 đã sửa màu theo theme ở 6 màn, nhãn "None", nút trùng, dấu phẩy thập phân trong Cài đặt. Các điểm dưới đây chưa được xử lý.

| # | Mức | Vấn đề | Ví dụ | Đề xuất |
|---|---|---|---|---|
| 32 | Cao | Định dạng số tự làm, không qua `E.fmt` | `view-bc-can-hang.js` gọi `toLocaleString('vi-VN')` 29 lần; `view-mau-excel.js` dùng `toFixed(2)` (dấu chấm thập phân, dòng 167, 172, 743) cạnh `toLocaleString()` không chỉ định vùng (theo cài đặt Windows) → dấu "." lúc là thập phân lúc là hàng nghìn trên cùng một thẻ; `view-doi-chieu.js:409` hiện % dạng "45.12%". | Thêm `fmtTan`, `fmtKg`, `fmtPct`, `fmtSize` trong `core-tien-ich.js`; kiểm tra CI cấm `toFixed`/`toLocaleString` trong mẫu HTML. **Tình trạng (3.8.3):** Đã sửa ở Mẫu Excel (qua `E.fmt`); Báo cáo cân hàng dùng `vi-VN` nhất quán, chưa đổi. |
| 33 | Cao | Ngày ISO hiện thẳng cho người dùng | `${p.ngay}` (yyyy-mm-dd) ở Nhật ký (`app.js:65`, `312`), Tổng quan, Nghi vấn, Kiểm kê, Hao hụt, Danh mục, Nhập phiếu cân, Phiếu; mốc giờ lưu dạng "09:05:03 13/12/2026" (giờ trước ngày) → một dòng nhật ký hiện "09:05:03 13/12/2026 \| Nhập TT 2026-12-13". | `fmtDate` (dd/mm/yyyy), `fmtDateTime` (dd/mm/yyyy HH:mm); lưu ISO, chỉ định dạng khi hiển thị. **Tình trạng (3.8.3):** Đã sửa phần lớn (dd/mm/yyyy ở nhật ký, nghi vấn, tổng quan, kiểm kê, hao hụt, danh mục, phiếu cân, đối chiếu). Mốc giờ nay lưu / hiện `dd/mm/yyyy HH:mm:ss`; Cân đối kho định kỳ so mốc giờ theo thời điểm thật. Đã sửa. |
| 34 | Trung bình | Hộp thoại 3 kiểu, phím khác nhau | `modal()` 89 lần (Enter không ghi); `account-ui` dùng `<form>` (Enter ghi); `#unsavedSwitchDlg` dùng lớp CSS không tồn tại, nút không kiểu dáng, thứ tự ngược; nhấn Esc ở hộp thoại này và `confirmReason` (26 chỗ) làm lời hứa không bao giờ trả về; còn 3 `confirm()` gốc. | Dựng lại bằng `modal()`, bọc `<form method="dialog">`, Esc = nút Hủy. **Tình trạng (3.8.3):** Đã sửa: Esc = Hủy cho mọi hộp thoại có nút Hủy / Đóng; hộp chuyển công ty cùng khung. Còn: `confirm()` gốc, Enter chưa thống nhất. |
| 35 | Trung bình | Cùng một đại lượng, số lẻ khác nhau | Độ khô 4 số lẻ (32 chỗ) nhưng 6 số lẻ ở hộp thoại chứng thư; độ ẩm 4 số lẻ ở `view-phieu`, 2 số lẻ ở gửi báo cáo; kg 0/3/4 số lẻ tùy màn; cân 1/cân 2 hiện 1 số lẻ. | Bảng độ chính xác chung: MT/BDMT 2, độ khô 4, độ ẩm % 2, kg 0, tấn 2, % 1. **Tình trạng (3.8.3):** Một phần: tấn 2 số lẻ, số Báo cáo cân hàng qua `E.fmt`. Giữ có chủ ý 6 số lẻ độ khô ở hộp chứng thư (đối chiếu đúng chứng thư) và 3 số lẻ kg ở điều chỉnh âm (số dư âm rất nhỏ). |
| 36 | Trung bình | Ô nhập số không thống nhất | 48 ô dùng `inputmode="decimal"` + dấu phẩy; 7 ô `type="number"` (Chromium từ chối dấu phẩy) – `view-doi-chieu.js:61` gợi ý "VD 0,5000" trên ô `type=number`; một số ô điền sẵn số dấu chấm. | Một hàm `numInput()` dùng chung. **Tình trạng (3.8.3):** Đã sửa: bỏ `type="number"` ở ô số thập phân, đọc số kiểu Việt. |
| 37 | Trung bình | Lớp CSS không tồn tại, bảng nhiều kiểu | `.tbl` (3 bảng gửi báo cáo hiện không kiểu dáng), `.dlg-box`, `.font-semibold` (sót từ Tailwind), `.btn.xs`, `.nkk`. Bảng dùng `g compact` / `g` / `g compact nostick` kèm cỡ chữ nội tuyến. | Đổi `.tbl` → `table.g compact`; CI kiểm tra mọi lớp dùng trong mẫu đều có trong CSS. **Tình trạng (3.8.3):** Đã sửa `.tbl`, `.btn.xs`, `.font-semibold`; `.nkk` chỉ là móc chọn phần tử. Chưa có CI kiểm tra lớp. |
| 38 | Trung bình | Style nội tuyến, cỡ chữ, thẻ KPI | 589 thuộc tính `style=`, 17 cỡ chữ px khác nhau; thẻ KPI ở Báo cáo cân hàng và Mẫu Excel tự dựng; hai bộ biến màu song song (`--line` / `--border`, `--ink2` / `--text-muted`, `--panel` / `--bg-card`). | Thang cỡ chữ `--fs-*`, thành phần `.kpi` dùng chung, mỗi vai trò một biến màu. **Tình trạng (3.8.3):** Một phần: thêm `--fs-*`, `.kpis` / `.kpi`; Báo cáo cân hàng và Mẫu Excel dùng thẻ chung. Biến màu đôi đã là bí danh của nhau. Style nội tuyến còn lại chưa gỡ. |
| 39 | Thấp | Chính tả / nhãn nút | Hủy 63 / Huỷ 52 (nút hộp thoại chủ yếu "Huỷ"); Xóa 113 / Xoá 28; nút xuất Excel 4 kiểu lớp; In: "In / PDF", "🖨️ In / PDF", "Xuất PDF", "Lưu PDF". | Thống nhất "Hủy", "Xóa"; bảng nhãn / lớp chuẩn cho thao tác chung; kiểm tra bằng CI. **Tình trạng (3.8.3):** Đã sửa "Hủy", "Xóa" (có kiểm thử); nhãn In / Xuất PDF chưa đổi. |
| 40 | Thấp | Thông báo trống, nhãn ô nhập, màu cứng | 5 bảng danh mục, kiểm kê, lưu trữ, pivot không có dòng "Chưa có dữ liệu"; 27 `<label>` không gắn ô nhập; màu khối nghiệp vụ / bảng màu so sánh năm ghi cứng (không theo theme tối / Kính); viền focus mờ trên theme Kính. | `emptyRow()`; `for=`/`id`; biến `--series-*`, `--block-*`. **Tình trạng (3.8.3):** Phần lớn: `emptyRow()` cho 5 bảng danh mục (kiểm kê, lưu trữ, pivot đã có); nhãn / `aria-label` cho 7 ô nhập. Màu biểu đồ theo theme chưa làm. |

## 4. Phương án nâng cấp (theo thứ tự ưu tiên)

**Giai đoạn 0 – đã làm trong nhánh này (bản vá 3.8.3, chờ duyệt):** các mục "Đã sửa" ở trên, 14 ca kiểm thử mới.

**Giai đoạn 1 – an toàn dữ liệu: ĐÃ LÀM trong nhánh này (13 ca kiểm thử mới, chờ duyệt cùng PR #53):**
1. Khóa thư mục dữ liệu ghi tên máy + mã khởi động; tên máy khác thì không coi là khóa chết; từ chối hoặc cảnh báo rõ thư mục mạng (#19).
2. Tách hai nhóm sao lưu: một bản mỗi ngày cho N ngày gần nhất và nhóm sao lưu thủ công / cưỡng bức riêng; không xoay vòng bản "trước nâng cấp / trước khôi phục"; lưu trữ hàng loạt chỉ sao lưu một lần; Ctrl+B cần quyền ghi (#20).
3. Hồ sơ đã có databaseId mà thiếu tệp → không tạo kho trống, hỏi khôi phục (#21).
4. Ghi nguyên tử có `fsync` và thử lại khi EPERM/EBUSY (#22).
5. Chặn thao tác trên kỳ khóa / lô đóng ở mọi đường còn hở: đổi mã kho, thao tác hàng loạt, ô lô gõ tự do, kiểm kê nhận số âm (#5, #10, #11, #13).

**Giai đoạn 2 – quyền và giấy phép:** gắn chế độ tài khoản vào DB (#23); chỉ nhận PDF cho chứng thư (#24); thống nhất thư mục giấy phép theo hồ sơ công ty (#25); ký mốc đồng hồ, bật Electron fuses (#29).

**Giai đoạn 3 – thư viện và dựng bản:** khai báo / đóng gói cố định SheetJS 0.20.3 kèm kiểm tra SHA-256, dựng bản thất bại nếu thiếu (#28); nâng exceljs 4.4.x, Electron bản vá 45.x mới nhất, `npm audit fix` cho công cụ dựng; dọn workflow cũ (#31); sao lưu đính kèm chỉ băm tệp thay đổi, chạy ngoài luồng lưu (#26).

**Giai đoạn 4 – đồng bộ giao diện:** bộ hàm định dạng chung (số, ngày, %), bảng độ chính xác, `numInput()`, hộp thoại thống nhất (Enter / Esc), dọn lớp CSS chết và style nội tuyến, thang cỡ chữ và biến màu, chính tả nhãn. Thêm kiểm tra CI (grep) để không tái phát (#32–#40).

**Giai đoạn 5 – kiến trúc (dài hạn):** `engine.js` 2.650 dòng và các màn lớn (`phieu-can-nhap.js` 89 KB) nên tách theo nghiệp vụ (nhập Excel, FIFO/tồn, cân đối, báo cáo) để kiểm thử độc lập; bổ sung kiểm thử cho phần còn thiếu (`diff()` so sánh phiên bản chưa có ca nào, `parseChungThu`, `dongChayHangHoa` với dữ liệu thật).
