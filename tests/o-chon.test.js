'use strict';
// Ô chọn (<select>) phải tự cao theo nội dung: quy tắc chung height:32px cố định làm cắt chữ ở ô có đệm trên/dưới hoặc chữ lớn
// (vd hộp thoại "Tải phiếu cân lên app": "Tự nhận diện…", "Mẫu … (Dòng 9, kg)" mất phần chân chữ).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');

test('ô chọn: chiều cao tự động, tối thiểu 32px, đặt sau quy tắc chung của ô nhập', () => {
  const base = html.indexOf('input,select,textarea{border:1px solid var(--line3)');
  const rule = html.indexOf('select{height:auto;min-height:32px}');
  assert.ok(base > 0 && rule > base, 'thiếu quy tắc select{height:auto;min-height:32px} sau quy tắc chung');
});
