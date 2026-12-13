'use strict';
// Ký mốc giờ lớn nhất đã thấy (clock.json + meta 'dongHoCuoi') để phát hiện sửa tay.
// Tệp mới: { v: 1, t, seq, sig } — sig = HMAC-SHA256 trên "v1|t|seq" bằng khóa dẫn xuất HKDF.
// Khóa cố định theo sản phẩm (không theo mã lần cài / đường dẫn / phần cứng): cập nhật phần mềm, chuyển thư mục,
// đổi phần cứng đều KHÔNG làm chữ ký cũ mất hiệu lực, nên không có chuyện khóa nhầm máy vì đổi khóa.
// Đây là chống sửa tay (tamper-evident), không phải bí mật mạnh: ai đọc được mã chương trình vẫn có thể giả chữ ký.
// Chính sách khi đọc (do assessClock áp dụng):
//   ok              : chữ ký đúng → dùng.
//   legacy_unsigned : tệp cũ {t} chưa ký (bản ≤ 3.8.2) → dùng một lần, lần ghi kế tiếp sẽ ký (chuyển đổi một lần).
//   tampered        : có chữ ký nhưng sai, hoặc tệp chưa ký sau khi dữ liệu đã sang chế độ ký → BỎ QUA giá trị
//                     (không dùng để kéo dài giấy phép) và dựa vào nguồn còn lại; chỉ khi không còn nguồn tin cậy nào
//                     trên hồ sơ đã kích hoạt mới khóa (fail-closed như trước).
//   corrupt / missing.
const crypto = require('crypto');
const fs = require('fs');

const KEY = Buffer.from(crypto.hkdfSync('sha256', Buffer.from('HAK_KHO_OFFLINE'), Buffer.from('HAK-KHO-clock-v1'), Buffer.from('clock.json+dongHoCuoi'), 32));
const hmac = s => crypto.createHmac('sha256', KEY).update(s).digest('hex');
const bangNhau = (a, b) => { const x = Buffer.from(String(a || ''), 'utf8'), y = Buffer.from(String(b || ''), 'utf8'); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const soDuong = v => typeof v === 'number' && Number.isFinite(v) && v > 0;

function kyTep(t, seq) { return hmac(`v1|${t}|${seq}`); }
function kyDb(t) { return hmac(`db|${t}`); }

/** Nội dung tệp clock.json đã ký. seq tăng dần qua mỗi lần ghi. */
function noiDungTep(t, seqTruoc = 0) {
  const seq = (Number.isSafeInteger(seqTruoc) && seqTruoc >= 0 ? seqTruoc : 0) + 1;
  return { v: 1, t, seq, sig: kyTep(t, seq) };
}

/** Phân loại một đối tượng đã đọc từ clock.json. */
function phanLoaiTep(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { status: 'corrupt' };
  if (obj.v === undefined && obj.sig === undefined) return soDuong(obj.t) ? { status: 'legacy_unsigned', t: obj.t } : { status: 'corrupt' };
  if (obj.v !== 1 || !soDuong(obj.t) || !Number.isSafeInteger(obj.seq) || obj.seq < 1 || typeof obj.sig !== 'string') return { status: 'tampered' };
  return bangNhau(obj.sig, kyTep(obj.t, obj.seq)) ? { status: 'ok', t: obj.t, seq: obj.seq } : { status: 'tampered' };
}

function docTep(file) {
  if (!file || !fs.existsSync(file)) return { status: 'missing' };
  let obj; try { obj = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return { status: 'corrupt' }; }
  return phanLoaiTep(obj);
}

/** Ghi clock.json đã ký (nguyên tử: ghi tệp tạm rồi đổi tên). Giữ seq của tệp hợp lệ trước đó. */
function ghiTep(file, t) {
  const cu = docTep(file);
  const path = require('path');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(noiDungTep(t, cu.status === 'ok' ? cu.seq : 0)), 'utf8');
  fs.renameSync(tmp, file);
}

/** Phân loại meta dongHoCuoi (+ dongHoCuoiSig). Chưa có chữ ký = dữ liệu bản cũ (legacy). */
function phanLoaiDb(value, sig) {
  if (value === null || value === undefined || String(value).trim() === '') return { status: 'missing' };
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return { status: 'corrupt' };
  if (sig === null || sig === undefined || String(sig) === '') return { status: 'legacy_unsigned', t: v };
  return bangNhau(sig, kyDb(v)) ? { status: 'ok', t: v } : { status: 'tampered' };
}

module.exports = { kyTep, kyDb, noiDungTep, phanLoaiTep, docTep, ghiTep, phanLoaiDb };
