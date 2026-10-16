// Cửa sổ ẩn: vẽ trang PDF ra ảnh PNG để nhận dạng chữ (OCR). Không đọc mạng, không lưu gì.
import * as pdfjs from '../../node_modules/pdfjs-dist/legacy/build/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).href;
let doc = null;
window.loadPdf = async b64 => {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  doc = await pdfjs.getDocument({ data: u8, isEvalSupported: false, useSystemFonts: true }).promise;
  return doc.numPages;
};
window.renderPage = async (n, scale, extraRot) => {
  const pg = await doc.getPage(n);
  const vp = pg.getViewport({ scale, rotation: ((pg.rotate || 0) + (extraRot || 0)) % 360 });
  const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: g, viewport: vp }).promise;
  return c.toDataURL('image/png');
};
window.__ready = true;
