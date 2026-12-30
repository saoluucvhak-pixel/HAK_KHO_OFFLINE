// Mô-đun: view-so-muon. Build ghép vào app.js tại dấu «MODULE:view-so-muon» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Sổ mượn / trả / trao đổi ----------
// Theo dõi chung: phiếu nhập = NHẬN MƯỢN (đối tác giao), phiếu xuất = TRẢ MƯỢN (HAK giao). Định kỳ lập PHIẾU BÙ TRỪ:
// số dư đầu (sau lần bù trừ trước) + nhận − trả = số dư cuối → dương: HAK còn mượn; âm: HAK cho mượn.
const SM = { den: '', lo: '', open: '' };
const bdMuon = p => E.effBdmt(p) || 0; // BDMT ghi sổ của phiếu (trao đổi)
// Sổ mượn: phiếu trả mượn tính theo BDMT thực tế điền tay (MT × độ khô thực tế) – độ khô xuất đổi chỉ làm đổi phiếu điều chỉnh, không đổi số dư; tích "lấy theo độ khô xuất" thì theo BDMT xuất
const vSo = p => { const ht = htCha(p); if (nhomHT(ht) === 'MUON') return p.chenhCua ? 0 : (p.loai === 'TT' ? 1 : -1) * bdSoMuon(p); return (p.loai === 'TT' ? 1 : -1) * bdMuon(p); };
const bdSoMuon = p => (p.loai === 'XK' && nhomHT(p.hinhThuc) === 'MUON' && p.dkThucTe != null && !p.dkTraTheoXuat && p.mt != null ? p.mt * p.dkThucTe : E.effBdmt(p) || 0);
const bdThucTe = p => (p.dkThucTe != null && p.mt != null ? p.mt * p.dkThucTe : E.effBdmt(p) || 0);
const htCha = p => { if (!p.chenhCua) return p.hinhThuc; const x = S.phieu.find(q => q.id === p.chenhCua); return x ? x.hinhThuc : null; };
const muonLbl = (p, td) => (p.chenhCua ? `Điều chỉnh độ khô ${((S.phieu.find(q => q.id === p.chenhCua) || {}).soCT) || ''} (${p.loai === 'TT' ? '+' : '−'}${f2(p.bdmt)})${nhomHT(htCha(p)) === 'MUON' ? ' – kho, không đổi số dư' : ''}` : p.loai === 'XK' && nhomHT(p.hinhThuc) === 'MUON' && p.dkThucTe != null && !p.dkTraTheoXuat ? `Trả mượn – độ khô thực tế ${f4(p.dkThucTe)} (ghi sổ kho ${f2(E.effBdmt(p))})` : td ? (p.loai === 'TT' ? 'HAK nhận (trao đổi)' : 'HAK giao (trao đổi)') : p.loai === 'TT' ? 'Nhận mượn' : 'Trả mượn');
const ketLuan = v => (v > cfg().muonDungSai ? `HAK còn mượn ${f2(v)} BDMT` : v < -cfg().muonDungSai ? `HAK cho mượn ${f2(-v)} BDMT` : 'Cân bằng (đã tất toán)');
function smData(ht, den) {
  const bd = p => bdMuon(p);
  const ps = RP().filter(p => E.isActive(p) && p.loai !== 'SX' && p.ngay <= den && (p.chenhCua ? htCha(p) === ht : p.hinhThuc === ht)).sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.chenhCua ? 1 : 0) - (b.chenhCua ? 1 : 0));
  const bts = (S.buTruMuon || []).filter(b => b.ht === ht).sort((a, b) => a.den.localeCompare(b.den) || a.luc.localeCompare(b.luc));
  const last = bts[bts.length - 1] || null, done = new Set(bts.flatMap(b => b.phieuIds));
  const moi = ps.filter(p => !done.has(p.id));
  const dau = last ? last.cuoiKy : 0;
  const laMuon = nhomHT(ht) === 'MUON', nh = moi.filter(p => p.loai === 'TT' && !p.chenhCua), tr = moi.filter(p => p.loai === 'XK' && !p.chenhCua), dc = moi.filter(p => p.chenhCua);
  const s = (a, f) => a.reduce((x, p) => x + (f === 'mt' ? p.mt || 0 : bd(p)), 0);
  const trThuc = tr.reduce((x, p) => x + bdSoMuon(p), 0);
  const res = { ps, bts, last, moi, dau, nhMT: s(nh, 'mt'), nhBD: s(nh), trMT: s(tr, 'mt'), trBD: s(tr), nNh: nh.length, nTr: tr.length, dcBD: laMuon ? s(tr) - trThuc : dc.reduce((x, p) => x + (p.loai === 'TT' ? 1 : -1) * bd(p), 0), nDc: dc.length };
  res.cuoi = dau + res.nhBD - res.trBD + res.dcBD; // trả mượn: = nhận − BDMT thực tế điền tay
  return res;
}
VIEWS['so-muon'] = {
  html() {
    const den = SM.den || todayISO(), hts = S.danhMuc.hinhThuc.filter(h => h.nhom === 'MUON' || h.nhom === 'TRAO_DOI');
    const rows = hts.map(h => Object.assign({ h, td: h.nhom === 'TRAO_DOI', dt: dtOfHt(h.ma) }, smData(h.ma, den)));
    const kl = v => `<b class="${Math.abs(v) <= cfg().muonDungSai ? '' : v > 0 ? 'neg' : 'pos'}">${esc(ketLuan(v))}</b>`;
    return `${sfTopBar('so-muon')}<div class="panel"><header><h2>Sổ mượn / trả / trao đổi theo đối tác</h2><span style="flex:1"></span><button class="btn sm" id="sm_xuat" title="Xuất phiếu mượn / trả với một đối tác ra file để gửi đối tác">Xuất phiếu mượn cho đối tác</button> <button class="btn sm" id="sm_nhap" title="Nhập file phiếu mượn do đối tác gửi">Nhập phiếu mượn của đối tác</button> <label>Đến ngày <input type="date" id="sm_den" value="${den}"></label></header>
    <div class="pad muted" style="font-size:12.5px">Theo dõi chung: <b>phiếu nhập = nhận mượn</b>, <b>phiếu xuất = trả mượn</b> (BDMT ghi sổ) và <b>phiếu điều chỉnh độ khô</b> đi kèm (chênh ghi sổ – thực tế) → nhận − trả + điều chỉnh = lượng thực tế đối tác xác nhận. Định kỳ bấm <b>Lập phiếu bù trừ</b>: số dư đầu kỳ + nhận − trả = số dư cuối kỳ; dương là <b>HAK còn mượn</b>, âm là <b>HAK cho mượn</b>. Phiếu đã bù trừ không tính lại ở kỳ sau.</div>
    <div class="tw"><table class="g compact cdk"><thead><tr><th>Đối tác</th><th class="num">Số dư đầu kỳ<br>(lần bù trừ trước)</th><th class="num">Nhận mượn chưa bù trừ</th><th class="num">Trả mượn chưa bù trừ</th><th class="num">Điều chỉnh độ khô<br>(phiếu chênh lệch)</th><th class="num">Số dư hiện tại BDMT</th><th>Kết luận</th><th>Bù trừ gần nhất</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b>${esc(r.dt ? r.dt.ma : r.h.ma)}</b><br><span class="muted">${esc(r.h.ma)} · ${esc(r.dt ? r.dt.ten : r.h.ten)}</span></td>
      <td class="num">${f2(r.dau)}</td><td class="num">${f2(r.nhBD)}<br><span class="muted">${r.nNh} phiếu · ${f2(r.nhMT)} MT</span></td><td class="num">${f2(r.trBD)}<br><span class="muted">${r.nTr} phiếu · ${f2(r.trMT)} MT</span></td><td class="num ${sgn(r.dcBD)}">${r.nDc ? f2(r.dcBD) : ''}<br><span class="muted">${r.nDc ? r.nDc + ' phiếu' : ''}</span></td>
      <td class="num"><b>${f2(r.cuoi)}</b></td><td>${kl(r.cuoi)}</td>
      <td>${r.last ? `${dVN(r.last.den)}<br><span class="muted">${esc(ketLuan(r.last.cuoiKy))}</span>` : '<span class="muted">Chưa bù trừ</span>'}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-det="${esc(r.h.ma)}">${SM.open === r.h.ma ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm pri" data-bt="${esc(r.h.ma)}" ${r.moi.length ? '' : 'disabled title="Không có phiếu mới để bù trừ"'}>Lập phiếu bù trừ</button></td></tr>
      ${SM.open === r.h.ma ? `<tr><td colspan="8" style="background:var(--head);padding:12px">
        <div class="grid2"><div class="panel" style="margin:0"><header><h2>Phiếu chưa bù trừ</h2><span class="hint">${r.moi.length} phiếu</span></header><table class="g compact"><thead><tr><th>Ngày</th><th>Lô</th><th>Loại</th><th>Kho</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
          ${r.moi.map(p => { const v = vSo(p); return `<tr class="click" data-id="${esc(p.id)}"><td>${dVN(p.ngay)}</td><td>${esc(p.dot)}</td><td>${muonLbl(p, r.td)}${p.soCT && !p.chenhCua ? ' · ' + esc(p.soCT) : ''}</td><td>${esc(p.kho)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num ${sgn(v)}">${f2(v)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Không có.</td></tr>'}</tbody></table></div>
        <div class="panel" style="margin:0"><header><h2>Các phiếu bù trừ</h2></header><table class="g compact"><thead><tr><th>Đến ngày</th><th class="num">Đầu kỳ</th><th class="num">Nhận</th><th class="num">Trả</th><th class="num">Cuối kỳ</th><th>Kết luận</th><th></th></tr></thead><tbody>
          ${r.bts.slice().reverse().map((b, i) => `<tr><td>${dVN(b.den)}<br><span class="muted">${esc(b.nguoi || '')}</span></td><td class="num">${f2(b.dauKy)}</td><td class="num">${f2(b.nhBD)}</td><td class="num">${f2(b.trBD)}</td><td class="num"><b>${f2(b.cuoiKy)}</b></td><td>${esc(ketLuan(b.cuoiKy))}${b.soDoiTac != null ? `<br><span class="muted">đối tác xác nhận ${f2(b.soDoiTac)}</span>` : ''}</td><td style="white-space:nowrap"><button class="btn sm" data-btin="${esc(b.id)}">In</button>${i === 0 ? ` <button class="btn sm danger" data-btdel="${esc(b.id)}">Xóa</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có phiếu bù trừ.</td></tr>'}</tbody></table></div></div></td></tr>` : ''}`).join('')}
    </tbody></table></div></div>`;
  },
  bind() {
    sfBind('so-muon');
    $('#sm_den').onchange = e => { SM.den = e.target.value; render(); };
    { const a = $('#sm_xuat'); if (a) a.onclick = xuatPhieuMuon; const b = $('#sm_nhap'); if (b) b.onclick = nhapPhieuMuon; }
    document.querySelectorAll('[data-det]').forEach(b => b.onclick = () => { SM.open = SM.open === b.dataset.det ? '' : b.dataset.det; render(); });
    bindRowOpen();
    document.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => {
      const ht = b.dataset.bt, den = SM.den || todayISO(), r = smData(ht, den), dt = dtOfHt(ht);
      modal(`Phiếu bù trừ mượn ${dt ? dt.ma : ht} đến ${dVN(den)}`, `<div class="kv"><span>Số dư đầu kỳ${r.last ? ` (bù trừ ngày ${dVN(r.last.den)})` : ''}</span><b class="num">${f2(r.dau)} BDMT</b>
        <span>Nhận mượn (${r.nNh} phiếu, ${f2(r.nhMT)} MT)</span><b class="num">+ ${f2(r.nhBD)} BDMT</b>
        <span>Trả mượn (${r.nTr} phiếu, ${f2(r.trMT)} MT)</span><b class="num">− ${f2(r.trBD)} BDMT</b>
        <span>Số dư cuối kỳ</span><b class="num">${f2(r.cuoi)} BDMT</b><span>Kết luận</span><b>${esc(ketLuan(r.cuoi))}</b></div>
        <div class="form" style="margin-top:12px"><label for="bt_dt">Số đối tác xác nhận (BDMT)</label><input type="text" inputmode="decimal" id="bt_dt" placeholder="để trống nếu chưa đối chiếu"><label for="bt_gc">Ghi chú / số biên bản</label><input id="bt_gc"></div>
        <p class="muted">Phiếu bù trừ không làm thay đổi tồn kho; các phiếu trong kỳ được đánh dấu đã bù trừ, số dư cuối kỳ là số dư đầu kỳ lần sau.</p>`,
        [{ label: 'Hủy' }, { label: 'Lập phiếu bù trừ', cls: 'pri', fn: d => {
          if (chanKhoa(den, 'lập phiếu bù trừ')) return false;
          snapshotUndo(); S.buTruMuon = S.buTruMuon || [];
          const bt = { id: uid('BT'), ht, doiTac: dt ? dt.ma : '', tu: r.moi.length ? r.moi[0].ngay : den, den, dauKy: r.dau, nhMT: r.nhMT, nhBD: r.nhBD, trMT: r.trMT, trBD: r.trBD, cuoiKy: r.cuoi, soDoiTac: E.toNum(d.querySelector('#bt_dt').value), ghiChu: d.querySelector('#bt_gc').value.trim(), phieuIds: r.moi.map(p => p.id), nguoi: curUser(), luc: nowStr() };
          S.buTruMuon.push(bt); log('BU_TRU_MUON', null, `${bt.doiTac || ht} đến ${den}: đầu ${f2(bt.dauKy)} + nhận ${f2(bt.nhBD)} − trả ${f2(bt.trBD)} = ${f2(bt.cuoiKy)} → ${ketLuan(bt.cuoiKy)}`);
          save(); render(); toast('Đã lập phiếu bù trừ: ' + ketLuan(bt.cuoiKy));
        } }]);
    });
    document.querySelectorAll('[data-btdel]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xóa phiếu bù trừ', 'Xóa phiếu bù trừ gần nhất; các phiếu trong kỳ trở lại trạng thái chưa bù trừ. Lý do:'); if (!r) return;
      snapshotUndo(); const bt = S.buTruMuon.find(x => x.id === b.dataset.btdel); S.buTruMuon = S.buTruMuon.filter(x => x.id !== b.dataset.btdel);
      log('XOA_BU_TRU_MUON', null, `${bt ? bt.doiTac || bt.ht : ''} đến ${bt ? bt.den : ''}: ${r}`, { before: bt }); save(); render(); toast('Đã xóa phiếu bù trừ.');
    });
    document.querySelectorAll('[data-btin]').forEach(b => b.onclick = async () => {
      const bt = S.buTruMuon.find(x => x.id === b.dataset.btin); if (!bt) return;
      const pm = new Map(RP().map(p => [p.id, p])), ps = bt.phieuIds.map(id => pm.get(id)).filter(Boolean).sort((a, b2) => a.ngay.localeCompare(b2.ngay)), cty = company();
      const rows = [{ kind: 'sub', cells: ['', 'Số dư đầu kỳ', '', '', null, null, bt.dauKy] }].concat(ps.map(p => ({ cells: [dVN(p.ngay), muonLbl(p, false), p.kho, p.dot, p.mt, p.doKho, vSo(p)] })));
      rows.push({ kind: 'sub', cells: ['', 'Cộng nhận mượn', '', '', bt.nhMT, null, bt.nhBD] }, { kind: 'sub', cells: ['', 'Cộng trả mượn', '', '', bt.trMT, null, -bt.trBD] }, { kind: 'total', cells: ['', 'Số dư cuối kỳ – ' + ketLuan(bt.cuoiKy), '', '', null, null, bt.cuoiKy] });
      const m = { cty, unit: 'Đơn vị tính: tấn', signers: [['Đại diện HAK', cty.giamDoc], [`Đại diện ${bt.doiTac || 'đối tác'}`, ''], ['Người lập', cty.nguoiLap || bt.nguoi]], title: `BIÊN BẢN BÙ TRỪ MƯỢN DĂM – ${bt.doiTac || bt.ht}`, sub: [`Từ ngày ${dVN(bt.tu)} đến ngày ${dVN(bt.den)}`], landscape: false,
        note: `Phiếu nhập là nhận mượn (độ khô đối tác giao), phiếu xuất là trả mượn (độ khô HAK). Số dư dương: HAK còn mượn; âm: HAK cho mượn.${bt.soDoiTac != null ? ` Đối tác xác nhận ${f2(bt.soDoiTac)} BDMT.` : ''} ${bt.ghiChu || ''}`,
        cols: [{ h: 'Ngày', w: 11, a: 'c' }, { h: 'Diễn giải', w: 34, a: 'l' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 8, a: 'c' }, { h: 'MT', w: 12, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 9, a: 'r', f: 'n4' }, { h: 'BDMT (+ nhận / − trả)', w: 15, a: 'r', f: 'n2' }], rows };
      const html = reportHtml(m);
      if (NATIVE) { const p = await window.native.savePdf({ html, landscape: false, defaultName: `Bu_tru_muon_${bt.doiTac || bt.ht}_${bt.den}.pdf` }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); }
      else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
    });
  },
};
