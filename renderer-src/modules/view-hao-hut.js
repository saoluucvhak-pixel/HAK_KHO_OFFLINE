// Mô-đun: view-hao-hut. Build ghép vào app.js tại dấu «MODULE:view-hao-hut» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Theo dõi hao hụt theo tháng trong lô ----------
// Hao hụt thực BDMT chỉ biết khi kiểm kê lô (phiếu kết quả lô KQL); phân bổ về từng tháng theo tồn bình quân × số ngày tồn; so với định mức %/tháng
const HH = { lo: '', kho: '' };
function haoHutLo(lo, kho) {
  const thm = E.thMap(S.tieuHao), R = RP().filter(p => E.isActive(p) && p.dot === lo && p.kho === kho);
  const kq = R.filter(p => p.nguon === 'KQL'), ps = R.filter(p => !kq.includes(p)).sort((a, b) => a.ngay.localeCompare(b.ngay)); // KQK (chốt kho) là phiếu chuyển thật, không phải kiểm kê
  if (!ps.length && !kq.length) return null;
  const v = p => { const c = E.calc(p, thm); return [c.nMT + c.sMT, c.nBD + c.sBD, c.xMT, c.xBD]; };
  const months = []; let cur = null, ton = 0, tonMT = 0;
  const endOf = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const kqNgay = kq.length ? kq.map(p => p.ngay).sort().pop() : null, last = kqNgay || (ps.length ? ps[ps.length - 1].ngay : null);
  let i = 0, ym = (ps[0] || kq[0]).ngay.slice(0, 7);
  while (ym <= last.slice(0, 7)) {
    const row = { ym, dau: ton, nBD: 0, xBD: 0, nMT: 0, xMT: 0 }; let w = 0, prevD = ym + '-01', t = ton;
    const den = ym === last.slice(0, 7) ? last : endOf(ym);
    while (i < ps.length && ps[i].ngay.slice(0, 7) === ym) { const p = ps[i++], a = v(p); const days = Math.max(0, (new Date(p.ngay) - new Date(prevD)) / 864e5); w += Math.max(t, 0) * days; prevD = p.ngay; t += a[1] - a[3]; tonMT += a[0] - a[2]; row.nBD += a[1]; row.xBD += a[3]; row.nMT += a[0]; row.xMT += a[2]; }
    w += Math.max(t, 0) * Math.max(0, (new Date(den) - new Date(prevD)) / 864e5 + 1);
    row.cuoi = t; row.w = w; row.ngay = (new Date(den) - new Date(ym + '-01')) / 864e5 + 1; row.tbq = row.ngay > 0 ? w / row.ngay : 0;
    ton = t; months.push(row);
    const [y, m] = ym.split('-').map(Number); ym = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const dm = (cfg().haoHutDinhMuc != null ? cfg().haoHutDinhMuc : 0.3) / 100, W = months.reduce((a, r) => a + r.w, 0);
  const hh = kq.reduce((a, p) => a + (p.loai === 'XK' ? 1 : -1) * (E.effBdmt(p) || 0), 0); // dương = hao hụt, âm = thừa
  months.forEach(r => { r.dinhMuc = r.tbq * dm * (r.ngay / 30); r.haoHut = kq.length && W > 0 ? hh * r.w / W : null; });
  const tN = months.reduce((a, r) => a + r.nBD, 0), tX = months.reduce((a, r) => a + r.xBD, 0), tDM = months.reduce((a, r) => a + r.dinhMuc, 0);
  return { lo, kho, months, kiemKe: !!kq.length, kqNgay, hh, tN, tX, tonSo: ton, thucTe: ton - hh, tDM, pct: tN > 0 ? hh / tN * 100 : null, dm: dm * 100 };
}
// ---------- Hao hụt vận chuyển định kỳ (định mức theo BDMT mỗi lần bốc xếp) ----------
function vcDkLo(lo, kho) {
  let w = 0, s = 0; RP().forEach(p => { if (E.isActive(p) && p.loai === 'SX' && p.dot === lo && p.kho === kho && p.doKho > 0 && p.klGo > 0) { s += p.doKho * p.klGo; w += p.klGo; } });
  return w > 0 ? s / w : 0.45;
}
// ---------- Hao hụt vận chuyển theo từng phiếu xuất ----------
// Mỗi phiếu xuất chở rời kho (cfg.vcHinhThuc) sinh một phiếu hao hụt HH cùng ngày, lô, kho: BDMT = BDMT phiếu × tỷ lệ mỗi lần bốc xếp.
// Phiếu HH gắn phiếu xuất qua hhCua. Sửa phiếu xuất thì phiếu HH cập nhật theo; xóa phiếu xuất thì phiếu HH bị hủy.
// Lô đã đóng và ngày đã khóa sổ không đổi. Phiếu HH cũ lập theo tháng của lô đang mở được thay bằng phiếu theo từng phiếu xuất.
function syncHHPhieu(opts = {}) {
  const c = cfg(), rate = Number(c.haoHutVanChuyen || 0);
  if (XEM_LT || !(rate > 0)) return 0;
  const onlyLo = opts.lo || null, r4 = x => Math.round(x * 10000) / 10000;
  const mo = p => !daKhoa(p.ngay) && !loDong(p.dot) && (!onlyLo || p.dot === onlyLo);
  const vc = E.dinhMucVanChuyen(RP(), c), theoPX = new Map();
  S.phieu.forEach(h => { if (h.nguon === 'HAO_HUT_VC' && h.hhCua) theoPX.set(h.hhCua, h); });
  let n = 0;
  // 1. phiếu HH theo tháng (chưa gắn phiếu xuất) của lô đang mở: thay bằng phiếu theo từng phiếu xuất
  S.phieu.forEach(h => { if (h.nguon === 'HAO_HUT_VC' && !h.hhCua && !h.deleted && mo(h)) { h.deleted = true; h.deletedReason = 'Thay bằng phiếu hao hụt theo từng phiếu xuất'; bump(h); n++; } });
  // 2. tạo mới hoặc cập nhật theo từng phiếu xuất
  vc.rows.forEach(r => {
    if (onlyLo && r.dot !== onlyLo) return;
    const bd = r4(r.dinhMuc), ex = theoPX.get(r.id), sp = S.phieu.find(q => q.id === r.id);
    if (!sp || !(bd > 0.0001)) return;
    if (ex) {
      if (ex.deleted || !mo(ex)) return; // người dùng đã hủy tay, hoặc lô / ngày đã khóa
      if (Math.abs((ex.bdmt || 0) - bd) > 0.0001 || ex.kho !== r.kho || ex.dot !== r.dot || ex.ngay !== r.ngay) {
        const dk = vcDkLo(r.dot, r.kho);
        Object.assign(ex, { ngay: r.ngay, ky: E.kyOf(r.ngay), dot: r.dot, kho: r.kho, mt: bd / dk, doKho: dk, bdmt: bd, ghiChu: hhGhiChu(r, sp, bd, rate) });
        bump(ex); n++;
      }
      return;
    }
    if (!mo(sp)) return;
    taoPhieuHHTheoPX(r, sp, bd, rate); n++;
  });
  // 3. phiếu HH của phiếu xuất không còn áp dụng: hủy
  S.phieu.forEach(h => { if (h.nguon === 'HAO_HUT_VC' && h.hhCua && !h.deleted && mo(h) && !vc.rows.some(r => r.id === h.hhCua)) { h.deleted = true; h.deletedReason = 'Phiếu xuất không còn áp dụng hao hụt'; bump(h); n++; } });
  if (n) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n;
}
function hhGhiChu(r, sp, bd, rate) { return `Hao hụt vận chuyển phiếu ${sp.soCT || r.id} (${r.hinhThuc}): ${rate}%/lần bốc xếp × BDMT ${f2(r.bdmt)}`; }
function taoPhieuHHTheoPX(r, sp, bd, rate) {
  const dk = vcDkLo(r.dot, r.kho), id = uid('XK');
  S.phieu.push({ id, loai: 'XK', ngay: r.ngay, ky: E.kyOf(r.ngay), dot: r.dot, kho: r.kho, hinhThuc: 'HH', nguon: 'HAO_HUT_VC', hhCua: r.id, mt: bd / dk, doKho: dk, bdmt: bd, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu: hhGhiChu(r, sp, bd, rate), createdAt: nowStr(), createdBy: 'Tự động theo phiếu xuất', version: 1 });
  log('THEM', id, `Hao hụt vận chuyển phiếu ${sp.soCT || r.id}: ${f2(bd)} BDMT`);
  return id;
}
// Nút "Tính lại": đối chiếu lại toàn bộ phiếu hao hụt với các phiếu xuất hiện tại
function tinhLaiHHVC() {
  if (!(Number(cfg().haoHutVanChuyen || 0) > 0)) return toast('Chưa đặt tỷ lệ hao hụt vận chuyển (Cài đặt).');
  const snap = () => new Map(S.phieu.filter(p => p.nguon === 'HAO_HUT_VC').map(p => [p.id, (p.deleted ? 'X' : '') + (p.bdmt || 0).toFixed(4)]));
  const truoc = snap(); syncHHPhieu();
  let tao = 0, doi = 0, huy = 0;
  snap().forEach((v, k) => { const t = truoc.get(k); if (t === undefined) { if (!v.startsWith('X')) tao++; } else if (t !== v) { if (v.startsWith('X')) huy++; else doi++; } });
  save(); render();
  toast(`Đã tính lại hao hụt vận chuyển: thêm ${tao}, cập nhật ${doi}, hủy ${huy} phiếu.`);
}
// Phiếu xuất đang áp dụng hao hụt mà chưa có phiếu hao hụt (lô đang mở). Bình thường bằng 0 vì phiếu được lập tự động.
function vcDangCho() {
  if (!(Number(cfg().haoHutVanChuyen || 0) > 0)) return [];
  return E.dinhMucVanChuyen(RP(), cfg()).rows.filter(r => r.dinhMuc > 0.0001 && !loDong(r.dot) && !S.phieu.some(h => h.hhCua === r.id && !h.deleted))
    .map(r => ({ lo: r.dot, kho: r.kho, ym: r.ngay.slice(0, 7), dm: r.dinhMuc }));
}
function vcNhacDinhKy() {
  if (syncHHPhieu()) { save(); render(); } // mở app: bổ sung hao hụt của các phiếu xuất chưa có phiếu hao hụt
  const now = todayISO();
  if ((S.cfg || {}).vcNhacNgay === now) return;
  S.cfg = Object.assign({}, S.cfg, { vcNhacNgay: now }); save();
}
// Hao hụt vận chuyển tính riêng cho từng phiếu xuất (BDMT phiếu × tỷ lệ mỗi lần bốc xếp)
function vcBangPhieu(lo) {
  const rate = Number(cfg().haoHutVanChuyen || 0);
  const vc = E.dinhMucVanChuyen(RP().filter(p => p.dot === lo), cfg());
  if (!vc.rows.length) return '';
  const byId = new Map(S.phieu.map(p => [p.id, p]));
  const rows = [...vc.rows].sort((a, b) => (a.ngay + a.kho).localeCompare(b.ngay + b.kho));
  const body = rows.map(r => { const p = byId.get(r.id) || {}, ym = (r.ngay || '').slice(0, 7);
    const lap = S.phieu.find(q => q.hhCua === r.id && !q.deleted);
    return `<tr class="click" data-id="${esc(r.id)}"><td>${dVN(r.ngay)}</td><td><b>${esc(p.soCT || '')}</b></td><td>${esc(r.kho)}</td><td>${esc(r.hinhThuc)}</td><td class="num">${f2(r.bdmt)}</td><td class="num">${f2(r.dinhMuc)}</td><td>${lap ? `<span class="muted">${esc(lap.id)}</span>` : (p.deleted ? '<span class="muted">Đã hủy tay</span>' : '<span class="muted">Chưa có</span>')}</td></tr>`; }).join('');
  return `<div class="panel"><header><h2>Hao hụt vận chuyển theo từng phiếu xuất · lô ${esc(lo)}</h2><span style="display:flex;gap:10px;align-items:center"><span class="muted" style="font-size:12.5px">Tỷ lệ ${E.fmt(rate, 2)}% BDMT mỗi lần bốc xếp · ${rows.length} phiếu</span><button class="btn" id="hh_vcre" type="button" title="Đối chiếu lại toàn bộ phiếu hao hụt với các phiếu xuất hiện tại">Tính lại hao hụt vận chuyển</button></span></header>
    <div class="tw" style="max-height:340px"><table class="g compact"><thead><tr><th>Ngày</th><th>Số chứng từ</th><th>Kho</th><th>Hình thức</th><th class="num">BDMT phiếu</th><th class="num">Hao hụt (BDMT)</th><th>Phiếu hao hụt</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr><td colspan="4"><b>Cộng</b></td><td class="num"><b>${f2(vc.bdmtTong)}</b></td><td class="num"><b>${f2(vc.tong)}</b></td><td></td></tr></tfoot></table></div></div>`;
}
VIEWS['hao-hut'] = {
  html() {
    const los = (S.danhMuc.lo || []).map(l => l.ma); if (!HH.lo || !los.includes(HH.lo)) HH.lo = los[los.length - 1] || '';
    const khos = [...new Set(RP().filter(p => p.dot === HH.lo && E.isActive(p)).map(p => p.kho))].filter(k => !HH.kho || k === HH.kho);
    const res = khos.map(k => haoHutLo(HH.lo, k)).filter(Boolean), lo = loOf(HH.lo) || {};
    return `<div class="panel"><div class="bar-f"><label>Lô <select id="hh_lo">${los.map(l => `<option ${l === HH.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><select id="hh_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === HH.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><button class="btn" id="hh_x" title="Xuất Excel theo lô, đơn vị kg (mẫu báo cáo)">Xuất Excel (kg)</button>
      <span class="muted" style="font-size:12.5px">Định mức hao hụt ${E.fmt(res[0] ? res[0].dm : (cfg().haoHutDinhMuc ?? 0.3), 2)}% BDMT tồn / tháng (Cài đặt). Hao hụt thực chỉ có sau kiểm kê lô (phiếu kết quả lô), được phân bổ về từng tháng theo tồn bình quân × số ngày tồn. Lô ${esc(HH.lo)}: ${lo.trangThai === 'DONG' ? 'đã đóng' : lo.trangThai === 'KIEM_KE' ? 'đang kiểm kê' : 'đang mở'}.</span></div></div>
    ${(() => { const vc = E.dinhMucVanChuyen(RP().filter(p => p.dot === HH.lo), cfg()); return `<div class="panel"><header><h2>Định mức hao hụt vận chuyển · lô ${esc(HH.lo)}</h2><span class="lv TRUNG_BINH">${E.fmt(vc.rate, 2)}% BDMT / lần bốc xếp</span></header><div class="ledger" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 16px"><div><small>BDMT áp dụng (TC, TTXB, xuất mượn)</small><strong>${f2(vc.bdmtTong)}</strong><em>BDMT · ${vc.rows.length} phiếu</em></div><div><small>Định mức vận chuyển</small><strong>${f2(vc.tong)}</strong><em>BDMT</em></div><div><small>Phạm vi</small><strong>TC · TTXB · MUON_*</strong><em>XB không tính</em></div></div></div>`; })()}
    ${vcBangPhieu(HH.lo)}
    ${res.map(r => `<div class="panel"><header><h2>Lô ${esc(r.lo)} · kho ${esc(r.kho)}</h2>${r.kiemKe ? `<span class="lv ${r.hh > r.tDM + 0.005 ? 'CAO' : 'THAP'}">${r.hh > r.tDM + 0.005 ? 'Vượt định mức' : 'Trong định mức'}</span>` : '<span class="lv TRUNG_BINH">Chưa kiểm kê – chỉ có định mức dự kiến</span>'}</header>
      <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 16px">
        <div><small>Tổng nhập lô</small><strong>${f2(r.tN)}</strong><em>BDMT</em></div><div><small>Tổng xuất</small><strong>${f2(r.tX)}</strong><em>BDMT</em></div>
        <div><small>Tồn sổ ${r.kiemKe ? 'trước kiểm kê' : 'hiện tại'}</small><strong class="${sgn(r.tonSo)}">${f2(r.tonSo)}</strong><em>BDMT${r.kiemKe ? ' · thực tế ' + f2(r.thucTe) : ''}</em></div>
        <div><small>Hao hụt thực</small><strong class="${r.kiemKe && r.hh > 0 ? 'neg' : ''}">${r.kiemKe ? f2(r.hh) : '—'}</strong><em>${r.kiemKe ? `BDMT · ${E.fmt(r.pct, 2)}% tổng nhập · kiểm kê ${dVN(r.kqNgay)}` : 'chưa kiểm kê'}</em></div>
        <div><small>Định mức</small><strong>${f2(r.tDM)}</strong><em>BDMT${r.kiemKe ? ` · chênh ${f2(r.hh - r.tDM)}` : ' dự kiến'}</em></div></div>
      <div class="tw"><table class="g compact"><thead><tr><th>Tháng</th><th class="num">Tồn đầu</th><th class="num">Nhập</th><th class="num">Xuất</th><th class="num">Tồn cuối (sổ)</th><th class="num">Tồn bình quân</th><th class="num">Số ngày</th><th class="num">Định mức hao hụt</th><th class="num">Hao hụt thực (phân bổ)</th><th class="num">Chênh</th></tr></thead><tbody>
      ${r.months.map(m => `<tr><td>${m.ym.slice(5)}/${m.ym.slice(0, 4)}</td><td class="num">${f2(m.dau)}</td><td class="num">${f2(m.nBD)}</td><td class="num">${f2(m.xBD)}</td><td class="num ${sgn(m.cuoi)}">${f2(m.cuoi)}</td><td class="num">${f2(m.tbq)}</td><td class="num">${dVN(m.ngay)}</td><td class="num">${f2(m.dinhMuc)}</td><td class="num">${m.haoHut == null ? '—' : f2(m.haoHut)}</td><td class="num ${m.haoHut != null && m.haoHut > m.dinhMuc + 0.005 ? 'neg' : ''}">${m.haoHut == null ? '—' : f2(m.haoHut - m.dinhMuc)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Cộng</td><td></td><td class="num">${f2(r.tN)}</td><td class="num">${f2(r.tX)}</td><td class="num">${f2(r.tonSo)}</td><td></td><td></td><td class="num">${f2(r.tDM)}</td><td class="num">${r.kiemKe ? f2(r.hh) : '—'}</td><td class="num">${r.kiemKe ? f2(r.hh - r.tDM) : '—'}</td></tr></tfoot></table></div></div>`).join('') || '<div class="panel"><div class="pad muted">Lô này chưa có phiếu.</div></div>'}`;
  },
  bind() {
    $('#hh_lo').onchange = e => { HH.lo = e.target.value; render(); };
    $('#hh_kho').onchange = e => { HH.kho = e.target.value; render(); };
    $('#hh_x').onclick = () => xuatBaoCaoLo('hh', { dot: HH.lo, kho: HH.kho });
    const vcre = $('#hh_vcre'); if (vcre) vcre.onclick = () => tinhLaiHHVC(); // trước đây gọi bằng onclick nội tuyến qua window
  },
};
