// Mô-đun: view-tablet. Build ghép vào app.js tại dấu «MODULE:view-tablet» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Màn hình tại bãi (tablet) ----------
const TB = { kho: '' };
VIEWS['tablet'] = {
  html() {
    const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
    if (!TB.kho || !khos.includes(TB.kho)) TB.kho = khos[0] || '';
    const R = RP();
    const cho = R.filter(p => !p.deleted && p.loai === 'TT' && p.kho === TB.kho && (cfg().chuyenCodes || []).includes(p.hinhThuc) && p.doKhoTheo !== 'THEO_XUAT' && p.doKho == null && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)).slice(0, 30);
    const sx = R.filter(p => !p.deleted && p.loai === 'SX' && p.kho === TB.kho && p.mauDN == null && p.mauDH == null && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)).slice(0, 15);
    const ton = E.tonKho(R, S.tieuHao, TB.kho, todayISO());
    return `<div class="tb">
    <div class="tabs">${khos.map(k => `<a href="#tablet" data-k="${esc(k)}" class="${TB.kho === k ? 'on' : ''}">Kho ${esc(k)}</a>`).join('')}</div>
    <div class="tbgrid">
      <section class="panel"><header><h2>1. Xác nhận nhận hàng trung chuyển</h2><span class="hint">${cho.length} phiếu chờ độ khô thực tế</span></header>
        ${cho.map(p => `<div class="tbrow" data-id="${esc(p.id)}"><div><b>${dVN(p.ngay)}</b> · ${esc(p.hinhThuc)} · lô ${esc(p.dot)}<br><span class="muted">${f2(p.mt)} MT${p.nguon === 'CAN' ? ` · ${(p.canIds || []).length} xe` : ''}</span></div><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Độ khô 0,xxxx" class="tbdk"><button class="btn pri tbok">Xác nhận</button></div>`).join('') || '<div class="empty">Không có phiếu nào chờ độ khô.</div>'}
      </section>
      <section class="panel"><header><h2>2. Ghi mẫu độ khô sản xuất (NTP)</h2><span class="hint">${sx.length} phiếu chưa có mẫu</span></header>
        ${sx.map(p => `<div class="tbrow" data-id="${esc(p.id)}"><div><b>${dVN(p.ngay)}</b> · lô ${esc(p.dot)}<br><span class="muted">${f2(p.klGo)} tấn gỗ</span></div><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Mẫu ĐN" class="tbdn"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Mẫu ĐH" class="tbdh"><button class="btn pri tbmau">Lưu</button></div>`).join('') || '<div class="empty">Các phiếu sản xuất đã có mẫu.</div>'}
      </section>
      <section class="panel"><header><h2>3. Kiểm kê nhanh kho ${esc(TB.kho)}</h2><span class="hint">Tồn sổ hiện tại ${f2(ton.bd)} BDMT · ${f2(ton.mt)} MT</span></header><div class="pad">
        <div class="form"><label for="tb_bd">Tồn thực tế BDMT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="tb_bd">
        <label for="tb_dk">Độ khô thực tế</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="tb_dk">
        <label for="tb_gc">Ghi chú / số đống</label><input id="tb_gc"></div>
        <p><button class="btn pri" id="tb_kk" style="width:100%">Lưu biên bản kiểm kê</button></p><p class="muted" style="font-size:12.5px">Biên bản dùng để đối chiếu; đóng lô làm ở mục Kiểm kê & đóng lô.</p></div>
      </section>
    </div></div>`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-k]').forEach(a => a.onclick = e => { e.preventDefault(); TB.kho = a.dataset.k; render(); });
    document.querySelectorAll('.tbok').forEach(b => b.onclick = () => {
      const row = b.closest('.tbrow'), p = S.phieu.find(x => x.id === row.dataset.id), v = E.toNum(row.querySelector('.tbdk').value);
      if (p && chanKhoa(p.ngay, 'sửa')) return;
      if (!p || v == null || v <= 0 || v >= 1) return toast('Nhập độ khô trong khoảng 0–1.');
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p)); p.doKho = v; p.doKhoTheo = 'TAY'; p.bdmtTay = false; p.bdmt = p.mt != null ? p.mt * v : null; p.nhanBoi = curUser(); bump(p);
      log('XAC_NHAN_NHAN_HANG', p.id, `Độ khô thực tế ${v} tại kho ${p.kho}`, { before }); save(); render(); toast('Đã xác nhận nhận hàng.');
    });
    document.querySelectorAll('.tbmau').forEach(b => b.onclick = () => {
      const row = b.closest('.tbrow'), p = S.phieu.find(x => x.id === row.dataset.id), dn = E.toNum(row.querySelector('.tbdn').value), dh = E.toNum(row.querySelector('.tbdh').value);
      if (p && chanKhoa(p.ngay, 'sửa')) return;
      if (!p || (dn == null && dh == null) || [dn, dh].some(v => v != null && (v <= 0 || v >= 1))) return toast('Nhập mẫu ĐN hoặc ĐH trong khoảng 0–1.');
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p)); p.mauDN = dn; p.mauDH = dh; p.doKho = null; bump(p);
      log('GHI_MAU', p.id, `Mẫu ĐN ${dn ?? '—'}, ĐH ${dh ?? '—'}`, { before }); save(); render(); toast('Đã lưu mẫu độ khô.');
    });
    $('#tb_kk').onclick = () => {
      const bd = E.toNum($('#tb_bd').value); if (bd == null) return toast('Nhập tồn thực tế BDMT.');
      if (bd < 0) return toast('Tồn thực tế BDMT không được âm.');
      { const dk0 = E.toNum($('#tb_dk').value); if (dk0 != null && (dk0 <= 0 || dk0 >= 1)) return toast('Độ khô thực tế phải trong khoảng 0–1 (VD 0,4773).'); }
      if (!assertWritable({ ngay: todayISO() }, 'lưu biên bản kiểm kê')) return;
      snapshotUndo(); const k = { id: uid('KK'), ngay: todayISO(), kho: TB.kho, bdmt: bd, mt: (() => { const d = E.toNum($('#tb_dk').value); return d ? bd / d : null; })(), nguoi: curUser(), ghiChu: $('#tb_gc').value.trim() };
      S.kiemKe.push(k); log('KIEM_KE', k.id, `${dVN(k.ngay)} ${k.kho} ${f2(bd)} BDMT (tại bãi)`); save(); render(); toast('Đã lưu biên bản kiểm kê.');
    };
  },
};
