'use strict';
// Sao lưu đầy đủ: băm SHA-256, phản chiếu thư mục lưu trữ, gói một tệp (.zip) kèm manifest. Không dùng thư viện ngoài (zip tự viết, chỉ dùng zlib của Node).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const KIEM = require('../renderer-src/saoluu-kiem.js');

const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const sha256File = f => sha256(fs.readFileSync(f));
const MANIFEST = 'manifest.json';

// ---------- duyệt thư mục ----------
// Danh sách tệp (đường dẫn tương đối, dùng '/'), bỏ tệp tạm đang ghi dở
function listFiles(root, sub) {
  const out = [], base = sub ? path.join(root, sub) : root;
  if (!fs.existsSync(base)) return out;
  (function walk(d, rel) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile() && !/\.(tmp|dang-ghi\.sqlite)$/.test(e.name)) out.push(r);
    }
  })(base, '');
  return out.sort();
}
const safeRel = r => {
  if (typeof r !== 'string' || !r || r.length > 300 || path.isAbsolute(r) || r.includes('\\') || r.includes('\0')) return null;
  const parts = r.split('/'); if (parts.some(p => !p || p === '..' || p === '.')) return null;
  return parts.join('/');
};

// ---------- phản chiếu có băm ----------
// Chép bổ sung / cập nhật mọi tệp từ src sang dst (khác nội dung thì ghi đè bản phản chiếu; KHÔNG xóa tệp nào ở dst).
// Ghi manifest (SHA-256 từng tệp ở dst, gồm cả tệp cũ đã không còn ở nguồn) rồi đọc lại từng tệp để kiểm băm.
// Trả về { total, copied, verified, bad[], manifest }.
function mirrorWithManifest(src, dst, manifestFile) {
  const res = { total: 0, copied: 0, verified: 0, bad: [], manifest: path.basename(manifestFile) };
  let old = {}; try { old = JSON.parse(fs.readFileSync(manifestFile, 'utf8')).files || {}; } catch (e) { /* chưa có manifest */ }
  const files = Object.assign({}, old);
  fs.mkdirSync(dst, { recursive: true });
  for (const rel of listFiles(src)) {
    const s = path.join(src, rel), d = path.join(dst, rel), data = fs.readFileSync(s), h = sha256(data);
    let can = true;
    if (fs.existsSync(d)) { const st = fs.statSync(d); can = st.size !== data.length || sha256File(d) !== h; }
    if (can) { fs.mkdirSync(path.dirname(d), { recursive: true }); const t = d + '.tmp'; fs.writeFileSync(t, data); fs.renameSync(t, d); res.copied++; }
    files[rel] = { size: data.length, sha256: h };
  }
  // kiểm đọc lại bản phản chiếu theo manifest
  for (const [rel, m] of Object.entries(files)) {
    res.total++;
    const d = path.join(dst, rel);
    let ok = false; try { ok = fs.existsSync(d) && sha256File(d) === m.sha256; } catch (e) { ok = false; }
    if (ok) res.verified++; else res.bad.push(rel);
  }
  const tmp = manifestFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ app: KIEM.APP, kieu: 'phan-chieu', at: new Date().toISOString(), files }, null, 1));
  fs.renameSync(tmp, manifestFile);
  return res;
}
// Khôi phục ngược: chép từ bản phản chiếu về nguồn những tệp CÒN THIẾU (không bao giờ ghi đè tệp đang có).
// Có manifest thì chỉ chép tệp khớp băm; tệp sai băm bị bỏ qua và báo trong bad[].
// Tệp đã được người dùng chủ động chuyển đi (gộp năm → da_gop, hoặc khôi phục lô về dữ liệu đang dùng → da_khoi_phuc) thì KHÔNG chép lại, tránh phiếu trùng.
function daChuyenDi(dstDir, rel) {
  if (rel.includes('/')) return false;
  try {
    if (fs.existsSync(path.join(dstDir, 'da_gop', rel))) return true;
    const stem = rel.replace(/\.sqlite$/, '') + '-', kp = path.join(dstDir, 'da_khoi_phuc');
    if (fs.existsSync(kp) && fs.readdirSync(kp).some(f => f.startsWith(stem))) return true;
  } catch (e) { /* bỏ qua */ }
  return false;
}
function restoreMissing(mirrorDir, dstDir, manifestFile) {
  const res = { restored: 0, kept: 0, bad: [], boQua: [] };
  let man = null; try { man = JSON.parse(fs.readFileSync(manifestFile, 'utf8')).files || {}; } catch (e) { /* không có manifest: chép không kiểm băm */ }
  for (const rel of listFiles(mirrorDir)) {
    const s = path.join(mirrorDir, rel), d = path.join(dstDir, rel);
    if (fs.existsSync(d)) { res.kept++; continue; }
    if (daChuyenDi(dstDir, rel)) { res.boQua.push(rel); continue; }
    const data = fs.readFileSync(s);
    if (man && man[rel] && man[rel].sha256 !== sha256(data)) { res.bad.push(rel); continue; }
    fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, data); res.restored++;
  }
  return res;
}

