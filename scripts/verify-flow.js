// scripts/verify-flow.js
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const HTML_FILE = path.join(ROOT, 'src', 'renderer', 'index.html');
const ARTIFACT_DIR = 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\8f158d52-3702-49c0-a10a-7d447f2d5375';
const DOCS_DIR = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
fs.mkdirSync(DOCS_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

let rawHtml = fs.readFileSync(HTML_FILE, 'utf8');

function buildHtmlForView(view) {
  let customStyle = '';
  if (view === 'ghep-cot') {
    // Ẩn panel danh sách trên để Bước 2 (Ghép cột) hiện ngay đầu màn hình
    customStyle = `<style>
      .panel:first-of-type { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(1) { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(3) { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(4) { display: none !important; }
    </style>`;
  } else if (view === 'doc-thu') {
    // Hiện Bước 3 (Đọc thử) ngay đầu màn hình
    customStyle = `<style>
      .panel:first-of-type { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(1) { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(2) { display: none !important; }
      #me_editor_panel .pad > div:nth-of-type(4) { display: none !important; }
    </style>`;
  } else if (view === 'mac-dinh') {
    // Hiện panel danh sách mẫu và trạng thái mặc định
    customStyle = `<style>
      #me_editor_panel { display: none !important; }
    </style>`;
  }

  // Tiêm dữ liệu mẫu vào ngay trước init()
  const patchCode = `
    location.hash = 'cai-dat?tab=mauexcel';
    CAIDAT.tab = 'mauexcel';
    const sampleTpl = {
      id: 'tpl_hungthinh',
      name: 'Mẫu Cân Nhà Cung Cấp Hưng Thịnh',
      headerRow: 1,
      isTwoRowHeader: false,
      fallbackUnit: 'kg',
      mapping: {
        soPhieu: 'Mã phiếu',
        bienSo: 'Biển số xe',
        ngay: 'Ngày cân',
        gio: 'Giờ cân',
        kl: 'KL hàng (kg)',
        kho: 'Kho hàng',
        ghiChu: 'Ghi chú'
      },
      updatedAt: '26/11/2026 14:30:00'
    };
    S.canTemplates = [sampleTpl];
    S.canDefaultTemplate = sampleTpl.id;

    ME_STATE.editingId = sampleTpl.id;
    ME_STATE.fileName = 'PhieuCan_Mau_HungThinh_2026.xlsx';
    ME_STATE.headerRow = 1;
    ME_STATE.isTwoRowHeader = false;
    ME_STATE.fallbackUnit = 'kg';
    ME_STATE.headers = ['Mã phiếu', 'Biển số xe', 'Ngày cân', 'Giờ cân', 'KL hàng (kg)', 'Kho hàng', 'Ghi chú'];
    ME_STATE.mapping = Object.assign({}, sampleTpl.mapping);
    ME_STATE.testResult = {
      ok: true,
      sheet: 'Sheet1',
      rows: [
        { soPhieu: '00123', bienSo: '43C-12345', ngay: '2026-11-26', gio: '08:30', can1: null, can2: null, kl: 25400, kho: 'HAKDN', ghiChu: 'Dăm gỗ keo' },
        { soPhieu: '00124', bienSo: '92H-67890', ngay: '2026-11-26', gio: '09:15', can1: null, can2: null, kl: 30100, kho: 'HAKDN', ghiChu: 'Dăm gỗ keo' },
        { soPhieu: '00125', bienSo: '76C-11223', ngay: '2026-11-26', gio: '10:00', can1: null, can2: null, kl: 18500, kho: 'HAKDN', ghiChu: 'Dăm gỗ keo' }
      ],
      totalKg: 74000,
      declaredTotalKg: 74000,
      diffTotalKg: 0,
      warnings: [
        { row: 14, excelRow: 14, msg: 'Dòng chữ ký và ban kiểm soát ở cuối bảng (đã tự động phát hiện và bỏ qua)' }
      ]
    };
    init();
  `;

  let html = rawHtml.replace('init();', patchCode);
  html = html.replace('</head>', customStyle + '</head>');
  return html;
}

const targets = [
  {
    name: 'screenshot-1-ghep-cot.png',
    view: 'ghep-cot',
    desc: '1. Mẫu đã ghép cột'
  },
  {
    name: 'screenshot-2-doc-thu.png',
    view: 'doc-thu',
    desc: '2. Kết quả đọc thử'
  },
  {
    name: 'screenshot-3-trang-thai-mac-dinh.png',
    view: 'mac-dinh',
    desc: '3. Trạng thái mặc định'
  }
];

for (const t of targets) {
  const htmlContent = buildHtmlForView(t.view);
  const tempHtmlFile = path.join(ROOT, 'docs', `temp-${t.view}.html`);
  fs.writeFileSync(tempHtmlFile, htmlContent, 'utf8');

  const fileUrl = 'file:///' + tempHtmlFile.replace(/\\/g, '/');
  const artPath = path.join(ARTIFACT_DIR, t.name);
  const docPath = path.join(DOCS_DIR, t.name);

  console.log(`Đang chụp ảnh: ${t.desc} -> ${t.name}`);

  const args = [
    '--headless',
    '--disable-gpu',
    '--allow-file-access-from-files',
    '--window-size=1280,950',
    `--screenshot=${artPath}`,
    fileUrl
  ];

  spawnSync(CHROME_PATH, args, { stdio: 'inherit' });

  if (fs.existsSync(artPath)) {
    fs.copyFileSync(artPath, docPath);
    console.log(`✓ Đã lưu: ${artPath} (${(fs.statSync(artPath).size / 1024).toFixed(1)} KB)`);
  } else {
    console.error(`✗ Không tạo được ảnh: ${artPath}`);
  }

  try { fs.unlinkSync(tempHtmlFile); } catch (e) {}
}

console.log('Hoàn thành chụp ảnh màn hình.');
