'use strict';
// KHO-24: Kiểm chứng in PDF thật qua Electron Chromium từ reportHtml(m) thật (bao-cao-in.js):
// webContents.printToPDF -> pdfjs-dist xác nhận >= 2 trang A4 + pdfText đọc lại tiêu đề, số liệu và tổng cộng khớp dữ liệu nguồn.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const electronPath = require('electron');
const ExcelJS = require('exceljs');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const { pdfText } = require('../../src/pdftext');
const E = require('../../renderer-src/engine');
const AH = require('../fixtures/kho-synth/app-harness');

const ROOT = path.join(__dirname, '..', '..');

async function countPdfPages(buf) {
  const modPath = path.join(ROOT, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs');
  const pdfjs = await import(pathToFileURL(modPath).href);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  try {
    return doc.numPages;
  } finally {
    await doc.destroy();
  }
}

crit('KHO-24', 'Báo cáo in PDF thật từ reportHtml(m): phân trang A4 >= 2 trang, tiêu đề/số liệu/tổng cộng khớp nguồn', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kho24-'));
  try {
    const phieu = [];
    const khos = [];
    for (let k = 1; k <= 60; k++) {
      const ma = `K${String(k).padStart(2, '0')}`;
      khos.push({ ma, ten: `Kho ${k}` });
    }
    for (let i = 0; i < 90; i++) {
      const day = String((i % 28) + 1).padStart(2, '0');
      phieu.push({
        id: `P-${1000 + i}`,
        loai: 'TT',
        ngay: `2026-10-${day}`,
        dot: 'D1',
        hinhThuc: 'MUA_KHO',
        kho: khos[i % 60].ma,
        xe: `43C-${100 + i}`,
        mt: 10,
        bdmt: 4.8,
        doKho: 48,
        tienHang: 1000000,
      });
    }
    const S = {
      congTy: { ten: 'CÔNG TY KHO HAK THỬ PDF', diaChi: '123 Lê Duẩn, Đà Nẵng', mst: '0401447476', noiLap: 'Đà Nẵng' },
      cty: { ten: 'CÔNG TY KHO HAK THỬ PDF', diaChi: '123 Lê Duẩn, Đà Nẵng', mst: '0401447476', noiLap: 'Đà Nẵng' },
      cfg: Object.assign({}, E.DEFAULT_CFG),
      danhMuc: { kho: khos },
      phieu,
      tieuHao: [],
      canXe: [],
      kiemKe: [],
      snapshots: [],
      log: [],
    };
    const B = AH.baoCaoEnv(S, ExcelJS);
    const m = B.model({ kind: 'nxt' });
    assert.ok(m.rows.length >= 60, `kỳ vọng >= 60 dòng báo cáo, thực tế ${m.rows.length}`);
    const html = B.html(m);
    assert.match(html, /@page\{size:A4 (portrait|landscape);margin:/);
    assert.match(html, /thead\{display:table-header-group\}/);

    const htmlFile = path.join(dir, 'report.html');
    const pdfFile = path.join(dir, 'report.pdf');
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
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-', 'header PDF hợp lệ');

    const numPages = await countPdfPages(pdfBytes);
    assert.ok(numPages >= 2, `kỳ vọng PDF nhiều trang (>= 2), thực tế ${numPages} trang`);

    const norm = (await pdfText(pdfBytes)).replace(/\s+/g, ' ');
    assert.ok(norm.includes(m.cty.mst), 'PDF chứa MST: ' + norm.slice(0, 200));
    assert.ok(norm.includes(m.cty.ten), 'PDF chứa tên công ty: ' + norm.slice(0, 200));
    const totRows = m.rows.filter(r => r.kind === 'total');
    assert.equal(totRows.length, 60, '60 kho, mỗi kho có dòng tồn cuối');
    assert.ok(norm.includes(E.fmt(totRows[0].cells[3], 2)), 'PDF chứa tồn cuối MT khớp mô hình: ' + E.fmt(totRows[0].cells[3], 2));
    assert.ok(norm.includes(E.fmt(totRows[0].cells[5], 2)), 'PDF chứa tồn cuối BDMT khớp mô hình: ' + E.fmt(totRows[0].cells[5], 2));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