// ---------- zip tối giản (deflate, UTF-8) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function dosTime(d) { return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }
function zipBuild(entries) { // entries: [{ name, data: Buffer }]
  const parts = [], central = []; let off = 0; const dt = dosTime(new Date());
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'), raw = e.data, def = zlib.deflateRawSync(raw), useDef = def.length < raw.length, body = useDef ? def : raw, crc = crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(useDef ? 8 : 0, 8);
    lh.writeUInt16LE(dt.t, 10); lh.writeUInt16LE(dt.d, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, body);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(useDef ? 8 : 0, 10);
    ch.writeUInt16LE(dt.t, 12); ch.writeUInt16LE(dt.d, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, name);
    off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  if (entries.length > 65000 || off > 0xFFFFFFF0) throw new Error('Gói quá lớn hoặc quá nhiều tệp cho định dạng zip đơn giản.');
  return Buffer.concat([...parts, cd, end]);
}
// Đọc zip: trả về Map tên → Buffer. Ném lỗi (tiếng Việt) nếu cấu trúc hỏng hoặc CRC sai.
function zipRead(buf) {
  buf = Buffer.from(buf);
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Không phải tệp gói sao lưu hợp lệ (không thấy cấu trúc zip; tệp có thể bị cắt dở).');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = new Map();
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Gói sao lưu bị hỏng (mục lục).');
    const meth = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csz = buf.readUInt32LE(p + 20), usz = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    if (!safeRel(name)) throw new Error('Gói sao lưu có tên tệp không an toàn: ' + name.slice(0, 60));
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('Gói sao lưu bị hỏng (tệp ' + name + ').');
    const st = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
    if (st + csz > buf.length) throw new Error('Gói sao lưu bị cắt dở (tệp ' + name + ').');
    const body = buf.slice(st, st + csz);
    let raw; try { raw = meth === 8 ? zlib.inflateRawSync(body) : body; } catch (x) { throw new Error('Không giải nén được tệp ' + name + ' trong gói.'); }
    if (raw.length !== usz || crc32(raw) !== crc) throw new Error('Tệp ' + name + ' trong gói bị hỏng (sai mã kiểm CRC).');
    if (meth !== 0 && meth !== 8) throw new Error('Gói dùng kiểu nén không hỗ trợ.');
    out.set(name, raw);
  }
  return out;
}

