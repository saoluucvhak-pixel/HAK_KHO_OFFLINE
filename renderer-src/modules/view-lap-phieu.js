// Mô-đun: view-lap-phieu. Build ghép vào app.js tại dấu «MODULE:view-lap-phieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Lập phiếu theo kiểu nghiệp vụ ----------
const KIEU = {
  NHAP_MUON: { ten: 'Nhập mượn', loai: 'TT', nhom: ['MUON'], dkIn: 'Độ khô ghi sổ', rule: 'Nhập tay <b>độ khô ghi sổ</b> (thực tế bên đối tác giao). Sổ mượn tăng theo BDMT này.' },
  NHAP_DC: { ten: 'Nhập khác', loai: 'TT', nhom: ['DIEU_CHINH'], dkIn: 'Độ khô ghi sổ', rule: 'Nhập tay <b>độ khô ghi sổ</b> (thực tế).' },
  NHAP_SX: { ten: 'Nhập sản xuất', loai: 'SX', nhom: ['SAN_XUAT'], sx: true, rule: 'MT = KL gỗ × (1 − tỷ lệ tiêu hao tháng – lô). Độ khô ghi sổ = <b>mẫu ĐN</b>, không có thì <b>mẫu ĐH</b>.' },
  XUAT_BAN: { ten: 'Xuất bán', loai: 'XK', nhom: ['XUAT_BAN'], dkTT: 'Độ khô thực tế (chứng thư)', ruleOld: 'Độ khô xuất (ghi sổ) theo cách tính của kho xuất. Nhập <b>độ khô chứng thư</b>: lưu phiếu là có <b>phiếu chênh lệch tại kho xuất</b> = BDMT ghi sổ − MT × độ khô chứng thư.', rule: 'Ghi sổ <b>theo độ khô chứng thư</b> (chưa có chứng thư thì tạm tính bình quân kho, có chứng thư phần mềm ghi lại theo chứng thư). <b>Không tạo phiếu chênh lệch.</b> Chênh giữa hàng nhập kho và chứng thư được tính <b>một lần</b> khi <b>chốt kho</b> sau tàu (chuyển về HAKDN) hoặc khi kiểm kê / đóng lô.' },
  XUAT_TC: { ten: 'Xuất trung chuyển', loai: 'XK', nhom: ['CHUYEN_KHO', 'TTXB'], pair: true, dkTT: 'Độ khô thực tế (giao dịch, chứng thư)', rule: 'Độ khô xuất (ghi sổ) theo cách tính của kho xuất. Lưu phiếu tạo: <b>phiếu nhập</b> vào kho nhập (ghi sổ theo độ khô thực tế) và <b>phiếu chênh lệch tại kho xuất</b> = BDMT xuất − BDMT nhập.' },
  XUAT_TD: { ten: 'Xuất trao đổi', loai: 'XK', nhom: ['TRAO_DOI'], pair: true, dkTT: 'Độ khô thực tế (giao dịch, chứng thư)', rule: 'Như xuất trung chuyển: tạo <b>phiếu nhập</b> vào kho nhập và <b>phiếu chênh lệch tại kho xuất</b>.' },
  XUAT_TRA: { ten: 'Xuất trả mượn', loai: 'XK', nhom: ['MUON'], dkTT: 'Độ khô thực tế (đối tác xác nhận)', rule: 'Độ khô xuất (ghi sổ) theo cách tính của kho xuất; sổ mượn giảm theo <b>độ khô thực tế</b>. Lưu phiếu là có <b>phiếu chênh lệch tại kho xuất</b>.' },
  XUAT_DC: { ten: 'Xuất khác', loai: 'XK', nhom: ['DIEU_CHINH'], rule: 'Độ khô xuất (ghi sổ) theo cách tính của kho xuất, hoặc nhập tay.' },
};
function kieuOf(p) {
  const h = S.danhMuc.hinhThuc.find(x => x.ma === p.hinhThuc) || {}, n = h.nhom;
  if (p.loai === 'SX') return 'Nhập sản xuất';
  if (p.canBang) return 'Cân bằng độ khô tự động';
  if (p.chenhCua) return 'Chênh lệch độ khô';
  if (p.tuDong) return 'Chênh lệch tự động';
  if (p.nguon === 'DCAM') return 'Điều chỉnh âm kho (nội bộ)';
  if (['CDXB', 'CDTC', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CHUYEN_LO', 'CDTD', 'DCAM'].includes(p.nguon) || ['CDXB', 'DGL', 'KQL'].includes(n)) return 'Cân đối / hệ thống';
  const tc = n === 'CHUYEN_KHO' || n === 'TTXB';
  if (p.loai === 'TT') return n === 'MUON' ? 'Nhập mượn' : n === 'DIEU_CHINH' ? 'Nhập điều chỉnh' : tc ? 'Nhập trung chuyển' : n === 'TRAO_DOI' ? 'Nhập trao đổi' : 'Nhập khác';
  return n === 'XUAT_BAN' ? 'Xuất bán' : tc ? 'Xuất trung chuyển' : n === 'TRAO_DOI' ? 'Xuất trao đổi' : n === 'MUON' ? 'Xuất trả mượn' : n === 'DIEU_CHINH' ? 'Xuất điều chỉnh' : 'Xuất khác';
}
function menuThemPhieu(btn) {
  const r = btn.getBoundingClientRect(), it = [], hs = htDung();
  it.push(['— NHẬP —', () => false]);
  hs.filter(h => QT_NHOM[h.nhom].nhap).forEach(h => it.push([`↓ Nhập ${h.ma} – ${h.ten}`, () => lapTheoHT(h.ma, 'N')]));
  it.push(['— XUẤT —', () => false]);
  hs.filter(h => QT_NHOM[h.nhom].xuat).forEach(h => it.push([`↑ Xuất ${h.ma} – ${h.ten}`, () => lapTheoHT(h.ma, 'X')]));
  if (NATIVE) it.push(['📎 Phiếu xuất bán từ chứng thư (PDF)…', () => taoPhieuTuChungThu()]);
  it.push(['… Phiếu khác (tự chọn hình thức)', () => editPhieu(null, ['TT', 'SX', 'XK'].includes(PF.loai) ? PF.loai : PF.loai === 'NHAP' ? 'TT' : 'XK')]);
  ctxMenu(r.left, r.bottom + 4, it);
}
const LP_LAST = {};
// Cảnh báo phiếu lùi ngày: so sánh trước – sau khi lưu (độ khô các phiếu xuất sau ngày đó, tồn, số dư mượn / trao đổi)
function canhBaoLuiNgay(sim, ngay, boId) {
  if (!ngay || !S.phieu.some(p => !p.deleted && p.id !== boId && p.ngay > ngay)) return null;
  const R0 = RP(), R1 = E.resolve(sim, S.tieuHao, cfg()).list, m1 = new Map(R1.map(p => [p.id, p]));
  const xs = R0.filter(p => E.isActive(p) && p.loai === 'XK' && !p.chenhCua && p.ngay >= ngay && p.id !== boId).filter(p => { const q = m1.get(p.id); return q && Math.abs((q.doKho || 0) - (p.doKho || 0)) > 0.00005; });
  const ton = L => E.sumRows(E.thNxt(L, S.tieuHao)).clBD, dTon = ton(R1) - ton(R0);
  const du = L => { const m = {}; L.filter(p => E.isActive(p)).forEach(p => { const ht = p.chenhCua ? htCha(p) : p.hinhThuc, n = nhomHT(ht); if (n !== 'MUON' && n !== 'TRAO_DOI') return; const v = n === 'MUON' ? (p.chenhCua ? 0 : (p.loai === 'TT' ? 1 : -1) * (p.loai === 'XK' && p.dkThucTe != null && !p.dkTraTheoXuat ? (p.mt || 0) * p.dkThucTe : E.effBdmt(p) || 0)) : (p.loai === 'TT' ? 1 : -1) * (E.effBdmt(p) || 0); m[ht] = (m[ht] || 0) + v; }); return m; };
  const a = du(R0), b = du(R1), dm = Object.keys(Object.assign({}, a, b)).map(k => [k, (b[k] || 0) - (a[k] || 0)]).filter(([, v]) => Math.abs(v) >= 0.01);
  if (!xs.length && Math.abs(dTon) < 0.01 && !dm.length) return null;
  const ngays = xs.map(p => p.ngay).sort();
  return `<b>Phiếu ngày ${dVN(ngay)} có ngày trước các phiếu đã ghi.</b> Lưu sẽ tính lại từ ngày này: ${xs.length ? `độ khô <b>${xs.length} phiếu xuất</b> thay đổi (${dVN(ngays[0])} – ${dVN(ngays[ngays.length - 1])}), phiếu điều chỉnh / cân đối tự tính lại` : 'không phiếu xuất nào đổi độ khô'}; tồn ${dTon >= 0 ? '+' : ''}${f2(dTon)} BDMT${dm.length ? '; số dư ' + dm.map(([k, v]) => `${esc(k)} ${v >= 0 ? '+' : ''}${f2(v)}`).join(', ') + ' BDMT' : ''}. Bấm Lưu lần nữa để ghi.`;
}
const xuatMethod = k => { const m = khoMethod(k); return isAutoDk(m) ? m : 'BQ_TT'; }; // kho ghi thực tế: xuất tạm tính bình quân tức thời
function duTinhXuat(kho, ngay, mt, boId) { // độ khô xuất ghi sổ dự tính cho phiếu đang lập
  if (!kho || !ngay || !(mt > 0)) return null;
  const t = { id: '__dt__', loai: 'XK', ngay, ky: E.kyOf(ngay), dot: '', hinhThuc: 'XB', kho, mt, doKhoTheo: xuatMethod(kho), trangThai: 'THUC_TE', deleted: false };
  const r = E.resolve(S.phieu.filter(p => p.id !== boId).concat([t]), S.tieuHao, cfg()).list.find(p => p.id === '__dt__');
  return r && r.doKho != null ? r.doKho : null;
}
// Phiếu lập tay có thể trùng phiếu đã lập: cùng loại, kho, ngày, hình thức, lô, khối lượng (phiếu từ phiếu cân / hệ thống không xét – nhiều xe cùng số cân là bình thường)
function phieuNghiTrung(p) {
  const kl = x => (x.loai === 'SX' ? x.klGo : x.mt) || 0;
  return S.phieu.find(x => !x.deleted && !x.nguon && !x.tuDong && !x.chenhCua && x.id !== p.id && x.loai === p.loai && x.kho === p.kho && x.ngay === p.ngay && x.hinhThuc === p.hinhThuc && (x.dot || '') === (p.dot || '') && Math.abs(kl(x) - kl(p)) < 0.0005) || null;
}
function lapPhieu(kieu, pre) {
  pre = pre || LP_LAST[kieu] || {}; const K0 = KIEU[kieu], c = cfg(), hts = S.danhMuc.hinhThuc.filter(h => K0.nhom.includes(h.nhom) && h.active !== false);
  const loMo = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => l.ma), loDf = loMo[loMo.length - 1] || '';
  const khoDf = kieu === 'NHAP_SX' || K0.pair || kieu === 'XUAT_TRA' ? c.khoNhaMay : c.khoTrungChuyen;
  const hT = pre.ht && S.danhMuc.hinhThuc.find(x => x.ma === pre.ht), tieuDe = hT ? `${K0.loai === 'XK' ? 'Phiếu xuất' : 'Phiếu nhập'} ${hT.ma} – ${hT.ten}` : K0.ten;
  const xk = K0.loai === 'XK'; let xvKey = null, luiKey = null, trungKey = null, tlKey = null;
  modal(tieuDe, `<div class="msg ok" style="margin-bottom:12px"><b>Quy tắc độ khô:</b> ${K0.rule}</div><div class="form">
    <label for="lp_ht">Loại phiếu</label><select id="lp_ht">${hts.map(h => `<option value="${esc(h.ma)}" ${h.ma === (pre.ht || (hts[0] || {}).ma) ? 'selected' : ''}>${esc(h.ma)} — ${esc(h.ten)}</option>`).join('')}</select>
    <label for="lp_dot">Lô</label><select id="lp_dot">${loMo.map(l => `<option ${l === (pre.dot || loDf) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <label for="lp_ngay">Ngày</label><input type="date" id="lp_ngay" value="${pre.ngay || todayISO()}">
    <label for="lp_kho">${xk ? 'Kho xuất' : 'Kho nhập'}</label><div><select id="lp_kho" style="width:100%">${khoOptions(pre.kho || khoDf)}</select><div class="muted" id="lp_khm" style="font-size:12px;margin-top:3px"></div></div>
    ${K0.sx ? `<label for="lp_kl">KL gỗ keo (tấn)</label><input type="text" inputmode="decimal" id="lp_kl"><label for="lp_dn">Mẫu ĐN</label><input type="text" inputmode="decimal" id="lp_dn" placeholder="VD 0,4520"><label for="lp_dh">Mẫu ĐH</label><input type="text" inputmode="decimal" id="lp_dh" placeholder="để trống nếu không có">` : ''}
    ${xk ? `<label for="lp_dkx">Độ khô xuất (ghi sổ)</label><div><input type="text" inputmode="decimal" id="lp_dkx" placeholder="để trống = tự tính theo kho xuất"><div class="muted" id="lp_dkxm" style="font-size:12px;margin-top:3px"></div></div>` : ''}
    ${!K0.sx ? `<label for="lp_mt">Sản lượng MT</label><input type="text" inputmode="decimal" id="lp_mt">` : ''}
    ${!xk && !K0.sx ? `<label for="lp_dk">Độ khô ghi sổ</label><input type="text" inputmode="decimal" id="lp_dk" placeholder="VD 0,4773">` : ''}
    <label>BDMT</label><div id="lp_bd" style="padding-top:7px;font-weight:700">—</div>
    ${K0.dkTT ? `<label for="lp_dktt">${K0.dkTT}</label><div><div style="display:flex;gap:10px;align-items:center"><input type="text" inputmode="decimal" id="lp_dktt" placeholder="có thể ghi sau" style="flex:1"><label style="white-space:nowrap;font-size:12.5px"><input type="checkbox" id="lp_ttx"> Lấy theo độ khô xuất</label></div></div>` : ''}
    ${K0.pair ? `<label for="lp_khon">Kho nhập</label><select id="lp_khon">${khoOptions(pre.khoN || c.khoTrungChuyen)}</select>` : ''}
    <label for="lp_gc">Ghi chú</label><input id="lp_gc">
    <div class="full" id="lp_cl"></div><div class="full" id="lp_err"></div></div>`,
    [{ label: 'Hủy' }, { label: 'Lưu & lập tiếp', fn: d => { const r = luu(d); if (r === false) return false; setTimeout(() => lapPhieu(kieu, Object.assign({}, LP_LAST[kieu], { khoaHT: pre.khoaHT })), 60); } }, { label: 'Lưu', cls: 'pri', fn: d => luu(d) }]);
  const d = document.querySelector('dialog[open]'); d.style.width = 'min(920px,96vw)'; { const fm = d.querySelector('.body > .form'); if (fm) fm.classList.add('f2'); }
  if (pre.khoaHT) d.querySelector('#lp_ht').disabled = true;
  const g = id => d.querySelector(id), num = id => (g(id) ? E.toNum(g(id).value) : null);
  const tt = g('#lp_ttx'); if (tt) tt.addEventListener('change', () => { g('#lp_dktt').disabled = tt.checked; if (tt.checked) g('#lp_dktt').value = ''; upd(); });
  function vals() {
    const ngay = g('#lp_ngay').value, kho = g('#lp_kho').value, mt = num('#lp_mt'), kl = num('#lp_kl'), dn = num('#lp_dn'), dh = num('#lp_dh');
    const dkxTay = num('#lp_dkx'), dkx = xk ? (dkxTay != null ? dkxTay : duTinhXuat(kho, ngay, mt)) : null;
    const dkTT = tt && tt.checked ? dkx : num('#lp_dktt'), dk = num('#lp_dk');
    return { ngay, kho, mt, kl, dn, dh, dkxTay, dkx, dkTT, dk, theoXuat: !!(tt && tt.checked) };
  }
  function upd() {
    const v = vals(), m = khoMethod(v.kho);
    if (g('#lp_khm')) g('#lp_khm').textContent = xk ? `Kho ${v.kho}: độ khô xuất ${isAutoDk(m) ? DK_TEN[m] : 'bình quân tức thời (kho ghi thực tế)'}` : '';
    if (g('#lp_dkxm')) g('#lp_dkxm').innerHTML = v.dkxTay != null ? 'Nhập tay' : v.dkx != null ? `Dự tính: <b>${f4(v.dkx)}</b> (${isAutoDk(m) ? DK_TEN[m] : 'bình quân tức thời'})` : 'Nhập kho, ngày, MT để tính';
    const bd = K0.sx ? null : xk ? (v.dkx != null && v.mt > 0 ? v.mt * v.dkx : null) : (v.dk != null && v.mt > 0 ? v.mt * v.dk : null);
    g('#lp_bd').textContent = bd != null ? f2(bd) : '—';
    const box = g('#lp_cl'); if (!box) return;
    if (kieu === 'XUAT_BAN') { box.innerHTML = v.mt > 0 ? (v.dkTT != null ? `<div class="muted">Ghi sổ theo chứng thư: ${f2(v.mt)} MT × ${f4(v.dkTT)} = <b>${f2(v.mt * v.dkTT)} BDMT</b>. Không có phiếu chênh lệch – chênh của kho tính một lần khi chốt kho sau tàu.</div>` : '<div class="muted">Chưa có chứng thư: tạm ghi sổ theo bình quân kho; nhập chứng thư sau, phần mềm ghi lại theo chứng thư.</div>') : ''; return; }
    if (xk && K0.dkTT && v.dkTT != null && v.dkx != null && v.mt > 0 && !v.theoXuat) {
      const ch = v.mt * v.dkx - v.mt * v.dkTT;
      box.innerHTML = Math.abs(ch) < 0.005 ? '<div class="muted">Độ khô thực tế bằng độ khô xuất – không phát sinh chênh lệch.</div>' : `<div class="msg warn">Khi lưu sẽ tạo <b>phiếu chênh lệch tại kho ${esc(v.kho)}</b>: ${ch > 0 ? 'nhập lại' : 'xuất thêm'} <b>${f2(Math.abs(ch))} BDMT</b> (${f2(Math.abs(ch) / v.dkx)} MT) = BDMT ghi sổ ${f2(v.mt * v.dkx)} − BDMT thực tế ${f2(v.mt * v.dkTT)}.${K0.pair ? ` Phiếu nhập vào kho ${esc(g('#lp_khon').value)}: ${f2(v.mt)} MT × ${f4(v.dkTT)} = ${f2(v.mt * v.dkTT)} BDMT.` : ''}</div>`;
    } else box.innerHTML = K0.pair && v.mt > 0 ? `<div class="muted">Phiếu nhập vào kho ${esc(g('#lp_khon').value)} ${v.theoXuat ? 'lấy theo độ khô xuất – không phát sinh chênh lệch' : 'chờ độ khô thực tế (ghi sau ở phiếu nhập)'}.</div>` : '';
  }
  ['#lp_ngay', '#lp_kho', '#lp_mt', '#lp_dkx', '#lp_dktt', '#lp_dk', '#lp_khon'].forEach(id => { const e0 = g(id); if (e0) { e0.addEventListener('input', upd); e0.addEventListener('change', upd); } });
  upd();
  function luu(d0) {
    const v = vals(), ht = g('#lp_ht').value, dot = g('#lp_dot').value, khoN = g('#lp_khon') ? g('#lp_khon').value : '', gc = g('#lp_gc').value.trim(), err = [];
    const dtObj = (S.danhMuc.doiTac || []).find(x => x.htMuon === ht), dt = dtObj ? dtObj.ma : '';
    if (!v.ngay) err.push('Chưa chọn ngày.'); if (!dot) err.push('Chưa có lô đang mở.'); if (!ht) err.push('Chưa có loại phiếu.'); if (!v.kho) err.push('Chưa chọn kho.');
    if (K0.pair && (!khoN || khoN === v.kho)) err.push('Kho nhập phải khác kho xuất.');
    if (K0.sx ? !(v.kl > 0) : !(v.mt > 0)) err.push('Sản lượng phải lớn hơn 0.');
    [[v.dk, 'Độ khô ghi sổ'], [v.dkxTay, 'Độ khô xuất'], [v.theoXuat ? null : num('#lp_dktt'), 'Độ khô thực tế'], [v.dn, 'Mẫu ĐN'], [v.dh, 'Mẫu ĐH']].forEach(([x, t]) => { if (x != null && !(x > 0 && x < 1)) err.push(`${t} phải trong khoảng 0–1.`); });
    if (!xk && !K0.sx && v.dk == null) err.push('Chưa nhập độ khô ghi sổ.');
    if (kieu === 'XUAT_TRA' && !v.theoXuat && num('#lp_dktt') == null) err.push('Trả mượn: nhập độ khô thực tế (giao dịch) hoặc tích "Lấy theo độ khô xuất" – số dư mượn tính theo số này.');
    if (K0.sx && v.dn == null && v.dh == null) err.push('Nhập sản xuất cần mẫu ĐN hoặc ĐH.');
    if (dot && loDong(dot)) err.push(`Lô ${dot} đã đóng.`); if (daKhoa(v.ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}.`);
    if (!err.length && xk) { const xv = kiemXuatVuot({ loai: 'XK', kho: v.kho, ngay: v.ngay, mt: v.mt, trangThai: 'THUC_TE' }, null); if (xv && (xv.chan || xvKey !== v.kho + v.ngay + v.mt)) { err.push(xv.msg); if (!xv.chan) xvKey = v.kho + v.ngay + v.mt; } }
    if (err.length) { g('#lp_err').innerHTML = `<div class="msg err">${err.map(esc).join('<br>')}</div>`; return false; }
    const base = { ngay: v.ngay, ky: E.kyOf(v.ngay), dot, hinhThuc: ht, trangThai: 'THUC_TE', deleted: false, ghiChu: gc, doiTac: dt || undefined, createdAt: nowStr(), createdBy: curUser(), version: 1 };
    let p;
    if (K0.sx) p = Object.assign({ id: uid('SX'), loai: 'SX', kho: v.kho, klGo: v.kl, mauDN: v.dn, mauDH: v.dh, doKho: null }, base);
    else if (!xk) p = Object.assign({ id: uid('TT'), loai: 'TT', kho: v.kho, mt: v.mt, doKho: v.dk, bdmt: v.mt * v.dk, bdmtTay: false, doKhoTheo: 'TAY' }, base);
    else p = Object.assign({ id: uid('XK'), loai: 'XK', kho: v.kho, mt: v.mt, doKho: v.dkxTay, bdmt: v.dkxTay != null ? v.mt * v.dkxTay : null, bdmtTay: false, doKhoTheo: v.dkxTay != null ? 'TAY' : xuatMethod(v.kho) }, base,
      K0.dkTT && !K0.pair ? (v.theoXuat ? { dkTraTheoXuat: true } : num('#lp_dktt') != null ? { dkThucTe: num('#lp_dktt') } : {}) : {});
    let n = null;
    if (K0.pair) { const dkn = v.theoXuat ? null : num('#lp_dktt');
      n = Object.assign({ id: uid('TT'), loai: 'TT', kho: khoN, mt: v.mt, doKho: dkn, bdmt: dkn != null ? v.mt * dkn : null, bdmtTay: false, doKhoTheo: v.theoXuat ? 'THEO_XUAT' : 'TAY', pairId: p.id }, base);
      p.pairId = n.id; }
    // ngày tương lai (thường do gõ nhầm năm) làm sai thứ tự FIFO / bình quân: cảnh báo một lần, bấm Lưu lần nữa nếu đúng
    if (v.ngay > todayISO() && tlKey !== v.ngay) { tlKey = v.ngay; g('#lp_err').innerHTML = `<div class="msg warn">Ngày ${esc(dVN(v.ngay))} ở sau hôm nay (${esc(dVN(todayISO()))}). Kiểm tra lại năm; nếu đúng là phiếu lập trước, bấm Lưu lần nữa.</div>`; return false; }
    { const key = JSON.stringify([v.ngay, v.kho, v.mt, v.dk, v.dkx, ht]), cb = canhBaoLuiNgay(S.phieu.concat([p, n].filter(Boolean)), v.ngay, null); if (cb && luiKey !== key) { luiKey = key; g('#lp_err').innerHTML = `<div class="msg warn">${cb}</div>`; return false; } }
    { const t = phieuNghiTrung(p), key = JSON.stringify(['trung', v.ngay, v.kho, ht, dot, v.mt, v.kl]); // nghi nhập hai lần: cảnh báo một lần, bấm Lưu lần nữa nếu đúng là phiếu khác
      if (t && trungKey !== key) { trungKey = key; g('#lp_err').innerHTML = `<div class="msg warn">Có thể trùng phiếu đã lập: <b>${esc(t.soCT || t.id)}</b> – ngày ${dVN(t.ngay)}, kho ${esc(t.kho)}, lô ${esc(t.dot || '')}, ${f2(t.loai === 'SX' ? t.klGo : t.mt)} ${t.loai === 'SX' ? 'tấn gỗ' : 'MT'}. Nếu đây là phiếu khác, bấm Lưu lần nữa để ghi.</div>`; return false; } }
    snapshotUndo();
    S.phieu.push(p); if (n) S.phieu.push(n);
    log('LAP_PHIEU', p.id, `${tieuDe}: ${v.kho}${n ? ' → ' + khoN : ''} ${f2(K0.sx ? v.kl : v.mt)} ${K0.sx ? 'tấn gỗ' : 'MT'}`);
    save(); render();
    const cl = S.phieu.find(x => x.chenhCua === p.id && !x.deleted);
    toast(`Đã lưu ${p.soCT || 'phiếu'}${n ? ` + phiếu nhập ${n.soCT || ''} vào kho ${khoN}` : ''}.${cl ? ` Phiếu chênh lệch ${cl.soCT || ''}: ${cl.loai === 'TT' ? 'nhập lại' : 'xuất thêm'} ${cl.kho} ${f2(cl.bdmt)} BDMT.` : ''}`);
    LP_LAST[kieu] = { ngay: v.ngay, dot, kho: v.kho, khoN, ht };
  }
}

// Đổi kho cho nhiều phiếu (VD chuyển phiếu nhận trao đổi / mượn cũ sang kho đối tác)
function doiKho(ids) {
  const ps = ids.map(id => S.phieu.find(p => p.id === id)).filter(p => p && !p.deleted), ok = ps.filter(p => !loDong(p.dot) && !daKhoa(p.ngay) && !['CDXB', 'CDTC', 'DGL', 'CDTD', 'KQL', 'DCAM'].includes(p.nguon));
  if (!ok.length) return toast('Không có phiếu nào đổi kho được (lô đóng, kỳ khóa sổ hoặc phiếu cân đối).');
  const cd = ok.filter(p => p.canDoiId || p.canDoiTcId);
  modal(`Đổi kho ${ok.length} phiếu`, `<div class="form"><label for="dk_k">Kho mới</label><select id="dk_k">${khoOptions('')}</select><label for="dk_ld">Lý do</label><input id="dk_ld" placeholder="VD chuyển hàng trao đổi sang kho đối tác"></div>
    <p class="muted">Kho cũ: ${[...new Set(ok.map(p => p.kho))].join(', ')}. ${ps.length - ok.length ? `Bỏ qua ${ps.length - ok.length} phiếu bị khóa / phiếu cân đối.` : ''} Phiếu xuất tự tính (bình quân thời điểm) sẽ tính lại độ khô theo kho mới.</p>
    ${cd.length ? `<div class="msg warn">${cd.length} phiếu đã nằm trong phiếu cân đối – nên làm lại cân đối sau khi đổi kho.</div>` : ''}`,
    [{ label: 'Hủy' }, { label: 'Đổi kho', cls: 'pri', fn: d => {
      const k = d.querySelector('#dk_k').value, ld = d.querySelector('#dk_ld').value.trim();
      if (!k) { toast('Chọn kho mới.'); return false; } if (!ld) { toast('Ghi lý do.'); return false; }
      snapshotUndo(); ok.forEach(p => { if (p.kho === k) return; const before = JSON.parse(JSON.stringify(p)); p.kho = k; bump(p); log('SUA', p.id, `Đổi kho ${before.kho} → ${k}: ${ld}`, { before }); });
      save(); render(); toast(`Đã đổi kho ${ok.length} phiếu sang ${k}.`);
    } }]);
}
async function xoaPhieu(ids) {
  const R = new Map(S.phieu.map(p => [p.id, p]));
  let ps = ids.map(id => R.get(id)).filter(p => p && !p.deleted);
  const heThong = ps.filter(p => ['CDXB', 'CDTC', 'DGL', 'CDTD', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DCAM'].includes(p.nguon || p.hinhThuc));
  const khoa = ps.filter(p => loDong(p.dot) || daKhoa(p.ngay));
  ps = ps.filter(p => !heThong.includes(p) && !khoa.includes(p));
  if (!ps.length) { toast(khoa.length ? 'Phiếu thuộc lô đã đóng hoặc kỳ đã khóa sổ – không xóa được.' : heThong.some(p => p.nguon === 'DCAM') ? 'Phiếu điều chỉnh âm kho hủy ở Kiểm soát → Điều chỉnh âm kho (hủy cả hai vế).' : 'Phiếu cân đối / kết quả lô / tồn đầu xóa ở màn hình cân đối hoặc kiểm kê.'); return false; }
  const cap = ps.map(p => (p.pairId && R.get(p.pairId)) || pairOf(p)).filter(q => q && !q.deleted && !ps.includes(q) && !loDong(q.dot) && !daKhoa(q.ngay));
  const cd = ps.filter(p => p.canDoiId || (p.canDoiTcId && !String(p.canDoiTcId).startsWith('CDTCA-')) || (S.buTruMuon || []).some(b => b.phieuIds.includes(p.id)));
  const can = ps.filter(p => p.nguon === 'CAN');
  const r = await confirmReason(`Xóa ${ps.length} phiếu`, `<p>Phiếu bị xóa không còn tính vào tồn, vẫn giữ trong lịch sử và khôi phục được (tích "Phiếu đã hủy" ở lưới để xem).</p>
    ${cap.length ? `<label style="display:block;margin:6px 0"><input type="checkbox" id="xp_cap" checked> Xóa luôn ${cap.length} phiếu đi cặp (trung chuyển xuất ↔ nhập)</label>` : ''}
    ${cd.length ? `<div class="msg warn">${cd.length} phiếu đã nằm trong phiếu cân đối / bù trừ – sau khi xóa nên làm lại cân đối / bù trừ đó.</div>` : ''}
    ${can.length ? `<div class="msg warn">${can.length} phiếu tạo từ phiếu cân: phiếu cân vẫn còn. Nếu nhập sai phiếu cân, nên xóa ở mục Phiếu cân để phiếu kho tự tính lại.</div>` : ''}
    ${heThong.length || khoa.length ? `<p class="muted">Bỏ qua ${heThong.length + khoa.length} phiếu hệ thống / thuộc kỳ đã khóa.</p>` : ''}Lý do xóa:`);
  if (!r) return false;
  const cb = document.querySelector('#xp_cap'), all = ps.concat(cb === null || cb.checked ? cap : []);
  snapshotUndo();
  all.forEach(p => { const before = JSON.parse(JSON.stringify(p)); p.deleted = true; p.deletedReason = r; bump(p); log('XOA', p.id, r, { before }); });
  save(); render(); toast(`Đã xóa ${all.length} phiếu.`); return true;
}
// Phiếu cân đối (và các phiếu nó mở lại) thuộc kỳ đã khóa sổ / lô đã đóng thì không được xóa hay mở lại để sửa.
// Trước đây chỉ kiểm tra lô của phiếu chính nên phiếu DGL / CDXB ngày cuối tháng đã khóa sổ vẫn xóa / sửa được.
function khoaCanDoi(grp) {
  const ids = new Set(grp.map(x => x.id));
  const moLai = S.phieu.filter(q => !q.deleted && ((q.canDoiId && ids.has(q.canDoiId)) || (q.canDoiTcId && ids.has(q.canDoiTcId))));
  const ds = grp.concat(moLai);
  const k = ds.find(x => daKhoa(x.ngay)); if (k) return `Phiếu ngày ${dVN(k.ngay)} thuộc kỳ đã khóa sổ (đến ${dVN(khoaDen())})`;
  const l = ds.find(x => loDong(x.dot)); if (l) return `Phiếu thuộc lô ${l.dot} đã đóng`;
  return '';
}
async function xoaCanDoi(p0) {
  const p = S.phieu.find(x => x.id === p0.id) || p0;
  if (loDong(p.dot)) { toast('Lô đã đóng, không xóa được phiếu cân đối.'); return false; }
  const grp = [p]; const pr = p.pairId && S.phieu.find(x => x.id === p.pairId && !x.deleted); if (pr) grp.push(pr);
  S.phieu.filter(x => !x.deleted && x.cdxbMain && grp.some(g => g.id === x.cdxbMain)).forEach(x => grp.push(x));
  { const k = khoaCanDoi(grp); if (k) { toast(k + ', không xóa được phiếu cân đối – mở khóa sổ nếu cần sửa.'); return false; } }
  const ten = p.nguon === 'CDXB' ? 'cân đối kho' : p.nguon === 'CDTC' ? 'cân đối trung chuyển' : p.nguon === 'CDTD' ? 'cân đối trao đổi' : 'cân đối kho định kỳ';
  const r = await confirmReason(`Xóa phiếu ${ten}`, `Xóa ${grp.length} phiếu ${ten} ngày ${dVN(p.ngay)} (${f2(Math.abs(p.bdmt || 0))} BDMT). Các phiếu nhập / xuất đã đưa vào cân đối được mở lại để cân đối lại. Phiếu vẫn giữ trong lịch sử. Lý do:`);
  if (!r) return false;
  snapshotUndo();
  const ids = new Set(grp.map(x => x.id));
  grp.forEach(x => { const before = JSON.parse(JSON.stringify(x)); x.deleted = true; x.deletedReason = 'Xóa để cân đối lại: ' + r; bump(x); log('XOA_CAN_DOI', x.id, r, { before }); });
  let n = 0; S.phieu.forEach(q => { if (q.canDoiId && ids.has(q.canDoiId)) { delete q.canDoiId; n++; } if (q.canDoiTcId && ids.has(q.canDoiTcId)) { delete q.canDoiTcId; n++; } });
  save(); render(); toast(`Đã xóa phiếu ${ten}; mở lại ${n} phiếu để cân đối lại.`);
  return true;
}
function suaCanDoi(p0) {
  const p = S.phieu.find(x => x.id === p0.id) || p0;
  if (loDong(p.dot)) return toast('Lô đã đóng, không sửa được phiếu cân đối.');
  if (p.nguon === 'CDTC' || p.nguon === 'CDTD') return toast('Phiếu cân đối kiểu cũ (trung chuyển / trao đổi / trả mượn) – chênh lệch nay tính bằng phiếu chênh lệch theo phiếu xuất; nếu không cần thì xóa phiếu này.');
  const grp = [p]; const pr = p.pairId && S.phieu.find(x => x.id === p.pairId && !x.deleted); if (pr) grp.push(pr);
  S.phieu.filter(x => !x.deleted && x.cdxbMain && grp.some(g => g.id === x.cdxbMain)).forEach(x => grp.push(x));
  { const k = khoaCanDoi(grp); if (k) return toast(k + ', không sửa được phiếu cân đối – mở khóa sổ nếu cần sửa.'); }
  const ids = new Set(grp.map(x => x.id));
  const chon = S.phieu.filter(q => !q.deleted && ((q.canDoiId && ids.has(q.canDoiId)) || (q.canDoiTcId && ids.has(q.canDoiTcId))));
  // Không xóa phiếu cân đối cũ ở bước này: chỉ thay khi người dùng ghi bản mới (Thôi sửa / đóng màn hình thì giữ nguyên).
  if (p.nguon === 'CDXB') {
    Object.assign(CD, { tab: 'kho', kho: p.cdxbKho || p.kho, tu: '', den: '', thay: { ids: [...ids], ten: `${p.soCT || p.id} ngày ${dVN(p.ngay)}` } });
    CD.selN = new Set(chon.filter(q => q.loai !== 'XK').map(q => q.id)); CD.selX = new Set(chon.filter(q => q.loai === 'XK').map(q => q.id));
    location.hash = 'can-doi'; render();
    return toast(`Đã chọn sẵn ${chon.length} phiếu của lần cân đối cũ – chỉnh lựa chọn rồi bấm Ghi phiếu cân đối để thay phiếu cũ.`);
  }
  // Cân đối kho định kỳ: ghi phiếu DGL mới ở màn Cân đối kho định kỳ tự hủy phiếu DGL cũ cùng kho / tháng
  DG.thang = p.dglThang || p.ngay.slice(0, 7); location.hash = 'danh-gia'; render();
  toast('Nhập lại độ khô giám định rồi ghi – phiếu cân đối kho định kỳ cũ chỉ được thay khi ghi phiếu mới.');
}
function boKhop(id) {
  const k = (S.canDoiKhop || []).find(x => x.id === id); if (!k) return;
  if (!assertWritable(S.phieu.filter(q => q.canDoiId === id && !q.deleted), 'bỏ đánh dấu khớp')) return;
  snapshotUndo(); let n = 0; S.phieu.forEach(q => { if (q.canDoiId === id) { delete q.canDoiId; n++; } });
  S.canDoiKhop = S.canDoiKhop.filter(x => x.id !== id); log('BO_KHOP', null, `Kho ${k.kho}: bỏ đánh dấu khớp ${n} phiếu`); save(); render(); toast(`Đã bỏ đánh dấu khớp, mở lại ${n} phiếu.`);
}
// Phiếu điều chỉnh âm kho luôn gồm 2 vế: không đảo / hủy riêng một vế (chặn tại hàm xử lý để mọi điểm gọi đều không đi vòng được)
const dcamChanDao = p => { if (p && p.nguon === 'DCAM') { toast('Vế của phiếu điều chỉnh âm kho không hủy riêng được – hủy cả chứng từ ở Kiểm soát → Điều chỉnh âm kho.'); return true; } return false; };
// Phiếu sẽ bị đảo: phiếu gốc + phiếu đi cặp (trung chuyển) nếu còn ghi sổ và chưa đảo
function phieuDaoDs(orig) {
  const list = [orig];
  const pr = (orig.pairId && S.phieu.find(x => x.id === orig.pairId)) || pairOf(orig);
  if (pr && pr.nguon !== 'DCAM' && !pr.deleted && !pr.daHuy && (pr.trangThai || 'THUC_TE') === 'THUC_TE' && !S.phieu.some(x => !x.deleted && x.nguon === 'DAO' && x.daoCua === pr.id)) list.push(pr);
  return list;
}
async function huyDao(old) {
  if (dcamChanDao(old)) return;
  if (!assertWritable(phieuDaoDs(old), 'hủy phiếu')) return;   // phiếu đảo cùng ngày / lô với phiếu gốc và phiếu đi cặp
  const r = await confirmReason('Hủy phiếu đã ghi sổ bằng phiếu đảo', 'Phiếu gốc giữ nguyên và gắn nhãn đã hủy; phần mềm lập phiếu số âm cùng lô (kèm phiếu đi cặp nếu là trung chuyển). Lý do hủy:'); if (!r) return;
  snapshotUndo(); const n = taoPhieuDao(old, r); save(); render(); toast(`Đã hủy bằng ${n} phiếu đảo.`);
}
function taoPhieuDao(orig, reason) {
  if (dcamChanDao(orig)) return 0;
  const R = new Map(RP().map(x => [x.id, x]));
  const list = phieuDaoDs(orig);
  if (list.some(o => daKhoa(o.ngay) || loDong(o.dot))) return 0;   // chặn ở hàm ghi: mọi điểm gọi đều không đi vòng được
  for (const o of list) {
    const r = R.get(o.id) || o;
    const d = { id: uid('DAO'), loai: o.loai, ngay: o.ngay, ky: o.ky, dot: o.dot, hinhThuc: o.hinhThuc, kho: o.kho, doiTac: o.doiTac, chieuMuon: o.chieuMuon, doKho: r.doKho, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DAO', daoCua: o.id, trangThai: 'THUC_TE', deleted: false,
      ghiChu: `Phiếu đảo hủy ${LOAI[o.loai].toLowerCase()} ${dVN(o.ngay)} ${o.kho} ${o.hinhThuc} – ${reason}`, lyDo: reason, createdAt: nowStr(), createdBy: curUser(), version: 1 };
    if (o.loai === 'SX') { d.klGo = -(o.klGo || 0); d.doKho = r.doKho; }
    else { d.mt = -(o.mt || 0); d.bdmt = -(E.effBdmt(r) || 0); }
    S.phieu.push(d); log('LAP_PHIEU_DAO', d.id, d.ghiChu);
    const oo = S.phieu.find(x => x.id === o.id); if (oo) { oo.daHuy = true; oo.phieuDaoId = d.id; oo.lyDoHuy = reason; bump(oo); log('HUY_BANG_PHIEU_DAO', oo.id, reason); }
  }
  return list.length;
}
function bump(p) { p.version = (p.version || 1) + 1; p.updatedAt = nowStr(); }
function changedText(a, b) {
  const f = [['ngay', 'ngày'], ['dot', 'đợt'], ['kho', 'kho'], ['hinhThuc', 'hình thức'], ['mt', 'MT'], ['klGo', 'KL gỗ'], ['doKho', 'độ khô'], ['doKhoTheo', 'cách tính độ khô'], ['dkThucTe', 'độ khô thực tế / chứng thư'], ['dkTraTheoXuat', 'lấy theo độ khô xuất'], ['mauDN', 'mẫu ĐN'], ['mauDH', 'mẫu ĐH'], ['doiTac', 'đối tác'], ['loai', 'loại'], ['bdmt', 'BDMT'], ['trangThai', 'trạng thái'], ['ghiChu', 'ghi chú']];
  return f.filter(([k]) => String(a[k] ?? '') !== String(b[k] ?? '')).map(([k, t]) => `${t}: ${a[k] ?? '—'} → ${b[k] ?? '—'}`).join('; ') || 'không đổi';
}
function histHtml(id) {
  const h = S.log.filter(l => l.id === id);
  if (!h.length) return '';
  return `<details style="margin-top:12px"><summary>Lịch sử phiếu (${h.length})</summary><table class="g">${h.map(l => `<tr><td class="muted">${esc(l.at)}</td><td>${esc(l.action)}</td><td class="wrap">${esc(l.detail)}</td></tr>`).join('')}</table></details>`;
}
