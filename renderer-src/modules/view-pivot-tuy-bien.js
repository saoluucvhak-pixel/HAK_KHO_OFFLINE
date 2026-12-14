// Mô-đun: view-pivot-tuy-bien. Build ghép vào app.js tại dấu «MODULE:view-pivot-tuy-bien» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Báo cáo pivot tùy biến ----------
const PV_DIM = {
  kho: ['Kho', p => p.kho], dot: ['Lô', p => p.dot || '(trống)'], hinhThuc: ['Hình thức', p => p.hinhThuc],
  nhomHT: ['Nhóm hình thức', p => { const h = S.danhMuc.hinhThuc.find(x => x.ma === p.hinhThuc); return h ? (HT_NHOM[h.nhom] || h.nhom) : '(khác)'; }],
  loai: ['Loại phiếu', p => (p.loai === 'XK' ? 'Xuất' : p.loai === 'SX' ? 'Nhập sản xuất' : 'Nhập')],
  kieu: ['Kiểu phiếu', p => kieuOf(p)],
  nam: ['Năm', p => p.ngay.slice(0, 4)], quy: ['Quý', p => `${p.ngay.slice(0, 4)}-Q${Math.ceil(+p.ngay.slice(5, 7) / 3)}`],
  thang: ['Tháng', p => p.ngay.slice(0, 7)], ngay: ['Ngày', p => p.ngay],
  doiTac: ['Đối tác', p => p.doiTac || (dtOfHt(p.hinhThuc) || {}).ma || '(không)'], chieu: ['Nhận / trả mượn', p => { const h = S.danhMuc.hinhThuc.find(x => x.ma === p.hinhThuc); return h && h.nhom === 'MUON' ? (p.loai === 'TT' ? 'Nhận mượn' : 'Trả mượn') : h && h.nhom === 'TRAO_DOI' ? (p.loai === 'TT' ? 'Nhận trao đổi' : 'Giao trao đổi') : '(không)'; }],
  nguon: ['Nguồn chứng từ', p => (p.nguon === 'CAN' ? 'Phiếu cân' : p.src && p.src.row ? 'File cũ' : p.nguon && p.nguon !== 'DAO' ? p.nguon : p.nguon === 'DAO' ? 'Phiếu đảo' : 'Thủ công')],
  dkCach: ['Cách tính độ khô', p => (p.loai === 'SX' ? 'Mẫu / BQ tháng' : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo kho xuất' : 'Thực tế / chứng từ')],
};
const PV_MEA = {
  dauMT: ['Tồn đầu MT', a => a.dMT, 'n2'], dauBD: ['Tồn đầu BDMT', a => a.dBD, 'n2'],
  nMT: ['Nhập MT', a => a.nMT, 'n2'], nBD: ['Nhập BDMT', a => a.nBD, 'n2'], dkN: ['Độ khô nhập', a => (a.nMT > 0.005 && a.nBD > 0 ? a.nBD / a.nMT : null), 'n4'],
  xMT: ['Xuất MT', a => a.xMT, 'n2'], xBD: ['Xuất BDMT', a => a.xBD, 'n2'], dkX: ['Độ khô xuất', a => (a.xMT > 0.005 && a.xBD > 0 ? a.xBD / a.xMT : null), 'n4'],
  clMT: ['Chênh lệch MT', a => a.nMT - a.xMT, 'n2'], clBD: ['Chênh lệch BDMT', a => a.nBD - a.xBD, 'n2'],
  cuoiMT: ['Tồn cuối MT', a => a.dMT + a.nMT - a.xMT, 'n2'], cuoiBD: ['Tồn cuối BDMT', a => a.dBD + a.nBD - a.xBD, 'n2'],
  dkTon: ['Độ khô tồn', a => { const m = a.dMT + a.nMT - a.xMT, b = a.dBD + a.nBD - a.xBD; return m > 0.005 && b > 0 && b / m < 1 ? b / m : null; }, 'n4'],
  n: ['Số phiếu', a => a.n, 'n0'],
};
const PV_PRESET = {
  bckk: { ten: 'Tồn theo lô – kho (thay BCKK)', rows: ['dot', 'kho'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'] },
  nxt: { ten: 'Nhập xuất theo hình thức (thay NXT_HTNX)', rows: ['hinhThuc', 'dot'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD'] },
  th: { ten: 'Tổng hợp lô × kho × hình thức (thay TH_NXT)', rows: ['dot', 'kho', 'hinhThuc'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'] },
  thangKho: { ten: 'Nhập – xuất BDMT theo tháng × kho', rows: ['thang'], col: 'kho', mea: ['nBD', 'xBD'] },
  tonKy: { ten: 'Tồn đầu – nhập – xuất – tồn cuối theo kho', rows: ['kho', 'hinhThuc'], col: '', mea: ['dauBD', 'nBD', 'xBD', 'cuoiBD', 'dkTon'] },
  muon: { ten: 'Mượn / trả theo đối tác và chiều', rows: ['doiTac', 'chieu'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD', 'n'], f: { nhomHT: ['Mượn / trả'] } },
  td: { ten: 'Trao đổi theo đối tác (HAKQN)', rows: ['doiTac', 'kho'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD', 'n'], f: { nhomHT: ['Trao đổi'] } },
  dk: { ten: 'Độ khô bình quân nhập / xuất theo lô – kho', rows: ['dot', 'kho'], col: '', mea: ['nMT', 'dkN', 'xMT', 'dkX'] },
};
const PV = { preset: 'bckk', rows: ['dot', 'kho', ''], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'], from: '', to: '', f: {}, hideZero: true, open: new Set(), sortBy: '', sortDir: -1, openAll: true };
function pvApply(cfg0) { PV.rows = [...cfg0.rows, '', '', ''].slice(0, 3); PV.col = cfg0.col || ''; PV.mea = cfg0.mea.slice(); PV.f = JSON.parse(JSON.stringify(cfg0.f || {})); PV.open.clear(); PV.openAll = true; }
function pvData() {
  const thm = E.thMap(S.tieuHao), from = PV.from || '0000', to = PV.to || '9999';
  const fs = Object.entries(PV.f).filter(([, v]) => v && v.length);
  return RP().filter(p => E.isActive(p) && p.ngay <= to && fs.every(([d, v]) => v.includes(String(PV_DIM[d][1](p))))).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
}
function pvAgg(arr) { const a = { dMT: 0, dBD: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0, n: 0 }; for (const m of arr) { if (m.op) { a.dMT += m.nMT - m.xMT; a.dBD += m.nBD - m.xBD; } else { a.n++; a.nMT += m.nMT; a.nBD += m.nBD; a.xMT += m.xMT; a.xBD += m.xBD; } } return a; }
const pvZero = a => !a.n && Math.abs(a.dBD) < 0.005 && Math.abs(a.dMT) < 0.005;
const pvLbl = (d, v) => d === 'thang' ? `${v.slice(5)}/${v.slice(0, 4)}` : d === 'ngay' ? dVN(v) : d === 'kho' ? `${v}${khoTen(v) !== v ? ' – ' + khoTen(v) : ''}` : d === 'hinhThuc' ? `${v} – ${htTen(v)}` : d === 'dot' ? `Lô ${v}` : String(v);
function pvBuild() {
  const mv = pvData(), rows = PV.rows.filter(Boolean), colVals = PV.col ? [...new Set(mv.filter(m => !m.op || true).map(m => String(PV_DIM[PV.col][1](m.p))))].sort() : [];
  const cells = arr => { const out = { all: pvAgg(arr) }; if (PV.col) colVals.forEach(cv => (out[cv] = pvAgg(arr.filter(m => String(PV_DIM[PV.col][1](m.p)) === cv)))); return out; };
  const sortKey = (v, sub) => { if (!PV.sortBy) return null; const [cv, mk] = PV.sortBy.split('¦'); const a = pvAgg(PV.col && cv !== 'all' ? sub.filter(m => String(PV_DIM[PV.col][1](m.p)) === cv) : sub); return PV_MEA[mk][1](a) ?? -1e18; };
  const out = [];
  const walk = (arr, lv, path) => {
    const d = rows[lv]; let vals = [...new Set(arr.map(m => String(PV_DIM[d][1](m.p))))].map(v => ({ v, sub: arr.filter(m => String(PV_DIM[d][1](m.p)) === v) }));
    if (PV.sortBy) vals.forEach(o => (o.k = sortKey(o.v, o.sub))), vals.sort((a, b) => (a.k - b.k) * PV.sortDir); else vals.sort((a, b) => a.v.localeCompare(b.v));
    for (const { v, sub } of vals) {
      const c = cells(sub); if (PV.hideZero && pvZero(c.all)) continue;
      const key = path.concat(v).join('¦'), leaf = lv === rows.length - 1;
      out.push({ lv, key, d, v, c, leaf });
      if (!leaf && (PV.openAll ? !PV.open.has(key) : PV.open.has(key))) walk(sub, lv + 1, path.concat(v));
    }
  };
  if (rows.length) walk(mv, 0, []);
  return { out, total: cells(mv), colVals, rows };
}
function pvMulti(dim, label) {
  const vals = [...new Set(RP().filter(E.isActive).map(p => String(PV_DIM[dim][1](p))))].sort(), sel0 = PV.f[dim] || [];
  return `<div style="position:relative;display:inline-block"><button class="btn sm pvm" data-d="${dim}">${label}: ${sel0.length ? sel0.length + ' chọn' : 'tất cả'} ▾</button><div class="pop pvp" data-d="${dim}" hidden style="max-height:320px;overflow:auto"><label><input type="checkbox" class="pvall" data-d="${dim}" ${sel0.length ? '' : 'checked'}> <b>Tất cả</b></label>${vals.map(v => `<label><input type="checkbox" class="pvv" data-d="${dim}" value="${esc(v)}" ${sel0.includes(v) ? 'checked' : ''}> ${esc(pvLbl(dim, v))}</label>`).join('')}</div></div>`;
}
VIEWS['pivot'] = {
  html() {
    const r = pvBuild(), mea = PV.mea.filter(k => PV_MEA[k]);
    const views = S.pivotViews || [];
    const dimOpts = (cur, blank) => `${blank ? `<option value="">${blank}</option>` : ''}${Object.entries(PV_DIM).map(([k, [t]]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t}</option>`).join('')}`;
    const fmtM = (k, a) => { const v = PV_MEA[k][1](a), f = PV_MEA[k][2]; return v == null ? '' : f === 'n4' ? f4(v) : f === 'n0' ? String(v) : f2(v); };
    const cls = (k, a) => { const v = PV_MEA[k][1](a); return /cl|cuoi|dau/.test(k) ? sgn(v) : ''; };
    const groups = PV.col ? [...r.colVals, 'all'] : ['all'];
    const head1 = PV.col ? `<tr><th rowspan="2">${r.rows.map(d => PV_DIM[d][0]).join(' → ')}</th>${groups.map(g => `<th colspan="${mea.length}" style="text-align:center;border-left:1px solid var(--line)">${g === 'all' ? 'Tổng' : esc(pvLbl(PV.col, g))}</th>`).join('')}</tr>` : '';
    const head2 = `<tr>${PV.col ? '' : `<th>${r.rows.map(d => PV_DIM[d][0]).join(' → ') || 'Chọn chiều hàng'}</th>`}${groups.map((g, gi) => mea.map((k, ki) => `<th class="num sort pvs" data-s="${esc(g)}¦${k}" style="${ki === 0 && PV.col ? 'border-left:1px solid var(--line)' : ''}">${PV_MEA[k][0]}${PV.sortBy === g + '¦' + k ? (PV.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')).join('')}</tr>`;
    const tds = c => groups.map(g => mea.map((k, ki) => `<td class="num ${cls(k, c[g])}" style="${ki === 0 && PV.col ? 'border-left:1px solid var(--line2)' : ''}">${fmtM(k, c[g])}</td>`).join('')).join('');
    return `<div class="panel"><div class="bar-f">
      <label>Mẫu <select id="pv_pre"><optgroup label="Mẫu có sẵn">${Object.entries(PV_PRESET).map(([k, v]) => `<option value="p:${k}" ${PV.preset === 'p:' + k || PV.preset === k ? 'selected' : ''}>${esc(v.ten)}</option>`).join('')}</optgroup>${views.length ? `<optgroup label="Mẫu đã lưu">${views.map((v, i) => `<option value="u:${i}" ${PV.preset === 'u:' + i ? 'selected' : ''}>${esc(v.ten)}</option>`).join('')}</optgroup>` : ''}</select></label>
      <button class="btn sm" id="pv_save">Lưu mẫu…</button>${String(PV.preset).startsWith('u:') ? '<button class="btn sm danger" id="pv_del">Xóa mẫu</button>' : ''}
      <span style="flex:1"></span><button class="btn sm" id="pv_xls">Xuất Excel</button><button class="btn sm" id="pv_print">Xuất PDF</button></div>
      <div class="bar-f"><label>Hàng</label><select class="pvr" data-i="0" aria-label="Nhóm hàng cấp 1">${dimOpts(PV.rows[0])}</select>→<select class="pvr" data-i="1">${dimOpts(PV.rows[1], '—')}</select>→<select class="pvr" data-i="2">${dimOpts(PV.rows[2], '—')}</select>
        <label style="margin-left:10px">Cột</label><select id="pv_col">${dimOpts(PV.col, 'Không chia cột')}</select>
        <div style="position:relative;display:inline-block"><button class="btn sm" id="pv_mb">Chỉ tiêu (${mea.length}) ▾</button><div class="pop" id="pv_mp" hidden>${Object.entries(PV_MEA).map(([k, [t]]) => `<label><input type="checkbox" class="pvme" value="${k}" ${mea.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div></div></div>
      <div class="bar-f"><label>Từ <input type="date" id="pv_from" value="${PV.from}"></label><label>đến <input type="date" id="pv_to" value="${PV.to}"></label>
        ${pvMulti('kho', 'Kho')}${pvMulti('dot', 'Lô')}${pvMulti('hinhThuc', 'Hình thức')}${pvMulti('loai', 'Loại phiếu')}${pvMulti('nhomHT', 'Nhóm')}${pvMulti('doiTac', 'Đối tác')}${pvMulti('thang', 'Tháng')}
        <label><input type="checkbox" id="pv_hz" ${PV.hideZero ? 'checked' : ''}> Ẩn dòng bằng 0</label>
        <button class="btn sm" id="pv_open">Mở hết</button><button class="btn sm" id="pv_close">Thu gọn</button>${Object.values(PV.f).some(v => v && v.length) ? '<button class="btn sm" id="pv_clr">Bỏ lọc</button>' : ''}</div>
      <div class="pad muted" style="font-size:12px;padding:6px 16px">Chỉ tính phiếu đã ghi sổ. Tồn đầu là số dư trước ngày "Từ". Bấm tên cột để sắp xếp nhóm theo chỉ tiêu; bấm dòng có ▸ để mở / thu cấp con.</div>
      <div class="tw" style="height:calc(100vh - 330px);max-height:none"><table class="g"><thead>${head1}${head2}</thead><tbody>
      ${r.out.map(x => `<tr class="${x.leaf ? '' : 'click pvrow'}" data-key="${esc(x.key)}" style="${x.lv === 0 && !x.leaf ? 'font-weight:600;background:var(--head)' : ''}"><td style="padding-left:${10 + x.lv * 22}px">${x.leaf ? '' : (PV.openAll ? !PV.open.has(x.key) : PV.open.has(x.key)) ? '▾ ' : '▸ '}${esc(pvLbl(x.d, x.v))}</td>${tds(x.c)}</tr>`).join('') || `<tr><td colspan="${1 + groups.length * mea.length}" class="empty">Không có số liệu với bộ lọc này.</td></tr>`}
      </tbody><tfoot><tr><td>Tổng cộng</td>${tds(r.total)}</tr></tfoot></table></div></div>`;
  },
  bind() {
    const re = () => render();
    $('#pv_pre').onchange = e => { const v = e.target.value; PV.preset = v; if (v.startsWith('p:')) pvApply(PV_PRESET[v.slice(2)]); else { const u = (S.pivotViews || [])[+v.slice(2)]; if (u) { pvApply(u); PV.from = u.from || ''; PV.to = u.to || ''; PV.hideZero = u.hideZero !== false; } } re(); };
    document.querySelectorAll('.pvr').forEach(sl => sl.onchange = () => { PV.rows[+sl.dataset.i] = sl.value; PV.rows = PV.rows.filter(Boolean).concat(['', '', '']).slice(0, 3); PV.open.clear(); re(); });
    $('#pv_col').onchange = e => { PV.col = e.target.value; re(); };
    $('#pv_from').onchange = e => { PV.from = e.target.value; re(); };
    $('#pv_to').onchange = e => { PV.to = e.target.value; re(); };
    $('#pv_hz').onchange = e => { PV.hideZero = e.target.checked; re(); };
    $('#pv_open').onclick = () => { PV.openAll = true; PV.open.clear(); re(); };
    $('#pv_close').onclick = () => { PV.openAll = false; PV.open.clear(); re(); };
    const clr = $('#pv_clr'); if (clr) clr.onclick = () => { PV.f = {}; re(); };
    document.querySelectorAll('tr.pvrow').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; PV.open.has(k) ? PV.open.delete(k) : PV.open.add(k); re(); });
    document.querySelectorAll('th.pvs').forEach(th => th.onclick = () => { const k = th.dataset.s; if (PV.sortBy === k) PV.sortDir = -PV.sortDir; else { PV.sortBy = k; PV.sortDir = -1; } re(); });
    const pop = (btn, p) => { btn.onclick = e => { e.stopPropagation(); document.querySelectorAll('.pop').forEach(x => { if (x !== p) x.hidden = true; }); p.hidden = !p.hidden; }; p.onclick = e => e.stopPropagation(); };
    pop($('#pv_mb'), $('#pv_mp'));
    document.querySelectorAll('.pvm').forEach(b => pop(b, document.querySelector(`.pvp[data-d="${b.dataset.d}"]`)));
    document.addEventListener('click', () => document.querySelectorAll('.pop').forEach(x => (x.hidden = true)), { once: true });
    document.querySelectorAll('.pvme').forEach(cb => cb.onchange = () => { PV.mea = [...document.querySelectorAll('.pvme:checked')].map(x => x.value); re(); });
    document.querySelectorAll('.pvv').forEach(cb => cb.onchange = () => { const d = cb.dataset.d; PV.f[d] = [...document.querySelectorAll(`.pvv[data-d="${d}"]:checked`)].map(x => x.value); re(); });
    document.querySelectorAll('.pvall').forEach(cb => cb.onchange = () => { PV.f[cb.dataset.d] = []; re(); });
    $('#pv_save').onclick = () => modal('Lưu mẫu báo cáo', `<div class="form"><label for="pv_ten">Tên mẫu</label><input id="pv_ten" placeholder="VD Nhập xuất kho TS theo tháng"><label>Lưu cả kỳ lọc</label><label><input type="checkbox" id="pv_ky"> Từ – đến ngày đang chọn</label></div>`, [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ten = d.querySelector('#pv_ten').value.trim(); if (!ten) { toast('Nhập tên mẫu.'); return false; }
      S.pivotViews = S.pivotViews || []; const v = { ten, rows: PV.rows.filter(Boolean), col: PV.col, mea: PV.mea.slice(), f: JSON.parse(JSON.stringify(PV.f)), hideZero: PV.hideZero };
      if (d.querySelector('#pv_ky').checked) { v.from = PV.from; v.to = PV.to; }
      S.pivotViews.push(v); PV.preset = 'u:' + (S.pivotViews.length - 1); log('LUU_MAU_PIVOT', null, ten); save(); re(); toast('Đã lưu mẫu.');
    } }]);
    const del = $('#pv_del'); if (del) del.onclick = () => { const i = +String(PV.preset).slice(2); const v = S.pivotViews[i]; S.pivotViews.splice(i, 1); PV.preset = 'p:bckk'; pvApply(PV_PRESET.bckk); log('XOA_MAU_PIVOT', null, v ? v.ten : ''); save(); re(); };
    const model = () => {
      const r = pvBuild(), mea = PV.mea.filter(k => PV_MEA[k]), groups = PV.col ? [...r.colVals, 'all'] : ['all'], cty = company();
      const cols = [{ h: r.rows.map(d => PV_DIM[d][0]).join(' → '), w: 34, a: 'l' }].concat(groups.flatMap(g => mea.map(k => ({ h: (PV.col ? (g === 'all' ? 'Tổng' : pvLbl(PV.col, g)) + ' – ' : '') + PV_MEA[k][0], w: 13, a: 'r', f: PV_MEA[k][2] }))));
      const vals = c => groups.flatMap(g => mea.map(k => PV_MEA[k][1](c[g])));
      const rows = r.out.map(x => ({ kind: x.leaf ? '' : x.lv === 0 ? 'group' : 'sub', cells: ['   '.repeat(x.lv) + pvLbl(x.d, x.v)].concat(vals(x.c)) }));
      rows.push({ kind: 'total', cells: ['Tổng cộng'].concat(vals(r.total)) });
      const fl = Object.entries(PV.f).filter(([, v]) => v && v.length).map(([d, v]) => `${PV_DIM[d][0]}: ${v.map(x => pvLbl(d, x)).join(', ')}`).join(' · ');
      const ky = PV.from && PV.to ? `Từ ngày ${dVN(PV.from)} đến ngày ${dVN(PV.to)}` : PV.from ? `Từ ngày ${dVN(PV.from)} đến nay` : PV.to ? `Đến ngày ${dVN(PV.to)}` : 'Toàn bộ số liệu';
      const sel0 = $('#pv_pre'), ten = sel0 ? sel0.options[sel0.selectedIndex].textContent : 'Báo cáo pivot';
      return { cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: ten.toUpperCase().replace(/\s*\(THAY [^)]*\)/, ''), sub: [ky, fl].filter(Boolean), landscape: cols.length > 6, cols, rows };
    };
    $('#pv_xls').onclick = () => reportExcel(model());
    $('#pv_print').onclick = async () => { const m = model(), html = reportHtml(m); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: m.landscape, defaultName: 'Bao_cao_pivot_' + todayISO() + '.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } };
  },
};
