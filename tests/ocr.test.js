// Kiểm thử phần thuần của OCR (không cần Electron/tesseract): nhận diện chứng thư theo từ khóa
const test = require('node:test'), assert = require('node:assert/strict');
const { score } = require('../src/ocr.js');

test('score: nhận ra chứng thư có dấu và không dấu', () => {
  assert.ok(score('Khối lượng khô: 12,3 · Giám định Vinacontrol') >= 3);
  assert.ok(score('Khoi luong kho 12,3 Tan tu 0,4') >= 2);
});
test('score: văn bản không liên quan hoặc rỗng không được coi là chứng thư', () => {
  assert.equal(score(''), 0);
  assert.equal(score('Hóa đơn bán hàng số 123'), 0);
});
