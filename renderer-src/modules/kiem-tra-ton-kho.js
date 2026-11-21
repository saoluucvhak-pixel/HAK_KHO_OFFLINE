// Mô-đun: kiem-tra-ton-kho. Build ghép vào app.js tại dấu «MODULE:kiem-tra-ton-kho» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ===== KIỂM TRA TÍNH ĐÚNG CỦA TỒN KHO (độc lập với phiếu tự động) =====
// Nguyên lý: mọi phiếu nội bộ (trung chuyển, trao đổi, phiếu chênh lệch, cân đối tàu, cân bằng MT, chuyển tồn sang lô sau, đánh giá lại MT)
// chỉ chuyển BDMT giữa các kho / giữa ghi sổ và thực tế nên TỔNG phải bằng 0. Vì vậy:
//   Tồn BDMT toàn hệ thống (cộng trừ mọi phiếu) = Σ BDMT nhập từ ngoài − Σ BDMT ra ngoài THEO THỰC TẾ + kết quả kiểm kê.
// Nếu có phiếu tự động thừa / thiếu / sai số, đẳng thức này lệch ngay và chỉ ra được nhóm, phiếu gây lệch.
const nhomBT = p => { const n = nhomHT(p.hinhThuc);
  if (p.nguon === 'DCAM') return 'DCAM'; if (p.chenhCua) return 'CL'; if (p.nguon === 'CDXB' || p.canBang) return 'CDXB'; if (['CDTC', 'CDTD'].includes(p.nguon)) return 'CD_CU';
  if (p.nguon === 'TON_DAU' || p.hinhThuc === 'CHUYEN_LO' || p.hinhThuc === 'TON_DAU') return 'CHUYEN_LO'; if (p.hinhThuc === 'DGL' || p.nguon === 'DGL') return 'DGL';
  if (p.nguon === 'KQL' || p.nguon === 'KQK' || p.hinhThuc === 'KQL') return 'KQL'; if (['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'].includes(n)) return 'CAP';
  return 'NGOAI'; };
