// Mô-đun: view-danh-gia-lai. Build ghép vào app.js tại dấu «MODULE:view-danh-gia-lai» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Đánh giá lại độ khô tồn kho (DGL) cuối tháng ----------
const DG = { thang: '' };
const endOfMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const prevMonth = () => { const d = new Date(); d.setDate(0); return d.toISOString().slice(0, 7); };
function dglRows(ym) {
  const den = endOfMonth(ym), c = cfg(), list = RP();
  return S.danhMuc.kho.filter(k => k.active).map(k => {
    const t = E.tonKho(list, S.tieuHao, k.ma, den);
    const done = S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglRole === 'MAIN' && p.dglKho === k.ma && p.dglThang === ym);
    return { kho: k.ma, ten: k.ten, nm: k.ma === c.khoNhaMay, mt: t.mt, bd: t.bd, dk: t.mt > 0.005 ? t.bd / t.mt : null, done: done[0] || null };
  }).sort((a, b) => (a.nm - b.nm) || a.kho.localeCompare(b.kho)); // kho nhà máy làm sau cùng
}
// Số của từng phiếu DGL đã ghi: (A) tồn tại lần đánh giá = số đã ghi, giữ nguyên; (B) tồn theo sổ hiện tại đến ngày đánh giá; (C) số tính lại theo độ khô giám định (chưa ghi sổ).
// Nguồn chung của màn Cân đối kho định kỳ và báo cáo (xem trước / Excel / PDF). Đơn vị tấn; chứng từ lùi ngày = phát sinh sau thời điểm ghi DGL nhưng ngày ≤ ngày đánh giá.
function dglBaoCao(ym, khoLoc) {
  const den = endOfMonth(ym), list = RP(), sg = p => (p.loai === 'XK' ? -1 : 1);
  // createdAt / luc lưu dạng chữ: "HH:MM:SS d/m/yyyy" (bản cũ), "dd/mm/yyyy HH:mm:ss" hoặc ISO; so chuỗi trực tiếp sai thứ tự (so giờ trước ngày)
  const mocTG = s => { const x = String(s || '').trim(); let m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(x))) return +new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if ((m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?,?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(x))) return +new Date(+m[6], m[5] - 1, +m[4], +m[1], +m[2], +(m[3] || 0));
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(x))) return +new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return NaN; };
  const sauMoc = (a, ghi) => { const x = mocTG(a), y = mocTG(ghi); return isNaN(x) || isNaN(y) ? String(a) > String(ghi) : x > y; };
  return S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglRole === 'MAIN' && p.dglThang === ym && (!khoLoc || (p.dglKho || p.kho) === khoLoc)).map(d => {
    const kho = d.dglKho || d.kho, now = E.tonKho(list, S.tieuHao, kho, den), ghi = d.createdAt || '';
    let g = d.dglGhi && d.dglGhi.mtSau != null ? d.dglGhi : null, suy = false;
    if (!g) { // phiếu DGL lập trước bản 3.1.77 chưa lưu số lúc ghi: dựng lại từ các phiếu đã có đến thời điểm ghi
      const l0 = list.filter(p => p.id === d.id || p.id === d.pairId || !p.createdAt || !ghi || !sauMoc(p.createdAt, ghi)), t0 = E.tonKho(l0, S.tieuHao, kho, den);
      g = { mtSau: t0.mt, bdSau: t0.bd, luc: ghi }; suy = true;
    }
    const lui = ghi ? list.filter(p => E.isActive(p) && p.kho === kho && p.ngay <= den && p.nguon !== 'DGL' && p.createdAt && sauMoc(p.createdAt, ghi)).map(p => ({ id: p.id, soCT: p.soCT || '', ngay: p.ngay, mt: sg(p) * (p.mt || 0), bd: sg(p) * (E.effBdmt(p) || 0) })) : [];
    const dMT = now.mt - g.mtSau, dBD = now.bd - g.bdSau, tinhLai = d.dglDk > 0 ? now.bd / d.dglDk : null;
    return { d, kho, dot: d.dot || '', dk: d.dglDk, mtGhi: sg(d) * (d.mt || 0), mtSau: g.mtSau, bdSau: g.bdSau, mtNow: now.mt, bdNow: now.bd, dMT, dBD, lui, suy, luc: g.luc || ghi,
      canDanhGiaLai: Math.abs(dMT) >= 0.005 || Math.abs(dBD) >= 0.005, tinhLai, chenhTinhLai: tinhLai == null ? null : tinhLai - now.mt };
  });
}
function dglLoBiKhoa(phieuCu, loMoi) {
  return [...new Set(phieuCu.map(p => p.dot).concat(loMoi))].find(lo => lo && loDong(lo));
}
VIEWS['danh-gia'] = {
  html() {
    const ym = DG.thang || prevMonth(), den = endOfMonth(ym), c = cfg(), rows = dglRows(ym);
    const kd = khoaDen(), ymEnd = (() => { const [yy, mm] = ym.split('-').map(Number); return new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10); })();
    const ksPanel = `<div class="panel"><header><h2>Khóa sổ</h2><span class="hint">${kd ? `Đã khóa đến hết ngày <b>${dVN(kd)}</b>` : 'Chưa khóa sổ kỳ nào'}</span>
      <button class="btn sm pri" id="ks_khoa" data-den="${ymEnd}" ${kd && kd >= ymEnd ? 'disabled' : ''}>Khóa sổ đến hết ${ym.slice(5)}/${ym.slice(0, 4)}</button>${kd ? '<button class="btn sm danger" id="ks_mo">Mở khóa…</button>' : ''}</header>
      <div class="pad muted" style="font-size:12.5px">Làm sau khi cân đối kho định kỳ và in báo cáo tháng. Phiếu có ngày ≤ ngày khóa không thêm / sửa / hủy được; không nhập phiếu cân, không lập cân đối, bù trừ, kiểm kê vào kỳ đã khóa. Mở khóa phải ghi lý do và được ghi nhật ký.</div></div>`;
    return ksPanel + `<div class="panel"><header><h2>Cân đối kho định kỳ (đánh giá lại độ khô tồn)</h2><label>Tháng <input type="month" id="dg_m" value="${ym}"></label></header>
    <div class="pad muted" style="font-size:13px">Đánh giá ngày ${dVN(den)}: <b>giữ nguyên BDMT tồn</b>, MT đánh giá = BDMT tồn ÷ độ khô giám định; chênh lệch MT (BDMT = 0) ghi ở kho được đánh giá và kho nhà máy <b>${esc(c.khoNhaMay)}</b> nhận phần đối ứng. Tồn sau đánh giá mang độ khô giám định; các phiếu xuất sau đó tính bình quân từ mức này. Kho nhà máy nên đánh giá sau cùng.</div>
    <div class="tw"><table class="g compact cdk"><thead><tr><th>Kho</th><th class="num">Tồn sổ MT</th><th class="num">Tồn sổ BDMT</th><th class="num">Độ khô sổ</th><th class="num">Độ khô giám định</th><th class="num">MT đánh giá</th><th class="num">Chênh lệch MT</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr data-k="${esc(r.kho)}"><td><b>${esc(r.kho)}</b>${r.nm ? ' <span class="tag">nhà máy</span>' : ''}<br><span class="muted">${esc(r.ten)}</span></td><td class="num">${f2(r.mt)}</td><td class="num">${f2(r.bd)}</td><td class="num">${f4(r.dk)}</td>
      <td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" class="dg_dk" style="width:96px" value="${r.done ? r.done.dglDk : ''}" placeholder="0,xxxx" ${r.bd < 0.005 ? 'disabled' : ''}></td>
      <td class="num dg_mt">—</td><td class="num dg_cl">—</td><td>${r.done ? `<span class="muted">Đã đánh giá (${f2((r.done.loai === 'XK' ? -1 : 1) * r.done.mt)} MT)</span>${(() => { const t = dglBaoCao(ym, r.kho)[0]; return t && t.canDanhGiaLai ? `<br><span class="lv CAO">Cần đánh giá lại</span> <span class="muted" style="font-size:12px">Sổ hiện tại ${f2(t.mtNow)} MT / ${f2(t.bdNow)} BDMT, lúc ghi ${f2(t.mtSau)} MT / ${f2(t.bdSau)} BDMT (đổi ${t.dMT > 0 ? '+' : ''}${f2(t.dMT)} MT / ${t.dBD > 0 ? '+' : ''}${f2(t.dBD)} BDMT${t.lui.length ? `, ${t.lui.length} chứng từ lùi ngày` : ''}). Số tính lại theo độ khô giám định ${f2(t.tinhLai)} MT chưa ghi sổ.</span>` : ''; })()}` : r.bd < 0.005 ? `<span class="muted">${r.bd < -0.005 ? 'Tồn BDMT âm – xử lý trước khi đánh giá' : 'Không có tồn'}</span>` : '<span class="lv THAP">Chưa đánh giá</span>'}</td>
      <td><button class="btn sm pri dg_go" ${r.bd < 0.005 ? 'disabled' : ''}>${r.done ? 'Đánh giá lại' : 'Ghi phiếu DGL'}</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
  },
  bind() {
    const kb = $('#ks_khoa'); if (kb) kb.onclick = () => { const den = kb.dataset.den, ct = ksChuaTinh(den);
      const canhCT = ct.length ? `<div class="msg warn"><b>${ct.length} phiếu tự tính chưa có độ khô</b> trong kỳ sẽ khóa (sau khi khóa vẫn trống độ khô, không cố định được): ${ct.slice(0, 10).map(p => `${esc(p.soCT || p.id)} (${LOAI[p.loai]} kho ${esc(p.kho)}, ${dVN(p.ngay)})`).join('; ')}${ct.length > 10 ? '…' : ''}. Nên xử lý (nhập độ khô / tiêu hao) trước khi khóa sổ.</div>` : '';
      modal('Khóa sổ', `<p>Khóa sổ đến hết ngày <b>${dVN(den)}</b>. Sau khi khóa, mọi phiếu ngày ≤ ${dVN(den)} chỉ xem được.</p>${canhCT}<p class="muted">Nên làm sau khi đã cân đối kho định kỳ, bù trừ mượn và in báo cáo tháng.</p>`, [{ label: 'Hủy' }, { label: 'Khóa sổ', cls: 'pri', fn: () => {
        snapshotUndo(); const ks = S.khoaSo || { den: '', lichSu: [] }; ks.lichSu = ks.lichSu || []; ks.lichSu.push({ loai: 'KHOA', tu: ks.den || '', den, nguoi: curUser(), luc: nowStr() }); const nCD = ksCoDinh(den); ks.den = den; ks.coDinh = true; S.khoaSo = ks;
        log('KHOA_SO', null, `Khóa sổ đến ${den}${nCD ? `; cố định độ khô ${nCD} phiếu tự tính` : ''}`); save(); render(); toast(`Đã khóa sổ đến ${dVN(den)}${nCD ? ` – cố định độ khô ${nCD} phiếu tự tính` : ''}.`); } }]); };
    const mb = $('#ks_mo'); if (mb) mb.onclick = async () => (await chiAdmin('Mở khóa sổ')) && modal('Mở khóa sổ', `<div class="form"><label for="ks_den">Khóa lại đến ngày</label><input type="date" id="ks_den" value=""><label></label><span class="muted">Để trống = mở toàn bộ. Chỉ chọn được ngày trước ngày khóa hiện tại (${dVN(khoaDen())}).</span><label for="ks_ld">Lý do mở khóa</label><input id="ks_ld" placeholder="Bắt buộc"></div>`, [{ label: 'Hủy' }, { label: 'Mở khóa', cls: 'danger', fn: d => {
      const den = d.querySelector('#ks_den').value, ld = d.querySelector('#ks_ld').value.trim();
      if (!ld) { toast('Phải ghi lý do mở khóa.'); return false; } if (den && den >= khoaDen()) { toast('Ngày khóa mới phải trước ngày khóa hiện tại.'); return false; }
      { const lt = (S.luuTru || []).slice().sort((a, b) => b.ngayDong.localeCompare(a.ngayDong))[0]; // kỳ của lô đã lưu trữ phải luôn khóa: phiếu đã tách ra tệp, tổng theo tháng đã chốt
        if (lt && (!den || den < lt.ngayDong)) { toastLong(`Lô ${lt.lo} đã lưu trữ (đóng ngày ${dVN(lt.ngayDong)}) nên không mở khóa trước ngày này được. Chọn ngày khóa từ ${dVN(lt.ngayDong)} trở đi, hoặc Khôi phục lô trước (Cài đặt & sao lưu → Lưu trữ).`, 'warn'); return false; } }
      snapshotUndo(); const ks = S.khoaSo; ks.lichSu = ks.lichSu || []; ks.lichSu.push({ loai: 'MO', tu: ks.den, den, lyDo: ld, nguoi: curUser(), luc: nowStr() }); ks.den = den; const nMo = ksBoCoDinh(den); if (nMo) syncDieuChinh();
      log('MO_KHOA_SO', null, `Mở khóa sổ ${ks.lichSu[ks.lichSu.length - 1].tu} → ${den || 'không khóa'}: ${ld}${nMo ? `; ${nMo} phiếu trở lại tự tính độ khô` : ''}`); save(); render(); toast(den ? `Đã lùi ngày khóa về ${dVN(den)}.` : 'Đã mở khóa toàn bộ.'); } }]);
    const ym = DG.thang || prevMonth(), den = endOfMonth(ym), c = cfg();
    $('#dg_m').onchange = e => { DG.thang = e.target.value; render(); };
    document.querySelectorAll('tr[data-k]').forEach(tr => {
      const r = dglRows(ym).find(x => x.kho === tr.dataset.k), inp = tr.querySelector('.dg_dk');
      const calc = () => {
        const v = E.toNum(inp.value);
        // nếu đã có DGL tháng này thì tồn sổ đang tính cả phiếu đó → trừ ra để tính lại từ tồn trước đánh giá
        const base = r.done ? r.mt - (r.done.loai === 'XK' ? -1 : 1) * r.done.mt : r.mt;
        if (!v || v <= 0 || v >= 1) { tr.querySelector('.dg_mt').textContent = '—'; tr.querySelector('.dg_cl').textContent = '—'; return null; }
        const mtDg = r.bd / v, cl = mtDg - base;
        tr.querySelector('.dg_mt').textContent = f2(mtDg); tr.querySelector('.dg_cl').innerHTML = `<b class="${sgn(cl)}">${f2(cl)}</b>`;
        return { v, mtDg, cl, base };
      };
      inp.addEventListener('input', calc); calc();
      tr.querySelector('.dg_go').onclick = () => {
        const x = calc(); if (!x) return toast('Nhập độ khô giám định trong khoảng 0–1.');
        // lô nhập chưa có độ khô: sổ chưa tính BDMT của lô đó nên MT đánh giá (BDMT ÷ độ khô) sẽ thiếu và Tồn kho theo lô lệch sổ
        { const cho = RP().filter(p => E.isActive(p) && p.kho === r.kho && p.ngay <= den && p.loai !== 'XK' && p.nguon !== 'DAO' && !p.canBang && p.hinhThuc !== 'DGL' && (p.mt > 0 || p.klGo > 0) && p.doKho == null && p.bdmt == null);
          if (cho.length) return toastLong(`Kho ${r.kho} còn ${cho.length} phiếu nhập chưa có độ khô đến ${dVN(den)} (VD ${cho[0].soCT || dVN(cho[0].ngay)}). Bổ sung độ khô các phiếu này trước khi đánh giá lại.`, 'warn'); }
        const off = r.kho !== c.khoNhaMay;
        modal(`Đánh giá lại kho ${r.kho} – tháng ${ym.slice(5)}/${ym.slice(0, 4)}`, `<div class="kv"><span>Tồn BDMT (giữ nguyên)</span><b class="num">${f2(r.bd)}</b><span>Tồn sổ MT</span><b class="num">${f2(x.base)}</b><span>Độ khô giám định</span><b class="num">${f4(x.v)}</b><span>MT đánh giá</span><b class="num">${f2(x.mtDg)}</b><span>Chênh lệch MT</span><b class="num ${sgn(x.cl)}">${f2(x.cl)}</b></div>
          <div class="msg warn">Ghi ngày ${dVN(den)}: ${x.cl < 0 ? 'xuất' : 'nhập'} kho ${esc(r.kho)} ${f2(Math.abs(x.cl))} MT, BDMT 0${off ? `; kho nhà máy ${esc(c.khoNhaMay)} ${x.cl < 0 ? 'nhập' : 'xuất'} ${f2(Math.abs(x.cl))} MT, BDMT 0` : ''}.</div>
          <div class="form"><label for="dg_gc">Căn cứ giám định</label><input id="dg_gc" placeholder="Số chứng thư / biên bản"></div>${r.done ? '<p class="muted">Phiếu DGL cũ của tháng này được hủy (giữ trong lịch sử) và thay bằng phiếu mới.</p>' : ''}`,
          [{ label: 'Hủy' }, { label: 'Ghi phiếu DGL', cls: 'pri', fn: d => {
            if (chanKhoa(den, 'ghi phiếu cân đối kho định kỳ')) return false;
            const phieuCu = S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglKho === r.kho && p.dglThang === ym);
            const dot = (S.phieu.filter(p => E.isActive(p) && p.nguon !== 'DGL' && p.kho === r.kho && p.ngay <= den).sort((a, b) => b.ngay.localeCompare(a.ngay))[0] || {}).dot || lists().dot.slice(-1)[0] || '';
            const loKhoa = dglLoBiKhoa(phieuCu, dot);
            if (loKhoa) { toast('Lô ' + loKhoa + ' đã đóng. Chưa ghi phiếu đánh giá lại.'); return false; }
            snapshotUndo();
            phieuCu.forEach(p => { const before = JSON.parse(JSON.stringify(p)); p.deleted = true; p.deletedReason = 'Đánh giá lại tháng'; bump(p); log('HUY', p.id, 'Đánh giá lại tháng', { before }); });
            if (Math.abs(x.cl) >= 0.005) {
              const gc = `Đánh giá lại ${r.kho} tháng ${ym.slice(5)}/${ym.slice(0, 4)}: BDMT ${f2(r.bd)} ÷ độ khô ${f4(x.v)} = ${f2(x.mtDg)} MT, sổ ${f2(x.base)} MT, chênh lệch ${f2(x.cl)} MT${d.querySelector('#dg_gc').value.trim() ? ' – ' + d.querySelector('#dg_gc').value.trim() : ''}`;
              const base = { ngay: den, ky: E.kyOf(den), dot, hinhThuc: 'DGL', mt: Math.abs(x.cl), doKho: null, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DGL', dglKho: r.kho, dglThang: ym, dglDk: x.v, trangThai: 'THUC_TE', deleted: false, ghiChu: gc, createdAt: nowStr(), version: 1 };
              const m = Object.assign({ id: uid('DGL'), loai: x.cl < 0 ? 'XK' : 'TT', kho: r.kho, dglRole: 'MAIN', dglGhi: { luc: nowStr(), mtTruoc: x.base, bdTruoc: r.bd, mtDg: x.mtDg, mtSau: x.mtDg, bdSau: r.bd } }, base);
              S.phieu.push(m);
              if (off) { const o = Object.assign({ id: uid('DGL'), loai: x.cl < 0 ? 'TT' : 'XK', kho: c.khoNhaMay, dglRole: 'OFFSET', pairId: m.id }, base); m.pairId = o.id; S.phieu.push(o); }
              log('DANH_GIA_LAI', m.id, gc);
            } else {
              // không chênh lệch vẫn ghi mốc để FIFO đặt lại độ khô
              const m = { id: uid('DGL'), loai: 'TT', kho: r.kho, ngay: den, ky: E.kyOf(den), dot, hinhThuc: 'DGL', mt: 0, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DGL', dglKho: r.kho, dglThang: ym, dglDk: x.v, dglRole: 'MAIN', dglGhi: { luc: nowStr(), mtTruoc: x.base, bdTruoc: r.bd, mtDg: x.mtDg, mtSau: x.base, bdSau: r.bd }, trangThai: 'THUC_TE', deleted: false, ghiChu: `Đánh giá lại ${r.kho}: không chênh lệch`, createdAt: nowStr(), version: 1 };
              S.phieu.push(m); log('DANH_GIA_LAI', m.id, m.ghiChu);
            }
            save(); render(); toast('Đã ghi phiếu đánh giá lại.');
          } }]);
      };
    });
  },
};
