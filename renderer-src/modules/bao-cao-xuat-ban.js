// Mô-đun giao diện: bao-cao-xuat-ban. Build ghép vào app.js tại dấu «MODULE:bao-cao-xuat-ban» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Báo cáo xuất bán ----------
const XB = { from: '', to: '', kho: '', lo: '', kh: '', tau: '', tt: '', nhom: '1' };
// Cơ cấu hàng tồn trong kho lúc xuất, gộp theo nguồn (đối tác / kho nguồn / hình thức): chỉ để truy nguồn, không dùng để tính độ khô
const xbNguonKey = l => l.doiTac || (l.nguonKho ? 'kho ' + l.nguonKho : l.hinhThuc || '?');
function xbNguon(o) {
  const g = new Map(); o.ton.forEach(l => g.set(xbNguonKey(l), (g.get(xbNguonKey(l)) || 0) + l.mt));
  const a = [...g.entries()].sort((x, y) => y[1] - x[1]), top = a.slice(0, 3).map(([k, m]) => `${k} ${f2(m)}`).join('; ');
  return (a.length ? top + (a.length > 3 ? `; +${a.length - 3} nguồn khác` : '') : '') + (o.thieu > 0.005 ? `${a.length ? '; ' : ''}vượt tồn ${f2(o.thieu)}` : '');
}
let xbCache = { k: null, rows: [] };
function xbRows() {
  const k = [S.phieu, dataVer, S.phieu.length, JSON.stringify(S.cfg || {})];
  if (xbCache.k && k.every((x, i) => x === xbCache.k[i])) return xbCache.rows;
  const R = E.resolve(S.phieu, S.tieuHao, Object.assign({}, cfg(), { snapHinhThuc: S.danhMuc.hinhThuc.filter(h => h.nhom === 'XUAT_BAN').map(h => h.ma) }));
  xbCache = { k, rows: E.xuatBan(R, nhomHT, cfg()) }; return xbCache.rows;
}
function xbLoc(all) {
  return all.filter(o => (!XB.from || o.ngay >= XB.from) && (!XB.to || o.ngay <= XB.to) && (!XB.kho || o.kho === XB.kho) && (!XB.lo || o.dot === XB.lo) && (!XB.kh || o.doiTac === XB.kh) && (!XB.tau || o.tau === XB.tau)
    && (!XB.tt || (XB.tt === 'CHUA_CT' && o.dkCT == null) || (XB.tt === 'CHUA_FILE' && !o.file) || (XB.tt === 'CANH' && o.canh.length) || (XB.tt === 'CHENH' && o.chenh != null && Math.abs(o.chenh) >= 0.005)));
}
function xbTong(a) {
  const t = { n: a.length, mt: 0, bdGhi: 0, bdCT: 0, mtCT: 0, bdKho: 0, chenh: 0, chuaCT: 0, chuaFile: 0, canh: 0 };
  a.forEach(o => { t.mt += o.mt; t.bdGhi += o.bdGhi || 0; t.bdKho += o.bdKho || 0; t.chenh += o.chenh || 0; if (o.dkCT != null) { t.bdCT += o.bdCT; t.mtCT += o.mt; } else t.chuaCT++; if (!o.file) t.chuaFile++; if (o.canh.length) t.canh++; });
  t.dk = t.mt > 0 ? t.bdGhi / t.mt : null; t.dkCT = t.mtCT > 0 ? t.bdCT / t.mtCT : null; return t;
}
async function xbMoChungThu(o) {
  if (!o.file) return toast('Phiếu này chưa đính kèm file chứng thư (mở phiếu → "Đính kèm PDF…").');
  if (!NATIVE) return toast('Mở file chứng thư chỉ dùng được trong bản cài đặt trên máy tính.');
  const err = await window.native.ctOpen(o.file); if (typeof err === 'string' && err) toast(err);
}
function xbChiTiet(o) {
  const L = o.ton, tl = L.reduce((a, l) => a + l.mt, 0), tb = L.reduce((a, l) => a + (l.bd || 0), 0);
  const c = o.ct || {}, dong = (k, v) => `<tr><td class="muted" style="width:210px">${k}</td><td>${v}</td></tr>`;
  const so = (v, d = 2) => (v == null ? '<span class="muted">—</span>' : E.fmt(v, d));
  const body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start">
    <div><h4 style="margin:0 0 6px">Đơn hàng</h4><table class="info">${dong('Phiếu xuất bán', `<b>${esc(o.soCT || '(chưa có số)')}</b> · ${dVN(o.ngay)}`)}${dong('Tàu / lô hàng', esc(o.tau || '—'))}${dong('Khách / đối tác', esc(o.doiTac || '—'))}${dong('Kho xuất · Lô', `${esc(o.kho)} – ${esc(khoTen(o.kho))} · ${esc(o.dot)}`)}${dong('Tham chiếu', esc(o.thamChieu || '—'))}${dong('Ghi chú', esc(o.ghiChu || '—'))}</table></div>
    <div><h4 style="margin:0 0 6px">Chứng thư</h4><table class="info">${dong('File đính kèm', o.file ? `<b>${esc(o.fileTen || o.file.split('/').pop())}</b>` : '<span class="neg">Chưa đính kèm</span>')}${dong('Số chứng thư / B/L', esc([c.soCT, c.blSo].filter(Boolean).join(' · ') || '—'))}${dong('Ngày chứng thư', esc(c.ngayCT || '—'))}${dong('MT ướt (chứng thư)', so(c.mtUot))}${dong('KL khô (chứng thư)', so(c.klKho))}${dong('Độ ẩm chứng thư', c.doAm != null ? f2(c.doAm) + ' %' : '<span class="muted">—</span>')}${dong('Độ khô áp dụng', o.dkCT != null ? `<b>${f4(o.dkCT)}</b>` : '<span class="neg">chưa có</span>')}</table>
    ${c.mtUot == null && o.file ? '<div class="muted" style="font-size:12px;margin-top:4px">Phiếu này chưa lưu số liệu đọc từ chứng thư (MT ướt, KL khô, độ ẩm). Mở phiếu → "Đọc số liệu từ file PDF…" → "Điền vào phiếu" để lưu cùng phiếu.</div>' : ''}</div></div>
    <h4 style="margin:14px 0 6px">So sánh số liệu</h4>
    <table class="g compact"><thead><tr><th></th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">Độ ẩm %</th><th class="num">BDMT</th></tr></thead><tbody>
      <tr><td>Theo chứng thư (giao dịch)</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkCT, 4)}</td><td class="num">${so(o.doAmCT)}</td><td class="num"><b>${so(o.bdCT)}</b></td></tr>
      <tr><td>Ghi sổ kho (phiếu xuất)</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkGhi, 4)}</td><td class="num">${so(o.dkGhi != null ? (1 - o.dkGhi) * 100 : null)}</td><td class="num"><b>${so(o.bdGhi)}</b></td></tr>
      <tr><td>Theo độ khô trung bình kho lúc xuất</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkTB, 4)}</td><td class="num">${so(o.dkTB != null ? (1 - o.dkTB) * 100 : null)}</td><td class="num"><b>${so(o.bdKho)}</b></td></tr></tbody>
      <tfoot><tr><td>Chênh lệch BDMT kho (ghi sổ − trung bình kho)</td><td></td><td></td><td></td><td class="num ${o.chenh != null && o.chenh < -0.005 ? 'neg' : ''}"><b>${o.chenh == null ? '—' : (o.chenh > 0 ? '+' : '') + f2(o.chenh)}</b></td></tr></tfoot></table>
    <div class="muted" style="font-size:12px;margin:4px 0 0">Độ khô kho = độ khô trung bình của toàn bộ hàng tồn trong kho ngay trước lúc xuất (không tính theo lô). Dương = giao cho khách nhiều BDMT hơn mức kho ghi theo độ khô trung bình. Chênh lệch được tất toán một lần khi chốt kho / đóng lô (không có phiếu chênh lệch riêng cho từng phiếu xuất bán).${c.mtUot != null ? ` Chênh MT phiếu cân − MT ướt chứng thư: <b>${(o.mt - c.mtUot > 0 ? '+' : '') + f2(o.mt - c.mtUot)}</b>.` : ''}</div>
    <h4 style="margin:14px 0 6px">Hàng đi từ đâu – cơ cấu hàng tồn trong kho lúc xuất (theo phiếu nhập còn tồn)</h4>
    ${L.length || o.thieu > 0 ? `<table class="g compact"><thead><tr><th>Phiếu nhập</th><th>Ngày nhập</th><th>Hình thức</th><th>Kho nhập</th><th>Từ kho</th><th>Đối tác</th><th class="num">MT còn trong kho</th><th class="num">Độ khô phiếu nhập</th><th class="num">BDMT</th></tr></thead><tbody>
      ${L.map(l => `<tr><td><b>${esc(l.soCT || l.id)}</b>${l.tam ? ' <span class="lv TRUNG_BINH">tạm</span>' : ''}</td><td>${l.ngay ? dVN(l.ngay) : ''}</td><td>${esc(l.hinhThuc || '')}</td><td>${esc(l.kho || o.kho)}</td><td>${esc(l.nguonKho || '')}</td><td>${esc(l.doiTac || '')}</td><td class="num">${f2(l.mt)}</td><td class="num">${so(l.dk, 4)}</td><td class="num">${so(l.bd)}</td></tr>`).join('')}
      ${o.thieu > 0.005 ? `<tr><td colspan="6"><span class="neg">Xuất vượt tồn kho (chưa có hàng nhập bù)</span></td><td class="num neg">${f2(o.thieu)}</td><td colspan="2"></td></tr>` : ''}</tbody>
      <tfoot><tr><td colspan="6">${L.length} phiếu nhập còn tồn</td><td class="num">${f2(tl)}</td><td class="num">${tl > 0 ? f4(tb / tl) : ''}</td><td class="num">${f2(tb)}</td></tr></tfoot></table>` : '<div class="msg warn">Kho không còn hàng tồn lúc xuất.</div>'}
    ${o.cl.length ? `<h4 style="margin:14px 0 6px">Phiếu chênh lệch liên quan</h4>${o.cl.map(q => `<div>${esc(q.soCT || q.id)} <span class="${q.loai === 'TT' ? 'pos' : 'neg'}">${q.loai === 'TT' ? '+' : '−'}${f2(q.bd)}</span> BDMT</div>`).join('')}` : ''}
    ${o.canh.length ? `<h4 style="margin:14px 0 6px">Cảnh báo</h4>${o.canh.map(w => `<div class="msg warn" style="margin:4px 0">${esc(w.t)}</div>`).join('')}` : '<div class="msg ok" style="margin-top:12px">Không có cảnh báo.</div>'}`;
  const btns = [];
  if (o.file) btns.push({ label: '📎 Mở file chứng thư', cls: 'pri', fn: () => { xbMoChungThu(o); return false; } });
  btns.push({ label: 'Mở phiếu', fn: () => { setTimeout(() => editPhieu(o.id), 0); } }, { label: 'Đóng' });
  const d = modal(`Đơn hàng xuất bán ${o.soCT || ''} — ${dVN(o.ngay)}${o.tau ? ' · ' + o.tau : ''}`, body, btns); d.style.width = 'min(1040px,96vw)';
}
VIEWS['xuat-ban'] = {
  html() {
    const all = xbRows(), a = xbLoc(all), t = xbTong(a), tauL = [...new Set(all.map(o => o.tau).filter(Boolean))].sort(), khL = [...new Set(all.map(o => o.doiTac).filter(Boolean))].sort();
    const opt = (id, arr, cur, tat) => `<select id="${id}"><option value="">${tat}</option>${arr.map(k => `<option ${k === cur ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
    const hang = (o, kid) => `<tr class="click${kid ? ' kid' : ''}" data-id="${esc(o.id)}"><td${kid ? ' class="kid-l"' : ''}>${dVN(o.ngay)}</td><td><b>${esc(o.soCT || '')}</b></td><td>${esc(o.tau || '')}</td><td>${esc(o.doiTac || '')}</td><td>${esc(o.kho)} · ${esc(o.dot)}</td><td style="max-width:260px;font-size:12.5px">${esc(xbNguon(o))}</td>
      <td class="num">${f2(o.mt)}</td><td class="num">${f4(o.dkGhi)}</td><td class="num">${o.dkCT == null ? '' : '<b>' + f4(o.dkCT) + '</b>'}</td><td class="num">${o.doAmCT == null ? '' : f2(o.doAmCT)}</td><td class="num">${o.bdCT == null ? '' : f2(o.bdCT)}</td><td class="num">${o.bdKho == null ? '' : f2(o.bdKho)}</td>
      <td class="num ${o.chenh != null && o.chenh < -0.005 ? 'neg' : ''}">${o.chenh == null ? '' : (o.chenh > 0.005 ? '+' : '') + f2(o.chenh)}</td><td>${o.file ? 'Có file' : o.dkCT != null ? 'Chưa có file' : 'Chưa có'}</td><td>${o.canh.length ? `<span class="lv ${o.canh.some(w => ['LECH_MT', 'DK_NGOAI', 'XUAT_VUOT', 'KHONG_DK_KHO'].includes(w.m)) ? 'CAO' : 'TRUNG_BINH'}" title="${esc(o.canh.map(w => w.t).join(' | '))}">${o.canh.length}</span>` : ''}</td></tr>`;
    const sub = (ten, x) => `<tr class="sub"><td colspan="6">${esc(ten)} – ${x.n} phiếu</td><td class="num">${f2(x.mt)}</td><td class="num">${f4(x.dk)}</td><td class="num">${f4(x.dkCT)}</td><td class="num">${x.dkCT != null ? f2((1 - x.dkCT) * 100) : ''}</td><td class="num">${f2(x.bdCT)}</td><td class="num">${f2(x.bdKho)}</td><td class="num">${(x.chenh > 0.005 ? '+' : '') + f2(x.chenh)}</td><td colspan="2"></td></tr>`;
    let tb = '';
    if (XB.nhom === '1') { const g = new Map(); a.forEach(o => { const k = o.tau || '(chưa gắn tàu)'; if (!g.has(k)) g.set(k, []); g.get(k).push(o); }); [...g.entries()].sort((x, y) => x[0].localeCompare(y[0])).forEach(([k, arr]) => { tb += arr.map(o => hang(o, true)).join('') + sub('Tàu ' + k, xbTong(arr)); }); }
    else tb = a.map(o => hang(o)).join('');
    return `${sfTopBar('xuat-ban')}<div class="panel"><div class="bar-f"><label>Từ <input type="date" id="xb_from" value="${XB.from}"></label><label>đến <input type="date" id="xb_to" value="${XB.to}"></label>
      ${opt('xb_kho', lists().kho, XB.kho, 'Mọi kho')}${opt('xb_lo', loChoices(), XB.lo, 'Mọi lô')}${opt('xb_tau', tauL, XB.tau, 'Mọi tàu')}${opt('xb_kh', khL, XB.kh, 'Mọi khách')}
      <select id="xb_tt"><option value="">Mọi trạng thái</option><option value="CHUA_CT" ${XB.tt === 'CHUA_CT' ? 'selected' : ''}>Chưa có độ khô chứng thư</option><option value="CHUA_FILE" ${XB.tt === 'CHUA_FILE' ? 'selected' : ''}>Chưa đính kèm file chứng thư</option><option value="CANH" ${XB.tt === 'CANH' ? 'selected' : ''}>Có cảnh báo</option><option value="CHENH" ${XB.tt === 'CHENH' ? 'selected' : ''}>Có chênh lệch BDMT</option></select>
      <label><input type="checkbox" id="xb_nhom" ${XB.nhom === '1' ? 'checked' : ''}> Nhóm theo tàu</label><button class="btn" id="xb_x" title="Xuất Excel theo lô, đơn vị kg (mẫu báo cáo)">Xuất Excel (kg, theo lô)</button></div></div>
    <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 0">
      <div><small>Số phiếu xuất bán</small><strong>${t.n}</strong><em>${t.chuaCT ? t.chuaCT + ' chưa có độ khô chứng thư' : 'đều có độ khô chứng thư'}</em></div>
      <div><small>MT xuất bán</small><strong>${f2(t.mt)}</strong><em>MT ướt theo phiếu cân</em></div>
      <div><small>BDMT ghi sổ</small><strong>${f2(t.bdGhi)}</strong><em>độ khô BQ ${f4(t.dk)}${t.dk != null ? ' · độ ẩm ' + f2((1 - t.dk) * 100) + ' %' : ''}</em></div>
      <div><small>Chênh BDMT kho (ghi sổ − lô)</small><strong class="${t.chenh < -0.005 ? 'neg' : ''}">${(t.chenh > 0.005 ? '+' : '') + f2(t.chenh)}</strong><em>tất toán khi chốt kho / đóng lô</em></div>
      <div><small>Thiếu file chứng thư</small><strong class="${t.chuaFile ? 'neg' : ''}">${t.chuaFile}</strong><em>${t.canh} phiếu có cảnh báo</em></div></div>
    <div class="panel"><div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Số phiếu</th><th>Tàu</th><th>Khách / đối tác</th><th>Kho xuất · lô</th><th>Hàng đi từ (nguồn, MT)</th><th class="num">MT</th><th class="num">Độ khô ghi sổ</th><th class="num">Độ khô chứng thư</th><th class="num">Độ ẩm %</th><th class="num">BDMT chứng thư</th><th class="num">BDMT theo độ khô TB kho</th><th class="num">Chênh BDMT</th><th>Chứng thư</th><th>Cảnh báo</th></tr></thead>
      <tbody>${tb || '<tr><td class="empty" colspan="15">Chưa có phiếu xuất bán theo bộ lọc này.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="6">Cộng (${t.n} phiếu)</td><td class="num">${f2(t.mt)}</td><td class="num">${f4(t.dk)}</td><td class="num">${f4(t.dkCT)}</td><td class="num">${t.dkCT != null ? f2((1 - t.dkCT) * 100) : ''}</td><td class="num">${f2(t.bdCT)}</td><td class="num">${f2(t.bdKho)}</td><td class="num">${(t.chenh > 0.005 ? '+' : '') + f2(t.chenh)}</td><td colspan="2"></td></tr></tfoot></table></div>
      <div class="muted" style="font-size:12.5px;padding:8px 14px">Bấm vào một dòng để xem đầy đủ: cơ cấu hàng tồn lúc xuất, so sánh chứng thư – ghi sổ – độ khô trung bình kho, và mở file chứng thư. Độ ẩm = (1 − độ khô) × 100, tính trên khối lượng ướt. Độ khô / BDMT chứng thư chỉ có khi phiếu đã nhập độ khô thực tế từ chứng thư; không tự suy ra.</div></div>`;
  },
  bind() {
    sfBind('xuat-ban');
    const set = (id, k, ev = 'onchange') => { const el = $('#' + id); if (el) el[ev] = e => { XB[k] = e.target.value; render(); }; };
    set('xb_from', 'from'); set('xb_to', 'to'); set('xb_kho', 'kho'); set('xb_lo', 'lo'); set('xb_tau', 'tau'); set('xb_kh', 'kh'); set('xb_tt', 'tt');
    $('#xb_x').onclick = () => xuatBaoCaoLo('dh', { from: XB.from, to: XB.to, kho: XB.kho, dot: XB.lo });
    $('#xb_nhom').onchange = e => { XB.nhom = e.target.checked ? '1' : ''; render(); };
    const m = new Map(xbRows().map(o => [o.id, o]));
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { const o = m.get(tr.dataset.id); if (o) xbChiTiet(o); });
  },
};
