// Mô-đun giao diện: dong-lo. Build ghép vào app.js tại dấu «MODULE:dong-lo» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Kiểm kê & đóng lô ----------
const DL = { lo: '' };
// Tồn sổ của lô tính ĐẾN đúng ngày kiểm kê (dùng chung cho bảng xem trước, kiểm tra khi bấm Đóng lô và phiếu kết quả lô). Phiếu của lô sau ngày đó không được đưa vào số kiểm kê: trả riêng để người dùng xử lý.
function tonLoDen(lo, ngay) {
  const thm = E.thMap(S.tieuHao), m = new Map(), sau = [], dcam = new Map();
  RP().filter(p => E.isActive(p) && p.dot === lo.ma).forEach(p => {
    if (ngay && p.ngay > ngay) { if (!['KQL', 'TON_DAU', 'CHUYEN_LO'].includes(p.nguon || p.hinhThuc)) sau.push(p); return; }
    const c = E.calc(p, thm), r = m.get(p.kho) || { mt: 0, bd: 0 }; r.mt += c.nMT + c.sMT - c.xMT; r.bd += c.nBD + c.sBD - c.xBD; m.set(p.kho, r);
    if (p.nguon === 'DCAM') dcam.set(p.kho, (dcam.get(p.kho) || 0) + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0));
  });
  return { m, sau, dcam };
}
function dlKhoKiemKe(tl) {
  const kq = S.danhMuc.kho.filter(k => k.active).map(k => k.ma), co = new Set(kq);
  S.danhMuc.kho.forEach(k => { if (!co.has(k.ma) && tl.m.has(k.ma)) { kq.push(k.ma); co.add(k.ma); } });
  tl.m.forEach((v, kho) => { if (!co.has(kho)) { kq.push(kho); co.add(kho); } }); // phiếu ghi kho không còn trong danh mục
  return kq;
}
const dlCanhSau = (tl, ngay) => tl.sau.length ? `<div class="msg err">Lô còn ${tl.sau.length} phiếu có ngày SAU ngày kiểm kê ${dVN(ngay)} (không được tính vào tồn kiểm kê): ${tl.sau.slice(0, 8).map(p => `${esc(p.soCT || p.id)} (kho ${esc(p.kho)}, ${dVN(p.ngay)})`).join('; ')}${tl.sau.length > 8 ? '…' : ''}. Đổi ngày kiểm kê hoặc chuyển các phiếu này sang lô kế tiếp trước khi đóng lô.</div>` : '';
const dlGhiChuDcam = (tl, kho) => tl.dcam.has(kho) && Math.abs(tl.dcam.get(kho)) > 1e-9 ? `Tồn sổ đã gồm điều chỉnh âm kho ${E.fmt(E.dcamKg(tl.dcam.get(kho)), 3)} kg khô (ghi một lần ở phiếu DCAM, không ghi lại ở kết quả lô). ` : '';
VIEWS['dong-lo'] = {
  html() {
    const los = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG');
    if (!DL.lo || !los.some(l => l.ma === DL.lo)) DL.lo = (los[0] || {}).ma || '';
    const lo = loOf(DL.lo), list = RP();
    const closed = (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG');
    if (!lo) return `<div class="panel"><div class="empty"><b>Không có lô đang mở</b>Thêm lô ở mục Danh mục.</div></div>`;
    const kk = lo.kiemKe;
    const ngayKK = (lo.kiemKeCu && lo.kiemKeCu.ngay) || todayISO(), tlKK = tonLoDen(lo, ngayKK);
    // kho đang dùng + mọi kho (kể cả đã ngưng dùng) còn tồn hoặc có phiếu trong lô đến ngày kiểm kê – không để tồn kho ngưng dùng bị bỏ khỏi kiểm kê và không chuyển sang lô sau
    const khos = dlKhoKiemKe(tlKK);
    const rows = khos.map(k => ({ kho: k, mt: (tlKK.m.get(k) || { mt: 0 }).mt, bd: (tlKK.m.get(k) || { bd: 0 }).bd }));
    const pIds = new Set(list.filter(p => p.dot === lo.ma).map(p => p.id));
    const nv = issues().filter(i => i.id && pIds.has(i.id) && i.level !== 'THAP');
    const pending = S.phieu.filter(p => !p.deleted && p.dot === lo.ma && p.trangThai === 'CHO_DUYET' && p.nguon !== 'KQL');
    const cdtc = E.canDoiTrungChuyen(list, cfg()).filter(r => r.dot === lo.ma && r.st === 'CHUA_TAO');
    const dcs = list.filter(p => E.isActive(p) && p.dot === lo.ma && (cfg().dcCodes || []).includes(p.hinhThuc));
    const others = (S.danhMuc.lo || []).filter(l => l.ma !== lo.ma && l.trangThai !== 'DONG').map(l => l.ma);
    const healthList = E.danhGiaSucKhoeLo ? E.danhGiaSucKhoeLo(list, S.tieuHao, S.danhMuc.lo || [], { today: todayISO() }) : [];
    const healthLo = healthList.find(h => h.ma === lo.ma);
    const deXuatBanner = healthLo && healthLo.deXuatDong ? `
      <div class="pad"><div class="msg ok" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div><b>💡 Trợ lý quản trị lô:</b> ${esc(healthLo.lyDoDeXuat)}</div>
      </div></div>
    ` : '';
    return `<div class="panel"><header><h2>Kiểm kê và đóng lô</h2>${sel('dl_lo', los.map(l => l.ma), DL.lo)}<button class="btn sm" id="dl_x" title="Xuất Excel báo cáo đóng lô, đơn vị kg (mẫu báo cáo)">Xuất Excel (kg)</button><span class="hint">Trạng thái: <b>${lo.trangThai === 'KIEM_KE' ? 'Đang chờ duyệt đóng lô' : 'Đang mở'}</b> · mở từ ${dVN(lo.ngayMo)}</span></header>
    ${deXuatBanner}
    ${kk && lo.trangThai === 'KIEM_KE' ? `<div class="pad"><div class="msg warn">Lô đang ở trạng thái kiểm kê dở (ngày ${dVN(kk.ngay)}, lô sau ${esc(kk.loSau)}). <button class="btn sm pri" id="dl_fin">Hoàn tất đóng lô</button></div></div>` : `
    <div class="pad"><div class="form"><label for="dl_ngay">Ngày kiểm kê</label><input type="date" id="dl_ngay" value="${ngayKK}">
      <label for="dl_sau">Lô kế tiếp (nhận tồn đầu)</label><div><input id="dl_sau" list="dl_saul" placeholder="VD 32026" value="${esc((lo.kiemKeCu && lo.kiemKeCu.loSau) || others[0] || '')}"><datalist id="dl_saul">${others.map(o => `<option value="${esc(o)}">`).join('')}</datalist></div></div></div>
    <div id="dl_canh" class="pad">${dlCanhSau(tlKK, ngayKK)}</div>
    <table class="g compact"><thead><tr><th>Kho</th><th class="num">Tồn sổ MT (đến ngày kiểm kê)</th><th class="num">Tồn sổ BDMT (đến ngày kiểm kê)</th><th class="num">Thực tế BDMT</th><th class="num">Độ khô thực tế</th><th class="num">Kết quả lô BDMT</th><th>Giải trình</th></tr></thead><tbody>
    ${rows.map(r => `<tr data-k="${esc(r.kho)}" data-mt="${r.mt}" data-bd="${r.bd}"><td><b>${esc(r.kho)}</b></td><td class="num">${f2(r.mt)}</td><td class="num">${f2(r.bd)}</td><td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.01" class="dl_bd" style="width:110px" value="${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? vnIn(o.bd, 4) : ''; })()}"></td><td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" class="dl_dk" style="width:90px" placeholder="0,xxxx" value="${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? vnIn(o.dk) : ''; })()}"></td><td class="num dl_kq">—</td><td><textarea class="dl_gt" rows="2" style="width:100%;min-width:220px" placeholder="Giải trình chênh lệch">${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? esc(o.gt || '') : ''; })()}</textarea><input class="dl_ng" style="width:100%;margin-top:4px" placeholder="Chứng từ / biên bản nguồn chênh (nếu có)"><label style="display:block;font-size:12px;margin-top:3px"><input type="checkbox" class="dl_kh"> Chênh khác khoản DCAM (lý do = giải trình)</label></td></tr>`).join('')}
    </tbody></table>
    <div class="pad"><button class="btn pri" id="dl_go">Đóng lô</button> <span class="muted">Ghi phiếu kết quả lô cho từng kho (thực tế − sổ), chuyển tồn thực tế sang lô kế tiếp và khóa mọi phiếu của lô.</span></div>`}
    </div>
    <div class="panel"><header><h2>Danh sách giải trình tự lập cho lô ${esc(lo.ma)}</h2></header><div class="pad">
      ${pending.length ? `<div class="msg err">${pending.length} phiếu của lô đang chờ duyệt – phải xử lý trước khi đóng lô.</div>` : ''}
      ${cdtc.length ? `<div class="msg warn">Cân đối trung chuyển chưa ghi: ${cdtc.map(r => `${esc(r.khoXuat)} → ${esc(r.khoNhap)} ${f2(r.remain)} BDMT`).join('; ')} (<a href="#can-doi">lập phiếu CĐTC</a>).</div>` : ''}
      <div class="kv"><span>Phiếu DC đã ghi sổ trong lô</span><b>${dcs.length} phiếu · ${f2(dcs.reduce((s, p) => s + (p.loai === 'TT' ? 1 : -1) * (E.effBdmt(p) || 0), 0))} BDMT</b><span>Phiếu nghi vấn (cao, trung bình)</span><b>${nv.length}</b></div></div>
      <table class="g compact"><tbody>${nv.slice(0, 40).map(i => { const p = list.find(x => x.id === i.id); return `<tr class="click" data-id="${esc(i.id)}"><td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${p ? `${LOAI[p.loai]} ${dVN(p.ngay)} · ${esc(p.kho)} · ${esc(p.hinhThuc)}` : ''}</td><td class="wrap">${esc(i.msg)}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="panel"><header><h2>Chốt kho (kiểm kê nhanh, không đóng lô)</h2><span class="hint">sau mỗi tàu: chốt kho xuất bán về thực tế (thường bằng 0)</span><button class="btn sm pri" id="ck_mo">+ Chốt kho</button></header>
      <div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Kho chốt</th><th>Lô</th><th class="num">Thực tế</th><th class="num">Chênh MT</th><th class="num">Chênh BDMT</th><th>Ghi kết quả</th><th>Ghi chú</th><th></th></tr></thead><tbody>
      ${(() => { const rows = []; nhomChot().forEach((g, id0) => { const h = g.find(p => p.ckMT != null) || g[0]; if (g.some(p => p.deleted && !/^Chốt kho:/.test(p.deletedReason || ''))) return; const kho = h.ckKho || h.kho, con = g.filter(p => !p.deleted);
          const tai = con.filter(p => p.kho === kho), mt = tai.reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.mt || 0), 0), bd = tai.reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
          rows.push({ id0, ngay: h.ngay, kho, dich: h.ckDich || kho, dot: h.dot, mt, bd, tt: h.ckMT != null ? `${f2(h.ckMT)} MT / ${f2(h.ckBD)} BDMT` : '', gc: h.ckGc || '', open: (con[0] || h).id }); });
        return rows.sort((a, b) => b.ngay.localeCompare(a.ngay)).map(r => `<tr><td>${dVN(r.ngay)}</td><td>${esc(r.kho)}</td><td>${esc(r.dot)}</td><td class="num">${r.tt}</td><td class="num ${sgn(r.mt)}">${f2(r.mt)}</td><td class="num ${sgn(r.bd)}">${f2(r.bd)}</td><td>${r.dich === r.kho ? 'tại ' + esc(r.kho) : '→ ' + esc(r.dich)}</td><td class="wrap muted">${esc(r.gc)}</td><td style="white-space:nowrap">${r.open ? `<button class="btn sm" data-ckopen="${esc(r.open)}">Xem</button> ` : ''}<button class="btn sm" data-ckhuy="${esc(r.id0)}">Hủy</button></td></tr>`).join('') || '<tr><td colspan="9" class="empty">Chưa chốt kho lần nào.</td></tr>'; })()}
      </tbody></table></div></div>
    ${closed.length ? `<div class="panel"><header><h2>Lô đã đóng</h2></header><table class="g"><thead><tr><th>Lô</th><th>Mở</th><th>Đóng</th><th>Người duyệt cuối</th><th></th></tr></thead><tbody>${closed.map(l => `<tr><td><b>${esc(l.ma)}</b></td><td>${dVN(l.ngayMo)}</td><td>${dVN(l.ngayDong)}</td><td>${esc(l.dongBoi || '')}</td><td style="white-space:nowrap">${l.luuTru ? `<span class="muted">Đã lưu trữ: ${esc(l.luuTru.file)}</span> <a class="btn sm" href="#cai-dat">Xem / Khôi phục</a>` : `<button class="btn sm pri" data-molo="${esc(l.ma)}">Mở lại lô</button> ${l.kiemKe ? `<button class="btn sm" data-tlkq="${esc(l.ma)}" title="Dùng khi số liệu trong lô được sửa / dọn sau khi đóng">Tính lại kết quả lô (giữ số thực tế)</button> <button class="btn sm" data-ltlo="${esc(l.ma)}" title="Chuyển phiếu của lô sang tệp lưu trữ riêng">Lưu trữ lô</button>` : ''}`}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  },
  bind() {
    const e0 = $('#dl_lo'); if (e0) e0.onchange = e => { DL.lo = e.target.value; render(); };
    { const ck = $('#ck_mo'); if (ck) ck.onclick = () => chotKho(); }
    document.querySelectorAll('[data-ckopen]').forEach(b => b.onclick = () => editPhieu(b.dataset.ckopen));
    document.querySelectorAll('[data-ckhuy]').forEach(b => b.onclick = async () => { const id0 = b.dataset.ckhuy, g = nhomChot().get(id0) || []; if (g.some(p => daKhoa(p.ngay) || loDong(p.dot))) return toast('Lần chốt thuộc kỳ đã khóa sổ / lô đã đóng.'); const r = await confirmReason('Hủy lần chốt kho', 'Bỏ toàn bộ phiếu của lần chốt này. Lý do:'); if (!r) return; snapshotUndo(); g.forEach(p => { if (!p.deleted) { p.deleted = true; bump(p); } p.deletedReason = 'Hủy chốt kho: ' + r; }); log('HUY_CHOT_KHO', id0, r); save(); render(); });
    document.querySelectorAll('[data-molo]').forEach(b => b.onclick = async () => { const r = await confirmReason('Mở lại lô ' + b.dataset.molo, 'Phần mềm bỏ phiếu kết quả lô và phiếu chuyển tồn sang lô sau (tồn đầu lô sau tạm mất cho đến khi đóng lại). Số kiểm kê cũ được điền sẵn khi đóng lại. Lý do:'); if (r) moLaiLo(b.dataset.molo, r); });
    ltBind();
    document.querySelectorAll('[data-tlkq]').forEach(b => b.onclick = async () => { const r = await confirmReason('Tính lại kết quả lô ' + b.dataset.tlkq, 'Phần mềm mở lại lô, dọn phiếu cân đối kiểu cũ, tính lại phiếu chênh lệch, rồi đóng lô lại với đúng số thực tế đã kiểm kê. Lý do:'); if (r) tinhLaiKetQuaLo(b.dataset.tlkq, r); });
    bindRowOpen();
    const dlx = $('#dl_x'); if (dlx) dlx.onclick = () => xuatBaoCaoLo('kql', { dot: DL.lo });
    // Cột Chênh lệch: đọc tồn sổ mới nhất trên dòng (đổi ngày kiểm kê ghi lại data-bd), không giữ số lúc vẽ trang
    const upKq = tr => { const sbd = +tr.dataset.bd || 0, v = E.toNum(tr.querySelector('.dl_bd').value); tr.querySelector('.dl_kq').innerHTML = v == null ? '—' : `<b class="${sgn(v - sbd)}">${f2(v - sbd)}</b>`; };
    document.querySelectorAll('tr[data-k]').forEach(tr => { if (tr.querySelector('.dl_bd')) tr.querySelector('.dl_bd').addEventListener('input', () => upKq(tr)); });
    const fin = $('#dl_fin'); if (fin) fin.onclick = () => {
      if (fin.dataset.busy) return;
      fin.dataset.busy = '1';
      try {
        const kq = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === DL.lo);
        if (!assertWritable(kq, 'hoàn tất đóng lô')) return;
        { const ly = chanHoanTatLo(loOf(DL.lo)); if (ly) return toastLong(ly, 'warn'); }
        snapshotUndo(); kq.forEach(p => { if (p.trangThai !== 'THUC_TE') { p.trangThai = 'THUC_TE'; bump(p); } }); finalizeLo(DL.lo); save(); render();
      } finally {
        delete fin.dataset.busy;
      }
    };
    const go = $('#dl_go'); if (!go) return;
    const tinhLai = () => { const lo = loOf(DL.lo), ngay = $('#dl_ngay').value; if (!lo || !ngay) return null; const tl = tonLoDen(lo, ngay);
      document.querySelectorAll('tr[data-k]').forEach(tr => { const r = tl.m.get(tr.dataset.k) || { mt: 0, bd: 0 }; tr.dataset.mt = r.mt; tr.dataset.bd = r.bd; tr.children[1].textContent = f2(r.mt); tr.children[2].textContent = f2(r.bd); if (tr.querySelector('.dl_bd') && tr.querySelector('.dl_kq')) upKq(tr); });
      $('#dl_canh').innerHTML = dlCanhSau(tl, ngay); return tl; };
    $('#dl_ngay').onchange = tinhLai; $('#dl_ngay').oninput = tinhLai;
    go.onclick = () => {
      if (go.dataset.busy) return;
      go.dataset.busy = '1';
      try {
        const lo = loOf(DL.lo), ngay = $('#dl_ngay').value, loSauGo = $('#dl_sau').value.trim();
        if (!ngay || !loSauGo) return toast('Nhập ngày kiểm kê và lô kế tiếp.');
        // Lô kế tiếp: khớp mã danh mục không phân biệt hoa/thường; lô đã đóng / đang chờ duyệt đóng thì chặn (chuyển tồn vào đó làm sai tồn đầu). Mã mới: tạo lô mới như trước.
        const ltSau = loTuNhap(loSauGo, { chanKiemKe: true, choMoi: true }); if (ltSau.loi) return toast('Lô kế tiếp: ' + ltSau.loi);
        const loSau = ltSau.ma;
        if (loSau === lo.ma) return toast('Lô kế tiếp phải khác lô đang đóng.');
        if (S.phieu.some(p => !p.deleted && p.dot === lo.ma && p.trangThai === 'CHO_DUYET')) return toast('Còn phiếu của lô đang chờ duyệt.');
        const rows = [], err = [], goiY = [], tlGo = tonLoDen(lo, ngay);
        document.querySelectorAll('tr[data-k]').forEach(tr => {
          const kho = tr.dataset.k, bd = E.toNum(tr.querySelector('.dl_bd').value), dk = E.toNum(tr.querySelector('.dl_dk').value), gt = tr.querySelector('.dl_gt').value.trim();
          const sk = tlGo.m.get(kho) || { mt: 0, bd: 0 }, sbd = sk.bd, smt = sk.mt, gtDcam = dlGhiChuDcam(tlGo, kho); // tính lại ngay khi bấm, không tin số hiển thị cũ
          if (bd == null) { if (Math.abs(sbd) > 0.005) err.push(`Kho ${kho}: chưa nhập tồn thực tế.`); return; }
          if (bd < 0) err.push(`Kho ${kho}: tồn thực tế BDMT không được âm.`);
          if (bd > 0.005 && (dk == null || dk <= 0 || dk >= 1)) err.push(`Kho ${kho}: cần độ khô thực tế (0–1).`);
          if (Math.abs(bd - sbd) >= 0.005 && !gt) err.push(`Kho ${kho}: có chênh lệch, cần giải trình.`);
          let khacDcam = null;
          { const ng = (tr.querySelector('.dl_ng') || {}).value || '', t = E.dcamDoiChieuChenh(RP(), kho, lo.ma, bd - sbd, ngay, ng); // cùng nguồn chênh đã xử lý bằng DCAM không ghi thêm ở kết quả lô; cùng số kg chỉ gợi ý
            if (t.chan) { if (!(tr.querySelector('.dl_kh') || {}).checked) err.push(t.chan); else if (gt.length < 5) err.push(`Kho ${kho}: đã tick "chênh khác DCAM" – ghi lý do trong giải trình (ít nhất 5 ký tự).`); else khacDcam = { ma: t.ma, ng: ng.trim(), ld: gt }; }
            if (t.goiY) goiY.push(t.goiY); }
          rows.push({ kho, bd, dk, gt, sbd, smt, gtDcam, khacDcam });
        });
        if (daKhoa(ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}: ngày kiểm kê phải sau ngày khóa sổ.`);
        { // phiếu của lô nằm SAU ngày kiểm kê sẽ không được tồn kiểm kê tính tới → chặn và nêu rõ kho / chứng từ
          const sau = tlGo.sau;
          if (sau.length) err.push(`Lô ${lo.ma} còn ${sau.length} phiếu có ngày sau ngày kiểm kê ${dVN(ngay)}: ${sau.slice(0, 6).map(p => `${p.soCT || p.id} (kho ${p.kho}, ${dVN(p.ngay)})`).join('; ')}${sau.length > 6 ? '…' : ''}. Đổi ngày kiểm kê hoặc chuyển các phiếu này sang lô kế tiếp.`);
          const nhap = S.phieu.filter(p => !p.deleted && p.nguon === 'DCAM' && p.dot === lo.ma && !E.isActive(p));
          if (nhap.length) err.push(`Lô ${lo.ma} còn phiếu điều chỉnh âm kho ở trạng thái nháp (${[...new Set(nhap.map(p => p.dcamId))].join(', ')}) – ghi sổ hoặc hủy trước khi đóng lô.`);
        }
        if (err.length) return modal('Chưa gửi được', err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''));
        { const key = lo.ma + '|' + ngay + '|' + goiY.join('|'); // gợi ý kiểm tra (cùng số kg): hiện một lần, bấm Đóng lô lần nữa để tiếp tục
          if (goiY.length && DL.goiYAck !== key) { DL.goiYAck = key; return modal('Cần kiểm tra trước khi đóng lô', goiY.map(e => `<div class="msg warn">${esc(e)}</div>`).join('') + '<p class="muted">Bấm "Đóng lô" lần nữa để tiếp tục nếu đây không phải chênh đã xử lý bằng DCAM.</p>'); } }
        snapshotUndo();
        for (const r of rows) {
          const diff = r.bd - r.sbd, dk = dkKetQuaLo(r); if (Math.abs(diff) < 0.005) continue;   // không ghi phiếu kết quả 0
          S.phieu.push({ id: uid('KQL'), loai: diff >= 0 ? 'TT' : 'XK', ngay, ky: E.kyOf(ngay), dot: lo.ma, hinhThuc: 'KQL', kho: r.kho, mt: Math.abs(diff) / dk, doKho: dk, bdmt: Math.abs(diff), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'KQL', kqlLo: lo.ma, trangThai: 'THUC_TE', deleted: false, ghiChu: `Kết quả lô ${lo.ma} kho ${r.kho}: thực tế ${f2(r.bd)} − sổ ${f2(r.sbd)} = ${f2(diff)} BDMT. ${r.gtDcam || ''}${r.gt}`, createdAt: nowStr(), createdBy: curUser(), version: 1 });
        }
        delete lo.kiemKeCu; lo.trangThai = 'KIEM_KE'; lo.kiemKe = { ngay, loSau, rows: rows.map(r => ({ kho: r.kho, bd: r.bd, dk: r.dk, gt: r.gt, sbd: r.sbd })) };
        log('KIEM_KE_LO', null, `Lô ${lo.ma}: kiểm kê ${rows.length} kho`);
        rows.filter(r => r.khacDcam).forEach(r => log('CHENH_KHAC_DCAM', null, `Lô ${lo.ma} kho ${r.kho}: xác nhận chênh khác khoản đã điều chỉnh bằng DCAM ${r.khacDcam.ma.join(', ')} (nguồn "${r.khacDcam.ng}"): ${r.khacDcam.ld}`)); finalizeLo(lo.ma); save(); render();
      } finally {
        delete go.dataset.busy;
      }
    };
  },
};
