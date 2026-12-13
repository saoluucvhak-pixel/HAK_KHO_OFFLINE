// Ghép giao diện thành một file src/renderer/index.html
// Chạy: npm run build:renderer   (tự chạy trước npm start / npm run dist)
const fs = require('fs'), path = require('path');
const { marked } = require('marked');
const ROOT = path.join(__dirname, '..'), R = path.join(ROOT, 'renderer-src');
const rd = f => fs.readFileSync(f, 'utf8');
const esc = s => s.replace(/<\/script/gi, '<\\/script');
// app.js có thể chứa dấu /*__MODULE:ten__*/ – thay bằng renderer-src/modules/ten.js (đúng vị trí, cùng phạm vi).
// Xuất ra để test dùng cùng một nguồn đã ghép (tests đọc mã giao diện qua assembleApp, không đọc app.js rời).
function assembleApp(R) {
  // một lượt: mô-đun không chứa dấu ghép (dòng đầu mỗi mô-đun chỉ là chú thích «MODULE:ten»)
  return fs.readFileSync(path.join(R, 'app.js'), 'utf8').replace(/\/\*__MODULE:([\w-]+)__\*\//g, (m, n) => { const f = path.join(R, 'modules', n + '.js'); if (!fs.existsSync(f)) throw new Error('Thiếu mô-đun ' + n); return fs.readFileSync(f, 'utf8').replace(/\n$/, ''); });
}
module.exports = { assembleApp };
if (require.main === module) {
  // SheetJS 0.20.3 đóng gói cố định ở vendor/sheetjs (npm chỉ có 0.18.5 có lỗ hổng). Kiểm SHA-256; sai / thiếu → dừng, không lấy bản khác thay thế.
  const XLSX_SHA256 = 'cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41';
  const xlsxFile = path.join(ROOT, 'vendor', 'sheetjs', 'xlsx.full.min.js');
  if (!fs.existsSync(xlsxFile)) throw new Error('Thiếu ' + path.relative(ROOT, xlsxFile) + ' (SheetJS 0.20.3) – không dựng bản.');
  const xlsxBuf = fs.readFileSync(xlsxFile), xlsxHash = require('crypto').createHash('sha256').update(xlsxBuf).digest('hex');
  if (xlsxHash !== XLSX_SHA256) throw new Error('SheetJS sai SHA-256 (' + xlsxHash + ') – không dựng bản.');
  const xlsx = esc(xlsxBuf.toString('utf8'));
  const exceljs = esc(rd(require.resolve('exceljs/dist/exceljs.min.js')));

  // Hướng dẫn sử dụng (Markdown → HTML, nhúng hình)
  const IMGS = {
    'Màn hình Tổng quan': 'tongquan', 'Phiếu theo nghiệp vụ': 'khoi', 'Lưới Tất cả phiếu': 'luoi',
    'Sổ mượn / trả / trao đổi': 'somuon', 'Chốt kho và lô đã đóng': 'donglo', 'Kiểm tra tồn kho': 'kiemtra',
  };
  let hd = marked.parse(rd(path.join(R, 'huong_dan.md')));
  hd = hd.replace(/(?:<p>)?(?:&amp;#91;|&#91;|\[)image: (.*?)\\?\](?:<\/p>)?/g, (m, alt) => {
    const k = IMGS[alt.replace(/\\$/, '').trim()]; if (!k) return '';
    if (!fs.existsSync(path.join(R, `hd_${k}.jpg`))) return `<figure><figcaption>${alt} (ảnh số liệu nội bộ đã lược bỏ)</figcaption></figure>`;
    const b64 = fs.readFileSync(path.join(R, `hd_${k}.jpg`)).toString('base64');
    return `<figure><img alt="${alt}" src="data:image/jpeg;base64,${b64}"><figcaption>${alt}</figcaption></figure>`;
  });
  const HD = 'window.HUONG_DAN_HTML=' + JSON.stringify(hd).replace(/<\//g, '<\\/') + ';';

  let html = rd(path.join(R, 'shell.html'));
  const put = (tag, val) => { html = html.split(tag).join(val); };
  put('/*__HUONGDAN__*/', HD); put('/*__EXCELJS__*/', exceljs); put('/*__XLSX__*/', xlsx);
  put('/*__SMARTFILTER__*/', rd(path.join(R, 'smart-filter.js'))); put('/*__ENGINE__*/', rd(path.join(R, 'engine.js'))); put('/*__SYNC__*/', rd(path.join(R, 'sync.js'))); put('/*__SAOLUU__*/', rd(path.join(R, 'saoluu-kiem.js'))); const appSrc = assembleApp(R);
  put('/*__APP__*/', appSrc);
  // Ảnh nền theme Kính: JPEG nhúng thẳng (data URI) để dùng ngoại tuyến; 2 bộ ảnh (keo, thung) × 3 tông; thiếu file thì để trống → CSS dùng màu nền dự phòng
  for (const bo of ['keo', 'thung']) for (const k of ['suong', 'luc', 'dem']) {
    const f = path.join(R, 'assets', `kinh-${bo}-${k}.jpg`);
    put(`/*__KINH_BG_${bo.toUpperCase()}_${k.toUpperCase()}__*/`, fs.existsSync(f) ? `url("data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}")` : '');
  }
  fs.mkdirSync(path.join(ROOT, 'src', 'renderer'), { recursive: true });
  try { require('./make-webapp-assets'); } catch (e) { /* bỏ qua nếu không có make-webapp-assets */ }
  fs.writeFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), html.replace(/\r\n/g, '\n'));
  console.log('Đã tạo src/renderer/index.html (' + (html.length / 1e6).toFixed(2) + ' MB)');
}
