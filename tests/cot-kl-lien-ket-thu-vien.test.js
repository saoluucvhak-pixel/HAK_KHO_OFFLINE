// tests/cot-kl-lien-ket-thu-vien.test.js
// 1) Nhận diện cột khối lượng khi nhập phiếu cân đọc số kiểu Việt Nam bằng toNum(v, true).
// 2) Liên kết ngoài chỉ mở https://, giao thức khác bị từ chối và ghi nhật ký.
// 3) overrides trong package.json giữ các thư viện dựng ở bản đã vá.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const E = require('../renderer-src/engine.js');
const LK = require('../src/lien-ket-ngoai.js');
const ROOT = path.join(__dirname, '..');

const cot = (header, samples) => ({ header, samples });
const goiY = cols => E.suggestCanMapping(cols.map(c => c.header), cols);

test('toNum(v, true): các dạng số khối lượng', () => {
  assert.equal(E.toNum('12.340', true), 12340);
  assert.equal(E.toNum('12,34', true), 12.34);
  assert.equal(E.toNum('1.234.567', true), 1234567);
  assert.equal(E.toNum('12340', true), 12340);
  assert.equal(E.toNum('', true), null);
  assert.equal(E.toNum('   ', true), null);
  assert.equal(E.toNum('abc', true), null);
  assert.equal(E.toNum('kg', true), null);
});

test('Gợi ý cột: "12.340" được nhận là cột khối lượng (trước đây bị đọc thành 12,34)', () => {
  const m = goiY([cot('Cột A', ['00125']), cot('Cột B', ['12.340', '9.875'])]);
  assert.equal(m.kl, 'Cột B');
});

test('Gợi ý cột: "12340" vẫn nhận; "12,34", "1.234.567", ô trống và chữ không phải khối lượng', () => {
  assert.equal(goiY([cot('Cột B', ['12340'])]).kl, 'Cột B');
  assert.ok(!goiY([cot('Cột B', ['12,34'])]).kl, '12,34 kg nằm ngoài 500–150000 (bản cũ bỏ dấu phẩy thành 1234 và nhận nhầm)');
  assert.ok(!goiY([cot('Cột B', ['1.234.567'])]).kl, 'quá 150 tấn không phải một xe');
  assert.ok(!goiY([cot('Cột B', ['']), cot('Cột C', ['xe tải'])]).kl);
});

test('Gợi ý cột: ba cột số kiểu Việt Nam → cân lần 1, lần 2, khối lượng', () => {
  const m = goiY([cot('Cột A', ['42.300']), cot('Cột B', ['12.340']), cot('Cột C', ['29.960'])]);
  assert.equal(m.can1, 'Cột A'); assert.equal(m.can2, 'Cột B'); assert.equal(m.kl, 'Cột C');
});

test('Gợi ý cột qua inspectCanWorkbookStructure với ô văn bản "12.340" (file Excel thật)', () => {
  const XLSX = require('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([['Số phiếu', 'Biển số', 'Ngày', 'Cột lạ'], ['00125', '43C-12345', '2026-11-20', '12.340'], ['00126', '92H-67890', '2026-11-20', '9.875']]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const st = E.inspectCanWorkbookStructure(XLSX.read(buf, { type: 'buffer' }), XLSX, { headerRow: 1 });
  assert.equal(st.suggestedMapping.kl, 'Cột lạ');
});

test('engine.js: nhận diện cột khối lượng dùng toNum, không còn chỉ bỏ dấu phẩy', () => {
  const src = fs.readFileSync(path.join(ROOT, 'renderer-src/engine.js'), 'utf8');
  const i = src.indexOf('// Soi Khối lượng hàng'), doan = src.slice(i, i + 700);
  assert.match(doan, /toNum\(v, true\)/);
  assert.ok(!/Number\(String\(v\)\.replace\(\/,\/g/.test(doan));
});

test('Liên kết ngoài: chỉ https:// được mở', () => {
  assert.equal(LK.kiemTraLienKetNgoai('https://script.google.com/macros/s/abc/exec?x=1').mo, true);
  for (const u of ['http://example.com', 'HTTP://example.com', 'file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'mailto:a@b.vn',
    'smb://10.0.0.1/share', 'ms-msdt:/id', 'data:text/html,<b>x</b>', 'https://user:pass@example.com', 'không phải url']) {
    const kq = LK.kiemTraLienKetNgoai(u);
    assert.equal(kq.mo, false, u); assert.equal(kq.ghiLog, true, u);
  }
  assert.deepEqual([LK.kiemTraLienKetNgoai('about:blank').ghiLog, LK.kiemTraLienKetNgoai('').ghiLog], [false, false]);
});

test('Liên kết ngoài: handler luôn deny, mở https qua openExternal, ghi nhật ký giao thức khác (ẩn tham số)', () => {
  const mo = [], log = [];
  const deps = { openExternal: u => { mo.push(u); return Promise.resolve(); }, ghiLoi: e => log.push(String(e)) };
  assert.deepEqual(LK.xuLyMoCuaSo('https://hak.vn/a', deps), { action: 'deny' });
  assert.deepEqual(LK.xuLyMoCuaSo('http://hak.vn/b?matKhau=1', deps), { action: 'deny' });
  assert.deepEqual(LK.xuLyMoCuaSo('about:blank', deps), { action: 'deny' });
  assert.deepEqual(mo, ['https://hak.vn/a']);
  assert.equal(log.length, 1);
  assert.match(log[0], /http: không được phép.*http:\/\/hak\.vn\/b$/);
  assert.ok(!log[0].includes('matKhau'));
});

test('main.js dùng bộ lọc liên kết ngoài, không còn /^https?:/', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(src, /setWindowOpenHandler\(\(\{ url \}\) => xuLyMoCuaSo\(url, \{ openExternal: u => shell\.openExternal\(u\), ghiLoi \}\)\)/);
  assert.ok(!/\^https\?:/.test(src));
});

test('package.json: overrides giữ thư viện dựng ở bản đã vá', () => {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const o = p.overrides || {};
  assert.equal(o.unzipper, '^0.12.5'); assert.equal(o.tar, '^8.1.5'); assert.equal(o.glob, '^14.0.8');
  assert.equal(o['cross-spawn'], '^7.1.2'); assert.equal(o.uuid, '^11.1.1');
  assert.equal(o['app-builder-lib'].minimatch, '^11.0.11'); assert.equal(o['@electron/universal'].minimatch, '^11.0.11');
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).packages;
  const ver = k => (lock['node_modules/' + k] || {}).version || '';
  const ge = (v, min) => { const a = v.split('.').map(Number), b = min.split('.').map(Number); for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i]; } return true; };
  assert.ok(ge(ver('tar'), '8.1.5'), 'tar ' + ver('tar'));
  assert.ok(ge(ver('unzipper'), '0.12.5'), 'unzipper ' + ver('unzipper'));
  assert.ok(ge(ver('glob'), '14.0.8'), 'glob ' + ver('glob'));
  assert.ok(ge(ver('minimatch'), '11.0.11'), 'minimatch ' + ver('minimatch'));
  for (const k of Object.keys(lock)) { if (/(^|\/)node_modules\/(tar|unzipper)$/.test(k)) assert.ok(ge(lock[k].version, k.endsWith('tar') ? '8.1.5' : '0.12.5'), k); }
});
