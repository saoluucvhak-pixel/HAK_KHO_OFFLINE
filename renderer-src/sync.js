'use strict';
// Module nghiệp vụ đồng bộ phiếu tự động (chênh lệch, cân đối xuất bán theo tàu, điều chỉnh) và kiểm tra xuất vượt tồn.
// Universal Module: dùng được trong Node.js (require) lẫn trình duyệt (window.HakSync); không phụ thuộc DOM.
// Dùng: const api = HakSync.create(ctx); api.syncDieuChinh() ...
// ctx: { E, S() → state hiện tại, cfg(), RS(), nhomHT(ma), daKhoa(ngay), loDong(dot), bump(p), log(act, id, msg), f2, f4, nowStr(), dVN(iso),
//        xuatMethod(kho), syncChotKho(), syncHHPhieu(), invalidate() → hủy cache tính toán (dataVer++, resolvedCache/issuesCache = null) }
(function (root) {
  const noop = () => 0;
  function create(ctx) {
    const E = ctx.E, S = ctx.S, cfg = ctx.cfg, RS = ctx.RS, nhomHT = ctx.nhomHT, daKhoa = ctx.daKhoa || (() => false), loDong = ctx.loDong || (() => false);
    const bump = ctx.bump, log = ctx.log || noop, f2 = ctx.f2, f4 = ctx.f4, nowStr = ctx.nowStr, dVN = ctx.dVN || (iso => iso || '');
    const xuatMethod = ctx.xuatMethod || (() => 'BQ_TT'), syncChotKho = ctx.syncChotKho || noop, syncHHPhieu = ctx.syncHHPhieu || noop, inval = ctx.invalidate || noop;
  // Tồn MT của kho tại ngày (gồm mọi phiếu đến hết ngày đó, bỏ qua phiếu đang sửa)
  function tonMTNgay(kho, ngay, boId) {
    const ps = S().phieu.filter(p => p.ngay <= ngay && p.id !== boId && !(p.tuDong && (p.refX === boId || p.refN === boId)));
    const r = E.doiSoatLo(E.resolve(ps, S().tieuHao, cfg()), S().tieuHao).find(x => x.kho === kho);
    return r ? r.soMT : 0;
  }
  function kiemXuatVuot(q, old) {
    const md = cfg().xuatVuot || (cfg().chanXuatAm === false ? 'KHONG' : 'CANH_BAO');
    if (md === 'KHONG' || q.loai !== 'XK' || (q.trangThai || 'THUC_TE') !== 'THUC_TE' || q.nguon === 'DAO' || !(q.mt > 0)) return null;
    if (old && E.isActive(old) && old.kho === q.kho && old.ngay === q.ngay && (q.mt || 0) <= (old.mt || 0) + 1e-9) return null; // không tăng lượng xuất
    const ton = tonMTNgay(q.kho, q.ngay, old && old.id);
    if (!(q.mt > ton + 0.0005)) {
      if (E.amSauNgay) {
        const sim = S().phieu.filter(p => !old || p.id !== old.id).concat([Object.assign({}, q, { id: '__xv__', deleted: false })]);
        const a1 = E.amSauNgay(sim, S().tieuHao, q.kho, q.ngay), a0 = E.amSauNgay(S().phieu, S().tieuHao, q.kho, q.ngay);
        if (!a1 || (a0 && a0.ngay <= a1.ngay && a1.mt >= a0.mt - 0.0005)) return null;
        const m2 = `Kho ${q.kho} đủ hàng ngày ${dVN(q.ngay)}, nhưng phiếu xuất lùi ngày này làm tồn âm ${E.fmt(a1.mt, 3)} MT từ ngày ${dVN(a1.ngay)} (các phiếu xuất sau đó thiếu hàng).`;
        return md === 'CHAN' ? { chan: true, msg: m2 + ' Không ghi được (Cài đặt → Xuất vượt tồn: Chặn).' } : { chan: false, msg: m2 + ' Bấm Lưu lần nữa nếu vẫn ghi.' };
      }
      return null;
    }
    const msg = `Kho ${q.kho} đến ngày ${dVN(q.ngay)} chỉ còn ${E.fmt(Math.max(ton, 0), 3)} MT${ton < 0 ? ` (đang âm ${E.fmt(ton, 3)} MT)` : ''}, phiếu xuất ${E.fmt(q.mt, 3)} MT sẽ vượt tồn (vượt ${E.fmt(q.mt - Math.max(ton, 0), 3)} MT).`;
    return md === 'CHAN' ? { chan: true, msg: msg + ' Không ghi được (Cài đặt → Xuất vượt tồn: Chặn).' } : { chan: false, msg: msg + ' Bấm Lưu lần nữa nếu vẫn ghi (phần vượt tạm dùng độ khô lô gần nhất, chờ hàng về bù).' };
  }

  let clBusy = false;
  // Phiếu chênh lệch gắn theo phiếu xuất (bản 3.0): xuất trung chuyển / trao đổi (so với phiếu nhập đi cặp), xuất bán (chứng thư), trả mượn (độ khô thực tế).
  // Chênh = BDMT xuất ghi sổ − BDMT thực tế; ghi tại kho xuất (dương: nhập lại, âm: xuất thêm), MT = BDMT chênh ÷ độ khô xuất ghi sổ.
  function syncChenhLech() {
    if (clBusy || !S().phieu) return 0; clBusy = true; let doi = 0;
    try {
      for (let vong = 0; vong < 3; vong++) {
        let n0 = 0; const R = RS().list, raw = new Map(S().phieu.map(p => [p.id, p])), ix = E.pairIndex(R), chuyen = cfg().chuyenCodes || [];
        const nhapOf = new Map(); R.forEach(n => { if (n.loai === 'TT' && !n.deleted) { const sx = ix.source(n); if (sx && !nhapOf.has(sx.id)) nhapOf.set(sx.id, n); } });
        const capN = x => nhapOf.get(x.id) || null;
        // phiếu cũ: độ khô thực tế nằm ở phiếu xuất, phiếu nhập đi cặp vẫn "lấy theo độ khô xuất" → chuyển sang phiếu nhập (cờ dkTuXuat) để có chênh lệch; đổi / xóa số ở phiếu xuất thì phiếu nhập đi theo
        for (const x of R) {
          if (x.loai !== 'XK' || !E.isActive(x) || x.tuDong || x.chenhCua || !chuyen.includes(x.hinhThuc)) continue;
          const n = capN(x); if (!n || n.canDoiTcId) continue; const pn = raw.get(n.id); if (!pn || daKhoa(pn.ngay) || loDong(pn.dot)) continue;
          const co = x.dkThucTe != null && !x.dkTraTheoXuat && x.dkThucTe > 0 && x.dkThucTe < 1;
          if (pn.dkTuXuat != null && !(pn.doKhoTheo === 'TAY' && Math.abs((pn.doKho || 0) - pn.dkTuXuat) < 1e-9)) { delete pn.dkTuXuat; continue; } // người dùng đã sửa độ khô nhập tay → không ghi đè
          if (co && (pn.doKhoTheo === 'THEO_XUAT' || pn.doKho == null || pn.dkTuXuat != null)) {
            const dk = E.r6(x.dkThucTe); if (pn.dkTuXuat != null && Math.abs(pn.dkTuXuat - dk) < 1e-9) continue;
            pn.doKhoTheo = 'TAY'; pn.doKho = dk; pn.bdmt = (pn.mt || 0) * dk; pn.bdmtTay = false; pn.dkTuXuat = dk; bump(pn); n0++;
            log('TU_DONG', pn.id, `Độ khô nhập lấy từ độ khô thực tế ghi ở phiếu xuất ${x.soCT || ''}: ${f4(dk)}`);
          } else if (!co && pn.dkTuXuat != null) { pn.doKhoTheo = 'THEO_XUAT'; pn.doKho = null; pn.bdmt = null; delete pn.dkTuXuat; bump(pn); n0++; log('TU_DONG', pn.id, `Phiếu xuất ${x.soCT || ''} không còn độ khô thực tế: phiếu nhập lấy lại theo độ khô xuất`); }
        }
        if (n0) { doi += n0; inval(); continue; }
        const daDao = new Set(R.filter(p => p.nguon === 'DAO' && p.daoCua && E.isActive(p)).map(p => p.daoCua)); // phiếu xuất đã hủy bằng phiếu đảo: không còn chênh lệch
        const con = S().phieu.filter(p => p.chenhCua && !p.deleted), conLai = new Set(con.map(p => p.id)), conOf = new Map(con.map(p => [p.chenhCua, p]));
        for (const x of R) {
          if (x.loai !== 'XK' || !E.isActive(x) || x.tuDong || x.chenhCua || x.nguon === 'DAO' || x.canDoiId || x.canDoiTcId) continue;
          const nh = nhomHT(x.hinhThuc); let thuc = null, n = null;
          if (chuyen.includes(x.hinhThuc)) { n = capN(x); if (n && n.doKho != null && !n.canDoiTcId) thuc = E.effBdmt(n); }
          else if (nh === 'MUON' && x.dkThucTe != null && !x.dkTraTheoXuat) thuc = (x.mt || 0) * x.dkThucTe; // xuất bán: ghi sổ theo chứng thư, không có phiếu chênh lệch
          const cur = conOf.get(x.id); if (cur) conLai.delete(cur.id);
          const dao = daDao.has(x.id); if (dao) thuc = null;
          if (thuc == null) { if (cur && !daKhoa(cur.ngay) && !loDong(cur.dot)) { cur.deleted = true; cur.deletedReason = dao ? 'Phiếu xuất đã hủy bằng phiếu đảo – hết chênh lệch' : 'Không còn độ khô thực tế riêng (lấy theo độ khô xuất) – hết chênh lệch'; bump(cur); n0++; } continue; }
          if (daKhoa(x.ngay) || loDong(x.dot) || (cur && (daKhoa(cur.ngay) || loDong(cur.dot)))) continue;
          const bx = E.effBdmt(x); if (bx == null || !(x.mt > 0)) continue;
          const ch = bx - thuc, dk = bx / x.mt;
          if (!(dk > 0 && dk < 1)) continue; // độ khô xuất ghi sổ không hợp lệ (kho đang âm) – không tạo phiếu chênh lệch
          if (Math.abs(ch) < 0.005) { if (cur) { cur.deleted = true; cur.deletedReason = 'Hết chênh lệch'; bump(cur); n0++; } continue; }
          const want = { loai: ch > 0 ? 'TT' : 'XK', kho: x.kho, ngay: x.ngay, ky: x.ky, dot: x.dot, mt: Math.abs(ch) / dk, doKho: dk, bdmt: Math.abs(ch) };
          const ghiChu = `Chênh lệch độ khô phiếu ${x.soCT || ''} (${x.hinhThuc}): BDMT ghi sổ ${f2(bx)} − BDMT thực tế ${f2(thuc)} = ${f2(ch)}`;
          if (cur) { if (cur.loai !== want.loai || cur.kho !== want.kho || cur.ngay !== want.ngay || cur.dot !== want.dot || Math.abs(cur.bdmt - want.bdmt) >= 0.0001 || Math.abs((cur.mt || 0) - want.mt) >= 0.0001 || Math.abs((cur.doKho || 0) - want.doKho) >= 1e-6) { Object.assign(cur, want, { ghiChu }); bump(cur); n0++; } }
          else { const p = Object.assign({ id: 'CL-' + x.id, hinhThuc: 'CL', nguon: 'CL', tuDong: true, chenhCua: x.id, refX: x.id, refN: n ? n.id : undefined, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu, createdAt: nowStr(), createdBy: 'Theo phiếu xuất', version: 1 }, want);
            // dựng lại phiếu chênh lệch đã xóa: giữ số phiên bản và ngày tạo cũ (không lùi version)
            const old = raw.get(p.id); if (old) { Object.assign(old, p, { version: old.version || 1, createdAt: old.createdAt || p.createdAt }); delete old.deletedReason; bump(old); } else S().phieu.push(p); n0++; }
        }
        conLai.forEach(id => { const p = raw.get(id); if (p && !daKhoa(p.ngay) && !loDong(p.dot)) { p.deleted = true; p.deletedReason = 'Phiếu xuất không còn chênh lệch / đã xóa'; bump(p); n0++; } });
        if (!n0) break; doi += n0; inval();
      }
    } finally { clBusy = false; }
    return doi;
  }
  // Cân đối xuất bán theo tàu luôn tính lại theo số liệu hiện tại của các phiếu đã chọn (phiếu nhập "lấy độ khô xuất" thay đổi khi độ khô kho nhà máy thay đổi)
  let cdBusy = false;
  function syncCanDoiXB() {
    if (cdBusy || !S().phieu) return 0; cdBusy = true; let doi = 0;
    try {
      for (let vong = 0; vong < 3; vong++) {
        let n0 = 0;
        // phiếu xuất nằm trong cân đối tàu mà có độ khô thực tế (chứng thư / đối tác): ghi sổ đúng theo độ khô thực tế – cân đối tàu đã gánh phần chênh
        S().phieu.forEach(p => { if (p.deleted || p.loai !== 'XK' || daKhoa(p.ngay) || loDong(p.dot)) return;
          const xb = nhomHT(p.hinhThuc) === 'XUAT_BAN';
          if ((p.canDoiId || xb) && p.dkThucTe != null && !p.dkTraTheoXuat && (p.doKhoTheo !== 'TAY' || Math.abs((p.doKho || 0) - p.dkThucTe) > 1e-9)) { p.doKhoTheo = 'TAY'; p.doKho = p.dkThucTe; p.bdmt = (p.mt || 0) * p.dkThucTe; p.bdmtTay = false; if (xb) p.dkTheoCT = true; bump(p); n0++; }
          else if (xb && p.dkTheoCT && p.dkThucTe == null) { p.doKhoTheo = xuatMethod(p.kho); p.doKho = null; p.bdmt = null; delete p.dkTheoCT; bump(p); n0++; } });
        if (n0) { inval(); }
        const R = new Map(RS().list.map(p => [p.id, p])), thm = E.thMap(S().tieuHao);
        S().phieu.filter(x => !x.deleted && x.nguon === 'CDXB' && x.loai === 'XK' && !x.canBang && x.cdxbKho && (x.cdxbPhieuIds || []).length).forEach(x => {
          const n = S().phieu.find(q => q.id === x.pairId && !q.deleted); if (!n) return;
          const cb = S().phieu.find(q => !q.deleted && q.cdxbMain === x.id);
          if ([x, n, cb].some(q => q && (daKhoa(q.ngay) || loDong(q.dot)))) return;
          const ps = x.cdxbPhieuIds.map(id => R.get(id)).filter(p => p && E.isActive(p)); if (!ps.length) return;
          // phiếu sản xuất: MT / BDMT đúng như sổ kho ghi nhận (khối lượng gỗ trừ tiêu hao × độ khô), không tính 0
          const bd = p => (p.loai === 'SX' ? E.calc(p, thm).sBD : E.effBdmt(p) || 0), mtOf = p => (p.loai === 'SX' ? E.calc(p, thm).sMT : p.mt || 0);
          const sn = ps.filter(p => p.loai !== 'XK'), sx = ps.filter(p => p.loai === 'XK');
          const remain = sn.reduce((a, p) => a + bd(p), 0) - sx.reduce((a, p) => a + bd(p), 0), mtN = sn.reduce((a, p) => a + mtOf(p), 0), mtX = sx.reduce((a, p) => a + mtOf(p), 0);
          // độ khô xuất bán lấy lại theo chứng thư mới khi mọi phiếu xuất bán gốc đều đã có độ khô thực tế (chứng thư); chưa đủ chứng thư thì giữ độ khô lúc lập cân đối
          const xbG = sx.filter(p => p.hinhThuc === 'XB'), sMxb = xbG.reduce((a, p) => a + (p.mt || 0), 0);
          const dkCT = xbG.length && xbG.every(p => p.dkThucTe != null && !p.dkTraTheoXuat) && sMxb > 0 ? E.r6(xbG.reduce((a, p) => a + bd(p), 0) / sMxb) : null;
          const dk = dkCT > 0 && dkCT < 1 ? dkCT : x.doKho > 0 && x.doKho < 1 ? x.doKho : null; if (!dk) return;
          const kho = x.cdxbKho, khac = x.kho === kho ? n.kho : x.kho, pos = remain >= 0, mt = Math.abs(remain) / dk;
          const want = { mt, bdmt: Math.abs(remain), doKho: dk };
          const ghiChu = `Cân đối kho ${kho}: nhập ${f2(sn.reduce((a, p) => a + bd(p), 0))} − xuất ${f2(sx.reduce((a, p) => a + bd(p), 0))} = ${f2(remain)} BDMT (${ps.length} phiếu), độ khô XB ${f4(dk)}`;
          const khoX = pos ? kho : khac, khoN = pos ? khac : kho;
          if (Math.abs(x.bdmt - want.bdmt) >= 0.005 || Math.abs(x.mt - mt) >= 0.005 || Math.abs((x.doKho || 0) - dk) >= 1e-6 || x.kho !== khoX) {
            Object.assign(x, want, { kho: khoX, ghiChu }); Object.assign(n, want, { kho: khoN, ghiChu }); bump(x); bump(n); n0++;
          }
          const mtCon = (mtN - mtX) - (pos ? 1 : -1) * mt;
          if (cb) {
            if (Math.abs(mtCon) < 0.005) { cb.deleted = true; cb.deletedReason = 'Hết chênh MT'; bump(cb); n0++; }
            else if (Math.abs(cb.mt - Math.abs(mtCon)) >= 0.005 || cb.loai !== (mtCon > 0 ? 'XK' : 'TT')) { Object.assign(cb, { loai: mtCon > 0 ? 'XK' : 'TT', mt: Math.abs(mtCon), ghiChu: `Cân bằng MT kho ${kho} sau cân đối: chênh cân – giám định ${f2(mtCon)} MT (BDMT 0)` }); bump(cb); n0++; }
          }
        });
        if (!n0) break; doi += n0; inval();
      }
    } finally { cdBusy = false; }
    return doi;
  }
  // Phiếu điều chỉnh và cân đối phụ thuộc lẫn nhau (trung chuyển → chênh lệch kho xuất → độ khô bình quân → cân đối kho xuất bán → …).
  // Phiếu điều chỉnh / cân đối luôn xử lý SAU mọi phiếu cùng ngày nên chỉ ảnh hưởng các ngày sau (không tự vòng lặp); tính lặp đến khi không còn thay đổi.
  let lastSyncRounds = 0;
  function syncDieuChinh() {
    const chup = () => new Map(S().phieu.filter(p => p.chenhCua || p.nguon === 'CDXB' || p.nguon === 'KQK').map(p => [p.id, { del: !!p.deleted, loai: p.loai, bd: +(p.bdmt || 0).toFixed(2), mt: +(p.mt || 0).toFixed(2), cha: p.chenhCua }]));
    const A = chup(); let r = 0, tong = 0; for (; r < 30; r++) { const n = syncChenhLech() + syncCanDoiXB() + syncChotKho() + syncHHPhieu(); tong += n; if (!n) break; } lastSyncRounds = r;
    if (tong) { const B = chup(), PM = new Map(S().phieu.map(p => [p.id, p])), sct = id => (PM.get(id) || {}).soCT || id, ds = [];
      B.forEach((v, k) => { const a = A.get(k); const cha = v.cha ? ` theo ${sct(v.cha)}` : '';
        if (!a || (a.del && !v.del)) ds.push(`+ ${sct(k)}${cha}: ${v.loai === 'TT' ? 'nhập' : 'xuất'} ${f2(v.bd)} BDMT`);
        else if (!a.del && v.del) ds.push(`− hủy ${sct(k)}${cha} (${f2(a.bd)})`);
        else if (!v.del && (a.bd !== v.bd || a.loai !== v.loai || a.mt !== v.mt)) ds.push(`~ ${sct(k)}${cha}: ${a.loai === 'TT' ? '+' : '−'}${f2(a.bd)} → ${v.loai === 'TT' ? '+' : '−'}${f2(v.bd)} BDMT`); });
      if (ds.length) log('TU_DONG', null, `Phiếu tự động thay đổi (${ds.length}): ` + ds.slice(0, 40).join('; ') + (ds.length > 40 ? '; …' : '')); }
    return tong;
  }

    return { syncChenhLech, syncCanDoiXB, syncDieuChinh, tonMTNgay, kiemXuatVuot, lastSyncRounds: () => lastSyncRounds };
  }
  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HakSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
