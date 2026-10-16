'use strict';
// Đọc chữ trong file PDF (chứng thư giám định) để đưa vào parseChungThu.
// Ghép các mảnh chữ theo dòng (cùng tọa độ y), sắp theo x.
let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}
async function pdfText(buf, { maxPages = 10 } = {}) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, disableFontFace: true, isEvalSupported: false }).promise;
  let out = '';
  const n = Math.min(doc.numPages, maxPages);
  for (let i = 1; i <= n; i++) {
    const pg = await doc.getPage(i);
    const tc = await pg.getTextContent();
    const vp = pg.getViewport({ scale: 1 });   // theo hướng hiển thị (trang xoay 90° vẫn ghép đúng dòng)
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const tr = pdfjs.Util.transform(vp.transform, it.transform), y = -tr[5], x = tr[4];
      let row = rows.find(r => Math.abs(r.y - y) <= 3);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) out += r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(' ').replace(/\s+/g, ' ').trim() + '\n';
  }
  await doc.destroy();
  return out;
}
module.exports = { pdfText };
