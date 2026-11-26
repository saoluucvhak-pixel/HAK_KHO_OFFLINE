// Tự động nén Code.gs và Index.html từ docs/ thành module JS renderer-src/modules/webapp-source.js
// Giúp app có sẵn mã nguồn Web App mà không làm phình dung lượng app hay chậm tải
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const codeGsPath = path.join(ROOT, 'docs', 'Code.gs');
const indexHtmlPath = path.join(ROOT, 'docs', 'Index.html');
const outPath = path.join(ROOT, 'renderer-src', 'modules', 'webapp-source.js');

if (!fs.existsSync(codeGsPath) || !fs.existsSync(indexHtmlPath)) {
  console.error('Không tìm thấy docs/Code.gs hoặc docs/Index.html');
  process.exit(1);
}

const codeGs = fs.readFileSync(codeGsPath, 'utf8');
const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

const codeGsGz = zlib.gzipSync(Buffer.from(codeGs, 'utf8')).toString('base64');
const indexHtmlGz = zlib.gzipSync(Buffer.from(indexHtml, 'utf8')).toString('base64');

const content = `// Mô-đun: webapp-source. Build ghép vào app.js tại dấu «MODULE:webapp-source»
// Chứa mã nguồn Web App nén gzip dạng Base64 phục vụ xem và sao chép trực tiếp vào Apps Script
const WEBAPP_SOURCE = {
  version: 'TH_NHAPKHO_HAK main (đồng bộ Kho dăm keo HAK)',
  codeGsGz: '${codeGsGz}',
  indexHtmlGz: '${indexHtmlGz}',
  decompress(b64) {
    try {
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      writer.write(u8);
      writer.close();
      const reader = ds.readable.getReader();
      const chunks = [];
      return new Promise((resolve, reject) => {
        function pump() {
          reader.read().then(({ done, value }) => {
            if (done) {
              const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
              const merged = new Uint8Array(totalLen);
              let offset = 0;
              for (const c of chunks) { merged.set(c, offset); offset += c.length; }
              resolve(new TextDecoder('utf-8').decode(merged));
            } else {
              chunks.push(value);
              pump();
            }
          }).catch(reject);
        }
        pump();
      });
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async getCodeGs() {
    return this.decompress(this.codeGsGz);
  },
  async getIndexHtml() {
    return this.decompress(this.indexHtmlGz);
  }
};
`;

fs.writeFileSync(outPath, content, 'utf8');
console.log('Đã tạo renderer-src/modules/webapp-source.js (kích thước gz: ' + (content.length / 1024).toFixed(1) + ' KB)');
