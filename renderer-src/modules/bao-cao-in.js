// Mô-đun giao diện: bao-cao-in. Build ghép vào app.js tại dấu «MODULE:bao-cao-in» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Báo cáo in ấn ----------
const BC = { kind: 'nxt', from: '', to: '', kho: '', dot: '', den: '', ht: '', loai: '' };
const BC_KINDS = { nkk: 'Sổ nhật ký kho (tất cả phiếu)', nxt: 'Báo cáo nhập – xuất – tồn kho', ct: 'Bảng kê chi tiết phiếu nhập / xuất', the: 'Thẻ kho', cancT: 'Bảng kê chi tiết phiếu cân (từng xe)', muonCT: 'Sổ chi tiết mượn / trả / trao đổi', dcCT: 'Bảng kê điều chỉnh (DC)', kql: 'Báo cáo đóng lô – kết quả lô (kg)', hh: 'Báo cáo hao hụt theo lô (kg)', dh: 'Thực hiện đơn hàng xuất bán theo lô (kg)', dgl: 'Báo cáo cân đối kho định kỳ (kg)', cdxb: 'Cân đối kho theo kho xuất bán và lô (kg)', lo: 'Tồn kho theo lô – phiếu nhập còn tồn (kg)', can: 'Tổng hợp phiếu cân' };
const CO_FIELDS = [['ten', 'Tên đơn vị'], ['diaChi', 'Địa chỉ'], ['mst', 'Mã số thuế'], ['noiLap', 'Nơi lập (ngày tháng)'], ['nguoiLap', 'Người lập biểu'], ['keToan', 'Kế toán trưởng'], ['giamDoc', 'Giám đốc'],
  ['tat', 'Tên viết tắt (dùng trong sổ mượn: "… còn mượn")'], ['mau1', 'Tên mẫu độ khô ưu tiên 1 (nhập sản xuất)'], ['mau2', 'Tên mẫu độ khô ưu tiên 2']];
