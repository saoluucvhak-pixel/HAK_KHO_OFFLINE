// Kiểm thử theme Kính (Sương / Lục / Đêm): token màu đạt WCAG AA, ảnh nền nhúng sẵn, giữ các bảng màu cũ, có dự phòng khi thiếu blur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');

const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function tokens(selector) {
  // một selector có thể xuất hiện ở nhiều quy tắc (vd quy tắc chọn ảnh nền + quy tắc màu): lấy quy tắc có bảng màu
  let from = 0;
  for (;;) {
    const i = html.indexOf(selector + '{', from); assert.ok(i >= 0, 'thiếu ' + selector);
    const body = html.slice(i + selector.length + 1, html.indexOf('}', i));
    if (/--panel:/.test(body)) return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)].map(m => [m[1], '#' + (m[2].length === 3 ? [...m[2]].map(c => c + c).join('') : m[2])]));
    from = i + 1;
  }
}
const SETS = ['suong', 'luc'].flatMap(k => [[`html[data-skin="${k}"]`, k + ' sáng'], [`html[data-skin="${k}"][data-theme="dark"]`, k + ' tối']]).concat([['html[data-skin="dem"],html[data-skin="dem"][data-theme="dark"]', 'dem']]);

for (const [sel, ten] of SETS) {
  test(`Kính ${ten}: chữ và nút đạt tương phản AA (≥ 4,5:1)`, () => {
    const t = tokens(sel.startsWith('html[data-skin="dem"],') ? 'html[data-skin="dem"],html[data-skin="dem"][data-theme="dark"]' : sel);
    for (const [fg, bg] of [['ink', 'panel'], ['ink2', 'panel'], ['ink3', 'panel'], ['ink2', 'bg'], ['ink', 'head'], ['ink2', 'head'], ['on-pri', 'pri'], ['on-pri', 'pri-h'], ['pri-ink', 'panel'], ['side-ink', 'glass-solid'], ['nav-hi-ink', 'nav-hi'], ['ink2', 'glass-solid']]) {
      assert.ok(t[fg] && t[bg], `${ten}: thiếu token ${fg}/${bg}`);
      assert.ok(cr(t[fg], t[bg]) >= 4.5, `${ten}: ${fg} trên ${bg} = ${cr(t[fg], t[bg]).toFixed(2)}`);
    }
  });
}
test('Kính: đúng màu nút chính theo yêu cầu', () => {
  assert.equal(tokens('html[data-skin="suong"]').pri.toLowerCase(), '#175c9c');
  assert.equal(tokens('html[data-skin="luc"]').pri.toLowerCase(), '#20653e');
  const d = tokens('html[data-skin="dem"],html[data-skin="dem"][data-theme="dark"]');
  assert.equal(d.pri.toLowerCase(), '#59dcea'); assert.equal(d.bg.toLowerCase(), '#0d1d2c');
});
test('Kính: ảnh nền nhúng sẵn (ngoại tuyến), có màu dự phòng và dự phòng khi không có backdrop-filter', () => {
  for (const bo of ['keo', 'thung']) for (const k of ['suong', 'luc', 'dem']) assert.match(html, new RegExp(`--kinh-img-${bo}-${k}:url\\("data:image/jpeg;base64,`), `thiếu ảnh ${bo}-${k}`);
  assert.ok(!/--kinh-img-\w+:url\("https?:/.test(html), 'ảnh nền không được tải từ mạng');
  assert.match(html, /@supports \(\(backdrop-filter:blur\(1px\)\)/);
  assert.match(html, /prefers-reduced-transparency/);
});
test('Kính: bộ chọn có 3 theme mới và vẫn giữ các bảng màu cũ; mặc định người dùng mới là Kính Sương', () => {
  const sel = html.match(/<select id="bSkin"[\s\S]*?<\/select>/)[0];
  for (const k of ['suong', 'luc', 'dem', 'luxe', 'ngoc', 'emerald', 'sapphire', 'ruby', 'champagne', 'neutral']) assert.ok(sel.includes(`value="${k}"`), 'thiếu ' + k);
  assert.match(html, /<html lang="vi" data-skin="suong">/);
  assert.match(html, /const SKIN_CU = \{ classic: 'ngoc' \}/);
});
test('Kính: có thể chọn ảnh nền (rừng keo / thung lũng) và ảnh mặc định đúng theo theme', () => {
  assert.match(html, /html\[data-skin="suong"\]\{--kinh-bg:var\(--kinh-img-keo-suong\)\}/);
  assert.match(html, /html\[data-skin="dem"\]\{--kinh-bg:var\(--kinh-img-thung-dem\)\}/);
  assert.match(html, /html\[data-skin="luc"\]\[data-anh="thung"\]\{--kinh-bg:var\(--kinh-img-thung-luc\)\}/);
  assert.match(html, /name="cd_anh"/);
});
test('Kính: kính mờ chỉ ở thanh điều hướng và thanh tiêu đề', () => {
  const css = html.slice(html.indexOf('/* ===== Theme Kính')).replace(/url\("data:[^"]*"\)/g, 'url()'); // bỏ khối ảnh base64 trước khi quét
  const blurs = [...css.matchAll(/([^{}]+)\{[^{}]*backdrop-filter:blur/g)].map(m => m[1]);
  assert.ok(blurs.length >= 1);
  for (const sel of blurs) assert.ok(/#side|#top/.test(sel) && !/\.panel|table|dialog|input|\.msg/.test(sel), 'kính mờ sai chỗ: ' + sel);
});
