// Ghép giao diện thành một file src/renderer/index.html
// Chạy: npm run build:renderer   (tự chạy trước npm start / npm run dist)
const fs = require('fs'), path = require('path');
const { marked } = require('marked');
const ROOT = path.join(__dirname, '..'), R = path.join(ROOT, 'renderer-src');
const rd = f => fs.readFileSync(f, 'utf8');
const esc = s => s.replace(/<\/script/gi, '<\\/script');

const xlsx = esc(rd(require.resolve('xlsx/dist/xlsx.full.min.js')));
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
put('/*__SMART_FILTER_CSS__*/', rd(path.join(R, 'warehouse-ui.css')));
put('/*__SMART_FILTER_CORE__*/', rd(path.join(R, 'smart-filter-core.js')));
put('/*__FILTER_POPOVER__*/', rd(path.join(R, 'filter-popover.js')));
put('/*__SMART_FILTER_UI__*/', rd(path.join(R, 'smart-filter-ui.js')));
put('/*__WAREHOUSE_FILTER__*/', rd(path.join(R, 'warehouse-filter.js')));
put('/*__ENGINE__*/', rd(path.join(R, 'engine.js'))); put('/*__APP__*/', rd(path.join(R, 'app.js')));
fs.mkdirSync(path.join(ROOT, 'src', 'renderer'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), html);
console.log('Đã tạo src/renderer/index.html (' + (html.length / 1e6).toFixed(2) + ' MB)');
