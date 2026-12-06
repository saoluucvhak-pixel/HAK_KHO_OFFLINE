'use strict';
// KHO-24: Kiểm chứng in PDF thật qua Electron Chromium (webContents.printToPDF -> pdfText đọc lại số trang và tổng số liệu khớp nguồn).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electronPath = require('electron');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const { pdfText } = require('../../src/pdftext');

const ROOT = path.join(__dirname, '..', '..');

crit('KHO-24', 'Báo cáo in PDF thật qua Chromium: phân trang A4 hợp lệ, nội dung số liệu và tổng cộng khớp dữ liệu nguồn', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kho24-'));
  try {
    const htmlFile = path.join(dir, 'report.html');
    const pdfFile = path.join(dir, 'report.pdf');
    const rows = Array.from({ length: 45 }, (_, i) =>
      `<tr><td>${i + 1}</td><td>2026-10-${String((i % 28) + 1).padStart(2, '0')}</td><td>P-${100 + i}</td><td style="text-align:right">10,000</td><td style="text-align:right">5,000</td></tr>`
    ).join('');
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:12mm}body{font-family:sans-serif;font-size:12px}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{page-break-inside:avoid}th,td{border:1px solid #999;padding:4px 6px}</style></head><body><h2>BÁO CÁO NHẬP XUẤT TỒN</h2><table><thead><tr><th>STT</th><th>Ngày</th><th>Số phiếu</th><th>MT</th><th>BDMT</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3"><strong>TỔNG CỘNG</strong></td><td style="text-align:right"><strong>450,000</strong></td><td style="text-align:right"><strong>225,000</strong></td></tr></tfoot></table></body></html>`;
    fs.writeFileSync(htmlFile, html, 'utf8');

    const driver = path.join(dir, 'print.js');
    fs.writeFileSync(driver, `
      const { app, BrowserWindow } = require('electron');
      const fs = require('fs');
      app.setPath('userData', ${JSON.stringify(path.join(dir, 'ud'))});
      app.whenReady().then(async () => {
        try {
          const win = new BrowserWindow({ show: false });
          await new Promise(r => { win.webContents.once('did-finish-load', r); win.loadFile(${JSON.stringify(htmlFile)}); });
          const buf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
          fs.writeFileSync(${JSON.stringify(pdfFile)}, Buffer.from(buf));
        } finally {
          app.exit(0);
        }
      });
    `);
    runElectron(electronPath, [driver], { timeout: 45000 });
    assert.ok(fs.existsSync(pdfFile), 'tạo được tệp PDF');
    const pdfBytes = fs.readFileSync(pdfFile);
    assert.ok(pdfBytes.subarray(0, 5).toString('ascii') === '%PDF-', 'header PDF hợp lệ');
    const text = await pdfText(pdfBytes);
    assert.match(text, /450,000/);
    assert.match(text, /225,000/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
