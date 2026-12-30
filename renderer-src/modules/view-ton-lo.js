// Mô-đun: view-ton-lo. Build ghép vào app.js tại dấu «MODULE:view-ton-lo» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Tồn kho theo lô (đợt) & đối soát sổ – phiếu nhập còn tồn ----------
const TL = { den: '', kho: '', lo: '' };
VIEWS['ton-lo'] = {
  html() {
    if (TL.lo && !loChoices().includes(TL.lo)) TL.lo = '';
    const den = TL.den || todayISO(), ps = S.phieu.filter(p => p.ngay <= den && (!TL.lo || p.dot === TL.lo)), R = E.resolve(ps, S.tieuHao, cfg()), rows = E.doiSoatLo(R, S.tieuHao).filter(r => !TL.kho || r.kho === TL.kho);
    const pm = new Map(S.phieu.map(p => [p.id, p])), tuoi = d => Math.round((new Date(den) - new Date(d)) / 864e5);
    return `<div class="panel"><div class="bar-f"><label>Đến ngày <input type="date" id="tl_den" value="${den}"></label><label>Lô <select id="tl_lo"><option value="">Mọi lô</option>${loChoices().map(l => `<option ${l === TL.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><select id="tl_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === TL.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <span class="muted" style="font-size:12.5px">Tồn theo sổ (cộng trừ phiếu) phải bằng tổng phần còn lại của các phiếu nhập (mỗi lần xuất lấy đều theo tỷ lệ, độ khô bình quân thời điểm): MT sổ = Σ MT còn − xuất vượt chờ bù; BDMT sổ = Σ BDMT còn + BDMT dư không còn MT − BDMT xuất vượt − BDMT tạm của phiếu chờ độ khô.</span></div></div>
    ${rows.map(r => { const ok = Math.abs(r.lechMT) <= 0.01 && Math.abs(r.lechBD) <= 0.01; const kd = r.loMT > 1e-9 ? r.loBD / r.loMT : null; return `<div class="panel"><header><h2>Kho ${esc(r.kho)} – ${esc(khoTen(r.kho))}${TL.lo ? ' · lô ' + esc(TL.lo) : ''}</h2><span class="lv ${ok ? 'THAP' : 'CAO'}">${ok ? 'Sổ khớp phiếu nhập ✓' : 'Lệch sổ – phiếu nhập'}</span><span class="hint">Cách tính độ khô xuất: ${DK_TEN[khoMethod(r.kho)] || ''}</span></header>
      <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 16px">
        <div><small>Tồn theo sổ</small><strong class="${sgn(r.soBD)}">${f2(r.soBD)}</strong><em>BDMT · ${f2(r.soMT)} MT</em></div>
        <div><small>Tồn theo phiếu nhập còn tồn</small><strong>${f2(r.loBD)}</strong><em>BDMT · ${f2(r.loMT)} MT · độ khô ${f4(kd)}</em></div>
        <div><small>BDMT dư không còn MT</small><strong class="${sgn(r.resid)}">${f2(r.resid)}</strong><em>chênh chứng thư / thực tế, điều chỉnh BDMT</em></div>
        <div><small>Xuất vượt tồn chờ bù</small><strong class="${r.debt > 0.005 ? 'neg' : ''}">${f2(r.debt)}</strong><em>MT · ${f2(r.debtBD)} BDMT</em></div>
        <div><small>Phiếu chờ độ khô</small><strong class="${r.nTam ? 'neg' : ''}">${r.nTam}</strong><em>BDMT tạm ${f2(r.tamBD)}</em></div></div>
      <div class="tw"><table class="g compact"><thead><tr><th>Ngày nhập</th><th>Số phiếu</th><th>Hình thức</th><th>Lô</th><th class="num">MT còn</th><th class="num">Độ khô</th><th class="num">BDMT còn</th><th class="num">Tuổi (ngày)</th><th></th></tr></thead><tbody>
      ${r.lots.map(l => { const p = pm.get(l.id) || {}; return `<tr class="click kid" data-id="${esc(p.id ? p.id : '')}"><td class="kid-l">${dVN(l.ngay)}</td><td><b>${esc(p.soCT || '')}</b></td><td>${esc(l.hinhThuc)}</td><td>${esc(l.dot)}</td><td class="num">${f2(l.mt)}</td><td class="num">${f4(l.bd != null ? l.bd / l.mt : null)}</td><td class="num">${f2(l.bd)}</td><td class="num">${tuoi(l.ngay)}</td><td>${l.tam ? '<span class="lv TRUNG_BINH">chờ độ khô (tạm tính)</span>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">Kho không còn lô nào.</td></tr>'}
      </tbody><tfoot><tr><td colspan="4">${r.lots.length} phiếu nhập còn tồn</td><td class="num">${f2(r.loMT)}</td><td class="num">${f4(kd)}</td><td class="num">${f2(r.loBD)}</td><td colspan="2"></td></tr>${r.debt > 1e-9 || Math.abs(r.debtBD) > 1e-9 ? `<tr><td colspan="4">Trừ: xuất vượt tồn chờ hàng bù (chưa có phiếu nhập)</td><td class="num neg">${f2(-r.debt)}</td><td></td><td class="num neg">${f2(-r.debtBD)}</td><td colspan="2"></td></tr>` : ''}${Math.abs(r.resid) > 1e-9 ? `<tr><td colspan="4">Cộng: BDMT dư không còn MT (chênh chứng thư / điều chỉnh BDMT)</td><td class="num"></td><td></td><td class="num">${f2(r.resid)}</td><td colspan="2"></td></tr>` : ''}<tr><td colspan="4"><b>Tồn theo sổ kho</b></td><td class="num"><b>${f2(r.soMT)}</b></td><td></td><td class="num"><b>${f2(r.soBD)}</b></td><td colspan="2"></td></tr></tfoot></table></div></div>`; }).join('')}`;
  },
  bind() {
    $('#tl_den').onchange = e => { TL.den = e.target.value; render(); };
    $('#tl_kho').onchange = e => { TL.kho = e.target.value; render(); };
    $('#tl_lo').onchange = e => { TL.lo = e.target.value; render(); };
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { if (tr.dataset.id) editPhieu(tr.dataset.id); });
  },
};
