'use strict';
// Công cụ cấp phép là bản sao GHIM của bản gốc trong HAK_BAOCAONGAY (licensing/capphep-nguon.json).
// Sửa tay tại đây làm lệch mã băm → test báo. Bản trong tests/fixtures phải trùng bản đóng gói để test đối chiếu chạy đúng công cụ thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
// Mã băm tính trên nội dung đổi CRLF về LF: git trên Windows (core.autocrlf) có thể chép tệp ra với CRLF.
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

test('HAK-CapPhep.html đúng bản gốc đã ghim, bản trong tests/fixtures trùng bản đóng gói', () => {
  const pin = JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'capphep-nguon.json'), 'utf8'));
  assert.match(pin.sha256, /^[0-9a-f]{64}$/);
  assert.equal(pin.repoGoc, 'saoluucvhak-pixel/HAK_BAOCAONGAY');
  assert.equal(sha(path.join(ROOT, 'licensing', 'HAK-CapPhep.html')), pin.sha256, 'licensing/HAK-CapPhep.html khác bản gốc đã ghim');
  assert.equal(sha(path.join(__dirname, 'fixtures', 'HAK-CapPhep.html')), pin.sha256, 'tests/fixtures/HAK-CapPhep.html khác bản gốc đã ghim');
});

test('Công cụ gốc có Kho dăm keo trong danh mục được cấp phép', () => {
  const html = fs.readFileSync(path.join(ROOT, 'licensing', 'HAK-CapPhep.html'), 'utf8');
  const m = html.match(/const approvedProducts = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(m, 'không tìm thấy danh mục approvedProducts');
  const product = JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'license-config.json'), 'utf8')).product;
  assert.ok(m[1].includes(`'${product}'`), `${product} chưa có trong danh mục của công cụ cấp phép`);
});
