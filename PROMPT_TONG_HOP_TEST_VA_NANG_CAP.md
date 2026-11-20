# TỔNG HỢP TOÀN BỘ CÁC ĐỢT KIỂM THỬ (TESTING PHASES) & PROMPT KỸ THUẬT NÂNG CẤP HỆ THỐNG
**Phần mềm**: Kho Dăm Keo HAK (Offline Desktop App)  
**Phiên bản hiện tại**: v3.1.53 | **Mục tiêu nâng cấp**: v3.2.0  
**Ngày thực hiện kiểm thử**: 20/11/2026  
**Môi trường thử nghiệm**: Windows 11 (13th Gen Intel Core i5-1340P × 16 threads, 32 GB RAM, Node v24.21.0, Electron v45.0.0, sql.js WebAssembly)

---

## PHẦN 1: BÁO CÁO CHI TIẾT 4 ĐỢT KIỂM THỬ THỰC TẾ

### ĐỢT 1: KIỂM THỬ HỒI QUY & TÍCH HỢP TOÀN DỰ ÁN (95 TEST CASES)
- **Công cụ thực thi**: `node --test tests/*.test.js`
- **Kết quả**: **94 Pass, 0 Fail, 1 Skipped** (bỏ qua do thiếu file Excel kho mẫu 18/09).
- **Phạm vi kiểm tra**:
  1. `tests/db.test.js`:
     - Lưu/đọc giữ nguyên đầy đủ trường mở rộng (`extra`).
     - Phát hiện file hỏng (`DB_HONG`), từ chối mở tự động, giữ lại file cũ với đuôi `.hong-<timestamp>`.
     - Thiếu file dữ liệu nhưng còn bản sao lưu: Báo lỗi `DB_HONG` (kind: `mat`), không âm thầm tạo CSDL rỗng.
     - Lần đầu mở máy: Khởi tạo dữ liệu trống bình thường.
     - Quay vòng sao lưu: Giữ đúng 60 bản theo ngày, bảo vệ tuyệt đối 30 bản an toàn `kho-truoc-*`.
     - Phục hồi CSDL (`restoreBackup`): Từ chối file sao lưu hỏng, sao lưu CSDL hiện tại trước khi khôi phục.
     - Chống ghi đè rỗng: Ngăn chặn triệt để tình trạng giao diện gửi state rỗng làm xóa sạch CSDL.
     - Delta transaction: Áp dụng thay đổi theo giao dịch nguyên tử (`BEGIN ... COMMIT`), rollback khi gặp lỗi.
     - Nâng cấp dữ liệu Schema v1 → v2: Tự động sao lưu trước khi nâng cấp, đối chiếu số dòng và tổng MT.
     - Đồng bộ chứng thư PDF: Tự động sao chép sang `backups/ChungThu/`, khôi phục chỉ chép file còn thiếu.
  2. `tests/engine.test.js`:
     - Chuyển đổi định dạng số (`toNum`), chuẩn hóa ngày tháng (`toISO`), định dạng hiển thị Việt Nam (`fmt`).
     - Tính $BDMT = MT \times Độ\_khô$; cảnh báo khi thiếu tỷ lệ tiêu hao sản xuất (`THIEU_TIEU_HAO`).
     - FIFO nhiều lô: Phân bổ chính xác độ khô theo nguyên tắc nhập trước xuất trước.
     - Xuất vượt tồn (âm kho): Tạm tính độ khô lô gần nhất, gắn cờ `FIFO_VUOT_TON`.
     - Phiếu đảo (`nguon: 'DAO'`): Hủy phiếu nhập/xuất đưa tồn kho về trạng thái ban đầu.
     - Phiếu cân xe: Gom theo ngày + kiểu cân, chống trùng lặp, sinh cặp trung chuyển nội bộ.
     - Idempotent: Tính toán lại nhiều lần không sinh thêm phiếu chênh lệch, cập nhật tại chỗ (`CL-<id>`).
  3. `tests/paths.test.js`:
     - Kiểm tra thư mục dữ liệu mặc định (`userData/DuLieu`), chế độ portable (cạnh exe).
     - Kiểm tra an ninh đường dẫn `chungThuPath`, làm sạch tên file `safeName`.
  4. `tests/pdftext.test.js` & `tests/ocr.test.js`:
     - Đọc lớp text PDF vector và nhận dạng OCR ảnh scan tiếng Việt.
     - Xoay trang 90° vẫn ghép đúng dòng số liệu.
  5. `tests/startup.test.js`:
     - Mở CSDL tốt tự động; CSDL hỏng hiển thị hộp thoại cứu hộ; mất quyền truy cập thư mục thì hỏi người dùng.
  6. `tests/xuatban.test.js`:
     - Xuất bán theo chứng thư: Tính độ khô trung bình thời điểm kho lúc xuất (không dùng FIFO).
     - Đối soát chênh lệch BDMT giữa chứng thư và kho.

