// Mô-đun: view-in-phieu. Build ghép vào app.js tại dấu «MODULE:view-in-phieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- In phiếu nhập / xuất kho ----------
function voucherHtml(ids) {
  const R = new Map(RP().map(p => [p.id, p])), cty = company(), thm = E.thMap(S.tieuHao);
  const pages = ids.map(id => R.get(id)).filter(Boolean).map(p => {
    const c = E.calc(p, thm), xk = p.loai === 'XK', sx = p.loai === 'SX', mt = xk ? c.xMT : sx ? c.sMT : c.nMT, bd = xk ? c.xBD : sx ? c.sBD : c.nBD, dk = mt > 0 && bd > 0 ? bd / mt : p.doKho;
    const pr = (p.pairId && R.get(p.pairId)) || pairOf(p), dt = (S.danhMuc.doiTac || []).find(d => d.ma === p.doiTac), kieu = kieuOf(p);
    const tieu = xk ? 'PHIẾU XUẤT KHO' : 'PHIẾU NHẬP KHO';
    const cach = sx ? `mẫu ${p.mauDN != null ? 'ĐN' : p.mauDH != null ? 'ĐH' : 'bình quân tháng'}` : p.doKhoTheo === 'THEO_XUAT' ? 'theo phiếu xuất' : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.hinhThuc === 'XB' ? 'chứng thư' : 'thực tế';
    const dong = (a, b) => `<tr><td class="k">${a}</td><td>${b}</td></tr>`;
    return `<section class="pg">
      <div class="hd"><div><b>${esc(cty.ten)}</b><br>${esc(cty.diaChi)}<br>MST: ${esc(cty.mst)}</div><div class="r">Mẫu nội bộ<br>Số: <b>${esc(p.soCT || '')}</b></div></div>
      <h1>${tieu}</h1><div class="c">Ngày ${p.ngay.slice(8, 10)} tháng ${p.ngay.slice(5, 7)} năm ${p.ngay.slice(0, 4)}</div>
      <table class="info">${dong('Kiểu phiếu', esc(kieu) + ' · hình thức ' + esc(p.hinhThuc) + ' – ' + esc(htTen(p.hinhThuc)))}${dong(xk ? 'Xuất tại kho' : 'Nhập tại kho', esc(p.kho) + ' – ' + esc(khoTen(p.kho)))}${pr ? dong(xk ? 'Kho nhận' : 'Từ kho', esc(pr.kho) + ' – ' + esc(khoTen(pr.kho)) + (pr.soCT ? ` (phiếu ${esc(pr.soCT)})` : '')) : ''}${dt ? dong('Đối tác', esc(dt.ma) + ' – ' + esc(dt.ten)) : ''}${dong('Lô (đợt vét bãi)', esc(p.dot))}${p.nguon === 'CAN' ? dong('Căn cứ', `${(p.canIds || []).length} phiếu cân`) : p.thamChieu ? dong('Căn cứ', esc(p.thamChieu) + (p.lyDo ? ' · lý do: ' + esc(p.lyDo) : '')) : ''}${p.dkTraTheoXuat ? dong('Độ khô trả mượn thực tế', 'lấy theo độ khô xuất') : ''}${p.dkThucTe != null ? dong('Độ khô trả mượn thực tế', `${f4(p.dkThucTe)} → quy khô theo đối tác ${f2((p.mt || 0) * p.dkThucTe)} BDMT`) : ''}${p.ghiChu ? dong('Diễn giải', esc(p.ghiChu)) : ''}</table>
      <table class="it"><thead><tr><th>STT</th><th>Tên hàng</th><th>ĐVT</th><th>Số lượng tươi (MT)</th><th>Độ khô</th><th>Cách tính độ khô</th><th>Quy khô (BDMT)</th></tr></thead>
      <tbody><tr><td class="c">1</td><td>Dăm gỗ keo${sx ? ` (từ ${f2(p.klGo)} tấn gỗ, tiêu hao ${E.fmt(((thm.get(`${p.ky}|${p.dot}`)) || 0) * 100, 2)}%)` : ''}</td><td class="c">tấn</td><td class="n">${f2(mt)}</td><td class="n">${f4(dk)}</td><td class="c">${esc(cach)}</td><td class="n">${f2(bd)}</td></tr></tbody>
      <tfoot><tr><td colspan="3" class="c"><b>Cộng</b></td><td class="n"><b>${f2(mt)}</b></td><td></td><td></td><td class="n"><b>${f2(bd)}</b></td></tr></tfoot></table>
      <div class="sg">${[['Người lập phiếu', cty.nguoiLap], [xk ? 'Người nhận hàng' : 'Người giao hàng', ''], ['Thủ kho', ''], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]].map(([a, b]) => `<div><b>${a}</b><i>(Ký, họ tên)</i><span>${esc(b || '')}</span></div>`).join('')}</div>
    </section>`;
  }).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu nhập xuất kho</title><style>
    @page{size:A5 landscape;margin:9mm 11mm}*{box-sizing:border-box}body{font:11.5px/1.45 "Times New Roman",serif;color:#000;margin:0}
    .pg{page-break-after:always;padding:0}.pg:last-child{page-break-after:auto}
    .hd{display:flex;justify-content:space-between;font-size:11px}.hd .r{text-align:right}
    h1{text-align:center;font-size:18px;margin:8px 0 0;letter-spacing:.5px}.c{text-align:center}.n{text-align:right;white-space:nowrap}
    table{border-collapse:collapse;width:100%}.info{margin:8px 0}.info td{padding:1px 4px;vertical-align:top}.info .k{width:130px;color:#333}
    .it th,.it td{border:1px solid #000;padding:4px 6px}.it th{background:#eee;font-weight:bold}
    .sg{display:grid;grid-template-columns:repeat(5,1fr);margin-top:12px;text-align:center}.sg i{display:block;font-size:10px}.sg span{display:block;margin-top:38px;font-weight:bold}
  </style></head><body>${pages}</body></html>`;
}
async function inPhieu(ids, pdf) {
  const html = voucherHtml(ids); if (!ids.length) return;
  const ten = ids.length === 1 ? ((S.phieu.find(p => p.id === ids[0]) || {}).soCT || 'Phieu') : `Phieu_${ids.length}_${todayISO()}`;
  if (NATIVE) { if (pdf) { const p = await window.native.savePdf({ html, landscape: true, defaultName: ten + '.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else window.native.printHtml({ html, landscape: true }); }
  else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
}
// Ghép tay: chọn phiếu đối ứng (cùng hình thức, khác kho, chưa ghép), gợi ý theo ngày và MT gần nhất
function ghepTay(id) {
  const p = S.phieu.find(x => x.id === id); if (!p) return;
  if (daKhoa(p.ngay) || loDong(p.dot)) return toast('Phiếu thuộc kỳ đã khóa / lô đã đóng.');
  const want = p.loai === 'XK' ? 'TT' : 'XK', days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  const cand = S.phieu.filter(q => E.isActive(q) && !q.tuDong && q.loai === want && q.hinhThuc === p.hinhThuc && q.kho !== p.kho && !q.pairId && !(want === 'TT' && S.phieu.some(z => z.pairId === q.id && !z.deleted)) && days(q.ngay, p.ngay) <= 31 && !daKhoa(q.ngay) && !loDong(q.dot))
    .map(q => Object.assign({ q }, { dd: days(q.ngay, p.ngay), dm: Math.abs((q.mt || 0) - (p.mt || 0)) })).sort((a, b) => a.dd - b.dd || a.dm - b.dm).slice(0, 40);
  if (!cand.length) return modal('Ghép cặp', `<p>Không có phiếu ${want === 'TT' ? 'nhập' : 'xuất'} hình thức ${esc(p.hinhThuc)} ở kho khác, chưa ghép, trong vòng 31 ngày.</p>${want === 'TT' ? '<p class="muted">Dùng nút "Tạo phiếu nhập đối ứng" trong phiếu xuất để tạo phiếu nhập mới.</p>' : ''}`, [{ label: 'Đóng' }]);
  modal(`Ghép ${p.loai === 'XK' ? 'phiếu xuất' : 'phiếu nhập'} ${p.soCT || ''} (${dVN(p.ngay)}, ${p.kho}, ${f2(p.mt)} MT) với ${want === 'TT' ? 'phiếu nhập' : 'phiếu xuất'}`, `<div class="tw" style="max-height:55vh"><table class="g compact"><thead><tr><th></th><th>Ngày</th><th>Số phiếu</th><th>Kho</th><th>Lô</th><th class="num">MT</th><th class="num">Lệch MT</th><th class="num">Độ khô</th><th>Ghi chú</th></tr></thead><tbody>
    ${cand.map((c, i) => `<tr><td><input type="radio" name="gt" value="${esc(c.q.id)}" ${i === 0 ? 'checked' : ''}></td><td>${dVN(c.q.ngay)}${c.dd ? ` <span class="muted">(${c.dd > 0 ? '±' : ''}${c.dd} ngày)</span>` : ''}</td><td><b>${esc(c.q.soCT || '')}</b></td><td>${esc(c.q.kho)}</td><td>${esc(c.q.dot)}</td><td class="num">${f2(c.q.mt)}</td><td class="num ${c.dm > 0.01 ? 'neg' : ''}">${f2(c.dm)}</td><td class="num">${f4(c.q.doKho)}</td><td class="muted">${esc((c.q.ghiChu || '').slice(0, 60))}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">Gợi ý theo ngày gần nhất rồi MT gần nhất. Hai phiếu khác MT vẫn ghép được (VD hao hụt trên đường) – phiếu chênh lệch tính theo BDMT của từng phiếu.</p>`,
    [{ label: 'Hủy' }, { label: 'Ghép cặp', cls: 'pri', fn: d => {
      const v = (d.querySelector('input[name=gt]:checked') || {}).value, q = S.phieu.find(x => x.id === v); if (!q) return false;
      snapshotUndo(); const o = S.phieu.find(x => x.id === id); o.pairId = q.id; q.pairId = o.id; bump(o); bump(q);
      log('GHEP_CAP', o.id, `Ghép ${o.soCT || o.id} ↔ ${q.soCT || q.id}`); save(); render();
      const n = o.loai === 'TT' ? o : q, au = S.phieu.find(x => x.tuDong && !x.deleted && x.refN === n.id);
      toast(`Đã ghép cặp ${o.soCT || ''} ↔ ${q.soCT || ''}.${au ? ` Phiếu chênh lệch tự động: ${au.loai === 'TT' ? 'nhập lại' : 'xuất thêm'} ${au.kho} ${f2(au.bdmt)} BDMT.` : ''}`);
    } }]);
}
// Bổ sung phiếu cân bằng MT cho các phiếu cân đối kho (theo tàu) đã lập trước bản 2.11 – để kho về 0 cả MT
function boSungCanBangMT() {
  const R = new Map(RP().map(p => [p.id, p])); let n = 0;
  S.phieu.filter(x => !x.deleted && x.nguon === 'CDXB' && x.loai === 'XK' && x.cdxbKho && cbMode(x.cdxbKho) === 'TAU' && !x.canBang).forEach(x => {
    if (S.phieu.some(q => !q.deleted && q.cdxbMain === x.id) || daKhoa(x.ngay) || loDong(x.dot)) return;
    const ps = (x.cdxbPhieuIds || []).map(id => R.get(id)).filter(p => p && E.isActive(p)); if (!ps.length) return;
    const sM = a => a.reduce((s0, p) => s0 + (p.mt || 0), 0), sn = ps.filter(p => p.loai !== 'XK'), sx = ps.filter(p => p.loai === 'XK');
    const pos = x.kho === x.cdxbKho, mtCon = (sM(sn) - sM(sx)) - (pos ? 1 : -1) * (x.mt || 0);
    if (Math.abs(mtCon) < 0.005) return;
    S.phieu.push({ id: uid(mtCon > 0 ? 'XK' : 'TT'), loai: mtCon > 0 ? 'XK' : 'TT', kho: x.cdxbKho, ngay: x.ngay, ky: x.ky, dot: x.dot, hinhThuc: 'CDXB', nguon: 'CDXB', mt: Math.abs(mtCon), bdmt: 0, doKho: null, bdmtTay: true, doKhoTheo: 'TAY', canBang: true, cbBD: 0, cdxbMain: x.id, trangThai: 'THUC_TE', deleted: false,
      ghiChu: `Cân bằng MT kho ${x.cdxbKho} sau cân đối ${dVN(x.ngay)}: chênh cân – giám định ${f2(mtCon)} MT (BDMT 0)`, createdAt: nowStr(), createdBy: curUser(), version: 1 });
    n++;
  });
  return n;
}