// ---------- gói sao lưu đầy đủ ----------
const GOI_STATE = 'kho.json';
const SUBS = ['ChungThu', 'LuuTru'];
// state: trạng thái giao diện (object). Gói gồm kho.json (cùng định dạng file JSON sao lưu), ChungThu/*, LuuTru/*, manifest.json
function taoGoi(dir, state, appVersion) {
  const payload = { app: KIEM.APP, version: 2, savedAt: new Date().toISOString(), state };
  const entries = [{ name: GOI_STATE, data: Buffer.from(JSON.stringify(payload), 'utf8') }];
  const files = [{ path: GOI_STATE, size: entries[0].data.length, sha256: sha256(entries[0].data) }];
  const nSub = { ChungThu: 0, LuuTru: 0 };
  for (const sub of SUBS) for (const rel of listFiles(dir, sub)) {
    const data = fs.readFileSync(path.join(dir, sub, rel)), name = sub + '/' + rel;
    entries.push({ name, data }); files.push({ path: name, size: data.length, sha256: sha256(data) }); nSub[sub]++;
  }
  const manifest = { app: KIEM.APP, kieu: 'goi-day-du', dinhDang: 1, appVersion: appVersion || null, createdAt: payload.savedAt, tong: Object.assign({}, KIEM.tomTat(state), { chungThu: nSub.ChungThu, luuTru: nSub.LuuTru }), files };
  entries.push({ name: MANIFEST, data: Buffer.from(JSON.stringify(manifest, null, 1), 'utf8') });
  return { buffer: zipBuild(entries), manifest, files: files.length };
}
// Mở gói ở bộ nhớ, kiểm băm từng tệp theo manifest. Không ghi gì ra đĩa.
// Trả về { ok, problems[], manifest, payload, tomTat, entries(Map) }. ok=false khi thiếu manifest / sai băm / thiếu tệp.
function moGoi(buf) {
  const entries = zipRead(buf), problems = [];
  const mb = entries.get(MANIFEST); if (!mb) throw new Error('Gói không có manifest.json – không phải gói sao lưu đầy đủ của ứng dụng này.');
  let manifest; try { manifest = JSON.parse(mb.toString('utf8')); } catch (e) { throw new Error('manifest.json trong gói bị hỏng.'); }
  if (!manifest || manifest.app !== KIEM.APP || !Array.isArray(manifest.files)) throw new Error('manifest.json không đúng định dạng của ứng dụng này.');
  const listed = new Set();
  for (const f of manifest.files) {
    listed.add(f.path); const d = entries.get(f.path);
    if (!d) problems.push('Thiếu tệp ' + f.path); else if (sha256(d) !== f.sha256) problems.push('Sai mã SHA-256: ' + f.path);
  }
  for (const k of entries.keys()) if (k !== MANIFEST && !listed.has(k)) problems.push('Tệp không có trong manifest: ' + k);
  let payload = null;
  const sb = entries.get(GOI_STATE);
  if (!sb) problems.push('Thiếu ' + GOI_STATE + ' (trạng thái dữ liệu)');
  else { try { payload = JSON.parse(sb.toString('utf8')); } catch (e) { problems.push(GOI_STATE + ' không đọc được (JSON hỏng)'); } }
  return { ok: !problems.length, problems, manifest, payload, tomTat: payload && payload.state ? KIEM.tomTat(payload.state) : null, entries };
}
// Ghi các tệp ChungThu / LuuTru trong gói vào thư mục dữ liệu: chỉ tệp còn thiếu, không ghi đè. Bỏ qua tệp sai băm.
function apDungGoi(opened, dir) {
  const res = { chungThu: 0, luuTru: 0, giuNguyen: 0, loi: [] };
  for (const f of opened.manifest.files) {
    const sub = SUBS.find(s => f.path.startsWith(s + '/')); if (!sub) continue;
    const d = opened.entries.get(f.path); if (!d || sha256(d) !== f.sha256) { res.loi.push(f.path); continue; }
    const target = path.join(dir, f.path);
    if (fs.existsSync(target)) { res.giuNguyen++; continue; }
    if (sub === 'LuuTru' && daChuyenDi(path.join(dir, 'LuuTru'), f.path.slice(7))) { res.giuNguyen++; continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, d);
    res[sub === 'ChungThu' ? 'chungThu' : 'luuTru']++;
  }
  return res;
}

// ---------- JSON thường kèm lưu trữ ----------
const LT_JSON_MAX = 150 * 1024 * 1024;
function luuTruChoJson(dir) {
  const out = {}; let tong = 0;
  for (const rel of listFiles(dir, 'LuuTru')) {
    if (rel.startsWith('da_khoi_phuc/') || rel.startsWith('da_gop/')) continue; // bản trung gian
    const data = fs.readFileSync(path.join(dir, 'LuuTru', rel)); tong += data.length;
    if (tong > LT_JSON_MAX) throw new Error('Thư mục LuuTru quá lớn để nhúng vào file JSON (trên 150 MB). Hãy dùng "Sao lưu đầy đủ (.zip)".');
    out[rel] = { sha256: sha256(data), data: data.toString('base64') };
  }
  return out;
}
function khoiPhucLuuTruJson(dir, map) {
  const res = { restored: 0, kept: 0, bad: [] };
  for (const [rel0, o] of Object.entries(map || {})) {
    const rel = safeRel(rel0); if (!rel || !o || typeof o.data !== 'string') { res.bad.push(String(rel0).slice(0, 60)); continue; }
    const data = Buffer.from(o.data, 'base64'); if (o.sha256 && sha256(data) !== o.sha256) { res.bad.push(rel); continue; }
    const d = path.join(dir, 'LuuTru', rel); if (fs.existsSync(d) || daChuyenDi(path.join(dir, 'LuuTru'), rel)) { res.kept++; continue; }
    fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, data); res.restored++;
  }
  return res;
}

module.exports = { sha256, listFiles, mirrorWithManifest, restoreMissing, zipBuild, zipRead, taoGoi, moGoi, apDungGoi, luuTruChoJson, khoiPhucLuuTruJson, crc32, MANIFEST, GOI_STATE };
