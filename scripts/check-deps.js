'use strict';
// Chạy trước npm test: báo rõ nếu chưa cài thư viện (zip mã nguồn không kèm node_modules).
const miss = [];
for (const m of ["sql.js", "pdfjs-dist", "tesseract.js"]) { try { require.resolve(m + (m === 'pdfjs-dist' ? '/package.json' : '')); } catch (e) { miss.push(m); } }
if (miss.length) {
  console.error('\nTHIẾU THƯ VIỆN: ' + miss.join(', ') + '\nChưa chạy "npm install" trong thư mục mã nguồn (file zip không kèm node_modules).\nChạy: npm install   rồi chạy lại: npm test\n');
  process.exit(1);
}