---

### ĐỢT 2: KIỂM TOÁN CHUYÊN SÂU DỮ LIỆU & BẤT BIẾN NGHIỆP VỤ (DEEP AUDIT)
- **Công cụ thực thi**: Kịch bản kiểm toán `deep_audit.js`.
- **Kết quả**: **PASS 100%**.
- **Nội dung kiểm tra chi tiết**:
  1. **Quy tắc số học dấu phẩy động**:
     - Kiểm tra sai số làm tròn số thực của JavaScript ($0.1 + 0.2 \ne 0.3$).
     - Các hàm `r2` (làm tròn 2 chữ số), `r6` (làm tròn 6 chữ số) và dung sai $\epsilon = 10^{-6}$ bảo đảm các phép cộng dồn MT và BDMT không bị lệch sau hàng chục ngàn dòng.
  2. **Bất biến số liệu kế toán (Accounting Invariants)**:
     - Đảm bảo đẳng thức: $Tồn\_Cuối = Tồn\_Đầu + Nhập - Xuất$ đúng tuyệt đối cho cả MT và BDMT.
     - Kiểm tra đối soát sổ – lô (`doiSoatLo`):
       $$MT_{sổ} = \sum MT_{lô} - MT_{xuất\_vượt}$$
       $$BDMT_{sổ} = \sum BDMT_{lô} + BDMT_{dư} - BDMT_{xuất\_vượt} - BDMT_{tạm}$$
       Sai số đối soát thực tế: **Lệch MT = 0.000000; Lệch BDMT = 0.000000**.
  3. **Cơ chế âm kho và hoàn bù định giá lại (`adjBu`)**:
     - Giả lập xuất vượt 50 MT khi kho chỉ còn 50 MT (tổng xuất 100 MT).
     - Sau đó nhập bù 100 MT với độ khô khác. Engine tự động định giá lại phần xuất vượt, đưa chênh lệch vào $BDMT_{dư}$, sổ và lô tiếp tục khớp tuyệt đối.
  4. **Chống trùng lặp xe cân (`applyCanImport`)**:
     - Nhập 2 xe cân ban đầu: Gom thành 1 phiếu kho 55 tấn.
     - Nhập lại xe cân trùng số phiếu cùng trạm (không bấm forceAdd): Hệ thống chặn hoàn toàn, không tăng số xe, không cộng dồn phiếu kho.
  5. **Chống treo giao diện (Infinite Loop Protection)**:
     - Giả lập vòng lặp phụ thuộc chéo giữa các phiếu chênh lệch và cân đối tàu: Hàm `syncDieuChinh()` tự ngắt sau tối đa 30 vòng, không bao giờ làm freeze ứng dụng.

---

### ĐỢT 3: KIỂM TRA TẢI LỚN & BENCHMARK HIỆU NĂNG (PERFORMANCE STRESS TEST)
- **Công cụ thực thi**: `node scripts/perf.js`
- **Kết quả đo lường thực tế**:

