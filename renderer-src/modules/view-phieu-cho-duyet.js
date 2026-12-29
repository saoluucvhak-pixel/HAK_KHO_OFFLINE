// Mô-đun: view-phieu-cho-duyet. Build ghép vào app.js tại dấu «MODULE:view-phieu-cho-duyet» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Phiếu chờ duyệt ----------
// Lý do không hoàn tất đóng lô được (null = được): lô sau đã đóng / đang chờ duyệt đóng / đã lưu trữ – không đổ tồn đầu vào lô đã chốt; ngày kiểm kê thuộc kỳ đã khóa sổ
function chanHoanTatLo(lo) {
  const kk = lo && lo.kiemKe; if (!kk) return 'Lô chưa có số kiểm kê.';
  if (kk.ngay && daKhoa(kk.ngay)) return `Ngày kiểm kê ${dVN(kk.ngay)} thuộc kỳ đã khóa sổ – mở khóa sổ trước khi hoàn tất đóng lô ${lo.ma}.`;
  const ls = kk.loSau && kk.loSau !== lo.ma ? loOf(kk.loSau) : null;
  if (ls && (ls.trangThai === 'DONG' || ls.trangThai === 'KIEM_KE' || ls.luuTru)) return `Không hoàn tất đóng lô ${lo.ma} được: lô kế tiếp ${ls.ma} ${loSauTrangThai(ls)}, không đổ thêm tồn đầu vào lô này. Mở lại lô ${ls.ma}, hoặc kiểm kê lại lô ${lo.ma} với lô kế tiếp đang mở.`;
  return null;
}
function finalizeLo(ma) {
  const lo = loOf(ma); if (!lo || !lo.kiemKe) return false;
  { const ly = chanHoanTatLo(lo); if (ly) { toastLong(ly, 'warn'); return false; } }
  const kq = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma);
  if (kq.some(p => p.trangThai !== 'THUC_TE')) return;
  syncHHPhieu({ lo: ma }); // trước khi khóa: hao hụt vận chuyển của các phiếu xuất trong lô được đồng bộ
  const kk = lo.kiemKe, loSau = kk.loSau;
  if (!loOf(loSau)) S.danhMuc.lo.push({ ma: loSau, ten: 'Lô ' + loSau, ngayMo: kk.ngay, trangThai: 'MO' });
  for (const r of kk.rows) {
    if (!(r.bd > 0.005)) continue;
    const mt = r.dk ? r.bd / r.dk : 0, base = { ngay: kk.ngay, ky: E.kyOf(kk.ngay), kho: r.kho, mt, doKho: r.dk, bdmt: r.bd, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'TON_DAU', trangThai: 'THUC_TE', deleted: false, createdAt: nowStr(), createdBy: curUser(), version: 1 };
    const x = Object.assign({ id: uid('XK'), loai: 'XK', dot: ma, hinhThuc: 'CHUYEN_LO', ghiChu: `Chuyển tồn kiểm kê kho ${r.kho} sang lô ${loSau}` }, base);
    const n = Object.assign({ id: uid('TT'), loai: 'TT', dot: loSau, hinhThuc: 'TON_DAU', ghiChu: `Tồn đầu lô ${loSau} từ kiểm kê lô ${ma}`, pairId: x.id }, base);
    x.pairId = n.id; S.phieu.push(x, n);
  }
  { dataVer++; resolvedCache = null; issuesCache = null; const thm = E.thMap(S.tieuHao), du = new Map();
    RP().filter(p => E.isActive(p) && p.dot === ma && p.ngay <= kk.ngay).forEach(p => { const c = E.calc(p, thm); du.set(p.kho, (du.get(p.kho) || 0) + c.nMT + c.sMT - c.xMT); });
    du.forEach((m, kho) => { if (Math.abs(m) < 0.005) return; S.phieu.push({ id: uid('KQL'), loai: m > 0 ? 'XK' : 'TT', ngay: kk.ngay, ky: E.kyOf(kk.ngay), dot: ma, kho, hinhThuc: 'KQL', nguon: 'KQL', kqlLo: ma, mt: Math.abs(m), bdmt: 0, doKho: null, canBang: true, cbBD: 0, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu: `Đóng lô ${ma} kho ${kho}: MT còn lại ${f2(m)} (chênh cân – giám định, BDMT 0) đưa về 0`, createdAt: nowStr(), createdBy: curUser(), version: 1 }); }); }
  // khóa lô TRƯỚC khi đồng bộ: kết quả lô đã tính theo tồn sổ lúc kiểm kê, đồng bộ (chốt kho, chênh lệch…) không được sửa phiếu của lô này nữa – chỉ đồng bộ lô kế tiếp với phiếu tồn đầu mới
  lo.trangThai = 'DONG'; lo.ngayDong = kk.ngay; lo.dongBoi = curUser(); dataVer++; resolvedCache = null; issuesCache = null;
  syncDieuChinh();
  log('DONG_LO', null, `Đóng lô ${ma} ngày ${dVN(kk.ngay)}, chuyển tồn kiểm kê sang lô ${loSau}`);
  toast(`Đã đóng lô ${ma}. Tồn kiểm kê đã chuyển sang lô ${loSau}.`);
}
VIEWS['duyet'] = {
  html() {
    const ps = RP().filter(p => !p.deleted && p.trangThai === 'CHO_DUYET').sort((a, b) => a.ngay.localeCompare(b.ngay));
    return `<div class="panel"><header><h2>Phiếu chờ duyệt</h2><span class="hint">Điều chỉnh (DC), cân đối trung chuyển (CĐTC), kết quả lô. Tài khoản hiện tại <b>${esc(curUserTen())}</b>.</span></header>
    <div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Phiếu</th><th>Kho</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th>Lý do / diễn giải</th><th>Người tạo</th><th></th></tr></thead><tbody>
    ${ps.map(p => `<tr><td>${dVN(p.ngay)}</td><td><b>${LOAI[p.loai]}</b> ${esc(p.hinhThuc)}<br><span class="muted">${esc(htTen(p.hinhThuc))}</span></td><td>${esc(p.kho)}</td><td>${esc(p.dot)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(E.effBdmt(p))}</td>
      <td class="wrap">${esc([p.lyDo, p.thamChieu, p.ghiChu].filter(Boolean).join(' · '))}</td><td>${esc(p.createdBy || '')}</td>
      <td style="white-space:nowrap"><button class="btn sm pri" data-ok="${esc(p.id)}">Duyệt</button> <button class="btn sm" data-back="${esc(p.id)}">Trả lại</button> <button class="btn sm" data-open="${esc(p.id)}">Mở</button></td></tr>`).join('') || '<tr><td colspan="10" class="empty">Không có phiếu chờ duyệt.</td></tr>'}
    </tbody></table></div></div>`;
  },
  bind() {
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => editPhieu(b.dataset.open));
    document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => {
      const p = S.phieu.find(x => x.id === b.dataset.ok); if (!p) return;
      // Phiếu kết quả lô: duyệt xong là hoàn tất đóng lô – chặn ngay từ đầu nếu lô kế tiếp đã đóng / chờ duyệt / lưu trữ hoặc kỳ kiểm kê đã khóa.
      if (p.nguon === 'KQL') { const lo = loOf(p.kqlLo), ly = lo && lo.kiemKe ? chanHoanTatLo(lo) : null; if (ly) return toastLong(ly, 'warn'); }
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p));
      p.trangThai = 'THUC_TE'; p.duyetBoi = curUser(); p.duyetLuc = nowStr(); bump(p); log('DUYET', p.id, `${p.hinhThuc} ${f2(p.mt)} MT – duyệt bởi ${curUser()}`, { before });
      if (p.nguon === 'KQL') finalizeLo(p.kqlLo);
      if (p.nguon === 'DAO') { const o = S.phieu.find(x => x.id === p.daoCua); if (o) clearCanDoiMarks(o); if (o) { o.daHuy = true; o.phieuDaoId = p.id; o.lyDoHuy = p.lyDo; bump(o); log('HUY_BANG_PHIEU_DAO', o.id, p.lyDo || ''); } }
      save(); render(); toast('Đã duyệt và ghi sổ.');
    });
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = async () => {
      const p = S.phieu.find(x => x.id === b.dataset.back); if (!p) return;
      // Q-1: trả lại = xóa mềm phiếu DAO / CDTC / KQL -> phải qua cùng cửa khóa sổ / lô đóng như các luồng xóa khác
      if (['DAO', 'CDTC', 'KQL'].includes(p.nguon)) {
        const bi = p.nguon === 'KQL' ? S.phieu.filter(x => !x.deleted && x.nguon === 'KQL' && x.kqlLo === p.kqlLo).concat(p) : [p];
        if (bi.some(x => daKhoa(x.ngay))) return toast(`Không trả lại được: phiếu ngày ${dVN(p.ngay)} thuộc kỳ đã khóa sổ (đến ${dVN(khoaDen())}) – mở khóa sổ nếu cần.`);
        if (bi.some(x => loDong(x.dot))) return toast(`Không trả lại được: lô ${p.dot} đã đóng – mở lại lô trước.`);
      }
      const r = await confirmReason('Trả lại phiếu', 'Lý do trả lại:'); if (!r) return;
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p));
      p.trangThai = 'NHAP'; bump(p); log('TRA_LAI', p.id, r, { before });
      if (p.nguon === 'DAO') { p.deleted = true; p.deletedReason = 'Phiếu đảo bị trả lại: ' + r; }
      if (p.nguon === 'CDTC') { clearCanDoiMarks(p); p.deleted = true; p.deletedReason = 'Trả lại: ' + r; }
      if (p.nguon === 'KQL') { const lo = loOf(p.kqlLo); if (lo && lo.trangThai === 'KIEM_KE') { S.phieu.filter(x => !x.deleted && x.nguon === 'KQL' && x.kqlLo === p.kqlLo).forEach(x => { x.deleted = true; x.deletedReason = 'Trả lại đóng lô: ' + r; }); lo.trangThai = 'MO'; log('MO_LAI_LO', null, `Lô ${p.kqlLo}: trả lại đóng lô – ${r}`); } }
      save(); render(); toast('Đã trả lại phiếu.');
    });
  },
};
