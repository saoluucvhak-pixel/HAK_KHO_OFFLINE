// Mô-đun: view-thong-ke-do-kho. Build ghép vào app.js tại dấu «MODULE:view-thong-ke-do-kho» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Thống kê độ khô nhập – xuất bán theo tháng / quý / năm ----------
const TKD = { ky: 'thang', nhom: 'SX', kho: '', from: '', to: '' };
const TKD_NHOM = { SX: 'Nhập sản xuất (độ khô gốc)', TC: 'Nhập trung chuyển / trao đổi', MUON: 'Nhập mượn', ALL: 'Tất cả phiếu nhập' };
function tkDoKho() {
  const thm = E.thMap(S.tieuHao), R = RP().filter(p => E.isActive(p) && !p.tuDong && (!TKD.kho || p.kho === TKD.kho) && (!TKD.from || p.ngay >= TKD.from) && (!TKD.to || p.ngay <= TKD.to));
  const nh = h => (S.danhMuc.hinhThuc.find(x => x.ma === h) || {}).nhom;
  const heThong = E.laHeThong;
  const laNhap = p => { if (p.loai === 'XK' || heThong(p)) return false; const g = p.loai === 'SX' ? 'SX' : ['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'].includes(nh(p.hinhThuc)) ? 'TC' : nh(p.hinhThuc) === 'MUON' ? 'MUON' : 'KHAC'; return TKD.nhom === 'ALL' || g === TKD.nhom; };
  const laXB = p => p.loai === 'XK' && nh(p.hinhThuc) === 'XUAT_BAN' && !heThong(p);
  const kyOf = d => (TKD.ky === 'nam' ? d.slice(0, 4) : TKD.ky === 'quy' ? `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}` : d.slice(0, 7));
  const kyTen = k => (TKD.ky === 'thang' ? `${k.slice(5)}/${k.slice(0, 4)}` : TKD.ky === 'quy' ? `Quý ${k.slice(6)}/${k.slice(0, 4)}` : `Năm ${k}`);
  const g = new Map(), G = k => { if (!g.has(k)) g.set(k, { k, n: [0, 0, 0, Infinity, -Infinity], x: [0, 0, 0, Infinity, -Infinity] }); return g.get(k); };
  const acc = (a, mt, bd) => { if (!(mt > 0) || !(bd > 0)) return; const dk = bd / mt; a[0] += mt; a[1] += bd; a[2]++; a[3] = Math.min(a[3], dk); a[4] = Math.max(a[4], dk); };
  R.forEach(p => { const c = E.calc(p, thm); if (laNhap(p)) acc(G(kyOf(p.ngay)).n, c.nMT + c.sMT, c.nBD + c.sBD); else if (laXB(p)) acc(G(kyOf(p.ngay)).x, c.xMT, c.xBD); });
  const rows = [...g.values()].sort((a, b) => a.k.localeCompare(b.k)); let prevN = null;
  const NG = 0.005, sgnTxt = v => (v >= 0 ? '+' : '') + E.fmt(v, 4);
  rows.forEach(r => {
    r.dkN = r.n[0] > 0 ? r.n[1] / r.n[0] : null; r.dkX = r.x[0] > 0 ? r.x[1] / r.x[0] : null; r.chenh = r.dkN != null && r.dkX != null ? r.dkX - r.dkN : null;
    r.dkNTruoc = prevN; r.chenhTruoc = prevN != null && r.dkX != null ? r.dkX - prevN : null; r.xuHuong = prevN != null && r.dkN != null ? r.dkN - prevN : null; if (r.dkN != null) prevN = r.dkN; r.ten = kyTen(r.k);
    r.chenhBD = r.chenh != null ? r.chenh * r.x[0] : null;
    const dg = [];
    if (r.chenh == null) dg.push(r.dkX == null ? 'Không có xuất bán trong kỳ.' : 'Không có phiếu nhập nhóm này trong kỳ.');
    else if (Math.abs(r.chenh) < NG) dg.push(`Xuất bán tương đương nhập (${sgnTxt(r.chenh)}).`);
    else if (r.chenh > 0) dg.push(`Xuất bán khô hơn nhập ${sgnTxt(r.chenh)} (≈ ${f2(r.chenhBD)} BDMT): hàng khô thêm khi tồn bãi / giám định cao hơn – có lợi về BDMT.`);
    else dg.push(`Xuất bán ẩm hơn nhập ${sgnTxt(r.chenh)} (≈ ${f2(r.chenhBD)} BDMT): hàng hút ẩm khi tồn bãi (mưa) hoặc độ khô nhập đang ghi cao – cần kiểm tra mẫu nhập, che phủ bãi.`);
    if (r.chenhTruoc != null && r.chenh != null && Math.sign(r.chenhTruoc) !== Math.sign(r.chenh) && Math.abs(r.chenhTruoc) >= NG) dg.push(`So với nhập kỳ trước ${sgnTxt(r.chenhTruoc)} – hàng xuất có thể là hàng nhập kỳ trước.`);
    if (r.xuHuong != null && Math.abs(r.xuHuong) >= NG) dg.push(`Độ khô nhập ${r.xuHuong > 0 ? 'tăng' : 'giảm'} ${sgnTxt(r.xuHuong)} so kỳ trước${r.xuHuong > 0 ? ' (mùa khô)' : ' (mùa mưa / gỗ tươi)'}.`);
    if (r.n[2] && r.n[4] - r.n[3] > 0.08) dg.push(`Độ khô nhập dao động lớn (${E.fmt(r.n[3], 4)} – ${E.fmt(r.n[4], 4)}) – kiểm tra phiếu bất thường.`);
    r.danhGia = dg.join(' ');
  });
  const tot = k => rows.reduce((a, r) => [a[0] + r[k][0], a[1] + r[k][1], a[2] + r[k][2]], [0, 0, 0]);
  return { rows, tN: tot('n'), tX: tot('x') };
}
function tkChart(rows) {
  const pts = rows.filter(r => r.dkN != null || r.dkX != null); if (pts.length < 2) return '';
  const vals = pts.flatMap(r => [r.dkN, r.dkX]).filter(v => v != null), lo = Math.min(...vals) - 0.01, hi = Math.max(...vals) + 0.01;
  const W = 900, H = 220, L = 46, B = 30, T = 14, xs = i => L + i * (W - L - 12) / (pts.length - 1), ys = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const line = (k, col) => { const seg = pts.map((r, i) => (r[k] == null ? null : `${xs(i).toFixed(1)},${ys(r[k]).toFixed(1)}`)).filter(Boolean); return `<polyline fill="none" stroke="${col}" stroke-width="2.2" points="${seg.join(' ')}"/>` + pts.map((r, i) => (r[k] == null ? '' : `<circle cx="${xs(i).toFixed(1)}" cy="${ys(r[k]).toFixed(1)}" r="3" fill="${col}"><title>${r.ten}: ${f4(r[k])}</title></circle>`)).join(''); };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => lo + t * (hi - lo));
  const step = Math.ceil(pts.length / 12);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Biểu đồ độ khô nhập và xuất bán">${ticks.map(v => `<line x1="${L}" x2="${W - 12}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--ink2)">${E.fmt(v, 3)}</text>`).join('')}
    ${pts.map((r, i) => (i % step ? '' : `<text x="${xs(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink2)">${esc(r.ten.replace('Quý ', 'Q').replace('Năm ', ''))}</text>`)).join('')}
    ${line('dkN', 'var(--pri)')}${line('dkX', 'var(--warn)')}</svg>
    <div class="muted" style="font-size:12.5px;display:flex;gap:16px;margin-top:4px"><span><b style="color:var(--pri)">━</b> Độ khô nhập (${esc(TKD_NHOM[TKD.nhom])})</span><span><b style="color:var(--warn)">━</b> Độ khô xuất bán (chứng thư)</span></div>`;
}
function tkModel(d) {
  const cty = company();
  return { cty, unit: '', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'THỐNG KÊ ĐỘ KHÔ NHẬP – XUẤT BÁN', landscape: true,
    sub: [`Theo ${TKD.ky === 'thang' ? 'tháng' : TKD.ky === 'quy' ? 'quý' : 'năm'} · ${TKD_NHOM[TKD.nhom]} · ${TKD.kho ? 'kho ' + TKD.kho : 'mọi kho'}${TKD.from || TKD.to ? ` · ${TKD.from ? dVN(TKD.from) : '…'} – ${TKD.to ? dVN(TKD.to) : '…'}` : ''}`],
    note: 'Độ khô bình quân gia quyền = Σ BDMT ÷ Σ MT. Chênh = độ khô xuất bán − độ khô nhập cùng kỳ; chênh BDMT = chênh × MT xuất bán; chênh với kỳ trước = độ khô xuất bán − độ khô nhập kỳ nhập gần trước đó. Đánh giá: |chênh| < 0,005 là tương đương; dương – hàng khô thêm khi tồn bãi; âm – hàng hút ẩm hoặc độ khô nhập ghi cao.',
    cols: [{ h: 'Kỳ', w: 11, a: 'c' }, { h: 'Độ khô nhập', w: 8, a: 'r', f: 'n4' }, { h: 'Độ khô XB', w: 8, a: 'r', f: 'n4' }, { h: 'Chênh cùng kỳ', w: 8, a: 'r', f: 'n4' }, { h: 'Chênh BDMT', w: 9, a: 'r', f: 'n2' }, { h: 'Chênh với nhập kỳ trước', w: 9, a: 'r', f: 'n4' }, { h: 'Đánh giá / diễn giải', w: 46, a: 'l' },
      { h: 'Nhập MT', w: 10, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Phiếu', w: 6, a: 'r' }, { h: 'Xuất bán MT', w: 10, a: 'r', f: 'n2' }, { h: 'Xuất bán BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Phiếu', w: 6, a: 'r' }],
    rows: d.rows.map(r => ({ cells: [r.ten, r.dkN, r.dkX, r.chenh, r.chenhBD, r.chenhTruoc, r.danhGia, r.n[0] || null, r.n[1] || null, r.n[2] || null, r.x[0] || null, r.x[1] || null, r.x[2] || null] }))
      .concat([{ kind: 'total', cells: ['Cộng', d.tN[0] ? d.tN[1] / d.tN[0] : null, d.tX[0] ? d.tX[1] / d.tX[0] : null, d.tN[0] && d.tX[0] ? d.tX[1] / d.tX[0] - d.tN[1] / d.tN[0] : null, d.tN[0] && d.tX[0] ? (d.tX[1] / d.tX[0] - d.tN[1] / d.tN[0]) * d.tX[0] : null, null, '', d.tN[0], d.tN[1], d.tN[2], d.tX[0], d.tX[1], d.tX[2]] }]) };
}
VIEWS['tk-do-kho'] = {
  html() {
    const d = tkDoKho(), dn = d.tN[0] ? d.tN[1] / d.tN[0] : null, dx = d.tX[0] ? d.tX[1] / d.tX[0] : null;
    const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const cl = v => (v == null ? '' : v > 0.0005 ? 'pos' : v < -0.0005 ? 'neg' : '');
    return `${sfTopBar('tk-do-kho')}<div class="panel"><div class="bar-f">${sel('tk_ky', [['thang', 'Theo tháng'], ['quy', 'Theo quý'], ['nam', 'Theo năm']], TKD.ky)}${sel('tk_nh', Object.entries(TKD_NHOM), TKD.nhom)}
      <select id="tk_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === TKD.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <label>Từ <input type="date" id="tk_f" value="${TKD.from}"></label><label>đến <input type="date" id="tk_t" value="${TKD.to}"></label>
      <span style="flex:1"></span><button class="btn sm" id="tk_in">In / PDF</button><button class="btn sm pri" id="tk_x">Xuất Excel</button></div>
      <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:12px 16px">
        <div><small>Độ khô nhập bình quân</small><strong>${f4(dn)}</strong><em>${f2(d.tN[0])} MT · ${d.tN[2]} phiếu</em></div>
        <div><small>Độ khô xuất bán bình quân</small><strong>${f4(dx)}</strong><em>${f2(d.tX[0])} MT · ${d.tX[2]} phiếu</em></div>
        <div><small>Chênh xuất bán − nhập</small><strong class="${cl(dn != null && dx != null ? dx - dn : null)}">${dn != null && dx != null ? (dx - dn >= 0 ? '+' : '') + E.fmt(dx - dn, 4) : '—'}</strong><em>${dn != null && dx != null ? `≈ ${f2((dx - dn) * d.tX[0])} BDMT trên lượng xuất bán` : ''}</em></div>
        <div><small>Số kỳ</small><strong>${d.rows.length}</strong><em>${TKD.ky === 'thang' ? 'tháng' : TKD.ky === 'quy' ? 'quý' : 'năm'}</em></div></div>
      <div class="pad">${tkChart(d.rows)}</div>
      <div class="tw"><table class="g compact"><thead><tr><th>Kỳ</th><th class="num">Độ khô nhập</th><th class="num">Độ khô XB</th><th class="num">Chênh cùng kỳ</th><th class="num">Chênh BDMT</th><th class="num">Chênh với nhập kỳ trước</th><th style="min-width:340px">Đánh giá / diễn giải</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Phiếu</th><th class="num">Thấp – cao</th><th class="num">Xuất bán MT</th><th class="num">Xuất bán BDMT</th><th class="num">Phiếu</th></tr></thead><tbody>
      ${d.rows.map(r => `<tr><td><b>${esc(r.ten)}</b></td><td class="num"><b>${f4(r.dkN)}</b></td><td class="num"><b>${f4(r.dkX)}</b></td><td class="num ${cl(r.chenh)}"><b>${r.chenh == null ? '' : (r.chenh >= 0 ? '+' : '') + E.fmt(r.chenh, 4)}</b></td><td class="num ${cl(r.chenh)}">${r.chenhBD == null ? '' : (r.chenhBD >= 0 ? '+' : '') + f2(r.chenhBD)}</td><td class="num ${cl(r.chenhTruoc)}">${r.chenhTruoc == null ? '' : (r.chenhTruoc >= 0 ? '+' : '') + E.fmt(r.chenhTruoc, 4)}</td><td class="wrap" style="white-space:normal;font-size:12.5px">${esc(r.danhGia)}</td><td class="num">${f2(r.n[0] || null)}</td><td class="num">${f2(r.n[1] || null)}</td><td class="num">${r.n[2] || ''}</td><td class="num muted">${r.n[2] ? f4(r.n[3]) + ' – ' + f4(r.n[4]) : ''}</td><td class="num">${f2(r.x[0] || null)}</td><td class="num">${f2(r.x[1] || null)}</td><td class="num">${r.x[2] || ''}</td></tr>`).join('') || '<tr><td colspan="14" class="empty">Không có số liệu.</td></tr>'}
      </tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">Độ khô bình quân gia quyền = Σ BDMT ÷ Σ MT (nhập sản xuất tính theo MT sau tiêu hao). <b>Chênh cùng kỳ</b> = độ khô xuất bán − độ khô nhập cùng kỳ; <b>chênh với nhập kỳ trước</b> so độ khô xuất bán với độ khô nhập của kỳ nhập gần trước – thấy hàng tồn bãi khô thêm (dương) hay ẩm lên (âm) theo thời điểm. Không tính phiếu cân đối, chênh lệch tự động, phiếu đảo.</div></div>`;
  },
  bind() {
    sfBind('tk-do-kho');
    const on = (id, k) => { const e = $(id); if (e) e.onchange = () => { TKD[k] = e.value; render(); }; };
    on('#tk_ky', 'ky'); on('#tk_nh', 'nhom'); on('#tk_kho', 'kho'); on('#tk_f', 'from'); on('#tk_t', 'to');
    $('#tk_x').onclick = () => reportExcel(tkModel(tkDoKho()));
    $('#tk_in').onclick = async () => { const html = reportHtml(tkModel(tkDoKho())); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: true, defaultName: 'Thong_ke_do_kho.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } };
  },
};