| Quy mô dữ liệu | Tính FIFO (`resolve`) | Rà soát lỗi (`validate`) | Ghi CSDL (Toàn bộ) | Ghi Delta (100 dòng) | Kích thước file CSDL | RAM tiến trình |
|---:|---:|---:|---:|---:|---:|---:|
| **1.000 phiếu** | 13 ms | 10 ms | 27 ms | 16 ms | 0.3 MB | 69 MB |
| **10.000 phiếu** | 44 ms | 25 ms | 77 ms | 30 ms | 2.3 MB | 141 MB |
| **50.000 phiếu** | 511 ms | 111 ms | 369 ms | 138 ms | 11.4 MB | 306 MB |
| **100.000 phiếu** | **1.925 ms** | 152 ms | 699 ms | 284 ms | 23.0 MB | **501 MB** |

- **Nhận định điểm nghẽn**:
  - Với dữ liệu dưới 10.000 phiếu, ứng dụng phản hồi tức thì (< 0.1 giây).
  - Ở mốc 100.000 phiếu, hàm `resolve` mất gần 2 giây do thao tác `L.q.shift()` xóa phần tử đầu mảng có độ phức tạp $O(N)$ trong vòng lặp. Cần thay bằng con trỏ `L.head`.

---

### ĐỢT 4: KIỂM THỬ BỔ SUNG MỞ RỘNG (SECURITY, LOCKING, ARCHIVE & CONCURRENCY)
- **Công cụ thực thi**: Kịch bản `advanced_test.js` & `build-renderer.js`.
- **Kết quả**: **PASS 100%**.
- **Nội dung kiểm tra**:
  1. **An ninh & Path Traversal**:
     - Thử nghiệm các chuỗi thoát thư mục: `../../windows/system32`, `/etc/passwd`, `%2F..%2F`. Hàm `chungThuPath` chặn 100%, trả về `null`.
     - Hàm `safeName` làm sạch triệt để các ký tự cấm của Windows (`*?<>:"|/\`).
  2. **Khóa sổ kế toán (`khoaSo.den`)**:
     - Xác định chuẩn xác biên ngày: Ngày $\le Ngày\_khóa$ bị chặn mọi thao tác thêm/sửa/xóa.
     - Nhập Excel có ngày cũ: Tự động bỏ qua các ngày trong kỳ khóa, chỉ nhận ngày hợp lệ.
     - Các hàm tự động không đụng chạm vào phiếu trong kỳ đã khóa.
  3. **Tính năng Lưu trữ Lô & Gộp năm (Archive & Merge)**:
     - Tạo tệp lưu trữ độc lập cho từng lô (`Archive.write`), đọc lại nguyên vẹn (`Archive.read`).
     - Gộp 2 lô vào 1 file năm (`Archive.merge`): Tổng hợp chính xác số phiếu và số xe.
     - Chống trùng mã: Khi gộp 2 tệp có phiếu trùng ID, hệ thống tự động từ chối gộp và ném ngoại lệ an toàn.
  4. **Xuất báo cáo Excel (`toSheetsAOA`)**:
     - Dữ liệu xuất ra 4 sheet: `NL_NHAPTT`, `NL_XUATKHO`, `NL_NHAPSX`, `Nhaplieu_tieuhao`.
     - Cột ngày tháng giữ đúng kiểu `Date` UTC chuẩn, không bị lỗi text khi mở trên Excel.
  5. **Kiểm tra Race Condition & Đóng gói**:
     - Chạy dồn dập 5 thao tác `applyDelta` cùng lúc: Dữ liệu được ghi tuần tự, không bị thất thoát.
     - Đóng gói giao diện `npm run build:renderer`: Sinh ra `src/renderer/index.html` (1.78 MB) chuẩn xác, không lỗi cú pháp.

---

## PHẦN 2: TỔNG HỢP CÁC LỖI & ĐIỂM NGHẼN CẦN NÂNG CẤP

1. **Hiệu năng rút lô FIFO (`engine.js:resolve`)**:
   - *Hiện tượng*: Dùng `L.q.shift()` dịch chuyển mảng, tốn $O(N^2)$ thời gian khi kho có nhiều lô.
   - *Khắc phục*: Thay bằng con trỏ `L.head = 0`, tăng `L.head++` khi hết lô ($O(1)$).
2. **Nhận diện số kg cân xe (`engine.js:toNum`)**:
   - *Hiện tượng*: Chuỗi dạng `123,456` (1 dấu phẩy phân cách 3 chữ số) bị hiểu là số thập phân `123.456`.
   - *Khắc phục*: Bổ sung tham số ngữ cảnh `toNum(v, isKg = false)`. Nếu `isKg === true` thì coi là số nguyên `123456`.
3. **Cấu trúc mã nguồn (`renderer-src/app.js`)**:
   - *Hiện tượng*: File dài > 5.570 dòng chứa cả DOM giao diện lẫn nghiệp vụ cân đối tàu, xuất bán.
   - *Khắc phục*: Tách các hàm `syncChenhLech`, `syncCanDoiXB`, `syncDieuChinh`, `tonMTNgay` sang file riêng `renderer-src/sync.js`.
4. **Kiểm soát Trạm cân khi nhập phiếu cân (`app.js:handleCanImport`)**:
   - *Hiện tượng*: Nếu tên file không có mã trạm và người dùng quên chọn trạm, có thể bị trùng số phiếu giữa các trạm khác nhau.
   - *Khắc phục*: Bắt buộc phải chọn trạm cân cụ thể mới cho bấm nút "Nhập vào kho".

---

## PHẦN 3: PROMPT ĐẦY ĐỦ DÀNH CHO LẬP TRÌNH VIÊN / AI AGENT ĐỂ THỰC THI NÂNG CẤP

Bạn hãy sao chép toàn bộ phần khung dưới đây để chuyển giao cho lập trình viên hoặc AI tiếp tục nâng cấp hệ thống:

```markdown
# PROMPT TOÀN DIỆN: NÂNG CẤP MÃ NGUỒN & XỬ LÝ LỖI HỆ THỐNG KHO DĂM KEO HAK (v3.2.0)

## THÔNG TIN DỰ ÁN
- **Tên dự án**: Kho Dăm Keo HAK (Offline Desktop App)
- **Công nghệ**: Electron + SQLite/sql.js (WebAssembly) + JavaScript thuần
- **Phiên bản hiện tại**: v3.1.53 | **Mục tiêu**: v3.2.0
- **Trạng thái kiểm thử nền tảng**: Đã kiểm thử 4 đợt với 95 test case cốt lõi + 15 test case mở rộng (100% PASS).

---

## NHIỆM VỤ 1: TỐI ƯU HÓA HÀNG ĐỢI FIFO TRONG `renderer-src/engine.js` (Hàm `resolve`)
1. **Mục tiêu**: Giảm thời gian tính toán FIFO ở mốc 100.000 phiếu từ 1.925 ms xuống dưới 400 ms.
2. **Chi tiết triển khai**:
   - Tìm đối tượng quản lý hàng đợi kho `L = kho.get(k)`. Khởi tạo thêm thuộc tính con trỏ `L.head = 0`.
   - Thay thế các đoạn code `L.q.shift()` bằng việc tăng con trỏ `L.head++`.
   - Trong vòng lặp rút lô:
     - Thay `while (rem > 1e-9 && L.q.length)` bằng `while (rem > 1e-9 && L.head < L.q.length)`.
     - Thay `const lot = L.q[0]` bằng `const lot = L.q[L.head]`.
     - Khi `lot.mt <= 1e-9`: thực hiện `L.head++`.
   - Cập nhật các hàm phụ trợ của kho để chỉ duyệt qua các lô chưa xuất hết:
     - `sums(L)`: Duyệt từ `L.head` đến `L.q.length`.
     - `knownDk(L)`: Chỉ tính các lô từ `L.head` trở đi.
     - `foldResid(L)`: Chỉ phân bổ phần dư vào các lô từ `L.head` trở đi.
   - Sau khi kết thúc vòng lặp mỗi kho hoặc khi `L.head > 1000`: thực hiện cắt gọn mảng `L.q = L.q.slice(L.head); L.head = 0;`.
3. **Tiêu chuẩn kiểm chứng**: Chạy `npm test` và `node scripts/perf.js` để đảm bảo kết quả đối soát khớp 100% với phiên bản cũ và tốc độ đạt < 500 ms.

---

## NHIỆM VỤ 2: SỬA LỖI NHẬN DIỆN SỐ TRONG `toNum` VÀ CHỐNG TRÙNG PHIẾU CÂN
1. **Trong `renderer-src/engine.js`**:
   - Cập nhật chữ ký hàm: `function toNum(v, isKg = false)`.
   - Bổ sung quy tắc: Nếu `isKg === true` và chuỗi số khớp regex `^\d{1,3}[,.]\d{3}$` (ví dụ `25,450` hoặc `25.450`), nhận diện chính xác là số nguyên `25450` (kg) thay vì số thập phân `25.45`.
   - Tại hàm `parseCanWorkbook`, khi đọc cột khối lượng `kl`: gọi `toNum(g('kl'), true)`.
2. **Trong `renderer-src/app.js` (`handleCanImport`)**:
   - Nếu `tramGuess` rỗng hoặc người dùng chưa chọn Trạm cân trong dropdown `#w_tram`, hiển thị cảnh báo yêu cầu chọn trạm và vô hiệu hóa nút "Nhập vào kho".
   - Trước khi kiểm tra trùng lặp `${tram}|${soPhieu}`, luôn thực hiện `String(r.soPhieu || '').trim()` để loại bỏ hoàn toàn khoảng trắng thừa.

---

## NHIỆM VỤ 3: TÁI CẤU TRÚC TÁCH MODULE NGHIỆP VỤ `renderer-src/sync.js`
1. **Tạo file mới `renderer-src/sync.js`**:
   - Trích xuất toàn bộ các hàm nghiệp vụ đồng bộ ra khỏi `app.js`:
     - `syncChenhLech()`
     - `syncCanDoiXB()`
     - `syncDieuChinh()`
     - `tonMTNgay(kho, ngay, boId)`
     - `kiemXuatVuot(q, old)`
   - Xuất module theo chuẩn Universal Module Definition (UMD) để vừa dùng được bằng `require` trong Node.js / Unit test, vừa dùng được trên trình duyệt qua `window.SyncManager`.
2. **Tạo file test mới `tests/sync.test.js`**:
   - Viết các test case kiểm tra độc lập cho `syncChenhLech` và `syncCanDoiXB` mà không cần phụ thuộc vào DOM giao diện.
3. **Cập nhật `scripts/build-renderer.js`**:
   - Bổ sung `renderer-src/sync.js` vào danh sách file được gộp khi đóng gói giao diện `index.html`.

---

## NHIỆM VỤ 4: ĐẢM BẢO AN TOÀN DỮ LIỆU & TIÊU CHUẨN NGHIỆM THU
1. **Không phá vỡ Schema CSDL**:
   - Giữ nguyên cấu trúc Schema Version 2 trong `src/db.js`.
   - Bảo đảm 100% tính tương thích ngược với các file CSDL `kho.sqlite` hiện có.
2. **Kiểm tra toàn bộ test suite**:
   - Chạy lệnh `npm test`: Phải đạt tối thiểu 95/95 tests PASS.
   - Chạy lệnh `npm run build:renderer`: Tạo file `src/renderer/index.html` thành công, không có cảnh báo cú pháp.
```
