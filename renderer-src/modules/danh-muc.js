// Mô-đun giao diện: danh-muc. Build ghép vào app.js tại dấu «MODULE:danh-muc» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Danh mục ----------
VIEWS['danh-muc'] = {
  html() {
    const dm = S.danhMuc, cnt = (f, v) => S.phieu.filter(p => !p.deleted && p[f] === v).length;
    return `<div class="panel"><header><h2>Danh mục kho</h2><span class="hint">Mỗi kho chọn một cách tính độ khô: bình quân thời điểm hoặc thực tế</span><button class="btn pri sm" id="dk_add">Thêm kho</button></header>
    <table class="g"><thead><tr><th>Mã kho</th><th>Tên kho</th><th>Vai trò</th><th>Tính độ khô</th><th>Ghi chú</th><th class="num">Số phiếu</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${dm.kho.map((k, i) => `<tr style="${k.active ? '' : 'opacity:.55'}"><td><b>${esc(k.ma)}</b></td><td>${esc(k.ten)}</td><td>${k.vaiTro === 'KHAC' ? '<span class="muted">Kho khác</span>' : `<span class="lv THAP">${KHO_VAITRO[k.vaiTro]}</span>`}</td><td><b>${DK_TEN[k.dkMethod || 'BQ_TT']}</b></td><td class="muted">${esc(k.ghiChu || '')}</td><td class="num">${cnt('kho', k.ma)}</td><td>${k.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-ek="${i}">Sửa</button></td></tr>`).join('') || emptyRow(8, 'Chưa có kho nào. Bấm Thêm kho.')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục trạm cân</h2><span class="hint">Trạm cân + số phiếu dùng để chống nhập trùng; kho gắn với trạm được gợi ý khi nhập phiếu cân</span><button class="btn pri sm" id="tc_add">Thêm trạm cân</button></header>
    <table class="g"><thead><tr><th>Mã trạm</th><th>Tên</th><th>Kho gắn</th><th class="num">Số phiếu cân</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${(dm.tramCan || []).map((t, i) => `<tr style="${t.active ? '' : 'opacity:.55'}"><td><b>${esc(t.ma)}</b></td><td>${esc(t.ten)}</td><td>${esc(t.kho || '—')}</td><td class="num">${S.canXe.filter(x => x.tram === t.ma).length}</td><td class="muted">${esc(t.ghiChu || '')}</td><td>${t.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-etc="${i}">Sửa</button></td></tr>`).join('') || emptyRow(7, 'Chưa có trạm cân nào.')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục đối tác</h2><span class="hint">Nhà máy mượn / trả, đối tác trao đổi, khách mua</span><button class="btn pri sm" id="dt_add">Thêm đối tác</button></header>
    <table class="g"><thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Hình thức mượn</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${(dm.doiTac || []).map((d, i) => `<tr style="${d.active ? '' : 'opacity:.55'}"><td><b>${esc(d.ma)}</b></td><td>${esc(d.ten)}</td><td>${DT_LOAI[d.loai] || d.loai}</td><td>${esc(d.htMuon || '')}</td><td class="muted">${esc(d.ghiChu || '')}</td><td>${d.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}${khoCuaDT(d.ma) ? `<br><span class="tag">kho ${esc(khoCuaDT(d.ma).ma)}</span>` : ''}</td><td style="white-space:nowrap"><button class="btn sm" data-edt="${i}">Sửa</button></td></tr>`).join('') || emptyRow(7, 'Chưa có đối tác nào.')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục lô (đợt vét bãi)</h2><span class="hint">Lô đóng bằng kiểm kê ở mục Kiểm kê & đóng lô; phiếu của lô đã đóng chỉ xem</span><button class="btn pri sm" id="dl_add">Thêm lô</button></header>
    <table class="g"><thead><tr><th>Mã lô</th><th>Tên</th><th>Ngày mở</th><th>Ngày đóng</th><th>Trạng thái</th><th class="num">Số phiếu</th><th></th></tr></thead><tbody>
    ${(dm.lo || []).map((l, i) => `<tr><td><b>${esc(l.ma)}</b></td><td>${esc(l.ten || '')}</td><td>${dVN(l.ngayMo)}</td><td>${dVN(l.ngayDong)}</td><td>${l.trangThai === 'DONG' ? '<span class="muted">Đã đóng</span>' : l.trangThai === 'KIEM_KE' ? '<span class="lv TRUNG_BINH">Chờ duyệt đóng</span>' : 'Đang mở'}</td><td class="num">${S.phieu.filter(p => !p.deleted && p.dot === l.ma).length}</td><td style="white-space:nowrap"><button class="btn sm" data-elo="${i}">Sửa</button></td></tr>`).join('') || emptyRow(7, 'Chưa có lô nào.')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục hình thức nhập / xuất</h2><span class="hint">Chiều và nhóm quyết định hình thức nào hiện khi lập phiếu nhập, phiếu xuất, nhập sản xuất</span><button class="btn sm" id="dh_bulk">Đổi hình thức hàng loạt…</button><button class="btn pri sm" id="dh_add">Thêm hình thức</button></header>
    <table class="g"><thead><tr><th>Mã</th><th>Tên / ý nghĩa</th><th>Dùng cho</th><th>Nhóm</th><th>Cần phiếu đối ứng</th><th class="num">Số phiếu</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${dm.hinhThuc.map((h, i) => `<tr><td><b>${esc(h.ma)}</b></td><td>${esc(h.ten)}</td><td>${HT_HUONG[h.huong]}</td><td>${HT_NHOM[h.nhom] || h.nhom}</td><td>${h.doiUng ? 'Có' : ''}</td><td class="num">${cnt('hinhThuc', h.ma)}</td><td>${h.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-eh="${i}">Sửa</button></td></tr>`).join('') || emptyRow(8, 'Chưa có hình thức nào.')}
    </tbody></table>
    <div class="pad muted" style="font-size:12.5px">Nhóm <b>Trung chuyển nội bộ</b> và <b>Trung chuyển xuất bán</b> được xử lý xuất kho đi trước, nhập kho đến sau trong cùng ngày; độ khô phiếu nhập lấy theo phiếu xuất. Nhóm <b>Trung chuyển xuất bán</b> được đưa vào cân đối xuất bán.</div></div>`;
  },
  bind() {
    $('#dk_add').onclick = () => editKho(-1);
    $('#dt_add').onclick = () => editDT(-1);
    document.querySelectorAll('[data-tkdt]').forEach(b => b.onclick = () => { const d0 = S.danhMuc.doiTac.find(x => x.ma === b.dataset.tkdt); if (!d0) return; let ma = 'KTD-' + d0.ma; while (trungMa(S.danhMuc.kho, ma, -1)) ma += '-2';
      snapshotUndo(); S.danhMuc.kho.push({ ma, ten: 'Kho trao đổi / mượn ' + d0.ten, vaiTro: 'DOI_TAC', dkMethod: 'THUC_TE', doiTac: d0.ma, ghiChu: 'Nhập độ khô thực tế; xuất bán độ khô chứng thư', active: true });
      log('DANH_MUC', null, `Tạo kho đối tác ${ma} cho ${d0.ma}`); save(); render(); toast(`Đã tạo kho ${ma}.`); });
    $('#tc_add').onclick = () => editTram(-1);
    document.querySelectorAll('[data-etc]').forEach(b => b.onclick = () => editTram(+b.dataset.etc));
    document.querySelectorAll('[data-edt]').forEach(b => b.onclick = () => editDT(+b.dataset.edt));
    $('#dl_add').onclick = () => modal('Thêm lô', `<div class="form"><label for="nl_ma">Mã lô</label><input id="nl_ma" placeholder="VD 32026"><label for="nl_ten">Tên</label><input id="nl_ten" placeholder="VD Lô 3 năm 2026"><label for="nl_ngay">Ngày mở</label><input type="date" id="nl_ngay" value="${todayISO()}"></div>`, [{ label: 'Hủy' }, { label: 'Thêm', cls: 'pri', fn: d => {
      const ma = d.querySelector('#nl_ma').value.trim(); if (!ma || trungMa(S.danhMuc.lo, ma, -1)) { toast(ma ? 'Mã lô đã có.' : 'Nhập mã lô.'); return false; }
      S.danhMuc.lo.push({ ma, ten: d.querySelector('#nl_ten').value.trim() || 'Lô ' + ma, ngayMo: d.querySelector('#nl_ngay').value || todayISO(), trangThai: 'MO' }); log('DANH_MUC', null, 'Thêm lô ' + ma); save(); render();
    } }]);
    document.querySelectorAll('[data-elo]').forEach(b => b.onclick = () => editLo(+b.dataset.elo));
    $('#dh_add').onclick = () => editHT(-1);
    $('#dh_bulk').onclick = () => bulkHT();
    document.querySelectorAll('[data-ek]').forEach(b => b.onclick = () => editKho(+b.dataset.ek));
    document.querySelectorAll('[data-eh]').forEach(b => b.onclick = () => editHT(+b.dataset.eh));
  },
};
// Số phiếu (chưa xóa) dùng mã này mà thuộc kỳ đã khóa sổ hoặc lô đã đóng: đổi mã sẽ sửa ngầm số liệu đã khóa → không cho đổi.
function maDungKyKhoa(field, ma) {
  return S.phieu.filter(p => !p.deleted && (daKhoa(p.ngay) || loDong(p.dot))
    && (p[field] === ma || (field === 'kho' && (p.ckKho === ma || p.ckDich === ma)))).length;
}
function renameCode(field, from, to) {
  let n = 0;
  S.phieu.forEach(p => {
    let doi = false;
    if (p[field] === from) { p[field] = to; doi = true; }
    if (field === 'kho') { if (p.ckKho === from) { p.ckKho = to; doi = true; } if (p.ckDich === from) { p.ckDich = to; doi = true; } }
    if (doi) { bump(p); n++; }
  });
  if (field === 'kho') {
    // KHÔNG đổi canXe.tram: đó là mã trạm cân in trên tệp cân (khóa chống trùng "trạm|số phiếu"). Đổi tram làm lần nhập lại cùng tệp
    // bị nhận thành phiếu mới (nhập trùng). Thay vào đó trạm cân trỏ sang mã kho mới qua danh mục Trạm cân.
    const dm = S.danhMuc; dm.tramCan = dm.tramCan || [];
    if (S.canXe.some(t => t.tram === from) && !dm.tramCan.some(t => t.ma === from)) dm.tramCan.push({ ma: from, ten: 'Trạm cân ' + from, kho: from, ghiChu: '', active: true });
    dm.tramCan.forEach(t => { if (t.kho === from) t.kho = to; });
    (S.kiemKe || []).forEach(k => { if (k.kho === from) k.kho = to; });
    const c = S.cfg || {};
    ['khoNhaMay', 'khoTrungChuyen'].forEach(k => { if (c[k] === from) c[k] = to; });
    if (c.chotKhoTruoc && typeof c.chotKhoTruoc === 'object') {
      const m = {}; Object.entries(c.chotKhoTruoc).forEach(([k, v]) => { m[k === from ? to : k] = Array.isArray(v) ? v.map(x => x === from ? to : x) : v; }); c.chotKhoTruoc = m;
    }
  }
  Object.values(S.canMap || {}).forEach(m => { if (field === 'kho') { if (m.kho === from) m.kho = to; if (m.khoDen === from) m.khoDen = to; } else if (m.hinhThuc === from) m.hinhThuc = to; });
  return n;
}
function editLo(i) {
  const l0 = (S.danhMuc.lo || [])[i]; if (!l0) return;
  const dong = l0.trangThai === 'DONG', kiemKe = l0.trangThai === 'KIEM_KE';
  const live = S.phieu.filter(p => !p.deleted && p.dot === l0.ma), nTh = (S.tieuHao || []).filter(t => t.dot === l0.ma).length;
  const refBy = (S.danhMuc.lo || []).filter(x => x !== l0 && x.kiemKe && x.kiemKe.loSau === l0.ma).map(x => x.ma);
  const khoaKy = live.some(p => daKhoa(p.ngay));
  const khoaMa = dong || kiemKe || khoaKy;
  const chanXoa = dong ? 'Lô đã đóng – không xóa.' : kiemKe ? 'Lô đang chờ duyệt đóng – không xóa.' : live.length ? `Lô còn ${live.length} phiếu – chuyển hoặc xóa hết phiếu trước.` : nTh ? `Lô còn ${nTh} dòng tỷ lệ tiêu hao – xóa ở mục Tỷ lệ tiêu hao trước.` : refBy.length ? `Lô ${esc(refBy.join(', '))} đang dùng lô này làm lô kế tiếp.` : '';
  modal(`Sửa lô ${l0.ma}`, `<div class="form">
    <label for="el_ma">Mã lô</label><input id="el_ma" value="${esc(l0.ma)}" ${khoaMa ? 'disabled' : ''}>
    <label for="el_ten">Tên</label><input id="el_ten" value="${esc(l0.ten || '')}">
    <label for="el_ngay">Ngày mở</label><input type="date" id="el_ngay" value="${esc(l0.ngayMo || '')}" ${dong || kiemKe ? 'disabled' : ''}>
    ${khoaMa ? `<div class="full muted">${dong ? 'Lô đã đóng: chỉ sửa tên.' : kiemKe ? 'Lô đang chờ duyệt đóng: chỉ sửa tên.' : 'Lô có phiếu thuộc kỳ đã khoá sổ: không đổi mã lô, chỉ sửa tên và ngày mở.'}</div>` : (live.length || nTh) ? `<div class="full muted">Đổi mã sẽ cập nhật theo ${live.length} phiếu${nTh ? ` và ${nTh} dòng tỷ lệ tiêu hao` : ''} của lô.</div>` : ''}
    ${chanXoa ? `<div class="full muted">Chưa xóa được lô: ${chanXoa}</div>` : ''}<div class="full" id="el_err"></div></div>`,
    [...(chanXoa ? [] : [{ label: 'Xóa', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.lo.splice(i, 1); log('DANH_MUC', null, `Xóa lô ${l0.ma}`); save(); render(); toast(`Đã xóa lô ${l0.ma}.`); } }]),
    { label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = khoaMa ? l0.ma : d.querySelector('#el_ma').value.trim(), ten = d.querySelector('#el_ten').value.trim() || 'Lô ' + ma;
      const ngay = (dong || kiemKe) ? l0.ngayMo : (d.querySelector('#el_ngay').value || l0.ngayMo);
      const err = !ma ? 'Chưa nhập mã lô.' : trungMa(S.danhMuc.lo, ma, i) ? `Mã lô ${ma} đã có.` : null;
      if (err) { d.querySelector('#el_err').innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      snapshotUndo();
      let n = 0;
      if (ma !== l0.ma) {
        n = renameCode('dot', l0.ma, ma);
        (S.tieuHao || []).forEach(t => { if (t.dot === l0.ma) t.dot = ma; });
        Object.values(S.canMap || {}).forEach(m => { if (m.dot === l0.ma) m.dot = ma; });
        S.phieu.forEach(p => { if (p.kqlLo === l0.ma) p.kqlLo = ma; });
        (S.danhMuc.lo || []).forEach(x => { if (x.kiemKe && x.kiemKe.loSau === l0.ma) x.kiemKe.loSau = ma; });
        (S.kiemKe || []).forEach(k => { if (k.dot === l0.ma) k.dot = ma; });
        if (TQ.lo === l0.ma) TQ.lo = ma; if (TL.lo === l0.ma) TL.lo = ma;
      }
      const cu = l0.ma; Object.assign(l0, { ma, ten, ngayMo: ngay });
      log('DANH_MUC', null, cu !== ma ? `Đổi mã lô ${cu} → ${ma} (${n} phiếu)` : `Sửa lô ${ma} – ${ten}`);
      save(); render(); toast(n ? `Đã sửa lô, cập nhật ${n} phiếu.` : 'Đã sửa lô.');
    } }]);
}
function editTram(i) {
  const t0 = i >= 0 ? S.danhMuc.tramCan[i] : { ma: '', ten: '', kho: '', ghiChu: '', active: true };
  const used = i >= 0 ? S.canXe.filter(x => x.tram === t0.ma).length : 0;
  modal(i >= 0 ? `Sửa trạm cân ${t0.ma}` : 'Thêm trạm cân', `<div class="form">
    <label for="tc_ma">Mã trạm</label><input id="tc_ma" value="${esc(t0.ma)}" placeholder="VD QS">
    <label for="tc_ten">Tên trạm</label><input id="tc_ten" value="${esc(t0.ten)}" placeholder="VD Trạm cân Quế Sơn">
    <label for="tc_kho">Kho gắn với trạm</label><select id="tc_kho">${khoOptions(t0.kho, { blank: '— Không gắn —' })}</select>
    <label for="tc_gc">Ghi chú</label><input id="tc_gc" value="${esc(t0.ghiChu || '')}" placeholder="Loại đầu cân, phần mềm cân…">
    <label>Trạng thái</label><label><input type="checkbox" id="tc_act" ${t0.active ? 'checked' : ''}> Đang dùng</label>
    ${used ? `<div class="full muted">Trạm đang có ${used} phiếu cân; đổi mã sẽ cập nhật theo các phiếu cân đó.</div>` : ''}<div class="full" id="tc_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xóa', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.tramCan.splice(i, 1); log('DANH_MUC', null, 'Xóa trạm cân ' + t0.ma); save(); render(); } }] : []),
    { label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#tc_ma').value.trim().toUpperCase(), ten = d.querySelector('#tc_ten').value.trim() || 'Trạm cân ' + ma;
      const err = !ma ? 'Chưa nhập mã trạm.' : trungMa(S.danhMuc.tramCan, ma, i) ? `Mã ${ma} đã có.` : null;
      if (err) { d.querySelector('#tc_err').innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      snapshotUndo();
      const nt = { ma, ten, kho: d.querySelector('#tc_kho').value, ghiChu: d.querySelector('#tc_gc').value.trim(), active: d.querySelector('#tc_act').checked };
      if (i >= 0 && t0.ma !== ma) S.canXe.forEach(x => { if (x.tram === t0.ma) x.tram = ma; });
      if (i >= 0) S.danhMuc.tramCan[i] = nt; else S.danhMuc.tramCan.push(nt);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} trạm cân ${ma} – ${ten}`); save(); render();
    } }]);
}
function editDT(i) {
  const d0 = i >= 0 ? S.danhMuc.doiTac[i] : { ma: '', ten: '', loai: 'MUON', htMuon: '', ghiChu: '', active: true };
  const mh = S.danhMuc.hinhThuc.filter(h => h.nhom === 'MUON' || h.nhom === 'TRAO_DOI').map(h => h.ma);
  modal(i >= 0 ? `Sửa đối tác ${d0.ma}` : 'Thêm đối tác', `<div class="form">
    <label for="dt_ma">Mã</label><input id="dt_ma" value="${esc(d0.ma)}" placeholder="VD QS">
    <label for="dt_ten">Tên</label><input id="dt_ten" value="${esc(d0.ten)}">
    <label for="dt_lo">Loại</label><select id="dt_lo">${Object.entries(DT_LOAI).map(([k, t]) => `<option value="${k}" ${d0.loai === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="dt_ht">Hình thức mượn / trao đổi</label><select id="dt_ht"><option value="">— Không —</option>${mh.map(m => `<option ${m === d0.htMuon ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
    <label for="dt_gc">Ghi chú</label><input id="dt_gc" value="${esc(d0.ghiChu || '')}">
    <label>Trạng thái</label><label><input type="checkbox" id="dt_act" ${d0.active ? 'checked' : ''}> Đang dùng</label><div class="full" id="dt_err"></div></div>`,
    [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#dt_ma').value.trim().toUpperCase(), ten = d.querySelector('#dt_ten').value.trim();
      const err = !ma ? 'Chưa nhập mã.' : trungMa(S.danhMuc.doiTac, ma, i) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên.' : null;
      if (err) { d.querySelector('#dt_err').innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      snapshotUndo();
      const nd = { ma, ten, loai: d.querySelector('#dt_lo').value, htMuon: d.querySelector('#dt_ht').value, ghiChu: d.querySelector('#dt_gc').value.trim(), active: d.querySelector('#dt_act').checked };
      if (i >= 0 && d0.ma !== ma) S.phieu.forEach(p => { if (p.doiTac === d0.ma) p.doiTac = ma; });
      if (i >= 0) S.danhMuc.doiTac[i] = nd; else S.danhMuc.doiTac.push(nd);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} đối tác ${ma} – ${ten}`); save(); render();
    } }]);
}
function editKho(i) {
  const k = i >= 0 ? S.danhMuc.kho[i] : { ma: '', ten: '', vaiTro: 'KHAC', ghiChu: '', active: true };
  const nPhieuKho = i >= 0 ? S.phieu.filter(p => p.kho === k.ma).length : 0;
  const nCanKho = i >= 0 ? S.canXe.filter(t => t.tram === k.ma).length : 0;
  const used = nPhieuKho + nCanKho;
  modal(i >= 0 ? `Sửa kho ${k.ma}` : 'Thêm kho', `<div class="form">
    <label for="k_ma">Mã kho</label><input id="k_ma" value="${esc(k.ma)}" placeholder="VD HAKDN">
    <label for="k_ten">Tên kho</label><input id="k_ten" value="${esc(k.ten)}">
    <label for="k_vt">Vai trò</label><select id="k_vt">${Object.entries(KHO_VAITRO).map(([v, t]) => `<option value="${v}" ${k.vaiTro === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="k_dk">Cách tính độ khô</label><div><select id="k_dk" style="width:100%">${Object.entries(KHO_DK).map(([v, t]) => `<option value="${v}" ${(k.dkMethod || 'BQ_TT') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <div class="muted" style="font-size:12px;margin-top:4px"><b>Bình quân thời điểm</b>: phiếu xuất tự lấy độ khô bình quân (BDMT tồn ÷ MT tồn) của kho ngay lúc xuất.<br><b>Thực tế</b>: phiếu xuất ghi độ khô đo / giám định trên từng phiếu (nhập tay hoặc "Gán độ khô"); phiếu không nhập tay thì tạm tính bình quân thời điểm.</div></div>
    <label for="k_cb" hidden>Chênh chứng thư khi xuất bán</label><select id="k_cb" hidden>${[['', 'Theo vai trò (kho xuất bán: theo tàu; kho khác: tự động)'], ['TAU', 'Cân đối theo tàu – kho về 0 sau mỗi tàu'], ['TU_DONG', 'Cân bằng độ khô tự động sau mỗi phiếu xuất bán']].map(([v, t]) => `<option value="${v}" ${(k.canBangXB || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="k_dt">Đối tác (kho đối tác)</label><select id="k_dt"><option value="">— Không —</option>${(S.danhMuc.doiTac || []).map(x => `<option value="${esc(x.ma)}" ${k.doiTac === x.ma ? 'selected' : ''}>${esc(x.ma)} — ${esc(x.ten)}</option>`).join('')}</select>
    <label for="k_gc">Ghi chú</label><input id="k_gc" value="${esc(k.ghiChu || '')}">
    <label>Trạng thái</label><label><input type="checkbox" id="k_act" ${k.active ? 'checked' : ''}> Đang dùng (bỏ chọn để ẩn khỏi danh sách chọn, phiếu cũ giữ nguyên)</label>
    ${used ? `<div class="full msg warn">Không xóa được: đang có ${nPhieuKho} phiếu và ${nCanKho} lượt cân dùng mã này. Đổi mã sẽ cập nhật theo toàn bộ các phiếu. Bỏ chọn "Đang dùng" để ngưng dùng (phiếu cũ giữ nguyên).</div>` : ''}<div class="full" id="k_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xóa', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.kho.splice(i, 1); log('DANH_MUC', null, `Xóa kho ${k.ma}`); save(); render(); } }] : []),
    { label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#k_ma').value.trim().toUpperCase(), ten = d.querySelector('#k_ten').value.trim(), vt = d.querySelector('#k_vt').value;
      const err = !ma ? 'Chưa nhập mã kho.' : trungMa(S.danhMuc.kho, ma, i) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên kho.' : null;
      if (err) { d.querySelector('#k_err').innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      if (i >= 0 && k.ma !== ma) { const nk0 = maDungKyKhoa('kho', k.ma); if (nk0) { d.querySelector('#k_err').innerHTML = `<div class="msg err">${nk0} phiếu của kỳ đã khóa sổ / lô đã đóng dùng mã kho ${esc(k.ma)} – không đổi mã được (sẽ sửa số liệu đã khóa). Chỉ sửa tên; nếu cần mã mới: thêm kho mới và bỏ chọn "Đang dùng" ở kho cũ.</div>`; return false; } }
      if (vt === 'DOI_TAC' && !d.querySelector('#k_dt').value) { d.querySelector('#k_err').innerHTML = '<div class="msg err">Kho đối tác phải chọn đối tác.</div>'; return false; }
      snapshotUndo();
      if (vt === 'NHA_MAY') S.danhMuc.kho.forEach((x, j) => { if (j !== i && x.vaiTro === vt) x.vaiTro = 'KHAC'; });
      const nk = { ma, ten, vaiTro: vt, dkMethod: d.querySelector('#k_dk').value, doiTac: vt === 'DOI_TAC' ? d.querySelector('#k_dt').value : '', canBangXB: d.querySelector('#k_cb').value || undefined, ghiChu: d.querySelector('#k_gc').value.trim(), active: d.querySelector('#k_act').checked };
      if (i >= 0 && (k.dkMethod || 'BQ_TT') !== nk.dkMethod) setTimeout(() => toastAction('Phiếu mới của kho sẽ theo cách tính mới. Phiếu đã có: Cài đặt → "Áp dụng cách tính độ khô cho phiếu đã có".', 'Mở Cài đặt', () => moCaiDat('quytac')), 400);
      let n = 0; if (i >= 0 && k.ma !== ma) n = renameCode('kho', k.ma, ma);
      if (i >= 0) S.danhMuc.kho[i] = nk; else S.danhMuc.kho.push(nk);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} kho ${ma} – ${ten}${n ? ` (đổi mã từ ${k.ma}, cập nhật ${n} phiếu)` : ''}`); save(); render(); toast('Đã lưu danh mục kho.');
    } }]);
}
function editHT(i) {
  const h = i >= 0 ? S.danhMuc.hinhThuc[i] : { ma: '', ten: '', huong: 'NX', nhom: 'KHAC', doiUng: false, active: true };
  const used = i >= 0 ? S.phieu.filter(p => p.hinhThuc === h.ma).length : 0;
  const opts = (o, cur) => Object.entries(o).map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`).join('');
  modal(i >= 0 ? `Sửa hình thức ${h.ma}` : 'Thêm hình thức', `<div class="form">
    <label for="h_ma">Mã</label><input id="h_ma" value="${esc(h.ma)}" placeholder="VD TTXB">
    <label for="h_ten">Tên / ý nghĩa</label><input id="h_ten" value="${esc(h.ten)}">
    <label for="h_hg">Dùng cho</label><select id="h_hg">${opts(HT_HUONG, h.huong)}</select>
    <label for="h_nh">Nhóm</label><select id="h_nh">${opts(HT_NHOM, h.nhom)}</select>
    <label>Đối ứng</label><label><input type="checkbox" id="h_du" ${h.doiUng ? 'checked' : ''}> Xuất kho này phải có phiếu nhập ở kho kia (kiểm tra ghép cặp)</label>
    <label>Trạng thái</label><label><input type="checkbox" id="h_act" ${h.active ? 'checked' : ''}> Đang dùng</label>
    ${used ? `<div class="full muted">Đang có ${used} phiếu dùng mã này. Đổi mã sẽ cập nhật theo toàn bộ các phiếu.</div>` : ''}<div class="full" id="h_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xóa', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.hinhThuc.splice(i, 1); log('DANH_MUC', null, `Xóa hình thức ${h.ma}`); save(); render(); } }] : []),
    { label: 'Hủy' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#h_ma').value.trim().toUpperCase(), ten = d.querySelector('#h_ten').value.trim();
      const err = !ma ? 'Chưa nhập mã.' : trungMa(S.danhMuc.hinhThuc, ma, i) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên.' : null;
      if (err) { d.querySelector('#h_err').innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      if (i >= 0 && h.ma !== ma) { const nk0 = maDungKyKhoa('hinhThuc', h.ma); if (nk0) { d.querySelector('#h_err').innerHTML = `<div class="msg err">${nk0} phiếu của kỳ đã khóa sổ / lô đã đóng dùng hình thức ${esc(h.ma)} – không đổi mã được. Chỉ sửa tên, hoặc thêm hình thức mới và ngưng dùng mã cũ.</div>`; return false; } }
      snapshotUndo();
      const nh = { ma, ten, huong: d.querySelector('#h_hg').value, nhom: d.querySelector('#h_nh').value, doiUng: d.querySelector('#h_du').checked, active: d.querySelector('#h_act').checked };
      let n = 0; if (i >= 0 && h.ma !== ma) n = renameCode('hinhThuc', h.ma, ma);
      if (i >= 0) S.danhMuc.hinhThuc[i] = nh; else S.danhMuc.hinhThuc.push(nh);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} hình thức ${ma} – ${ten}${n ? ` (đổi mã từ ${h.ma}, cập nhật ${n} phiếu)` : ''}`); save(); render(); toast('Đã lưu danh mục hình thức.');
    } }]);
}


// Tìm phiếu đối ứng của một phiếu chuyển kho: theo cặp gắn sẵn (pairId / cùng phiếu cân), không có thì ghép cùng MT, khác kho, gần ngày nhất
function counterpartMap(list, wantLoai, wantKho, wantHt) {
  const c = cfg(), used = new Set(), res = new Map();
  const pool = S.phieu.filter(q => !q.deleted && q.loai === wantLoai && (!wantKho || q.kho === wantKho) && (!wantHt || q.hinhThuc === wantHt));
  for (const p of list) {
    let q = (p.pairId && pool.find(x => x.id === p.pairId)) || pool.find(x => x.pairId === p.id) || null;
    if (!q && p.nguon === 'CAN') { const pp = pairOf(p); if (pp && pool.includes(pp)) q = pp; }
    if (!q) {
      let best = null, bd = 1e9;
      for (const x of pool) {
        if (used.has(x.id) || x.kho === p.kho || E.r2(x.mt || 0) !== E.r2(p.mt || 0)) continue;
        const dd = Math.abs(Date.parse(x.ngay) - Date.parse(p.ngay)) / 864e5;
        if (dd <= c.pairDayTol && dd < bd) { best = x; bd = dd; }
      }
      q = best;
    }
    if (q && !used.has(q.id)) { used.add(q.id); res.set(p.id, q); }
  }
  return res;
}
function bulkHT(preset) {
  const c = cfg(), L = lists();
  const v = Object.assign({ loai: 'TT', kho: c.khoTrungChuyen, from: 'TT', to: 'TTXB', loai2: true, kho2: c.khoNhaMay, from2: 'TT', to2: 'TTXB', tu: '', den: '' }, preset || {});
  const lo = (id, cur) => `<select id="${id}"><option value="TT" ${cur === 'TT' ? 'selected' : ''}>Phiếu nhập</option><option value="XK" ${cur === 'XK' ? 'selected' : ''}>Phiếu xuất</option><option value="SX" ${cur === 'SX' ? 'selected' : ''}>Nhập sản xuất</option></select>`;
  const d = modal('Đổi hình thức hàng loạt', `<div class="form">
    <label>Phiếu cần đổi</label><div style="display:flex;gap:6px;flex-wrap:wrap">${lo('b_loai', v.loai)}<select id="b_kho">${khoOptions(v.kho, { blank: 'Mọi kho' })}</select></div>
    <label for="b_from">Hình thức</label><div style="display:flex;gap:6px;align-items:center"><select id="b_from">${htOptions(v.from, '', {})}</select> → <select id="b_to">${htOptions(v.to, '', {})}</select></div>
    <label for="b_tu">Khoảng ngày</label><div style="display:flex;gap:6px"><input type="date" id="b_tu" value="${v.tu}"><input type="date" id="b_den" value="${v.den}"></div>
    <label>Phiếu đối ứng</label><label><input type="checkbox" id="b_pair" ${v.loai2 ? 'checked' : ''}> Đổi luôn phiếu đối ứng ở kho kia</label>
    <label></label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap" id="b_pw"><select id="b_kho2">${khoOptions(v.kho2, { blank: 'Mọi kho' })}</select><select id="b_from2">${htOptions(v.from2, '', {})}</select> → <select id="b_to2">${htOptions(v.to2, '', {})}</select></div>
    <div class="full" id="b_prev"></div></div>`,
    [{ label: 'Hủy' }, { label: 'Đổi hình thức', cls: 'pri', fn: dd => {
      const pl = plan(dd); if (!pl.main.length) { toast('Không có phiếu nào phù hợp.'); return false; }
      snapshotUndo();
      const chg = (p, to, why) => { const before = JSON.parse(JSON.stringify(p)); p.hinhThuc = to; bump(p); log('DOI_HINH_THUC', p.id, `${before.hinhThuc} → ${to}${why}`, { before }); };
      pl.main.forEach(x => chg(x.p, x.to, ''));
      pl.pairs.forEach(x => chg(x.q, x.to, ' (phiếu đối ứng)'));
      log('DOI_HINH_THUC', null, `Đổi hàng loạt: ${pl.main.length} phiếu + ${pl.pairs.length} phiếu đối ứng`);
      save(); render(); toast(`Đã đổi ${pl.main.length} phiếu và ${pl.pairs.length} phiếu đối ứng.`);
    } }]);
  d.style.width = 'min(860px,96vw)';
  const plan = dd => {
    const g = x => dd.querySelector(x).value;
    const loai = g('#b_loai'), kho = g('#b_kho'), from = g('#b_from'), to = g('#b_to'), tu = g('#b_tu'), den = g('#b_den');
    const main = S.phieu.filter(p => !p.deleted && p.loai === loai && (!kho || p.kho === kho) && p.hinhThuc === from && (!tu || p.ngay >= tu) && (!den || p.ngay <= den)).map(p => ({ p, to }));
    let pairs = [], miss = [];
    if (dd.querySelector('#b_pair').checked && loai !== 'SX') {
      const m = counterpartMap(main.map(x => x.p), loai === 'TT' ? 'XK' : 'TT', g('#b_kho2'), g('#b_from2'));
      main.forEach(x => { const q = m.get(x.p.id); if (q) pairs.push({ q, to: g('#b_to2'), p: x.p }); else miss.push(x.p); });
    }
    return { main, pairs, miss, from, to };
  };
  const prev = () => {
    const pl = plan(d), sum = a => a.reduce((s, p) => s + (p.mt || 0), 0);
    d.querySelector('#b_pw').style.opacity = d.querySelector('#b_pair').checked ? 1 : 0.4;
    d.querySelector('#b_prev').innerHTML = `<div class="msg ${pl.main.length ? 'ok' : 'warn'}">${pl.main.length} phiếu (${f2(sum(pl.main.map(x => x.p)))} MT) đổi ${esc(pl.from)} → ${esc(pl.to)}${d.querySelector('#b_pair').checked ? `; ${pl.pairs.length} phiếu đối ứng (${f2(sum(pl.pairs.map(x => x.q)))} MT) cũng được đổi` : ''}.</div>
      ${pl.miss.length ? `<div class="msg warn">${pl.miss.length} phiếu không tìm thấy phiếu đối ứng (vẫn được đổi, phiếu kia giữ nguyên): ${pl.miss.slice(0, 8).map(p => `${dVN(p.ngay)} ${f2(p.mt)} MT${p.src && p.src.row ? ' (dòng ' + p.src.row + ')' : ''}`).join('; ')}${pl.miss.length > 8 ? '…' : ''}</div>` : ''}
      ${pl.main.length ? `<details><summary>Xem danh sách</summary><table class="g compact"><thead><tr><th>Ngày</th><th>Kho</th><th class="num">MT</th><th>Đợt</th><th>Phiếu đối ứng</th></tr></thead><tbody>${pl.main.map(x => { const pr = pl.pairs.find(y => y.p === x.p); return `<tr><td>${dVN(x.p.ngay)}</td><td>${esc(x.p.kho)}</td><td class="num">${f2(x.p.mt)}</td><td>${esc(x.p.dot)}</td><td>${pr ? `${esc(pr.q.kho)} ${dVN(pr.q.ngay)} ${esc(pr.q.hinhThuc)} → ${esc(pr.to)}` : '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></details>` : ''}`;
  };
  d.querySelectorAll('select,input').forEach(e => e.addEventListener('change', prev)); prev();
}
