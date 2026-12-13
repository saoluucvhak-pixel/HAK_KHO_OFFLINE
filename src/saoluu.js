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
const THU_MUC_DA = ['da_gop', 'da_khoi_phuc'];   // lịch sử gộp năm / khôi phục lô trong LuuTru
function listFiles(root, sub, boDa) {
  const out = [], base = sub ? path.join(root, sub) : root;
  if (!fs.existsSync(base)) return out;
  (function walk(d, rel) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (boDa && !rel && THU_MUC_DA.includes(e.name)) continue; walk(path.join(d, e.name), r); }
      else if (e.isFile() && !/\.(tmp|dang-ghi\.sqlite)$/.test(e.name)) out.push(r);
    }
  })(base, '');
  return out.sort();
}
const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
// Đường dẫn tương đối an toàn trên cả Windows lẫn Linux: không thoát thư mục, không ký tự cấm / điều khiển, không tên thiết bị Windows, không kết thúc bằng dấu chấm hoặc khoảng trắng
const safeRel = r => {
  if (typeof r !== 'string' || !r || r.length > 300 || path.isAbsolute(r) || /[\\<>:"|?*\x00-\x1f]/.test(r)) return null;
  const parts = r.split('/'); if (parts.some(p => !p || p === '..' || p === '.' || /[. ]$/.test(p) || WIN_RESERVED.test(p))) return null;
  return parts.join('/');
};
// Ghi nguyên tử: .tmp rồi đổi tên, mất điện giữa chừng không để lại tệp dở dang mang tên thật
const { ghiNguyenTu } = require('./ghi-an-toan');
function writeAtomic(f, data) { ghiNguyenTu(f, data); }
// Tệp đã được người dùng chủ động chuyển đi (gộp năm → da_gop; khôi phục lô về dữ liệu đang dùng → da_khoi_phuc) thì KHÔNG chép lại, tránh phiếu trùng.
// Nguồn thông tin: thư mục đích, danh sách tệp của bản phản chiếu / gói / JSON (relLists) và mục daChuyen trong manifest. So khớp tên chính xác: "<tên>-<mốc thời gian>.<đuôi>" (lô A không khớp lô A-1).
function daChuyenFn(dstDir, relLists, manDa) {
  const gop = new Set(), kp = [];
  const add = r => { let m; if ((m = /^da_gop\/([^/]+)$/.exec(r))) gop.add(m[1]); else if ((m = /^da_khoi_phuc\/([^/]+)$/.exec(r))) kp.push(m[1]); };
  try { listFiles(dstDir).forEach(add); } catch (e) { /* bỏ qua */ }
  (relLists || []).forEach(l => l.forEach(add));
  if (manDa) { (manDa.gop || []).forEach(x => gop.add(x)); (manDa.kp || []).forEach(x => kp.push(x)); }
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return rel => {
    if (rel.includes('/')) return false;
    if (gop.has(rel)) return true;
    const re = new RegExp('^' + esc(rel.replace(/\.[^.]+$/, '')) + '-\\d{10,}\\.[^.]+$');
    return kp.some(f => re.test(f));
  };
}

// ---------- phản chiếu có băm ----------
// Chép bổ sung / cập nhật mọi tệp từ src sang dst (khác nội dung thì ghi đè bản phản chiếu; KHÔNG xóa tệp nào ở dst).
// Ghi manifest (SHA-256 từng tệp ở dst, gồm cả tệp cũ đã không còn ở nguồn) rồi đọc lại từng tệp để kiểm băm.
// Trả về { total, copied, verified, bad[], manifest }.
// Dấu tệp (kích thước + mốc sửa / đổi thuộc tính, độ phân giải ns): giống hệt lần trước thì không đọc lại, không băm lại.
const KIEM_DAY_DU_MS = 24 * 3600 * 1000;   // mỗi ngày vẫn băm lại toàn bộ bản phản chiếu một lần (phát hiện tệp hỏng âm thầm)
function dauTep(f) { const st = fs.statSync(f, { bigint: true }); return `${st.size}:${st.mtimeNs}:${st.ctimeNs}:${st.ino}`; }
function mirrorWithManifest(src, dst, manifestFile, opt) {
  const res = { total: 0, copied: 0, verified: 0, bad: [], nguonHong: [], manifest: path.basename(manifestFile), boQuaBam: 0 };
  const hopLe = (opt && opt.hopLe) || (() => true);
  let oldM = {}; try { oldM = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch (e) { /* chưa có manifest */ }
  const files = Object.assign({}, oldM.files || {});
  const kiemDayDu = !!(opt && opt.kiemDayDu) || !(Date.now() - Date.parse(oldM.kiemDayDuLuc || 0) < KIEM_DAY_DU_MS);
  fs.mkdirSync(dst, { recursive: true });
  for (const rel of listFiles(src, null, true)) {   // không chép da_gop / da_khoi_phuc: chỉ ghi nhớ tên trong manifest.daChuyen
    const s = path.join(src, rel), d = path.join(dst, rel), cu = files[rel];
    // nguồn và bản phản chiếu đều không đổi từ lần trước: bỏ qua đọc + băm (trước đây mỗi lần sao lưu băm lại mọi PDF)
    try { if (cu && cu.dauNguon && cu.dauBan && cu.dauNguon === dauTep(s) && fs.existsSync(d) && cu.dauBan === dauTep(d)) { res.boQuaBam++; continue; } } catch (e) { /* đọc dấu lỗi: làm đầy đủ */ }
    const data = fs.readFileSync(s), h = sha256(data);
    let can = true;
    if (fs.existsSync(d)) {
      const st = fs.statSync(d); can = st.size !== data.length || sha256File(d) !== h;
      // nguồn hỏng không được đè lên bản phản chiếu đang tốt
      if (can && !hopLe(rel, data)) { res.nguonHong.push(rel); continue; }
    }
    if (can) { writeAtomic(d, data); res.copied++; }
    let dauNguon = null, dauBan = null; try { dauNguon = dauTep(s); dauBan = dauTep(d); } catch (e) { /* không ghi dấu: lần sau băm lại */ }
    files[rel] = { size: data.length, sha256: h, dauNguon, dauBan };
  }
  const daChuyen = { gop: new Set((oldM.daChuyen || {}).gop || []), kp: new Set((oldM.daChuyen || {}).kp || []) };
  listFiles(src, 'da_gop').forEach(r => { if (!r.includes('/')) daChuyen.gop.add(r); });
  listFiles(src, 'da_khoi_phuc').forEach(r => { if (!r.includes('/')) daChuyen.kp.add(r); });
  // kiểm đọc lại bản phản chiếu theo manifest (bản không đổi dấu từ lần băm trước thì chỉ băm lại trong lần kiểm đầy đủ hằng ngày)
  for (const [rel, m] of Object.entries(files)) {
    res.total++;
    const d = path.join(dst, rel);
    let ok = false;
    try {
      if (!fs.existsSync(d)) ok = false;
      else if (!kiemDayDu && m.dauBan && m.dauBan === dauTep(d)) ok = true;
      else { ok = sha256File(d) === m.sha256; if (ok) { try { files[rel] = Object.assign({}, m, { dauBan: dauTep(d) }); } catch (e) { /* bỏ qua */ } } }
    } catch (e) { ok = false; }
    if (ok) res.verified++; else res.bad.push(rel);
  }
  writeAtomic(manifestFile, JSON.stringify({ app: KIEM.APP, kieu: 'phan-chieu', at: new Date().toISOString(), kiemDayDuLuc: kiemDayDu ? new Date().toISOString() : oldM.kiemDayDuLuc, files, daChuyen: { gop: [...daChuyen.gop], kp: [...daChuyen.kp] } }, null, 1));
  return res;
}
// Khôi phục ngược: chép từ bản phản chiếu về nguồn những tệp CÒN THIẾU (không bao giờ ghi đè tệp đang có).
// Có manifest thì chỉ chép tệp khớp băm; tệp sai băm bị bỏ qua và báo trong bad[]. Tệp đã gộp / đã khôi phục lô (xem daChuyenFn) và thư mục da_* không được chép.
function restoreMissing(mirrorDir, dstDir, manifestFile) {
  const res = { restored: 0, kept: 0, bad: [], boQua: [] };
  let M = null; try { M = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch (e) { /* không có manifest: chép không kiểm băm */ }
  const man = M && M.files;
  const all = listFiles(mirrorDir), chuyen = daChuyenFn(dstDir, [all], M && M.daChuyen);
  for (const rel of all) {
    if (THU_MUC_DA.includes(rel.split('/')[0])) continue;   // lịch sử, không phải dữ liệu cần phục hồi
    const s = path.join(mirrorDir, rel), d = path.join(dstDir, rel);
    if (fs.existsSync(d)) { res.kept++; continue; }
    if (chuyen(rel)) { res.boQua.push(rel); continue; }
    const data = fs.readFileSync(s);
    if (man && man[rel] && man[rel].sha256 !== sha256(data)) { res.bad.push(rel); continue; }
    writeAtomic(d, data); res.restored++;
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
  if (entries.length > ZIP_LIM.maxEntries || off > 0xFFFFFFF0) throw new Error('Gói quá lớn hoặc quá nhiều tệp cho định dạng zip đơn giản.');
  return Buffer.concat([...parts, cd, end]);
}
// Đọc zip: trả về Map tên → Buffer. Ném lỗi (tiếng Việt) nếu cấu trúc hỏng hoặc CRC sai.
const ZIP_LIM = { maxFile: 512 * 1024 * 1024, maxTotal: 1536 * 1024 * 1024, maxEntries: 20000, maxRatio: 200, ratioTu: 16 * 1024 * 1024, maxZip: 1024 * 1024 * 1024 };
function zipRead(buf, opt) {
  const L = Object.assign({}, ZIP_LIM, opt);
  if (buf.length > L.maxZip) throw new Error('Tệp gói quá lớn (trên ' + Math.round(L.maxZip / 1048576) + ' MB), không mở.');
  buf = Buffer.from(buf);
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Không phải tệp gói sao lưu hợp lệ (không thấy cấu trúc zip; tệp có thể bị cắt dở).');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = new Map(); let tong = 0;
  if (n > L.maxEntries) throw new Error('Gói có quá nhiều tệp (' + n + ' > ' + L.maxEntries + '), không mở.');
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Gói sao lưu bị hỏng (mục lục).');
    const meth = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csz = buf.readUInt32LE(p + 20), usz = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    if (!safeRel(name)) throw new Error('Gói sao lưu có tên tệp không an toàn: ' + name.slice(0, 60));
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('Gói sao lưu bị hỏng (tệp ' + name + ').');
    const st = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
    if (st + csz > buf.length) throw new Error('Gói sao lưu bị cắt dở (tệp ' + name + ').');
    if (usz > L.maxFile) throw new Error('Tệp ' + name + ' trong gói quá lớn (' + Math.round(usz / 1048576) + ' MB), không mở.');
    tong += usz; if (tong > L.maxTotal) throw new Error('Tổng dung lượng giải nén của gói quá lớn, không mở.');
    if (usz >= L.ratioTu && usz / Math.max(csz, 1) > L.maxRatio) throw new Error('Tệp ' + name + ' có tỷ lệ nén bất thường (nghi gói độc hại), không mở.');
    const body = buf.slice(st, st + csz);
    let raw; try { raw = meth === 8 ? zlib.inflateRawSync(body, { maxOutputLength: Math.max(usz, 1) }) : body; } catch (x) { throw new Error('Không giải nén được tệp ' + name + ' trong gói.'); }
    if (raw.length !== usz || crc32(raw) !== crc) throw new Error('Tệp ' + name + ' trong gói bị hỏng (sai mã kiểm CRC).');
    if (meth !== 0 && meth !== 8) throw new Error('Gói dùng kiểu nén không hỗ trợ.');
    out.set(name, raw);
  }
  return out;
}

// ---------- gói sao lưu đầy đủ (Manifest V2) ----------
const GOI_STATE = 'kho.json';
const SUBS = ['ChungThu', 'LuuTru'];
const PRODUCT_ID = 'com.hakgroup.khodamkeo';

function normMst(v) {
  const x = String(v == null ? '' : v).normalize('NFKC').replace(/[\s.]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').toUpperCase();
  const m = /^(\d{10})-?(\d{3})$/.exec(x);
  return m ? m[1] + '-' + m[2] : x;
}

function verifyRestoreBinding(sourceMeta = {}, targetMeta = {}, opts = {}) {
  if (sourceMeta.productId && sourceMeta.productId !== PRODUCT_ID) {
    const err = new Error(`Gói sao lưu thuộc ứng dụng khác (${sourceMeta.productId}), không thể khôi phục vào Kho dăm keo HAK.`);
    err.code = 'WRONG_PRODUCT_ID';
    throw err;
  }
  const maxSchema = targetMeta.maxSchemaVersion || 2;
  if (sourceMeta.schemaVersion && Number(sourceMeta.schemaVersion) > maxSchema) {
    const err = new Error(`Gói sao lưu dùng cấu trúc schema v${sourceMeta.schemaVersion}, cao hơn mức ứng dụng hỗ trợ (v${maxSchema}).`);
    err.code = 'UNSUPPORTED_SCHEMA';
    throw err;
  }
  const srcMst = sourceMeta.mst ? normMst(sourceMeta.mst) : '';
  const tgtMst = targetMeta.mst ? normMst(targetMeta.mst) : '';
  if (tgtMst && srcMst && tgtMst !== srcMst) {
    const err = new Error(`Gói sao lưu thuộc công ty MST ${srcMst}, khác công ty hiện tại (${tgtMst}). Từ chối khôi phục để tránh trộn dữ liệu.`);
    err.code = 'MST_MISMATCH';
    throw err;
  }
  if (targetMeta.databaseId && sourceMeta.databaseId && targetMeta.databaseId !== sourceMeta.databaseId && !opts.confirmDatabaseIdMismatch) {
    const err = new Error('Bản sao lưu cùng mã số thuế nhưng khác Database ID. Cần quản trị viên xác nhận trước khi thay thế.');
    err.code = 'DATABASE_ID_MISMATCH';
    throw err;
  }
  return { ok: true, legacy: !srcMst };
}

// state: trạng thái giao diện (object). Gói gồm kho.json (cùng định dạng file JSON sao lưu), ChungThu/*, LuuTru/*, manifest.json
function taoGoi(dir, state, appVersion, binding = {}) {
  const payload = { app: KIEM.APP, version: 2, savedAt: new Date().toISOString(), state };
  const entries = [{ name: GOI_STATE, data: Buffer.from(JSON.stringify(payload), 'utf8') }];
  const files = [{ path: GOI_STATE, size: entries[0].data.length, sha256: sha256(entries[0].data) }];
  const nSub = { ChungThu: 0, LuuTru: 0 };
  for (const sub of SUBS) for (const rel of listFiles(dir, sub)) {
    const data = fs.readFileSync(path.join(dir, sub, rel)), name = sub + '/' + rel;
    entries.push({ name, data }); files.push({ path: name, size: data.length, sha256: sha256(data) }); nSub[sub]++;
  }
  const mstFromState = state && state.company && state.company.mst ? normMst(state.company.mst) : null;
  const manifest = {
    app: KIEM.APP,
    kieu: 'goi-day-du',
    dinhDang: 2,
    manifestVersion: 2,
    productId: binding.productId || PRODUCT_ID,
    companyId: binding.companyId || null,
    mst: binding.mst ? normMst(binding.mst) : mstFromState,
    databaseId: binding.databaseId || null,
    schemaVersion: binding.schemaVersion || 2,
    provenance: binding.provenance || 'manual-zip',
    appVersion: appVersion || null,
    createdAt: payload.savedAt,
    tong: Object.assign({}, KIEM.tomTat(state), { chungThu: nSub.ChungThu, luuTru: nSub.LuuTru }),
    files,
  };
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
  if (manifest.productId && manifest.productId !== PRODUCT_ID) throw new Error(`Gói sao lưu thuộc ứng dụng khác (${manifest.productId}).`);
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
// Chuẩn bị toàn bộ tệp trước khi ghi (PREFLIGHT → STAGING → VERIFY → LOCK → COMMIT → POST-CHECK → CLEANUP). Nếu bước lưu SQLite lỗi, gỡ các tệp vừa thêm.
function apDungGoi(opened, dir, saveState = () => {}, opts = {}) {
  const validation = KIEM.kiemCauTruc(opened.payload);
  if (!opened.ok || !validation.ok) throw new Error('Gói sao lưu không hợp lệ.');
  if (opts.targetMeta) {
    const man = opened.manifest || {};
    const stCompany = opened.payload && opened.payload.state && opened.payload.state.company;
    verifyRestoreBinding({
      productId: man.productId || PRODUCT_ID,
      mst: man.mst || (stCompany && stCompany.mst) || null,
      databaseId: man.databaseId || null,
      schemaVersion: man.schemaVersion || 2,
    }, opts.targetMeta, opts);
  }
  const journalFile = path.join(dir, 'restore.journal.json');
  const writeJournal = (phase, extra = {}) => {
    try { writeAtomic(journalFile, JSON.stringify({ phase, at: new Date().toISOString(), ...extra })); } catch (_) {}
  };
  writeJournal('PREFLIGHT');
  const res = { chungThu: 0, luuTru: 0, giuNguyen: 0, loi: [] };
  const chuyen = daChuyenFn(path.join(dir, 'LuuTru'), [opened.manifest.files.filter(f => f.path.startsWith('LuuTru/')).map(f => f.path.slice(7))]);
  const pending = [];
  for (const f of opened.manifest.files) {
    const sub = SUBS.find(s => f.path.startsWith(s + '/')); if (!sub) continue;
    const data = opened.entries.get(f.path);
    if (!safeRel(f.path) || !data || sha256(data) !== f.sha256) throw new Error('Tệp trong gói không hợp lệ: ' + f.path);
    const target = path.join(dir, f.path);
    if (fs.existsSync(target) || (sub === 'LuuTru' && chuyen(f.path.slice(7)))) { res.giuNguyen++; continue; }
    pending.push({ target, data, sub });
  }
  writeJournal('STAGING', { fileCount: pending.length });
  const staging = fs.mkdtempSync(path.join(dir, '.khoi-phuc-'));
  const written = [];
  try {
    pending.forEach((file, index) => {
      fs.mkdirSync(path.dirname(file.target), { recursive: true });
      file.temp = path.join(staging, String(index));
      fs.writeFileSync(file.temp, file.data);
      if (sha256File(file.temp) !== sha256(file.data)) throw new Error('Ghi tệp khôi phục không khớp.');
    });
    writeJournal('VERIFY');
    for (const file of pending) {
      if (fs.existsSync(file.target)) { res.giuNguyen++; continue; }
      fs.renameSync(file.temp, file.target);
      written.push(file.target);
      res[file.sub === 'ChungThu' ? 'chungThu' : 'luuTru']++;
    }
    writeJournal('COMMIT');
    saveState(opened.payload.state);
    writeJournal('POST_CHECK');
    return res;
  } catch (error) {
    writeJournal('ROLLBACK', { error: error.message });
    const rollbackErrors = [];
    for (const file of written.reverse()) {
      try { fs.unlinkSync(file); } catch (e) { rollbackErrors.push(e.message); }
    }
    if (rollbackErrors.length) throw new Error(error.message + ' Không hoàn tác được một số tệp: ' + rollbackErrors.join('; '));
    throw error;
  } finally {
    try { fs.rmSync(staging, { recursive: true, force: true }); } catch (e) { /* tệp tạm nằm riêng */ }
    try { fs.rmSync(journalFile, { force: true }); } catch (_) {}
  }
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
  const res = { restored: 0, kept: 0, bad: [] }, chuyen = daChuyenFn(path.join(dir, 'LuuTru'), []);
  for (const [rel0, o] of Object.entries(map || {})) {
    const rel = safeRel(rel0); if (!rel || !o || typeof o.data !== 'string') { res.bad.push(String(rel0).slice(0, 60)); continue; }
    const data = Buffer.from(o.data, 'base64'); if (o.sha256 && sha256(data) !== o.sha256) { res.bad.push(rel); continue; }
    const d = path.join(dir, 'LuuTru', rel); if (fs.existsSync(d) || chuyen(rel)) { res.kept++; continue; }
    writeAtomic(d, data); res.restored++;
  }
  return res;
}

module.exports = { ZIP_LIM, PRODUCT_ID, safeRel, daChuyenFn, writeAtomic, sha256, listFiles, mirrorWithManifest, restoreMissing, zipBuild, zipRead, taoGoi, moGoi, apDungGoi, verifyRestoreBinding, luuTruChoJson, khoiPhucLuuTruJson, crc32, MANIFEST, GOI_STATE };
