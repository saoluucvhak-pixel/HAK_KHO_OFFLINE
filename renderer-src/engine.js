/* Engine quản lý kho dăm keo — thay thế Power Query, pivot, kiểm tra lỗi, đối chiếu phiên bản.
   Hàm thuần, không phụ thuộc giao diện. Dùng được trong trình duyệt và Node. */
(function (root) {
  'use strict';

  // ---------- Tiện ích số / ngày ----------
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const r6 = x => Math.round((x + Number.EPSILON) * 1e6) / 1e6;
  const nz = x => (x == null || isNaN(x) ? 0 : x);

  function toNum(v, isKg = false) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/\s/g, '');
    if (!s) return null;
    if (isKg === true && /^\d{1,3}[,.]\d{3}$/.test(s)) {
      const n = Number(s.replace(/[,.]/g, ''));
      return isFinite(n) ? n : null;
    }
    // Quy tắc rõ ràng, không đoán: có cả "." và "," → dấu đứng sau là thập phân (1.807,29 / 1,807.29);
    // chỉ một dấu "," hoặc một dấu "." → thập phân (0,4773 = 0.4773; 78,861 = 78.861);
    // nhiều dấu cùng loại → phân cách hàng nghìn (1.234.567 / 1,234,567).
    const nd = (s.match(/\./g) || []).length, nc = (s.match(/,/g) || []).length;
    if (nd && nc) { const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ','; s = s.split(dec === '.' ? ',' : '.').join(''); if (dec === ',') s = s.replace(',', '.'); }
    else if (nc > 1) s = s.replace(/,/g, '');
    else if (nd > 1) s = s.replace(/\./g, '');
    else s = s.replace(',', '.');
    const n = Number(s);
    return isFinite(n) ? n : null;
  }

  // Excel serial -> ISO (không lệch múi giờ)
  function serialToISO(n) {
    const ms = Math.round((n - 25569) * 86400000);
    return new Date(ms).toISOString().slice(0, 10);
  }
  function toISO(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v > 20000 && v < 80000 ? serialToISO(v) : null;
    if (v instanceof Date) return isNaN(v) ? null : new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10);
    const s = String(v).trim();
    // Chỉ nhận ngày có thật: "31/02/2026" hay "10/13/2026" (tháng 13) trước đây lọt qua thành "2026-02-31" / "2026-13-10".
    const ok = (y, mo, d) => { const t = new Date(Date.UTC(+y, +mo - 1, +d)); return t.getUTCFullYear() === +y && t.getUTCMonth() === +mo - 1 && t.getUTCDate() === +d; };
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return ok(m[1], m[2], m[3]) ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
    m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?:[\sT]+\d{1,2}:\d{2}(?::\d{2})?)?$/); // cho phép giờ phía sau: "01/10/2026 08:30"
    if (m) return ok(m[3], m[2], m[1]) ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    return null;
  }
  // Tệp Excel lưu theo hệ ngày 1904 (Excel trên Mac): số seri ngày nhỏ hơn 1462 so với hệ 1900 → cộng bù, nếu không mọi ngày lệch 4 năm 1 ngày.
  const is1904 = wb => !!(wb && wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904);
  const ngay1904 = (wb) => { const lech = is1904(wb); return v => (lech && typeof v === 'number' && v > 0 ? v + 1462 : v); };
  // Giống công thức Excel: MONTH(Ngày)&YEAR(Ngày) -> "92026"
  const kyOf = iso => (iso ? String(+iso.slice(5, 7)) + iso.slice(0, 4) : null);
  const daysBetween = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);
  const code = v => (v == null ? '' : String(v).trim().toUpperCase());
  const dotCode = v => (v == null || v === '' ? '' : String(v).trim());

  // ---------- Cấu hình mặc định ----------
  const DEFAULT_CFG = {
    doKhoMin: 0.35, doKhoMax: 0.65,
    bdmtTol: 0.02,
    dkTol: 0.0005,                 // chênh lệch độ khô ngầm (BDMT/MT) so với độ khô ghi
    noiBo: ['TT', 'TĐ'],           // hình thức phải có cặp xuất HAKDN ↔ nhập TS
    pairDayTol: 3,
    diffTol: 0.05,
    splitMax: 3,
    chuyenCodes: ['TT', 'TĐ', 'TTXB'],   // hình thức chuyển kho: xuất kho đi trước, nhập kho đến sau trong ngày
    ttxbCodes: ['TTXB'],               // trung chuyển xuất bán
    khoNhaMay: 'HAKDN',
    khoTrungChuyen: 'TS',
    tonLauNgay: 60,
    dkXuatTayLech: 0.03, // độ khô xuất NHẬP TAY lệch bình quân tồn kho quá mức này (điểm, 0,03 = 3 điểm) thì cảnh báo
    dkChenhLo: 0.02,     // độ khô xuất cao hơn bình quân nhập của lô – kho quá mức này thì cảnh báo
    dcNguong: 0.005,     // tổng DC của lô so với tổng nhập lô
    muonDungSai: 0.5,    // BDMT, tất toán khoản mượn
    haoHutVanChuyen: 0, vcCheDo: 'THU_CONG', vcHinhThuc: ['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH'],   // % BDMT hao mỗi lần bốc xếp (trung chuyển, TTXB, xuất cho mượn); mặc định 0, đặt theo số đo
  };

  // Danh mục hình thức chuẩn
  const HINH_THUC = {
    TT: 'Trung chuyển nội bộ (nhà máy → kho)',
    'TĐ': 'Trung chuyển (hàng mượn về chuyển kho)',
    TTXB: 'Trung chuyển xuất bán (nhà máy → kho trung chuyển để xuất tàu)',
    XB: 'Xuất bán / xuất tàu',
    NTP: 'Nhập thành phẩm từ sản xuất',
    DC: 'Điều chỉnh kho',
    CDXB: 'Cân đối xuất bán (chênh lệch TTXB – XB)',
    DGL: 'Đánh giá lại độ khô tồn kho (chỉ chênh lệch MT)',
    MUON_QS: 'Mượn / trả với Quế Sơn', MUON_QC: 'Mượn / trả với Quế Cường', MUON_DH: 'Mượn / trả với Đại Hiệp',
    HH: 'Hao hụt vận chuyển định kỳ (phiếu xuất lập từ định mức bốc xếp)',
  };

  // ---------- Tính toán từng phiếu ----------
  function thMap(tieuHao) {
    const m = new Map();
    for (const t of tieuHao || []) m.set(`${t.thang || t.ky}|${t.dot}`, t.tyLe);
    return m;
  }
  function effBdmt(p) {
    if (p.bdmtTay || p.doKho == null || p.mt == null) return p.bdmt;
    return p.mt * p.doKho;
  }
  // Trả về đóng góp của phiếu vào nhập/xuất (MT, BDMT)
  function calc(p, thm) {
    const o = { nMT: 0, nBD: 0, sMT: 0, sBD: 0, xMT: 0, xBD: 0, tieuHao: null, thieuTieuHao: false };
    if (p.loai === 'TT') { o.nMT = nz(p.mt); o.nBD = nz(effBdmt(p)); }
    else if (p.loai === 'XK') { o.xMT = nz(p.mt); o.xBD = nz(effBdmt(p)); }
    else if (p.loai === 'SX') {
      const th = thm.get(`${p.ky}|${p.dot}`);
      if (th == null) { o.thieuTieuHao = true; return o; } // Excel: join ra null -> dòng bị rơi khỏi tổng
      o.tieuHao = th;
      o.sMT = nz(p.klGo) * (1 - th);
      o.sBD = o.sMT * nz(p.doKho);
    }
    return o;
  }
  // Chỉ phiếu đã ghi sổ (THUC_TE) vào sổ kho; nháp, chờ duyệt, kế hoạch, đã hủy thì không
  const isActive = p => !p.deleted && (p.trangThai == null || p.trangThai === 'THUC_TE');

  // ---------- FIFO: độ khô xuất kho theo nhập trước xuất trước, từng kho ----------
  // p.doKhoTheo: 'FIFO' (phiếu xuất tự tính) | 'THEO_XUAT' (phiếu nhập lấy độ khô của phiếu xuất đối ứng) | 'TAY' / trống (nhập tay)
  function resolve(phieu, tieuHao, cfg0) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {});
    const thm = thMap(tieuHao);
    const list = phieu.map(p => Object.assign({}, p));
    // NTP: độ khô áp dụng = mẫu ĐN → mẫu ĐH → bình quân gia quyền tháng (tạm)
    const bq = new Map(), goc = new Map(phieu.map(p => [p.id, p]));
    for (const p of list) {
      if (p.loai !== 'SX' || !isActive(p)) continue;
      if (p.nguon === 'DAO') { const o = goc.get(p.daoCua); if (o && o.doKho == null && o.mauDN == null && o.mauDH == null) continue; } // phiếu gốc không tham gia bình quân tháng thì phiếu đảo của nó cũng không
      const mau = p.mauDN != null ? p.mauDN : p.mauDH != null ? p.mauDH : null;
      if (mau != null) { p.doKho = mau; p.dkNguon = p.mauDN != null ? 'ĐN' : 'ĐH'; }
      if (p.doKho != null && (mau != null || p.dkNguon == null)) { const th = thm.get(`${p.ky}|${p.dot}`), mt = nz(p.klGo) * (1 - nz(th)); const b = bq.get(p.ky) || { m: 0, bd: 0 }; b.m += mt; b.bd += mt * p.doKho; bq.set(p.ky, b); }
    }
    for (const p of list) if (p.loai === 'SX' && p.doKho == null && isActive(p)) { const b = bq.get(p.ky); if (b && b.m > 0) { p.doKho = b.bd / b.m; p.dkNguon = 'BQ tháng'; p.dkTam = true; } }
    const { byId, source } = pairIndex(list);
    const meta = new Map(), tb = new Map(); // tb: độ khô trung bình thời điểm của kho ngay trước mỗi phiếu xuất (chỉ ghi nhận, không ảnh hưởng tính toán)
    const order = new Map(list.map((p, i) => [p.id, i]));
    // DGL: phiếu OFFSET (kho nhà máy nhận chênh MT của kho khác) luôn đi trước phiếu MAIN cùng ngày, để MAIN của kho nhà máy quy đổi MT sau khi đã nhận đủ chênh lệch,
    // bất kể kho cảng được đánh giá (hay đánh giá lại) trước hay sau kho nhà máy
    const phase0 = p => (p.hinhThuc === 'DGL' ? (p.dglRole === 'OFFSET' ? 3.95 : 4) : p.nguon === 'KQK' ? 3.9 : p.canBang ? 3.8 : p.nguon === 'CDXB' ? 3.7 : p.chenhCua ? 3.6 : p.loai === 'XK' ? (cfg.chuyenCodes.includes(p.hinhThuc) ? 1 : 3) : (p.doKhoTheo === 'THEO_XUAT' ? 2 : 0));
    // phiếu đảo đi ngay sau phiếu gốc trong cùng ngày để lấy đúng số phiếu gốc vừa tính
    const phase = p => { const o = p.nguon === 'DAO' && p.daoCua ? byId.get(p.daoCua) : null; return o && isActive(o) && o.ngay === p.ngay ? phase0(o) + 0.01 : phase0(p); };
    const act = list.filter(isActive).sort((a, b) => a.ngay.localeCompare(b.ngay) || phase(a) - phase(b) || order.get(a.id) - order.get(b.id));
    // Độ khô xuất: FIFO (nhập trước xuất trước) | BQ_TT (bình quân tức thời của tồn kho lúc xuất) | BQ_KY (bình quân cả tháng: tồn đầu tháng + nhập trong tháng)
    const needKy = act.some(p => p.loai === 'XK' && p.doKhoTheo === 'BQ_KY');
    const snap = new Map(act.map(p => [p.id, { doKho: p.doKho, bdmt: p.bdmt, bdmtTay: p.bdmtTay }]));
    let kho, stat;
    let adjBu = new Map(), buZero = new Set(), force = null, preDkX = null;
    const run = bqKy => {
    kho = new Map(); stat = new Map(); adjBu = new Map(); buZero = new Set();
    const K = k => { let L = kho.get(k); if (!L) kho.set(k, L = { kho: k, q: [], head: 0, debt: 0, debtBD: 0, resid: 0, tamBD: 0, lastDk: null, ym: null, debts: [] }); return L; };
    const norm = L => { if (L.head > 0) { L.q = L.q.slice(L.head); L.head = 0; } L.agg = null; lastSlow = L; };
    let lastSlow = null;
    const aggOf = L => {
      let a = L.agg;
      if (!a || a.ops > 2048) {
        a = L.agg = { mt: 0, bd: 0, km: 0, kb: 0, sm: 0, sb: 0, tm: 0, ops: 0 };
        for (let i = L.head; i < L.q.length; i++) {
          const l = L.q[i], b = l.bd || 0;
          a.mt += l.mt; a.bd += b;
          if (l.bd != null) { a.sm += l.mt; a.sb += l.bd; if (!l.tam) { a.km += l.mt; a.kb += l.bd; } }
          if (l.tam) a.tm += l.mt;
        }
      }
      return a;
    };
    const knownDk = L => { const a = aggOf(L); return a.km > 1e-9 ? a.kb / a.km : L.lastDk; };
    const foldResid = L => { let m = 0; for (let i = L.head; i < L.q.length; i++) if (L.q[i].bd != null) m += L.q[i].mt; if (Math.abs(L.resid) > 1e-12 && m > 1e-9) { for (let i = L.head; i < L.q.length; i++) { const l = L.q[i]; if (l.bd != null) l.bd += L.resid * l.mt / m; } L.resid = 0; } L.agg = null; }; // chỉ rải vào lô đã có độ khô, chia theo MT của chính các lô đó
    const sums = L => { const a = aggOf(L); return { mt: a.mt, bd: a.bd }; };
    const sumsK = L => { const a = aggOf(L); return { mt: a.sm, bd: a.sb }; }; // chỉ các lô đã có độ khô (kể cả tạm tính) – dùng để tính độ khô bình quân
    // danh sách phần xuất vượt (L.debts) phải đi cùng L.debt: mọi chỗ tăng / giảm xuất vượt đều ghi vào đây, nếu không lần định giá lại sau sẽ gán nhầm phiếu
    const payDebts = (L, pay) => { let left = pay; while (left > 1e-9 && L.debts.length) { const d0 = L.debts[0], t = Math.min(left, d0.mt); d0.mt -= t; left -= t; if (d0.mt <= 1e-9) L.debts.shift(); } };
    const tamMT = L => aggOf(L).tm;
    for (const p of act) {
      if (lastSlow) { lastSlow.agg = null; lastSlow = null; }
      const L = K(p.kho), ym = p.ngay.slice(0, 7), sk = p.kho + '|' + ym;
      // Phiếu đảo luôn triệt tiêu đúng phiếu gốc: lấy BDMT / độ khô phiếu gốc vừa tính trong lượt này (phiếu gốc tự tính độ khô có thể đổi số sau ngày lập phiếu đảo)
      if (p.nguon === 'DAO' && p.daoCua) { const o = byId.get(p.daoCua); if (o && isActive(o) && o.ngay <= p.ngay) { if (o.loai === 'SX') p.doKho = o.doKho; else { const b = effBdmt(o); p.bdmt = b != null ? -b : 0; p.bdmtTay = true; if (o.doKho != null) p.doKho = o.doKho; } } }
      if (L.ym !== ym) { L.ym = ym; if (!stat.has(sk)) { const s0 = sums(L); stat.set(sk, { oMT: s0.mt - L.debt - tamMT(L), oBD: s0.bd + L.resid - L.debtBD - L.tamBD, iMT: 0, iBD: 0 }); } }
      if (p.hinhThuc === 'DGL') {
        norm(L);
        // Đánh giá lại: kho được đánh giá → mọi lô giữ BDMT, MT = BDMT ÷ độ khô đánh giá; kho nhà máy nhận chênh lệch → rải MT theo tỷ lệ các lô
        if (p.dglRole === 'MAIN' && p.dglDk > 0 && !(Math.abs(nz(p.mt)) > 1e-9)) {
          // mốc "không chênh lệch" (MT = 0, chênh < 0,005 MT): sổ không đổi MT nên lô cũng giữ nguyên, chỉ đặt lại độ khô gần nhất – quy đổi lô ở đây làm lệch sổ – lô
          L.lastDk = p.dglDk;
        } else if (p.dglRole === 'MAIN' && p.dglDk > 0) {
          foldResid(L);
          { // lô có BDMT ≤ 0 (VD lô chỉ mang MT chênh, sau đó bị trừ BDMT dư âm) không quy đổi được: dồn BDMT của nó vào các lô dương, nếu không MT lô ra âm và sổ lệch lô
            const am = L.q.filter(l => l.bd != null && l.bd <= 0), duong = L.q.filter(l => l.bd != null && l.bd > 0), bAm = am.reduce((x, l) => x + l.bd, 0), bDuong = duong.reduce((x, l) => x + l.bd, 0);
            if (am.length && bDuong + bAm > 1e-9) { duong.forEach(l => { l.bd += bAm * l.bd / bDuong; }); L.q = L.q.filter(l => !am.includes(l)); }
            else if (am.length) { const B = bDuong + bAm; L.q = L.q.filter(l => l.bd == null); if (B < -1e-9) { L.debt += -B / p.dglDk; L.debtBD += -B; L.debts.push({ id: null, mt: -B / p.dglDk, dk: null }); } else L.resid += B; }
          }
          L.q.forEach(l => { if (l.bd != null) l.mt = l.bd / p.dglDk; }); L.lastDk = p.dglDk;
          // phần xuất vượt chờ bù cũng quy về độ khô đánh giá (MT = BDMT ÷ độ khô), nếu không sổ lệch lô
          if (L.debt > 1e-9) { const nd = L.debtBD > 1e-9 ? L.debtBD / p.dglDk : 0, k = nd / L.debt; L.debts.forEach(d => { d.mt *= k; }); L.debts = L.debts.filter(d => d.mt > 1e-9); L.debt = nd; if (!(nd > 0)) L.debtBD = 0; }
        }
        meta.set(p.id, { mode: 'DGL' });
        if (p.dglRole !== 'OFFSET') continue;
      }
      // Kho nhận chênh lệch MT của đánh giá lại (OFFSET) xử lý như phiếu cân bằng MT không BDMT: giảm quá số lô còn thì thành xuất vượt, kho hết lô thì bù xuất vượt / tạo lô
      if (p.canBang || p.hinhThuc === 'DGL') {
        norm(L);
        const tot = L.q.reduce((s, l) => s + l.mt, 0), dM = (p.loai === 'XK' ? -1 : 1) * nz(p.mt), dB = nz(p.cbBD);
        if (tot > 1e-9 && dM < 0 && -dM > tot + 1e-9) { // giảm MT lớn hơn MT các lô còn lại: lấy hết lô, phần thiếu thành xuất vượt chờ bù
          // BDMT chênh (cbBD) đi theo phần giảm MT như nhánh kho không còn lô: BDMT dư trừ dB, phần xuất vượt mang −dB (sổ – lô vẫn khớp)
          L.resid += L.q.reduce((x, l) => x + (l.bd || 0), 0); L.debt += -dM - tot; L.debtBD -= dB; L.resid -= dB; L.debts.push({ id: null, mt: -dM - tot, dk: null }); L.q = [];
        } else if (tot > 1e-9) {
          L.q.forEach(l => { const sh = l.mt / tot; l.mt = Math.max(0, l.mt + dM * sh); if (l.bd != null) l.bd += dB * sh; });
          // lô hết MT nhưng còn BDMT: BDMT chuyển vào phần dư của kho, bỏ lô (lô MT = 0 làm độ khô lô = BDMT ÷ 0 → NaN khi xuất FIFO)
          L.q = L.q.filter(l => { if (l.mt > 1e-9) return true; if (l.bd != null) L.resid += l.bd; return false; });
          L.resid -= dB;
        }
        else if (dM > 0) {
          // kho không còn lô: bù phần xuất vượt trước, phần còn lại thành lô mới mang BDMT chênh
          let m0 = dM, b0 = dB;
          if (L.debt > 1e-9) { const pay = Math.min(L.debt, m0), dBD = L.debtBD * pay / L.debt, inB = b0 * pay / m0; payDebts(L, pay); L.resid += inB - dBD; b0 -= inB; m0 -= pay; L.debt -= pay; L.debtBD -= dBD; L.resid -= inB; }
          if (m0 > 1e-9) { L.q.push({ id: p.id, ngay: p.ngay, hinhThuc: p.hinhThuc, dot: p.dot, mt: m0, bd: b0 }); L.resid -= b0; }
          else L.resid -= 0;
        } else if (dM < 0) { L.debt += -dM; L.debtBD += -dB; L.resid -= dB; L.debts.push({ id: null, mt: -dM, dk: null }); }
        if (p.hinhThuc !== 'DGL') meta.set(p.id, { mode: 'CAN_BANG' });
        continue;
      }
      if (p.loai !== 'XK') {
        let mt = 0, bd = 0;
        if (p.loai === 'TT') {
          if (p.doKhoTheo === 'THEO_XUAT') {
            const s = source(p), m = s && meta.get(s.id);
            const preDk = s && preDkX ? preDkX.get(s.id) : null;
            const fixDk = s && (s.dkThucTe != null ? s.dkThucTe : (s.doKhoTheo === 'TAY' && s.doKho != null ? s.doKho : null));
            const dkRef = (m && (m.dk != null || s.dkThucTe != null)) ? (s.dkThucTe != null ? s.dkThucTe : m.dk) : (preDk != null ? preDk : fixDk);
            if (dkRef != null) {
              // Phiếu nhập lấy ĐỘ KHÔ THAM CHIẾU (thực tế) của phiếu xuất đối ứng nếu có; hỗ trợ cả khi phiếu nhập ghi ngày trước phiếu xuất
              p.doKho = dkRef; p.bdmtTay = false; p.bdmt = p.mt != null ? p.mt * dkRef : null;
              meta.set(p.id, { mode: 'THEO_XUAT', dk: dkRef, from: s.id });
            } else meta.set(p.id, { mode: 'THEO_XUAT', dk: null, missing: true, from: s ? s.id : null });
          }
          mt = nz(p.mt); bd = effBdmt(p);
        } else { const c = calc(p, thm); mt = c.sMT; bd = p.doKho != null ? c.sBD : null; }
        if (p.nguon === 'DAO' && mt < 0) {
          norm(L);
          // phiếu đảo của phiếu nhập: rút đúng lô gốc; lô đã xuất hết thì ghi thành phần xuất vượt
          const bAbs = -nz(bd); let rest = -mt, removed = 0; const lot = L.q.find(l => l.id === p.daoCua);
          if (lot) { const take = Math.min(rest, lot.mt), rb = lot.bd != null ? lot.bd * take / lot.mt : 0; removed += rb; if (lot.bd != null) lot.bd -= rb; lot.mt -= take; rest -= take; if (lot.mt <= 1e-9) L.q.splice(L.q.indexOf(lot), 1); }
          let dAdd = 0; if (rest > 1e-9) { dAdd = bAbs * rest / -mt; L.debt += rest; L.debtBD += dAdd; L.debts.push({ id: null, mt: rest, dk: null }); }
          L.resid += removed + dAdd - bAbs;
          continue;
        }
        if (!(mt > 0)) { if (bd) L.resid += bd; continue; } // phiếu chỉ có BDMT (điều chỉnh không MT): vào phần dư BDMT của kho
        // lô chưa có độ khô: tạm tính theo độ khô bình quân các lô đã biết của kho (đánh dấu "tạm"), không lấy 0
        let tam = false;
        if (bd == null) { const est = knownDk(L); bd = est != null ? mt * est : null; tam = true; if (bd != null) L.tamBD += bd; }
        if (L.debt > 1e-9) {
          // hàng về bù phần đã xuất vượt tồn: chênh độ khô giữa hàng bù và độ khô tạm lúc xuất vượt nằm lại kho (BDMT không còn MT)
          const pay = Math.min(L.debt, mt), dBD = L.debtBD * pay / L.debt, inBD = bd != null ? bd * pay / mt : 0; // hàng bù chưa có độ khô: sổ ghi BDMT = 0 nên phần đã xuất vượt chuyển thành BDMT dư âm
          { let left = pay; const inDk = bd != null && !tam ? bd / mt : null; while (left > 1e-9 && L.debts.length) { const d0 = L.debts[0], t = Math.min(left, d0.mt); if (inDk != null && d0.id != null && (d0.dk != null || d0.zero)) { adjBu.set(d0.id, (adjBu.get(d0.id) || 0) + t * (inDk - (d0.dk != null ? d0.dk : 0))); if (d0.zero) buZero.add(d0.id); } d0.mt -= t; left -= t; if (d0.mt <= 1e-9) L.debts.shift(); } }
          L.resid += inBD - dBD; if (bd != null) bd -= inBD; mt -= pay; L.debt -= pay; L.debtBD -= dBD;
          if (L.debt <= 1e-9) { L.debt = 0; L.debtBD = 0; }
        }
        if (mt > 1e-9) {
          L.q.push({ id: p.id, ngay: p.ngay, hinhThuc: p.hinhThuc, dot: p.dot, mt, bd, tam });
          if (L.agg) { const a = L.agg; a.mt += mt; a.bd += (bd || 0); if (bd != null) { a.sm += mt; a.sb += bd; if (!tam) { a.km += mt; a.kb += bd; } } if (tam) a.tm += mt; a.ops++; }
          if (bd != null && !tam) L.lastDk = bd / mt;
          const st0 = stat.get(sk); if (st0 && bd != null && !tam) { st0.iMT += mt; st0.iBD += bd; } /* lô chờ độ khô không vào bình quân tháng: cộng MT mà không cộng BDMT sẽ kéo độ khô xuống */
        }
        continue;
      }
      // phiếu xuất
      const need = nz(p.mt);
      if (p.nguon === 'DAO' && need < 0) {
        norm(L);
        const b = -nz(effBdmt(p)), back = -need;
        if (!(back > 1e-9)) { L.resid += b; continue; }
        // phần xuất vượt còn treo của chính phiếu gốc được xóa trước (không để kho vừa có lô trả về vừa còn xuất vượt), phần còn lại trả về đầu hàng đợi lô
        const own = L.debts.filter(d => d.id === p.daoCua), dm = Math.min(own.reduce((x, d) => x + d.mt, 0), L.debt, back);
        let dBD = 0; if (dm > 1e-9) { dBD = L.debtBD * dm / L.debt; L.debt -= dm; L.debtBD -= dBD; L.debts = L.debts.filter(d => d.id !== p.daoCua); if (L.debt <= 1e-9) { L.debt = 0; L.resid -= L.debtBD; L.debtBD = 0; } }
        const mLo = back - dm, bLo = b * mLo / back;
        if (mLo > 1e-9) L.q.unshift({ id: p.id, ngay: p.ngay, hinhThuc: p.hinhThuc, dot: p.dot, mt: mLo, bd: bLo });
        L.resid += b - bLo - dBD + (mLo > 1e-9 ? 0 : bLo);
        continue;
      }
      if (!(need > 0)) { const b0 = nz(effBdmt(p)); if (b0) L.resid -= b0; continue; }
      if (force && force.has(p.id)) { p.bdmt = force.get(p.id); p.doKho = p.bdmt / need; p.bdmtTay = false; p.__buLai = true; }
      { const sT = sumsK(L), okT = v => v != null && v > 0.05 && v < 0.95, dA = sT.mt > 1e-9 ? (sT.bd + L.resid) / sT.mt : null, dL = sT.mt > 1e-9 ? sT.bd / sT.mt : null;
        const snap = cfg.snapHinhThuc && cfg.snapHinhThuc.includes(p.hinhThuc);
        tb.set(p.id, { mt: sT.mt, bd: sT.bd, resid: L.resid, dk: okT(dA) ? dA : okT(dL) ? dL : L.lastDk, lots: snap ? L.q.slice(L.head).map(l => ({ id: l.id, ngay: l.ngay, hinhThuc: l.hinhThuc, mt: l.mt, bd: l.bd, tam: !!l.tam })) : null }); }
      let rem = need, bdSum = 0; const lots = [];
      const bqMode = !p.__buLai && (p.doKhoTheo === 'BQ_TT' || p.doKhoTheo === 'BQ_KY');
      if (bqMode) {
        norm(L);
        // bình quân: lấy đều theo tỷ lệ từ mọi lô còn tồn
        // bình quân = (BDMT lô + BDMT dư) ÷ MT; nếu phần dư làm độ khô vô lý (≤ 0 hoặc ≥ 1) thì chỉ lấy bình quân các lô, giữ phần dư riêng
        const sL = sumsK(L), okDk = v => v != null && v > 0.05 && v < 0.95;
        const dAll = sL.mt > 1e-9 ? (sL.bd + L.resid) / sL.mt : null, dLo = sL.mt > 1e-9 ? sL.bd / sL.mt : null;
        if (okDk(dAll)) foldResid(L);
        const s0 = sums(L), dkTT = okDk(dAll) ? dAll : okDk(dLo) ? dLo : L.lastDk;
        const dkKy = p.doKhoTheo === 'BQ_KY' && bqKy ? bqKy.get(sk) : null;
        const dk = dkKy != null ? dkKy : dkTT;
        const take = Math.min(need, s0.mt), f = s0.mt > 1e-9 ? take / s0.mt : 0;
        if (take > 1e-9 && dk != null) {
          const bdOut = take * dk, bdLotOut = s0.bd * f, adj = bdOut - bdLotOut;
          L.q.forEach(l => { if (l.bd != null) l.bd -= l.bd * f; l.mt -= l.mt * f; }); // lô chưa có độ khô (bd = null) giữ nguyên là chưa biết, không biến thành 0
          L.q = L.q.filter(l => l.mt > 1e-9);
          // BQ tháng: phần BDMT lấy ra khác tỷ lệ lô → trừ phần chênh vào các lô còn lại (đã có độ khô) theo MT
          const coDk = L.q.filter(l => l.bd != null), remMT = coDk.reduce((s, l) => s + l.mt, 0);
          if (Math.abs(adj) > 1e-9) { if (remMT > 1e-9) coDk.forEach(l => { l.bd -= adj * l.mt / remMT; }); else L.resid -= adj; } // kho xuất hết: phần chênh nằm lại ở BDMT dư, không được mất
          bdSum = bdOut; lots.push({ id: 'BQ', mt: take, dk });
        } else if (take > 1e-9) {
          // kho còn hàng nhưng chưa lô nào có độ khô: vẫn phải rút MT khỏi lô (nếu không sổ lệch lô); BDMT đã rút giữ lại ở BDMT dư
          L.q.forEach(l => { if (l.bd != null) l.bd -= l.bd * f; l.mt -= l.mt * f; });
          L.q = L.q.filter(l => l.mt > 1e-9); L.resid += s0.bd * f; lots.push({ id: 'BQ', mt: take, dk: null });
        }
        rem = need - take;
        const fb = dk != null ? dk : L.lastDk;
        if (rem > 1e-9) { L.debt += rem; L.debtBD += rem * nz(fb); L.debts.push({ id: p.id, mt: rem, dk: fb, zero: fb == null && !(take > 1e-9) }); }
        const ok = dk != null || (rem > 1e-9 && fb != null);
        if (ok) { p.bdmt = bdSum + (rem > 1e-9 ? rem * fb : 0); p.doKho = p.bdmt / need; p.bdmtTay = false; } else { p.bdmt = null; p.doKho = null; }
        meta.set(p.id, { mode: p.doKhoTheo, dk: ok ? p.doKho : null, lots, thieu: rem > 1e-9 ? rem : 0, fallback: fb, bqTT: dkTT, bqKy: dkKy, tam: L.q.some(l => l.tam), dkLo: knownDk(L) });
        continue;
      }
      let unk = false, tamIds = [];
      while (rem > 1e-9 && L.head < L.q.length) {
        const lot = L.q[L.head];
        if (!(lot.mt > 1e-9)) { if (lot.bd != null) L.resid += lot.bd; L.head++; L.agg = null; continue; } // phòng hờ: lô không còn MT không được chia độ khô
        const take = Math.min(rem, lot.mt), dk = lot.bd != null ? lot.bd / lot.mt : null, ag = L.agg, mt0 = lot.mt, bd0 = lot.bd || 0;
        if (dk == null) unk = true; if (lot.tam) tamIds.push(lot.id);
        lots.push({ id: lot.id, ngay: lot.ngay, hinhThuc: lot.hinhThuc, mt: take, dk, tam: !!lot.tam });
        if (dk != null) { bdSum += take * dk; lot.bd -= take * dk; }
        lot.mt -= take; rem -= take;
        if (ag) {
          const dM = lot.mt - mt0, dB = (lot.bd || 0) - bd0, hasB = lot.bd != null, kn = !lot.tam && hasB;
          ag.mt += dM; ag.bd += dB;
          if (hasB) { ag.sm += dM; ag.sb += dB; if (kn) { ag.km += dM; ag.kb += dB; } }
          if (lot.tam) ag.tm += dM;
          ag.ops++;
          if (lot.mt <= 1e-9) {
            ag.mt -= lot.mt; ag.bd -= (lot.bd || 0);
            if (hasB) { ag.sm -= lot.mt; ag.sb -= (lot.bd || 0); if (kn) { ag.km -= lot.mt; ag.kb -= (lot.bd || 0); } }
            if (lot.tam) ag.tm -= lot.mt;
          }
        }
        if (lot.mt <= 1e-9) L.head++;
      }
      let fallback = null;
      if (rem > 1e-9) fallback = lots.length && lots[lots.length - 1].dk != null ? lots[lots.length - 1].dk : L.lastDk;
      if (p.doKhoTheo === 'FIFO' && !p.__buLai) {
        const ok = !unk && (rem <= 1e-9 || fallback != null);
        if (ok) { p.bdmt = bdSum + (rem > 1e-9 ? rem * fallback : 0); p.doKho = p.bdmt / need; p.bdmtTay = false; }
        else { p.bdmt = null; p.doKho = null; }
        // kho chưa từng có độ khô (không lô nào, chưa có độ khô gần nhất): phần xuất vượt ghi 0, đánh dấu để hàng về bù định giá lại từ 0
        if (rem > 1e-9) { L.debt += rem; L.debtBD += ok ? rem * nz(fallback) : 0; L.debts.push({ id: p.id, mt: rem, dk: ok ? fallback : null, zero: !ok && !unk && fallback == null && !lots.length }); } // không xác định được độ khô: sổ ghi BDMT xuất = 0 nên phần vượt cũng không mang BDMT
        meta.set(p.id, { mode: 'FIFO', dk: ok ? p.doKho : null, lots, thieu: rem > 1e-9 ? rem : 0, fallback, tam: tamIds, dkLo: knownDk(L) });
        if (!ok) L.resid += bdSum; // không xác định được độ khô: phần BDMT đã rút khỏi lô giữ lại trong kho
      } else {
        // độ khô nhập tay (VD xuất bán theo chứng thư): lô FIFO rút theo độ khô lô, phần chênh với số ghi sổ nằm lại kho (BDMT không còn MT)
        const B = nz(effBdmt(p)), dAdd = rem > 1e-9 ? B * rem / need : 0;
        if (rem > 1e-9) { L.debt += rem; L.debtBD += dAdd; L.debts.push({ id: p.id, mt: rem, dk: null }); }
        L.resid += bdSum + dAdd - B;
        meta.set(p.id, { mode: p.__buLai ? p.doKhoTheo : 'TAY', buLai: !!p.__buLai, dk: p.doKho, lots, thieu: rem > 1e-9 ? rem : 0, fallback, tam: tamIds, chenhLo: B - dAdd - bdSum, dResid: bdSum + dAdd - B, dkLo: knownDk(L) });
      }
    }
    kho.forEach(L => { if (L.head > 0) { L.q = L.q.slice(L.head); L.head = 0; } });
    };
    run(null);
    let bqM = null;
    if (needKy) {
      // lượt 2: độ khô bình quân tháng = (BDMT tồn đầu tháng + BDMT nhập trong tháng) ÷ (MT tồn đầu + MT nhập)
      bqM = new Map(); stat.forEach((s, k) => { const m = s.oMT + s.iMT; if (m > 1e-9) bqM.set(k, (s.oBD + s.iBD) / m); });
      act.forEach(p => { const s = snap.get(p.id); if (s && p.loai === 'XK' && ['FIFO', 'BQ_TT', 'BQ_KY'].includes(p.doKhoTheo)) Object.assign(p, s); });
      meta.clear(); run(bqM);
    }
    // lượt đồng bộ phiếu nhập THEO_XUAT có ngày trước phiếu xuất đối ứng (nhập phiếu nhập xuất trước sau: n.ngay < x.ngay)
    {
      const pre = new Map();
      for (const p of act) {
        if (p.loai === 'TT' && p.doKhoTheo === 'THEO_XUAT') {
          const mp = meta.get(p.id);
          if (mp && mp.missing && mp.from) {
            const mx = meta.get(mp.from);
            if (mx && mx.dk != null) pre.set(mp.from, mx.dk);
          }
        }
      }
      if (pre.size) {
        preDkX = pre;
        act.forEach(p => { const s = snap.get(p.id); if (s && ((p.loai === 'XK' && ['FIFO', 'BQ_TT', 'BQ_KY'].includes(p.doKhoTheo)) || (p.loai === 'TT' && p.doKhoTheo === 'THEO_XUAT'))) Object.assign(p, s); });
        meta.clear(); run(bqM); preDkX = null;
      }
    }
    // lượt định giá lại: phần xuất vượt tồn (tạm tính theo lô gần nhất) lấy độ khô của hàng về bù – không để chênh dồn vào bình quân các lần xuất sau
    if (adjBu.size) {
      // phiếu đã bị hủy bằng phiếu đảo thì không định giá lại: phiếu đảo ghi cố định BDMT lúc hủy, định giá lại sẽ làm cặp phiếu – phiếu đảo không còn triệt tiêu nhau
      const daDao = new Set(act.filter(p => p.nguon === 'DAO' && p.daoCua).map(p => p.daoCua));
      // phiếu xuất vượt khi kho chưa từng có độ khô (BDMT = null) cũng được định giá: bù từ 0 lên độ khô hàng về
      const f = new Map(); act.forEach(p => { if (adjBu.has(p.id) && !daDao.has(p.id) && p.loai === 'XK' && (p.bdmt != null || buZero.has(p.id)) && ['FIFO', 'BQ_TT', 'BQ_KY'].includes(p.doKhoTheo)) f.set(p.id, nz(p.bdmt) + adjBu.get(p.id)); });
      if (f.size) {
        // phiếu nhập cặp trung chuyển lấy độ khô xuất (THEO_XUAT) chạy lại cùng phiếu xuất vừa định giá; phiếu nhập ghi ngày trước phiếu xuất lấy độ khô định giá mới qua preDkX
        const pre = new Map();
        act.forEach(p => { if (p.loai !== 'TT' || p.doKhoTheo !== 'THEO_XUAT') return; const s = source(p); if (!s) return; const m = meta.get(s.id); const dk = f.has(s.id) && nz(s.mt) > 0 ? f.get(s.id) / s.mt : (m && m.dk != null ? m.dk : null); if (dk != null) pre.set(s.id, dk); });
        act.forEach(p => { const s = snap.get(p.id); if (s && ((p.loai === 'XK' && ['FIFO', 'BQ_TT', 'BQ_KY'].includes(p.doKhoTheo)) || (p.loai === 'TT' && p.doKhoTheo === 'THEO_XUAT'))) Object.assign(p, s); });
        force = f; preDkX = pre.size ? pre : null; meta.clear(); run(bqM); force = null; preDkX = null; act.forEach(p => { delete p.__buLai; });
      }
    }
    return { list, meta, kho, tb };
  }

  // ---------- Đối soát sổ – lô: tồn theo sổ phải bằng tồn theo các lô FIFO ----------
  // MT sổ = Σ MT lô − MT xuất vượt chờ bù;  BDMT sổ = Σ BDMT lô + BDMT dư (không còn MT) − BDMT xuất vượt − BDMT tạm của lô chờ độ khô
  function doiSoatLo(R, tieuHao) {
    const thm = thMap(tieuHao), so = new Map();
    for (const p of R.list) { if (!isActive(p) || p.hinhThuc === 'DGL') continue; const c = calc(p, thm), s = so.get(p.kho) || { mt: 0, bd: 0 }; s.mt += c.nMT + c.sMT - c.xMT; s.bd += c.nBD + c.sBD - c.xBD; so.set(p.kho, s); }
    for (const p of R.list) { if (!isActive(p) || p.hinhThuc !== 'DGL') continue; const s = so.get(p.kho) || { mt: 0, bd: 0 }; s.mt += (p.loai === 'XK' ? -1 : 1) * nz(p.mt); so.set(p.kho, s); }
    const out = [];
    new Set([...so.keys(), ...R.kho.keys()]).forEach(k => {
      const L = R.kho.get(k) || { q: [], debt: 0, debtBD: 0, resid: 0, tamBD: 0 }, s = so.get(k) || { mt: 0, bd: 0 };
      const loMT = L.q.reduce((a, l) => a + l.mt, 0), loBD = L.q.reduce((a, l) => a + (l.bd || 0), 0);
      const mtLo = loMT - L.debt, bdLo = loBD + L.resid - L.debtBD - L.tamBD;
      out.push({ kho: k, soMT: s.mt, soBD: s.bd, loMT, loBD, debt: L.debt, debtBD: L.debtBD, resid: L.resid, tamBD: L.tamBD, nTam: L.q.filter(l => l.tam).length, lots: L.q.filter(l => l.mt > 0.0005),
        lechMT: s.mt - mtLo, lechBD: s.bd - bdLo });
    });
    return out.sort((a, b) => a.kho.localeCompare(b.kho));
  }

  // ---------- Cân đối xuất bán theo kho xuất bán (lũy kế đến ngày) ----------
  // Còn lệch = BDMT TTXB nhập kho − BDMT XB xuất kho − BDMT đã cân đối (CDXB xuất khỏi kho, trừ CDXB nhập vào kho)
  function canDoiXuatBan(list, cfg0, den) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {});
    const khos = (cfg.khoXuatBan && cfg.khoXuatBan.length) ? cfg.khoXuatBan : [cfg.khoTrungChuyen];
    const rows = khos.map(k => ({ kho: k, ttMT: 0, ttBD: 0, xbMT: 0, xbBD: 0, xkMT: 0, xkBD: 0, cdBD: 0, cdIds: [], nTT: 0, nXB: 0, xbLast: null, cdLast: null, dotLast: '', xbList: [], nhapHT: {} }));
    const allIn = !cfg.cdxbChiTTXB;
    const by = new Map(rows.map(r => [r.kho, r]));
    for (const p of list) {
      if (!isActive(p) || (den && p.ngay > den)) continue;
      if (p.canDoiId && p.hinhThuc !== 'CDXB') continue; // đã đưa vào một phiếu cân đối
      if (p.nguon === 'DCAM') continue; // điều chỉnh BDMT nội bộ giữa hai kho: không phải nhập / xuất thực tế
      const r = by.get(p.kho); if (!r) continue;
      if (p.hinhThuc === 'DGL') continue;
      if (p.loai === 'TT' && p.hinhThuc !== 'CDXB' && (allIn || cfg.ttxbCodes.includes(p.hinhThuc))) { r.ttMT += nz(p.mt); r.ttBD += nz(effBdmt(p)); r.nTT++; r.nhapHT[p.hinhThuc] = (r.nhapHT[p.hinhThuc] || 0) + nz(effBdmt(p)); }
      else if (p.loai === 'XK' && p.hinhThuc !== 'XB' && p.hinhThuc !== 'CDXB' && allIn) { r.xkMT += nz(p.mt); r.xkBD += nz(effBdmt(p)); }
      else if (p.loai === 'XK' && p.hinhThuc === 'XB') { r.xbMT += nz(p.mt); r.xbBD += nz(effBdmt(p)); r.nXB++; r.xbList.push(p); if (!r.xbLast || p.ngay >= r.xbLast) { r.xbLast = p.ngay; r.dotLast = p.dot; } }
      else if (p.hinhThuc === 'CDXB' && p.nguon === 'CDXB' && !p.cdxbPhieuIds) { r.cdBD += (p.loai === 'XK' ? 1 : -1) * nz(effBdmt(p)); r.cdIds.push(p.id); if (!r.cdLast || p.ngay > r.cdLast) r.cdLast = p.ngay; }
    }
    return rows.filter(r => r.nTT || r.nXB || r.cdIds.length).map(r => {
      // độ khô xuất bán: các phiếu XB sau lần cân đối gần nhất (chưa có thì toàn bộ)
      const win = r.cdLast ? r.xbList.filter(p => p.ngay > r.cdLast) : r.xbList;
      const src = win.length ? win : r.xbList;
      const m = src.reduce((s, p) => s + nz(p.mt), 0), b = src.reduce((s, p) => s + nz(effBdmt(p)), 0);
      const dkXB = m > 0 ? b / m : null;
      const remain = r.ttBD - r.xbBD - r.xkBD - r.cdBD;
      const mtQD = dkXB ? remain / dkXB : null;
      const st = !r.nXB ? 'CHUA_XB' : Math.abs(remain) < 0.005 ? (r.cdIds.length ? 'DA_TAO' : 'KHOP') : 'CHUA_TAO';
      delete r.xbList;
      return Object.assign(r, { diff: r.ttBD - r.xbBD, remain, dkXB, mtQD, st, nWin: win.length });
    });
  }

  // ---------- Tổng hợp (thay TH_NXT, BCKK, NXT_HTNX) ----------
  function thNxt(phieu, tieuHao) {
    const thm = thMap(tieuHao), g = new Map();
    for (const p of phieu) {
      if (!isActive(p)) continue;
      const c = calc(p, thm);
      const k = `${p.dot}|${p.kho}|${p.hinhThuc}`;
      let r = g.get(k);
      if (!r) g.set(k, r = { dot: p.dot, kho: p.kho, hinhThuc: p.hinhThuc, nMT: 0, nBD: 0, sMT: 0, sBD: 0, xMT: 0, xBD: 0 });
      r.nMT += c.nMT; r.nBD += c.nBD; r.sMT += c.sMT; r.sBD += c.sBD; r.xMT += c.xMT; r.xBD += c.xBD;
    }
    return [...g.values()].map(r => Object.assign(r, {
      tnMT: r.nMT + r.sMT, tnBD: r.nBD + r.sBD,
      clMT: r.nMT + r.sMT - r.xMT, clBD: r.nBD + r.sBD - r.xBD,
    })).sort((a, b) => a.dot.localeCompare(b.dot) || a.kho.localeCompare(b.kho) || a.hinhThuc.localeCompare(b.hinhThuc));
  }
  const SUMF = ['nMT', 'nBD', 'sMT', 'sBD', 'xMT', 'xBD', 'tnMT', 'tnBD', 'clMT', 'clBD'];
  function sumRows(rows) {
    const t = {}; SUMF.forEach(f => (t[f] = 0));
    rows.forEach(r => SUMF.forEach(f => (t[f] += r[f] || 0)));
    return t;
  }
  // Nhóm 2 cấp: cấp1 -> cấp2, có tổng từng nhóm và tổng chung
  function pivot(rows, k1, k2) {
    const g = new Map();
    for (const r of rows) {
      if (!g.has(r[k1])) g.set(r[k1], new Map());
      const m = g.get(r[k1]);
      if (!m.has(r[k2])) m.set(r[k2], []);
      m.get(r[k2]).push(r);
    }
    const out = [];
    for (const [a, m] of [...g.entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0])))) {
      const kids = [...m.entries()].map(([b, rs]) => Object.assign({ key: b }, sumRows(rs)));
      out.push({ key: a, total: sumRows(kids), kids });
    }
    return { groups: out, grand: sumRows(rows) };
  }
  const bckk = (phieu, th) => pivot(thNxt(phieu, th), 'dot', 'kho');
  const nxtHT = (phieu, th) => pivot(thNxt(phieu, th), 'hinhThuc', 'dot');

  // Tồn lũy kế BDMT theo kho (nhập trước, xuất sau trong cùng ngày)
  function runningBalance(phieu, tieuHao) {
    const thm = thMap(tieuHao);
    const mv = phieu.filter(isActive).map(p => {
      const c = calc(p, thm);
      return { p, ngay: p.ngay, kho: p.kho, dMT: c.nMT + c.sMT - c.xMT, dBD: c.nBD + c.sBD - c.xBD, x: c.xMT > 0 ? 1 : 0 };
    }).sort((a, b) => a.kho.localeCompare(b.kho) || a.ngay.localeCompare(b.ngay) || a.x - b.x);
    const out = new Map();
    for (const m of mv) {
      let s = out.get(m.kho);
      if (!s) out.set(m.kho, s = { kho: m.kho, mt: 0, bd: 0, series: [], minBD: 0, firstNeg: null, firstNegMT: null });
      s.mt += m.dMT; s.bd += m.dBD;
      const last = s.series[s.series.length - 1];
      if (last && last.ngay === m.ngay) { last.mt = s.mt; last.bd = s.bd; } else s.series.push({ ngay: m.ngay, mt: s.mt, bd: s.bd });
    }
    for (const s of out.values()) {
      for (const d of s.series) {           // số dư cuối ngày
        if (d.bd < s.minBD) s.minBD = d.bd;
        if (d.bd < -0.5) { if (!s.firstNeg) s.firstNeg = d.ngay; } else s.firstNeg = null;
        if (d.mt < -0.5) { if (!s.firstNegMT) s.firstNegMT = d.ngay; } else s.firstNegMT = null;
      }
    }
    return [...out.values()];
  }

  // Ngày đầu tiên sau `ngay` mà tồn MT cuối ngày của kho bị âm (dùng khi lập phiếu xuất lùi ngày: đủ hàng tại ngày phiếu nhưng làm các ngày sau thiếu hàng)
  function amSauNgay(phieu, tieuHao, kho, ngay) {
    const s = runningBalance(phieu.filter(p => p.kho === kho), tieuHao)[0]; if (!s) return null;
    const d = s.series.find(x => x.ngay > ngay && x.mt < -0.005);
    return d ? { ngay: d.ngay, mt: d.mt } : null;
  }

  // Chỉ mục ghép cặp xuất → nhập: theo pairId hoặc cùng bộ phiếu cân (dùng chung cho FIFO, CĐTC, chọn cặp)
  function pairIndex(list) {
    const byId = new Map(list.map(p => [p.id, p]));
    const canKey = p => (p.nguon === 'CAN' && p.canIds && p.canIds.length ? p.canIds.slice().sort().join(',') : null);
    const xByCan = new Map(); list.forEach(p => { const k = canKey(p); if (k && p.loai === 'XK' && !p.deleted) xByCan.set(k, p); });
    const rev = new Map(); list.forEach(p => { if (p.loai === 'XK' && p.pairId && !p.deleted) rev.set(p.pairId, p); }); // ghép một chiều (chỉ phiếu xuất trỏ tới phiếu nhập)
    return { byId, canKey, xByCan, source: p => (p.pairId && byId.get(p.pairId)) || rev.get(p.id) || (canKey(p) && xByCan.get(canKey(p))) || null };
  }


  // ---------- Đối chiếu liên kho: từng cặp xuất kho đi ↔ nhập kho đến, kiểm tra phiếu chênh lệch (CL) ----------
  // Trả về mỗi phiếu xuất thuộc hình thức chuyển kho một dòng: BDMT ghi sổ (xuất), BDMT thực tế (nhập), chênh lệch dự kiến, CL hiện có, trạng thái.
  // Dòng nhập chuyển kho không có phiếu xuất đối ứng cũng được liệt kê (THIEU_XUAT).
  function doiChieuCap(list, cfg0, opt) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {}), codes = cfg.chuyenCodes || [], ngUong = (opt && opt.nguong != null) ? opt.nguong : 0.005, ids = opt && opt.ids ? new Set(opt.ids) : null;
    // phiếu đã hủy bằng phiếu đảo và chính phiếu đảo triệt tiêu nhau: không còn là cặp cần đối chiếu
    const daDao = new Set(list.filter(p => !p.deleted && p.nguon === 'DAO' && p.daoCua).map(p => p.daoCua));
    const ix = pairIndex(list), act = list.filter(p => !p.deleted && p.nguon !== 'DAO' && !daDao.has(p.id)), rows = [], daNhap = new Set();
    // phiếu nhập đầu tiên của từng phiếu xuất: tra một lần, không quét lại cả danh sách cho mỗi phiếu xuất
    const nhapCua = new Map(); act.forEach(q => { if (q.loai !== 'TT' || q.chenhCua) return; const s = ix.source(q); if (s && !nhapCua.has(s)) nhapCua.set(s, q); });
    const clOf = new Map(); act.forEach(p => { if (p.chenhCua) clOf.set(p.chenhCua, p); });
    act.forEach(x => {
      if (x.loai !== 'XK' || x.tuDong || x.chenhCua || !codes.includes(x.hinhThuc)) return;
      if (ids && !ids.has(x.id)) return;
      const n = nhapCua.get(x) || null; if (n) daNhap.add(n.id);
      const bx = effBdmt(x), cl = clOf.get(x.id) || null, dkX = x.mt > 0 && bx != null ? r6(bx / x.mt) : (x.doKho != null ? x.doKho : null);
      const r = { x, n, cl, bdX: bx, bdN: null, dkX, dkN: null, lechDk: null, lechMT: null, lechNgay: null, coLechMT: false, nhapTruocXuat: false, chenh: null, clBdmt: cl ? (cl.loai === 'TT' ? 1 : -1) * (cl.bdmt || 0) : 0, status: 'KHOP', ghiChu: [] };
      if (!n) { r.status = 'THIEU_NHAP'; r.ghiChu.push('Phiếu xuất chưa có phiếu nhập đối ứng ở kho nhận.'); rows.push(r); return; }
      r.bdN = n.doKho != null ? effBdmt(n) : null;
      r.dkN = n.mt > 0 && r.bdN != null ? r6(r.bdN / n.mt) : (n.doKho != null ? n.doKho : null);
      if (r.dkX != null && r.dkN != null) r.lechDk = r6(r.dkX - r.dkN);
      r.lechMT = r6(nz(x.mt) - nz(n.mt));
      r.lechNgay = (x.ngay && n.ngay) ? Math.round((Date.parse(n.ngay) - Date.parse(x.ngay)) / 864e5) : 0;
      r.nhapTruocXuat = r.lechNgay < 0;
      if (r.nhapTruocXuat) r.ghiChu.push(`Nhập trước xuất sau (${Math.abs(r.lechNgay)} ngày: nhập ${n.ngay} < xuất ${x.ngay}).`);
      if ((x.dot || '') !== (n.dot || '')) { r.status = 'KHAC_DOT'; r.ghiChu.push(`Hai chân khác đợt (${x.dot || '—'} ≠ ${n.dot || '—'}).`); }
      if (Math.abs((x.mt || 0) - (n.mt || 0)) > ngUong + 0.0005 && x.nguon !== 'CDXB') { r.coLechMT = true; r.ghiChu.push(`MT xuất ${fmt(x.mt)} ≠ MT nhập ${fmt(n.mt)} (lệch ${fmt((x.mt || 0) - (n.mt || 0))}).`); }
      if (bx != null && x.mt > 0 && (bx > x.mt + 1e-9)) r.ghiChu.push('BDMT xuất lớn hơn MT.');
      if (r.bdN != null && n.mt > 0 && r.bdN > n.mt + 1e-9) r.ghiChu.push('BDMT nhập lớn hơn MT.');
      if (r.bdN == null || bx == null) { if (r.status === 'KHOP') r.status = 'CHUA_CO_DK'; r.ghiChu.push('Chưa có độ khô thực tế ở phiếu nhập – chưa tính được chênh lệch.'); rows.push(r); return; }
      r.chenh = bx - r.bdN; // dương: xuất ghi sổ nhiều hơn thực nhận → CL nhập lại kho xuất
      const can = Math.abs(r.chenh) >= ngUong;
      if (r.status === 'KHAC_DOT') { rows.push(r); return; }
      if (!can) { r.status = cl ? 'CL_THUA' : 'KHOP'; if (cl) r.ghiChu.push('Không còn chênh lệch nhưng vẫn còn phiếu CL.'); }
      else if (!cl) { r.status = 'THIEU_CL'; r.ghiChu.push(`Chênh ${fmt(r.chenh)} BDMT nhưng chưa có phiếu chênh lệch.`); }
      else if (Math.abs(r.clBdmt - r.chenh) > 0.01) { r.status = 'CL_LECH'; r.ghiChu.push(`Phiếu CL ${fmt(r.clBdmt)} ≠ chênh lệch cần có ${fmt(r.chenh)}.`); }
      else r.status = 'DA_CL';
      rows.push(r);
    });
    if (!ids) act.forEach(n => {
      if (n.loai === 'TT' && !n.chenhCua && !n.tuDong && codes.includes(n.hinhThuc) && !daNhap.has(n.id) && !ix.source(n)) {
        const bdN = n.doKho != null ? effBdmt(n) : null, dkN = n.mt > 0 && bdN != null ? r6(bdN / n.mt) : (n.doKho != null ? n.doKho : null);
        rows.push({ x: null, n, cl: null, bdX: null, bdN, dkX: null, dkN, lechDk: null, lechMT: null, lechNgay: null, coLechMT: false, nhapTruocXuat: false, chenh: null, clBdmt: 0, status: 'THIEU_XUAT', ghiChu: ['Phiếu nhập chuyển kho chưa có phiếu xuất đối ứng.'] });
      }
    });
    return rows;
  }

  // ---------- Gợi ý ghép cặp tự động cho các phiếu nhập – xuất trung chuyển nhập rời trước / sau ----------
  // Tìm các phiếu xuất mồ côi (THIEU_NHAP) và phiếu nhập mồ côi (THIEU_XUAT) cùng hình thức (hoặc cùng nhóm chuyển kho), khác kho, trong phạm vi maxDays (mặc định 31 ngày, kể cả nhập trước xuất sau).
  function goiYGhepCap(list, cfg0, opt) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {}), maxDays = (opt && opt.maxDays != null) ? opt.maxDays : 31, cungHT = !(opt && opt.khacHinhThuc);
    const rows = doiChieuCap(list, cfg), xs = rows.filter(r => r.status === 'THIEU_NHAP' && r.x && isActive(r.x)).map(r => r.x), ns = rows.filter(r => r.status === 'THIEU_XUAT' && r.n && isActive(r.n)).map(r => r.n);
    const cands = [];
    for (const x of xs) {
      for (const n of ns) {
        if (x.kho === n.kho) continue;
        if (cungHT && x.hinhThuc !== n.hinhThuc) continue;
        const lechNgay = Math.round((Date.parse(n.ngay) - Date.parse(x.ngay)) / 864e5), dd = Math.abs(lechNgay);
        if (dd > maxDays) continue;
        const lechMT = r6(nz(x.mt) - nz(n.mt)), dm = Math.abs(lechMT), khacDot = (x.dot || '') !== (n.dot || '');
        const bx = effBdmt(x), dkX = x.mt > 0 && bx != null ? bx / x.mt : x.doKho;
        const bn = n.doKho != null ? effBdmt(n) : (dkX != null ? nz(n.mt) * dkX : null);
        const chenh = (bx != null && bn != null) ? r6(bx - bn) : null;
        cands.push({ x, n, lechNgay, dd, lechMT, dm, khacDot, bdX: bx, bdN: bn, chenh });
      }
    }
    cands.sort((a, b) => (a.khacDot - b.khacDot) || (a.dd - b.dd) || (a.dm - b.dm) || a.x.ngay.localeCompare(b.x.ngay));
    const usedX = new Set(), usedN = new Set(), out = [];
    for (const c of cands) {
      if (usedX.has(c.x.id) || usedN.has(c.n.id)) continue;
      usedX.add(c.x.id); usedN.add(c.n.id); out.push(c);
    }
    return out;
  }

  // ---------- Xử lý khoảng chênh lệch cặp phiếu nhập – xuất trung chuyển (nhập trước – xuất sau) ----------
  // action: 'GHEP_CAP' | 'TAO_DOI_UNG' | 'THEO_XUAT' | 'THEO_NHAP' | 'DONG_BO_NGAY_DOT' | 'GHI_CL'
  function xuLyChenhLechCap(phieu, action, params) {
    params = params || {};
    const byId = new Map(phieu.map(p => [p.id, p]));
    const bump0 = p => { p.version = (p.version || 1) + 1; if (params.at) p.updatedAt = params.at; };
    const x = params.idX ? byId.get(params.idX) : null, n = params.idN ? byId.get(params.idN) : null;
    if (action === 'GHEP_CAP') {
      if (!x || !n || x.loai !== 'XK' || n.loai !== 'TT' || x.kho === n.kho) return { ok: false, loi: 'Cặp phiếu xuất – nhập không hợp lệ.' };
      x.pairId = n.id; n.pairId = x.id;
      if (params.dongBoDot && x.dot) n.dot = x.dot;
      if (params.dongBoNgay === 'THEO_XUAT' && x.ngay) { n.ngay = x.ngay; n.ky = kyOf(x.ngay); }
      else if (params.dongBoNgay === 'THEO_NHAP' && n.ngay) { x.ngay = n.ngay; x.ky = kyOf(n.ngay); }
      bump0(x); bump0(n);
      return { ok: true, x, n };
    }
    if (action === 'TAO_DOI_UNG') {
      const goc = x || n; if (!goc) return { ok: false, loi: 'Không tìm thấy phiếu gốc.' };
      const khoDoi = code(params.khoDoiUng); if (!khoDoi || khoDoi === goc.kho) return { ok: false, loi: 'Kho đối ứng phải khác kho của phiếu gốc.' };
      const ngay = params.ngay || goc.ngay, dot = params.dot || goc.dot, mt = params.mt != null && params.mt > 0 ? +params.mt : goc.mt;
      const isXuatGoc = goc.loai === 'XK', loaiMoi = isXuatGoc ? 'TT' : 'XK';
      const idMoi = params.newId || `${loaiMoi}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const dkTheo = loaiMoi === 'TT' ? (params.doKho != null ? 'TAY' : (params.doKhoTheo || 'THEO_XUAT')) : (params.doKho != null ? 'TAY' : (params.doKhoTheo || 'BQ_TT'));
      const dk = dkTheo === 'TAY' ? (params.doKho != null ? +params.doKho : goc.doKho) : null;
      const moi = {
        id: idMoi, loai: loaiMoi, ngay, ky: kyOf(ngay), dot, hinhThuc: goc.hinhThuc, kho: khoDoi,
        mt, doKho: dk, bdmt: dk != null && mt != null ? mt * dk : null, bdmtTay: false, doKhoTheo: dkTheo,
        pairId: goc.id, trangThai: goc.trangThai || 'THUC_TE', deleted: false,
        ghiChu: params.ghiChu != null ? params.ghiChu : `Phiếu ${loaiMoi === 'TT' ? 'nhập' : 'xuất'} đối ứng của ${goc.soCT || goc.id} (${goc.kho} ${goc.ngay})`,
        createdAt: params.at || '', createdBy: params.by || '', version: 1
      };
      goc.pairId = moi.id;
      // Nếu tạo phiếu xuất đối ứng cho phiếu nhập đã nhập trước đó mà phiếu nhập chưa có độ khô riêng, đặt phiếu nhập lấy độ khô theo xuất
      if (!isXuatGoc && (goc.doKho == null || params.nhapTheoXuat)) { goc.doKhoTheo = 'THEO_XUAT'; goc.doKho = null; goc.bdmt = null; goc.bdmtTay = false; }
      bump0(goc); phieu.push(moi);
      return { ok: true, goc, moi, x: isXuatGoc ? goc : moi, n: isXuatGoc ? moi : goc };
    }
    if (!x || !n) return { ok: false, loi: 'Cần đủ cả phiếu xuất và phiếu nhập để xử lý chênh lệch.' };
    if (action === 'THEO_XUAT') {
      n.mt = x.mt; n.doKhoTheo = 'THEO_XUAT'; n.doKho = null; n.bdmt = null; n.bdmtTay = false; delete n.dkTuXuat;
      if (params.dongBoDot !== false && x.dot) n.dot = x.dot;
      if (params.dongBoNgay && x.ngay) { n.ngay = x.ngay; n.ky = kyOf(x.ngay); }
      x.pairId = n.id; n.pairId = x.id; bump0(x); bump0(n);
      phieu.forEach(p => { if (p.chenhCua === x.id && !p.deleted) { p.deleted = true; p.deletedReason = 'Đồng bộ phiếu nhập theo phiếu xuất – hết chênh lệch'; bump0(p); } });
      return { ok: true, x, n };
    }
    if (action === 'THEO_NHAP') {
      x.mt = n.mt; if (!x.bdmtTay && x.doKho != null) x.bdmt = x.mt * x.doKho;
      if (params.layDkNhap && n.doKho != null) { n.doKhoTheo = 'THEO_XUAT'; delete n.dkTuXuat; }
      if (params.dongBoDot !== false && n.dot) x.dot = n.dot;
      if (params.dongBoNgay && n.ngay) { x.ngay = n.ngay; x.ky = kyOf(n.ngay); }
      x.pairId = n.id; n.pairId = x.id; bump0(x); bump0(n);
      return { ok: true, x, n };
    }
    if (action === 'DONG_BO_NGAY_DOT') {
      const ngay = params.ngay || (params.moc === 'NHAP' ? n.ngay : x.ngay);
      const dot = params.dot || (params.moc === 'NHAP' ? n.dot : x.dot);
      if (ngay && params.dongBoNgay !== false) { x.ngay = ngay; x.ky = kyOf(ngay); n.ngay = ngay; n.ky = kyOf(ngay); }
      if (dot && params.dongBoDot !== false) { x.dot = dot; n.dot = dot; }
      x.pairId = n.id; n.pairId = x.id; bump0(x); bump0(n);
      return { ok: true, x, n };
    }
    if (action === 'GHI_CL') {
      // Nếu người dùng truyền MT nhập / độ khô nhập thực tế hoặc phiếu nhập đang THEO_XUAT nhưng khác MT với phiếu xuất: chốt độ khô thực tế cho phiếu nhập để syncChenhLech giữ bền phiếu CL
      const dkX = params.dkX != null ? +params.dkX : (x.doKho != null ? x.doKho : (x.mt > 0 && x.bdmt != null ? x.bdmt / x.mt : null));
      const dkN = params.dkNhap != null && +params.dkNhap > 0 ? +params.dkNhap : (n.doKho != null ? n.doKho : dkX);
      if (!(dkX > 0 && dkX < 1) || !(dkN > 0 && dkN < 1)) return { ok: false, loi: 'Chưa xác định được độ khô hợp lệ (0–1) để tính phiếu chênh lệch.' };
      if (params.mtNhap != null && +params.mtNhap > 0) n.mt = +params.mtNhap;
      if (params.dongBoDot && x.dot && n.dot !== x.dot) n.dot = x.dot;
      n.doKhoTheo = 'TAY'; n.doKho = r6(dkN); n.bdmt = nz(n.mt) * n.doKho; n.bdmtTay = false; delete n.dkTuXuat;
      x.pairId = n.id; n.pairId = x.id; bump0(x); bump0(n);
      const bx = x.bdmt != null ? x.bdmt : nz(x.mt) * dkX, bn = n.bdmt, ch = bx - bn;
      let cl = phieu.find(p => p.chenhCua === x.id && !p.deleted) || phieu.find(p => p.id === 'CL-' + x.id);
      if (Math.abs(ch) < 0.005) {
        if (cl && !cl.deleted) { cl.deleted = true; cl.deletedReason = 'Hết chênh lệch'; bump0(cl); }
        return { ok: true, x, n, cl: null, chenh: 0 };
      }
      const want = { loai: ch > 0 ? 'TT' : 'XK', kho: x.kho, ngay: x.ngay, ky: x.ky, dot: x.dot, mt: Math.abs(ch) / dkX, doKho: dkX, bdmt: Math.abs(ch), deleted: false, deletedReason: undefined };
      const ghiChu = `Chênh lệch độ khô / KL phiếu ${x.soCT || x.id} (${x.hinhThuc}): BDMT xuất ${fmt(bx)} − BDMT nhập ${fmt(bn)} = ${fmt(ch)}`;
      if (cl) { Object.assign(cl, want, { ghiChu }); bump0(cl); }
      else {
        cl = Object.assign({ id: 'CL-' + x.id, hinhThuc: 'CL', nguon: 'CL', tuDong: true, chenhCua: x.id, refX: x.id, refN: n.id, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', ghiChu, createdAt: params.at || '', createdBy: params.by || 'Theo phiếu xuất', version: 1 }, want);
        phieu.push(cl);
      }
      return { ok: true, x, n, cl, chenh: ch };
    }
    return { ok: false, loi: 'Thao tác không hỗ trợ: ' + action };
  }
  // ---------- So sánh dữ liệu đối tác gửi (danh sách phiếu theo góc nhìn của đối tác) với sổ của mình, chỉ đọc ----------
  // doiTac: [{id,so,ngay,loai,mt,bdmt,kho}] loại TT = đối tác nhận (mình giao, XK). mine: phiếu của mình cùng hình thức.
  function soSanhDoiTac(doiTac, mine, opt) {
    const bdOf = (opt && opt.bdOf) || effBdmt, tolMt = opt && opt.tolMt != null ? opt.tolMt : 0.01, tolBd = opt && opt.tolBd != null ? opt.tolBd : 0.01, dung = new Set(), rows = [];
    const pool = mine.filter(p => !p.deleted && !p.chenhCua);
    const dao = l => (l === 'TT' ? 'XK' : 'TT');
    (doiTac || []).forEach(s => {
      const loai = dao(s.loai);
      let p = pool.find(q => !dung.has(q.id) && q.muonNguon && q.muonNguon.id === s.id)
        || pool.find(q => !dung.has(q.id) && q.loai === loai && q.ngay === s.ngay && Math.abs((q.mt || 0) - s.mt) <= tolMt)
        || pool.find(q => !dung.has(q.id) && q.loai === loai && q.ngay === s.ngay && Math.abs(bdOf(q) - s.bdmt) <= 0.5)
        || pool.find(q => !dung.has(q.id) && q.loai === loai && Math.abs(Date.parse(q.ngay) - Date.parse(s.ngay)) <= 3 * 864e5 && Math.abs((q.mt || 0) - s.mt) <= tolMt); // cùng MT, ngày lệch ≤ 3 ngày
      if (p) dung.add(p.id);
      const bdM = p ? bdOf(p) : null, r = { dt: s, p: p || null, bdM, status: 'KHOP', ghiChu: [] };
      if (!p) { r.status = 'THIEU_BEN_MINH'; r.ghiChu.push('Đối tác có phiếu này, sổ của mình không có.'); }
      else {
        const dm = (p.mt || 0) - s.mt, db = (bdM || 0) - s.bdmt;
        if (Math.abs(dm) > tolMt) { r.status = 'LECH'; r.ghiChu.push(`MT mình ${fmt(p.mt)} ≠ đối tác ${fmt(s.mt)} (lệch ${fmt(dm)}).`); }
        if (Math.abs(db) > tolBd) { r.status = 'LECH'; r.ghiChu.push(`BDMT mình ${fmt(bdM)} ≠ đối tác ${fmt(s.bdmt)} (lệch ${fmt(db)}).`); }
        if (p.ngay !== s.ngay) { r.status = 'LECH'; r.ghiChu.push(`Ngày mình ${p.ngay} ≠ đối tác ${s.ngay}.`); }
      }
      rows.push(r);
    });
    const ngay = (doiTac || []).map(s => s.ngay).sort(); const tu = opt && opt.tu || ngay[0], den = opt && opt.den || ngay[ngay.length - 1];
    pool.forEach(p => { if (dung.has(p.id) || !isActive(p)) return; if (tu && p.ngay < tu) return; if (den && p.ngay > den) return; rows.push({ dt: null, p, bdM: bdOf(p), status: 'THIEU_BEN_DT', ghiChu: ['Sổ của mình có phiếu này, file đối tác không có.'] }); });
    return rows;
  }

  // ---------- Cân đối trung chuyển (CĐTC) theo đợt ----------
  // Cặp xuất kho đi (FIFO) → nhập kho đến (độ khô thực tế tự điền). Còn lệch = Σ BDMT xuất − Σ BDMT nhập − đã cân đối.
  function canDoiTrungChuyen(list, cfg0, den) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {}), codes = cfg.chuyenCodes, { source } = pairIndex(list);
    const g = new Map();
    const G = (dot, kx, kn) => { const k = `${dot}|${kx}|${kn}`; let r = g.get(k); if (!r) g.set(k, r = { key: k, dot, khoXuat: kx, khoNhap: kn, xMT: 0, xBD: 0, nMT: 0, nBD: 0, cdBD: 0, cdIds: [], n: 0, last: null }); return r; };
    for (const n of list) {
      if (!isActive(n) || n.loai !== 'TT' || !codes.includes(n.hinhThuc) || n.doKhoTheo === 'THEO_XUAT' || n.canDoiTcId || (den && n.ngay > den)) continue;
      const x = source(n);
      if (!x || !isActive(x) || x.loai !== 'XK') continue;
      const r = G(n.dot, x.kho, n.kho);
      r.xMT += nz(x.mt); r.xBD += nz(effBdmt(x)); r.nMT += nz(n.mt); r.nBD += nz(effBdmt(n)); r.n++; if (!r.last || n.ngay > r.last) r.last = n.ngay;
    }
    for (const p of list) {
      if (!isActive(p) || p.nguon !== 'CDTC' || p.cdtcPairIds || (den && p.ngay > den)) continue;
      const r = g.get(p.cdtcKey); if (!r) continue;
      r.cdBD += (p.loai === 'TT' ? 1 : -1) * nz(effBdmt(p)); r.cdIds.push(p.id);
    }
    return [...g.values()].map(r => { const remain = r.xBD - r.nBD - r.cdBD, dkX = r.xMT > 0 ? r.xBD / r.xMT : null; return Object.assign(r, { remain, dkX, mtQD: dkX ? remain / dkX : null, st: Math.abs(remain) < 0.005 ? (r.cdIds.length ? 'DA_TAO' : 'KHOP') : 'CHUA_TAO' }); }).sort((a, b) => a.dot.localeCompare(b.dot) || a.khoXuat.localeCompare(b.khoXuat));
  }

  // Danh sách cặp trung chuyển (nhập ghi độ khô thực tế) để chọn cân đối
  function capTrungChuyen(list, cfg0) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {}), codes = cfg.chuyenCodes, { source } = pairIndex(list);
    const out = [];
    for (const n of list) {
      if (!isActive(n) || n.loai !== 'TT' || !codes.includes(n.hinhThuc) || n.doKhoTheo === 'THEO_XUAT' || n.nguon === 'DAO') continue;
      const x = source(n);
      if (!x || !isActive(x) || x.loai !== 'XK') continue;
      out.push({ n, x, xBD: nz(effBdmt(x)), nBD: nz(effBdmt(n)), done: !!n.canDoiTcId });
    }
    return out.sort((a, b) => a.n.ngay.localeCompare(b.n.ngay));
  }

  // Tồn MT/BDMT một kho đến hết ngày (dùng cho đánh giá lại)
  function tonKho(list, tieuHao, kho, den) {
    const thm = thMap(tieuHao); let mt = 0, bd = 0;
    for (const p of list) { if (!isActive(p) || p.kho !== kho || p.ngay > den) continue; const c = calc(p, thm); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; }
    return { mt, bd };
  }

  // Lần chốt kho (nhóm phiếu có chotKho) mà tồn sổ của kho chốt tại ngày chốt không còn bằng số thực tế đã ghi.
  // Phiếu chốt chỉ được đồng bộ khi lô còn mở; lô đã đóng thì sổ có thể trôi (phiếu cặp đổi BDMT) mà chốt không đi theo → phải báo.
  // list: danh sách phiếu đã resolve (như RS().list). Trả [{chotKho, kho, ngay, dot, ckMT, ckBD, soMT, soBD, lechMT, lechBD}].
  function chotKhoLech(list, tieuHao, tol = 0.005) {
    const thm = thMap(tieuHao), groups = new Map(), out = [];
    for (const p of list) if (p.chotKho) { const g = groups.get(p.chotKho) || []; g.push(p); groups.set(p.chotKho, g); }
    for (const [id0, g] of groups) {
      if (g.some(p => p.deleted && !/^Chốt kho:/.test(p.deletedReason || ''))) continue; // lần chốt đã hủy
      const h = g.find(p => p.ckMT != null); if (!h) continue;
      const kho = h.ckKho || h.kho, ngay = h.ngay;
      const so = tonKho(list.filter(p => p.kho === kho), tieuHao, kho, ngay); // tồn sổ sau khi đã tính cả phiếu của chính lần chốt
      const lechMT = nz(h.ckMT) - so.mt, lechBD = nz(h.ckBD) - so.bd;
      if (Math.abs(lechMT) < tol && Math.abs(lechBD) < tol) continue;
      out.push({ chotKho: id0, kho, ngay, dot: h.dot, ckMT: h.ckMT, ckBD: h.ckBD, soMT: so.mt, soBD: so.bd, lechMT, lechBD });
    }
    return out;
  }

  // ---------- Kiểm tra lỗi (thay việc soi tay) ----------
  function validate(phieu, tieuHao, cfg0, today) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {});
    const thm = thMap(tieuHao), iss = [];
    const add = (level, p, rule, msg) => iss.push({ level, id: p ? p.id : null, rule, msg });
    const act = phieu.filter(isActive);
    for (const p of act) {
      const dk = p.doKho;
      if (['DGL', 'TON_DAU', 'CHUYEN_LO'].includes(p.hinhThuc) || p.nguon === 'DAO' || p.nguon === 'DCAM' || p.canBang) continue;
      if (p.loai !== 'SX') {
        if (dk != null && (dk < cfg.doKhoMin || dk > cfg.doKhoMax)) {
          const eb = p.bdmt != null && p.mt ? p.bdmt / p.mt : null;
          add('CAO', p, 'DO_KHO', `Độ khô ${fmt(dk, 4)} ngoài khoảng ${fmt(cfg.doKhoMin)}–${fmt(cfg.doKhoMax)}. MT ${fmt(p.mt)} nhưng BDMT ${fmt(p.bdmt)}` + (p.bdmt && p.bdmt > nz(p.mt) ? ' → có thể nhập nhầm cột MT/BDMT.' : '.'));
        }
        if (p.mt > 0 && dk == null && p.bdmt == null) add('TRUNG_BINH', p, 'CHUA_DO_KHO', `Chưa có độ khô → chưa tính được BDMT cho ${fmt(p.mt)} MT.`);
        else if (p.bdmt != null && (p.mt == null || p.mt === 0)) add('TRUNG_BINH', p, 'THIEU_MT', `Có BDMT ${fmt(p.bdmt)} nhưng thiếu MT.`);
        else if (p.bdmt != null && dk == null) add('TRUNG_BINH', p, 'THIEU_DK', `Thiếu độ khô (tỷ lệ ngầm ${fmt(p.bdmt / p.mt, 4)}).`);
        else if (p.bdmt != null && dk != null && p.mt && dk >= cfg.doKhoMin && dk <= cfg.doKhoMax && Math.abs(p.bdmt / p.mt - dk) > cfg.dkTol && Math.abs(p.mt * dk - p.bdmt) > cfg.bdmtTol)
          add('TRUNG_BINH', p, 'BDMT_LECH', `BDMT ${fmt(p.bdmt)} ≠ MT × độ khô = ${fmt(p.mt * dk)} (tỷ lệ thật ${fmt(p.bdmt / p.mt, 4)}).`);
        if (p.hinhThuc === 'DC' && !p.ghiChu) add('THAP', p, 'DC_DIEN_GIAI', 'Phiếu điều chỉnh (DC) chưa có diễn giải.');
      } else {
        if (calc(p, thm).thieuTieuHao) add('CAO', p, 'THIEU_TIEU_HAO', `Chưa có tỷ lệ tiêu hao cho kỳ ${p.ky} / đợt ${p.dot} → phiếu KHÔNG được tính vào tồn (Excel cũng bỏ qua âm thầm).`);
        if (dk == null) add('TRUNG_BINH', p, 'CHUA_DO_KHO', `Chưa có độ khô áp dụng → chưa tính được BDMT cho ${fmt(p.klGo)} tấn gỗ.`);
        else if (dk < cfg.doKhoMin || dk > cfg.doKhoMax) add('CAO', p, 'DO_KHO', `Độ khô áp dụng ${fmt(dk, 4)} bất thường.`);
      }
      if (today && p.ngay > today) add('THAP', p, 'NGAY_TUONG_LAI', `Ngày ${p.ngay} sau ngày hôm nay — nếu là kế hoạch, hãy đánh dấu Kế hoạch.`);
    }
    // Trùng hoàn toàn trong cùng loại
    const seen = new Map();
    for (const p of act) {
      const k = [p.loai, p.ngay, p.kho, p.hinhThuc, p.dot, r2(nz(p.mt || p.klGo)), r2(nz(p.bdmt))].join('|');
      if (seen.has(k)) add('TRUNG_BINH', p, 'TRUNG', `Trùng hoàn toàn với phiếu khác cùng ngày (dòng ${srcRow(seen.get(k))}).`);
      else seen.set(k, p);
    }
    // Cùng ngày, cùng số lượng, cùng hình thức, xuất ở 2 kho khác nhau
    const byQ = new Map();
    for (const p of act.filter(p => p.loai === 'XK')) {
      const k = [p.ngay, p.hinhThuc, r2(nz(p.mt))].join('|');
      if (byQ.has(k) && byQ.get(k).kho !== p.kho && nz(p.mt) > 0) add('CAO', p, 'XUAT_2_KHO', `Cùng ngày, cùng ${fmt(p.mt)} MT, cùng hình thức ${p.hinhThuc} đã xuất ở kho ${byQ.get(k).kho} → nghi ghi trùng.`);
      else byQ.set(k, p);
    }
    // Ghép cặp nội bộ
    const daDaoV = new Set(act.filter(p => p.nguon === 'DAO' && p.daoCua).map(p => p.daoCua));
    for (const pr of pairInternal(act.filter(p => p.nguon !== 'DAO' && !daDaoV.has(p.id)), cfg)) {
      if (pr.x && !pr.n) add('TRUNG_BINH', pr.x, 'NOI_BO_MO_COI', `Xuất ${pr.x.hinhThuc} ${fmt(pr.x.mt)} MT từ ${pr.x.kho} không có phiếu nhập đối ứng.`);
      if (pr.n && !pr.x) add('TRUNG_BINH', pr.n, 'NOI_BO_MO_COI', `Nhập ${pr.n.hinhThuc} ${fmt(pr.n.mt)} MT vào ${pr.n.kho} không có phiếu xuất đối ứng.`);
      if (pr.x && pr.n && pr.x.dot !== pr.n.dot) add('THAP', pr.n, 'NOI_BO_LECH_DOT', `Cặp nội bộ lệch đợt: xuất ${pr.x.dot} ↔ nhập ${pr.n.dot}.`);
      if (pr.x && pr.n && Math.abs(nz(effBdmt(pr.x)) - nz(effBdmt(pr.n))) > cfg.bdmtTol) add('THAP', pr.n, 'NOI_BO_LECH_BDMT', `Cặp nội bộ lệch BDMT: xuất ${fmt(effBdmt(pr.x))} ↔ nhập ${fmt(effBdmt(pr.n))}.`);
    }
    // Nhập DC/TT không khớp hình thức với xuất cùng số lượng
    for (const n of act.filter(p => p.loai === 'TT' && p.hinhThuc === 'DC')) {
      const x = act.find(x => x.loai === 'XK' && x.hinhThuc !== 'DC' && r2(nz(x.mt)) === r2(nz(n.mt)) && x.kho !== n.kho && daysBetween(x.ngay, n.ngay) <= cfg.pairDayTol);
      if (x) add('THAP', n, 'LECH_HINH_THUC', `Nhập ghi DC nhưng xuất đối ứng ở ${x.kho} ghi ${x.hinhThuc} → báo cáo theo hình thức bị lệch.`);
    }
    // Chênh độ khô nhập – xuất theo lô, kho
    { const g = new Map();
      for (const p of act) { if (p.loai === 'XK' || p.nguon === 'DAO' || p.nguon === 'DCAM' || ['DGL', 'TON_DAU', 'CHUYEN_LO', 'KQL', 'CDXB', 'CDTC', 'DCAM'].includes(p.hinhThuc)) continue; const c = calc(p, thm), m = c.nMT + c.sMT, b = c.nBD + c.sBD; if (!(m > 0) || !(b > 0)) continue; const k = p.dot + '|' + p.kho, r = g.get(k) || { m: 0, b: 0 }; r.m += m; r.b += b; g.set(k, r); }
      for (const p of act) {
        if (p.loai !== 'XK' || p.nguon === 'DAO' || p.nguon === 'DCAM' || !(p.mt > 0) || ['DGL', 'CHUYEN_LO', 'KQL', 'CDXB', 'CDTC'].includes(p.hinhThuc)) continue;
        const r = g.get(p.dot + '|' + p.kho), b = effBdmt(p); if (!r || !(r.m > 0) || b == null) continue;
        const dx = b / p.mt, dn = r.b / r.m;
        if (dx - dn > cfg.dkChenhLo && dx < 1 && !(p.hinhThuc === 'XB' && p.dkThucTe != null)) add('TRUNG_BINH', p, 'DK_CHENH_LO', `Độ khô xuất ${fmt(dx, 4)} cao hơn bình quân nhập lô ${p.dot} kho ${p.kho} ${fmt(dn, 4)} (+${fmt(dx - dn, 4)}) → BDMT xuất có thể bị tính dư ${fmt(p.mt * (dx - dn))}.`);
      } }
    // FIFO
    if (cfg._meta) for (const p of act) {
      const m = cfg._meta.get(p.id); if (!m) continue;
      if (['FIFO', 'BQ_TT', 'BQ_KY'].includes(m.mode) && m.dk == null) add('CAO', p, 'FIFO_KHONG_LO', `Kho ${p.kho} không còn tồn (chưa có phiếu nhập nào có độ khô) trước ngày ${p.ngay} → không tính được độ khô xuất.`);
      if (m.tam && (m.tam === true || m.tam.length)) add('TRUNG_BINH', p, 'DK_TAM', `Độ khô xuất có phần lấy từ lô nhập chưa có độ khô (đang tạm tính theo bình quân kho) – bổ sung độ khô phiếu nhập để tính chính xác.`);
      if (['FIFO', 'BQ_TT', 'BQ_KY'].includes(m.mode) && m.dk != null && m.thieu > 0.005) add('THAP', p, 'FIFO_VUOT_TON', `Xuất vượt tồn ${fmt(m.thieu)} MT; phần vượt tạm dùng độ khô bình quân gần nhất ${fmt(m.fallback, 4)}.`);
      if (m.mode === 'TAY' && m.thieu > 0.005) add('THAP', p, 'XUAT_VUOT_TON', `Xuất vượt tồn ${fmt(m.thieu)} MT: kho ${p.kho} không đủ hàng tại ngày ${p.ngay} (độ khô nhập tay) – kiểm tra thứ tự ngày phiếu nhập / xuất.`);
      // Xuất NHẬP TAY độ khô thấp (hoặc cao) hơn hẳn bình quân tồn của kho: phần BDMT rút ra khỏi kho sai → độ khô / độ ẩm của phần tồn còn lại (và số gửi lên Web App) bị lệch
      if (m.mode === 'TAY' && p.loai === 'XK' && m.dk != null && m.dkLo != null && p.dkThucTe == null && !p.tuDong && !['XB', 'KQK', 'KQL', 'CDXB', 'CDTC', 'DGL', 'CL', 'CHUYEN_LO', 'DC'].includes(p.hinhThuc) && Math.abs(m.dk - m.dkLo) > (cfg.dkXuatTayLech != null ? cfg.dkXuatTayLech : 0.03)) {
        const l = (m.dkLo - m.dk) * (p.mt || 0);
        add('CAO', p, 'DK_XUAT_TAY_LECH', `Độ khô xuất nhập tay ${fmt(m.dk, 4)} ${m.dk < m.dkLo ? 'thấp' : 'cao'} hơn bình quân tồn kho ${p.kho} ${fmt(m.dkLo, 4)} (${fmt((m.dk - m.dkLo) * 100, 2)} điểm) → BDMT ${l > 0 ? 'rút ra thiếu' : 'rút ra dư'} ${fmt(Math.abs(l))} khỏi kho, làm độ khô phần tồn còn lại bị lệch. Nếu số đã gõ là độ khô ĐO THỰC TẾ (nơi nhận / chứng thư) thì để phiếu xuất tính theo bình quân kho và nhập số đó vào ô "Độ khô thực tế" của phiếu xuất: app tự tạo phiếu "Chênh lệch độ khô" trả phần chênh về kho, độ khô tồn kho không bị lệch.`);
      }
      if (m.mode === 'THEO_XUAT' && m.missing) add('TRUNG_BINH', p, 'THEO_XUAT_THIEU', 'Phiếu nhập lấy độ khô theo phiếu xuất đối ứng nhưng chưa tìm thấy / chưa tính được phiếu xuất.');
    }
    for (const r of canDoiXuatBan(phieu, cfg)) {
      if (r.st === 'CHUA_TAO') add('TRUNG_BINH', null, 'CDXB_CHUA', `Kho ${r.kho}: nhập ${fmt(r.ttBD)} BDMT, XB ${fmt(r.xbBD)}, xuất khác ${fmt(r.xkBD)}, đã cân đối ${fmt(r.cdBD)} → còn lệch ${fmt(r.remain)} BDMT chưa ghi phiếu CDXB.`);
    }
    // Kho âm kéo dài
    for (const s of runningBalance(phieu, tieuHao)) { if (s.firstNeg) iss.push({ level: 'THAP', id: null, rule: 'KHO_AM', kho: s.kho, msg: `Kho ${s.kho} âm BDMT liên tục từ ${s.firstNeg} (hiện ${fmt(s.bd)}).` });
      if (s.firstNegMT) add('THAP', null, 'KHO_AM_MT', `Kho ${s.kho} âm MT liên tục từ ${s.firstNegMT} (hiện ${fmt(s.mt)} MT) – xuất nhiều hơn nhập.`); }
    const ord = { CAO: 0, TRUNG_BINH: 1, THAP: 2 };
    return iss.sort((a, b) => ord[a.level] - ord[b.level]);
  }

  function pairInternal(act, cfg) {
    const codes = cfg.noiBo || DEFAULT_CFG.noiBo;
    const X = act.filter(p => p.loai === 'XK' && codes.includes(p.hinhThuc));
    const N = act.filter(p => p.loai === 'TT' && codes.includes(p.hinhThuc));
    const used = new Set(), out = [];
    for (const x of X) {
      let best = null, bd = 1e9;
      for (const n of N) {
        if (used.has(n) || n.hinhThuc !== x.hinhThuc || n.kho === x.kho || r2(nz(n.mt)) !== r2(nz(x.mt))) continue;
        const d = daysBetween(n.ngay, x.ngay);
        if (d <= cfg.pairDayTol && d < bd) { best = n; bd = d; }
      }
      if (best) used.add(best);
      out.push({ x, n: best });
    }
    N.filter(n => !used.has(n)).forEach(n => out.push({ x: null, n }));
    return out;
  }

  // ---------- Đối chiếu 2 phiên bản ----------
  const qty = p => (p.loai === 'SX' ? nz(p.klGo) : nz(p.mt));
  function impact(p, thm, sign) {
    const c = calc(p, thm);
    return { nMT: sign * (c.nMT + c.sMT), nBD: sign * (c.nBD + c.sBD), xMT: sign * c.xMT, xBD: sign * c.xBD };
  }
  function addImp(a, b) { return { nMT: a.nMT + b.nMT, nBD: a.nBD + b.nBD, xMT: a.xMT + b.xMT, xBD: a.xBD + b.xBD }; }
  const ZERO = { nMT: 0, nBD: 0, xMT: 0, xBD: 0 };

  function diffFields(a, b) {
    const f = [];
    if (a.ngay !== b.ngay) f.push(`ngày ${a.ngay} → ${b.ngay}`);
    if (a.dot !== b.dot) f.push(`đợt ${a.dot} → ${b.dot}`);
    if (a.kho !== b.kho) f.push(`kho ${a.kho} → ${b.kho}`);
    if (a.hinhThuc !== b.hinhThuc) f.push(`hình thức ${a.hinhThuc} → ${b.hinhThuc}`);
    if (r2(qty(a)) !== r2(qty(b))) f.push(`${a.loai === 'SX' ? 'KL gỗ' : 'MT'} ${fmt(qty(a))} → ${fmt(qty(b))}`);
    const da = a.doKho == null ? null : r6(a.doKho), db = b.doKho == null ? null : r6(b.doKho);
    if (da !== db) f.push(`độ khô ${da == null ? 'trống' : fmt(da, 4)} → ${db == null ? 'trống' : fmt(db, 4)}`);
    if (a.loai !== 'SX' && r2(nz(effBdmt(a))) !== r2(nz(effBdmt(b)))) f.push(`BDMT ${fmt(effBdmt(a))} → ${fmt(effBdmt(b))}`);
    return f;
  }

  function subsetsOf(pool, target, tol, maxK) {
    // tìm tập con 2..maxK phần tử có tổng qty ≈ target
    const n = Math.min(pool.length, 30), res = [];
    function rec(start, k, sum, acc) {
      if (res.length) return;
      if (acc.length >= 2 && Math.abs(sum - target) <= tol) { res.push(acc.slice()); return; }
      if (acc.length === k) return;
      for (let i = start; i < n; i++) { acc.push(pool[i]); rec(i + 1, k, sum + qty(pool[i]), acc); acc.pop(); }
    }
    for (let k = 2; k <= maxK && !res.length; k++) rec(0, k, 0, []);
    return res[0] || null;
  }

  function diff(A, B, cfg0) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {});
    const thA = thMap(A.tieuHao), thB = thMap(B.tieuHao);
    A = Object.assign({}, A, { phieu: resolve(A.phieu, A.tieuHao, cfg).list }); B = Object.assign({}, B, { phieu: resolve(B.phieu, B.tieuHao, cfg).list });
    let ra = A.phieu.filter(isActive), rb = B.phieu.filter(isActive);
    const out = [];
    const take = (arr, p) => arr.splice(arr.indexOf(p), 1);
    const push = (type, as, bs, note) => {
      let imp = ZERO;
      as.forEach(p => (imp = addImp(imp, impact(p, thA, -1))));
      bs.forEach(p => (imp = addImp(imp, impact(p, thB, 1))));
      out.push({ type, a: as, b: bs, note, imp });
    };
    const full = p => [p.loai, p.ngay, p.dot, p.kho, p.hinhThuc, r2(qty(p)), p.doKho == null ? '' : r6(p.doKho), p.loai === 'SX' ? '' : r2(nz(effBdmt(p)))].join('|');
    // 1. Giống hệt
    const mb = new Map();
    rb.forEach(p => { const k = full(p); if (!mb.has(k)) mb.set(k, []); mb.get(k).push(p); });
    let same = 0;
    ra = ra.filter(p => { const l = mb.get(full(p)); if (l && l.length) { take(rb, l.shift()); same++; return false; } return true; });
    // 2. Sửa: cùng loại + kho + hình thức + số lượng, ưu tiên cùng ngày
    const soft = [
      (a, b) => a.loai === b.loai && a.kho === b.kho && a.hinhThuc === b.hinhThuc && r2(qty(a)) === r2(qty(b)) && a.ngay === b.ngay,
      (a, b) => a.loai === b.loai && a.kho === b.kho && a.hinhThuc === b.hinhThuc && r2(qty(a)) === r2(qty(b)) && daysBetween(a.ngay, b.ngay) <= 7,
      (a, b) => a.loai === b.loai && a.kho === b.kho && a.hinhThuc === b.hinhThuc && a.ngay === b.ngay && Math.abs(qty(a) - qty(b)) <= cfg.diffTol,
      (a, b) => a.loai === b.loai && a.hinhThuc === b.hinhThuc && r2(qty(a)) === r2(qty(b)) && a.ngay === b.ngay,
    ];
    for (const rule of soft) {
      for (const a of ra.slice()) {
        const b = rb.find(b => rule(a, b));
        if (b) { take(ra, a); take(rb, b); push(r2(qty(a)) !== r2(qty(b)) ? 'SUA_SO' : 'SUA', [a], [b], diffFields(a, b).join('; ')); }
      }
    }
    // 3. Tách: 1 dòng cũ = nhiều dòng mới
    const grpKey = p => `${p.loai}|${p.kho}|${p.hinhThuc}`;
    for (const a of ra.slice()) {
      const pool = rb.filter(b => grpKey(b) === grpKey(a) && daysBetween(a.ngay, b.ngay) <= 10);
      const s = subsetsOf(pool, qty(a), cfg.diffTol, cfg.splitMax);
      if (s) {
        take(ra, a); s.forEach(b => take(rb, b));
        const f = new Set(); s.forEach(b => { if (b.dot !== a.dot) f.add(`đợt ${a.dot} → ${b.dot}`); if (b.ngay !== a.ngay) f.add(`ngày ${a.ngay} → ${b.ngay}`); });
        push(f.size ? 'TACH_SUA' : 'TACH', [a], s, `${fmt(qty(a))} = ${s.map(b => fmt(qty(b))).join(' + ')}` + (f.size ? '; ' + [...f].join('; ') : ''));
      }
    }
    // 4. Gộp: nhiều dòng cũ = 1 dòng mới
    for (const b of rb.slice()) {
      const pool = ra.filter(a => grpKey(a) === grpKey(b) && daysBetween(a.ngay, b.ngay) <= 10);
      const s = subsetsOf(pool, qty(b), cfg.diffTol, cfg.splitMax);
      if (s) {
        take(rb, b); s.forEach(a => take(ra, a));
        const f = new Set(); s.forEach(a => { if (a.dot !== b.dot) f.add(`đợt ${a.dot} → ${b.dot}`); });
        push(f.size ? 'GOP_SUA' : 'GOP', s, [b], `${s.map(a => fmt(qty(a))).join(' + ')} = ${fmt(qty(b))}` + (f.size ? '; ' + [...f].join('; ') : ''));
      }
    }
    ra.forEach(a => push('XOA', [a], [], ''));
    rb.forEach(b => push('THEM', [], [b], ''));
    // Tiêu hao
    const tha = new Map((A.tieuHao || []).map(t => [`${t.thang}|${t.dot}`, t.tyLe]));
    const thb = new Map((B.tieuHao || []).map(t => [`${t.thang}|${t.dot}`, t.tyLe]));
    const thChanges = [];
    new Set([...tha.keys(), ...thb.keys()]).forEach(k => { if (tha.get(k) !== thb.get(k)) thChanges.push({ key: k, a: tha.get(k), b: thb.get(k) }); });

    const tA = sumRows(thNxt(A.phieu, A.tieuHao)), tB = sumRows(thNxt(B.phieu, B.tieuHao));
    const imp = out.reduce((s, c) => addImp(s, c.imp), ZERO);
    const expected = { nMT: tB.tnMT - tA.tnMT, nBD: tB.tnBD - tA.tnBD, xMT: tB.xMT - tA.xMT, xBD: tB.xBD - tA.xBD };
    const khop = ['nMT', 'nBD', 'xMT', 'xBD'].every(k => Math.abs(imp[k] - expected[k]) < 0.005);
    const ord = { XOA: 0, THEM: 1, SUA_SO: 2, TACH_SUA: 3, GOP_SUA: 4, TACH: 5, GOP: 6, SUA: 7 };
    out.sort((x, y) => ord[x.type] - ord[y.type] || (x.a[0] || x.b[0]).loai.localeCompare((y.a[0] || y.b[0]).loai));
    return { changes: out, same, tA, tB, imp, expected, khop, thChanges };
  }

  // ---------- Import workbook Excel (đối tượng SheetJS) ----------
  const norm = s => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  // Dòng tổng của file cân: 'Tổng cộng…', 'Tổng số…', hoặc 'Tổng'/'Cộng' đứng riêng (có thể kèm ':' rồi số).
  // Không coi là dòng tổng khi dòng có số phiếu, và không bắt 'Tổng công ty…' (tên khách hàng).
  // (\b không dùng được sau chữ có dấu như 'số', nên dùng lookahead.)
  const laDongTong = (t, coSoPhieu) => !coSoPhieu &&
    (/^(tổng cộng|tổng số)(?=$|[\s:.\-–(])/.test(t) || /^(tổng|cộng)\s*(?:$|[:.\-–=(]|\d)/.test(t));
  const SPECS = {
    TT: { sheets: ['nl_nhaptt'], need: { ngay: ['ngày'], doKho: ['độ khô tt', 'độ khô'], mt: ['nhập tt (mt)'], bdmt: ['nhập tt (bdmt)'], dot: ['đợt vét bãi', 'đợt vét bãi trong năm'], hinhThuc: ['hình thức n/x'], kho: ['kho nhập'] } },
    XK: { sheets: ['nl_xuatkho'], need: { ngay: ['ngày'], doKho: ['độ khô xk', 'độ khô'], mt: ['xuất (mt)'], bdmt: ['xuất (bdmt)'], dot: ['đợt vét bãi trong năm', 'đợt vét bãi'], hinhThuc: ['hình thức n/x'], kho: ['kho xuất'] } },
    SX: { sheets: ['nl_nhapsx'], need: { ngay: ['ngày'], doKho: ['độ khô áp dụng'], klGo: ['kl gỗ keo nhập'], dot: ['đợt vét bãi', 'đợt vét bãi trong năm'], hinhThuc: ['hình thức n/x'], kho: ['kho nhập'] } },
    TH: { sheets: ['nhaplieu_tieuhao', 'nl_tieuhao'], need: { thang: ['tháng'], dot: ['đợt vét bãi trong năm', 'đợt vét bãi'], tyLe: ['tỷ lệ tiêu hao áp dụng', 'tỷ lệ tiêu hao'] } },
  };

  function findHeader(rows, need) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const h = rows[i].map(norm), map = {};
      for (const [f, names] of Object.entries(need)) {
        const j = h.findIndex(x => names.includes(x));
        if (j >= 0) map[f] = j;
      }
      if (Object.keys(map).length === Object.keys(need).length) return { row: i, map };
    }
    return null;
  }

  function parseWorkbook(wb, XLSX, fileName) {
    const report = { file: fileName, sheets: {}, warnings: [] };
    const phieu = [], tieuHao = [];
    const sheetByNorm = new Map(wb.SheetNames.map(n => [norm(n), n]));
    const bu = ngay1904(wb);
    let seq = 0;
    for (const [loai, spec] of Object.entries(SPECS)) {
      const sn = spec.sheets.map(s => sheetByNorm.get(s)).find(Boolean);
      if (!sn) { report.warnings.push(`Không tìm thấy sheet ${spec.sheets[0].toUpperCase()}.`); continue; }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null, blankrows: true });
      const h = findHeader(rows, spec.need);
      if (!h) { report.warnings.push(`Sheet ${sn}: không nhận ra dòng tiêu đề.`); continue; }
      let n = 0, skip = 0;
      for (let i = h.row + 1; i < rows.length; i++) {
        const r = rows[i], g = f => r[h.map[f]];
        if (loai === 'TH') {
          const thang = g('thang'), dot = dotCode(g('dot')), ty = toNum(g('tyLe'));
          if (thang == null || !dot || ty == null || norm(thang) === 'total') continue;
          tieuHao.push({ thang: String(thang).trim(), dot, tyLe: ty }); n++; continue;
        }
        const ngay = toISO(bu(g('ngay')));
        if (!ngay) {
          const hasQty = ['mt', 'bdmt', 'klGo'].some(f => h.map[f] != null && toNum(g(f)) != null);
          if (hasQty && norm(g('ngay')) !== 'total') { report.warnings.push(`${sn} dòng ${i + 1}: có số lượng nhưng không có ngày → bỏ qua.`); skip++; }
          continue;
        }
        const p = {
          id: `${loai}-${Date.now().toString(36)}-${(seq++).toString(36)}`,
          loai, ngay, ky: kyOf(ngay), dot: dotCode(g('dot')), hinhThuc: code(g('hinhThuc')), kho: code(g('kho')),
          doKho: toNum(g('doKho')), trangThai: 'THUC_TE', deleted: false, ghiChu: '',
          src: { sheet: sn, row: i + 1 },
        };
        if (loai === 'SX') p.klGo = toNum(g('klGo'));
        else {
          p.mt = toNum(g('mt')); p.bdmt = toNum(g('bdmt'));
          p.bdmtTay = !(p.mt != null && p.doKho != null && p.bdmt != null && Math.abs(p.mt * p.doKho - p.bdmt) < 1e-6);
          if (p.bdmt == null && p.mt != null && p.doKho != null) { p.bdmt = p.mt * p.doKho; p.bdmtTay = false; }
        }
        // ghi chú nằm ngoài bảng (cột sau cột cuối cùng)
        const maxc = Math.max(...Object.values(h.map));
        const extra = r.slice(maxc + 1).filter(v => v != null && String(v).trim() && typeof v === 'string').join(' | ');
        if (extra) p.ghiChu = extra.trim();
        phieu.push(p); n++;
      }
      report.sheets[loai] = { sheet: sn, rows: n, skipped: skip };
    }
    return { phieu, tieuHao, report };
  }


  // ---------- PHIẾU CÂN (báo cáo xe đã cân từ phần mềm cân) ----------
  const CAN_COLS = {
    soPhieu: ['số phiếu', 'so phieu', 'số phiếu cân'],
    ngay1: ['ngày giờ cân 1', 'ngày cân 1', 'ngày giờ cân lần 1', 'ngày cân lần 1', 'thời gian cân 1'],
    gio1: ['giờ cân 1', 'giờ cân lần 1'],
    ngay2: ['ngày giờ cân 2', 'ngày cân 2', 'ngày giờ cân lần 2', 'ngày cân lần 2', 'thời gian cân 2'],
    gio2: ['giờ cân 2', 'giờ cân lần 2'],
    bienSo: ['biển số 1', 'biển số', 'biển số xe', 'số xe'],
    can1: ['cân lần 1', 'tl cân lần 1', 'trọng lượng lần 1'],
    can2: ['cân lần 2', 'tl cân lần 2', 'trọng lượng lần 2'],
    kl: ['kl hàng (kg)', 'kl hàng(kg)', 'kl hàng', 'khối lượng hàng', 'khối lượng hàng (kg)', 'trọng lượng hàng', 'kl hàng (kg) '],
    kieuCan: ['kiểu cân', 'loại cân'],
    loaiHang: ['loại hàng', 'tên hàng', 'hàng hóa', 'hàng hoá', 'quy cách'],
    khachHang: ['khách hàng'],
    nguonGoc: ['nguồn gốc'],
    khoHang: ['kho hàng', 'nơi xuất', 'kho'],
    ghiChu: ['ghi chú'],
  };
  // Phần thập phân của ngày Excel -> "HH:MM". Làm tròn tới GIÂY rồi bỏ phần giây: 23:59:45 trước đây bị làm tròn thành "24:00"
  // (giờ không hợp lệ, canNearDuplicates bỏ qua dòng đó nên xe cân gần nửa đêm không được cảnh báo trùng).
  function phutTuSeri(fr) {
    const m = Math.min(1439, Math.floor(Math.round(fr * 86400) / 60));
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }
  function parseDT(v, t) {
    let iso = null, time = '';
    if (typeof v === 'number') {
      iso = serialToISO(Math.floor(v));
      const fr = v - Math.floor(v);
      if (fr > 0) time = phutTuSeri(fr);
    } else if (v instanceof Date) {
      iso = toISO(v); time = String(v.getHours()).padStart(2, '0') + ':' + String(v.getMinutes()).padStart(2, '0');
    } else if (v != null) {
      const s = String(v).trim();
      iso = toISO(s.split(/\s+/)[0]);
      const m = s.match(/(\d{1,2}):(\d{2})/); if (m) time = m[1].padStart(2, '0') + ':' + m[2];
    }
    if (t != null && t !== '') {
      if (typeof t === 'number') time = phutTuSeri(t - Math.floor(t));
      else { const m = String(t).match(/(\d{1,2}):(\d{2})/); if (m) time = m[1].padStart(2, '0') + ':' + m[2]; }
    }
    return { iso, time };
  }
  // Nhận diện trạm cân từ văn bản (tên tệp / dòng tiêu đề). Từ khóa MẠNH là tên trạm; "Đà Nẵng" chỉ là từ khóa YẾU vì thường là địa chỉ
  // trụ sở trên đầu mọi biểu mẫu. Chỉ trả về một mã khi các từ khóa mạnh chỉ trỏ tới ĐÚNG MỘT trạm; mơ hồ (nhiều trạm) thì trả rỗng để hỏi
  // người dùng, thay vì lấy trạm đứng đầu danh sách (trước đây địa chỉ "Đà Nẵng" làm tệp Quế Sơn bị nhận là HAKDN rồi bị chặn nhập).
  const TRAM_MANH = [['HAKDN', /hakdn/], ['QC', /hakqn|que cuong/], ['QS', /cnhak|que son/], ['DH', /dai hiep/], ['TS', /tien sa|\bts\b/]];
  function guessTram(text) {
    const s = norm(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const manh = TRAM_MANH.filter(([, re]) => re.test(s)).map(([code]) => code);
    if (manh.length === 1) return manh[0];
    if (manh.length > 1) return '';
    return /da nang/.test(s) ? 'HAKDN' : '';
  }
  // Tên tệp là nhãn do người dùng đặt nên ưu tiên hơn dòng tiêu đề trong tệp
  function guessTramTep(fileName, title) { return guessTram(fileName || '') || guessTram(title || ''); }
  const isBoCan = (...vals) => vals.some(v => { if (v == null) return false; const s = norm(v); return /bỏ cân|bo can|^b\?|^bỏ$|^bo$|huỷ|hủy/.test(s); });

  function parseCanWorkbook(wb, XLSX, fileName) {
    const bu = ngay1904(wb);
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null, blankrows: true });
      let hdr = null, map = null;
      for (let i = 0; i < Math.min(rows.length, 25) && !hdr; i++) {
        const h = rows[i].map(norm), m = {};
        for (const [f, names] of Object.entries(CAN_COLS)) {
          let j = h.findIndex(x => names.includes(x));
          if (j < 0 && f === 'kl') j = h.findIndex(x => x.startsWith('kl') && x.includes('hàng'));
          if (j >= 0) m[f] = j;
        }
        if (m.soPhieu != null && m.kl != null && (m.ngay1 != null || m.ngay2 != null)) { hdr = i; map = m; }
      }
      if (hdr == null) continue;
      const title = rows.slice(0, hdr).map(r => r.filter(v => v != null).join(' ')).join(' ');
      const out = [], skipped = [];
      for (let i = hdr + 1; i < rows.length; i++) {
        const r = rows[i], g = f => (map[f] == null ? null : r[map[f]]);
        const first = norm(r.find(v => v != null && v !== '') || '');
        const so = g('soPhieu'), kl = toNum(g('kl'), true);
        if (laDongTong(first, so != null && String(so).trim() !== '' && norm(so) !== first)) break;
        if ((so == null || so === '') && kl == null) continue;
        const d1 = parseDT(bu(g('ngay1')), g('gio1')), d2 = parseDT(bu(g('ngay2')), g('gio2'));
        const t = {
          soPhieu: String(so == null ? '' : so).trim(), ngay1: d1.iso, gio1: d1.time, ngay2: d2.iso, gio2: d2.time,
          bienSo: g('bienSo') == null ? '' : String(g('bienSo')).trim(), can1: toNum(g('can1'), true), can2: toNum(g('can2'), true), kl,
          kieuCan: g('kieuCan') == null ? '' : String(g('kieuCan')).trim(), loaiHang: g('loaiHang') == null ? '' : String(g('loaiHang')).trim(),
          khachHang: g('khachHang') == null ? '' : String(g('khachHang')).trim(), nguonGoc: g('nguonGoc') == null ? '' : String(g('nguonGoc')).trim(),
          khoHang: g('khoHang') == null ? '' : String(g('khoHang')).trim(), ghiChu: g('ghiChu') == null ? '' : String(g('ghiChu')).trim(),
          src: { file: fileName, sheet: sn, row: i + 1 },
        };
        let why = null;
        if (isBoCan(t.bienSo, t.ghiChu, t.kieuCan)) why = 'Bỏ cân';
        else if (!t.soPhieu) why = 'Thiếu số phiếu';
        else if ((t.can1 != null && t.can2 == null) || (t.can1 == null && t.can2 != null) || !(kl > 0)) {
          if (t.can1 != null && t.can2 == null) why = 'Xe dở dang (chờ cân lần 2)';
          else why = 'KL hàng bằng 0 hoặc trống';
        }
        else if (!t.ngay1 && !t.ngay2) why = 'Không đọc được ngày cân';
        if (why) { skipped.push(Object.assign(t, { why })); continue; }
        t.nhom = t.kieuCan || t.loaiHang || '(không ghi kiểu cân)';
        out.push(t);
      }
      return { ok: true, sheet: sn, rows: out, skipped, tramGuess: guessTramTep(fileName, title), title: title.slice(0, 200) };
    }
    return { ok: false, rows: [], skipped: [] };
  }

  // ---------- CẤU HÌNH & XỬ LÝ MẪU NHẬP EXCEL TÙY CHỌN (v3.2.5) ----------
  const CANONICAL_CAN_FIELDS = [
    { key: 'tram', label: 'Trạm', required: false, note: 'Trạm cân (nếu để trống lấy theo trạm đang chọn lúc nhập)' },
    { key: 'soPhieu', label: 'Số phiếu', required: false, note: 'Giữ nguyên số 0 đầu mã phiếu' },
    { key: 'ngayGhiSo', label: 'Ngày ghi sổ', required: false, note: 'Tùy chọn. Nếu trống tự lấy Ngày cân 2 (hoặc Ngày cân 1)' },
    { key: 'ngay1', label: 'Ngày cân 1', required: true, note: 'Bắt buộc (hoặc Ngày cân chung)' },
    { key: 'ngay2', label: 'Ngày cân 2', required: false, note: 'Tùy chọn (ngày xe ra / cân lần 2)' },
    { key: 'gio', label: 'Giờ cân', required: false, note: 'Tùy chọn (giờ cân 1 hoặc giờ cân 2)' },
    { key: 'bienSo', label: 'Biển số', required: true, note: 'Bắt buộc' },
    { key: 'can1', label: 'Cân lần 1', required: false, note: 'Tổng trọng lượng xe (tự tính KL nếu có Cân 2)' },
    { key: 'can2', label: 'Cân lần 2', required: false, note: 'Tự trọng xe (tự tính KL nếu có Cân 1)' },
    { key: 'kl', label: 'KL hàng (kg)', required: false, note: 'Bắt buộc có KL hoặc cả Cân 1 + Cân 2' },
    { key: 'kieuCan', label: 'Kiểu cân', required: false, note: 'Phân loại cân (cân nhập, cân xuất...)' },
    { key: 'loaiHang', label: 'Loại hàng', required: false, note: 'Mặt hàng (Dăm keo, vỏ keo...)' },
    { key: 'khoHang', label: 'Ghi vào kho', required: false, note: 'Kho nhận / kho xuất thực tế' },
    { key: 'khachHang', label: 'Khách hàng', required: false, note: 'Đối tác / Khách hàng / Nhà cung cấp' },
    { key: 'ghiChu', label: 'Ghi chú', required: false, note: 'Ghi chú thêm' },
    { key: 'donVi', label: 'Cột đơn vị', required: false, note: 'Nhận diện kg / tấn (nếu trống dùng đơn vị dự phòng)' },
  ];

  function colLetter(c) {
    let s = '';
    let t = c;
    while (t >= 0) {
      s = String.fromCharCode((t % 26) + 65) + s;
      t = Math.floor(t / 26) - 1;
    }
    return s;
  }

  function inspectCanWorkbookStructure(wb, XLSX, opt = {}) {
    const sheetNames = wb.SheetNames || [];
    if (!sheetNames.length) return { ok: false, errorType: 'EMPTY_WORKBOOK', message: 'Tệp không có sheet nào.' };
    const sheetName = (opt.sheetName && sheetNames.includes(opt.sheetName)) ? opt.sheetName : sheetNames[0];
    const ws = wb.Sheets[sheetName];
    if (!ws) return { ok: false, errorType: 'EMPTY_SHEET', message: `Sheet "${sheetName}" không tồn tại.` };

    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) || [];
    const totalRows = rawRows.length;

    let suggestedHeaderRow = opt.headerRow || 1;
    if (!opt.headerRow) {
      for (let i = 0; i < Math.min(rawRows.length, 25); i++) {
        const r = rawRows[i] || [];
        const normTexts = r.filter(v => v != null).map(norm);
        const matches = normTexts.filter(t => Object.values(CAN_COLS).some(names => names.includes(t)) || /số\s*phiếu|mã\s*phiếu|biển\s*số|số\s*xe|ngày|thời\s*gian|khối\s*lượng|trọng\s*lượng|cân|net|tare|gross|khách\s*hàng|loại\s*hàng/i.test(t));
        if (matches.length >= 2) { suggestedHeaderRow = i + 1; break; }
      }
    }

    const hr = Math.max(0, suggestedHeaderRow - 1);
    const twoRowHeader = !!(opt.isTwoRowHeader || opt.twoRowHeader);
    const row1 = rawRows[hr] || [];
    const row2 = twoRowHeader && rawRows[hr + 1] ? rawRows[hr + 1] : [];
    let maxCols = Math.max(row1.length, row2.length);
    for (let i = 0; i < Math.min(rawRows.length, 25); i++) {
      if (rawRows[i] && rawRows[i].length > maxCols) maxCols = rawRows[i].length;
    }

    const headers = [];
    const colDetails = [];
    const startDataRow = twoRowHeader ? hr + 2 : hr + 1;

    let lastH1 = '';
    for (let c = 0; c < maxCols; c++) {
      let h1 = row1[c] != null ? String(row1[c]).trim() : '';
      let hName = '';
      if (twoRowHeader) {
        if (h1) lastH1 = h1;
        else if (lastH1 && row2[c] != null) h1 = lastH1;
        const h2 = row2[c] != null ? String(row2[c]).trim() : '';
        if (h1 && h2) hName = h1 === h2 ? h1 : `${h1} - ${h2}`;
        else hName = h1 || h2 || '';
      } else {
        hName = h1;
      }

      const letter = colLetter(c);
      const standardColName = hName || `Cột ${letter}`;
      headers.push(standardColName);

      // Lấy 2-3 giá trị mẫu từ các dòng dữ liệu bên dưới
      const samples = [];
      for (let r = startDataRow; r < Math.min(rawRows.length, startDataRow + 6); r++) {
        const val = rawRows[r] ? rawRows[r][c] : null;
        if (val != null && String(val).trim() !== '') {
          samples.push(String(val).trim());
          if (samples.length >= 2) break;
        }
      }
      const sampleStr = samples.join(', ');
      let display = `Cột ${letter}`;
      if (hName) {
        display += `: ${hName}`;
      } else {
        display += ` (Trống tiêu đề)`;
      }
      if (sampleStr) {
        display += ` [VD: ${sampleStr.length > 25 ? sampleStr.slice(0, 25) + '…' : sampleStr}]`;
      }

      colDetails.push({
        index: c,
        letter,
        header: standardColName,
        rawHeader: hName,
        display,
        sampleStr,
        samples
      });
    }

    const suggestedMapping = suggestCanMapping(headers, colDetails);

    return {
      ok: true,
      sheetNames,
      sheetName,
      totalRows,
      suggestedHeaderRow,
      headers,
      colDetails,
      suggestedMapping,
      sampleRows: rawRows.slice(0, Math.min(rawRows.length, 50))
    };
  }

  function suggestCanMapping(headers, colDetails) {
    const m = {};
    if (!Array.isArray(headers)) return m;
    const findCol = regexes => {
      // Ưu tiên theo thứ tự regex (cụ thể trước, chung sau), không theo thứ tự cột
      for (const reg of regexes) {
        for (const h of headers) {
          if (reg.test(norm(h))) return h;
        }
      }
      return '';
    };

    m.tram = findCol([/trạm\s*cân|trạm|tram\s*can|tram/i]);
    m.soPhieu = findCol([/số\s*phiếu|mã\s*phiếu|stt\s*phiếu|so\s*phieu|phiếu\s*cân/i, /số\s*ct/i]);
    m.ngayGhiSo = findCol([/ngày\s*ghi\s*sổ|ngày\s*sổ|ngày\s*hạch\s*toán|ngay\s*ghi\s*so/i]);
    m.ngay1 = findCol([/ngày\s*cân\s*1|ngày\s*cân\s*lần\s*1|ngày\s*giờ\s*cân\s*1|ngày\s*vào|thời\s*gian\s*cân\s*1|ngày\s*1/i])
      || findCol([/ngày\s*cân|ngày\s*giờ\s*cân|thời\s*gian\s*cân|ngày/i]);
    m.ngay = m.ngay1;
    m.ngay2 = findCol([/ngày\s*cân\s*2|ngày\s*cân\s*lần\s*2|ngày\s*giờ\s*cân\s*2|ngày\s*ra|thời\s*gian\s*cân\s*2|ngày\s*2/i]);
    m.gio = findCol([/giờ\s*cân|giờ\s*vào|thời\s*gian\s*giờ|giờ\s*1|giờ\s*cân\s*1|giờ/i]);
    m.bienSo = findCol([/biển\s*số|số\s*xe|bks|biển\s*kiểm\s*soát/i]);
    m.can1 = findCol([/cân\s*lần\s*1|(?<!ngày\s*|giờ\s*|thời\s*gian\s*)cân\s*1|tổng\s*trọng|xe\s*\+\s*hàng|trọng\s*lượng\s*1|gross/i]);
    m.can2 = findCol([/cân\s*lần\s*2|(?<!ngày\s*|giờ\s*|thời\s*gian\s*)cân\s*2|tự\s*trọng|xe\s*không|trọng\s*lượng\s*2|tare/i]);
    m.kl = findCol([/kl\s*hàng\s*\(kg\)|kl\s*hàng|khối\s*lượng\s*hàng|trọng\s*lượng\s*hàng|tl\s*hàng|khối\s*lượng\s*tịnh|khối\s*lượng|trọng\s*lượng|net\s*weight/i]);
    m.kieuCan = findCol([/kiểu\s*cân|loại\s*cân|hình\s*thức\s*cân/i]);
    m.loaiHang = findCol([/loại\s*hàng|tên\s*hàng|hàng\s*hóa|hàng\s*hoá|quy\s*cách/i]);
    m.khoHang = findCol([/ghi\s*vào\s*kho|ghi\s*vào|vào\s*kho|kho\s*hàng|nơi\s*xuất|kho\s*xuất|kho\s*nhận|kho/i]);
    m.kho = m.khoHang;
    m.khachHang = findCol([/khách\s*hàng|đối\s*tác|chủ\s*hàng|người\s*giao|đơn\s*vị\s*nhận/i]);
    m.ghiChu = findCol([/ghi\s*chú|diễn\s*giải|note|chú\s*thích/i]);
    m.donVi = findCol([/đơn\s*vị\s*tính|đvt|đơn\s*vị|unit/i]);

    // Nếu tiêu đề bị trống hoặc chưa tìm ra trường bắt buộc: soi thông minh theo dữ liệu mẫu (colDetails)
    if (Array.isArray(colDetails)) {
      const isTaken = colHeader => Object.values(m).includes(colHeader);

      // Soi Biển số xe
      if (!m.bienSo) {
        const c = colDetails.find(cd => !isTaken(cd.header) && cd.samples.some(v => /\b\d{2}[A-ZĐ\s\-]+[\d\.\-]+\b/i.test(v)));
        if (c) m.bienSo = c.header;
      }
      // Soi Ngày cân
      if (!m.ngay1) {
        const dateCols = colDetails.filter(cd => !isTaken(cd.header) && cd.samples.some(v => /^\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(v)));
        if (dateCols.length >= 2) {
          m.ngay1 = dateCols[0].header;
          m.ngay = m.ngay1;
          if (!m.ngay2) m.ngay2 = dateCols[1].header;
        } else if (dateCols.length === 1) {
          m.ngay1 = dateCols[0].header;
          m.ngay = m.ngay1;
        }
      }
      // Soi Giờ cân
      if (!m.gio) {
        const c = colDetails.find(cd => !isTaken(cd.header) && cd.samples.some(v => /^\d{1,2}:\d{2}(:\d{2})?$/.test(v)));
        if (c) m.gio = c.header;
      }
      // Soi Khối lượng hàng (kg, từ 500 đến 150000). Đọc số bằng toNum(v, true) như lúc nhập phiếu:
      // "12.340" / "12,340" = 12.340 kg kiểu Việt Nam, "12,34" = 12,34 (không phải kg), "1.234.567" = 1.234.567.
      if (!m.kl && (!m.can1 || !m.can2)) {
        const numCols = colDetails.filter(cd => !isTaken(cd.header) && cd.samples.some(v => {
          const n = toNum(v, true);
          return n != null && n >= 500 && n <= 150000;
        }));
        if (numCols.length === 1) {
          m.kl = numCols[0].header;
        } else if (numCols.length >= 2) {
          m.can1 = numCols[0].header;
          m.can2 = numCols[1].header;
          if (numCols[2]) m.kl = numCols[2].header;
        }
      }
      // Soi Số phiếu
      if (!m.soPhieu) {
        const c = colDetails.find(cd => !isTaken(cd.header) && cd.samples.some(v => /^0\d+|^PC[-_]|\b\d{4,8}\b/.test(v)));
        if (c) m.soPhieu = c.header;
      }
      // Soi Đơn vị
      if (!m.donVi) {
        const c = colDetails.find(cd => !isTaken(cd.header) && cd.samples.some(v => /^(kg|tấn|tan|t)$/i.test(v)));
        if (c) m.donVi = c.header;
      }
    }

    return m;
  }

  function parseCanWithTemplate(wb, XLSX, template, fileName = '') {
    if (!template) return { ok: false, errorType: 'NO_TEMPLATE', error: 'Chưa có cấu hình mẫu.', message: 'Chưa có cấu hình mẫu.' };
    const sheetNames = wb.SheetNames || [];
    if (!sheetNames.length) return { ok: false, errorType: 'EMPTY_WORKBOOK', error: 'Tệp không có dữ liệu bảng tính.', message: 'Tệp không có dữ liệu bảng tính.' };
    const sheetName = (template.sheetName && sheetNames.includes(template.sheetName)) ? template.sheetName : sheetNames[0];
    const ws = wb.Sheets[sheetName];
    if (!ws) return { ok: false, errorType: 'EMPTY_SHEET', error: `Sheet "${sheetName}" không tồn tại.`, message: `Sheet "${sheetName}" không tồn tại.` };

    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) || [];
    const hr = Math.max(0, (template.headerRow || 1) - 1);
    if (hr >= rawRows.length) return { ok: false, errorType: 'INVALID_HEADER_ROW', error: `Dòng tiêu đề (${template.headerRow}) vượt quá số dòng trong bảng (${rawRows.length}).`, message: `Dòng tiêu đề (${template.headerRow}) vượt quá số dòng trong bảng (${rawRows.length}).` };

    const twoRowHeader = !!(template.isTwoRowHeader || template.twoRowHeader);
    const row1 = rawRows[hr] || [];
    const row2 = twoRowHeader && rawRows[hr + 1] ? rawRows[hr + 1] : [];
    const maxCols = Math.max(row1.length, row2.length);

    const headers = [];
    let lastH1 = '';
    for (let c = 0; c < maxCols; c++) {
      let h1 = row1[c] != null ? String(row1[c]).trim() : '';
      if (twoRowHeader) {
        if (h1) lastH1 = h1;
        else if (lastH1 && row2[c] != null) h1 = lastH1;
        const h2 = row2[c] != null ? String(row2[c]).trim() : '';
        if (h1 && h2) headers.push(h1 === h2 ? h1 : `${h1} - ${h2}`);
        else headers.push(h1 || h2 || `Cột ${c + 1}`);
      } else {
        headers.push(h1 || `Cột ${c + 1}`);
      }
    }

    const headerIndexMap = new Map();
    const duplicateHeaders = new Set();
    headers.forEach((h, idx) => {
      const nh = norm(h);
      if (headerIndexMap.has(nh)) duplicateHeaders.add(nh);
      else headerIndexMap.set(nh, idx);

      const letKey = norm(`Cột ${colLetter(idx)}`);
      if (!headerIndexMap.has(letKey)) headerIndexMap.set(letKey, idx);
      const numKey = norm(`Cột ${idx + 1}`);
      if (!headerIndexMap.has(numKey)) headerIndexMap.set(numKey, idx);
    });

    const mapping = template.mapping || {};
    const missingHeaders = [];
    const dupMappedHeaders = [];
    const resolvedCols = {};

    for (const [field, colName] of Object.entries(mapping)) {
      if (!colName) continue;
      const ncol = norm(colName);
      if (!headerIndexMap.has(ncol)) {
        missingHeaders.push({ field, header: colName });
      } else if (duplicateHeaders.has(ncol)) {
        dupMappedHeaders.push({ field, header: colName });
      } else {
        resolvedCols[field] = headerIndexMap.get(ncol);
      }
    }

    if (missingHeaders.length > 0 || dupMappedHeaders.length > 0) {
      const msg = `Tiêu đề file không khớp với mẫu "${template.name || template.ten || 'đã chọn'}".` +
        (missingHeaders.length ? ` Thiếu cột: ${missingHeaders.map(m => m.header).join(', ')}.` : '') +
        (dupMappedHeaders.length ? ` Trùng tiêu đề cột: ${dupMappedHeaders.map(d => d.header).join(', ')}.` : '');
      return {
        ok: false,
        errorType: 'HEADER_MISMATCH',
        error: msg,
        message: msg,
        missingHeaders,
        duplicateHeaders: dupMappedHeaders,
        availableHeaders: headers
      };
    }

    // Hỗ trợ cả ngay1, ngay, ngayGio, khoHang, kho
    const colNgay1 = resolvedCols.ngay1 != null ? resolvedCols.ngay1 : (resolvedCols.ngay != null ? resolvedCols.ngay : resolvedCols.ngayGio);
    const colNgay2 = resolvedCols.ngay2 != null ? resolvedCols.ngay2 : null;
    const colNgayGhiSo = resolvedCols.ngayGhiSo != null ? resolvedCols.ngayGhiSo : null;
    const colGio = resolvedCols.gio != null ? resolvedCols.gio : (resolvedCols.gio1 != null ? resolvedCols.gio1 : null);
    const colGio2 = resolvedCols.gio2 != null ? resolvedCols.gio2 : null;
    const colKhoHang = resolvedCols.khoHang != null ? resolvedCols.khoHang : resolvedCols.kho;
    const colTram = resolvedCols.tram != null ? resolvedCols.tram : null;

    // Kiểm tra trường bắt buộc
    const hasBienSo = resolvedCols.bienSo != null;
    const hasNgay = colNgay1 != null || colNgay2 != null || colNgayGhiSo != null;
    const hasKl = resolvedCols.kl != null || (resolvedCols.can1 != null && resolvedCols.can2 != null);
    if (!hasBienSo || !hasNgay || !hasKl) {
      const msg = 'Mẫu thiếu trường bắt buộc: cần Biển số, Ngày cân (hoặc Ngày cân 1 / Ngày ghi sổ), và KL hàng (kg) (hoặc Cân 1 + Cân 2).';
      return {
        ok: false,
        errorType: 'INCOMPLETE_MAPPING',
        error: msg,
        message: msg
      };
    }

    const startRow = twoRowHeader ? hr + 2 : hr + 1;
    const getCellVal = (rIdx, cIdx) => {
      if (cIdx == null) return null;
      const ref = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
      const cell = ws[ref];
      if (!cell) return null;
      if (cell.w !== undefined && cell.w !== null && String(cell.w).trim() !== '') return cell.w;
      return cell.v !== undefined && cell.v !== null ? cell.v : null;
    };
    // Ô số / ngày: lấy GIÁ TRỊ gốc (cell.v), không lấy chữ hiển thị (cell.w). Chữ hiển thị phụ thuộc định dạng ô:
    //  - 24.525 tấn định dạng "0.000" hiện "24.525" → bị đọc như 24525 kg rồi ×1000 = 24.525.000 kg;
    //  - ngày định dạng ngắn của Excel hiện "10/1/26" (m/d/yy) → không đọc được hoặc đảo ngày/tháng.
    // Số phiếu, biển số… vẫn dùng getCellVal (giữ số 0 đầu như "0012").
    const bu = ngay1904(wb);
    const getCellSo = (rIdx, cIdx) => {
      if (cIdx == null) return null;
      const cell = ws[XLSX.utils.encode_cell({ r: rIdx, c: cIdx })];
      if (!cell) return null;
      if (typeof cell.v === 'number' || cell.v instanceof Date) return cell.v;
      return getCellVal(rIdx, cIdx);
    };
    const getCellNgay = (rIdx, cIdx) => bu(getCellSo(rIdx, cIdx));

    const out = [], skipped = [], warnings = [];
    let declaredTotalKg = null;
    const donViMacDinh = (template.fallbackUnit || template.donViMacDinh || 'kg').toLowerCase();

    for (let i = startRow; i < rawRows.length; i++) {
      const rowValues = rawRows[i];
      if (!rowValues || !rowValues.length) continue;
      const rowNum = i + 1; // 1-based Excel row
      const firstVal = rowValues.find(v => v != null && String(v).trim() !== '');
      const firstText = norm(firstVal || '');

      // Dòng tổng cộng / công bố
      const soO = getCellVal(i, resolvedCols.soPhieu);
      if (laDongTong(firstText, soO != null && String(soO).trim() !== '' && norm(soO) !== firstText)) {
        const isTan = /tấn|tan|\bt\b/i.test(donViMacDinh);
        let rawTot = resolvedCols.kl != null ? toNum(getCellSo(i, resolvedCols.kl), !isTan) : null;
        if (rawTot == null) {
          for (let c = 0; c < rowValues.length; c++) {
            const num = toNum(getCellSo(i, c), !isTan);
            if (num != null && num > 0) { rawTot = num; break; }
          }
        }
        if (rawTot != null) {
          declaredTotalKg = Math.round(rawTot * (isTan ? 1000 : 1));
        }
        break;
      }

      // Dòng ngày ký / người ký ở cuối bảng
      if (/^(người lập|thủ kho|kế toán|ban giám đốc|ngày \d{1,2} tháng \d{1,2}|xác nhận|chữ ký)/i.test(firstText)) {
        break;
      }

      // Bỏ qua dòng trống
      if (rowValues.every(v => v == null || String(v).trim() === '')) continue;

      // 1. Số phiếu: giữ nguyên số 0 đầu
      const soRaw = getCellVal(i, resolvedCols.soPhieu);
      const soPhieu = soRaw != null ? String(soRaw).trim() : '';

      // 2. Biển số
      const bsRaw = getCellVal(i, resolvedCols.bienSo);
      const bienSo = bsRaw != null ? String(bsRaw).trim() : '';

      // 3. Ngày và Giờ cân
      const d1 = parseDT(getCellNgay(i, colNgay1), getCellSo(i, colGio));
      const d2 = parseDT(getCellNgay(i, colNgay2), getCellSo(i, colGio2));
      const dGhiSo = parseDT(getCellNgay(i, colNgayGhiSo));
      const ngayGhiSoVal = dGhiSo.iso || d2.iso || d1.iso || '';

      // 4. Đơn vị tính
      const dvRaw = resolvedCols.donVi != null ? String(getCellVal(i, resolvedCols.donVi) || '').trim().toLowerCase() : '';
      let isTan = false;
      if (dvRaw) isTan = /tấn|tan|\bt\b/i.test(dvRaw);
      else isTan = /tấn|tan|\bt\b/i.test(donViMacDinh);
      const factor = isTan ? 1000 : 1;

      // 5. Khối lượng: quy tắc "1.234 = 1234 kg" chỉ áp dụng khi đơn vị là kg; đơn vị tấn đọc dấu "." / "," là thập phân rồi mới ×1000
      let can1 = resolvedCols.can1 != null ? toNum(getCellSo(i, resolvedCols.can1), !isTan) : null;
      let can2 = resolvedCols.can2 != null ? toNum(getCellSo(i, resolvedCols.can2), !isTan) : null;
      let kl = resolvedCols.kl != null ? toNum(getCellSo(i, resolvedCols.kl), !isTan) : null;

      if (can1 != null) can1 = Math.round(can1 * factor);
      if (can2 != null) can2 = Math.round(can2 * factor);
      if (kl != null) kl = Math.round(kl * factor);
      else if (can1 != null && can2 != null) kl = Math.abs(can2 - can1);

      // 6. Các trường khác
      const tramVal = colTram != null ? String(getCellVal(i, colTram) || '').trim() : '';
      const kieuCan = resolvedCols.kieuCan != null ? String(getCellVal(i, resolvedCols.kieuCan) || '').trim() : '';
      const loaiHang = resolvedCols.loaiHang != null ? String(getCellVal(i, resolvedCols.loaiHang) || '').trim() : '';
      const khachHang = resolvedCols.khachHang != null ? String(getCellVal(i, resolvedCols.khachHang) || '').trim() : '';
      const khoHang = colKhoHang != null ? String(getCellVal(i, colKhoHang) || '').trim() : (template.khoMacDinh || '');
      const ghiChu = resolvedCols.ghiChu != null ? String(getCellVal(i, resolvedCols.ghiChu) || '').trim() : '';

      const t = {
        tram: tramVal || template.tramMacDinh || '',
        soPhieu,
        bienSo,
        ngay: ngayGhiSoVal,
        ngay1: d1.iso || d2.iso || '',
        gio1: d1.time || '',
        ngay2: d2.iso || '',
        gio2: d2.time || '',
        can1,
        can2,
        kl,
        donVi: isTan ? 'tấn' : 'kg',
        kieuCan,
        loaiHang,
        khachHang,
        khoHang,
        ghiChu,
        nhom: kieuCan || loaiHang || '(không ghi kiểu cân)',
        src: { file: fileName || '', sheet: sheetName, row: rowNum },
        excelRow: rowNum
      };

      let why = null;
      if (isBoCan(bienSo, ghiChu, kieuCan)) why = 'Bỏ cân';
      else if (!bienSo) why = 'Thiếu biển số';
      // Phiếu không số trước đây được nhận rồi bị gộp: mọi dòng trống số sau dòng đầu bị bỏ qua lặng lẽ khi ghi (khóa trùng là trạm|số phiếu)
      else if (resolvedCols.soPhieu != null && !soPhieu) why = 'Thiếu số phiếu';
      else if (!t.ngay) why = 'Không đọc được ngày cân';
      else if ((can1 != null && can2 == null) || (can1 == null && can2 != null) || !(kl > 0)) {
        if (can1 != null && can2 == null) why = 'Xe dở dang (chờ cân lần 2)';
        else why = 'KL hàng bằng 0 hoặc trống';
      }

      if (why) {
        skipped.push(Object.assign(t, { why }));
        if (why !== 'Bỏ cân') warnings.push({ row: rowNum, excelRow: rowNum, why, msg: why, soPhieu, bienSo });
      } else {
        out.push(t);
      }
    }

    const totalKg = out.reduce((acc, r) => acc + (r.kl || 0), 0);
    const diffTotalKg = declaredTotalKg != null ? totalKg - declaredTotalKg : null;
    const title = rawRows.slice(0, hr).map(r => (r || []).filter(v => v != null).join(' ')).join(' ').slice(0, 200);

    return {
      ok: true,
      sheet: sheetName,
      rows: out,
      skipped,
      warnings,
      totalKg,
      declaredTotalKg,
      diffTotalKg,
      validCount: out.length,
      tramGuess: guessTramTep(fileName, title),
      title
    };
  }

  // Cảnh báo gần trùng theo biển số, kg và thời gian cân; không tự xóa lượt cân.
  function canNearDuplicates(incoming, existing) {
    const groups = new Map(), warnings = [];
    const stamp = t => {
      const useFirst = Boolean(t.ngay1 && t.gio1), useSecond = Boolean(t.ngay2 && t.gio2);
      const date = useFirst ? t.ngay1 : useSecond ? t.ngay2 : t.ngay;
      const time = useFirst ? t.gio1 : useSecond ? t.gio2 : t.gio1 || t.gio2;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(time || '')) return null;
      const d = date.split('-').map(Number), h = time.split(':').map(Number);
      if (h[0] > 23 || h[1] > 59 || (h[2] || 0) > 59) return null;
      return Date.UTC(d[0], d[1] - 1, d[2], h[0], h[1], h[2] || 0);
    };
    const add = (t, isNew) => {
      const plate = String(t.bienSo || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), at = stamp(t);
      if (!plate || at == null || !Number.isFinite(t.kl)) return;
      if (!groups.has(plate)) groups.set(plate, []);
      groups.get(plate).push({ t, at, isNew });
    };
    (existing || []).forEach(t => add(t, false)); (incoming || []).forEach(t => add(t, true));
    groups.forEach(list => {
      list.sort((a, b) => a.at - b.at);
      for (let i = 0; i < list.length; i++) {
        for (let j = i - 1; j >= 0 && list[i].at - list[j].at <= 1800000; j--) {
          const a = list[i], b = list[j];
          if (!(a.isNew || b.isNew) || (a.t.id && a.t.id === b.t.id) || Math.abs(a.t.kl - b.t.kl) > 20) continue;
          warnings.push({ now: a.isNew ? a.t : b.t, old: a.isNew ? b.t : a.t, minutes: (a.at - b.at) / 60000 });
          break;
        }
      }
    });
    return warnings;
  }

  // Kiểm tra phiếu cân đã lưu
  function canIssues(canXe) {
    const iss = [], seen = new Map();
    const tsOf = t => {
      const d = t.ngay2 || t.ngay1 || t.ngay;
      if (!d) return null;
      const g = t.gio2 || t.gio1 || '';
      const m = String(g).match(/(\d{1,2}):(\d{2})/);
      const hh = m ? +m[1] : 0, mm = m ? +m[2] : 0;
      const p = String(d).split('-');
      if (p.length !== 3) return null;
      return new Date(+p[0], +p[1] - 1, +p[2], hh, mm).getTime();
    };
    const normBs = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    for (const t of canXe) {
      if (t.can1 != null && t.can2 != null && Math.abs(Math.abs(t.can2 - t.can1) - t.kl) > 1)
        iss.push({ level: 'TRUNG_BINH', id: t.id, rule: 'CAN_KL_LECH', msg: `KL hàng ${fmt(t.kl, 0)} kg ≠ |cân 2 − cân 1| = ${fmt(Math.abs(t.can2 - t.can1), 0)} kg.` });
      if (t.trungVoi) iss.push({ level: 'TRUNG_BINH', id: t.id, rule: 'CAN_TRUNG_SO', msg: `Trùng số phiếu ${t.soPhieu} với phiếu đã nhập trước (người dùng đồng ý nhập thêm, giữ cả hai).` });
      const k = [t.tram, t.ngay, t.bienSo, t.kl].join('|');
      if (t.bienSo && seen.has(k)) iss.push({ level: 'THAP', id: t.id, rule: 'CAN_NGHI_TRUNG', msg: `Cùng ngày, cùng xe ${t.bienSo}, cùng ${fmt(t.kl, 0)} kg với phiếu ${seen.get(k).soPhieu} → kiểm tra có cân lặp không.` });
      else seen.set(k, t);
    }

    // Kiểm tra trùng nâng cao (v3.2.2): Cùng biển số xe + KL lệch <= 20kg + Thời gian <= 30 phút
    const byCar = new Map();
    for (const t of canXe) {
      const bs = normBs(t.bienSo);
      if (!bs || t.kl == null) continue;
      const ts = tsOf(t);
      if (ts == null) continue;
      if (!byCar.has(bs)) byCar.set(bs, []);
      byCar.get(bs).push({ t, ts });
    }

    const flagged30p = new Set();
    byCar.forEach(list => {
      if (list.length < 2) return;
      list.sort((a, b) => a.ts - b.ts);
      for (let i = 0; i < list.length - 1; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          const diffMs = b.ts - a.ts;
          if (diffMs > 30 * 60 * 1000) break;
          const diffKg = Math.abs((a.t.kl || 0) - (b.t.kl || 0));
          if (diffKg <= 20) {
            const diffMin = Math.round(diffMs / 60000);
            const pairKey = `${a.t.id}|${b.t.id}`;
            if (!flagged30p.has(pairKey)) {
              flagged30p.add(pairKey);
              iss.push({
                level: 'TRUNG_BINH',
                id: b.t.id,
                rule: 'CAN_TRUNG_30P',
                msg: `Nghi trùng nâng cao: xe ${b.t.bienSo} cân cách phiếu ${a.t.soPhieu} (${a.t.tram || ''}) ${diffMin} phút, KL lệch ${diffKg} kg (±20 kg).`
              });
            }
          }
        }
      }
    });

    return iss;
  }

  // Tara Check: So sánh bì xe (tự trọng) so với lịch sử các lần cân của cùng xe
  function kiemTraLechBi(bienSo, can1, can2, canXeLichSu, nguongKg = 2000) {
    if (!bienSo || !Array.isArray(canXeLichSu) || !canXeLichSu.length) return null;
    const normBs = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const targetBs = normBs(bienSo);
    if (!targetBs) return null;

    // Xác định bì của lần cân này: thông thường bì là min(can1, can2) nếu cả hai đều > 0
    let biHienTai = null;
    if (can1 != null && can2 != null && can1 > 0 && can2 > 0) {
      biHienTai = Math.min(can1, can2);
    }
    if (biHienTai == null || biHienTai <= 0) return null;

    // Tìm lịch sử bì của xe này
    const bis = [];
    for (const t of canXeLichSu) {
      if (normBs(t.bienSo) !== targetBs) continue;
      if (t.can1 != null && t.can2 != null && t.can1 > 0 && t.can2 > 0) {
        bis.push(Math.min(t.can1, t.can2));
      }
    }
    if (!bis.length) return null;

    const tbBi = Math.round(bis.reduce((a, b) => a + b, 0) / bis.length);
    const lechKg = biHienTai - tbBi;
    if (Math.abs(lechKg) >= nguongKg) {
      return {
        lech: true,
        biHienTai,
        tbBi,
        lechKg,
        soLan: bis.length,
        msg: `Bì ${fmt(biHienTai, 0)} kg lệch ${lechKg > 0 ? '+' : ''}${fmt(lechKg, 0)} kg so với TB lịch sử (${fmt(tbBi, 0)} kg qua ${bis.length} lần cân)`
      };
    }
    return null;
  }

  // Ghi phiếu cân vào kho: gom theo ngày + loại + kho + hình thức + đợt thành phiếu kho
  // map[nhom] = { loai: 'TT'|'SX'|'XK'|'CHUYEN'|'', hinhThuc, kho, khoDen, dot, doKho }
  let canSeq = 0;
  // Lượt cân đã nhập nhưng được ĐỔI SỐ (soPhieuGoc): nhập lại file cũ vẫn phải nhận ra, nếu không sẽ nhập đôi. Khớp theo trạm + số gốc + biển số + KL.
  function chiMucSoGoc(canXe) {
    const m = new Map(); (canXe || []).forEach(t => { if (t.soPhieuGoc != null) { const k = `${t.tram}|${t.soPhieuGoc}`; if (!m.has(k)) m.set(k, []); m.get(k).push(t); } });
    return m;
  }
  function daNhapDuoiSoKhac(chiMuc, tram, r) {
    const ds = chiMuc.get(`${tram}|${r.soPhieu}`); if (!ds) return null;
    return ds.find(t => cungLuotCan(t, r)) || null;
  }
  // Nhập dữ liệu trao đổi từ máy khác: bỏ phiếu cân đã có theo mã HOẶC theo trạm + số phiếu (một bên có thể đã đổi số phiếu của cùng lượt cân)
  function canXeChuaCo(hienCo, den) {
    const ids = new Set(hienCo.map(t => t.id)), keys = new Set(hienCo.map(t => khoaPhieuCan(t))), goc = chiMucSoGoc(hienCo), seen = new Set();
    return (den || []).filter(t => { if (ids.has(t.id) || seen.has(t.id) || keys.has(khoaPhieuCan(t)) || daNhapDuoiSoKhac(goc, t.tram, t)) return false; seen.add(t.id); return true; });
  }
  // Gợi ý số phiếu mới cho một lượt cân đã nhập: số hiện tại + hậu tố, tăng 2, 3… cho tới khi không trùng trong cùng trạm
  function goiYSoPhieuCan(canXe, id, hauTo) {
    const t = canXe.find(x => x.id === id); if (!t) return '';
    const dung = new Set(canXe.filter(x => x.tram === t.tram && x.id !== id).map(x => String(x.soPhieu))), ht = String(hauTo == null ? '-B' : hauTo).trim() || '-B';
    let moi = String(t.soPhieu) + ht, n = 2; while (dung.has(moi)) moi = String(t.soPhieu) + ht + (n++); return moi;
  }
  // Kế hoạch thêm hậu tố cho nhiều lượt cân đã nhập (không sửa dữ liệu): số mới = số hiện tại + hậu tố, trùng thì thêm 2, 3… Trả { plan: [{id, tram, cu, moi}], loi }.
  function keHoachDoiSoHauTo(canXe, ids, hauTo) {
    const ht = String(hauTo == null ? '' : hauTo).trim(); if (!ht) return { plan: [], loi: 'Chưa nhập hậu tố.' };
    const chon = new Set(ids), ds = canXe.filter(t => chon.has(t.id)); if (!ds.length) return { plan: [], loi: 'Chưa chọn phiếu cân nào.' };
    const dung = new Set(canXe.map(t => `${t.tram}|${t.soPhieu}`)), plan = [];
    for (const t of ds) {
      let moi = String(t.soPhieu) + ht, n = 2; while (dung.has(`${t.tram}|${moi}`)) moi = String(t.soPhieu) + ht + (n++);
      if (moi.length > 40) return { plan: [], loi: `Số phiếu ${t.soPhieu} thêm hậu tố sẽ dài hơn 40 ký tự.` };
      dung.add(`${t.tram}|${moi}`); plan.push({ id: t.id, tram: t.tram, cu: String(t.soPhieu), moi });
    }
    return { plan, loi: '' };
  }
  // Đổi số phiếu của một lượt cân đã nhập (số phiếu chỉ là mã tra cứu: MT / BDMT các phiếu kho không đổi). Số gốc giữ ở soPhieuGoc; hết cảnh báo "trùng số" (trungVoi).
  function doiSoPhieuCan(canXe, id, soMoi) {
    const t = canXe.find(x => x.id === id); if (!t) return { ok: false, loi: 'Không tìm thấy phiếu cân.' };
    const moi = String(soMoi == null ? '' : soMoi).trim(), cu = String(t.soPhieu);
    if (!moi) return { ok: false, loi: 'Chưa nhập số phiếu mới.' };
    if (moi.length > 40) return { ok: false, loi: 'Số phiếu tối đa 40 ký tự.' };
    if (moi === cu) return { ok: false, loi: 'Số phiếu mới giống số hiện tại.' };
    const trung = canXe.find(x => x.id !== id && x.tram === t.tram && String(x.soPhieu) === moi);
    if (trung) return { ok: false, loi: `Trạm ${t.tram} đã có phiếu cân số ${moi} (ngày ${trung.ngay}, ${trung.bienSo || 'không biển số'}).` };
    if (t.soPhieuGoc == null) t.soPhieuGoc = cu;
    t.soPhieu = moi; delete t.trungVoi;
    // phiếu khác từng bị đánh dấu "trùng số" với phiếu này mà nay không còn trùng nữa thì hết cờ
    canXe.forEach(x => { if (x.trungVoi && !canXe.some(y => y.id !== x.id && y.tram === x.tram && String(y.soPhieu) === String(x.soPhieu))) delete x.trungVoi; });
    return { ok: true, cu, moi };
  }
  // Đổi số phiếu cân trùng bằng cách thêm hậu tố phía sau (VD 1234 → 1234-B). keys: các số phiếu được chọn đổi; coSan: số phiếu đã có của trạm.
  // Trùng số mới (đã có, hoặc hai dòng cùng số trong file) thì thêm 2, 3… sau hậu tố. Trả bản sao các dòng (số gốc giữ ở soPhieuGoc) và danh sách đổi.
  // daCo (tuỳ chọn): các lượt cân đã có của trạm – dòng giống hệt một lượt đã có (cùng số, biển số, KL) là cùng một lần cân nên KHÔNG đổi số (để bị bỏ qua như trùng, không nhập đôi).
  function doiSoPhieuHauTo(rows, coSan, keys, hauTo, daCo) {
    const ht = String(hauTo == null ? '' : hauTo).trim(); if (!ht) throw new Error('Chưa nhập hậu tố.');
    const dung = new Set((coSan || []).map(String)); rows.forEach(r => { if (!keys.has(String(r.soPhieu))) dung.add(String(r.soPhieu)); });
    const doi = [], out = rows.map(r => {
      if (!keys.has(String(r.soPhieu))) return r;
      if ((daCo || []).some(t => String(t.soPhieu) === String(r.soPhieu) && String(t.bienSo || '') === String(r.bienSo || '') && Math.abs((t.kl || 0) - (r.kl || 0)) < 0.5)) return r;
      let moi = String(r.soPhieu) + ht, n = 2; while (dung.has(moi)) moi = String(r.soPhieu) + ht + (n++); dung.add(moi);
      doi.push({ cu: String(r.soPhieu), moi }); return Object.assign({}, r, { soPhieu: moi, soPhieuGoc: String(r.soPhieu) });
    });
    return { rows: out, doi };
  }
  // Cùng một lượt cân = cùng số phiếu + cùng khối lượng + (nếu cả hai có) cùng biển số và cùng thời điểm cân. Số phiếu bị dùng lại cho xe / giờ khác không bị coi là trùng.
  const bsKey = v => String(v == null ? '' : v).replace(/[\s.\-]/g, '').toUpperCase();
  function cungLuotCan(a, b) {
    if (Math.abs((a.kl || 0) - (b.kl || 0)) >= 0.5) return false;
    if (a.bienSo && b.bienSo && bsKey(a.bienSo) !== bsKey(b.bienSo)) return false;
    const tg = t => (t.ngay1 || t.ngay || '') + ' ' + (t.gio1 || '');
    if ((a.gio1 && b.gio1) && (tg(a) !== tg(b))) return false;
    return true;
  }
  // Khóa nhận diện một lượt cân trong trạm: theo số phiếu; phiếu KHÔNG có số thì theo ngày + giờ cân 1 + biển số + khối lượng
  // (trước đây mọi dòng trống số phiếu dồn về cùng một khóa và dòng sau bị coi là trùng / thay đổi).
  function khoaPhieuCan(t, tram) {
    const so = String(t.soPhieu == null ? '' : t.soPhieu).trim(), tr = tram == null ? t.tram : tram;
    if (so) return `${tr}|${so}`;
    return `${tr}|#${t.ngay1 || t.ngay || ''}|${t.gio1 || ''}|${bsKey(t.bienSo)}|${Math.round(Number(t.kl) || 0)}`;
  }
  function applyCanImport(st, rows, map, opts) {
    const tram = code(opts.tram), basis = opts.dateBasis === '2' ? '2' : '1';
    const soK = v => String(v == null ? '' : v).trim();
    const replaceTargetIds = opts.replaceTargetIds ? new Set(opts.replaceTargetIds) : new Set();
    const replaceSo = opts.replaceSo ? new Set([...opts.replaceSo].map(soK)) : new Set();
    const touched = new Set();
    const replacedSlips = [], acceptedReplacementNos = new Set();
    if (replaceTargetIds.size) {
      const toRemove = st.canXe.filter(t => replaceTargetIds.has(t.id));
      for (const old of toRemove) {
        replacedSlips.push(old);
        for (const p of st.phieu) {
          if (p.canIds && p.canIds.includes(old.id)) {
            p.canIds = p.canIds.filter(id => id !== old.id);
            touched.add(p);
          }
        }
      }
      st.canXe = st.canXe.filter(t => !replaceTargetIds.has(t.id));
    }
    const have = new Map(st.canXe.map(t => [khoaPhieuCan(t), t]));
    const themLanNay = new Set(); // phiếu thêm trong CHÍNH lần nhập này: dòng sau trùng số với dòng trước trong cùng tệp
    const res = { added: 0, dup: [], changed: [], trongTep: [], ignored: 0, phieuNew: [], phieuUpd: new Set(), replaced: replacedSlips.length, replacedSlips, acceptedReplacementNos };
    const chiMucGoc = chiMucSoGoc(st.canXe);
    const mk = p => `${p}-${Date.now().toString(36)}-${(canSeq++).toString(36)}_${Math.random().toString(36).slice(2, 5)}`; // bộ đếm dùng chung mọi lần nhập: hai lần nhập trong cùng một mili giây không sinh trùng mã
    for (const r of rows) {
      const key = khoaPhieuCan(r, tram), ex = have.get(key);
      const so = soK(r.soPhieu);
      const isReplace = replaceSo.has(so) && !acceptedReplacementNos.has(so);
      const same = isReplace && so && ex && st.canXe.find(t => t.tram === tram && soK(t.soPhieu) === so && cungLuotCan(t, r));
      if (same) { res.dup.push({ old: same, now: r }); continue; }
      const daCo = chiMucGoc.size ? daNhapDuoiSoKhac(chiMucGoc, tram, r) : null; // đã nhập trước đó nhưng đã đổi số phiếu
      if (daCo) { res.dup.push({ old: daCo, now: r }); continue; }
      const force = ex && opts.forceAdd && opts.forceAdd.has(soK(r.soPhieu));
      if (ex && themLanNay.has(ex) && !cungLuotCan(ex, r)) { res.trongTep.push({ old: ex, now: r }); continue; } // hai xe khác nhau cùng số phiếu trong một tệp: không ghi, báo riêng
      if (ex && !force && !isReplace) { (cungLuotCan(ex, r) ? res.dup : res.changed).push({ old: ex, now: r }); continue; }
      const ngay = opts.dateFixed || (basis === '2' ? (r.ngay2 || r.ngay1) : (r.ngay1 || r.ngay2)); // ngày ghi sổ: cân 1 / cân 2 / ngày tự chọn
      const t = Object.assign({}, r, { id: mk('CAN'), tram, ngay, phieuIds: [], importedAt: opts.at || '', importId: opts.importId || undefined, templateId: opts.templateId || undefined, templateName: opts.templateName || undefined });
      if (force) { t.trungVoi = ex.id; res.forced = (res.forced || 0) + 1; }
      if (isReplace) {
        if (ex) t.trungVoi = ex.id;
        const old = replacedSlips.find(x => soK(x.soPhieu) === so);
        for (const sibling of st.canXe) {
          if (old && sibling.trungVoi === old.id) {
            if (sibling.id === t.trungVoi) delete sibling.trungVoi;
            else sibling.trungVoi = t.id;
          }
        }
        acceptedReplacementNos.add(so);
      }
      delete t.nhom; t.nhom = r.nhom;
      st.canXe.push(t); have.set(key, t); themLanNay.add(t); res.added++;
      const m = map[r.nhom];
      if (!m || !m.loai) { t.boQua = true; res.ignored++; continue; }
      const targets = m.loai === 'CHUYEN' ? [['XK', m.kho], ['TT', m.khoDen]] : [[m.loai, m.kho]];
      const cap = [];
      for (const [loai, kho0] of targets) {
        const kho = code(kho0), ht = code(m.hinhThuc), dot = dotCode(m.dot);
        let p = st.phieu.find(p => p.nguon === 'CAN' && !p.deleted && !p.daHuy && !p.slTay && p.loai === loai && p.ngay === ngay && p.kho === kho && p.hinhThuc === ht && p.dot === dot);
        if (!p) {
          const meth = (opts.dkMethod && opts.dkMethod[kho]) || 'BQ_TT'; // mặc định như danh mục kho (BQ_TT), không phải FIFO
          const auto = ['FIFO', 'BQ_TT', 'BQ_KY'].includes(meth), theo = loai === 'XK' ? (m.doKho == null && auto ? meth : 'TAY') : (m.loai === 'CHUYEN' && auto ? 'THEO_XUAT' : 'TAY');
          p = { id: mk(loai), loai, ngay, ky: kyOf(ngay), dot, hinhThuc: ht, kho, doKho: theo === 'TAY' && m.doKho != null ? m.doKho : null, doKhoTheo: theo, mt: null, bdmt: null, klGo: null, bdmtTay: false,
            trangThai: 'THUC_TE', deleted: false, ghiChu: '', nguon: 'CAN', canIds: [], src: { sheet: 'Phiếu cân ' + tram, row: null }, version: 1, createdAt: opts.at || '' };
          st.phieu.push(p); res.phieuNew.push(p);
        } else res.phieuUpd.add(p);
        p.canIds.push(t.id); t.phieuIds.push(p.id); touched.add(p); cap.push(p);
      }
      // Phiếu chuyển kho: ghép cặp xuất ↔ nhập rõ ràng bằng pairId (chỉ khi cả hai phía chưa ghép với phiếu nào)
      if (m.loai === 'CHUYEN' && cap.length === 2) {
        const [x, n] = cap;
        if (x !== n && !x.pairId && !n.pairId) { x.pairId = n.id; n.pairId = x.id; }
      }
    }
    const byId = new Map(st.canXe.map(t => [t.id, t]));
    for (const p of touched) {
      if (!p.canIds || !p.canIds.length) {
        p.deleted = true;
        p.deletedReason = 'Thay phiếu cân cũ';
      } else {
        recalcFromCan(p, byId);
      }
    }
    res.phieuUpd = [...res.phieuUpd].filter(p => !res.phieuNew.includes(p));
    return res;
  }
  function recalcFromCan(p, byId) {
    if (p.slTay) return; // người dùng đã sửa tay số lượng
    const kg = (p.canIds || []).reduce((s, id) => s + nz((byId.get(id) || {}).kl), 0);
    const tan = r6(kg / 1000);
    if (p.loai === 'SX') p.klGo = tan;
    else { p.mt = tan; if (!p.bdmtTay) p.bdmt = p.doKho != null ? p.mt * p.doKho : null; }
  }

  // ---------- Export về đúng cấu trúc file Excel cũ ----------
  function toSheetsAOA(phieu, tieuHao) {
    const act = phieu.filter(p => !p.deleted);
    const tt = [['Ngày', 'Kỳ nhập', 'Độ khô TT', 'Nhập TT (MT)', 'Nhập TT (BDMT)', 'Đợt vét bãi ', 'Hình thức N/X', 'Kho nhập', 'Trạng thái', 'Ghi chú']];
    const xk = [['Ngày', 'Kỳ xuất', 'Đợt vét bãi trong năm', 'Độ khô XK', 'Xuất (MT)', 'Xuất (BDMT)', 'Hình thức N/X', 'Kho xuất', 'Trạng thái', 'Ghi chú']];
    const sx = [['Ngày', 'Kỳ nhập', 'Độ khô áp dụng', 'KL Gỗ keo nhập', 'Đợt vét bãi ', 'Hình thức N/X', 'Kho nhập', 'Trạng thái', 'Ghi chú']];
    const d = s => { const [y, m, dd] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
    const sorted = act.slice().sort((a, b) => a.ngay.localeCompare(b.ngay));
    for (const p of sorted) {
      const st = p.trangThai === 'KE_HOACH' ? 'Kế hoạch' : 'Thực tế';
      if (p.loai === 'TT') tt.push([d(p.ngay), p.ky, p.doKho, p.mt, effBdmt(p), p.dot, p.hinhThuc, p.kho, st, p.ghiChu || '']);
      if (p.loai === 'XK') xk.push([d(p.ngay), p.ky, p.dot, p.doKho, p.mt, effBdmt(p), p.hinhThuc, p.kho, st, p.ghiChu || '']);
      if (p.loai === 'SX') sx.push([d(p.ngay), p.ky, p.doKho, p.klGo, p.dot, p.hinhThuc, p.kho, st, p.ghiChu || '']);
    }
    const th = [['Tháng', 'Đợt vét bãi trong năm', 'Tỷ lệ tiêu hao áp dụng']].concat((tieuHao || []).map(t => [t.thang, t.dot, t.tyLe]));
    return { NL_NHAPTT: tt, NL_XUATKHO: xk, NL_NHAPSX: sx, Nhaplieu_tieuhao: th };
  }

  function fmt(x, d = 2) {
    if (x == null || isNaN(x)) return '—';
    if (Math.abs(x) < 0.5 * Math.pow(10, -d)) x = 0;
    let nf = _nf[d]; if (!nf) nf = _nf[d] = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
    return nf.format(Number(x));
  }
  const _nf = {};


  // ---------- Đọc chứng thư giám định (nội dung copy từ PDF; phần mềm không đọc file, chỉ phân tích chữ) ----------
  // Chấp nhận cả chữ bị lỗi bảng mã (TU'O'I, KH0I, AM…). Trả về các trường tìm được; trường nào không thấy là null.
  function parseChungThu(text) {
    const raw = String(text || '').replace(/\u00a0/g, ' ');
    // bản không dấu, chữ thường: chịu được cả tiếng Việt có dấu lẫn chữ lỗi bảng mã
    const t = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
    const NUM = '(\\d{1,3}(?:[.,\' ]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)';
    // đọc số: VN 20.279,64 · Anh 20,279.64 · 20279.64 · 46,6141
    // Kiểu số của cả chứng thư: VN (20.279,64) hay Anh (20,279.64). Chứng thư tiếng Việt không có số kiểu Anh thì
    // "826,470" là 826,47 (dấu phẩy thập phân), không phải 826.470.
    const soVN = (raw.match(/\d{1,3}(?:\.\d{3})+,\d+/g) || []).length, soEN = (raw.match(/\d{1,3}(?:,\d{3})+\.\d+/g) || []).length;
    const tiengViet = /\b(?:tan|khoi\s*luong|do\s*am|tuoi|chung\s*thu|giam\s*dinh)\b/i.test(t);
    const kieuSo = soVN > soEN ? 'vn' : soEN > soVN ? 'en' : tiengViet ? 'vn' : null;
    const vi = (s, kieu = kieuSo) => {
      if (s == null) return null; s = String(s).replace(/[\s']/g, '');
      const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
      let v;
      if (c >= 0 && d >= 0) v = c > d ? +s.replace(/\./g, '').replace(',', '.') : +s.replace(/,/g, '');
      else if (c >= 0 || d >= 0) {
        const sep = c >= 0 ? ',' : '.', parts = s.split(sep);
        const nghin = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && +parts[0] > 0 && parts[0] !== '0');
        // số mơ hồ "826,470" / "5.000": theo kiểu số của chứng thư (VN: phẩy = thập phân, chấm = nghìn; Anh: ngược lại)
        const thapPhan = parts.length === 2 && kieu ? (kieu === 'vn' ? sep === ',' : sep === '.') : !nghin;
        v = parts.length > 2 ? +parts.join('') : thapPhan ? +(parts[0] + '.' + parts[1]) : +parts.join('');
      } else v = +s;
      return isFinite(v) ? v : null;
    };
    // phần trăm luôn < 100: "53,399 %" là 53,399 dù chứng thư kiểu nào
    const viPT = s => { let v = vi(s); if (v != null && v >= 100) { const v2 = vi(s, /,/.test(String(s)) ? 'vn' : 'en'); if (v2 != null && v2 < 100) v = v2; } return v; };
    const grab = re => { const m = raw.match(re); return m ? m[1].trim() : null; };
    const gt = re => { const m = t.match(re); return m ? m[1].trim() : null; };
    const tau = grab(/T[eêế]n\s*t[aàâ]u\s*:\s*([^\r\n]+)/i) || gt(/(?:ten\s*tau|vessel(?:\s*name)?|name\s*of\s*vessel|m\.?v\.?\s*name)\s*[:=]\s*([^\r\n]+)/i);
    const soCT0 = grab(/\bS[^\s:\r\n]{0,3}\s*:\s*([0-9A-Z][0-9A-Z\u00b0\u00ba-]{5,}(?:\s*-\s*\d{1,3})?)/i) || gt(/(?:certificate|cert\.?|report|so)\s*(?:no\.?|number|so)?\s*[:#]\s*([0-9A-Z][0-9A-Z\/.-]{5,}(?:\s*-\s*\d{1,3})?)/i);
    const soCT = soCT0 ? soCT0.replace(/[\u00b0\u00ba]/g, '').replace(/\s*-\s*/g, '-').replace(/\s+/g, '') : null;
    const blSo = grab(/B\s*\/\s*L\s*s\S{0,2}\s*:\s*([^\s\r\n]+)/i) || gt(/\bB\s*\/\s*L\s*(?:no\.?|number|so)?\s*[:#]\s*([^\s\r\n]+)/i);
    const dmy = v => { const m = String(v || '').match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/); return m ? `${+m[1]}/${+m[2]}/${m[3]}` : null; };   // chịu được khoảng trắng chen trong ngày: "10/7 /2026"
    const ngayKT = dmy(gt(/\bden\s*ngay\s*:?\s*(\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*\d{4})/i));   // ngày kết thúc giám định (để đối chiếu ngày chứng thư)
    const ngayCT = dmy(grab(/\bNg\S{1,3}y\s*:\s*(\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*\d{4})/i) || gt(/\b(?:ngay|date)\s*:\s*(\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*\d{4})/i));
    // khối lượng ướt / khô
    let mtUot = null, klKho = null; const wets = [], dries = [];
    const donVi = (num, tail) => { const v = vi(num); return v != null && /^\s*kg\b/i.test(tail) ? v / 1000 : v; };
    for (const m of t.matchAll(new RegExp(NUM + '[ \\t]*(kg|tan|mt|ton|tonnes?|wmt|dmt|bdmt)?[ \\t]*(tuoi|uot|wet|kho|dry|bdt)\\b', 'gi'))) {
      const dry = /^(kho|dry|bdt)/i.test(m[3]) || /^(dmt|bdmt)$/i.test(m[2] || ''), v = donVi(m[1], m[2] || '');
      if (v == null || v <= 0) continue;
      if (dry) { dries.push(v); if (klKho == null) klKho = v; } else { wets.push(v); if (mtUot == null) mtUot = v; }
    }
    // chữ lỗi bảng mã (TU'O'I, KH0I…)
    for (const m of raw.matchAll(/(\d{1,3}(?:\.\d{3})*,\d+)\s*T[AÂ]N\s*(T[UƯ]|KH)/gi)) { const v = vi(m[1]); if (/^T/i.test(m[2])) { wets.push(v); if (mtUot == null) mtUot = v; } if (/^KH/i.test(m[2])) { dries.push(v); if (klKho == null) klKho = v; } }
    // dạng nhãn: "Khối lượng ướt: 20.279,64", "Dry weight: 10,826.47 MT"
    const lab = (re) => { const m = t.match(new RegExp(re + '[^0-9\\r\\n]{0,25}' + NUM + '\\s*(kg|tan|mt|ton)?', 'i')); return m ? donVi(m[m.length - 2], m[m.length - 1] || '') : null; };
    if (mtUot == null) mtUot = lab('(?:khoi\\s*luong\\s*(?:dam\\s*go\\s*keo\\s*)?(?:tuoi|uot)|wet\\s*(?:weight|mass|tonnage|quantity)|gross\\s*weight)');
    if (klKho == null) klKho = lab('(?:khoi\\s*luong\\s*(?:dam\\s*go\\s*keo\\s*)?kho|dry\\s*(?:weight|mass|tonnage|quantity)|bone\\s*dry)');
    // độ ẩm (MC% trên khối lượng ướt)
    const doAmRaw = gt(new RegExp('(?:\\bdo\\s*am|\\bam\\b|moisture(?:\\s*content)?|\\bmc\\b)[^0-9\\r\\n%]{0,18}' + NUM + '\\s*%', 'i'))
      || gt(new RegExp('\\b(?:a|o)m\\s*:\\s*' + NUM + '\\s*%', 'i'));
    const doAm = doAmRaw == null ? null : viPT(doAmRaw);
    // chữ nhận dạng từ ảnh (OCR) hay sai 1 chữ số: nhiều số ướt/khô thì chọn cặp khớp với độ ẩm
    if (doAm != null && doAm >= 0 && doAm < 100 && wets.length && dries.length) {
      let bp = null, be = 0.002;
      for (const w of wets) for (const k of dries) { const e = Math.abs(k / w - (1 - doAm / 100)); if (w > 0 && k <= w && e < be) { be = e; bp = [w, k]; } }
      if (bp) { mtUot = bp[0]; klKho = bp[1]; }
    }
    // độ khô ghi thẳng trên chứng thư (nếu có)
    const dkRaw = gt(new RegExp('(?:\\bdo\\s*kho|dry\\s*(?:matter|content|ratio|solid)s?)[^0-9\\r\\n]{0,18}' + NUM + '\\s*(%)?', 'i'));
    let doKhoGhi = null; if (dkRaw != null) { const v = viPT(dkRaw); if (v != null) doKhoGhi = v > 1 ? v / 100 : v; }
    const doKhoKho = mtUot && klKho && klKho <= mtUot ? klKho / mtUot : null;   // độ khô = KL khô ÷ KL ướt
    const doKhoAm = doAm != null && doAm >= 0 && doAm < 100 ? 1 - doAm / 100 : null;   // độ khô = 1 − MC% (MC tính trên khối lượng ướt)
    const lechLon = doKhoKho != null && doKhoAm != null && Math.abs(doKhoKho - doKhoAm) > 0.002;   // hai cách lệch nhau nhiều: nhiều khả năng đọc sai một số khối lượng
    const doKho0 = lechLon ? doKhoAm : doKhoKho != null ? doKhoKho : doKhoAm != null ? doKhoAm : doKhoGhi;
    const doKho = doKho0 == null ? null : r6(doKho0);   // độ khô lưu 6 số thập phân
    // người mua hàng (khách xuất bán): dòng đầu sau nhãn "Người mua hàng" / "Buyer"
    const muaHang = (grab(/\bmua\s*h[aà]ng\s*:\s*([^\r\n]+)/i) || gt(/\bmua\s*hang\s*:\s*([^\r\n]+)/i) || gt(/\b(?:buyer|consignee|purchaser)\s*:\s*([^\r\n]+)/i) || '').replace(/\s+/g, ' ').trim() || null;
    const lech = doKhoKho != null && doKhoAm != null ? Math.abs(doKhoKho - doKhoAm) : null;
    return { tau, soCT, blSo, ngayCT, ngayKT, muaHang, mtUot, klKho, doAm, doKho, doKhoKho, doKhoAm: doKhoAm == null ? null : r6(doKhoAm), doKhoGhi, lech, lechLon, ok: doKho != null };
  }


  // Ghép tên người mua trên chứng thư với danh mục đối tác (theo mã hoặc tên; bỏ dấu, bỏ hậu tố công ty). Trả về mã đối tác hoặc null.
  function matchDoiTac(ten, list) {
    const stop = new Set(['cong', 'ty', 'tnhh', 'co', 'ltd', 'pte', 'corp', 'corporation', 'company', 'limited', 'jsc', 'cp', 'and', 'the', 'inc', 'llc', 'nha', 'may', 'doi', 'tac']);
    const toks = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !stop.has(w));
    const t = new Set(toks(ten)); if (!t.size) return null;
    let best = null, bs = 0;
    for (const d of list || []) {
      const dt = [...new Set(toks(d.ten).concat(toks(d.ma)))]; if (!dt.length) continue;   // từ trùng (mã lặp trong tên) chỉ tính một lần: điểm luôn trong [0, 1]
      const hit = dt.filter(w => t.has(w)).length, sc = hit / dt.length;
      if (hit >= 1 && sc > bs) { bs = sc; best = d; }
    }
    return best && bs >= 0.5 ? best.ma : null;
  }

  // ---------- Báo cáo xuất bán: mỗi phiếu XB một dòng, kèm cơ cấu hàng tồn kho lúc xuất, độ khô/độ ẩm, chênh lệch, chứng thư ----------
  // Độ khô kho = độ khô TRUNG BÌNH THỜI ĐIỂM của kho ngay trước khi xuất (không dùng FIFO). BDMT kho = MT × độ khô đó.
  // Chênh lệch kho = BDMT ghi sổ (theo chứng thư) − BDMT kho: dương = giao nhiều BDMT hơn mức kho đang có theo độ khô trung bình.
  // Cơ cấu hàng tồn lúc xuất (cần resolve với cfg.snapHinhThuc chứa mã hình thức xuất bán) chỉ để truy nguồn, không dùng để tính.
  // Không có độ khô chứng thư thì KHÔNG suy ra: cột chứng thư để trống và dòng bị đánh dấu "chưa có chứng thư".
  const tauOf = p => {
    if (p.ct && p.ct.tau) return String(p.ct.tau).trim();
    for (const s of [p.ghiChu, p.thamChieu]) { const m = String(s || '').match(/T[aàâ]u\s*:?\s*([^,;\r\n]+)/i); if (m) return m[1].trim(); }
    return '';
  };
  function xuatBan(R, nhomOf, cfg0) {
    const cfg = Object.assign({}, DEFAULT_CFG, cfg0 || {}), list = R.list, ix = pairIndex(list), byId = ix.byId, rows = [];
    const clOf = new Map(); list.forEach(q => { if (q.chenhCua && isActive(q)) { if (!clOf.has(q.chenhCua)) clOf.set(q.chenhCua, []); clOf.get(q.chenhCua).push(q); } });
    for (const p of list) {
      if (!isActive(p) || p.loai !== 'XK' || p.chenhCua || nhomOf(p.hinhThuc) !== 'XUAT_BAN') continue;
      const t = (R.tb && R.tb.get(p.id)) || null, mt = p.mt || 0, bdGhi = effBdmt(p);
      const ton = (t && t.lots || []).filter(l => l.mt > 1e-9).map(l => { const n = byId.get(l.id), src = n ? ix.source(n) : null;
        return { id: l.id, soCT: n ? n.soCT : null, ngay: l.ngay || (n && n.ngay) || null, hinhThuc: l.hinhThuc || (n && n.hinhThuc) || null, kho: n ? n.kho : null, nguonKho: src ? src.kho : null, doiTac: n ? n.doiTac : null, mt: l.mt, dk: l.bd != null && l.mt > 1e-9 ? l.bd / l.mt : null, bd: l.bd, tam: !!l.tam }; });
      const tonMT = t ? t.mt : null, dkTB = t && t.dk != null ? t.dk : null, thieu = tonMT != null ? Math.max(0, mt - tonMT) : 0;
      const bdKho = dkTB != null ? mt * dkTB : null;
      const dkCT = p.dkThucTe != null ? p.dkThucTe : null, ct = p.ct || null;
      const bdCT = dkCT != null ? mt * dkCT : null;
      const chenh = bdGhi != null && bdKho != null ? bdGhi - bdKho : null;
      const canh = [];
      if (dkCT == null) canh.push({ m: 'THIEU_CT', t: 'Chưa có độ khô chứng thư – BDMT đang ghi theo cách tính kho, không phải số giao dịch.' });
      if (!p.chungThuFile) canh.push({ m: 'THIEU_FILE', t: 'Chưa đính kèm file chứng thư.' });
      if (ct && ct.mtUot != null && Math.abs(mt - ct.mtUot) > 0.5) canh.push({ m: 'LECH_MT', t: `MT phiếu cân ${fmt(mt)} khác MT ướt chứng thư ${fmt(ct.mtUot)} (chênh ${fmt(mt - ct.mtUot)}).` });
      if (dkCT != null && (dkCT < cfg.doKhoMin || dkCT > cfg.doKhoMax)) canh.push({ m: 'DK_NGOAI', t: `Độ khô chứng thư ${fmt(dkCT, 4)} ngoài khoảng cho phép ${cfg.doKhoMin}–${cfg.doKhoMax}.` });
      if (dkCT != null && dkTB != null && Math.abs(dkCT - dkTB) > cfg.dkChenhLo) canh.push({ m: 'DK_LECH_KHO', t: `Độ khô chứng thư ${fmt(dkCT, 4)} lệch độ khô trung bình kho lúc xuất ${fmt(dkTB, 4)} (${dkCT > dkTB ? '+' : ''}${fmt(dkCT - dkTB, 4)}).` });
      if (thieu > 1e-9) canh.push({ m: 'XUAT_VUOT', t: `Xuất vượt tồn kho ${fmt(thieu)} MT (kho chỉ còn ${fmt(tonMT)} MT lúc xuất).` });
      if (ton.some(l => l.tam)) canh.push({ m: 'LO_TAM', t: 'Trong kho có phiếu nhập chưa có độ khô (đang tạm tính).' });
      if (dkTB == null) canh.push({ m: 'KHONG_DK_KHO', t: 'Không xác định được độ khô trung bình của kho lúc xuất (kho chưa có hàng có độ khô).' });
      rows.push({ id: p.id, soCT: p.soCT || '', ngay: p.ngay, kho: p.kho, dot: p.dot, hinhThuc: p.hinhThuc, doiTac: p.doiTac || '', tau: tauOf(p), thamChieu: p.thamChieu || '', ghiChu: p.ghiChu || '',
        mt, dkGhi: p.doKho != null ? p.doKho : null, bdGhi, cachTinh: p.dkTheoCT ? 'THEO_CT' : p.doKhoTheo,
        dkCT, doAmCT: dkCT != null ? (1 - dkCT) * 100 : null, bdCT, ct, file: p.chungThuFile || null, fileTen: p.chungThuTen || null,
        ton, tonMT, dkTB, bdKho, thieu, chenh, cl: (clOf.get(p.id) || []).map(q => ({ id: q.id, soCT: q.soCT, loai: q.loai, bd: q.bdmt })), canDoiId: p.canDoiId || p.canDoiTcId || null, canh });
    }
    return rows.sort((a, b) => a.ngay.localeCompare(b.ngay) || String(a.soCT).localeCompare(String(b.soCT)));
  }


  // ---------- So sánh nhiều năm (hàm thuần; màn hình ở app.js, kiểm thử ở tests/ssnam.test.js) ----------
  // kql = kết quả kiểm kê (BDMT có dấu, âm = hao hụt bãi), hhc = hao hụt vận chuyển (BDMT có dấu, âm = hao). Lô lưu trữ cũ chỉ có hai số này trong d.kql / d.hhc.
  const SSN_F = ['so', 'vao', 'ra', 'nMT', 'nBD', 'xMT', 'xBD', 'kql', 'hhc'];
  const SSN_PHAN = { dkN: 1, dkX: 1, dkC: 1, tlBai: 1, tlVC: 1, tlHH: 1 }; // chỉ tiêu dạng tỷ lệ / độ khô: không tính % chênh
  const SSN_MUA = [['Xuân', 'T1–3', [0, 1, 2]], ['Hạ', 'T4–6', [3, 4, 5]], ['Thu', 'T7–9', [6, 7, 8]], ['Đông', 'T10–12', [9, 10, 11]]];
  const ssnCoSo = o => !!(o && (o.nMT || o.xMT || o.nBD || o.xBD || o.so || o.kql || o.hhc));
  function ssnGiaTri(o, chi) {
    if (!ssnCoSo(o)) return null;
    const rate = x => (o.vao > 0 ? x / o.vao * 100 : null);
    switch (chi) {
      case 'dkN': return o.nMT > 0 ? o.nBD / o.nMT : null;
      case 'dkX': return o.xMT > 0 ? o.xBD / o.xMT : null;
      case 'dkC': return o.nMT > 0 && o.xMT > 0 ? o.xBD / o.xMT - o.nBD / o.nMT : null;
      case 'hhBai': return -o.kql;
      case 'hhVC': return -o.hhc;
      case 'tlBai': return rate(-o.kql);
      case 'tlVC': return rate(-o.hhc);
      case 'tlHH': return rate(-o.kql - o.hhc);
      default: return o[chi];
    }
  }
  // nguon: [{ thang: { 'YYYY-MM': {so,vao,ra,nMT,nBD,xMT,xBD,kql?,hhc?,d?,k?:{kho:{…}}} }, lo?, daLoc? }]; daLoc = thang đã lọc kho sẵn.
  // Khi lọc kho, nguồn chưa tách theo kho (k) hoặc tách từ bản cũ chưa có hao hụt (k.hhc) bị bỏ qua và ghi tên lô vào thieu.
  function ssnGom(nguon, kho) {
    const by = {}, thieu = [];
    const add = (m, o) => {
      const y = m.slice(0, 4), k = +m.slice(5, 7); if (!o || !/^\d{4}$/.test(y) || !(k >= 1 && k <= 12)) return;
      if (!by[y]) by[y] = Array.from({ length: 12 }, () => { const z = {}; SSN_F.forEach(f => { z[f] = 0; }); return z; });
      SSN_F.forEach(f => { by[y][k - 1][f] += +(o[f] != null ? o[f] : f === 'kql' || f === 'hhc' ? (o.d || {})[f] : 0) || 0; });
    };
    (nguon || []).forEach(n => {
      const t = n.thang || {}, tach = !!kho && !n.daLoc;
      if (tach && Object.values(t).some(o => !o.k || Object.values(o.k).some(z => z.hhc === undefined))) { thieu.push(n.lo); return; }
      Object.entries(t).forEach(([m, o]) => add(m, tach ? (o.k || {})[kho] : o));
    });
    return { by, thieu };
  }
  // opt: chi, nam ([] = tất cả), tu/den (1–12), chung (chỉ tháng có số ở mọi năm đã chọn), gop ('mua' = 4 mùa xuân hạ thu đông, mặc định từng tháng)
  function ssnTinh(by, opt) {
    opt = opt || {}; const chi = opt.chi || 'nBD', dk = !!SSN_PHAN[chi];
    const nams = Object.keys(by).sort(), chon = (opt.nam && opt.nam.length ? nams.filter(n => opt.nam.includes(n)) : nams);
    const a = +opt.tu || 1, b = +opt.den || 12, tu = Math.min(a, b), den = Math.max(a, b);
    const giu = i => i + 1 >= tu && i + 1 <= den && (!opt.chung || (chon.length > 0 && chon.every(n => ssnCoSo(by[n][i]))));
    const nhom = opt.gop === 'mua' ? SSN_MUA.map((m, k) => ({ t: k + 1, ten: `${m[0]} (${m[1]})`, nhan: m[0], ms: m[2] })) : Array.from({ length: 12 }, (_, i) => ({ t: i + 1, ten: 'Tháng ' + (i + 1), nhan: 'T' + (i + 1), ms: [i] }));
    const zero = () => { const z = {}; SSN_F.forEach(f => { z[f] = 0; }); return z; };
    const rows = [], tong = chon.map(zero), gop = o => { const z = zero(); o.forEach(x => SSN_F.forEach(f => { z[f] += x[f]; })); return z; };
    nhom.forEach(g => {
      const ms = g.ms.filter(giu); if (!ms.length) return;
      const zs = chon.map((n, j) => { const z = zero(); ms.forEach(i => SSN_F.forEach(f => { z[f] += by[n][i][f]; tong[j][f] += by[n][i][f]; })); return z; });
      rows.push({ t: g.t, ten: g.ten, nhan: g.nhan, v: zs.map(z => ssnGiaTri(z, chi)), bq: chon.length >= 2 ? ssnGiaTri(gop(zs), chi) : null }); // bq = bình quân gia quyền các năm đã chọn (cộng tổng rồi mới chia)
    });
    const tongV = tong.map(t => ssnGiaTri(t, chi)), L = chon.length, tongBq = L >= 2 ? ssnGiaTri(gop(tong), chi) : null;
    const dlt = (x, y) => (x == null || y == null ? null : x - y), pct = (x, y) => (dk || x == null || y == null || !y ? null : (x - y) / Math.abs(y) * 100);
    const so = v => (L >= 2 ? [dlt(v[L - 1], v[L - 2]), pct(v[L - 1], v[L - 2])] : [null, null]);
    rows.forEach(r => { [r.d, r.p] = so(r.v); });
    const [td, tp] = so(tongV);
    return { nams, chon, rows, tong: tongV, tongBq, tongO: tong, td, tp, dk, tu, den };
  }
  // Chỉ số chính theo năm (cùng bộ lọc tháng / năm): nhập, xuất, độ khô bình quân, hao hụt bãi và vận chuyển
  const SSN_TOMTAT = [['nBD', 'Nhập (BDMT)', 'n2'], ['xBD', 'Xuất (BDMT)', 'n2'], ['dkN', 'Độ khô nhập bình quân', 'n4'], ['dkX', 'Độ khô xuất bình quân', 'n4'], ['dkC', 'Chênh độ khô (xuất − nhập)', 'n4'],
    ['hhBai', 'Hao hụt bãi (BDMT)', 'n2'], ['tlBai', 'Tỷ lệ hao hụt bãi (% nhập ngoài)', 'n2'], ['hhVC', 'Hao hụt vận chuyển (BDMT)', 'n2'], ['tlVC', 'Tỷ lệ hao hụt vận chuyển (% nhập ngoài)', 'n2'], ['tlHH', 'Tổng hao hụt (% nhập ngoài)', 'n2']];
  const sumO = a => { const z = {}; SSN_F.forEach(f => { z[f] = 0; }); a.forEach(x => SSN_F.forEach(f => { z[f] += x[f]; })); return z; };
  function ssnTomTat(by, opt) {
    const d = ssnTinh(by, Object.assign({}, opt, { gop: null })), L = d.chon.length;
    const rows = SSN_TOMTAT.map(([chi, ten, f]) => {
      const v = d.tongO.map(o => ssnGiaTri(o, chi)), x = v[L - 1], y = v[L - 2];
      return { chi, ten, f, v, bq: L >= 2 ? ssnGiaTri(sumO(d.tongO), chi) : null, d: L >= 2 && x != null && y != null ? x - y : null, p: L >= 2 && !SSN_PHAN[chi] && x != null && y != null && y ? (x - y) / Math.abs(y) * 100 : null };
    });
    return { chon: d.chon, rows };
  }
  // Hao hụt so với mức bình quân các năm đã chọn – CHỈ ĐỂ THAM KHẢO (tính tại chỗ, không tạo phiếu, không ghi vào dữ liệu đang quản lý).
  // Ước tính = nhập ngoài của năm × tỷ lệ hao hụt bình quân gia quyền; chênh > 0 là năm đó hao hụt nhiều hơn mức bình quân.
  function ssnThamKhao(by, opt) {
    const d = ssnTinh(by, Object.assign({}, opt, { gop: null })), P = sumO(d.tongO), L = d.chon.length;
    const loai = (hao, o) => { const tl = o.vao > 0 ? hao(o) / o.vao * 100 : null, bq = P.vao > 0 ? hao(P) / P.vao * 100 : null, uoc = bq != null ? o.vao * bq / 100 : null; return { hao: hao(o), tl, bq, uoc, chenh: uoc != null ? hao(o) - uoc : null }; };
    return { chon: d.chon, du: L >= 2, rows: d.chon.map((nam, j) => { const o = d.tongO[j]; return { nam, vao: o.vao, bai: loai(x => -x.kql, o), vc: loai(x => -x.hhc, o) }; }) };
  }

  // ===== Nguồn duy nhất: loại phiếu "hệ thống" (không phải nhập / xuất nghiệp vụ). Thêm loại phiếu hệ thống mới thì sửa Ở ĐÂY; ở giao diện dùng laHeThong(p). =====
  const HE_THONG_NGUON = ['CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CHUYEN_LO', 'DAO', 'DCAM'];
  const HE_THONG_HT = ['CDXB', 'CDTC', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DCAM'];
  const laHeThong = p => !!p && (HE_THONG_NGUON.includes(p.nguon) || HE_THONG_HT.includes(p.hinhThuc));
  // ============ ĐIỀU CHỈNH ÂM KHO GIỮA HAI KHO (DCAM) ============
  // Nghiệp vụ: sau mưa MT tăng, độ khô giảm → một kho âm BDMT, kho kia dương BDMT cùng một chênh quy đổi. Phiếu điều chỉnh chỉ
  // chuyển BDMT giữa hai kho (không đổi MT, không đổi tổng BDMT, không phải nhập / xuất thực tế). Gồm đúng 2 vế cùng mã chứng từ,
  // cùng ngày, cùng độ lớn, ngược dấu; ghi / sửa / hủy cả hai vế trong MỘT lần thay đổi danh sách (các hàm dưới đây thuần: nhận
  // danh sách phiếu, trả danh sách mới – nơi gọi lưu bền rồi mới báo thành công).
  const DCAM_HT = 'DCAM';
  // Điểm DUY NHẤT đổi kg ↔ tấn (lưu trữ bằng tấn): làm tròn tới gam, không cộng dồn sai số.
  // Ô kg kiểu Việt: dấu chấm là phân cách nghìn ("5.000" = 5000 kg), dấu phẩy là thập phân ("234,567" = 234,567 kg)
  const dcamKgSo = s => { s = String(s).replace(/\s/g, ''); if (!s) return NaN; if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); else if (/,/.test(s) && /\./.test(s)) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '') : s.replace(/,/g, ''); return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN; };
  const dcamTan = kg => { const n = typeof kg === 'string' ? dcamKgSo(kg) : Number(kg); return Number.isFinite(n) ? Math.round(n * 1000) / 1e6 : NaN; };
  const dcamKg = tan => Math.round(nz(tan) * 1e6) / 1e3;
  const dcamIdN = ma => 'DCAM-' + ma + '-N', dcamIdG = ma => 'DCAM-' + ma + '-G';
  const dcamNorm = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toUpperCase();
  const dcamIsVe = p => p && p.nguon === 'DCAM' && p.dcamId;
  // Mã chứng từ MỚI cho một phiếu (cấp một lần khi mở form; bấm Lưu nhiều lần / thử lại dùng lại mã này nên ra đúng một chứng từ).
  const dcamMaMoi = (now) => { const d = (now ? new Date(now) : new Date()); const p2 = x => String(x).padStart(2, '0'); return 'DCAM' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); };
  // (cũ) Mã chứng từ ổn định theo nội dung (ngày + cặp kho + chứng từ tham chiếu): bấm Lưu hai lần ra cùng một mã → không tạo cặp thứ hai.
  function dcamMa(f) { const k = [f.ngay, dcamNorm(f.khoNhan), dcamNorm(f.khoGiam), dcamNorm(f.chungTu)].join('|'); let h = 5381; for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) >>> 0; return 'DCAM' + String(f.ngay || '').replace(/-/g, '') + '-' + h.toString(36).toUpperCase(); }
  // Các vế của một chứng từ (đang hiệu lực hoặc không, theo cờ onlyActive)
  function dcamCacVe(list, ma, onlyActive) { return list.filter(p => dcamIsVe(p) && p.dcamId === ma && (!onlyActive || isActive(p))); }
  // BDMT / MT kho đến hết ngày, bỏ các vế của chứng từ `boMa` (khi sửa). list: danh sách ĐÃ resolve.
  function dcamTon(list, tieuHao, kho, den, boMa) { return tonKho(boMa ? list.filter(p => !(dcamIsVe(p) && p.dcamId === boMa)) : list, tieuHao, kho, den); }
  // Số dư theo đúng KHO + LÔ + ngày (bỏ hai vế của chứng từ boMa khi sửa): vế điều chỉnh ghi vào một lô cụ thể nên số dư phải tính theo lô đó.
  function dcamTonLo(list, tieuHao, kho, lo, den, boMa) { return tonKho(list.filter(p => p.dot === lo && !(boMa && dcamIsVe(p) && p.dcamId === boMa)), tieuHao, kho, den); }
  // Kiểm tra + xem trước. f: {ngay, khoNhan, khoGiam, loNhan, loGiam, kg, lyDo, chungTu, chenhKg (chênh đã xác nhận bằng chứng từ), ma}.
  // ctx: {daKhoa(ngay)->bool, loDong(lo)->bool, loTonTai(lo)->bool, mode:'NHAP'|'GHI_SO', sigXem (chữ ký bảng xem trước người dùng đã duyệt)}.
  // Trả {ok, errs[], warns[], review[], tan, kg, nhan:{truoc,dc,sau,mtTruoc,mtSau}, giam:{...}, sig, ma}.
  function dcamKiemTra(list, tieuHao, f, ctx) {
    ctx = ctx || {}; const errs = [], warns = [], review = [], ghiSo = ctx.mode === 'GHI_SO';
    const tan = dcamTan(f.kg), ma = f.ma || dcamMa(f);
    const bad = (code, msg) => errs.push({ code, msg });
    if (!f.ngay || !/^\d{4}-\d{2}-\d{2}$/.test(f.ngay)) bad('NGAY', 'Chưa chọn ngày ghi sổ.');
    // Nháp có thể còn thiếu kho / lô / kg (chưa biết kho đối ứng); chỉ khi ghi sổ mới bắt buộc đủ. Nháp không sinh ảnh hưởng tồn.
    if (ghiSo && (!f.khoNhan || !f.khoGiam)) bad('KHO', 'Chọn đủ kho nhận (đang âm BDMT) và kho giảm (đang dương BDMT).');
    else if (f.khoNhan && f.khoNhan === f.khoGiam) bad('KHO_TRUNG', 'Kho nhận và kho giảm phải là hai kho khác nhau.');
    if ((ghiSo || f.kg !== '' && f.kg != null) && (!Number.isFinite(tan) || !(tan > 0))) bad('KG', 'Số kg khô phải là số hữu hạn lớn hơn 0.');
    if (ghiSo) { if (!String(f.lyDo || '').trim()) bad('LY_DO', 'Chưa nhập lý do điều chỉnh.'); if (!String(f.chungTu || '').trim()) bad('CHUNG_TU', 'Chưa nhập chứng từ tham chiếu (căn cứ chênh quy đổi).'); }
    const mk = kho => ({ kho, truoc: 0, dc: 0, sau: 0, mtTruoc: 0, mtSau: 0 });
    const nhan = mk(f.khoNhan), giam = mk(f.khoGiam), nhanLo = mk(f.khoNhan), giamLo = mk(f.khoGiam); // *Lo: số dư theo kho + lô của từng vế; nhan / giam: tổng toàn kho (dòng đối chiếu)
    const okKho = f.ngay && f.khoNhan && f.khoGiam && f.khoNhan !== f.khoGiam;
    if (okKho) {
      const a = dcamTon(list, tieuHao, f.khoNhan, f.ngay, ma), b = dcamTon(list, tieuHao, f.khoGiam, f.ngay, ma), t = Number.isFinite(tan) ? tan : 0;
      nhan.truoc = r6(a.bd); nhan.dc = r6(t); nhan.sau = r6(a.bd + t); nhan.mtTruoc = nhan.mtSau = r6(a.mt);
      if (f.loNhan) { const x = dcamTonLo(list, tieuHao, f.khoNhan, f.loNhan, f.ngay, ma); Object.assign(nhanLo, { kho: f.khoNhan, lo: f.loNhan, truoc: r6(x.bd), dc: r6(t), sau: r6(x.bd + t), mtTruoc: r6(x.mt), mtSau: r6(x.mt) }); }
      if (f.loGiam) { const x = dcamTonLo(list, tieuHao, f.khoGiam, f.loGiam, f.ngay, ma); Object.assign(giamLo, { kho: f.khoGiam, lo: f.loGiam, truoc: r6(x.bd), dc: r6(-t), sau: r6(x.bd - t), mtTruoc: r6(x.mt), mtSau: r6(x.mt) }); }
      giam.truoc = r6(b.bd); giam.dc = r6(-t); giam.sau = r6(b.bd - t); giam.mtTruoc = giam.mtSau = r6(b.mt);
      // chênh đã xác nhận: do người dùng khai theo chứng từ; mặc định không vượt phần âm của kho nhận / phần dương của kho giảm
      const tran = Math.min(Math.max(0, -nhan.truoc), Math.max(0, giam.truoc)), xn = f.chenhKg != null && f.chenhKg !== '' ? dcamTan(f.chenhKg) : null;
      if (xn != null && !Number.isFinite(xn)) bad('CHENH', 'Chênh đã xác nhận phải là số.');
      const gioiHan = xn != null && Number.isFinite(xn) ? xn : tran;
      if (Number.isFinite(tan) && tan > gioiHan + 1e-9) bad('VUOT_CHENH', `Số điều chỉnh ${E_fmtKg(tan)} kg vượt chênh đã xác nhận ${E_fmtKg(gioiHan)} kg – hạ số kg hoặc bổ sung chứng từ; phiếu chưa được ghi sổ.`);
      if (Number.isFinite(tan) && f.loGiam && giamLo.sau < -1e-9) bad('GIAM_LO_AM', `Lô ${f.loGiam} của kho ${f.khoGiam} đến ngày ${f.ngay} chỉ có ${E_fmtKg(Math.max(0, giamLo.truoc))} kg khô BDMT, đang yêu cầu giảm ${E_fmtKg(tan)} kg – không lấy số dương của lô khác bù sang (tổng toàn kho còn ${E_fmtKg(giam.truoc)} kg). Phiếu chưa được ghi sổ.`);
      else if (Number.isFinite(tan) && giam.sau < -1e-9) bad('GIAM_AM', `Sau điều chỉnh kho ${f.khoGiam} sẽ âm BDMT ${E_fmtKg(-giam.sau)} kg (kho giảm chỉ có ${E_fmtKg(Math.max(0, giam.truoc))} kg) – phiếu chưa được ghi sổ.`);
      if (nhan.truoc >= 0) warns.push(`Kho nhận ${f.khoNhan} không âm BDMT tại ${f.ngay} (${E_fmtKg(nhan.truoc)} kg) – BDMT âm chỉ là gợi ý, hãy kiểm tra lại chứng từ.`);
      if (nhan.sau < -1e-9) warns.push(`Kho ${f.khoNhan} vẫn còn âm BDMT ${E_fmtKg(-nhan.sau)} kg sau điều chỉnh (điều chỉnh một phần).`);
      if (a.mt < -1e-9) warns.push(`Kho ${f.khoNhan} còn âm MT ${E_fmtKg(-a.mt)} kg – điều chỉnh BDMT không sửa được MT âm.`);
      if (b.mt < -1e-9) warns.push(`Kho ${f.khoGiam} còn âm MT ${E_fmtKg(-b.mt)} kg – điều chỉnh BDMT không sửa được MT âm.`);
      // khóa sổ / lô đóng – dừng cả chứng từ, nêu rõ kho / lô / ngày chặn
      if (ctx.daKhoa && ctx.daKhoa(f.ngay)) bad('KHOA_SO', `Ngày ${f.ngay} thuộc kỳ đã khóa sổ (chặn cả hai vế: kho ${f.khoNhan} và kho ${f.khoGiam}).`);
      [[f.khoNhan, f.loNhan, 'nhận'], [f.khoGiam, f.loGiam, 'giảm']].forEach(([k, lo, vt]) => { if (!lo && !ghiSo) return; if (!lo) bad('LO', `Chưa chọn lô cho vế ${vt} (kho ${k}).`); else { if (ctx.loTonTai && !ctx.loTonTai(lo)) bad('LO_KHONG_CO', `Lô ${lo} (vế ${vt}, kho ${k}) không tồn tại.`); else if (ctx.loDong && ctx.loDong(lo)) bad('LO_DONG', `Lô ${lo} (vế ${vt}, kho ${k}, ngày ${f.ngay}) đã đóng – mở lại lô trước khi điều chỉnh.`); } });
      // đối chiếu chênh đã xử lý
      const dx = dcamDaXuLy(list, f, ma); dx.chan.forEach(m => bad('DA_XU_LY', m)); dx.xem.forEach(m => review.push(m));
    }
    const sig = [f.ngay, f.khoNhan, f.khoGiam, f.loNhan || '', f.loGiam || '', nhan.truoc, giam.truoc, nhanLo.truoc, giamLo.truoc, nhan.mtTruoc, giam.mtTruoc, Number.isFinite(tan) ? tan : ''].join('|');
    if (ghiSo && ctx.sigXem != null && ctx.sigXem !== sig) bad('SO_DU_DOI', 'Số dư hai kho đã thay đổi so với bảng xem trước – kiểm tra lại bảng rồi xác nhận lại trước khi ghi sổ.');
    return { ok: !errs.length, errs, warns, review, tan, kg: dcamKg(tan), nhan, giam, nhanLo, giamLo, sig, ma };
  }

  // Lưu trữ lô: hai vế của một chứng từ DCAM có thể nằm ở hai lô khác nhau (dùng chung mã chứng từ, không liên kết bằng id phiếu).
  // idL: tập id phiếu thuộc phạm vi lưu trữ. Trả danh sách lỗi (rỗng nếu được): vế ngoài phạm vi, hoặc chứng từ thiếu vế / lệch trạng thái.
  function dcamKiemLuuTru(list, idL) {
    const out = [], g = new Map(); list.filter(dcamIsVe).forEach(p => { (g.get(p.dcamId) || g.set(p.dcamId, []).get(p.dcamId)).push(p); });
    const mo = vs => ['TT', 'XK'].map(l => { const v = vs.find(p => p.loai === l); return `vế ${l === 'TT' ? 'nhận' : 'giảm'} ${v ? `kho ${v.kho} lô ${v.dot}` : '(thiếu)'}`; }).join(', ');
    for (const [ma, vs] of g) {
      if (!vs.some(p => idL.has(p.id))) continue;
      const dc = dcamDoiSoatCap(list, ma); if (dc) { out.push(`Chứng từ điều chỉnh âm kho ${ma} (${mo(vs)}): ${dc}`); continue; }
      if (vs.some(p => !idL.has(p.id))) out.push(`Chứng từ điều chỉnh âm kho ${ma} (${mo(vs)}) có một vế nằm ngoài phạm vi lưu trữ – không tách riêng được; lưu trữ cả hai lô cùng lúc hoặc hủy chứng từ trước.`);
    }
    return out;
  }
  // Chốt kho / kết quả lô không ghi lại một chênh đã xử lý bằng DCAM. Nhận diện theo LIÊN KẾT chứng từ: ô "chứng từ / biên bản nguồn chênh" của chênh đang ghi
  // trùng chứng từ tham chiếu (dcamChungTu) của một DCAM còn hiệu lực trong kho / lô → chặn và nêu mã DCAM. Số kg bằng nhau CHỈ là gợi ý kiểm tra, không chặn:
  // chênh kiểm kê của chứng từ khác vẫn xử lý theo chứng từ kiểm kê. diffTan: chênh BDMT (tấn). Trả { chan, goiY, ma }.
  function dcamDoiChieuChenh(list, kho, lo, diffTan, ngayDen, nguonRef) {
    const ve = list.filter(p => dcamIsVe(p) && isActive(p) && p.kho === kho && (!lo || p.dot === lo) && (!ngayDen || p.ngay <= ngayDen));
    if (!ve.length) return { chan: null, goiY: null, ma: [] };
    const sum = a => a.reduce((x, p) => x + (p.loai === 'TT' ? 1 : -1) * nz(p.bdmt), 0), ma = a => [...new Set(a.map(p => p.dcamId))].join(', '), sg = t => `${t > 0 ? '+' : '−'}${fmt(dcamKg(Math.abs(t)), 3)} kg`;
    const ref = dcamNorm(nguonRef), lk = ref ? ve.filter(p => dcamNorm(p.dcamChungTu) === ref) : [];
    if (lk.length) return { chan: `Chênh của kho ${kho} có nguồn "${String(nguonRef).trim()}" đã được điều chỉnh bằng DCAM ${ma(lk)} (${sg(sum(lk))}) – sổ đã gồm khoản này, không ghi lại. Nếu đây là khoản chênh KHÁC, tick xác nhận "chênh khác DCAM" và ghi lý do.`, goiY: null, ma: [...new Set(lk.map(p => p.dcamId))] };
    const net = sum(ve);
    const goiY = Math.abs(net) >= 0.0005 && Math.abs(Math.abs(diffTan) - Math.abs(net)) <= 0.0005
      ? `Chênh BDMT ${fmt(dcamKg(Math.abs(diffTan)), 3)} kg của kho ${kho} bằng đúng khoản DCAM ${ma(ve)} (${sg(net)}). Đây chỉ là gợi ý kiểm tra: nếu cùng nguồn chênh, ghi chứng từ nguồn vào ô "Chứng từ / biên bản nguồn chênh" để hệ thống chặn; nếu là chênh kiểm kê của chứng từ khác thì xử lý theo chứng từ kiểm kê.` : null;
    return { chan: null, goiY, ma: [...new Set(ve.map(p => p.dcamId))] };
  }
  const dcamTrungChenh = (list, kho, lo, diffTan, ngayDen, nguonRef) => dcamDoiChieuChenh(list, kho, lo, diffTan, ngayDen, nguonRef).chan;
  // ===== Gửi báo cáo tồn ngày lên Web App: độ vênh do làm tròn =====
  // Web App nhận độ ẩm cân đối và MT thực tế (làm tròn soChuSo chữ số, hiện là 2) rồi TỰ tính lại BDMT thực tế = MT × (100 − độ ẩm) / 100.
  // Trả {doAm, bdWeb, venh}: venh = BDMT Web App tính lại − BDMT chính xác của phần mềm (tấn, âm = Web App ít hơn).
  function gbcVenhWeb(mtThucTe, bdThucTe, soChuSo) {
    const q = Math.pow(10, soChuSo == null ? 2 : soChuSo), rr = x => Math.round(x * q) / q;
    if (!(mtThucTe > 0) || bdThucTe == null) return { doAm: null, bdWeb: null, venh: 0 };
    const doAm = (1 - bdThucTe / mtThucTe) * 100, bdWeb = rr(mtThucTe) * (100 - rr(doAm)) / 100;
    return { doAm, bdWeb, venh: bdWeb - bdThucTe };
  }
  // Đối soát cặp vế theo mã chứng từ chung: trả thông báo nếu thiếu / thừa vế hoặc trạng thái hai vế không khớp, ngược lại null.
  function dcamDoiSoatCap(list, ma) {
    const vs = list.filter(p => dcamIsVe(p) && p.dcamId === ma); if (!vs.length) return null;
    const n = vs.filter(p => p.loai === 'TT'), g = vs.filter(p => p.loai === 'XK');
    if (n.length !== 1 || g.length !== 1) return `Chứng từ ${ma} có ${n.length} vế nhận và ${g.length} vế giảm (phải đúng 1 + 1) – cần đối soát chứng từ, đã dừng thao tác.`;
    const st = p => (p.trangThai || 'THUC_TE') + (p.deleted ? '/HUY' : '');
    if (st(n[0]) !== st(g[0])) return `Hai vế của chứng từ ${ma} khác trạng thái (${st(n[0])} / ${st(g[0])}) – cần đối soát chứng từ, đã dừng thao tác.`;
    return null;
  }
  // Mô tả vướng khóa sổ / lô đóng của một vế
  const dcamVuong = (v, ctx) => (ctx.daKhoa && ctx.daKhoa(v.ngay) ? `kho ${v.kho}, lô ${v.dot || '(chưa chọn)'}, ngày ${v.ngay} thuộc kỳ đã khóa sổ` : ctx.loDong && v.dot && ctx.loDong(v.dot) ? `kho ${v.kho}, lô ${v.dot}, ngày ${v.ngay}: lô đã đóng` : null);
  // Kiểm khóa cho thao tác lên chứng từ: các vế ĐANG GHI SỔ hiện có (kể cả khi chuyển sang lô khác) và các vế mới (f).
  function dcamChanKhoa(list, ma, f, ctx) {
    const out = [];
    dcamCacVe(list, ma, true).forEach(v => { const m = dcamVuong(v, ctx); if (m) out.push(`Vế hiện có – ${m}.`); });
    if (f && f.ngay) [{ kho: f.khoNhan, dot: f.loNhan }, { kho: f.khoGiam, dot: f.loGiam }].forEach(v => { if (!v.kho && !v.dot) return; const m = dcamVuong(Object.assign({ ngay: f.ngay }, v), ctx); if (m) out.push(`Vế mới – ${m}.`); });
    return out;
  }
  // Ghi / sửa chứng từ trong MỘT lần thay đổi danh sách; mọi kiểm tra bắt buộc nằm ở đây (không chỉ ở giao diện).
  // raw: danh sách phiếu gốc (ghi); resolved: danh sách đã tính (dùng cho tồn). Trả {ok, list, errs, kq}.
  function dcamGhiAnToan(raw, resolved, tieuHao, f, ma, trangThai, meta, ctx) {
    ctx = ctx || {}; const errs = [], ghiSo = trangThai === 'THUC_TE';
    if (trangThai !== 'THUC_TE' && trangThai !== 'NHAP') return { ok: false, errs: ['Trạng thái chứng từ không hợp lệ.'], list: raw };
    const dc = dcamDoiSoatCap(raw, ma); if (dc) return { ok: false, errs: [dc], list: raw };
    const cu = dcamCacVe(raw, ma, false), daGhi = cu.some(p => !p.deleted && isActive(p)), daHuy = cu.length && cu.every(p => p.deleted);
    if (daHuy) return { ok: false, errs: [`Chứng từ ${ma} đã hủy – không sửa lại; lập chứng từ mới.`], list: raw };
    if (daGhi && !ghiSo) return { ok: false, errs: [`Chứng từ ${ma} đã ghi sổ – không đưa về Nháp. Sửa bằng cập nhật chứng từ đã ghi hoặc hủy cả cặp.`], list: raw };
    if (daGhi || ghiSo) dcamChanKhoa(raw, ma, null, ctx).forEach(m => errs.push(m)); // vế mới do dcamKiemTra kiểm (khóa sổ / lô đóng kèm kho, lô, ngày) // nháp thuần túy chưa ảnh hưởng tồn nên không bị khóa chặn
    const kq = dcamKiemTra(resolved, tieuHao, Object.assign({}, f, { ma }), Object.assign({}, ctx, { mode: ghiSo ? 'GHI_SO' : 'NHAP' }));
    kq.errs.forEach(e => { if (!errs.includes(e.msg)) errs.push(e.msg); });
    if (errs.length) return { ok: false, errs, list: raw, kq };
    return { ok: true, errs: [], list: dcamGhi(raw, f, ma, trangThai, meta), kq };
  }
  // Hủy cả cặp (đánh dấu deleted): kiểm lại khóa sổ / lô đóng của CẢ HAI vế ngay trước khi ghi.
  function dcamHuyAnToan(raw, ma, lyDo, meta, ctx) {
    ctx = ctx || {}; const cu = dcamCacVe(raw, ma, false);
    if (!cu.length) return { ok: false, errs: [`Không tìm thấy chứng từ ${ma}.`], list: raw };
    const dc = dcamDoiSoatCap(raw, ma); if (dc) return { ok: false, errs: [dc], list: raw };
    if (cu.every(p => p.deleted)) return { ok: true, errs: [], list: raw, khongDoi: true };
    const errs = []; cu.forEach(v => { const m = dcamVuong(v, ctx); if (m) errs.push(`Vế ${v.loai === 'TT' ? 'nhận' : 'giảm'} – ${m}.`); });
    if (!String(lyDo || '').trim()) errs.push('Chưa nhập lý do hủy.');
    if (errs.length) return { ok: false, errs, list: raw };
    return { ok: true, errs: [], list: dcamHuy(raw, ma, lyDo, meta) };
  }
  // Xuất vượt tồn cộng dồn của MỘT lượt thay đổi (nhập phiếu cân, thay phiếu cũ…): so danh sách phiếu trước / sau.
  // Kho và ngày bị ảnh hưởng lấy từ CẢ trạng thái cũ lẫn mới của MỌI phiếu thay đổi (thêm, bớt, đổi MT / ngày / kho / loại / trạng thái):
  // phiếu nhập bị giảm, xóa, chuyển kho hoặc dời ngày cũng làm kho cũ âm dù phiếu xuất giữ nguyên. Chuỗi tồn MT theo ngày được so từ ngày sớm nhất bị tác động.
  // Trả các điểm tồn MT bị âm THÊM so với trước (chính xác tới kg): [{kho, ngay, ton (MT sau), truoc (MT trước), vuot (MT âm thêm)}].
  const KHOA_DOI = ['mt', 'klGo', 'bdmt', 'ngay', 'kho', 'loai', 'trangThai', 'deleted', 'dot', 'hinhThuc'];
  function xuatVuotCongDon(truoc, sau, tieuHao) {
    const tm = new Map(truoc.map(p => [p.id, p])), sm = new Map(sau.map(p => [p.id, p])), minNgay = new Map();
    const danh = (p, ng) => { if (!p || !isActive(p) || !p.ngay) return; if (!minNgay.has(p.kho) || p.ngay < minNgay.get(p.kho)) minNgay.set(p.kho, p.ngay); void ng; };
    for (const id of new Set([...tm.keys(), ...sm.keys()])) {
      const o = tm.get(id), n = sm.get(id);
      if (o && n && KHOA_DOI.every(k => o[k] === n[k]) && Math.abs(nz(o.mt) - nz(n.mt)) < 1e-12) continue;
      danh(o); danh(n);
    }
    const out = [], ser = (L, kho) => { const s0 = runningBalance(L.filter(p => p.kho === kho), tieuHao)[0]; return s0 ? s0.series : []; };
    const at = (a, ng) => { let v = 0; for (const x of a) { if (x.ngay <= ng) v = x.mt; else break; } return v; };
    for (const [kho, d0] of minNgay) {
      const a = ser(truoc, kho), b = ser(sau, kho), days = [...new Set([...a, ...b].map(x => x.ngay))].filter(d => d >= d0).sort();
      for (const d of days) { const t = at(a, d), n = at(b, d); if (!(n < -0.0005)) continue; const them = Math.min(t, 0) - n; if (them > 0.0005) { out.push({ kho, ngay: d, ton: n, truoc: t, vuot: them }); break; } }
    }
    return out;
  }
  function E_fmtKg(t) { return fmt(dcamKg(t), 3); }
  // Chênh đã được xử lý trước đó: cùng chứng từ tham chiếu đã có phiếu điều chỉnh hiệu lực → chặn; cùng cặp kho cùng ngày → báo xem xét.
  function dcamDaXuLy(list, f, boMa) {
    const chan = [], xem = [], ct = dcamNorm(f.chungTu), seen = new Set();
    for (const p of list) {
      if (!dcamIsVe(p) || !isActive(p) || p.dcamId === boMa || seen.has(p.dcamId)) continue; seen.add(p.dcamId);
      const n = list.find(q => q.id === dcamIdN(p.dcamId)) || p;
      if (ct && dcamNorm(p.dcamChungTu) === ct) chan.push(`Chứng từ "${f.chungTu}" đã được điều chỉnh bằng phiếu ${p.dcamId} (${p.ngay}, ${fmt(dcamKg(p.bdmt), 3)} kg) – không điều chỉnh lần hai cho cùng chênh lệch.`);
      else if (n.ngay === f.ngay && ((dcamIsVe(n) && ([f.khoNhan, f.khoGiam].includes(n.kho)))) ) xem.push(`Đã có phiếu điều chỉnh ${p.dcamId} cùng ngày ${p.ngay} liên quan kho ${p.kho} (${fmt(dcamKg(p.bdmt), 3)} kg) – xem đã trùng chênh lệch chưa.`);
    }
    list.forEach(p => { if (p.chotKho && isActive(p) && p.ngay >= (f.ngay || '') && [f.khoNhan, f.khoGiam].includes(p.kho)) { const m = `Kho ${p.kho} có chốt kho / kết quả lô từ ${p.ngay} – kiểm tra chênh này chưa được xử lý ở chốt kho.`; if (!xem.includes(m)) xem.push(m); } else if (p.nguon === 'KQL' && isActive(p) && p.ngay >= (f.ngay || '') && [f.khoNhan, f.khoGiam].includes(p.kho)) { const m = `Kho ${p.kho} có kết quả lô ${p.dot} (${p.ngay}) – kiểm tra chênh BDMT chưa được tính ở kiểm kê.`; if (!xem.includes(m)) xem.push(m); } });
    return { chan, xem };
  }
  // Dựng hai vế. trangThai: 'THUC_TE' (ghi sổ) hoặc 'NHAP' (nháp – không ảnh hưởng tồn).
  function dcamDungVe(f, ma, trangThai, meta) {
    const tan = dcamTan(f.kg), m = meta || {};
    const base = { ngay: f.ngay, ky: kyOf(f.ngay), hinhThuc: DCAM_HT, nguon: 'DCAM', mt: 0, doKho: null, bdmt: tan, bdmtTay: true, doKhoTheo: 'TAY', trangThai, deleted: false,
      dcamId: ma, dcamLyDo: f.lyDo || '', dcamChungTu: f.chungTu || '', dcamChenhKg: f.chenhKg != null && f.chenhKg !== '' ? dcamKg(dcamTan(f.chenhKg)) : null, soCT: ma,
      ghiChu: `Điều chỉnh âm kho ${ma}: ${f.khoGiam} → ${f.khoNhan} ${fmt(dcamKg(tan), 3)} kg khô. Lý do: ${f.lyDo || ''}. Chứng từ: ${f.chungTu || ''}`, createdAt: m.at || '', createdBy: m.by || '', version: 1 };
    return [Object.assign({ id: dcamIdN(ma), loai: 'TT', kho: f.khoNhan, dot: f.loNhan, dcamVe: 'NHAN' }, base), Object.assign({ id: dcamIdG(ma), loai: 'XK', kho: f.khoGiam, dot: f.loGiam, dcamVe: 'GIAM' }, base)];
  }
  // Ghi (hoặc ghi lại) cả hai vế vào danh sách: thay thế theo id cố định → gọi lại cùng nội dung KHÔNG tạo thêm phiếu.
  function dcamGhi(list, f, ma, trangThai, meta) {
    const ve = dcamDungVe(f, ma, trangThai, meta), ids = new Set(ve.map(v => v.id));
    const cu = list.filter(p => ids.has(p.id)); ve.forEach(v => { const o = cu.find(c => c.id === v.id); if (o) { v.createdAt = o.createdAt || v.createdAt; v.createdBy = o.createdBy || v.createdBy; v.version = (o.version || 1) + 1; } });
    return list.filter(p => !ids.has(p.id)).concat(ve);
  }
  // Hủy cả hai vế (đánh dấu deleted – giữ vết); gọi lại là không đổi.
  function dcamHuy(list, ma, lyDo, meta) {
    const m = meta || {};
    return list.map(p => dcamIsVe(p) && p.dcamId === ma && !p.deleted ? Object.assign({}, p, { deleted: true, dcamHuyLyDo: lyDo || '', dcamHuyBoi: m.by || '', dcamHuyLuc: m.at || '', version: (p.version || 1) + 1 }) : p);
  }
  // Toàn vẹn: mỗi chứng từ đang hiệu lực phải có đúng 2 vế cùng ngày, cùng độ lớn, ngược dấu, khác kho, MT = 0.
  function dcamToanVen(list) {
    const out = [], g = new Map();
    list.filter(p => dcamIsVe(p) && !p.deleted).forEach(p => { (g.get(p.dcamId) || g.set(p.dcamId, []).get(p.dcamId)).push(p); });
    for (const [ma, vs] of g) {
      const n = vs.filter(p => p.loai === 'TT'), x = vs.filter(p => p.loai === 'XK');
      if (vs.every(p => !isActive(p))) { if (n.length > 1 || x.length > 1) out.push({ ma, id: vs[0].id, msg: `Nháp ${ma} có ${n.length} vế nhập và ${x.length} vế xuất.` }); continue; } // nháp: không ảnh hưởng tồn
      if (n.length !== 1 || x.length !== 1) { out.push({ ma, id: vs[0].id, msg: `Chứng từ điều chỉnh âm kho ${ma} có ${n.length} vế nhập và ${x.length} vế xuất (phải đúng 1 + 1).` }); continue; }
      const a = n[0], b = x[0];
      if (isActive(a) !== isActive(b)) out.push({ ma, id: a.id, msg: `Hai vế của ${ma} khác trạng thái (một vế ghi sổ, một vế chưa).` });
      if (a.ngay !== b.ngay) out.push({ ma, id: a.id, msg: `Hai vế của ${ma} khác ngày (${a.ngay} / ${b.ngay}).` });
      if (Math.abs(nz(a.bdmt) - nz(b.bdmt)) > 1e-9) out.push({ ma, id: a.id, msg: `Hai vế của ${ma} lệch độ lớn (${fmt(dcamKg(a.bdmt), 3)} / ${fmt(dcamKg(b.bdmt), 3)} kg).` });
      if (a.kho === b.kho) out.push({ ma, id: a.id, msg: `Hai vế của ${ma} cùng một kho ${a.kho}.` });
      if (nz(a.mt) !== 0 || nz(b.mt) !== 0) out.push({ ma, id: a.id, msg: `Phiếu điều chỉnh ${ma} có MT khác 0 (chỉ được đổi BDMT).` });
    }
    return out;
  }
  // Đánh giá sức khỏe và đề xuất đóng lô tự động (Smart Lot Health & Auto-Closure Assistant)
  function danhGiaSucKhoeLo(list, tieuHao, danhMucLo, opt = {}) {
    const nguongTonMT = opt.nguongTonMT ?? 5; // MT tồn còn lại < 5 tấn coi như đã vét bãi
    const ngayChoKhongNhap = opt.ngayCho ?? 5; // không nhập thêm trong 5 ngày
    const ngayQuaHan = opt.ngayQuaHan ?? 30; // 30 ngày không phát sinh phiếu nhập coi như lô quá hạn
    const thm = thMap(tieuHao);
    const mo = (danhMucLo || []).filter(l => l.trangThai !== 'DONG' && l.trangThai !== 'KIEM_KE');
    const out = [];

    for (const lo of mo) {
      const ps = list.filter(p => isActive(p) && p.dot === lo.ma);
      if (!ps.length) continue;

      let tongNhapMT = 0, tongXuatMT = 0, tonMT = 0, tonBD = 0;
      const tonTheoKho = new Map();
      let thieuSoLieu = false;
      let ngayNhapCuoi = null, ngayXuatCuoi = null;

      for (const p of ps) {
        const c = calc(p, thm);
        const thieuBd = p.loai === 'SX' ? p.klGo > 0 && p.doKho == null
          : p.mt !== 0 && effBdmt(p) == null;
        if (c.thieuTieuHao || thieuBd) thieuSoLieu = true;
        let nMT = c.nMT + c.sMT, xMT = c.xMT;
        if (p.loai === 'SX' && c.thieuTieuHao && (p.klGo || p.mt)) {
          nMT = nz(p.klGo || p.mt);
        }
        tongNhapMT += nMT;
        tongXuatMT += xMT;
        tonMT += nMT - xMT;
        const bd = c.nBD + c.sBD - c.xBD;
        tonBD += bd;
        const ton = tonTheoKho.get(p.kho) || { mt: 0, bd: 0 };
        ton.mt += nMT - xMT;
        ton.bd += bd;
        tonTheoKho.set(p.kho, ton);

        if (nMT > 0) {
          if (!ngayNhapCuoi || p.ngay > ngayNhapCuoi) ngayNhapCuoi = p.ngay;
        }
        if (xMT > 0) {
          if (!ngayXuatCuoi || p.ngay > ngayXuatCuoi) ngayXuatCuoi = p.ngay;
        }
      }

      const today = opt.today || opt.ngayHienTai || (new Date()).toISOString().slice(0, 10);
      const diffDays = (d1, d2) => Math.round((Date.parse(d2) - Date.parse(d1)) / 864e5);
      const ngayKhongNhap = ngayNhapCuoi ? diffDays(ngayNhapCuoi, today) : 999;

      let deXuatDong = false;
      let lyDoDeXuat = '';
      let quaHanNhap = false;

      // Kiểm tra riêng từng kho để số dương ở kho khác không che mất tồn âm.
      const coKhoAm = [...tonTheoKho.values()].some(t => t.mt < -1e-6 || t.bd < -1e-6);
      if (!thieuSoLieu && !coKhoAm && tongNhapMT > 10 && tonMT < nguongTonMT && ngayKhongNhap >= ngayChoKhongNhap) {
        deXuatDong = true;
        lyDoDeXuat = `Lô ${lo.ma} còn ${fmt(tonMT, 2)} MT / ${fmt(tonBD, 2)} BDMT theo sổ và không nhập mới ${ngayKhongNhap} ngày. Nên kiểm kê thực tế trước khi đóng lô.`;
      }

      // Lô quá hạn sản xuất: không còn nhập gỗ/sản xuất > 30 ngày nhưng vẫn còn mở
      if (tongNhapMT > 10 && ngayKhongNhap >= ngayQuaHan) {
        quaHanNhap = true;
      }

      out.push({
        ma: lo.ma,
        dot: lo.ma,
        ngayMo: lo.ngayMo,
        tongNhapMT: r2(tongNhapMT),
        tongXuatMT: r2(tongXuatMT),
        tonMT: r2(tonMT),
        tonBD: r2(tonBD),
        ngayNhapCuoi,
        ngayXuatCuoi,
        ngayKhongNhap,
        deXuatDong,
        deXuatDongLo: deXuatDong,
        lyDoDeXuat,
        lyDo: deXuatDong ? 'vet_bai' : '',
        quaHanNhap,
        canhBaoLau: quaHanNhap
      });
    }

    return out;
  }

  // Báo cáo dòng chảy hàng hóa (Material Flow / Sankey Model)
  function dongChayHangHoa(list, tieuHao, opt = {}) {
    const thm = thMap(tieuHao);
    const filterDot = opt.dot || null;
    const fromDate = opt.from || null;
    const toDate = opt.to || null;

    let goNhap = 0; // Gỗ keo nguyên liệu nhập
    let haoBai = 0; // Tiêu hao tại bãi gỗ
    let damSanXuatMT = 0, damSanXuatBD = 0; // Dăm keo sản xuất ra
    let ttNhaMayDenCangMT = 0, ttNhaMayDenCangBD = 0; // Xuất trung chuyển từ nhà máy đi cảng (TS/DQ)
    let haoVanChuyenBD = 0; // Hao hụt vận chuyển / bốc xếp
    let haoVanChuyenMT = 0;
    let xuatBanTauMT = 0, xuatBanTauBD = 0; // Xuất bán xuống tàu
    let tonKhoNhaMayMT = 0, tonKhoNhaMayBD = 0;
    let tonKhoCangMT = 0, tonKhoCangBD = 0;

    const cfg = Object.assign({}, DEFAULT_CFG, opt.cfg || {});
    // hình thức chuyển kho theo cấu hình (thêm mã cũ 'TC' của dữ liệu trước đây); kho cảng = kho xuất bán theo cấu hình, chỉ dò theo tên kho khi chưa cấu hình kho xuất bán
    const chuyen = new Set([...(cfg.chuyenCodes || []), 'TC']);
    const khoXB = cfg.khoXuatBan && cfg.khoXuatBan.length ? new Set(cfg.khoXuatBan) : null;
    // thứ tự: kho nhà máy (cấu hình) → kho xuất bán / kho trung chuyển (cấu hình) → danh sách kho cảng truyền vào (danh mục) → đoán theo tên kho
    // cfg.khoCang: mọi kho trung chuyển / đối tác trong danh mục, KỂ CẢ kho đã ngừng dùng — tồn và phiếu cũ ở kho cảng
    // đã ngừng vẫn là hàng ở cảng, không được cộng sang tồn nhà máy.
    const dsCang = [...(opt.khoCang || []), ...(cfg.khoCang || [])];
    const khoCangDM = dsCang.length ? new Set(dsCang) : null;
    const laCang = k => {
      if (k && k === cfg.khoNhaMay) return false;
      if ((khoXB && khoXB.has(k)) || (k && k === cfg.khoTrungChuyen) || (khoCangDM && khoCangDM.has(k))) return true;
      if (khoXB || khoCangDM) return false;
      return /TS|DQ|CANG|TIENSA|DUNGQUAT/i.test(k || '');
    };
    const inRange = p => isActive(p) && (!filterDot || p.dot === filterDot) && (!fromDate || p.ngay >= fromDate) && (!toDate || p.ngay <= toDate);
    // phiếu đã hủy bằng phiếu đảo và chính phiếu đảo không phải lưu lượng hàng hóa: bỏ cả cặp
    const daDao = new Set(list.filter(p => isActive(p) && p.nguon === 'DAO' && p.daoCua).map(p => p.daoCua));
    const act = list.filter(p => inRange(p) && p.nguon !== 'DAO' && !daDao.has(p.id));

    for (const p of act) {
      const c = calc(p, thm);
      if (p.loai === 'SX') {
        goNhap += p.klGo || 0;
        const th = thm.get(`${p.ky}|${p.dot}`) || 0;
        haoBai += (p.klGo || 0) * th;
        damSanXuatMT += c.sMT;
        damSanXuatBD += c.sBD;
      }
      if (p.loai === 'XK') {
        if (chuyen.has(p.hinhThuc)) {
          if (!laCang(p.kho)) { ttNhaMayDenCangMT += p.mt || 0; ttNhaMayDenCangBD += c.xBD; } // chuyển giữa hai kho cảng: không phải luồng nhà máy → cảng, cũng không phải xuất tàu
        } else if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') {
          haoVanChuyenMT += c.xMT;
          haoVanChuyenBD += c.xBD;
        } else if (['CDXB', 'CDTC', 'CL', 'DGL', 'DCAM', 'KQL'].includes(p.hinhThuc)) {
          // phiếu cân đối / điều chỉnh (CDXB khớp nhầm /XB/ trước đây) là bút toán điều chỉnh, không phải hàng xuất lên tàu
        } else if (['XK_TAU', 'XB', 'XUAT_TAU'].includes(p.hinhThuc) || /TAU|XUAT_BAN|XB/i.test(p.hinhThuc || '') || (p.doiTac && !(p.hinhThuc || '').startsWith('MUON'))) {
          xuatBanTauMT += p.mt || 0;
          xuatBanTauBD += c.xBD;
        }
      }
      const isCang = laCang(p.kho);
      const netMT = (c.nMT + c.sMT) - c.xMT;
      const netBD = (c.nBD + c.sBD) - c.xBD;
      if (isCang) {
        tonKhoCangMT += netMT;
        tonKhoCangBD += netBD;
      } else {
        tonKhoNhaMayMT += netMT;
        tonKhoNhaMayBD += netBD;
      }
    }

    // Xây dựng các node và link cho Sankey / Flow diagram
    const nodes = [
      { id: 'GO_KEO', name: 'Gỗ keo nguyên liệu' },
      { id: 'HAO_BAI', name: 'Tiêu hao bãi gỗ' },
      { id: 'SAN_XUAT', name: 'Chế biến dăm keo' },
      { id: 'KHO_NM', name: 'Kho Dăm Nhà Máy' },
      { id: 'TRUNG_CHUYEN', name: 'Vận chuyển / Trung chuyển' },
      { id: 'HAO_VC', name: 'Hao hụt bốc xếp & VC' },
      { id: 'KHO_CANG', name: 'Kho Cảng (Tiên Sa / Dung Quất)' },
      { id: 'XUAT_TAU', name: 'Xuất bán tàu xuất khẩu' }
    ];

    const links = [
      { from: 'GO_KEO', to: 'SAN_XUAT', valueMT: r2(damSanXuatMT), valueBD: r2(damSanXuatBD), label: 'Sản xuất dăm' },
      { from: 'GO_KEO', to: 'HAO_BAI', valueMT: r2(haoBai), valueBD: r2(haoBai * 0.5), label: 'Tiêu hao bãi' },
      { from: 'SAN_XUAT', to: 'KHO_NM', valueMT: r2(damSanXuatMT), valueBD: r2(damSanXuatBD), label: 'Nhập kho NM' },
      { from: 'KHO_NM', to: 'TRUNG_CHUYEN', valueMT: r2(ttNhaMayDenCangMT), valueBD: r2(ttNhaMayDenCangBD), label: 'Trung chuyển cảng' },
      { from: 'TRUNG_CHUYEN', to: 'HAO_VC', valueMT: r2(haoVanChuyenMT), valueBD: r2(haoVanChuyenBD), label: 'Hao hụt vận chuyển' },
      { from: 'TRUNG_CHUYEN', to: 'KHO_CANG', valueMT: r2(ttNhaMayDenCangMT), valueBD: r2(Math.max(0, ttNhaMayDenCangBD - haoVanChuyenBD)), label: 'Đến kho Cảng' },
      { from: 'KHO_CANG', to: 'XUAT_TAU', valueMT: r2(xuatBanTauMT), valueBD: r2(xuatBanTauBD), label: 'Xuất lên tàu' }
    ].filter(l => l.valueMT > 0 || l.valueBD > 0);

    return {
      summary: {
        goNhap: r2(goNhap),
        haoBai: r2(haoBai),
        damSanXuatMT: r2(damSanXuatMT),
        damSanXuatBD: r2(damSanXuatBD),
        ttNhaMayDenCangMT: r2(ttNhaMayDenCangMT),
        ttNhaMayDenCangBD: r2(ttNhaMayDenCangBD),
        haoVanChuyenBD: r2(haoVanChuyenBD),
        xuatBanTauMT: r2(xuatBanTauMT),
        xuatBanTauBD: r2(xuatBanTauBD),
        tonKhoNhaMayMT: r2(tonKhoNhaMayMT),
        tonKhoNhaMayBD: r2(tonKhoNhaMayBD),
        tonKhoCangMT: r2(tonKhoCangMT),
        tonKhoCangBD: r2(tonKhoCangBD)
      },
      nodes,
      links
    };
  }

  // Radar đối soát 3 chiều: Phiếu cân <-> Sổ kho <-> Web App
  function radarDoiSoat3Ben(canXe, phieuKho, dongBoLichSu = [], opt = {}) {
    const slips = (canXe || []).filter(c => !c.boQua && !c.deleted);
    const slipIds = new Set(slips.map(c => c.id).filter(Boolean));
    const reverseLinks = new Map();
    for (const slip of slips) {
      if (!slip.id) continue;
      for (const id of slip.phieuIds || []) {
        if (!reverseLinks.has(id)) reverseLinks.set(id, new Set());
        reverseLinks.get(id).add(slip.id);
      }
    }

    const ledger = [];
    const ledgerDate = new Map(), liveLedgerIds = new Set();
    for (const p of phieuKho || []) {
      if (!isActive(p) || p.daHuy || p.nguon === 'DAO' || !p.ngay) continue;
      const links = new Set([...(p.canIds || []), ...(reverseLinks.get(p.id) || [])]);
      const ids = [...links].filter(id => slipIds.has(id)).sort();
      if (!ids.length) continue;
      if (p.id) liveLedgerIds.add(p.id);
      for (const id of ids) {
        if (!ledgerDate.has(id)) ledgerDate.set(id, p.ngay);
      }
      const mt = nz(p.loai === 'SX' ? p.klGo ?? p.mt : p.mt);
      const pairedKey = JSON.stringify([p.ngay, p.dot, p.hinhThuc, ids, r6(mt)]);
      ledger.push({ p, mt, pairedKey });
    }

    const outboundCount = new Map();
    for (const { p, pairedKey } of ledger) {
      if (p.loai === 'XK') outboundCount.set(pairedKey, (outboundCount.get(pairedKey) || 0) + 1);
    }

    const rows = new Map();
    const forDate = ngay => {
      if (!rows.has(ngay)) rows.set(ngay, { canCount: 0, canKg: 0, khoCount: 0, khoNhapMT: 0, khoXuatMT: 0, thieuLienKet: false });
      return rows.get(ngay);
    };
    for (const slip of slips) {
      const ngay = slip.ngay || ledgerDate.get(slip.id) || slip.ngay1 || slip.ngay2;
      if (!ngay) continue;
      const r = forDate(ngay);
      r.canCount++;
      r.canKg += nz(slip.kl);
      if (!ledgerDate.has(slip.id) || (slip.phieuIds || []).some(id => !liveLedgerIds.has(id))) r.thieuLienKet = true;
    }
    for (const { p, mt, pairedKey } of ledger) {
      const outbound = outboundCount.get(pairedKey) || 0;
      if (p.loai === 'TT' && outbound) {
        outboundCount.set(pairedKey, outbound - 1);
        continue;
      }
      const r = forDate(p.ngay);
      r.khoCount++;
      if (p.loai === 'XK') r.khoXuatMT += mt;
      else r.khoNhapMT += mt;
    }

    const webByDate = new Map();
    for (const web of dongBoLichSu || []) {
      if (!web.ngay) continue;
      forDate(web.ngay);
      webByDate.set(web.ngay, web);
    }
    const labels = {
      LECH_CAN: 'Lệch cân/kho',
      CHUA_GUI_WEB: 'Chưa gửi Web',
      CHUA_XAC_NHAN_WEB: 'Chưa xác nhận lưu Web',
      CHUA_DOI_CHIEU_WEB: 'Chưa đối chiếu bản gửi',
      LECH_WEB: 'Sổ đã đổi so với bản gửi',
      KHOP_BAN_GUI: 'Khớp bản gửi đã xác nhận',
    };
    const matrix = [...rows.keys()].sort().reverse().map(ngay => {
      const { canCount, canKg, khoCount, khoNhapMT, khoXuatMT, thieuLienKet } = rows.get(ngay);
      const canMT = r2(canKg / 1000), khoTongMT = r2(khoNhapMT + khoXuatMT);
      const canVsKhoKhop = !thieuLienKet && Math.abs(canKg / 1000 - khoNhapMT - khoXuatMT) < 0.05;
      const web = webByDate.get(ngay);
      let webStatus = 'CHUA_GUI_WEB';
      if (web) {
        if (!web.daLuu) webStatus = 'CHUA_XAC_NHAN_WEB';
        else {
          const same = web.thamSo ? opt.soSanhBanGui?.(ngay, web.thamSo) : null;
          webStatus = same == null ? 'CHUA_DOI_CHIEU_WEB' : (same ? 'KHOP_BAN_GUI' : 'LECH_WEB');
        }
      }
      const webMsg = labels[webStatus];
      const trangThai = canVsKhoKhop ? webStatus : 'LECH_CAN';
      return {
        ngay, canCount, canMT, canXe: { soPhieu: canCount, tongTan: canMT },
        khoCount, khoNhapMT: r2(khoNhapMT), khoXuatMT: r2(khoXuatMT), khoTongMT,
        phieuKho: { soPhieu: khoCount, tongTan: khoTongMT },
        canVsKhoKhop, khopCanKho: canVsKhoKhop, lechTan: r2(Math.abs(canMT - khoTongMT)),
        webDaGui: !!web, webMsg, webApp: { trangThai: webMsg },
        status: { text: labels[trangThai] }, trangThai,
      };
    });
    matrix.rows = matrix;
    return matrix;
  }

  // Vị trí duy nhất để gom phiếu DCAM theo chứng từ cho giao diện / báo cáo
  function dcamDanhSach(list) {
    const g = new Map(); list.filter(dcamIsVe).forEach(p => { const r = g.get(p.dcamId) || { ma: p.dcamId, ngay: p.ngay, chungTu: p.dcamChungTu, lyDo: p.dcamLyDo, kg: dcamKg(p.bdmt), nhan: null, giam: null, loNhan: null, loGiam: null, trangThai: p.trangThai || 'THUC_TE', huy: !!p.deleted, createdBy: p.createdBy, createdAt: p.createdAt }; if (p.loai === 'TT') { r.nhan = p.kho; r.loNhan = p.dot; } else { r.giam = p.kho; r.loGiam = p.dot; } g.set(p.dcamId, r); });
    return [...g.values()].sort((a, b) => b.ngay.localeCompare(a.ngay) || b.ma.localeCompare(a.ma));
  }

  // Đổi mã danh mục (kho / lô / hình thức) trên toàn bộ dữ liệu: phiếu và mọi khóa phụ trỏ tới mã đó. Phiếu bị sửa được tăng version
  // (opt.bump hoặc version + 1) để trao đổi JSON với máy khác nhận đúng bản mới. Trả { n: số phiếu đổi, ids, khoa: phiếu bị chạm thuộc kỳ khóa / lô đóng }.
  // opt.locked(p) → true nếu phiếu thuộc kỳ đã khóa / lô đã đóng; opt.dryRun → chỉ đếm, không đổi (dùng để chặn trước khi đổi).
  function renameEntityCode(state, type, oldCode, newCode, opt) {
    opt = opt || {}; const st = state || {}, ids = [], khoa = [];
    if (!oldCode || !newCode || oldCode === newCode || !['kho', 'dot', 'hinhThuc'].includes(type)) return { n: 0, ids, khoa };
    const F = { kho: ['kho', 'ckKho', 'ckDich', 'cdxbKho', 'dglKho'], dot: ['dot', 'kqlLo'], hinhThuc: ['hinhThuc'] }[type];
    const bumpP = opt.bump || (p => { p.version = (p.version || 1) + 1; });
    (st.phieu || []).forEach(p => {
      const dung = F.filter(k => p[k] === oldCode); if (!dung.length) return;
      if (opt.locked && opt.locked(p)) khoa.push(p.id);
      ids.push(p.id); if (opt.dryRun) return;
      dung.forEach(k => { p[k] = newCode; }); bumpP(p);
    });
    if (opt.dryRun) return { n: ids.length, ids, khoa };
    const doi = (o, k) => { if (o && o[k] === oldCode) o[k] = newCode; };
    const dm = st.danhMuc = st.danhMuc || {}, c = st.cfg = st.cfg || {};
    Object.values(st.canMap || {}).forEach(m => { if (type === 'kho') { doi(m, 'kho'); doi(m, 'khoDen'); } else doi(m, type); });
    if (type === 'kho') {
      // KHÔNG đổi canXe.tram (mã trạm in trên tệp cân, khóa chống trùng "trạm|số phiếu"): trạm cân trỏ sang mã kho mới qua danh mục Trạm cân
      dm.tramCan = dm.tramCan || [];
      if ((st.canXe || []).some(t => t.tram === oldCode) && !dm.tramCan.some(t => t.ma === oldCode)) dm.tramCan.push({ ma: oldCode, ten: 'Trạm cân ' + oldCode, kho: oldCode, ghiChu: '', active: true });
      dm.tramCan.forEach(t => doi(t, 'kho'));
      (st.kiemKe || []).forEach(k => doi(k, 'kho'));
      (st.canDoiKhop || []).forEach(k => doi(k, 'kho'));
      (st.chotDa || []).forEach(k => doi(k, 'kho'));
      (dm.lo || []).forEach(l => { [l.kiemKe, l.kiemKeCu].forEach(kk => (kk && kk.rows || []).forEach(r => doi(r, 'kho'))); });
      ['khoNhaMay', 'khoTrungChuyen'].forEach(k => doi(c, k));
      if (Array.isArray(c.khoXuatBan)) c.khoXuatBan = c.khoXuatBan.map(x => (x === oldCode ? newCode : x));
      if (c.chotKhoTruoc && typeof c.chotKhoTruoc === 'object') { const m = {}; Object.entries(c.chotKhoTruoc).forEach(([k, v]) => { m[k === oldCode ? newCode : k] = Array.isArray(v) ? v.map(x => (x === oldCode ? newCode : x)) : v; }); c.chotKhoTruoc = m; }
    } else if (type === 'dot') {
      (st.tieuHao || []).forEach(t => doi(t, 'dot'));
      (st.kiemKe || []).forEach(k => doi(k, 'dot'));
      (dm.lo || []).forEach(l => { if (l.kiemKe) doi(l.kiemKe, 'loSau'); });
      (st.chotDa || []).forEach(k => doi(k, 'lo'));
      (st.luuTru || []).forEach(e => doi(e, 'lo'));
      (st.luuTruChoDon || []).forEach(e => doi(e, 'lo'));
    } else if (type === 'hinhThuc') {
      ['chuyenCodes', 'dcCodes', 'vcHinhThuc'].forEach(k => { if (Array.isArray(c[k])) c[k] = c[k].map(x => (x === oldCode ? newCode : x)); });
    }
    return { n: ids.length, ids, khoa };
  }
  const api = { renameEntityCode, canNearDuplicates, gbcVenhWeb, dcamTrungChenh, dcamDoiChieuChenh, HE_THONG_NGUON, HE_THONG_HT, laHeThong, dcamTonLo, dcamKiemLuuTru, dcamMaMoi, dcamDoiSoatCap, dcamChanKhoa, dcamGhiAnToan, dcamHuyAnToan, xuatVuotCongDon, cungLuotCan, dcamTan, dcamKg, dcamMa, dcamIdN, dcamIdG, dcamIsVe, dcamCacVe, dcamTon, dcamKiemTra, dcamDaXuLy, dcamDungVe, dcamGhi, dcamHuy, dcamToanVen, dcamDanhSach, DCAM_HT, xuatBan, tauOf, parseChungThu, matchDoiTac, doiSoatLo, chotKhoLech, pairIndex, doiChieuCap, goiYGhepCap, xuLyChenhLechCap, soSanhDoiTac, r2, r6, toNum, toISO, kyOf, fmt, DEFAULT_CFG, calc, thMap, effBdmt, isActive, thNxt, sumRows, pivot, bckk, nxtHT, runningBalance, validate, pairInternal, diff, parseWorkbook, toSheetsAOA, srcRow, resolve, canDoiXuatBan, canDoiTrungChuyen, capTrungChuyen, HINH_THUC, tonKho, dinhMucVanChuyen, parseCanWorkbook, canIssues, kiemTraLechBi, danhGiaSucKhoeLo, dongChayHangHoa, radarDoiSoat3Ben, applyCanImport, recalcFromCan, guessTram, guessTramTep, keHoachDoiSoHauTo, chiMucSoGoc, daNhapDuoiSoKhac, canXeChuaCo, goiYSoPhieuCan, doiSoPhieuCan, doiSoPhieuHauTo, amSauNgay, ssnGiaTri, ssnGom, ssnTinh, ssnTomTat, ssnThamKhao, SSN_TOMTAT, SSN_MUA, CANONICAL_CAN_FIELDS, inspectCanWorkbookStructure, suggestCanMapping, parseCanWithTemplate };
  // Định mức hao hụt vận chuyển: mỗi lần bốc xếp (chở rời kho) hao cfg.haoHutVanChuyen (% BDMT), tính trên BDMT phiếu.
  // Áp dụng cho phiếu xuất TC (trung chuyển), TTXB (trung chuyển xuất bán) và phiếu xuất cho mượn (MUON_*).
  const VC_HINH_THUC = ['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH'];
  function dinhMucVanChuyen(phieu, cfg0) {
    const rate = Number(((cfg0 || {}).haoHutVanChuyen) || 0) / 100;
    const hts = Array.isArray((cfg0 || {}).vcHinhThuc) ? cfg0.vcHinhThuc : VC_HINH_THUC;
    const daDao = new Set((phieu || []).filter(p => isActive(p) && p.nguon === 'DAO' && p.daoCua).map(p => p.daoCua)); // phiếu đã hủy bằng phiếu đảo và chính phiếu đảo: không bốc xếp, không tính hao hụt
    const rows = (phieu || []).filter(p => isActive(p) && p.loai === 'XK' && hts.includes(p.hinhThuc) && p.nguon !== 'DAO' && !daDao.has(p.id)).map(p => {
      const bd = effBdmt(p) || 0;
      return { id: p.id, ngay: p.ngay, dot: p.dot, kho: p.kho, hinhThuc: p.hinhThuc, bdmt: bd, dinhMuc: bd * rate };
    });
    return { rate: rate * 100, rows, tong: rows.reduce((a, r) => a + r.dinhMuc, 0), bdmtTong: rows.reduce((a, r) => a + r.bdmt, 0) };
  }
  function srcRow(p) { return p && p.src ? p.src.row : '?'; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