// Các trường TRÙNG giữa công cụ cấp phép HAK (TenCty, MST, DiaChi) và cấu hình đơn vị của app: lấy theo giấy phép, đổi ở HAK rồi cấp lại
// mã phản hồi + file .haksetup; không sửa tay trong app. Các trường còn lại (người lập, kế toán, giám đốc, nơi lập, tên viết tắt…) sửa và lưu tay.
const CO_LICENSED = ['ten', 'mst', 'diaChi'];
// Mã số thuế dạng so sánh, cùng quy tắc với src/license/protocol.js (bỏ khoảng trắng / dấu chấm, 13 số liền → 10 số-3 số).
function mstChuan(v) {
  const x = String(v == null ? '' : v).normalize('NFKC').replace(/[\s.]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').toUpperCase();
  const m = /^(\d{10})-?(\d{3})$/.exec(x);
  return m ? m[1] + '-' + m[2] : x;
}
/** Dữ liệu sao lưu muốn khôi phục thuộc công ty khác với giấy phép của máy này? → null nếu hợp lệ, hoặc thông báo lý do (chặn khôi phục). */
function khacCongTyGiayPhep(state) {
  const lic = licInfo && licInfo.enforced && licInfo.company, co = (state && state.company) || {};
  if (!lic || !co.mst || mstChuan(co.mst) === mstChuan(lic.MST)) return null;
  return `File sao lưu thuộc công ty "${co.ten || 'không rõ tên'}" (MST ${mstChuan(co.mst)}), còn giấy phép của máy này cấp cho "${lic.TenCty}" (MST ${lic.MST}). Không khôi phục dữ liệu của công ty khác vào máy này. Nếu cần dùng dữ liệu đó, hãy cài mới cho công ty ${co.ten || 'đó'} (chọn "Cài mới" và dùng giấy phép của công ty đó).`;
}
let licInfo = null; // {enforced, company, expiresAt, installMode} từ giấy phép; null khi chạy từ mã nguồn
function company() { return Object.assign({ tat: 'HAK', mau1: 'ĐN', mau2: 'ĐH', ten: 'CÔNG TY TNHH HOÀNG ANH KHÔI', diaChi: 'Thửa đất số 1182, tờ bản đồ số 38, Thôn Thạch Nham Tây, Xã Bà Nà, TP. Đà Nẵng', mst: '0401447476', noiLap: 'Đà Nẵng', nguoiLap: '', keToan: '', giamDoc: 'Võ Văn Phụng' }, S.company || {}); }
const dVN = iso => (!iso ? '' : /^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : String(iso).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'));   // chỉ đổi ngày ISO; chuỗi khác giữ nguyên nhưng thoát ký tự HTML (ngày lấy từ tệp ngoài được chèn vào innerHTML)
function srcTxt(p) { return p.nguon === 'CAN' ? `Cân ${(p.canIds || []).length} xe` : p.nguon === 'CDXB' ? 'CDXB' : p.src && p.src.row ? `File cũ d.${p.src.row}` : 'Thủ công'; }
function movesOf(list, thm) {
  return list.filter(E.isActive).map(p => { const c = E.calc(p, thm); return { p, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
}
function reportModel() {
  const cty = company(), thm = E.thMap(S.tieuHao), list = RP(), c = cfg();
  const L = lists(), from = BC.from || '0000', to = BC.to || '9999';
  const ky = BC.from && BC.to ? `Từ ngày ${dVN(BC.from)} đến ngày ${dVN(BC.to)}` : BC.from ? `Từ ngày ${dVN(BC.from)} đến nay` : BC.to ? `Đến ngày ${dVN(BC.to)}` : 'Toàn bộ số liệu';
  const base = { cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]] };
  const K = v => (v == null || !isFinite(v) ? null : E.r6(v * 1000)); // sổ lưu tấn, báo cáo kg
  const dk = (mt, bd) => { const v = mt > 0.005 ? bd / mt : null; return v != null && v > 0 && v < 1 ? v : null; };
  if (BC.kind === 'nxt') {
    const khos = BC.kho ? [BC.kho] : L.kho, mv = movesOf(list, thm), rows = [];
    let stt = 0;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    khos.forEach((k, ki) => {
      const m = mv.filter(x => x.p.kho === k && (!BC.dot || x.p.dot === BC.dot));
      const op = m.filter(x => x.p.ngay < from), inp = m.filter(x => x.p.ngay >= from && x.p.ngay <= to);
      const sum = (arr, a, b) => arr.reduce((s, x) => [s[0] + x[a], s[1] + x[b]], [0, 0]);
      const [oM, oB] = [sum(op, 'nMT', 'nBD'), sum(op, 'xMT', 'xBD')].reduce((s, v, i) => i ? [s[0] - v[0], s[1] - v[1]] : v);
      rows.push({ kind: 'group', cells: [roman[ki] || ki + 1, `KHO ${k}`, '', '', '', ''] });
      rows.push({ kind: 'sub', cells: ['1', 'Tồn đầu kỳ', '', oM, dk(oM, oB), oB] });
      const byHt = (arr, a, b) => { const g = new Map(); arr.forEach(x => { if (!x[a] && !x[b]) return; const r = g.get(x.p.hinhThuc) || { n: 0, m: 0, b: 0 }; r.n++; r.m += x[a]; r.b += x[b]; g.set(x.p.hinhThuc, r); }); return [...g.entries()].sort(); };
      const nh = byHt(inp, 'nMT', 'nBD'), xu = byHt(inp, 'xMT', 'xBD');
      const tn = nh.reduce((s, [, r]) => [s[0] + r.n, s[1] + r.m, s[2] + r.b], [0, 0, 0]), tx = xu.reduce((s, [, r]) => [s[0] + r.n, s[1] + r.m, s[2] + r.b], [0, 0, 0]);
      rows.push({ kind: 'sub', cells: ['2', 'Nhập trong kỳ', tn[0], tn[1], dk(tn[1], tn[2]), tn[2]] });
      nh.forEach(([h, r]) => rows.push({ cells: ['', `   ${h} – ${htTen(h)}`, r.n, r.m, dk(r.m, r.b), r.b] }));
      rows.push({ kind: 'sub', cells: ['3', 'Xuất trong kỳ', tx[0], tx[1], dk(tx[1], tx[2]), tx[2]] });
      xu.forEach(([h, r]) => rows.push({ cells: ['', `   ${h} – ${htTen(h)}`, r.n, r.m, dk(r.m, r.b), r.b] }));
      const cM = oM + tn[1] - tx[1], cB = oB + tn[2] - tx[2];
      rows.push({ kind: 'total', cells: ['4', 'Tồn cuối kỳ (1 + 2 − 3)', '', cM, dk(cM, cB), cB] });
    });
    return Object.assign(base, { title: 'BÁO CÁO NHẬP – XUẤT – TỒN KHO DĂM KEO', sub: [ky, BC.dot ? `Đợt vét bãi: ${BC.dot}` : ''].filter(Boolean), landscape: false,
      cols: [{ h: 'STT', w: 6, a: 'c' }, { h: 'Chỉ tiêu', w: 46, a: 'l' }, { h: 'Số phiếu', w: 9, a: 'r', f: 'n0' }, { h: 'Khối lượng tươi (MT)', w: 17, a: 'r', f: 'n2' }, { h: 'Độ khô BQ', w: 11, a: 'r', f: 'n4' }, { h: 'Khối lượng khô (BDMT)', w: 17, a: 'r', f: 'n2' }], rows });
  }
  if (BC.kind === 'the') {
    const k = BC.kho || L.kho[0], mv = movesOf(list, thm).filter(x => x.p.kho === k && (!BC.dot || x.p.dot === BC.dot));
    const ord = new Map(list.map((p, i) => [p.id, i]));
    const ph = x => (x.p.loai === 'XK' ? (c.chuyenCodes.includes(x.p.hinhThuc) ? 1 : 3) : (x.p.doKhoTheo === 'THEO_XUAT' ? 2 : 0));
    mv.sort((a, b) => a.p.ngay.localeCompare(b.p.ngay) || ph(a) - ph(b) || ord.get(a.p.id) - ord.get(b.p.id));
    let tM = 0, tB = 0; mv.filter(x => x.p.ngay < from).forEach(x => { tM += x.nMT - x.xMT; tB += x.nBD - x.xBD; });
    const rows = [{ kind: 'sub', cells: ['', '', '', '', 'Tồn đầu kỳ', null, null, null, null, null, tM, tB] }];
    let s = [0, 0, 0, 0];
    mv.filter(x => x.p.ngay >= from && x.p.ngay <= to).forEach(x => {
      tM += x.nMT - x.xMT; tB += x.nBD - x.xBD; s = [s[0] + x.nMT, s[1] + x.nBD, s[2] + x.xMT, s[3] + x.xBD];
      const d = x.p.loai === 'XK' ? dk(x.xMT, x.xBD) : dk(x.nMT, x.nBD);
      rows.push({ cells: [dVN(x.p.ngay), srcTxt(x.p), x.p.hinhThuc, x.p.dot, (isAutoDk(x.p.doKhoTheo) ? `[${DK_TEN[x.p.doKhoTheo]}] ` : x.p.doKhoTheo === 'THEO_XUAT' ? '[theo xuất] ' : '') + (x.p.ghiChu || htTen(x.p.hinhThuc)), x.nMT || null, x.nBD || null, x.xMT || null, x.xBD || null, d, tM, tB] });
    });
    rows.push({ kind: 'sub', cells: ['', '', '', '', 'Cộng phát sinh trong kỳ', s[0], s[1], s[2], s[3], null, null, null] });
    rows.push({ kind: 'total', cells: ['', '', '', '', 'Tồn cuối kỳ', null, null, null, null, dk(tM, tB), tM, tB] });
    return Object.assign(base, { title: `THẺ KHO DĂM KEO – KHO ${k}`, sub: [khoTen(k) !== k ? khoTen(k) : '', ky, BC.dot ? `Đợt vét bãi: ${BC.dot}` : '', `Độ khô xuất kho: ${khoMethod(k) === 'BQ_TT' ? 'bình quân tức thời' : khoMethod(k) === 'BQ_KY' ? 'bình quân tháng' : khoMethod(k) === 'FIFO' ? 'nhập trước xuất trước (FIFO)' : 'theo thực tế đo / giám định'}`].filter(Boolean), landscape: true,
      cols: [{ h: 'Ngày', w: 11, a: 'c' }, { h: 'Chứng từ', w: 12, a: 'c' }, { h: 'Hình thức', w: 10, a: 'c' }, { h: 'Đợt', w: 8, a: 'c' }, { h: 'Diễn giải', w: 34, a: 'l' }, { h: 'Nhập MT', w: 12, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 12, a: 'r', f: 'n2' }, { h: 'Xuất MT', w: 12, a: 'r', f: 'n2' }, { h: 'Xuất BDMT', w: 12, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 9, a: 'r', f: 'n4' }, { h: 'Tồn MT', w: 13, a: 'r', f: 'n2' }, { h: 'Tồn BDMT', w: 13, a: 'r', f: 'n2' }], rows });
  }
  if (BC.kind === 'cdxb') {
    // Cân đối theo từng lô (tách phiếu theo lô rồi cân đối từng kho); cộng các lô = cân đối toàn kho (các đại lượng đều cộng được)
    const den = BC.to || todayISO(), lb = p => p.dot || '';
    const los = [...new Set(list.filter(p => E.isActive(p) && p.ngay <= den).map(lb))].sort().filter(l => !BC.dot || l === BC.dot);
    const rs = []; los.forEach(lo => E.canDoiXuatBan(list.filter(p => lb(p) === lo), c, den).filter(r => !BC.kho || r.kho === BC.kho).forEach(r => rs.push(Object.assign({ lo }, r))));
    const t = rs.reduce((s, r) => [s[0] + r.ttBD, s[1] + r.xbMT, s[2] + r.xbBD, s[3] + r.xkBD, s[4] + r.cdBD, s[5] + r.remain], [0, 0, 0, 0, 0, 0]);
    const rows = rs.map((r, i) => ({ cells: [i + 1, r.lo || '(không lô)', r.kho, K(r.ttBD), K(r.xbMT), K(r.xbBD), K(r.xkBD), K(r.cdBD), K(r.remain), r.dkXB, K(r.mtQD), CD_ST[r.st][1]] }));
    rows.push({ kind: 'total', cells: ['', 'Cộng các lô', '', K(t[0]), K(t[1]), K(t[2]), K(t[3]), K(t[4]), K(t[5]), null, null, ''] });
    const cds = list.filter(p => E.isActive(p) && p.nguon === 'CDXB' && p.loai === 'XK' && p.ngay <= den && (!BC.kho || p.cdxbKho === BC.kho) && (!BC.dot || lb(p) === BC.dot));
    cds.forEach(x => rows.push({ cells: ['', `CDXB ${dVN(x.ngay)}`, x.dot || '', x.kho, null, null, null, null, K(x.bdmt * (x.kho === x.cdxbKho ? 1 : -1)), null, x.doKho, K(x.mt), `Xuất ${x.kho} → nhập ${(list.find(n => n.id === x.pairId) || {}).kho || ''}`] }));
    return Object.assign(base, { title: 'BÁO CÁO CÂN ĐỐI KHO THEO LÔ', sub: [`Lũy kế đến ngày ${dVN(den)}`, [BC.dot ? 'Lô ' + BC.dot : 'Mọi lô', BC.kho ? 'Kho ' + BC.kho : 'Mọi kho'].join(' · ')], landscape: true, unit: 'Đơn vị tính: kg',
      note: `Còn lệch = BDMT nhập kho xuất bán (TTXB, TĐ, mượn, DC…) − BDMT xuất bán (XB) − BDMT xuất khác − BDMT đã cân đối, tính riêng từng lô. Phần còn lệch ghi phiếu CDXB về kho nhà máy ${c.khoNhaMay}; lượng tươi = BDMT ÷ độ khô xuất bán bình quân kể từ lần cân đối trước của lô.`,
      cols: [{ h: 'STT', w: 6, a: 'c' }, { h: 'Lô', w: 10, a: 'c' }, { h: 'Kho xuất bán', w: 12, a: 'c' }, { h: 'Nhập kho – BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Xuất bán – MT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Xuất bán – BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Xuất khác – BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Đã cân đối BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Còn lệch BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Độ khô XB', w: 9, a: 'r', f: 'n4' }, { h: 'Quy đổi MT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Tình trạng', w: 22, a: 'l' }], rows });
  }

  const loaiTxt = p => (p.loai === 'XK' ? 'Xuất' : p.loai === 'SX' ? 'Nhập SX' : 'Nhập');
  const dkSrc = p => p.loai === 'SX' ? (p.dkNguon || 'Áp dụng') + (p.dkTam ? ' (tạm)' : '') : p.nguon === 'CDXB' || p.nguon === 'CDTC' ? 'Độ khô xuất bán / xuất BQ' : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo kho xuất' : p.hinhThuc === 'XB' ? 'Giám định' : 'Thực tế / chứng từ';
  const inKy = d => d >= from && d <= to;
  if (BC.kind === 'nkk') {
    // Sổ nhật ký kho: mọi phiếu đã ghi sổ theo thứ tự ngày – số phiếu; tồn lũy kế (theo kho đang lọc, hoặc toàn hệ thống)
    const thm = E.thMap(S.tieuHao), R = list.filter(p => E.isActive(p) && (!BC.kho || p.kho === BC.kho) && (!BC.dot || p.dot === BC.dot));
    const val = p => { const c = E.calc(p, thm); return p.loai === 'XK' ? { xm: c.xMT, xb: c.xBD, nm: 0, nb: 0 } : { nm: c.nMT + c.sMT, nb: c.nBD + c.sBD, xm: 0, xb: 0 }; };
    let tM = 0, tB = 0; R.filter(p => p.ngay < from).forEach(p => { const v = val(p); tM += v.nm - v.xm; tB += v.nb - v.xb; });
    const ps = R.filter(p => inKy(p.ngay) && (!BC.ht || p.hinhThuc === BC.ht) && (!BC.loai || (BC.loai === 'N' ? p.loai !== 'XK' : p.loai === 'XK')))
      .sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.loai === 'XK') - (b.loai === 'XK') || String(a.soCT || '').localeCompare(String(b.soCT || '')));
    const RM = new Map(list.map(p => [p.id, p]));
    const doiUng = p => { const pr = (p.pairId && RM.get(p.pairId)) || (p.refN && RM.get(p.refN)) || (p.refX && RM.get(p.refX)); if (pr) return (pr.loai === 'XK' ? '← ' : '→ ') + pr.kho + (pr.soCT ? ' ' + pr.soCT : ''); if (p.doiTac) return 'ĐT ' + p.doiTac; return ''; };
    const rows = [{ kind: 'sub', cells: ['', '', '', 'Tồn đầu kỳ', '', '', '', '', null, null, null, null, null, tB, ''] }];
    let ym = null, mm = [0, 0, 0, 0], tot = [0, 0, 0, 0], stt = 0;
    const closeM = () => { if (ym && !(BC.ht || BC.loai)) rows.push({ kind: 'sub', cells: ['', '', '', `Cộng tháng ${ym.slice(5)}/${ym.slice(0, 4)}`, '', '', '', '', mm[0], mm[1], mm[2], mm[3], null, tB, ''] }); };
    ps.forEach(p => {
      const y = p.ngay.slice(0, 7); if (y !== ym) { closeM(); ym = y; mm = [0, 0, 0, 0]; }
      const v = val(p); tM += v.nm - v.xm; tB += v.nb - v.xb; [v.nm, v.nb, v.xm, v.xb].forEach((x, i) => { mm[i] += x; tot[i] += x; });
      const m = v.nm || v.xm, b = v.nb || v.xb;
      rows.push({ cells: [++stt, dVN(p.ngay), p.soCT || '', kieuOf(p), p.hinhThuc, p.kho, doiUng(p), p.dot, v.nm || null, v.nb || null, v.xm || null, v.xb || null, m > 0 && b > 0 ? b / m : null, tB, (p.ghiChu || '').slice(0, 120)] });
    });
    closeM();
    rows.push({ kind: 'total', cells: ['', '', '', 'Cộng phát sinh', '', '', '', '', tot[0], tot[1], tot[2], tot[3], null, null, `${ps.length} phiếu`] });
    rows.push({ kind: 'total', cells: ['', '', '', 'Tồn cuối kỳ', '', '', '', '', null, null, null, null, tM > 0.005 && tB > 0 ? tB / tM : null, tB, `${f2(tM)} MT`] });
    return Object.assign(base, { title: 'SỔ NHẬT KÝ KHO', sub: [ky, [BC.kho ? 'Kho ' + BC.kho + ' – ' + khoTen(BC.kho) : 'Toàn bộ các kho', BC.dot ? 'Lô ' + BC.dot : '', BC.ht ? 'Hình thức ' + BC.ht : '', BC.loai === 'N' ? 'Chỉ phiếu nhập' : BC.loai === 'X' ? 'Chỉ phiếu xuất' : ''].filter(Boolean).join(' · ')], landscape: true,
      note: `Gồm mọi phiếu đã ghi sổ (cả phiếu chênh lệch tự động, phiếu cân đối), sắp theo ngày – số phiếu. Tồn BDMT lũy kế tính theo ${BC.kho ? 'kho ' + BC.kho : 'toàn bộ các kho'}${BC.dot ? ', lô ' + BC.dot : ''}${BC.ht || BC.loai ? ' (khi lọc hình thức / chỉ nhập / chỉ xuất, cột tồn vẫn tính đủ mọi phiếu)' : ''}. Đối ứng: → kho nhận / ← kho xuất của phiếu đi cặp, ĐT = đối tác.`,
      cols: [{ h: 'STT', w: 5, a: 'c' }, { h: 'Ngày', w: 9, a: 'c' }, { h: 'Số phiếu', w: 11, a: 'c' }, { h: 'Kiểu phiếu', w: 13, a: 'l' }, { h: 'HT', w: 7, a: 'c' }, { h: 'Kho', w: 7, a: 'c' }, { h: 'Đối ứng', w: 14, a: 'l' }, { h: 'Lô', w: 7, a: 'c' }, { h: 'Nhập MT', w: 10, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Xuất MT', w: 10, a: 'r', f: 'n2' }, { h: 'Xuất BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 7, a: 'r', f: 'n4' }, { h: 'Tồn BDMT', w: 11, a: 'r', f: 'n2' }, { h: 'Diễn giải', w: 26, a: 'l' }], rows });
  }
  if (BC.kind === 'ct') {
    const thm = E.thMap(S.tieuHao);
    const ps = list.filter(p => !p.deleted && inKy(p.ngay) && (!BC.kho || p.kho === BC.kho) && (!BC.dot || p.dot === BC.dot) && (!BC.ht || p.hinhThuc === BC.ht) && (!BC.loai || (BC.loai === 'N' ? p.loai !== 'XK' : p.loai === 'XK')))
      .sort((a, b) => a.hinhThuc.localeCompare(b.hinhThuc) || a.ngay.localeCompare(b.ngay) || a.kho.localeCompare(b.kho));
    const rows = []; let g = null, sg = [0, 0], tot = { n: [0, 0], x: [0, 0] }, stt = 0;
    const val = p => { const c = E.calc(p, thm); return p.loai === 'XK' ? [c.xMT, c.xBD] : [c.nMT + c.sMT, c.nBD + c.sBD]; };
    const close = () => { if (g != null) rows.push({ kind: 'sub', cells: ['', '', '', '', '', `Cộng ${g}`, sg[0], dk(sg[0], sg[1]), '', sg[1], '', ''] }); };
    ps.forEach(p => {
      if (p.hinhThuc !== g) { close(); g = p.hinhThuc; sg = [0, 0]; rows.push({ kind: 'group', label: `${p.hinhThuc} – ${htTen(p.hinhThuc)}`, cells: [] }); }
      const [m, b] = val(p), act = E.isActive(p), sign = p.loai === 'XK' ? -1 : 1;
      if (act) { sg[0] += sign * m; sg[1] += sign * b; const t = p.loai === 'XK' ? tot.x : tot.n; t[0] += m; t[1] += b; }
      rows.push({ cells: [++stt, dVN(p.ngay), srcTxt(p), loaiTxt(p), p.kho, p.dot, sign * m, m > 0 && b > 0 ? b / m : null, dkSrc(p), sign * b, act ? 'Đã ghi sổ' : ST[p.trangThai] || p.trangThai, p.ghiChu || ''] });
    });
    close();
    rows.push({ kind: 'total', cells: ['', '', '', '', '', 'Tổng nhập', tot.n[0], dk(tot.n[0], tot.n[1]), '', tot.n[1], '', ''] });
    rows.push({ kind: 'total', cells: ['', '', '', '', '', 'Tổng xuất', -tot.x[0], dk(tot.x[0], tot.x[1]), '', -tot.x[1], '', ''] });
    return Object.assign(base, { title: 'BẢNG KÊ CHI TIẾT PHIẾU NHẬP – XUẤT KHO', sub: [ky, [BC.kho ? 'Kho ' + BC.kho : 'Mọi kho', BC.dot ? 'Lô ' + BC.dot : 'Mọi lô', BC.ht ? 'Hình thức ' + BC.ht : '', BC.loai === 'N' ? 'Chỉ phiếu nhập' : BC.loai === 'X' ? 'Chỉ phiếu xuất' : ''].filter(Boolean).join(' · ')], landscape: true,
      note: 'Số âm là phiếu xuất. Phiếu nháp, chờ duyệt, kế hoạch được liệt kê nhưng không cộng vào tổng.',
      cols: [{ h: 'STT', w: 5, a: 'c' }, { h: 'Ngày', w: 10, a: 'c' }, { h: 'Chứng từ', w: 11, a: 'c' }, { h: 'Loại', w: 8, a: 'c' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 8, a: 'c' }, { h: 'MT', w: 12, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 8, a: 'r', f: 'n4' }, { h: 'Nguồn độ khô', w: 14, a: 'l' }, { h: 'BDMT', w: 12, a: 'r', f: 'n2' }, { h: 'Trạng thái', w: 10, a: 'c' }, { h: 'Ghi chú', w: 30, a: 'l' }], rows });
  }
  if (BC.kind === 'cancT') {
    const pm = new Map(S.phieu.map(p => [p.id, p]));
    const ts = S.canXe.filter(t => inKy(t.ngay) && (!BC.kho || t.tram === BC.kho)).sort((a, b) => (a.ngay + (a.gio1 || '')).localeCompare(b.ngay + (b.gio1 || '')));
    const rows = []; let day = null, sd = [0, 0], tot = [0, 0], stt = 0;
    const close = () => { if (day) rows.push({ kind: 'sub', cells: ['', `Cộng ${dVN(day)}`, '', '', '', '', null, null, sd[1], '', sd[0] + ' xe', ''] }); };
    ts.forEach(t => {
      if (t.ngay !== day) { close(); day = t.ngay; sd = [0, 0]; }
      sd[0]++; sd[1] += t.kl || 0; tot[0]++; tot[1] += t.kl || 0;
      const dest = t.boQua ? 'Không ghi kho' : (t.phieuIds || []).map(id => pm.get(id)).filter(Boolean).map(p => `${loaiTxt(p)} ${p.kho}`).join(' → ');
      rows.push({ cells: [++stt, dVN(t.ngay), t.tram, t.soPhieu, t.bienSo, `${t.gio1 || ''}${t.gio2 ? '–' + t.gio2 : ''}`, t.can1, t.can2, t.kl, t.loaiHang || '', t.kieuCan || '', dest] });
    });
    close();
    rows.push({ kind: 'total', cells: ['', 'Tổng cộng', '', '', '', '', null, null, tot[1], '', tot[0] + ' xe', `${E.fmt(tot[1] / 1000, 2)} tấn`] });
    return Object.assign(base, { title: 'BẢNG KÊ CHI TIẾT PHIẾU CÂN', sub: [ky, BC.kho ? `Trạm cân ${BC.kho}` : 'Tất cả trạm cân'], landscape: true, unit: 'Đơn vị tính: kg',
      cols: [{ h: 'STT', w: 5, a: 'c' }, { h: 'Ngày', w: 10, a: 'c' }, { h: 'Trạm', w: 8, a: 'c' }, { h: 'Số phiếu', w: 9, a: 'c' }, { h: 'Biển số', w: 11, a: 'c' }, { h: 'Giờ cân', w: 11, a: 'c' }, { h: 'Cân lần 1', w: 10, a: 'r', f: 'n0' }, { h: 'Cân lần 2', w: 10, a: 'r', f: 'n0' }, { h: 'KL hàng', w: 11, a: 'r', f: 'n0' }, { h: 'Loại hàng', w: 10, a: 'l' }, { h: 'Kiểu cân', w: 12, a: 'l' }, { h: 'Ghi vào kho', w: 22, a: 'l' }], rows });
  }
  if (BC.kind === 'muonCT') {
    const hts = S.danhMuc.hinhThuc.filter(h => (h.nhom === 'MUON' || h.nhom === 'TRAO_DOI') && (!BC.ht || h.ma === BC.ht));
    const rows = [];
    hts.forEach(h => {
      const ps = list.filter(p => E.isActive(p) && (p.chenhCua ? htCha(p) === h.ma : p.hinhThuc === h.ma) && p.ngay <= to && (!BC.dot || p.dot === BC.dot)).sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.chenhCua ? 1 : 0) - (b.chenhCua ? 1 : 0));
      const v = p => vSo(p);
      let du = ps.filter(p => p.ngay < from).reduce((s, p) => s + v(p), 0);
      rows.push({ kind: 'group', label: `${h.ma} – ${h.ten}`, cells: [] });
      rows.push({ kind: 'sub', cells: ['', 'Số dư đầu kỳ', '', '', null, null, null, null, du] });
      let n = 0, x = 0;
      ps.filter(p => p.ngay >= from).forEach(p => { const b = E.effBdmt(p) || 0; du += v(p); if (p.loai === 'TT') n += b; else x += b; rows.push({ cells: [dVN(p.ngay), muonLbl(p, h.nhom === 'TRAO_DOI') + (p.soCT ? ' · ' + p.soCT : ''), p.kho, p.dot, p.mt, p.doKho, p.loai === 'TT' ? b : null, p.loai === 'XK' ? b : null, du] }); });
      rows.push({ kind: 'total', cells: ['', 'Số dư cuối kỳ', '', '', null, null, n, x, du] });
    });
    return Object.assign(base, { title: 'SỔ CHI TIẾT MƯỢN / TRẢ / TRAO ĐỔI DĂM THEO ĐỐI TÁC', sub: [ky, BC.dot ? 'Lô ' + BC.dot : ''].filter(Boolean), landscape: true,
      note: 'Phiếu nhập là nhận mượn (độ khô đối tác giao), phiếu xuất là trả mượn (độ khô HAK). Số dư dương: HAK còn mượn; âm: HAK cho mượn. Đối chiếu bằng BDMT.',
      cols: [{ h: 'Ngày', w: 11, a: 'c' }, { h: 'Diễn giải', w: 30, a: 'l' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 8, a: 'c' }, { h: 'MT', w: 12, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 9, a: 'r', f: 'n4' }, { h: 'Nhận mượn BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Trả mượn BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Số dư BDMT', w: 13, a: 'r', f: 'n2' }], rows });
  }
  if (BC.kind === 'dcCT') {
    const dcs = c.dcCodes || ['DC'];
    const ps = list.filter(p => !p.deleted && dcs.includes(p.hinhThuc) && inKy(p.ngay) && (!BC.kho || p.kho === BC.kho) && (!BC.dot || p.dot === BC.dot)).sort((a, b) => a.ngay.localeCompare(b.ngay));
    let t = 0; const rows = ps.map((p, i) => { const b = (p.loai === 'XK' ? -1 : 1) * (E.effBdmt(p) || 0); if (E.isActive(p)) t += b; return { cells: [i + 1, dVN(p.ngay), p.kho, p.dot, p.loai === 'XK' ? 'Giảm' : 'Tăng', (p.loai === 'XK' ? -1 : 1) * (p.mt || 0), p.doKho, b, p.lyDo || '', p.thamChieu || '', p.createdBy || '', p.duyetBoi || '', ST[p.trangThai] || ''] }; });
    rows.push({ kind: 'total', cells: ['', 'Cộng (đã ghi sổ)', '', '', '', null, null, t, '', '', '', '', ''] });
    return Object.assign(base, { title: 'BẢNG KÊ PHIẾU ĐIỀU CHỈNH KHỐI LƯỢNG (DC)', sub: [ky, [BC.kho ? 'Kho ' + BC.kho : '', BC.dot ? 'Lô ' + BC.dot : ''].filter(Boolean).join(' · ')].filter(Boolean), landscape: true,
      cols: [{ h: 'STT', w: 5, a: 'c' }, { h: 'Ngày', w: 10, a: 'c' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 8, a: 'c' }, { h: 'Chiều', w: 7, a: 'c' }, { h: 'MT', w: 11, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 8, a: 'r', f: 'n4' }, { h: 'BDMT', w: 11, a: 'r', f: 'n2' }, { h: 'Lý do', w: 16, a: 'l' }, { h: 'Tham chiếu', w: 14, a: 'l' }, { h: 'Người tạo', w: 12, a: 'l' }, { h: 'Người duyệt', w: 12, a: 'l' }, { h: 'Trạng thái', w: 10, a: 'c' }], rows });
  }
  // Ba báo cáo theo lô, đơn vị kg (BDMT / MT lưu bằng tấn, nhân 1000 khi kết xuất): đóng lô, hao hụt, thực hiện đơn hàng
  const loDs = () => (S.danhMuc.lo || []).map(l => l.ma).filter(m => !BC.dot || m === BC.dot);
  if (BC.kind === 'kql') {
    const los = (S.danhMuc.lo || []).filter(l => l.kiemKe && (!BC.dot || l.ma === BC.dot));
    const rows = [], T = [0, 0, 0, 0, 0];
    los.forEach(l => {
      rows.push({ kind: 'group', label: `Lô ${l.ma} – kiểm kê ${dVN(l.kiemKe.ngay)} · ${l.trangThai === 'DONG' ? 'đã đóng' : 'chờ duyệt'} · lô sau ${l.kiemKe.loSau}`, cells: [] });
      const s = [0, 0, 0, 0, 0];
      l.kiemKe.rows.filter(r => !BC.kho || r.kho === BC.kho).forEach(r => {
        const h = haoHutLo(l.ma, r.kho), kq = r.bd - r.sbd, n = h ? h.tN : 0, x = h ? h.tX : 0;
        [n, x, r.sbd, r.bd, kq].forEach((v, i) => { s[i] += v; T[i] += v; });
        rows.push({ cells: [l.ma, r.kho, K(n), K(x), K(r.sbd), K(r.bd), r.dk, K(kq), n > 0 ? { v: kq / n * 100, f: 'n2' } : null, r.gt || ''] });
      });
      rows.push({ kind: 'sub', cells: [l.ma, 'Cộng lô', K(s[0]), K(s[1]), K(s[2]), K(s[3]), null, K(s[4]), s[0] > 0 ? { v: s[4] / s[0] * 100, f: 'n2' } : null, ''] });
    });
    if (los.length > 1) rows.push({ kind: 'total', cells: ['', 'Cộng tất cả lô', K(T[0]), K(T[1]), K(T[2]), K(T[3]), null, K(T[4]), T[0] > 0 ? { v: T[4] / T[0] * 100, f: 'n2' } : null, ''] });
    return Object.assign(base, { title: 'BÁO CÁO ĐÓNG LÔ – KẾT QUẢ LÔ', sub: [BC.dot ? 'Lô ' + BC.dot : 'Các lô đã kiểm kê', BC.kho ? 'Kho ' + BC.kho : ''].filter(Boolean), landscape: true, unit: 'Đơn vị tính: kg (khối lượng khô BDMT)',
      note: 'Kết quả lô = tồn thực tế − tồn sổ (âm là hao hụt, dương là thừa). % = kết quả lô ÷ tổng nhập BDMT của lô tại kho đó. Tồn thực tế chuyển thành tồn đầu lô kế tiếp khi đóng lô.',
      cols: [{ h: 'Lô', w: 8, a: 'c' }, { h: 'Kho', w: 9, a: 'c' }, { h: 'Nhập BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Xuất BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Tồn sổ BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Thực tế BDMT (kg)', w: 14, a: 'r', f: 'n0' }, { h: 'Độ khô thực tế', w: 10, a: 'r', f: 'n4' }, { h: 'Kết quả lô (kg)', w: 14, a: 'r', f: 'n0' }, { h: '% / nhập', w: 8, a: 'r', f: 'n2' }, { h: 'Giải trình', w: 34, a: 'l' }], rows });
  }
  if (BC.kind === 'hh') {
    const rows = [], T = [0, 0, 0, 0];
    loDs().forEach(lo => lists().kho.filter(k => !BC.kho || k === BC.kho).forEach(k => {
      const h = haoHutLo(lo, k); if (!h) return;
      rows.push({ kind: 'group', label: `Lô ${lo} · kho ${k} · ${h.kiemKe ? `kiểm kê ${dVN(h.kqNgay)}` : 'chưa kiểm kê – chỉ có định mức dự kiến'} · định mức ${E.fmt(h.dm, 2)}% BDMT tồn / tháng`, cells: [] });
      h.months.forEach(m => rows.push({ cells: [lo, k, m.ym.slice(5) + '/' + m.ym.slice(0, 4), K(m.dau), K(m.nBD), K(m.xBD), K(m.cuoi), K(m.tbq), m.ngay, K(m.dinhMuc), m.haoHut == null ? null : K(m.haoHut), m.haoHut == null ? null : K(m.haoHut - m.dinhMuc)] }));
      rows.push({ kind: 'sub', cells: [lo, k, 'Cộng lô', null, K(h.tN), K(h.tX), K(h.tonSo), null, null, K(h.tDM), h.kiemKe ? K(h.hh) : null, h.kiemKe ? K(h.hh - h.tDM) : null] });
      rows.push({ cells: [lo, k, h.kiemKe ? `Thực tế sau kiểm kê: ${E.fmt(K(h.thucTe), 0)} kg · hao hụt ${E.fmt(h.pct, 2)}% tổng nhập` : 'Chưa kiểm kê', null, null, null, null, null, null, null, null, null] });
      T[0] += h.tN; T[1] += h.tX; T[2] += h.tDM; if (h.kiemKe) T[3] += h.hh;
    }));
    if (rows.length) rows.push({ kind: 'total', cells: ['', '', 'Cộng các lô', null, K(T[0]), K(T[1]), null, null, null, K(T[2]), K(T[3]), K(T[3] - T[2])] });
    return Object.assign(base, { title: 'BÁO CÁO HAO HỤT THEO LÔ', sub: [BC.dot ? 'Lô ' + BC.dot : 'Tất cả các lô', BC.kho ? 'Kho ' + BC.kho : 'Mọi kho'], landscape: true, unit: 'Đơn vị tính: kg (khối lượng khô BDMT)',
      note: 'Hao hụt thực chỉ có sau kiểm kê lô (phiếu kết quả lô), phân bổ về từng tháng theo tồn bình quân × số ngày tồn; định mức theo % BDMT tồn / tháng (Cài đặt). Dương = hao hụt, chênh dương = vượt định mức.',
      cols: [{ h: 'Lô', w: 7, a: 'c' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Tháng', w: 11, a: 'c' }, { h: 'Tồn đầu (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Nhập (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Xuất (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Tồn cuối sổ (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Tồn bình quân (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Số ngày', w: 7, a: 'r', f: 'n0' }, { h: 'Định mức (kg)', w: 12, a: 'r', f: 'n0' }, { h: 'Hao hụt thực (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Chênh (kg)', w: 12, a: 'r', f: 'n0' }], rows });
  }
  if (BC.kind === 'dh') {
    const a = xbRows().filter(o => inKy(o.ngay) && (!BC.kho || o.kho === BC.kho) && (!BC.dot || o.dot === BC.dot)).sort((x, y) => String(x.dot).localeCompare(String(y.dot)) || x.ngay.localeCompare(y.ngay) || String(x.soCT || '').localeCompare(String(y.soCT || '')));
    const rows = [], z = () => [0, 0, 0, 0, 0, 0, 0];
    const add = (s, o) => { s[0]++; s[1] += o.mt || 0; s[2] += o.bdGhi || 0; s[3] += o.dkCT != null ? o.bdCT || 0 : 0; s[4] += o.bdKho || 0; s[5] += o.chenh || 0; if (o.dkCT == null) s[6]++; };
    const sub = (s, nhan, kind) => rows.push({ kind, cells: ['', nhan, `${s[0]} đơn`, '', '', '', K(s[1]), null, null, K(s[2]), K(s[3]), K(s[4]), K(s[5]), s[6] ? `${s[6]} chưa có chứng thư` : ''] });
    let cur = null, sl = z(); const T = z();
    a.forEach(o => {
      if (o.dot !== cur) { if (cur != null) sub(sl, 'Cộng lô ' + cur, 'sub'); cur = o.dot; sl = z(); rows.push({ kind: 'group', label: `Lô ${o.dot}`, cells: [] }); }
      add(sl, o); add(T, o);
      rows.push({ cells: [dVN(o.ngay), o.soCT || '', o.tau || '', o.doiTac || '', o.kho, o.dot, K(o.mt), o.dkGhi, o.dkCT, K(o.bdGhi), o.dkCT != null ? K(o.bdCT) : null, K(o.bdKho), o.chenh == null ? null : K(o.chenh), o.file ? 'Có file chứng thư' : o.dkCT != null ? 'Chưa có file' : 'Chưa có chứng thư'] });
    });
    if (cur != null) sub(sl, 'Cộng lô ' + cur, 'sub');
    if (a.length) sub(T, 'Cộng tất cả', 'total');
    return Object.assign(base, { title: 'BÁO CÁO THỰC HIỆN ĐƠN HÀNG XUẤT BÁN THEO LÔ', sub: [ky, [BC.dot ? 'Lô ' + BC.dot : 'Mọi lô', BC.kho ? 'Kho ' + BC.kho : 'Mọi kho'].join(' · ')], landscape: true, unit: 'Đơn vị tính: kg',
      note: 'MT là khối lượng ướt theo phiếu cân; BDMT ghi sổ = MT × độ khô ghi sổ; BDMT chứng thư = MT × độ khô chứng thư (chỉ phiếu đã có chứng thư). Chênh lệch kho = BDMT ghi sổ − BDMT theo độ khô trung bình kho lúc xuất (dương = giao nhiều hơn mức kho ghi).',
      cols: [{ h: 'Ngày', w: 10, a: 'c' }, { h: 'Số phiếu', w: 11, a: 'c' }, { h: 'Tàu / lô hàng', w: 14, a: 'l' }, { h: 'Khách / đối tác', w: 16, a: 'l' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 7, a: 'c' }, { h: 'MT (kg)', w: 12, a: 'r', f: 'n0' }, { h: 'Độ khô ghi sổ', w: 9, a: 'r', f: 'n4' }, { h: 'Độ khô chứng thư', w: 9, a: 'r', f: 'n4' }, { h: 'BDMT ghi sổ (kg)', w: 12, a: 'r', f: 'n0' }, { h: 'BDMT chứng thư (kg)', w: 12, a: 'r', f: 'n0' }, { h: 'BDMT theo kho (kg)', w: 12, a: 'r', f: 'n0' }, { h: 'Chênh kho (kg)', w: 11, a: 'r', f: 'n0' }, { h: 'Chứng thư', w: 16, a: 'l' }], rows });
  }
  if (BC.kind === 'dgl') return dglMoHinh(base, (BC.to || endOfMonth(prevMonth())).slice(0, 7), BC.kho);
  if (BC.kind === 'lo') {
    const den = BC.den || todayISO();
    const R = E.resolve(S.phieu.filter(p => p.ngay <= den), S.tieuHao, c);
    const rows = []; const pm = new Map(S.phieu.map(p => [p.id, p]));
    const soTheoLo = new Map();
    R.list.filter(E.isActive).forEach(p => {
      if (!soTheoLo.has(p.kho)) soTheoLo.set(p.kho, new Map());
      const byLo = soTheoLo.get(p.kho), lo = p.dot || '(không lô)';
      const v = byLo.get(lo) || { mt: 0, bd: 0 }, x = E.calc(p, thm);
      v.mt += x.nMT + x.sMT - x.xMT; v.bd += x.nBD + x.sBD - x.xBD;
      byLo.set(lo, v);
    });
    // Cùng công thức với bộ đối soát tồn theo lô của engine (E.doiSoatLo): tồn bảng kê = Σ phiếu nhập còn tồn − xuất vượt chưa bù (MT và BDMT) + BDMT dư − BDMT tạm; đối chiếu Sổ kho
    const kg = v => E.fmt(Math.abs(v) * 1000, 0), kgTxt = (m, b) => `${m < 0 ? '−' : ''}${kg(m)} kg tươi / ${b < 0 ? '−' : ''}${kg(b)} kg khô`;
    E.doiSoatLo(R, S.tieuHao).filter(d => !BC.kho || d.kho === BC.kho).forEach(d => {
      const k = R.kho.get(d.kho) || { q: [] };
      rows.push({ kind: 'group', cells: [`KHO ${d.kho}`, '', '', '', '', ''] });
      let m = 0, b = 0; const lot = new Map();
      k.q.forEach(l => { m += l.mt; b += l.bd || 0; rows.push({ cells: [dVN(l.ngay), l.hinhThuc, (pm.get(l.id) || {}).dot || '', K(l.mt), l.bd != null && l.mt ? l.bd / l.mt : null, K(l.bd)] });
        lot.set((pm.get(l.id) || {}).dot || '(không lô)', (lot.get((pm.get(l.id) || {}).dot || '(không lô)') || [0, 0]).map((v, i) => v + (i ? l.bd || 0 : l.mt))); });
      if (k.q.length) rows.push({ kind: 'sub', cells: ['', 'Cộng phiếu nhập còn tồn', '', K(m), dk(m, b), K(b)] });
      [...lot.entries()].sort().forEach(([lo, v]) => rows.push({ cells: ['', 'Phiếu nhập còn tồn theo lô', lo, K(v[0]), dk(v[0], v[1]), K(v[1])] }));
      if (d.debt > 1e-9 || Math.abs(d.debtBD) > 1e-9) rows.push({ cells: ['', `Trừ: xuất vượt tồn chưa bù – ${kgTxt(-d.debt, -d.debtBD)}`, '', K(-d.debt), null, K(-d.debtBD)] });
      if (Math.abs(d.resid) > 1e-9) rows.push({ cells: ['', `${d.resid < 0 ? 'Trừ' : 'Cộng'}: BDMT dư không còn MT (chênh chứng thư / điều chỉnh BDMT) – ${kg(d.resid)} kg khô`, '', null, null, K(d.resid)] });
      if (Math.abs(d.tamBD) > 1e-9) rows.push({ cells: ['', `Trừ: BDMT tạm của phiếu chờ độ khô – ${kg(d.tamBD)} kg khô`, '', null, null, K(-d.tamBD)] });
      const tm = d.loMT - d.debt, tb = d.loBD + d.resid - d.debtBD - d.tamBD;
      rows.push({ kind: 'total', cells: ['Cộng tồn theo bảng kê', `${kgTxt(tm, tb)}`, '', K(tm), dk(tm, tb), K(tb)] });
      rows.push({ cells: ['Tồn theo Sổ kho', kgTxt(d.soMT, d.soBD), '', K(d.soMT), dk(d.soMT, d.soBD), K(d.soBD)] });
      const ledgerLots = soTheoLo.get(d.kho) || new Map();
      [...ledgerLots.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([lo, v]) => {
        rows.push({ cells: ['', 'Tồn sổ theo lô', lo, K(v.mt), dk(v.mt, v.bd), K(v.bd)] });
      });
      if (Math.abs(d.lechMT) > 0.0005 || Math.abs(d.lechBD) > 0.0005) rows.push({ cells: ['', 'Lệch Sổ kho − bảng kê (cần đối soát)' + (S.phieu.some(p => !p.deleted && p.nguon === 'DGL' && p.dglRole === 'MAIN' && (p.dglKho || p.kho) === d.kho) ? ' – kho có phiếu DGL: bảng kê quy MT theo độ khô giám định (chưa ghi sổ), xem Báo cáo cân đối kho định kỳ' : ''), '', K(d.lechMT), null, K(d.lechBD)] });
    });
    return Object.assign(base, { title: 'BẢNG KÊ TỒN KHO THEO PHIẾU NHẬP CÒN TỒN', sub: [`Đến ngày ${dVN(den)}`], landscape: false, unit: 'Đơn vị tính: kg',
      note: 'Phần còn lại của từng phiếu nhập sau các lần xuất (mỗi lần xuất lấy đều theo tỷ lệ, độ khô bình quân thời điểm của kho). Dòng phiếu nhập còn tồn nhóm theo lô của phiếu gốc. Dòng tồn sổ theo lô gồm cả điều chỉnh và xuất vượt tính đến ngày báo cáo.',
      cols: [{ h: 'Ngày nhập', w: 14, a: 'c' }, { h: 'Hình thức', w: 22, a: 'l' }, { h: 'Lô', w: 10, a: 'c' }, { h: 'MT còn lại (kg)', w: 15, a: 'r', f: 'n0' }, { h: 'Độ khô', w: 10, a: 'r', f: 'n4' }, { h: 'BDMT còn lại (kg)', w: 15, a: 'r', f: 'n0' }], rows });
  }
  // phiếu cân
  const ts = S.canXe.filter(t => t.ngay >= from && t.ngay <= to && (!BC.kho || t.tram === BC.kho));
  const g = new Map(); ts.forEach(t => { /* tách theo kho nhận */ const dest = t.boQua ? 'Không ghi kho' : canDest(t), k = t.ngay + '|' + t.nhom + '|' + dest; const r = g.get(k) || { ngay: t.ngay, nhom: t.nhom, n: 0, kg: 0, dest }; r.n++; r.kg += t.kl; g.set(k, r); });
  const rs = [...g.values()].sort((a, b) => a.ngay.localeCompare(b.ngay) || a.nhom.localeCompare(b.nhom) || a.dest.localeCompare(b.dest));
  const rows = rs.map((r, i) => ({ cells: [i + 1, dVN(r.ngay), r.nhom, r.n, r.kg, r.dest] }));
  rows.push({ kind: 'total', cells: ['', 'Cộng', '', rs.reduce((s, r) => s + r.n, 0), rs.reduce((s, r) => s + r.kg, 0), ''] });
  return Object.assign(base, { title: 'BẢNG TỔNG HỢP PHIẾU CÂN', sub: [ky, BC.kho ? `Trạm cân: ${BC.kho}` : 'Tất cả trạm cân'], landscape: false,
    cols: [{ h: 'STT', w: 6, a: 'c' }, { h: 'Ngày', w: 12, a: 'c' }, { h: 'Kiểu cân', w: 20, a: 'l' }, { h: 'Số xe', w: 9, a: 'r', f: 'n0' }, { h: 'KL hàng (kg)', w: 15, a: 'r', f: 'n0' }, { h: 'Ghi vào kho (kho nhận)', w: 30, a: 'l' }], rows, unit: 'Đơn vị tính: kg' });
}
// Mô hình báo cáo cân đối kho định kỳ (kg): xem trước, Excel và PDF cùng dùng hàm này; số lấy từ dglBaoCao (cùng nguồn với màn Cân đối kho định kỳ)
function dglMoHinh(base, ym, khoLoc) {
    // Ba lớp số liệu tách bạch: (A) tại lần đánh giá = số đã ghi, giữ nguyên; (B) tồn theo sổ hiện tại đến ngày đánh giá; (C) tính lại theo độ khô giám định, CHƯA ghi sổ
    const den = endOfMonth(ym), rs = dglBaoCao(ym, khoLoc), rows = [], K = v => (v == null || !isFinite(v) ? null : E.r6(v * 1000));
    let tGhi = 0, nCan = 0;
    rs.forEach((r, i) => {
      tGhi += r.mtGhi; if (r.canDanhGiaLai) nCan++;
      rows.push({ cells: [i + 1, r.dot, r.kho, r.dk, K(r.mtSau), K(r.bdSau), K(r.mtGhi), K(r.mtNow), K(r.bdNow), K(r.dMT), K(r.tinhLai), K(r.chenhTinhLai), r.d.pairId ? (S.phieu.find(x => x.id === r.d.pairId) || {}).kho || '' : '',
        r.canDanhGiaLai ? `CẦN ĐÁNH GIÁ LẠI – sổ đổi ${r.dMT > 0 ? '+' : '−'}${E.fmt(Math.abs(K(r.dMT)), 0)} kg tươi / ${r.dBD > 0 ? '+' : '−'}${E.fmt(Math.abs(K(r.dBD)), 0)} kg khô sau khi ghi${r.lui.length ? ` (${r.lui.length} chứng từ lùi ngày)` : ''}` : r.suy ? 'Khớp (số lúc ghi dựng lại từ phiếu đã có)' : 'Khớp sổ'] });
      r.lui.forEach(q => rows.push({ cells: ['', '', r.kho, null, null, null, null, null, null, null, null, null, '', `   ↳ chứng từ lùi ngày ${q.soCT || q.id} (${dVN(q.ngay)}): ${q.mt >= 0 ? '+' : '−'}${E.fmt(Math.abs(K(q.mt)), 0)} kg tươi / ${q.bd >= 0 ? '+' : '−'}${E.fmt(Math.abs(K(q.bd)), 0)} kg khô`] }));
    });
    if (rs.length) rows.push({ kind: 'total', cells: ['', '', 'Cộng', null, K(rs.reduce((a, r) => a + r.mtSau, 0)), K(rs.reduce((a, r) => a + r.bdSau, 0)), K(tGhi), K(rs.reduce((a, r) => a + r.mtNow, 0)), K(rs.reduce((a, r) => a + r.bdNow, 0)), K(rs.reduce((a, r) => a + r.dMT, 0)), null, null, '', nCan ? `${nCan} kho cần đánh giá lại` : ''] });
    return Object.assign(base, { title: 'BÁO CÁO CÂN ĐỐI KHO ĐỊNH KỲ', sub: [`Tháng ${ym.slice(5)}/${ym.slice(0, 4)} – ngày đánh giá ${dVN(den)}`, khoLoc ? 'Kho ' + khoLoc : 'Mọi kho'], landscape: true, unit: 'Đơn vị tính: kg',
      note: 'Tại lần đánh giá = tồn sau phiếu DGL đúng như số đã ghi (không đổi khi có chứng từ lùi ngày). Sổ hiện tại = tồn theo Sổ kho đến ngày đánh giá. Tính lại theo độ khô giám định = BDMT sổ hiện tại ÷ độ khô giám định: chỉ để tham khảo, CHƯA ghi sổ – muốn ghi phải đánh giá lại (Ghi phiếu DGL). Chứng từ lùi ngày = phát sinh sau khi ghi DGL nhưng ngày không sau ngày đánh giá.',
      cols: [{ h: 'STT', w: 7, a: 'c' }, { h: 'Lô ghi phiếu', w: 9, a: 'c' }, { h: 'Kho', w: 9, a: 'c' }, { h: 'Độ khô giám định', w: 9, a: 'r', f: 'n4' }, { h: 'Tại lần đánh giá – MT (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Tại lần đánh giá – BDMT (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Chênh MT ghi bởi phiếu DGL (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Sổ hiện tại – MT (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Sổ hiện tại – BDMT (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Sổ hiện tại − lúc đánh giá – MT (kg)', w: 13, a: 'r', f: 'n0' }, { h: 'Tính lại theo độ khô GĐ – MT (kg), chưa ghi sổ', w: 14, a: 'r', f: 'n0' }, { h: 'Tính lại − sổ hiện tại (kg), chưa ghi sổ', w: 13, a: 'r', f: 'n0' }, { h: 'Kho đối ứng', w: 9, a: 'c' }, { h: 'Tình trạng', w: 36, a: 'l' }], rows });
}
// Quy tắc căn lề chung của bảng báo cáo: số → phải, ngày → giữa, chuỗi → trái. Cột đã khai báo a (r / c / l) thì theo cột.
const RE_NGAY = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/;
function canhLe(v, col) {
  if (col && col.a) return col.a;
  const x = v && typeof v === 'object' && 'v' in v ? v.v : v;
  if (typeof x === 'number') return 'r';
  if (typeof x === 'string' && RE_NGAY.test(x.trim())) return 'c';
  return 'l';
}
// Phân loại chữ hiển thị của một ô: 'r' số, 'c' ngày, 'l' chuỗi, null = trống / dấu gạch (không tính vào cột).
const RE_SO_HT = /^[+\u2212-]?\s*(\d{1,3}(\.\d{3})+|\d+)(,\d+)?\s*(%|kg|MT|đ|VND)?$/i;
function loaiO(t) {
  const x = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  if (!x || /^[—–\-.]+$/.test(x)) return null;
  if (RE_NGAY.test(x)) return 'c';
  if (RE_SO_HT.test(x) && !/^0\d{3,}$/.test(x.replace(/\s/g, ''))) return 'r'; // 0012… là mã, không phải số
  return 'l';
}
// Kiểu của cả cột: lấy kiểu chiếm đa số (≥ 60% ô có chữ); lẫn lộn thì để mặc định (trái).
function loaiCot(kieu) {
  const n = (kieu.r || 0) + (kieu.c || 0) + (kieu.l || 0);
  if (!n) return 'l';
  for (const k of ['r', 'c']) if ((kieu[k] || 0) / n >= 0.6) return k;
  return 'l';
}
// Căn lề bảng đang hiển thị theo nội dung từng cột: số → phải, ngày → giữa, chuỗi → trái (cả tiêu đề và dòng cộng).
function canhLeBang(t) {
  if (!t || t.classList.contains('info') || t.dataset.canhLe === 'tat') return;
  const viTri = tr => { const out = []; let c = 0; for (const el of tr.children) { out.push([el, c]); c += el.colSpan || 1; } return out; };
  const txt = el => { const c = el.cloneNode(true); c.querySelectorAll('button,input,select,.btn,script,style').forEach(x => x.remove()); return c.textContent; };
  const kieu = [];
  t.querySelectorAll('tbody tr').forEach(tr => {
    if (tr.classList.contains('sub') || tr.querySelector('td.empty')) return;
    for (const [el, c] of viTri(tr)) { if ((el.colSpan || 1) !== 1 || el.tagName !== 'TD') continue; const k = loaiO(txt(el)); if (k) (kieu[c] = kieu[c] || {})[k] = ((kieu[c] || {})[k] || 0) + 1; }
  });
  const ap = (el, a) => { if ((el.colSpan || 1) !== 1) return; if (a === 'r') { el.classList.add('num'); el.style.textAlign = 'right'; } else if (a === 'c') { el.classList.remove('num'); el.style.textAlign = 'center'; } else { el.classList.remove('num'); el.style.textAlign = 'left'; } };
  t.querySelectorAll('thead tr, tbody tr, tfoot tr').forEach(tr => {
    if (tr.querySelector('td.empty')) return;
    for (const [el, c] of viTri(tr)) { if (!kieu[c]) continue; if (el.querySelector('input,select,textarea,button:not(.sort)') && el.tagName === 'TD') continue; ap(el, loaiCot(kieu[c])); }
  });
}
// Thuộc tính căn lề cho ô <td>/<th> trên màn hình (đã có sẵn lớp .num = canh phải)
const canhLeAttr = a => a === 'r' ? ' class="num"' : a === 'c' ? ' style="text-align:center"' : '';
function fmtCell(v, f) {
  if (v == null || v === '') return '';
  if (typeof v !== 'number') return esc(v);
  if (f === 'n0') return E.fmt(v, 0); if (f === 'n4') return E.fmt(v, 4); if (f === 'n3') return E.fmt(v, 3); if (f === 'n2') return E.fmt(v, 2);
  return esc(v);
}
function reportHtml(m) {
  const now = new Date(), cty = m.cty;
  const tw = m.cols.reduce((a, c) => a + (c.w || 10), 0), cg = `<colgroup>${m.cols.map(c => `<col style="width:${((c.w || 10) / tw * 100).toFixed(2)}%">`).join('')}</colgroup>`;
  const head = `<tr>${m.cols.map(c => `<th>${esc(c.h)}</th>`).join('')}</tr>`;
  const body = m.rows.map(r => r.label != null ? `<tr class="${r.kind || ''}"><td colspan="${m.cols.length}" class="l">${esc(r.label)}</td></tr>` : `<tr class="${r.kind || ''}">${r.cells.map((v, i) => { const o = v && typeof v === 'object'; return `<td class="${canhLe(v, m.cols[i])}">${fmtCell(o ? v.v : v, (o && v.f) || m.cols[i].f)}</td>`; }).join('')}</tr>`).join('');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(m.title)}</title><style>
  @page{size:A4 ${m.landscape ? 'landscape' : 'portrait'};margin:12mm 12mm 16mm}
  *{box-sizing:border-box} body{font:11pt/1.35 "Times New Roman",Times,serif;color:#000;margin:0;background:#fff}
  .top{display:flex;justify-content:space-between;gap:20px} .cty b{font-size:11.5pt} .cty div{font-size:10pt}
  h1{text-align:center;font-size:15pt;margin:16px 0 2px;letter-spacing:.3px} .subt{text-align:center;font-style:italic;margin:1px 0}
  @media screen{body{padding:12mm 12mm 14mm}}
  .unit{text-align:right;font-style:italic;font-size:10pt;margin:6px 0 3px}
  table{width:100%;border-collapse:collapse} thead{display:table-header-group} tr{page-break-inside:avoid}
  th,td{border:.6pt solid #000;padding:3px 4px;font-size:${m.cols.length >= 12 ? 8.5 : m.cols.length >= 9 ? 9.5 : 10}pt;vertical-align:middle;overflow-wrap:anywhere} th{background:#e8ece9;font-weight:bold;text-align:center}
  td.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums} td.c{text-align:center;white-space:nowrap} td.l{text-align:left}
  tr.group td{font-weight:bold;background:#f2f4f2} tr.sub td:first-child,tr.total td:first-child{white-space:nowrap;overflow:visible;position:relative;z-index:1} tr.sub td{font-weight:bold} tr.total td{font-weight:bold;border-top:1.4pt double #000;background:#f7f7f7}
  .note{font-size:9.5pt;font-style:italic;margin-top:5px} .date{text-align:right;font-style:italic;margin:14px 30px 0 0}
  .sign{display:flex;justify-content:space-around;text-align:center;margin-top:4px;page-break-inside:avoid} .sign div{min-width:150px} .sign i{font-size:9.5pt}
  .sign .name{margin-top:62px;font-weight:bold} .foot{font-size:8.5pt;color:#555;margin-top:18px}
  </style></head><body>
  <div class="top"><div class="cty"><b>${esc(cty.ten)}</b>${cty.diaChi ? `<div>Địa chỉ: ${esc(cty.diaChi)}</div>` : ''}${cty.mst ? `<div>Mã số thuế: ${esc(cty.mst)}</div>` : ''}</div></div>
  <h1>${esc(m.title)}</h1>${m.sub.map(x => `<div class="subt">${esc(x)}</div>`).join('')}
  <div class="unit">${esc(m.unit)}</div>
  <table style="table-layout:fixed">${cg}<thead>${head}</thead><tbody>${body || `<tr><td colspan="${m.cols.length}" class="c">Không có số liệu</td></tr>`}</tbody></table>
  ${m.note ? `<div class="note">Ghi chú: ${esc(m.note)}</div>` : ''}
  <div class="date">${esc(cty.noiLap || '')}, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}</div>
  <div class="sign">${m.signers.map(([t, n]) => `<div><b>${esc(t)}</b><br><i>(Ký, ghi rõ họ tên)</i><div class="name">${esc(n || '')}</div></div>`).join('')}</div>
  <div class="foot">Lập từ phần mềm Kho dăm keo HAK lúc ${dtVN(now)}</div>
  </body></html>`;
}
async function reportExcel(m) {
  if (typeof ExcelJS === 'undefined') return toast('Thiếu thư viện xuất Excel định dạng.');
  const wb = new ExcelJS.Workbook(); wb.creator = 'Kho dăm keo HAK';
  const ws = wb.addWorksheet(m.title.slice(0, 31).replace(/[\\/*?:\[\]]/g, ' '), { pageSetup: { paperSize: 9, orientation: m.landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  const n = m.cols.length, F = { name: 'Times New Roman', size: 11 };
  ws.columns = m.cols.map(c => ({ width: c.w }));
  const line = (txt, opt) => { const r = ws.addRow([txt]); ws.mergeCells(r.number, 1, r.number, n); r.getCell(1).font = Object.assign({}, F, opt.font || {}); r.getCell(1).alignment = { horizontal: opt.h || 'left', vertical: 'middle', wrapText: !!opt.wrap }; if (opt.height) r.height = opt.height; return r; };
  line(m.cty.ten, { font: { bold: true } });
  if (m.cty.diaChi) line('Địa chỉ: ' + m.cty.diaChi, { font: { size: 10 } });
  if (m.cty.mst) line('Mã số thuế: ' + m.cty.mst, { font: { size: 10 } });
  ws.addRow([]);
  line(m.title, { font: { bold: true, size: 15 }, h: 'center', height: 24 });
  m.sub.forEach(x => line(x, { font: { italic: true }, h: 'center' }));
  line(m.unit, { font: { italic: true, size: 10 }, h: 'right' });
  const hr = ws.addRow(m.cols.map(c => c.h)); hr.height = 32;
  const thin = { style: 'thin' }, border = { top: thin, left: thin, bottom: thin, right: thin };
  hr.eachCell(c => { c.font = Object.assign({}, F, { bold: true, size: 10 }); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = border; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8ECE9' } }; });
  ws.pageSetup.printTitlesRow = `${hr.number}:${hr.number}`;
  ws.headerFooter = { oddFooter: `&L&8${(m.cty.ten || '').replace(/&/g, '&&')} – ${m.title.replace(/&/g, '&&')}&R&8Trang &P / &N` };
  ws.autoFilter = { from: { row: hr.number, column: 1 }, to: { row: hr.number, column: n } };
  ws.views = [{ state: 'frozen', ySplit: hr.number }];
  const nf = { n0: '#,##0', n2: '#,##0.00', n3: '#,##0.000', n4: '0.0000' };
  m.rows.forEach(r => {
    if (r.label != null) { const row = ws.addRow([r.label]); ws.mergeCells(row.number, 1, row.number, n); const c0 = row.getCell(1); c0.font = Object.assign({}, F, { size: 10, bold: true }); c0.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F2' } }; c0.border = border; return; }
    const row = ws.addRow(r.cells.map(v => { if (v && typeof v === 'object') v = v.v; return v == null ? null : typeof v === 'number' ? E.r6(v) : v; })); // ô có thể là { v, f } để đặt định dạng riêng
    row.eachCell({ includeEmpty: true }, (cell, ci) => {
      const col = m.cols[ci - 1]; if (!col) return;
      cell.border = r.kind === 'total' ? Object.assign({}, border, { top: { style: 'double' } }) : border;
      cell.font = Object.assign({}, F, { size: 10, bold: !!r.kind });
      const al = canhLe(r.cells[ci - 1], col); cell.alignment = { horizontal: al === 'r' ? 'right' : al === 'c' ? 'center' : 'left', vertical: 'middle', wrapText: col.a === 'l' };
      const raw = r.cells[ci - 1], ff = raw && typeof raw === 'object' && raw.f ? raw.f : col.f;
      if (ff && nf[ff]) cell.numFmt = nf[ff];
      if (r.kind === 'group') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F2' } };
      if (r.kind === 'total') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F7F7' } };
    });
  });
  if (m.note) { const r = line('Ghi chú: ' + m.note, { font: { italic: true, size: 9.5 }, wrap: true }); r.height = 30; }
  ws.addRow([]);
  const now = new Date();
  line(`${m.cty.noiLap || ''}, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`, { font: { italic: true }, h: 'right' });
  const seg = Math.floor(n / 3) || 1, starts = [1, 1 + seg, 1 + 2 * seg];
  const put = (vals, font) => { const r = ws.addRow([]); vals.forEach((v, i) => { const s0 = starts[i], e0 = i === 2 ? n : starts[i + 1] - 1; if (e0 > s0) ws.mergeCells(r.number, s0, r.number, e0); const c = r.getCell(s0); c.value = v; c.font = Object.assign({}, F, font); c.alignment = { horizontal: 'center' }; }); return r; };
  put(m.signers.map(x => x[0]), { bold: true }); put(m.signers.map(() => '(Ký, ghi rõ họ tên)'), { italic: true, size: 9.5 });
  ws.addRow([]); ws.addRow([]); ws.addRow([]);
  put(m.signers.map(x => x[1] || ''), { bold: true });
  const buf = await wb.xlsx.writeBuffer();
  const name = `${m.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${todayISO()}.xlsx`;
  if (NATIVE) { const p = await window.native.saveFile({ defaultName: name, data: new Uint8Array(buf), kind: 'xlsx' }); if (p) toastAction('Đã lưu ' + p.split(/[\\/]/).pop(), 'Mở thư mục', () => window.native.reveal(p)); }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf])); a.download = name; a.click(); }
  log('XUAT_BAO_CAO', null, `${m.title} (Excel)`); save();
}
// Xuất nhanh Excel (kg, theo lô) từ các màn Hao hụt / Xuất bán / Đóng lô, dùng đúng mẫu của mục Gửi báo cáo
function xuatBaoCaoLo(kind, o) { Object.assign(BC, { kind, from: '', to: '', kho: '', dot: '', ht: '', loai: '' }, o); return reportExcel(reportModel()); }
// Sổ nhật ký kho – dạng bảng xem trên màn hình (bấm dòng mở phiếu); In / PDF / Excel dùng mẫu báo cáo
const NKK = { from: '', to: '', kho: '', dot: '', ht: '', kieu: '', q: '', lim: 800 };
