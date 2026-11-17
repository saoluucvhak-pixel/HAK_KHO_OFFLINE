// Mô-đun: view-doi-chieu. Build ghép vào app.js tại dấu «MODULE:view-doi-chieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Đối chiếu liên kho & đối tác ----------
const LK = { tab: 'cap', st: '', kho: '', dot: '', tu: '', den: '', dt: null, dtHt: '', dtTen: '' };
const LK_ST = { KHOP: 'Khớp', DA_CL: 'Đã có phiếu CL', THIEU_CL: 'THIẾU phiếu CL', CL_LECH: 'CL sai số', CL_THUA: 'CL thừa', THIEU_NHAP: 'Thiếu phiếu nhập', THIEU_XUAT: 'Thiếu phiếu xuất', KHAC_DOT: 'Khác đợt', CHUA_CO_DK: 'Chưa có độ khô nhập', LECH: 'Lệch', THIEU_BEN_MINH: 'Thiếu bên mình', THIEU_BEN_DT: 'Thiếu bên đối tác' };
const lkXau = st => ['KHOP', 'DA_CL'].includes(st) ? 'ok' : (['CHUA_CO_DK'].includes(st) ? 'warn' : 'err');
function lkCap() {
  let rows = E.doiChieuCap(RP(), cfg());
  rows = rows.filter(r => { const p = r.x || r.n; return (!LK.kho || p.kho === LK.kho || (r.n && r.n.kho === LK.kho)) && (!LK.dot || p.dot === LK.dot) && (!LK.tu || p.ngay >= LK.tu) && (!LK.den || p.ngay <= LK.den); });
  return rows.sort((a, b) => (a.x || a.n).ngay.localeCompare((b.x || b.n).ngay));
}
function lkCapAoa(rows) {
  return [['Ngày', 'Hình thức', 'Đợt', 'Số phiếu xuất', 'Kho xuất', 'MT xuất', 'BDMT xuất (ghi sổ)', 'Kho nhập', 'MT nhập', 'BDMT nhập (thực tế)', 'Chênh lệch BDMT', 'Phiếu CL (BDMT, +nhập lại / −xuất thêm)', 'Trạng thái', 'Ghi chú']].concat(rows.map(r => { const p = r.x || r.n;
    return [p.ngay, p.hinhThuc, p.dot || '', r.x ? r.x.soCT || '' : '', r.x ? r.x.kho : '', r.x ? E.r6(r.x.mt) : '', r.bdX == null ? '' : E.r6(r.bdX), r.n ? r.n.kho : '', r.n ? E.r6(r.n.mt) : '', r.bdN == null ? '' : E.r6(r.bdN), r.chenh == null ? '' : E.r6(r.chenh), r.cl ? E.r6(r.clBdmt) : '', LK_ST[r.status], r.ghiChu.join(' ')]; }));
}
// đối tác gửi: file phiếu mượn của app (type 'phieu-muon') hoặc xuất Excel/JSON dạng bảng
function lkSoSanh() {
  if (!LK.dt) return [];
  const mine = RP().filter(p => LK.dtHt && p.hinhThuc === LK.dtHt && p.loai !== 'SX');
  const tu = LK.dt.kyTu, den = LK.dt.kyDen;
  return E.soSanhDoiTac(LK.dt.phieu, mine, { tu, den, bdOf: bdSoMuon });
}
function lkDtAoa(rows) {
  return [['Trạng thái', 'Ngày', 'Số phiếu đối tác', 'MT đối tác', 'BDMT đối tác', 'Số phiếu mình', 'MT mình', 'BDMT mình', 'Lệch BDMT (mình − đối tác)', 'Ghi chú']].concat(rows.map(r => [LK_ST[r.status], (r.dt || r.p).ngay, r.dt ? r.dt.so : '', r.dt ? E.r6(r.dt.mt) : '', r.dt ? E.r6(r.dt.bdmt) : '', r.p ? r.p.soCT || '' : '', r.p ? E.r6(r.p.mt) : '', r.bdM == null ? '' : E.r6(r.bdM), r.dt && r.bdM != null ? E.r6(r.bdM - r.dt.bdmt) : '', r.ghiChu.join(' ')]));
}
function lkTomTat(rows) { const c = {}; rows.forEach(r => { c[r.status] = (c[r.status] || 0) + 1; }); return Object.entries(c).map(([k, v]) => `<span class="lv ${lkXau(k) === 'err' ? 'CAO' : lkXau(k) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[k]}: ${v}</span>`).join(' '); }
// chạy thử cặp xuất – nhập: dựng 2 phiếu tạm, tính qua đúng bộ máy của app, KHÔNG ghi sổ
function chayThuCap(i) {
  const nay = todayISO(), dot = i.dot || loTheoNgay(i.ngay || nay), ngay = i.ngay || nay;
  const base = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: i.ht, trangThai: 'THUC_TE', deleted: false, nguon: 'TEST', bdmtTay: false };
  const x = Object.assign({ id: '__T_X', loai: 'XK', kho: i.khoX, mt: i.mtX, doKhoTheo: 'TAY', doKho: i.dkX, bdmt: i.mtX * i.dkX, pairId: '__T_N' }, base);
  const n = Object.assign({ id: '__T_N', loai: 'TT', kho: i.khoN, mt: i.mtN, pairId: '__T_X' }, base, i.dkN > 0 ? { doKhoTheo: 'TAY', doKho: i.dkN, bdmt: i.mtN * i.dkN } : { doKhoTheo: 'THEO_XUAT', doKho: null, bdmt: null });
  const R = E.resolve(S.phieu.concat([x, n]), S.tieuHao, cfg()), kq = E.doiChieuCap(R.list, cfg(), { ids: ['__T_X'] })[0];
  const canh = []; if (!(cfg().chuyenCodes || []).includes(i.ht)) canh.push(`Hình thức ${i.ht} không phải hình thức chuyển kho (cấu hình chuyenCodes) – không tính chênh lệch.`);
  if (!(i.dkX > 0 && i.dkX < 1)) canh.push('Độ khô xuất ngoài khoảng 0–1.');
  if (i.dkN != null && i.dkN !== 0 && !(i.dkN > 0 && i.dkN < 1)) canh.push('Độ khô nhập ngoài khoảng 0–1.');
  const bi = (S.danhMuc.kho || []).map(k => k.ma); if (!bi.includes(i.khoX) || !bi.includes(i.khoN)) canh.push('Kho không có trong danh mục.');
  if (i.khoX === i.khoN) canh.push('Kho xuất trùng kho nhập.');
  if (daKhoa(ngay)) canh.push('Ngày thuộc kỳ đã khóa sổ – phiếu thật sẽ không ghi được.');
  if (loDong(dot)) canh.push(`Đợt ${dot} đã đóng.`);
  const dkRef = kq && kq.n ? kq.n.doKho : null, clMt = kq && kq.chenh != null && Math.abs(kq.chenh) >= 0.005 && i.dkX > 0 ? Math.abs(kq.chenh) / i.dkX : 0;
  return { kq, canh, cl: kq && kq.chenh != null && Math.abs(kq.chenh) >= 0.005 ? { loai: kq.chenh > 0 ? 'TT' : 'XK', bdmt: Math.abs(kq.chenh), mt: clMt, kho: i.khoX } : null, dkN: dkRef };
}
function lkThuModal() {
  const hs = (cfg().chuyenCodes || []), khos = (S.danhMuc.kho || []).filter(k => k.active !== false);
  const ko = cur => khos.map(k => `<option value="${esc(k.ma)}" ${k.ma === cur ? 'selected' : ''}>${esc(k.ma)}</option>`).join('');
  modal('Chạy thử xuất – nhập (không ghi sổ)', `<div class="form">
    <label for="th_ht">Hình thức</label><select id="th_ht">${hs.map(h => `<option>${esc(h)}</option>`).join('')}</select>
    <label for="th_ng">Ngày</label><input type="date" id="th_ng" value="${todayISO()}">
    <label for="th_kx">Kho xuất</label><select id="th_kx">${ko(khos[0] && khos[0].ma)}</select><label for="th_mx">MT xuất</label><input type="number" step="0.01" id="th_mx"><label for="th_dx">Độ khô xuất</label><input type="number" step="0.0001" id="th_dx" placeholder="VD 0,5000">
    <label for="th_kn">Kho nhập</label><select id="th_kn">${ko(khos[1] && khos[1].ma)}</select><label for="th_mn">MT nhập</label><input type="number" step="0.01" id="th_mn"><label for="th_dn">Độ khô nhập</label><input type="number" step="0.0001" id="th_dn" placeholder="trống = lấy theo độ khô xuất"></div>
    <div id="th_kq" style="margin-top:10px"></div><p class="muted">Dựng hai phiếu tạm rồi tính bằng đúng bộ máy của phần mềm (ghép cặp, độ khô, chênh lệch). Không lưu gì vào sổ.</p>`,
    [{ label: 'Đóng' }]);
  const run = () => {
    const d = $('#dlg'), v = id => d.querySelector(id).value, nm = id => parseFloat(v(id).replace(',', '.'));
    const mx = nm('#th_mx'), dx = nm('#th_dx'), mn = nm('#th_mn'), dn = nm('#th_dn');
    if (!(mx > 0) || !(dx > 0)) { d.querySelector('#th_kq').innerHTML = '<div class="msg">Nhập MT xuất và độ khô xuất để chạy thử.</div>'; return; }
    const r = chayThuCap({ ht: v('#th_ht'), ngay: v('#th_ng'), khoX: v('#th_kx'), khoN: v('#th_kn'), mtX: mx, dkX: dx, mtN: mn > 0 ? mn : mx, dkN: dn > 0 ? dn : 0 });
    const k = r.kq; let h = r.canh.map(c => `<div class="msg warn">${esc(c)}</div>`).join('');
    if (k) h += `<div class="kv"><span>BDMT xuất ghi sổ</span><b>${f2(k.bdX)}</b><span>BDMT nhập thực tế</span><b>${k.bdN == null ? '—' : f2(k.bdN)}</b><span>Chênh lệch</span><b>${k.chenh == null ? '—' : f2(k.chenh)}</b><span>Kết luận</span><b>${esc(LK_ST[k.status] === 'THIẾU phiếu CL' ? 'Sẽ sinh phiếu chênh lệch' : LK_ST[k.status])}</b></div>`;
    if (r.cl) h += `<div class="msg">Phiếu CL sẽ sinh: <b>${r.cl.loai === 'TT' ? 'Nhập lại' : 'Xuất thêm'} ${f2(r.cl.bdmt)} BDMT</b> (${f2(r.cl.mt)} MT) tại kho <b>${esc(r.cl.kho)}</b>.</div>`;
    else if (k && k.chenh != null) h += '<div class="msg ok">Không có chênh lệch – không sinh phiếu CL.</div>';
    k && k.ghiChu.filter(g => !/chưa có phiếu chênh lệch/.test(g)).forEach(g => { h += `<div class="msg warn">${esc(g)}</div>`; });
    d.querySelector('#th_kq').innerHTML = h;
  };
  setTimeout(() => { $('#dlg').querySelectorAll('input,select').forEach(el => { el.oninput = run; el.onchange = run; }); run(); }, 0);
}
function lkChonFileDt() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => { const file = f.files[0]; if (!file) return; let j; try { j = JSON.parse(await file.text()); if (j.type !== 'phieu-muon' || !Array.isArray(j.phieu)) throw new Error('không phải file phiếu mượn của đối tác (Xuất phiếu mượn)'); } catch (e) { return toast('Không đọc được file: ' + e.message); }
    LK.dt = j; LK.dtTen = file.name; const tat = String((j.tu || {}).tat || '').toUpperCase(), hs = htMuonList();
    LK.dtHt = (hs.find(h => { const dt = dtOfHt(h.ma); return dt && (String(dt.ma).toUpperCase() === tat || new RegExp('\\b' + tat + '\\b', 'i').test(dt.ten || '')); }) || hs[0] || {}).ma || ''; render(); };
  f.click();
}
VIEWS['doi-chieu-lk'] = {
  html() {
    const khos = (S.danhMuc.kho || []).map(k => k.ma), dots = [...new Set(S.phieu.map(p => p.dot).filter(Boolean))].sort();
    const tab = (k, t) => `<button class="btn sm ${LK.tab === k ? 'pri' : ''}" data-lktab="${k}">${t}</button>`;
    let body = '';
    if (LK.tab === 'cap') {
      const all = lkCap(), rows = LK.st ? all.filter(r => r.status === LK.st) : all, tong = rows.reduce((a, r) => a + (r.chenh || 0), 0);
      body = `<div class="bar-f"><select id="lk_kho"><option value="">Mọi kho</option>${khos.map(k => `<option ${LK.kho === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <select id="lk_dot"><option value="">Mọi đợt</option>${dots.map(k => `<option ${LK.dot === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <input type="date" id="lk_tu" value="${LK.tu}"> – <input type="date" id="lk_den" value="${LK.den}">
        <select id="lk_st"><option value="">Mọi trạng thái</option>${Object.keys(LK_ST).filter(k => all.some(r => r.status === k)).map(k => `<option value="${k}" ${LK.st === k ? 'selected' : ''}>${LK_ST[k]}</option>`).join('')}</select>
        <span style="flex:1"></span><button class="btn sm" id="lk_fix">↻ Tính lại phiếu CL</button><button class="btn sm" data-lkx="cap">Xuất Excel</button></div>
        <p>${lkTomTat(all)} <span class="muted">· ${all.length} cặp · tổng chênh lệch đang lọc ${f2(tong)} BDMT</span></p>
        <div class="tw"><table class="g"><thead><tr><th>Ngày</th><th>Hình thức</th><th>Đợt</th><th>Phiếu xuất</th><th class="num">MT xuất</th><th class="num">BDMT xuất</th><th>Phiếu nhập</th><th class="num">MT nhập</th><th class="num">BDMT nhập</th><th class="num">Chênh lệch</th><th class="num">Phiếu CL</th><th>Trạng thái</th></tr></thead><tbody>
        ${rows.slice(0, 1000).map(r => { const p = r.x || r.n; return `<tr class="click" data-id="${esc(p.id)}"><td>${dVN(p.ngay)}</td><td>${esc(p.hinhThuc)}</td><td>${esc(p.dot || '')}</td>
          <td>${r.x ? `${esc(r.x.kho)}<br><span class="muted">${esc(r.x.soCT || '')}</span>` : '—'}</td><td class="num">${r.x ? f2(r.x.mt) : ''}</td><td class="num">${r.bdX == null ? '' : f2(r.bdX)}</td>
          <td>${r.n ? esc(r.n.kho) : '—'}</td><td class="num">${r.n ? f2(r.n.mt) : ''}</td><td class="num">${r.bdN == null ? '' : f2(r.bdN)}</td><td class="num">${r.chenh == null ? '' : f2(r.chenh)}</td><td class="num">${r.cl ? f2(r.clBdmt) : ''}</td>
          <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : lkXau(r.status) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[r.status]}</span>${r.ghiChu.length ? `<br><span class="muted">${esc(r.ghiChu.join(' '))}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">Không có cặp nào.</td></tr>'}</tbody></table></div>
        ${rows.length > 1000 ? `<p class="muted">Đang hiện 1.000 / ${rows.length} dòng; lọc hoặc xuất Excel để xem đủ.</p>` : ''}`;
    } else {
      const hs = htMuonList(), rows = lkSoSanh(), tk = a => a.filter(r => r.dt).reduce((t, r) => t + (r.dt.loai === 'TT' ? 1 : -1) * r.dt.bdmt, 0);
      body = `<div class="bar-f"><button class="btn sm pri" id="lk_file">Chọn file phiếu mượn của đối tác…</button>
        ${LK.dt ? `<select id="lk_ht">${hs.map(h => `<option value="${esc(h.ma)}" ${h.ma === LK.dtHt ? 'selected' : ''}>${esc(h.ma)}${dtOfHt(h.ma) ? ' – ' + esc(dtOfHt(h.ma).ten) : ''}</option>`).join('')}</select><span class="muted">${esc(LK.dtTen)}</span><span style="flex:1"></span><button class="btn sm" data-lkx="dt">Xuất Excel</button>` : ''}</div>
        ${LK.dt ? `<p>${lkTomTat(rows)} <span class="muted">· ${rows.length} dòng · số dư theo đối tác ${f2(tk(rows))} BDMT (${LK.dt.tu ? esc(LK.dt.tu.tat) : 'đối tác'} ${tk(rows) >= 0 ? 'đang mượn' : 'cho mượn'}) · chỉ so sánh, không ghi vào sổ</span></p>
        <div class="tw"><table class="g"><thead><tr><th>Ngày</th><th>Đối tác</th><th class="num">MT</th><th class="num">BDMT</th><th>Sổ mình</th><th class="num">MT</th><th class="num">BDMT</th><th class="num">Lệch BDMT</th><th>Trạng thái</th></tr></thead><tbody>
        ${rows.map(r => { const q = r.dt || r.p; return `<tr class="${r.p ? 'click' : ''}" data-id="${r.p ? esc(r.p.id) : ''}"><td>${dVN(q.ngay)}</td><td>${r.dt ? esc(r.dt.so) : '—'}</td><td class="num">${r.dt ? f2(r.dt.mt) : ''}</td><td class="num">${r.dt ? f2(r.dt.bdmt) : ''}</td>
          <td>${r.p ? esc(r.p.soCT || r.p.id) : '—'}</td><td class="num">${r.p ? f2(r.p.mt) : ''}</td><td class="num">${r.bdM == null ? '' : f2(r.bdM)}</td><td class="num">${r.dt && r.bdM != null ? f2(r.bdM - r.dt.bdmt) : ''}</td>
          <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : 'THAP'}">${LK_ST[r.status]}</span>${r.ghiChu.length ? `<br><span class="muted">${esc(r.ghiChu.join(' '))}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">File không có phiếu.</td></tr>'}</tbody></table></div>`
        : '<div class="msg">Chọn file <b>Phiếu_muon_…json</b> do đối tác xuất (Sổ mượn → Xuất phiếu mượn). Phần mềm so từng phiếu theo mã/ngày/MT/BDMT với sổ của mình và liệt kê phiếu lệch hoặc thiếu ở một trong hai bên. Không sửa gì vào sổ; muốn nhận phiếu thì dùng Sổ mượn → Nhập phiếu mượn.</div>'}`;
    }
    return `<div class="panel"><div class="bar-f">${tab('cap', 'Cặp xuất – nhập liên kho')}${tab('dt', 'So với dữ liệu đối tác')}<span style="flex:1"></span><button class="btn sm" id="lk_thu">Chạy thử xuất – nhập…</button></div>${body}</div>`;
  },
  bind() {
    document.querySelectorAll('[data-lktab]').forEach(b => b.onclick = () => { LK.tab = b.dataset.lktab; render(); });
    const on = (id, k) => { const el = $(id); if (el) el.onchange = e => { LK[k] = e.target.value; render(); }; };
    on('#lk_kho', 'kho'); on('#lk_dot', 'dot'); on('#lk_tu', 'tu'); on('#lk_den', 'den'); on('#lk_st', 'st'); on('#lk_ht', 'dtHt');
    const t = $('#lk_thu'); if (t) t.onclick = lkThuModal; const f = $('#lk_file'); if (f) f.onclick = lkChonFileDt;
    const fx = $('#lk_fix'); if (fx) fx.onclick = () => { snapshotUndo(); const n = syncChenhLech(); if (n) { log('TU_DONG', null, `Đối chiếu liên kho: tính lại phiếu CL (${n} thay đổi)`); save(); } render(); toast(n ? `Đã tính lại phiếu chênh lệch: ${n} thay đổi.` : 'Phiếu chênh lệch đã đúng, không có thay đổi.'); };
    document.querySelectorAll('[data-lkx]').forEach(b => b.onclick = () => exportExcel('lk_' + b.dataset.lkx));
    bindRowOpen();
  },
};

// ---------- Đối chiếu phiên bản ----------
const DC = { a: '', b: 'CUR', res: null };
const TYPE = { XOA: 'Bị xoá', THEM: 'Thêm mới', SUA_SO: 'Sửa số', SUA: 'Sửa thông tin', TACH: 'Tách dòng', TACH_SUA: 'Tách dòng + sửa', GOP: 'Gộp dòng', GOP_SUA: 'Gộp dòng + sửa' };
function versionData(k) { if (k === 'CUR') return { ten: 'Dữ liệu hiện tại', phieu: S.phieu, tieuHao: S.tieuHao }; return S.snapshots.find(s => s.id === k); }
VIEWS['doi-chieu'] = {
  html() {
    const opts = [['CUR', 'Dữ liệu hiện tại'], ...S.snapshots.map(s => [s.id, `${s.ten} (${s.createdAt})`])];
    if (!DC.a && S.snapshots.length) DC.a = S.snapshots[0].id;
    const o = cur => opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const r = DC.res;
    let out = '';
    if (r) {
      const A = versionData(DC.a), B = versionData(DC.b);
      const line = (t, a, b) => `<tr><td>${t}</td><td class="num">${f2(a)}</td><td class="num">${f2(b)}</td><td class="num ${sgn(b - a)}">${f2(b - a)}</td></tr>`;
      const lr = p => `${LOAI[p.loai]} ${p.ngay} · ${esc(p.kho)} · ${esc(p.hinhThuc)} · đợt ${esc(p.dot)} · ${f2(p.loai === 'SX' ? p.klGo : p.mt)}${p.loai !== 'SX' ? ` MT / ${f2(E.effBdmt(p))} BDMT` : ' tấn gỗ'}${p.src ? ` <span class="muted">(dòng ${p.src.row})</span>` : ''}`;
      out = `<div class="panel"><header><h2>Tổng hợp</h2><span class="hint">${r.same} phiếu giống hệt · ${r.changes.length} thay đổi</span><button class="btn sm" id="dcX">Xuất Excel</button></header>
      <div class="grid2"><table class="g"><thead><tr><th></th><th class="num">${esc(A.ten)}</th><th class="num">${esc(B.ten)}</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      ${line('Tổng nhập MT', r.tA.tnMT, r.tB.tnMT)}${line('Tổng nhập BDMT', r.tA.tnBD, r.tB.tnBD)}${line('Tổng xuất MT', r.tA.xMT, r.tB.xMT)}${line('Tổng xuất BDMT', r.tA.xBD, r.tB.xBD)}${line('Tồn MT', r.tA.clMT, r.tB.clMT)}${line('Tồn BDMT', r.tA.clBD, r.tB.clBD)}</tbody></table>
      <div class="pad"><div class="msg ${r.khop ? 'ok' : 'warn'}">${r.khop ? 'Tổng ảnh hưởng của các thay đổi khớp đúng với chênh lệch tổng — không có thay đổi nào bị bỏ sót.' : 'Tổng ảnh hưởng chưa khớp chênh lệch tổng. Kiểm tra thay đổi tỷ lệ tiêu hao bên dưới.'}</div>
      <div class="kv"><span>Ảnh hưởng nhập</span><b class="num">${f2(r.imp.nMT)} MT / ${f2(r.imp.nBD)} BDMT</b><span>Ảnh hưởng xuất</span><b class="num">${f2(r.imp.xMT)} MT / ${f2(r.imp.xBD)} BDMT</b></div>
      ${r.thChanges.length ? `<div class="msg warn">Tỷ lệ tiêu hao thay đổi: ${r.thChanges.map(c => `${c.key.replace('|', ' / ')}: ${c.a == null ? 'không có' : (c.a * 100).toFixed(2) + '%'} → ${c.b == null ? 'không có' : (c.b * 100).toFixed(2) + '%'}`).join('; ')}</div>` : ''}</div></div></div>
      <div class="panel"><header><h2>Chi tiết thay đổi</h2></header><div class="tw"><table class="g compact"><thead><tr><th>Loại thay đổi</th><th>Bản trước</th><th>Bản sau</th><th>Diễn giải</th><th class="num">Ả/h nhập MT</th><th class="num">Ả/h nhập BDMT</th><th class="num">Ả/h xuất MT</th><th class="num">Ả/h xuất BDMT</th></tr></thead><tbody>
      ${r.changes.map(c => `<tr><td><span class="lv ${c.type === 'XOA' ? 'CAO' : c.type === 'THEM' || c.type.startsWith('SUA_SO') ? 'TRUNG_BINH' : 'THAP'}">${TYPE[c.type]}</span></td>
        <td class="wrap">${c.a.map(lr).join('<br>') || '—'}</td><td class="wrap">${c.b.map(lr).join('<br>') || '—'}</td><td class="wrap">${esc(c.note)}</td>
        <td class="num ${sgn(c.imp.nMT)}">${f2(c.imp.nMT)}</td><td class="num ${sgn(c.imp.nBD)}">${f2(c.imp.nBD)}</td><td class="num ${sgn(c.imp.xMT)}">${f2(c.imp.xMT)}</td><td class="num ${sgn(c.imp.xBD)}">${f2(c.imp.xBD)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Hai bản giống hệt nhau.</td></tr>'}
      </tbody></table></div></div>`;
    }
    return `<div class="panel"><header><h2>Chọn hai bản để so sánh</h2><span class="hint">Chốt số liệu tại các thời điểm cần so (VD cuối tuần, trước khi sửa lớn), rồi so hai bản bất kỳ.</span></header>
    <div class="bar-f"><label>Bản trước ${`<select id="dA">${o(DC.a)}</select>`}</label><label>Bản sau <select id="dB">${o(DC.b)}</select></label>
    <button class="btn pri" id="dRun" ${opts.length < 2 ? 'disabled' : ''}>So sánh</button><span style="flex:1"></span><button class="btn" id="dSnap" ${S.phieu.length ? '' : 'disabled'}>Chốt dữ liệu hiện tại</button></div>
    ${S.snapshots.length ? `<table class="g"><thead><tr><th>Bản chốt</th><th>Thời điểm</th><th>Nguồn</th><th class="num">Số phiếu</th><th class="num">Tồn BDMT</th><th></th></tr></thead><tbody>${S.snapshots.map(s => `<tr><td>${esc(s.ten)}</td><td>${esc(s.createdAt)}</td><td class="muted">${esc(s.source || '')}</td><td class="num">${s.phieu.filter(p => !p.deleted).length}</td><td class="num">${f2(E.sumRows(E.thNxt(E.resolve(s.phieu, s.tieuHao, cfg()).list, s.tieuHao)).clBD)}</td><td><button class="btn sm" data-use="${s.id}">Dùng làm dữ liệu chính</button> <button class="btn sm danger" data-rms="${s.id}">Xoá</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Chưa có bản chốt nào. Bấm "Chốt dữ liệu hiện tại" để tạo.</div>'}
    </div>${out}`;
  },
  bind() {
    $('#dA').onchange = e => { DC.a = e.target.value; DC.res = null; render(); };
    $('#dB').onchange = e => { DC.b = e.target.value; DC.res = null; render(); };
    $('#dRun').onclick = () => {
      if (DC.a === DC.b) return toast('Hãy chọn hai bản khác nhau.');
      const A = versionData(DC.a), B = versionData(DC.b); if (!A || !B) return;
      DC.res = E.diff(A, B, cfg()); log('DOI_CHIEU', null, `${A.ten} ↔ ${B.ten}: ${DC.res.changes.length} thay đổi`); save(); render();
    };
    $('#dSnap').onclick = () => {
      modal('Chốt dữ liệu hiện tại', `<div class="form"><label for="sn">Tên bản chốt</label><input id="sn" value="Chốt ${todayISO()}"></div>`, [{ label: 'Huỷ' }, { label: 'Chốt', cls: 'pri', fn: d => { addSnapshot(d.querySelector('#sn').value.trim() || 'Bản chốt', 'Chốt thủ công'); save(); render(); toast('Đã chốt dữ liệu.'); } }]);
    };
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
      const s = S.snapshots.find(x => x.id === b.dataset.use);
      const r = await confirmReason('Dùng bản chốt làm dữ liệu chính', `Dữ liệu hiện tại sẽ được chốt lại trước khi thay bằng "${esc(s.ten)}". Lý do:`); if (!r) return;
      snapshotUndo(); addSnapshot('Trước khi thay bằng ' + s.ten, 'Tự động');
      S.phieu = JSON.parse(JSON.stringify(s.phieu)); S.tieuHao = JSON.parse(JSON.stringify(s.tieuHao)); S.source = s.source;
      log('THAY_DU_LIEU', null, `Dùng "${s.ten}" làm dữ liệu chính — ${r}`); save(); render();
    });
    document.querySelectorAll('[data-rms]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xoá bản chốt', 'Lý do xoá:'); if (!r) return;
      const i = S.snapshots.findIndex(x => x.id === b.dataset.rms); const s = S.snapshots.splice(i, 1)[0];
      if (DC.a === s.id) DC.a = ''; if (DC.b === s.id) DC.b = 'CUR'; DC.res = null;
      log('XOA_BAN_CHOT', null, `${s.ten} — ${r}`); save(); render();
    });
    const x = $('#dcX'); if (x) x.onclick = () => exportExcel('diff');
  },
};
function addSnapshot(ten, source, data) {
  const d = data || { phieu: S.phieu, tieuHao: S.tieuHao };
  S.snapshots.unshift({ id: uid('SN'), ten, createdAt: nowStr(), source, phieu: JSON.parse(JSON.stringify(d.phieu)), tieuHao: JSON.parse(JSON.stringify(d.tieuHao)) });
  if (S.snapshots.length > 40) S.snapshots.length = 40;
}
