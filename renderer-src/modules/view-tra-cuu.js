// Mô-đun: view-tra-cuu. Build ghép vào app.js tại dấu «MODULE:view-tra-cuu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Tra cứu theo kho – lô – hình thức (đào sâu) ----------
const TC = { order: 'kho,dot,hinhThuc', from: '', to: '', open: new Set() };
const TC_DIM = { kho: 'Kho', dot: 'Lô', hinhThuc: 'Hình thức' };
function tcData() {
  const thm = E.thMap(S.tieuHao), from = TC.from || '0000', to = TC.to || '9999';
  const mv = RP().filter(E.isActive).filter(p => p.ngay <= to).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
  return mv;
}
function tcAgg(arr) {
  const a = { n: 0, dMT: 0, dBD: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0 };
  for (const m of arr) { if (m.op) { a.dMT += m.nMT - m.xMT; a.dBD += m.nBD - m.xBD; } else { a.n++; a.nMT += m.nMT; a.nBD += m.nBD; a.xMT += m.xMT; a.xBD += m.xBD; } }
  a.cMT = a.dMT + a.nMT - a.xMT; a.cBD = a.dBD + a.nBD - a.xBD; a.dk = a.cMT > 0.005 && a.cBD > 0 && a.cBD / a.cMT < 1 ? a.cBD / a.cMT : null;
  return a;
}
function tcTree(mv) {
  const ord = TC.order.split(','), out = [];
  const walk = (arr, lv, path) => {
    const vals = [...new Set(arr.map(m => m.p[ord[lv]]))].sort((x, y) => String(x).localeCompare(String(y)));
    for (const v of vals) {
      const sub = arr.filter(m => m.p[ord[lv]] === v), key = path.concat(v).join('¦'), a = tcAgg(sub);
      if (!a.n && Math.abs(a.dBD) < 0.005 && Math.abs(a.dMT) < 0.005) continue;
      out.push({ lv, key, dim: ord[lv], v, a, sub });
      if (TC.open.has(key)) { if (lv < 2) walk(sub, lv + 1, path.concat(v)); else out.push({ leaf: true, lv: 3, key: key + '¦p', sub: sub.filter(m => !m.op).sort((x, y) => x.p.ngay.localeCompare(y.p.ngay)) }); }
    }
  };
  walk(mv, 0, []);
  return out;
}
VIEWS['tra-cuu'] = {
  html() {
    const mv = tcData(), tree = tcTree(mv), tot = tcAgg(mv), ord = TC.order.split(',');
    const nm = (dim, v) => dim === 'kho' ? `${esc(v)} <span class="muted">${esc(khoTen(v) !== v ? khoTen(v) : '')}</span>` : dim === 'hinhThuc' ? `${esc(v)} <span class="muted">${esc(htTen(v))}</span>` : `Lô ${esc(v)}${loDong(v) ? ' <span class="tag">đã đóng</span>' : ''}`;
    const nums = a => `<td class="num">${f2(a.dBD)}</td><td class="num">${f2(a.nMT)}</td><td class="num">${f2(a.nBD)}</td><td class="num">${f2(a.xMT)}</td><td class="num">${f2(a.xBD)}</td><td class="num ${sgn(a.cMT)}">${f2(a.cMT)}</td><td class="num ${sgn(a.cBD)}"><b>${f2(a.cBD)}</b></td><td class="num">${f4(a.dk)}</td><td class="num">${a.n}</td>`;
    const orders = ['kho,dot,hinhThuc', 'kho,hinhThuc,dot', 'dot,kho,hinhThuc', 'dot,hinhThuc,kho', 'hinhThuc,kho,dot', 'hinhThuc,dot,kho'];
    return `${sfTopBar('tra-cuu')}<div class="panel"><div class="bar-f">
      <label>Xem theo <select id="tc_ord">${orders.map(o => `<option value="${o}" ${TC.order === o ? 'selected' : ''}>${o.split(',').map(d => TC_DIM[d]).join(' → ')}</option>`).join('')}</select></label>
      <label>Từ <input type="date" id="tc_from" value="${TC.from}"></label><label>đến <input type="date" id="tc_to" value="${TC.to}"></label>
      <button class="btn sm" id="tc_all">Mở hết cấp 1–2</button><button class="btn sm" id="tc_none">Thu gọn</button>
      <span style="flex:1"></span><button class="btn sm" id="tc_xls">Xuất Excel</button></div>
    <div class="pad muted" style="font-size:12.5px">Bấm vào dòng để xem cấp tiếp theo; cấp cuối mở danh sách phiếu, bấm phiếu để mở chi tiết. Chỉ tính phiếu đã ghi sổ. Tồn đầu là số dư trước ngày "Từ".</div>
    <div class="tw"><table class="g"><thead><tr><th>${ord.map(d => TC_DIM[d]).join(' → ')}</th><th class="num">Tồn đầu BDMT</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Tồn cuối MT</th><th class="num">Tồn cuối BDMT</th><th class="num">Độ khô tồn</th><th class="num">Số phiếu</th></tr></thead><tbody>
    ${tree.map(r => r.leaf ? `<tr><td colspan="10" style="padding:0 0 0 ${16 + r.lv * 22}px;background:var(--bg)"><table class="g compact"><thead><tr><th>Ngày</th><th>Phiếu</th><th>Chứng từ</th><th class="num">MT</th><th class="num">Độ khô</th><th>Nguồn độ khô</th><th class="num">BDMT</th><th>Ghi chú</th></tr></thead><tbody>
        ${r.sub.map(m => { const p = m.p, x = p.loai === 'XK', mt = x ? -m.xMT : m.nMT, bd = x ? -m.xBD : m.nBD; return `<tr class="click" data-id="${esc(p.id)}"><td>${dVN(p.ngay)}</td><td>${p.loai === 'XK' ? 'Xuất' : p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} ${esc(p.kho)} · ${esc(p.hinhThuc)} · lô ${esc(p.dot)}</td><td>${esc(srcTxt(p))}</td><td class="num ${sgn(mt)}">${f2(mt)}</td><td class="num">${f4(Math.abs(mt) > 0 && Math.abs(bd) > 0 ? bd / mt : null)}</td><td>${esc(p.loai === 'SX' ? (p.dkNguon || 'Áp dụng') : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo kho xuất' : p.hinhThuc === 'XB' ? 'Giám định' : 'Thực tế / chứng từ')}</td><td class="num ${sgn(bd)}">${f2(bd)}</td><td class="wrap muted">${esc(p.ghiChu || '')}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Không có phiếu trong kỳ.</td></tr>'}</tbody></table></td></tr>`
      : `<tr class="click tcr" data-key="${esc(r.key)}" style="${r.lv === 0 ? 'font-weight:600' : ''}"><td style="padding-left:${10 + r.lv * 22}px">${TC.open.has(r.key) ? '▾' : '▸'} ${nm(r.dim, r.v)}</td>${nums(r.a)}</tr>`).join('') || '<tr><td colspan="10" class="empty">Không có số liệu.</td></tr>'}
    </tbody><tfoot><tr><td>Tổng cộng</td>${nums(tot)}</tr></tfoot></table></div></div>`;
  },
  bind() {
    sfBind('tra-cuu');
    $('#tc_ord').onchange = e => { TC.order = e.target.value; TC.open.clear(); render(); };
    $('#tc_from').onchange = e => { TC.from = e.target.value; render(); };
    $('#tc_to').onchange = e => { TC.to = e.target.value; render(); };
    $('#tc_none').onclick = () => { TC.open.clear(); render(); };
    $('#tc_all').onclick = () => { const mv = tcData(), ord = TC.order.split(','); mv.forEach(m => { TC.open.add(String(m.p[ord[0]])); TC.open.add([m.p[ord[0]], m.p[ord[1]]].join('¦')); }); render(); };
    document.querySelectorAll('tr.tcr').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; if (TC.open.has(k)) { [...TC.open].forEach(x => { if (x === k || x.startsWith(k + '¦')) TC.open.delete(x); }); } else TC.open.add(k); render(); });
    bindRowOpen();
    $('#tc_xls').onclick = () => {
      const mv = tcData(), ord = TC.order.split(','), rows = [];
      const walk = (arr, lv, path) => { [...new Set(arr.map(m => m.p[ord[lv]]))].sort((x, y) => String(x).localeCompare(String(y))).forEach(v => { const sub = arr.filter(m => m.p[ord[lv]] === v), a = tcAgg(sub); if (!a.n && Math.abs(a.dBD) < 0.005) return; rows.push({ kind: lv === 0 ? 'group' : lv === 1 ? 'sub' : '', cells: ['   '.repeat(lv) + `${TC_DIM[ord[lv]]} ${v}`, a.dBD, a.nMT, a.nBD, a.xMT, a.xBD, a.cMT, a.cBD, a.dk, a.n] }); if (lv < 2) walk(sub, lv + 1, path.concat(v)); }); };
      walk(mv, 0, []);
      const t = tcAgg(mv); rows.push({ kind: 'total', cells: ['Tổng cộng', t.dBD, t.nMT, t.nBD, t.xMT, t.xBD, t.cMT, t.cBD, t.dk, t.n] });
      const cty = company(), ky = TC.from && TC.to ? `Từ ngày ${dVN(TC.from)} đến ngày ${dVN(TC.to)}` : TC.from ? `Từ ngày ${dVN(TC.from)} đến nay` : TC.to ? `Đến ngày ${dVN(TC.to)}` : 'Toàn bộ số liệu';
      reportExcel({ cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'TỔNG HỢP NHẬP – XUẤT – TỒN THEO ' + ord.map(d => TC_DIM[d].toUpperCase()).join(' – '), sub: [ky], landscape: true,
        cols: [{ h: ord.map(d => TC_DIM[d]).join(' → '), w: 34, a: 'l' }, { h: 'Tồn đầu BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Nhập MT', w: 13, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất MT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Tồn cuối MT', w: 13, a: 'r', f: 'n2' }, { h: 'Tồn cuối BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Độ khô tồn', w: 10, a: 'r', f: 'n4' }, { h: 'Số phiếu', w: 9, a: 'r', f: 'n0' }], rows });
    };
  },
};
