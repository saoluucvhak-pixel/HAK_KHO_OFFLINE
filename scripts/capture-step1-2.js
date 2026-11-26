// scripts/capture-step1-2.js
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const ARTIFACT_DIR = 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\8f158d52-3702-49c0-a10a-7d447f2d5375';
const DOCS_DIR = path.join(ROOT, 'docs', 'screenshots');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Cài đặt - Mẫu nhập Excel Phiếu cân</title>
<style>
:root{
  --bg:#F3F5F8; --panel:#FFFFFF; --ink:#18212F; --ink2:#5E6B7D; --ink3:#8C97A7; --line:#DDE2E9; --line2:#EBEEF3;
  --pri:#1F5BB5; --pri-h:#184C99; --pri-bg:#EAF1FC; --pri-ink:#174A93;
  --head:#F7F9FB; --hover:#F2F6FD;
  --neg:#C2362B; --warn:#A8670A; --pos:#1E7A4F;
  --f-body:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;
}
*{box-sizing:border-box}
body{font:13.5px/1.5 var(--f-body);color:var(--ink);background:var(--bg);margin:0;padding:24px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:8px;margin-bottom:20px;box-shadow:0 1px 3px rgba(0,0,0,0.05)}
header{padding:14px 20px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between}
header h2{margin:0;font-size:16px;font-weight:600;color:var(--ink)}
.pad{padding:20px}
.step-card{border:1px solid #cbd5e1;border-radius:8px;padding:16px 20px;margin-bottom:20px;background:#fff}
.step-title{margin-top:0;margin-bottom:8px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px}
.step-num{background:var(--pri);color:#fff;width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700}
.muted{color:var(--ink2);font-size:12.5px}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:7px 16px;border-radius:6px;font-size:13px;font-weight:500;cursor:pointer;border:1px solid var(--line);background:#fff;color:var(--ink)}
.btn.pri{background:var(--pri);color:#fff;border-color:var(--pri)}
.btn.sm{padding:5px 12px;font-size:12.5px}
.form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:14px 0}
label{display:block;font-size:12.5px;font-weight:600;color:var(--ink2);margin-bottom:5px}
input,select{width:100%;height:34px;padding:4px 10px;border:1px solid var(--line);border-radius:6px;font-size:13.5px;background:#fff;color:var(--ink)}
select{appearance:auto}
table.g{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}
table.g th{background:var(--head);text-align:left;font-weight:600;color:var(--ink2);padding:10px 14px;border-bottom:1px solid var(--line)}
table.g td{padding:10px 14px;border-bottom:1px solid var(--line2);vertical-align:middle}
table.g tr:last-child td{border-bottom:0}
.badge{background:#e0f2fe;color:#0369a1;padding:2px 8px;border-radius:4px;font-size:11.5px;font-weight:600}
.neg-mark{color:var(--neg);font-weight:700}
.file-pill{display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;padding:4px 12px;border-radius:6px;font-weight:600;color:#0f172a}
</style>
</head>
<body>

<div class="panel">
  <header>
    <h2>Cài đặt → Mẫu nhập Excel (Tạo cấu hình mẫu mới)</h2>
    <div>
      <span class="badge" style="background:#e0f2fe;color:#0284c7;font-size:12px;padding:4px 10px">Chế độ đang dùng: Tự nhận diện (Mặc định)</span>
    </div>
  </header>
  <div class="pad">

    <!-- BƯỚC 1 -->
    <div class="step-card">
      <div class="step-title">
        <span class="step-num">1</span>
        <span>Bước 1: Chọn file mẫu & Dòng tiêu đề</span>
      </div>
      <p class="muted">Mở file Excel phiếu cân mẫu từ máy để đọc cấu trúc cột. File được xử lý ngay trong app và không lưu lên cơ sở dữ liệu.</p>
      
      <div style="display:flex;align-items:center;gap:12px;margin:12px 0 16px">
        <button class="btn pri sm">📁 Chọn file Excel mẫu…</button>
        <span class="file-pill">📄 PhieuCan_Mau_HungThinh_2026.xlsx</span>
        <span class="muted" style="color:#16a34a;font-weight:600">✓ Đã nạp thành công vào bộ nhớ</span>
      </div>

      <div class="form-grid">
        <div>
          <label>Chọn Sheet</label>
          <select><option selected>Sheet1 (Bảng tính chính)</option><option>Sheet2</option></select>
        </div>
        <div>
          <label>Dòng tiêu đề (Header row)</label>
          <input type="number" value="1" style="font-weight:600">
        </div>
        <div>
          <label>Đơn vị dự phòng</label>
          <select><option selected>kg (Kilôgam)</option><option>tấn</option></select>
        </div>
      </div>

      <div style="margin:10px 0 14px">
        <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-weight:normal;color:var(--ink)">
          <input type="checkbox" style="width:auto;height:auto">
          <span>Tiêu đề 2 dòng (gộp nội dung dòng 1 và dòng 2)</span>
        </label>
      </div>

      <div style="display:flex;gap:10px">
        <button class="btn sm">🔍 Đọc cấu trúc tiêu đề</button>
        <button class="btn sm pri" style="background:#0284c7;border-color:#0284c7">✨ Gợi ý ghép cột tự động</button>
      </div>

      <!-- BẢNG SOI CÁC DÒNG EXCEL THỰC TẾ -->
      <div style="margin-top:16px;border:1px solid #94a3b8;border-radius:8px;background:#f8fafc;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,0.05)">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px">
          <div style="font-size:13px;font-weight:700;color:#0f172a;display:flex;align-items:center;gap:6px">
            <span>📋 Bảng soi các dòng thực tế trong file Excel (Sheet: <b style="color:#0284c7">Báo cáo danh sách các lượt xe đ...</b>)</span>
          </div>
          <div style="font-size:12px;color:#0284c7;font-weight:600">
            💡 Mẹo: Bấm trực tiếp vào bất kỳ dòng nào bên dưới để chọn dòng đó làm Tiêu đề!
          </div>
        </div>
        <div style="max-height:260px;overflow:auto;background:#fff;border:1px solid #cbd5e1;border-radius:6px">
          <table class="g compact" style="font-size:12px;margin:0;width:100%;border-collapse:collapse">
            <thead>
              <tr style="position:sticky;top:0;z-index:3;background:#cbd5e1">
                <th style="padding:6px 10px;text-align:center;width:75px;border:1px solid #cbd5e1;color:#1e293b;font-weight:700">Dòng #</th>
                <th style="padding:6px 10px;text-align:center;width:130px;border:1px solid #cbd5e1;color:#1e293b;font-weight:700">Trạng thái / Chọn</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột A</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột B</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột C</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột D</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột E</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột F</th>
                <th style="padding:6px 10px;text-align:center;border:1px solid #cbd5e1;background:#e2e8f0;font-weight:700">Cột G</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="text-align:center;font-weight:700;border:1px solid #e2e8f0;background:#f8fafc">Dòng 1</td>
                <td style="text-align:center;border:1px solid #e2e8f0"><button class="btn xs" style="font-size:11px;padding:2px 7px">Chọn dòng này</button></td>
                <td colspan="7" style="border:1px solid #e2e8f0;font-weight:700;color:#1e293b">CÔNG TY CỔ PHẦN CÂN ĐIỆN TỬ - TRẠM CÂN TỰ ĐỘNG</td>
              </tr>
              <tr>
                <td style="text-align:center;font-weight:700;border:1px solid #e2e8f0;background:#f8fafc">Dòng 2</td>
                <td style="text-align:center;border:1px solid #e2e8f0"><button class="btn xs" style="font-size:11px;padding:2px 7px">Chọn dòng này</button></td>
                <td colspan="7" style="border:1px solid #e2e8f0;font-weight:700;color:#0284c7">BÁO CÁO DANH SÁCH CÁC LƯỢT XE ĐÃ CÂN</td>
              </tr>
              <tr style="background:#eff6ff;font-weight:700;border:2px solid #0284c7">
                <td style="text-align:center;font-weight:700;border:1px solid #e2e8f0;background:#dbeafe">Dòng 6</td>
                <td style="text-align:center;border:1px solid #e2e8f0"><span class="badge" style="background:#0284c7;color:#fff;font-weight:700;padding:2px 8px;border-radius:4px;font-size:11px">📌 DÒNG TIÊU ĐỀ</span></td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">STT</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">Số phiếu</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">Biển số</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">Ngày cân</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">Giờ cân</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">KL hàng</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;background:#e0f2fe;color:#0369a1">ĐVT</td>
              </tr>
              <tr>
                <td style="text-align:center;font-weight:700;border:1px solid #e2e8f0;background:#f8fafc">Dòng 7</td>
                <td style="text-align:center;border:1px solid #e2e8f0"><span style="color:#64748b;font-size:11px">Dữ liệu xe 1</span></td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">1</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">00124</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">43C-123.45</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">2026-11-25</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">07:30</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">24,500</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">kg</td>
              </tr>
              <tr>
                <td style="text-align:center;font-weight:700;border:1px solid #e2e8f0;background:#f8fafc">Dòng 8</td>
                <td style="text-align:center;border:1px solid #e2e8f0"><span style="color:#64748b;font-size:11px">Dữ liệu xe 2</span></td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">2</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">00125</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">92C-678.90</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">2026-11-25</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">08:15</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600">26,800</td>
                <td style="padding:5px 8px;border:1px solid #e2e8f0">kg</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div style="font-size:11.5px;color:#64748b;margin-top:6px;display:flex;justify-content:space-between">
          <span>Dòng được tô màu xanh 📌 là dòng tiêu đề đang được chọn. Bấm bất kỳ dòng nào để chọn nhanh dòng đó làm tiêu đề!</span>
          <span>22 cột trong Sheet</span>
        </div>
      </div>
    </div>

    <!-- BƯỚC 2 -->
    <div class="step-card">
      <div class="step-title">
        <span class="step-num">2</span>
        <span>Bước 2: Ghép cột từ file Excel mẫu</span>
      </div>
      <p class="muted">Ghép các trường dữ liệu chuẩn với tên cột trong file Excel. Yêu cầu tối thiểu: <b>Biển số xe</b>, <b>Ngày cân</b> và <b>Khối lượng hàng</b> (hoặc cả <b>Cân 1</b> và <b>Cân 2</b>).</p>

      <table class="g">
        <thead>
          <tr>
            <th style="width:240px">Trường dữ liệu chuẩn</th>
            <th style="width:340px">Cột trong file Excel mẫu</th>
            <th>Quy tắc & Ghi chú chuẩn hóa</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>Số phiếu cân</b></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Cột B: Số phiếu [VD: 00124]</option>
                <option>Cột C: Biển số [VD: 43C-123.45]</option>
                <option>Cột D: Ngày cân [VD: 2026-11-25]</option>
                <option>Cột F: KL hàng [VD: 24,500]</option>
              </select>
            </td>
            <td class="muted"><b>Giữ nguyên số 0 đầu</b> của mã phiếu (VD: 00123)</td>
          </tr>
          <tr>
            <td><b>Biển số xe</b> <span class="neg-mark">*</span></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Cột C: Biển số xe [VD: 43C-123.45]</option>
                <option>Cột B: Số phiếu [VD: 00124]</option>
                <option>Cột D: Ngày cân [VD: 2026-11-25]</option>
              </select>
            </td>
            <td class="muted"><b>Bắt buộc</b> — Dùng nhận diện xe và đối chiếu xuất nhập</td>
          </tr>
          <tr>
            <td><b>Ngày cân</b> <span class="neg-mark">*</span></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Cột D: Ngày cân [VD: 2026-11-25]</option>
                <option>Cột B: Số phiếu [VD: 00124]</option>
                <option>Cột E: Giờ cân [VD: 07:30]</option>
              </select>
            </td>
            <td class="muted"><b>Bắt buộc</b> — Tự động nhận diện chuẩn ISO YYYY-MM-DD</td>
          </tr>
          <tr>
            <td><b>Giờ cân</b></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Cột E: Giờ cân [VD: 07:30]</option>
                <option>— (Không dùng) —</option>
              </select>
            </td>
            <td class="muted">Giờ phút cân hàng (VD: 08:30)</td>
          </tr>
          <tr>
            <td><b>Ngày & Giờ (chung cột)</b></td>
            <td>
              <select>
                <option selected>— (Không dùng) —</option>
                <option>Thời gian</option>
              </select>
            </td>
            <td class="muted">Dùng khi file Excel gộp cả ngày và giờ vào chung 1 ô</td>
          </tr>
          <tr>
            <td><b>Khối lượng hàng</b> <span class="neg-mark">*</span></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>KL hàng (kg)</option>
                <option>Cân lần 1</option>
                <option>Cân lần 2</option>
              </select>
            </td>
            <td class="muted"><b>Bắt buộc</b> — <b>Chuẩn hóa về kg</b> (nếu ghi tấn tự động × 1.000)</td>
          </tr>
          <tr>
            <td><b>Cân lần 1 (Tổng xe)</b></td>
            <td>
              <select>
                <option selected>— (Không dùng) —</option>
                <option>Trọng lượng thô</option>
              </select>
            </td>
            <td class="muted">Dùng tính KL = |Cân 1 - Cân 2| khi file không có cột KL hàng</td>
          </tr>
          <tr>
            <td><b>Cân lần 2 (Tự trọng)</b></td>
            <td>
              <select>
                <option selected>— (Không dùng) —</option>
                <option>Tự trọng xe</option>
              </select>
            </td>
            <td class="muted">Dùng tính KL = |Cân 1 - Cân 2| khi file không có cột KL hàng</td>
          </tr>
          <tr>
            <td><b>Đơn vị tính</b></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>ĐVT</option>
                <option>— (Không dùng) —</option>
              </select>
            </td>
            <td class="muted">Nhận diện kg / tấn (nếu trống dùng đơn vị dự phòng)</td>
          </tr>
          <tr>
            <td><b>Kho hàng / Trạm</b></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Kho hàng</option>
                <option>— (Không dùng) —</option>
              </select>
            </td>
            <td class="muted">Tự động gán mã kho nhận hàng (VD: HAKDN)</td>
          </tr>
          <tr>
            <td><b>Ghi chú</b></td>
            <td>
              <select style="border-color:#0284c7;font-weight:600;color:#0284c7">
                <option selected>Ghi chú</option>
                <option>— (Không dùng) —</option>
              </select>
            </td>
            <td class="muted">Thông tin loại keo, khách hàng, ghi chú phiếu</td>
          </tr>
        </tbody>
      </table>
    </div>

  </div>
</div>

</body>
</html>`;

const renderHtmlPath = path.join(ROOT, 'docs', 'render-step1-2.html');
fs.writeFileSync(renderHtmlPath, html, 'utf8');

const fileUrl = 'file:///' + renderHtmlPath.replace(/\\/g, '/');
const artPath = path.join(ARTIFACT_DIR, 'screenshot-1-ghep-cot.png');
const docPath = path.join(DOCS_DIR, 'screenshot-1-ghep-cot.png');

console.log('Đang chụp ảnh Bước 1 và Bước 2 pixel-perfect...');
const args = [
  '--headless',
  '--disable-gpu',
  '--allow-file-access-from-files',
  '--window-size=1240,1180',
  `--screenshot=${artPath}`,
  fileUrl
];

spawnSync(CHROME_PATH, args, { stdio: 'inherit' });

if (fs.existsSync(artPath)) {
  fs.copyFileSync(artPath, docPath);
  const size = fs.statSync(artPath).size;
  console.log(`✓ Đã lưu thành công: ${artPath} (${(size / 1024).toFixed(1)} KB)`);
} else {
  console.error('✗ Không tạo được ảnh!');
}
