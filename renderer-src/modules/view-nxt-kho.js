// Mô-đun: view-nxt-kho. Build ghép vào app.js tại dấu «MODULE:view-nxt-kho» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Nhập – xuất theo kho ----------
// Mặc định khoảng ngày là đầu tháng → cuối tháng hiện tại
const thangHienTai = () => { const d = new Date(), y = d.getFullYear(), m = d.getMonth(), p = n => String(n).padStart(2, '0'); return { from: `${y}-${p(m + 1)}-01`, to: `${y}-${p(m + 1)}-${p(new Date(y, m + 1, 0).getDate())}` }; };
const NK = Object.assign({ kho: '', dot: '', open: new Set(), openM: new Set() }, thangHienTai());
function nkData() {
  const thm = E.thMap(S.tieuHao), from = NK.from || '0000', to = NK.to || '9999';
  // Tồn đầu lô (TON_DAU, TT) là tồn đầu kỳ của lô đang lọc, tính như phiếu trước kỳ
  const dau = NK.dot ? RP().filter(p => E.isActive(p) && p.kho === NK.kho && p.nguon === 'TON_DAU' && p.loai === 'TT' && p.dot === NK.dot && p.ngay <= to).map(p => { const c = E.calc(p, thm); return { p, op: true, x: false, mt: c.nMT + c.sMT, bd: c.nBD + c.sBD }; }) : [];
  return dau.concat(RP().filter(p => E.isActive(p) && p.kho === NK.kho && p.ngay <= to && p.nguon !== 'TON_DAU' && (!NK.dot || p.dot === NK.dot)).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, x: p.loai === 'XK', mt: p.loai === 'XK' ? c.xMT : c.nMT + c.sMT, bd: p.loai === 'XK' ? c.xBD : c.nBD + c.sBD }; }));
}
VIEWS['nxt-kho'] = {
  html() {
    const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
    if (!NK.kho || !khos.includes(NK.kho)) NK.kho = khos[0] || '';
    const mv = nkData(), per = mv.filter(m => !m.op), op = mv.filter(m => m.op);
    const sum = (a, f) => a.reduce((s, m) => s + m[f], 0), sg = (a, f) => a.reduce((s, m) => s + (m.x ? -1 : 1) * m[f], 0);
    const dMT = sg(op, 'mt'), dBD = sg(op, 'bd'), nh = per.filter(m => !m.x), xu = per.filter(m => m.x);
    const nMT = sum(nh, 'mt'), nBD = sum(nh, 'bd'), xMT = sum(xu, 'mt'), xBD = sum(xu, 'bd'), cMT = dMT + nMT - xMT, cBD = dBD + nBD - xBD;
    const dk = (m, b) => (m > 0.005 && b > 0 && b / m < 1 ? b / m : null);
    const byHt = arr => { const g = new Map(); arr.forEach(m => { const r = g.get(m.p.hinhThuc) || { ht: m.p.hinhThuc, n: 0, mt: 0, bd: 0, ps: [] }; r.n++; r.mt += m.mt; r.bd += m.bd; r.ps.push(m); g.set(m.p.hinhThuc, r); }); return [...g.values()].sort((a, b) => b.bd - a.bd); };
    const tbl = (title, arr, tag) => `<div class="panel"><header><h2>${title}</h2><span class="hint">${arr.length} phiếu</span></header><table class="g compact nostick"><thead><tr><th>Hình thức</th><th class="num">Số phiếu</th><th class="num">MT</th><th class="num">Độ khô BQ</th><th class="num">BDMT</th></tr></thead><tbody>
      ${byHt(arr).map(r => { const k = tag + '|' + r.ht, on = NK.open.has(k); return `<tr class="click nkr" data-key="${esc(k)}"><td>${on ? '▾' : '▸'} <b>${esc(r.ht)}</b> <span class="muted">${esc(htTen(r.ht))}</span></td><td class="num">${r.n}</td><td class="num">${f2(r.mt)}</td><td class="num">${f4(dk(r.mt, r.bd))}</td><td class="num"><b>${f2(r.bd)}</b></td></tr>` +
        (on ? r.ps.sort((a, b) => a.p.ngay.localeCompare(b.p.ngay)).map(m => `<tr class="click" data-id="${esc(m.p.id)}" style="background:var(--bg)"><td style="padding-left:30px">${dVN(m.p.ngay)} · lô ${esc(m.p.dot)} · <span class="muted">${esc(srcTxt(m.p))}</span></td><td></td><td class="num">${f2(m.mt)}</td><td class="num">${f4(dk(m.mt, m.bd))}</td><td class="num">${f2(m.bd)}</td></tr>`).join('') : ''); }).join('') || '<tr><td colspan="5" class="empty">Không có phiếu trong kỳ.</td></tr>'}
      </tbody><tfoot><tr><td>Cộng</td><td class="num">${arr.length}</td><td class="num">${f2(sum(arr, 'mt'))}</td><td class="num">${f4(dk(sum(arr, 'mt'), sum(arr, 'bd')))}</td><td class="num">${f2(sum(arr, 'bd'))}</td></tr></tfoot></table></div>`;
    // theo tháng
    const months = [...new Set(per.map(m => m.p.ngay.slice(0, 7)))].sort();
    let runM = dMT, runB = dBD;
    const agg = a => { const n1 = a.filter(m => !m.x), x1 = a.filter(m => m.x); return { nMT: sum(n1, 'mt'), nBD: sum(n1, 'bd'), xMT: sum(x1, 'mt'), xBD: sum(x1, 'bd') }; };
    const mrows = months.map(ym => {
      const a = per.filter(m => m.p.ngay.slice(0, 7) === ym), r = Object.assign({ ym }, agg(a));
      const days = [...new Set(a.map(m => m.p.ngay))].sort().map(d => { const ad = a.filter(m => m.p.ngay === d), rd = Object.assign({ d, ps: ad }, agg(ad)); runM += rd.nMT - rd.xMT; runB += rd.nBD - rd.xBD; return Object.assign(rd, { cMT: runM, cBD: runB }); });
      return Object.assign(r, { days, cMT: runM, cBD: runB });
    });
    return `<div class="tabs">${khos.map(k => `<a href="#nxt-kho" data-k="${esc(k)}" class="${NK.kho === k ? 'on' : ''}">${esc(k)} <span class="muted">${esc(khoTen(k) !== k ? khoTen(k) : '')}</span></a>`).join('')}</div>
    <div class="panel"><div class="bar-f"><label>Từ <input type="date" id="nk_from" value="${NK.from}"></label><label>đến <input type="date" id="nk_to" value="${NK.to}"></label>${sel('nk_dot', (S.danhMuc.lo || []).map(l => l.ma), NK.dot, 'Mọi lô')}
      <span style="flex:1"></span><button class="btn sm" id="nk_the">In thẻ kho</button><button class="btn sm" id="nk_nxt">In báo cáo NXT</button><button class="btn sm" id="nk_xls">Xuất Excel</button></div></div>
    <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div><small>Tồn đầu kỳ</small><strong class="${sgn(dBD)}">${f2(dBD)}</strong><em>BDMT · ${f2(dMT)} MT</em></div>
      <div><small>Nhập trong kỳ</small><strong>${f2(nBD)}</strong><em>BDMT · ${f2(nMT)} MT · độ khô ${f4(dk(nMT, nBD))}</em></div>
      <div><small>Xuất trong kỳ</small><strong>${f2(xBD)}</strong><em>BDMT · ${f2(xMT)} MT · độ khô ${f4(dk(xMT, xBD))}</em></div>
      <div><small>Tồn cuối kỳ</small><strong class="${sgn(cBD)}">${f2(cBD)}</strong><em>BDMT · ${f2(cMT)} MT · độ khô ${f4(dk(cMT, cBD))}</em></div>
    </div>
    <div class="grid2">${tbl('Nhập kho ' + esc(NK.kho), nh, 'N')}${tbl('Xuất kho ' + esc(NK.kho), xu, 'X')}</div>
    <div class="panel"><header><h2>Theo tháng</h2><span class="hint">Bấm tháng để xem từng ngày, bấm ngày để xem từng phiếu</span></header><div class="tw"><table class="g"><thead><tr><th>Tháng</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Tồn cuối MT</th><th class="num">Tồn cuối BDMT</th></tr></thead><tbody>
    ${mrows.map(r => { const on = NK.openM.has(r.ym); return `<tr class="click nkm" data-m="${r.ym}" style="font-weight:600"><td>${on ? '▾' : '▸'} ${r.ym.slice(5)}/${r.ym.slice(0, 4)} <span class="muted" style="font-weight:400">· ${r.days.length} ngày</span></td><td class="num">${f2(r.nMT)}</td><td class="num">${f2(r.nBD)}</td><td class="num">${f2(r.xMT)}</td><td class="num">${f2(r.xBD)}</td><td class="num ${sgn(r.cMT)}">${f2(r.cMT)}</td><td class="num ${sgn(r.cBD)}"><b>${f2(r.cBD)}</b></td></tr>` +
      (on ? r.days.map(dd => { const od = NK.openM.has(dd.d); return `<tr class="click nkd" data-d="${dd.d}" style="background:var(--bg)"><td style="padding-left:30px">${od ? '▾' : '▸'} ${dVN(dd.d)} <span class="muted">· ${dd.ps.length} phiếu</span></td><td class="num">${dd.nMT ? f2(dd.nMT) : ''}</td><td class="num">${dd.nBD ? f2(dd.nBD) : ''}</td><td class="num">${dd.xMT ? f2(dd.xMT) : ''}</td><td class="num">${dd.xBD ? f2(dd.xBD) : ''}</td><td class="num ${sgn(dd.cMT)}">${f2(dd.cMT)}</td><td class="num ${sgn(dd.cBD)}">${f2(dd.cBD)}</td></tr>` +
        (od ? dd.ps.map(m => `<tr class="click" data-id="${esc(m.p.id)}"><td style="padding-left:56px">${m.x ? 'Xuất' : m.p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} · ${esc(m.p.hinhThuc)} · lô ${esc(m.p.dot)} · <span class="muted">${esc(srcTxt(m.p))}</span></td><td class="num">${m.x ? '' : f2(m.mt)}</td><td class="num">${m.x ? '' : f2(m.bd)}</td><td class="num">${m.x ? f2(m.mt) : ''}</td><td class="num">${m.x ? f2(m.bd) : ''}</td><td class="num muted" colspan="2">độ khô ${f4(m.mt > 0 && m.bd > 0 ? m.bd / m.mt : null)}</td></tr>`).join('') : ''); }).join('') : ''); }).join('') || '<tr><td colspan="7" class="empty">Không có số liệu.</td></tr>'}
    </tbody></table></div></div>`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-k]').forEach(a => a.onclick = e => { e.preventDefault(); NK.kho = a.dataset.k; NK.open.clear(); render(); });
    $('#nk_from').onchange = e => { NK.from = e.target.value; render(); };
    $('#nk_to').onchange = e => { NK.to = e.target.value; render(); };
    $('#nk_dot').onchange = e => { NK.dot = e.target.value; render(); };
    document.querySelectorAll('tr.nkr').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; NK.open.has(k) ? NK.open.delete(k) : NK.open.add(k); render(); });
    document.querySelectorAll('tr.nkm').forEach(tr => tr.onclick = () => { const k = tr.dataset.m; if (NK.openM.has(k)) [...NK.openM].forEach(x => { if (x.startsWith(k)) NK.openM.delete(x); }); else NK.openM.add(k); render(); });
    document.querySelectorAll('tr.nkd').forEach(tr => tr.onclick = () => { const k = tr.dataset.d; NK.openM.has(k) ? NK.openM.delete(k) : NK.openM.add(k); render(); });
    bindRowOpen();
    const go = kind => { Object.assign(BC, { kind, kho: NK.kho, from: NK.from, to: NK.to, dot: NK.dot, ht: '', loai: '' }); location.hash = 'bao-cao'; };
    $('#nk_the').onclick = () => go('the');
    $('#nk_nxt').onclick = () => go('nxt');
    $('#nk_xls').onclick = () => { Object.assign(BC, { kind: 'ct', kho: NK.kho, from: NK.from, to: NK.to, dot: NK.dot, ht: '', loai: '' }); reportExcel(reportModel()); };
  },
};
