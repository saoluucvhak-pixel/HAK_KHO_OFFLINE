'use strict';
// Nhận dạng chữ (OCR) cho chứng thư scan, chạy hoàn toàn offline:
//  1) cửa sổ ẩn dùng pdfjs vẽ từng trang PDF ra ảnh;  2) tesseract.js (wasm) + dữ liệu tiếng Việt đi kèm đọc chữ từ ảnh.
const path = require('path');
const unpacked = p => p.replace(/app\.asar(?![.\w])/, 'app.asar.unpacked');
let workerP = null;
function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker } = require('tesseract.js');
      const tjs = path.dirname(require.resolve('tesseract.js/package.json'));
      const core = path.dirname(require.resolve('tesseract.js-core/package.json'));
      // tesseract.js tự chọn một trong 4 biến thể lõi theo CPU: thiếu file nào thì báo lỗi rõ ràng thay vì để luồng nền sập
      const fs = require('fs'), thieu = ['tesseract-core', 'tesseract-core-simd', 'tesseract-core-lstm', 'tesseract-core-simd-lstm'].filter(n => !fs.existsSync(unpacked(path.join(core, n + '.js'))) || !fs.existsSync(unpacked(path.join(core, n + '.wasm'))));
      if (thieu.length) throw new Error('Bộ cài thiếu thành phần nhận dạng chữ: ' + thieu.join(', '));
      return createWorker('vie', 1, {
        workerPath: unpacked(path.join(__dirname, 'ocr', 'tess-worker.js')),
        corePath: unpacked(core),
        langPath: unpacked(path.join(__dirname, 'ocr', 'lang')),
        gzip: true, cacheMethod: 'none', logger: () => {},
      });
    })();
    workerP.catch(() => { workerP = null; });
  }
  return workerP;
}
async function ocrImage(buf) {
  const w = await getWorker();
  const { data } = await w.recognize(buf);
  return { text: data.text || '', conf: data.confidence || 0 };
}
let rwin = null, idleT = null;
async function rasterWindow() {
  const { BrowserWindow } = require('electron');
  if (idleT) { clearTimeout(idleT); idleT = null; }
  if (rwin && !rwin.isDestroyed()) return rwin;
  rwin = new BrowserWindow({ show: false, width: 1000, height: 800, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  await rwin.loadFile(path.join(__dirname, 'ocr', 'raster.html'));
  for (let i = 0; i < 50 && !(await rwin.webContents.executeJavaScript('window.__ready === true')); i++) await new Promise(r => setTimeout(r, 100));
  return rwin;
}
async function rasterOpen(pdfBuf) {
  const win = await rasterWindow();
  const n = await win.webContents.executeJavaScript(`window.loadPdf(${JSON.stringify(pdfBuf.toString('base64'))})`);
  return {
    pages: n,
    async page(i, rot) { const u = await win.webContents.executeJavaScript(`window.renderPage(${i}, 2.5, ${rot || 0})`); return Buffer.from(u.split(',')[1], 'base64'); },
    close() { idleT = setTimeout(() => { try { if (rwin && !rwin.isDestroyed()) rwin.destroy(); } catch (e) { /* đã đóng */ } rwin = null; }, 60000); },   // giữ cửa sổ ẩn 1 phút cho lần đọc kế tiếp
  };
}
// Nhìn có giống chứng thư không (để chọn hướng xoay đúng): đếm các từ khóa quen thuộc
const score = t => { const n = String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return (n.match(/khoi\s*l|giam\s*d|tan\s*(tu|kh)|d?o\s*am|kho\s*:|vinacontrol|ten\s*tau|mua\s*hang/g) || []).length; };
// Cửa sổ raster và tài liệu PDF đang nạp là dùng chung: các lần đọc xếp hàng, tránh 2 file ghi đè nhau khi bấm liên tiếp
let queue = Promise.resolve();
function serial(fn) { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; }
// Trả { text, score, pages (tổng số trang), read (số trang đã đọc), conf (độ tin cậy trung bình %) }
function ocrPdf(pdfBuf, { maxPages = 3, onProgress } = {}) {
  return serial(async () => {
    const r = await rasterOpen(pdfBuf);
    try {
      let out = '', best = 0; const confs = [];
      const n = Math.min(r.pages, maxPages);
      for (let i = 1; i <= n; i++) {
        if (onProgress) onProgress(`Đang nhận dạng chữ trang ${i}/${n}…`);
        let bestT = null, bestS = -1, bestC = 0;
        for (const rot of [0, 90, 270, 180]) {
          const o = await ocrImage(await r.page(i, rot)), s = score(o.text);
          if (s > bestS) { bestS = s; bestT = o.text; bestC = o.conf; }
          if (s >= 6) break;   // đủ từ khóa → đúng hướng, khỏi thử hướng khác
        }
        out += bestT + '\n'; best = Math.max(best, bestS); confs.push(bestC);
      }
      const conf = confs.length ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length) : 0;
      return { text: out, score: best, pages: r.pages, read: n, conf };
    } finally { r.close(); }
  });
}
async function shutdown() {
  if (idleT) clearTimeout(idleT); try { if (rwin && !rwin.isDestroyed()) rwin.destroy(); } catch (e) { /* bỏ qua */ } rwin = null; if (workerP) { try { const w = await workerP; await w.terminate(); } catch (e) { /* bỏ qua */ } workerP = null; } }
module.exports = { ocrPdf, ocrImage, shutdown, score };
