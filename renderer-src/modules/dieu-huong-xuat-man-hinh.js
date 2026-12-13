// Mô-đun: dieu-huong-xuat-man-hinh. Build ghép vào app.js tại dấu «MODULE:dieu-huong-xuat-man-hinh» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= ĐIỀU HƯỚNG =================
const NAV = [   // thứ tự theo quy trình: nhập liệu → cân đối / điều chỉnh → kiểm soát → kiểm kê & đóng lô → báo cáo → hệ thống
  ['Nhập liệu', [['tong-quan', 'Tổng quan'], ['tablet', 'Tại bãi (tablet)'], ['phieu-can', 'Phiếu cân'], ['khoi', 'Phiếu theo nghiệp vụ'], ['phieu', 'Tất cả phiếu']]],
  ['Cân đối & điều chỉnh', [['tieu-hao', 'Tỷ lệ tiêu hao'], ['danh-gia', 'Cân đối kho định kỳ'], ['dcam', 'Điều chỉnh âm kho']]],
  ['Kiểm soát & đóng lô', [['nghiem-thu', 'Đối chiếu nghiệm thu'], ['radar-doi-soat', 'Radar đối soát 3 chiều'], ['kiem-tra', 'Kiểm tra tồn kho'], ['ton-lo', 'Tồn kho theo lô'], ['hao-hut', 'Hao hụt theo lô'], ['nghi-van', 'Dòng nghi vấn'], ['doi-chieu-lk', 'Đối chiếu liên kho & đối tác'], ['doi-chieu', 'Đối chiếu phiên bản'], ['dong-lo', 'Kiểm kê & đóng lô'], ['nhat-ky', 'Nhật ký']]],
  ['Báo cáo', [['bc-can-hang', 'Tổng hợp cân hàng'], ['nxt-kho', 'Nhập – xuất theo kho'], ['xuat-ban', 'Báo cáo xuất bán'], ['tra-cuu', 'Tra cứu nhiều cấp'], ['so-nhat-ky', 'Sổ nhật ký kho'], ['gui-bao-cao', 'Gửi báo cáo tồn ngày'], ['tk-do-kho', 'Thống kê độ khô'], ['so-sanh-nam', 'So sánh nhiều năm'], ['pivot', 'Báo cáo pivot tùy biến'], ['bao-cao', 'Báo cáo in ấn'], ['so-muon', 'Sổ mượn / trả / trao đổi']]],
  ['Hệ thống', [['huong-dan', 'Hướng dẫn & quy trình'], ['danh-muc', 'Danh mục'], ['cai-dat', 'Cài đặt & sao lưu']]],
];
const TITLES = Object.fromEntries(NAV.flatMap(g => g[1]));
function route() { return (location.hash.slice(1) || 'tong-quan').split('?')[0]; }
function qs() { return new URLSearchParams((location.hash.split('?')[1]) || ''); }
const ICON = {"radar-doi-soat":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3a9 9 0 0 1 9 9\"/><path d=\"M12 12l6-6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>", "bc-can-hang":"<path d=\"M3 7h11v9H3z\"/><path d=\"M14 10h4l3 3v3h-7\"/><circle cx=\"7\" cy=\"17.5\" r=\"1.6\"/><circle cx=\"17\" cy=\"17.5\" r=\"1.6\"/><path d=\"M18 3v5M16 6h4\"/>", "nghiem-thu":"<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\"/><path d=\"M8.5 12.5l2.5 2.5 4.5-5\"/>","dcam":"<path d=\"M12 4v16M5 20h14\"/><path d=\"M6 8h12\"/><path d=\"M6 8l-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z\"/>", "doi-chieu-lk":"<path d=\"M4 7h12M4 7l3-3M4 7l3 3M20 17H8M20 17l-3-3M20 17l-3 3\"/>", "xuat-ban":"<path d=\"M3 15h18l-2.5 4.5h-13z\"/><path d=\"M7 15V9h7v6M14 11h3l2 4M10 9V5h2\"/>", "kiem-tra":"<path d=\"M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z\"/><path d=\"M8.5 12l2.5 2.5 4.5-5\"/>", "khoi":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>", "quy-tac":"<path d=\"M4 6h16M4 12h10M4 18h7\"/><path d=\"M17 15l2 2 3-4\"/>", "chenh-lech":"<path d=\"M7 7h10M7 7l3-3M7 7l3 3M17 17H7M17 17l-3-3M17 17l-3 3\"/>", "so-sanh-nam":"<path d=\"M4 20V4M4 20h16\"/><path d=\"M7 15l4-5 3 3 5-7\"/><path d=\"M7 18l4-3 3 1 5-4\"/>", "tk-do-kho":"<path d=\"M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z\"/><path d=\"M9 15h6\"/>", "hao-hut":"<path d=\"M4 4v16h16\"/><path d=\"M7 8l4 4 3-3 5 6\"/>", "ton-lo":"<path d=\"M3 7l9-4 9 4-9 4z\"/><path d=\"M3 12l9 4 9-4M3 17l9 4 9-4\"/>", "so-nhat-ky":"<path d=\"M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z\"/><path d=\"M5 17a3 3 0 0 1 3-3h11M9 8h6M9 11h4\"/>", "huong-dan":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 3.8M12 17.2v.1\"/>", "pivot":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"1.5\"/><path d=\"M3 9h18M9 3v18M13 13h5M13 17h5\"/>", "tablet":"<rect x=\"5\" y=\"2.5\" width=\"14\" height=\"19\" rx=\"2\"/><path d=\"M11 18.5h2\"/>", "tong-quan": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>", "phieu-can": "<path d=\"M3 7h11v9H3z\"/><path d=\"M14 10h4l3 3v3h-7\"/><circle cx=\"7\" cy=\"17.5\" r=\"1.6\"/><circle cx=\"17\" cy=\"17.5\" r=\"1.6\"/>", "phieu": "<path d=\"M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z\"/><path d=\"M14 3v5h5M8.5 13h7M8.5 17h4.5\"/>", "duyet": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12.2 2.8 2.8L16.5 9\"/>", "so-muon": "<path d=\"M4 8h14l-3.5-3.5M20 16H6l3.5 3.5\"/>", "tieu-hao": "<path d=\"M19 5 5 19\"/><circle cx=\"7\" cy=\"7\" r=\"2.2\"/><circle cx=\"17\" cy=\"17\" r=\"2.2\"/>", "dong-lo": "<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"1.5\"/><path d=\"M9 4h6v3H9zM9 14l2.2 2.2L15.5 12\"/>", "nxt-kho": "<path d=\"M3 21V9l9-5 9 5v12\"/><path d=\"M7 21v-8h10v8M7 17h10\"/>", "tra-cuu": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"m20 20-4.2-4.2\"/>", "bao-cao": "<path d=\"M7 9V3h10v6\"/><rect x=\"3\" y=\"9\" width=\"18\" height=\"8\" rx=\"1.5\"/><path d=\"M7 14h10v7H7z\"/>", "danh-gia": "<path d=\"M3 17l6-6 4 4 8-8\"/><path d=\"M15 7h6v6\"/>", "can-doi": "<path d=\"M12 3v17M6 20h12M5 7h14\"/><path d=\"m5 7-3 6.5h6zM19 7l-3 6.5h6z\"/>", "bckk": "<path d=\"m12 3 9 5-9 5-9-5z\"/><path d=\"m3 13 9 5 9-5\"/>", "nxt": "<path d=\"M5 20V11M11 20V5M17 20v-7M3 20h18\"/>", "th-nxt": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"1.5\"/><path d=\"M3 10h18M3 15h18M9 4v16\"/>", "nghi-van": "<path d=\"M12 3.5 2.5 20h19z\"/><path d=\"M12 10v4.5M12 17.2v.1\"/>", "doi-chieu": "<path d=\"M8 3v12M16 21V9\"/><path d=\"m5 6 3-3 3 3M13 18l3 3 3-3\"/>", "nhat-ky": "<path d=\"M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5\"/><path d=\"M3.5 3.5v5h5M12 7.5V12l3 2\"/>", "danh-muc": "<path d=\"M9 6h12M9 12h12M9 18h12\"/><circle cx=\"4.5\" cy=\"6\" r=\"1\"/><circle cx=\"4.5\" cy=\"12\" r=\"1\"/><circle cx=\"4.5\" cy=\"18\" r=\"1\"/>", "cai-dat": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1\"/>"};
function renderNav() {
  const r = route(), n = openIssues().filter(i => i.level === 'CAO').length, nd = S.phieu.filter(p => !p.deleted && p.trangThai === 'CHO_DUYET').length;
  $('#nav').innerHTML = NAV.map(([g, items]) => `<h6>${g}</h6>` + items.map(([k, t]) =>
    `<a href="#${k}" title="${t}" aria-label="${t}" class="${r === k ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg><span class="lbl">${t}</span>${k === 'nghi-van' && n ? `<span class="cnt" title="Nghi vấn mức cao chưa xem xét">${n}</span>` : ''}${k === 'duyet' && nd ? `<span class="cnt" title="Phiếu chờ duyệt">${nd}</span>` : ''}</a>`).join('')).join('');
}
function renderUser() {
  const el = $('#current_account');
  if (el) el.textContent = curUserTen();
}
// Bản sao lưu gần nhất trên máy (chỉ bản Electron). Đọc một lần, đọc lại sau khi sao lưu (lamMoiBackupMeta).
// Không hiện số liệu giả: chưa đọc xong thì không hiện, đọc được 0 bản thì báo "chưa có bản sao lưu".
const _backupMeta = { time: '', count: 0, fetching: false, loaded: false };
function fetchBackupMeta(force) {
  if (!(NATIVE && window.native && window.native.listBackups)) return;
  if (_backupMeta.fetching || (_backupMeta.loaded && !force)) return;
  _backupMeta.fetching = true;
  Promise.resolve().then(() => window.native.listBackups()).then(list => {
    const ds = Array.isArray(list) ? list.filter(x => x && Number.isFinite(+x.mtime)) : [];
    if (ds.length) {
      const d = new Date(Math.max(...ds.map(x => +x.mtime))), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const homNay = new Date().toDateString() === d.toDateString();
      _backupMeta.time = homNay ? hm : `${hm} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    } else _backupMeta.time = '';
    _backupMeta.count = ds.length; _backupMeta.loaded = true;
  }).catch(() => { _backupMeta.loaded = true; _backupMeta.count = -1; }).finally(() => {
    _backupMeta.fetching = false;
    if (typeof renderFoot === 'function' && $('#foot')) renderFoot();
  });
}
function lamMoiBackupMeta() { _backupMeta.loaded = false; fetchBackupMeta(true); }

function renderFoot() {
  renderUser();
  fetchBackupMeta();
  const n = S.phieu.filter(p => !p.deleted).length;
  const backupWidget = !NATIVE || !_backupMeta.loaded ? ''
    : _backupMeta.count > 0 ? `<div class="backup-status-widget" style="margin-top:4px;font-size:11.5px;color:var(--pos);font-weight:600;display:flex;align-items:center;gap:4px">🛡️ Sao lưu gần nhất lúc ${_backupMeta.time} · ${_backupMeta.count} bản</div>`
    : _backupMeta.count === 0 ? `<div class="backup-status-widget" style="margin-top:4px;font-size:11.5px;color:var(--warn,#b45309);font-weight:600">Chưa có bản sao lưu trên máy</div>`
    : '';
  $('#foot').innerHTML = (NATIVE
    ? `${n} phiếu · ${S.canXe.length} phiếu cân<br>${dirty ? 'Đang lưu…' : lastSavedAt ? 'Đã lưu lúc ' + lastSavedAt.toLocaleTimeString('vi-VN') : 'Dữ liệu SQLite trên máy'}${khoaDen() ? '<br>Khóa sổ đến ' + dVN(khoaDen()) : ''}`
    : `${n} phiếu · ${S.snapshots.length} bản chốt<br>Lưu trên máy này${DB.db ? '' : ' (<b>chưa lưu được</b>)'}`) + backupWidget;
  $('#src').textContent = S.source ? `Nguồn: ${S.source}` : '';
}
// ================= XUẤT BÁO CÁO THEO MÀN HÌNH (đúng bộ lọc đang chọn) – Excel định dạng & PDF =================
let CUR_REPORT = null; // màn hình có bảng đặc thù tự gán hàm trả về mẫu báo cáo
function mauBaoCao(o) { const cty = company(); return Object.assign({ cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], landscape: true, sub: [] }, o); }
function boLocManHinh() { // mô tả bộ lọc đang chọn trên màn hình
  const m = $('#main'), out = [];
  m.querySelectorAll('.tabs a.on').forEach(a => out.push(a.textContent.replace(/\(\d[\d.,]*\)/g, '').trim()));
  m.querySelectorAll('.bar-f select, .bar-f input, .pad select, .pad input[type=date]').forEach(e => {
    if (e.closest('dialog') || e.type === 'checkbox' || e.type === 'hidden' || e.disabled) return;
    if (e.tagName === 'SELECT') { if (e.value === '') return; const t = ((e.selectedOptions[0] || {}).textContent || e.value).trim(), o0 = (e.options[0] || {}).textContent || '', lb = /^Mọi /.test(o0) ? o0.replace(/^Mọi /, '') : ((e.closest('label') || {}).firstChild || {}).textContent || ''; out.push(lb && lb.trim() ? `${lb.trim().replace(/^./, c => c.toUpperCase())}: ${t}` : t); }
    else if (e.type === 'date') { if (e.value) { const lb = (e.closest('label') || {}).textContent || ''; out.push(`${/đến/i.test(lb) ? 'đến' : 'từ'} ${dVN(e.value)}`); } }
    else if (e.value && e.value.trim()) out.push(`tìm "${e.value.trim()}"`);
  });
  m.querySelectorAll('[data-kieu].pri, [data-tt].pri').forEach(b => { const t = b.textContent.replace(/\(\d+\)/, '').trim(); if (t && !/^Mọi|^Tất cả/.test(t)) out.push(t); });
  return out.length ? 'Bộ lọc: ' + out.join(' · ') : 'Toàn bộ số liệu';
}
function domBaoCao() { // đọc đúng các bảng đang hiển thị trên màn hình
  const main = $('#main'), tables = [...main.querySelectorAll('table.g')].filter(t => !t.closest('dialog') && t.querySelector('thead'));
  if (!tables.length) return null;
  const txt = el => { if (!el) return ''; const c = el.cloneNode(true); c.querySelectorAll('button, input, select, .btn').forEach(x => x.remove()); c.querySelectorAll('br').forEach(b => b.replaceWith(' ')); c.querySelectorAll('*').forEach(x => x.before(' ')); return (c.textContent || '').replace(/\s+/g, ' ').trim(); };
  const ths = [...tables[0].querySelectorAll('thead tr:last-child th')];
  const bo = ths.map((th, i) => tables.every(t => [...t.querySelectorAll('tbody tr, tfoot tr')].every(tr => !tr.children[i] || !txt(tr.children[i]) || (tr.children.length === 1))) || (!txt(th) && tables.every(t => [...t.querySelectorAll('tbody tr')].every(tr => !tr.children[i] || !txt(tr.children[i])))));
  const cols = ths.map((th, i) => ({ h: txt(th), num: th.classList.contains('num'), i })).filter((c, i) => !bo[i]);
  const so = t => { const m = String(t).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/); return m ? E.toNum(m[0].replace(/[\s+]/g, '').replace('−', '-')) : null; };
  const kieuCot = cols.map(() => ({})), rows = [], dec = cols.map(() => -1), dai = cols.map(() => 0), tong = cols.map(() => 0), dem = cols.map(() => 0);
  tables.forEach((t, ti) => {
    if (tables.length > 1) { const h = t.closest('.panel') && t.closest('.panel').querySelector('header h2'); rows.push({ label: h ? h.textContent.trim() : `Bảng ${ti + 1}` }); }
    const lay = (tr, kind) => { const raw = [...tr.children]; if (raw.length === 1 && raw[0].colSpan > 1) { const tx = txt(raw[0]); if (tx && !raw[0].classList.contains('empty')) rows.push({ label: tx }); return; }
      const td = []; raw.forEach(el => { td.push(el); for (let k = 1; k < (el.colSpan || 1); k++) td.push(null); }); // trải ô gộp cột về đúng vị trí cột
      if (false) { const tx = td[0].textContent.trim(); if (tx && !td[0].classList.contains('empty')) rows.push({ label: tx }); return; }
      const cells = cols.map((c, k) => { const el = td[c.i]; if (!el) return null; const tx = txt(el), lk = loaiO(tx); if (lk && (el.colSpan || 1) === 1) kieuCot[k][lk] = (kieuCot[k][lk] || 0) + 1; const isN = c.num || el.classList.contains('num'), tk = isN ? (String(tx).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/) || [tx])[0] : tx; if ((el.colSpan || 1) === 1) { dai[k] = Math.max(dai[k], Math.min(tk.length, 60)); if (tk) { tong[k] += Math.min(tk.length, 80); dem[k]++; } }
        if (c.num || el.classList.contains('num')) { const v = so(tx); if (v != null) { const m = (String(tx).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/)[0]).match(/,(\d+)$/); dec[k] = Math.max(dec[k], m ? m[1].length : 0); return v; } } return tx || null; });
      if (cells.some(v => v != null && v !== '')) rows.push({ cells, kind }); };
    t.querySelectorAll('tbody tr').forEach(tr => { if (!tr.querySelector('td.empty') && !tr.classList.contains('sp')) lay(tr, tr.classList.contains('sub') ? 'sub' : undefined); });
    t.querySelectorAll('tfoot tr').forEach(tr => lay(tr, 'total'));
  });
  const keep = cols.map((c, k) => rows.some(r => r.cells && r.cells[k] != null && r.cells[k] !== '')); // bỏ cột trống hoàn toàn
  rows.forEach(r => { if (r.cells) r.cells = r.cells.filter((v, k) => keep[k]); });
  return mauBaoCao({ title: ($('#title').textContent || 'Báo cáo').toUpperCase(), sub: [boLocManHinh(), `Lập ngày ${dVN(todayISO())}`],
    cols: cols.filter((c, k) => keep[k]).map((c, k0) => { const k = cols.indexOf(c), hw = Math.max(...c.h.split(' ').map(x => x.length)) + 3, tb = dem[k] ? tong[k] / dem[k] : 0;
      const w = c.num ? Math.max(10, hw, dai[k] + 3) : Math.max(7, hw, Math.min(40, Math.max(Math.round(tb * 1.15) + 3, dai[k] <= 16 ? dai[k] + 2 : 0)));
      return { h: c.h, w, a: c.num ? 'r' : loaiCot(kieuCot[k]), f: c.num ? (dec[k] >= 4 ? 'n4' : dec[k] <= 0 ? 'n0' : 'n2') : undefined }; }), rows });
}
async function xuatManHinh(kieu) {
  const r = route(); let m = null;
  try {
    if (r === 'so-nhat-ky' && NKK.lim < 1e8) { const l0 = NKK.lim; NKK.lim = 1e9; render(); m = CUR_REPORT ? CUR_REPORT() : domBaoCao(); NKK.lim = l0; render(); }
    else m = CUR_REPORT ? CUR_REPORT() : domBaoCao();
  } catch (e) { console.error(e); }
  if (!m || !m.rows || !m.rows.length) { if (kieu === 'xlsx' && S.phieu.length) return modal('Xuất Excel', '<p>Màn hình này không có bảng để xuất theo bộ lọc. Xuất <b>toàn bộ dữ liệu</b> (nhiều sheet) thay thế?</p>', [{ label: 'Hủy' }, { label: 'Xuất toàn bộ', cls: 'pri', fn: () => exportExcel('all') }]); return toast('Màn hình này không có bảng để xuất.'); }
  if (kieu === 'xlsx') return reportExcel(m);
  const html = reportHtml(m);
  if (NATIVE) { const p = await window.native.savePdf({ html, landscape: m.landscape !== false, defaultName: (m.title || 'Bao_cao').replace(/[^\w\sÀ-ỹ-]/g, '').trim().replace(/\s+/g, '_') + '_' + todayISO() + '.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); }
  else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
}
function render() {
  if (ensureCatalog()) dataVer++; cacheOk();
  const r = route();
  $('#title').textContent = TITLES[r] || 'Tổng quan';
  renderNav(); renderFoot();
  const v = VIEWS[r] || VIEWS['tong-quan'];
  if (!S.phieu.length && !S.canXe.length && r === 'tong-quan') { $('#main').innerHTML = emptyState(); bindEmpty(); return; }
  CUR_REPORT = null;
  $('#main').innerHTML = (XEM_LT ? `<div class="msg warn" style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><b>Đang xem tệp lưu trữ ${esc(XEM_LT.file)}</b><span>(chỉ xem – không sửa, không lưu)</span><span style="flex:1"></span><button class="btn sm pri" id="lt_thoat">Thoát xem lưu trữ</button></div>` : ltNote(r)) + v.html();
  if (v.bind) v.bind();
  { const b = $('#lt_thoat'); if (b) b.onclick = thoatXemLT; }
}
function emptyState() {
  return `<div class="panel"><div class="empty"><b>Chưa có số liệu</b>
  Nhập file báo cáo xe đã cân xuất từ phần mềm cân để tạo phiếu nhập / xuất tự động.<br>
  Hàng mượn, điều chỉnh, độ khô, tiêu hao, kiểm kê… nhập thủ công trong app. Dữ liệu chỉ lưu trên máy này.<br><br>
  <button class="btn pri" id="eImport">Nhập phiếu cân</button> <a class="btn" href="#phieu">Nhập phiếu thủ công</a> <button class="btn" id="eRestore">Khôi phục từ bản sao lưu</button></div></div>`;
}
function bindEmpty() { $('#eImport').onclick = () => (typeof openCanImportDialog === 'function' ? openCanImportDialog() : $('#fImport').click()); $('#eRestore').onclick = () => $('#fRestore').click(); }