// Phần đóng góp của các lô đã lưu trữ đến hết tháng của ngày (không có ngày: tất cả)
function ltThangDen(ngayDen, lo) { const ym = ngayDen ? ngayDen.slice(0, 7) : '9999-99'; const out = []; (XEM_LT ? [] : S.luuTru || []).filter(e => !lo || e.lo === lo).forEach(e => Object.entries(e.thang || {}).forEach(([m, c]) => { if (m <= ym) out.push(c); })); return out; }
function kiemTraBaoToan(ngayDen, lo, opt) { // opt.boSoLo: bỏ đối soát sổ – lô theo kho (phải tính lại toàn bộ độ khô đến ngày đó – chậm), dùng cho bảng theo tháng // lo: chỉ tính các phiếu của lô này (cặp / phiếu chênh lệch vẫn tra trong toàn bộ dữ liệu)
  const R = RP().filter(p => E.isActive(p) && (!ngayDen || p.ngay <= ngayDen)), Rl = lo ? R.filter(p => p.dot === lo) : R, thm = E.thMap(S.tieuHao), RM = new Map(R.map(p => [p.id, p]));
  const bd = p => { const c = E.calc(p, thm); return (c.nBD + c.sBD) - c.xBD; }; // BDMT có dấu theo sổ
  const nhom = nhomBT;
  // Phiếu đã hủy bằng phiếu đảo và chính phiếu đảo triệt tiêu nhau: không xét cặp / chênh lệch, chỉ kiểm tra tổng hai phiếu bằng 0
  const daoCua = new Map(R.filter(p => p.nguon === 'DAO' && p.daoCua).map(p => [p.daoCua, p])), dd = p => p.nguon === 'DAO' || daoCua.has(p.id);
  let so = 0; const g = {}; Rl.forEach(p => { const v = bd(p); so += v; const k = nhom(p); g[k] = (g[k] || 0) + v; });
  // luồng thật: nhập từ ngoài theo ghi sổ (= thực tế), ra ngoài theo thực tế (chứng thư / đối tác xác nhận)
  let vao = 0, ra = 0, raGhi = 0; Rl.forEach(p => { if (nhom(p) !== 'NGOAI') return; if (p.loai === 'XK') { const tt = !dd(p) && p.dkThucTe != null && !p.dkTraTheoXuat ? (p.mt || 0) * p.dkThucTe : E.calc(p, thm).xBD; ra += tt; raGhi += E.calc(p, thm).xBD; } else vao += bd(p); });
  // cộng phần các lô đã chuyển vào tệp lưu trữ (tổng theo tháng lưu lúc lưu trữ)
  ltThangDen(ngayDen, lo).forEach(c => { so += c.so; vao += c.vao; ra += c.ra; raGhi += c.raGhi; Object.entries(c.g).forEach(([k, v]) => (g[k] = (g[k] || 0) + v)); });
  const kq = g.KQL || 0, tinh = vao - ra + kq + (XEM_LT || lo ? (g.CHUYEN_LO || 0) : 0); // xem tệp lưu trữ: phần chuyển sang lô sau coi như ra khỏi tệp
  // phần nội bộ phải bằng 0 – kiểm từng nhóm, từng phiếu
  const loi = [], ix = E.pairIndex(R), nhapOf = new Map(); R.forEach(n => { if (n.loai === 'TT') { const sx = ix.source(n); if (sx) nhapOf.set(sx.id, n); } });
  const clOf = new Map(); R.filter(p => p.chenhCua).forEach(c => clOf.set(c.chenhCua, (clOf.get(c.chenhCua) || 0) + bd(c)));
  Rl.filter(p => p.chenhCua && !RM.has(p.chenhCua)).forEach(c => loi.push({ id: c.id, nhom: 'Phiếu chênh lệch', lech: bd(c), msg: `Phiếu chênh lệch ${c.soCT || ''} không còn phiếu xuất gốc đang hiệu lực.` }));
  Rl.filter(p => p.loai === 'XK' && nhom(p) === 'CAP' && !dd(p)).forEach(x => { const n = nhapOf.get(x.id); const net = bd(x) + (n ? bd(n) : 0) + (clOf.get(x.id) || 0);
    if (!n) loi.push({ id: x.id, nhom: 'Cặp xuất – nhập', lech: net, msg: `Phiếu xuất ${x.soCT || ''} (${x.hinhThuc}) chưa có phiếu nhập đi cặp – ${f2(Math.abs(bd(x)))} BDMT rời kho mà chưa vào kho nào.` });
    else if (Math.abs(net) >= 0.01) loi.push({ id: x.id, nhom: 'Cặp xuất – nhập', lech: net, msg: `Cặp ${x.soCT || ''} → ${n.soCT || ''}: xuất ${f2(-bd(x))} − nhập ${f2(bd(n))} − chênh lệch ${f2(clOf.get(x.id) || 0)} = ${f2(net)} BDMT (phải bằng 0).` }); });
  Rl.filter(p => p.loai === 'TT' && nhom(p) === 'CAP' && !dd(p) && !ix.source(p)).forEach(n => loi.push({ id: n.id, nhom: 'Cặp xuất – nhập', lech: bd(n), msg: `Phiếu nhập ${n.soCT || ''} (${n.hinhThuc}) không có phiếu xuất đi cặp.` }));
  Rl.filter(p => p.loai === 'XK' && nhom(p) === 'NGOAI' && !dd(p) && clOf.has(p.id)).forEach(x => { const tt = x.dkThucTe != null && !x.dkTraTheoXuat ? (x.mt || 0) * x.dkThucTe : null; const net = tt == null ? clOf.get(x.id) : (bd(x) + clOf.get(x.id)) + tt;
    if (Math.abs(net) >= 0.01) loi.push({ id: x.id, nhom: 'Phiếu chênh lệch', lech: net, msg: tt == null ? `Phiếu ${x.soCT || ''} không có độ khô thực tế riêng nhưng có phiếu chênh lệch ${f2(net)} BDMT (thừa).` : `Phiếu ${x.soCT || ''}: ghi sổ ${f2(-bd(x))} − chênh lệch ${f2(clOf.get(x.id))} ≠ thực tế ${f2(tt)} (lệch ${f2(net)}).` }); });
  Rl.filter(p => p.loai === 'XK' && nhom(p) === 'NGOAI' && !dd(p) && !clOf.has(p.id) && p.dkThucTe != null && !p.dkTraTheoXuat).forEach(x => { const net = (x.mt || 0) * x.dkThucTe + bd(x);
    if (Math.abs(net) >= 0.01) loi.push({ id: x.id, nhom: 'Phiếu chênh lệch', lech: net, msg: `Phiếu ${x.soCT || ''} (${x.hinhThuc}, ${dVN(x.ngay)}): ghi sổ ${f2(-bd(x))} khác thực tế ${f2((x.mt || 0) * x.dkThucTe)} nhưng KHÔNG có phiếu chênh lệch${x.canDoiId || x.canDoiTcId ? ' (đang nằm trong phiếu cân đối)' : loDong(x.dot) || daKhoa(x.ngay) ? ' (lô đã đóng / kỳ đã khóa)' : ''}.` }); });
  Rl.filter(p => p.nguon === 'DAO' && p.daoCua && RM.has(p.daoCua)).forEach(d => { const net = bd(d) + bd(RM.get(d.daoCua)); if (Math.abs(net) >= 0.01) loi.push({ id: d.id, nhom: 'Phiếu đảo', lech: net, msg: `Phiếu đảo ${d.soCT || ''} không triệt tiêu hết phiếu gốc ${RM.get(d.daoCua).soCT || ''}: còn ${f2(net)} BDMT.` }); });
  const cdx = Rl.filter(p => nhom(p) === 'CDXB'), cdNet = cdx.reduce((a, p) => a + bd(p), 0); if (Math.abs(cdNet) >= 0.01) loi.push({ id: (cdx[0] || {}).id, nhom: 'Cân đối tàu', lech: cdNet, msg: `Các phiếu cân đối xuất bán theo tàu cộng lại ${f2(cdNet)} BDMT (phải bằng 0: chuyển từ kho xuất bán về kho nhà máy).` });
  if (!XEM_LT && !lo && Math.abs(g.CHUYEN_LO || 0) >= 0.01) loi.push({ id: null, nhom: 'Chuyển tồn sang lô sau', lech: g.CHUYEN_LO, msg: `Phiếu chuyển tồn và tồn đầu lô lệch ${f2(g.CHUYEN_LO)} BDMT.` });
  if (Math.abs(g.DCAM || 0) >= 1e-6) loi.push({ id: null, nhom: 'Điều chỉnh âm kho', lech: g.DCAM, msg: `Các phiếu điều chỉnh âm kho cộng lại ${f2(g.DCAM)} BDMT (phải bằng 0: chỉ chuyển BDMT giữa hai kho).` });
  E.dcamToanVen(Rl).forEach(x => loi.push({ id: x.id, nhom: 'Điều chỉnh âm kho', lech: 0, msg: x.msg }));
  if (Math.abs(g.DGL || 0) >= 0.01) loi.push({ id: null, nhom: 'Đánh giá lại', lech: g.DGL, msg: `Phiếu đánh giá lại MT có BDMT ${f2(g.DGL)} (phải bằng 0).` });
  if (Math.abs(g.CD_CU || 0) >= 0.01) loi.push({ id: null, nhom: 'Cân đối kiểu cũ', lech: g.CD_CU, msg: `Còn phiếu cân đối kiểu cũ ${f2(g.CD_CU)} BDMT – có thể tính trùng với phiếu chênh lệch.` });
  const ds = opt && opt.boSoLo ? [] : E.doiSoatLo(E.resolve(S.phieu.filter(p => !ngayDen || p.ngay <= ngayDen), S.tieuHao, cfg()), S.tieuHao).filter(x => Math.abs(x.lechMT) > 0.01 || Math.abs(x.lechBD) > 0.01);
  return { so, vao, ra, raGhi, kq, tinh, lech: so - tinh, g, loi, soLo: ds };
}
function issues() {
  if (!issuesCache) {
    issuesCache = E.validate(RP(), S.tieuHao, Object.assign(cfg(), { _meta: RS().meta }), todayISO());
    const km = new Map(S.danhMuc.kho.map(k => [k.ma, k])), hm = new Map(S.danhMuc.hinhThuc.map(h => [h.ma, h])), extra = kiemTraChongLan();
    E.dcamToanVen(RP()).forEach(x => extra.push({ level: 'CAO', id: x.id, rule: 'DCAM_LECH', msg: x.msg }));
    try { const bt = kiemTraBaoToan(); bt.loi.forEach(l => { if (l.id) extra.push({ level: 'CAO', id: l.id, rule: 'BAO_TOAN', msg: 'Bảo toàn tồn kho: ' + l.msg }); }); } catch (e) { console.error(e); }
    // Chốt kho lệch sổ: lô đã đóng thì chốt không tự cập nhật theo sổ → báo để mở lại lô chốt lại
    E.chotKhoLech(RS().list, S.tieuHao).forEach(c => { const p0 = RP().find(p => p.chotKho === c.chotKho); if (!p0) return;
      const dong = loDong(c.dot), lech = [c.lechBD ? `${f2(c.lechBD)} BDMT` : '', c.lechMT ? `${f2(c.lechMT)} MT` : ''].filter(Boolean).join(' / ');
      extra.push({ level: 'CAO', id: p0.id, rule: 'CHOT_KHO_LECH', msg: `Chốt kho ${c.kho} ${dVN(c.ngay)} lệch sổ ${lech}` + (dong ? ` – lô ${c.dot} đã đóng nên chốt không tự cập nhật. Mở lại lô ${c.dot} để chốt lại, rồi đóng lô.` : ' – chờ đồng bộ, lưu lại để cập nhật.') }); });
    E.doiSoatLo(RS(), S.tieuHao).forEach(r => { if (Math.abs(r.lechMT) > 0.01 || Math.abs(r.lechBD) > 0.01) { const p0 = RP().find(p => p.kho === r.kho && E.isActive(p)); if (p0) extra.push({ level: 'CAO', id: p0.id, rule: 'SO_LO_LECH', msg: `Kho ${r.kho}: tồn theo sổ lệch tổng phần còn lại của các phiếu nhập (${f2(r.lechMT)} MT, ${f2(r.lechBD)} BDMT) – báo lỗi phần mềm.` }); } });
    for (const p of S.phieu) {
      if (p.deleted || (p.nguon === 'DCAM' && !E.isActive(p))) continue; // nháp điều chỉnh âm kho có thể chưa đủ kho / lô
      if (!km.has(p.kho)) extra.push({ level: 'THAP', id: p.id, rule: 'NGOAI_DANH_MUC', msg: `Kho "${p.kho}" chưa có trong danh mục kho.` });
      const h = hm.get(p.hinhThuc);
      if (!h) extra.push({ level: 'THAP', id: p.id, rule: 'NGOAI_DANH_MUC', msg: `Hình thức "${p.hinhThuc}" chưa có trong danh mục hình thức.` });
      else if ((p.loai === 'XK' && h.huong === 'N') || (p.loai !== 'XK' && h.huong === 'X')) extra.push({ level: 'TRUNG_BINH', id: p.id, rule: 'SAI_CHIEU_HT', msg: `Hình thức ${h.ma} (${h.ten}) chỉ dùng cho ${h.huong === 'N' ? 'phiếu nhập' : 'phiếu xuất'}.` });
    }
    { const c0 = cfg(), dcs = c0.dcCodes || [], thm = E.thMap(S.tieuHao), g = new Map();
      for (const p of RP()) { if (!E.isActive(p) || p.nguon === 'DAO' && !dcs.includes(p.hinhThuc)) continue; const r = g.get(p.dot) || { n: 0, dc: 0 }; const c = E.calc(p, thm);
        if (dcs.includes(p.hinhThuc)) r.dc += Math.abs(c.nBD - c.xBD); else if (p.loai !== 'XK' && !['TON_DAU', 'KQL', 'CDXB', 'CDTC', 'DGL', 'DCAM'].includes(p.hinhThuc)) r.n += c.nBD + c.sBD; g.set(p.dot, r); }
      for (const [dot, r] of g) if (r.n > 0 && r.dc / r.n > c0.dcNguong) extra.push({ level: 'TRUNG_BINH', id: null, rule: 'DC_VUOT', msg: `Lô ${dot}: tổng điều chỉnh DC ${f2(r.dc)} BDMT bằng ${E.fmt(r.dc / r.n * 100, 2)}% tổng nhập lô, vượt ngưỡng ${E.fmt(c0.dcNguong * 100, 2)}%.` }); }
    for (const r of E.canDoiTrungChuyen(RP(), cfg())) if (r.st === 'CHUA_TAO' && !loDong(r.dot)) extra.push({ level: 'THAP', id: null, rule: 'CDTC_CHUA', msg: `Đợt ${r.dot} ${r.khoXuat}→${r.khoNhap}: còn lệch ${f2(r.remain)} BDMT giữa độ khô xuất (bình quân) và độ khô thực tế nhập, chưa lập CĐTC.` });
    const pm = prevMonth(), pmEnd = endOfMonth(pm);
    if (S.phieu.some(p => p.ngay <= pmEnd)) for (const r of dglRows(pm)) if (!r.done && r.bd >= 0.5) extra.push({ level: 'THAP', id: null, rule: 'DGL_CHUA', msg: `Kho ${r.kho} chưa đánh giá lại độ khô tháng ${pm.slice(5)}/${pm.slice(0, 4)} (tồn ${f2(r.bd)} BDMT).` });
    const ord = { CAO: 0, TRUNG_BINH: 1, THAP: 2 };
    issuesCache = issuesCache.concat(extra).sort((a, b) => ord[a.level] - ord[b.level]);
  }
  return issuesCache;
}
function issuesByPhieu() {
  const m = new Map();
  for (const i of issues()) if (i.id) { if (!m.has(i.id)) m.set(i.id, []); m.get(i.id).push(i); }
  return m;
}
const worst = list => (!list || !list.length) ? null : list.some(i => i.level === 'CAO') ? 'CAO' : list.some(i => i.level === 'TRUNG_BINH') ? 'TRUNG_BINH' : 'THAP';
const revKey = i => `${i.id || ''}|${i.rule}`;
const openIssues = () => issues().filter(i => !S.reviewed[revKey(i)]);
const lists = () => {
  const u = f => [...new Set(S.phieu.map(p => p[f]).filter(Boolean))].sort();
  return { dot: u('dot'), kho: [...new Set([...(S.danhMuc ? S.danhMuc.kho.map(k => k.ma) : []), ...u('kho')])].sort(), hinhThuc: [...new Set([...(S.danhMuc ? S.danhMuc.hinhThuc.map(h => h.ma) : []), ...u('hinhThuc')])].sort() };
};
function sel(id, opts, cur, all) {
  return `<select id="${id}">${all ? `<option value="">${all}</option>` : ''}${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
}
