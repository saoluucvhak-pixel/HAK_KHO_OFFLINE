// Mô-đun: core-state. Build ghép vào app.js tại dấu «MODULE:core-state» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= STATE & LƯU TRỮ (IndexedDB) =================
let S = { phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, source: null, theme: 'light', canXe: [], canMap: {} };
const undo = [];
const DB = {
  db: null,
  open() {
    return new Promise(res => {
      try {
        const rq = indexedDB.open('kho-dam-keo-hak', 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
        rq.onsuccess = () => { this.db = rq.result; res(true); };
        rq.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  },
  get(k) { return new Promise(res => { if (!this.db) return res(null); const r = this.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); },
  put(k, v) { return new Promise(res => { if (!this.db) return res(false); const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); },
};
let saveTimer = null;
let dirty = false;
// ---- Lưu theo thay đổi (v2): so từng dòng với lần lưu trước, chỉ gửi dòng thêm / sửa / xóa ----
const DELTA_TABLES = { phieu: 'phieu', can_xe: 'canXe', kiem_ke: 'kiemKe', snapshot: 'snapshots' };
const DELTA_META = ['cfg', 'canMap', 'reviewed', 'theme', 'source', 'company', 'danhMuc', 'users', 'currentUser', 'xacNhanMuon', 'canDoiKhop', 'pivotViews', 'buTruMuon', 'khoaSo', 'luuTru'];
let savedSig = null, logSeq = 0, logSavedSeq = 0;
function sigSnapshot() {
  const sig = { t: {}, m: {}, th: JSON.stringify(S.tieuHao || []) };
  // bản chốt không đổi sau khi tạo → chỉ so tiêu đề (tránh chuỗi hóa toàn bộ phiếu trong 40 bản chốt mỗi lần lưu)
  for (const [t, k] of Object.entries(DELTA_TABLES)) { const mp = new Map(); (S[k] || []).forEach(o => mp.set(o.id, t === 'snapshot' ? JSON.stringify([o.ten, o.createdAt, o.source, (o.phieu || []).length]) : JSON.stringify(o))); sig.t[t] = mp; }
  DELTA_META.forEach(k => (sig.m[k] = JSON.stringify(S[k] === undefined ? null : S[k])));
  return sig;
}
function buildDelta() {
  const now = sigSnapshot(), dl = { meta: {}, tables: {} };
  let n = 0;
  for (const t of Object.keys(DELTA_TABLES)) {
    const a = savedSig.t[t], b = now.t[t], up = [], del = [];
    const objs = new Map((S[DELTA_TABLES[t]] || []).map(o => [o.id, o]));
    b.forEach((js, id) => { if (a.get(id) !== js) up.push(objs.get(id)); });
    a.forEach((js, id) => { if (!b.has(id)) del.push(id); });
    if (up.length || del.length) { dl.tables[t] = { upsert: up, del }; n += up.length + del.length; }
  }
  if (now.th !== savedSig.th) { dl.tables.tieu_hao = { replace: S.tieuHao || [] }; n++; }
  DELTA_META.forEach(k => { if (now.m[k] !== savedSig.m[k]) { dl.meta[k] = S[k] === undefined ? null : S[k]; n++; } });
  const newLogs = (S.log || []).filter(l => l._n > logSavedSeq).reverse();
  if (newLogs.length) { dl.tables.audit_log = { append: newLogs.map(l => { const o = Object.assign({}, l); delete o._n; return o; }) }; n += newLogs.length; }
  return { dl, now, n, maxLog: newLogs.length ? Math.max(...newLogs.map(l => l._n)) : logSavedSeq };
}
// Lưu tuần tự: mỗi lần gọi chờ lần lưu trước xong rồi mới chạy, nên "saveNow() xong" nghĩa là mọi thay đổi tính đến lúc gọi đã ghi (hoặc đã báo lỗi).
// Trả về { ok: true } hoặc { ok: false, error }.
let savePromise = Promise.resolve({ ok: true });
function saveNow() {
  const run = async () => {
    clearTimeout(saveTimer);
    if (!dirty || XEM_LT) return { ok: true };
    dirty = false;
    let res = { ok: true };
    try {
      if (NATIVE && window.native.saveDelta && savedSig) {
        const { dl, now, n, maxLog } = buildDelta();
        if (n) await window.native.saveDelta(dl);
        savedSig = now; logSavedSeq = maxLog; lastSavedAt = new Date();
      } else if (NATIVE) { await window.native.saveState(S); savedSig = sigSnapshot(); logSavedSeq = logSeq; lastSavedAt = new Date(); }
      else { const ok = await DB.put('state', S); if (!ok) { toast('Không lưu được vào trình duyệt. Hãy dùng Cài đặt → Sao lưu ra file.'); res = { ok: false, error: 'Trình duyệt không cho lưu dữ liệu cục bộ' }; } }
    } catch (e) { dirty = true; toast('Lỗi khi lưu dữ liệu: ' + e.message); res = { ok: false, error: e.message }; }
    renderFoot();
    return res;
  };
  savePromise = savePromise.then(run, run);
  return savePromise;
}
let dataVer = 0;
// Khóa sổ theo kỳ: mọi phiếu có ngày ≤ S.khoaSo.den không được thêm / sửa / hủy
const khoaDen = () => (S.khoaSo && S.khoaSo.den) || '';
let XEM_LT = null; // đang xem tệp lưu trữ (chỉ xem)
// Cố định độ khô khi khóa sổ: phiếu tự tính (xuất FIFO / bình quân, nhập theo độ khô xuất, nhập sản xuất lấy bình quân tháng) trong kỳ khóa
// được ghi cứng theo số đang tính, để phiếu lùi ngày hay hàng về bù sau này không làm đổi số liệu kỳ đã khóa. Giá trị gốc giữ ở _ks, mở khóa thì trả lại.
// (Phiếu đã cố định khi lưu trữ lô dùng _goc – không đụng tới.)
const KS_DK = ['doKho', 'bdmt', 'bdmtTay', 'doKhoTheo'];
function ksCoDinh(den) {
  if (XEM_LT || !den) return 0; const M = new Map(RP().map(r => [r.id, r])); let n = 0;
  S.phieu.forEach(p => {
    if (p.deleted || p._goc || p._ks || p.tuDong || p.nguon === 'DAO' || !p.ngay || p.ngay > den || !E.isActive(p)) return;
    const tuTinh = p.loai === 'SX' ? p.mauDN == null && p.mauDH == null && p.doKho == null : !!p.doKhoTheo && p.doKhoTheo !== 'TAY'; if (!tuTinh) return;
    const r = M.get(p.id); if (!r || r.doKho == null) return; // chưa tính được độ khô thì để nguyên (vẫn có cảnh báo)
    const goc = {}; KS_DK.forEach(k => (goc[k] = p[k] === undefined ? null : p[k]));
    if (p.loai === 'SX') p.doKho = r.doKho; else { const b = E.effBdmt(r); if (b == null) return; p.doKho = r.doKho; p.bdmt = b; p.bdmtTay = true; p.doKhoTheo = 'TAY'; }
    p._ks = goc; n++;
  });
  if (n) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n;
}
function ksBoCoDinh(denMoi) { // mở khóa: phiếu sau ngày khóa mới trở lại tự tính
  let n = 0; S.phieu.forEach(p => { if (!p._ks || (denMoi && p.ngay <= denMoi)) return; KS_DK.forEach(k => { if (p._ks[k] == null) delete p[k]; else p[k] = p._ks[k]; }); delete p._ks; n++; });
  if (n) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n;
}
const daKhoa = ngay => !!XEM_LT || (!!ngay && !!khoaDen() && ngay <= khoaDen());
const chanKhoa = (ngay, viec) => { if (daKhoa(ngay)) { toast(`Đã khóa sổ đến ${dVN(khoaDen())} – không ${viec || 'ghi'} được phiếu ngày ${dVN(ngay)}.`); return true; } return false; };
const PER_PHIEU_CAO = ['DO_KHO', 'THIEU_TIEU_HAO'];
// Tồn MT của kho tại ngày (gồm mọi phiếu đến hết ngày đó, bỏ qua phiếu đang sửa)
function tonMTNgay(kho, ngay, boId) {
  const ps = S.phieu.filter(p => p.ngay <= ngay && p.id !== boId && !(p.tuDong && (p.refX === boId || p.refN === boId)));
  const r = E.doiSoatLo(E.resolve(ps, S.tieuHao, cfg()), S.tieuHao).find(x => x.kho === kho);
  return r ? r.soMT : 0;
}
function kiemXuatVuot(q, old) {
  const md = cfg().xuatVuot || (cfg().chanXuatAm === false ? 'KHONG' : 'CANH_BAO');
  if (md === 'KHONG' || q.loai !== 'XK' || (q.trangThai || 'THUC_TE') !== 'THUC_TE' || q.nguon === 'DAO' || !(q.mt > 0)) return null;
  if (old && E.isActive(old) && old.kho === q.kho && old.ngay === q.ngay && (q.mt || 0) <= (old.mt || 0) + 1e-9) return null; // phiếu nháp / chờ duyệt chuyển sang ghi sổ thì vẫn phải kiểm // không tăng lượng xuất
  const ton = tonMTNgay(q.kho, q.ngay, old && old.id);
  if (!(q.mt > ton + 0.0005)) { // dung sai 0,5 kg (không nuốt phần vượt vài kg)
    // đủ hàng tại ngày phiếu nhưng phiếu lùi ngày: kiểm tra có làm các ngày sau thiếu hàng không
    const sim = S.phieu.filter(p => !old || p.id !== old.id).concat([Object.assign({}, q, { id: '__xv__', deleted: false })]);
    const a1 = E.amSauNgay(sim, S.tieuHao, q.kho, q.ngay), a0 = E.amSauNgay(S.phieu, S.tieuHao, q.kho, q.ngay);
    if (!a1 || (a0 && a0.ngay <= a1.ngay && a1.mt >= a0.mt - 0.0005)) return null; // không âm, hoặc đã âm sẵn như vậy từ trước
    const m2 = `Kho ${q.kho} đủ hàng ngày ${dVN(q.ngay)}, nhưng phiếu xuất lùi ngày này làm tồn âm ${E.fmt(a1.mt, 3)} MT từ ngày ${dVN(a1.ngay)} (các phiếu xuất sau đó thiếu hàng).`;
    return md === 'CHAN' ? { chan: true, msg: m2 + ' Không ghi được (Cài đặt → Xuất vượt tồn: Chặn).' } : { chan: false, msg: m2 + ' Bấm Lưu lần nữa nếu vẫn ghi.' };
  }
  const msg = `Kho ${q.kho} đến ngày ${dVN(q.ngay)} chỉ còn ${E.fmt(Math.max(ton, 0), 3)} MT${ton < 0 ? ` (đang âm ${E.fmt(ton, 3)} MT)` : ''}, phiếu xuất ${E.fmt(q.mt, 3)} MT sẽ vượt tồn (vượt ${E.fmt(q.mt - Math.max(ton, 0), 3)} MT).`;
  return md === 'CHAN' ? { chan: true, msg: msg + ' Không ghi được (Cài đặt → Xuất vượt tồn: Chặn).' } : { chan: false, msg: msg + ' Bấm Lưu lần nữa nếu vẫn ghi (phần vượt tạm dùng độ khô lô gần nhất, chờ hàng về bù).' };
}
let autoBusy = false;
// Số chứng từ: PN-YYMM-#### (nhập), PX-YYMM-#### (xuất), PSX-YYMM-#### (nhập sản xuất); cấp theo thứ tự ngày, không đổi khi sửa phiếu
const soTien = p => (p.loai === 'XK' ? 'PX' : p.loai === 'SX' ? 'PSX' : 'PN');
function capSoCT() {
  const can = S.phieu.filter(p => !p.soCT && p.ngay); if (!can.length) return 0;
  const max = new Map(); S.phieu.forEach(p => { const m = /^(PN|PX|PSX)-(\d{4})-(\d+)$/.exec(p.soCT || ''); if (m) { const k = m[1] + '-' + m[2]; max.set(k, Math.max(max.get(k) || 0, +m[3])); } });
  can.sort((a, b) => a.ngay.localeCompare(b.ngay) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  can.forEach(p => { const k = soTien(p) + '-' + p.ngay.slice(2, 4) + p.ngay.slice(5, 7), n = (max.get(k) || 0) + 1; max.set(k, n); p.soCT = k + '-' + String(n).padStart(4, '0'); });
  return can.length;
}
let clBusy = false;
// Phiếu chênh lệch gắn theo phiếu xuất (bản 3.0): xuất trung chuyển / trao đổi (so với phiếu nhập đi cặp), xuất bán (chứng thư), trả mượn (độ khô thực tế).
// Chênh = BDMT xuất ghi sổ − BDMT thực tế; ghi tại kho xuất (dương: nhập lại, âm: xuất thêm), MT = BDMT chênh ÷ độ khô xuất ghi sổ.
function syncChenhLech() {
  if (clBusy || !S.phieu) return 0; clBusy = true; let doi = 0;
  try {
    for (let vong = 0; vong < 3; vong++) {
      let n0 = 0; const R = RS().list, raw = new Map(S.phieu.map(p => [p.id, p])), ix = E.pairIndex(R), chuyen = cfg().chuyenCodes || [];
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
      if (n0) { doi += n0; dataVer++; resolvedCache = null; issuesCache = null; continue; }
      const daDao = new Set(R.filter(p => p.nguon === 'DAO' && p.daoCua && E.isActive(p)).map(p => p.daoCua)); // phiếu xuất đã hủy bằng phiếu đảo: không còn chênh lệch
      const con = S.phieu.filter(p => p.chenhCua && !p.deleted), conLai = new Set(con.map(p => p.id)), conOf = new Map(con.map(p => [p.chenhCua, p]));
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
        if (cur) { if (cur.loai !== want.loai || cur.kho !== want.kho || cur.ngay !== want.ngay || cur.dot !== want.dot || Math.abs(cur.bdmt - want.bdmt) >= 0.0001) { Object.assign(cur, want, { ghiChu }); bump(cur); n0++; } }
        else { const p = Object.assign({ id: 'CL-' + x.id, hinhThuc: 'CL', nguon: 'CL', tuDong: true, chenhCua: x.id, refX: x.id, refN: n ? n.id : undefined, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu, createdAt: nowStr(), createdBy: 'Theo phiếu xuất', version: 1 }, want);
          const old = raw.get(p.id); if (old) { Object.assign(old, p); bump(old); } else S.phieu.push(p); n0++; }
      }
      conLai.forEach(id => { const p = raw.get(id); if (p && !daKhoa(p.ngay) && !loDong(p.dot)) { p.deleted = true; p.deletedReason = 'Phiếu xuất không còn chênh lệch / đã xóa'; bump(p); n0++; } });
      if (!n0) break; doi += n0; dataVer++; resolvedCache = null; issuesCache = null;
    }
  } finally { clBusy = false; }
  return doi;
}
// Cân đối xuất bán theo tàu luôn tính lại theo số liệu hiện tại của các phiếu đã chọn (phiếu nhập "lấy độ khô xuất" thay đổi khi độ khô kho nhà máy thay đổi)
let cdBusy = false;
function syncCanDoiXB() {
  if (cdBusy || !S.phieu) return 0; cdBusy = true; let doi = 0;
  try {
    for (let vong = 0; vong < 3; vong++) {
      let n0 = 0;
      // phiếu xuất nằm trong cân đối tàu mà có độ khô thực tế (chứng thư / đối tác): ghi sổ đúng theo độ khô thực tế – cân đối tàu đã gánh phần chênh
      S.phieu.forEach(p => { if (p.deleted || p.loai !== 'XK' || daKhoa(p.ngay) || loDong(p.dot)) return;
        const xb = nhomHT(p.hinhThuc) === 'XUAT_BAN';
        if ((p.canDoiId || xb) && p.dkThucTe != null && !p.dkTraTheoXuat && (p.doKhoTheo !== 'TAY' || Math.abs((p.doKho || 0) - p.dkThucTe) > 1e-9)) { p.doKhoTheo = 'TAY'; p.doKho = p.dkThucTe; p.bdmt = (p.mt || 0) * p.dkThucTe; p.bdmtTay = false; if (xb) p.dkTheoCT = true; bump(p); n0++; }
        else if (xb && p.dkTheoCT && p.dkThucTe == null) { p.doKhoTheo = xuatMethod(p.kho); p.doKho = null; p.bdmt = null; delete p.dkTheoCT; bump(p); n0++; } });
      if (n0) { dataVer++; resolvedCache = null; issuesCache = null; }
      const R = new Map(RS().list.map(p => [p.id, p]));
      S.phieu.filter(x => !x.deleted && x.nguon === 'CDXB' && x.loai === 'XK' && !x.canBang && x.cdxbKho && (x.cdxbPhieuIds || []).length).forEach(x => {
        const n = S.phieu.find(q => q.id === x.pairId && !q.deleted); if (!n) return;
        const cb = S.phieu.find(q => !q.deleted && q.cdxbMain === x.id);
        if ([x, n, cb].some(q => q && (daKhoa(q.ngay) || loDong(q.dot)))) return;
        const ps = x.cdxbPhieuIds.map(id => R.get(id)).filter(p => p && E.isActive(p)); if (!ps.length) return;
        const bd = p => (p.loai === 'SX' ? 0 : E.effBdmt(p) || 0), sn = ps.filter(p => p.loai !== 'XK'), sx = ps.filter(p => p.loai === 'XK');
        const remain = sn.reduce((a, p) => a + bd(p), 0) - sx.reduce((a, p) => a + bd(p), 0), mtN = sn.reduce((a, p) => a + (p.mt || 0), 0), mtX = sx.reduce((a, p) => a + (p.mt || 0), 0);
        const dk = x.doKho > 0 && x.doKho < 1 ? x.doKho : null; if (!dk) return;
        const kho = x.cdxbKho, khac = x.kho === kho ? n.kho : x.kho, pos = remain >= 0, mt = Math.abs(remain) / dk;
        const want = { mt, bdmt: Math.abs(remain), doKho: dk };
        const ghiChu = `Cân đối kho ${kho}: nhập ${f2(sn.reduce((a, p) => a + bd(p), 0))} − xuất ${f2(sx.reduce((a, p) => a + bd(p), 0))} = ${f2(remain)} BDMT (${ps.length} phiếu), độ khô XB ${f4(dk)}`;
        const khoX = pos ? kho : khac, khoN = pos ? khac : kho;
        if (Math.abs(x.bdmt - want.bdmt) >= 0.005 || Math.abs(x.mt - mt) >= 0.005 || x.kho !== khoX) {
          Object.assign(x, want, { kho: khoX, ghiChu }); Object.assign(n, want, { kho: khoN, ghiChu }); bump(x); bump(n); n0++;
        }
        const mtCon = (mtN - mtX) - (pos ? 1 : -1) * mt;
        if (cb) {
          if (Math.abs(mtCon) < 0.005) { cb.deleted = true; cb.deletedReason = 'Hết chênh MT'; bump(cb); n0++; }
          else if (Math.abs(cb.mt - Math.abs(mtCon)) >= 0.005 || cb.loai !== (mtCon > 0 ? 'XK' : 'TT')) { Object.assign(cb, { loai: mtCon > 0 ? 'XK' : 'TT', mt: Math.abs(mtCon), ghiChu: `Cân bằng MT kho ${kho} sau cân đối: chênh cân – giám định ${f2(mtCon)} MT (BDMT 0)` }); bump(cb); n0++; }
        }
      });
      if (!n0) break; doi += n0; dataVer++; resolvedCache = null; issuesCache = null;
    }
  } finally { cdBusy = false; }
  return doi;
}
// Phiếu điều chỉnh và cân đối phụ thuộc lẫn nhau (trung chuyển → chênh lệch kho xuất → độ khô bình quân → cân đối kho xuất bán → …).
// Phiếu điều chỉnh / cân đối luôn xử lý SAU mọi phiếu cùng ngày nên chỉ ảnh hưởng các ngày sau (không tự vòng lặp); tính lặp đến khi không còn thay đổi.
let lastSyncRounds = 0;
function syncDieuChinh() {
  const chup = () => new Map(S.phieu.filter(p => p.chenhCua || p.nguon === 'CDXB' || p.nguon === 'KQK').map(p => [p.id, { del: !!p.deleted, loai: p.loai, bd: +(p.bdmt || 0).toFixed(2), mt: +(p.mt || 0).toFixed(2), cha: p.chenhCua }]));
  const A = chup(); let r = 0, tong = 0; for (; r < 30; r++) { const n = syncChenhLech() + syncCanDoiXB() + syncChotKho() + syncHHPhieu(); tong += n; if (!n) break; } lastSyncRounds = r;
  if (tong) { const B = chup(), PM = new Map(S.phieu.map(p => [p.id, p])), sct = id => (PM.get(id) || {}).soCT || id, ds = [];
    B.forEach((v, k) => { const a = A.get(k); const cha = v.cha ? ` theo ${sct(v.cha)}` : '';
      if (!a || (a.del && !v.del)) ds.push(`+ ${sct(k)}${cha}: ${v.loai === 'TT' ? 'nhập' : 'xuất'} ${f2(v.bd)} BDMT`);
      else if (!a.del && v.del) ds.push(`− hủy ${sct(k)}${cha} (${f2(a.bd)})`);
      else if (!v.del && (a.bd !== v.bd || a.loai !== v.loai || a.mt !== v.mt)) ds.push(`~ ${sct(k)}${cha}: ${a.loai === 'TT' ? '+' : '−'}${f2(a.bd)} → ${v.loai === 'TT' ? '+' : '−'}${f2(v.bd)} BDMT`); });
    if (ds.length) log('TU_DONG', null, `Phiếu tự động thay đổi (${ds.length}): ` + ds.slice(0, 40).join('; ') + (ds.length > 40 ? '; …' : '')); }
  return tong;
}
function save() { dataVer++; resolvedCache = null; issuesCache = null; if (XEM_LT) return; syncDieuChinh(); capSoCT(); dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); }
const UNDO_KEYS = ['phieu', 'tieuHao', 'kiemKe', 'canXe', 'danhMuc', 'buTruMuon', 'canDoiKhop', 'cfg', 'xacNhanMuon', 'khoaSo'];
const UNDO_MAX = 30;
function snapshotUndo() { const o = {}; UNDO_KEYS.forEach(k => (o[k] = S[k] === undefined ? null : S[k]));undo.push(JSON.stringify(o)); if (undo.length > UNDO_MAX) undo.shift(); }
function doUndo() {
  const u = undo.pop(); if (!u) return toast('Không còn thao tác để hoàn tác.');
  Object.assign(S, JSON.parse(u)); log('HOAN_TAC', null, 'Hoàn tác thao tác gần nhất'); save(); render(); toast('Đã hoàn tác.');
}
function log(action, id, detail, extra) { S.log.unshift(Object.assign({ at: nowStr(), action, id, detail }, extra || {}, { _n: ++logSeq })); while (S.log.length > 3000 && !(S.log[S.log.length - 1]._n > logSavedSeq)) S.log.pop(); } // CSDL giữ toàn bộ nhật ký; bộ nhớ chỉ 3.000 dòng mới nhất
const cfg = () => Object.assign({}, E.DEFAULT_CFG, S.cfg, catalogCfg());
