// Mô-đun: view-phieu. Build ghép vào app.js tại dấu «MODULE:view-phieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Phiếu ----------
const PF = { loai: 'ALL', kieu: '', q: '', dot: '', kho: '', ht: '', lv: '', del: false, preset: '', sort: 'ngay', dir: 1, group: '', hidden: {}, sel: new Set(), cf: {}, collapsed: new Set(), last: null };
const RH = 34; // chiều cao dòng lưới (px) – dùng cho cuộn ảo
function gridCols(loai, thm, ibp) {
  const n2 = v => (v == null ? '' : f2(v)), n4 = v => (v == null ? '' : f4(v));
  const st = p => p.nguon === 'DAO' ? 'Phiếu đảo' : p.daHuy ? 'Đã hủy (đảo)' : ST[p.trangThai || 'THUC_TE'] || p.trangThai;
  const src = p => p.nguon === 'CAN' ? `Cân ${(p.canIds || []).length} xe` : p.src && p.src.row ? 'File cũ d.' + p.src.row : p.nguon && p.nguon !== 'DAO' ? p.nguon : 'Thủ công';
  const dkS = p => p.loai === 'SX' ? (p.dkNguon || '') + (p.dkTam ? ' (tạm)' : '') : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo xuất' : p.bdmtTay ? 'BDMT tay' : '';
  const sx = loai === 'SX', mix = loai !== 'SX';
  const cols = [
    { k: 'ngay', t: 'Ngày', v: p => p.ngay, txt: p => dVN(p.ngay), frz: true },
    { k: 'soCT', t: 'Số phiếu', v: p => p.soCT || '', txt: p => p.soCT || '' },
    { k: 'kieu', t: 'Kiểu phiếu', v: p => kieuOf(p), txt: p => kieuOf(p) },
    { k: 'dot', t: 'Lô', v: p => p.dot, txt: p => p.dot || '' },
    { k: 'hinhThuc', t: 'Hình thức', v: p => p.hinhThuc, txt: p => p.hinhThuc, tip: p => htTen(p.hinhThuc) },
    { k: 'kho', t: 'Kho', v: p => p.kho, txt: p => p.kho },
  ];
  const RM0 = new Map(S.phieu.map(p => [p.id, p])), REV0 = new Map(); S.phieu.forEach(x => { if (x.pairId && !x.deleted) REV0.set(x.pairId, x); });
  const doiUng = p => { if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') return '— (hao hụt, không nhập kho nào)'; const pr = (p.pairId && RM0.get(p.pairId)) || (p.loai === 'TT' && REV0.get(p.id)); return pr ? (pr.loai === 'XK' ? '← ' : '→ ') + pr.kho + (pr.soCT ? ' · ' + pr.soCT : '') : p.doiTac ? p.doiTac : ''; };
  if (!sx) cols.push({ k: 'doiUng', t: 'Kho đối ứng / đối tác', v: doiUng, txt: doiUng });
  if (sx) cols.push({ k: 'klGo', t: 'KL gỗ keo', n: 1, v: p => p.klGo, txt: p => n2(p.klGo) }, { k: 'mauDN', t: 'Mẫu ĐN', n: 1, v: p => p.mauDN, txt: p => n4(p.mauDN) }, { k: 'mauDH', t: 'Mẫu ĐH', n: 1, v: p => p.mauDH, txt: p => n4(p.mauDH) });
  const c = p => E.calc(p, thm);
  const isSX = p => p.loai === 'SX';
  cols.push({ k: 'mt', t: sx ? 'MT sau tiêu hao' : 'MT', n: 1, v: p => (isSX(p) ? c(p).sMT : p.mt), txt: p => n2(isSX(p) ? c(p).sMT : p.mt), sum: 1 },
    { k: 'doKho', t: 'Độ khô', n: 1, v: p => p.doKho, txt: p => n4(p.doKho) },
    { k: 'dkNguon', t: 'Nguồn độ khô', v: dkS, txt: dkS },
    { k: 'bdmt', t: 'BDMT', n: 1, v: p => (isSX(p) ? c(p).sBD : E.effBdmt(p)), txt: p => n2(isSX(p) ? c(p).sBD : E.effBdmt(p)), sum: 1 },
    { k: 'dk2', t: 'Độ khô đối chiếu', n: 1, v: p => p.dkThucTe != null ? p.dkThucTe : null, txt: p => (p.dkTraTheoXuat ? 'theo xuất' : n4(p.dkThucTe)), tip: () => 'Độ khô trả mượn thực tế (đối tác xác nhận)' },
    { k: 'cd', t: 'Cân đối', v: p => (p.canDoiId || p.canDoiTcId ? 'Đã cân đối' : ''), txt: p => (p.canDoiId || p.canDoiTcId ? 'Đã cân đối' : '') },
    { k: 'trangThai', t: 'Trạng thái', v: st, txt: st },
    { k: 'nguon', t: 'Chứng từ', v: src, txt: src },
    { k: 'ghiChu', t: 'Ghi chú', v: p => p.ghiChu || '', txt: p => p.ghiChu || '', wide: 1 });
  return cols;
}
function gridRows(cols, ibp) {
  let rows = filteredPhieu(ibp);
  const cf = PF.cf;
  for (const col of cols) {
    const f = (cf[col.k] || '').trim(); if (!f) continue;
    const m = col.n && f.match(/^([<>]=?|=)\s*(-?[\d.,]+)$/);
    if (m) { const x = E.toNum(m[2]); rows = rows.filter(p => { const v = col.v(p); if (v == null) return false; return m[1] === '>' ? v > x : m[1] === '>=' ? v >= x : m[1] === '<' ? v < x : m[1] === '<=' ? v <= x : Math.abs(v - x) < 0.005; }); }
    else { const q = f.toLowerCase(); rows = rows.filter(p => String(col.txt(p)).toLowerCase().includes(q)); }
  }
  const sc = cols.find(c => c.k === PF.sort) || cols[0];
  rows.sort((a, b) => { const x = sc.v(a), y = sc.v(b); if (x === y) return 0; if (x == null) return -PF.dir; if (y == null) return PF.dir; return (x > y ? 1 : -1) * PF.dir; });
  return rows;
}
const GROUPS = { '': 'Không nhóm', kho: 'Kho', dot: 'Lô', hinhThuc: 'Hình thức', thang: 'Tháng', trangThai: 'Trạng thái' };
function gridItems(rows, cols) {
  if (!PF.group) return rows.map(p => ({ p }));
  const key = p => PF.group === 'thang' ? p.ngay.slice(0, 7) : PF.group === 'trangThai' ? cols.find(c => c.k === 'trangThai').v(p) : p[PF.group] || '(trống)';
  const g = new Map(); rows.forEach(p => { const k = key(p); if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  const out = [];
  [...g.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).forEach(([k, ps]) => {
    const sums = {}; cols.filter(c => c.sum).forEach(c => (sums[c.k] = ps.filter(p => E.isActive(p)).reduce((s, p) => s + (c.v(p) || 0), 0)));
    out.push({ g: k, n: ps.length, sums, label: PF.group === 'thang' ? `Tháng ${k.slice(5)}/${k.slice(0, 4)}` : `${GROUPS[PF.group]} ${k}` + (PF.group === 'hinhThuc' ? ' – ' + htTen(k) : PF.group === 'kho' ? ' – ' + khoTen(k) : '') });
    if (!PF.collapsed.has(k)) ps.forEach(p => out.push({ p }));
  });
  return out;
}
// ===== Bộ lọc phiếu (lõi HAK Smart Filter): trạng thái PF ⇄ trạng thái chuẩn của lõi, bộ lọc đã lưu, chip điều kiện =====
// Bộ lọc đã lưu là dữ liệu của TỪNG công ty (có thể chứa tên khách hàng, biển số…): khóa localStorage gắn companyId + databaseId,
// không dùng khóa chung. Chưa biết công ty (chưa gọi initStoreScope) thì không đọc, không ghi (fail-closed).
// Màu / kính / nền (hak.kho.*) là tùy chọn giao diện của máy, không phải dữ liệu công ty nên giữ khóa chung.
let STORE_SCOPE = null;
const SF_SCOPED_KEYS = ['hak.sf.presets', 'hak.rf.presets'];
const scopedKey = k => (STORE_SCOPE ? k + '@' + STORE_SCOPE : null);
async function initStoreScope() {
  STORE_SCOPE = null;
  try {
    const c = NATIVE && window.native.companyContext ? await window.native.companyContext() : null;
    if (c && c.companyId && c.databaseId) STORE_SCOPE = c.companyId + '.' + c.databaseId;
    else if (!NATIVE) STORE_SCOPE = 'browser';
    // Chuyển khóa cũ (không phân công ty) CHỈ cho hồ sơ công ty mặc định đã có từ trước khi có đa công ty; công ty khác không bao giờ nhận.
    if (STORE_SCOPE && c && c.legacy) {
      for (const k of SF_SCOPED_KEYS) {
        const old = localStorage.getItem(k), nk = scopedKey(k);
        if (old != null) { if (localStorage.getItem(nk) == null) localStorage.setItem(nk, old); localStorage.removeItem(k); }
      }
    }
  } catch (e) { STORE_SCOPE = null; }
}
const SF_STORE = { getItem: k => { const nk = scopedKey(k); if (!nk) return null; try { return localStorage.getItem(nk); } catch (e) { return null; } }, setItem: (k, v) => { const nk = scopedKey(k); if (!nk) throw new Error('Chưa xác định công ty'); localStorage.setItem(nk, v); } };
const SF_PRESET = SF.presets(SF_STORE);
function pfToSf() {
  const sel = {}, one = {}, flag = {};
  if (PF.dot) sel.dot = [PF.dot]; if (PF.kho) sel.kho = [PF.kho]; if (PF.ht) sel.ht = [PF.ht];
  if (PF.lv) one.lv = PF.lv; if (PF.loai && PF.loai !== 'ALL') one.loai = PF.loai; if (PF.kieu) one.kieu = PF.kieu;
  if (PF.del) flag.del = true;
  return { q: PF.q, tu: PF.from, den: PF.to, ky: '', sel, one, flag };
}
function sfToPf(st) {
  const s = SF.normalize(st);
  PF.q = s.q; PF.from = s.tu; PF.to = s.den;
  PF.dot = (s.sel.dot || [])[0] || ''; PF.kho = (s.sel.kho || [])[0] || ''; PF.ht = (s.sel.ht || [])[0] || '';
  PF.lv = s.one.lv || ''; PF.loai = s.one.loai || 'ALL'; PF.kieu = s.one.kieu || ''; PF.del = !!s.flag.del;
  PF.sel.clear(); PF.cf = {};
}
function fChipsHtml() {
  const c = [];
  if (PF.q) c.push(['q', `Tìm: ${PF.q}`]);
  if (PF.from || PF.to) c.push(['date', `Ngày: ${PF.from ? dVN(PF.from) : '…'} → ${PF.to ? dVN(PF.to) : '…'}`]);
  if (PF.dot) c.push(['dot', `Lô: ${PF.dot}`]);
  if (PF.kho) c.push(['kho', `Kho: ${PF.kho}`]);
  if (PF.ht) c.push(['ht', `Hình thức: ${PF.ht} ${htTen(PF.ht)}`.trim()]);
  if (PF.lv) c.push(['lv', PF.lv === 'any' ? 'Có nghi vấn' : 'Nghi vấn cao']);
  if (PF.del) c.push(['del', 'Có phiếu đã hủy']);
  if (PF.kieu) c.push(['kieu', `Kiểu: ${PF.kieu}`]);
  if (!c.length) return '<span class="muted" style="font-size:12.5px">Đang xem toàn bộ phiếu (không có điều kiện lọc)</span>';
  return c.map(([k, t]) => `<span class="fchip">${esc(t)}<button data-chip="${k}" aria-label="Bỏ điều kiện ${esc(t)}" title="Bỏ điều kiện">✕</button></span>`).join('') + `<button class="btn sm danger fclear" id="fclr" title="Xóa toàn bộ điều kiện lọc">✕ Xóa bộ lọc <span class="badge" style="background:var(--neg);color:var(--on-pri,#fff);border-radius:10px;padding:1px 6px;font-size:11px;margin-left:4px">${c.length}</span></button>`;
}
function fChipsCount() {
  return [PF.q, PF.from || PF.to, PF.dot, PF.kho, PF.ht, PF.lv, PF.del, PF.kieu].filter(Boolean).length;
}
function fChipRemove(k) {
  if (k === 'q') PF.q = ''; else if (k === 'date') { PF.from = ''; PF.to = ''; }
  else if (k === 'kieu') PF.kieu = ''; else if (k === 'lv') PF.lv = ''; else if (k === 'del') PF.del = false;
  else PF[k] = '';
  PF.preset = ''; PF.sel.clear();
}
// ===== Bộ lọc đã lưu và chip điều kiện cho các màn hình khác (dùng chung lõi HAK Smart Filter) =====
// Mỗi màn hình khai báo: đối tượng trạng thái bộ lọc, giá trị mặc định, khóa ngày (tu / den), cờ (true/false), nhãn.
const SF_SCREENS = {
  'ton-lo': { obj: () => TL, def: { den: '', kho: '', lo: '' }, dates: { den: 'den' }, labels: { kho: 'Kho', lo: 'Lô' } },
  'xuat-ban': { obj: () => XB, def: { from: '', to: '', kho: '', lo: '', kh: '', tau: '', tt: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho', lo: 'Lô', kh: 'Khách', tau: 'Tàu', tt: 'Trạng thái' } },
  'nghi-van': { obj: () => NV, def: { lv: '', rule: '', show: false }, flags: ['show'], labels: { lv: 'Mức', rule: 'Loại lỗi', show: 'Hiện cả dòng đã xem xét' } },
  'so-nhat-ky': { obj: () => NKK, def: { from: '', to: '', kho: '', dot: '', ht: '', kieu: '', q: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho', dot: 'Lô', ht: 'Hình thức', kieu: 'Kiểu', q: 'Tìm' } },
  'hao-hut': { obj: () => HH, def: { lo: '', kho: '' }, dates: null, labels: { lo: 'Lô', kho: 'Kho' } },
  'tk-do-kho': { obj: () => TKD, def: { kho: '', from: '', to: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho' } },
  'tra-cuu': { obj: () => TC, def: { from: '', to: '' }, dates: { tu: 'from', den: 'to' }, labels: {} },
  'phieu-can': { obj: () => CF, def: { q: '', tram: '', nhom: '', lan: '', from: '', to: '', only: '' }, dates: { tu: 'from', den: 'to' }, labels: { tram: 'Trạm cân', nhom: 'Kiểu cân', lan: 'Lần nhập', only: 'Cảnh báo' } },
  'bc-can-hang': { obj: () => BCC, def: { q: '', from: '', to: '', tram: '', nhom: '', loaiHang: '', khachHang: '', khoHang: '', minKg: '', maxKg: '', viewMode: 'tonghop', groupBy: 'ngay' }, dates: { tu: 'from', den: 'to' }, labels: { q: 'Tìm', tram: 'Trạm', nhom: 'Kiểu cân', loaiHang: 'Loại hàng', khachHang: 'Khách hàng', khoHang: 'Kho nhận', minKg: 'Min kg', maxKg: 'Max kg', viewMode: 'Bảng', groupBy: 'Gom nhóm' }, vals: { viewMode: { tonghop: 'tổng hợp gom nhóm', chitiet: 'chi tiết từng phiếu' }, groupBy: { ngay: 'ngày cân lần 1', khachHang: 'khách hàng / đối tác', loaiHang: 'loại hàng', tram: 'trạm cân', bienSo: 'biển số xe', kieuCan: 'kiểu cân', khoHang: 'kho nhận' } } },
  'so-muon': { obj: () => SM, def: { den: '', lo: '' }, dates: { den: 'den' }, labels: { lo: 'Lô' } },
};
const SF_CUR = {};
function sfToState(id) {
  const c = SF_SCREENS[id], o = c.obj(), st = SF.empty();
  Object.keys(c.def).forEach(k => {
    const v = o[k]; if (v === '' || v == null || v === false) return;
    if (k === 'q') st.q = String(v);
    else if (c.dates && k === c.dates.tu) st.tu = String(v);
    else if (c.dates && k === c.dates.den) st.den = String(v);
    else if (c.flags && c.flags.includes(k)) st.flag[k] = true;
    else st.one[k] = String(v);
  });
  return st;
}
function sfFromState(id, st) {
  const c = SF_SCREENS[id], o = c.obj(), x = SF.normalize(st);
  Object.keys(c.def).forEach(k => { o[k] = c.def[k]; });
  if (x.q) o.q = x.q;
  if (c.dates && c.dates.tu && x.tu) o[c.dates.tu] = x.tu;
  if (c.dates && c.dates.den && x.den) o[c.dates.den] = x.den;
  Object.keys(x.one).forEach(k => { if (k in c.def) o[k] = x.one[k]; });
  if (c.flags) c.flags.forEach(k => { if (x.flag[k]) o[k] = true; });
}
function sfChips(id) {
  const c = SF_SCREENS[id], o = c.obj(), out = [];
  const dt = [];
  if (c.dates && c.dates.tu && o[c.dates.tu]) dt.push(`từ ${dVN(o[c.dates.tu])}`);
  if (c.dates && c.dates.den && o[c.dates.den]) dt.push(`đến ${dVN(o[c.dates.den])}`);
  if (dt.length) out.push(['date', `Ngày: ${dt.join(' ')}`]);
  Object.keys(c.def).forEach(k => {
    if (c.dates && (k === c.dates.tu || k === c.dates.den)) return;
    const v = o[k]; if (v === '' || v == null || v === false) return;
    // Giá trị mặc định của màn (vd Bảng tổng hợp, gom theo ngày) không phải là điều kiện lọc: không hiện chip, không đếm vào "Xóa bộ lọc"
    if (c.def[k] !== '' && v === c.def[k]) return;
    const lb = (c.labels && c.labels[k]) || k, vt = (c.vals && c.vals[k] && c.vals[k][v]) || v;
    out.push([k, c.flags && c.flags.includes(k) ? lb : `${lb}: ${vt === true ? 'có' : vt}`]);
  });
  return out;
}
// Hàm tiện ích chọn nhanh khoảng ngày (v3.2.2)
function getQuickDateRange(k) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (k === 'today') {
    const s = fmt(now);
    return { from: s, to: s };
  }
  if (k === 'yesterday') {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    const s = fmt(d);
    return { from: s, to: s };
  }
  if (k === '7days') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: fmt(d), to: fmt(now) };
  }
  if (k === 'this_month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { from: fmt(first), to: fmt(last) };
  }
  if (k === 'last_month') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: fmt(first), to: fmt(last) };
  }
  return { from: '', to: '' };
}

// Thanh bộ lọc đã lưu + chip điều kiện, đặt ở đầu mỗi màn hình (sfBind gắn sự kiện)
function sfTopBar(id) {
  const c = SF_SCREENS[id], chips = sfChips(id), cur = SF_CUR[id] || '';
  const opts = SF_PRESET.list(id).map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const dateRangeSel = c && c.dates ? `<select data-sfdate="${id}" title="Chọn nhanh khoảng ngày" style="max-width:130px"><option value="">Khoảng ngày…</option><option value="today">Hôm nay</option><option value="yesterday">Hôm qua</option><option value="7days">7 ngày qua</option><option value="this_month">Tháng này</option><option value="last_month">Tháng trước</option></select>` : '';
  const clrBtn = chips.length ? `<button class="btn sm danger fclear" data-sfclr="${id}" title="Xóa toàn bộ điều kiện lọc">✕ Xóa bộ lọc <span class="badge" style="background:var(--neg);color:var(--on-pri,#fff);border-radius:10px;padding:1px 6px;font-size:11px;margin-left:4px">${chips.length}</span></button>` : '';

  return `<div class="fbar" role="search" aria-label="Bộ lọc" style="margin-bottom:10px;border:1px solid var(--line2);border-radius:10px">
    <div class="fbar-row">${dateRangeSel}<select data-sfpre="${id}" aria-label="Bộ lọc đã lưu"><option value="">Bộ lọc đã lưu…</option>${opts}</select>
      <button class="btn sm" data-sfsave="${id}" title="Lưu các điều kiện đang lọc thành bộ lọc dùng lại">Lưu bộ lọc</button>
      ${cur ? `<button class="btn sm danger" data-sfdel="${id}" title="Xóa bộ lọc đã lưu đang chọn">Xóa bộ lọc đã lưu</button>` : ''}
    </div>
    <div class="fchips">${chips.length ? chips.map(([k, t]) => `<span class="fchip">${esc(t)}<button data-sfchip="${id}|${k}" aria-label="Bỏ điều kiện" title="Bỏ điều kiện">✕</button></span>`).join('') + clrBtn : '<span class="muted" style="font-size:12.5px">Không có điều kiện lọc riêng</span>'}</div></div>`;
}
function sfBind(id) {
  const c = SF_SCREENS[id], o = c.obj(), root = $('#main');
  const pre = root.querySelector(`select[data-sfpre="${id}"]`);
  if (pre) pre.onchange = e => { const r = e.target.value ? SF_PRESET.get(id, e.target.value) : null; if (r) { sfFromState(id, r.state); SF_CUR[id] = e.target.value; } else SF_CUR[id] = ''; render(); };
  const dr = root.querySelector(`select[data-sfdate="${id}"]`);
  if (dr && c.dates) {
    dr.onchange = e => {
      const rng = getQuickDateRange(e.target.value);
      if (c.dates.tu) o[c.dates.tu] = rng.from;
      if (c.dates.den) o[c.dates.den] = rng.to;
      render();
    };
  }
  const sv = root.querySelector(`button[data-sfsave="${id}"]`);
  if (sv) sv.onclick = () => {
    if (!sfChips(id).length) return toast('Chưa có điều kiện lọc nào để lưu.');
    modal('Lưu bộ lọc', `<label class="full">Tên bộ lọc <input id="sfpname" placeholder="VD: Tháng này – TS" maxlength="60" style="width:100%"></label>`, [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const name = d.querySelector('#sfpname').value.trim(); if (!name) { toast('Nhập tên bộ lọc.'); return false; }
      const r = SF_PRESET.save(id, name, sfToState(id)); if (!r.ok) { toast(r.msg || 'Không lưu được bộ lọc.'); return false; }
      SF_CUR[id] = name; toast(`Đã lưu bộ lọc "${name}".`); render(); return true; } }]);
  };
  const dl = root.querySelector(`button[data-sfdel="${id}"]`);
  if (dl) dl.onclick = () => { SF_PRESET.remove(id, SF_CUR[id]); SF_CUR[id] = ''; render(); };
  root.querySelectorAll(`button[data-sfchip^="${id}|"]`).forEach(b => b.onclick = () => {
    const k = b.dataset.sfchip.split('|')[1];
    if (k === 'date') { if (c.dates.tu) o[c.dates.tu] = ''; if (c.dates.den) o[c.dates.den] = ''; }
    else o[k] = c.def[k];
    SF_CUR[id] = ''; render();
  });
  const cl = root.querySelectorAll(`button[data-sfclr="${id}"]`);
  cl.forEach(b => b.onclick = () => { Object.keys(c.def).forEach(k => { o[k] = c.def[k]; }); SF_CUR[id] = ''; render(); });
}
VIEWS['phieu'] = {
  html() {
    const L = lists(), ibp = issuesByPhieu(), thm = E.thMap(S.tieuHao);
    const all = gridCols(PF.loai, thm, ibp), hid = PF.hidden[PF.loai] || [], cols = all.filter(c => !hid.includes(c.k));
    const rows = gridRows(cols, ibp);
    this._st = { cols, rows, items: gridItems(rows, cols), ibp };
    const tot = {}; cols.filter(c => c.sum).forEach(c => (tot[c.k] = rows.filter(p => E.isActive(p)).reduce((s, p) => s + (c.v(p) || 0), 0)));
    const arrow = k => (PF.sort === k ? (PF.dir > 0 ? ' ▲' : ' ▼') : '');
    const nSel = [...PF.sel].filter(id => rows.some(p => p.id === id)).length;
    const heTh = p => /Cân đối|Chênh lệch|Cân bằng|Điều chỉnh âm kho/.test(kieuOf(p)) || p.canBang || p.tuDong, act0 = S.phieu.filter(p => !p.deleted);
    const TABS = [['ALL', 'Tất cả', act0.length], ['NHAP', 'Nhập', act0.filter(p => p.loai === 'TT' && !heTh(p)).length], ['SX', 'Nhập sản xuất', act0.filter(p => p.loai === 'SX').length], ['XK', 'Xuất', act0.filter(p => p.loai === 'XK' && !heTh(p)).length], ['CD', 'Cân đối', act0.filter(heTh).length]];
    const presetOpts = SF_PRESET.list('phieu').map(n => `<option ${PF.preset === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const dateWarn = SF.dateProblem(pfToSf()) ? 'Từ ngày lớn hơn đến ngày: không có phiếu nào khớp' : '';
    const chipsHtml = fChipsHtml();
    const kieus = [...new Set(act0.filter(p => PF.loai === 'ALL' || (PF.loai === 'CD' ? heTh(p) : PF.loai === 'NHAP' ? p.loai === 'TT' && !heTh(p) : PF.loai === 'XK' ? p.loai === 'XK' && !heTh(p) : p.loai === PF.loai)).map(kieuOf))].sort();
    return `<div class="tabs">${TABS.map(([k, t, n]) => `<a href="#phieu" data-loai="${k}" class="${PF.loai === k ? 'on' : ''}">${t} <span class="muted">(${n})</span></a>`).join('')}</div>
    ${kieus.length > 1 ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:-6px 0 10px"><button class="btn sm ${!PF.kieu ? 'pri' : ''}" data-kieu="">Mọi kiểu</button>${kieus.map(k => `<button class="btn sm ${PF.kieu === k ? 'pri' : ''}" data-kieu="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
    <div class="panel">
      <div class="fbar" role="search" aria-label="Bộ lọc phiếu">
        <div class="fbar-row">
          <div class="fsearch"><input type="search" id="fq" placeholder="Tìm nhanh: số chứng từ, lô, kho, ghi chú (không cần gõ dấu)" aria-label="Tìm nhanh" value="${esc(PF.q)}"></div>
          <div class="fdate">
            <select id="fqdate" title="Chọn nhanh khoảng ngày" style="max-width:130px;margin-right:4px"><option value="">Khoảng ngày…</option><option value="today">Hôm nay</option><option value="yesterday">Hôm qua</option><option value="7days">7 ngày qua</option><option value="this_month">Tháng này</option><option value="last_month">Tháng trước</option></select>
            <label>Từ <input type="date" id="ffrom" value="${PF.from || ''}"></label><label>đến <input type="date" id="fto" value="${PF.to || ''}"></label>
          </div>
          <select id="fpre" aria-label="Bộ lọc đã lưu"><option value="">Bộ lọc đã lưu…</option>${presetOpts}</select>
          <button class="btn sm" id="fsave" title="Lưu các điều kiện đang lọc thành bộ lọc dùng lại">Lưu bộ lọc</button>
          ${PF.preset ? '<button class="btn sm danger" id="fdelp" title="Xóa bộ lọc đã lưu đang chọn">Xóa bộ lọc đã lưu</button>' : ''}
          ${dateWarn ? `<span class="fwarn" role="alert">${dateWarn}</span>` : ''}
        </div>
        <div class="fbar-row">
          ${sel('fdot', L.dot, PF.dot, 'Mọi lô')}${sel('fkho', L.kho, PF.kho, 'Mọi kho')}${sel('fht', L.hinhThuc, PF.ht, 'Mọi hình thức')}
          <select id="flv" aria-label="Nghi vấn"><option value="">Mọi dòng</option><option value="any" ${PF.lv === 'any' ? 'selected' : ''}>Có nghi vấn</option><option value="CAO" ${PF.lv === 'CAO' ? 'selected' : ''}>Nghi vấn cao</option></select>
          <label>Nhóm theo <select id="fgr">${Object.entries(GROUPS).map(([k, t]) => `<option value="${k}" ${PF.group === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label><input type="checkbox" id="fdel" ${PF.del ? 'checked' : ''}> Phiếu đã hủy</label>
          <span style="flex:1"></span>
          <span class="muted" id="gsel">${rows.length} dòng${nSel ? ` · <b>${nSel} đang chọn</b>` : ''}</span>
          <div style="position:relative"><button class="btn" id="bCols">Cột ▾</button><div id="colPop" class="pop" hidden>${all.map(c => `<label><input type="checkbox" data-col="${c.k}" ${hid.includes(c.k) ? '' : 'checked'}> ${c.t}</label>`).join('')}</div></div>
          <button class="btn danger" id="bDel" ${nSel ? '' : 'disabled'}>Xóa ${nSel || ''} phiếu</button>
          <button class="btn" id="bDk" title="Gán độ khô cho các phiếu đang chọn (hoặc đang lọc) chưa có độ khô">Gán độ khô</button>
          <button class="btn pri" id="bAdd">Thêm phiếu ▾</button>
        </div>
        <div class="fchips" id="fchips" aria-label="Điều kiện đang lọc">${chipsHtml}</div>
      </div>
      <div class="tw grid" id="gw" tabindex="0" style="height:calc(100vh - 262px);max-height:none"><table class="g grid">
      <thead><tr><th class="fz c0"><input type="checkbox" id="gAll" title="Chọn tất cả dòng đang lọc"></th><th class="fz c1"></th>${cols.map(c => `<th class="sort ${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''}" data-k="${c.k}">${c.t}${arrow(c.k)}</th>`).join('')}</tr>
      <tr class="flt"><th class="fz c0"></th><th class="fz c1"></th>${cols.map(c => `<th class="${c.frz ? 'fz c2' : ''}"><input data-cf="${c.k}" value="${esc(PF.cf[c.k] || '')}" placeholder="${c.n ? '>100, <0,5' : 'lọc…'}"></th>`).join('')}</tr></thead>
      <tbody id="gb"></tbody>
      <tfoot><tr><td class="fz c0"></td><td class="fz c1"></td>${cols.map(c => `<td class="${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''}">${c.frz ? 'Tổng' : c.sum ? f2(tot[c.k]) : ''}</td>`).join('')}</tr></tfoot></table></div>
      <div class="pad muted" style="font-size:12px;padding:8px 16px">Bấm dòng để mở phiếu · tích ô đầu dòng để chọn (Shift để chọn liền mạch) · chuột phải để mở menu · Ctrl+C sao chép dòng chọn dán vào Excel · lọc số dùng &gt;, &lt;, =</div>
    </div>`;
  },
  bind() {
    const st = this._st, gw = $('#gw'), gb = $('#gb'), cols = st.cols;
    const paint = () => {
      const items = st.items, top = gw.scrollTop, h = gw.clientHeight, start = Math.max(0, Math.floor(top / RH) - 15), end = Math.min(items.length, Math.ceil((top + h) / RH) + 15);
      const cs = cols.length + 2;
      let html = `<tr class="sp"><td colspan="${cs}" style="padding:0;border:0;height:${start * RH}px"></td></tr>`;
      for (let i = start; i < end; i++) {
        const it = items[i];
        if (it.g != null) { html += `<tr class="grp" data-g="${esc(it.g)}"><td class="fz c0"></td><td class="fz c1">${PF.collapsed.has(it.g) ? '▸' : '▾'}</td>${cols.map((c, ci) => ci === 0 ? `<td class="fz c2" colspan="1"><b>${esc(it.label)}</b> <span class="muted">(${it.n})</span></td>` : `<td class="${c.n ? 'num' : ''}">${c.sum ? '<b>' + f2(it.sums[c.k]) + '</b>' : ''}</td>`).join('')}</tr>`; continue; }
        const p = it.p, iss = st.ibp.get(p.id), w = worst(iss), on = PF.sel.has(p.id);
        html += `<tr class="click ${on ? 'on' : ''} ${p.deleted ? 'del' : ''} ${E.isActive(p) ? '' : 'plan'} ${PF.group ? 'kid' : ''}" data-id="${p.id}" data-i="${i}"><td class="fz c0"><input type="checkbox" class="gchk" ${on ? 'checked' : ''}></td><td class="fz c1">${w ? `<span class="dot ${w}" title="${esc(iss.map(x => x.msg).join('\n'))}"></span>` : ''}</td>${cols.map(c => `<td class="${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''} ${c.wide ? 'gw' : ''}" ${c.tip ? `title="${esc(c.tip(p))}"` : !c.n && String(c.txt(p)).length > 14 ? `title="${esc(c.txt(p))}"` : ''}>${esc(c.txt(p))}</td>`).join('')}</tr>`;
      }
      html += `<tr class="sp"><td colspan="${cs}" style="padding:0;border:0;height:${Math.max(0, items.length - end) * RH}px"></td></tr>`;
      if (!items.length) html = `<tr><td colspan="${cs}" class="empty">Không có phiếu phù hợp bộ lọc.</td></tr>`;
      gb.innerHTML = html;
    };
    paint();
    let raf = 0; gw.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
    const selInfo = () => { const n = st.rows.filter(p => PF.sel.has(p.id)).length; $('#gsel').innerHTML = `${st.rows.length} dòng${n ? ` · <b>${n} đang chọn</b>` : ''}`; const bd = $('#bDel'); if (bd) { bd.disabled = !n; bd.textContent = `Xóa ${n || ''} phiếu`; } };
    gb.addEventListener('click', e => {
      const tr = e.target.closest('tr'); if (!tr) return;
      if (tr.dataset.g != null) { const g = tr.dataset.g; PF.collapsed.has(g) ? PF.collapsed.delete(g) : PF.collapsed.add(g); st.items = gridItems(st.rows, cols); paint(); return; }
      const id = tr.dataset.id; if (!id) return;
      if (e.target.classList.contains('gchk')) {
        const i = +tr.dataset.i;
        if (e.shiftKey && PF.last != null) { const [a, b] = [Math.min(PF.last, i), Math.max(PF.last, i)]; for (let k = a; k <= b; k++) { const it = st.items[k]; if (it && it.p) PF.sel.add(it.p.id); } }
        else e.target.checked ? PF.sel.add(id) : PF.sel.delete(id);
        PF.last = i; paint(); selInfo(); return;
      }
      editPhieu(id);
    });
    $('#gAll').onchange = e => { if (e.target.checked) st.rows.forEach(p => PF.sel.add(p.id)); else PF.sel.clear(); paint(); selInfo(); };
    const selected = () => st.rows.filter(p => PF.sel.has(p.id));
    const tsv = ps => [cols.map(c => c.t).join('\t')].concat(ps.map(p => cols.map(c => { const v = c.v(p); return c.n && typeof v === 'number' ? String(E.r6(v)).replace('.', ',') : String(c.txt(p)).replace(/\t|\n/g, ' '); }).join('\t'))).join('\n');
    const copy = async ps => { try { await navigator.clipboard.writeText(tsv(ps)); toast(`Đã sao chép ${ps.length} dòng – dán vào Excel bằng Ctrl+V.`); } catch (e) { toast('Không sao chép được: ' + e.message); } };
    CUR_REPORT = () => { const vis = cols.filter(c => !c.frz || true); const TT = { ALL: 'Tất cả phiếu', NHAP: 'Phiếu nhập', SX: 'Phiếu nhập sản xuất', XK: 'Phiếu xuất', CD: 'Phiếu cân đối' };
      const sumIdx = vis.map(c => !!c.sum), tot = vis.map(c => (c.sum ? st.rows.reduce((a, p) => a + (+c.v(p) || 0), 0) : null)); tot[0] = 'Cộng (' + st.rows.length + ' phiếu)';
      return mauBaoCao({ title: 'BẢNG KÊ ' + (TT[PF.loai] || 'PHIẾU').toUpperCase(), sub: [boLocManHinh(), `Lập ngày ${dVN(todayISO())}`],
        cols: vis.map(c => ({ h: c.t, w: c.wide ? 34 : c.n ? 12 : Math.max(8, Math.min(22, c.t.length + 4)), a: c.n ? 'r' : 'l', f: c.n ? (/khô/i.test(c.t) ? 'n4' : 'n2') : undefined })),
        rows: st.rows.map(p => ({ cells: vis.map(c => { const v = c.v(p); return c.n ? (typeof v === 'number' ? v : null) : (c.txt(p) || null); }) })).concat([{ kind: 'total', cells: tot.map((v, i) => (i === 0 ? v : sumIdx[i] ? v : null)) }]) }); };
    const xls = ps => { const ws = XLSX.utils.aoa_to_sheet([cols.map(c => c.t)].concat(ps.map(p => cols.map(c => { const v = c.v(p); return c.n ? (v == null ? null : E.r6(v)) : c.txt(p); })))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Phieu'); writeXlsx(wb, `Phieu_${PF.loai}_${todayISO()}.xlsx`); };
    gw.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !/input/i.test(e.target.tagName)) { const ps = selected(); if (ps.length) { e.preventDefault(); copy(ps); } }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !/input/i.test(e.target.tagName)) { e.preventDefault(); st.rows.forEach(p => PF.sel.add(p.id)); paint(); selInfo(); }
    });
    gb.addEventListener('contextmenu', e => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault();
      const id = tr.dataset.id; if (!PF.sel.has(id)) { PF.sel.clear(); PF.sel.add(id); paint(); selInfo(); }
      const ps = selected(), one = ps.length === 1 ? S.phieu.find(x => x.id === ps[0].id) : null;
      const items = [['Mở phiếu', () => editPhieu(id)], [`Sao chép ${ps.length} dòng (dán Excel)`, () => copy(ps)], [`Xuất Excel ${ps.length} dòng đã chọn`, () => { const f0 = CUR_REPORT; const rows0 = st.rows; st.rows = ps; const m = CUR_REPORT(); st.rows = rows0; reportExcel(m); }], [`Gán độ khô cho ${ps.length} dòng`, () => bulkDoKho(ps)]];
      items.push([`In ${ps.length} phiếu nhập / xuất kho`, () => inPhieu(ps.map(p => p.id), false)], [`Lưu PDF ${ps.length} phiếu`, () => inPhieu(ps.map(p => p.id), true)]);
      items.push([`Đổi kho ${ps.length} phiếu…`, () => doiKho(ps.map(p => p.id))]);
      items.push([`Xóa ${ps.length} phiếu…`, () => xoaPhieu(ps.map(p => p.id)).then(ok => { if (ok) PF.sel.clear(); })]);
      if (one && (one.trangThai || 'THUC_TE') === 'THUC_TE' && !one.daHuy && one.nguon !== 'DAO' && one.nguon !== 'DCAM' && !loDong(one.dot) && !daKhoa(one.ngay)) items.push(['Hủy bằng phiếu đảo (giữ phiếu gốc)…', () => huyDao(one)]);
      items.push(['Bỏ chọn tất cả', () => { PF.sel.clear(); paint(); selInfo(); }]);
      ctxMenu(e.clientX, e.clientY, items);
    });
    document.querySelectorAll('.tabs a[data-loai]').forEach(a => a.onclick = e => { e.preventDefault(); PF.loai = a.dataset.loai; PF.kieu = ''; PF.sel.clear(); PF.cf = {}; render(); });
    document.querySelectorAll('[data-kieu]').forEach(b => b.onclick = () => { PF.kieu = b.dataset.kieu; PF.sel.clear(); render(); });
    const re = () => render();
    $('#fq').oninput = e => { PF.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#fq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    const fqd = $('#fqdate');
    if (fqd) fqd.onchange = e => { const rng = getQuickDateRange(e.target.value); PF.from = rng.from; PF.to = rng.to; PF.sel.clear(); re(); };
    const frst = $('#freset');
    if (frst) frst.onclick = () => { PF.q = ''; PF.from = ''; PF.to = ''; PF.dot = ''; PF.kho = ''; PF.ht = ''; PF.lv = ''; PF.del = false; PF.kieu = ''; PF.preset = ''; PF.sel.clear(); re(); };
    $('#fdot').onchange = e => { PF.dot = e.target.value; re(); };
    $('#ffrom').onchange = e => { PF.from = e.target.value; PF.sel.clear(); re(); };
    $('#fto').onchange = e => { PF.to = e.target.value; PF.sel.clear(); re(); };
    const fc = $('#fclrd'); if (fc) fc.onclick = () => { PF.from = ''; PF.to = ''; re(); };
    $('#fkho').onchange = e => { PF.kho = e.target.value; re(); };
    $('#fht').onchange = e => { PF.ht = e.target.value; re(); };
    $('#flv').onchange = e => { PF.lv = e.target.value; re(); };
    $('#fdel').onchange = e => { PF.del = e.target.checked; re(); };
    $('#fgr').onchange = e => { PF.group = e.target.value; PF.collapsed.clear(); re(); };
    // Bộ lọc đã lưu, chip điều kiện, xóa tất cả
    $('#fpre').onchange = e => { const r = e.target.value ? SF_PRESET.get('phieu', e.target.value) : null; if (r) { sfToPf(r.state); PF.preset = e.target.value; } else PF.preset = ''; re(); };
    $('#fsave').onclick = () => {
      if (!(PF.q || PF.from || PF.to || PF.dot || PF.kho || PF.ht || PF.lv || PF.del || PF.kieu || PF.loai !== 'ALL')) return toast('Chưa có điều kiện lọc nào để lưu.');
      modal('Lưu bộ lọc', `<label class="full">Tên bộ lọc <input id="fpname" placeholder="VD: Lô 3.2025 – TS" maxlength="60" style="width:100%"></label>`, [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
        const name = d.querySelector('#fpname').value.trim(); if (!name) { toast('Nhập tên bộ lọc.'); return false; }
        const r = SF_PRESET.save('phieu', name, pfToSf());
        if (!r.ok) { toast(r.msg || 'Không lưu được bộ lọc.'); return false; }
        PF.preset = name; toast(`Đã lưu bộ lọc "${name}".`); render(); return true; } }]);
    };
    const fdp = $('#fdelp'); if (fdp) fdp.onclick = () => { if (PF.preset) SF_PRESET.remove('phieu', PF.preset); PF.preset = ''; re(); };
    document.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { fChipRemove(b.dataset.chip); re(); });
    const fcl = $('#fclr'); if (fcl) fcl.onclick = () => { PF.q = ''; PF.from = ''; PF.to = ''; PF.dot = ''; PF.kho = ''; PF.ht = ''; PF.lv = ''; PF.del = false; PF.kieu = ''; PF.preset = ''; PF.sel.clear(); re(); };
    document.querySelectorAll('input[data-cf]').forEach(inp => inp.oninput = () => { PF.cf[inp.dataset.cf] = inp.value; clearTimeout(this.t2); const k = inp.dataset.cf; this.t2 = setTimeout(() => { re(); const x = document.querySelector(`input[data-cf="${k}"]`); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 250); });
    document.querySelectorAll('th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; PF.dir = PF.sort === k ? -PF.dir : 1; PF.sort = k; re(); });
    // Bảng chọn cột: chỉ gắn lắng nghe "bấm ra ngoài để đóng" khi đang mở, gỡ ngay khi đóng (trước đây gắn một lần mỗi lần vẽ,
    // bị tiêu mất ở cú bấm đầu tiên bất kỳ nên mở lần sau không tự đóng).
    const dongColPop = () => { const p = $('#colPop'); if (p) p.hidden = true; document.removeEventListener('click', dongColPop); };
    $('#bCols').onclick = e => {
      e.stopPropagation(); const p = $('#colPop');
      if (p.hidden) { p.hidden = false; document.addEventListener('click', dongColPop); } else dongColPop();
    };
    $('#colPop').onclick = e => e.stopPropagation();
    document.querySelectorAll('#colPop input[data-col]').forEach(cb => cb.onchange = () => { const h = new Set(PF.hidden[PF.loai] || []); cb.checked ? h.delete(cb.dataset.col) : h.add(cb.dataset.col); PF.hidden[PF.loai] = [...h]; re(); });
    $('#bAdd').onclick = e => { e.stopPropagation(); menuThemPhieu(e.currentTarget); };
    $('#bDel').onclick = () => { const ps = selected(); if (ps.length) xoaPhieu(ps.map(p => p.id)).then(ok => { if (ok) PF.sel.clear(); }); };
    $('#bDk').onclick = () => { const ps = selected(); bulkDoKho(ps.length ? ps : filteredPhieu()); };
  },
};
function ctxMenu(x, y, items) {
  let m = $('#ctx'); if (m) m.remove();
  m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx';
  items.forEach(([t, fn]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { m.remove(); fn(); }; m.appendChild(b); });
  document.body.appendChild(m);
  const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }), 0);
}
function filteredPhieu(ibp) {
  ibp = ibp || issuesByPhieu();
  const heTh = p => /Cân đối|Chênh lệch|Cân bằng|Điều chỉnh âm kho/.test(kieuOf(p)) || p.canBang || p.tuDong;
  let rows = RP().filter(p => (PF.del || !p.deleted) && (PF.loai === 'ALL' ? true : PF.loai === 'CD' ? heTh(p) : PF.loai === 'NHAP' ? p.loai === 'TT' && !heTh(p) : PF.loai === 'XK' ? p.loai === 'XK' && !heTh(p) : p.loai === PF.loai));
  if (PF.kieu) rows = rows.filter(p => kieuOf(p) === PF.kieu);
  if (PF.from) rows = rows.filter(p => p.ngay >= PF.from);
  if (PF.to) rows = rows.filter(p => p.ngay <= PF.to);
  if (PF.dot) rows = rows.filter(p => p.dot === PF.dot);
  if (PF.kho) rows = rows.filter(p => p.kho === PF.kho);
  if (PF.ht) rows = rows.filter(p => p.hinhThuc === PF.ht);
  if (PF.lv) rows = rows.filter(p => (ibp.get(p.id) || []).some(i => PF.lv === 'any' || i.level === PF.lv));
  if (PF.q) { const q = SF.fold(PF.q); rows = rows.filter(p => SF.hay([p.soCT, p.ngay, p.dot, p.kho, p.hinhThuc, p.ghiChu, p.mt, p.klGo, p.bdmt, p.src && p.src.row]).includes(q)); }
  return rows;
}
function bulkDoKho(rows) {
  const raw = new Map(S.phieu.map(p => [p.id, p]));
  const canGan = rows.map(p => raw.get(p.id)).filter(p => p && !p.deleted && p.doKho == null && !p.bdmtTay && !isAutoDk(p.doKhoTheo) && p.doKhoTheo !== 'THEO_XUAT');
  // Kỳ đã khóa sổ / lô đã đóng: không gán hàng loạt (sửa từng phiếu sau khi mở khóa, có ghi lý do)
  const target = canGan.filter(p => !daKhoa(p.ngay) && !loDong(p.dot)), nKhoa = canGan.length - target.length;
  if (!target.length && nKhoa) return toast(`${nKhoa} phiếu chưa có độ khô thuộc kỳ đã khóa sổ / lô đã đóng – không gán hàng loạt được.`);
  if (!target.length) return toast('Không có phiếu nào cần gán: các phiếu đang lọc đã có độ khô hoặc đang tự tính (bình quân thời điểm / theo phiếu xuất).');
  const d1 = target.map(p => p.ngay).sort()[0], d2 = target.map(p => p.ngay).sort().pop();
  const NHOM = { ALL: '', NHAP: 'nhập', SX: 'nhập sản xuất', XK: 'xuất', CD: 'cân đối' };   // nhãn theo tab lọc (LOAI chỉ có TT/SX/XK)
  const nhom = NHOM[PF.loai] != null ? NHOM[PF.loai] : String(LOAI[PF.loai] || '').toLowerCase();
  modal('Gán độ khô', `<p>Gán cho <b>${target.length}</b> phiếu ${nhom ? nhom + ' ' : ''}đang lọc chưa có độ khô (từ ${dVN(d1)} đến ${dVN(d2)}). Phiếu đã có độ khô giữ nguyên.${nKhoa ? ` Bỏ qua ${nKhoa} phiếu thuộc kỳ đã khóa sổ / lô đã đóng.` : ''}</p>
    <div class="form"><label for="bdk">Độ khô</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="bdk" placeholder="VD 0,4773">
    <label for="bgc">Căn cứ</label><input id="bgc" placeholder="VD kết quả phân tích mẫu tháng 10"></div><div id="berr"></div>`,
    [{ label: 'Hủy' }, { label: 'Gán độ khô', cls: 'pri', fn: d => {
      const v = E.toNum(d.querySelector('#bdk').value);
      if (v == null || v <= 0 || v >= 1) { d.querySelector('#berr').innerHTML = '<div class="msg err">Độ khô phải trong khoảng 0–1.</div>'; return false; }
      snapshotUndo(); const cc = d.querySelector('#bgc').value.trim(); let nPair = 0;
      for (const p of target) {
        const before = JSON.parse(JSON.stringify(p)); p.doKho = v;
        if (p.loai !== 'SX' && p.mt != null) p.bdmt = p.mt * v;
        bump(p); log('GAN_DO_KHO', p.id, `độ khô → ${v}${cc ? ' (' + cc + ')' : ''}`, { before });
        if (syncPairDoKho(p, null)) nPair++;
      }
      save(); render(); toast(`Đã gán độ khô cho ${target.length} phiếu${nPair ? ` và ${nPair} phiếu đi cặp` : ''}.`);
    } }]);
}
function bindRowOpen() { document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { if (tr.dataset.id) editPhieu(tr.dataset.id); }); }

