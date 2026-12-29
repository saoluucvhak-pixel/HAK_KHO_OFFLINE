// Mô-đun: view-can-doi. Build ghép vào app.js tại dấu «MODULE:view-can-doi» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Cân đối kho và trung chuyển ----------
const CD_ST = { CHUA_XB: ['THAP', 'Chưa có XB'], KHOP: ['', 'Khớp'], CHUA_TAO: ['TRUNG_BINH', 'Còn lệch, chưa cân đối'], DA_TAO: ['', 'Đã cân đối'] };
const CD = { tab: 'kho', kho: '', tu: '', den: '', showDone: false, selN: new Set(), selX: new Set(), dot: '', selT: new Set(), selD: new Set(), selM: new Set(), selG: new Set(), selR: new Set(), dt: '', openCd: '' };
// Đang sửa một phiếu cân đối xuất bán (CD.thay): phiếu cũ CHƯA bị xóa – chỉ được thay khi bấm Ghi phiếu cân đối / Đánh dấu đã khớp.
// Trong lúc đó các phiếu nhập / xuất của lần cân đối cũ coi như chưa cân đối để chọn lại.
const cdDaCD = p => !!p.canDoiId && !(CD.thay && CD.thay.ids.includes(p.canDoiId));
function cdBoThay() { // gỡ phiếu cân đối cũ khi ghi bản mới (gọi sau snapshotUndo)
  const th = CD.thay; CD.thay = null; if (!th) return;
  const ids = new Set(th.ids);
  S.phieu.forEach(x => { if (ids.has(x.id) && !x.deleted) { const before = JSON.parse(JSON.stringify(x)); x.deleted = true; x.deletedReason = 'Sửa cân đối (thay bằng phiếu mới)'; bump(x); log('SUA_CAN_DOI', x.id, 'Thay bằng phiếu cân đối mới', { before }); } });
  S.phieu.forEach(q => { if (q.canDoiId && ids.has(q.canDoiId)) delete q.canDoiId; if (q.canDoiTcId && ids.has(q.canDoiTcId)) delete q.canDoiTcId; });
}
function clearCanDoiMarks(p) {
  if (p.nguon === 'CDXB' && p.cdxbPhieuIds) S.phieu.forEach(q => { if (q.canDoiId === p.id || (p.pairId && q.canDoiId === p.pairId)) delete q.canDoiId; });
  if (p.nguon === 'CDTC' && p.cdtcPairIds) S.phieu.forEach(q => { if (q.canDoiTcId === p.id) delete q.canDoiTcId; });
}
VIEWS['can-doi'] = {
  html() {
    const c = cfg(), list = RP();
    const tabs = `<div class="tabs">${[['kho', 'Xuất bán (theo tàu)'], ['tc', 'Trung chuyển (Đối chiếu & Xử lý chênh lệch)'], ['ds', 'Phiếu cân đối đã ghi']].map(([k, t]) => `<a href="#can-doi" data-tab="${k}" class="${CD.tab === k ? 'on' : ''}">${t}</a>`).join('')}</div>`;
    if (CD.tab === 'tc') return tabs + `<div class="panel">${lkCapSectionHtml()}</div>`;
    const sumBD = a => a.reduce((s, p) => s + (E.effBdmt(p) || 0), 0), sumMT = a => a.reduce((s, p) => s + (p.mt || 0), 0);
    const tblP = (title, arr, set, tag) => `<div class="panel"><header><h2>${title}</h2><span class="hint">${arr.filter(p => set.has(p.id)).length}/${arr.length} chọn</span><button class="btn sm" data-all="${tag}">Chọn hết</button><button class="btn sm" data-none="${tag}">Bỏ chọn</button></header>
      <div class="tw" style="max-height:46vh"><table class="g compact nostick"><thead><tr><th></th><th>Ngày</th><th>Hình thức</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
      ${arr.slice(0, CD.lim || 400).map(p => `<tr class="${cdDaCD(p) ? 'plan' : ''}"><td><input type="checkbox" class="cdk" data-tag="${tag}" data-id="${esc(p.id)}" ${set.has(p.id) ? 'checked' : ''} ${cdDaCD(p) ? 'disabled title="Đã cân đối"' : ''}></td><td>${dVN(p.ngay)}</td><td>${esc(p.hinhThuc)}</td><td>${esc(p.dot)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(E.effBdmt(p))}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Không có phiếu.</td></tr>'}
      ${arr.length > (CD.lim || 400) ? `<tr><td colspan="7" class="muted" style="white-space:normal">Đang hiện ${CD.lim || 400} / ${arr.length} phiếu cũ nhất – lọc Từ / đến ngày để thu hẹp ("Chọn hết" chọn cả phiếu chưa hiện).</td></tr>` : ''}
      </tbody><tfoot><tr><td></td><td colspan="3">Cộng phiếu chọn</td><td class="num">${f2(sumMT(arr.filter(p => set.has(p.id))))}</td><td></td><td class="num">${f2(sumBD(arr.filter(p => set.has(p.id))))}</td></tr></tfoot></table></div></div>`;
    if (CD.tab === 'kho') {
      const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
      if (!CD.kho || !khos.includes(CD.kho)) CD.kho = (c.khoXuatBan && c.khoXuatBan[0]) || khos[0] || '';
      const autoTu = '9999';
      const inR = p => p.kho === CD.kho && E.isActive(p) && !p.tuDong && p.ngay < autoTu && (!CD.tu || p.ngay >= CD.tu) && (!CD.den || p.ngay <= CD.den) && !['CDXB', 'DGL', 'TON_DAU', 'CHUYEN_LO', 'KQL', 'DCAM'].includes(p.hinhThuc) && p.loai !== 'SX' && (CD.showDone || !cdDaCD(p));
      const nh = list.filter(p => inR(p) && p.loai === 'TT').sort((a, b) => a.ngay.localeCompare(b.ngay)), xu = list.filter(p => inR(p) && p.loai === 'XK').sort((a, b) => a.ngay.localeCompare(b.ngay));
      const sn = nh.filter(p => CD.selN.has(p.id)), sx = xu.filter(p => CD.selX.has(p.id)), sxb = sx.filter(p => p.hinhThuc === 'XB');
      const nBD = sumBD(sn), xBD = sumBD(sx), remain = nBD - xBD, base = sxb.length ? sxb : sx, dkXB = sumMT(base) > 0 ? sumBD(base) / sumMT(base) : null;
      return tabs + `<div class="panel"><div class="bar-f"><label>Kho <select id="cd_kho">${khos.map(k => `<option ${k === CD.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
        <label>Từ <input type="date" id="cd_tu" value="${CD.tu}"></label><label>đến <input type="date" id="cd_den" value="${CD.den}"></label>
        <label><input type="checkbox" id="cd_done" ${CD.showDone ? 'checked' : ''}> Hiện phiếu đã cân đối</label></div>
        ${CD.thay ? `<div class="msg warn" style="margin:10px 16px 0">Đang sửa phiếu cân đối <b>${esc(CD.thay.ten)}</b>: phiếu cũ vẫn giữ nguyên cho đến khi bấm <b>Ghi phiếu cân đối</b> (hoặc Đánh dấu đã khớp). <button class="btn sm" id="cd_thayhuy">Thôi sửa</button></div>` : ''}
        ${true ? `<div class="msg ok" style="margin:10px 16px 0">Kho <b>${esc(CD.kho)}</b> cân đối <b>theo tàu</b>: sau mỗi tàu chọn các phiếu nhập và xuất bán của tàu – phiếu cân đối đưa kho về 0 cả <b>BDMT</b> (chuyển phần chênh về kho nhà máy theo độ khô xuất bán) và <b>MT</b> (phần MT còn lại do chênh cân – giám định ghi phiếu cân bằng MT tại kho). Phiếu tự động không chọn được ở đây.</div>` : ''}
        ${autoTu !== '9999' ? `<div class="msg warn" style="margin:10px 16px 0">Từ ngày <b>${dVN(autoTu)}</b> chênh lệch được xử lý bằng <b>phiếu tự động</b> (chênh lệch trung chuyển / trao đổi / trả mượn, cân bằng độ khô khi xuất bán) – màn hình này chỉ cân đối phiếu <b>trước ngày ${dVN(autoTu)}</b> để không tính hai lần. Phiếu tự động không chọn được ở đây.</div>` : ''}
        <div class="pad muted" style="font-size:12.5px">Chọn các phiếu nhập và xuất của kho cần cân đối (VD hàng đưa ra cảng cho một tàu và các phiếu XB của tàu đó). <b>Còn lệch = BDMT nhập chọn − BDMT xuất chọn</b>; phiếu cân đối chuyển phần chênh về kho nhà máy <b>${esc(c.khoNhaMay)}</b>, lượng tươi = BDMT ÷ độ khô xuất bán bình quân của các phiếu XB được chọn. Phiếu đã đưa vào một lần cân đối sẽ không được chọn lại.</div></div>
      <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div><small>Nhập chọn</small><strong>${f2(nBD)}</strong><em>BDMT · ${sn.length} phiếu</em></div><div><small>Xuất chọn</small><strong>${f2(xBD)}</strong><em>BDMT · ${sx.length} phiếu (${sxb.length} XB)</em></div>
        <div><small>Còn lệch</small><strong class="${sgn(remain)}">${f2(remain)}</strong><em>BDMT · quy đổi ${dkXB ? f2(remain / dkXB) : '—'} MT</em></div><div><small>Độ khô xuất bán</small><strong>${f4(dkXB)}</strong><em>${(sn.length || sx.length) && Math.abs(remain) < 0.005 ? `<button class="btn sm pri" id="cd_khop">Đánh dấu đã khớp</button>` : `<button class="btn sm pri" id="cd_go" ${(sn.length || sx.length) && dkXB && CD.kho !== c.khoNhaMay ? '' : 'disabled'}>Ghi phiếu cân đối</button>`}</em></div></div>
      <div class="grid2">${tblP('Phiếu nhập kho ' + esc(CD.kho), nh, CD.selN, 'N')}${tblP('Phiếu xuất kho ' + esc(CD.kho), xu, CD.selX, 'X')}</div>`;
    }
    const ds = S.phieu.filter(p => !p.deleted && !p.canBang && ((p.nguon === 'CDXB' && p.loai === 'XK') || p.nguon === 'CDTC' || p.nguon === 'CDTD' || (p.nguon === 'DGL' && p.dglRole === 'MAIN'))).sort((a, b) => b.ngay.localeCompare(a.ngay));
    const RR = new Map(RP().map(p => [p.id, p]));
    const thanhPhan = p => S.phieu.filter(q => !q.deleted && (q.canDoiId === p.id || q.canDoiTcId === p.id || (p.pairId && q.canDoiId === p.pairId))).map(q => RR.get(q.id) || q).sort((a, b) => a.loai.localeCompare(b.loai) || a.ngay.localeCompare(b.ngay));
    const ctRow = (key, ps, note) => CD.openCd === key ? `<tr><td colspan="10" style="background:var(--head);padding:10px 14px">${note ? `<div class="muted" style="margin-bottom:6px">${note}</div>` : ''}${ps.length ? `<table class="g compact nostick"><thead><tr><th>Ngày</th><th>Loại</th><th>Kho</th><th>Hình thức</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th></th></tr></thead><tbody>${ps.map(q => `<tr><td>${dVN(q.ngay)}</td><td>${q.loai === 'XK' ? 'Xuất' : q.loai === 'SX' ? 'Nhập SX' : 'Nhập'}</td><td>${esc(q.kho)}</td><td>${esc(q.hinhThuc)}</td><td>${esc(q.dot)}</td><td class="num">${f2(q.mt)}</td><td class="num">${f4(q.doKho)}</td><td class="num">${f2(E.effBdmt(q))}</td><td><button class="btn sm" data-open="${esc(q.id)}">Mở</button></td></tr>`).join('')}<tr class="sub"><td colspan="5">Cộng nhập</td><td class="num">${f2(ps.filter(q => q.loai !== 'XK').reduce((a, q) => a + (q.mt || 0), 0))}</td><td></td><td class="num">${f2(ps.filter(q => q.loai !== 'XK').reduce((a, q) => a + (E.effBdmt(q) || 0), 0))}</td><td></td></tr><tr class="sub"><td colspan="5">Cộng xuất</td><td class="num">${f2(ps.filter(q => q.loai === 'XK').reduce((a, q) => a + (q.mt || 0), 0))}</td><td></td><td class="num">${f2(ps.filter(q => q.loai === 'XK').reduce((a, q) => a + (E.effBdmt(q) || 0), 0))}</td><td></td></tr></tbody></table>` : '<span class="muted">Không có phiếu thành phần (phiếu cân đối kho định kỳ tính trên tồn của kho).</span>'}</td></tr>` : '';
    const pm = new Map(S.phieu.map(p => [p.id, p]));
    const canBS = S.phieu.some(x => !x.deleted && x.nguon === 'CDXB' && x.loai === 'XK' && x.cdxbKho && cbMode(x.cdxbKho) === 'TAU' && !x.canBang && !S.phieu.some(q => !q.deleted && q.cdxbMain === x.id));
    return tabs + `${canBS ? `<div class="msg warn" style="margin-bottom:10px">Có phiếu cân đối kho (theo tàu) lập trước bản 2.11 chưa đưa MT của kho về 0. <button class="btn sm pri" id="cd_bsmt">Bổ sung phiếu cân bằng MT</button></div>` : ''}<div class="panel"><table class="g compact"><thead><tr><th>Ngày</th><th>Loại</th><th>Kho</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th class="num">Số phiếu đưa vào</th><th>Trạng thái</th><th>Diễn giải</th><th></th></tr></thead><tbody>
      ${ds.map(p => `<tr><td>${dVN(p.ngay)}</td><td>${p.nguon === 'CDXB' ? 'Cân đối xuất bán' : p.nguon === 'CDTC' ? (p.cdtcMuonIds ? 'Cân đối trả mượn' : 'Cân đối trung chuyển') : p.nguon === 'CDTD' ? 'Cân đối trao đổi' + (p.doiTac ? ' ' + esc(p.doiTac) : '') : 'Cân đối kho định kỳ'}</td><td>${esc(p.kho)}${p.nguon === 'CDXB' ? ' → ' + esc((pm.get(p.pairId) || {}).kho || '') : ''}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(p.bdmt)}</td><td class="num">${S.phieu.filter(q => !q.deleted && (q.canDoiId === p.id || q.canDoiTcId === p.id || (p.pairId && q.canDoiId === p.pairId))).length || (p.cdxbPhieuIds || p.cdtcPairIds || []).length || '—'}</td><td>${p.daHuy ? 'Đã hủy (đảo)' : ST[p.trangThai || 'THUC_TE']}</td><td class="wrap muted">${esc(p.ghiChu || '')}</td><td style="white-space:nowrap"><button class="btn sm" data-ctcd="${esc(p.id)}">${CD.openCd === p.id ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm" data-open="${esc(p.id)}">Mở</button> ${p.tuDong ? '<span class="tag">tự động</span>' : loDong(p.dot) ? '<span class="tag">lô đã đóng</span>' : `<button class="btn sm" data-suacd="${esc(p.id)}">Sửa</button> <button class="btn sm danger" data-delcd="${esc(p.id)}">Xóa</button>`}</td></tr>${ctRow(p.id, thanhPhan(p))}`).join('') || '<tr><td colspan="10" class="empty">Chưa có phiếu cân đối.</td></tr>'}
      </tbody></table></div>
      ${(S.canDoiKhop || []).length ? `<div class="panel"><header><h2>Các lần đánh dấu khớp (không phát sinh phiếu)</h2></header><table class="g compact"><thead><tr><th>Ngày</th><th>Kho</th><th class="num">Số phiếu</th><th>Người làm</th><th></th></tr></thead><tbody>${S.canDoiKhop.map(k => `<tr><td>${dVN(k.ngay)}</td><td>${esc(k.kho)}</td><td class="num">${S.phieu.filter(q => q.canDoiId === k.id).length}</td><td>${esc(k.nguoi || '')}</td><td style="white-space:nowrap"><button class="btn sm" data-ctcd="${esc(k.id)}">${CD.openCd === k.id ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm danger" data-bokhop="${esc(k.id)}">Bỏ đánh dấu khớp</button></td></tr>${ctRow(k.id, S.phieu.filter(q => !q.deleted && q.canDoiId === k.id).map(q => RR.get(q.id) || q))}`).join('')}</tbody></table></div>` : ''}`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-tab]').forEach(a => a.onclick = e => { e.preventDefault(); CD.tab = a.dataset.tab; render(); });
    if (CD.tab === 'tc') { lkCapSectionBind(); bindRowOpen(); return; }
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => editPhieu(b.dataset.open));
    { const th = $('#cd_thayhuy'); if (th) th.onclick = () => { CD.thay = null; CD.selN.clear(); CD.selX.clear(); render(); toast('Đã thôi sửa – phiếu cân đối cũ giữ nguyên.'); }; }
    document.querySelectorAll('[data-suacd]').forEach(b => b.onclick = () => { const p = S.phieu.find(x => x.id === b.dataset.suacd); if (p) suaCanDoi(p); });
    document.querySelectorAll('[data-delcd]').forEach(b => b.onclick = () => { const p = S.phieu.find(x => x.id === b.dataset.delcd); if (p) xoaCanDoi(p); });
    document.querySelectorAll('[data-bokhop]').forEach(b => b.onclick = () => boKhop(b.dataset.bokhop));
    document.querySelectorAll('[data-ctcd]').forEach(b => b.onclick = () => { CD.openCd = CD.openCd === b.dataset.ctcd ? '' : b.dataset.ctcd; render(); });
    const bsm = $('#cd_bsmt'); if (bsm) bsm.onclick = () => { snapshotUndo(); const n = boSungCanBangMT(); if (!n) return toast('Không có phiếu cân đối nào cần bổ sung cân bằng MT.'); log('CAN_DOI_KHO', null, `Bổ sung ${n} phiếu cân bằng MT cho phiếu cân đối cũ`); save(); render(); toast(`Đã bổ sung ${n} phiếu cân bằng MT – kho xuất bán về 0 cả MT sau mỗi lần cân đối.`); };
    const set = t => (t === 'N' ? CD.selN : t === 'X' ? CD.selX : t === 'D' ? CD.selD : t === 'M' ? CD.selM : t === 'G' ? CD.selG : t === 'R' ? CD.selR : CD.selT);
    document.querySelectorAll('[data-ghep]').forEach(b => b.onclick = () => ghepTay(b.dataset.ghep));
    { const e0 = $('#cd_dt'); if (e0) e0.onchange = e => { CD.dt = e.target.value; CD.selG.clear(); CD.selR.clear(); render(); }; }
    const tdSel = () => { const R0 = new Map(RP().map(p => [p.id, p])); return [...CD.selG, ...CD.selR].map(id => R0.get(id)).filter(Boolean); };
    const tdk = $('#td_khop'); if (tdk) tdk.onclick = () => { const ps = tdSel(); if (ps.some(p => chanKhoa(p.ngay, 'cân đối'))) return; snapshotUndo(); const mk = uid('KHOP'); ps.forEach(p => { const o = S.phieu.find(x => x.id === p.id); if (o) o.canDoiId = mk; }); S.canDoiKhop = S.canDoiKhop || []; S.canDoiKhop.push({ id: mk, kho: 'Trao đổi ' + CD.dt, ngay: todayISO(), ids: ps.map(p => p.id), nguoi: curUser() }); log('CAN_DOI_KHOP', null, `Trao đổi ${CD.dt}: khớp ${ps.length} phiếu`); CD.selG.clear(); CD.selR.clear(); save(); render(); toast('Đã đánh dấu khớp.'); };
    const tdg = $('#td_go'); if (tdg) tdg.onclick = () => {
      const ps = tdSel(), sg = ps.filter(p => p.loai === 'XK'), sn = ps.filter(p => p.loai === 'TT'), sb = a => a.reduce((x, p) => x + (E.effBdmt(p) || 0), 0), sm = a => a.reduce((x, p) => x + (p.mt || 0), 0);
      const ch = sb(sn) - sb(sg), base = sn.length ? sn : sg, dk = sm(base) > 0 ? sb(base) / sm(base) : null; if (!dk) return;
      const last = ps.map(p => p.ngay).sort().pop(), c0 = cfg(), htTD = (S.danhMuc.hinhThuc.find(h => h.nhom === 'TRAO_DOI') || {}).ma || 'TĐ';
      const khoDf = ch > 0 ? ((sn[0] || {}).kho || c0.khoNhaMay) : ((sg[0] || {}).kho || c0.khoNhaMay);
      modal('Ghi phiếu cân đối trao đổi', `<p>Chênh ${f2(ch)} BDMT (${ch > 0 ? 'HAK nhận nhiều hơn giao → ghi <b>xuất bù</b>' : 'HAK giao nhiều hơn nhận → ghi <b>nhập bù</b>'}) ${f2(Math.abs(ch) / dk)} MT, độ khô ${f4(dk)}.</p>
        <div class="form"><label for="tg_ngay">Ngày ghi</label><input type="date" id="tg_ngay" value="${last}"><label for="tg_kho">Kho ghi</label><select id="tg_kho">${khoOptions(khoDf)}</select>
        <label for="tg_dot">Lô</label><select id="tg_dot">${(S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => `<option ${l.ma === (ps[ps.length - 1] || {}).dot ? 'selected' : ''}>${esc(l.ma)}</option>`).join('')}</select></div>`,
        [{ label: 'Hủy' }, { label: 'Ghi phiếu', cls: 'pri', fn: d => {
          const ngay = d.querySelector('#tg_ngay').value, kho = d.querySelector('#tg_kho').value, dot = d.querySelector('#tg_dot').value;
          if (!ngay || !kho || !dot) { toast('Thiếu ngày / kho / lô.'); return false; } if (chanKhoa(ngay, 'lập phiếu cân đối')) return false;
          snapshotUndo();
          const p = { id: uid('CDTD'), loai: ch > 0 ? 'XK' : 'TT', ngay, ky: E.kyOf(ngay), dot, hinhThuc: htTD, kho, doiTac: CD.dt, mt: Math.abs(ch) / dk, doKho: dk, bdmt: Math.abs(ch), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'CDTD', trangThai: 'THUC_TE', deleted: false,
            ghiChu: `Cân đối trao đổi ${CD.dt}: nhận ${f2(sb(sn))} − giao ${f2(sb(sg))} = ${f2(ch)} BDMT (${ps.length} phiếu)`, createdAt: nowStr(), createdBy: curUser(), version: 1 };
          S.phieu.push(p); ps.forEach(q => { const o = S.phieu.find(x => x.id === q.id); if (o) { o.canDoiId = p.id; bump(o); } });
          log('CAN_DOI_TD', p.id, p.ghiChu); CD.selG.clear(); CD.selR.clear(); save(); render(); toast('Đã ghi phiếu cân đối trao đổi.');
        } }]);
    };
    document.querySelectorAll('input.cdk').forEach(cb => cb.onchange = () => { const st = set(cb.dataset.tag); cb.checked ? st.add(cb.dataset.id) : st.delete(cb.dataset.id); render(); });
    document.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { document.querySelectorAll(`input.cdk[data-tag="${b.dataset.all}"]:not([disabled])`).forEach(cb => set(b.dataset.all).add(cb.dataset.id)); render(); });
    document.querySelectorAll('[data-none]').forEach(b => b.onclick = () => { set(b.dataset.none).clear(); render(); });
    const on = (id, f) => { const e0 = $(id); if (e0) e0.onchange = f; };
    on('#cd_kho', e => { CD.kho = e.target.value; CD.selN.clear(); CD.selX.clear(); render(); });
    on('#cd_tu', e => { CD.tu = e.target.value; render(); });
    on('#cd_den', e => { CD.den = e.target.value; render(); });
    on('#cd_done', e => { CD.showDone = e.target.checked; render(); });
    on('#cd_dot', e => { CD.dot = e.target.value; render(); });
    const kh = $('#cd_khop');
    if (kh) kh.onclick = () => {
      const ids = RP().filter(p => (CD.selN.has(p.id) || CD.selX.has(p.id)) && !cdDaCD(p)).map(p => p.id), mk = 'KHOP-' + uid('CD');
      snapshotUndo(); cdBoThay(); S.phieu.forEach(p => { if (ids.includes(p.id)) p.canDoiId = mk; });
      S.canDoiKhop = S.canDoiKhop || []; S.canDoiKhop.push({ id: mk, kho: CD.kho, ngay: todayISO(), ids, nguoi: curUser() });
      CD.selN.clear(); CD.selX.clear(); log('CAN_DOI_KHO', null, `Kho ${CD.kho}: ${ids.length} phiếu khớp, không phát sinh chênh lệch`); save(); render(); toast(`Đã đánh dấu ${ids.length} phiếu đã cân đối (khớp).`);
    };
    const go = $('#cd_go');
    if (go) go.onclick = () => {
      const c = cfg(), list = RP(), sn = list.filter(p => CD.selN.has(p.id) && !cdDaCD(p)), sx = list.filter(p => CD.selX.has(p.id) && !cdDaCD(p));
      const sB = a => a.reduce((s, p) => s + (E.effBdmt(p) || 0), 0), sM = a => a.reduce((s, p) => s + (p.mt || 0), 0);
      const xb = sx.filter(p => p.hinhThuc === 'XB'), base = xb.length ? xb : sx, dk = sB(base) / sM(base), remain = sB(sn) - sB(sx), pos = remain > 0;
      // Chặn chia cho 0: nhóm phiếu xuất làm gốc phải có MT > 0 và độ khô bình quân trong (0, 1), nếu không MT quy đổi ra NaN / Infinity
      if (!(sM(base) > 0) || !(dk > 0 && dk < 1)) { toast(`Không tính được độ khô xuất bán từ ${base.length} phiếu xuất đã chọn (tổng MT ${f2(sM(base))}, BDMT ${f2(sB(base))}). Chọn phiếu xuất có MT và độ khô hợp lệ.`); return; }
      if (Math.abs(remain) < 0.005) { toast('BDMT nhập và xuất đã khớp – dùng nút đánh dấu khớp, không cần phiếu cân đối.'); return; }
      const from = pos ? CD.kho : c.khoNhaMay, to = pos ? c.khoNhaMay : CD.kho, last = [...sn, ...sx].map(p => p.ngay).sort().pop() || todayISO();
      const dotDf = (xb[xb.length - 1] || sx[sx.length - 1] || sn[sn.length - 1] || {}).dot;
      modal(`Cân đối kho ${CD.kho}`, `<div class="kv"><span>BDMT nhập (${sn.length} phiếu)</span><b class="num">${f2(sB(sn))}</b><span>BDMT xuất (${sx.length} phiếu)</span><b class="num">${f2(sB(sx))}</b><span>Còn lệch</span><b class="num ${sgn(remain)}">${f2(remain)} BDMT</b><span>Độ khô xuất bán</span><b class="num">${f4(dk)}</b><span>Lượng tươi quy đổi</span><b class="num">${f2(Math.abs(remain / dk))} MT</b></div>
        <div class="msg warn">Sẽ ghi: <b>xuất ${esc(from)}</b> → <b>nhập ${esc(to)}</b>, hình thức CDXB. ${sn.length + sx.length} phiếu được đánh dấu đã cân đối.</div>
        ${Math.abs((sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk)) >= 0.005 ? `<div class="msg ok">MT nhập − xuất = ${f2(sM(sn) - sM(sx))}; sau khi chuyển phần BDMT còn <b>${f2((sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk))} MT</b> (chênh cân – giám định) → ghi thêm <b>phiếu cân bằng MT</b> tại kho ${esc(CD.kho)} (BDMT 0) để kho về 0 cả MT.</div>` : ''}
        <div class="form"><label for="cg_ngay">Ngày ghi phiếu</label><input type="date" id="cg_ngay" value="${last}"><label for="cg_dot">Lô</label><select id="cg_dot">${loMoList(dotDf).map(d => `<option ${d === dotDf ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div>`,
        [{ label: 'Hủy' }, { label: 'Ghi phiếu cân đối', cls: 'pri', fn: d => {
          const ngay = d.querySelector('#cg_ngay').value || last, dot = d.querySelector('#cg_dot').value; if (loDong(dot)) { toast('Lô đã đóng.'); return false; } if (chanKhoa(ngay, 'lập phiếu cân đối')) return false;
          const ids = [...sn, ...sx].map(p => p.id); if (S.phieu.some(q => !q.deleted && ids.includes(q.id) && cdDaCD(q))) { toast('Có phiếu đã nằm trong phiếu cân đối khác – đóng hộp thoại và chọn lại.'); return false; }
          snapshotUndo(); cdBoThay();
          const gc = `Cân đối kho ${CD.kho}: nhập ${f2(sB(sn))} − xuất ${f2(sB(sx))} = ${f2(remain)} BDMT (${ids.length} phiếu), độ khô XB ${f4(dk)}`;
          const base0 = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: 'CDXB', mt: Math.abs(remain / dk), doKho: dk, bdmt: Math.abs(remain), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'CDXB', cdxbKho: CD.kho, trangThai: 'THUC_TE', deleted: false, ghiChu: gc, createdAt: nowStr(), createdBy: curUser(), version: 1 };
          const x = Object.assign({ id: uid('XK'), loai: 'XK', kho: from, cdxbPhieuIds: ids }, base0), n = Object.assign({ id: uid('TT'), loai: 'TT', kho: to, pairId: x.id, cdxbPhieuIds: ids }, base0);
          x.pairId = n.id; S.phieu.push(x, n);
          const mtCon = (sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk);
          if (Math.abs(mtCon) >= 0.005) S.phieu.push(Object.assign({}, base0, { id: uid(mtCon > 0 ? 'XK' : 'TT'), loai: mtCon > 0 ? 'XK' : 'TT', kho: CD.kho, mt: Math.abs(mtCon), bdmt: 0, doKho: null, canBang: true, cbBD: 0, cdxbMain: x.id, ghiChu: `Cân bằng MT kho ${CD.kho} sau cân đối: chênh cân – giám định ${f2(mtCon)} MT (BDMT 0)` }));
          S.phieu.forEach(p => { if (ids.includes(p.id)) p.canDoiId = x.id; });
          CD.selN.clear(); CD.selX.clear(); log('CAN_DOI_KHO', x.id, gc); save(); render(); toast('Đã ghi phiếu cân đối kho.');
        } }]);
    };
    const tmg = $('#tm_go');
    const tg = $('#tc_go');
  },
};
const sel_ = (id, opts, cur, all) => sel(id, opts, cur, all);
