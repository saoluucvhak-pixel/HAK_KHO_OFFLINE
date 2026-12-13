// Mô-đun: chot-kho. Build ghép vào app.js tại dấu «MODULE:chot-kho» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ===== CHỐT KHO (kiểm kê nhanh một kho, không đóng lô) – dùng sau mỗi tàu cho kho xuất bán =====
// Đưa tồn sổ của kho về đúng số thực tế đếm được tại cuối ngày chốt; phần chênh ghi thành phiếu "kết quả chốt kho" (hao hụt / thừa thật).
function tonKhoNgay(kho, ngay, boNhom) { const thm = E.thMap(S.tieuHao); let mt = 0, bd = 0; RP().filter(p => E.isActive(p) && p.kho === kho && p.ngay <= ngay && (!boNhom || p.chotKho !== boNhom)).forEach(p => { const c = E.calc(p, thm); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; }); return { mt, bd }; }
// Một lần chốt kho = số THỰC TẾ cố định (ckMT, ckBD) tại kho chốt (ckKho) cuối ngày chốt; nơi ghi kết quả = ckDich.
// ckDich khác kho chốt (VD chốt TS, ghi về HAKDN): phần chênh BDMT được CHUYỂN về kho đích (cặp phiếu TS ↔ HAKDN, như cân đối tàu cũ),
//   kho chốt về đúng thực tế, kho đích gánh phần chênh và được xác nhận khi kiểm kê / đóng lô kho đích.
// ckDich = kho chốt: phần chênh ghi ngay thành kết quả (thừa / hao hụt) tại kho chốt.
// Phần chênh MT còn lại (chênh cân – giám định, BDMT 0) luôn xử lý tại kho chốt.
// Số phiếu tự tính lại mỗi khi lưu, nên sửa phiếu trước ngày chốt thì kho chốt vẫn đúng bằng thực tế.
function nhomChot() { const m = new Map(); S.phieu.forEach(p => { if (!p.chotKho) return; const a = m.get(p.chotKho) || []; a.push(p); m.set(p.chotKho, a); }); return m; }
function syncChotKho() {
  let n0 = 0;
  nhomChot().forEach((g, id0) => {
    resolvedCache = null; dataVer++; // lần chốt trước đã đổi phiếu: tính lại tồn sổ, không dùng bản cache cũ
    const huy = g.some(p => p.deleted && !/^Chốt kho:/.test(p.deletedReason || '')), con = g.filter(p => !p.deleted);
    if (huy) { con.forEach(p => { if (!daKhoa(p.ngay) && !loDong(p.dot)) { p.deleted = true; p.deletedReason = 'Chốt kho: hủy cả lần chốt'; bump(p); n0++; } }); return; }
    const h = g.find(p => p.ckMT != null) || g[0]; if (h.ckMT == null) return;
    const kho = h.ckKho || h.kho, dich = h.ckDich || kho, ngay = h.ngay, dot = h.dot;
    if (daKhoa(ngay) || loDong(dot)) return;
    const so = tonKhoNgay(kho, ngay, id0), sg = v => (v >= 0 ? 'TT' : 'XK');
    const base = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: 'KQL', nguon: 'KQK', chotKho: id0, ckMT: h.ckMT, ckBD: h.ckBD, ckKho: kho, ckDich: dich, ckGc: h.ckGc || '', trangThai: 'THUC_TE', bdmtTay: true, doKhoTheo: 'TAY' };
    // Ghi các phiếu B (kho chốt), H (kho đích), M (MT) theo chênh cộng hiệu chỉnh aBD / aMT
    const escribe = (aBD, aMT) => {
      const dBD = h.ckBD - so.bd + aBD, dMT = h.ckMT - so.mt + aMT, mo = `Chốt kho ${kho} ${dVN(ngay)}: thực tế ${f2(h.ckMT)} MT / ${f2(h.ckBD)} BDMT − sổ ${f2(so.mt)} MT / ${f2(so.bd)} BDMT${h.ckGc ? ' – ' + h.ckGc : ''}`;
      let n = 0; const want = {};
      let mtDaChuyen = 0;
      if (Math.abs(dBD) >= 0.005) {
        if (dich !== kho) {
          const sd = tonKhoNgay(dich, ngay, id0), dk = sd.mt > 1 && sd.bd / sd.mt > 0.05 && sd.bd / sd.mt < 0.95 ? sd.bd / sd.mt : 0.47, m = Math.abs(dBD) / dk;
          mtDaChuyen = (dBD >= 0 ? 1 : -1) * m;
          want.B = Object.assign({ loai: sg(dBD), kho, mt: m, bdmt: Math.abs(dBD), doKho: dk, ghiChu: `${mo} → chênh ${f2(dBD)} BDMT chuyển ${dBD >= 0 ? 'từ' : 'về'} kho ${dich}` }, base);
          want.H = Object.assign({ loai: sg(-dBD), kho: dich, mt: m, bdmt: Math.abs(dBD), doKho: dk, ghiChu: `${mo} → kho ${dich} ${dBD >= 0 ? 'giao thêm' : 'nhận lại'} ${f2(Math.abs(dBD))} BDMT (độ khô ${f4(dk)}); xác nhận khi kiểm kê ${dich}` }, base);
        } else want.B = Object.assign({ loai: sg(dBD), kho, mt: 0, bdmt: Math.abs(dBD), doKho: null, ghiChu: `${mo} → BDMT ${dBD > 0 ? 'thừa' : 'hao hụt'} ${f2(Math.abs(dBD))}` }, base);
      }
      const mtCon = dMT - mtDaChuyen;
      if (Math.abs(mtCon) >= 0.005) want.M = Object.assign({ loai: sg(mtCon), kho, mt: Math.abs(mtCon), bdmt: 0, doKho: null, canBang: true, cbBD: 0, ghiChu: `${mo} → MT ${mtCon > 0 ? 'thừa' : 'thiếu'} ${f2(Math.abs(mtCon))} (chênh cân – giám định)` }, base);
      ['B', 'H', 'M'].forEach(k => {
        const cur = S.phieu.find(p => p.id === id0 + k), w = want[k];   // tra lại trong danh sách: phiếu vừa tạo ở vòng trước không có trong g
        if (!w) { if (cur && !cur.deleted) { cur.deleted = true; cur.deletedReason = 'Chốt kho: hết chênh'; bump(cur); n++; } return; }
        if (!cur) { S.phieu.push(Object.assign({ id: id0 + k, deleted: false, createdAt: nowStr(), createdBy: 'Chốt kho', version: 1 }, w)); n++; return; }
        const doi = cur.deleted || cur.loai !== w.loai || cur.kho !== w.kho || Math.abs((cur.mt || 0) - w.mt) >= 0.0005 || Math.abs((cur.bdmt || 0) - w.bdmt) >= 0.0005 || !!cur.canBang !== !!w.canBang;
        if (doi) { Object.assign(cur, w, { deleted: false }); delete cur.deletedReason; bump(cur); n++; }
      });
      return n;
    };
    // Sổ có tính cả phiếu của chính lần chốt (phiếu cặp có thể đổi BDMT các phiếu khác qua FIFO / bù) nên lặp đến khi khớp thực tế
    let aBD = 0, aMT = 0;
    for (let k = 0; k < 6; k++) {
      n0 += escribe(aBD, aMT);
      resolvedCache = null; dataVer++;
      const full = tonKhoNgay(kho, ngay), eBD = h.ckBD - full.bd, eMT = h.ckMT - full.mt;
      if (Math.abs(eBD) < 0.0005 && Math.abs(eMT) < 0.0005) break;
      aBD += eBD; aMT += eMT;
    }
  });
  if (n0) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n0;
}
// Kiểm tra trước khi chốt kho: kho cần chốt sau (cấu hình chotKhoTruoc, mặc định TS sau DQ) và hao hụt vận chuyển chưa lập phiếu
function chotKhoCanhBao(kho, lo, ngay) {
  const out = [], truoc = (cfg().chotKhoTruoc || { TS: ['DQ'] })[kho] || [];
  truoc.forEach(k => { if (!(S.chotDa || []).some(c => c.kho === k && c.lo === lo && c.ngay <= ngay)) out.push(`Kho <b>${esc(kho)}</b> chốt sau kho <b>${esc(k)}</b>, nhưng <b>${esc(k)}</b> chưa được chốt kho trong lô ${esc(lo)}.`); });
  const hh = vcDangCho().filter(x => x.kho === kho && x.lo === lo);
  if (hh.length) out.push(`Còn <b>${hh.length}</b> tháng hao hụt vận chuyển chưa lập phiếu (${hh.map(x => x.ym).join(', ')}), tổng <b>${f2(hh.reduce((a, x) => a + x.dm, 0))}</b> BDMT.`);
  return out;
}
function chotKho() {
  let ckAck = false; // cảnh báo trước khi chốt: bấm Ghi lần 2 để chốt tiếp
  const khos = S.danhMuc.kho.filter(k => k.active !== false).map(k => k.ma), loMo = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => l.ma), khoDf = cfg().khoTrungChuyen || khos[0];
  modal('Chốt kho (kiểm kê nhanh)', `<div class="msg ok" style="margin-bottom:10px">Dùng sau mỗi tàu cho kho xuất bán (thực tế thường bằng 0), hoặc khi kiểm kê một kho giữa kỳ. Phần mềm đưa tồn sổ của kho chốt về đúng số thực tế tại cuối ngày chốt. Phần chênh BDMT được <b>chuyển về kho nhà máy</b> (mặc định, như cân đối tàu cũ – xác nhận khi kiểm kê / đóng lô kho nhà máy) hoặc ghi ngay thành thừa / hao hụt tại kho chốt. Số phiếu tự tính lại khi sửa phiếu trước ngày chốt.</div><div class="form f2">
    <label for="ck_kho">Kho</label><select id="ck_kho">${khos.map(k => `<option ${k === khoDf ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <label for="ck_ngay">Ngày chốt</label><input type="date" id="ck_ngay" value="${todayISO()}">
    <label for="ck_dot">Lô</label><select id="ck_dot">${loMo.map(l => `<option>${esc(l)}</option>`).join('')}</select>
    <label>Tồn sổ cuối ngày</label><div id="ck_so" style="padding-top:7px">—</div>
    <label for="ck_mt">Thực tế MT</label><input id="ck_mt" inputmode="decimal" value="0">
    <label for="ck_bd">Thực tế BDMT</label><input id="ck_bd" inputmode="decimal" value="0">
    <label for="ck_dich">Ghi kết quả vào kho</label><div><select id="ck_dich" style="width:100%">${khos.map(k => `<option value="${esc(k)}" ${k === (cfg().khoNhaMay || khos[0]) ? 'selected' : ''}>${esc(k)}${k === cfg().khoNhaMay ? ' – chuyển về kho nhà máy' : ''}</option>`).join('')}</select><div class="muted" id="ck_dichm" style="font-size:12px;margin-top:3px"></div></div>
    <label for="ck_ld">Ghi chú</label><input id="ck_ld" placeholder="VD: chốt sau tàu ... ngày ...">
    <label for="ck_ng">Chứng từ / biên bản nguồn chênh</label><div><input id="ck_ng" style="width:100%" placeholder="Số chứng từ hoặc biên bản đối chiếu của khoản chênh (nếu có) – dùng để chặn ghi lại chênh đã điều chỉnh bằng DCAM"></div>
    <label></label><div class="muted" style="font-size:12.5px"><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="ck_khac"> Đây là khoản chênh khác, không phải khoản đã điều chỉnh bằng DCAM</label> – chỉ cần khi hệ thống báo trùng. <input id="ck_khac_ld" placeholder="Lý do xác nhận (bắt buộc khi tick)" style="width:100%;margin-top:4px"></div>
    <div class="full" id="ck_kq"></div><div class="full" id="ck_err"></div></div>`,
    [{ label: 'Hủy' }, { label: 'Ghi phiếu chốt kho', cls: 'pri', fn: d => {
      const g = id => d.querySelector(id), kho = g('#ck_kho').value, dich = g('#ck_dich').value, ngay = g('#ck_ngay').value, dot = g('#ck_dot').value, tmt = E.toNum(g('#ck_mt').value), tbd = E.toNum(g('#ck_bd').value), gc = g('#ck_ld').value.trim();
      const err = []; if (!ngay) err.push('Chưa chọn ngày.'); if (!dot) err.push('Chưa có lô đang mở.'); if (tmt == null || tbd == null) err.push('Nhập số thực tế MT và BDMT (0 nếu kho trống).');
      else if (tmt < 0 || tbd < 0) err.push('Số thực tế MT và BDMT không được âm.');
      else if (tbd > tmt + 0.005) err.push('BDMT thực tế không thể lớn hơn MT thực tế (độ khô > 100%).'); if (daKhoa(ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}.`);
      let dcamGoiY = null, dcamKhac = null; // chênh đã xử lý bằng DCAM nhận diện theo liên kết chứng từ; cùng số kg chỉ là gợi ý
      { const so0 = tonKhoNgay(kho, ngay), t = tbd == null ? null : E.dcamDoiChieuChenh(RP(), kho, dot, tbd - so0.bd, ngay, g('#ck_ng').value);
        if (t && t.chan) { const ld = g('#ck_khac_ld').value.trim(); if (!g('#ck_khac').checked) err.push(t.chan); else if (ld.length < 5) err.push('Đã tick "chênh khác DCAM": ghi lý do xác nhận (ít nhất 5 ký tự).'); else dcamKhac = { ma: t.ma, ld }; }
        if (t && t.goiY) dcamGoiY = t.goiY; }
      if (err.length) { g('#ck_err').innerHTML = `<div class="msg err">${err.map(esc).join('<br>')}</div>`; return false; }
      const pre = chotKhoCanhBao(kho, dot, ngay).concat(dcamGoiY ? [esc(dcamGoiY)] : []);
      if (pre.length && !ckAck) { ckAck = true; g('#ck_err').innerHTML = pre.map(m => `<div class="msg warn">${m}</div>`).join('') + '<div class="muted" style="font-size:12.5px">Bấm "Ghi phiếu chốt kho" lần nữa để chốt tiếp.</div>'; return false; }
      ckAck = false;
      (S.chotDa = S.chotDa || []).push({ kho, lo: dot, ngay, at: nowStr() }); // ghi nhận đã chốt kho trong lô (kể cả khi không có chênh)
      const so = tonKhoNgay(kho, ngay), dMT = tmt - so.mt, dBD = tbd - so.bd;
      if (Math.abs(dMT) < 0.005 && Math.abs(dBD) < 0.005) { save(); toast('Tồn sổ đã đúng bằng thực tế – không cần phiếu chốt.'); return; }
      snapshotUndo(); const id0 = uid('KQK');
      // phiếu giữ số thực tế; syncChotKho dựng / cập nhật các phiếu B (kho chốt), H (kho đích), M (MT)
      S.phieu.push({ id: id0 + 'M', loai: 'TT', ngay, ky: E.kyOf(ngay), dot, kho, mt: 0, bdmt: 0, doKho: null, canBang: true, cbBD: 0, hinhThuc: 'KQL', nguon: 'KQK', chotKho: id0, ckMT: tmt, ckBD: tbd, ckKho: kho, ckDich: dich, ckGc: gc, trangThai: 'THUC_TE', deleted: true, deletedReason: 'Chốt kho: hết chênh', bdmtTay: true, doKhoTheo: 'TAY', createdAt: nowStr(), createdBy: curUser(), version: 1 });
      const mo = `Chốt kho ${kho} ${dVN(ngay)}: thực tế ${f2(tmt)} MT / ${f2(tbd)} BDMT − sổ ${f2(so.mt)} MT / ${f2(so.bd)} BDMT${dich !== kho ? ' – chênh BDMT chuyển về ' + dich : ''}${gc ? ' – ' + gc : ''}`;
      log('CHOT_KHO', id0, mo + ` → chênh ${f2(dMT)} MT / ${f2(dBD)} BDMT`);
      if (dcamKhac) log('CHENH_KHAC_DCAM', id0, `Xác nhận chênh khác khoản đã điều chỉnh bằng DCAM ${dcamKhac.ma.join(', ')} (nguồn "${g('#ck_ng').value.trim()}"): ${dcamKhac.ld}`);
      save(); render();
      toast(`Đã chốt kho ${kho}: chênh ${f2(dMT)} MT / ${f2(dBD)} BDMT.`);
    } }]);
  const d = document.querySelector('dialog[open]'); d.style.width = 'min(820px,96vw)';
  const up = () => { const so = tonKhoNgay(d.querySelector('#ck_kho').value, d.querySelector('#ck_ngay').value), tmt = E.toNum(d.querySelector('#ck_mt').value) || 0, tbd = E.toNum(d.querySelector('#ck_bd').value) || 0;
    d.querySelector('#ck_so').innerHTML = `<b>${f2(so.mt)}</b> MT · <b>${f2(so.bd)}</b> BDMT${so.mt > 0.005 && so.bd > 0 ? ` (độ khô ${f4(so.bd / so.mt)})` : ''}`;
    d.querySelector('#ck_kq').innerHTML = `<div class="msg ${Math.abs(tmt - so.mt) < 0.005 && Math.abs(tbd - so.bd) < 0.005 ? 'ok' : 'warn'}">Kết quả chốt: <b>${f2(tmt - so.mt)} MT</b> · <b>${f2(tbd - so.bd)} BDMT</b> (âm = hao hụt / thiếu, dương = thừa).</div>`; };
  const up2 = () => { const k = d.querySelector('#ck_kho').value, t = d.querySelector('#ck_dich').value; d.querySelector('#ck_dichm').textContent = t === k ? `Kết quả ghi ngay tại ${k} (thừa / hao hụt của ${k}).` : `Chênh BDMT chuyển về ${t} (như cân đối tàu cũ): ${k} về đúng thực tế, ${t} gánh phần chênh và xác nhận khi kiểm kê ${t}. Chênh MT (cân – giám định) xử lý tại ${k}.`; };
  ['#ck_kho', '#ck_ngay', '#ck_mt', '#ck_bd', '#ck_dich'].forEach(id => { d.querySelector(id).addEventListener('input', up); d.querySelector(id).addEventListener('change', up); d.querySelector(id).addEventListener('change', up2); }); up(); up2();
}
// Độ khô quy đổi cho phiếu kết quả lô: độ khô kiểm kê nếu hợp lệ; không có thì tỷ lệ sổ BDMT / MT, chỉ khi cả hai dương và trong (0, 1)
// (tồn sổ âm từng cho tỷ lệ âm → phiếu MT âm); cuối cùng mới dùng 0,47 như trước.
function dkKetQuaLo(r) {
  if (r.dk > 0 && r.dk < 1) return r.dk;
  const tl = r.smt > 0 && r.sbd > 0 ? r.sbd / r.smt : null;
  return tl > 0 && tl < 1 ? tl : 0.47;
}
// Tính lại kết quả lô đã đóng, giữ nguyên số thực tế đã kiểm kê (dùng khi số liệu trong lô được sửa / dọn sau khi đóng)
function tinhLaiKetQuaLo(ma, lyDo) {
  { const l0 = loOf(ma); if (l0 && l0.luuTru) return toast(`Lô ${ma} đã lưu trữ – Khôi phục lô trước.`); }
  const lo = loOf(ma); if (!lo || lo.trangThai !== 'DONG' || !lo.kiemKe) return toast('Lô chưa đóng hoặc không có số kiểm kê.');
  const kk = lo.kiemKe; if (daKhoa(kk.ngay)) return toast('Ngày kiểm kê thuộc kỳ đã khóa sổ.');
  { const ls = loSauDaChot(kk); if (ls) return toastLong(`Không tính lại được kết quả lô ${ma}: lô kế tiếp ${ls.ma} (nhận tồn đầu từ kiểm kê lô ${ma}) đã ${ls.luuTru ? 'lưu trữ' : 'đóng'}. Mở lại lô ${ls.ma} trước, nếu không tồn đầu lô ${ls.ma} sẽ bị xóa khỏi số liệu đã chốt.`, 'warn'); }
  snapshotUndo();
  const kqTruoc = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma).reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
  const bo = S.phieu.filter(p => !p.deleted && ((p.nguon === 'KQL' && p.kqlLo === ma) || (p.nguon === 'TON_DAU' && ((p.loai === 'XK' && p.dot === ma) || (p.loai === 'TT' && p.dot === kk.loSau && p.ngay === kk.ngay && /từ kiểm kê lô/.test(p.ghiChu || ''))))));
  bo.forEach(p => { p.deleted = true; p.deletedReason = 'Tính lại kết quả lô ' + ma + ': ' + lyDo; bump(p); });
  lo.trangThai = 'MO'; log('MO_LAI_LO', null, `Lô ${ma}: mở lại để tính lại kết quả – ${lyDo}`);
  donCanDoiCu(); resolvedCache = null; issuesCache = null; dataVer++; syncDieuChinh();
  const list = RP(), thm = E.thMap(S.tieuHao);
  const rows = kk.rows.map(r => { let mt = 0, bd = 0; list.filter(p => E.isActive(p) && p.dot === ma && p.kho === r.kho && p.ngay <= kk.ngay).forEach(p => { const c = E.calc(p, thm); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; }); return Object.assign({}, r, { sbd: bd, smt: mt }); });
  for (const r of rows) { const diff = r.bd - r.sbd, dk = dkKetQuaLo(r); if (Math.abs(diff) < 0.005) continue;
    S.phieu.push({ id: uid('KQL'), loai: diff >= 0 ? 'TT' : 'XK', ngay: kk.ngay, ky: E.kyOf(kk.ngay), dot: ma, hinhThuc: 'KQL', kho: r.kho, mt: Math.abs(diff) / dk, doKho: dk, bdmt: Math.abs(diff), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'KQL', kqlLo: ma, trangThai: 'THUC_TE', deleted: false, ghiChu: `Kết quả lô ${ma} kho ${r.kho}: thực tế ${f2(r.bd)} − sổ ${f2(r.sbd)} = ${f2(diff)} BDMT (tính lại). ${r.gt || ''}`, createdAt: nowStr(), createdBy: curUser(), version: 1 }); }
  lo.kiemKe = Object.assign({}, kk, { rows: rows.map(r => ({ kho: r.kho, bd: r.bd, dk: r.dk, gt: r.gt, sbd: r.sbd })) }); lo.trangThai = 'KIEM_KE';
  finalizeLo(ma); save(); render();
  const kqSau = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma).reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
  modal('Đã tính lại kết quả lô ' + ma, `<p>Kết quả lô (thực tế − sổ): <b>${f2(kqTruoc)}</b> → <b>${f2(kqSau)}</b> BDMT. Số thực tế kiểm kê và tồn đầu lô ${esc(kk.loSau)} giữ nguyên.</p>`, [{ label: 'Đóng', cls: 'pri' }]);
}
