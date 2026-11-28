'use strict';
// Lấy và kiểm tra khóa công khai cấp phép HAK.
//   node scripts/hak-public-key.js --fetch   tải từ URL chính thức, kiểm tra, rồi mới lưu vào licensing/HAK-PublicKey.jwk
//   node scripts/hak-public-key.js           chỉ kiểm tra file đã lưu (không cần mạng)
// Mọi lỗi (tải thất bại, khóa sai, có khóa riêng…) kết thúc bằng mã lỗi ≠ 0 để dừng bước đóng gói.
const fs = require('fs');
const path = require('path');
const https = require('https');
const { validateIssuerJwk, OFFICIAL_URL, PINNED_SHA256 } = require('../src/license/issuer-key');
const FILE = path.join(__dirname, '..', 'licensing', 'HAK-PublicKey.jwk');

function download(url, redirects = 4) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'raw.githubusercontent.com') return reject(new Error('Chỉ tải khóa từ https://raw.githubusercontent.com/.'));
    https.get(u, { headers: { 'User-Agent': 'hak-license-key-fetch' }, timeout: 30000 }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) { res.resume(); return resolve(download(new URL(res.headers.location, u).href, redirects - 1)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`Tải khóa HAK thất bại: HTTP ${res.statusCode}`)); }
      const parts = []; let size = 0;
      res.on('data', c => { size += c.length; if (size > 4096) { res.destroy(new Error('File khóa quá lớn.')); } else parts.push(c); });
      res.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      res.on('error', reject);
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('Hết thời gian chờ khi tải khóa HAK.')); });
  });
}
function check(text, source) {
  let jwk;
  try { jwk = JSON.parse(text); } catch (e) { throw new Error(`${source} không phải JSON hợp lệ.`); }
  return validateIssuerJwk(jwk);
}
async function main() {
  if (process.argv.includes('--fetch')) {
    const text = await download(OFFICIAL_URL);
    const key = check(text, 'File khóa tải về');
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(JSON.parse(text), null, 2) + '\n');
    console.log(`Đã tải và kiểm tra khóa công khai HAK (x=${key.x}, SHA-256 ${key.sha256}) → ${path.relative(process.cwd(), FILE)}`);
  } else {
    const key = check(fs.readFileSync(FILE, 'utf8'), 'licensing/HAK-PublicKey.jwk');
    console.log(`Khóa công khai HAK đi kèm hợp lệ (SHA-256 ${key.sha256}).`);
  }
}
if (require.main === module) main().catch(e => { console.error('\nLỖI KHÓA CẤP PHÉP HAK: ' + e.message + `\n(Giá trị SHA-256 chính thức: ${PINNED_SHA256})\nDừng bước đóng gói.\n`); process.exit(1); });
module.exports = { check, download };
