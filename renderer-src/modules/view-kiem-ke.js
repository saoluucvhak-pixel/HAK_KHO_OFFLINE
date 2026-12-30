// Mô-đun: view-kiem-ke. Build ghép vào app.js tại dấu «MODULE:view-kiem-ke» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Kiểm kê ----------
VIEWS['kiem-ke'] = {
  html() {
    const rb = E.runningBalance(RP(), S.tieuHao), L = lists();
    const kk = latestKiemKe();
    const rows = L.kho.map(k => {
      const s = rb.find(x => x.kho === k), c = kk && kk.rows.find(r => r.kho === k);
      return { kho: k, so: s ? s.bd : 0, tt: c ? c.bdmt : null };
    });
    return `<div class="grid2"><div class="panel"><header><h2>Tồn sổ so với kiểm kê gần nhất</h2><span class="hint">${kk ? 'Ngày ' + kk.ngay : 'Chưa có biên bản'}</span></header>
      <table class="g"><thead><tr><th>Kho</th><th class="num">Tồn sổ BDMT</th><th class="num">Thực tế BDMT</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.kho)}</td><td class="num">${f2(r.so)}</td><td class="num">${r.tt == null ? '—' : f2(r.tt)}</td><td class="num ${r.tt == null ? '' : sgn(-Math.abs(r.so - r.tt))}">${r.tt == null ? '—' : f2(r.so - r.tt)}</td></tr>`).join('') || emptyRow(4, 'Chưa có kho để so sánh.')}
      </tbody></table><div class="pad muted">Tồn sổ tính đến hết dữ liệu hiện có, gồm mọi đợt. Nếu biên bản kiểm kê chỉ có số tổng, chọn kho "TẤT CẢ".</div></div>
      <div class="panel"><header><h2>Nhập biên bản kiểm kê</h2></header><div class="pad"><div class="form">
        <label for="k_ngay">Ngày kiểm kê</label><input type="date" id="k_ngay" value="${todayISO()}">
        <label for="k_kho">Kho</label>${sel('k_kho', ['TẤT CẢ', ...L.kho], '')}
        <label for="k_bd">Tồn thực tế BDMT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="k_bd">
        <label for="k_mt">Tồn thực tế MT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="k_mt" placeholder="Không bắt buộc">
        <label for="k_ng">Người kiểm kê</label><input id="k_ng">
        <label for="k_gc">Diễn giải</label><textarea id="k_gc" rows="2"></textarea>
        <div class="full"><button class="btn pri" id="k_save">Lưu biên bản</button></div></div></div></div></div>
      <div class="panel"><header><h2>Các lần kiểm kê</h2></header><table class="g"><thead><tr><th>Ngày</th><th>Kho</th><th class="num">BDMT</th><th class="num">MT</th><th>Người kiểm kê</th><th>Diễn giải</th><th></th></tr></thead><tbody>
      ${S.kiemKe.slice().sort((a, b) => b.ngay.localeCompare(a.ngay)).map(k => `<tr><td>${dVN(k.ngay)}</td><td>${esc(k.kho)}</td><td class="num">${f2(k.bdmt)}</td><td class="num">${f2(k.mt)}</td><td>${esc(k.nguoi)}</td><td class="wrap">${esc(k.ghiChu)}</td><td><button class="btn sm danger" data-kk="${esc(k.id)}">Xóa</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Chưa có biên bản nào.</td></tr>'}
      </tbody></table></div>`;
  },
  bind() {
    $('#k_save').onclick = () => {
      const bd = E.toNum($('#k_bd').value); if (bd == null) return toast('Chưa nhập tồn thực tế BDMT.');
      snapshotUndo();
      const k = { id: uid('KK'), ngay: $('#k_ngay').value, kho: $('#k_kho').value, bdmt: bd, mt: E.toNum($('#k_mt').value), nguoi: $('#k_ng').value.trim(), ghiChu: $('#k_gc').value.trim() };
      S.kiemKe.push(k); log('KIEM_KE', k.id, `${dVN(k.ngay)} ${k.kho} ${f2(k.bdmt)} BDMT`); save(); render(); toast('Đã lưu biên bản kiểm kê.');
    };
    document.querySelectorAll('[data-kk]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xóa biên bản kiểm kê', 'Lý do xóa:'); if (!r) return;
      snapshotUndo(); const i = S.kiemKe.findIndex(k => k.id === b.dataset.kk); const k = S.kiemKe.splice(i, 1)[0];
      log('KIEM_KE_XOA', k.id, `${JSON.stringify(k)} — ${r}`); save(); render();
    });
  },
};
