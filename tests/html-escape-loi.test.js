// Bảo vệ: thông báo lỗi trong hộp thoại có chứa mã / số người dùng gõ phải được escape trước khi đưa vào innerHTML – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../renderer-src/modules');
test('không đưa chuỗi lỗi chưa escape vào class="msg err"', () => {
  const bad = [];
  fs.readdirSync(dir).filter(f => f.endsWith('.js')).forEach(f => {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((ln, i) => {
      if (/class=\\?"msg err\\?">\$\{(err|e|err\.join\([^)]*\))\}/.test(ln)) bad.push(`${f}:${i + 1}`);
    });
  });
  assert.deepEqual(bad, [], 'còn chỗ chưa escape: ' + bad.join(', '));
});
test('mã lô gõ có ký tự HTML được escape trong thông báo lỗi', () => {
  const src = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
  const esc = new Function(src.split('\n').find(l => l.startsWith('const esc =')) + '\nreturn esc')();
  const out = esc('Mã lô "><img src=x onerror=1> đã có.');
  assert.ok(!out.includes('<img'), out); assert.ok(out.includes('&lt;img'), out);
});