// Nhân bản phiếu: chỉ lấy số liệu và cách tính, bỏ liên kết cặp / cân đối / số chứng từ; ngày = hôm nay, chứng thư để trống
const KHONG_NHAN_BAN = ['CAN', 'CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CL', 'DAO', 'DCAM'];
const canNhanBan = q => !!q && !q.tuDong && !q.deleted && !q.daHuy && !KHONG_NHAN_BAN.includes(q.nguon) && q.nguon !== 'DAO';
function nhanBanTu(src) {
  const c = JSON.parse(JSON.stringify(src));
  ['soCT', 'src', 'pairId', 'canIds', 'canDoiId', 'canDoiTcId', 'refN', 'refX', 'chenhCua', 'tuDong', 'nguon', 'daHuy', 'deletedReason', 'createdAt', 'createdBy', 'version', 'dkTheoCT', 'muonNguon', 'canBang', 'cbBD', 'cdxbKho', 'kqlLo', 'buTruId', 'phieuIds', 'canDoiKy']
    .forEach(k => { delete c[k]; });
  c.id = uid(src.loai); c.deleted = false; c.trangThai = 'THUC_TE'; c.ngay = todayISO(); c.ky = E.kyOf(c.ngay);
  c.thamChieu = ''; c.ghiChu = `Nhân bản từ phiếu ${src.soCT || src.id}` + (src.ghiChu ? '; ' + src.ghiChu : '');
  if (c.doKhoTheo === 'THEO_XUAT') c.doKhoTheo = 'BQ_TT';
  return c;
}
// ---- Đọc chứng thư giám định (dán nội dung PDF): điền độ khô thực tế, tham chiếu, ghi chú tàu ----
function cttHtml() {
  return `<div class="full" style="border:1px dashed var(--line3);border-radius:8px;padding:8px 10px;margin:4px 0">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Chứng thư giám định</b> <button type="button" class="btn sm" id="e_ctt_open">Đọc chứng thư…</button> ${NATIVE ? '<button type="button" class="btn sm" id="e_ctt_pdf">Đọc số liệu từ file PDF…</button>' : ''} <span class="muted" style="font-size:12px">Mở PDF, bôi đen toàn bộ, Ctrl+C rồi dán vào ô bên dưới.</span></div>
    <div id="e_ctt_box" hidden style="margin-top:8px">
      <textarea id="e_ctt_txt" rows="5" style="width:100%" placeholder="Dán nội dung chứng thư vào đây"></textarea>
      <div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn sm" id="e_ctt_doc">Phân tích</button></div>
      <div id="e_ctt_kq" class="muted" style="margin-top:8px;font-size:13px"></div>
    </div></div>`;
}
function ctFileHtml(p, locked) {
  if (!NATIVE) return '';
  return `<div class="full" id="e_ctf_box" style="border:1px solid var(--line3);border-radius:8px;padding:8px 10px;margin:4px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>File chứng thư (PDF)</b> <span class="muted" style="font-size:13px">${p.chungThuFile ? esc(p.chungThuTen || p.chungThuFile.split('/').pop()) : 'Chưa đính kèm'}</span>${p.chungThuFile ? ' <button type="button" class="btn sm" id="e_ctf_open">Mở</button>' : ''}${locked ? '' : ` <button type="button" class="btn sm" id="e_ctf_add">${p.chungThuFile ? 'Thay file' : 'Đính kèm PDF…'}</button>${p.chungThuFile ? ' <button type="button" class="btn sm danger" id="e_ctf_del">Gỡ</button>' : ''}`}</div>`;
}
function wireCtFile(d, p, old, locked) {
  if (!NATIVE || !d.querySelector('#e_ctf_box')) return;
  const cur = () => (S.phieu.find(x => x.id === old.id) || p);
  const setFile = (rel, name) => {
    d._setCtFile = setFile;
    const q = S.phieu.find(x => x.id === old.id);
    [p, q].forEach(o => { if (o) { o.chungThuFile = rel || undefined; o.chungThuTen = name || undefined; } });
    if (q) { bump(q); log('DINH_KEM_CT', old.id, rel ? `${name}` : 'gỡ chứng thư'); }
    save();
    const box = d.querySelector('#e_ctf_box'); box.outerHTML = ctFileHtml(p, locked); wireCtFile(d, p, old, locked);
  };
  d._setCtFile = setFile;
  const bind = (sel, fn) => { const b = d.querySelector(sel); if (b) b.onclick = fn; };
  bind('#e_ctf_open', async () => { const err = await window.native.ctOpen(cur().chungThuFile); if (typeof err === 'string' && err) toast(err); });
  bind('#e_ctf_add', async () => { try { const r = await window.native.ctAttach({ phieuId: old.id }); if (r) { setFile(r.file, r.name); toast('Đã đính kèm chứng thư.'); } } catch (err) { toast(err.message || String(err)); } });
  bind('#e_ctf_del', async () => { const f = cur().chungThuFile; if (!f) return; const r = await confirmReason('Gỡ chứng thư', 'Xóa file chứng thư đã đính kèm khỏi phiếu này. Lý do:'); if (!r) return; await window.native.ctRemove(f); setFile(null, null); });
}
// Thông báo tiến độ đọc chứng thư (đọc chữ từ ảnh scan mất 10–30 giây): một dòng thông báo cập nhật liên tục
function ctStatus(m) {
  let t = document.querySelector('#toast [data-ct]');
  if (!m) { if (t) t.remove(); return; }
  if (!t) { t = document.createElement('div'); t.dataset.ct = '1'; $('#toast').appendChild(t); }
  t.textContent = m;
}
const ctIso = v => { const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const ctDocChungThu = async () => {   // chọn file PDF → đọc chữ (hoặc nhận dạng từ ảnh) → bóc số liệu
  const r = await window.native.ctReadText().finally(() => ctStatus(null));
  if (!r) return null;
  if (!r.text || r.text.replace(/\s/g, '').length < 20) throw new Error('Không đọc được chữ nào trong file ' + r.name + '. Hãy nhập tay độ khô.');
  return Object.assign({}, r, { x: E.parseChungThu(r.text) });
};
// Các nội dung có thể điền từ chứng thư – người dùng tích chọn nội dung nào thì điền nội dung đó
function ctMuc(x, o) {
  const iso = ctIso(x.ngayCT), tcTxt = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · '), gcTxt = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', ');
  return [
    { k: 'ngay', t: 'Ngày xuất (= ngày chứng thư)', v: iso ? dVN(iso) : null, def: o.ngay !== false },
    { k: 'mt', t: 'Số lượng MT (= MT ướt chứng thư)', v: x.mtUot != null ? f2(x.mtUot) : null, def: o.mt !== false, note: o.mtNote },
    { k: 'dk', t: 'Độ khô thực tế', v: x.doKho != null ? f6(x.doKho) : null, def: true },
    { k: 'dt', t: 'Đối tác (người mua)', v: o.dtMa || null, def: true, note: !o.dtMa && x.muaHang ? `“${x.muaHang}” chưa có trong danh mục đối tác` : !o.dtMa ? 'chứng thư không ghi người mua' : '' },
    { k: 'tc', t: 'Tham chiếu chứng từ', v: tcTxt || null, def: true },
    { k: 'gc', t: 'Ghi chú (tàu, số chứng thư)', v: gcTxt || null, def: true },
    { k: 'file', t: 'Đính kèm file chứng thư vào phiếu', v: o.fileTen || null, def: true },
  ];
}

// Thêm đối tác (khách mua) ngay tại chỗ khi chứng thư có người mua mà danh mục chưa có: form nhỏ nằm trong hộp thoại đang mở, không đóng phiếu
function ctMaDT(ten) {
  const stop = new Set(['cong', 'ty', 'tnhh', 'co', 'ltd', 'pte', 'corp', 'corporation', 'company', 'limited', 'jsc', 'cp', 'inc', 'llc', 'the', 'and']);
  const w = String(ten || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(x => x && !stop.has(x.toLowerCase()));
  let ma = (w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('') : (w[0] || 'KH').slice(0, 6)).slice(0, 8) || 'KH';
  const dung = new Set((S.danhMuc.doiTac || []).map(d => d.ma)); let g = ma, i = 2; while (dung.has(g)) g = ma + i++;
  return g;
}
function ctThemDTChoNay(box, ten, onAdded) {
  const ten0 = String(ten || '').replace(/\s+/g, ' ').trim();
  box.hidden = false;
  box.innerHTML = `<div class="form" style="margin-top:6px;padding:8px;border:1px solid var(--line,#d0d5dd);border-radius:8px;grid-template-columns:auto 1fr">
    <label>Mã</label><input class="ctdt_ma" aria-label="Mã đối tác" value="${esc(ctMaDT(ten0))}" style="max-width:140px">
    <label>Tên</label><input class="ctdt_ten" aria-label="Tên đối tác" value="${esc(ten0)}">
    <label>Loại</label><select class="ctdt_lo" aria-label="Loại đối tác">${Object.entries(DT_LOAI).map(([k, t]) => `<option value="${k}" ${k === 'KHACH' ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <div class="full ctdt_err"></div>
    <div class="full"><button type="button" class="btn sm pri ctdt_ok">Lưu đối tác</button> <button type="button" class="btn sm ctdt_huy">Bỏ qua</button></div></div>`;
  box.querySelector('.ctdt_huy').onclick = () => { box.hidden = true; box.innerHTML = ''; };
  box.querySelector('.ctdt_ok').onclick = () => {
    const ma = box.querySelector('.ctdt_ma').value.trim().toUpperCase(), tn = box.querySelector('.ctdt_ten').value.trim(), er = box.querySelector('.ctdt_err');
    const err = !ma ? 'Chưa nhập mã.' : trungMa(S.danhMuc.doiTac, ma, -1) ? `Mã ${ma} đã có.` : !tn ? 'Chưa nhập tên.' : null;
    if (err) { er.innerHTML = `<div class="msg err">${esc(err)}</div>`; return; }
    snapshotUndo();
    (S.danhMuc.doiTac = S.danhMuc.doiTac || []).push({ ma, ten: tn, loai: box.querySelector('.ctdt_lo').value, htMuon: '', ghiChu: 'Thêm từ chứng thư giám định', active: true });
    log('DANH_MUC', null, `Thêm đối tác ${ma} – ${tn} (từ chứng thư)`); save();
    box.hidden = true; box.innerHTML = ''; onAdded(ma, tn);
  };
}

// khối cảnh báo thiếu đối tác + nút thêm; root = phần tử chứa danh sách mục (có ô tích data-ctm="dt")
const ctDTHtml = (x, dtMa) => dtMa ? '' : `<div class="msg warn ctdt_warn" style="margin-top:6px">${x.muaHang ? `Người mua trên chứng thư “${esc(x.muaHang)}” chưa có trong danh mục đối tác.` : 'Chứng thư không ghi người mua – chưa xác định được đối tác.'} <button type="button" class="btn sm ctdt_new">➕ Thêm đối tác…</button></div><div class="ctdt_box" hidden></div>`;
function ctGanThemDT(root, x, onPicked) {
  const nb = root.querySelector('.ctdt_new'); if (!nb) return;
  nb.onclick = () => ctThemDTChoNay(root.querySelector('.ctdt_box'), x.muaHang, (ma, tn) => {
    const cb = root.querySelector('[data-ctm="dt"]'); if (cb) { cb.disabled = false; cb.checked = true; if (cb.nextElementSibling) cb.nextElementSibling.innerHTML = `<b>Đối tác (người mua)</b>: ${esc(ma)} — ${esc(tn)}`; }
    const w = root.querySelector('.ctdt_warn'); if (w) w.remove();
    onPicked(ma, tn); toast(`Đã thêm đối tác ${ma}.`);
  });
}
function ctMucHtml(ms, pre) {
  return `<div style="display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:center;margin-top:6px">${ms.map(m => `<label style="display:contents"><input type="checkbox" data-ctm="${m.k}" ${m.v && m.def ? 'checked' : ''} ${m.v ? '' : 'disabled'}><span><b>${esc(m.t)}</b>: ${m.v ? esc(m.v) : `<span class="muted">${m.k === 'dt' ? 'chưa chọn' : 'không có trên chứng thư'}</span>`}${m.note ? ` <span style="color:var(--warn)">(${esc(m.note)})</span>` : ''}</span></label>`).join('')}</div>`;
}
function ctCanhBao(x, r, mtPhieu) {
  const c = [];
  if (r && r.ocr) c.push('Số liệu đọc bằng nhận dạng chữ từ ảnh scan (OCR) – có thể sai 1–2 chữ số, hãy đối chiếu với file gốc trước khi lưu.');
  if (r && r.ocrInfo && r.ocrInfo.read < r.ocrInfo.total) c.push(`File có ${r.ocrInfo.total} trang, chỉ đọc ${r.ocrInfo.read} trang đầu bằng nhận dạng chữ – số liệu ở các trang sau chưa được đọc.`);
  if (r && r.ocrInfo && r.ocrInfo.conf < 60) c.push(`Độ tin cậy nhận dạng chữ thấp (${r.ocrInfo.conf}%) – kiểm tra kỹ từng số với file gốc.`);
  if (x.lech != null && x.lech > 0.0005) c.push(x.lechLon ? `KL khô ÷ ướt (${f6(x.doKhoKho)}) lệch nhiều so với 1 − độ ẩm (${f6(x.doKhoAm)}) – có thể đọc sai số khối lượng, sẽ dùng 1 − độ ẩm; kiểm tra lại file gốc` : `KL khô ÷ ướt (${f6(x.doKhoKho)}) và 1 − độ ẩm (${f6(x.doKhoAm)}) lệch nhau – sẽ dùng KL khô ÷ ướt`);
  if (mtPhieu != null && x.mtUot != null && Math.abs(mtPhieu - x.mtUot) > 0.5) c.push(`MT trên phiếu ${f2(mtPhieu)} khác MT ướt chứng thư ${f2(x.mtUot)} – kiểm tra lại phiếu cân`);
  const a = ctIso(x.ngayCT), b = ctIso(x.ngayKT);
  if (a && b && (a < b || (new Date(a) - new Date(b)) / 864e5 > 7)) c.push(`Ngày chứng thư ${x.ngayCT} lệch so với ngày kết thúc giám định ${x.ngayKT} – kiểm tra lại ngày`);
  if (!x.ngayCT) c.push('Không đọc được ngày chứng thư – nhập ngày xuất bằng tay.');
  return c;
}
function wireChungThu(d, p, old) {
  const open = d.querySelector('#e_ctt_open'); if (!open) return;
  let tok = null, fileTen = null;
  open.onclick = () => { const b = d.querySelector('#e_ctt_box'); b.hidden = !b.hidden; if (!b.hidden) d.querySelector('#e_ctt_txt').focus(); };
  const pdfBtn = d.querySelector('#e_ctt_pdf');
  if (pdfBtn) pdfBtn.onclick = async () => {
    let r; try { r = await ctDocChungThu(); } catch (err) { toast(err.message || String(err)); return; }
    if (!r) return;
    tok = r.token; fileTen = r.name; d.dataset.ctOcr = r.ocr ? '1' : ''; d.dataset.ctOcrInfo = r.ocrInfo ? JSON.stringify(r.ocrInfo) : '';
    const b = d.querySelector('#e_ctt_box'); b.hidden = false;
    d.querySelector('#e_ctt_txt').value = r.text;
    d.querySelector('#e_ctt_doc').click();
    toast('Đã đọc ' + r.name + (r.ocr ? ' bằng nhận dạng chữ (file ảnh scan)' : '') + '. Chọn nội dung cần điền rồi bấm Điền vào phiếu.');
  };
  d.querySelector('#e_ctt_doc').onclick = () => {
    const kq = d.querySelector('#e_ctt_kq'), x = E.parseChungThu(d.querySelector('#e_ctt_txt').value);
    if (!x.ok) { kq.innerHTML = '<span style="color:var(--neg)">Không tìm thấy khối lượng ướt / khô hoặc độ ẩm trong nội dung. Kiểm tra đã copy đủ phần kết quả giám định chưa. (Đã đọc ' + String(d.querySelector('#e_ctt_txt').value.length) + ' ký tự.)</span>'; return; }
    const eMt = d.querySelector('#e_mt'), mtPhieu = numKeep(eMt), mtRo = !eMt || eMt.readOnly;
    let dtMa = x.muaHang ? E.matchDoiTac(x.muaHang, (S.danhMuc.doiTac || []).filter(z => z.active)) : null;
    const mtKhac = mtPhieu != null && x.mtUot != null && Math.abs(mtPhieu - x.mtUot) > 0.5;
    const ms = ctMuc(x, { dtMa, fileTen: tok ? fileTen : null, ngay: true, mt: !old || !mtKhac && !mtRo, mtNote: mtRo ? 'MT đang tính từ phiếu cân, không ghi đè' : mtKhac ? 'khác MT trên phiếu – mặc định không điền' : '' });
    if (mtRo) { const m = ms.find(z => z.k === 'mt'); m.v = null; }
    const canh = ctCanhBao(x, { ocr: d.dataset.ctOcr === '1', ocrInfo: d.dataset.ctOcrInfo ? JSON.parse(d.dataset.ctOcrInfo) : null }, mtPhieu);
    kq.innerHTML = `Tàu: <b>${esc(x.tau || '—')}</b> · Số chứng thư: <b>${esc(x.soCT || '—')}</b> · B/L: <b>${esc(x.blSo || '—')}</b> · Ngày: <b>${esc(x.ngayCT || '—')}</b><br>
      Người mua: <b>${esc(x.muaHang || '—')}</b><br>
      MT ướt: <b>${f2(x.mtUot)}</b> · KL khô: <b>${f2(x.klKho)}</b> · Độ ẩm: <b>${f4(x.doAm)} %</b> → <b>độ khô ${f6(x.doKho)}</b>
      ${canh.map(c => `<div class="msg warn" style="margin-top:6px">${esc(c)}</div>`).join('')}${ctDTHtml(x, dtMa)}
      <div style="margin-top:8px"><b>Chọn nội dung điền vào phiếu:</b></div>${ctMucHtml(ms)}
      <div style="margin-top:8px"><button type="button" class="btn sm pri" id="e_ctt_apply">Điền vào phiếu</button> <span class="muted" style="font-size:12px">chỉ điền các mục đã tích · chưa ghi sổ, bấm Lưu để ghi</span></div>`;
    ctGanThemDT(kq, x, (ma, tn) => { dtMa = ma; const ds = d.querySelector('#e_dt'); if (ds) { if (![...ds.options].some(o => o.value === ma)) ds.insertAdjacentHTML('beforeend', `<option value="${esc(ma)}">${esc(ma)} — ${esc(tn)}</option>`); } });
    kq.querySelector('#e_ctt_apply').onclick = async () => {
      const on = k => { const c = kq.querySelector(`[data-ctm="${k}"]`); return !!c && c.checked && !c.disabled; }, did = [];
      const setNum = (el, v) => { el.value = vnIn(v); el.dataset.raw = String(v); el.dataset.goc = el.value; el.dispatchEvent(new Event('input', { bubbles: true })); };
      if (on('ngay')) { const e = d.querySelector('#e_ngay'), iso = ctIso(x.ngayCT); if (e && iso) { e.value = iso; e.dispatchEvent(new Event('change', { bubbles: true })); did.push('ngày'); } }
      if (on('mt') && eMt && !eMt.readOnly) { setNum(eMt, x.mtUot); did.push('MT'); }
      if (on('dk')) { const dk = d.querySelector('#e_dktt'); if (dk) { const cb = d.querySelector('#e_dkttx'); if (cb) cb.checked = false; dk.disabled = false; setNum(dk, x.doKho); did.push('độ khô'); } }
      if (on('dt')) { const ds = d.querySelector('#e_dt'); if (ds && dtMa) { ds.value = dtMa; ds.dispatchEvent(new Event('change', { bubbles: true })); did.push('đối tác'); } }
      if (on('tc')) { const tc = d.querySelector('#e_tc'), t = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · '); if (tc && t && !tc.value.includes(x.soCT || '#')) { tc.value = (tc.value.trim() ? tc.value.trim() + '; ' : '') + t; } did.push('tham chiếu'); }
      if (on('gc')) { const gc = d.querySelector('#e_gc'), t = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', '); if (gc && t && !gc.value.includes(x.tau || '#')) { gc.value = (gc.value.trim() ? gc.value.trim() + '; ' : '') + t; } did.push('ghi chú'); }
      p.ct = { muaHang: x.muaHang || null, soCT: x.soCT || null, blSo: x.blSo || null, ngayCT: x.ngayCT || null, tau: x.tau || null, mtUot: x.mtUot, klKho: x.klKho, doAm: x.doAm, doKho: x.doKho };
      if (on('file') && tok) {
        if (old && d._setCtFile) { try { const f = await window.native.ctAttach({ phieuId: old.id, token: tok }); if (f) { d._setCtFile(f.file, f.name); did.push('file chứng thư'); } } catch (err) { toast(err.message || String(err)); } }
        else { p.chungThuToken = tok; p.chungThuTen = fileTen; did.push('file chứng thư (đính kèm khi lưu phiếu)'); }
      }
      toast(did.length ? 'Đã điền: ' + did.join(', ') + ' – bấm Lưu để ghi.' : 'Chưa chọn mục nào để điền.');
    };
  };
}

// Tạo phiếu xuất bán từ file chứng thư: đọc → chọn nội dung → mở phiếu nháp điền sẵn (chọn kho, lô rồi lưu)
async function taoPhieuTuChungThu() {
  if (!NATIVE) { toast('Chức năng này cần bản cài đặt trên máy tính.'); return; }
  const hs = (S.danhMuc.hinhThuc || []).filter(h => h.nhom === 'XUAT_BAN' && h.active !== false);
  if (!hs.length) { toast('Danh mục chưa có hình thức thuộc nhóm Xuất bán.'); return; }
  let r; try { r = await ctDocChungThu(); } catch (err) { toast(err.message || String(err)); return; }
  if (!r) return;
  const x = r.x; if (!x.ok) { toastLong('Không tìm thấy khối lượng ướt / khô hoặc độ ẩm trong ' + r.name + '. Mở phiếu thường và nhập tay.', 'warn'); return; }
  let dtMa = x.muaHang ? E.matchDoiTac(x.muaHang, (S.danhMuc.doiTac || []).filter(z => z.active)) : null;
  const ms = ctMuc(x, { dtMa, fileTen: r.name }), canh = ctCanhBao(x, r, null);
  const body = `<div class="muted" style="font-size:13px;margin-bottom:6px">Tệp: <b>${esc(r.name)}</b>${r.ocr ? ' · đọc bằng nhận dạng chữ (file ảnh scan)' : ''}</div>
    <div>Tàu: <b>${esc(x.tau || '—')}</b> · Số chứng thư: <b>${esc(x.soCT || '—')}</b> · B/L: <b>${esc(x.blSo || '—')}</b> · Ngày: <b>${esc(x.ngayCT || '—')}</b><br>
    Người mua: <b>${esc(x.muaHang || '—')}</b><br>MT ướt: <b>${f2(x.mtUot)}</b> · KL khô: <b>${f2(x.klKho)}</b> · Độ ẩm: <b>${f4(x.doAm)} %</b> → <b>độ khô ${f6(x.doKho)}</b></div>
    ${canh.map(c => `<div class="msg warn" style="margin-top:6px">${esc(c)}</div>`).join('')}<div id="tp_dt">${ctDTHtml(x, dtMa)}</div>
    <div style="margin-top:10px"><b>Chọn nội dung điền vào phiếu xuất bán:</b></div><div id="tp_m">${ctMucHtml(ms)}</div>
    ${hs.length > 1 ? `<div style="margin-top:10px">Hình thức xuất bán: <select id="tp_ht">${hs.map(h => `<option value="${esc(h.ma)}">${esc(h.ma)} – ${esc(h.ten)}</option>`).join('')}</select></div>` : ''}
    <div class="muted" style="margin-top:10px;font-size:12.5px">Kho xuất và lô chọn ở bước sau (chứng thư không ghi). Phiếu chưa ghi sổ cho tới khi bấm Thêm phiếu.</div>`;
  modal('Tạo phiếu xuất bán từ chứng thư', body, [{ label: 'Hủy' }, { label: 'Tạo phiếu', cls: 'pri', fn: d => {
    const on = k => { const c = d.querySelector(`[data-ctm="${k}"]`); return !!c && c.checked && !c.disabled; };
    const iso = ctIso(x.ngayCT), ht = (d.querySelector('#tp_ht') || {}).value || hs[0].ma;
    const pre = { hinhThuc: ht, ct: { muaHang: x.muaHang || null, soCT: x.soCT || null, blSo: x.blSo || null, ngayCT: x.ngayCT || null, tau: x.tau || null, mtUot: x.mtUot, klKho: x.klKho, doAm: x.doAm, doKho: x.doKho } };
    if (on('ngay') && iso) { pre.ngay = iso; pre.ky = E.kyOf(iso); }
    if (on('mt') && x.mtUot != null) pre.mt = x.mtUot;
    if (on('dk') && x.doKho != null) pre.dkThucTe = x.doKho;
    if (on('dt') && dtMa) pre.doiTac = dtMa;
    if (on('tc')) pre.thamChieu = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · ');
    if (on('gc')) pre.ghiChu = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', ');
    if (on('file')) { pre.chungThuToken = r.token; pre.chungThuTen = r.name; }
    setTimeout(() => editPhieu(null, 'XK', null, pre), 0);
  } }]);
  const dlg = document.querySelector('#dlg'); if (dlg) ctGanThemDT(dlg, x, ma => { dtMa = ma; });
}

function editPhieu(id, loaiNew, tpl, preset) {
  const old = id ? S.phieu.find(p => p.id === id) : null;
  if (id && !old) return;
  if (tpl && tpl.nguon === 'DCAM') { toast('Không nhân bản một vế của phiếu điều chỉnh âm kho – lập chứng từ mới ở Kiểm soát → Điều chỉnh âm kho.'); return; }
  if (old && old.nguon === 'DCAM') { const f = dcamForm(old.dcamId); if (f && !old.deleted) lapPhieuDCAM(f); else toast('Phiếu điều chỉnh âm kho đã hủy – xem ở Kiểm soát → Điều chỉnh âm kho.'); return; }
  const p = old ? JSON.parse(JSON.stringify(old)) : tpl ? nhanBanTu(tpl) : Object.assign({ id: uid(loaiNew), loai: loaiNew, ngay: todayISO(), dot: '', kho: '', hinhThuc: loaiNew === 'SX' ? 'NTP' : '', doKho: null, mt: null, bdmt: null, klGo: null, bdmtTay: false, doKhoTheo: loaiNew === 'XK' ? 'BQ_TT' : 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu: '' }, preset || {});
  const resolved = old ? RP().find(x => x.id === old.id) : null, fm = old ? RS().meta.get(old.id) : null;
  const partnerSrc = p.loai === 'TT' ? (p.pairId && S.phieu.find(x => x.id === p.pairId)) || pairOf(p) : null;
  const dkt = p.doKhoTheo || 'TAY';
  const userSetDkt = { v: !!old };
  const isSX = p.loai === 'SX';
  const iss = issues().filter(i => i.id === p.id);
  const lockKy = !!old && daKhoa(old.ngay), locked = !!old && (loDong(old.dot) || lockKy);
  const body = `${locked ? `<div class="msg err">${lockKy && !loDong(old.dot) ? `Đã khóa sổ đến ${dVN(khoaDen())} – phiếu chỉ xem. Muốn sửa phải mở khóa sổ (Cân đối kho định kỳ), hoặc điều chỉnh bằng phiếu DC ở kỳ đang mở.` : `Lô ${esc(old.dot)} đã đóng – phiếu chỉ xem, không sửa / hủy được. Sai sót xử lý bằng phiếu DC ở lô đang mở.`}</div>` : ''}${iss.map(i => `<div class="msg ${i.level === 'CAO' ? 'err' : 'warn'}">${esc(i.msg)}</div>`).join('')}
  <div class="form">
    <label>Loại phiếu</label><div><b>${LOAI[p.loai]}</b> <span class="muted">${p.nguon === 'CAN' ? `· tạo từ ${(p.canIds || []).length} phiếu cân` + (pairOf(p) ? ` · đi cặp với ${LOAI[pairOf(p).loai]} ${esc(pairOf(p).kho)}` : '') : p.src && p.src.row ? `· dòng ${p.src.row} sheet ${esc(p.src.sheet)}` : '· nhập thủ công'}</span></div>
    <label for="e_ngay">Ngày</label><input type="date" id="e_ngay" value="${p.ngay || ''}" required>
    <label for="e_dot">Lô (đợt vét bãi)</label><select id="e_dot"><option value="">— Chọn lô —</option>${loMoList(p.dot).map(m => `<option ${m === p.dot ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
    <label for="e_ht">Hình thức N/X</label><select id="e_ht">${htOptions(p.hinhThuc, p.loai, { blank: '— Chọn hình thức —' })}</select>
    <label for="e_kho">${p.loai === 'XK' ? 'Kho xuất' : 'Kho nhập'}</label><div><select id="e_kho" style="width:100%">${khoOptions(p.kho, { blank: '— Chọn kho —' })}</select>${p.loai !== 'SX' ? '<div class="muted" id="e_kmh" style="font-size:12px"></div>' : ''}</div>
    ${isSX ? `<label for="e_kl">KL gỗ keo nhập (tấn)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="e_kl" value="${vnIn(p.klGo, 4)}" data-raw="${p.klGo ?? ''}" data-goc="${vnIn(p.klGo, 4)}" ${p.nguon === 'CAN' && !p.slTay ? 'readonly title="Tính từ phiếu cân"' : ''}>${p.nguon === 'CAN' ? `<label class="full" style="grid-column:2;font-size:12.5px"><input type="checkbox" id="e_sltay" ${p.slTay ? 'checked' : ''}> Sửa tay số lượng (không lấy theo phiếu cân)</label>` : ''}
    <label for="e_mdn">Mẫu ĐN</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_mdn" value="${p.mauDN ?? ''}" placeholder="ưu tiên 1">
    <label for="e_mdh">Mẫu ĐH</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_mdh" value="${p.mauDH ?? ''}" placeholder="ưu tiên 2">
    <label for="e_dk">Độ khô áp dụng</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_dk" value="${p.mauDN == null && p.mauDH == null ? vnIn(p.doKho) : ''}" data-raw="${p.mauDN == null && p.mauDH == null ? (p.doKho ?? '') : ''}" data-goc="${p.mauDN == null && p.mauDH == null ? vnIn(p.doKho) : ''}" placeholder="để trống: theo mẫu hoặc bình quân tháng">`
    : `<label for="e_mt">Số lượng MT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="e_mt" value="${vnIn(p.mt, 4)}" data-raw="${p.mt ?? ''}" data-goc="${vnIn(p.mt, 4)}" ${p.nguon === 'CAN' && !p.slTay ? 'readonly title="Tính từ phiếu cân"' : ''}>${p.nguon === 'CAN' ? `<label class="full" style="grid-column:2;font-size:12.5px"><input type="checkbox" id="e_sltay" ${p.slTay ? 'checked' : ''}> Sửa tay số lượng (không lấy theo phiếu cân)</label>` : ''}
    ${p.loai === 'XK' ? `<label for="e_dkt">Cách tính độ khô</label><select id="e_dkt"><option value="BQ_TT" ${isAutoDk(dkt) ? 'selected' : ''}>Tự tính: bình quân thời điểm của kho</option><option value="TAY" ${!isAutoDk(dkt) ? 'selected' : ''}>Nhập tay</option></select>`
      : partnerSrc || dkt === 'THEO_XUAT' ? `<label for="e_dkt">Cách tính độ khô</label><select id="e_dkt"><option value="THEO_XUAT" ${dkt === 'THEO_XUAT' ? 'selected' : ''}>Theo độ khô phiếu xuất đối ứng${partnerSrc ? ` (${esc(partnerSrc.kho)} ${dVN(partnerSrc.ngay)})` : ''}</option><option value="TAY" ${dkt !== 'THEO_XUAT' ? 'selected' : ''}>Nhập tay</option></select>` : ''}
    <label for="e_dk">Độ khô</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_dk" value="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? vnIn(resolved.doKho) : vnIn(p.doKho)}" data-raw="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? (resolved.doKho ?? '') : (p.doKho ?? '')}" data-goc="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? vnIn(resolved.doKho) : vnIn(p.doKho)}" placeholder="VD 0,4773">
    <label for="e_bd">BDMT</label><div style="display:flex;gap:10px;align-items:center"><input type="text" inputmode="decimal" autocomplete="off" step="0.000001" id="e_bd" value="${vnIn(p.bdmt, 4)}" data-raw="${p.bdmt ?? ''}" data-goc="${vnIn(p.bdmt, 4)}" ${p.bdmtTay ? '' : 'readonly'} style="flex:1"><label><input type="checkbox" id="e_tay" ${p.bdmtTay ? 'checked' : ''}> Nhập tay</label></div>`}
    ${p.loai !== 'SX' ? `<label for="e_dt" class="dtf">Đối tác</label><select id="e_dt" class="dtf"><option value="">— Không —</option>${(S.danhMuc.doiTac || []).filter(d => d.active || d.ma === p.doiTac).map(d => `<option value="${esc(d.ma)}" ${d.ma === (p.doiTac || (dtOfHt(p.hinhThuc) || {}).ma) ? 'selected' : ''}>${esc(d.ma)} — ${esc(d.ten)}</option>`).join('')}</select>` : ''}
    ${p.loai === 'XK' ? `<label for="e_dktt" class="mtt">Độ khô thực tế (giao dịch, chứng thư)</label><div class="mtt"><div style="display:flex;gap:10px;align-items:center"><input type="text" inputmode="decimal" autocomplete="off" id="e_dktt" value="${vnIn(p.dkThucTe)}" data-raw="${p.dkThucTe ?? ''}" data-goc="${vnIn(p.dkThucTe)}" placeholder="${p.dkTraTheoXuat ? 'theo độ khô xuất – không phát sinh chênh lệch' : 'độ khô đối tác xác nhận – để trống nếu bằng độ khô xuất'}" style="flex:1" ${p.dkTraTheoXuat ? 'disabled' : ''}><label style="white-space:nowrap;font-size:12.5px"><input type="checkbox" id="e_dkttx" ${p.dkTraTheoXuat ? 'checked' : ''}> Lấy độ khô xuất</label></div><div class="muted" style="font-size:12px;margin-top:3px">Có giá trị: lưu phiếu là có phiếu chênh lệch tại kho xuất (BDMT ghi sổ − MT × độ khô thực tế); trả mượn: sổ mượn tính theo độ khô này.</div></div>` : ''}
    ${p.loai === 'XK' && !locked && !p.tuDong ? cttHtml() : ''}
    ${p.loai === 'XK' && old && !old.tuDong ? ctFileHtml(p, locked) : ''}
    <label for="e_tt">Trạng thái</label>${p.trangThai === 'CHO_DUYET' ? '<div><span class="lv TRUNG_BINH">Chờ duyệt</span> <span class="muted">duyệt ở mục Phiếu chờ duyệt</span></div><input type="hidden" id="e_tt" value="CHO_DUYET">' : `<select id="e_tt"><option value="THUC_TE">Ghi sổ (tính vào tồn)</option><option value="NHAP" ${p.trangThai === 'NHAP' ? 'selected' : ''}>Nháp (chưa tính)</option><option value="KE_HOACH" ${p.trangThai === 'KE_HOACH' ? 'selected' : ''}>Kế hoạch (chưa tính)</option></select>`}
    <label for="e_ld" class="dcf">Lý do điều chỉnh</label><select id="e_ld" class="dcf"><option value="">— Chọn —</option>${['Hao hụt tự nhiên', 'Mưa / tăng ẩm', 'Sai cân', 'Sai nhập liệu', 'Khác'].map(x => `<option ${p.lyDo === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <label for="e_tc" class="dcf">Tham chiếu chứng từ</label><input id="e_tc" class="dcf" value="${esc(p.thamChieu || '')}" placeholder="Số biên bản / phiếu gốc / chứng thư">
    <label for="e_gc">Ghi chú</label><textarea id="e_gc" rows="2">${esc(p.ghiChu)}</textarea>
    <div class="full calc" id="e_calc"></div>
    <div class="full" id="e_err"></div>
  </div>
  ${fm && fm.mode === 'FIFO' ? fifoHtml(fm) : ''}
  ${old && old.loai === 'XK' && E.DEFAULT_CFG.chuyenCodes.concat(cfg().chuyenCodes || []).includes(old.hinhThuc) && !pairOf(old) && !old.pairId && !S.phieu.some(x => x.pairId === old.id && !x.deleted) ? `<div class="msg warn" style="margin-top:10px">Phiếu chuyển kho chưa có phiếu nhập đối ứng. <button class="btn sm" id="e_pair">Tạo phiếu nhập đối ứng</button> <button class="btn sm pri" id="e_ghep">Ghép với phiếu nhập có sẵn…</button></div>` : ''}
  ${old && old.loai === 'TT' && !old.pairId && !pairOf(old) && !S.phieu.some(x => x.pairId === old.id && !x.deleted) && (cfg().chuyenCodes || []).includes(old.hinhThuc) ? `<div class="msg warn" style="margin-top:10px">Phiếu nhập trung chuyển / trao đổi chưa ghép với phiếu xuất. <button class="btn sm" id="e_pair">Tạo phiếu xuất đối ứng</button> <button class="btn sm pri" id="e_ghep">Ghép với phiếu xuất có sẵn…</button></div>` : ''}
  ${old && (old.pairId || pairOf(old) || S.phieu.some(x => x.pairId === old.id && !x.deleted)) && !old.tuDong && !['CDXB', 'DGL'].includes(old.nguon) && (cfg().chuyenCodes || []).includes(old.hinhThuc) ? (() => { const pr = (old.pairId && S.phieu.find(x => x.id === old.pairId && !x.deleted)) || pairOf(old) || S.phieu.find(x => x.pairId === old.id && !x.deleted); return pr ? `<div class="muted" style="margin-top:8px;font-size:12.5px">Đang ghép cặp với phiếu ${esc(pr.soCT || pr.id)} (${esc(pr.kho || '')}). <button class="btn sm pri" id="e_xlcl" data-x="${old.loai === 'XK' ? old.id : pr.id}" data-n="${old.loai === 'TT' ? old.id : pr.id}">Xử lý chênh lệch cặp…</button> ${old.nguon !== 'CAN' ? '<button class="btn sm" id="e_boghep">Bỏ ghép cặp</button>' : ''}</div>` : ''; })() : ''}
  ${p.nguon === 'CAN' ? canListHtml(p) : ''}
  ${old ? histHtml(old.id) : ''}`;
  const read = d => {
    const g = s => d.querySelector(s);
    const q = Object.assign({}, p, {
      ngay: g('#e_ngay').value, dot: g('#e_dot').value.trim(), hinhThuc: g('#e_ht').value.trim().toUpperCase(), kho: g('#e_kho').value.trim().toUpperCase(),
      doKho: numKeep(g('#e_dk')), trangThai: g('#e_tt').value, ghiChu: g('#e_gc').value.trim(), slTay: g('#e_sltay') ? g('#e_sltay').checked : p.slTay, doiTac: g('#e_dt') ? g('#e_dt').value : p.doiTac, dkThucTe: (() => { const nh = (S.danhMuc.hinhThuc.find(h => h.ma === g('#e_ht').value.trim().toUpperCase()) || {}).nhom; if (!['MUON', 'XUAT_BAN'].includes(nh)) return null; /* đổi khỏi XB / mượn: bỏ độ khô chứng thư cũ */ return g('#e_dktt') ? (g('#e_dkttx') && g('#e_dkttx').checked ? null : numKeep(g('#e_dktt'))) : p.dkThucTe; })(), dkTraTheoXuat: g('#e_dkttx') ? g('#e_dkttx').checked : p.dkTraTheoXuat, chieuMuon: g('#e_cm') ? g('#e_cm').value : p.chieuMuon, lyDo: g('#e_ld').value, thamChieu: g('#e_tc').value.trim(),
    });
    q.ky = E.kyOf(q.ngay);
    if (isSX) { q.klGo = numKeep(g('#e_kl')); q.mauDN = E.toNum(g('#e_mdn').value); q.mauDH = E.toNum(g('#e_mdh').value); if (q.mauDN != null || q.mauDH != null) q.doKho = null; }
    else { q.mt = numKeep(g('#e_mt')); q.bdmtTay = g('#e_tay').checked; q.bdmt = q.bdmtTay ? numKeep(g('#e_bd')) : (q.mt != null && q.doKho != null ? q.mt * q.doKho : null); }
    const sel = g('#e_dkt');
    q.doKhoTheo = sel ? sel.value : (q.doKhoTheo || 'TAY');
    if (isAutoDk(q.doKhoTheo) || q.doKhoTheo === 'THEO_XUAT') { q.doKho = null; q.bdmt = null; q.bdmtTay = false; }
    return q;
  };
  const btns = [];
  if (old) btns.push(old.deleted
    ? { label: 'Khôi phục', fn: async () => { const r = await confirmReason('Khôi phục phiếu', 'Lý do khôi phục:'); if (!r) return false;
      if (daKhoa(old.ngay) || loDong(old.dot)) { toast(daKhoa(old.ngay) ? `Ngày ${dVN(old.ngay)} thuộc kỳ đã khóa sổ – không khôi phục được.` : `Lô ${old.dot} đã đóng – không khôi phục được.`); return false; }
      if (old.nguon === 'CAN') { // phiếu kho tạo từ phiếu cân: phải khôi phục đúng liên kết nguồn, nếu không thì xử lý phiếu cân trước
        const can = (old.canIds || []).map(id => S.canXe.find(t => t.id === id)), thieu = can.filter(t => !t).length, khac = can.filter(t => t && (t.phieuIds || []).some(id => id !== old.id && S.phieu.some(x => x.id === id && !x.deleted && x.nguon === 'CAN' && x.loai === old.loai)));
        if (thieu || khac.length) { toast(thieu ? `Không khôi phục được: ${thieu} phiếu cân nguồn đã bị xóa – nhập lại phiếu cân rồi lập phiếu kho, hoặc dùng Ctrl+Z.` : `Không khôi phục được: ${khac.length} phiếu cân nguồn đã được ghi vào phiếu kho khác – xử lý phiếu cân trước.`); return false; }
        can.forEach(t => { t.phieuIds = [...new Set([...(t.phieuIds || []), old.id])]; });
      }
      snapshotUndo(); old.deleted = false; old.deletedReason = ''; bump(old); log('KHOI_PHUC', old.id, r, { before: null }); save(); render(); toast('Đã khôi phục phiếu.'); } }
    : old.daHuy || old.nguon === 'DAO' ? { label: old.daHuy ? 'Đã hủy bằng phiếu đảo' : 'Phiếu đảo', cls: 'danger', fn: () => false }
    : (old.trangThai || 'THUC_TE') === 'THUC_TE'
      ? (old.tuDong ? { label: 'Phiếu tự động', cls: '', fn: () => false }
        : ['CDXB', 'CDTC', 'DGL', 'CDTD'].includes(old.nguon)
        ? { label: 'Xóa phiếu cân đối', cls: 'danger', fn: async () => { const ok = await xoaCanDoi(old); return ok ? undefined : false; } }
        : { label: 'Xóa phiếu', cls: 'danger', fn: async () => { const ok = await xoaPhieu([old.id]); return ok ? undefined : false; }, _dao: async () => { if (dcamChanDao(old)) return false; if (!assertWritable(phieuDaoDs(old), 'hủy phiếu')) return false; const r = await confirmReason('Hủy phiếu đã ghi sổ', 'Phiếu đã ghi sổ không bị xóa: phần mềm lập <b>phiếu đảo</b> (số âm, cùng lô) ghi sổ ngay; phiếu gốc giữ nguyên và gắn nhãn đã hủy. Phiếu đi cặp (trung chuyển) cũng được đảo. Lý do hủy:'); if (!r) return false; snapshotUndo(); const n = taoPhieuDao(old, r); save(); render(); toast(`Đã hủy bằng ${n} phiếu đảo.`); } })
      : { label: 'Xóa phiếu', cls: 'danger', fn: async () => { const r = await confirmReason('Xóa phiếu nháp', 'Phiếu được xóa, vẫn giữ trong lịch sử và khôi phục được. Lý do xóa:'); if (!r) return false; snapshotUndo(); const before = JSON.parse(JSON.stringify(old)); old.deleted = true; old.deletedReason = r; bump(old); log('HUY', old.id, r, { before }); save(); render(); toast('Đã hủy phiếu.'); } });
  let trungOk = null, ackLocked = false, xvOk = false, luiOk = null, tlOk = null; // cảnh báo sửa phiếu đã cân đối / bù trừ: bấm Lưu lần 2 để xác nhận
  if (old) btns.push({ label: 'In phiếu', fn: () => { inPhieu([old.id], false); return false; } }, { label: 'Lưu PDF', fn: () => { inPhieu([old.id], true); return false; } });
  if (old && canNhanBan(old)) btns.push({ label: 'Nhân bản', fn: () => { setTimeout(() => editPhieu(null, old.loai, old), 0); } });
  btns.push({ label: 'Đóng' });
  btns.push({ label: old ? 'Lưu thay đổi' : 'Thêm phiếu', cls: 'pri', fn: d => {
    const q = read(d), err = [];
    if (!q.ngay) err.push('Chưa nhập ngày.');
    if (!q.kho) err.push('Chưa nhập kho.');
    if (!q.hinhThuc) err.push('Chưa nhập hình thức.');
    if (!q.dot) err.push('Chưa nhập đợt.');
    if (isSX ? (q.klGo == null || q.klGo <= 0) : (q.mt == null && q.bdmt == null)) err.push(isSX ? 'KL gỗ keo phải lớn hơn 0.' : 'Cần ít nhất MT hoặc BDMT.');
    if (q.mt != null && q.mt < 0) err.push('MT không được âm.');
    else if (!isSX && q.mt === 0 && !(q.bdmt > 0)) err.push('MT phải lớn hơn 0.');
    if (q.bdmt != null && q.bdmt < 0) err.push('BDMT không được âm.');
    if (q.doKhoTheo === 'THEO_XUAT' && !partnerSrc) err.push('Chưa có phiếu xuất đối ứng để lấy độ khô.');
    if (loDong(q.dot)) err.push(`Lô ${q.dot} đã đóng, không ghi thêm được.`);
    if (daKhoa(q.ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}: không ghi được phiếu ngày ${dVN(q.ngay)}.`);
    const hardErr = err.length; // các cảnh báo mềm (xuất vượt tồn, phiếu lùi ngày, phiếu đã cân đối) hiện cùng lúc – bấm Lưu lần nữa là ghi
    if (!hardErr && q.ngay > todayISO() && (!old || old.ngay !== q.ngay) && tlOk !== q.ngay) { tlOk = q.ngay; err.push(`Ngày ${dVN(q.ngay)} ở sau hôm nay (${dVN(todayISO())}): kiểm tra lại năm. Nếu đúng, bấm Lưu lần nữa.`); }
    if (!hardErr) { const xv = kiemXuatVuot(q, old); if (xv && (xv.chan || !xvOk)) { err.push(xv.msg); if (!xv.chan) xvOk = true; } }
    if (!hardErr && (q.trangThai || 'THUC_TE') === 'THUC_TE') { const id0 = old ? old.id : '__moi__', sim = old ? S.phieu.map(x => (x.id === old.id ? Object.assign({}, old, q, { id: old.id }) : x)) : S.phieu.concat([Object.assign({}, q, { id: id0, deleted: false })]); const key = JSON.stringify([q.ngay, q.kho, q.mt, q.doKho, q.bdmt, q.klGo, q.mauDN, q.mauDH, q.dkThucTe, q.doKhoTheo]); if (luiOk !== key) { const cb = canhBaoLuiNgay(sim, old && old.ngay < q.ngay ? old.ngay : q.ngay, id0); if (cb) { luiOk = key; err.push(cb); } } }
    if (cfg().chanLoiCao !== false && (q.trangThai || 'THUC_TE') === 'THUC_TE' && q.ngay) {
      const chk = Object.assign({}, q, { id: '__chk__', deleted: false });
      E.validate([chk], S.tieuHao, cfg(), todayISO()).filter(i => i.id === '__chk__' && i.level === 'CAO' && PER_PHIEU_CAO.includes(i.rule))
        .forEach(i => err.push(`Lỗi mức Cao – ${i.msg} Sửa lại, hoặc lưu ở trạng thái Nháp (tắt chặn trong Cài đặt nếu đang chuyển dữ liệu cũ).`));
    }
    const isDC = (cfg().dcCodes || []).includes(q.hinhThuc);
    if (old && (old.canDoiId || (old.canDoiTcId && !String(old.canDoiTcId).startsWith('CDTCA-')) || (S.buTruMuon || []).some(b => b.phieuIds.includes(old.id))) && (E.r6(q.mt || 0) !== E.r6(old.mt || 0) || q.doKho !== old.doKho || q.kho !== old.kho) && !ackLocked) {
      ackLocked = true; err.push('Phiếu này đã nằm trong phiếu cân đối / phiếu bù trừ. Sửa số lượng, độ khô hoặc kho sẽ làm phiếu cân đối / bù trừ đó không còn đúng – bấm Lưu lần nữa để xác nhận, sau đó vào màn hình cân đối hoặc sổ mượn để làm lại.');
    }
    if (isDC && !q.lyDo) err.push('Phiếu điều chỉnh phải chọn lý do.');
    if (isDC && !q.thamChieu) err.push('Phiếu điều chỉnh phải có tham chiếu chứng từ.');
    if (old && old.nguon !== 'DCAM') { // phiếu cặp (trung chuyển / trao đổi) nằm ở kỳ đã khóa hoặc lô đã đóng: không sửa phía này làm hai phía lệch nhau
      const ptn = [old.pairId && S.phieu.find(x => x.id === old.pairId && !x.deleted), S.phieu.find(x => x.pairId === old.id && !x.deleted && x.nguon !== 'CAN')].find(Boolean);
      if (ptn && (daKhoa(ptn.ngay) || loDong(ptn.dot)) && (Math.abs((q.mt || 0) - (old.mt || 0)) > 1e-9 || q.ngay !== old.ngay || q.doKho !== old.doKho)) err.push(`Phiếu đối ứng (${LOAI[ptn.loai]} kho ${ptn.kho}, ${dVN(ptn.ngay)}) thuộc ${daKhoa(ptn.ngay) ? 'kỳ đã khóa sổ' : 'lô ' + ptn.dot + ' đã đóng'}: đổi MT / ngày / độ khô ở phiếu này sẽ làm hai phiếu cặp lệch nhau và không cập nhật được phiếu đối ứng. Mở khóa / mở lại lô trước.`);
    }
    [q.mauDN, q.mauDH].forEach(v => { if (v != null && (v <= 0 || v >= 1)) err.push('Mẫu độ khô phải trong khoảng 0–1.'); });
    // Độ khô thực tế / chứng thư: trước đây không kiểm tra nên gõ "47,73" (thay vì 0,4773) làm BDMT phiếu xuất bán / trả mượn lớn gấp ~100 lần
    if (q.dkThucTe != null && (q.dkThucTe <= 0 || q.dkThucTe >= 1)) err.push('Độ khô thực tế (chứng thư) phải trong khoảng 0–1 (VD 0,4773).');
    
    if (q.doKho != null && (q.doKho <= 0 || q.doKho >= 1)) err.push('Độ khô phải nằm trong khoảng 0–1 (VD 0,4773). Nếu số liệu gốc ghi khác, kiểm tra lại cột MT/BDMT.');
    if (!old && !err.length && !q.nguon) { // thêm tay: nghi nhập hai lần -> cảnh báo một lần, bấm lại nếu đúng là phiếu khác (giống màn Lập phiếu)
      const t = phieuNghiTrung(Object.assign({}, q, { id: '__moi__' })), key = JSON.stringify([q.ngay, q.kho, q.hinhThuc, q.dot, q.mt, q.klGo]);
      if (t && trungOk !== key) { trungOk = key; err.push(`Có thể trùng phiếu đã lập ${t.soCT || t.id} (ngày ${dVN(t.ngay)}, kho ${t.kho}, lô ${t.dot || ''}, ${f2(t.loai === 'SX' ? t.klGo : t.mt)}). Nếu đây là phiếu khác, bấm Thêm phiếu lần nữa để ghi.`); }
    }
    if (err.length) { d.querySelector('#e_err').innerHTML = err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''); return false; }
    snapshotUndo();
    if (old) {
      const before = JSON.parse(JSON.stringify(old)); Object.assign(old, q); bump(old);
      log('SUA', old.id, changedText(before, old), { before });
      if (!['CDXB', 'DGL'].includes(old.nguon) && old.nguon !== 'CAN' && old.pairId) { const pr = S.phieu.find(x => x.id === old.pairId && !x.deleted); if (pr && !daKhoa(pr.ngay) && !loDong(pr.dot)) { let ch = false; if (Math.abs((pr.mt || 0) - (before.mt || 0)) < 1e-9 && pr.mt !== old.mt) { pr.mt = old.mt; if (pr.doKho != null && !pr.bdmtTay) pr.bdmt = pr.mt * pr.doKho; ch = true; } if (pr.ngay === before.ngay && pr.ngay !== old.ngay) { pr.ngay = old.ngay; pr.ky = old.ky; ch = true; } if (pr.dot === before.dot && pr.dot !== old.dot) { pr.dot = old.dot; ch = true; } if (ch) { bump(pr); log('SUA', pr.id, 'Đồng bộ theo phiếu đi cặp'); } } }
      // Đồng bộ 2 vế trung chuyển (XK <-> TT): chỉ Ngày, Đợt. Độ khô đi một luồng duy nhất qua syncPairDoKho (bên dưới):
      // không ghi ngược độ khô thực tế phiếu nhập sang phiếu xuất (chênh lệch do phiếu CL tự sinh), không đè vế đang tự tính độ khô.
      const tcPair = ['CDXB', 'DGL'].includes(old.nguon) ? null : pairOf(old);
      if (tcPair && !tcPair.deleted && !daKhoa(tcPair.ngay) && !loDong(tcPair.dot)) {
        let tcChanged = false;
        if (before.ngay !== old.ngay && tcPair.ngay === before.ngay) { tcPair.ngay = old.ngay; tcPair.ky = old.ky; tcChanged = true; }
        if (before.dot !== old.dot && tcPair.dot === before.dot) { tcPair.dot = old.dot; tcChanged = true; }
        if (tcChanged) { bump(tcPair); log('SUA', tcPair.id, `Tự động đồng bộ vế trung chuyển đối ứng (${LOAI[tcPair.loai]} ${tcPair.kho})`); }
      }
      if (['CDXB', 'DGL'].includes(old.nguon) && old.pairId) { const pr = S.phieu.find(x => x.id === old.pairId && !x.deleted); if (pr) { Object.assign(pr, { ngay: old.ngay, ky: old.ky, dot: old.dot, ghiChu: old.ghiChu }); bump(pr); } }
      if (before.doKho !== old.doKho && old.doKhoTheo === 'TAY') { const pq = syncPairDoKho(old, before.doKho); if (pq) toast(`Đã cập nhật độ khô cho phiếu đi cặp (${LOAI[pq.loai]} ${pq.kho}).`); }
      if (old.loai === 'XK' && before.mt !== old.mt) { const pn = S.phieu.find(x => x.pairId === old.id && !x.deleted && x.nguon !== 'CAN'); if (pn) { const b2 = JSON.parse(JSON.stringify(pn)); pn.mt = old.mt; if (pn.doKhoTheo === 'TAY' && pn.doKho != null) pn.bdmt = pn.mt * pn.doKho; bump(pn); log('SUA', pn.id, `MT theo phiếu xuất đối ứng: ${b2.mt} → ${pn.mt}`, { before: b2 }); } }
    } else {
      const tk = q.chungThuToken; delete q.chungThuToken; if (tk) delete q.chungThuTen;   // file chứng thư đính kèm sau khi phiếu đã có mã
      q.createdAt = nowStr(); q.createdBy = curUser(); q.version = 1; S.phieu.push(q); log('THEM', q.id, `${LOAI[q.loai]} ${dVN(q.ngay)} ${q.kho} ${q.hinhThuc}`);
      if (tk) window.native.ctAttach({ phieuId: q.id, token: tk }).then(f => { if (f) { q.chungThuFile = f.file; q.chungThuTen = f.name; bump(q); log('DINH_KEM_CT', q.id, f.name); save(); render(); } }).catch(err => toast('Không đính kèm được file chứng thư: ' + (err.message || err)));
    }
    save(); render(); toast(old ? 'Đã lưu thay đổi.' : 'Đã thêm phiếu.');
  } });
  const d = modal(old ? `${old.soCT ? old.soCT + ' · ' : ''}${kieuOf(old)} — ${dVN(p.ngay)}` : `Thêm phiếu ${LOAI[p.loai]}`, body, locked ? [{ label: 'In phiếu', fn: () => { inPhieu([old.id], false); return false; } }, { label: 'Lưu PDF', fn: () => { inPhieu([old.id], true); return false; } }, ...(canNhanBan(old) ? [{ label: 'Nhân bản', fn: () => { setTimeout(() => editPhieu(null, old.loai, old), 0); } }] : []), { label: 'Đóng' }] : btns);
  { const dd = document.querySelector('dialog[open]'); if (dd) { dd.style.width = 'min(920px,96vw)'; const fm = dd.querySelector('.body > .form'); if (fm) fm.classList.add('f2'); } }
  if (locked) d.querySelectorAll('.body input, .body select, .body textarea').forEach(x => (x.disabled = true));
  if (!locked && p.loai === 'XK' && !(old && old.tuDong)) wireChungThu(d, p, old);
  if (old && p.loai === 'XK' && !old.tuDong) wireCtFile(d, p, old, locked);
  if (old && !old.tuDong) { const au = S.phieu.find(q => q.tuDong && !q.deleted && (q.refN === old.id || q.refX === old.id || q.chenhCua === old.id)); if (au) { const bx0 = document.createElement('div'); bx0.className = 'msg ok'; bx0.style.marginBottom = '10px'; bx0.innerHTML = au.canBang ? `Phiếu cân bằng độ khô tự động: <b>${au.loai === 'TT' ? 'tăng' : 'giảm'} ${f2(au.mt)} MT kho ${esc(au.kho)}</b> (BDMT chênh chứng thư ${f2(au.cbBD)} quy đổi theo độ khô trung bình kho ${f4(au.dkTBQuyDoi)}) – kho luôn cân bằng MT và BDMT ở độ khô trung bình.` : `Phiếu chênh lệch ${esc(au.soCT || '')}: <b>${au.loai === 'TT' ? 'nhập lại' : 'xuất thêm'} kho ${esc(au.kho)} ${f2(au.bdmt)} BDMT</b> (${f2(au.mt)} MT, quy đổi theo độ khô trung bình kho ${f4(au.doKho)}) – tự cập nhật khi sửa số lượng / độ khô.`; d.querySelector('.body').prepend(bx0); } }
  if (old && old.tuDong) { d.querySelectorAll('.body input, .body select').forEach(x => { if (x.id !== 'e_gc') x.disabled = true; }); const bx1 = document.createElement('div'); bx1.className = 'msg warn'; bx1.style.marginBottom = '10px'; bx1.textContent = 'Phiếu chênh lệch do phần mềm tự tạo và tự cập nhật theo cặp xuất – nhập; muốn đổi thì sửa phiếu xuất hoặc phiếu nhập.'; d.querySelector('.body').prepend(bx1); }
  if (old && !locked && !old.tuDong && ['CDXB', 'CDTC', 'DGL', 'CDTD'].includes(old.nguon) && !old.deleted) {
    d.querySelectorAll('.body input, .body select').forEach(x => { if (!['e_ngay', 'e_dot', 'e_gc'].includes(x.id)) x.disabled = true; });
    const bx = document.createElement('div'); bx.className = 'msg warn'; bx.style.marginBottom = '10px';
    bx.innerHTML = `Phiếu cân đối: số lượng tính từ các phiếu đã chọn nên không sửa tay được (sửa được ngày, lô, ghi chú). Muốn đổi số liệu: <button class="btn sm pri" id="e_suacd">Sửa cân đối (chọn lại phiếu)</button> <button class="btn sm" id="e_ctcd">Xem phiếu đã cân đối</button>`;
    d.querySelector('.body').prepend(bx);
    bx.querySelector('#e_suacd').onclick = () => { d.close(); suaCanDoi(old); };
    bx.querySelector('#e_ctcd').onclick = () => { d.close(); CD.tab = 'ds'; CD.openCd = old.nguon === 'CDXB' && old.loai !== 'XK' && old.pairId ? old.pairId : old.id; location.hash = 'can-doi'; render(); };
  }
  const dcToggle = () => { const ht = d.querySelector('#e_ht').value, h = S.danhMuc.hinhThuc.find(x => x.ma === ht) || {}; const on = (cfg().dcCodes || []).includes(ht); d.querySelectorAll('.dcf').forEach(x => (x.style.display = on ? '' : 'none'));
    d.querySelectorAll('.mtt').forEach(x => (x.style.display = h.nhom === 'MUON' || h.nhom === 'XUAT_BAN' ? '' : 'none')); d.querySelectorAll('.dtf').forEach(x => (x.style.display = ['MUON', 'TRAO_DOI', 'XUAT_BAN'].includes(h.nhom) ? '' : 'none'));
    const dt = dtOfHt(ht), sel = d.querySelector('#e_dt'); if (dt && sel && !sel.value) sel.value = dt.ma;
    // phiếu mới nhận hàng trao đổi / mượn: gợi ý kho đối tác (nếu đã tạo)
    if (!old && p.loai !== 'XK' && ['MUON', 'TRAO_DOI'].includes(h.nhom)) { const kd = khoCuaDT((sel && sel.value) || (dt && dt.ma)); const ks = d.querySelector('#e_kho'); if (kd && ks && !ks.dataset.userSet) { ks.value = kd.ma; ks.dispatchEvent(new Event('change')); } } };
  { const ks = d.querySelector('#e_kho'); if (ks) ks.addEventListener('change', e => { if (e.isTrusted) ks.dataset.userSet = '1'; }); const ds0 = d.querySelector('#e_dt'); if (ds0) ds0.addEventListener('change', dcToggle); }
  d.querySelector('#e_ht').addEventListener('change', dcToggle); dcToggle();
  { const cx = d.querySelector('#e_dkttx'), f = d.querySelector('#e_dktt'); if (cx && f) cx.addEventListener('change', () => { f.disabled = cx.checked; if (cx.checked) { f.value = ''; f.placeholder = 'theo độ khô xuất – không phát sinh chênh lệch'; } }); }
  const slt = d.querySelector('#e_sltay'); if (slt) slt.addEventListener('change', () => { const f = d.querySelector('#e_mt') || d.querySelector('#e_kl'); if (f) { f.readOnly = !slt.checked; if (slt.checked) f.focus(); } });
  { const gb = d.querySelector('#e_ghep'); if (gb) gb.onclick = () => { d.close(); ghepTay(old.id); };
    const xl = d.querySelector('#e_xlcl'); if (xl) xl.onclick = () => { d.close(); lkXuLyCapModal(xl.dataset.x, xl.dataset.n); };
    const bg = d.querySelector('#e_boghep'); if (bg) bg.onclick = async () => { const r = await confirmReason('Bỏ ghép cặp', 'Hai phiếu không còn đi cặp (phiếu chênh lệch tự động của cặp sẽ tự hủy). Lý do:'); if (!r) return; snapshotUndo(); const o = S.phieu.find(x => x.id === old.id), pr = S.phieu.find(x => x.id === old.pairId || x.pairId === old.id); [o, pr].forEach(x => { if (x) { delete x.pairId; bump(x); } }); log('BO_GHEP', old.id, r); save(); render(); toast('Đã bỏ ghép cặp.'); }; }
  const pb = d.querySelector('#e_pair');
  if (pb) pb.onclick = () => { d.close(); lkTaoDoiUngModal(old.id); };
  const upd = () => {
    const q = read(d), c = d.querySelector('#e_calc');
    if (isSX) {
      const qd = Object.assign({}, q, { doKho: q.mauDN != null ? q.mauDN : q.mauDH != null ? q.mauDH : q.doKho });
      const r = E.calc(qd, E.thMap(S.tieuHao));
      c.innerHTML = r.thieuTieuHao ? `<span class="neg">Chưa có tỷ lệ tiêu hao cho kỳ ${kyTxt(q.ky)} / đợt ${esc(q.dot)}. Thêm tại mục Tỷ lệ tiêu hao, nếu không phiếu này sẽ không được tính.</span>`
        : `Kỳ ${kyTxt(q.ky)} · tiêu hao ${E.fmt(r.tieuHao * 100, 2)}% → nhập <b>${f2(r.sMT)}</b> MT, <b>${f2(r.sBD)}</b> BDMT`;
    } else {
      const auto = isAutoDk(q.doKhoTheo) || q.doKhoTheo === 'THEO_XUAT';
      d.querySelector('#e_dk').readOnly = auto; d.querySelector('#e_tay').disabled = auto;
      if (auto) {
        const r = resolved && resolved.doKhoTheo === q.doKhoTheo && resolved.mt === q.mt ? resolved : null;
        d.querySelector('#e_dk').value = r && r.doKho != null ? vnIn(r.doKho) : '';
        d.querySelector('#e_bd').value = r && r.bdmt != null ? vnIn(r.bdmt) : '';
        d.querySelector('#e_bd').readOnly = true;
        c.innerHTML = isAutoDk(q.doKhoTheo) ? (r ? `Độ khô ${DK_TEN[q.doKhoTheo]} <b>${f4(r.doKho)}</b> → BDMT <b>${f2(r.bdmt)}</b>. Tự tính lại khi số liệu kho thay đổi.` : `Độ khô sẽ được tính (${DK_TEN[q.doKhoTheo] || 'BQ thời điểm'}) sau khi lưu.`)
          : (r ? `Theo phiếu xuất đối ứng: độ khô <b>${f4(r.doKho)}</b> → BDMT <b>${f2(r.bdmt)}</b>.` : 'Độ khô lấy theo phiếu xuất đối ứng sau khi lưu.');
        return;
      }
      if (!q.bdmtTay) d.querySelector('#e_bd').value = q.bdmt == null ? '' : vnIn(q.bdmt);
      d.querySelector('#e_bd').readOnly = !q.bdmtTay;
      const implied = q.mt && q.bdmt ? q.bdmt / q.mt : null;
      c.innerHTML = `Kỳ ${kyTxt(q.ky)} · BDMT = ${q.bdmtTay ? 'nhập tay' : 'MT × độ khô'} = <b>${f2(q.bdmt)}</b>` + (implied && q.doKho && Math.abs(implied - q.doKho) > 0.0005 ? ` · <span class="neg">độ khô ngầm ${f4(implied)} khác độ khô ghi ${f4(q.doKho)}</span>` : '') + (implied && (implied < cfg().doKhoMin || implied > cfg().doKhoMax) ? ` · <span class="neg">tỷ lệ BDMT/MT ${f4(implied)} bất thường</span>` : '');
    }
  };
  d.querySelectorAll('input,select').forEach(i => i.addEventListener('input', upd));
  const dsel = d.querySelector('#e_dkt'); if (dsel) dsel.addEventListener('change', () => (userSetDkt.v = true));
  d.querySelector('#e_kho').addEventListener('change', e => {
    const sel = d.querySelector('#e_dkt'), m = khoMethod(e.target.value); if (!sel || userSetDkt.v) return;
    if (p.loai === 'XK') sel.value = isAutoDk(m) ? m : 'TAY';
    else if ([...sel.options].some(o => o.value === 'THEO_XUAT')) sel.value = isAutoDk(m) ? 'THEO_XUAT' : 'TAY';
    upd();
  });
  const kmh = d.querySelector('#e_kmh'); const showKm = () => { if (kmh) { const v = d.querySelector('#e_kho').value; kmh.textContent = v ? `Kho ${v} tính độ khô theo ${DK_TEN[khoMethod(v)] || 'BQ thời điểm'}.` : ''; } };
  d.querySelector('#e_kho').addEventListener('change', showKm); showKm();

  upd();
}
function canListHtml(p) {
  const m = new Map(S.canXe.map(t => [t.id, t]));
  const ts = (p.canIds || []).map(id => m.get(id)).filter(Boolean).sort((a, b) => (a.gio1 || '').localeCompare(b.gio1 || ''));
  return `<details open style="margin-top:12px"><summary>${ts.length} phiếu cân tạo nên phiếu này — số lượng tự cập nhật theo phiếu cân, không sửa tay</summary>
  <table class="g"><thead><tr><th>Số phiếu</th><th>Giờ cân</th><th>Biển số</th><th class="num">KL hàng (kg)</th></tr></thead><tbody>
  ${ts.map(t => `<tr><td>${esc(t.soPhieu)}</td><td>${esc(t.gio1)}–${esc(t.gio2)}</td><td>${esc(t.bienSo)}</td><td class="num">${E.fmt(t.kl, 0)}</td></tr>`).join('')}</tbody></table></details>`;
}
// Phiếu trung chuyển tạo từ cùng một nhóm phiếu cân hoặc ghép cặp: xuất kho đi ↔ nhập kho đến
function pairOf(p) {
  if (!p) return null;
  if (p.pairId) {
    const pr = S.phieu.find(q => q.id === p.pairId && !q.deleted);
    if (pr) return pr;
  }
  const rev = S.phieu.find(q => q.pairId === p.id && !q.deleted);
  if (rev) return rev;
  if (p.nguon === 'CAN' && p.canIds && p.canIds.length) {
    const key = p.canIds.slice().sort().join(',');
    return S.phieu.find(q => q !== p && q.id !== p.id && !q.deleted && q.nguon === 'CAN' && q.loai !== p.loai && q.canIds && q.canIds.slice().sort().join(',') === key) || null;
  }
  return null;
}
function syncPairDoKho(p, oldDk) {
  const q = pairOf(p); if (!q || q.bdmtTay) return null;
  if (daKhoa(q.ngay) || loDong(q.dot)) return null;   // phiếu đi cặp ở kỳ đã khóa / lô đã đóng: không sửa ngầm
  if (p.loai === 'TT' && q.loai === 'XK') return null;  // độ khô thực tế phiếu nhập không ghi ngược sang phiếu xuất (chênh lệch đi phiếu CL)
  if (isAutoDk(q.doKhoTheo) || q.doKhoTheo === 'THEO_XUAT') return null;   // vế kia đang tự tính độ khô: giữ nguyên cách tính của vế đó
  if (q.doKho == null || q.doKho === oldDk) {
    const before = JSON.parse(JSON.stringify(q)); q.doKho = p.doKho;
    if (q.loai !== 'SX' && q.mt != null) q.bdmt = q.doKho != null ? q.mt * q.doKho : null;
    bump(q); log('GAN_DO_KHO', q.id, `độ khô → ${p.doKho} (theo phiếu đi cặp)`, { before }); return q;
  }
  return null;
}
function fifoHtml(m) {
  const pm = new Map(S.phieu.map(p => [p.id, p]));
  return `<details open style="margin-top:12px"><summary>Lô nhập được xuất theo FIFO (${m.lots.length} lô${m.thieu > 0.005 ? `, vượt tồn ${f2(m.thieu)} MT` : ''})</summary>
  <table class="g"><thead><tr><th>Ngày nhập</th><th>Hình thức</th><th>Đợt</th><th class="num">MT lấy</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
  ${m.lots.map(l => { const s = pm.get(l.id) || {}; return `<tr><td>${dVN(l.ngay)}</td><td>${esc(l.hinhThuc)}</td><td>${esc(s.dot || '')}</td><td class="num">${f2(l.mt)}</td><td class="num">${f4(l.dk)}</td><td class="num">${f2(l.mt * l.dk)}</td></tr>`; }).join('')}
  ${m.thieu > 0.005 ? `<tr><td colspan="3" class="muted">Phần vượt tồn (tạm theo lô gần nhất)</td><td class="num">${f2(m.thieu)}</td><td class="num">${f4(m.fallback)}</td><td class="num">${f2(m.thieu * (m.fallback || 0))}</td></tr>` : ''}</tbody></table></details>`;
}
// Xóa phiếu (xóa mềm: giữ lịch sử, khôi phục được); hỏi xóa luôn phiếu đi cặp
