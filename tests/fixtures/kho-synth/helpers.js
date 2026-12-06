'use strict';
// Tiện ích dùng chung cho tests/crit/kho-*.test.js: nạp fixture TỔNG HỢP (không dữ liệu thật), dựng workbook, PDF thử, thư mục tạm.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const FIXTURE = path.join(__dirname, 'kho_tonghop.json');
const clone = o => JSON.parse(JSON.stringify(o));
const loadFixture = () => clone(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')));

// Thư viện xlsx nhúng trong giao diện (giống tests/mau-excel.test.js); dùng xlsx từ node_modules nếu có.
function getXlsx() {
  try { return require('xlsx'); } catch (e) { /* dùng bản nhúng */ }
  const html = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'renderer', 'index.html'), 'utf8');
  const m = html.match(/<script>(\/\*! xlsx\.js[\s\S]*?)<\/script>\s*<script>/);
  if (!m) throw new Error('Không tìm thấy xlsx.js nhúng trong index.html');
  const sb = { console }; sb.window = sb; sb.self = sb; sb.global = sb;
  vm.createContext(sb); vm.runInContext(m[1], sb);
  return sb.XLSX || sb.window.XLSX;
}

const serial = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000); };
// 'd:YYYY-MM-DD' -> số serial Excel; 't:...' -> chuỗi nguyên văn; còn lại giữ nguyên
const cell = v => (typeof v === 'string' && v.startsWith('d:') ? serial(v.slice(2)) : typeof v === 'string' && v.startsWith('t:') ? v.slice(2) : v);

// 'd:YYYY-MM-DD' → ô ngày thật của Excel (số serial + định dạng dd/mm/yyyy); 't:...' → chuỗi nguyên văn
function buildWorkbook(XLSX, sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(aoa.map(r => r.map(cell)));
    aoa.forEach((r, i) => r.forEach((v, j) => { if (typeof v === 'string' && v.startsWith('d:')) ws[XLSX.utils.encode_cell({ r: i, c: j })] = { t: 'n', v: serial(v.slice(2)), z: 'dd/mm/yyyy' }; }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}
// Ghi ra tệp .xlsx thật rồi đọc lại từ tệp (không dùng workbook trong bộ nhớ)
function writeAndReadXlsx(XLSX, wb, dir, name) {
  const f = path.join(dir, name);
  fs.writeFileSync(f, Buffer.from(XLSX.write(wb, { type: 'binary', bookType: 'xlsx' }), 'binary'));
  return { file: f, wb: XLSX.read(fs.readFileSync(f).toString('binary'), { type: 'binary' }) };
}

// PDF tối thiểu nhiều dòng chữ Helvetica (kiểm tra bộ đọc PDF; không phải chứng thư thật)
function miniPdf(lines) {
  const stream = 'BT /F1 11 Tf 14 TL 40 780 Td ' + lines.map(l => `(${l.replace(/[()\\]/g, '')}) Tj T*`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const tmpDir = (p = 'kho-crit-') => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rmDir = d => fs.rmSync(d, { recursive: true, force: true });
const near = (assert, a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} ≠ ${b}`);
// Trạng thái Store đầy đủ từ danh sách phiếu
const stateOf = (phieu, tieuHao, extra) => Object.assign({ phieu, canXe: [], tieuHao: tieuHao || [], kiemKe: [], snapshots: [], log: [] }, extra || {});


/** Hạ một CSDL v2 vừa lưu thành tệp schema v1 (các cột v2 chuyển vào extra, đặt schema_version = 1) – giống tệp của bản cũ. */
function haV1(st) {
  const v2cols = ['do_kho_theo', 'pair_id', 'dao_cua', 'da_huy', 'doi_tac', 'can_doi_id', 'can_doi_tc_id', 'sl_tay', 'created_by', 'ly_do', 'tham_chieu'];
  st.db.exec(`UPDATE phieu SET extra = json_patch(coalesce(extra,'{}'), json_object('doKhoTheo', do_kho_theo, 'pairId', pair_id, 'daoCua', dao_cua, 'daHuy', da_huy, 'doiTac', doi_tac, 'canDoiId', can_doi_id, 'canDoiTcId', can_doi_tc_id, 'slTay', sl_tay, 'createdBy', created_by, 'lyDo', ly_do, 'thamChieu', tham_chieu))`);
  ['ix_phieu_doitac', 'ix_phieu_lo', 'ix_phieu_ht', 'ix_can_ngay'].forEach(i => st.db.exec(`DROP INDEX IF EXISTS ${i}`));
  v2cols.forEach(c => st.db.exec(`ALTER TABLE phieu DROP COLUMN ${c}`));
  st.db.run(`UPDATE meta SET value = '1' WHERE key = 'schema_version'`); st.flush();
}

module.exports = { haV1, loadFixture, clone, getXlsx, serial, cell, buildWorkbook, writeAndReadXlsx, miniPdf, tmpDir, rmDir, near, stateOf };
