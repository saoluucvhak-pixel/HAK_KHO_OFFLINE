// Mô-đun: core-tien-ich. Build ghép vào app.js tại dấu «MODULE:core-tien-ich» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= TIỆN ÍCH GIAO DIỆN =================
function toastLong(m, level) { const d = document.createElement('div'); d.textContent = (level === 'warn' ? '⚠ ' : '') + m; d.style.cssText = 'border-left:4px solid var(--neg);max-width:520px'; d.title = 'Bấm để đóng'; d.onclick = () => d.remove(); $('#toast').appendChild(d); setTimeout(() => d.remove(), 20000); }
// Thao tác chỉ ADMIN (mở khóa sổ, xóa toàn bộ, dọn phiếu đã xóa): hỏi vai trò từ main trước khi đổi dữ liệu trong bộ nhớ.
// Main process vẫn tự chặn khi ghi; hỏi trước để thao tác bị từ chối không nằm lại trong bộ nhớ và làm hỏng các lần lưu sau.
async function chiAdmin(viec) {
  if (!NATIVE || !window.native.accountIsAdmin) return true;
  let ok = false; try { ok = await window.native.accountIsAdmin(); } catch (e) { ok = false; }
  if (!ok) toastLong(`${viec}: cần đăng nhập bằng tài khoản Quản trị (ADMIN). Tài khoản nhập liệu / chỉ xem không làm được thao tác này.`, 'warn');
  return !!ok;
}
function toast(m) { const d = document.createElement('div'); d.textContent = m; $('#toast').appendChild(d); setTimeout(() => d.remove(), 4200); }
// Esc / đóng hộp thoại không qua nút = bấm nút Hủy (nút có nhãn Hủy / Đóng / Bỏ qua / Không có hàm xử lý). Trước đây Esc làm
// lời hứa của confirmReason và các hộp thoại chờ trả lời không bao giờ kết thúc (nút gọi đứng im, lần bấm sau bị chặn).
function modal(title, body, buttons) {
  const NHAN_HUY = /^(Hủy|Hu\u1ef7|Đóng|Bỏ qua|Không)$/;   // \u1ef7: cách viết cũ (y có dấu hỏi trên chữ y)
  const d = $('#dlg');
  let xong = false;
  // Gọi modal() khi hộp thoại đang mở (VD cảnh báo xuất vượt tồn mở từ nút của hộp phiếu trùng): thay nội dung tại chỗ,
  // bỏ trạng thái "đang xử lý" của hộp cũ để nút hộp mới bấm được, không gọi showModal() lần hai (InvalidStateError).
  if (d.open) delete d.dataset.busy;
  const tok = Math.random().toString(36).slice(2); d.dataset.tok = tok; d.style.width = '';
  d.innerHTML = `<header>${esc(title)}</header><div class="body">${body}</div><footer></footer>`;
  const ft = d.querySelector('footer');
  (buttons || [{ label: 'Đóng' }]).forEach(b => {
    const el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
    // D-1: chống bấm đúp & khóa gửi đúp dùng chung (v3.2.2). Khóa tất cả nút (disabled + loading text) ngay khi người dùng bấm Lưu/Nhập; trả false hoặc lỗi -> mở lại, hộp thoại giữ nguyên.
    if (b.id) el.id = b.id;
    el.disabled = !!b.disabled;
    el.onclick = async () => {
      if (d.dataset.busy || el.dataset.busy) return;
      el.dataset.busy = '1'; d.dataset.busy = '1';
      const nhan = el.textContent; let khoa = false;
      const allBtns = Array.from(ft.children);
      const wasDisabled = allBtns.map(btn => btn.disabled);
      try {
        if (b.fn) {
          khoa = true;
          for (let i = 0; i < allBtns.length; i++) allBtns[i].disabled = true;
          el.textContent = 'Đang xử lý…'; el.dataset.loading = '1'; // vòng quay hiện bằng CSS (.btn[data-loading]::before)
          const r = await b.fn(d);
          if (r === false) return;
        }
        if (d.dataset.tok === tok) { xong = true; d.close(); }
      } finally {
        if (d.dataset.tok === tok) delete d.dataset.busy;
        delete el.dataset.busy;
        if (khoa) {
          for (let i = 0; i < allBtns.length; i++) allBtns[i].disabled = wasDisabled[i];
          el.textContent = nhan; delete el.dataset.loading;
        }
      }
    };
    ft.appendChild(el);
  });
  d.oncancel = e => { if (d.dataset.busy) e.preventDefault(); };
  // Enter = bấm nút chính (.pri) của hộp thoại, giống Ctrl+S. Không áp dụng khi: đang gõ bộ gõ tiếng Việt (isComposing),
  // con trỏ ở <textarea> / nút / liên kết / ô có gợi ý (list=) / vùng soạn thảo, ô tự xử lý Enter (preventDefault),
  // ô gắn data-no-enter, hộp đang xử lý, hoặc hộp có 0 hay từ 2 nút chính trở lên (không đoán nút nào).
  d.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.defaultPrevented || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (d.dataset.tok !== tok || d.dataset.busy) return;
    const t = e.target;
    if (!t || !t.closest || t.closest('[data-no-enter]') || t.isContentEditable) return;
    const tag = String(t.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A' || (tag === 'INPUT' && (t.hasAttribute('list') || /^(button|submit|reset|checkbox|radio|file)$/i.test(t.type || '')))) return;
    const pri = Array.from(ft.querySelectorAll('button.pri'));
    if (pri.length !== 1 || pri[0].disabled) return;
    e.preventDefault();
    pri[0].click();
  };
  const nutHuy = (buttons || []).find(b => b && b.fn && NHAN_HUY.test(String(b.label || '').trim()));
  d.onclose = () => { if (d.dataset.tok !== tok || xong) return; xong = true; if (nutHuy) { try { const r = nutHuy.fn(d); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch (e) { /* hộp thoại đã đóng */ } } };
  if (!d.open) d.showModal();
  const first = d.querySelector('input,select,textarea'); if (first) first.focus();
  return d;
}
// Định dạng số dùng chung (vi-VN qua E.fmt: dấu chấm ngăn nghìn, dấu phẩy thập phân). Trống / không phải số → '—'.
const laSo = x => x !== null && x !== '' && x !== undefined && isFinite(+x);
const fmtTan = (x, nd) => (laSo(x) ? E.fmt(+x, nd == null ? 2 : nd) : '—');            // tấn, mặc định 2 số lẻ
const fmtKg = x => (laSo(x) ? E.fmt(+x, 0) : '—');                                    // kg, số nguyên
const fmtPct = (x, nd) => (laSo(x) ? E.fmt(+x, nd == null ? 1 : nd) + '%' : '—');    // phần trăm, mặc định 1 số lẻ
const cssPct = x => (laSo(x) ? Math.max(0, Math.min(100, +x)).toFixed(1) : '0') + '%'; // độ rộng thanh % trong style (luôn dấu chấm)
const fmtSize = b => { if (!laSo(b) || +b < 0) return '—'; b = +b; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return E.fmt(b, i ? 1 : 0) + ' ' + u[i]; };
// Dòng "chưa có dữ liệu" dùng chung cho bảng trống; cols = 0 → trải hết bảng (colspan lớn).
function emptyRow(cols, text) { return `<tr><td colspan="${cols || 99}" class="empty">${esc(text || 'Chưa có dữ liệu.')}</td></tr>`; }
// Hộp xác nhận cùng kiểu giao diện (thay hộp xác nhận mặc định của trình duyệt): Hủy / Esc → false, nút chính → true.
function xacNhan(title, noiDung, nhanOk, kieuOk) {
  return new Promise(res => {
    let da = false; const xong = v => { if (!da) { da = true; res(v); } };
    modal(title, noiDung, [{ label: 'Hủy', fn: () => xong(false) }, { label: nhanOk || 'Tiếp tục', cls: kieuOk || 'pri', fn: () => xong(true) }]);
  });
}
function confirmReason(title, text) {
  return new Promise(res => {
    modal(title, `<p>${text}</p><textarea id="reason" rows="3" style="width:100%" placeholder="Bắt buộc nhập lý do"></textarea><div id="rerr"></div>`, [
      { label: 'Hủy', fn: () => res(null) },
      { label: 'Xác nhận', cls: 'pri', fn: d => { const v = d.querySelector('#reason').value.trim(); if (!v) { d.querySelector('#rerr').innerHTML = '<div class="msg err">Chưa nhập lý do.</div>'; return false; } res(v); } },
    ]);
  });
}
let resolvedCache = null;
let cacheKey = null;
const cacheOk = () => { const k = [S.phieu, S.canXe, S.tieuHao, dataVer, S.phieu.length, JSON.stringify(S.cfg || {}), (S.danhMuc && S.danhMuc.kho || []).length]; const same = cacheKey && k.every((v, i) => v === cacheKey[i]); if (!same) { cacheKey = k; resolvedCache = null; issuesCache = null; } return same; };
const RS = () => { cacheOk(); return resolvedCache || (resolvedCache = E.resolve(S.phieu, S.tieuHao, cfg())); };
const RP = () => RS().list;
const byId = () => new Map(RP().map(p => [p.id, p]));
let issuesCache = null;
// Kiểm tra chồng lấn dữ liệu: phiếu điều chỉnh trùng, cặp xuất – nhập ghép sai, cân đối / bù trừ chọn trùng phiếu, phiếu nhập trùng
function kiemTraChongLan() {
  const out = [], act = S.phieu.filter(p => !p.deleted), PM = new Map(S.phieu.map(p => [p.id, p])), add = (level, id, rule, msg) => out.push({ level, id, rule, msg });
  const sct = p => p.soCT || p.id;
  // 1. phiếu chênh lệch
  const clBy = new Map(); act.filter(p => p.chenhCua).forEach(p => { const a = clBy.get(p.chenhCua) || []; a.push(p); clBy.set(p.chenhCua, a); });
  clBy.forEach((a, xid) => { const x = PM.get(xid);
    if (a.length > 1) a.slice(1).forEach(p => add('CAO', p.id, 'CL_TRUNG', `Phiếu xuất ${x ? sct(x) : xid} có ${a.length} phiếu chênh lệch – chỉ được 1.`));
    if (!x || x.deleted) a.forEach(p => add('CAO', p.id, 'CL_MO_COI', 'Phiếu chênh lệch không còn phiếu xuất gốc.'));
    else if ((x.loai === 'XK' && (x.dkTraTheoXuat || (x.dkThucTe == null && !S.phieu.some(n => !n.deleted && n.loai === 'TT' && (n.pairId === x.id || x.pairId === n.id) && n.doKhoTheo !== 'THEO_XUAT' && n.doKho != null))))) a.forEach(p => add('CAO', p.id, 'CL_THUA', `Phiếu xuất ${sct(x)} không có độ khô thực tế riêng (lấy theo độ khô xuất) nhưng vẫn còn phiếu chênh lệch – phiếu thừa.`));
    else if (x.canDoiId || x.canDoiTcId) a.forEach(p => add('CAO', p.id, 'CL_CHONG_CAN_DOI', `Phiếu xuất ${sct(x)} vừa có phiếu chênh lệch vừa nằm trong phiếu cân đối – chênh lệch bị tính hai lần.`)); });
  // 2. cặp xuất – nhập
  const rev = new Map(); act.forEach(p => { if (p.pairId && p.loai === 'XK') { const a = rev.get(p.pairId) || []; a.push(p); rev.set(p.pairId, a); } });
  rev.forEach((a, nid) => { if (a.length > 1) add('CAO', nid, 'CAP_TRUNG', `Phiếu nhập ${sct(PM.get(nid) || { id: nid })} được ${a.length} phiếu xuất cùng ghép (${a.map(sct).join(', ')}).`); });
  act.filter(p => p.pairId && p.loai === 'TT' && !p.chenhCua && !['CDXB', 'DGL', 'TON_DAU', 'CHUYEN_LO', 'KQL', 'DCAM'].includes(p.nguon)).forEach(n => { const x = PM.get(n.pairId);
    if (!x || x.deleted) add('TRUNG_BINH', n.id, 'CAP_MO_COI', 'Phiếu nhập ghép với phiếu xuất đã xóa / không tồn tại.');
    else { if (x.pairId && x.pairId !== n.id) add('CAO', n.id, 'CAP_LECH', `Ghép lệch: phiếu nhập trỏ tới ${sct(x)} nhưng ${sct(x)} lại ghép với phiếu khác.`);
      if (x.kho === n.kho) add('TRUNG_BINH', n.id, 'CAP_CUNG_KHO', `Cặp ${sct(x)} – ${sct(n)} cùng một kho.`);
      if (x.hinhThuc !== n.hinhThuc) add('TRUNG_BINH', n.id, 'CAP_KHAC_HT', `Cặp ${sct(x)} (${x.hinhThuc}) – ${sct(n)} (${n.hinhThuc}) khác hình thức.`); } });
  act.filter(p => p.nguon === 'CDTD' || (p.nguon === 'CDTC' && (p.cdtcPairIds || p.cdtcMuonIds))).forEach(p => add('CAO', p.id, 'CD_KIEU_CU', 'Phiếu cân đối kiểu cũ (trung chuyển / trao đổi / trả mượn) – chênh lệch nay tính bằng phiếu chênh lệch theo phiếu xuất; phiếu này có thể tính trùng hoặc trỏ tới phiếu đã xóa.'));
  act.filter(p => p.cdxbPhieuIds).forEach(p => { const mat = p.cdxbPhieuIds.filter(i => { const q = PM.get(i); return !q || q.deleted; }); if (mat.length) add('THAP', p.id, 'CD_PHIEU_XOA', `Phiếu cân đối gồm ${mat.length} phiếu đã xóa.`); });
  // 3. cân đối xuất bán / bù trừ chọn trùng phiếu
  const cdBy = new Map(); act.filter(p => p.nguon === 'CDXB' && p.loai === 'XK' && !p.canBang && p.cdxbPhieuIds).forEach(c => c.cdxbPhieuIds.forEach(i => { const a = cdBy.get(i) || []; a.push(c); cdBy.set(i, a); }));
  cdBy.forEach((a, i) => { if (a.length > 1 && PM.get(i) && !PM.get(i).deleted) add('CAO', i, 'CD_TRUNG', `Phiếu nằm trong ${a.length} phiếu cân đối xuất bán (${a.map(c => dVN(c.ngay)).join(', ')}).`); });
  const btBy = new Map(); (S.buTruMuon || []).forEach(b => (b.phieuIds || []).forEach(i => btBy.set(i, (btBy.get(i) || 0) + 1)));
  btBy.forEach((n, i) => { if (n > 1 && PM.get(i) && !PM.get(i).deleted) add('CAO', i, 'BT_TRUNG', `Phiếu nằm trong ${n} phiếu bù trừ mượn.`); });
  // 4. phiếu cân dùng cho nhiều phiếu
  const canBy = new Map(); act.forEach(p => (p.canIds || []).forEach(c => { const a = canBy.get(c) || []; a.push(p); canBy.set(c, a); }));
  canBy.forEach((a) => { if (a.length > 1) a.slice(1).forEach(p => add('CAO', p.id, 'CAN_TRUNG', `Xe cân đã nằm trong phiếu ${sct(a[0])} – bị đưa vào ${a.length} phiếu.`)); });
  // 5. phiếu nghiệp vụ trùng hệt nhau (bấm lưu 2 lần, nhập trùng file)
  const key = new Map(); act.filter(p => !p.chenhCua && !p.tuDong && !E.HE_THONG_NGUON.includes(p.nguon)).forEach(p => {
    const k = [p.ngay, p.loai, p.kho, p.hinhThuc, p.doiTac || '', E.r6(p.mt || p.klGo || 0), E.r6(p.doKho || p.mauDN || 0)].join('|'); const a = key.get(k) || []; a.push(p); key.set(k, a); });
  key.forEach(a => { if (a.length > 1) a.slice(1).forEach(p => add('TRUNG_BINH', p.id, 'PHIEU_TRUNG', `Trùng hệt phiếu ${sct(a[0])} (cùng ngày, kho, hình thức, số lượng, độ khô) – kiểm tra có nhập 2 lần không.`)); });
  // 6. số phiếu trùng
  const so = new Map(); act.forEach(p => { if (p.soCT) so.set(p.soCT, (so.get(p.soCT) || 0) + 1); });
  so.forEach((n, k) => { if (n > 1) act.filter(p => p.soCT === k).slice(1).forEach(p => add('TRUNG_BINH', p.id, 'SO_CT_TRUNG', `Số phiếu ${k} bị trùng.`)); });
  return out;
}
function donCanDoiCu() { // phiếu cân đối kiểu cũ (trung chuyển / trao đổi / trả mượn) còn sót và danh sách phiếu đã xóa trong cân đối tàu
  let nb = 0, nc = 0; const bo = S.phieu.filter(p => !p.deleted && (p.nguon === 'CDTD' || (p.nguon === 'CDTC' && (p.cdtcPairIds || p.cdtcMuonIds))) && !daKhoa(p.ngay) && !loDong(p.dot));
  const ids = new Set(bo.map(p => p.id)); bo.forEach(p => { p.deleted = true; p.deletedReason = 'Phiếu cân đối kiểu cũ – chuyển sang phiếu chênh lệch theo phiếu xuất'; bump(p); nb++; });
  S.phieu.forEach(p => { if (p.canDoiTcId && ids.has(p.canDoiTcId)) { delete p.canDoiTcId; bump(p); } });
  const PM = new Map(S.phieu.map(p => [p.id, p]));
  S.phieu.forEach(p => { if (!p.deleted && p.cdxbPhieuIds && !loDong(p.dot)) { const k = p.cdxbPhieuIds.filter(i => PM.get(i) && !PM.get(i).deleted); if (k.length !== p.cdxbPhieuIds.length) { p.cdxbPhieuIds = k; bump(p); nc++; } } });
  if (nb || nc) log('DON_DU_LIEU', null, `Chuyển ${nb} phiếu cân đối kiểu cũ sang phiếu chênh lệch; làm sạch ${nc} danh sách phiếu trong cân đối tàu`);
  return nb + nc;
}
// Mở lại lô đã đóng: bỏ phiếu kết quả lô, phiếu chuyển tồn sang lô sau; giữ số kiểm kê cũ để điền sẵn khi kiểm kê lại
function moLaiLo(ma, lyDo) {
  { const l0 = loOf(ma); if (l0 && l0.luuTru) return toastAction(`Lô ${ma} đã lưu trữ – Khôi phục lô trước (Cài đặt & sao lưu → Lưu trữ).`, 'Mở Lưu trữ', () => moCaiDat('luutru')); }
  const lo = loOf(ma); if (!lo || lo.trangThai !== 'DONG') return toast('Lô chưa đóng.');
  const kk = lo.kiemKe || {}; if (kk.ngay && daKhoa(kk.ngay)) return toast(`Ngày kiểm kê ${dVN(kk.ngay)} thuộc kỳ đã khóa sổ – mở khóa sổ trước.`);
  { const ls = loSauDaChot(kk); if (ls) return toastLong(`Không mở lại được lô ${ma}: lô kế tiếp ${ls.ma} (nhận tồn đầu từ kiểm kê lô ${ma}) ${loSauTrangThai(ls)}. Mở lại lô ${ls.ma} trước, nếu không tồn đầu lô ${ls.ma} sẽ bị xóa khỏi số liệu đã chốt.`, 'warn'); }
  snapshotUndo();
  const bo = S.phieu.filter(p => !p.deleted && ((p.nguon === 'KQL' && p.kqlLo === ma) || (p.nguon === 'TON_DAU' && ((p.loai === 'XK' && p.dot === ma) || (p.loai === 'TT' && p.dot === kk.loSau && p.ngay === kk.ngay && /từ kiểm kê lô/.test(p.ghiChu || ''))))));
  bo.forEach(p => { p.deleted = true; p.deletedReason = 'Mở lại lô ' + ma + ': ' + lyDo; bump(p); });
  lo.trangThai = 'MO'; lo.kiemKeCu = kk; delete lo.kiemKe; delete lo.ngayDong;
  log('MO_LAI_LO', null, `Mở lại lô ${ma}: ${lyDo} (bỏ ${bo.length} phiếu kết quả lô / chuyển tồn)`);
  DL.lo = ma; save(); render();
  toast(`Đã mở lại lô ${ma}. Sửa phiếu xong vào Kiểm kê & đóng lô để đóng lại (số kiểm kê cũ đã điền sẵn).`);
}
