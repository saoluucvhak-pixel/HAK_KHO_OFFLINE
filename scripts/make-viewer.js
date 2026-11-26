// scripts/make-viewer.js
const fs = require('fs');
const path = require('path');
const artDir = 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\8f158d52-3702-49c0-a10a-7d447f2d5375';
const img1 = fs.readFileSync(path.join(artDir, 'screenshot-1-ghep-cot.png')).toString('base64');
const img2 = fs.readFileSync(path.join(artDir, 'screenshot-2-doc-thu.png')).toString('base64');
const img3 = fs.readFileSync(path.join(artDir, 'screenshot-3-trang-thai-mac-dinh.png')).toString('base64');

const md = `# Ảnh Nghiệm Thu Tính Năng Mẫu Nhập Excel

Dưới đây là hình ảnh thực tế được chụp trực tiếp từ luồng kiểm thử giao diện trên Chromium:

---

## 1. Bước 1 & 2: Chọn file mẫu và Ghép các cột
File mẫu \`PhieuCan_Mau_HungThinh_2026.xlsx\`, chọn Sheet1, dòng tiêu đề 1, đơn vị dự phòng kg và bảng ghép các cột chuẩn:

<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;background:#f8fafc;margin:12px 0">
  <img src="data:image/png;base64,${img1}" alt="Bước 1 và 2: Chọn file mẫu và Ghép cột" style="width:100%;max-width:1100px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,0.1)" />
</div>

---

## 2. Bước 3: Đọc thử dữ liệu từ file mẫu
Thẻ KPI đối chiếu tổng công bố (khớp 74.00 tấn, chênh lệch 0 kg), cảnh báo dòng chữ ký cuối bảng và xem trước 3 dòng dữ liệu chuẩn hóa:

<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;background:#f8fafc;margin:12px 0">
  <img src="data:image/png;base64,${img2}" alt="Bước 3: Đọc thử dữ liệu" style="width:100%;max-width:1100px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,0.1)" />
</div>

---

## 3. Bước 4 & 5: Trạng thái mặc định và Danh sách quản lý mẫu
Mẫu đang áp dụng mặc định kèm huy hiệu [Đang dùng mặc định], nút chuyển về Tự nhận diện và bảng quản lý mẫu cấu hình:

<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;background:#f8fafc;margin:12px 0">
  <img src="data:image/png;base64,${img3}" alt="Trạng thái mặc định và Quản lý mẫu" style="width:100%;max-width:1100px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,0.1)" />
</div>
`;

fs.writeFileSync(path.join(artDir, 'xem-anh-nghiem-thu.md'), md, 'utf8');

// Tạo cả file HTML độc lập có thể mở trực tiếp
const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Ảnh Nghiệm Thu Tính Năng Mẫu Nhập Excel</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; max-width: 1200px; margin: 0 auto; line-height: 1.5; }
  h1 { color: #38bdf8; border-bottom: 2px solid #334155; padding-bottom: 12px; }
  h2 { color: #f1f5f9; margin-top: 32px; }
  p { color: #94a3b8; font-size: 14px; }
  .box { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 12px; margin: 12px 0 24px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
  img { width: 100%; height: auto; border-radius: 4px; display: block; }
</style>
</head>
<body>
  <h1>Hình Ảnh Nghiệm Thu Tính Năng Mẫu Nhập Excel Phiếu Cân</h1>
  
  <h2>1. Bước 1 & 2: Chọn file Excel mẫu & Ghép các cột dữ liệu</h2>
  <p>Hiển thị file mẫu <b>PhieuCan_Mau_HungThinh_2026.xlsx</b>, chọn Sheet1, dòng tiêu đề 1, đơn vị dự phòng kg và bảng ghép các cột từ file Excel mẫu:</p>
  <div class="box">
    <img src="data:image/png;base64,${img1}" alt="Bước 1 và 2: Chọn file mẫu và Ghép cột">
  </div>

  <h2>2. Bước 3: Đọc thử dữ liệu & Đối chiếu tổng công bố</h2>
  <p>KPI số phiếu hợp lệ, tổng khối lượng (74.00 tấn / 74,000 kg), tổng công bố (khớp 0 kg), cảnh báo dòng chữ ký cuối bảng và các dòng đã chuẩn hóa:</p>
  <div class="box">
    <img src="data:image/png;base64,${img2}" alt="Bước 3: Đọc thử dữ liệu">
  </div>

  <h2>3. Bước 4 & 5: Trạng thái mẫu mặc định & Quản lý danh sách mẫu</h2>
  <p>Hiển thị mẫu cấu hình đang được dùng làm mặc định kèm huy hiệu <b>[Đang dùng mặc định]</b> và nút chuyển về Tự nhận diện:</p>
  <div class="box">
    <img src="data:image/png;base64,${img3}" alt="Trạng thái mặc định và Quản lý mẫu">
  </div>
</body>
</html>`;

const outHtml = path.join(__dirname, '..', 'docs', 'xem-anh-nghiem-thu.html');
fs.writeFileSync(outHtml, html, 'utf8');
console.log('Đã tạo thành công xem-anh-nghiem-thu.md và xem-anh-nghiem-thu.html');
