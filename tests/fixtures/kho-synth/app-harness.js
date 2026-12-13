'use strict';
// Dựng các hàm giao diện thật (cắt từ mã giao diện đã ghép) trong môi trường giả lập tối thiểu để kiểm thử, không cần Electron/DOM.
const path = require('node:path');
const E = require('../../../renderer-src/engine');
const src = require('../../../scripts/build-renderer.js').assembleApp(path.join(__dirname, '..', '..', '..', 'renderer-src'));

const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); if (!(i >= 0 && j > i)) throw new Error('Không tìm thấy khối mã: ' + a + ' … ' + b); return src.slice(i, j); };

// Phần tử giả: có các thuộc tính giao diện dùng trong hộp thoại lập phiếu
const fakeEl = () => ({ value: '', checked: false, disabled: false, readOnly: false, textContent: '', innerHTML: '', dataset: {}, style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, focus() {}, querySelector() { return null; }, options: [] });

/** Lập phiếu thật (function lapPhieu của giao diện) với S, hooks cho phép đổi hành vi khóa sổ / lô đóng. */
function lapPhieuEnv(S, hooks = {}) {
  const cap = { html: '', buttons: [], toasts: [], saves: 0, logs: [], err: () => (cap.dlg.el('lp_err').innerHTML || '') };
  const ids = () => new Set([...cap.html.matchAll(/\bid="([\w-]+)"/g)].map(m => m[1]));
  const els = new Map();
  cap.dlg = {
    style: {}, el(id) { if (!els.has(id)) els.set(id, fakeEl()); return els.get(id); },
    querySelector(sel) { const m = /^#([\w-]+)$/.exec(sel); return m && ids().has(m[1]) ? cap.dlg.el(m[1]) : null; },
  };
  cap.reset = () => els.clear();
  const document = { querySelector: s => (s === 'dialog[open]' ? cap.dlg : null) };
  let uidN = 0;
  const body = cut('const KIEU = {', 'function kieuOf(') + '\n' + cut('function phieuNghiTrung(', '// Đổi kho cho nhiều phiếu') + '\nreturn { lapPhieu, phieuNghiTrung, KIEU };';
  const names = ['S', 'LP_LAST', 'cfg', 'modal', 'khoOptions', 'todayISO', 'esc', 'f2', 'f4', 'E', 'xuatMethod', 'khoMethod', 'isAutoDk', 'DK_TEN', 'duTinhXuat', 'loDong', 'daKhoa', 'dVN', 'khoaDen', 'kiemXuatVuot', 'uid', 'nowStr', 'curUser', 'canhBaoLuiNgay', 'snapshotUndo', 'log', 'save', 'render', 'toast', 'document'];
  const vals = [S, {}, () => Object.assign({}, E.DEFAULT_CFG, S.cfg || {}), (t, h, b) => { cap.html = h; cap.buttons = b; cap.reset(); }, () => '', () => '2026-12-01', x => String(x), x => E.fmt(x, 2), x => E.fmt(x, 4), E,
    () => 'BQ_TT', () => 'BQ_TT', () => true, {}, () => null, hooks.loDong || (() => false), hooks.daKhoa || (() => false), iso => iso, () => null, () => null, p => p + '-' + (++uidN), () => 'now', () => 'tester', () => null, () => {}, (a, i, m) => cap.logs.push([a, i, m]), () => { cap.saves++; }, () => {}, m => cap.toasts.push(m), document];
  const api = new Function(...names, body)(...vals);
  return { api, cap, KIEU: api.KIEU };
}

/** Mô hình báo cáo in thật (reportModel/reportHtml/reportExcel) với dữ liệu S. Trả { model(BCpatch), html(m), excel(m) → Buffer, BC }. */
function baoCaoEnv(S, ExcelJS) {
  const RPlist = () => E.resolve(S.phieu, S.tieuHao, Object.assign({}, E.DEFAULT_CFG, S.cfg || {})).list;
  const saved = []; const win = { native: { saveFile: async o => { saved.push(o); return 'out.xlsx'; }, reveal() {} } };
  const body = cut('const hai = n =>', 'const nowStr =') + '\n' + cut('const BC = {', 'function dglMoHinh(') + '\n' + cut('const RE_NGAY =', 'function canhLeBang(') + '\n' + cut('const canhLeAttr', '// Xuất nhanh Excel') + '\nreturn { BC, reportModel, reportHtml, reportExcel, canhLe };';
  const names = ['S', 'E', 'RP', 'cfg', 'lists', 'htTen', 'esc', 'ExcelJS', 'NATIVE', 'window', 'toast', 'toastAction', 'todayISO', 'log', 'save', 'RS'];
  const lists = () => { const u = f => [...new Set(S.phieu.map(p => p[f]).filter(Boolean))].sort(); return { dot: u('dot'), kho: [...new Set([...(S.danhMuc ? S.danhMuc.kho.map(k => k.ma) : []), ...u('kho')])].sort(), hinhThuc: u('hinhThuc') }; };
  const o = new Function(...names, body)(S, E, RPlist, () => Object.assign({}, E.DEFAULT_CFG, S.cfg || {}), lists, ma => E.HINH_THUC[ma] || '', x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), ExcelJS, true, win, () => {}, () => {}, () => '2026-12-01', () => {}, () => {}, () => ({ list: RPlist() }));
  return { BC: o.BC, canhLe: o.canhLe, model: patch => { Object.assign(o.BC, { kind: 'nxt', from: '', to: '', kho: '', dot: '', den: '', ht: '', loai: '' }, patch || {}); return o.reportModel(); }, html: o.reportHtml, excel: async m => { saved.length = 0; await o.reportExcel(m); return saved[0]; } };
}


/** So sánh năm thật (ltTongThang + ssNam của giao diện) với dữ liệu S (phiếu đang dùng + S.luuTru[].thang). Trả { SSN, ssNam, ltTongThang }. */
function ssnEnv(S) {
  const RP = () => E.resolve(S.phieu, S.tieuHao, Object.assign({}, E.DEFAULT_CFG, S.cfg || {})).list;
  const body = [cut('const nhomHT = ma =>', '\n'), cut('const nhomBT = p =>', '// Phần đóng góp'), cut('const loaiDS = (p, PM)', '// Phân loại kết quả kiểm kê'), cut('function ltTongThang(', 'function ltKiemTra('), cut('const SSN = {', 'function ssnChart('), 'return { SSN, ssNam, ltTongThang };'].join('\n');
  return new Function('S', 'E', 'RP', 'f2', 'f4', body)(S, E, RP, x => E.fmt(x, 2), x => E.fmt(x, 4));
}

module.exports = { cut, src, lapPhieuEnv, baoCaoEnv, ssnEnv, fakeEl };
