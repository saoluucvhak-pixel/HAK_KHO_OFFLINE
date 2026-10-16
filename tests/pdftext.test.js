'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pdfText } = require('../src/pdftext');

// PDF tối thiểu, một trang, có một dòng chữ Helvetica (dùng để kiểm tra bộ đọc, không phải chứng thư thật)
function miniPdf(line) {
  const stream = `BT /F1 12 Tf 50 740 Td (${line}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

test('pdfText: đọc được chữ trong PDF', async () => {
  const t = await pdfText(miniPdf('Khoi luong 1234,50 TAN TUOI'));
  assert.match(t, /Khoi luong 1234,50 TAN TUOI/);
});

test('pdfText: file không phải PDF thì báo lỗi, không treo', async () => {
  await assert.rejects(pdfText(Buffer.from('không phải pdf')));
});

test('pdfText: trang xoay 90° vẫn ghép đúng dòng (chứng thư thật bị xoay)', async () => {
  const stream = 'BT /F1 12 Tf 50 740 Td (Ket qua 14.121,36 TAN TUOI) Tj ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Rotate 90 /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length; pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  assert.match(await pdfText(Buffer.from(pdf, 'latin1')), /Ket qua 14\.121,36 TAN TUOI/);
});
