(function () {
'use strict';
const E = window.Engine;
const SF = window.HAKCore.sf; // lõi bộ lọc thông minh (tìm không dấu, khoảng ngày)
const NATIVE = !!window.native;
let lastSavedAt = null, appInfo = null;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = x => E.fmt(x, 2), f4 = x => E.fmt(x, 4), f6 = x => E.fmt(x, 6);
const sgn = x => (x < -0.005 ? 'neg' : '');
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nowStr = () => new Date().toLocaleString('vi-VN');
const uid = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const kyTxt = k => (k ? String(k).slice(0, -4) + '/' + String(k).slice(-4) : '—');
const LOAI = { TT: 'Nhập TT', SX: 'Nhập SX', XK: 'Xuất kho' };
const LV = { CAO: 'Cao', TRUNG_BINH: 'Trung bình', THAP: 'Thấp' };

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

// ================= DANH MỤC KHO / HÌNH THỨC =================
const KHO_DK = { BQ_TT: 'Bình quân thời điểm – độ khô bình quân của tồn kho tại lúc xuất', THUC_TE: 'Thực tế – độ khô đo / giám định (xuất tự tính bình quân thời điểm khi không nhập tay)' };
const numKeep = el => (!el ? null : el.dataset && el.dataset.raw != null && el.dataset.raw !== '' && el.value === el.dataset.goc ? +el.dataset.raw : E.toNum(el.value)); // ô không sửa thì giữ nguyên số gốc (không làm tròn)
const vnIn = (v, d = 6) => (v == null || v === '' || !isFinite(+v) ? '' : String(+(+v).toFixed(d)).replace('.', ','));
const isAutoDk = t => t === 'FIFO' || t === 'BQ_TT' || t === 'BQ_KY';
const DK_TEN = { FIFO: 'FIFO (cách tính cũ)', BQ_TT: 'BQ thời điểm', BQ_KY: 'BQ tháng', THEO_XUAT: 'Theo xuất', TAY: 'Thực tế', THUC_TE: 'Thực tế' };
const khoMethod = ma => { const k = (S.danhMuc && S.danhMuc.kho || []).find(x => x.ma === ma); return k ? (k.dkMethod || 'BQ_TT') : 'BQ_TT'; };
const KHO_VAITRO = { NHA_MAY: 'Kho nhà máy', TRUNG_CHUYEN: 'Kho xuất bán (trung chuyển)', DOI_TAC: 'Kho đối tác (trao đổi / mượn)', KHAC: 'Kho khác' };
const cbMode = ma => { const k = ((S.danhMuc && S.danhMuc.kho) || []).find(x => x.ma === ma); return k && k.canBangXB ? k.canBangXB : k && k.vaiTro === 'TRUNG_CHUYEN' ? 'TAU' : 'TU_DONG'; };
const khoCuaDT = ma => ((S.danhMuc && S.danhMuc.kho) || []).find(k => k.vaiTro === 'DOI_TAC' && k.doiTac === ma && k.active !== false);
const HT_HUONG = { N: 'Chỉ nhập', X: 'Chỉ xuất', NX: 'Nhập và xuất' };
const HT_NHOM = { CHUYEN_KHO: 'Trung chuyển nội bộ', TTXB: 'Trung chuyển xuất bán', XUAT_BAN: 'Xuất bán', SAN_XUAT: 'Nhập sản xuất', MUON: 'Mượn / trả', DIEU_CHINH: 'Điều chỉnh', DCAM: 'Điều chỉnh âm kho (nội bộ BDMT)', CDXB: 'Cân đối kho', DGL: 'Cân đối kho định kỳ', TRAO_DOI: 'Trao đổi', CDTC: 'Cân đối trung chuyển', KET_QUA_LO: 'Kết quả lô', TON_DAU: 'Tồn đầu / chuyển lô', KHAC: 'Khác' };
const HT_DEFAULT = [
  ['TT', 'Trung chuyển nội bộ (nhà máy → kho)', 'NX', 'CHUYEN_KHO', true], ['TĐ', 'Trao đổi dăm với đối tác (xuất kho đi → nhập kho đối tác)', 'NX', 'TRAO_DOI', true],
  ['TTXB', 'Trung chuyển xuất bán (nhà máy → kho trung chuyển)', 'NX', 'TTXB', true], ['XB', 'Xuất bán / xuất tàu', 'X', 'XUAT_BAN', false],
  ['NTP', 'Nhập thành phẩm từ sản xuất', 'N', 'SAN_XUAT', false], ['DC', 'Điều chỉnh kho', 'NX', 'DIEU_CHINH', false],
  ['CDXB', 'Cân đối kho (chênh lệch nhập – xuất các phiếu chọn)', 'NX', 'CDXB', false], ['DGL', 'Cân đối kho định kỳ (đánh giá lại độ khô tồn, chỉ chênh lệch MT)', 'NX', 'DGL', false],
  ['CDTC', 'Cân đối trung chuyển theo đợt', 'NX', 'CDTC', false], ['DCAM', 'Điều chỉnh âm kho giữa hai kho (chỉ chuyển BDMT, MT không đổi)', 'NX', 'DCAM', false], ['KQL', 'Kết quả lô (chênh lệch kiểm kê)', 'NX', 'KET_QUA_LO', false],
  ['TON_DAU', 'Tồn đầu lô (từ kiểm kê lô trước)', 'N', 'TON_DAU', false], ['CHUYEN_LO', 'Chuyển tồn kiểm kê sang lô sau', 'X', 'TON_DAU', false],
  ['MUON_QS', 'Mượn / trả với Quế Sơn', 'NX', 'MUON', false], ['MUON_QC', 'Mượn / trả với Quế Cường', 'NX', 'MUON', false], ['MUON_DH', 'Mượn / trả với Đại Hiệp', 'NX', 'MUON', false],
];
function ensureCatalog() {
  const before = JSON.stringify(S.danhMuc || null);
  if (!S.danhMuc) S.danhMuc = { kho: [], hinhThuc: [] };
  const dm = S.danhMuc; dm.kho = dm.kho || []; dm.hinhThuc = dm.hinhThuc || [];
  const c0 = Object.assign({}, E.DEFAULT_CFG, S.cfg);
  const addK = (ma, ten, vaiTro) => { if (ma && !dm.kho.some(k => k.ma === ma)) dm.kho.push({ ma, ten: ten || ma, vaiTro: vaiTro || 'KHAC', dkMethod: vaiTro === 'TRUNG_CHUYEN' || vaiTro === 'DOI_TAC' ? 'THUC_TE' : 'BQ_TT', ghiChu: '', active: true }); };
  if (!dm.kho.length) { addK(c0.khoNhaMay, 'Kho nhà máy Đà Nẵng', 'NHA_MAY'); addK(c0.khoTrungChuyen, 'Kho trung chuyển xuất bán ' + c0.khoTrungChuyen, 'TRUNG_CHUYEN'); }
  const used = f => [...new Set([...S.phieu.map(p => p[f]), ...S.canXe.map(t => f === 'kho' ? t.tram : null)].filter(Boolean))];
  used('kho').forEach(k => addK(k, k, 'KHAC'));
  dm.kho.forEach(k => { if (!k.dkMethod) k.dkMethod = k.vaiTro === 'TRUNG_CHUYEN' ? 'THUC_TE' : 'BQ_TT'; });
  if (!dm.hinhThuc.length) HT_DEFAULT.forEach(([ma, ten, huong, nhom, doiUng]) => dm.hinhThuc.push({ ma, ten, huong, nhom, doiUng, active: true }));
  const td = dm.hinhThuc.find(h => h.ma === 'TĐ'); if (td && td.ten === 'Trung chuyển hàng mượn về chuyển kho') { td.ten = 'Trao đổi dăm với đối tác'; td.nhom = 'TRAO_DOI'; td.doiUng = false; }
  dm.lo = dm.lo || [];
  { const cl = dm.hinhThuc.find(h => h.ma === 'CL'); if (!cl) dm.hinhThuc.push({ ma: 'CL', ten: 'Hao hụt chuyển kho (chênh độ khô khi chuyển / xuất, tạo theo phiếu xuất)', huong: 'NX', nhom: 'CDTC', doiUng: false, active: true }); else if (/^Chênh lệch độ khô/.test(cl.ten || '')) cl.ten = 'Hao hụt chuyển kho (chênh độ khô khi chuyển / xuất, tạo theo phiếu xuất)'; }
  { const hh = dm.hinhThuc.find(h => h.ma === 'HH'); if (!hh) dm.hinhThuc.push({ ma: 'HH', ten: 'HH – Hao hụt vận chuyển (lập từ định mức bốc xếp)', huong: 'X', nhom: 'CDTC', doiUng: false, active: true }); else hh.ten = 'HH – Hao hụt vận chuyển (lập từ định mức bốc xếp)'; }
  dm.hinhThuc.forEach(h => { if (h.ma === 'CDXB' && /^Cân đối xuất bán/.test(h.ten)) h.ten = 'Cân đối kho (chênh lệch nhập – xuất các phiếu chọn)'; if (h.ma === 'DGL' && /^Đánh giá lại/.test(h.ten)) h.ten = 'Cân đối kho định kỳ (đánh giá lại độ khô tồn, chỉ chênh lệch MT)'; });
  dm.doiTac = dm.doiTac || [];
  dm.tramCan = dm.tramCan || [];
  if (S.cfg && !S.cfg.tuDongTuNgay) { S.cfg.tuDongTuNgay = todayISO(); }
  if (!dm._tdCap) { const h = dm.hinhThuc.find(x => x.ma === 'TĐ'); if (h) { h.doiUng = true; h.ten = 'Trao đổi dăm với đối tác (xuất kho đi → nhập kho đối tác)'; } dm._tdCap = true; }
  if (!dm.tramCan.length) dm.kho.forEach(k => dm.tramCan.push({ ma: k.ma, ten: 'Trạm cân ' + k.ma, kho: k.ma, ghiChu: '', active: true }));
  [...new Set(S.canXe.map(t => t.tram).filter(Boolean))].forEach(ma => { if (!dm.tramCan.some(x => x.ma === ma)) dm.tramCan.push({ ma, ten: 'Trạm cân ' + ma, kho: dm.kho.some(k => k.ma === ma) ? ma : '', ghiChu: '', active: true }); });
  dm.hinhThuc.filter(h => h.nhom === 'MUON').forEach(h => { const ma = h.ma.replace(/^MUON_/, ''); if (!dm.doiTac.some(d => d.ma === ma || d.htMuon === h.ma)) dm.doiTac.push({ ma, ten: 'Nhà máy ' + (h.ten.replace(/^Mượn \/ trả với /, '') || ma), loai: 'MUON', htMuon: h.ma, ghiChu: '', active: true }); });
  if (dm.hinhThuc.some(h => h.ma === 'TĐ') && !dm.doiTac.some(d => d.ma === 'HAKQN' || d.htMuon === 'TĐ')) dm.doiTac.push({ ma: 'HAKQN', ten: 'HAKQN – đối tác trao đổi dăm', loai: 'MUON', htMuon: 'TĐ', ghiChu: 'Trao đổi: HAK giao tại nhà máy, HAKQN giao lại tại kho xuất bán', active: true });
  [...new Set(S.phieu.map(p => p.dot).filter(Boolean))].forEach(ma => { if (!dm.lo.some(l => l.ma === ma)) { const ds = S.phieu.filter(p => p.dot === ma).map(p => p.ngay).sort(); dm.lo.push({ ma, ten: 'Lô ' + ma, ngayMo: ds[0] || todayISO(), trangThai: 'MO' }); } });
  HT_DEFAULT.filter(x => ['TTXB', 'CDXB', 'DGL', 'CDTC', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DCAM'].includes(x[0])).forEach(([ma, ten, huong, nhom, doiUng]) => { if (!dm.hinhThuc.some(h => h.ma === ma)) dm.hinhThuc.push({ ma, ten, huong, nhom, doiUng, active: true }); });
  used('hinhThuc').forEach(h => { if (!dm.hinhThuc.some(x => x.ma === h)) dm.hinhThuc.push({ ma: h, ten: h, huong: 'NX', nhom: 'KHAC', doiUng: false, active: true }); });
  return JSON.stringify(dm) !== before;
}
function catalogCfg() {
  const dm = S.danhMuc; if (!dm || !dm.kho || !dm.hinhThuc) return {};
  const o = {}, nm = dm.kho.find(k => k.vaiTro === 'NHA_MAY'), tc = dm.kho.find(k => k.vaiTro === 'TRUNG_CHUYEN');
  if (nm) o.khoNhaMay = nm.ma; if (tc) o.khoTrungChuyen = tc.ma;
  o.khoXuatBan = dm.kho.filter(k => (k.vaiTro === 'TRUNG_CHUYEN' || k.vaiTro === 'DOI_TAC') && k.active !== false).map(k => k.ma);
  const by = f => dm.hinhThuc.filter(f).map(h => h.ma);
  o.ttxbCodes = by(h => h.nhom === 'TTXB');
  o.chuyenCodes = by(h => h.nhom === 'CHUYEN_KHO' || h.nhom === 'TTXB' || (h.nhom === 'TRAO_DOI' && h.doiUng));
  o.dcCodes = by(h => h.nhom === 'DIEU_CHINH');
  o.noiBo = by(h => h.doiUng && h.nhom !== 'TTXB');
  return o;
}
const loOf = ma => (S.danhMuc && S.danhMuc.lo || []).find(l => l.ma === ma);
const loDong = ma => { const l = loOf(ma); return !!l && l.trangThai === 'DONG'; };
const loChoices = () => [...new Set([...(S.danhMuc.lo || []).map(l => l.ma), ...S.phieu.filter(p => !p.deleted).map(p => p.dot).filter(Boolean)])];
const loMoList = cur => (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG' || l.ma === cur).map(l => l.ma);
const DT_LOAI = { MUON: 'Mượn / trả, trao đổi', KHACH: 'Khách mua (XB)', NCC: 'Nhà cung cấp', KHAC: 'Khác' };
const CHIEU = { NHAN_MUON: 'HAK đi mượn – nhận hàng', NHAN_TRA: 'Đối tác trả HAK', CHO_MUON: 'HAK cho mượn – giao hàng', DI_TRA: 'HAK đi trả' };
const dtOfHt = ht => ((S.danhMuc && S.danhMuc.doiTac) || []).find(d => d.htMuon === ht);
const ST = { THUC_TE: 'Đã ghi sổ', KE_HOACH: 'Kế hoạch', NHAP: 'Nháp', CHO_DUYET: 'Chờ duyệt' };
const curUser = () => S.currentUser || (S.users && S.users[0] && S.users[0].ten) || 'Người dùng';
const tramKho = ma => { const t = ((S.danhMuc && S.danhMuc.tramCan) || []).find(x => x.ma === ma); return t ? t.kho : ''; };
function tramOptions(cur, opt) {
  const ts = (S.danhMuc.tramCan || []).filter(t => t.active || t.ma === cur);
  let h = (opt && opt.blank ? `<option value="">${opt.blank}</option>` : '') + ts.map(t => `<option value="${esc(t.ma)}" ${t.ma === cur ? 'selected' : ''}>${esc(t.ma)} — ${esc(t.ten)}${t.kho ? ' (kho ' + esc(t.kho) + ')' : ''}</option>`).join('');
  if (cur && !ts.some(t => t.ma === cur)) h += `<option value="${esc(cur)}" selected>${esc(cur)} (chưa có trong danh mục)</option>`;
  return h;
}
const khoTen = ma => { const k = (S.danhMuc && S.danhMuc.kho || []).find(x => x.ma === ma); return k ? k.ten : ma; };
const htTen = ma => { const h = (S.danhMuc && S.danhMuc.hinhThuc || []).find(x => x.ma === ma); return h ? h.ten : (E.HINH_THUC[ma] || ''); };
// Danh sách chọn: chỉ mục đang dùng, lọc hình thức theo chiều nhập / xuất
function khoOptions(cur, opt) {
  const ks = (S.danhMuc.kho || []).filter(k => k.active || k.ma === cur);
  let h = (opt && opt.blank ? `<option value="">${opt.blank}</option>` : '') + ks.map(k => `<option value="${esc(k.ma)}" ${k.ma === cur ? 'selected' : ''}>${esc(k.ma)} — ${esc(k.ten)}</option>`).join('');
  if (cur && !ks.some(k => k.ma === cur)) h += `<option value="${esc(cur)}" selected>${esc(cur)} (ngoài danh mục)</option>`;
  return h;
}
function htOptions(cur, loai, opt) {
  const ok = h => (h.active || h.ma === cur) && (h.ma === cur || !['CDXB', 'DGL', 'CDTC', 'KET_QUA_LO', 'TON_DAU'].includes(h.nhom)) && (!loai || (loai === 'SX' ? h.nhom === 'SAN_XUAT' : loai === 'XK' ? h.huong !== 'N' && h.nhom !== 'SAN_XUAT' : loai === 'TT' ? h.huong !== 'X' && h.nhom !== 'SAN_XUAT' : loai === 'CHUYEN' ? h.huong === 'NX' && (h.nhom === 'CHUYEN_KHO' || h.nhom === 'TTXB') : true));
  const hs = (S.danhMuc.hinhThuc || []).filter(ok);
  let h = (opt && opt.blank ? `<option value="">${opt.blank}</option>` : '') + hs.map(x => `<option value="${esc(x.ma)}" ${x.ma === cur ? 'selected' : ''}>${esc(x.ma)} — ${esc(x.ten)}</option>`).join('');
  if (cur && !hs.some(x => x.ma === cur)) h += `<option value="${esc(cur)}" selected>${esc(cur)} (ngoài danh mục)</option>`;
  return h;
}

// ================= TIỆN ÍCH GIAO DIỆN =================
function toastLong(m, level) { const d = document.createElement('div'); d.textContent = (level === 'warn' ? '⚠ ' : '') + m; d.style.cssText = 'border-left:4px solid #b42318;max-width:520px'; d.title = 'Bấm để đóng'; d.onclick = () => d.remove(); $('#toast').appendChild(d); setTimeout(() => d.remove(), 20000); }
function toast(m) { const d = document.createElement('div'); d.textContent = m; $('#toast').appendChild(d); setTimeout(() => d.remove(), 4200); }
function modal(title, body, buttons) {
  const d = $('#dlg');
  const tok = Math.random().toString(36).slice(2); d.dataset.tok = tok; d.style.width = '';
  d.innerHTML = `<header>${esc(title)}</header><div class="body">${body}</div><footer></footer>`;
  const ft = d.querySelector('footer');
  (buttons || [{ label: 'Đóng' }]).forEach(b => {
    const el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
    el.onclick = async () => { if (b.fn) { const r = await b.fn(d); if (r === false) return; } if (d.dataset.tok === tok) d.close(); };
    ft.appendChild(el);
  });
  d.showModal();
  const first = d.querySelector('input,select,textarea'); if (first) first.focus();
  return d;
}
function confirmReason(title, text) {
  return new Promise(res => {
    modal(title, `<p>${text}</p><textarea id="reason" rows="3" style="width:100%" placeholder="Bắt buộc nhập lý do"></textarea><div id="rerr"></div>`, [
      { label: 'Huỷ', fn: () => res(null) },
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
  act.filter(p => p.pairId && p.loai === 'TT' && !p.chenhCua && !['CDXB', 'DGL', 'TON_DAU', 'CHUYEN_LO', 'KQL'].includes(p.nguon)).forEach(n => { const x = PM.get(n.pairId);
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
  const key = new Map(); act.filter(p => !p.chenhCua && !p.tuDong && !['CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CHUYEN_LO', 'DAO'].includes(p.nguon)).forEach(p => {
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
  { const l0 = loOf(ma); if (l0 && l0.luuTru) return toast(`Lô ${ma} đã lưu trữ – Khôi phục lô trước (Cài đặt & sao lưu → Lưu trữ).`); }
  const lo = loOf(ma); if (!lo || lo.trangThai !== 'DONG') return toast('Lô chưa đóng.');
  const kk = lo.kiemKe || {}; if (kk.ngay && daKhoa(kk.ngay)) return toast(`Ngày kiểm kê ${dVN(kk.ngay)} thuộc kỳ đã khóa sổ – mở khóa sổ trước.`);
  snapshotUndo();
  const bo = S.phieu.filter(p => !p.deleted && ((p.nguon === 'KQL' && p.kqlLo === ma) || (p.nguon === 'TON_DAU' && ((p.loai === 'XK' && p.dot === ma) || (p.loai === 'TT' && p.dot === kk.loSau && p.ngay === kk.ngay && /từ kiểm kê lô/.test(p.ghiChu || ''))))));
  bo.forEach(p => { p.deleted = true; p.deletedReason = 'Mở lại lô ' + ma + ': ' + lyDo; bump(p); });
  lo.trangThai = 'MO'; lo.kiemKeCu = kk; delete lo.kiemKe; delete lo.ngayDong;
  log('MO_LAI_LO', null, `Mở lại lô ${ma}: ${lyDo} (bỏ ${bo.length} phiếu kết quả lô / chuyển tồn)`);
  DL.lo = ma; save(); render();
  toast(`Đã mở lại lô ${ma}. Sửa phiếu xong vào Kiểm kê & đóng lô để đóng lại (số kiểm kê cũ đã điền sẵn).`);
}
// ===== CHỐT KHO (kiểm kê nhanh một kho, không đóng lô) – dùng sau mỗi tàu cho kho xuất bán =====
// Đưa tồn sổ của kho về đúng số thực tế đếm được tại cuối ngày chốt; phần chênh ghi thành phiếu "kết quả chốt kho" (hao hụt / thừa thật).
function tonKhoNgay(kho, ngay, boNhom) { const thm = E.thMap(S.tieuHao); let mt = 0, bd = 0; RP().filter(p => E.isActive(p) && p.kho === kho && p.ngay <= ngay && (!boNhom || p.chotKho !== boNhom)).forEach(p => { const c = E.calc(p, thm); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; }); return { mt, bd }; }
// Một lần chốt kho = số THỰC TẾ cố định (ckMT, ckBD) tại kho chốt (ckKho) cuối ngày chốt; nơi ghi kết quả = ckDich.
// ckDich khác kho chốt (VD chốt TS, ghi về HAKDN): phần chênh BDMT được CHUYỂN về kho đích (cặp phiếu TS ↔ HAKDN, như cân đối tàu cũ),
//   kho chốt về đúng thực tế, kho đích gánh phần chênh và được xác nhận khi kiểm kê / đóng lô kho đích.
// ckDich = kho chốt: phần chênh ghi ngay thành kết quả (thừa / hao hụt) tại kho chốt.
// Phần chênh MT còn lại (chênh cân – giám định, BDMT 0) luôn xử lý tại kho chốt.
// Số phiếu tự tính lại mỗi khi lưu, nên sửa phiếu trước ngày chốt thì kho chốt vẫn đúng bằng thực tế.
function nhomChot() { const m = new Map(); S.phieu.forEach(p => { if (!p.chotKho) return; const a = m.get(p.chotKho) || []; a.push(p); m.set(p.chotKho, a); }); return m; }
function syncChotKho() {
  let n0 = 0;
  nhomChot().forEach((g, id0) => {
    resolvedCache = null; dataVer++; // lần chốt trước đã đổi phiếu: tính lại tồn sổ, không dùng bản cache cũ
    const huy = g.some(p => p.deleted && !/^Chốt kho:/.test(p.deletedReason || '')), con = g.filter(p => !p.deleted);
    if (huy) { con.forEach(p => { if (!daKhoa(p.ngay) && !loDong(p.dot)) { p.deleted = true; p.deletedReason = 'Chốt kho: hủy cả lần chốt'; bump(p); n0++; } }); return; }
    const h = g.find(p => p.ckMT != null) || g[0]; if (h.ckMT == null) return;
    const kho = h.ckKho || h.kho, dich = h.ckDich || kho, ngay = h.ngay, dot = h.dot;
    if (daKhoa(ngay) || loDong(dot)) return;
    const so = tonKhoNgay(kho, ngay, id0), sg = v => (v >= 0 ? 'TT' : 'XK');
    const base = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: 'KQL', nguon: 'KQK', chotKho: id0, ckMT: h.ckMT, ckBD: h.ckBD, ckKho: kho, ckDich: dich, ckGc: h.ckGc || '', trangThai: 'THUC_TE', bdmtTay: true, doKhoTheo: 'TAY' };
    // Ghi các phiếu B (kho chốt), H (kho đích), M (MT) theo chênh cộng hiệu chỉnh aBD / aMT
    const escribe = (aBD, aMT) => {
      const dBD = h.ckBD - so.bd + aBD, dMT = h.ckMT - so.mt + aMT, mo = `Chốt kho ${kho} ${dVN(ngay)}: thực tế ${f2(h.ckMT)} MT / ${f2(h.ckBD)} BDMT − sổ ${f2(so.mt)} MT / ${f2(so.bd)} BDMT${h.ckGc ? ' – ' + h.ckGc : ''}`;
      let n = 0; const want = {};
      let mtDaChuyen = 0;
      if (Math.abs(dBD) >= 0.005) {
        if (dich !== kho) {
          const sd = tonKhoNgay(dich, ngay, id0), dk = sd.mt > 1 && sd.bd / sd.mt > 0.05 && sd.bd / sd.mt < 0.95 ? sd.bd / sd.mt : 0.47, m = Math.abs(dBD) / dk;
          mtDaChuyen = (dBD >= 0 ? 1 : -1) * m;
          want.B = Object.assign({ loai: sg(dBD), kho, mt: m, bdmt: Math.abs(dBD), doKho: dk, ghiChu: `${mo} → chênh ${f2(dBD)} BDMT chuyển ${dBD >= 0 ? 'từ' : 'về'} kho ${dich}` }, base);
          want.H = Object.assign({ loai: sg(-dBD), kho: dich, mt: m, bdmt: Math.abs(dBD), doKho: dk, ghiChu: `${mo} → kho ${dich} ${dBD >= 0 ? 'giao thêm' : 'nhận lại'} ${f2(Math.abs(dBD))} BDMT (độ khô ${f4(dk)}); xác nhận khi kiểm kê ${dich}` }, base);
        } else want.B = Object.assign({ loai: sg(dBD), kho, mt: 0, bdmt: Math.abs(dBD), doKho: null, ghiChu: `${mo} → BDMT ${dBD > 0 ? 'thừa' : 'hao hụt'} ${f2(Math.abs(dBD))}` }, base);
      }
      const mtCon = dMT - mtDaChuyen;
      if (Math.abs(mtCon) >= 0.005) want.M = Object.assign({ loai: sg(mtCon), kho, mt: Math.abs(mtCon), bdmt: 0, doKho: null, canBang: true, cbBD: 0, ghiChu: `${mo} → MT ${mtCon > 0 ? 'thừa' : 'thiếu'} ${f2(Math.abs(mtCon))} (chênh cân – giám định)` }, base);
      ['B', 'H', 'M'].forEach(k => {
        const cur = S.phieu.find(p => p.id === id0 + k), w = want[k];   // tra lại trong danh sách: phiếu vừa tạo ở vòng trước không có trong g
        if (!w) { if (cur && !cur.deleted) { cur.deleted = true; cur.deletedReason = 'Chốt kho: hết chênh'; bump(cur); n++; } return; }
        if (!cur) { S.phieu.push(Object.assign({ id: id0 + k, deleted: false, createdAt: nowStr(), createdBy: 'Chốt kho', version: 1 }, w)); n++; return; }
        const doi = cur.deleted || cur.loai !== w.loai || cur.kho !== w.kho || Math.abs((cur.mt || 0) - w.mt) >= 0.0005 || Math.abs((cur.bdmt || 0) - w.bdmt) >= 0.0005 || !!cur.canBang !== !!w.canBang;
        if (doi) { Object.assign(cur, w, { deleted: false }); delete cur.deletedReason; bump(cur); n++; }
      });
      return n;
    };
    // Sổ có tính cả phiếu của chính lần chốt (phiếu cặp có thể đổi BDMT các phiếu khác qua FIFO / bù) nên lặp đến khi khớp thực tế
    let aBD = 0, aMT = 0;
    for (let k = 0; k < 6; k++) {
      n0 += escribe(aBD, aMT);
      resolvedCache = null; dataVer++;
      const full = tonKhoNgay(kho, ngay), eBD = h.ckBD - full.bd, eMT = h.ckMT - full.mt;
      if (Math.abs(eBD) < 0.0005 && Math.abs(eMT) < 0.0005) break;
      aBD += eBD; aMT += eMT;
    }
  });
  if (n0) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n0;
}
// Kiểm tra trước khi chốt kho: kho cần chốt sau (cấu hình chotKhoTruoc, mặc định TS sau DQ) và hao hụt vận chuyển chưa lập phiếu
function chotKhoCanhBao(kho, lo, ngay) {
  const out = [], truoc = (cfg().chotKhoTruoc || { TS: ['DQ'] })[kho] || [];
  truoc.forEach(k => { if (!(S.chotDa || []).some(c => c.kho === k && c.lo === lo && c.ngay <= ngay)) out.push(`Kho <b>${esc(kho)}</b> chốt sau kho <b>${esc(k)}</b>, nhưng <b>${esc(k)}</b> chưa được chốt kho trong lô ${esc(lo)}.`); });
  const hh = vcDangCho().filter(x => x.kho === kho && x.lo === lo);
  if (hh.length) out.push(`Còn <b>${hh.length}</b> tháng hao hụt vận chuyển chưa lập phiếu (${hh.map(x => x.ym).join(', ')}), tổng <b>${f2(hh.reduce((a, x) => a + x.dm, 0))}</b> BDMT.`);
  return out;
}
function chotKho() {
  let ckAck = false; // cảnh báo trước khi chốt: bấm Ghi lần 2 để chốt tiếp
  const khos = S.danhMuc.kho.filter(k => k.active !== false).map(k => k.ma), loMo = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => l.ma), khoDf = cfg().khoTrungChuyen || khos[0];
  modal('Chốt kho (kiểm kê nhanh)', `<div class="msg ok" style="margin-bottom:10px">Dùng sau mỗi tàu cho kho xuất bán (thực tế thường bằng 0), hoặc khi kiểm kê một kho giữa kỳ. Phần mềm đưa tồn sổ của kho chốt về đúng số thực tế tại cuối ngày chốt. Phần chênh BDMT được <b>chuyển về kho nhà máy</b> (mặc định, như cân đối tàu cũ – xác nhận khi kiểm kê / đóng lô kho nhà máy) hoặc ghi ngay thành thừa / hao hụt tại kho chốt. Số phiếu tự tính lại khi sửa phiếu trước ngày chốt.</div><div class="form f2">
    <label for="ck_kho">Kho</label><select id="ck_kho">${khos.map(k => `<option ${k === khoDf ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <label for="ck_ngay">Ngày chốt</label><input type="date" id="ck_ngay" value="${todayISO()}">
    <label for="ck_dot">Lô</label><select id="ck_dot">${loMo.map(l => `<option>${esc(l)}</option>`).join('')}</select>
    <label>Tồn sổ cuối ngày</label><div id="ck_so" style="padding-top:7px">—</div>
    <label for="ck_mt">Thực tế MT</label><input id="ck_mt" inputmode="decimal" value="0">
    <label for="ck_bd">Thực tế BDMT</label><input id="ck_bd" inputmode="decimal" value="0">
    <label for="ck_dich">Ghi kết quả vào kho</label><div><select id="ck_dich" style="width:100%">${khos.map(k => `<option value="${esc(k)}" ${k === (cfg().khoNhaMay || khos[0]) ? 'selected' : ''}>${esc(k)}${k === cfg().khoNhaMay ? ' – chuyển về kho nhà máy' : ''}</option>`).join('')}</select><div class="muted" id="ck_dichm" style="font-size:12px;margin-top:3px"></div></div>
    <label for="ck_ld">Ghi chú</label><input id="ck_ld" placeholder="VD: chốt sau tàu ... ngày ...">
    <div class="full" id="ck_kq"></div><div class="full" id="ck_err"></div></div>`,
    [{ label: 'Huỷ' }, { label: 'Ghi phiếu chốt kho', cls: 'pri', fn: d => {
      const g = id => d.querySelector(id), kho = g('#ck_kho').value, dich = g('#ck_dich').value, ngay = g('#ck_ngay').value, dot = g('#ck_dot').value, tmt = E.toNum(g('#ck_mt').value), tbd = E.toNum(g('#ck_bd').value), gc = g('#ck_ld').value.trim();
      const err = []; if (!ngay) err.push('Chưa chọn ngày.'); if (!dot) err.push('Chưa có lô đang mở.'); if (tmt == null || tbd == null) err.push('Nhập số thực tế MT và BDMT (0 nếu kho trống).'); if (daKhoa(ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}.`);
      if (err.length) { g('#ck_err').innerHTML = `<div class="msg err">${err.join('<br>')}</div>`; return false; }
      const pre = chotKhoCanhBao(kho, dot, ngay);
      if (pre.length && !ckAck) { ckAck = true; g('#ck_err').innerHTML = pre.map(m => `<div class="msg warn">${m}</div>`).join('') + '<div class="muted" style="font-size:12.5px">Bấm "Ghi phiếu chốt kho" lần nữa để chốt tiếp.</div>'; return false; }
      ckAck = false;
      (S.chotDa = S.chotDa || []).push({ kho, lo: dot, ngay, at: nowStr() }); // ghi nhận đã chốt kho trong lô (kể cả khi không có chênh)
      const so = tonKhoNgay(kho, ngay), dMT = tmt - so.mt, dBD = tbd - so.bd;
      if (Math.abs(dMT) < 0.005 && Math.abs(dBD) < 0.005) { save(); toast('Tồn sổ đã đúng bằng thực tế – không cần phiếu chốt.'); return; }
      snapshotUndo(); const id0 = uid('KQK');
      // phiếu giữ số thực tế; syncChotKho dựng / cập nhật các phiếu B (kho chốt), H (kho đích), M (MT)
      S.phieu.push({ id: id0 + 'M', loai: 'TT', ngay, ky: E.kyOf(ngay), dot, kho, mt: 0, bdmt: 0, doKho: null, canBang: true, cbBD: 0, hinhThuc: 'KQL', nguon: 'KQK', chotKho: id0, ckMT: tmt, ckBD: tbd, ckKho: kho, ckDich: dich, ckGc: gc, trangThai: 'THUC_TE', deleted: true, deletedReason: 'Chốt kho: hết chênh', bdmtTay: true, doKhoTheo: 'TAY', createdAt: nowStr(), createdBy: curUser(), version: 1 });
      const mo = `Chốt kho ${kho} ${dVN(ngay)}: thực tế ${f2(tmt)} MT / ${f2(tbd)} BDMT − sổ ${f2(so.mt)} MT / ${f2(so.bd)} BDMT${dich !== kho ? ' – chênh BDMT chuyển về ' + dich : ''}${gc ? ' – ' + gc : ''}`;
      log('CHOT_KHO', id0, mo + ` → chênh ${f2(dMT)} MT / ${f2(dBD)} BDMT`); save(); render();
      toast(`Đã chốt kho ${kho}: chênh ${f2(dMT)} MT / ${f2(dBD)} BDMT.`);
    } }]);
  const d = document.querySelector('dialog[open]'); d.style.width = 'min(820px,96vw)';
  const up = () => { const so = tonKhoNgay(d.querySelector('#ck_kho').value, d.querySelector('#ck_ngay').value), tmt = E.toNum(d.querySelector('#ck_mt').value) || 0, tbd = E.toNum(d.querySelector('#ck_bd').value) || 0;
    d.querySelector('#ck_so').innerHTML = `<b>${f2(so.mt)}</b> MT · <b>${f2(so.bd)}</b> BDMT${so.mt > 0.005 && so.bd > 0 ? ` (độ khô ${f4(so.bd / so.mt)})` : ''}`;
    d.querySelector('#ck_kq').innerHTML = `<div class="msg ${Math.abs(tmt - so.mt) < 0.005 && Math.abs(tbd - so.bd) < 0.005 ? 'ok' : 'warn'}">Kết quả chốt: <b>${f2(tmt - so.mt)} MT</b> · <b>${f2(tbd - so.bd)} BDMT</b> (âm = hao hụt / thiếu, dương = thừa).</div>`; };
  const up2 = () => { const k = d.querySelector('#ck_kho').value, t = d.querySelector('#ck_dich').value; d.querySelector('#ck_dichm').textContent = t === k ? `Kết quả ghi ngay tại ${k} (thừa / hao hụt của ${k}).` : `Chênh BDMT chuyển về ${t} (như cân đối tàu cũ): ${k} về đúng thực tế, ${t} gánh phần chênh và xác nhận khi kiểm kê ${t}. Chênh MT (cân – giám định) xử lý tại ${k}.`; };
  ['#ck_kho', '#ck_ngay', '#ck_mt', '#ck_bd', '#ck_dich'].forEach(id => { d.querySelector(id).addEventListener('input', up); d.querySelector(id).addEventListener('change', up); d.querySelector(id).addEventListener('change', up2); }); up(); up2();
}
// Tính lại kết quả lô đã đóng, giữ nguyên số thực tế đã kiểm kê (dùng khi số liệu trong lô được sửa / dọn sau khi đóng)
function tinhLaiKetQuaLo(ma, lyDo) {
  { const l0 = loOf(ma); if (l0 && l0.luuTru) return toast(`Lô ${ma} đã lưu trữ – Khôi phục lô trước.`); }
  const lo = loOf(ma); if (!lo || lo.trangThai !== 'DONG' || !lo.kiemKe) return toast('Lô chưa đóng hoặc không có số kiểm kê.');
  const kk = lo.kiemKe; if (daKhoa(kk.ngay)) return toast('Ngày kiểm kê thuộc kỳ đã khóa sổ.');
  snapshotUndo();
  const kqTruoc = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma).reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
  const bo = S.phieu.filter(p => !p.deleted && ((p.nguon === 'KQL' && p.kqlLo === ma) || (p.nguon === 'TON_DAU' && ((p.loai === 'XK' && p.dot === ma) || (p.loai === 'TT' && p.dot === kk.loSau && p.ngay === kk.ngay && /từ kiểm kê lô/.test(p.ghiChu || ''))))));
  bo.forEach(p => { p.deleted = true; p.deletedReason = 'Tính lại kết quả lô ' + ma + ': ' + lyDo; bump(p); });
  lo.trangThai = 'MO'; log('MO_LAI_LO', null, `Lô ${ma}: mở lại để tính lại kết quả – ${lyDo}`);
  donCanDoiCu(); resolvedCache = null; issuesCache = null; dataVer++; syncDieuChinh();
  const list = RP(), thm = E.thMap(S.tieuHao);
  const rows = kk.rows.map(r => { let mt = 0, bd = 0; list.filter(p => E.isActive(p) && p.dot === ma && p.kho === r.kho && p.ngay <= kk.ngay).forEach(p => { const c = E.calc(p, thm); mt += c.nMT + c.sMT - c.xMT; bd += c.nBD + c.sBD - c.xBD; }); return Object.assign({}, r, { sbd: bd, smt: mt }); });
  for (const r of rows) { const diff = r.bd - r.sbd, dk = r.dk || (r.smt > 0 ? r.sbd / r.smt : null) || 0.47; if (Math.abs(diff) < 0.005) continue;
    S.phieu.push({ id: uid('KQL'), loai: diff >= 0 ? 'TT' : 'XK', ngay: kk.ngay, ky: E.kyOf(kk.ngay), dot: ma, hinhThuc: 'KQL', kho: r.kho, mt: Math.abs(diff) / dk, doKho: dk, bdmt: Math.abs(diff), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'KQL', kqlLo: ma, trangThai: 'THUC_TE', deleted: false, ghiChu: `Kết quả lô ${ma} kho ${r.kho}: thực tế ${f2(r.bd)} − sổ ${f2(r.sbd)} = ${f2(diff)} BDMT (tính lại). ${r.gt || ''}`, createdAt: nowStr(), createdBy: curUser(), version: 1 }); }
  lo.kiemKe = Object.assign({}, kk, { rows: rows.map(r => ({ kho: r.kho, bd: r.bd, dk: r.dk, gt: r.gt, sbd: r.sbd })) }); lo.trangThai = 'KIEM_KE';
  finalizeLo(ma); save(); render();
  const kqSau = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma).reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
  modal('Đã tính lại kết quả lô ' + ma, `<p>Kết quả lô (thực tế − sổ): <b>${f2(kqTruoc)}</b> → <b>${f2(kqSau)}</b> BDMT. Số thực tế kiểm kê và tồn đầu lô ${esc(kk.loSau)} giữ nguyên.</p>`, [{ label: 'Đóng', cls: 'pri' }]);
}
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
        if (dcs.includes(p.hinhThuc)) r.dc += Math.abs(c.nBD - c.xBD); else if (p.loai !== 'XK' && !['TON_DAU', 'KQL', 'CDXB', 'CDTC', 'DGL'].includes(p.hinhThuc)) r.n += c.nBD + c.sBD; g.set(p.dot, r); }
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

// ================= ĐIỀU HƯỚNG =================
const NAV = [
  ['Số liệu', [['tong-quan', 'Tổng quan'], ['tablet', 'Tại bãi (tablet)'], ['phieu-can', 'Phiếu cân'], ['khoi', 'Phiếu theo nghiệp vụ'], ['phieu', 'Tất cả phiếu'], ['danh-gia', 'Cân đối kho định kỳ'], ['tieu-hao', 'Tỷ lệ tiêu hao'], ['dong-lo', 'Kiểm kê & đóng lô']]],
  ['Báo cáo', [['nxt-kho', 'Nhập – xuất theo kho'], ['xuat-ban', 'Báo cáo xuất bán'], ['tra-cuu', 'Tra cứu nhiều cấp'], ['so-nhat-ky', 'Sổ nhật ký kho'], ['gui-bao-cao', 'Gửi báo cáo tồn ngày'], ['tk-do-kho', 'Thống kê độ khô'], ['so-sanh-nam', 'So sánh nhiều năm'], ['pivot', 'Báo cáo pivot tùy biến'], ['bao-cao', 'Báo cáo in ấn'], ['so-muon', 'Sổ mượn / trả / trao đổi']]],
  ['Kiểm soát', [['kiem-tra', 'Kiểm tra tồn kho'], ['ton-lo', 'Tồn kho theo lô'], ['hao-hut', 'Hao hụt theo lô'], ['nghi-van', 'Dòng nghi vấn'], ['dcam', 'Điều chỉnh âm kho'], ['doi-chieu-lk', 'Đối chiếu liên kho & đối tác'], ['doi-chieu', 'Đối chiếu phiên bản'], ['nhat-ky', 'Nhật ký']]],
  ['Hệ thống', [['huong-dan', 'Hướng dẫn & quy trình'], ['danh-muc', 'Danh mục'], ['cai-dat', 'Cài đặt & sao lưu']]],
];
const TITLES = Object.fromEntries(NAV.flatMap(g => g[1]));
function route() { return (location.hash.slice(1) || 'tong-quan').split('?')[0]; }
function qs() { return new URLSearchParams((location.hash.split('?')[1]) || ''); }
const ICON = {"doi-chieu-lk":"<path d=\"M4 7h12M4 7l3-3M4 7l3 3M20 17H8M20 17l-3-3M20 17l-3 3\"/>", "xuat-ban":"<path d=\"M3 15h18l-2.5 4.5h-13z\"/><path d=\"M7 15V9h7v6M14 11h3l2 4M10 9V5h2\"/>", "kiem-tra":"<path d=\"M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z\"/><path d=\"M8.5 12l2.5 2.5 4.5-5\"/>", "khoi":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>", "quy-tac":"<path d=\"M4 6h16M4 12h10M4 18h7\"/><path d=\"M17 15l2 2 3-4\"/>", "chenh-lech":"<path d=\"M7 7h10M7 7l3-3M7 7l3 3M17 17H7M17 17l-3-3M17 17l-3 3\"/>", "so-sanh-nam":"<path d=\"M4 20V4M4 20h16\"/><path d=\"M7 15l4-5 3 3 5-7\"/><path d=\"M7 18l4-3 3 1 5-4\"/>", "tk-do-kho":"<path d=\"M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z\"/><path d=\"M9 15h6\"/>", "hao-hut":"<path d=\"M4 4v16h16\"/><path d=\"M7 8l4 4 3-3 5 6\"/>", "ton-lo":"<path d=\"M3 7l9-4 9 4-9 4z\"/><path d=\"M3 12l9 4 9-4M3 17l9 4 9-4\"/>", "so-nhat-ky":"<path d=\"M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z\"/><path d=\"M5 17a3 3 0 0 1 3-3h11M9 8h6M9 11h4\"/>", "huong-dan":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 3.8M12 17.2v.1\"/>", "pivot":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"1.5\"/><path d=\"M3 9h18M9 3v18M13 13h5M13 17h5\"/>", "tablet":"<rect x=\"5\" y=\"2.5\" width=\"14\" height=\"19\" rx=\"2\"/><path d=\"M11 18.5h2\"/>", "tong-quan": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>", "phieu-can": "<path d=\"M3 7h11v9H3z\"/><path d=\"M14 10h4l3 3v3h-7\"/><circle cx=\"7\" cy=\"17.5\" r=\"1.6\"/><circle cx=\"17\" cy=\"17.5\" r=\"1.6\"/>", "phieu": "<path d=\"M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z\"/><path d=\"M14 3v5h5M8.5 13h7M8.5 17h4.5\"/>", "duyet": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12.2 2.8 2.8L16.5 9\"/>", "so-muon": "<path d=\"M4 8h14l-3.5-3.5M20 16H6l3.5 3.5\"/>", "tieu-hao": "<path d=\"M19 5 5 19\"/><circle cx=\"7\" cy=\"7\" r=\"2.2\"/><circle cx=\"17\" cy=\"17\" r=\"2.2\"/>", "dong-lo": "<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"1.5\"/><path d=\"M9 4h6v3H9zM9 14l2.2 2.2L15.5 12\"/>", "nxt-kho": "<path d=\"M3 21V9l9-5 9 5v12\"/><path d=\"M7 21v-8h10v8M7 17h10\"/>", "tra-cuu": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"m20 20-4.2-4.2\"/>", "bao-cao": "<path d=\"M7 9V3h10v6\"/><rect x=\"3\" y=\"9\" width=\"18\" height=\"8\" rx=\"1.5\"/><path d=\"M7 14h10v7H7z\"/>", "danh-gia": "<path d=\"M3 17l6-6 4 4 8-8\"/><path d=\"M15 7h6v6\"/>", "can-doi": "<path d=\"M12 3v17M6 20h12M5 7h14\"/><path d=\"m5 7-3 6.5h6zM19 7l-3 6.5h6z\"/>", "bckk": "<path d=\"m12 3 9 5-9 5-9-5z\"/><path d=\"m3 13 9 5 9-5\"/>", "nxt": "<path d=\"M5 20V11M11 20V5M17 20v-7M3 20h18\"/>", "th-nxt": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"1.5\"/><path d=\"M3 10h18M3 15h18M9 4v16\"/>", "nghi-van": "<path d=\"M12 3.5 2.5 20h19z\"/><path d=\"M12 10v4.5M12 17.2v.1\"/>", "doi-chieu": "<path d=\"M8 3v12M16 21V9\"/><path d=\"m5 6 3-3 3 3M13 18l3 3 3-3\"/>", "nhat-ky": "<path d=\"M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5\"/><path d=\"M3.5 3.5v5h5M12 7.5V12l3 2\"/>", "danh-muc": "<path d=\"M9 6h12M9 12h12M9 18h12\"/><circle cx=\"4.5\" cy=\"6\" r=\"1\"/><circle cx=\"4.5\" cy=\"12\" r=\"1\"/><circle cx=\"4.5\" cy=\"18\" r=\"1\"/>", "cai-dat": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1\"/>"};
function renderNav() {
  const r = route(), n = openIssues().filter(i => i.level === 'CAO').length, nd = S.phieu.filter(p => !p.deleted && p.trangThai === 'CHO_DUYET').length;
  $('#nav').innerHTML = NAV.map(([g, items]) => `<h6>${g}</h6>` + items.map(([k, t]) =>
    `<a href="#${k}" class="${r === k ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg><span class="lbl">${t}</span>${k === 'nghi-van' && n ? `<span class="cnt" title="Nghi vấn mức cao chưa xem xét">${n}</span>` : ''}${k === 'duyet' && nd ? `<span class="cnt" title="Phiếu chờ duyệt">${nd}</span>` : ''}</a>`).join('')).join('');
}
function renderUser() {
  const el = $('#uSel'); if (!el) return;
  if (!S.users || !S.users.length) S.users = [{ ten: 'Người dùng 1' }, { ten: 'Người dùng 2' }, { ten: 'Người dùng 3' }];
  el.innerHTML = S.users.map(u => `<option ${u.ten === curUser() ? 'selected' : ''}>${esc(u.ten)}</option>`).join('');
}
function renderFoot() {
  renderUser();
  const n = S.phieu.filter(p => !p.deleted).length;
  $('#foot').innerHTML = NATIVE
    ? `${n} phiếu · ${S.canXe.length} phiếu cân<br>${dirty ? 'Đang lưu…' : lastSavedAt ? 'Đã lưu lúc ' + lastSavedAt.toLocaleTimeString('vi-VN') : 'Dữ liệu SQLite trên máy'}${khoaDen() ? '<br>Khóa sổ đến ' + dVN(khoaDen()) : ''}`
    : `${n} phiếu · ${S.snapshots.length} bản chốt<br>Lưu trên máy này${DB.db ? '' : ' (<b>chưa lưu được</b>)'}`;
  $('#src').textContent = S.source ? `Nguồn: ${S.source}` : '';
}
// ================= XUẤT BÁO CÁO THEO MÀN HÌNH (đúng bộ lọc đang chọn) – Excel định dạng & PDF =================
let CUR_REPORT = null; // màn hình có bảng đặc thù tự gán hàm trả về mẫu báo cáo
function mauBaoCao(o) { const cty = company(); return Object.assign({ cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], landscape: true, sub: [] }, o); }
function boLocManHinh() { // mô tả bộ lọc đang chọn trên màn hình
  const m = $('#main'), out = [];
  m.querySelectorAll('.tabs a.on').forEach(a => out.push(a.textContent.replace(/\(\d[\d.,]*\)/g, '').trim()));
  m.querySelectorAll('.bar-f select, .bar-f input, .pad select, .pad input[type=date]').forEach(e => {
    if (e.closest('dialog') || e.type === 'checkbox' || e.type === 'hidden' || e.disabled) return;
    if (e.tagName === 'SELECT') { if (e.value === '') return; const t = ((e.selectedOptions[0] || {}).textContent || e.value).trim(), o0 = (e.options[0] || {}).textContent || '', lb = /^Mọi /.test(o0) ? o0.replace(/^Mọi /, '') : ((e.closest('label') || {}).firstChild || {}).textContent || ''; out.push(lb && lb.trim() ? `${lb.trim().replace(/^./, c => c.toUpperCase())}: ${t}` : t); }
    else if (e.type === 'date') { if (e.value) { const lb = (e.closest('label') || {}).textContent || ''; out.push(`${/đến/i.test(lb) ? 'đến' : 'từ'} ${dVN(e.value)}`); } }
    else if (e.value && e.value.trim()) out.push(`tìm "${e.value.trim()}"`);
  });
  m.querySelectorAll('[data-kieu].pri, [data-tt].pri').forEach(b => { const t = b.textContent.replace(/\(\d+\)/, '').trim(); if (t && !/^Mọi|^Tất cả/.test(t)) out.push(t); });
  return out.length ? 'Bộ lọc: ' + out.join(' · ') : 'Toàn bộ số liệu';
}
function domBaoCao() { // đọc đúng các bảng đang hiển thị trên màn hình
  const main = $('#main'), tables = [...main.querySelectorAll('table.g')].filter(t => !t.closest('dialog') && t.querySelector('thead'));
  if (!tables.length) return null;
  const txt = el => { if (!el) return ''; const c = el.cloneNode(true); c.querySelectorAll('button, input, select, .btn').forEach(x => x.remove()); c.querySelectorAll('br').forEach(b => b.replaceWith(' ')); c.querySelectorAll('*').forEach(x => x.before(' ')); return (c.textContent || '').replace(/\s+/g, ' ').trim(); };
  const ths = [...tables[0].querySelectorAll('thead tr:last-child th')];
  const bo = ths.map((th, i) => tables.every(t => [...t.querySelectorAll('tbody tr, tfoot tr')].every(tr => !tr.children[i] || !txt(tr.children[i]) || (tr.children.length === 1))) || (!txt(th) && tables.every(t => [...t.querySelectorAll('tbody tr')].every(tr => !tr.children[i] || !txt(tr.children[i])))));
  const cols = ths.map((th, i) => ({ h: txt(th), num: th.classList.contains('num'), i })).filter((c, i) => !bo[i]);
  const so = t => { const m = String(t).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/); return m ? E.toNum(m[0].replace(/[\s+]/g, '').replace('−', '-')) : null; };
  const rows = [], dec = cols.map(() => -1), dai = cols.map(() => 0), tong = cols.map(() => 0), dem = cols.map(() => 0);
  tables.forEach((t, ti) => {
    if (tables.length > 1) { const h = t.closest('.panel') && t.closest('.panel').querySelector('header h2'); rows.push({ label: h ? h.textContent.trim() : `Bảng ${ti + 1}` }); }
    const lay = (tr, kind) => { const raw = [...tr.children]; if (raw.length === 1 && raw[0].colSpan > 1) { const tx = txt(raw[0]); if (tx && !raw[0].classList.contains('empty')) rows.push({ label: tx }); return; }
      const td = []; raw.forEach(el => { td.push(el); for (let k = 1; k < (el.colSpan || 1); k++) td.push(null); }); // trải ô gộp cột về đúng vị trí cột
      if (false) { const tx = td[0].textContent.trim(); if (tx && !td[0].classList.contains('empty')) rows.push({ label: tx }); return; }
      const cells = cols.map((c, k) => { const el = td[c.i]; if (!el) return null; const tx = txt(el), isN = c.num || el.classList.contains('num'), tk = isN ? (String(tx).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/) || [tx])[0] : tx; if ((el.colSpan || 1) === 1) { dai[k] = Math.max(dai[k], Math.min(tk.length, 60)); if (tk) { tong[k] += Math.min(tk.length, 80); dem[k]++; } }
        if (c.num || el.classList.contains('num')) { const v = so(tx); if (v != null) { const m = (String(tx).match(/^[+−-]?\s*\d[\d.]*(,\d+)?/)[0]).match(/,(\d+)$/); dec[k] = Math.max(dec[k], m ? m[1].length : 0); return v; } } return tx || null; });
      if (cells.some(v => v != null && v !== '')) rows.push({ cells, kind }); };
    t.querySelectorAll('tbody tr').forEach(tr => { if (!tr.querySelector('td.empty') && !tr.classList.contains('sp')) lay(tr, tr.classList.contains('sub') ? 'sub' : undefined); });
    t.querySelectorAll('tfoot tr').forEach(tr => lay(tr, 'total'));
  });
  const keep = cols.map((c, k) => rows.some(r => r.cells && r.cells[k] != null && r.cells[k] !== '')); // bỏ cột trống hoàn toàn
  rows.forEach(r => { if (r.cells) r.cells = r.cells.filter((v, k) => keep[k]); });
  return mauBaoCao({ title: ($('#title').textContent || 'Báo cáo').toUpperCase(), sub: [boLocManHinh(), `Lập ngày ${dVN(todayISO())}`],
    cols: cols.filter((c, k) => keep[k]).map((c, k0) => { const k = cols.indexOf(c), hw = Math.max(...c.h.split(' ').map(x => x.length)) + 3, tb = dem[k] ? tong[k] / dem[k] : 0;
      const w = c.num ? Math.max(10, hw, dai[k] + 3) : Math.max(7, hw, Math.min(40, Math.max(Math.round(tb * 1.15) + 3, dai[k] <= 16 ? dai[k] + 2 : 0)));
      return { h: c.h, w, a: c.num ? 'r' : (dai[k] <= 12 ? 'c' : 'l'), f: c.num ? (dec[k] >= 4 ? 'n4' : dec[k] <= 0 ? 'n0' : 'n2') : undefined }; }), rows });
}
async function xuatManHinh(kieu) {
  const r = route(); let m = null;
  try {
    if (r === 'so-nhat-ky' && NKK.lim < 1e8) { const l0 = NKK.lim; NKK.lim = 1e9; render(); m = CUR_REPORT ? CUR_REPORT() : domBaoCao(); NKK.lim = l0; render(); }
    else m = CUR_REPORT ? CUR_REPORT() : domBaoCao();
  } catch (e) { console.error(e); }
  if (!m || !m.rows || !m.rows.length) { if (kieu === 'xlsx' && S.phieu.length) return modal('Xuất Excel', '<p>Màn hình này không có bảng để xuất theo bộ lọc. Xuất <b>toàn bộ dữ liệu</b> (nhiều sheet) thay thế?</p>', [{ label: 'Huỷ' }, { label: 'Xuất toàn bộ', cls: 'pri', fn: () => exportExcel('all') }]); return toast('Màn hình này không có bảng để xuất.'); }
  if (kieu === 'xlsx') return reportExcel(m);
  const html = reportHtml(m);
  if (NATIVE) { const p = await window.native.savePdf({ html, landscape: m.landscape !== false, defaultName: (m.title || 'Bao_cao').replace(/[^\w\sÀ-ỹ-]/g, '').trim().replace(/\s+/g, '_') + '_' + todayISO() + '.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); }
  else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
}
function render() {
  if (ensureCatalog()) dataVer++; cacheOk();
  const r = route();
  $('#title').textContent = TITLES[r] || 'Tổng quan';
  renderNav(); renderFoot();
  const v = VIEWS[r] || VIEWS['tong-quan'];
  if (!S.phieu.length && !S.canXe.length && r === 'tong-quan') { $('#main').innerHTML = emptyState(); bindEmpty(); return; }
  CUR_REPORT = null;
  $('#main').innerHTML = (XEM_LT ? `<div class="msg warn" style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><b>Đang xem tệp lưu trữ ${esc(XEM_LT.file)}</b><span>(chỉ xem – không sửa, không lưu)</span><span style="flex:1"></span><button class="btn sm pri" id="lt_thoat">Thoát xem lưu trữ</button></div>` : ltNote(r)) + v.html();
  if (v.bind) v.bind();
  { const b = $('#lt_thoat'); if (b) b.onclick = thoatXemLT; }
}
function emptyState() {
  return `<div class="panel"><div class="empty"><b>Chưa có số liệu</b>
  Nhập file báo cáo xe đã cân xuất từ phần mềm cân để tạo phiếu nhập / xuất tự động.<br>
  Hàng mượn, điều chỉnh, độ khô, tiêu hao, kiểm kê… nhập thủ công trong app. Dữ liệu chỉ lưu trên máy này.<br><br>
  <button class="btn pri" id="eImport">Nhập phiếu cân</button> <a class="btn" href="#phieu">Nhập phiếu thủ công</a> <button class="btn" id="eRestore">Khôi phục từ bản sao lưu</button></div></div>`;
}
function bindEmpty() { $('#eImport').onclick = () => $('#fImport').click(); $('#eRestore').onclick = () => $('#fRestore').click(); }

// ================= VIEWS =================
const VIEWS = {};

// ---------- Tổng quan ----------
const TQ = { lo: '', ky: undefined }; // ky: kỳ (yyyy-MM) đang xem; undefined = kỳ mới nhất có phiếu; '' = mọi kỳ
// Kỳ mặc định của Tổng quan: lô đã chốt → tháng chốt; lô đang mở → tháng có phiếu gần nhất của lô; mọi lô → tháng hiện hành
function kyMacDinhTQ() {
  if (!TQ.lo) return todayISO().slice(0, 7);
  const lo = loOf(TQ.lo);
  if (lo && lo.trangThai === 'DONG' && lo.ngayDong) return lo.ngayDong.slice(0, 7);
  const ks = S.phieu.filter(p => !p.deleted && p.dot === TQ.lo && p.ngay).map(p => p.ngay.slice(0, 7)).sort();
  return ks.length ? ks[ks.length - 1] : todayISO().slice(0, 7);
}
VIEWS['tong-quan'] = {
  html() {
    if (TQ.lo && !loChoices().includes(TQ.lo)) TQ.lo = '';
    const RPf = TQ.lo ? RP().filter(p => p.dot === TQ.lo) : RP();
    const b = E.bckk(RPf, S.tieuHao), g = b.grand;
    // Kỳ: nhập sản xuất và xuất bán trong kỳ (theo tháng của ngày phiếu), cùng phạm vi lô đang chọn
    const kyList = [...new Set(RP().filter(p => !p.deleted && p.ngay).map(p => p.ngay.slice(0, 7)))].sort().reverse();
    // Kỳ mặc định: lô đã chốt → tháng ngày chốt (không chọn được); lô đang mở → tháng gần nhất của lô; mọi lô → tháng hiện hành
    const loTq = TQ.lo ? loOf(TQ.lo) : null, kyKhoa = !!(loTq && loTq.trangThai === 'DONG' && loTq.ngayDong);
    if (kyKhoa) TQ.ky = loTq.ngayDong.slice(0, 7);
    else if (TQ.ky === undefined) TQ.ky = kyMacDinhTQ();
    const kyOpts = [...new Set([...kyList, TQ.ky].filter(Boolean))].sort().reverse();
    const kyLoc = TQ.ky ? RPf.filter(p => p.ngay && p.ngay.startsWith(TQ.ky)) : RPf, thmK = E.thMap(S.tieuHao);
    const sxK = kyLoc.filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const c = E.calc(p, thmK); a.mt += c.sMT; a.bd += c.sBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const xbK = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && !p.canBang && nhomHT(p.hinhThuc) === 'XUAT_BAN').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    // Hao hụt bãi = phần tiêu hao trên gỗ nguyên liệu (klGo × tỷ lệ tiêu hao); hao hụt vận chuyển = phiếu HH lập từ định mức bốc xếp
    const haoBai = kyLoc.filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const th = thmK.get(`${p.ky}|${p.dot}`); if (th == null) return a; const mt = (p.klGo || 0) * th; a.mt += mt; a.bd += mt * (p.doKho || 0); a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const haoVC = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC')).reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.effBdmt(p) || 0; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    // Xuất trung chuyển: đúng nhóm "Xuất trung chuyển" của danh sách phiếu (trung chuyển nội bộ / trung chuyển xuất bán)
    const xtcK = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && kieuOf(p) === 'Xuất trung chuyển').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const kyTen = TQ.ky ? `${TQ.ky.slice(5)}/${TQ.ky.slice(0, 4)}` : 'mọi kỳ';
    const pIdLo = TQ.lo ? new Set(RPf.map(p => p.id)) : null;
    const iss = openIssues().filter(i => !pIdLo || (i.id && pIdLo.has(i.id))), cao = iss.filter(i => i.level === 'CAO').length;
    const kk = TQ.lo ? null : latestKiemKe();
    // Lô đã có kết quả kiểm kê (KQL): lệch = hao hụt thực của lô, cộng các kho; dương = hao hụt
    const kkLo = TQ.lo ? S.danhMuc.kho.filter(k => k.active).map(k => haoHutLo(TQ.lo, k.ma)).filter(r => r && r.kiemKe) : [];
    const lech = kk ? g.clBD - kk.total : kkLo.length ? kkLo.reduce((a, r) => a + r.hh, 0) : null;
    const maxAbs = Math.max(1, ...b.groups.flatMap(x => x.kids.map(k => Math.abs(k.clBD))));
    const bar = v => { const w = Math.min(50, Math.abs(v) / maxAbs * 50); return `<div class="bar"><i class="${v < 0 ? 'n' : 'p'}" style="width:${w}%"></i></div>`; };
    const rb = E.runningBalance(RPf, S.tieuHao);
    const top = iss.slice(0, 6), m = byId();
    return `
    <div class="panel"><div class="bar-f"><label>Lô <select id="tq_lo"><option value="">Mọi lô</option>${loChoices().map(l => `<option ${l === TQ.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Kỳ <select id="tq_ky" ${kyKhoa ? 'disabled title="Lô đã chốt: kỳ là tháng chốt lô"' : ''}>${kyOpts.map(k => `<option value="${k}" ${k === TQ.ky ? 'selected' : ''}>${k.slice(5)}/${k.slice(0, 4)}</option>`).join('')}<option value="" ${TQ.ky === '' ? 'selected' : ''}>Mọi kỳ</option></select></label><span class="muted" style="font-size:12.5px">${TQ.lo ? `Đang xem riêng lô ${esc(TQ.lo)}: tồn, cân kho, tồn lũy kế, hàng tồn lâu và nghi vấn chỉ tính phiếu của lô này.` : 'Chọn một lô để xem tổng quan riêng cho lô đó.'}</span></div></div>
    <div class="ledger">
      <div><small>Tồn sổ BDMT</small><strong class="${sgn(g.clBD)}">${f2(g.clBD)}</strong><em>Nhập ${f2(g.tnBD)} · Xuất ${f2(g.xBD)}</em></div>
      <div><small>Tồn sổ MT</small><strong class="${sgn(g.clMT)}">${f2(g.clMT)}</strong><em>Nhập ${f2(g.tnMT)} · Xuất ${f2(g.xMT)}</em></div>
      <div><small>Nhập sản xuất trong kỳ (${kyTen})</small><strong>${f2(sxK.mt)} MT</strong><em>BDMT ${f2(sxK.bd)} · ${sxK.n} phiếu</em></div>
      <div><small>Xuất bán trong kỳ (${kyTen})</small><strong>${f2(xbK.mt)} MT</strong><em>BDMT ${f2(xbK.bd)} · ${xbK.n} phiếu</em></div>
      <div><small>Xuất trung chuyển trong kỳ (${kyTen})</small><strong>${f2(xtcK.mt)} MT</strong><em>BDMT ${f2(xtcK.bd)} · ${xtcK.n} phiếu</em></div>
      <div><small>Hao hụt bãi trong kỳ (${kyTen})</small><strong>${f2(haoBai.mt)} MT</strong><em>BDMT ${f2(haoBai.bd)} · ${haoBai.n} phiếu nhập SX</em></div>
      <div><small>Hao hụt vận chuyển trong kỳ (${kyTen})</small><strong>${f2(haoVC.mt)} MT</strong><em>BDMT ${f2(haoVC.bd)} · ${haoVC.n} phiếu HH</em></div>
      <div><small>Lệch so với kiểm kê (BDMT)</small><strong class="${lech == null ? 'muted' : sgn(-Math.abs(lech))}" ${lech == null ? 'style="font-size:19px"' : ''}>${lech == null ? (TQ.lo ? 'Lô chưa kiểm kê' : 'Chưa kiểm kê') : f2(lech)}</strong><em>${kk ? `Kiểm kê ${kk.ngay}: ${f2(kk.total)}` : kkLo.length ? `Kiểm kê lô ${dVN(kkLo.map(r => r.kqNgay).sort().pop())} · các kho cộng lại` : TQ.lo ? 'Lô này chưa có kết quả kiểm kê (KQL)' : '<a href="#kiem-ke">Nhập biên bản kiểm kê</a>'}</em></div>
      <div><small>Hàng tồn lâu (trên ${cfg().tonLauNgay || 60} ngày)</small>${(() => { const lim = new Date(Date.now() - (cfg().tonLauNgay || 60) * 864e5).toISOString().slice(0, 10); let m = 0, b = 0; const ks = new Set(); for (const k of RS().kho.values()) for (const l of k.q) if (l.ngay < lim && (!TQ.lo || l.dot === TQ.lo)) { m += l.mt; b += l.bd; ks.add(k.kho); } return `<strong class="${b > 0.5 ? 'neg' : ''}">${f2(b)}</strong><em>BDMT · ${f2(m)} MT${ks.size ? ' · kho ' + [...ks].join(', ') : ''}</em>`; })()}</div>
      <div><small>Nghi vấn chưa xem xét</small><strong class="${cao ? 'neg' : ''}">${iss.length}</strong><em>${cao} mức cao · <a href="#nghi-van">xem danh sách</a></em></div>
    </div>
    <div class="panel"><header><h2>Cân kho theo đợt và kho</h2><span class="hint">Chênh lệch = tổng nhập (TT + SX sau tiêu hao) − xuất. Vạch giữa là 0.</span></header>
      <table class="scale">${b.groups.map(gr => `
        <tr class="grp"><td>Đợt ${esc(gr.key)}</td><td class="num">${f2(gr.total.clMT)} MT</td><td></td><td class="num big ${sgn(gr.total.clBD)}">${f2(gr.total.clBD)}</td><td class="muted">BDMT</td></tr>` +
        gr.kids.map(k => `<tr class="kid"><td class="kid-l">${esc(k.key)}</td><td class="num muted">${f2(k.clMT)} MT</td><td style="width:40%">${bar(k.clBD)}</td><td class="num big ${sgn(k.clBD)}">${f2(k.clBD)}</td><td class="muted">BDMT</td></tr>`).join('')).join('')}
      </table></div>
    <div class="grid2">
      <div class="panel"><header><h2>Tồn BDMT lũy kế theo kho</h2></header><div class="pad">${rb.map(s => spark(s)).join('')}</div></div>
      <div class="panel"><header><h2>Cần xem trước</h2><a class="btn sm" href="#nghi-van">Tất cả</a></header>
        <table class="g compact"><tbody>${top.map(i => { const p = m.get(i.id); return `<tr class="${p ? 'click' : ''}" data-id="${i.id || ''}"><td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${p ? `${LOAI[p.loai]} · ${p.ngay}` : ''}</td><td class="wrap">${esc(i.msg)}</td></tr>`; }).join('') || '<tr><td class="empty">Không có nghi vấn.</td></tr>'}</tbody></table>
      </div>
    </div>`;
  },
  bind() { bindRowOpen(); const f = $('#tq_lo'); if (f) f.onchange = e => { TQ.lo = e.target.value; TQ.ky = undefined; render(); }; const fk = $('#tq_ky'); if (fk) fk.onchange = e => { TQ.ky = e.target.value; render(); }; },
};
function spark(s) {
  const pts = s.series; if (pts.length < 2) return '';
  const W = 560, H = 110, xs = pts.map(p => Date.parse(p.ngay)), ys = pts.map(p => p.bd);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys);
  const X = x => 4 + (x - x0) / (x1 - x0 || 1) * (W - 8), Y = y => 6 + (y1 - y) / (y1 - y0 || 1) * (H - 12);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(Date.parse(p.ngay)).toFixed(1)},${Y(p.bd).toFixed(1)}`).join('');
  return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between"><b>${esc(s.kho)}</b><span class="num ${sgn(s.bd)}">${f2(s.bd)} BDMT · thấp nhất ${f2(s.minBD)}</span></div>
  <svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Tồn BDMT lũy kế kho ${esc(s.kho)}">
  <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-dasharray="3 3" opacity=".35"/>
  <path d="${d}" fill="none" stroke="var(--accent)" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>
  <div class="muted" style="display:flex;justify-content:space-between;font-size:12px"><span>${pts[0].ngay}</span><span>${pts[pts.length - 1].ngay}</span></div></div>`;
}
function latestKiemKe() {
  if (!S.kiemKe.length) return null;
  const ngay = S.kiemKe.map(k => k.ngay).sort().pop();
  const rows = S.kiemKe.filter(k => k.ngay === ngay);
  return { ngay, rows, total: rows.reduce((s, k) => s + (k.bdmt || 0), 0) };
}

// ---------- Phiếu ----------
const PF = { loai: 'ALL', kieu: '', q: '', dot: '', kho: '', ht: '', lv: '', del: false, preset: '', sort: 'ngay', dir: 1, group: '', hidden: {}, sel: new Set(), cf: {}, collapsed: new Set(), last: null };
const RH = 34; // chiều cao dòng lưới (px) – dùng cho cuộn ảo
function gridCols(loai, thm, ibp) {
  const n2 = v => (v == null ? '' : f2(v)), n4 = v => (v == null ? '' : f4(v));
  const st = p => p.nguon === 'DAO' ? 'Phiếu đảo' : p.daHuy ? 'Đã hủy (đảo)' : ST[p.trangThai || 'THUC_TE'] || p.trangThai;
  const src = p => p.nguon === 'CAN' ? `Cân ${(p.canIds || []).length} xe` : p.src && p.src.row ? 'File cũ d.' + p.src.row : p.nguon && p.nguon !== 'DAO' ? p.nguon : 'Thủ công';
  const dkS = p => p.loai === 'SX' ? (p.dkNguon || '') + (p.dkTam ? ' (tạm)' : '') : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo xuất' : p.bdmtTay ? 'BDMT tay' : '';
  const sx = loai === 'SX', mix = loai !== 'SX';
  const cols = [
    { k: 'ngay', t: 'Ngày', v: p => p.ngay, txt: p => dVN(p.ngay), frz: true },
    { k: 'soCT', t: 'Số phiếu', v: p => p.soCT || '', txt: p => p.soCT || '' },
    { k: 'kieu', t: 'Kiểu phiếu', v: p => kieuOf(p), txt: p => kieuOf(p) },
    { k: 'dot', t: 'Lô', v: p => p.dot, txt: p => p.dot || '' },
    { k: 'hinhThuc', t: 'Hình thức', v: p => p.hinhThuc, txt: p => p.hinhThuc, tip: p => htTen(p.hinhThuc) },
    { k: 'kho', t: 'Kho', v: p => p.kho, txt: p => p.kho },
  ];
  const RM0 = new Map(S.phieu.map(p => [p.id, p])), REV0 = new Map(); S.phieu.forEach(x => { if (x.pairId && !x.deleted) REV0.set(x.pairId, x); });
  const doiUng = p => { if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') return '— (hao hụt, không nhập kho nào)'; const pr = (p.pairId && RM0.get(p.pairId)) || (p.loai === 'TT' && REV0.get(p.id)); return pr ? (pr.loai === 'XK' ? '← ' : '→ ') + pr.kho + (pr.soCT ? ' · ' + pr.soCT : '') : p.doiTac ? p.doiTac : ''; };
  if (!sx) cols.push({ k: 'doiUng', t: 'Kho đối ứng / đối tác', v: doiUng, txt: doiUng });
  if (sx) cols.push({ k: 'klGo', t: 'KL gỗ keo', n: 1, v: p => p.klGo, txt: p => n2(p.klGo) }, { k: 'mauDN', t: 'Mẫu ĐN', n: 1, v: p => p.mauDN, txt: p => n4(p.mauDN) }, { k: 'mauDH', t: 'Mẫu ĐH', n: 1, v: p => p.mauDH, txt: p => n4(p.mauDH) });
  const c = p => E.calc(p, thm);
  const isSX = p => p.loai === 'SX';
  cols.push({ k: 'mt', t: sx ? 'MT sau tiêu hao' : 'MT', n: 1, v: p => (isSX(p) ? c(p).sMT : p.mt), txt: p => n2(isSX(p) ? c(p).sMT : p.mt), sum: 1 },
    { k: 'doKho', t: 'Độ khô', n: 1, v: p => p.doKho, txt: p => n4(p.doKho) },
    { k: 'dkNguon', t: 'Nguồn độ khô', v: dkS, txt: dkS },
    { k: 'bdmt', t: 'BDMT', n: 1, v: p => (isSX(p) ? c(p).sBD : E.effBdmt(p)), txt: p => n2(isSX(p) ? c(p).sBD : E.effBdmt(p)), sum: 1 },
    { k: 'dk2', t: 'Độ khô đối chiếu', n: 1, v: p => p.dkThucTe != null ? p.dkThucTe : null, txt: p => (p.dkTraTheoXuat ? 'theo xuất' : n4(p.dkThucTe)), tip: () => 'Độ khô trả mượn thực tế (đối tác xác nhận)' },
    { k: 'cd', t: 'Cân đối', v: p => (p.canDoiId || p.canDoiTcId ? 'Đã cân đối' : ''), txt: p => (p.canDoiId || p.canDoiTcId ? 'Đã cân đối' : '') },
    { k: 'trangThai', t: 'Trạng thái', v: st, txt: st },
    { k: 'nguon', t: 'Chứng từ', v: src, txt: src },
    { k: 'ghiChu', t: 'Ghi chú', v: p => p.ghiChu || '', txt: p => p.ghiChu || '', wide: 1 });
  return cols;
}
function gridRows(cols, ibp) {
  let rows = filteredPhieu(ibp);
  const cf = PF.cf;
  for (const col of cols) {
    const f = (cf[col.k] || '').trim(); if (!f) continue;
    const m = col.n && f.match(/^([<>]=?|=)\s*(-?[\d.,]+)$/);
    if (m) { const x = E.toNum(m[2]); rows = rows.filter(p => { const v = col.v(p); if (v == null) return false; return m[1] === '>' ? v > x : m[1] === '>=' ? v >= x : m[1] === '<' ? v < x : m[1] === '<=' ? v <= x : Math.abs(v - x) < 0.005; }); }
    else { const q = f.toLowerCase(); rows = rows.filter(p => String(col.txt(p)).toLowerCase().includes(q)); }
  }
  const sc = cols.find(c => c.k === PF.sort) || cols[0];
  rows.sort((a, b) => { const x = sc.v(a), y = sc.v(b); if (x === y) return 0; if (x == null) return -PF.dir; if (y == null) return PF.dir; return (x > y ? 1 : -1) * PF.dir; });
  return rows;
}
const GROUPS = { '': 'Không nhóm', kho: 'Kho', dot: 'Lô', hinhThuc: 'Hình thức', thang: 'Tháng', trangThai: 'Trạng thái' };
function gridItems(rows, cols) {
  if (!PF.group) return rows.map(p => ({ p }));
  const key = p => PF.group === 'thang' ? p.ngay.slice(0, 7) : PF.group === 'trangThai' ? cols.find(c => c.k === 'trangThai').v(p) : p[PF.group] || '(trống)';
  const g = new Map(); rows.forEach(p => { const k = key(p); if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  const out = [];
  [...g.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).forEach(([k, ps]) => {
    const sums = {}; cols.filter(c => c.sum).forEach(c => (sums[c.k] = ps.filter(p => E.isActive(p)).reduce((s, p) => s + (c.v(p) || 0), 0)));
    out.push({ g: k, n: ps.length, sums, label: PF.group === 'thang' ? `Tháng ${k.slice(5)}/${k.slice(0, 4)}` : `${GROUPS[PF.group]} ${k}` + (PF.group === 'hinhThuc' ? ' – ' + htTen(k) : PF.group === 'kho' ? ' – ' + khoTen(k) : '') });
    if (!PF.collapsed.has(k)) ps.forEach(p => out.push({ p }));
  });
  return out;
}
// ===== Bộ lọc phiếu (lõi HAK Smart Filter): trạng thái PF ⇄ trạng thái chuẩn của lõi, bộ lọc đã lưu, chip điều kiện =====
const SF_STORE = { getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { localStorage.setItem(k, v); } };
const SF_PRESET = SF.presets(SF_STORE);
function pfToSf() {
  const sel = {}, one = {}, flag = {};
  if (PF.dot) sel.dot = [PF.dot]; if (PF.kho) sel.kho = [PF.kho]; if (PF.ht) sel.ht = [PF.ht];
  if (PF.lv) one.lv = PF.lv; if (PF.loai && PF.loai !== 'ALL') one.loai = PF.loai; if (PF.kieu) one.kieu = PF.kieu;
  if (PF.del) flag.del = true;
  return { q: PF.q, tu: PF.from, den: PF.to, ky: '', sel, one, flag };
}
function sfToPf(st) {
  const s = SF.normalize(st);
  PF.q = s.q; PF.from = s.tu; PF.to = s.den;
  PF.dot = (s.sel.dot || [])[0] || ''; PF.kho = (s.sel.kho || [])[0] || ''; PF.ht = (s.sel.ht || [])[0] || '';
  PF.lv = s.one.lv || ''; PF.loai = s.one.loai || 'ALL'; PF.kieu = s.one.kieu || ''; PF.del = !!s.flag.del;
  PF.sel.clear(); PF.cf = {};
}
function fChipsHtml() {
  const c = [];
  if (PF.q) c.push(['q', `Tìm: ${PF.q}`]);
  if (PF.from || PF.to) c.push(['date', `Ngày: ${PF.from ? dVN(PF.from) : '…'} → ${PF.to ? dVN(PF.to) : '…'}`]);
  if (PF.dot) c.push(['dot', `Lô: ${PF.dot}`]);
  if (PF.kho) c.push(['kho', `Kho: ${PF.kho}`]);
  if (PF.ht) c.push(['ht', `Hình thức: ${PF.ht} ${htTen(PF.ht)}`.trim()]);
  if (PF.lv) c.push(['lv', PF.lv === 'any' ? 'Có nghi vấn' : 'Nghi vấn cao']);
  if (PF.del) c.push(['del', 'Có phiếu đã huỷ']);
  if (PF.kieu) c.push(['kieu', `Kiểu: ${PF.kieu}`]);
  if (!c.length) return '<span class="muted" style="font-size:12.5px">Đang xem toàn bộ phiếu (không có điều kiện lọc)</span>';
  return c.map(([k, t]) => `<span class="fchip">${esc(t)}<button data-chip="${k}" aria-label="Bỏ điều kiện ${esc(t)}" title="Bỏ điều kiện">✕</button></span>`).join('') + '<button class="fclear" id="fclr">Bỏ tất cả</button>';
}
function fChipRemove(k) {
  if (k === 'q') PF.q = ''; else if (k === 'date') { PF.from = ''; PF.to = ''; }
  else if (k === 'kieu') PF.kieu = ''; else if (k === 'lv') PF.lv = ''; else if (k === 'del') PF.del = false;
  else PF[k] = '';
  PF.preset = ''; PF.sel.clear();
}
// ===== Bộ lọc đã lưu và chip điều kiện cho các màn hình khác (dùng chung lõi HAK Smart Filter) =====
// Mỗi màn hình khai báo: đối tượng trạng thái bộ lọc, giá trị mặc định, khóa ngày (tu / den), cờ (true/false), nhãn.
const SF_SCREENS = {
  'ton-lo': { obj: () => TL, def: { den: '', kho: '', lo: '' }, dates: { den: 'den' }, labels: { kho: 'Kho', lo: 'Lô' } },
  'xuat-ban': { obj: () => XB, def: { from: '', to: '', kho: '', lo: '', kh: '', tau: '', tt: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho', lo: 'Lô', kh: 'Khách', tau: 'Tàu', tt: 'Trạng thái' } },
  'nghi-van': { obj: () => NV, def: { lv: '', rule: '', show: false }, flags: ['show'], labels: { lv: 'Mức', rule: 'Loại lỗi', show: 'Hiện cả dòng đã xem xét' } },
  'so-nhat-ky': { obj: () => NKK, def: { from: '', to: '', kho: '', dot: '', ht: '', kieu: '', q: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho', dot: 'Lô', ht: 'Hình thức', kieu: 'Kiểu', q: 'Tìm' } },
  'hao-hut': { obj: () => HH, def: { lo: '', kho: '' }, dates: null, labels: { lo: 'Lô', kho: 'Kho' } },
  'tk-do-kho': { obj: () => TKD, def: { kho: '', from: '', to: '' }, dates: { tu: 'from', den: 'to' }, labels: { kho: 'Kho' } },
  'tra-cuu': { obj: () => TC, def: { from: '', to: '' }, dates: { tu: 'from', den: 'to' }, labels: {} },
  'phieu-can': { obj: () => CF, def: { q: '', tram: '', nhom: '', lan: '', from: '', to: '', only: '' }, dates: { tu: 'from', den: 'to' }, labels: { tram: 'Trạm cân', nhom: 'Kiểu cân', lan: 'Lần nhập', only: 'Cảnh báo' } },
  'so-muon': { obj: () => SM, def: { den: '', lo: '' }, dates: { den: 'den' }, labels: { lo: 'Lô' } },
};
const SF_CUR = {};
function sfToState(id) {
  const c = SF_SCREENS[id], o = c.obj(), st = SF.empty();
  Object.keys(c.def).forEach(k => {
    const v = o[k]; if (v === '' || v == null || v === false) return;
    if (k === 'q') st.q = String(v);
    else if (c.dates && k === c.dates.tu) st.tu = String(v);
    else if (c.dates && k === c.dates.den) st.den = String(v);
    else if (c.flags && c.flags.includes(k)) st.flag[k] = true;
    else st.one[k] = String(v);
  });
  return st;
}
function sfFromState(id, st) {
  const c = SF_SCREENS[id], o = c.obj(), x = SF.normalize(st);
  Object.keys(c.def).forEach(k => { o[k] = c.def[k]; });
  if (x.q) o.q = x.q;
  if (c.dates && c.dates.tu && x.tu) o[c.dates.tu] = x.tu;
  if (c.dates && c.dates.den && x.den) o[c.dates.den] = x.den;
  Object.keys(x.one).forEach(k => { if (k in c.def) o[k] = x.one[k]; });
  if (c.flags) c.flags.forEach(k => { if (x.flag[k]) o[k] = true; });
}
function sfChips(id) {
  const c = SF_SCREENS[id], o = c.obj(), out = [];
  const dt = [];
  if (c.dates && c.dates.tu && o[c.dates.tu]) dt.push(`từ ${dVN(o[c.dates.tu])}`);
  if (c.dates && c.dates.den && o[c.dates.den]) dt.push(`đến ${dVN(o[c.dates.den])}`);
  if (dt.length) out.push(['date', `Ngày: ${dt.join(' ')}`]);
  Object.keys(c.def).forEach(k => {
    if (c.dates && (k === c.dates.tu || k === c.dates.den)) return;
    const v = o[k]; if (v === '' || v == null || v === false) return;
    const lb = (c.labels && c.labels[k]) || k;
    out.push([k, c.flags && c.flags.includes(k) ? lb : `${lb}: ${v === true ? 'có' : v}`]);
  });
  return out;
}
// Thanh bộ lọc đã lưu + chip điều kiện, đặt ở đầu mỗi màn hình (sfBind gắn sự kiện)
function sfTopBar(id) {
  const chips = sfChips(id), cur = SF_CUR[id] || '';
  const opts = SF_PRESET.list(id).map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
  return `<div class="fbar" role="search" aria-label="Bộ lọc" style="margin-bottom:10px;border:1px solid var(--line2);border-radius:10px">
    <div class="fbar-row"><select data-sfpre="${id}" aria-label="Bộ lọc đã lưu"><option value="">Bộ lọc đã lưu…</option>${opts}</select>
      <button class="btn sm" data-sfsave="${id}" title="Lưu các điều kiện đang lọc thành bộ lọc dùng lại">Lưu bộ lọc</button>
      ${cur ? `<button class="btn sm danger" data-sfdel="${id}">Xóa bộ lọc</button>` : ''}</div>
    <div class="fchips">${chips.length ? chips.map(([k, t]) => `<span class="fchip">${esc(t)}<button data-sfchip="${id}|${k}" aria-label="Bỏ điều kiện" title="Bỏ điều kiện">✕</button></span>`).join('') + `<button class="fclear" data-sfclr="${id}">Bỏ tất cả</button>` : '<span class="muted" style="font-size:12.5px">Không có điều kiện lọc riêng</span>'}</div></div>`;
}
function sfBind(id) {
  const c = SF_SCREENS[id], o = c.obj(), root = $('#main');
  const pre = root.querySelector(`select[data-sfpre="${id}"]`);
  if (pre) pre.onchange = e => { const r = e.target.value ? SF_PRESET.get(id, e.target.value) : null; if (r) { sfFromState(id, r.state); SF_CUR[id] = e.target.value; } else SF_CUR[id] = ''; render(); };
  const sv = root.querySelector(`button[data-sfsave="${id}"]`);
  if (sv) sv.onclick = () => {
    if (!sfChips(id).length) return toast('Chưa có điều kiện lọc nào để lưu.');
    modal('Lưu bộ lọc', `<label class="full">Tên bộ lọc <input id="sfpname" placeholder="VD: Tháng này – TS" maxlength="60" style="width:100%"></label>`, [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const name = d.querySelector('#sfpname').value.trim(); if (!name) { toast('Nhập tên bộ lọc.'); return false; }
      const r = SF_PRESET.save(id, name, sfToState(id)); if (!r.ok) { toast(r.msg || 'Không lưu được bộ lọc.'); return false; }
      SF_CUR[id] = name; toast(`Đã lưu bộ lọc "${name}".`); render(); return true; } }]);
  };
  const dl = root.querySelector(`button[data-sfdel="${id}"]`);
  if (dl) dl.onclick = () => { SF_PRESET.remove(id, SF_CUR[id]); SF_CUR[id] = ''; render(); };
  root.querySelectorAll(`button[data-sfchip^="${id}|"]`).forEach(b => b.onclick = () => {
    const k = b.dataset.sfchip.split('|')[1];
    if (k === 'date') { if (c.dates.tu) o[c.dates.tu] = ''; if (c.dates.den) o[c.dates.den] = ''; }
    else o[k] = c.def[k];
    SF_CUR[id] = ''; render();
  });
  const cl = root.querySelector(`button[data-sfclr="${id}"]`);
  if (cl) cl.onclick = () => { Object.keys(c.def).forEach(k => { o[k] = c.def[k]; }); SF_CUR[id] = ''; render(); };
}
VIEWS['phieu'] = {
  html() {
    const L = lists(), ibp = issuesByPhieu(), thm = E.thMap(S.tieuHao);
    const all = gridCols(PF.loai, thm, ibp), hid = PF.hidden[PF.loai] || [], cols = all.filter(c => !hid.includes(c.k));
    const rows = gridRows(cols, ibp);
    this._st = { cols, rows, items: gridItems(rows, cols), ibp };
    const tot = {}; cols.filter(c => c.sum).forEach(c => (tot[c.k] = rows.filter(p => E.isActive(p)).reduce((s, p) => s + (c.v(p) || 0), 0)));
    const arrow = k => (PF.sort === k ? (PF.dir > 0 ? ' ▲' : ' ▼') : '');
    const nSel = [...PF.sel].filter(id => rows.some(p => p.id === id)).length;
    const heTh = p => /Cân đối|Chênh lệch|Cân bằng/.test(kieuOf(p)) || p.canBang || p.tuDong, act0 = S.phieu.filter(p => !p.deleted);
    const TABS = [['ALL', 'Tất cả', act0.length], ['NHAP', 'Nhập', act0.filter(p => p.loai === 'TT' && !heTh(p)).length], ['SX', 'Nhập sản xuất', act0.filter(p => p.loai === 'SX').length], ['XK', 'Xuất', act0.filter(p => p.loai === 'XK' && !heTh(p)).length], ['CD', 'Cân đối', act0.filter(heTh).length]];
    const presetOpts = SF_PRESET.list('phieu').map(n => `<option ${PF.preset === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const dateWarn = SF.dateProblem(pfToSf()) ? 'Từ ngày lớn hơn đến ngày: không có phiếu nào khớp' : '';
    const chipsHtml = fChipsHtml();
    const kieus = [...new Set(act0.filter(p => PF.loai === 'ALL' || (PF.loai === 'CD' ? heTh(p) : PF.loai === 'NHAP' ? p.loai === 'TT' && !heTh(p) : PF.loai === 'XK' ? p.loai === 'XK' && !heTh(p) : p.loai === PF.loai)).map(kieuOf))].sort();
    return `<div class="tabs">${TABS.map(([k, t, n]) => `<a href="#phieu" data-loai="${k}" class="${PF.loai === k ? 'on' : ''}">${t} <span class="muted">(${n})</span></a>`).join('')}</div>
    ${kieus.length > 1 ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:-6px 0 10px"><button class="btn sm ${!PF.kieu ? 'pri' : ''}" data-kieu="">Mọi kiểu</button>${kieus.map(k => `<button class="btn sm ${PF.kieu === k ? 'pri' : ''}" data-kieu="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
    <div class="panel">
      <div class="fbar" role="search" aria-label="Bộ lọc phiếu">
        <div class="fbar-row">
          <div class="fsearch"><input type="search" id="fq" placeholder="Tìm nhanh: số chứng từ, lô, kho, ghi chú (không cần gõ dấu)" aria-label="Tìm nhanh" value="${esc(PF.q)}"></div>
          <div class="fdate"><label>Từ <input type="date" id="ffrom" value="${PF.from || ''}"></label><label>đến <input type="date" id="fto" value="${PF.to || ''}"></label></div>
          <select id="fpre" aria-label="Bộ lọc đã lưu"><option value="">Bộ lọc đã lưu…</option>${presetOpts}</select>
          <button class="btn sm" id="fsave" title="Lưu các điều kiện đang lọc thành bộ lọc dùng lại">Lưu bộ lọc</button>
          ${PF.preset ? '<button class="btn sm danger" id="fdelp" title="Xóa bộ lọc đã lưu đang chọn">Xóa bộ lọc</button>' : ''}
          ${dateWarn ? `<span class="fwarn" role="alert">${dateWarn}</span>` : ''}
        </div>
        <div class="fbar-row">
          ${sel('fdot', L.dot, PF.dot, 'Mọi lô')}${sel('fkho', L.kho, PF.kho, 'Mọi kho')}${sel('fht', L.hinhThuc, PF.ht, 'Mọi hình thức')}
          <select id="flv" aria-label="Nghi vấn"><option value="">Mọi dòng</option><option value="any" ${PF.lv === 'any' ? 'selected' : ''}>Có nghi vấn</option><option value="CAO" ${PF.lv === 'CAO' ? 'selected' : ''}>Nghi vấn cao</option></select>
          <label>Nhóm theo <select id="fgr">${Object.entries(GROUPS).map(([k, t]) => `<option value="${k}" ${PF.group === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label><input type="checkbox" id="fdel" ${PF.del ? 'checked' : ''}> Phiếu đã huỷ</label>
          <span style="flex:1"></span>
          <span class="muted" id="gsel">${rows.length} dòng${nSel ? ` · <b>${nSel} đang chọn</b>` : ''}</span>
          <div style="position:relative"><button class="btn" id="bCols">Cột ▾</button><div id="colPop" class="pop" hidden>${all.map(c => `<label><input type="checkbox" data-col="${c.k}" ${hid.includes(c.k) ? '' : 'checked'}> ${c.t}</label>`).join('')}</div></div>
          <button class="btn danger" id="bDel" ${nSel ? '' : 'disabled'}>Xóa ${nSel || ''} phiếu</button>
          <button class="btn" id="bDk" title="Gán độ khô cho các phiếu đang chọn (hoặc đang lọc) chưa có độ khô">Gán độ khô</button>
          <button class="btn pri" id="bAdd">Thêm phiếu ▾</button>
        </div>
        <div class="fchips" id="fchips" aria-label="Điều kiện đang lọc">${chipsHtml}</div>
      </div>
      <div class="tw grid" id="gw" tabindex="0" style="height:calc(100vh - 262px);max-height:none"><table class="g grid">
      <thead><tr><th class="fz c0"><input type="checkbox" id="gAll" title="Chọn tất cả dòng đang lọc"></th><th class="fz c1"></th>${cols.map(c => `<th class="sort ${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''}" data-k="${c.k}">${c.t}${arrow(c.k)}</th>`).join('')}</tr>
      <tr class="flt"><th class="fz c0"></th><th class="fz c1"></th>${cols.map(c => `<th class="${c.frz ? 'fz c2' : ''}"><input data-cf="${c.k}" value="${esc(PF.cf[c.k] || '')}" placeholder="${c.n ? '>100, <0,5' : 'lọc…'}"></th>`).join('')}</tr></thead>
      <tbody id="gb"></tbody>
      <tfoot><tr><td class="fz c0"></td><td class="fz c1"></td>${cols.map(c => `<td class="${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''}">${c.frz ? 'Tổng' : c.sum ? f2(tot[c.k]) : ''}</td>`).join('')}</tr></tfoot></table></div>
      <div class="pad muted" style="font-size:12px;padding:8px 16px">Bấm dòng để mở phiếu · tích ô đầu dòng để chọn (Shift để chọn liền mạch) · chuột phải để mở menu · Ctrl+C sao chép dòng chọn dán vào Excel · lọc số dùng &gt;, &lt;, =</div>
    </div>`;
  },
  bind() {
    const st = this._st, gw = $('#gw'), gb = $('#gb'), cols = st.cols;
    const paint = () => {
      const items = st.items, top = gw.scrollTop, h = gw.clientHeight, start = Math.max(0, Math.floor(top / RH) - 15), end = Math.min(items.length, Math.ceil((top + h) / RH) + 15);
      const cs = cols.length + 2;
      let html = `<tr class="sp"><td colspan="${cs}" style="padding:0;border:0;height:${start * RH}px"></td></tr>`;
      for (let i = start; i < end; i++) {
        const it = items[i];
        if (it.g != null) { html += `<tr class="grp" data-g="${esc(it.g)}"><td class="fz c0"></td><td class="fz c1">${PF.collapsed.has(it.g) ? '▸' : '▾'}</td>${cols.map((c, ci) => ci === 0 ? `<td class="fz c2" colspan="1"><b>${esc(it.label)}</b> <span class="muted">(${it.n})</span></td>` : `<td class="${c.n ? 'num' : ''}">${c.sum ? '<b>' + f2(it.sums[c.k]) + '</b>' : ''}</td>`).join('')}</tr>`; continue; }
        const p = it.p, iss = st.ibp.get(p.id), w = worst(iss), on = PF.sel.has(p.id);
        html += `<tr class="click ${on ? 'on' : ''} ${p.deleted ? 'del' : ''} ${E.isActive(p) ? '' : 'plan'} ${PF.group ? 'kid' : ''}" data-id="${p.id}" data-i="${i}"><td class="fz c0"><input type="checkbox" class="gchk" ${on ? 'checked' : ''}></td><td class="fz c1">${w ? `<span class="dot ${w}" title="${esc(iss.map(x => x.msg).join('\n'))}"></span>` : ''}</td>${cols.map(c => `<td class="${c.n ? 'num' : ''} ${c.frz ? 'fz c2' : ''} ${c.wide ? 'gw' : ''}" ${c.tip ? `title="${esc(c.tip(p))}"` : ''}>${esc(c.txt(p))}</td>`).join('')}</tr>`;
      }
      html += `<tr class="sp"><td colspan="${cs}" style="padding:0;border:0;height:${Math.max(0, items.length - end) * RH}px"></td></tr>`;
      if (!items.length) html = `<tr><td colspan="${cs}" class="empty">Không có phiếu phù hợp bộ lọc.</td></tr>`;
      gb.innerHTML = html;
    };
    paint();
    let raf = 0; gw.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
    const selInfo = () => { const n = st.rows.filter(p => PF.sel.has(p.id)).length; $('#gsel').innerHTML = `${st.rows.length} dòng${n ? ` · <b>${n} đang chọn</b>` : ''}`; const bd = $('#bDel'); if (bd) { bd.disabled = !n; bd.textContent = `Xóa ${n || ''} phiếu`; } };
    gb.addEventListener('click', e => {
      const tr = e.target.closest('tr'); if (!tr) return;
      if (tr.dataset.g != null) { const g = tr.dataset.g; PF.collapsed.has(g) ? PF.collapsed.delete(g) : PF.collapsed.add(g); st.items = gridItems(st.rows, cols); paint(); return; }
      const id = tr.dataset.id; if (!id) return;
      if (e.target.classList.contains('gchk')) {
        const i = +tr.dataset.i;
        if (e.shiftKey && PF.last != null) { const [a, b] = [Math.min(PF.last, i), Math.max(PF.last, i)]; for (let k = a; k <= b; k++) { const it = st.items[k]; if (it && it.p) PF.sel.add(it.p.id); } }
        else e.target.checked ? PF.sel.add(id) : PF.sel.delete(id);
        PF.last = i; paint(); selInfo(); return;
      }
      editPhieu(id);
    });
    $('#gAll').onchange = e => { if (e.target.checked) st.rows.forEach(p => PF.sel.add(p.id)); else PF.sel.clear(); paint(); selInfo(); };
    const selected = () => st.rows.filter(p => PF.sel.has(p.id));
    const tsv = ps => [cols.map(c => c.t).join('\t')].concat(ps.map(p => cols.map(c => { const v = c.v(p); return c.n && typeof v === 'number' ? String(E.r6(v)).replace('.', ',') : String(c.txt(p)).replace(/\t|\n/g, ' '); }).join('\t'))).join('\n');
    const copy = async ps => { try { await navigator.clipboard.writeText(tsv(ps)); toast(`Đã sao chép ${ps.length} dòng – dán vào Excel bằng Ctrl+V.`); } catch (e) { toast('Không sao chép được: ' + e.message); } };
    CUR_REPORT = () => { const vis = cols.filter(c => !c.frz || true); const TT = { ALL: 'Tất cả phiếu', NHAP: 'Phiếu nhập', SX: 'Phiếu nhập sản xuất', XK: 'Phiếu xuất', CD: 'Phiếu cân đối' };
      const sumIdx = vis.map(c => !!c.sum), tot = vis.map(c => (c.sum ? st.rows.reduce((a, p) => a + (+c.v(p) || 0), 0) : null)); tot[0] = 'Cộng (' + st.rows.length + ' phiếu)';
      return mauBaoCao({ title: 'BẢNG KÊ ' + (TT[PF.loai] || 'PHIẾU').toUpperCase(), sub: [boLocManHinh(), `Lập ngày ${dVN(todayISO())}`],
        cols: vis.map(c => ({ h: c.t, w: c.wide ? 34 : c.n ? 12 : Math.max(8, Math.min(22, c.t.length + 4)), a: c.n ? 'r' : 'l', f: c.n ? (/khô/i.test(c.t) ? 'n4' : 'n2') : undefined })),
        rows: st.rows.map(p => ({ cells: vis.map(c => { const v = c.v(p); return c.n ? (typeof v === 'number' ? v : null) : (c.txt(p) || null); }) })).concat([{ kind: 'total', cells: tot.map((v, i) => (i === 0 ? v : sumIdx[i] ? v : null)) }]) }); };
    const xls = ps => { const ws = XLSX.utils.aoa_to_sheet([cols.map(c => c.t)].concat(ps.map(p => cols.map(c => { const v = c.v(p); return c.n ? (v == null ? null : E.r6(v)) : c.txt(p); })))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Phieu'); writeXlsx(wb, `Phieu_${PF.loai}_${todayISO()}.xlsx`); };
    gw.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !/input/i.test(e.target.tagName)) { const ps = selected(); if (ps.length) { e.preventDefault(); copy(ps); } }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !/input/i.test(e.target.tagName)) { e.preventDefault(); st.rows.forEach(p => PF.sel.add(p.id)); paint(); selInfo(); }
    });
    gb.addEventListener('contextmenu', e => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault();
      const id = tr.dataset.id; if (!PF.sel.has(id)) { PF.sel.clear(); PF.sel.add(id); paint(); selInfo(); }
      const ps = selected(), one = ps.length === 1 ? S.phieu.find(x => x.id === ps[0].id) : null;
      const items = [['Mở phiếu', () => editPhieu(id)], [`Sao chép ${ps.length} dòng (dán Excel)`, () => copy(ps)], [`Xuất Excel ${ps.length} dòng đã chọn`, () => { const f0 = CUR_REPORT; const rows0 = st.rows; st.rows = ps; const m = CUR_REPORT(); st.rows = rows0; reportExcel(m); }], [`Gán độ khô cho ${ps.length} dòng`, () => bulkDoKho(ps)]];
      items.push([`In ${ps.length} phiếu nhập / xuất kho`, () => inPhieu(ps.map(p => p.id), false)], [`Lưu PDF ${ps.length} phiếu`, () => inPhieu(ps.map(p => p.id), true)]);
      items.push([`Đổi kho ${ps.length} phiếu…`, () => doiKho(ps.map(p => p.id))]);
      items.push([`Xóa ${ps.length} phiếu…`, () => xoaPhieu(ps.map(p => p.id)).then(ok => { if (ok) PF.sel.clear(); })]);
      if (one && (one.trangThai || 'THUC_TE') === 'THUC_TE' && !one.daHuy && one.nguon !== 'DAO' && one.nguon !== 'DCAM' && !loDong(one.dot) && !daKhoa(one.ngay)) items.push(['Hủy bằng phiếu đảo (giữ phiếu gốc)…', () => huyDao(one)]);
      items.push(['Bỏ chọn tất cả', () => { PF.sel.clear(); paint(); selInfo(); }]);
      ctxMenu(e.clientX, e.clientY, items);
    });
    document.querySelectorAll('.tabs a[data-loai]').forEach(a => a.onclick = e => { e.preventDefault(); PF.loai = a.dataset.loai; PF.kieu = ''; PF.sel.clear(); PF.cf = {}; render(); });
    document.querySelectorAll('[data-kieu]').forEach(b => b.onclick = () => { PF.kieu = b.dataset.kieu; PF.sel.clear(); render(); });
    const re = () => render();
    $('#fq').oninput = e => { PF.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#fq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    $('#fdot').onchange = e => { PF.dot = e.target.value; re(); };
    $('#ffrom').onchange = e => { PF.from = e.target.value; PF.sel.clear(); re(); };
    $('#fto').onchange = e => { PF.to = e.target.value; PF.sel.clear(); re(); };
    const fc = $('#fclrd'); if (fc) fc.onclick = () => { PF.from = ''; PF.to = ''; re(); };
    $('#fkho').onchange = e => { PF.kho = e.target.value; re(); };
    $('#fht').onchange = e => { PF.ht = e.target.value; re(); };
    $('#flv').onchange = e => { PF.lv = e.target.value; re(); };
    $('#fdel').onchange = e => { PF.del = e.target.checked; re(); };
    $('#fgr').onchange = e => { PF.group = e.target.value; PF.collapsed.clear(); re(); };
    // Bộ lọc đã lưu, chip điều kiện, xóa tất cả
    $('#fpre').onchange = e => { const r = e.target.value ? SF_PRESET.get('phieu', e.target.value) : null; if (r) { sfToPf(r.state); PF.preset = e.target.value; } else PF.preset = ''; re(); };
    $('#fsave').onclick = () => {
      if (!(PF.q || PF.from || PF.to || PF.dot || PF.kho || PF.ht || PF.lv || PF.del || PF.kieu || PF.loai !== 'ALL')) return toast('Chưa có điều kiện lọc nào để lưu.');
      modal('Lưu bộ lọc', `<label class="full">Tên bộ lọc <input id="fpname" placeholder="VD: Lô 3.2025 – TS" maxlength="60" style="width:100%"></label>`, [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
        const name = d.querySelector('#fpname').value.trim(); if (!name) { toast('Nhập tên bộ lọc.'); return false; }
        const r = SF_PRESET.save('phieu', name, pfToSf());
        if (!r.ok) { toast(r.msg || 'Không lưu được bộ lọc.'); return false; }
        PF.preset = name; toast(`Đã lưu bộ lọc "${name}".`); render(); return true; } }]);
    };
    const fdp = $('#fdelp'); if (fdp) fdp.onclick = () => { if (PF.preset) SF_PRESET.remove('phieu', PF.preset); PF.preset = ''; re(); };
    document.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { fChipRemove(b.dataset.chip); re(); });
    const fcl = $('#fclr'); if (fcl) fcl.onclick = () => { PF.q = ''; PF.from = ''; PF.to = ''; PF.dot = ''; PF.kho = ''; PF.ht = ''; PF.lv = ''; PF.del = false; PF.kieu = ''; PF.preset = ''; PF.sel.clear(); re(); };
    document.querySelectorAll('input[data-cf]').forEach(inp => inp.oninput = () => { PF.cf[inp.dataset.cf] = inp.value; clearTimeout(this.t2); const k = inp.dataset.cf; this.t2 = setTimeout(() => { re(); const x = document.querySelector(`input[data-cf="${k}"]`); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); });
    document.querySelectorAll('th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; PF.dir = PF.sort === k ? -PF.dir : 1; PF.sort = k; re(); });
    $('#bCols').onclick = e => { e.stopPropagation(); $('#colPop').hidden = !$('#colPop').hidden; };
    $('#colPop').onclick = e => e.stopPropagation();
    document.addEventListener('click', () => { const p = $('#colPop'); if (p) p.hidden = true; }, { once: true });
    document.querySelectorAll('#colPop input[data-col]').forEach(cb => cb.onchange = () => { const h = new Set(PF.hidden[PF.loai] || []); cb.checked ? h.delete(cb.dataset.col) : h.add(cb.dataset.col); PF.hidden[PF.loai] = [...h]; re(); });
    $('#bAdd').onclick = e => { e.stopPropagation(); menuThemPhieu(e.currentTarget); };
    $('#bDel').onclick = () => { const ps = selected(); if (ps.length) xoaPhieu(ps.map(p => p.id)).then(ok => { if (ok) PF.sel.clear(); }); };
    $('#bDk').onclick = () => { const ps = selected(); bulkDoKho(ps.length ? ps : filteredPhieu()); };
  },
};
function ctxMenu(x, y, items) {
  let m = $('#ctx'); if (m) m.remove();
  m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx';
  items.forEach(([t, fn]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { m.remove(); fn(); }; m.appendChild(b); });
  document.body.appendChild(m);
  const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }), 0);
}
function filteredPhieu(ibp) {
  ibp = ibp || issuesByPhieu();
  const heTh = p => /Cân đối|Chênh lệch|Cân bằng/.test(kieuOf(p)) || p.canBang || p.tuDong;
  let rows = RP().filter(p => (PF.del || !p.deleted) && (PF.loai === 'ALL' ? true : PF.loai === 'CD' ? heTh(p) : PF.loai === 'NHAP' ? p.loai === 'TT' && !heTh(p) : PF.loai === 'XK' ? p.loai === 'XK' && !heTh(p) : p.loai === PF.loai));
  if (PF.kieu) rows = rows.filter(p => kieuOf(p) === PF.kieu);
  if (PF.from) rows = rows.filter(p => p.ngay >= PF.from);
  if (PF.to) rows = rows.filter(p => p.ngay <= PF.to);
  if (PF.dot) rows = rows.filter(p => p.dot === PF.dot);
  if (PF.kho) rows = rows.filter(p => p.kho === PF.kho);
  if (PF.ht) rows = rows.filter(p => p.hinhThuc === PF.ht);
  if (PF.lv) rows = rows.filter(p => (ibp.get(p.id) || []).some(i => PF.lv === 'any' || i.level === PF.lv));
  if (PF.q) { const q = SF.fold(PF.q); rows = rows.filter(p => SF.hay([p.soCT, p.ngay, p.dot, p.kho, p.hinhThuc, p.ghiChu, p.mt, p.klGo, p.bdmt, p.src && p.src.row]).includes(q)); }
  return rows;
}
function bulkDoKho(rows) {
  const raw = new Map(S.phieu.map(p => [p.id, p]));
  const target = rows.map(p => raw.get(p.id)).filter(p => p && !p.deleted && p.doKho == null && !p.bdmtTay && !isAutoDk(p.doKhoTheo) && p.doKhoTheo !== 'THEO_XUAT');
  if (!target.length) return toast('Không có phiếu nào cần gán: các phiếu đang lọc đã có độ khô hoặc đang tự tính (bình quân thời điểm / theo phiếu xuất).');
  const d1 = target.map(p => p.ngay).sort()[0], d2 = target.map(p => p.ngay).sort().pop();
  modal('Gán độ khô', `<p>Gán cho <b>${target.length}</b> phiếu ${LOAI[PF.loai].toLowerCase()} đang lọc chưa có độ khô (từ ${d1} đến ${d2}). Phiếu đã có độ khô giữ nguyên.</p>
    <div class="form"><label for="bdk">Độ khô</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="bdk" placeholder="VD 0,4773">
    <label for="bgc">Căn cứ</label><input id="bgc" placeholder="VD kết quả phân tích mẫu tháng 10"></div><div id="berr"></div>`,
    [{ label: 'Huỷ' }, { label: 'Gán độ khô', cls: 'pri', fn: d => {
      const v = E.toNum(d.querySelector('#bdk').value);
      if (v == null || v <= 0 || v >= 1) { d.querySelector('#berr').innerHTML = '<div class="msg err">Độ khô phải trong khoảng 0–1.</div>'; return false; }
      snapshotUndo(); const cc = d.querySelector('#bgc').value.trim(); let nPair = 0;
      for (const p of target) {
        const before = JSON.parse(JSON.stringify(p)); p.doKho = v;
        if (p.loai !== 'SX' && p.mt != null) p.bdmt = p.mt * v;
        bump(p); log('GAN_DO_KHO', p.id, `độ khô → ${v}${cc ? ' (' + cc + ')' : ''}`, { before });
        if (syncPairDoKho(p, null)) nPair++;
      }
      save(); render(); toast(`Đã gán độ khô cho ${target.length} phiếu${nPair ? ` và ${nPair} phiếu đi cặp` : ''}.`);
    } }]);
}
function bindRowOpen() { document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { if (tr.dataset.id) editPhieu(tr.dataset.id); }); }

// Nhân bản phiếu: chỉ lấy số liệu và cách tính, bỏ liên kết cặp / cân đối / số chứng từ; ngày = hôm nay, chứng thư để trống
const KHONG_NHAN_BAN = ['CAN', 'CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CL', 'DAO'];
const canNhanBan = q => !!q && !q.tuDong && !q.deleted && !q.daHuy && !KHONG_NHAN_BAN.includes(q.nguon) && q.nguon !== 'DAO';
function nhanBanTu(src) {
  const c = JSON.parse(JSON.stringify(src));
  ['soCT', 'src', 'pairId', 'canIds', 'canDoiId', 'canDoiTcId', 'refN', 'refX', 'chenhCua', 'tuDong', 'nguon', 'daHuy', 'deletedReason', 'createdAt', 'createdBy', 'version', 'dkTheoCT', 'muonNguon', 'canBang', 'cbBD', 'cdxbKho', 'kqlLo', 'buTruId', 'phieuIds', 'canDoiKy']
    .forEach(k => { delete c[k]; });
  c.id = uid(src.loai); c.deleted = false; c.trangThai = 'THUC_TE'; c.ngay = todayISO(); c.ky = E.kyOf(c.ngay);
  c.thamChieu = ''; c.ghiChu = `Nhân bản từ phiếu ${src.soCT || src.id}` + (src.ghiChu ? '; ' + src.ghiChu : '');
  if (c.doKhoTheo === 'THEO_XUAT') c.doKhoTheo = 'BQ_TT';
  return c;
}
// ---- Đọc chứng thư giám định (dán nội dung PDF): điền độ khô thực tế, tham chiếu, ghi chú tàu ----
function cttHtml() {
  return `<div class="full" style="border:1px dashed #b9c2cc;border-radius:8px;padding:8px 10px;margin:4px 0">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Chứng thư giám định</b> <button type="button" class="btn sm" id="e_ctt_open">Đọc chứng thư…</button> ${NATIVE ? '<button type="button" class="btn sm" id="e_ctt_pdf">Đọc số liệu từ file PDF…</button>' : ''} <span class="muted" style="font-size:12px">Mở PDF, bôi đen toàn bộ, Ctrl+C rồi dán vào ô bên dưới.</span></div>
    <div id="e_ctt_box" hidden style="margin-top:8px">
      <textarea id="e_ctt_txt" rows="5" style="width:100%" placeholder="Dán nội dung chứng thư vào đây"></textarea>
      <div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn sm" id="e_ctt_doc">Phân tích</button></div>
      <div id="e_ctt_kq" class="muted" style="margin-top:8px;font-size:13px"></div>
    </div></div>`;
}
function ctFileHtml(p, locked) {
  if (!NATIVE) return '';
  return `<div class="full" id="e_ctf_box" style="border:1px solid #d8dee6;border-radius:8px;padding:8px 10px;margin:4px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>File chứng thư (PDF)</b> <span class="muted" style="font-size:13px">${p.chungThuFile ? esc(p.chungThuTen || p.chungThuFile.split('/').pop()) : 'Chưa đính kèm'}</span>${p.chungThuFile ? ' <button type="button" class="btn sm" id="e_ctf_open">Mở</button>' : ''}${locked ? '' : ` <button type="button" class="btn sm" id="e_ctf_add">${p.chungThuFile ? 'Thay file' : 'Đính kèm PDF…'}</button>${p.chungThuFile ? ' <button type="button" class="btn sm danger" id="e_ctf_del">Gỡ</button>' : ''}`}</div>`;
}
function wireCtFile(d, p, old, locked) {
  if (!NATIVE || !d.querySelector('#e_ctf_box')) return;
  const cur = () => (S.phieu.find(x => x.id === old.id) || p);
  const setFile = (rel, name) => {
    d._setCtFile = setFile;
    const q = S.phieu.find(x => x.id === old.id);
    [p, q].forEach(o => { if (o) { o.chungThuFile = rel || undefined; o.chungThuTen = name || undefined; } });
    if (q) { bump(q); log('DINH_KEM_CT', old.id, rel ? `${name}` : 'gỡ chứng thư'); }
    save();
    const box = d.querySelector('#e_ctf_box'); box.outerHTML = ctFileHtml(p, locked); wireCtFile(d, p, old, locked);
  };
  d._setCtFile = setFile;
  const bind = (sel, fn) => { const b = d.querySelector(sel); if (b) b.onclick = fn; };
  bind('#e_ctf_open', async () => { const err = await window.native.ctOpen(cur().chungThuFile); if (typeof err === 'string' && err) toast(err); });
  bind('#e_ctf_add', async () => { try { const r = await window.native.ctAttach({ phieuId: old.id }); if (r) { setFile(r.file, r.name); toast('Đã đính kèm chứng thư.'); } } catch (err) { toast(err.message || String(err)); } });
  bind('#e_ctf_del', async () => { const f = cur().chungThuFile; if (!f) return; const r = await confirmReason('Gỡ chứng thư', 'Xóa file chứng thư đã đính kèm khỏi phiếu này. Lý do:'); if (!r) return; await window.native.ctRemove(f); setFile(null, null); });
}
// Thông báo tiến độ đọc chứng thư (đọc chữ từ ảnh scan mất 10–30 giây): một dòng thông báo cập nhật liên tục
function ctStatus(m) {
  let t = document.querySelector('#toast [data-ct]');
  if (!m) { if (t) t.remove(); return; }
  if (!t) { t = document.createElement('div'); t.dataset.ct = '1'; $('#toast').appendChild(t); }
  t.textContent = m;
}
const ctIso = v => { const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const ctDocChungThu = async () => {   // chọn file PDF → đọc chữ (hoặc nhận dạng từ ảnh) → bóc số liệu
  const r = await window.native.ctReadText().finally(() => ctStatus(null));
  if (!r) return null;
  if (!r.text || r.text.replace(/\s/g, '').length < 20) throw new Error('Không đọc được chữ nào trong file ' + r.name + '. Hãy nhập tay độ khô.');
  return Object.assign({}, r, { x: E.parseChungThu(r.text) });
};
// Các nội dung có thể điền từ chứng thư – người dùng tích chọn nội dung nào thì điền nội dung đó
function ctMuc(x, o) {
  const iso = ctIso(x.ngayCT), tcTxt = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · '), gcTxt = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', ');
  return [
    { k: 'ngay', t: 'Ngày xuất (= ngày chứng thư)', v: iso ? dVN(iso) : null, def: o.ngay !== false },
    { k: 'mt', t: 'Số lượng MT (= MT ướt chứng thư)', v: x.mtUot != null ? f2(x.mtUot) : null, def: o.mt !== false, note: o.mtNote },
    { k: 'dk', t: 'Độ khô thực tế', v: x.doKho != null ? f6(x.doKho) : null, def: true },
    { k: 'dt', t: 'Đối tác (người mua)', v: o.dtMa || null, def: true, note: !o.dtMa && x.muaHang ? `“${x.muaHang}” chưa có trong danh mục đối tác` : !o.dtMa ? 'chứng thư không ghi người mua' : '' },
    { k: 'tc', t: 'Tham chiếu chứng từ', v: tcTxt || null, def: true },
    { k: 'gc', t: 'Ghi chú (tàu, số chứng thư)', v: gcTxt || null, def: true },
    { k: 'file', t: 'Đính kèm file chứng thư vào phiếu', v: o.fileTen || null, def: true },
  ];
}

// Thêm đối tác (khách mua) ngay tại chỗ khi chứng thư có người mua mà danh mục chưa có: form nhỏ nằm trong hộp thoại đang mở, không đóng phiếu
function ctMaDT(ten) {
  const stop = new Set(['cong', 'ty', 'tnhh', 'co', 'ltd', 'pte', 'corp', 'corporation', 'company', 'limited', 'jsc', 'cp', 'inc', 'llc', 'the', 'and']);
  const w = String(ten || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(x => x && !stop.has(x.toLowerCase()));
  let ma = (w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('') : (w[0] || 'KH').slice(0, 6)).slice(0, 8) || 'KH';
  const dung = new Set((S.danhMuc.doiTac || []).map(d => d.ma)); let g = ma, i = 2; while (dung.has(g)) g = ma + i++;
  return g;
}
function ctThemDTChoNay(box, ten, onAdded) {
  const ten0 = String(ten || '').replace(/\s+/g, ' ').trim();
  box.hidden = false;
  box.innerHTML = `<div class="form" style="margin-top:6px;padding:8px;border:1px solid var(--line,#d0d5dd);border-radius:8px;grid-template-columns:auto 1fr">
    <label>Mã</label><input class="ctdt_ma" value="${esc(ctMaDT(ten0))}" style="max-width:140px">
    <label>Tên</label><input class="ctdt_ten" value="${esc(ten0)}">
    <label>Loại</label><select class="ctdt_lo">${Object.entries(DT_LOAI).map(([k, t]) => `<option value="${k}" ${k === 'KHACH' ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <div class="full ctdt_err"></div>
    <div class="full"><button type="button" class="btn sm pri ctdt_ok">Lưu đối tác</button> <button type="button" class="btn sm ctdt_huy">Bỏ qua</button></div></div>`;
  box.querySelector('.ctdt_huy').onclick = () => { box.hidden = true; box.innerHTML = ''; };
  box.querySelector('.ctdt_ok').onclick = () => {
    const ma = box.querySelector('.ctdt_ma').value.trim().toUpperCase(), tn = box.querySelector('.ctdt_ten').value.trim(), er = box.querySelector('.ctdt_err');
    const err = !ma ? 'Chưa nhập mã.' : (S.danhMuc.doiTac || []).some(x => x.ma === ma) ? `Mã ${ma} đã có.` : !tn ? 'Chưa nhập tên.' : null;
    if (err) { er.innerHTML = `<div class="msg err">${esc(err)}</div>`; return; }
    snapshotUndo();
    (S.danhMuc.doiTac = S.danhMuc.doiTac || []).push({ ma, ten: tn, loai: box.querySelector('.ctdt_lo').value, htMuon: '', ghiChu: 'Thêm từ chứng thư giám định', active: true });
    log('DANH_MUC', null, `Thêm đối tác ${ma} – ${tn} (từ chứng thư)`); save();
    box.hidden = true; box.innerHTML = ''; onAdded(ma, tn);
  };
}

// khối cảnh báo thiếu đối tác + nút thêm; root = phần tử chứa danh sách mục (có ô tích data-ctm="dt")
const ctDTHtml = (x, dtMa) => dtMa ? '' : `<div class="msg warn ctdt_warn" style="margin-top:6px">${x.muaHang ? `Người mua trên chứng thư “${esc(x.muaHang)}” chưa có trong danh mục đối tác.` : 'Chứng thư không ghi người mua – chưa xác định được đối tác.'} <button type="button" class="btn sm ctdt_new">➕ Thêm đối tác…</button></div><div class="ctdt_box" hidden></div>`;
function ctGanThemDT(root, x, onPicked) {
  const nb = root.querySelector('.ctdt_new'); if (!nb) return;
  nb.onclick = () => ctThemDTChoNay(root.querySelector('.ctdt_box'), x.muaHang, (ma, tn) => {
    const cb = root.querySelector('[data-ctm="dt"]'); if (cb) { cb.disabled = false; cb.checked = true; if (cb.nextElementSibling) cb.nextElementSibling.innerHTML = `<b>Đối tác (người mua)</b>: ${esc(ma)} — ${esc(tn)}`; }
    const w = root.querySelector('.ctdt_warn'); if (w) w.remove();
    onPicked(ma, tn); toast(`Đã thêm đối tác ${ma}.`);
  });
}
function ctMucHtml(ms, pre) {
  return `<div style="display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:center;margin-top:6px">${ms.map(m => `<label style="display:contents"><input type="checkbox" data-ctm="${m.k}" ${m.v && m.def ? 'checked' : ''} ${m.v ? '' : 'disabled'}><span><b>${esc(m.t)}</b>: ${m.v ? esc(m.v) : `<span class="muted">${m.k === 'dt' ? 'chưa chọn' : 'không có trên chứng thư'}</span>`}${m.note ? ` <span style="color:#b54708">(${esc(m.note)})</span>` : ''}</span></label>`).join('')}</div>`;
}
function ctCanhBao(x, r, mtPhieu) {
  const c = [];
  if (r && r.ocr) c.push('Số liệu đọc bằng nhận dạng chữ từ ảnh scan (OCR) – có thể sai 1–2 chữ số, hãy đối chiếu với file gốc trước khi lưu.');
  if (r && r.ocrInfo && r.ocrInfo.read < r.ocrInfo.total) c.push(`File có ${r.ocrInfo.total} trang, chỉ đọc ${r.ocrInfo.read} trang đầu bằng nhận dạng chữ – số liệu ở các trang sau chưa được đọc.`);
  if (r && r.ocrInfo && r.ocrInfo.conf < 60) c.push(`Độ tin cậy nhận dạng chữ thấp (${r.ocrInfo.conf}%) – kiểm tra kỹ từng số với file gốc.`);
  if (x.lech != null && x.lech > 0.0005) c.push(x.lechLon ? `KL khô ÷ ướt (${f6(x.doKhoKho)}) lệch nhiều so với 1 − độ ẩm (${f6(x.doKhoAm)}) – có thể đọc sai số khối lượng, sẽ dùng 1 − độ ẩm; kiểm tra lại file gốc` : `KL khô ÷ ướt (${f6(x.doKhoKho)}) và 1 − độ ẩm (${f6(x.doKhoAm)}) lệch nhau – sẽ dùng KL khô ÷ ướt`);
  if (mtPhieu != null && x.mtUot != null && Math.abs(mtPhieu - x.mtUot) > 0.5) c.push(`MT trên phiếu ${f2(mtPhieu)} khác MT ướt chứng thư ${f2(x.mtUot)} – kiểm tra lại phiếu cân`);
  const a = ctIso(x.ngayCT), b = ctIso(x.ngayKT);
  if (a && b && (a < b || (new Date(a) - new Date(b)) / 864e5 > 7)) c.push(`Ngày chứng thư ${x.ngayCT} lệch so với ngày kết thúc giám định ${x.ngayKT} – kiểm tra lại ngày`);
  if (!x.ngayCT) c.push('Không đọc được ngày chứng thư – nhập ngày xuất bằng tay.');
  return c;
}
function wireChungThu(d, p, old) {
  const open = d.querySelector('#e_ctt_open'); if (!open) return;
  let tok = null, fileTen = null;
  open.onclick = () => { const b = d.querySelector('#e_ctt_box'); b.hidden = !b.hidden; if (!b.hidden) d.querySelector('#e_ctt_txt').focus(); };
  const pdfBtn = d.querySelector('#e_ctt_pdf');
  if (pdfBtn) pdfBtn.onclick = async () => {
    let r; try { r = await ctDocChungThu(); } catch (err) { toast(err.message || String(err)); return; }
    if (!r) return;
    tok = r.token; fileTen = r.name; d.dataset.ctOcr = r.ocr ? '1' : ''; d.dataset.ctOcrInfo = r.ocrInfo ? JSON.stringify(r.ocrInfo) : '';
    const b = d.querySelector('#e_ctt_box'); b.hidden = false;
    d.querySelector('#e_ctt_txt').value = r.text;
    d.querySelector('#e_ctt_doc').click();
    toast('Đã đọc ' + r.name + (r.ocr ? ' bằng nhận dạng chữ (file ảnh scan)' : '') + '. Chọn nội dung cần điền rồi bấm Điền vào phiếu.');
  };
  d.querySelector('#e_ctt_doc').onclick = () => {
    const kq = d.querySelector('#e_ctt_kq'), x = E.parseChungThu(d.querySelector('#e_ctt_txt').value);
    if (!x.ok) { kq.innerHTML = '<span style="color:#b42318">Không tìm thấy khối lượng ướt / khô hoặc độ ẩm trong nội dung. Kiểm tra đã copy đủ phần kết quả giám định chưa. (Đã đọc ' + String(d.querySelector('#e_ctt_txt').value.length) + ' ký tự.)</span>'; return; }
    const eMt = d.querySelector('#e_mt'), mtPhieu = numKeep(eMt), mtRo = !eMt || eMt.readOnly;
    let dtMa = x.muaHang ? E.matchDoiTac(x.muaHang, (S.danhMuc.doiTac || []).filter(z => z.active)) : null;
    const mtKhac = mtPhieu != null && x.mtUot != null && Math.abs(mtPhieu - x.mtUot) > 0.5;
    const ms = ctMuc(x, { dtMa, fileTen: tok ? fileTen : null, ngay: true, mt: !old || !mtKhac && !mtRo, mtNote: mtRo ? 'MT đang tính từ phiếu cân, không ghi đè' : mtKhac ? 'khác MT trên phiếu – mặc định không điền' : '' });
    if (mtRo) { const m = ms.find(z => z.k === 'mt'); m.v = null; }
    const canh = ctCanhBao(x, { ocr: d.dataset.ctOcr === '1', ocrInfo: d.dataset.ctOcrInfo ? JSON.parse(d.dataset.ctOcrInfo) : null }, mtPhieu);
    kq.innerHTML = `Tàu: <b>${esc(x.tau || '—')}</b> · Số chứng thư: <b>${esc(x.soCT || '—')}</b> · B/L: <b>${esc(x.blSo || '—')}</b> · Ngày: <b>${esc(x.ngayCT || '—')}</b><br>
      Người mua: <b>${esc(x.muaHang || '—')}</b><br>
      MT ướt: <b>${f2(x.mtUot)}</b> · KL khô: <b>${f2(x.klKho)}</b> · Độ ẩm: <b>${f4(x.doAm)} %</b> → <b>độ khô ${f6(x.doKho)}</b>
      ${canh.map(c => `<div class="msg warn" style="margin-top:6px">${esc(c)}</div>`).join('')}${ctDTHtml(x, dtMa)}
      <div style="margin-top:8px"><b>Chọn nội dung điền vào phiếu:</b></div>${ctMucHtml(ms)}
      <div style="margin-top:8px"><button type="button" class="btn sm pri" id="e_ctt_apply">Điền vào phiếu</button> <span class="muted" style="font-size:12px">chỉ điền các mục đã tích · chưa ghi sổ, bấm Lưu để ghi</span></div>`;
    ctGanThemDT(kq, x, (ma, tn) => { dtMa = ma; const ds = d.querySelector('#e_dt'); if (ds) { if (![...ds.options].some(o => o.value === ma)) ds.insertAdjacentHTML('beforeend', `<option value="${esc(ma)}">${esc(ma)} — ${esc(tn)}</option>`); } });
    kq.querySelector('#e_ctt_apply').onclick = async () => {
      const on = k => { const c = kq.querySelector(`[data-ctm="${k}"]`); return !!c && c.checked && !c.disabled; }, did = [];
      const setNum = (el, v) => { el.value = vnIn(v); el.dataset.raw = String(v); el.dataset.goc = el.value; el.dispatchEvent(new Event('input', { bubbles: true })); };
      if (on('ngay')) { const e = d.querySelector('#e_ngay'), iso = ctIso(x.ngayCT); if (e && iso) { e.value = iso; e.dispatchEvent(new Event('change', { bubbles: true })); did.push('ngày'); } }
      if (on('mt') && eMt && !eMt.readOnly) { setNum(eMt, x.mtUot); did.push('MT'); }
      if (on('dk')) { const dk = d.querySelector('#e_dktt'); if (dk) { const cb = d.querySelector('#e_dkttx'); if (cb) cb.checked = false; dk.disabled = false; setNum(dk, x.doKho); did.push('độ khô'); } }
      if (on('dt')) { const ds = d.querySelector('#e_dt'); if (ds && dtMa) { ds.value = dtMa; ds.dispatchEvent(new Event('change', { bubbles: true })); did.push('đối tác'); } }
      if (on('tc')) { const tc = d.querySelector('#e_tc'), t = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · '); if (tc && t && !tc.value.includes(x.soCT || '#')) { tc.value = (tc.value.trim() ? tc.value.trim() + '; ' : '') + t; } did.push('tham chiếu'); }
      if (on('gc')) { const gc = d.querySelector('#e_gc'), t = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', '); if (gc && t && !gc.value.includes(x.tau || '#')) { gc.value = (gc.value.trim() ? gc.value.trim() + '; ' : '') + t; } did.push('ghi chú'); }
      p.ct = { muaHang: x.muaHang || null, soCT: x.soCT || null, blSo: x.blSo || null, ngayCT: x.ngayCT || null, tau: x.tau || null, mtUot: x.mtUot, klKho: x.klKho, doAm: x.doAm, doKho: x.doKho };
      if (on('file') && tok) {
        if (old && d._setCtFile) { try { const f = await window.native.ctAttach({ phieuId: old.id, token: tok }); if (f) { d._setCtFile(f.file, f.name); did.push('file chứng thư'); } } catch (err) { toast(err.message || String(err)); } }
        else { p.chungThuToken = tok; p.chungThuTen = fileTen; did.push('file chứng thư (đính kèm khi lưu phiếu)'); }
      }
      toast(did.length ? 'Đã điền: ' + did.join(', ') + ' – bấm Lưu để ghi.' : 'Chưa chọn mục nào để điền.');
    };
  };
}

// Tạo phiếu xuất bán từ file chứng thư: đọc → chọn nội dung → mở phiếu nháp điền sẵn (chọn kho, lô rồi lưu)
async function taoPhieuTuChungThu() {
  if (!NATIVE) { toast('Chức năng này cần bản cài đặt trên máy tính.'); return; }
  const hs = (S.danhMuc.hinhThuc || []).filter(h => h.nhom === 'XUAT_BAN' && h.active !== false);
  if (!hs.length) { toast('Danh mục chưa có hình thức thuộc nhóm Xuất bán.'); return; }
  let r; try { r = await ctDocChungThu(); } catch (err) { toast(err.message || String(err)); return; }
  if (!r) return;
  const x = r.x; if (!x.ok) { toastLong('Không tìm thấy khối lượng ướt / khô hoặc độ ẩm trong ' + r.name + '. Mở phiếu thường và nhập tay.', 'warn'); return; }
  let dtMa = x.muaHang ? E.matchDoiTac(x.muaHang, (S.danhMuc.doiTac || []).filter(z => z.active)) : null;
  const ms = ctMuc(x, { dtMa, fileTen: r.name }), canh = ctCanhBao(x, r, null);
  const body = `<div class="muted" style="font-size:13px;margin-bottom:6px">Tệp: <b>${esc(r.name)}</b>${r.ocr ? ' · đọc bằng nhận dạng chữ (file ảnh scan)' : ''}</div>
    <div>Tàu: <b>${esc(x.tau || '—')}</b> · Số chứng thư: <b>${esc(x.soCT || '—')}</b> · B/L: <b>${esc(x.blSo || '—')}</b> · Ngày: <b>${esc(x.ngayCT || '—')}</b><br>
    Người mua: <b>${esc(x.muaHang || '—')}</b><br>MT ướt: <b>${f2(x.mtUot)}</b> · KL khô: <b>${f2(x.klKho)}</b> · Độ ẩm: <b>${f4(x.doAm)} %</b> → <b>độ khô ${f6(x.doKho)}</b></div>
    ${canh.map(c => `<div class="msg warn" style="margin-top:6px">${esc(c)}</div>`).join('')}<div id="tp_dt">${ctDTHtml(x, dtMa)}</div>
    <div style="margin-top:10px"><b>Chọn nội dung điền vào phiếu xuất bán:</b></div><div id="tp_m">${ctMucHtml(ms)}</div>
    ${hs.length > 1 ? `<div style="margin-top:10px">Hình thức xuất bán: <select id="tp_ht">${hs.map(h => `<option value="${esc(h.ma)}">${esc(h.ma)} – ${esc(h.ten)}</option>`).join('')}</select></div>` : ''}
    <div class="muted" style="margin-top:10px;font-size:12.5px">Kho xuất và lô chọn ở bước sau (chứng thư không ghi). Phiếu chưa ghi sổ cho tới khi bấm Thêm phiếu.</div>`;
  modal('Tạo phiếu xuất bán từ chứng thư', body, [{ label: 'Hủy' }, { label: 'Tạo phiếu', cls: 'pri', fn: d => {
    const on = k => { const c = d.querySelector(`[data-ctm="${k}"]`); return !!c && c.checked && !c.disabled; };
    const iso = ctIso(x.ngayCT), ht = (d.querySelector('#tp_ht') || {}).value || hs[0].ma;
    const pre = { hinhThuc: ht, ct: { muaHang: x.muaHang || null, soCT: x.soCT || null, blSo: x.blSo || null, ngayCT: x.ngayCT || null, tau: x.tau || null, mtUot: x.mtUot, klKho: x.klKho, doAm: x.doAm, doKho: x.doKho } };
    if (on('ngay') && iso) { pre.ngay = iso; pre.ky = E.kyOf(iso); }
    if (on('mt') && x.mtUot != null) pre.mt = x.mtUot;
    if (on('dk') && x.doKho != null) pre.dkThucTe = x.doKho;
    if (on('dt') && dtMa) pre.doiTac = dtMa;
    if (on('tc')) pre.thamChieu = [x.soCT && `Chứng thư ${x.soCT}`, x.blSo && `B/L ${x.blSo}`].filter(Boolean).join(' · ');
    if (on('gc')) pre.ghiChu = [x.tau && `Tàu ${x.tau}`, x.soCT && `chứng thư ${x.soCT}`].filter(Boolean).join(', ');
    if (on('file')) { pre.chungThuToken = r.token; pre.chungThuTen = r.name; }
    setTimeout(() => editPhieu(null, 'XK', null, pre), 0);
  } }]);
  const dlg = document.querySelector('#dlg'); if (dlg) ctGanThemDT(dlg, x, ma => { dtMa = ma; });
}

function editPhieu(id, loaiNew, tpl, preset) {
  const old = id ? S.phieu.find(p => p.id === id) : null;
  if (id && !old) return;
  if (old && old.nguon === 'DCAM') { const f = dcamForm(old.dcamId); if (f && !old.deleted) lapPhieuDCAM(f); else toast('Phiếu điều chỉnh âm kho đã hủy – xem ở Kiểm soát → Điều chỉnh âm kho.'); return; }
  const p = old ? JSON.parse(JSON.stringify(old)) : tpl ? nhanBanTu(tpl) : Object.assign({ id: uid(loaiNew), loai: loaiNew, ngay: todayISO(), dot: '', kho: '', hinhThuc: loaiNew === 'SX' ? 'NTP' : '', doKho: null, mt: null, bdmt: null, klGo: null, bdmtTay: false, doKhoTheo: loaiNew === 'XK' ? 'BQ_TT' : 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu: '' }, preset || {});
  const resolved = old ? RP().find(x => x.id === old.id) : null, fm = old ? RS().meta.get(old.id) : null;
  const partnerSrc = p.loai === 'TT' ? (p.pairId && S.phieu.find(x => x.id === p.pairId)) || pairOf(p) : null;
  const dkt = p.doKhoTheo || 'TAY';
  const userSetDkt = { v: !!old };
  const L = lists(), isSX = p.loai === 'SX';
  const dl = (id, arr) => `<datalist id="${id}">${arr.map(v => `<option value="${esc(v)}" label="${esc(E.HINH_THUC[v] || '')}">`).join('')}</datalist>`;
  const iss = issues().filter(i => i.id === p.id);
  const lockKy = !!old && daKhoa(old.ngay), locked = !!old && (loDong(old.dot) || lockKy);
  const body = `${locked ? `<div class="msg err">${lockKy && !loDong(old.dot) ? `Đã khóa sổ đến ${dVN(khoaDen())} – phiếu chỉ xem. Muốn sửa phải mở khóa sổ (Cân đối kho định kỳ), hoặc điều chỉnh bằng phiếu DC ở kỳ đang mở.` : `Lô ${esc(old.dot)} đã đóng – phiếu chỉ xem, không sửa / hủy được. Sai sót xử lý bằng phiếu DC ở lô đang mở.`}</div>` : ''}${iss.map(i => `<div class="msg ${i.level === 'CAO' ? 'err' : 'warn'}">${esc(i.msg)}</div>`).join('')}
  <div class="form">
    <label>Loại phiếu</label><div><b>${LOAI[p.loai]}</b> <span class="muted">${p.nguon === 'CAN' ? `· tạo từ ${(p.canIds || []).length} phiếu cân` + (pairOf(p) ? ` · đi cặp với ${LOAI[pairOf(p).loai]} ${esc(pairOf(p).kho)}` : '') : p.src && p.src.row ? `· dòng ${p.src.row} sheet ${esc(p.src.sheet)}` : '· nhập thủ công'}</span></div>
    <label for="e_ngay">Ngày</label><input type="date" id="e_ngay" value="${p.ngay || ''}" required>
    <label for="e_dot">Lô (đợt vét bãi)</label><select id="e_dot"><option value="">— Chọn lô —</option>${loMoList(p.dot).map(m => `<option ${m === p.dot ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
    <label for="e_ht">Hình thức N/X</label><select id="e_ht">${htOptions(p.hinhThuc, p.loai, { blank: '— Chọn hình thức —' })}</select>
    <label for="e_kho">${p.loai === 'XK' ? 'Kho xuất' : 'Kho nhập'}</label><div><select id="e_kho" style="width:100%">${khoOptions(p.kho, { blank: '— Chọn kho —' })}</select>${p.loai !== 'SX' ? '<div class="muted" id="e_kmh" style="font-size:12px"></div>' : ''}</div>
    ${isSX ? `<label for="e_kl">KL gỗ keo nhập (tấn)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="e_kl" value="${vnIn(p.klGo, 4)}" data-raw="${p.klGo ?? ''}" data-goc="${vnIn(p.klGo, 4)}" ${p.nguon === 'CAN' && !p.slTay ? 'readonly title="Tính từ phiếu cân"' : ''}>${p.nguon === 'CAN' ? `<label class="full" style="grid-column:2;font-size:12.5px"><input type="checkbox" id="e_sltay" ${p.slTay ? 'checked' : ''}> Sửa tay số lượng (không lấy theo phiếu cân)</label>` : ''}
    <label for="e_mdn">Mẫu ĐN</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_mdn" value="${p.mauDN ?? ''}" placeholder="ưu tiên 1">
    <label for="e_mdh">Mẫu ĐH</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_mdh" value="${p.mauDH ?? ''}" placeholder="ưu tiên 2">
    <label for="e_dk">Độ khô áp dụng</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_dk" value="${p.mauDN == null && p.mauDH == null ? vnIn(p.doKho) : ''}" data-raw="${p.mauDN == null && p.mauDH == null ? (p.doKho ?? '') : ''}" data-goc="${p.mauDN == null && p.mauDH == null ? vnIn(p.doKho) : ''}" placeholder="để trống: theo mẫu hoặc bình quân tháng">`
    : `<label for="e_mt">Số lượng MT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="e_mt" value="${vnIn(p.mt, 4)}" data-raw="${p.mt ?? ''}" data-goc="${vnIn(p.mt, 4)}" ${p.nguon === 'CAN' && !p.slTay ? 'readonly title="Tính từ phiếu cân"' : ''}>${p.nguon === 'CAN' ? `<label class="full" style="grid-column:2;font-size:12.5px"><input type="checkbox" id="e_sltay" ${p.slTay ? 'checked' : ''}> Sửa tay số lượng (không lấy theo phiếu cân)</label>` : ''}
    ${p.loai === 'XK' ? `<label for="e_dkt">Cách tính độ khô</label><select id="e_dkt"><option value="BQ_TT" ${isAutoDk(dkt) ? 'selected' : ''}>Tự tính: bình quân thời điểm của kho</option><option value="TAY" ${!isAutoDk(dkt) ? 'selected' : ''}>Nhập tay</option></select>`
      : partnerSrc || dkt === 'THEO_XUAT' ? `<label for="e_dkt">Cách tính độ khô</label><select id="e_dkt"><option value="THEO_XUAT" ${dkt === 'THEO_XUAT' ? 'selected' : ''}>Theo độ khô phiếu xuất đối ứng${partnerSrc ? ` (${esc(partnerSrc.kho)} ${partnerSrc.ngay})` : ''}</option><option value="TAY" ${dkt !== 'THEO_XUAT' ? 'selected' : ''}>Nhập tay</option></select>` : ''}
    <label for="e_dk">Độ khô</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="e_dk" value="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? vnIn(resolved.doKho) : vnIn(p.doKho)}" data-raw="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? (resolved.doKho ?? '') : (p.doKho ?? '')}" data-goc="${(isAutoDk(dkt) || dkt === 'THEO_XUAT') && resolved ? vnIn(resolved.doKho) : vnIn(p.doKho)}" placeholder="VD 0,4773">
    <label for="e_bd">BDMT</label><div style="display:flex;gap:10px;align-items:center"><input type="text" inputmode="decimal" autocomplete="off" step="0.000001" id="e_bd" value="${vnIn(p.bdmt, 4)}" data-raw="${p.bdmt ?? ''}" data-goc="${vnIn(p.bdmt, 4)}" ${p.bdmtTay ? '' : 'readonly'} style="flex:1"><label><input type="checkbox" id="e_tay" ${p.bdmtTay ? 'checked' : ''}> Nhập tay</label></div>`}
    ${p.loai !== 'SX' ? `<label for="e_dt" class="dtf">Đối tác</label><select id="e_dt" class="dtf"><option value="">— Không —</option>${(S.danhMuc.doiTac || []).filter(d => d.active || d.ma === p.doiTac).map(d => `<option value="${esc(d.ma)}" ${d.ma === (p.doiTac || (dtOfHt(p.hinhThuc) || {}).ma) ? 'selected' : ''}>${esc(d.ma)} — ${esc(d.ten)}</option>`).join('')}</select>
    <label for="e_cm" class="mf">Chiều mượn / trả</label><select id="e_cm" class="mf"><option value="">— Chưa xác định —</option>${Object.entries(CHIEU).filter(([k]) => p.loai === 'XK' ? ['CHO_MUON', 'DI_TRA'].includes(k) : ['NHAN_MUON', 'NHAN_TRA'].includes(k)).map(([k, t]) => `<option value="${k}" ${p.chieuMuon === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    ${p.loai === 'XK' ? `<label for="e_dktt" class="mtt">Độ khô thực tế (giao dịch, chứng thư)</label><div class="mtt"><div style="display:flex;gap:10px;align-items:center"><input type="text" inputmode="decimal" autocomplete="off" id="e_dktt" value="${vnIn(p.dkThucTe)}" data-raw="${p.dkThucTe ?? ''}" data-goc="${vnIn(p.dkThucTe)}" placeholder="${p.dkTraTheoXuat ? 'theo độ khô xuất – không phát sinh chênh lệch' : 'độ khô đối tác xác nhận – để trống nếu bằng độ khô xuất'}" style="flex:1" ${p.dkTraTheoXuat ? 'disabled' : ''}><label style="white-space:nowrap;font-size:12.5px"><input type="checkbox" id="e_dkttx" ${p.dkTraTheoXuat ? 'checked' : ''}> Lấy độ khô xuất</label></div><div class="muted" style="font-size:12px;margin-top:3px">Có giá trị: lưu phiếu là có phiếu chênh lệch tại kho xuất (BDMT ghi sổ − MT × độ khô thực tế); trả mượn: sổ mượn tính theo độ khô này.</div></div>` : ''}
    ${p.loai === 'XK' && !locked && !p.tuDong ? cttHtml() : ''}
    ${p.loai === 'XK' && old && !old.tuDong ? ctFileHtml(p, locked) : ''}
    <label for="e_tt">Trạng thái</label>${p.trangThai === 'CHO_DUYET' ? '<div><span class="lv TRUNG_BINH">Chờ duyệt</span> <span class="muted">duyệt ở mục Phiếu chờ duyệt</span></div><input type="hidden" id="e_tt" value="CHO_DUYET">' : `<select id="e_tt"><option value="THUC_TE">Ghi sổ (tính vào tồn)</option><option value="NHAP" ${p.trangThai === 'NHAP' ? 'selected' : ''}>Nháp (chưa tính)</option><option value="KE_HOACH" ${p.trangThai === 'KE_HOACH' ? 'selected' : ''}>Kế hoạch (chưa tính)</option></select>`}
    <label for="e_ld" class="dcf">Lý do điều chỉnh</label><select id="e_ld" class="dcf"><option value="">— Chọn —</option>${['Hao hụt tự nhiên', 'Mưa / tăng ẩm', 'Sai cân', 'Sai nhập liệu', 'Khác'].map(x => `<option ${p.lyDo === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <label for="e_tc" class="dcf">Tham chiếu chứng từ</label><input id="e_tc" class="dcf" value="${esc(p.thamChieu || '')}" placeholder="Số biên bản / phiếu gốc / chứng thư">
    <label for="e_gc">Ghi chú</label><textarea id="e_gc" rows="2">${esc(p.ghiChu)}</textarea>
    <div class="full calc" id="e_calc"></div>
    <div class="full" id="e_err"></div>
  </div>${dl('l_dot', L.dot)}${dl('l_ht', L.hinhThuc)}${dl('l_kho', L.kho)}
  ${fm && fm.mode === 'FIFO' ? fifoHtml(fm) : ''}
  ${old && old.loai === 'XK' && E.DEFAULT_CFG.chuyenCodes.concat(cfg().chuyenCodes || []).includes(old.hinhThuc) && old.nguon !== 'CAN' && !S.phieu.some(x => x.pairId === old.id && !x.deleted) ? `<div class="msg warn" style="margin-top:10px">Phiếu chuyển kho chưa có phiếu nhập đối ứng. <button class="btn sm" id="e_pair">Tạo phiếu nhập đối ứng</button> <button class="btn sm pri" id="e_ghep">Ghép với phiếu nhập có sẵn…</button></div>` : ''}
  ${old && old.loai === 'TT' && !old.pairId && old.nguon !== 'CAN' && (cfg().chuyenCodes || []).includes(old.hinhThuc) ? `<div class="msg warn" style="margin-top:10px">Phiếu nhập trung chuyển / trao đổi chưa ghép với phiếu xuất. <button class="btn sm pri" id="e_ghep">Ghép với phiếu xuất có sẵn…</button></div>` : ''}
  ${old && old.pairId && old.nguon !== 'CAN' && !old.tuDong && !['CDXB', 'DGL'].includes(old.nguon) && (cfg().chuyenCodes || []).includes(old.hinhThuc) ? `<div class="muted" style="margin-top:8px;font-size:12.5px">Đang ghép cặp với phiếu ${esc((S.phieu.find(x => x.id === old.pairId) || {}).soCT || '')} (${esc((S.phieu.find(x => x.id === old.pairId) || {}).kho || '')}). <button class="btn sm" id="e_boghep">Bỏ ghép cặp</button></div>` : ''}
  ${p.nguon === 'CAN' ? canListHtml(p) : ''}
  ${old ? histHtml(old.id) : ''}`;
  const read = d => {
    const g = s => d.querySelector(s);
    const q = Object.assign({}, p, {
      ngay: g('#e_ngay').value, dot: g('#e_dot').value.trim(), hinhThuc: g('#e_ht').value.trim().toUpperCase(), kho: g('#e_kho').value.trim().toUpperCase(),
      doKho: numKeep(g('#e_dk')), trangThai: g('#e_tt').value, ghiChu: g('#e_gc').value.trim(), slTay: g('#e_sltay') ? g('#e_sltay').checked : p.slTay, doiTac: g('#e_dt') ? g('#e_dt').value : p.doiTac, dkThucTe: g('#e_dktt') && ['MUON', 'XUAT_BAN'].includes((S.danhMuc.hinhThuc.find(h => h.ma === g('#e_ht').value) || {}).nhom) ? (g('#e_dkttx') && g('#e_dkttx').checked ? null : numKeep(g('#e_dktt'))) : p.dkThucTe, dkTraTheoXuat: g('#e_dkttx') ? g('#e_dkttx').checked : p.dkTraTheoXuat, chieuMuon: g('#e_cm') ? g('#e_cm').value : p.chieuMuon, lyDo: g('#e_ld').value, thamChieu: g('#e_tc').value.trim(),
    });
    q.ky = E.kyOf(q.ngay);
    if (isSX) { q.klGo = numKeep(g('#e_kl')); q.mauDN = E.toNum(g('#e_mdn').value); q.mauDH = E.toNum(g('#e_mdh').value); if (q.mauDN != null || q.mauDH != null) q.doKho = null; }
    else { q.mt = numKeep(g('#e_mt')); q.bdmtTay = g('#e_tay').checked; q.bdmt = q.bdmtTay ? numKeep(g('#e_bd')) : (q.mt != null && q.doKho != null ? q.mt * q.doKho : null); }
    const sel = g('#e_dkt');
    q.doKhoTheo = sel ? sel.value : (q.doKhoTheo || 'TAY');
    if (isAutoDk(q.doKhoTheo) || q.doKhoTheo === 'THEO_XUAT') { q.doKho = null; q.bdmt = null; q.bdmtTay = false; }
    return q;
  };
  const btns = [];
  if (old) btns.push(old.deleted
    ? { label: 'Khôi phục', fn: async () => { const r = await confirmReason('Khôi phục phiếu', 'Lý do khôi phục:'); if (!r) return false;
      if (daKhoa(old.ngay) || loDong(old.dot)) { toast(daKhoa(old.ngay) ? `Ngày ${dVN(old.ngay)} thuộc kỳ đã khóa sổ – không khôi phục được.` : `Lô ${old.dot} đã đóng – không khôi phục được.`); return false; }
      if (old.nguon === 'CAN') { // phiếu kho tạo từ phiếu cân: phải khôi phục đúng liên kết nguồn, nếu không thì xử lý phiếu cân trước
        const can = (old.canIds || []).map(id => S.canXe.find(t => t.id === id)), thieu = can.filter(t => !t).length, khac = can.filter(t => t && (t.phieuIds || []).some(id => id !== old.id && S.phieu.some(x => x.id === id && !x.deleted && x.nguon === 'CAN' && x.loai === old.loai)));
        if (thieu || khac.length) { toast(thieu ? `Không khôi phục được: ${thieu} phiếu cân nguồn đã bị xóa – nhập lại phiếu cân rồi lập phiếu kho, hoặc dùng Ctrl+Z.` : `Không khôi phục được: ${khac.length} phiếu cân nguồn đã được ghi vào phiếu kho khác – xử lý phiếu cân trước.`); return false; }
        can.forEach(t => { t.phieuIds = [...new Set([...(t.phieuIds || []), old.id])]; });
      }
      snapshotUndo(); old.deleted = false; old.deletedReason = ''; bump(old); log('KHOI_PHUC', old.id, r, { before: null }); save(); render(); toast('Đã khôi phục phiếu.'); } }
    : old.daHuy || old.nguon === 'DAO' ? { label: old.daHuy ? 'Đã hủy bằng phiếu đảo' : 'Phiếu đảo', cls: 'danger', fn: () => false }
    : (old.trangThai || 'THUC_TE') === 'THUC_TE'
      ? (old.tuDong ? { label: 'Phiếu tự động', cls: '', fn: () => false }
        : ['CDXB', 'CDTC', 'DGL', 'CDTD'].includes(old.nguon)
        ? { label: 'Xóa phiếu cân đối', cls: 'danger', fn: async () => { const ok = await xoaCanDoi(old); return ok ? undefined : false; } }
        : { label: 'Xóa phiếu', cls: 'danger', fn: async () => { const ok = await xoaPhieu([old.id]); return ok ? undefined : false; }, _dao: async () => { if (dcamChanDao(old)) return false; const r = await confirmReason('Hủy phiếu đã ghi sổ', 'Phiếu đã ghi sổ không bị xóa: phần mềm lập <b>phiếu đảo</b> (số âm, cùng lô) ghi sổ ngay; phiếu gốc giữ nguyên và gắn nhãn đã hủy. Phiếu đi cặp (trung chuyển) cũng được đảo. Lý do hủy:'); if (!r) return false; snapshotUndo(); const n = taoPhieuDao(old, r); save(); render(); toast(`Đã hủy bằng ${n} phiếu đảo.`); } })
      : { label: 'Xóa phiếu', cls: 'danger', fn: async () => { const r = await confirmReason('Xóa phiếu nháp', 'Phiếu được xóa, vẫn giữ trong lịch sử và khôi phục được. Lý do xóa:'); if (!r) return false; snapshotUndo(); const before = JSON.parse(JSON.stringify(old)); old.deleted = true; old.deletedReason = r; bump(old); log('HUY', old.id, r, { before }); save(); render(); toast('Đã huỷ phiếu.'); } });
  let ackLocked = false, xvOk = false, luiOk = null; // cảnh báo sửa phiếu đã cân đối / bù trừ: bấm Lưu lần 2 để xác nhận
  if (old) btns.push({ label: 'In phiếu', fn: () => { inPhieu([old.id], false); return false; } }, { label: 'Lưu PDF', fn: () => { inPhieu([old.id], true); return false; } });
  if (old && canNhanBan(old)) btns.push({ label: 'Nhân bản', fn: () => { setTimeout(() => editPhieu(null, old.loai, old), 0); } });
  btns.push({ label: 'Đóng' });
  btns.push({ label: old ? 'Lưu thay đổi' : 'Thêm phiếu', cls: 'pri', fn: d => {
    const q = read(d), err = [];
    if (!q.ngay) err.push('Chưa nhập ngày.');
    if (!q.kho) err.push('Chưa nhập kho.');
    if (!q.hinhThuc) err.push('Chưa nhập hình thức.');
    if (!q.dot) err.push('Chưa nhập đợt.');
    if (isSX ? (q.klGo == null || q.klGo < 0) : (q.mt == null && q.bdmt == null)) err.push(isSX ? 'KL gỗ keo phải là số ≥ 0.' : 'Cần ít nhất MT hoặc BDMT.');
    if (q.mt != null && q.mt < 0) err.push('MT không được âm.');
    if (q.bdmt != null && q.bdmt < 0) err.push('BDMT không được âm.');
    if (q.doKhoTheo === 'THEO_XUAT' && !partnerSrc) err.push('Chưa có phiếu xuất đối ứng để lấy độ khô.');
    if (loDong(q.dot)) err.push(`Lô ${q.dot} đã đóng, không ghi thêm được.`);
    if (daKhoa(q.ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}: không ghi được phiếu ngày ${dVN(q.ngay)}.`);
    const hardErr = err.length; // các cảnh báo mềm (xuất vượt tồn, phiếu lùi ngày, phiếu đã cân đối) hiện cùng lúc – bấm Lưu lần nữa là ghi
    if (!hardErr) { const xv = kiemXuatVuot(q, old); if (xv && (xv.chan || !xvOk)) { err.push(xv.msg); if (!xv.chan) xvOk = true; } }
    if (!hardErr && (q.trangThai || 'THUC_TE') === 'THUC_TE') { const id0 = old ? old.id : '__moi__', sim = old ? S.phieu.map(x => (x.id === old.id ? Object.assign({}, old, q, { id: old.id }) : x)) : S.phieu.concat([Object.assign({}, q, { id: id0, deleted: false })]); const key = JSON.stringify([q.ngay, q.kho, q.mt, q.doKho, q.bdmt, q.klGo, q.mauDN, q.mauDH, q.dkThucTe, q.doKhoTheo]); if (luiOk !== key) { const cb = canhBaoLuiNgay(sim, old && old.ngay < q.ngay ? old.ngay : q.ngay, id0); if (cb) { luiOk = key; err.push(cb); } } }
    if (cfg().chanLoiCao !== false && (q.trangThai || 'THUC_TE') === 'THUC_TE' && q.ngay) {
      const chk = Object.assign({}, q, { id: '__chk__', deleted: false });
      E.validate([chk], S.tieuHao, cfg(), todayISO()).filter(i => i.id === '__chk__' && i.level === 'CAO' && PER_PHIEU_CAO.includes(i.rule))
        .forEach(i => err.push(`Lỗi mức Cao – ${i.msg} Sửa lại, hoặc lưu ở trạng thái Nháp (tắt chặn trong Cài đặt nếu đang chuyển dữ liệu cũ).`));
    }
    const isDC = (cfg().dcCodes || []).includes(q.hinhThuc);
    if (old && (old.canDoiId || (old.canDoiTcId && !String(old.canDoiTcId).startsWith('CDTCA-')) || (S.buTruMuon || []).some(b => b.phieuIds.includes(old.id))) && (E.r6(q.mt || 0) !== E.r6(old.mt || 0) || q.doKho !== old.doKho || q.kho !== old.kho) && !ackLocked) {
      ackLocked = true; err.push('Phiếu này đã nằm trong phiếu cân đối / phiếu bù trừ. Sửa số lượng, độ khô hoặc kho sẽ làm phiếu cân đối / bù trừ đó không còn đúng – bấm Lưu lần nữa để xác nhận, sau đó vào màn hình cân đối hoặc sổ mượn để làm lại.');
    }
    if (isDC && !old && !q.lyDo) err.push('Phiếu điều chỉnh phải chọn lý do.');
    if (isDC && !old && !q.thamChieu) err.push('Phiếu điều chỉnh phải có tham chiếu chứng từ.');
    if (old && old.nguon !== 'DCAM') { // phiếu cặp (trung chuyển / trao đổi) nằm ở kỳ đã khóa hoặc lô đã đóng: không sửa phía này làm hai phía lệch nhau
      const ptn = [old.pairId && S.phieu.find(x => x.id === old.pairId && !x.deleted), S.phieu.find(x => x.pairId === old.id && !x.deleted && x.nguon !== 'CAN')].find(Boolean);
      if (ptn && (daKhoa(ptn.ngay) || loDong(ptn.dot)) && (Math.abs((q.mt || 0) - (old.mt || 0)) > 1e-9 || q.ngay !== old.ngay || q.doKho !== old.doKho)) err.push(`Phiếu đối ứng (${LOAI[ptn.loai]} kho ${ptn.kho}, ${dVN(ptn.ngay)}) thuộc ${daKhoa(ptn.ngay) ? 'kỳ đã khóa sổ' : 'lô ' + ptn.dot + ' đã đóng'}: đổi MT / ngày / độ khô ở phiếu này sẽ làm hai phiếu cặp lệch nhau và không cập nhật được phiếu đối ứng. Mở khóa / mở lại lô trước.`);
    }
    [q.mauDN, q.mauDH].forEach(v => { if (v != null && (v <= 0 || v >= 1)) err.push('Mẫu độ khô phải trong khoảng 0–1.'); });
    
    if (q.doKho != null && (q.doKho <= 0 || q.doKho >= 1)) err.push('Độ khô phải nằm trong khoảng 0–1 (VD 0,4773). Nếu số liệu gốc ghi khác, kiểm tra lại cột MT/BDMT.');
    if (err.length) { d.querySelector('#e_err').innerHTML = err.map(e => `<div class="msg err">${e}</div>`).join(''); return false; }
    snapshotUndo();
    if (old) {
      const before = JSON.parse(JSON.stringify(old)); Object.assign(old, q); bump(old);
      log('SUA', old.id, changedText(before, old), { before });
      if (!['CDXB', 'DGL'].includes(old.nguon) && old.nguon !== 'CAN' && old.pairId) { const pr = S.phieu.find(x => x.id === old.pairId && !x.deleted); if (pr && !daKhoa(pr.ngay) && !loDong(pr.dot)) { let ch = false; if (Math.abs((pr.mt || 0) - (before.mt || 0)) < 1e-9 && pr.mt !== old.mt) { pr.mt = old.mt; if (pr.doKho != null && !pr.bdmtTay) pr.bdmt = pr.mt * pr.doKho; ch = true; } if (pr.ngay === before.ngay && pr.ngay !== old.ngay) { pr.ngay = old.ngay; pr.ky = old.ky; ch = true; } if (pr.dot === before.dot && pr.dot !== old.dot) { pr.dot = old.dot; ch = true; } if (ch) { bump(pr); log('SUA', pr.id, 'Đồng bộ theo phiếu đi cặp'); } } }
      if (['CDXB', 'DGL'].includes(old.nguon) && old.pairId) { const pr = S.phieu.find(x => x.id === old.pairId && !x.deleted); if (pr) { Object.assign(pr, { ngay: old.ngay, ky: old.ky, dot: old.dot, ghiChu: old.ghiChu }); bump(pr); } }
      if (before.doKho !== old.doKho && old.doKhoTheo === 'TAY') { const pq = syncPairDoKho(old, before.doKho); if (pq) toast(`Đã cập nhật độ khô cho phiếu đi cặp (${LOAI[pq.loai]} ${pq.kho}).`); }
      if (old.loai === 'XK' && before.mt !== old.mt) { const pn = S.phieu.find(x => x.pairId === old.id && !x.deleted && x.nguon !== 'CAN'); if (pn) { const b2 = JSON.parse(JSON.stringify(pn)); pn.mt = old.mt; if (pn.doKhoTheo === 'TAY' && pn.doKho != null) pn.bdmt = pn.mt * pn.doKho; bump(pn); log('SUA', pn.id, `MT theo phiếu xuất đối ứng: ${b2.mt} → ${pn.mt}`, { before: b2 }); } }
    } else {
      const tk = q.chungThuToken; delete q.chungThuToken; if (tk) delete q.chungThuTen;   // file chứng thư đính kèm sau khi phiếu đã có mã
      q.createdAt = nowStr(); q.createdBy = curUser(); q.version = 1; S.phieu.push(q); log('THEM', q.id, `${LOAI[q.loai]} ${q.ngay} ${q.kho} ${q.hinhThuc}`);
      if (tk) window.native.ctAttach({ phieuId: q.id, token: tk }).then(f => { if (f) { q.chungThuFile = f.file; q.chungThuTen = f.name; bump(q); log('DINH_KEM_CT', q.id, f.name); save(); render(); } }).catch(err => toast('Không đính kèm được file chứng thư: ' + (err.message || err)));
    }
    save(); render(); toast(old ? 'Đã lưu thay đổi.' : 'Đã thêm phiếu.');
  } });
  const d = modal(old ? `${old.soCT ? old.soCT + ' · ' : ''}${kieuOf(old)} — ${dVN(p.ngay)}` : `Thêm phiếu ${LOAI[p.loai]}`, body, locked ? [{ label: 'In phiếu', fn: () => { inPhieu([old.id], false); return false; } }, { label: 'Lưu PDF', fn: () => { inPhieu([old.id], true); return false; } }, ...(canNhanBan(old) ? [{ label: 'Nhân bản', fn: () => { setTimeout(() => editPhieu(null, old.loai, old), 0); } }] : []), { label: 'Đóng' }] : btns);
  { const dd = document.querySelector('dialog[open]'); if (dd) { dd.style.width = 'min(920px,96vw)'; const fm = dd.querySelector('.body > .form'); if (fm) fm.classList.add('f2'); } }
  if (locked) d.querySelectorAll('.body input, .body select, .body textarea').forEach(x => (x.disabled = true));
  if (!locked && p.loai === 'XK' && !(old && old.tuDong)) wireChungThu(d, p, old);
  if (old && p.loai === 'XK' && !old.tuDong) wireCtFile(d, p, old, locked);
  if (old && !old.tuDong) { const au = S.phieu.find(q => q.tuDong && !q.deleted && (q.refN === old.id || q.refX === old.id || q.chenhCua === old.id)); if (au) { const bx0 = document.createElement('div'); bx0.className = 'msg ok'; bx0.style.marginBottom = '10px'; bx0.innerHTML = au.canBang ? `Phiếu cân bằng độ khô tự động: <b>${au.loai === 'TT' ? 'tăng' : 'giảm'} ${f2(au.mt)} MT kho ${esc(au.kho)}</b> (BDMT chênh chứng thư ${f2(au.cbBD)} quy đổi theo độ khô trung bình kho ${f4(au.dkTBQuyDoi)}) – kho luôn cân bằng MT và BDMT ở độ khô trung bình.` : `Phiếu chênh lệch ${esc(au.soCT || '')}: <b>${au.loai === 'TT' ? 'nhập lại' : 'xuất thêm'} kho ${esc(au.kho)} ${f2(au.bdmt)} BDMT</b> (${f2(au.mt)} MT, quy đổi theo độ khô trung bình kho ${f4(au.doKho)}) – tự cập nhật khi sửa số lượng / độ khô.`; d.querySelector('.body').prepend(bx0); } }
  if (old && old.tuDong) { d.querySelectorAll('.body input, .body select').forEach(x => { if (x.id !== 'e_gc') x.disabled = true; }); const bx1 = document.createElement('div'); bx1.className = 'msg warn'; bx1.style.marginBottom = '10px'; bx1.textContent = 'Phiếu chênh lệch do phần mềm tự tạo và tự cập nhật theo cặp xuất – nhập; muốn đổi thì sửa phiếu xuất hoặc phiếu nhập.'; d.querySelector('.body').prepend(bx1); }
  if (old && !locked && !old.tuDong && ['CDXB', 'CDTC', 'DGL', 'CDTD'].includes(old.nguon) && !old.deleted) {
    d.querySelectorAll('.body input, .body select').forEach(x => { if (!['e_ngay', 'e_dot', 'e_gc'].includes(x.id)) x.disabled = true; });
    const bx = document.createElement('div'); bx.className = 'msg warn'; bx.style.marginBottom = '10px';
    bx.innerHTML = `Phiếu cân đối: số lượng tính từ các phiếu đã chọn nên không sửa tay được (sửa được ngày, lô, ghi chú). Muốn đổi số liệu: <button class="btn sm pri" id="e_suacd">Sửa cân đối (chọn lại phiếu)</button> <button class="btn sm" id="e_ctcd">Xem phiếu đã cân đối</button>`;
    d.querySelector('.body').prepend(bx);
    bx.querySelector('#e_suacd').onclick = () => { d.close(); suaCanDoi(old); };
    bx.querySelector('#e_ctcd').onclick = () => { d.close(); CD.tab = 'ds'; CD.openCd = old.nguon === 'CDXB' && old.loai !== 'XK' && old.pairId ? old.pairId : old.id; location.hash = 'can-doi'; render(); };
  }
  const dcToggle = () => { const ht = d.querySelector('#e_ht').value, h = S.danhMuc.hinhThuc.find(x => x.ma === ht) || {}; const on = (cfg().dcCodes || []).includes(ht); d.querySelectorAll('.dcf').forEach(x => (x.style.display = on ? '' : 'none'));
    d.querySelectorAll('.mf').forEach(x => (x.style.display = 'none')); d.querySelectorAll('.mtt').forEach(x => (x.style.display = h.nhom === 'MUON' || h.nhom === 'XUAT_BAN' ? '' : 'none')); d.querySelectorAll('.dtf').forEach(x => (x.style.display = ['MUON', 'TRAO_DOI', 'XUAT_BAN'].includes(h.nhom) ? '' : 'none'));
    const dt = dtOfHt(ht), sel = d.querySelector('#e_dt'); if (dt && sel && !sel.value) sel.value = dt.ma;
    // phiếu mới nhận hàng trao đổi / mượn: gợi ý kho đối tác (nếu đã tạo)
    if (!old && p.loai !== 'XK' && ['MUON', 'TRAO_DOI'].includes(h.nhom)) { const kd = khoCuaDT((sel && sel.value) || (dt && dt.ma)); const ks = d.querySelector('#e_kho'); if (kd && ks && !ks.dataset.userSet) { ks.value = kd.ma; ks.dispatchEvent(new Event('change')); } } };
  { const ks = d.querySelector('#e_kho'); if (ks) ks.addEventListener('change', e => { if (e.isTrusted) ks.dataset.userSet = '1'; }); const ds0 = d.querySelector('#e_dt'); if (ds0) ds0.addEventListener('change', dcToggle); }
  d.querySelector('#e_ht').addEventListener('change', dcToggle); dcToggle();
  { const cx = d.querySelector('#e_dkttx'), f = d.querySelector('#e_dktt'); if (cx && f) cx.addEventListener('change', () => { f.disabled = cx.checked; if (cx.checked) { f.value = ''; f.placeholder = 'theo độ khô xuất – không phát sinh chênh lệch'; } }); }
  const slt = d.querySelector('#e_sltay'); if (slt) slt.addEventListener('change', () => { const f = d.querySelector('#e_mt') || d.querySelector('#e_kl'); if (f) { f.readOnly = !slt.checked; if (slt.checked) f.focus(); } });
  { const gb = d.querySelector('#e_ghep'); if (gb) gb.onclick = () => { d.close(); ghepTay(old.id); };
    const bg = d.querySelector('#e_boghep'); if (bg) bg.onclick = async () => { const r = await confirmReason('Bỏ ghép cặp', 'Hai phiếu không còn đi cặp (phiếu chênh lệch tự động của cặp sẽ tự hủy). Lý do:'); if (!r) return; snapshotUndo(); const o = S.phieu.find(x => x.id === old.id), pr = S.phieu.find(x => x.id === old.pairId); [o, pr].forEach(x => { if (x) { delete x.pairId; bump(x); } }); log('BO_GHEP', old.id, r); save(); render(); toast('Đã bỏ ghép cặp.'); }; }
  const pb = d.querySelector('#e_pair');
  if (pb) pb.onclick = () => {
    const c = cfg(), hTD = (S.danhMuc.hinhThuc.find(h => h.ma === old.hinhThuc) || {}).nhom === 'TRAO_DOI', kDT = hTD && khoCuaDT(old.doiTac || ((dtOfHt(old.hinhThuc) || {}).ma));
    const den = kDT ? kDT.ma : c.ttxbCodes.includes(old.hinhThuc) ? c.khoTrungChuyen : (old.kho === c.khoTrungChuyen ? c.khoNhaMay : c.khoTrungChuyen);
    modal('Tạo phiếu nhập đối ứng', `<div class="form"><label for="pk">Nhập vào kho</label><select id="pk">${khoOptions(den)}</select></div>
      <p class="muted">Phiếu nhập cùng ngày, đợt, hình thức ${esc(old.hinhThuc)}, ${f2(old.mt)} MT. Kho nhập tính bình quân thời điểm: độ khô lấy theo phiếu xuất này. Kho nhập tính thực tế: nhập độ khô đo tại kho sau.</p>`, [{ label: 'Huỷ' }, { label: 'Tạo phiếu', cls: 'pri', fn: d2 => {
      const k = d2.querySelector('#pk').value.trim().toUpperCase(); if (!k || k === old.kho) { toast('Kho nhập phải khác kho xuất.'); return false; }
      snapshotUndo();
      const n = { id: uid('TT'), loai: 'TT', ngay: old.ngay, ky: old.ky, dot: old.dot, hinhThuc: old.hinhThuc, kho: k, mt: old.mt, doKho: null, bdmt: null, bdmtTay: false, doKhoTheo: isAutoDk(khoMethod(k)) ? 'THEO_XUAT' : 'TAY', pairId: old.id, trangThai: old.trangThai, deleted: false, ghiChu: '', createdAt: nowStr(), version: 1 };
      S.phieu.push(n); log('THEM', n.id, `Phiếu nhập đối ứng của xuất ${old.kho} ${old.ngay}`); save(); render(); toast('Đã tạo phiếu nhập đối ứng.');
    } }]);
  };
  const upd = () => {
    const q = read(d), c = d.querySelector('#e_calc');
    if (isSX) {
      const qd = Object.assign({}, q, { doKho: q.mauDN != null ? q.mauDN : q.mauDH != null ? q.mauDH : q.doKho });
      const r = E.calc(qd, E.thMap(S.tieuHao));
      c.innerHTML = r.thieuTieuHao ? `<span class="neg">Chưa có tỷ lệ tiêu hao cho kỳ ${kyTxt(q.ky)} / đợt ${esc(q.dot)}. Thêm tại mục Tỷ lệ tiêu hao, nếu không phiếu này sẽ không được tính.</span>`
        : `Kỳ ${kyTxt(q.ky)} · tiêu hao ${E.fmt(r.tieuHao * 100, 2)}% → nhập <b>${f2(r.sMT)}</b> MT, <b>${f2(r.sBD)}</b> BDMT`;
    } else {
      const auto = isAutoDk(q.doKhoTheo) || q.doKhoTheo === 'THEO_XUAT';
      d.querySelector('#e_dk').readOnly = auto; d.querySelector('#e_tay').disabled = auto;
      if (auto) {
        const r = resolved && resolved.doKhoTheo === q.doKhoTheo && resolved.mt === q.mt ? resolved : null;
        d.querySelector('#e_dk').value = r && r.doKho != null ? vnIn(r.doKho) : '';
        d.querySelector('#e_bd').value = r && r.bdmt != null ? vnIn(r.bdmt) : '';
        d.querySelector('#e_bd').readOnly = true;
        c.innerHTML = isAutoDk(q.doKhoTheo) ? (r ? `Độ khô ${DK_TEN[q.doKhoTheo]} <b>${f4(r.doKho)}</b> → BDMT <b>${f2(r.bdmt)}</b>. Tự tính lại khi số liệu kho thay đổi.` : `Độ khô sẽ được tính (${DK_TEN[q.doKhoTheo] || 'BQ thời điểm'}) sau khi lưu.`)
          : (r ? `Theo phiếu xuất đối ứng: độ khô <b>${f4(r.doKho)}</b> → BDMT <b>${f2(r.bdmt)}</b>.` : 'Độ khô lấy theo phiếu xuất đối ứng sau khi lưu.');
        return;
      }
      if (!q.bdmtTay) d.querySelector('#e_bd').value = q.bdmt == null ? '' : vnIn(q.bdmt);
      d.querySelector('#e_bd').readOnly = !q.bdmtTay;
      const implied = q.mt && q.bdmt ? q.bdmt / q.mt : null;
      c.innerHTML = `Kỳ ${kyTxt(q.ky)} · BDMT = ${q.bdmtTay ? 'nhập tay' : 'MT × độ khô'} = <b>${f2(q.bdmt)}</b>` + (implied && q.doKho && Math.abs(implied - q.doKho) > 0.0005 ? ` · <span class="neg">độ khô ngầm ${f4(implied)} khác độ khô ghi ${f4(q.doKho)}</span>` : '') + (implied && (implied < cfg().doKhoMin || implied > cfg().doKhoMax) ? ` · <span class="neg">tỷ lệ BDMT/MT ${f4(implied)} bất thường</span>` : '');
    }
  };
  d.querySelectorAll('input,select').forEach(i => i.addEventListener('input', upd));
  const dsel = d.querySelector('#e_dkt'); if (dsel) dsel.addEventListener('change', () => (userSetDkt.v = true));
  d.querySelector('#e_kho').addEventListener('change', e => {
    const sel = d.querySelector('#e_dkt'), m = khoMethod(e.target.value); if (!sel || userSetDkt.v) return;
    if (p.loai === 'XK') sel.value = isAutoDk(m) ? m : 'TAY';
    else if ([...sel.options].some(o => o.value === 'THEO_XUAT')) sel.value = isAutoDk(m) ? 'THEO_XUAT' : 'TAY';
    upd();
  });
  const kmh = d.querySelector('#e_kmh'); const showKm = () => { if (kmh) { const v = d.querySelector('#e_kho').value; kmh.textContent = v ? `Kho ${v} tính độ khô theo ${DK_TEN[khoMethod(v)] || 'BQ thời điểm'}.` : ''; } };
  d.querySelector('#e_kho').addEventListener('change', showKm); showKm();

  upd();
}
function canListHtml(p) {
  const m = new Map(S.canXe.map(t => [t.id, t]));
  const ts = (p.canIds || []).map(id => m.get(id)).filter(Boolean).sort((a, b) => (a.gio1 || '').localeCompare(b.gio1 || ''));
  return `<details open style="margin-top:12px"><summary>${ts.length} phiếu cân tạo nên phiếu này — số lượng tự cập nhật theo phiếu cân, không sửa tay</summary>
  <table class="g"><thead><tr><th>Số phiếu</th><th>Giờ cân</th><th>Biển số</th><th class="num">KL hàng (kg)</th></tr></thead><tbody>
  ${ts.map(t => `<tr><td>${esc(t.soPhieu)}</td><td>${esc(t.gio1)}–${esc(t.gio2)}</td><td>${esc(t.bienSo)}</td><td class="num">${E.fmt(t.kl, 0)}</td></tr>`).join('')}</tbody></table></details>`;
}
// Phiếu trung chuyển tạo từ cùng một nhóm phiếu cân: xuất kho đi ↔ nhập kho đến
function pairOf(p) {
  if (p.nguon !== 'CAN' || !p.canIds || !p.canIds.length) return null;
  const key = p.canIds.slice().sort().join(',');
  return S.phieu.find(q => q !== p && q.id !== p.id && !q.deleted && q.nguon === 'CAN' && q.loai !== p.loai && q.canIds && q.canIds.slice().sort().join(',') === key) || null;
}
function syncPairDoKho(p, oldDk) {
  const q = pairOf(p); if (!q || q.bdmtTay) return null;
  if (q.doKho == null || q.doKho === oldDk) {
    const before = JSON.parse(JSON.stringify(q)); q.doKho = p.doKho;
    if (q.loai !== 'SX' && q.mt != null) q.bdmt = q.doKho != null ? q.mt * q.doKho : null;
    bump(q); log('GAN_DO_KHO', q.id, `độ khô → ${p.doKho} (theo phiếu đi cặp)`, { before }); return q;
  }
  return null;
}
function fifoHtml(m) {
  const pm = new Map(S.phieu.map(p => [p.id, p]));
  return `<details open style="margin-top:12px"><summary>Lô nhập được xuất theo FIFO (${m.lots.length} lô${m.thieu > 0.005 ? `, vượt tồn ${f2(m.thieu)} MT` : ''})</summary>
  <table class="g"><thead><tr><th>Ngày nhập</th><th>Hình thức</th><th>Đợt</th><th class="num">MT lấy</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
  ${m.lots.map(l => { const s = pm.get(l.id) || {}; return `<tr><td>${l.ngay}</td><td>${esc(l.hinhThuc)}</td><td>${esc(s.dot || '')}</td><td class="num">${f2(l.mt)}</td><td class="num">${f4(l.dk)}</td><td class="num">${f2(l.mt * l.dk)}</td></tr>`; }).join('')}
  ${m.thieu > 0.005 ? `<tr><td colspan="3" class="muted">Phần vượt tồn (tạm theo lô gần nhất)</td><td class="num">${f2(m.thieu)}</td><td class="num">${f4(m.fallback)}</td><td class="num">${f2(m.thieu * (m.fallback || 0))}</td></tr>` : ''}</tbody></table></details>`;
}
// Xóa phiếu (xóa mềm: giữ lịch sử, khôi phục được); hỏi xóa luôn phiếu đi cặp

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
    ${cand.map((c, i) => `<tr><td><input type="radio" name="gt" value="${c.q.id}" ${i === 0 ? 'checked' : ''}></td><td>${dVN(c.q.ngay)}${c.dd ? ` <span class="muted">(${c.dd > 0 ? '±' : ''}${c.dd} ngày)</span>` : ''}</td><td><b>${esc(c.q.soCT || '')}</b></td><td>${esc(c.q.kho)}</td><td>${esc(c.q.dot)}</td><td class="num">${f2(c.q.mt)}</td><td class="num ${c.dm > 0.01 ? 'neg' : ''}">${f2(c.dm)}</td><td class="num">${f4(c.q.doKho)}</td><td class="muted">${esc((c.q.ghiChu || '').slice(0, 60))}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">Gợi ý theo ngày gần nhất rồi MT gần nhất. Hai phiếu khác MT vẫn ghép được (VD hao hụt trên đường) – phiếu chênh lệch tính theo BDMT của từng phiếu.</p>`,
    [{ label: 'Huỷ' }, { label: 'Ghép cặp', cls: 'pri', fn: d => {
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
// ---------- Thống kê độ khô nhập – xuất bán theo tháng / quý / năm ----------
const TKD = { ky: 'thang', nhom: 'SX', kho: '', from: '', to: '' };
const TKD_NHOM = { SX: 'Nhập sản xuất (độ khô gốc)', TC: 'Nhập trung chuyển / trao đổi', MUON: 'Nhập mượn', ALL: 'Tất cả phiếu nhập' };
function tkDoKho() {
  const thm = E.thMap(S.tieuHao), R = RP().filter(p => E.isActive(p) && !p.tuDong && (!TKD.kho || p.kho === TKD.kho) && (!TKD.from || p.ngay >= TKD.from) && (!TKD.to || p.ngay <= TKD.to));
  const nh = h => (S.danhMuc.hinhThuc.find(x => x.ma === h) || {}).nhom;
  const heThong = p => ['CDXB', 'CDTC', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'CDTD', 'DAO'].includes(p.nguon) || ['CDXB', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'CDTC'].includes(p.hinhThuc);
  const laNhap = p => { if (p.loai === 'XK' || heThong(p)) return false; const g = p.loai === 'SX' ? 'SX' : ['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'].includes(nh(p.hinhThuc)) ? 'TC' : nh(p.hinhThuc) === 'MUON' ? 'MUON' : 'KHAC'; return TKD.nhom === 'ALL' || g === TKD.nhom; };
  const laXB = p => p.loai === 'XK' && nh(p.hinhThuc) === 'XUAT_BAN' && !heThong(p);
  const kyOf = d => (TKD.ky === 'nam' ? d.slice(0, 4) : TKD.ky === 'quy' ? `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}` : d.slice(0, 7));
  const kyTen = k => (TKD.ky === 'thang' ? `${k.slice(5)}/${k.slice(0, 4)}` : TKD.ky === 'quy' ? `Quý ${k.slice(6)}/${k.slice(0, 4)}` : `Năm ${k}`);
  const g = new Map(), G = k => { if (!g.has(k)) g.set(k, { k, n: [0, 0, 0, Infinity, -Infinity], x: [0, 0, 0, Infinity, -Infinity] }); return g.get(k); };
  const acc = (a, mt, bd) => { if (!(mt > 0) || !(bd > 0)) return; const dk = bd / mt; a[0] += mt; a[1] += bd; a[2]++; a[3] = Math.min(a[3], dk); a[4] = Math.max(a[4], dk); };
  R.forEach(p => { const c = E.calc(p, thm); if (laNhap(p)) acc(G(kyOf(p.ngay)).n, c.nMT + c.sMT, c.nBD + c.sBD); else if (laXB(p)) acc(G(kyOf(p.ngay)).x, c.xMT, c.xBD); });
  const rows = [...g.values()].sort((a, b) => a.k.localeCompare(b.k)); let prevN = null;
  const NG = 0.005, sgnTxt = v => (v >= 0 ? '+' : '') + E.fmt(v, 4);
  rows.forEach(r => {
    r.dkN = r.n[0] > 0 ? r.n[1] / r.n[0] : null; r.dkX = r.x[0] > 0 ? r.x[1] / r.x[0] : null; r.chenh = r.dkN != null && r.dkX != null ? r.dkX - r.dkN : null;
    r.dkNTruoc = prevN; r.chenhTruoc = prevN != null && r.dkX != null ? r.dkX - prevN : null; r.xuHuong = prevN != null && r.dkN != null ? r.dkN - prevN : null; if (r.dkN != null) prevN = r.dkN; r.ten = kyTen(r.k);
    r.chenhBD = r.chenh != null ? r.chenh * r.x[0] : null;
    const dg = [];
    if (r.chenh == null) dg.push(r.dkX == null ? 'Không có xuất bán trong kỳ.' : 'Không có phiếu nhập nhóm này trong kỳ.');
    else if (Math.abs(r.chenh) < NG) dg.push(`Xuất bán tương đương nhập (${sgnTxt(r.chenh)}).`);
    else if (r.chenh > 0) dg.push(`Xuất bán khô hơn nhập ${sgnTxt(r.chenh)} (≈ ${f2(r.chenhBD)} BDMT): hàng khô thêm khi tồn bãi / giám định cao hơn – có lợi về BDMT.`);
    else dg.push(`Xuất bán ẩm hơn nhập ${sgnTxt(r.chenh)} (≈ ${f2(r.chenhBD)} BDMT): hàng hút ẩm khi tồn bãi (mưa) hoặc độ khô nhập đang ghi cao – cần kiểm tra mẫu nhập, che phủ bãi.`);
    if (r.chenhTruoc != null && r.chenh != null && Math.sign(r.chenhTruoc) !== Math.sign(r.chenh) && Math.abs(r.chenhTruoc) >= NG) dg.push(`So với nhập kỳ trước ${sgnTxt(r.chenhTruoc)} – hàng xuất có thể là hàng nhập kỳ trước.`);
    if (r.xuHuong != null && Math.abs(r.xuHuong) >= NG) dg.push(`Độ khô nhập ${r.xuHuong > 0 ? 'tăng' : 'giảm'} ${sgnTxt(r.xuHuong)} so kỳ trước${r.xuHuong > 0 ? ' (mùa khô)' : ' (mùa mưa / gỗ tươi)'}.`);
    if (r.n[2] && r.n[4] - r.n[3] > 0.08) dg.push(`Độ khô nhập dao động lớn (${E.fmt(r.n[3], 4)} – ${E.fmt(r.n[4], 4)}) – kiểm tra phiếu bất thường.`);
    r.danhGia = dg.join(' ');
  });
  const tot = k => rows.reduce((a, r) => [a[0] + r[k][0], a[1] + r[k][1], a[2] + r[k][2]], [0, 0, 0]);
  return { rows, tN: tot('n'), tX: tot('x') };
}
function tkChart(rows) {
  const pts = rows.filter(r => r.dkN != null || r.dkX != null); if (pts.length < 2) return '';
  const vals = pts.flatMap(r => [r.dkN, r.dkX]).filter(v => v != null), lo = Math.min(...vals) - 0.01, hi = Math.max(...vals) + 0.01;
  const W = 900, H = 220, L = 46, B = 30, T = 14, xs = i => L + i * (W - L - 12) / (pts.length - 1), ys = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const line = (k, col) => { const seg = pts.map((r, i) => (r[k] == null ? null : `${xs(i).toFixed(1)},${ys(r[k]).toFixed(1)}`)).filter(Boolean); return `<polyline fill="none" stroke="${col}" stroke-width="2.2" points="${seg.join(' ')}"/>` + pts.map((r, i) => (r[k] == null ? '' : `<circle cx="${xs(i).toFixed(1)}" cy="${ys(r[k]).toFixed(1)}" r="3" fill="${col}"><title>${r.ten}: ${f4(r[k])}</title></circle>`)).join(''); };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => lo + t * (hi - lo));
  const step = Math.ceil(pts.length / 12);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Biểu đồ độ khô nhập và xuất bán">${ticks.map(v => `<line x1="${L}" x2="${W - 12}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--ink2)">${E.fmt(v, 3)}</text>`).join('')}
    ${pts.map((r, i) => (i % step ? '' : `<text x="${xs(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink2)">${esc(r.ten.replace('Quý ', 'Q').replace('Năm ', ''))}</text>`)).join('')}
    ${line('dkN', 'var(--pri)')}${line('dkX', '#d97706')}</svg>
    <div class="muted" style="font-size:12.5px;display:flex;gap:16px;margin-top:4px"><span><b style="color:var(--pri)">━</b> Độ khô nhập (${esc(TKD_NHOM[TKD.nhom])})</span><span><b style="color:#d97706">━</b> Độ khô xuất bán (chứng thư)</span></div>`;
}
function tkModel(d) {
  const cty = company();
  return { cty, unit: '', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'THỐNG KÊ ĐỘ KHÔ NHẬP – XUẤT BÁN', landscape: true,
    sub: [`Theo ${TKD.ky === 'thang' ? 'tháng' : TKD.ky === 'quy' ? 'quý' : 'năm'} · ${TKD_NHOM[TKD.nhom]} · ${TKD.kho ? 'kho ' + TKD.kho : 'mọi kho'}${TKD.from || TKD.to ? ` · ${TKD.from ? dVN(TKD.from) : '…'} – ${TKD.to ? dVN(TKD.to) : '…'}` : ''}`],
    note: 'Độ khô bình quân gia quyền = Σ BDMT ÷ Σ MT. Chênh = độ khô xuất bán − độ khô nhập cùng kỳ; chênh BDMT = chênh × MT xuất bán; chênh với kỳ trước = độ khô xuất bán − độ khô nhập kỳ nhập gần trước đó. Đánh giá: |chênh| < 0,005 là tương đương; dương – hàng khô thêm khi tồn bãi; âm – hàng hút ẩm hoặc độ khô nhập ghi cao.',
    cols: [{ h: 'Kỳ', w: 11, a: 'c' }, { h: 'Độ khô nhập', w: 8, a: 'r', f: 'n4' }, { h: 'Độ khô XB', w: 8, a: 'r', f: 'n4' }, { h: 'Chênh cùng kỳ', w: 8, a: 'r', f: 'n4' }, { h: 'Chênh BDMT', w: 9, a: 'r', f: 'n2' }, { h: 'Chênh với nhập kỳ trước', w: 9, a: 'r', f: 'n4' }, { h: 'Đánh giá / diễn giải', w: 46, a: 'l' },
      { h: 'Nhập MT', w: 10, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Phiếu', w: 6, a: 'r' }, { h: 'Xuất bán MT', w: 10, a: 'r', f: 'n2' }, { h: 'Xuất bán BDMT', w: 10, a: 'r', f: 'n2' }, { h: 'Phiếu', w: 6, a: 'r' }],
    rows: d.rows.map(r => ({ cells: [r.ten, r.dkN, r.dkX, r.chenh, r.chenhBD, r.chenhTruoc, r.danhGia, r.n[0] || null, r.n[1] || null, r.n[2] || null, r.x[0] || null, r.x[1] || null, r.x[2] || null] }))
      .concat([{ kind: 'total', cells: ['Cộng', d.tN[0] ? d.tN[1] / d.tN[0] : null, d.tX[0] ? d.tX[1] / d.tX[0] : null, d.tN[0] && d.tX[0] ? d.tX[1] / d.tX[0] - d.tN[1] / d.tN[0] : null, d.tN[0] && d.tX[0] ? (d.tX[1] / d.tX[0] - d.tN[1] / d.tN[0]) * d.tX[0] : null, null, '', d.tN[0], d.tN[1], d.tN[2], d.tX[0], d.tX[1], d.tX[2]] }]) };
}
VIEWS['tk-do-kho'] = {
  html() {
    const d = tkDoKho(), dn = d.tN[0] ? d.tN[1] / d.tN[0] : null, dx = d.tX[0] ? d.tX[1] / d.tX[0] : null;
    const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const cl = v => (v == null ? '' : v > 0.0005 ? 'pos' : v < -0.0005 ? 'neg' : '');
    return `${sfTopBar('tk-do-kho')}<div class="panel"><div class="bar-f">${sel('tk_ky', [['thang', 'Theo tháng'], ['quy', 'Theo quý'], ['nam', 'Theo năm']], TKD.ky)}${sel('tk_nh', Object.entries(TKD_NHOM), TKD.nhom)}
      <select id="tk_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === TKD.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <label>Từ <input type="date" id="tk_f" value="${TKD.from}"></label><label>đến <input type="date" id="tk_t" value="${TKD.to}"></label>
      <span style="flex:1"></span><button class="btn sm" id="tk_in">In / PDF</button><button class="btn sm pri" id="tk_x">Xuất Excel</button></div>
      <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:12px 16px">
        <div><small>Độ khô nhập bình quân</small><strong>${f4(dn)}</strong><em>${f2(d.tN[0])} MT · ${d.tN[2]} phiếu</em></div>
        <div><small>Độ khô xuất bán bình quân</small><strong>${f4(dx)}</strong><em>${f2(d.tX[0])} MT · ${d.tX[2]} phiếu</em></div>
        <div><small>Chênh xuất bán − nhập</small><strong class="${cl(dn != null && dx != null ? dx - dn : null)}">${dn != null && dx != null ? (dx - dn >= 0 ? '+' : '') + E.fmt(dx - dn, 4) : '—'}</strong><em>${dn != null && dx != null ? `≈ ${f2((dx - dn) * d.tX[0])} BDMT trên lượng xuất bán` : ''}</em></div>
        <div><small>Số kỳ</small><strong>${d.rows.length}</strong><em>${TKD.ky === 'thang' ? 'tháng' : TKD.ky === 'quy' ? 'quý' : 'năm'}</em></div></div>
      <div class="pad">${tkChart(d.rows)}</div>
      <div class="tw"><table class="g compact"><thead><tr><th>Kỳ</th><th class="num">Độ khô nhập</th><th class="num">Độ khô XB</th><th class="num">Chênh cùng kỳ</th><th class="num">Chênh BDMT</th><th class="num">Chênh với nhập kỳ trước</th><th style="min-width:340px">Đánh giá / diễn giải</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Phiếu</th><th class="num">Thấp – cao</th><th class="num">Xuất bán MT</th><th class="num">Xuất bán BDMT</th><th class="num">Phiếu</th></tr></thead><tbody>
      ${d.rows.map(r => `<tr><td><b>${esc(r.ten)}</b></td><td class="num"><b>${f4(r.dkN)}</b></td><td class="num"><b>${f4(r.dkX)}</b></td><td class="num ${cl(r.chenh)}"><b>${r.chenh == null ? '' : (r.chenh >= 0 ? '+' : '') + E.fmt(r.chenh, 4)}</b></td><td class="num ${cl(r.chenh)}">${r.chenhBD == null ? '' : (r.chenhBD >= 0 ? '+' : '') + f2(r.chenhBD)}</td><td class="num ${cl(r.chenhTruoc)}">${r.chenhTruoc == null ? '' : (r.chenhTruoc >= 0 ? '+' : '') + E.fmt(r.chenhTruoc, 4)}</td><td class="wrap" style="white-space:normal;font-size:12.5px">${esc(r.danhGia)}</td><td class="num">${f2(r.n[0] || null)}</td><td class="num">${f2(r.n[1] || null)}</td><td class="num">${r.n[2] || ''}</td><td class="num muted">${r.n[2] ? f4(r.n[3]) + ' – ' + f4(r.n[4]) : ''}</td><td class="num">${f2(r.x[0] || null)}</td><td class="num">${f2(r.x[1] || null)}</td><td class="num">${r.x[2] || ''}</td></tr>`).join('') || '<tr><td colspan="14" class="empty">Không có số liệu.</td></tr>'}
      </tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">Độ khô bình quân gia quyền = Σ BDMT ÷ Σ MT (nhập sản xuất tính theo MT sau tiêu hao). <b>Chênh cùng kỳ</b> = độ khô xuất bán − độ khô nhập cùng kỳ; <b>chênh với nhập kỳ trước</b> so độ khô xuất bán với độ khô nhập của kỳ nhập gần trước – thấy hàng tồn bãi khô thêm (dương) hay ẩm lên (âm) theo thời điểm. Không tính phiếu cân đối, chênh lệch tự động, phiếu đảo.</div></div>`;
  },
  bind() {
    sfBind('tk-do-kho');
    const on = (id, k) => { const e = $(id); if (e) e.onchange = () => { TKD[k] = e.value; render(); }; };
    on('#tk_ky', 'ky'); on('#tk_nh', 'nhom'); on('#tk_kho', 'kho'); on('#tk_f', 'from'); on('#tk_t', 'to');
    $('#tk_x').onclick = () => reportExcel(tkModel(tkDoKho()));
    $('#tk_in').onclick = async () => { const html = reportHtml(tkModel(tkDoKho())); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: true, defaultName: 'Thong_ke_do_kho.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } };
  },
};
// ---------- So sánh nhiều năm ----------
// Mỗi tháng = dữ liệu đang dùng + tổng theo tháng của các lô đã lưu trữ (S.luuTru[].thang), nên không cần mở từng tệp lưu trữ
const SSN = { chi: 'nBD', nam: [], kho: '', tu: 1, den: 12, chung: false, gop: 'thang' };
const SSN_CHI = { nBD: ['Nhập (BDMT)', 'n2'], xBD: ['Xuất (BDMT)', 'n2'], nMT: ['Nhập (MT)', 'n2'], xMT: ['Xuất (MT)', 'n2'], vao: ['Nhập ngoài (BDMT)', 'n2'], ra: ['Xuất ngoài (BDMT)', 'n2'], so: ['Nhập − xuất (BDMT)', 'n2'], dkN: ['Độ khô nhập bình quân', 'n4'], dkX: ['Độ khô xuất bình quân', 'n4'], dkC: ['Chênh độ khô (xuất − nhập)', 'n4'],
  hhBai: ['Hao hụt bãi (BDMT)', 'n2'], tlBai: ['Tỷ lệ hao hụt bãi (% nhập ngoài)', 'n2'], hhVC: ['Hao hụt vận chuyển (BDMT)', 'n2'], tlVC: ['Tỷ lệ hao hụt vận chuyển (% nhập ngoài)', 'n2'], tlHH: ['Tổng hao hụt (% nhập ngoài)', 'n2'] };
const SSN_FT = { n2: x => f2(x), n4: x => f4(x) };
const SSN_MAU = ['var(--pri)', '#d97706', '#059669', '#9333ea', '#dc2626', '#0891b2', '#65a30d', '#be185d'];
function ssNam() {
  const R = RP(), PM = new Map(R.map(r => [r.id, r]));
  const nguon = [{ thang: ltTongThang(R.filter(r => !SSN.kho || r.kho === SSN.kho), PM), daLoc: true }].concat((S.luuTru || []).map(e => ({ thang: e.thang, lo: e.lo })));
  const g = E.ssnGom(nguon, SSN.kho), d = E.ssnTinh(g.by, SSN);
  d.thieu = g.thieu; d.by = g.by; return d;
}
function ssnChart(d) {
  const co = d.rows.some(r => r.v.some(x => x != null)); if (!co || !d.chon.length) return '';
  const vals = d.rows.flatMap(r => r.v).filter(x => x != null); let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!d.dk) lo = Math.min(0, lo); if (hi === lo) hi = lo + 1; const pad = (hi - lo) * 0.06; hi += pad; if (d.dk) lo -= pad;
  const W = 900, H = 240, Lm = 56, B = 30, T = 14, xs = i => Lm + (d.rows.length > 1 ? i * (W - Lm - 14) / (d.rows.length - 1) : (W - Lm - 14) / 2), ys = v => T + (hi - v) / (hi - lo) * (H - T - B), ft = d.dk ? f4 : f2;
  const line = (j, col) => {
    const segs = []; let cur = [];
    d.rows.forEach((r, i) => { if (r.v[j] == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([i, r.v[j]]); }); if (cur.length) segs.push(cur);
    return segs.map(s => (s.length > 1 ? `<polyline fill="none" stroke="${col}" stroke-width="2.2" points="${s.map(([i, v]) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(' ')}"/>` : '')).join('')
      + segs.flat().map(([i, v]) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(v).toFixed(1)}" r="3" fill="${col}"><title>${esc(d.chon[j])} – ${d.rows[i].nhan}: ${ft(v)}</title></circle>`).join('');
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => lo + t * (hi - lo));
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Biểu đồ so sánh các năm theo tháng">${ticks.map(v => `<line x1="${Lm}" x2="${W - 14}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${Lm - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--ink2)">${d.dk ? E.fmt(v, 3) : E.fmt(v, 0)}</text>`).join('')}
    ${d.rows.map((r, i) => `<text x="${xs(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink2)">${r.nhan}</text>`).join('')}
    ${d.chon.map((n, j) => line(j, SSN_MAU[j % SSN_MAU.length])).join('')}</svg>
    <div class="muted" style="font-size:12.5px;display:flex;gap:16px;flex-wrap:wrap;margin-top:4px">${d.chon.map((n, j) => `<span><b style="color:${SSN_MAU[j % SSN_MAU.length]}">━</b> ${esc(n)}</span>`).join('')}</div>`;
}
// Dòng chỉ tiêu × năm (+ chênh, % hai năm cuối) dùng chung cho màn hình và xuất báo cáo
const ssnSg = (v, f) => (v == null ? '' : (v >= 0 ? '+' : '') + f(v));
const ssnCl = v => (v == null ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : '');
function ssnMua(d) { // 4 mùa × 4 chỉ tiêu, cùng bộ lọc năm / tháng / kho
  return ['dkN', 'dkX', 'tlBai', 'tlVC'].map(chi => ({ chi, ten: SSN_CHI[chi][0], f: SSN_CHI[chi][1], d: E.ssnTinh(d.by, Object.assign({}, SSN, { chi, gop: 'mua' })) }));
}
// Hao hụt so với mức bình quân các năm – chỉ để tham khảo, tính tại chỗ từ số liệu đã có (không tạo phiếu, không ghi dữ liệu)
function ssnThamKhaoRows(by) {
  const tk = E.ssnThamKhao(by, SSN), out = [];
  [['bai', 'Hao hụt bãi'], ['vc', 'Hao hụt vận chuyển']].forEach(([k, ten]) => {
    out.push({ ten: `${ten} – thực tế (BDMT)`, f: 'n2', v: tk.rows.map(r => r[k].hao) });
    out.push({ ten: `${ten} – tỷ lệ (% nhập ngoài)`, f: 'n2', v: tk.rows.map(r => r[k].tl), bq: tk.du && tk.rows.length ? tk.rows[0][k].bq : null });
    if (tk.du) { out.push({ ten: `${ten} – ước theo tỷ lệ bình quân (BDMT)`, f: 'n2', v: tk.rows.map(r => r[k].uoc) });
      out.push({ ten: `${ten} – chênh so với ước tính (BDMT; + là hao nhiều hơn mức bình quân)`, f: 'n2', v: tk.rows.map(r => r[k].chenh), nhan: true }); }
  });
  const L = tk.chon.length; out.forEach(r => { const x = r.v[L - 1], y = r.v[L - 2]; r.d = L >= 2 && x != null && y != null ? x - y : null; r.p = null; });
  return out;
}
const SSN_TK_GHICHU = 'Chỉ để tham khảo: hệ thống tự tính tỷ lệ hao hụt bình quân gia quyền của các năm đã chọn rồi ước tính hao hụt của từng năm theo tỷ lệ đó. Không tạo phiếu và không thay đổi số liệu đang quản lý; định mức hao hụt vận chuyển, kiểm kê và phiếu HH vẫn theo cấu hình hiện hành.';
function ssnModel(d) {
  const cty = company(), L = d.chon.length, ky = L >= 2 ? `${d.chon[L - 1]} so với ${d.chon[L - 2]}` : '', nf = SSN_CHI[SSN.chi][1];
  const cols = [{ h: 'Chỉ tiêu / kỳ', w: 36, a: 'l' }].concat(d.chon.map(n => ({ h: n, w: 13, a: 'r' })));
  if (L >= 2) cols.push({ h: 'Bình quân các năm', w: 13, a: 'r' }, { h: 'Chênh ' + ky, w: 15, a: 'r' }, { h: '% ' + ky, w: 11, a: 'r' });
  const cell = (v, f) => (v == null ? null : { v, f });
  const line = (ten, v, f, dd, pp, kind, bq) => ({ kind, cells: [ten].concat(v.map(x => cell(x, f)), L >= 2 ? [cell(bq, f), cell(dd, f), cell(pp, 'n2')] : []) });
  const tt = E.ssnTomTat(d.by, SSN), rows = [{ label: 'A. Chỉ số chính theo năm' }].concat(tt.rows.map(r => line(r.ten, r.v, r.f, r.d, r.p, null, r.bq)));
  rows.push({ label: `B. ${SSN_CHI[SSN.chi][0]} – ${SSN.gop === 'mua' ? 'theo mùa' : 'theo tháng'}` });
  d.rows.forEach(r => rows.push(line(r.ten, r.v, nf, r.d, r.p, null, r.bq)));
  rows.push(line(d.dk ? 'Bình quân' : 'Cộng', d.tong, nf, d.td, d.tp, 'total', d.tongBq));
  rows.push({ label: 'C. So sánh theo mùa (xuân T1–3, hạ T4–6, thu T7–9, đông T10–12)' });
  ssnMua(d).forEach(m => { rows.push({ label: m.ten, kind: 'group' }); m.d.rows.forEach(r => rows.push(line(r.ten, r.v, m.f, r.d, r.p, null, r.bq))); });
  rows.push({ label: 'D. Hao hụt so với mức bình quân các năm (tham khảo)' });
  ssnThamKhaoRows(d.by).forEach(r => rows.push(line(r.ten, r.v, r.f, r.d, r.p, null, r.bq)));
  return { cty, unit: '', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'SO SÁNH SỐ LIỆU NHIỀU NĂM', landscape: true,
    sub: [`các năm ${d.chon.join(', ')} · ${d.tu === d.den ? 'tháng ' + d.tu : `tháng ${d.tu} – ${d.den}`}${SSN.chung ? ' (chỉ tháng có số ở mọi năm)' : ''} · ${SSN.kho ? 'kho ' + SSN.kho : 'mọi kho'}`],
    note: 'Gồm dữ liệu đang dùng và tổng theo tháng của các lô đã lưu trữ. Độ khô bình quân = Σ BDMT ÷ Σ MT. Tỷ lệ hao hụt = hao hụt BDMT ÷ nhập từ ngoài BDMT cùng kỳ. Hao hụt bãi = kết quả kiểm kê lô, tính vào tháng kiểm kê; hao hụt vận chuyển = phiếu HH. Chênh của tỷ lệ và độ khô là hiệu số điểm, không có %. Bình quân các năm = gia quyền (cộng tổng rồi chia). ' + SSN_TK_GHICHU,
    cols, rows };
}
VIEWS['so-sanh-nam'] = {
  html() {
    const d = ssNam(), ft = SSN_FT[SSN_CHI[SSN.chi][1]], L = d.chon.length, sg = ssnSg, cl = ssnCl;
    const ky = L >= 2 ? `${d.chon[L - 1]} so ${d.chon[L - 2]}` : '';
    const head = first => `<thead><tr><th>${first}</th>${d.chon.map(n => `<th class="num">${n}</th>`).join('')}${L >= 2 ? `<th class="num">Bình quân các năm</th><th class="num">Chênh ${ky}</th><th class="num">% ${ky}</th>` : ''}</tr></thead>`;
    const tail = (f, r) => (L >= 2 ? `<td class="num muted">${r.bq == null ? '' : f(r.bq)}</td><td class="num ${cl(r.d)}">${sg(r.d, f)}</td><td class="num ${cl(r.p)}">${sg(r.p, f2)}</td>` : '');
    const ngay = `${d.tu === d.den ? 'tháng ' + d.tu : `tháng ${d.tu} – ${d.den}`}${SSN.chung ? ', chỉ tháng có số ở mọi năm' : ''}`;
    const tt = E.ssnTomTat(d.by, SSN), mua = ssnMua(d), tkRows = ssnThamKhaoRows(d.by);
    const opt = (a, cur) => a.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('');
    return `<div class="panel"><div class="bar-f"><select id="ss_chi" aria-label="Chỉ tiêu">${Object.entries(SSN_CHI).map(([k, v]) => `<option value="${k}" ${k === SSN.chi ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
      <select id="ss_gop" aria-label="Chia kỳ">${opt([['thang', 'Theo tháng'], ['mua', 'Theo mùa (xuân hạ thu đông)']], SSN.gop)}</select>
      <select id="ss_kho" aria-label="Kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === SSN.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <label>Từ tháng <select id="ss_tu">${Array.from({ length: 12 }, (_, i) => `<option ${i + 1 === d.tu ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label>đến <select id="ss_den">${Array.from({ length: 12 }, (_, i) => `<option ${i + 1 === d.den ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label title="Bỏ các tháng mà một trong các năm đã chọn chưa có số (VD năm đang chạy) để so cùng kỳ"><input type="checkbox" id="ss_chung" ${SSN.chung ? 'checked' : ''}> Chỉ tháng có số ở mọi năm</label>
      ${d.nams.map(n => `<label><input type="checkbox" data-ssn="${n}" ${d.chon.includes(n) ? 'checked' : ''}> ${n}</label>`).join(' ')}
      <span style="flex:1"></span><button class="btn sm" id="ss_in">In / PDF</button><button class="btn sm pri" id="ss_x">Xuất Excel</button></div>
      ${d.thieu.length ? `<div class="msg warn" style="margin:12px 16px">Lô ${d.thieu.map(esc).join(', ')} đã lưu trữ từ bản cũ, chưa có số liệu tách theo kho (hoặc chưa có hao hụt theo kho) nên không tính vào kết quả lọc kho. ${NATIVE && window.native.archiveRead ? '<button class="btn sm pri" id="ss_tk">Tự bổ sung số theo kho</button>' : 'Muốn có đủ số: Khôi phục lô rồi Lưu trữ lại.'}</div>` : ''}</div>
    ${d.nams.length ? `<div class="panel"><header><h2>Chỉ số chính theo năm</h2><span class="hint">${ngay} · ${SSN.kho ? 'kho ' + esc(SSN.kho) : 'mọi kho'}</span></header><div class="tw"><table class="g compact">${head('Chỉ số')}<tbody>
      ${tt.rows.map(r => `<tr><td>${esc(r.ten)}</td>${r.v.map(v => `<td class="num">${v == null ? '' : SSN_FT[r.f](v)}</td>`).join('')}${tail(SSN_FT[r.f], r)}</tr>`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">Tỷ lệ hao hụt = hao hụt BDMT ÷ nhập từ ngoài BDMT cùng kỳ. Chênh của độ khô và tỷ lệ là hiệu số điểm (không tính %).</div></div>
    <div class="panel"><header><h2>${esc(SSN_CHI[SSN.chi][0])} – ${SSN.gop === 'mua' ? 'theo mùa' : 'theo tháng'}</h2></header><div class="pad">${ssnChart(d)}</div>
      <div class="tw"><table class="g compact">${head(SSN.gop === 'mua' ? 'Mùa' : 'Tháng')}<tbody>
      ${d.rows.map(r => `<tr><td><b>${esc(r.ten)}</b></td>${r.v.map(v => `<td class="num">${v == null ? '' : ft(v)}</td>`).join('')}${L >= 2 ? tail(ft, r) : ''}</tr>`).join('')}
      <tr class="tot"><td><b>${d.dk ? 'Bình quân' : 'Cộng'}${SSN.chung ? ' (tháng chung)' : d.tu === 1 && d.den === 12 ? '' : ` T${d.tu}–${d.den}`}</b></td>${d.tong.map(v => `<td class="num"><b>${v == null ? '' : ft(v)}</b></td>`).join('')}${L >= 2 ? `<td class="num muted">${d.tongBq == null ? '' : ft(d.tongBq)}</td><td class="num ${cl(d.td)}"><b>${sg(d.td, ft)}</b></td><td class="num ${cl(d.tp)}"><b>${sg(d.tp, f2)}</b></td>` : ''}</tr>
      </tbody></table></div></div>
    <div class="panel"><header><h2>So sánh theo mùa giữa các năm</h2><span class="hint">Xuân T1–3 · Hạ T4–6 · Thu T7–9 · Đông T10–12 · độ khô nhập / xuất và tỷ lệ hao hụt</span></header><div class="tw"><table class="g compact">${head('Mùa')}<tbody>
      ${mua.map(m => `<tr class="group"><td colspan="${d.chon.length + (L >= 2 ? 4 : 1)}"><b>${esc(m.ten)}</b></td></tr>${m.d.rows.map(r => `<tr><td>${esc(r.ten)}</td>${r.v.map(v => `<td class="num">${v == null ? '' : SSN_FT[m.f](v)}</td>`).join('')}${tail(SSN_FT[m.f], r)}</tr>`).join('')}`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px"><b>Đọc số:</b> độ khô nhập thường cao vào mùa khô, giảm vào mùa mưa; chênh độ khô xuất − nhập dương là hàng khô thêm khi tồn bãi, âm là hàng ẩm lên. Hao hụt bãi lấy từ kết quả kiểm kê lô và tính vào tháng kiểm kê (không rải theo tháng tồn), nên theo mùa chỉ mang tính tham khảo; số theo năm đáng tin hơn. Ở miền Trung mưa thường tập trung vào khoảng tháng 9–12 – nên đối chiếu nhóm Thu – Đông với số liệu của chính HAK.<br>
      <b>Tham khảo ngoài:</b> nghiên cứu bảo quản dăm gỗ ngoài trời cho thấy độ ẩm và nhiệt độ quyết định tốc độ phân hủy; mưa làm dăm ướt lại. Dăm bạch đàn ở Ý: hao hụt chất khô 8,5% khi để không che so với 2,7% khi che phủ; dăm bạch đàn ở Brazil: bãi không che kết thúc ở độ ẩm 48–54%, che phủ giữ dưới 35%. Chưa tìm được số liệu riêng cho dăm keo vùng nhiệt đới – chỉ dùng để tham khảo.</div></div>` : '<div class="panel"><div class="pad empty">Chưa có số liệu.</div></div>'}
    ${d.nams.length ? `<div class="panel"><header><h2>Hao hụt so với mức bình quân các năm</h2><span class="hint">tham khảo – không tạo phiếu, không đổi số liệu</span></header><div class="tw"><table class="g compact">${head('Chỉ tiêu')}<tbody>
      ${tkRows.map(r => `<tr><td${r.nhan ? ' class="wrap"' : ''}>${r.nhan ? '<b>' + esc(r.ten) + '</b>' : esc(r.ten)}</td>${r.v.map(v => `<td class="num ${r.nhan ? cl(v) : ''}">${v == null ? '' : r.nhan ? sg(v, f2) : f2(v)}</td>`).join('')}${tail(f2, r)}</tr>`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">${esc(SSN_TK_GHICHU)} Cần chọn từ 2 năm để có mức bình quân; cộng chênh các năm bằng 0 vì bình quân gia quyền.</div></div>` : ''}
    <div class="pad muted" style="font-size:12.5px">Mỗi tháng gồm phiếu đang dùng cộng tổng theo tháng của các lô đã lưu trữ. Chọn kho để xem riêng một kho. <b>Nhập/Xuất</b> gồm cả chuyển kho nội bộ; <b>Nhập ngoài/Xuất ngoài</b> chỉ tính hàng vào/ra khỏi công ty. Chênh và % so sánh hai năm chọn cuối cùng. Muốn xem chi tiết từng phiếu của một năm: Cài đặt & sao lưu → Lưu trữ → Xem.</div>`;
  },
  bind() {
    $('#ss_chi').onchange = e => { SSN.chi = e.target.value; render(); };
    $('#ss_gop').onchange = e => { SSN.gop = e.target.value; render(); };
    $('#ss_tu').onchange = e => { SSN.tu = +e.target.value; render(); };
    $('#ss_den').onchange = e => { SSN.den = +e.target.value; render(); };
    { const b = $('#ss_tk'); if (b) b.onclick = ltBoSungKho; }
    $('#ss_chung').onchange = e => { SSN.chung = e.target.checked; render(); };
    $('#ss_kho').onchange = e => { SSN.kho = e.target.value; render(); };
    document.querySelectorAll('[data-ssn]').forEach(c => c.onchange = () => { SSN.nam = [...document.querySelectorAll('[data-ssn]')].filter(x => x.checked).map(x => x.dataset.ssn); render(); });
    $('#ss_x') && ($('#ss_x').onclick = () => reportExcel(ssnModel(ssNam())));
    $('#ss_in') && ($('#ss_in').onclick = async () => { const html = reportHtml(ssnModel(ssNam())); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: true, defaultName: 'So_sanh_nhieu_nam.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } });
  },
};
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
    return `<tr class="click" data-id="${r.id}"><td>${dVN(r.ngay)}</td><td><b>${esc(p.soCT || '')}</b></td><td>${esc(r.kho)}</td><td>${esc(r.hinhThuc)}</td><td class="num">${f2(r.bdmt)}</td><td class="num">${f2(r.dinhMuc)}</td><td>${lap ? `<span class="muted">${esc(lap.id)}</span>` : (p.deleted ? '<span class="muted">Đã hủy tay</span>' : '<span class="muted">Chưa có</span>')}</td></tr>`; }).join('');
  return `<div class="panel"><header><h2>Hao hụt vận chuyển theo từng phiếu xuất · lô ${esc(lo)}</h2><span style="display:flex;gap:10px;align-items:center"><span class="muted" style="font-size:12.5px">Tỷ lệ ${E.fmt(rate, 2)}% BDMT mỗi lần bốc xếp · ${rows.length} phiếu</span><button class="btn" onclick="tinhLaiHHVC()" title="Đối chiếu lại toàn bộ phiếu hao hụt với các phiếu xuất hiện tại">Tính lại hao hụt vận chuyển</button></span></header>
    <div class="tw" style="max-height:340px"><table class="g compact"><thead><tr><th>Ngày</th><th>Số chứng từ</th><th>Kho</th><th>Hình thức</th><th class="num">BDMT phiếu</th><th class="num">Hao hụt (BDMT)</th><th>Phiếu hao hụt</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr><td colspan="4"><b>Cộng</b></td><td class="num"><b>${f2(vc.bdmtTong)}</b></td><td class="num"><b>${f2(vc.tong)}</b></td><td></td></tr></tfoot></table></div></div>`;
}
VIEWS['hao-hut'] = {
  html() {
    const los = (S.danhMuc.lo || []).map(l => l.ma); if (!HH.lo || !los.includes(HH.lo)) HH.lo = los[los.length - 1] || '';
    const khos = [...new Set(RP().filter(p => p.dot === HH.lo && E.isActive(p)).map(p => p.kho))].filter(k => !HH.kho || k === HH.kho);
    const res = khos.map(k => haoHutLo(HH.lo, k)).filter(Boolean), lo = loOf(HH.lo) || {};
    return `<div class="panel"><div class="bar-f"><label>Lô <select id="hh_lo">${los.map(l => `<option ${l === HH.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><select id="hh_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === HH.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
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
      ${r.months.map(m => `<tr><td>${m.ym.slice(5)}/${m.ym.slice(0, 4)}</td><td class="num">${f2(m.dau)}</td><td class="num">${f2(m.nBD)}</td><td class="num">${f2(m.xBD)}</td><td class="num ${sgn(m.cuoi)}">${f2(m.cuoi)}</td><td class="num">${f2(m.tbq)}</td><td class="num">${m.ngay}</td><td class="num">${f2(m.dinhMuc)}</td><td class="num">${m.haoHut == null ? '—' : f2(m.haoHut)}</td><td class="num ${m.haoHut != null && m.haoHut > m.dinhMuc + 0.005 ? 'neg' : ''}">${m.haoHut == null ? '—' : f2(m.haoHut - m.dinhMuc)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Cộng</td><td></td><td class="num">${f2(r.tN)}</td><td class="num">${f2(r.tX)}</td><td class="num">${f2(r.tonSo)}</td><td></td><td></td><td class="num">${f2(r.tDM)}</td><td class="num">${r.kiemKe ? f2(r.hh) : '—'}</td><td class="num">${r.kiemKe ? f2(r.hh - r.tDM) : '—'}</td></tr></tfoot></table></div></div>`).join('') || '<div class="panel"><div class="pad muted">Lô này chưa có phiếu.</div></div>'}`;
  },
  bind() {
    $('#hh_lo').onchange = e => { HH.lo = e.target.value; render(); };
    $('#hh_kho').onchange = e => { HH.kho = e.target.value; render(); };
  },
};
// ---------- Tồn kho theo lô (đợt) & đối soát sổ – phiếu nhập còn tồn ----------
const TL = { den: '', kho: '', lo: '' };
VIEWS['ton-lo'] = {
  html() {
    if (TL.lo && !loChoices().includes(TL.lo)) TL.lo = '';
    const den = TL.den || todayISO(), ps = S.phieu.filter(p => p.ngay <= den && (!TL.lo || p.dot === TL.lo)), R = E.resolve(ps, S.tieuHao, cfg()), rows = E.doiSoatLo(R, S.tieuHao).filter(r => !TL.kho || r.kho === TL.kho);
    const pm = new Map(S.phieu.map(p => [p.id, p])), tuoi = d => Math.round((new Date(den) - new Date(d)) / 864e5);
    return `<div class="panel"><div class="bar-f"><label>Đến ngày <input type="date" id="tl_den" value="${den}"></label><label>Lô <select id="tl_lo"><option value="">Mọi lô</option>${loChoices().map(l => `<option ${l === TL.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><select id="tl_kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === TL.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <span class="muted" style="font-size:12.5px">Tồn theo sổ (cộng trừ phiếu) phải bằng tổng phần còn lại của các phiếu nhập (mỗi lần xuất lấy đều theo tỷ lệ, độ khô bình quân thời điểm): MT sổ = Σ MT còn − xuất vượt chờ bù; BDMT sổ = Σ BDMT còn + BDMT dư không còn MT − BDMT xuất vượt − BDMT tạm của phiếu chờ độ khô.</span></div></div>
    ${rows.map(r => { const ok = Math.abs(r.lechMT) <= 0.01 && Math.abs(r.lechBD) <= 0.01; const kd = r.loMT > 1e-9 ? r.loBD / r.loMT : null; return `<div class="panel"><header><h2>Kho ${esc(r.kho)} – ${esc(khoTen(r.kho))}${TL.lo ? ' · lô ' + esc(TL.lo) : ''}</h2><span class="lv ${ok ? 'THAP' : 'CAO'}">${ok ? 'Sổ khớp phiếu nhập ✓' : 'Lệch sổ – phiếu nhập'}</span><span class="hint">Cách tính độ khô xuất: ${DK_TEN[khoMethod(r.kho)] || ''}</span></header>
      <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 16px">
        <div><small>Tồn theo sổ</small><strong class="${sgn(r.soBD)}">${f2(r.soBD)}</strong><em>BDMT · ${f2(r.soMT)} MT</em></div>
        <div><small>Tồn theo phiếu nhập còn tồn</small><strong>${f2(r.loBD)}</strong><em>BDMT · ${f2(r.loMT)} MT · độ khô ${f4(kd)}</em></div>
        <div><small>BDMT dư không còn MT</small><strong class="${sgn(r.resid)}">${f2(r.resid)}</strong><em>chênh chứng thư / thực tế, điều chỉnh BDMT</em></div>
        <div><small>Xuất vượt tồn chờ bù</small><strong class="${r.debt > 0.005 ? 'neg' : ''}">${f2(r.debt)}</strong><em>MT · ${f2(r.debtBD)} BDMT</em></div>
        <div><small>Phiếu chờ độ khô</small><strong class="${r.nTam ? 'neg' : ''}">${r.nTam}</strong><em>BDMT tạm ${f2(r.tamBD)}</em></div></div>
      <div class="tw"><table class="g compact"><thead><tr><th>Ngày nhập</th><th>Số phiếu</th><th>Hình thức</th><th>Lô</th><th class="num">MT còn</th><th class="num">Độ khô</th><th class="num">BDMT còn</th><th class="num">Tuổi (ngày)</th><th></th></tr></thead><tbody>
      ${r.lots.map(l => { const p = pm.get(l.id) || {}; return `<tr class="click kid" data-id="${p.id ? p.id : ''}"><td class="kid-l">${dVN(l.ngay)}</td><td><b>${esc(p.soCT || '')}</b></td><td>${esc(l.hinhThuc)}</td><td>${esc(l.dot)}</td><td class="num">${f2(l.mt)}</td><td class="num">${f4(l.bd != null ? l.bd / l.mt : null)}</td><td class="num">${f2(l.bd)}</td><td class="num">${tuoi(l.ngay)}</td><td>${l.tam ? '<span class="lv TRUNG_BINH">chờ độ khô (tạm tính)</span>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">Kho không còn lô nào.</td></tr>'}
      </tbody><tfoot><tr><td colspan="4">${r.lots.length} phiếu nhập còn tồn</td><td class="num">${f2(r.loMT)}</td><td class="num">${f4(kd)}</td><td class="num">${f2(r.loBD)}</td><td colspan="2"></td></tr>${r.debt > 1e-9 || Math.abs(r.debtBD) > 1e-9 ? `<tr><td colspan="4">Trừ: xuất vượt tồn chờ hàng bù (chưa có phiếu nhập)</td><td class="num neg">${f2(-r.debt)}</td><td></td><td class="num neg">${f2(-r.debtBD)}</td><td colspan="2"></td></tr>` : ''}${Math.abs(r.resid) > 1e-9 ? `<tr><td colspan="4">Cộng: BDMT dư không còn MT (chênh chứng thư / điều chỉnh BDMT)</td><td class="num"></td><td></td><td class="num">${f2(r.resid)}</td><td colspan="2"></td></tr>` : ''}<tr><td colspan="4"><b>Tồn theo sổ kho</b></td><td class="num"><b>${f2(r.soMT)}</b></td><td></td><td class="num"><b>${f2(r.soBD)}</b></td><td colspan="2"></td></tr></tfoot></table></div></div>`; }).join('')}`;
  },
  bind() {
    $('#tl_den').onchange = e => { TL.den = e.target.value; render(); };
    $('#tl_kho').onchange = e => { TL.kho = e.target.value; render(); };
    $('#tl_lo').onchange = e => { TL.lo = e.target.value; render(); };
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { if (tr.dataset.id) editPhieu(tr.dataset.id); });
  },
};

// ---------- Báo cáo xuất bán ----------
const XB = { from: '', to: '', kho: '', lo: '', kh: '', tau: '', tt: '', nhom: '1' };
// Cơ cấu hàng tồn trong kho lúc xuất, gộp theo nguồn (đối tác / kho nguồn / hình thức): chỉ để truy nguồn, không dùng để tính độ khô
const xbNguonKey = l => l.doiTac || (l.nguonKho ? 'kho ' + l.nguonKho : l.hinhThuc || '?');
function xbNguon(o) {
  const g = new Map(); o.ton.forEach(l => g.set(xbNguonKey(l), (g.get(xbNguonKey(l)) || 0) + l.mt));
  const a = [...g.entries()].sort((x, y) => y[1] - x[1]), top = a.slice(0, 3).map(([k, m]) => `${k} ${f2(m)}`).join('; ');
  return (a.length ? top + (a.length > 3 ? `; +${a.length - 3} nguồn khác` : '') : '') + (o.thieu > 0.005 ? `${a.length ? '; ' : ''}vượt tồn ${f2(o.thieu)}` : '');
}
let xbCache = { k: null, rows: [] };
function xbRows() {
  const k = [S.phieu, dataVer, S.phieu.length, JSON.stringify(S.cfg || {})];
  if (xbCache.k && k.every((x, i) => x === xbCache.k[i])) return xbCache.rows;
  const R = E.resolve(S.phieu, S.tieuHao, Object.assign({}, cfg(), { snapHinhThuc: S.danhMuc.hinhThuc.filter(h => h.nhom === 'XUAT_BAN').map(h => h.ma) }));
  xbCache = { k, rows: E.xuatBan(R, nhomHT, cfg()) }; return xbCache.rows;
}
function xbLoc(all) {
  return all.filter(o => (!XB.from || o.ngay >= XB.from) && (!XB.to || o.ngay <= XB.to) && (!XB.kho || o.kho === XB.kho) && (!XB.lo || o.dot === XB.lo) && (!XB.kh || o.doiTac === XB.kh) && (!XB.tau || o.tau === XB.tau)
    && (!XB.tt || (XB.tt === 'CHUA_CT' && o.dkCT == null) || (XB.tt === 'CHUA_FILE' && !o.file) || (XB.tt === 'CANH' && o.canh.length) || (XB.tt === 'CHENH' && o.chenh != null && Math.abs(o.chenh) >= 0.005)));
}
function xbTong(a) {
  const t = { n: a.length, mt: 0, bdGhi: 0, bdCT: 0, mtCT: 0, bdKho: 0, chenh: 0, chuaCT: 0, chuaFile: 0, canh: 0 };
  a.forEach(o => { t.mt += o.mt; t.bdGhi += o.bdGhi || 0; t.bdKho += o.bdKho || 0; t.chenh += o.chenh || 0; if (o.dkCT != null) { t.bdCT += o.bdCT; t.mtCT += o.mt; } else t.chuaCT++; if (!o.file) t.chuaFile++; if (o.canh.length) t.canh++; });
  t.dk = t.mt > 0 ? t.bdGhi / t.mt : null; t.dkCT = t.mtCT > 0 ? t.bdCT / t.mtCT : null; return t;
}
async function xbMoChungThu(o) {
  if (!o.file) return toast('Phiếu này chưa đính kèm file chứng thư (mở phiếu → "Đính kèm PDF…").');
  if (!NATIVE) return toast('Mở file chứng thư chỉ dùng được trong bản cài đặt trên máy tính.');
  const err = await window.native.ctOpen(o.file); if (typeof err === 'string' && err) toast(err);
}
function xbChiTiet(o) {
  const L = o.ton, tl = L.reduce((a, l) => a + l.mt, 0), tb = L.reduce((a, l) => a + (l.bd || 0), 0);
  const c = o.ct || {}, dong = (k, v) => `<tr><td class="muted" style="width:210px">${k}</td><td>${v}</td></tr>`;
  const so = (v, d = 2) => (v == null ? '<span class="muted">—</span>' : E.fmt(v, d));
  const body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start">
    <div><h4 style="margin:0 0 6px">Đơn hàng</h4><table class="info">${dong('Phiếu xuất bán', `<b>${esc(o.soCT || '(chưa có số)')}</b> · ${dVN(o.ngay)}`)}${dong('Tàu / lô hàng', esc(o.tau || '—'))}${dong('Khách / đối tác', esc(o.doiTac || '—'))}${dong('Kho xuất · Lô', `${esc(o.kho)} – ${esc(khoTen(o.kho))} · ${esc(o.dot)}`)}${dong('Tham chiếu', esc(o.thamChieu || '—'))}${dong('Ghi chú', esc(o.ghiChu || '—'))}</table></div>
    <div><h4 style="margin:0 0 6px">Chứng thư</h4><table class="info">${dong('File đính kèm', o.file ? `<b>${esc(o.fileTen || o.file.split('/').pop())}</b>` : '<span class="neg">Chưa đính kèm</span>')}${dong('Số chứng thư / B/L', esc([c.soCT, c.blSo].filter(Boolean).join(' · ') || '—'))}${dong('Ngày chứng thư', esc(c.ngayCT || '—'))}${dong('MT ướt (chứng thư)', so(c.mtUot))}${dong('KL khô (chứng thư)', so(c.klKho))}${dong('Độ ẩm chứng thư', c.doAm != null ? f2(c.doAm) + ' %' : '<span class="muted">—</span>')}${dong('Độ khô áp dụng', o.dkCT != null ? `<b>${f4(o.dkCT)}</b>` : '<span class="neg">chưa có</span>')}</table>
    ${c.mtUot == null && o.file ? '<div class="muted" style="font-size:12px;margin-top:4px">Phiếu này chưa lưu số liệu đọc từ chứng thư (MT ướt, KL khô, độ ẩm). Mở phiếu → "Đọc số liệu từ file PDF…" → "Điền vào phiếu" để lưu cùng phiếu.</div>' : ''}</div></div>
    <h4 style="margin:14px 0 6px">So sánh số liệu</h4>
    <table class="g compact"><thead><tr><th></th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">Độ ẩm %</th><th class="num">BDMT</th></tr></thead><tbody>
      <tr><td>Theo chứng thư (giao dịch)</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkCT, 4)}</td><td class="num">${so(o.doAmCT)}</td><td class="num"><b>${so(o.bdCT)}</b></td></tr>
      <tr><td>Ghi sổ kho (phiếu xuất)</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkGhi, 4)}</td><td class="num">${so(o.dkGhi != null ? (1 - o.dkGhi) * 100 : null)}</td><td class="num"><b>${so(o.bdGhi)}</b></td></tr>
      <tr><td>Theo độ khô trung bình kho lúc xuất</td><td class="num">${f2(o.mt)}</td><td class="num">${so(o.dkTB, 4)}</td><td class="num">${so(o.dkTB != null ? (1 - o.dkTB) * 100 : null)}</td><td class="num"><b>${so(o.bdKho)}</b></td></tr></tbody>
      <tfoot><tr><td>Chênh lệch BDMT kho (ghi sổ − trung bình kho)</td><td></td><td></td><td></td><td class="num ${o.chenh != null && o.chenh < -0.005 ? 'neg' : ''}"><b>${o.chenh == null ? '—' : (o.chenh > 0 ? '+' : '') + f2(o.chenh)}</b></td></tr></tfoot></table>
    <div class="muted" style="font-size:12px;margin:4px 0 0">Độ khô kho = độ khô trung bình của toàn bộ hàng tồn trong kho ngay trước lúc xuất (không tính theo lô). Dương = giao cho khách nhiều BDMT hơn mức kho ghi theo độ khô trung bình. Chênh lệch được tất toán một lần khi chốt kho / đóng lô (không có phiếu chênh lệch riêng cho từng phiếu xuất bán).${c.mtUot != null ? ` Chênh MT phiếu cân − MT ướt chứng thư: <b>${(o.mt - c.mtUot > 0 ? '+' : '') + f2(o.mt - c.mtUot)}</b>.` : ''}</div>
    <h4 style="margin:14px 0 6px">Hàng đi từ đâu – cơ cấu hàng tồn trong kho lúc xuất (theo phiếu nhập còn tồn)</h4>
    ${L.length || o.thieu > 0 ? `<table class="g compact"><thead><tr><th>Phiếu nhập</th><th>Ngày nhập</th><th>Hình thức</th><th>Kho nhập</th><th>Từ kho</th><th>Đối tác</th><th class="num">MT còn trong kho</th><th class="num">Độ khô phiếu nhập</th><th class="num">BDMT</th></tr></thead><tbody>
      ${L.map(l => `<tr><td><b>${esc(l.soCT || l.id)}</b>${l.tam ? ' <span class="lv TRUNG_BINH">tạm</span>' : ''}</td><td>${l.ngay ? dVN(l.ngay) : ''}</td><td>${esc(l.hinhThuc || '')}</td><td>${esc(l.kho || o.kho)}</td><td>${esc(l.nguonKho || '')}</td><td>${esc(l.doiTac || '')}</td><td class="num">${f2(l.mt)}</td><td class="num">${so(l.dk, 4)}</td><td class="num">${so(l.bd)}</td></tr>`).join('')}
      ${o.thieu > 0.005 ? `<tr><td colspan="6"><span class="neg">Xuất vượt tồn kho (chưa có hàng nhập bù)</span></td><td class="num neg">${f2(o.thieu)}</td><td colspan="2"></td></tr>` : ''}</tbody>
      <tfoot><tr><td colspan="6">${L.length} phiếu nhập còn tồn</td><td class="num">${f2(tl)}</td><td class="num">${tl > 0 ? f4(tb / tl) : ''}</td><td class="num">${f2(tb)}</td></tr></tfoot></table>` : '<div class="msg warn">Kho không còn hàng tồn lúc xuất.</div>'}
    ${o.cl.length ? `<h4 style="margin:14px 0 6px">Phiếu chênh lệch liên quan</h4>${o.cl.map(q => `<div>${esc(q.soCT || q.id)} <span class="${q.loai === 'TT' ? 'pos' : 'neg'}">${q.loai === 'TT' ? '+' : '−'}${f2(q.bd)}</span> BDMT</div>`).join('')}` : ''}
    ${o.canh.length ? `<h4 style="margin:14px 0 6px">Cảnh báo</h4>${o.canh.map(w => `<div class="msg warn" style="margin:4px 0">${esc(w.t)}</div>`).join('')}` : '<div class="msg ok" style="margin-top:12px">Không có cảnh báo.</div>'}`;
  const btns = [];
  if (o.file) btns.push({ label: '📎 Mở file chứng thư', cls: 'pri', fn: () => { xbMoChungThu(o); return false; } });
  btns.push({ label: 'Mở phiếu', fn: () => { setTimeout(() => editPhieu(o.id), 0); } }, { label: 'Đóng' });
  const d = modal(`Đơn hàng xuất bán ${o.soCT || ''} — ${dVN(o.ngay)}${o.tau ? ' · ' + o.tau : ''}`, body, btns); d.style.width = 'min(1040px,96vw)';
}
VIEWS['xuat-ban'] = {
  html() {
    const all = xbRows(), a = xbLoc(all), t = xbTong(a), tauL = [...new Set(all.map(o => o.tau).filter(Boolean))].sort(), khL = [...new Set(all.map(o => o.doiTac).filter(Boolean))].sort();
    const opt = (id, arr, cur, tat) => `<select id="${id}"><option value="">${tat}</option>${arr.map(k => `<option ${k === cur ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
    const hang = (o, kid) => `<tr class="click${kid ? ' kid' : ''}" data-id="${esc(o.id)}"><td${kid ? ' class="kid-l"' : ''}>${dVN(o.ngay)}</td><td><b>${esc(o.soCT || '')}</b></td><td>${esc(o.tau || '')}</td><td>${esc(o.doiTac || '')}</td><td>${esc(o.kho)} · ${esc(o.dot)}</td><td style="max-width:260px;font-size:12.5px">${esc(xbNguon(o))}</td>
      <td class="num">${f2(o.mt)}</td><td class="num">${f4(o.dkGhi)}</td><td class="num">${o.dkCT == null ? '' : '<b>' + f4(o.dkCT) + '</b>'}</td><td class="num">${o.doAmCT == null ? '' : f2(o.doAmCT)}</td><td class="num">${o.bdCT == null ? '' : f2(o.bdCT)}</td><td class="num">${o.bdKho == null ? '' : f2(o.bdKho)}</td>
      <td class="num ${o.chenh != null && o.chenh < -0.005 ? 'neg' : ''}">${o.chenh == null ? '' : (o.chenh > 0.005 ? '+' : '') + f2(o.chenh)}</td><td>${o.file ? 'Có file' : o.dkCT != null ? 'Chưa có file' : 'Chưa có'}</td><td>${o.canh.length ? `<span class="lv ${o.canh.some(w => ['LECH_MT', 'DK_NGOAI', 'XUAT_VUOT', 'KHONG_DK_KHO'].includes(w.m)) ? 'CAO' : 'TRUNG_BINH'}" title="${esc(o.canh.map(w => w.t).join(' | '))}">${o.canh.length}</span>` : ''}</td></tr>`;
    const sub = (ten, x) => `<tr class="sub"><td colspan="6">${esc(ten)} – ${x.n} phiếu</td><td class="num">${f2(x.mt)}</td><td class="num">${f4(x.dk)}</td><td class="num">${f4(x.dkCT)}</td><td class="num">${x.dkCT != null ? f2((1 - x.dkCT) * 100) : ''}</td><td class="num">${f2(x.bdCT)}</td><td class="num">${f2(x.bdKho)}</td><td class="num">${(x.chenh > 0.005 ? '+' : '') + f2(x.chenh)}</td><td colspan="2"></td></tr>`;
    let tb = '';
    if (XB.nhom === '1') { const g = new Map(); a.forEach(o => { const k = o.tau || '(chưa gắn tàu)'; if (!g.has(k)) g.set(k, []); g.get(k).push(o); }); [...g.entries()].sort((x, y) => x[0].localeCompare(y[0])).forEach(([k, arr]) => { tb += arr.map(o => hang(o, true)).join('') + sub('Tàu ' + k, xbTong(arr)); }); }
    else tb = a.map(o => hang(o)).join('');
    return `${sfTopBar('xuat-ban')}<div class="panel"><div class="bar-f"><label>Từ <input type="date" id="xb_from" value="${XB.from}"></label><label>đến <input type="date" id="xb_to" value="${XB.to}"></label>
      ${opt('xb_kho', lists().kho, XB.kho, 'Mọi kho')}${opt('xb_lo', loChoices(), XB.lo, 'Mọi lô')}${opt('xb_tau', tauL, XB.tau, 'Mọi tàu')}${opt('xb_kh', khL, XB.kh, 'Mọi khách')}
      <select id="xb_tt"><option value="">Mọi trạng thái</option><option value="CHUA_CT" ${XB.tt === 'CHUA_CT' ? 'selected' : ''}>Chưa có độ khô chứng thư</option><option value="CHUA_FILE" ${XB.tt === 'CHUA_FILE' ? 'selected' : ''}>Chưa đính kèm file chứng thư</option><option value="CANH" ${XB.tt === 'CANH' ? 'selected' : ''}>Có cảnh báo</option><option value="CHENH" ${XB.tt === 'CHENH' ? 'selected' : ''}>Có chênh lệch BDMT</option></select>
      <label><input type="checkbox" id="xb_nhom" ${XB.nhom === '1' ? 'checked' : ''}> Nhóm theo tàu</label></div></div>
    <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 0">
      <div><small>Số phiếu xuất bán</small><strong>${t.n}</strong><em>${t.chuaCT ? t.chuaCT + ' chưa có độ khô chứng thư' : 'đều có độ khô chứng thư'}</em></div>
      <div><small>MT xuất bán</small><strong>${f2(t.mt)}</strong><em>MT ướt theo phiếu cân</em></div>
      <div><small>BDMT ghi sổ</small><strong>${f2(t.bdGhi)}</strong><em>độ khô BQ ${f4(t.dk)}${t.dk != null ? ' · độ ẩm ' + f2((1 - t.dk) * 100) + ' %' : ''}</em></div>
      <div><small>Chênh BDMT kho (ghi sổ − lô)</small><strong class="${t.chenh < -0.005 ? 'neg' : ''}">${(t.chenh > 0.005 ? '+' : '') + f2(t.chenh)}</strong><em>tất toán khi chốt kho / đóng lô</em></div>
      <div><small>Thiếu file chứng thư</small><strong class="${t.chuaFile ? 'neg' : ''}">${t.chuaFile}</strong><em>${t.canh} phiếu có cảnh báo</em></div></div>
    <div class="panel"><div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Số phiếu</th><th>Tàu</th><th>Khách / đối tác</th><th>Kho xuất · lô</th><th>Hàng đi từ (nguồn, MT)</th><th class="num">MT</th><th class="num">Độ khô ghi sổ</th><th class="num">Độ khô chứng thư</th><th class="num">Độ ẩm %</th><th class="num">BDMT chứng thư</th><th class="num">BDMT theo độ khô TB kho</th><th class="num">Chênh BDMT</th><th>Chứng thư</th><th>Cảnh báo</th></tr></thead>
      <tbody>${tb || '<tr><td class="empty" colspan="15">Chưa có phiếu xuất bán theo bộ lọc này.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="6">Cộng (${t.n} phiếu)</td><td class="num">${f2(t.mt)}</td><td class="num">${f4(t.dk)}</td><td class="num">${f4(t.dkCT)}</td><td class="num">${t.dkCT != null ? f2((1 - t.dkCT) * 100) : ''}</td><td class="num">${f2(t.bdCT)}</td><td class="num">${f2(t.bdKho)}</td><td class="num">${(t.chenh > 0.005 ? '+' : '') + f2(t.chenh)}</td><td colspan="2"></td></tr></tfoot></table></div>
      <div class="muted" style="font-size:12.5px;padding:8px 14px">Bấm vào một dòng để xem đầy đủ: cơ cấu hàng tồn lúc xuất, so sánh chứng thư – ghi sổ – độ khô trung bình kho, và mở file chứng thư. Độ ẩm = (1 − độ khô) × 100, tính trên khối lượng ướt. Độ khô / BDMT chứng thư chỉ có khi phiếu đã nhập độ khô thực tế từ chứng thư; không tự suy ra.</div></div>`;
  },
  bind() {
    sfBind('xuat-ban');
    const set = (id, k, ev = 'onchange') => { const el = $('#' + id); if (el) el[ev] = e => { XB[k] = e.target.value; render(); }; };
    set('xb_from', 'from'); set('xb_to', 'to'); set('xb_kho', 'kho'); set('xb_lo', 'lo'); set('xb_tau', 'tau'); set('xb_kh', 'kh'); set('xb_tt', 'tt');
    $('#xb_nhom').onchange = e => { XB.nhom = e.target.checked ? '1' : ''; render(); };
    const m = new Map(xbRows().map(o => [o.id, o]));
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { const o = m.get(tr.dataset.id); if (o) xbChiTiet(o); });
  },
};
// ---------- Quy tắc nhập – xuất theo hình thức (chức năng → hình thức → độ khô) ----------
// Mỗi hình thức thuộc một nhóm; nhóm quyết định phiếu nhập / xuất được lập thế nào và ghi sổ độ khô ra sao.
const QT_NHOM = {
  SAN_XUAT: { nhap: { kieu: 'NHAP_SX', ghiSo: 'Mẫu ĐN → mẫu ĐH (độ khô thực tế lấy mẫu)', ghiChu: 'MT = KL gỗ × (1 − tỷ lệ tiêu hao tháng – lô)' } },
  MUON: { nhap: { kieu: 'NHAP_MUON', ghiSo: 'Độ khô thực tế bên đối tác giao (nhập tay)', ghiChu: 'Sổ mượn tăng theo BDMT nhập' },
    xuat: { kieu: 'XUAT_TRA', ghiSo: 'Bình quân thời điểm của kho xuất', doiChieu: 'Độ khô trả thực tế – đối tác xác nhận (sổ mượn dùng số này)', canDoi: 'Phiếu chênh lệch tại kho xuất (tạo khi lưu)' } },
  DIEU_CHINH: { nhap: { kieu: 'NHAP_DC', ghiSo: 'Độ khô thực tế theo biên bản (nhập tay)', ghiChu: 'Bắt buộc lý do, tham chiếu' },
    xuat: { kieu: 'XUAT_DC', ghiSo: 'Theo cách tính của kho xuất, hoặc nhập tay theo biên bản', doiChieu: '–', canDoi: '–' } },
  CHUYEN_KHO: { xuat: { kieu: 'XUAT_TC', ghiSo: 'Bình quân thời điểm của kho xuất', doiChieu: 'Độ khô thực tế tại kho nhận (phiếu nhập đi cặp tự tạo)', canDoi: 'Phiếu nhập kho nhập + phiếu chênh lệch tại kho xuất (tạo khi lưu)' } },
  TTXB: { xuat: { kieu: 'XUAT_TC', ghiSo: 'Bình quân thời điểm của kho xuất', doiChieu: 'Độ khô thực tế tại kho xuất bán (phiếu nhập đi cặp tự tạo)', canDoi: 'Phiếu nhập kho nhập + phiếu chênh lệch tại kho xuất (tạo khi lưu)' } },
  TRAO_DOI: { xuat: { kieu: 'XUAT_TD', ghiSo: 'Bình quân thời điểm của kho xuất', doiChieu: 'Độ khô thực tế / chứng thư tại kho nhận (phiếu nhập đi cặp tự tạo)', canDoi: 'Phiếu nhập kho nhập + phiếu chênh lệch tại kho xuất (tạo khi lưu)' } },
  XUAT_BAN: { xuat: { kieu: 'XUAT_BAN', ghiSo: 'Độ khô chứng thư', doiChieu: '–', canDoi: 'Một lần khi chốt kho sau tàu (chuyển về HAKDN) / đóng lô' } },
};
const htDung = () => S.danhMuc.hinhThuc.filter(h => h.active !== false && QT_NHOM[h.nhom]);
function lapTheoHT(ma, chieu) {
  const h = S.danhMuc.hinhThuc.find(x => x.ma === ma), q = h && QT_NHOM[h.nhom] && QT_NHOM[h.nhom][chieu === 'N' ? 'nhap' : 'xuat']; if (!q) return;
  const dt = (S.danhMuc.doiTac || []).find(d => d.htMuon === ma);
  lapPhieu(q.kieu, Object.assign({}, LP_LAST[q.kieu] || {}, { ht: ma, dt: dt ? dt.ma : (LP_LAST[q.kieu] || {}).dt, khoaHT: true }));
}
// ---------- Phiếu theo nghiệp vụ: 7 khối, mỗi khối một loại phiếu đặc thù để nhập liệu và theo dõi ----------
// Đối soát nhanh theo cách kế toán kho: Nhập sản xuất + nhập khác + số dư mượn đang nợ + số dư trao đổi − xuất bán − xuất khác = tồn phải có; − tồn thực tế = hao hụt
const loaiDS = (p, PM) => { const cha = p.chenhCua ? PM.get(p.chenhCua) : p, n = nhomHT(cha ? cha.hinhThuc : p.hinhThuc);
  if (p.nguon === 'KQL' || p.nguon === 'KQK' || p.hinhThuc === 'KQL') return p.canBang ? [null] : [p.nguon === 'KQK' ? 'kqk' : 'kql'];
  if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') return ['hhc'];
  if (p.loai === 'SX' || n === 'SAN_XUAT') return ['sx'];
  if (n === 'MUON') return ['muon', (cha && cha.doiTac) || (cha && cha.hinhThuc)];
  if (n === 'TRAO_DOI') return ['td']; if (n === 'XUAT_BAN') return ['xb'];
  if (n === 'DIEU_CHINH') return [p.loai === 'XK' ? 'xk' : 'nk'];
  return ['noibo']; };
// Phân loại kết quả kiểm kê các lô đã đóng: phần hao hụt nằm trong định mức bãi (hao hụt kho) và phần vượt
let KT_NGAY = '', KT_LO = '';
function phanLoaiKiemKe(ngayDen, lo) {
  let kho = 0;
  (S.danhMuc.lo || []).filter(l => !lo || l.ma === lo).forEach(l => {
    const khos = [...new Set(RP().filter(p => p.dot === l.ma && E.isActive(p)).map(p => p.kho))];
    khos.forEach(k => { const r = haoHutLo(l.ma, k); if (r && r.kiemKe && (!ngayDen || (r.kqNgay && r.kqNgay <= ngayDen))) kho += Math.min(Math.max(r.hh, 0), r.tDM); });
  });
  return { kho };
}
function doiSoatNhanh(ngayDen, lo) {
  const R = RP().filter(p => E.isActive(p) && (!ngayDen || p.ngay <= ngayDen) && (!lo || p.dot === lo)), thm = E.thMap(S.tieuHao), PM = new Map(S.phieu.map(p => [p.id, p]));
  const bd = p => { const c = E.calc(p, thm); return c.nBD + c.sBD - c.xBD; };
  const dong = {}, muon = {}, add = (k, v) => { dong[k] = (dong[k] || 0) + v; };
  R.forEach(p => { const v = bd(p), [k, mk] = loaiDS(p, PM); if (!k) return; add(k, v); if (mk) muon[mk] = (muon[mk] || 0) + v; });
  ltThangDen(ngayDen, lo).forEach(c => { Object.entries(c.d || {}).forEach(([k, v]) => add(k, v)); Object.entries(c.muon || {}).forEach(([k, v]) => (muon[k] = (muon[k] || 0) + v)); });
  const haoKho = phanLoaiKiemKe(ngayDen, lo);
  const g = k => dong[k] || 0, phaiCo = g('sx') + g('nk') + g('muon') + g('td') + g('xb') + g('xk'), sau = phaiCo + g('kql') + g('kqk') + g('hhc'), so = R.reduce((a, p) => a + bd(p), 0) + ltThangDen(ngayDen, lo).reduce((a, c) => a + c.so, 0);
  const r = (t, v, cls, ghi) => `<tr><td>${t}</td><td class="num ${cls || ''}">${f2(v)}</td><td class="muted">${ghi || ''}</td></tr>`;
  return `<div class="panel"><header><h2>Đối soát nhanh (BDMT, ${lo ? 'lô ' + esc(lo) : 'toàn bộ dữ liệu'})</h2><span class="hint">Nhập + mượn đang nợ − xuất bán = tồn phải có; tồn thực tế − tồn phải có = hao hụt</span></header><div class="tw"><table class="g compact"><tbody>
    ${r('(1) Nhập sản xuất (NTP)', g('sx'))}${g('nk') ? r('(2) Nhập khác (DC)', g('nk')) : ''}
    ${r('(3) Số dư mượn đang nợ (nhận − trả, theo độ khô giao dịch)', g('muon'), '', Object.entries(muon).map(([k, v]) => `${esc(k)} ${f2(v)}`).join(' · '))}
    ${r('(4) Số dư trao đổi', g('td'), Math.abs(g('td')) < 0.05 ? '' : 'neg', Math.abs(g('td')) < 0.05 ? 'đã cân bằng' : 'còn số dư')}
    ${r('(5) Xuất bán (theo chứng thư)', g('xb'))}${g('xk') ? r('(6) Xuất khác (DC)', g('xk')) : ''}
    <tr class="total"><td><b>Tồn phải có (chưa tính hao hụt)</b></td><td class="num"><b>${f2(phaiCo)}</b></td><td class="muted">= (1) + (2) + (3) + (4) − (5) − (6)</td></tr>
    ${r('(7a) Hao hụt tồn bãi – trong định mức', -haoKho.kho, sgn(-haoKho.kho), 'định mức bãi theo tồn bình quân, cấu hình ở Cài đặt')}${r('(7b) Thiệt hại tồn bãi – vượt định mức', g('kql') + haoKho.kho, sgn(g('kql') + haoKho.kho), 'phần kiểm kê còn lại sau định mức bãi')}${g('hhc') ? r('(7c) Hao hụt chuyển kho (phiếu HH đã lập)', g('hhc'), sgn(g('hhc'))) : ''}${g('kqk') ? r('(8) Kết quả chốt kho tại kho chốt', g('kqk'), sgn(g('kqk'))) : ''}
    <tr class="total"><td><b>Tồn sau hao hụt</b></td><td class="num"><b>${f2(sau)}</b></td><td class="muted">phải bằng tồn theo sổ</td></tr>
    ${r('Tồn theo sổ (mọi kho)', so, Math.abs(so - sau) < 0.05 ? '' : 'neg', Math.abs(so - sau) < 0.05 ? '✓ khớp' : 'lệch ' + f2(so - sau) + ' – xem Phiếu gây lệch')}
    ${Math.abs(g('noibo')) >= 0.05 ? r('Phiếu nội bộ chưa cân (trung chuyển, cân đối…)', g('noibo'), 'neg') : ''}
    </tbody></table></div></div>`;
}
function tableLo(ngayDen, lo0) {
  const thm = E.thMap(S.tieuHao), R0 = RP().filter(p => E.isActive(p) && (!ngayDen || p.ngay <= ngayDen) && (!lo0 || p.dot === lo0));
  const loOrder = (S.danhMuc.lo || []).map(l => l.ma), keys = new Map();
  R0.forEach(p => { if (p.dot && p.kho) keys.set(p.dot + '|' + p.kho, { lo: p.dot, kho: p.kho }); });
  const list = [...keys.values()].sort((x, y) => (loOrder.indexOf(x.lo) - loOrder.indexOf(y.lo)) || x.lo.localeCompare(y.lo) || x.kho.localeCompare(y.kho));
  const t = { nhap: 0, xuat: 0, so: 0, hh: 0, tDM: 0, a: 0, b: 0, gv: 0 };
  const fx = v => (v == null ? '—' : f2(v));
  const trs = list.map(({ lo, kho }) => {
    const P = R0.filter(p => p.dot === lo && p.kho === kho);
    let nhap = 0, xuat = 0;
    P.forEach(p => {
      if (p.nguon === 'KQL') return;
      const c = E.calc(p, thm);
      nhap += c.nBD + c.sBD; xuat += c.xBD;
    });
    const so = nhap - xuat;
    const h = haoHutLo(lo, kho);
    const kkDung = !!(h && h.kiemKe && (!ngayDen || (h.kqNgay && h.kqNgay <= ngayDen)));
    const hh = kkDung ? h.hh : null, dm = kkDung ? h.tDM : null;
    const a = kkDung ? -Math.min(Math.max(h.hh, 0), h.tDM) : null;
    const b = kkDung ? -h.hh - a : null;
    const trangThai = kkDung ? 'đã kiểm kê' : (h && h.kiemKe ? 'kiểm kê sau ngày này' : 'chưa kiểm kê');
    if (kkDung) { t.a += a; t.b += b; t.hh += h.hh; t.tDM += h.tDM; }
    const gv = P.filter(p => p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC').reduce((x, p) => x + (E.effBdmt(p) || 0), 0); t.gv += gv;
    t.nhap += nhap; t.xuat += xuat; t.so += so;
    return `<tr class="${kkDung ? '' : 'muted'}"><td>${esc(lo)}</td><td>${esc(kho)}</td><td class="num">${f2(nhap)}</td><td class="num">${f2(xuat)}</td><td class="num">${f2(so)}</td><td class="num">${fx(hh)}</td><td class="num">${fx(dm)}</td><td class="num ${a ? 'neg' : ''}">${fx(a)}</td><td class="num ${b ? 'neg' : ''}">${fx(b)}</td><td class="num">${f2(gv)}</td><td class="muted">${trangThai}</td></tr>`;
  }).join('');
  const khop = Math.abs(-phanLoaiKiemKe(ngayDen, lo0).kho - t.a) < 0.05;
  return `<div class="panel"><header><h2>Theo lô và kho</h2><span class="hint">${ngayDen ? 'tính đến ' + dVN(ngayDen) : 'toàn bộ dữ liệu'} · (7a) cộng theo lô ${khop ? '✓ khớp đối soát nhanh' : '✗ KHÔNG khớp đối soát nhanh'}</span></header><div class="tw"><table class="g compact"><thead><tr><th>Lô</th><th>Kho</th><th class="num">Nhập</th><th class="num">Xuất</th><th class="num">Tồn sổ</th><th class="num">Hao hụt kiểm kê (+ hao / − thừa)</th><th class="num">Định mức bãi</th><th class="num">(7a) trong định mức</th><th class="num">(7b) Thiệt hại – vượt định mức bãi</th><th class="num">HH chuyển kho</th><th>Trạng thái</th></tr></thead><tbody>${trs || '<tr><td colspan="11" class="empty">Không có lô.</td></tr>'}<tr class="total"><td colspan="2"><b>Cộng</b></td><td class="num">${f2(t.nhap)}</td><td class="num">${f2(t.xuat)}</td><td class="num">${f2(t.so)}</td><td class="num">${f2(t.hh)}</td><td class="num">${f2(t.tDM)}</td><td class="num">${f2(t.a)}</td><td class="num">${f2(t.b)}</td><td class="num">${f2(t.gv)}</td><td></td></tr></tbody></table></div></div>`;
}
VIEWS['kiem-tra'] = {
  html() {
    if (KT_LO && !loChoices().includes(KT_LO)) KT_LO = '';
    const b = kiemTraBaoToan(KT_NGAY || undefined, KT_LO || undefined), ok = Math.abs(b.lech) < 0.05 && !b.loi.length && (KT_LO || !b.soLo.length), g = b.g;
    const thang = []; { const ms = [...new Set(RP().filter(p => E.isActive(p)).map(p => p.ngay.slice(0, 7)).concat(...(XEM_LT ? [] : S.luuTru || []).map(e => Object.keys(e.thang || {}))))].sort(); let truoc = 0; ms.forEach(m => { const [y, mm] = m.split('-').map(Number); const den = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); const x = kiemTraBaoToan(den, KT_LO || undefined, { boSoLo: true }); thang.push({ m, so: x.so, tinh: x.tinh, lech: x.lech, moi: x.lech - truoc, nloi: x.loi.length }); truoc = x.lech; }); }
    const dong = (t, v, c) => `<tr><td>${t}</td><td class="num ${c || ''}"><b>${f2(v)}</b></td></tr>`;
    return `<div class="panel"><header><h2>Tính đến ngày</h2><span class="hint">Chọn ngày để xem tồn, đối soát và lô tại thời điểm đó; để trống = toàn bộ dữ liệu</span></header><div class="pad" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="date" id="kt_ngay" value="${KT_NGAY}"><button id="kt_all" type="button">Toàn bộ dữ liệu</button>
      <label style="margin-left:12px">Lô <select id="kt_lo"><option value="">Mọi lô</option>${loChoices().map(l => `<option ${l === KT_LO ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div></div>
    ${(() => { const am = dcamGoiY().am; return am.length ? `<div class="msg warn" style="margin:0 0 12px">Kho âm BDMT: ${am.map(x => `<b>${esc(x.kho)}</b> ${f4(x.bd * 1000)} kg khô`).join(' · ')}. Nếu có chứng từ cho thấy cùng chênh quy đổi với kho dương: ${dcamNutLap(am[0].kho)}</div>` : ''; })()}
    <div class="panel"><header><h2>Kiểm tra tính đúng của tồn kho</h2><span class="lv ${ok ? 'THAP' : 'CAO'}">${ok ? '✓ Đúng – bảo toàn và khớp sổ – lô' : '✗ Có sai lệch – xem bên dưới'}</span></header>
      <div class="pad muted" style="font-size:12.5px">Cách kiểm tra <b>không dựa vào phiếu tự động</b>: mọi phiếu nội bộ (trung chuyển, trao đổi, phiếu chênh lệch, cân đối tàu, chuyển tồn sang lô sau, đánh giá lại) chỉ chuyển BDMT giữa các kho hoặc giữa ghi sổ và thực tế, nên tổng của chúng phải bằng 0. Do đó <b>tồn BDMT toàn hệ thống phải bằng: nhập từ ngoài − xuất ra ngoài theo thực tế (chứng thư / đối tác xác nhận) + kết quả kiểm kê</b>. Phiếu tự động nào thừa, thiếu hay sai số đều làm đẳng thức này lệch và được chỉ ra từng phiếu. Phần mềm còn đối chiếu tồn theo sổ với tồn theo từng lô hàng.</div>
      <div class="ledger" style="grid-template-columns:repeat(5,minmax(0,1fr));margin:12px 16px">
        <div><small>Nhập từ ngoài</small><strong>${f2(b.vao)}</strong><em>sản xuất, nhận mượn, nhập khác</em></div>
        <div><small>Xuất ra ngoài (thực tế)</small><strong>${f2(b.ra)}</strong><em>xuất bán theo chứng thư, trả mượn theo đối tác</em></div>
        <div><small>Kết quả kiểm kê</small><strong class="${sgn(b.kq)}">${f2(b.kq)}</strong><em>hao hụt / thừa thực tế</em></div>
        <div><small>Tồn phải có</small><strong>${f2(b.tinh)}</strong><em>tính độc lập</em></div>
        <div><small>Tồn theo sổ</small><strong class="${Math.abs(b.lech) < 0.05 ? '' : 'neg'}">${f2(b.so)}</strong><em>lệch ${f2(b.lech)} BDMT</em></div></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:0 16px 16px">
        <div><table class="g compact"><thead><tr><th>Các phần nội bộ – cộng lại phải bằng 0</th><th class="num">BDMT</th></tr></thead><tbody>
          ${dong('Cặp trung chuyển / trao đổi (xuất + nhập)', g.CAP || 0)}${dong('Phiếu chênh lệch', g.CL || 0)}${dong('Xuất ra ngoài: thực tế − ghi sổ (xuất bán, trả mượn)', b.ra - b.raGhi)}${dong('Cân đối xuất bán theo tàu, cân bằng MT', g.CDXB || 0)}${dong('Chuyển tồn sang lô sau', g.CHUYEN_LO || 0)}${dong('Đánh giá lại MT', g.DGL || 0)}${g.DCAM || RP().some(p => p.nguon === 'DCAM') ? dong('Điều chỉnh âm kho giữa hai kho', g.DCAM || 0) : ''}${g.CD_CU ? dong('Cân đối kiểu cũ (không nên còn)', g.CD_CU, 'neg') : ''}
          </tbody><tfoot><tr><td>Cộng (= lệch)</td><td class="num ${Math.abs(b.lech) < 0.05 ? '' : 'neg'}"><b>${f2(b.lech)}</b></td></tr></tfoot></table></div>
        <div><table class="g compact"><thead><tr><th>Đối soát sổ – lô theo kho${KT_LO ? ' (toàn bộ, không lọc lô)' : ''}</th><th class="num">Lệch MT</th><th class="num">Lệch BDMT</th></tr></thead><tbody>
          ${b.soLo.length ? b.soLo.map(x => `<tr><td>${esc(x.kho)}</td><td class="num neg">${f2(x.lechMT)}</td><td class="num neg">${f2(x.lechBD)}</td></tr>`).join('') : '<tr><td colspan="3">✓ Mọi kho: tồn theo sổ = tồn theo lô</td></tr>'}</tbody></table></div></div></div>
${doiSoatNhanh(KT_NGAY || undefined, KT_LO || undefined)}
${tableLo(KT_NGAY || undefined, KT_LO || undefined)}
    <div class="panel"><header><h2>Phiếu gây lệch</h2><span class="hint">${b.loi.length} vấn đề – bấm dòng để mở phiếu</span></header>
      <div class="tw"><table class="g compact"><thead><tr><th>Nhóm</th><th>Diễn giải</th><th class="num">Lệch BDMT</th></tr></thead><tbody>
      ${b.loi.map(l => `<tr class="${l.id ? 'click' : ''}" data-id="${l.id || ''}"><td>${esc(l.nhom)}</td><td class="wrap">${esc(l.msg)}</td><td class="num neg">${f2(l.lech)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Không có phiếu gây lệch.</td></tr>'}</tbody></table></div></div>
    <div class="panel"><header><h2>Theo từng tháng (lũy kế đến cuối tháng)</h2><span class="hint">tháng đầu tiên lệch khác 0 là nơi bắt đầu sai</span></header>
      <div class="tw"><table class="g compact"><thead><tr><th>Tháng</th><th class="num">Tồn theo sổ</th><th class="num">Tồn phải có</th><th class="num">Lệch lũy kế</th><th class="num">Phát sinh lệch trong tháng</th><th class="num">Số vấn đề</th></tr></thead><tbody>
      ${thang.map(t => `<tr><td>${t.m.slice(5)}/${t.m.slice(0, 4)}</td><td class="num">${f2(t.so)}</td><td class="num">${f2(t.tinh)}</td><td class="num ${Math.abs(t.lech) < 0.05 ? '' : 'neg'}">${f2(t.lech)}</td><td class="num ${Math.abs(t.moi) < 0.05 ? '' : 'neg'}">${f2(t.moi)}</td><td class="num">${t.nloi || ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  },
  bind() {
    bindDcam();
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => { if (tr.dataset.id) editPhieu(tr.dataset.id); });
    const d = $('#kt_ngay'); if (d) d.onchange = e => { KT_NGAY = e.target.value || ''; render(); };
    const lo = $('#kt_lo'); if (lo) lo.onchange = e => { KT_LO = e.target.value; render(); };
    const all = $('#kt_all'); if (all) all.onclick = () => { KT_NGAY = ''; render(); };
  },
};
const KHOI = {
  NSX: { ten: 'Nhập sản xuất', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21V10l6 4v-4l6 4V5h4v16z"/><path d="M8 17h2M13 17h2"/></svg>', nhom: ['SAN_XUAT'], ghiSo: 'Mẫu ĐN → mẫu ĐH', doiChieu: '', mau: '#0e7c86' },
  NMU: { ten: 'Nhập mượn', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7 7 17M7 9v8h8"/></svg>', nhom: ['MUON'], ghiSo: 'Độ khô thực tế bên đối tác giao', doiChieu: '', mau: '#0e7c86' },
  NKH: { ten: 'Nhập khác', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>', nhom: ['DIEU_CHINH'], ghiSo: 'Độ khô thực tế theo biên bản', doiChieu: '', mau: '#0e7c86' },
  XBA: { ten: 'Xuất bán', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15h18l-2.5 4.5h-13z"/><path d="M7 15V9h7v6M14 11h3l2 4M10 9V5h2"/></svg>', nhom: ['XUAT_BAN'], ghiSo: 'Độ khô chứng thư', doiChieu: 'Không có phiếu chênh lệch – chênh tính một lần khi chốt kho / đóng lô', mau: '#d97706' },
  XTC: { ten: 'Xuất trung chuyển / trao đổi', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>', nhom: ['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'], ghiSo: 'Theo cách tính kho xuất', doiChieu: 'Độ khô thực tế (giao dịch, chứng thư) → phiếu nhập kho nhập + phiếu chênh lệch tại kho xuất', mau: '#d97706' },
  XMU: { ten: 'Xuất mượn (trả mượn)', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>', nhom: ['MUON'], ghiSo: 'Theo cách tính kho xuất', doiChieu: 'Độ khô thực tế (đối tác xác nhận) → phiếu chênh lệch tại kho xuất', mau: '#d97706' },
  XKH: { ten: 'Xuất khác', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>', nhom: ['DIEU_CHINH'], ghiSo: 'Theo cách tính kho xuất, hoặc nhập tay', doiChieu: '', mau: '#d97706' },
  XHH: { ten: 'Xuất hao hụt vận chuyển', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/></svg>', nhom: [], ghiSo: 'Định mức BDMT theo lần bốc xếp; không có kho đến', doiChieu: '', mau: '#b45309' },
};
const KH = { blk: '', from: '', to: '', kho: '', dot: '', ht: '', q: '' };
const nhomHT = ma => (S.danhMuc.hinhThuc.find(x => x.ma === ma) || {}).nhom;
const khoiOf = p => { if (p.deleted || p.tuDong || p.canBang || ['CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CHUYEN_LO', 'DAO'].includes(p.nguon)) return null; if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') return 'XHH'; const n = nhomHT(p.hinhThuc); if (p.loai === 'SX') return 'NSX'; for (const [k, b] of Object.entries(KHOI)) { if (b.nhom.includes(n) && (b.chieu === 'X') === (p.loai === 'XK')) return k; } return null; };
function khoiLap(k) {
  const b = KHOI[k], hs = S.danhMuc.hinhThuc.filter(h => h.active !== false && b.nhom.includes(h.nhom));
  if (!b.nhom.length) return toast('Khối này được lập tự động từ định mức vận chuyển (Kiểm soát → Hao hụt theo lô).');
  if (hs.length === 1) return lapTheoHT(hs[0].ma, b.chieu);
  const btn = document.querySelector(`[data-klap="${k}"]`) || document.body, r = btn.getBoundingClientRect();
  ctxMenu(r.left, r.bottom + 4, hs.map(h => [`${h.ma} – ${h.ten}`, () => lapTheoHT(h.ma, b.chieu)]));
}
function soDuMuon() { // số dư BDMT lũy kế theo đối tác sau từng phiếu mượn (dương: HAK còn mượn)
  const m = new Map(), run = new Map();
  RP().filter(p => E.isActive(p) && nhomHT(htCha(p)) === 'MUON').sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.chenhCua ? 1 : 0) - (b.chenhCua ? 1 : 0) || (a.loai === 'XK') - (b.loai === 'XK'))
    .forEach(p => { const k = p.chenhCua ? (((S.phieu.find(q => q.id === p.chenhCua) || {}).doiTac) || htCha(p)) : p.doiTac || p.hinhThuc, v = (run.get(k) || 0) + vSo(p); run.set(k, v); m.set(p.id, v); });
  return m;
}
VIEWS['khoi'] = {
  html() { return KH.blk ? khoiTrang(KH.blk) : khoiHub(); },
  bind() {
    document.querySelectorAll('[data-kmo]').forEach(b => b.onclick = () => { KH.blk = b.dataset.kmo; KH.ht = ''; render(); });
    document.querySelectorAll('[data-klap]').forEach(b => b.onclick = e => { e.stopPropagation(); khoiLap(b.dataset.klap); });
    const bk = $('#kh_back'); if (bk) bk.onclick = () => { KH.blk = ''; render(); };
    if (KH.blk) CUR_REPORT = () => { const m = domBaoCao(); if (m) m.title = 'BẢNG KÊ PHIẾU ' + KHOI[KH.blk].ten.toUpperCase(); return m; };
    else CUR_REPORT = () => { const R = RP(), thm = E.thMap(S.tieuHao), rows = Object.entries(KHOI).map(([k, b]) => { const ps = R.filter(p => khoiOf(p) === k && E.isActive(p)); const mt = ps.reduce((a, p) => a + (p.loai === 'SX' ? E.calc(p, thm).sMT : p.mt || 0), 0), bd = ps.reduce((a, p) => a + (p.loai === 'SX' ? E.calc(p, thm).sBD : E.effBdmt(p) || 0), 0); return { cells: [b.ten, S.danhMuc.hinhThuc.filter(h => b.nhom.includes(h.nhom)).map(h => h.ma).join(', '), b.ghiSo, b.doiChieu || '', ps.length, mt, bd, mt > 0 ? bd / mt : null] }; });
      return mauBaoCao({ title: 'TỔNG HỢP PHIẾU THEO NGHIỆP VỤ', sub: ['Toàn bộ số liệu', `Lập ngày ${dVN(todayISO())}`], cols: [{ h: 'Khối phiếu', w: 26, a: 'l' }, { h: 'Hình thức', w: 22, a: 'l' }, { h: 'Độ khô ghi sổ', w: 26, a: 'l' }, { h: 'Độ khô đối chiếu', w: 32, a: 'l' }, { h: 'Số phiếu', w: 9, a: 'r', f: 'n0' }, { h: 'MT', w: 14, a: 'r', f: 'n2' }, { h: 'BDMT', w: 14, a: 'r', f: 'n2' }, { h: 'Độ khô BQ', w: 10, a: 'r', f: 'n4' }], rows }); };
    const tl = $('#kh_tinhlai'); if (tl) tl.onclick = () => tinhLaiChenhLech();
    const ct = $('#kh_ct'); if (ct) ct.onclick = () => taoPhieuTuChungThu();
    const on = (id, k) => { const e = $(id); if (e) e.onchange = () => { KH[k] = e.value; render(); }; };
    on('#kh_f', 'from'); on('#kh_t', 'to'); on('#kh_kho', 'kho'); on('#kh_dot', 'dot'); on('#kh_ht', 'ht');
    const q = $('#kh_q'); if (q) q.oninput = () => { KH.q = q.value; clearTimeout(this.t); this.t = setTimeout(() => { render(); const i = $('#kh_q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); };
    document.querySelectorAll('tr.click[data-id]').forEach(tr => tr.onclick = () => editPhieu(tr.dataset.id));
    document.querySelectorAll('[data-kcd]').forEach(b => b.onclick = () => { CD.tab = b.dataset.kcd; location.hash = 'can-doi'; });
  },
};
// Nút "Tính lại phiếu chênh lệch": tính lại toàn bộ phiếu chênh lệch theo phiếu xuất và phiếu cân đối tàu, báo kết quả
function tinhLaiChenhLech() {
  const chup = () => new Map(S.phieu.filter(p => !p.deleted && (p.chenhCua || p.nguon === 'CDXB')).map(p => [p.id, { loai: p.loai, bdmt: p.bdmt || 0, mt: p.mt || 0, ngay: p.ngay, cl: !!p.chenhCua }]));
  const tong = m => [...m.values()].filter(x => x.cl).reduce((a, x) => a + (x.loai === 'TT' ? 1 : -1) * x.bdmt, 0);
  const A = chup(); snapshotUndo(); resolvedCache = null; issuesCache = null;
  const n = syncDieuChinh(); const B = chup();
  let moi = 0, doi = 0, huy = 0, cdDoi = 0;
  B.forEach((v, k) => { const a = A.get(k); if (!a) { if (v.cl) moi++; } else if (a.loai !== v.loai || Math.abs(a.bdmt - v.bdmt) >= 0.005 || Math.abs(a.mt - v.mt) >= 0.005) { if (v.cl) doi++; else cdDoi++; } });
  A.forEach((v, k) => { if (!B.has(k) && v.cl) huy++; });
  const khoa = S.phieu.filter(p => !p.deleted && p.chenhCua && daKhoa(p.ngay)).length;
  if (n) { log('TINH_LAI_CL', null, `Tính lại phiếu chênh lệch: ${moi} tạo mới, ${doi} cập nhật, ${huy} hủy; ${cdDoi} phiếu cân đối tàu cập nhật`); save(); }
  render();
  modal('Tính lại phiếu chênh lệch', `<table class="g"><tbody>
    <tr><td>Phiếu chênh lệch hiện có</td><td class="num"><b>${[...B.values()].filter(x => x.cl).length}</b></td></tr>
    <tr><td>Tạo mới</td><td class="num">${moi}</td></tr><tr><td>Cập nhật số liệu</td><td class="num">${doi}</td></tr><tr><td>Hủy (hết chênh / phiếu xuất đã xóa)</td><td class="num">${huy}</td></tr>
    <tr><td>Phiếu cân đối xuất bán theo tàu cập nhật</td><td class="num">${cdDoi}</td></tr>
    <tr><td>Tổng BDMT điều chỉnh (nhập lại − xuất thêm)</td><td class="num">${f2(tong(A))} → <b>${f2(tong(B))}</b></td></tr></tbody></table>
    <p class="muted">${n ? 'Đã tính lại và lưu.' : 'Mọi phiếu chênh lệch và cân đối đã đúng với số liệu hiện tại – không có gì thay đổi.'}${khoa ? ` ${khoa} phiếu chênh lệch thuộc kỳ đã khóa sổ được giữ nguyên.` : ''} Phần mềm cũng tự tính lại mỗi khi lưu phiếu; nút này dùng để kiểm tra / chạy lại toàn bộ.</p>`, [{ label: 'Đóng', cls: 'pri' }]);
}
function khoiHub() {
  const R = RP(), ym = todayISO().slice(0, 7), thm = E.thMap(S.tieuHao), coCLset = new Set(S.phieu.filter(q => q.chenhCua && !q.deleted).map(q => q.chenhCua));
  const card = k => { const b = KHOI[k], ps = R.filter(p => khoiOf(p) === k && E.isActive(p)), th = ps.filter(p => p.ngay.slice(0, 7) === ym);
    const mt = a => a.reduce((s0, p) => s0 + (p.loai === 'SX' ? E.calc(p, thm).sMT : p.mt || 0), 0), bd = a => a.reduce((s0, p) => s0 + (p.loai === 'SX' ? E.calc(p, thm).sBD : E.effBdmt(p) || 0), 0);
    const hs = S.danhMuc.hinhThuc.filter(h => h.active !== false && b.nhom.includes(h.nhom)).map(h => h.ma);
    const thieuDK = ps.filter(p => (p.loai === 'SX' ? p.doKho == null : p.doKho == null && !isAutoDk(p.doKhoTheo))).length;
    // bản 3.x: không còn cân đối tay theo khối – chênh lệch đã có phiếu chênh lệch tự tạo khi lưu
    const chuaCD = 0, coCL = ps.filter(p => coCLset.has(p.id)).length;
    const thieuGD = k === 'XMU' ? ps.filter(p => p.dkThucTe == null && !p.dkTraTheoXuat && !p.canDoiTcId).length : k === 'XBA' ? 0 : 0;
    return `<div class="panel khoi" data-kmo="${k}" style="cursor:pointer;border-top:4px solid ${b.mau};margin:0">
      <div class="pad" style="display:flex;gap:12px;align-items:flex-start"><div style="font-size:26px;line-height:1;color:${b.mau};padding-top:2px">${b.icon}</div><div style="flex:1"><div style="font-weight:700;font-size:16px">${b.ten}</div><div class="muted" style="font-size:12px">Hình thức: ${hs.join(', ') || '—'}</div></div><button class="btn sm pri" data-klap="${k}">+ Lập phiếu</button></div>
      <div class="pad" style="padding-top:0;font-size:12.5px"><div>Độ khô ghi sổ: <b>${b.ghiSo}</b></div>${b.doiChieu ? `<div>Độ khô đối chiếu: <b>${b.doiChieu}</b></div>` : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:0 16px 14px">
        <div><div class="muted" style="font-size:11px">Phiếu (tháng này)</div><b>${ps.length}</b> <span class="muted">(${th.length})</span></div>
        <div><div class="muted" style="font-size:11px">MT</div><b>${f2(mt(ps))}</b></div><div><div class="muted" style="font-size:11px">BDMT</div><b>${f2(bd(ps))}</b></div></div>
      ${thieuDK || thieuGD || coCL ? `<div style="padding:0 16px 12px;font-size:12px">${thieuDK ? `<span class="lv TRUNG_BINH">${thieuDK} chưa có độ khô</span> ` : ''}${thieuGD ? `<span class="lv TRUNG_BINH">${thieuGD} chưa có độ khô giao dịch</span> ` : ''}${coCL ? `<span class="lv THAP">${coCL} phiếu đã có phiếu chênh lệch</span>` : ''}</div>` : ''}</div>`; };
  return `<div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:-28px">${NATIVE ? '<button class="btn sm pri" id="kh_ct" title="Tạo phiếu xuất bán từ file chứng thư PDF">📎 Phiếu xuất bán từ chứng thư (PDF)…</button>' : ''}<button class="btn sm" id="kh_tinhlai" title="Tính lại toàn bộ phiếu chênh lệch theo phiếu xuất và phiếu cân đối tàu">↻ Tính lại phiếu chênh lệch</button></div><h3 style="margin:4px 0 10px">Nhập</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px">${['NSX', 'NMU', 'NKH'].map(card).join('')}</div>
    <h3 style="margin:22px 0 10px">Xuất</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px">${['XBA', 'XTC', 'XMU', 'XKH', 'XHH'].map(card).join('')}</div>
    <div class="muted" style="font-size:12.5px;margin-top:14px">Bấm vào khối để xem danh sách phiếu của khối và nhập liệu; <b>+ Lập phiếu</b> mở đúng phiếu của hình thức. Phiếu tự động (chênh lệch, chốt kho, kết quả lô, tồn đầu lô) xem ở <b>Kiểm kê &amp; đóng lô</b>; danh sách mọi phiếu ở <b>Tất cả phiếu</b>.</div>`;
}
function khoiTrang(k) {
  const b = KHOI[k], R = RP(), thm = E.thMap(S.tieuHao), RM = new Map(R.map(p => [p.id, p])), ix = E.pairIndex(R), q = KH.q.trim().toLowerCase();
  const hs = S.danhMuc.hinhThuc.filter(h => h.active !== false && b.nhom.includes(h.nhom)).map(h => h.ma);
  const ps = R.filter(p => khoiOf(p) === k && (!KH.from || p.ngay >= KH.from) && (!KH.to || p.ngay <= KH.to) && (!KH.kho || p.kho === KH.kho) && (!KH.dot || p.dot === KH.dot) && (!KH.ht || p.hinhThuc === KH.ht) && (!q || [p.soCT, p.ghiChu, p.doiTac, p.kho, p.hinhThuc].join(' ').toLowerCase().includes(q))).sort((a, c) => c.ngay.localeCompare(a.ngay) || String(c.soCT || '').localeCompare(String(a.soCT || '')));
  const sd = (k === 'NMU' || k === 'XMU') ? soDuMuon() : null;
  const nhapOf = new Map(); R.forEach(n => { if (n.loai === 'TT' && !n.deleted) { const sx = ix.source(n); if (sx && !nhapOf.has(sx.id)) nhapOf.set(sx.id, n); } });
  const nhapCap = x => nhapOf.get(x.id) || null;
  const C = []; const col = (t, f, num, sum) => C.push({ t, f, num, sum });
  col('Ngày', p => dVN(p.ngay)); col('Số phiếu', p => `<b>${esc(p.soCT || '')}</b>`);
  if (hs.length > 1 && k !== 'NMU' && k !== 'XMU') col('Hình thức', p => esc(p.hinhThuc));
  if (k === 'NMU' || k === 'XMU' || k === 'XBA') col(k === 'XBA' ? 'Khách / đối tác' : 'Đối tác', p => esc(p.doiTac || ''));
  if (k === 'XTC') { col('Kho xuất → kho nhận', p => { const n = nhapCap(p); return `${esc(p.kho)} → ${n ? esc(n.kho) : '<span class="neg">chưa ghép</span>'}`; }); } else col('Kho', p => esc(p.kho));
  col('Lô', p => esc(p.dot));
  if (k === 'NSX') { col('KL gỗ', p => f2(p.klGo), 1, p => p.klGo || 0); col('Tiêu hao', p => E.fmt((thm.get(`${p.ky}|${p.dot}`) || 0) * 100, 2) + '%', 1); col('MT', p => f2(E.calc(p, thm).sMT), 1, p => E.calc(p, thm).sMT); col('Mẫu ĐN', p => f4(p.mauDN), 1); col('Mẫu ĐH', p => f4(p.mauDH), 1); col('Độ khô ghi sổ', p => `<b>${f4(p.doKho)}</b>`, 1); col('BDMT', p => f2(E.calc(p, thm).sBD), 1, p => E.calc(p, thm).sBD); }
  else {
    col('MT', p => f2(p.mt), 1, p => p.mt || 0);
    col(k[0] === 'N' ? 'Độ khô ghi sổ' : 'Độ khô xuất (ghi sổ)', p => `<b>${f4(p.doKho)}</b>${p.loai === 'XK' && isAutoDk(p.doKhoTheo) ? ` <span class="muted" style="font-size:11px">${DK_TEN[p.doKhoTheo]}</span>` : ''}`, 1);
    col('BDMT', p => f2(E.effBdmt(p)), 1, p => E.effBdmt(p) || 0);
  }
  if (k === 'XTC') { col('Phiếu nhập', p => esc((nhapCap(p) || {}).soCT || '')); col('Độ khô nhập (thực tế)', p => { const n = nhapCap(p); return n ? (n.doKhoTheo === 'THEO_XUAT' ? '<span class="muted">theo xuất</span>' : n.doKho == null ? '<span class="neg">chưa có</span>' : `<b>${f4(n.doKho)}</b>`) : ''; }, 1); col('BDMT nhập', p => { const n = nhapCap(p); return n ? f2(E.effBdmt(n)) : ''; }, 1); col('Chênh BDMT', p => { const n = nhapCap(p); if (!n || n.doKho == null || n.doKhoTheo === 'THEO_XUAT') return ''; const c0 = (E.effBdmt(p) || 0) - (E.effBdmt(n) || 0); return `<span class="${sgn(c0)}">${f2(c0)}</span>`; }, 1); }
  if (k === 'XBA') col('Độ khô thực tế (chứng thư)', p => (p.dkThucTe == null ? '<span class="muted">—</span>' : `<b>${f4(p.dkThucTe)}</b>`), 1);
  if (k === 'XMU') { col('Độ khô trả thực tế', p => (p.dkTraTheoXuat ? '<span class="muted">theo xuất</span>' : p.dkThucTe == null ? '<span class="neg">chưa có</span>' : `<b>${f4(p.dkThucTe)}</b>`), 1); col('BDMT thực tế', p => f2(bdThucTe(p)), 1, p => bdThucTe(p)); col('Chênh BDMT', p => (p.dkThucTe == null ? '' : `<span class="${sgn((E.effBdmt(p) || 0) - bdThucTe(p))}">${f2((E.effBdmt(p) || 0) - bdThucTe(p))}</span>`), 1); }
  if (sd) col('Số dư mượn sau phiếu', p => `<span class="${sgn(sd.get(p.id))}">${f2(sd.get(p.id))}</span>`, 1);
  if (k === 'NKH' || k === 'XKH') { col('Lý do', p => esc(p.lyDo || '')); col('Tham chiếu', p => esc(p.thamChieu || '')); }
  if (b.canDoi) col('Cân đối', p => { const n = k === 'XTC' ? nhapCap(p) : null, done = p.canDoiId || p.canDoiTcId || (n && (n.canDoiTcId || n.canDoiId)); if (k === 'XTC' && n && (n.doKhoTheo === 'THEO_XUAT' || n.doKho == null) && !done) return '<span class="muted">không cần</span>'; return done ? '<span class="lv THAP">đã cân đối</span>' : '<span class="muted">chưa</span>'; });
  if (b.chieu === 'X' && k !== 'XKH') { const CLm = new Map(S.phieu.filter(x => x.chenhCua && !x.deleted).map(x => [x.chenhCua, x])); col('Phiếu chênh lệch', p => { const c0 = CLm.get(p.id); return c0 ? `${esc(c0.soCT || '')} <span class="${c0.loai === 'TT' ? 'pos' : 'neg'}">${c0.loai === 'TT' ? '+' : '−'}${f2(c0.bdmt)}</span>` : ''; }); }
  col('Ghi chú', p => `<span class="muted">${esc((p.ghiChu || '').slice(0, 60))}</span>`);
  const L = lists(), selx = (id, opts, cur, all) => `<select id="${id}"><option value="">${all}</option>${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  return `<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><button class="btn sm" id="kh_back">← Các khối phiếu</button><div style="font-size:24px;line-height:1;color:${b.mau}">${b.icon}</div><h2 style="margin:0;font-size:19px">${b.ten}</h2><span style="flex:1"></span>${b.chieu === 'X' && k !== 'XKH' && k !== 'XHH' ? '<button class="btn sm" id="kh_tinhlai">↻ Tính lại phiếu chênh lệch</button>' : ''}${b.nhom.length ? `<button class="btn pri" data-klap="${k}">+ Lập phiếu ${b.ten.toLowerCase()}</button>` : ''}</div>
    <div class="msg ok" style="margin-bottom:12px"><b>Độ khô ghi sổ:</b> ${b.ghiSo}${b.doiChieu ? ` · <b>Độ khô đối chiếu:</b> ${b.doiChieu}` : ''}${b.canDoi ? ' · chênh lệch cân đối ở <b>Cân đối</b>' : ''}</div>
    <div class="panel"><div class="bar-f"><input type="search" id="kh_q" placeholder="Tìm số phiếu, ghi chú…" value="${esc(KH.q)}" style="min-width:180px"><label>Từ <input type="date" id="kh_f" value="${KH.from}"></label><label>đến <input type="date" id="kh_t" value="${KH.to}"></label>${selx('kh_kho', L.kho, KH.kho, 'Mọi kho')}${selx('kh_dot', L.dot, KH.dot, 'Mọi lô')}${hs.length > 1 ? selx('kh_ht', hs, KH.ht, 'Mọi hình thức') : ''}<span style="flex:1"></span><span class="muted">${ps.length} phiếu</span></div>
    <div class="tw" style="max-height:calc(100vh - 290px)"><table class="g compact"><thead><tr>${C.map(c => `<th class="${c.num ? 'num' : ''}">${c.t}</th>`).join('')}</tr></thead><tbody>
    ${ps.map(p => `<tr class="click" data-id="${p.id}">${C.map(c => `<td class="${c.num ? 'num' : ''}">${c.f(p) ?? ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${C.length}" class="empty">Chưa có phiếu. Bấm "+ Lập phiếu".</td></tr>`}
    </tbody><tfoot><tr>${C.map((c, i) => `<td class="${c.num ? 'num' : ''}">${i === 0 ? 'Cộng' : c.sum ? f2(ps.reduce((a, p) => a + (c.sum(p) || 0), 0)) : ''}</td>`).join('')}</tr></tfoot></table></div></div>`;
}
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
  if (['CDXB', 'CDTC', 'DGL', 'KQL', 'KQK', 'TON_DAU', 'CHUYEN_LO', 'CDTD'].includes(p.nguon) || ['CDXB', 'DGL', 'KQL'].includes(n)) return 'Cân đối / hệ thống';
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
function lapPhieu(kieu, pre) {
  pre = pre || LP_LAST[kieu] || {}; const K0 = KIEU[kieu], c = cfg(), hts = S.danhMuc.hinhThuc.filter(h => K0.nhom.includes(h.nhom) && h.active !== false);
  const loMo = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => l.ma), loDf = loMo[loMo.length - 1] || '';
  const khoDf = kieu === 'NHAP_SX' || K0.pair || kieu === 'XUAT_TRA' ? c.khoNhaMay : c.khoTrungChuyen;
  const hT = pre.ht && S.danhMuc.hinhThuc.find(x => x.ma === pre.ht), tieuDe = hT ? `${K0.loai === 'XK' ? 'Phiếu xuất' : 'Phiếu nhập'} ${hT.ma} – ${hT.ten}` : K0.ten;
  const xk = K0.loai === 'XK'; let xvKey = null, luiKey = null;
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
    [{ label: 'Huỷ' }, { label: 'Lưu & lập tiếp', fn: d => { const r = luu(d); if (r === false) return false; setTimeout(() => lapPhieu(kieu, Object.assign({}, LP_LAST[kieu], { khoaHT: pre.khoaHT })), 60); } }, { label: 'Lưu', cls: 'pri', fn: d => luu(d) }]);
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
    if (err.length) { g('#lp_err').innerHTML = `<div class="msg err">${err.join('<br>')}</div>`; return false; }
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
    { const key = JSON.stringify([v.ngay, v.kho, v.mt, v.dk, v.dkx, ht]), cb = canhBaoLuiNgay(S.phieu.concat([p, n].filter(Boolean)), v.ngay, null); if (cb && luiKey !== key) { luiKey = key; g('#lp_err').innerHTML = `<div class="msg warn">${cb}</div>`; return false; } }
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
  const ps = ids.map(id => S.phieu.find(p => p.id === id)).filter(p => p && !p.deleted), ok = ps.filter(p => !loDong(p.dot) && !daKhoa(p.ngay) && !['CDXB', 'CDTC', 'DGL', 'CDTD', 'KQL'].includes(p.nguon));
  if (!ok.length) return toast('Không có phiếu nào đổi kho được (lô đóng, kỳ khóa sổ hoặc phiếu cân đối).');
  const cd = ok.filter(p => p.canDoiId || p.canDoiTcId);
  modal(`Đổi kho ${ok.length} phiếu`, `<div class="form"><label for="dk_k">Kho mới</label><select id="dk_k">${khoOptions('')}</select><label for="dk_ld">Lý do</label><input id="dk_ld" placeholder="VD chuyển hàng trao đổi sang kho đối tác"></div>
    <p class="muted">Kho cũ: ${[...new Set(ok.map(p => p.kho))].join(', ')}. ${ps.length - ok.length ? `Bỏ qua ${ps.length - ok.length} phiếu bị khóa / phiếu cân đối.` : ''} Phiếu xuất tự tính (bình quân thời điểm) sẽ tính lại độ khô theo kho mới.</p>
    ${cd.length ? `<div class="msg warn">${cd.length} phiếu đã nằm trong phiếu cân đối – nên làm lại cân đối sau khi đổi kho.</div>` : ''}`,
    [{ label: 'Huỷ' }, { label: 'Đổi kho', cls: 'pri', fn: d => {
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
  const r = await confirmReason(`Xóa ${ps.length} phiếu`, `<p>Phiếu bị xóa không còn tính vào tồn, vẫn giữ trong lịch sử và khôi phục được (tích "Phiếu đã huỷ" ở lưới để xem).</p>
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
async function xoaCanDoi(p0) {
  const p = S.phieu.find(x => x.id === p0.id) || p0;
  if (loDong(p.dot)) { toast('Lô đã đóng, không xóa được phiếu cân đối.'); return false; }
  const grp = [p]; const pr = p.pairId && S.phieu.find(x => x.id === p.pairId && !x.deleted); if (pr) grp.push(pr);
  S.phieu.filter(x => !x.deleted && x.cdxbMain && grp.some(g => g.id === x.cdxbMain)).forEach(x => grp.push(x));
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
  const ids = new Set(grp.map(x => x.id));
  const chon = S.phieu.filter(q => !q.deleted && ((q.canDoiId && ids.has(q.canDoiId)) || (q.canDoiTcId && ids.has(q.canDoiTcId))));
  snapshotUndo();
  grp.forEach(x => { const before = JSON.parse(JSON.stringify(x)); x.deleted = true; x.deletedReason = 'Sửa cân đối (chọn lại phiếu)'; bump(x); log('SUA_CAN_DOI', x.id, 'Mở lại để chọn lại phiếu', { before }); });
  chon.forEach(q => { delete q.canDoiId; delete q.canDoiTcId; });
  if (p.nguon === 'CDXB') { Object.assign(CD, { tab: 'kho', kho: p.cdxbKho || p.kho, tu: '', den: '' }); CD.selN = new Set(chon.filter(q => q.loai !== 'XK').map(q => q.id)); CD.selX = new Set(chon.filter(q => q.loai === 'XK').map(q => q.id)); location.hash = 'can-doi'; }

  else { DG.thang = p.dglThang || p.ngay.slice(0, 7); location.hash = 'danh-gia'; }
  save(); render();
  toast(p.nguon === 'DGL' ? 'Đã mở lại cân đối kho định kỳ của kho – nhập lại độ khô giám định rồi ghi.' : `Đã mở lại ${chon.length} phiếu đã chọn – chỉnh lựa chọn rồi ghi lại phiếu cân đối.`);
}
function boKhop(id) {
  const k = (S.canDoiKhop || []).find(x => x.id === id); if (!k) return;
  snapshotUndo(); let n = 0; S.phieu.forEach(q => { if (q.canDoiId === id) { delete q.canDoiId; n++; } });
  S.canDoiKhop = S.canDoiKhop.filter(x => x.id !== id); log('BO_KHOP', null, `Kho ${k.kho}: bỏ đánh dấu khớp ${n} phiếu`); save(); render(); toast(`Đã bỏ đánh dấu khớp, mở lại ${n} phiếu.`);
}
// Phiếu điều chỉnh âm kho luôn gồm 2 vế: không đảo / hủy riêng một vế (chặn tại hàm xử lý để mọi điểm gọi đều không đi vòng được)
const dcamChanDao = p => { if (p && p.nguon === 'DCAM') { toast('Vế của phiếu điều chỉnh âm kho không hủy riêng được – hủy cả chứng từ ở Kiểm soát → Điều chỉnh âm kho.'); return true; } return false; };
async function huyDao(old) {
  if (dcamChanDao(old)) return;
  const r = await confirmReason('Hủy phiếu đã ghi sổ bằng phiếu đảo', 'Phiếu gốc giữ nguyên và gắn nhãn đã hủy; phần mềm lập phiếu số âm cùng lô (kèm phiếu đi cặp nếu là trung chuyển). Lý do hủy:'); if (!r) return;
  snapshotUndo(); const n = taoPhieuDao(old, r); save(); render(); toast(`Đã hủy bằng ${n} phiếu đảo.`);
}
function taoPhieuDao(orig, reason) {
  if (dcamChanDao(orig)) return 0;
  const R = new Map(RP().map(x => [x.id, x]));
  const list = [orig];
  const pr = (orig.pairId && S.phieu.find(x => x.id === orig.pairId)) || pairOf(orig);
  if (pr && pr.nguon !== 'DCAM' && !pr.deleted && !pr.daHuy && (pr.trangThai || 'THUC_TE') === 'THUC_TE' && !S.phieu.some(x => !x.deleted && x.nguon === 'DAO' && x.daoCua === pr.id)) list.push(pr);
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

// ---------- Báo cáo pivot ----------
function pivotTable(pv, l1, l2, withSX) {
  const c = withSX
    ? [['nMT', 'Nhập TT MT'], ['nBD', 'Nhập TT BDMT'], ['sMT', 'Nhập SX MT'], ['sBD', 'Nhập SX BDMT'], ['tnMT', 'Tổng nhập MT'], ['tnBD', 'Tổng nhập BDMT'], ['xMT', 'Xuất MT'], ['xBD', 'Xuất BDMT'], ['clMT', 'Chênh lệch MT'], ['clBD', 'Chênh lệch BDMT']]
    : [['tnMT', 'Tổng nhập MT'], ['tnBD', 'Tổng nhập BDMT'], ['xMT', 'Xuất MT'], ['xBD', 'Xuất BDMT'], ['clMT', 'Chênh lệch MT'], ['clBD', 'Chênh lệch BDMT']];
  const td = r => c.map(([k]) => `<td class="num ${k.startsWith('cl') ? sgn(r[k]) : ''}">${f2(r[k])}</td>`).join('');
  return `<div class="tw"><table class="g"><thead><tr><th>${l1}</th><th>${l2}</th>${c.map(x => `<th class="num">${x[1]}</th>`).join('')}</tr></thead><tbody>
  ${pv.groups.map(g => `<tr class="sub"><td>${esc(g.key)}</td><td></td>${td(g.total)}</tr>` + g.kids.map(k => `<tr class="kid"><td></td><td class="kid-l">${esc(k.key)}</td>${td(k)}</tr>`).join('')).join('')}
  </tbody><tfoot><tr><td>Tổng cộng</td><td></td>${td(pv.grand)}</tr></tfoot></table></div>`;
}
VIEWS['bckk'] = { html: () => `<div class="panel"><header><h2>Tồn theo đợt – kho</h2><span class="hint">Thay pivot BCKK</span><button class="btn sm" data-x="bckk">Xuất Excel</button></header>${pivotTable(E.bckk(RP(), S.tieuHao), 'Đợt', 'Kho', true)}</div>`, bind: bindX };
VIEWS['nxt'] = { html: () => `<div class="panel"><header><h2>Nhập xuất theo hình thức</h2><span class="hint">Thay pivot NXT_HTNX</span><button class="btn sm" data-x="nxt">Xuất Excel</button></header>${pivotTable(E.nxtHT(RP(), S.tieuHao), 'Hình thức', 'Đợt', false)}</div>`, bind: bindX };
VIEWS['th-nxt'] = {
  html() {
    const rows = E.thNxt(RP(), S.tieuHao), t = E.sumRows(rows);
    const c = ['nMT', 'nBD', 'sMT', 'sBD', 'tnMT', 'tnBD', 'xMT', 'xBD', 'clMT', 'clBD'];
    return `<div class="panel"><header><h2>Tổng hợp theo đợt, kho, hình thức</h2><span class="hint">Thay query TH_NXT</span><button class="btn sm" data-x="th">Xuất Excel</button></header>
    <div class="tw"><table class="g"><thead><tr><th>Đợt</th><th>Kho</th><th>Hình thức</th><th class="num">Nhập TT MT</th><th class="num">Nhập TT BDMT</th><th class="num">SX MT</th><th class="num">SX BDMT</th><th class="num">Tổng nhập MT</th><th class="num">Tổng nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Chênh lệch MT</th><th class="num">Chênh lệch BDMT</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.dot)}</td><td>${esc(r.kho)}</td><td>${esc(r.hinhThuc)}</td>${c.map(k => `<td class="num ${k.startsWith('cl') ? sgn(r[k]) : ''}">${f2(r[k])}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="3">Tổng cộng</td>${c.map(k => `<td class="num">${f2(t[k])}</td>`).join('')}</tr></tfoot></table></div></div>`;
  }, bind: bindX,
};
function bindX() { document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => exportExcel(b.dataset.x)); }

// ---------- Tiêu hao ----------
VIEWS['tieu-hao'] = {
  html() {
    const need = [...new Set(S.phieu.filter(p => p.loai === 'SX' && !p.deleted).map(p => `${p.ky}|${p.dot}`))];
    const have = new Set(S.tieuHao.map(t => `${t.thang}|${t.dot}`));
    const miss = need.filter(k => !have.has(k));
    const kyTxt = k => (k && k.length >= 5 ? `${k.slice(0, k.length - 4)}/${k.slice(-4)}` : k);
    return `${miss.length ? `<div class="msg err">Thiếu tỷ lệ tiêu hao cho: ${miss.map(k => { const [a, b] = k.split('|'); return `tháng ${kyTxt(a)} / lô ${b}`; }).join(', ')}. Các phiếu nhập sản xuất này đang không được tính vào tồn.</div>` : ''}
    <div class="panel"><header><h2>Tỷ lệ tiêu hao áp dụng</h2><span class="hint">Thay đổi tỷ lệ sẽ tính lại MT / BDMT các phiếu sản xuất của tháng – lô đó</span><button class="btn pri sm" id="thAdd">Thêm tỷ lệ</button></header>
    <table class="g"><thead><tr><th>Tháng</th><th>Lô</th><th class="num">Tỷ lệ (%)</th><th class="num">Số phiếu SX dùng</th><th class="num">MT sau tiêu hao</th><th></th></tr></thead><tbody>
    ${S.tieuHao.map((t, i) => { const ps = S.phieu.filter(p => p.loai === 'SX' && E.isActive(p) && p.ky === t.thang && p.dot === t.dot), thm = E.thMap(S.tieuHao); return `<tr><td>${esc(kyTxt(t.thang))}</td><td>${esc(t.dot)}</td><td class="num"><b>${E.fmt(t.tyLe * 100, 2)}</b></td><td class="num">${ps.length}</td><td class="num">${f2(ps.reduce((a, p) => a + E.calc(p, thm).sMT, 0))}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-ed="${i}">Sửa</button> <button class="btn sm danger" data-rm="${i}">Xóa</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Chưa có tỷ lệ tiêu hao.</td></tr>'}
    </tbody></table></div>`;
  },
  bind() {
    document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editTieuHao(+b.dataset.ed));
    $('#thAdd').onclick = () => editTieuHao(-1);
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => xoaTieuHao(+b.dataset.rm));
  },
};
// Ảnh hưởng khi đổi tiêu hao: các phiếu SX của tháng – lô, MT/BDMT trước – sau
function anhHuongTH(oldList, newList, keys) {
  const R0 = E.resolve(S.phieu, oldList, cfg()).list, R1 = E.resolve(S.phieu, newList, cfg()).list, m0 = E.thMap(oldList), m1 = E.thMap(newList);
  const ps = R0.filter(p => p.loai === 'SX' && E.isActive(p) && keys.includes(`${p.ky}|${p.dot}`)), r1 = new Map(R1.map(p => [p.id, p]));
  const sum = (arr, m, f) => arr.reduce((a, p) => a + (E.calc(p, m)[f] || 0), 0);
  const ps1 = ps.map(p => r1.get(p.id) || p);
  return { ps, mt0: sum(ps, m0, 'sMT'), mt1: sum(ps1, m1, 'sMT'), bd0: sum(ps, m0, 'sBD'), bd1: sum(ps1, m1, 'sBD'),
    khoa: ps.filter(p => daKhoa(p.ngay) || loDong(p.dot)), cd: ps.filter(p => p.canDoiId || p.canDoiTcId),
    ton0: E.sumRows(E.thNxt(R0, oldList)).clBD, ton1: E.sumRows(E.thNxt(R1, newList)).clBD };
}
function bangAnhHuong(a, moTa) {
  return `<div class="msg warn"><b>${moTa}</b> sẽ tính lại <b>${a.ps.length}</b> phiếu nhập sản xuất:<br>MT sau tiêu hao ${f2(a.mt0)} → <b>${f2(a.mt1)}</b> (${a.mt1 - a.mt0 >= 0 ? '+' : ''}${f2(a.mt1 - a.mt0)}); BDMT ${f2(a.bd0)} → <b>${f2(a.bd1)}</b> (${a.bd1 - a.bd0 >= 0 ? '+' : ''}${f2(a.bd1 - a.bd0)}).<br>Tồn BDMT toàn hệ thống ${f2(a.ton0)} → <b>${f2(a.ton1)}</b>. Độ khô bình quân của các phiếu xuất sau đó, báo cáo và cân đối cũng thay đổi theo.</div>
    ${a.cd.length ? `<div class="msg warn">${a.cd.length} phiếu sản xuất đã nằm trong phiếu cân đối – sau khi đổi nên vào Cân đối kho và trung chuyển để làm lại.</div>` : ''}`;
}
function editTieuHao(i) {
  const t0 = i >= 0 ? S.tieuHao[i] : { thang: E.kyOf(todayISO()), dot: lists().dot[0] || '', tyLe: 0.0315 };
  const ymOf = k => (k ? `${k.slice(-4)}-${String(k.slice(0, k.length - 4)).padStart(2, '0')}` : '');
  let xacNhan = false;
  modal(i >= 0 ? 'Sửa tỷ lệ tiêu hao' : 'Thêm tỷ lệ tiêu hao', `<div class="form">
    <label for="th_m">Tháng</label><input type="month" id="th_m" value="${ymOf(t0.thang)}">
    <label for="th_lo">Lô</label><select id="th_lo">${(S.danhMuc.lo || []).map(l => `<option ${l.ma === t0.dot ? 'selected' : ''}>${esc(l.ma)}</option>`).join('')}</select>
    <label for="th_tl">Tỷ lệ (%)</label><input type="text" inputmode="decimal" id="th_tl" value="${vnIn(t0.tyLe * 100)}">
    <div class="full" id="th_msg"></div></div>`,
    [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ym = d.querySelector('#th_m').value, dot = d.querySelector('#th_lo').value, v = E.toNum(d.querySelector('#th_tl').value), box = d.querySelector('#th_msg');
      const thang = ym ? E.kyOf(ym + '-01') : '';
      const err = !thang ? 'Chưa chọn tháng.' : !dot ? 'Chưa chọn lô.' : v == null || v < 0 || v >= 100 ? 'Tỷ lệ phải từ 0 đến dưới 100%.' : S.tieuHao.some((x, j) => j !== i && x.thang === thang && x.dot === dot) ? 'Tháng – lô này đã có tỷ lệ.' : null;
      if (err) { box.innerHTML = `<div class="msg err">${err}</div>`; return false; }
      const nt = { thang, dot, tyLe: v / 100 }, newList = S.tieuHao.slice(); if (i >= 0) newList[i] = nt; else newList.push(nt);
      const keys = [...new Set([`${thang}|${dot}`].concat(i >= 0 ? [`${t0.thang}|${t0.dot}`] : []))];
      const a = anhHuongTH(S.tieuHao, newList, keys);
      if (a.khoa.length) { box.innerHTML = `<div class="msg err">${a.khoa.length} phiếu sản xuất bị ảnh hưởng thuộc kỳ đã khóa sổ hoặc lô đã đóng – không đổi được tỷ lệ.</div>`; return false; }
      if (a.ps.length && !xacNhan) { xacNhan = true; box.innerHTML = bangAnhHuong(a, i >= 0 ? `Đổi tỷ lệ ${E.fmt(t0.tyLe * 100, 2)}% → ${E.fmt(v, 2)}%` : `Thêm tỷ lệ ${E.fmt(v, 2)}%`) + '<p>Bấm <b>Lưu</b> lần nữa để xác nhận tính lại.</p>'; return false; }
      snapshotUndo(); if (i >= 0) S.tieuHao[i] = nt; else S.tieuHao.push(nt);
      log('TIEU_HAO', null, `${i >= 0 ? JSON.stringify(t0) + ' → ' : 'Thêm '}${JSON.stringify(nt)}; tính lại ${a.ps.length} phiếu SX, BDMT ${f2(a.bd0)} → ${f2(a.bd1)}`); save(); render();
      toast(a.ps.length ? `Đã lưu và tính lại ${a.ps.length} phiếu sản xuất.` : 'Đã lưu tỷ lệ tiêu hao.');
    } }]);
}
async function xoaTieuHao(i) {
  const t = S.tieuHao[i], newList = S.tieuHao.filter((x, j) => j !== i), a = anhHuongTH(S.tieuHao, newList, [`${t.thang}|${t.dot}`]);
  if (a.khoa.length) return toast('Phiếu sản xuất dùng tỷ lệ này thuộc kỳ đã khóa sổ hoặc lô đã đóng – không xóa được.');
  const r = await confirmReason('Xóa tỷ lệ tiêu hao', `${a.ps.length ? `<div class="msg err">Xóa tỷ lệ tháng ${esc(t.thang)} / lô ${esc(t.dot)} thì <b>${a.ps.length}</b> phiếu sản xuất (BDMT ${f2(a.bd0)}) sẽ <b>không được tính vào tồn</b> cho đến khi thêm lại tỷ lệ. Tồn BDMT ${f2(a.ton0)} → ${f2(a.ton1)}.</div>` : ''}Lý do xóa:`);
  if (!r) return;
  snapshotUndo(); S.tieuHao.splice(i, 1); log('TIEU_HAO_XOA', null, `${JSON.stringify(t)} — ${r}`); save(); render();
}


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
      ${rows.map(r => `<tr><td>${esc(r.kho)}</td><td class="num">${f2(r.so)}</td><td class="num">${r.tt == null ? '—' : f2(r.tt)}</td><td class="num ${r.tt == null ? '' : sgn(-Math.abs(r.so - r.tt))}">${r.tt == null ? '—' : f2(r.so - r.tt)}</td></tr>`).join('')}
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
      ${S.kiemKe.slice().sort((a, b) => b.ngay.localeCompare(a.ngay)).map(k => `<tr><td>${k.ngay}</td><td>${esc(k.kho)}</td><td class="num">${f2(k.bdmt)}</td><td class="num">${f2(k.mt)}</td><td>${esc(k.nguoi)}</td><td class="wrap">${esc(k.ghiChu)}</td><td><button class="btn sm danger" data-kk="${k.id}">Xoá</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Chưa có biên bản nào.</td></tr>'}
      </tbody></table></div>`;
  },
  bind() {
    $('#k_save').onclick = () => {
      const bd = E.toNum($('#k_bd').value); if (bd == null) return toast('Chưa nhập tồn thực tế BDMT.');
      snapshotUndo();
      const k = { id: uid('KK'), ngay: $('#k_ngay').value, kho: $('#k_kho').value, bdmt: bd, mt: E.toNum($('#k_mt').value), nguoi: $('#k_ng').value.trim(), ghiChu: $('#k_gc').value.trim() };
      S.kiemKe.push(k); log('KIEM_KE', k.id, `${k.ngay} ${k.kho} ${f2(k.bdmt)} BDMT`); save(); render(); toast('Đã lưu biên bản kiểm kê.');
    };
    document.querySelectorAll('[data-kk]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xoá biên bản kiểm kê', 'Lý do xoá:'); if (!r) return;
      snapshotUndo(); const i = S.kiemKe.findIndex(k => k.id === b.dataset.kk); const k = S.kiemKe.splice(i, 1)[0];
      log('KIEM_KE_XOA', k.id, `${JSON.stringify(k)} — ${r}`); save(); render();
    });
  },
};

// ---------- Nghi vấn ----------
const NV = { lv: '', show: false, rule: '' };
const RULES = { DCAM_LECH: 'Điều chỉnh âm kho lệch', BAO_TOAN: 'Lệch bảo toàn tồn kho', CL_THUA: 'Phiếu chênh lệch thừa', CL_TRUNG: 'Phiếu chênh lệch trùng', CL_MO_COI: 'Phiếu chênh lệch mất phiếu gốc', CL_CHONG_CAN_DOI: 'Chênh lệch tính hai lần', CAP_TRUNG: 'Nhiều phiếu xuất ghép một phiếu nhập', CAP_MO_COI: 'Ghép với phiếu đã xóa', CAP_LECH: 'Ghép cặp lệch', CAP_CUNG_KHO: 'Cặp cùng kho', CAP_KHAC_HT: 'Cặp khác hình thức', CD_TRUNG: 'Phiếu nằm trong 2 cân đối', BT_TRUNG: 'Phiếu nằm trong 2 bù trừ', CAN_TRUNG: 'Xe cân dùng nhiều lần', PHIEU_TRUNG: 'Phiếu trùng hệt', SO_CT_TRUNG: 'Trùng số phiếu', CD_KIEU_CU: 'Phiếu cân đối kiểu cũ', CD_PHIEU_XOA: 'Cân đối gồm phiếu đã xóa', DO_KHO: 'Độ khô bất thường', THIEU_MT: 'Thiếu MT', THIEU_DK: 'Thiếu độ khô', BDMT_LECH: 'BDMT ≠ MT × độ khô', THIEU_TIEU_HAO: 'Thiếu tỷ lệ tiêu hao', TRUNG: 'Trùng dòng', XUAT_2_KHO: 'Xuất trùng 2 kho', NOI_BO_MO_COI: 'Nội bộ không có đối ứng', NOI_BO_LECH_DOT: 'Cặp nội bộ lệch đợt', NOI_BO_LECH_BDMT: 'Cặp nội bộ lệch BDMT', LECH_HINH_THUC: 'Lệch hình thức', DC_DIEN_GIAI: 'Điều chỉnh chưa diễn giải', NGAY_TUONG_LAI: 'Ngày trong tương lai', KHO_AM: 'Kho âm kéo dài', KHO_AM_MT: 'Kho âm MT kéo dài', XUAT_VUOT_TON: 'Xuất vượt tồn (độ khô nhập tay)', CHUA_DO_KHO: 'Chưa có độ khô', FIFO_KHONG_LO: 'Xuất khi kho không còn tồn', FIFO_VUOT_TON: 'Xuất vượt tồn', THEO_XUAT_THIEU: 'Thiếu phiếu xuất đối ứng', CDXB_CHUA: 'Chưa cân đối kho', CDXB_LECH: 'Phiếu CDXB cần cập nhật', NGOAI_DANH_MUC: 'Ngoài danh mục', SAI_CHIEU_HT: 'Sai chiều hình thức', DGL_CHUA: 'Chưa cân đối kho định kỳ', CDTC_CHUA: 'Chưa cân đối trung chuyển', DC_VUOT: 'DC vượt ngưỡng lô', DK_CHENH_LO: 'Chênh độ khô nhập – xuất theo lô' };
VIEWS['nghi-van'] = {
  html() {
    const m = byId();
    let list = issues().filter(i => NV.show || !S.reviewed[revKey(i)]);
    NV.lim = NV.lim || 500;
    if (NV.lv) list = list.filter(i => i.level === NV.lv);
    if (NV.rule) list = list.filter(i => i.rule === NV.rule);
    const cnt = l => issues().filter(i => i.level === l && !S.reviewed[revKey(i)]).length;
    const rules = [...new Set(issues().map(i => i.rule))];
    return `${sfTopBar('nghi-van')}<div class="panel"><div class="bar-f">
      <select id="nlv"><option value="">Mọi mức (${openIssues().length})</option>${['CAO', 'TRUNG_BINH', 'THAP'].map(l => `<option value="${l}" ${NV.lv === l ? 'selected' : ''}>${LV[l]} (${cnt(l)})</option>`).join('')}</select>
      <select id="nrule"><option value="">Mọi loại lỗi</option>${rules.map(r => `<option value="${r}" ${NV.rule === r ? 'selected' : ''}>${RULES[r] || r}</option>`).join('')}</select>
      <label><input type="checkbox" id="nshow" ${NV.show ? 'checked' : ''}> Hiện cả dòng đã xem xét</label>
      <span style="flex:1"></span><button class="btn sm" data-x="nv">Xuất Excel</button></div>
    <div class="tw"><table class="g"><thead><tr><th>Mức</th><th>Loại</th><th>Phiếu</th><th class="num">MT</th><th class="num">BDMT</th><th>Nhận xét</th><th>Xem xét</th></tr></thead><tbody>
    ${list.slice(0, NV.lim).map(i => { const p = m.get(i.id), rv = S.reviewed[revKey(i)]; return `<tr class="${p ? 'click' : ''}" data-id="${i.id || ''}">
      <td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${RULES[i.rule] || i.rule}</td><td>${p ? `<b>${LOAI[p.loai]}</b> ${p.ngay}<br><span class="muted">${esc(p.kho)} · ${esc(p.hinhThuc)} · đợt ${esc(p.dot)}${p.src ? ' · dòng ' + p.src.row : ''}</span>` : ''}</td>
      <td class="num">${p ? f2(p.loai === 'SX' ? p.klGo : p.mt) : ''}</td><td class="num">${p && p.loai !== 'SX' ? f2(E.effBdmt(p)) : ''}</td>
      <td class="wrap">${esc(i.msg)}${i.rule === 'KHO_AM' ? '<br>' + dcamNutLap(i.kho) : ''}</td><td>${rv ? `<span class="muted" title="${esc(rv.note)}">Đã xem ${esc(rv.at)}</span> <button class="btn sm" data-unrv="${esc(revKey(i))}">Mở lại</button>` : `<button class="btn sm" data-rv="${esc(revKey(i))}">Đánh dấu đã xem</button>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Không còn nghi vấn nào.</td></tr>'}
    ${list.length > NV.lim ? `<tr><td colspan="7" class="empty">Đang hiện ${NV.lim.toLocaleString('vi-VN')} / ${list.length.toLocaleString('vi-VN')} dòng. <button class="btn sm" id="nmore">Hiện thêm 500</button> hoặc lọc theo mức / loại lỗi để thu hẹp.</td></tr>` : ''}</tbody></table></div></div>`;
  },
  bind() {
    sfBind('nghi-van');
    $('#nlv').onchange = e => { NV.lv = e.target.value; NV.lim = 500; render(); };
    $('#nrule').onchange = e => { NV.rule = e.target.value; render(); };
    $('#nshow').onchange = e => { NV.show = e.target.checked; render(); };
    const nm = $('#nmore'); if (nm) nm.onclick = () => { NV.lim += 500; render(); };
    document.querySelectorAll('[data-rv]').forEach(b => b.onclick = async e => {
      e.stopPropagation(); const r = await confirmReason('Đánh dấu đã xem xét', 'Kết luận sau khi kiểm tra chứng từ (VD: đúng thực tế, đã có chứng từ…):'); if (!r) return;
      S.reviewed[b.dataset.rv] = { at: nowStr(), note: r }; log('XEM_XET', b.dataset.rv.split('|')[0] || null, `${b.dataset.rv.split('|')[1]}: ${r}`); save(); render();
    });
    document.querySelectorAll('[data-unrv]').forEach(b => b.onclick = e => { e.stopPropagation(); delete S.reviewed[b.dataset.unrv]; log('MO_LAI', null, b.dataset.unrv); save(); render(); });
    bindRowOpen(); bindX(); bindDcam();
  },
};

// ---------- Đối chiếu liên kho & đối tác ----------
const LK = { tab: 'cap', st: '', kho: '', dot: '', tu: '', den: '', dt: null, dtHt: '', dtTen: '' };
const LK_ST = { KHOP: 'Khớp', DA_CL: 'Đã có phiếu CL', THIEU_CL: 'THIẾU phiếu CL', CL_LECH: 'CL sai số', CL_THUA: 'CL thừa', THIEU_NHAP: 'Thiếu phiếu nhập', THIEU_XUAT: 'Thiếu phiếu xuất', KHAC_DOT: 'Khác đợt', CHUA_CO_DK: 'Chưa có độ khô nhập', LECH: 'Lệch', THIEU_BEN_MINH: 'Thiếu bên mình', THIEU_BEN_DT: 'Thiếu bên đối tác' };
const lkXau = st => ['KHOP', 'DA_CL'].includes(st) ? 'ok' : (['CHUA_CO_DK'].includes(st) ? 'warn' : 'err');
function lkCap() {
  let rows = E.doiChieuCap(RP(), cfg());
  rows = rows.filter(r => { const p = r.x || r.n; return (!LK.kho || p.kho === LK.kho || (r.n && r.n.kho === LK.kho)) && (!LK.dot || p.dot === LK.dot) && (!LK.tu || p.ngay >= LK.tu) && (!LK.den || p.ngay <= LK.den); });
  return rows.sort((a, b) => (a.x || a.n).ngay.localeCompare((b.x || b.n).ngay));
}
function lkCapAoa(rows) {
  return [['Ngày', 'Hình thức', 'Đợt', 'Số phiếu xuất', 'Kho xuất', 'MT xuất', 'BDMT xuất (ghi sổ)', 'Kho nhập', 'MT nhập', 'BDMT nhập (thực tế)', 'Chênh lệch BDMT', 'Phiếu CL (BDMT, +nhập lại / −xuất thêm)', 'Trạng thái', 'Ghi chú']].concat(rows.map(r => { const p = r.x || r.n;
    return [p.ngay, p.hinhThuc, p.dot || '', r.x ? r.x.soCT || '' : '', r.x ? r.x.kho : '', r.x ? E.r6(r.x.mt) : '', r.bdX == null ? '' : E.r6(r.bdX), r.n ? r.n.kho : '', r.n ? E.r6(r.n.mt) : '', r.bdN == null ? '' : E.r6(r.bdN), r.chenh == null ? '' : E.r6(r.chenh), r.cl ? E.r6(r.clBdmt) : '', LK_ST[r.status], r.ghiChu.join(' ')]; }));
}
// đối tác gửi: file phiếu mượn của app (type 'phieu-muon') hoặc xuất Excel/JSON dạng bảng
function lkSoSanh() {
  if (!LK.dt) return [];
  const mine = RP().filter(p => LK.dtHt && p.hinhThuc === LK.dtHt && p.loai !== 'SX');
  const tu = LK.dt.kyTu, den = LK.dt.kyDen;
  return E.soSanhDoiTac(LK.dt.phieu, mine, { tu, den, bdOf: bdSoMuon });
}
function lkDtAoa(rows) {
  return [['Trạng thái', 'Ngày', 'Số phiếu đối tác', 'MT đối tác', 'BDMT đối tác', 'Số phiếu mình', 'MT mình', 'BDMT mình', 'Lệch BDMT (mình − đối tác)', 'Ghi chú']].concat(rows.map(r => [LK_ST[r.status], (r.dt || r.p).ngay, r.dt ? r.dt.so : '', r.dt ? E.r6(r.dt.mt) : '', r.dt ? E.r6(r.dt.bdmt) : '', r.p ? r.p.soCT || '' : '', r.p ? E.r6(r.p.mt) : '', r.bdM == null ? '' : E.r6(r.bdM), r.dt && r.bdM != null ? E.r6(r.bdM - r.dt.bdmt) : '', r.ghiChu.join(' ')]));
}
function lkTomTat(rows) { const c = {}; rows.forEach(r => { c[r.status] = (c[r.status] || 0) + 1; }); return Object.entries(c).map(([k, v]) => `<span class="lv ${lkXau(k) === 'err' ? 'CAO' : lkXau(k) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[k]}: ${v}</span>`).join(' '); }
// chạy thử cặp xuất – nhập: dựng 2 phiếu tạm, tính qua đúng bộ máy của app, KHÔNG ghi sổ
function chayThuCap(i) {
  const nay = todayISO(), dot = i.dot || loTheoNgay(i.ngay || nay), ngay = i.ngay || nay;
  const base = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: i.ht, trangThai: 'THUC_TE', deleted: false, nguon: 'TEST', bdmtTay: false };
  const x = Object.assign({ id: '__T_X', loai: 'XK', kho: i.khoX, mt: i.mtX, doKhoTheo: 'TAY', doKho: i.dkX, bdmt: i.mtX * i.dkX, pairId: '__T_N' }, base);
  const n = Object.assign({ id: '__T_N', loai: 'TT', kho: i.khoN, mt: i.mtN, pairId: '__T_X' }, base, i.dkN > 0 ? { doKhoTheo: 'TAY', doKho: i.dkN, bdmt: i.mtN * i.dkN } : { doKhoTheo: 'THEO_XUAT', doKho: null, bdmt: null });
  const R = E.resolve(S.phieu.concat([x, n]), S.tieuHao, cfg()), kq = E.doiChieuCap(R.list, cfg(), { ids: ['__T_X'] })[0];
  const canh = []; if (!(cfg().chuyenCodes || []).includes(i.ht)) canh.push(`Hình thức ${i.ht} không phải hình thức chuyển kho (cấu hình chuyenCodes) – không tính chênh lệch.`);
  if (!(i.dkX > 0 && i.dkX < 1)) canh.push('Độ khô xuất ngoài khoảng 0–1.');
  if (i.dkN != null && i.dkN !== 0 && !(i.dkN > 0 && i.dkN < 1)) canh.push('Độ khô nhập ngoài khoảng 0–1.');
  const bi = (S.danhMuc.kho || []).map(k => k.ma); if (!bi.includes(i.khoX) || !bi.includes(i.khoN)) canh.push('Kho không có trong danh mục.');
  if (i.khoX === i.khoN) canh.push('Kho xuất trùng kho nhập.');
  if (daKhoa(ngay)) canh.push('Ngày thuộc kỳ đã khóa sổ – phiếu thật sẽ không ghi được.');
  if (loDong(dot)) canh.push(`Đợt ${dot} đã đóng.`);
  const dkRef = kq && kq.n ? kq.n.doKho : null, clMt = kq && kq.chenh != null && Math.abs(kq.chenh) >= 0.005 && i.dkX > 0 ? Math.abs(kq.chenh) / i.dkX : 0;
  return { kq, canh, cl: kq && kq.chenh != null && Math.abs(kq.chenh) >= 0.005 ? { loai: kq.chenh > 0 ? 'TT' : 'XK', bdmt: Math.abs(kq.chenh), mt: clMt, kho: i.khoX } : null, dkN: dkRef };
}
function lkThuModal() {
  const hs = (cfg().chuyenCodes || []), khos = (S.danhMuc.kho || []).filter(k => k.active !== false);
  const ko = cur => khos.map(k => `<option value="${esc(k.ma)}" ${k.ma === cur ? 'selected' : ''}>${esc(k.ma)}</option>`).join('');
  modal('Chạy thử xuất – nhập (không ghi sổ)', `<div class="form">
    <label for="th_ht">Hình thức</label><select id="th_ht">${hs.map(h => `<option>${esc(h)}</option>`).join('')}</select>
    <label for="th_ng">Ngày</label><input type="date" id="th_ng" value="${todayISO()}">
    <label for="th_kx">Kho xuất</label><select id="th_kx">${ko(khos[0] && khos[0].ma)}</select><label for="th_mx">MT xuất</label><input type="number" step="0.01" id="th_mx"><label for="th_dx">Độ khô xuất</label><input type="number" step="0.0001" id="th_dx" placeholder="VD 0,5000">
    <label for="th_kn">Kho nhập</label><select id="th_kn">${ko(khos[1] && khos[1].ma)}</select><label for="th_mn">MT nhập</label><input type="number" step="0.01" id="th_mn"><label for="th_dn">Độ khô nhập</label><input type="number" step="0.0001" id="th_dn" placeholder="trống = lấy theo độ khô xuất"></div>
    <div id="th_kq" style="margin-top:10px"></div><p class="muted">Dựng hai phiếu tạm rồi tính bằng đúng bộ máy của phần mềm (ghép cặp, độ khô, chênh lệch). Không lưu gì vào sổ.</p>`,
    [{ label: 'Đóng' }]);
  const run = () => {
    const d = $('#dlg'), v = id => d.querySelector(id).value, nm = id => parseFloat(v(id).replace(',', '.'));
    const mx = nm('#th_mx'), dx = nm('#th_dx'), mn = nm('#th_mn'), dn = nm('#th_dn');
    if (!(mx > 0) || !(dx > 0)) { d.querySelector('#th_kq').innerHTML = '<div class="msg">Nhập MT xuất và độ khô xuất để chạy thử.</div>'; return; }
    const r = chayThuCap({ ht: v('#th_ht'), ngay: v('#th_ng'), khoX: v('#th_kx'), khoN: v('#th_kn'), mtX: mx, dkX: dx, mtN: mn > 0 ? mn : mx, dkN: dn > 0 ? dn : 0 });
    const k = r.kq; let h = r.canh.map(c => `<div class="msg warn">${esc(c)}</div>`).join('');
    if (k) h += `<div class="kv"><span>BDMT xuất ghi sổ</span><b>${f2(k.bdX)}</b><span>BDMT nhập thực tế</span><b>${k.bdN == null ? '—' : f2(k.bdN)}</b><span>Chênh lệch</span><b>${k.chenh == null ? '—' : f2(k.chenh)}</b><span>Kết luận</span><b>${esc(LK_ST[k.status] === 'THIẾU phiếu CL' ? 'Sẽ sinh phiếu chênh lệch' : LK_ST[k.status])}</b></div>`;
    if (r.cl) h += `<div class="msg">Phiếu CL sẽ sinh: <b>${r.cl.loai === 'TT' ? 'Nhập lại' : 'Xuất thêm'} ${f2(r.cl.bdmt)} BDMT</b> (${f2(r.cl.mt)} MT) tại kho <b>${esc(r.cl.kho)}</b>.</div>`;
    else if (k && k.chenh != null) h += '<div class="msg ok">Không có chênh lệch – không sinh phiếu CL.</div>';
    k && k.ghiChu.filter(g => !/chưa có phiếu chênh lệch/.test(g)).forEach(g => { h += `<div class="msg warn">${esc(g)}</div>`; });
    d.querySelector('#th_kq').innerHTML = h;
  };
  setTimeout(() => { $('#dlg').querySelectorAll('input,select').forEach(el => { el.oninput = run; el.onchange = run; }); run(); }, 0);
}
function lkChonFileDt() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => { const file = f.files[0]; if (!file) return; let j; try { j = JSON.parse(await file.text()); if (j.type !== 'phieu-muon' || !Array.isArray(j.phieu)) throw new Error('không phải file phiếu mượn của đối tác (Xuất phiếu mượn)'); } catch (e) { return toast('Không đọc được file: ' + e.message); }
    LK.dt = j; LK.dtTen = file.name; const tat = String((j.tu || {}).tat || '').toUpperCase(), hs = htMuonList();
    LK.dtHt = (hs.find(h => { const dt = dtOfHt(h.ma); return dt && (String(dt.ma).toUpperCase() === tat || new RegExp('\\b' + tat + '\\b', 'i').test(dt.ten || '')); }) || hs[0] || {}).ma || ''; render(); };
  f.click();
}
VIEWS['doi-chieu-lk'] = {
  html() {
    const khos = (S.danhMuc.kho || []).map(k => k.ma), dots = [...new Set(S.phieu.map(p => p.dot).filter(Boolean))].sort();
    const tab = (k, t) => `<button class="btn sm ${LK.tab === k ? 'pri' : ''}" data-lktab="${k}">${t}</button>`;
    let body = '';
    if (LK.tab === 'cap') {
      const all = lkCap(), rows = LK.st ? all.filter(r => r.status === LK.st) : all, tong = rows.reduce((a, r) => a + (r.chenh || 0), 0);
      body = `<div class="bar-f"><select id="lk_kho"><option value="">Mọi kho</option>${khos.map(k => `<option ${LK.kho === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <select id="lk_dot"><option value="">Mọi đợt</option>${dots.map(k => `<option ${LK.dot === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <input type="date" id="lk_tu" value="${LK.tu}"> – <input type="date" id="lk_den" value="${LK.den}">
        <select id="lk_st"><option value="">Mọi trạng thái</option>${Object.keys(LK_ST).filter(k => all.some(r => r.status === k)).map(k => `<option value="${k}" ${LK.st === k ? 'selected' : ''}>${LK_ST[k]}</option>`).join('')}</select>
        <span style="flex:1"></span><button class="btn sm" id="lk_fix">↻ Tính lại phiếu CL</button><button class="btn sm" data-lkx="cap">Xuất Excel</button></div>
        <p>${lkTomTat(all)} <span class="muted">· ${all.length} cặp · tổng chênh lệch đang lọc ${f2(tong)} BDMT</span></p>
        <div class="tw"><table class="g"><thead><tr><th>Ngày</th><th>Hình thức</th><th>Đợt</th><th>Phiếu xuất</th><th class="num">MT xuất</th><th class="num">BDMT xuất</th><th>Phiếu nhập</th><th class="num">MT nhập</th><th class="num">BDMT nhập</th><th class="num">Chênh lệch</th><th class="num">Phiếu CL</th><th>Trạng thái</th></tr></thead><tbody>
        ${rows.slice(0, 1000).map(r => { const p = r.x || r.n; return `<tr class="click" data-id="${esc(p.id)}"><td>${dVN(p.ngay)}</td><td>${esc(p.hinhThuc)}</td><td>${esc(p.dot || '')}</td>
          <td>${r.x ? `${esc(r.x.kho)}<br><span class="muted">${esc(r.x.soCT || '')}</span>` : '—'}</td><td class="num">${r.x ? f2(r.x.mt) : ''}</td><td class="num">${r.bdX == null ? '' : f2(r.bdX)}</td>
          <td>${r.n ? esc(r.n.kho) : '—'}</td><td class="num">${r.n ? f2(r.n.mt) : ''}</td><td class="num">${r.bdN == null ? '' : f2(r.bdN)}</td><td class="num">${r.chenh == null ? '' : f2(r.chenh)}</td><td class="num">${r.cl ? f2(r.clBdmt) : ''}</td>
          <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : lkXau(r.status) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[r.status]}</span>${r.ghiChu.length ? `<br><span class="muted">${esc(r.ghiChu.join(' '))}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">Không có cặp nào.</td></tr>'}</tbody></table></div>
        ${rows.length > 1000 ? `<p class="muted">Đang hiện 1.000 / ${rows.length} dòng; lọc hoặc xuất Excel để xem đủ.</p>` : ''}`;
    } else {
      const hs = htMuonList(), rows = lkSoSanh(), tk = a => a.filter(r => r.dt).reduce((t, r) => t + (r.dt.loai === 'TT' ? 1 : -1) * r.dt.bdmt, 0);
      body = `<div class="bar-f"><button class="btn sm pri" id="lk_file">Chọn file phiếu mượn của đối tác…</button>
        ${LK.dt ? `<select id="lk_ht">${hs.map(h => `<option value="${esc(h.ma)}" ${h.ma === LK.dtHt ? 'selected' : ''}>${esc(h.ma)}${dtOfHt(h.ma) ? ' – ' + esc(dtOfHt(h.ma).ten) : ''}</option>`).join('')}</select><span class="muted">${esc(LK.dtTen)}</span><span style="flex:1"></span><button class="btn sm" data-lkx="dt">Xuất Excel</button>` : ''}</div>
        ${LK.dt ? `<p>${lkTomTat(rows)} <span class="muted">· ${rows.length} dòng · số dư theo đối tác ${f2(tk(rows))} BDMT (${LK.dt.tu ? esc(LK.dt.tu.tat) : 'đối tác'} ${tk(rows) >= 0 ? 'đang mượn' : 'cho mượn'}) · chỉ so sánh, không ghi vào sổ</span></p>
        <div class="tw"><table class="g"><thead><tr><th>Ngày</th><th>Đối tác</th><th class="num">MT</th><th class="num">BDMT</th><th>Sổ mình</th><th class="num">MT</th><th class="num">BDMT</th><th class="num">Lệch BDMT</th><th>Trạng thái</th></tr></thead><tbody>
        ${rows.map(r => { const q = r.dt || r.p; return `<tr class="${r.p ? 'click' : ''}" data-id="${r.p ? esc(r.p.id) : ''}"><td>${dVN(q.ngay)}</td><td>${r.dt ? esc(r.dt.so) : '—'}</td><td class="num">${r.dt ? f2(r.dt.mt) : ''}</td><td class="num">${r.dt ? f2(r.dt.bdmt) : ''}</td>
          <td>${r.p ? esc(r.p.soCT || r.p.id) : '—'}</td><td class="num">${r.p ? f2(r.p.mt) : ''}</td><td class="num">${r.bdM == null ? '' : f2(r.bdM)}</td><td class="num">${r.dt && r.bdM != null ? f2(r.bdM - r.dt.bdmt) : ''}</td>
          <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : 'THAP'}">${LK_ST[r.status]}</span>${r.ghiChu.length ? `<br><span class="muted">${esc(r.ghiChu.join(' '))}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">File không có phiếu.</td></tr>'}</tbody></table></div>`
        : '<div class="msg">Chọn file <b>Phiếu_muon_…json</b> do đối tác xuất (Sổ mượn → Xuất phiếu mượn). Phần mềm so từng phiếu theo mã/ngày/MT/BDMT với sổ của mình và liệt kê phiếu lệch hoặc thiếu ở một trong hai bên. Không sửa gì vào sổ; muốn nhận phiếu thì dùng Sổ mượn → Nhập phiếu mượn.</div>'}`;
    }
    return `<div class="panel"><div class="bar-f">${tab('cap', 'Cặp xuất – nhập liên kho')}${tab('dt', 'So với dữ liệu đối tác')}<span style="flex:1"></span><button class="btn sm" id="lk_thu">Chạy thử xuất – nhập…</button></div>${body}</div>`;
  },
  bind() {
    document.querySelectorAll('[data-lktab]').forEach(b => b.onclick = () => { LK.tab = b.dataset.lktab; render(); });
    const on = (id, k) => { const el = $(id); if (el) el.onchange = e => { LK[k] = e.target.value; render(); }; };
    on('#lk_kho', 'kho'); on('#lk_dot', 'dot'); on('#lk_tu', 'tu'); on('#lk_den', 'den'); on('#lk_st', 'st'); on('#lk_ht', 'dtHt');
    const t = $('#lk_thu'); if (t) t.onclick = lkThuModal; const f = $('#lk_file'); if (f) f.onclick = lkChonFileDt;
    const fx = $('#lk_fix'); if (fx) fx.onclick = () => { snapshotUndo(); const n = syncChenhLech(); if (n) { log('TU_DONG', null, `Đối chiếu liên kho: tính lại phiếu CL (${n} thay đổi)`); save(); } render(); toast(n ? `Đã tính lại phiếu chênh lệch: ${n} thay đổi.` : 'Phiếu chênh lệch đã đúng, không có thay đổi.'); };
    document.querySelectorAll('[data-lkx]').forEach(b => b.onclick = () => exportExcel('lk_' + b.dataset.lkx));
    bindRowOpen();
  },
};

// ---------- Đối chiếu phiên bản ----------
const DC = { a: '', b: 'CUR', res: null };
const TYPE = { XOA: 'Bị xoá', THEM: 'Thêm mới', SUA_SO: 'Sửa số', SUA: 'Sửa thông tin', TACH: 'Tách dòng', TACH_SUA: 'Tách dòng + sửa', GOP: 'Gộp dòng', GOP_SUA: 'Gộp dòng + sửa' };
function versionData(k) { if (k === 'CUR') return { ten: 'Dữ liệu hiện tại', phieu: S.phieu, tieuHao: S.tieuHao }; return S.snapshots.find(s => s.id === k); }
VIEWS['doi-chieu'] = {
  html() {
    const opts = [['CUR', 'Dữ liệu hiện tại'], ...S.snapshots.map(s => [s.id, `${s.ten} (${s.createdAt})`])];
    if (!DC.a && S.snapshots.length) DC.a = S.snapshots[0].id;
    const o = cur => opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const r = DC.res;
    let out = '';
    if (r) {
      const A = versionData(DC.a), B = versionData(DC.b);
      const line = (t, a, b) => `<tr><td>${t}</td><td class="num">${f2(a)}</td><td class="num">${f2(b)}</td><td class="num ${sgn(b - a)}">${f2(b - a)}</td></tr>`;
      const lr = p => `${LOAI[p.loai]} ${p.ngay} · ${esc(p.kho)} · ${esc(p.hinhThuc)} · đợt ${esc(p.dot)} · ${f2(p.loai === 'SX' ? p.klGo : p.mt)}${p.loai !== 'SX' ? ` MT / ${f2(E.effBdmt(p))} BDMT` : ' tấn gỗ'}${p.src ? ` <span class="muted">(dòng ${p.src.row})</span>` : ''}`;
      out = `<div class="panel"><header><h2>Tổng hợp</h2><span class="hint">${r.same} phiếu giống hệt · ${r.changes.length} thay đổi</span><button class="btn sm" id="dcX">Xuất Excel</button></header>
      <div class="grid2"><table class="g"><thead><tr><th></th><th class="num">${esc(A.ten)}</th><th class="num">${esc(B.ten)}</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      ${line('Tổng nhập MT', r.tA.tnMT, r.tB.tnMT)}${line('Tổng nhập BDMT', r.tA.tnBD, r.tB.tnBD)}${line('Tổng xuất MT', r.tA.xMT, r.tB.xMT)}${line('Tổng xuất BDMT', r.tA.xBD, r.tB.xBD)}${line('Tồn MT', r.tA.clMT, r.tB.clMT)}${line('Tồn BDMT', r.tA.clBD, r.tB.clBD)}</tbody></table>
      <div class="pad"><div class="msg ${r.khop ? 'ok' : 'warn'}">${r.khop ? 'Tổng ảnh hưởng của các thay đổi khớp đúng với chênh lệch tổng — không có thay đổi nào bị bỏ sót.' : 'Tổng ảnh hưởng chưa khớp chênh lệch tổng. Kiểm tra thay đổi tỷ lệ tiêu hao bên dưới.'}</div>
      <div class="kv"><span>Ảnh hưởng nhập</span><b class="num">${f2(r.imp.nMT)} MT / ${f2(r.imp.nBD)} BDMT</b><span>Ảnh hưởng xuất</span><b class="num">${f2(r.imp.xMT)} MT / ${f2(r.imp.xBD)} BDMT</b></div>
      ${r.thChanges.length ? `<div class="msg warn">Tỷ lệ tiêu hao thay đổi: ${r.thChanges.map(c => `${c.key.replace('|', ' / ')}: ${c.a == null ? 'không có' : (c.a * 100).toFixed(2) + '%'} → ${c.b == null ? 'không có' : (c.b * 100).toFixed(2) + '%'}`).join('; ')}</div>` : ''}</div></div></div>
      <div class="panel"><header><h2>Chi tiết thay đổi</h2></header><div class="tw"><table class="g compact"><thead><tr><th>Loại thay đổi</th><th>Bản trước</th><th>Bản sau</th><th>Diễn giải</th><th class="num">Ả/h nhập MT</th><th class="num">Ả/h nhập BDMT</th><th class="num">Ả/h xuất MT</th><th class="num">Ả/h xuất BDMT</th></tr></thead><tbody>
      ${r.changes.map(c => `<tr><td><span class="lv ${c.type === 'XOA' ? 'CAO' : c.type === 'THEM' || c.type.startsWith('SUA_SO') ? 'TRUNG_BINH' : 'THAP'}">${TYPE[c.type]}</span></td>
        <td class="wrap">${c.a.map(lr).join('<br>') || '—'}</td><td class="wrap">${c.b.map(lr).join('<br>') || '—'}</td><td class="wrap">${esc(c.note)}</td>
        <td class="num ${sgn(c.imp.nMT)}">${f2(c.imp.nMT)}</td><td class="num ${sgn(c.imp.nBD)}">${f2(c.imp.nBD)}</td><td class="num ${sgn(c.imp.xMT)}">${f2(c.imp.xMT)}</td><td class="num ${sgn(c.imp.xBD)}">${f2(c.imp.xBD)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Hai bản giống hệt nhau.</td></tr>'}
      </tbody></table></div></div>`;
    }
    return `<div class="panel"><header><h2>Chọn hai bản để so sánh</h2><span class="hint">Chốt số liệu tại các thời điểm cần so (VD cuối tuần, trước khi sửa lớn), rồi so hai bản bất kỳ.</span></header>
    <div class="bar-f"><label>Bản trước ${`<select id="dA">${o(DC.a)}</select>`}</label><label>Bản sau <select id="dB">${o(DC.b)}</select></label>
    <button class="btn pri" id="dRun" ${opts.length < 2 ? 'disabled' : ''}>So sánh</button><span style="flex:1"></span><button class="btn" id="dSnap" ${S.phieu.length ? '' : 'disabled'}>Chốt dữ liệu hiện tại</button></div>
    ${S.snapshots.length ? `<table class="g"><thead><tr><th>Bản chốt</th><th>Thời điểm</th><th>Nguồn</th><th class="num">Số phiếu</th><th class="num">Tồn BDMT</th><th></th></tr></thead><tbody>${S.snapshots.map(s => `<tr><td>${esc(s.ten)}</td><td>${esc(s.createdAt)}</td><td class="muted">${esc(s.source || '')}</td><td class="num">${s.phieu.filter(p => !p.deleted).length}</td><td class="num">${f2(E.sumRows(E.thNxt(E.resolve(s.phieu, s.tieuHao, cfg()).list, s.tieuHao)).clBD)}</td><td><button class="btn sm" data-use="${s.id}">Dùng làm dữ liệu chính</button> <button class="btn sm danger" data-rms="${s.id}">Xoá</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Chưa có bản chốt nào. Bấm "Chốt dữ liệu hiện tại" để tạo.</div>'}
    </div>${out}`;
  },
  bind() {
    $('#dA').onchange = e => { DC.a = e.target.value; DC.res = null; render(); };
    $('#dB').onchange = e => { DC.b = e.target.value; DC.res = null; render(); };
    $('#dRun').onclick = () => {
      if (DC.a === DC.b) return toast('Hãy chọn hai bản khác nhau.');
      const A = versionData(DC.a), B = versionData(DC.b); if (!A || !B) return;
      DC.res = E.diff(A, B, cfg()); log('DOI_CHIEU', null, `${A.ten} ↔ ${B.ten}: ${DC.res.changes.length} thay đổi`); save(); render();
    };
    $('#dSnap').onclick = () => {
      modal('Chốt dữ liệu hiện tại', `<div class="form"><label for="sn">Tên bản chốt</label><input id="sn" value="Chốt ${todayISO()}"></div>`, [{ label: 'Huỷ' }, { label: 'Chốt', cls: 'pri', fn: d => { addSnapshot(d.querySelector('#sn').value.trim() || 'Bản chốt', 'Chốt thủ công'); save(); render(); toast('Đã chốt dữ liệu.'); } }]);
    };
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
      const s = S.snapshots.find(x => x.id === b.dataset.use);
      const r = await confirmReason('Dùng bản chốt làm dữ liệu chính', `Dữ liệu hiện tại sẽ được chốt lại trước khi thay bằng "${esc(s.ten)}". Lý do:`); if (!r) return;
      snapshotUndo(); addSnapshot('Trước khi thay bằng ' + s.ten, 'Tự động');
      S.phieu = JSON.parse(JSON.stringify(s.phieu)); S.tieuHao = JSON.parse(JSON.stringify(s.tieuHao)); S.source = s.source;
      log('THAY_DU_LIEU', null, `Dùng "${s.ten}" làm dữ liệu chính — ${r}`); save(); render();
    });
    document.querySelectorAll('[data-rms]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xoá bản chốt', 'Lý do xoá:'); if (!r) return;
      const i = S.snapshots.findIndex(x => x.id === b.dataset.rms); const s = S.snapshots.splice(i, 1)[0];
      if (DC.a === s.id) DC.a = ''; if (DC.b === s.id) DC.b = 'CUR'; DC.res = null;
      log('XOA_BAN_CHOT', null, `${s.ten} — ${r}`); save(); render();
    });
    const x = $('#dcX'); if (x) x.onclick = () => exportExcel('diff');
  },
};
function addSnapshot(ten, source, data) {
  const d = data || { phieu: S.phieu, tieuHao: S.tieuHao };
  S.snapshots.unshift({ id: uid('SN'), ten, createdAt: nowStr(), source, phieu: JSON.parse(JSON.stringify(d.phieu)), tieuHao: JSON.parse(JSON.stringify(d.tieuHao)) });
  if (S.snapshots.length > 40) S.snapshots.length = 40;
}

// ---------- Nhật ký ----------
/* ===== Lập phiếu điều chỉnh âm kho (DCAM): chuyển BDMT giữa hai kho, MT không đổi ===== */
// Kho đang âm / dương BDMT theo số dư hiện tại (gợi ý – BDMT âm chỉ là dấu hiệu, người lập phải có chứng từ chứng minh cùng chênh quy đổi).
function dcamGoiY() {
  const bal = E.runningBalance(RP(), S.tieuHao), am = bal.filter(s => s.bd < -0.0005).sort((a, b) => a.bd - b.bd), duong = bal.filter(s => s.bd > 0.0005).sort((a, b) => b.bd - a.bd);
  return { am, duong, bal };
}
const dcamLoMacDinh = kho => { const ps = RP().filter(p => p.kho === kho && p.dot && E.isActive(p) && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)); return ps.length ? ps[0].dot : (loChoices().find(l => !loDong(l)) || ''); };
const dcamCtx = (mode, sigXem) => ({ mode, sigXem, daKhoa, loDong, loTonTai: lo => loChoices().includes(lo) });
// Ghi MỘT thay đổi gồm cả hai vế: lưu bền xong mới báo thành công; lỗi lưu thì trả lại đúng trạng thái trước, không để nửa chừng.
async function dcamCommit(mutate, action, ids, detail) {
  const before = S.phieu, nLog = S.log.length, seq = logSeq;
  snapshotUndo(); S.phieu = mutate(before); ids.forEach((id, i) => log(action, id, i === 0 ? detail : detail + ' (vế đối ứng)'));
  save(); const r = await saveNow();
  if (!r.ok) { S.phieu = before; S.log.splice(0, S.log.length - nLog); logSeq = seq; undo.pop(); save(); render(); }
  return r;
}
const dcamVeCu = ma => S.phieu.filter(p => E.dcamIsVe(p) && p.dcamId === ma);
const dcamForm = ma => { const vs = dcamVeCu(ma), n = vs.find(p => p.loai === 'TT'), g = vs.find(p => p.loai === 'XK'); if (!n || !g) return null;
  return { ma, ngay: n.ngay, khoNhan: n.kho, loNhan: n.dot, khoGiam: g.kho, loGiam: g.dot, kg: E.dcamKg(n.bdmt), lyDo: n.dcamLyDo || '', chungTu: n.dcamChungTu || '', chenhKg: n.dcamChenhKg, trangThai: n.deleted ? 'HUY' : (n.trangThai || 'THUC_TE') }; };
function lapPhieuDCAM(pre) {
  if (XEM_LT) { toast('Đang xem tệp lưu trữ – chỉ xem, không lập phiếu.'); return; }
  if (pre && pre.ma) { const dc = E.dcamDoiSoatCap(S.phieu, pre.ma); if (dc) { modal('Chứng từ cần đối soát', `<div class="msg err">${esc(dc)}</div>`); return; } }
  const gy = dcamGoiY(), kho = (S.danhMuc.kho || []).filter(k => k.active !== false).map(k => k.ma);
  const f0 = Object.assign({ ma: E.dcamMaMoi(), ngay: todayISO(), khoNhan: gy.am[0] ? gy.am[0].kho : '', khoGiam: gy.duong[0] ? gy.duong[0].kho : '', loNhan: '', loGiam: '', kg: gy.am[0] && gy.duong[0] ? E.dcamKg(Math.min(-gy.am[0].bd, gy.duong[0].bd)) : '', chenhKg: '', lyDo: '', chungTu: '' }, pre || {});
  if (!f0.loNhan) f0.loNhan = dcamLoMacDinh(f0.khoNhan); if (!f0.loGiam) f0.loGiam = dcamLoMacDinh(f0.khoGiam);
  const opt = (arr, v) => arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const sua = !!(pre && pre.ma), veCu0 = sua ? dcamVeCu(f0.ma) : [], daGhiSo = veCu0.some(p => !p.deleted && E.isActive(p));
  const d = modal(sua ? `Sửa phiếu điều chỉnh âm kho ${f0.ma}` : 'Lập phiếu điều chỉnh âm kho', `<div class="msg warn" style="margin-bottom:8px">Chuyển <b>BDMT</b> từ kho đang dương sang kho đang âm khi hai số dư cùng do chênh quy đổi (mưa làm MT tăng, độ khô giảm). <b>MT hai kho và tổng BDMT không đổi.</b> BDMT âm chỉ là gợi ý – chỉ ghi sổ phần đã có chứng từ xác nhận.</div>
  <div class="form" style="display:grid;grid-template-columns:150px 1fr 150px 1fr;gap:6px 10px;align-items:center">
    <label for="dc_ngay">Ngày ghi sổ</label><input type="date" id="dc_ngay" value="${esc(f0.ngay)}"><label for="dc_kg">Số kg khô điều chỉnh</label><input id="dc_kg" inputmode="decimal" value="${esc(f0.kg)}" placeholder="VD 5000">
    <label for="dc_kn">Kho nhận (đang âm BDMT)</label><select id="dc_kn"><option value=""></option>${opt(kho, f0.khoNhan)}</select><label for="dc_kg2">Kho giảm (đang dương BDMT)</label><select id="dc_kg2"><option value=""></option>${opt(kho, f0.khoGiam)}</select>
    <label for="dc_ln">Lô vế nhận</label><select id="dc_ln">${opt(loChoices(), f0.loNhan)}</select><label for="dc_lg">Lô vế giảm</label><select id="dc_lg">${opt(loChoices(), f0.loGiam)}</select>
    <label for="dc_cx">Chênh đã xác nhận (kg khô)</label><input id="dc_cx" inputmode="decimal" value="${esc(f0.chenhKg == null ? '' : f0.chenhKg)}" placeholder="để trống = tối đa theo số dư"><label for="dc_ct">Chứng từ tham chiếu</label><input id="dc_ct" value="${esc(f0.chungTu)}" placeholder="biên bản / phiếu giám định…">
    <label for="dc_ly">Lý do</label><input id="dc_ly" style="grid-column:2/5" value="${esc(f0.lyDo)}" placeholder="VD: mưa làm tăng MT, độ khô giảm"></div>
  <div id="dc_pre" style="margin-top:10px"></div><label style="display:none" id="dc_xnw"><input type="checkbox" id="dc_xn"> Đã xem bảng số dư cập nhật ở trên và xác nhận ghi sổ</label>`, []);
  d.style.width = 'min(920px,96vw)';
  let shown = null;   // chữ ký bảng đã hiển thị cho người dùng
  const get = () => ({ ma: f0.ma, ngay: $('#dc_ngay').value, khoNhan: $('#dc_kn').value, khoGiam: $('#dc_kg2').value, loNhan: $('#dc_ln').value, loGiam: $('#dc_lg').value, kg: $('#dc_kg').value.trim(), chenhKg: $('#dc_cx').value.trim(), lyDo: $('#dc_ly').value.trim(), chungTu: $('#dc_ct').value.trim() });
  const gk = n => f2(E.dcamKg(n)).replace(/\.00$/, '');
  const preview = (them) => { const f = get(), k = E.dcamKiemTra(RP(), S.tieuHao, f, dcamCtx('GHI_SO')); shown = k.sig;
    const row = (t, x, lo) => `<tr><td><b>${t}</b> ${esc(x.kho || '—')}${lo ? ' / lô ' + esc(lo) : ''}</td><td class="num">${f4(E.dcamKg(x.truoc))}</td><td class="num ${x.dc < 0 ? 'neg' : ''}">${x.dc > 0 ? '+' : ''}${f4(E.dcamKg(x.dc))}</td><td class="num ${x.sau < -1e-9 ? 'neg' : ''}"><b>${f4(E.dcamKg(x.sau))}</b></td><td class="num">${f4(x.mtTruoc * 1000)}</td><td class="num">${f4(x.mtSau * 1000)}</td></tr>`;
    $('#dc_pre').innerHTML = `<table class="g compact"><thead><tr><th>Kho</th><th class="num">BDMT trước (kg khô)</th><th class="num">Điều chỉnh</th><th class="num">BDMT sau</th><th class="num">MT trước (kg)</th><th class="num">MT sau (kg)</th></tr></thead><tbody>${row('Nhận', k.nhanLo, f.loNhan)}${row('Giảm', k.giamLo, f.loGiam)}<tr><td colspan="6" class="muted">Tổng toàn kho (đối chiếu – số dư kiểm tra tính theo từng lô ở trên)</td></tr>${row('Tổng kho', k.nhan)}${row('Tổng kho', k.giam)}</tbody><tfoot><tr><td>Tổng BDMT hai kho</td><td class="num">${f4(E.dcamKg(k.nhan.truoc + k.giam.truoc))}</td><td class="num">${f4(E.dcamKg(k.nhan.dc + k.giam.dc))}</td><td class="num">${f4(E.dcamKg(k.nhan.sau + k.giam.sau))}</td><td colspan="2" class="muted">MT không đổi</td></tr></tfoot></table>`
      + k.errs.map(e => e.msg).concat((them || []).filter(m => !k.errs.some(e => e.msg === m))).map(m => `<div class="msg err" style="margin-top:6px">${esc(m)}</div>`).join('') + k.warns.map(w => `<div class="msg warn" style="margin-top:6px">${esc(w)}</div>`).join('') + k.review.map(w => `<div class="msg" style="margin-top:6px">Cần xem xét: ${esc(w)}</div>`).join('');
    return k; };
  const redo = () => { $('#dc_xnw').style.display = 'none'; $('#dc_xn').checked = false; preview(); };
  ['dc_ngay', 'dc_kn', 'dc_kg2', 'dc_ln', 'dc_lg', 'dc_kg', 'dc_cx', 'dc_ct', 'dc_ly'].forEach(i => $('#' + i).addEventListener(i === 'dc_kg' || i === 'dc_cx' || i === 'dc_ct' || i === 'dc_ly' ? 'input' : 'change', redo));
  $('#dc_kn').addEventListener('change', () => { $('#dc_ln').value = dcamLoMacDinh($('#dc_kn').value) || $('#dc_ln').value; redo(); });
  $('#dc_kg2').addEventListener('change', () => { $('#dc_lg').value = dcamLoMacDinh($('#dc_kg2').value) || $('#dc_lg').value; redo(); });
  preview();
  const ft = d.querySelector('footer'); let busy = false;
  const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.onclick = async () => { if (busy) return; busy = true; b.disabled = true; try { await fn(); } finally { busy = false; b.disabled = false; } }; ft.appendChild(b); return b; };
  btn('Đóng', '', async () => d.close());
  let canXacNhan = false;   // số dư đổi sau khi xem trước → bắt buộc tick xác nhận lại
  const luu = async trangThai => {
    const f = get(), ghiSo = trangThai === 'THUC_TE', ma = f0.ma, cu = dcamVeCu(ma), meta = { by: curUser(), at: nowStr() };
    // Mọi kiểm tra bắt buộc (cặp vế, khóa sổ / lô đóng của vế cũ và mới, nháp → ghi sổ, số dư) chạy trong engine, ngay trước khi ghi
    const r = E.dcamGhiAnToan(S.phieu, RP(), S.tieuHao, f, ma, trangThai, meta, dcamCtx(ghiSo ? 'GHI_SO' : 'NHAP', ghiSo ? shown : undefined));
    if (!r.ok) { const doi = r.errs.some(m => /Số dư hai kho đã thay đổi/.test(m)); preview(r.errs); if (doi) { canXacNhan = true; $('#dc_xnw').style.display = ''; $('#dc_xn').checked = false; toast('Số dư hai kho đã đổi – xem bảng cập nhật rồi tick xác nhận lại.'); } else toast('Chưa lưu: ' + r.errs[0]); return; }
    if (ghiSo) {
      const k = r.kq;
      if (canXacNhan && !$('#dc_xn').checked) { toast('Hãy tick xác nhận đã xem bảng số dư cập nhật.'); return; }
      if (k.review.length && !$('#dc_xn').checked) { $('#dc_xnw').style.display = ''; toast('Có mục cần xem xét (chênh lệch đã xử lý / chốt kho / kết quả lô) – đọc rồi tick xác nhận để ghi sổ.'); return; }
    }
    const key = v => JSON.stringify(['ngay', 'kho', 'dot', 'loai', 'bdmt', 'trangThai', 'dcamLyDo', 'dcamChungTu', 'dcamChenhKg', 'deleted'].map(x => v[x])), moi = r.list.filter(x => E.dcamIsVe(x) && x.dcamId === ma);
    if (cu.length === 2 && cu.every(c => moi.some(m => m.id === c.id && key(m) === key(c)))) { toast('Chứng từ ' + ma + ' đã có đúng nội dung này – không ghi thêm.'); d.close(); render(); return; }
    const k2 = r.kq, ct = `${ghiSo ? (cu.length ? 'Cập nhật ghi sổ' : 'Ghi sổ') : 'Lưu nháp'} ${ma}: ${f.khoGiam || '?'} → ${f.khoNhan || '?'} ${f2(E.dcamKg(E.dcamTan(f.kg)))} kg khô ngày ${dVN(f.ngay)}; kho nhận ${f4(E.dcamKg(k2.nhan.truoc))} → ${f4(E.dcamKg(k2.nhan.sau))}, kho giảm ${f4(E.dcamKg(k2.giam.truoc))} → ${f4(E.dcamKg(k2.giam.sau))} kg khô; lý do: ${f.lyDo}; chứng từ: ${f.chungTu}; người lập ${curUser()}`;
    const res = await dcamCommit(() => r.list, cu.length ? (ghiSo ? 'DCAM_SUA' : 'DCAM_NHAP') : (ghiSo ? 'DCAM_GHI' : 'DCAM_NHAP'), [E.dcamIdN(ma), E.dcamIdG(ma)], ct);
    if (!res.ok) { toastLong('Chưa lưu được phiếu điều chỉnh: ' + res.error + '. Dữ liệu giữ nguyên như trước; thử lại (cùng mã chứng từ nên không tạo bản thứ hai).', 'warn'); return; }
    toast(ghiSo ? `Đã ghi sổ ${ma} (2 vế) và lưu dữ liệu.` : `Đã lưu nháp ${ma} – nháp chưa ảnh hưởng tồn kho.`); d.close(); render();
  };
  if (!daGhiSo) btn('Lưu nháp', '', () => luu('NHAP')); // chứng từ đã ghi sổ không đưa về nháp
  btn(daGhiSo ? 'Cập nhật chứng từ' : 'Ghi sổ', 'pri', () => luu('THUC_TE'));
}
async function huyDCAM(ma) {
  const meta0 = { by: curUser(), at: nowStr() }, ctx = { daKhoa, loDong };
  const t = E.dcamHuyAnToan(S.phieu, ma, 'kiểm tra', meta0, ctx);   // kiểm cặp vế + khóa sổ / lô đóng của CẢ HAI vế trước khi hỏi lý do
  if (!t.ok && !t.errs.every(e => /lý do hủy/.test(e))) { modal('Không hủy được chứng từ ' + ma, t.errs.map(e => `<div class="msg err">${esc(e)}</div>`).join('')); return; }
  const lyDo = await confirmReason('Hủy phiếu điều chỉnh âm kho ' + ma, 'Hủy cả hai vế. Lý do hủy:'); if (!lyDo) return;
  const r = E.dcamHuyAnToan(S.phieu, ma, lyDo, { by: curUser(), at: nowStr() }, ctx);   // kiểm lại ngay trước khi ghi
  if (!r.ok) { modal('Không hủy được chứng từ ' + ma, r.errs.map(e => `<div class="msg err">${esc(e)}</div>`).join('')); return; }
  if (r.khongDoi) { toast('Chứng từ ' + ma + ' đã hủy trước đó.'); return; }
  const res = await dcamCommit(() => r.list, 'DCAM_HUY', [E.dcamIdN(ma), E.dcamIdG(ma)], `Hủy ${ma} (người hủy ${curUser()}): ${lyDo}`);
  if (!res.ok) { toastLong('Chưa hủy được: ' + res.error + '. Dữ liệu giữ nguyên.', 'warn'); return; }
  toast('Đã hủy ' + ma + ' (cả hai vế).'); render();
}
function dcamNutLap(kho) { return `<button class="btn sm" data-dcam="${esc(kho || '')}" title="Chuyển BDMT giữa hai kho khi cùng một chênh quy đổi">Lập phiếu điều chỉnh âm kho</button>`; }
function bindDcam() {
  document.querySelectorAll('[data-dcam]').forEach(b => b.onclick = e => { e.stopPropagation(); const k = b.dataset.dcam; lapPhieuDCAM(k ? { khoNhan: k, khoGiam: '', loNhan: '', loGiam: '', kg: '' } : null); });
  document.querySelectorAll('[data-dcam-sua]').forEach(b => b.onclick = () => { const f = dcamForm(b.dataset.dcamSua); if (f) lapPhieuDCAM(f); else modal('Chứng từ cần đối soát', `<div class="msg err">Chứng từ ${esc(b.dataset.dcamSua)} không còn đủ hai vế – cần đối soát, đã dừng thao tác.</div>`); });
  document.querySelectorAll('[data-dcam-huy]').forEach(b => b.onclick = () => huyDCAM(b.dataset.dcamHuy));
}
VIEWS['dcam'] = {
  html() {
    const gy = dcamGoiY(), ds = E.dcamDanhSach(S.phieu), TT = { THUC_TE: 'Đã ghi sổ', NHAP: 'Nháp' };
    return `<div class="panel"><header><h2>Điều chỉnh âm kho giữa hai kho</h2><span class="hint">Chuyển BDMT giữa hai kho khi cùng một chênh quy đổi · MT và tổng BDMT không đổi · luôn gồm đúng 2 vế</span><span style="flex:1"></span>${dcamNutLap('')}</header>
    <div class="tw"><table class="g compact"><thead><tr><th>Kho</th><th class="num">BDMT hiện tại (kg khô)</th><th class="num">MT hiện tại (kg)</th><th>Gợi ý</th></tr></thead><tbody>
    ${gy.bal.map(s => `<tr><td><b>${esc(s.kho)}</b></td><td class="num ${s.bd < -0.0005 ? 'neg' : ''}">${f4(s.bd * 1000)}</td><td class="num ${s.mt < -0.0005 ? 'neg' : ''}">${f4(s.mt * 1000)}</td><td>${s.bd < -0.0005 ? 'BDMT âm – ' + dcamNutLap(s.kho) : s.mt < -0.0005 ? '<span class="muted">MT âm – điều chỉnh BDMT không sửa được</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có dữ liệu</td></tr>'}</tbody></table></div></div>
    <div class="panel"><header><h2>Chứng từ điều chỉnh (${ds.length})</h2></header><div class="tw"><table class="g"><thead><tr><th>Mã chứng từ</th><th>Ngày</th><th>Kho giảm → Kho nhận</th><th>Lô giảm / nhận</th><th class="num">Kg khô</th><th>Chứng từ gốc</th><th>Lý do</th><th>Người lập</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${ds.map(r => `<tr style="${r.huy ? 'opacity:.55;text-decoration:line-through' : ''}"><td><b>${esc(r.ma)}</b></td><td>${dVN(r.ngay)}</td><td>${esc(r.giam)} → ${esc(r.nhan)}</td><td>${esc(r.loGiam)} / ${esc(r.loNhan)}</td><td class="num">${f4(r.kg)}</td><td>${esc(r.chungTu)}</td><td class="wrap">${esc(r.lyDo)}</td><td>${esc(r.createdBy)}</td><td>${r.huy ? 'Đã hủy' : TT[r.trangThai] || esc(r.trangThai)}</td><td>${r.huy ? '' : `<button class="btn sm" data-dcam-sua="${esc(r.ma)}">Sửa</button> <button class="btn sm" data-dcam-huy="${esc(r.ma)}">Hủy</button>`}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">Chưa có phiếu điều chỉnh âm kho</td></tr>'}</tbody></table></div></div>`;
  },
  bind: bindDcam,
};

VIEWS['nhat-ky'] = {
  html() {
    return `<div class="panel"><header><h2>Nhật ký thao tác</h2><span class="hint">${S.log.length} dòng · không sửa, không xoá được</span></header>
    <div class="tw"><table class="g"><thead><tr><th>Thời điểm</th><th>Thao tác</th><th>Phiếu</th><th>Chi tiết</th></tr></thead><tbody>
    ${(() => { const PM = new Map(S.phieu.map(x => [x.id, x])); return S.log.slice(0, 1000).map(l => { const p = l.id && PM.get(l.id); return `<tr class="${p ? 'click' : ''}" data-id="${p ? p.id : ''}"><td class="muted">${esc(l.at)}</td><td>${esc(l.action)}</td><td>${p ? `${LOAI[p.loai]} ${p.ngay}` : ''}</td><td class="wrap">${esc(l.detail)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Chưa có thao tác nào.</td></tr>'; })()}
    </tbody></table></div></div>`;
  }, bind: bindRowOpen,
};

// ---------- Cài đặt ----------
VIEWS['cai-dat'] = {
  html() {
    const c = cfg(), L = lists();
    return ltPanel() + `<div class="grid2"><div class="panel"><header><h2>Quy tắc kiểm tra</h2></header><div class="pad"><div class="form">
      <label for="c_min">Độ khô tối thiểu</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_min" value="${c.doKhoMin}">
      <label for="c_max">Độ khô tối đa</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_max" value="${c.doKhoMax}">
      <label for="c_dk">Sai lệch độ khô ngầm cho phép</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="c_dk" value="${c.dkTol}">

      <label for="c_day">Lệch ngày tối đa khi ghép cặp</label><input type="text" inputmode="decimal" autocomplete="off" id="c_day" value="${c.pairDayTol}">
      <label for="c_tol">Sai số khi đối chiếu tách/gộp (MT)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_tol" value="${c.diffTol}">
      <label for="c_dkcl">Chênh độ khô xuất so với nhập lô (cảnh báo)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.001" id="c_dkcl" value="${c.dkChenhLo}">
      <label for="c_dcn">Ngưỡng tổng DC / tổng nhập lô (%)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_dcn" value="${vnIn(c.dcNguong * 100)}">
      <label for="c_mds">Dung sai tất toán mượn (BDMT)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_mds" value="${c.muonDungSai}">
      <label for="c_tdcl" hidden>Tự động phiếu chênh lệch</label><label hidden><input type="checkbox" id="c_tdcl" ${c.tuDongChenhLech === true ? 'checked' : ''}></label><input type="date" id="c_tdtn" value="${c.tuDongTuNgay || ''}" hidden>
      <label for="c_hhdm">Định mức hao hụt (% BDMT tồn / tháng)</label><input type="text" inputmode="decimal" id="c_hhdm" value="${c.haoHutDinhMuc ?? 0.3}">
      <label for="c_hhvc">Định mức hao hụt vận chuyển (% BDMT mỗi lần bốc xếp)</label><input type="text" inputmode="decimal" id="c_hhvc" value="${c.haoHutVanChuyen ?? 0}">
      <label>Hao hụt vận chuyển</label><div class="muted" style="font-size:12.5px">Lập tự động theo từng phiếu xuất: mỗi phiếu xuất chở rời kho sinh một phiếu hao hụt cùng ngày, lô và kho. Sửa hoặc xóa phiếu xuất thì phiếu hao hụt được cập nhật theo.</div>
      <label>Phiếu áp dụng định mức vận chuyển <span class="muted">(bắt buộc chọn khi định mức &gt; 0)</span></label><div>${['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH'].map(ma => `<label style="margin-right:12px"><input type="checkbox" class="c_vcht" value="${ma}" ${(c.vcHinhThuc || ['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH']).includes(ma) ? 'checked' : ''}> ${ma} – ${esc(htTen(ma))}</label>`).join('')}</div>
      <label for="c_cxa">Xuất vượt tồn</label><select id="c_cxa">${[['CANH_BAO', 'Cảnh báo – bấm Lưu lần nữa mới ghi'], ['CHAN', 'Chặn – không cho ghi'], ['KHONG', 'Không kiểm tra']].map(([v, t]) => `<option value="${v}" ${(c.xuatVuot || (c.chanXuatAm === false ? 'KHONG' : 'CANH_BAO')) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label for="c_clc">Chặn ghi sổ khi lỗi mức Cao</label><label><input type="checkbox" id="c_clc" ${c.chanLoiCao !== false ? 'checked' : ''}> Độ khô ngoài khoảng, thiếu tỷ lệ tiêu hao… (tắt khi đang chuyển dữ liệu cũ)</label>
      <label for="c_tl">Hàng tồn lâu (ngày)</label><input type="text" inputmode="decimal" autocomplete="off" step="1" id="c_tl" value="${c.tonLauNgay}">
      <div class="full muted" style="font-size:12.5px">Kho nhà máy: <b>${esc(c.khoNhaMay)}</b> · Kho xuất bán: <b>${esc((c.khoXuatBan || [c.khoTrungChuyen]).join(', '))}</b> · TTXB: <b>${esc(c.ttxbCodes.join(', ') || '—')}</b> · Cần phiếu đối ứng: <b>${esc(c.noiBo.join(', ') || '—')}</b>. Thay đổi ở mục <a href="#danh-muc">Danh mục</a>.</div>
      <div class="full"><button class="btn pri" id="c_save">Lưu quy tắc</button></div></div></div></div>
      <div class="panel"><header><h2>Sao lưu và khôi phục</h2></header><div class="pad">
        ${NATIVE ? `<p>Dữ liệu lưu trong file SQLite trên máy, tự sao lưu mỗi ngày (giữ 60 bản) và giữ riêng một bản chốt cho từng năm. File <b>.json</b> dùng để chuyển dữ liệu sang máy khác hoặc từ bản HTML cũ.</p>`
        : `<p>Dữ liệu nằm trong trình duyệt của máy này. Nên sao lưu ra file sau mỗi lần cập nhật để chuyển máy hoặc phòng khi xoá lịch sử trình duyệt.</p>`}
        <p><button class="btn pri" id="c_bk">Sao lưu ra file (.json)</button> <button class="btn" id="c_rs">Khôi phục từ file</button></p>
        <p><button class="btn" id="c_exj">Xuất dữ liệu trao đổi (JSON)…</button> <button class="btn" id="c_imj">Nhập dữ liệu trao đổi (JSON)…</button></p>
        <p><button class="btn" id="c_undo">Hoàn tác thao tác gần nhất (Ctrl+Z)</button></p>
        <details><summary>Chuyển số liệu từ file kho Excel cũ (dùng một lần khi bắt đầu)</summary>
        <p class="muted">Đọc file theo dõi kho cũ (sheet NL_NHAPTT, NL_NHAPSX, NL_XUATKHO, Nhaplieu_tieuhao) để lấy số liệu từ đầu năm làm nền. Sau đó chỉ nhập phiếu cân và nhập thủ công.</p>
        <button class="btn" id="c_kho">Chọn file kho cũ</button></details>
        <details><summary>Xoá toàn bộ dữ liệu trên máy này</summary><p class="muted">Nên sao lưu trước.</p><button class="btn danger" id="c_reset">Xoá toàn bộ</button></details>
      </div></div></div>
      ${NATIVE ? `<div class="panel"><header><h2>Thư mục lưu dữ liệu</h2></header><div class="pad">
        <p>Đang dùng: <b id="d_cur">…</b></p>
        <p class="muted" style="font-size:12.5px">Chọn thư mục khác: nếu thư mục đó chưa có dữ liệu, app sẽ chép dữ liệu, chứng thư, tệp lưu trữ lô và bản sao lưu hiện tại sang rồi khởi động lại. Nếu đã có <b>kho.sqlite</b>, app chỉ chuyển sang dùng dữ liệu trong thư mục đó, không ghi đè.</p>
        <p><button class="btn pri" id="d_choose">Đổi thư mục…</button> <button class="btn" id="d_reset">Dùng thư mục mặc định</button></p>
      </div></div>` : ''}
      ${NATIVE ? `<div class="panel"><header><h2>Dữ liệu trên máy</h2><button class="btn sm" id="n_open">Mở thư mục dữ liệu</button><button class="btn sm" id="n_bk">Sao lưu ngay</button></header>
        <div class="pad"><div class="kv" id="n_info"><span>File dữ liệu</span><span class="muted">…</span></div></div>
        <div class="bar-f"><label>Bản sao lưu <select id="n_sel" style="min-width:min(560px,60vw)"><option>Đang tải…</option></select></label><button class="btn sm pri" id="n_rb">Khôi phục bản đã chọn</button><span class="muted" id="n_cnt"></span></div></div>` : ''}
      ${gbcCaiDatHtml()}
      <div class="panel"><header><h2>Người dùng</h2><span class="hint">3 người dùng; người tạo phiếu không được tự duyệt</span></header><div class="pad"><div class="form">
        ${[0, 1, 2].map(i => `<label for="us_${i}">Người dùng ${i + 1}</label><input id="us_${i}" value="${esc((S.users || [])[i] ? S.users[i].ten : '')}">`).join('')}
        <div class="full"><button class="btn pri" id="us_save">Lưu người dùng</button></div></div></div></div>
      <div class="grid2"><div class="panel"><header><h2>Thông tin đơn vị trên báo cáo</h2></header><div class="pad"><div class="form">
        ${CO_FIELDS.map(([k, t]) => `<label for="co_${k}">${t}</label><input id="co_${k}" value="${esc(company()[k])}">`).join('')}
        <div class="full"><button class="btn pri" id="co_save">Lưu thông tin</button></div></div></div></div>
      <div class="panel"><header><h2>Cách tính độ khô theo kho</h2></header><div class="pad">
        <p>${S.danhMuc.kho.filter(k => k.active).map(k => `<b>${esc(k.ma)}</b>: ${DK_TEN[k.dkMethod || 'BQ_TT']}`).join(' · ')} — đổi ở <a href="#danh-muc">Danh mục kho</a>.</p>
        <p class="muted">Phiếu mới tự theo cách tính của kho. Phiếu đã có (kể cả số liệu chuyển từ file cũ) giữ nguyên cho đến khi bạn áp dụng.</p>
        <button class="btn" id="c_fifo">Áp dụng cách tính độ khô cho phiếu đã có…</button> <button class="btn" id="c_tinhlai">↻ Tính lại phiếu chênh lệch</button> <button class="btn" id="c_donxoa" title="Xóa hẳn các phiếu đã xóa mềm">Dọn phiếu đã xóa…</button></div></div></div>
`;
  },
  bind() {
    ltBind();
    $('#c_save').onclick = () => {
      const n = s => E.toNum($(s).value);
      const vcRate = E.toNum($('#c_hhvc').value) || 0, vcHt = [...document.querySelectorAll('.c_vcht:checked')].map(e => e.value), vcCd = 'TU_DONG';
      if (vcRate > 0 && !vcHt.length) { toast('Chọn ít nhất một hình thức phiếu áp dụng định mức hao hụt vận chuyển.'); return; }
      S.cfg = Object.assign({}, S.cfg, { doKhoMin: n('#c_min'), doKhoMax: n('#c_max'), dkTol: n('#c_dk'), pairDayTol: n('#c_day'), diffTol: n('#c_tol'), dkChenhLo: n('#c_dkcl'), dcNguong: (n('#c_dcn') || 0) / 100, muonDungSai: n('#c_mds'), tonLauNgay: n('#c_tl'), chanLoiCao: $('#c_clc').checked, xuatVuot: $('#c_cxa').value, haoHutDinhMuc: E.toNum($('#c_hhdm').value) ?? 0.3, haoHutVanChuyen: E.toNum($('#c_hhvc').value) ?? 0, vcCheDo: vcCd, vcHinhThuc: vcHt, tuDongChenhLech: $('#c_tdcl').checked, tuDongTuNgay: $('#c_tdtn').value || todayISO() });
      log('CAU_HINH', null, JSON.stringify(S.cfg)); save(); render(); toast('Đã lưu quy tắc.');
    };
    gbcCaiDatBind();
    $('#c_bk').onclick = backup;
    $('#c_rs').onclick = () => $('#fRestore').click();
    $('#c_undo').onclick = doUndo;
    $('#c_exj').onclick = exportExchange;
    $('#c_imj').onclick = () => $('#fExch').click();
    $('#c_kho').onclick = () => $('#fKho').click();
    $('#us_save').onclick = () => { S.users = [0, 1, 2].map(i => $('#us_' + i).value.trim()).filter(Boolean).map(ten => ({ ten })); if (!S.users.some(u => u.ten === S.currentUser)) S.currentUser = (S.users[0] || {}).ten; log('CAU_HINH', null, 'Người dùng: ' + S.users.map(u => u.ten).join(', ')); save(); render(); toast('Đã lưu người dùng.'); };
    $('#co_save').onclick = () => { S.company = Object.assign({}, S.company); CO_FIELDS.forEach(([k]) => (S.company[k] = $('#co_' + k).value.trim())); log('CAU_HINH', null, 'Thông tin đơn vị'); save(); brand(); render(); toast('Đã lưu thông tin đơn vị.'); };
    { const ct = $('#c_tinhlai'); if (ct) ct.onclick = () => tinhLaiChenhLech(); }
    { const cx = $('#c_donxoa'); if (cx) cx.onclick = async () => { const n = S.phieu.filter(p => p.deleted).length; if (!n) return toast('Không có phiếu đã xóa.'); const r = await confirmReason('Dọn phiếu đã xóa', `Xóa hẳn ${n} phiếu đã xóa (xóa mềm) khỏi dữ liệu – không khôi phục lại được từ trong phần mềm (nhật ký thao tác vẫn giữ). Nên sao lưu ra file trước. Lý do:`); if (!r) return; S.phieu = S.phieu.filter(p => !p.deleted || (p.chotKho && /^Chốt kho:/.test(p.deletedReason || ''))); log('DON_PHIEU_XOA', null, `Xóa hẳn ${n} phiếu đã xóa: ${r}`); dataVer++; resolvedCache = null; issuesCache = null; save(); render(); toast(`Đã dọn ${n} phiếu đã xóa.`); }; }
    $('#c_fifo').onclick = () => convertFifo();
    if (NATIVE) loadNativePanel();
    $('#c_reset').onclick = async () => {
      const r = await confirmReason('Xoá toàn bộ dữ liệu', 'Thao tác không hoàn tác được. Gõ lý do để xác nhận:'); if (!r) return;
      S = { phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, source: null, theme: S.theme, canXe: [], canMap: {} };
      log('XOA_TOAN_BO', null, r); save(); render();
    };
  },
};



// ---------- Cân đối kho và trung chuyển ----------
const CD_ST = { CHUA_XB: ['THAP', 'Chưa có XB'], KHOP: ['', 'Khớp'], CHUA_TAO: ['TRUNG_BINH', 'Còn lệch, chưa cân đối'], DA_TAO: ['', 'Đã cân đối'] };
const CD = { tab: 'kho', kho: '', tu: '', den: '', showDone: false, selN: new Set(), selX: new Set(), dot: '', selT: new Set(), selD: new Set(), selM: new Set(), selG: new Set(), selR: new Set(), dt: '', openCd: '' };
function clearCanDoiMarks(p) {
  if (p.nguon === 'CDXB' && p.cdxbPhieuIds) S.phieu.forEach(q => { if (q.canDoiId === p.id || (p.pairId && q.canDoiId === p.pairId)) delete q.canDoiId; });
  if (p.nguon === 'CDTC' && p.cdtcPairIds) S.phieu.forEach(q => { if (q.canDoiTcId === p.id) delete q.canDoiTcId; });
}
VIEWS['can-doi'] = {
  html() {
    const c = cfg(), list = RP();
    const tabs = `<div class="tabs">${[['kho', 'Xuất bán (theo tàu)'], ['ds', 'Phiếu cân đối đã ghi']].map(([k, t]) => `<a href="#can-doi" data-tab="${k}" class="${CD.tab === k ? 'on' : ''}">${t}</a>`).join('')}</div>`;
    const sumBD = a => a.reduce((s, p) => s + (E.effBdmt(p) || 0), 0), sumMT = a => a.reduce((s, p) => s + (p.mt || 0), 0);
    const tblP = (title, arr, set, tag) => `<div class="panel"><header><h2>${title}</h2><span class="hint">${arr.filter(p => set.has(p.id)).length}/${arr.length} chọn</span><button class="btn sm" data-all="${tag}">Chọn hết</button><button class="btn sm" data-none="${tag}">Bỏ chọn</button></header>
      <div class="tw" style="max-height:46vh"><table class="g compact nostick"><thead><tr><th></th><th>Ngày</th><th>Hình thức</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
      ${arr.slice(0, CD.lim || 400).map(p => `<tr class="${p.canDoiId ? 'plan' : ''}"><td><input type="checkbox" class="cdk" data-tag="${tag}" data-id="${p.id}" ${set.has(p.id) ? 'checked' : ''} ${p.canDoiId ? 'disabled title="Đã cân đối"' : ''}></td><td>${dVN(p.ngay)}</td><td>${esc(p.hinhThuc)}</td><td>${esc(p.dot)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(E.effBdmt(p))}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Không có phiếu.</td></tr>'}
      ${arr.length > (CD.lim || 400) ? `<tr><td colspan="7" class="muted" style="white-space:normal">Đang hiện ${CD.lim || 400} / ${arr.length} phiếu cũ nhất – lọc Từ / đến ngày để thu hẹp ("Chọn hết" chọn cả phiếu chưa hiện).</td></tr>` : ''}
      </tbody><tfoot><tr><td></td><td colspan="3">Cộng phiếu chọn</td><td class="num">${f2(sumMT(arr.filter(p => set.has(p.id))))}</td><td></td><td class="num">${f2(sumBD(arr.filter(p => set.has(p.id))))}</td></tr></tfoot></table></div></div>`;
    if (CD.tab === 'kho') {
      const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
      if (!CD.kho || !khos.includes(CD.kho)) CD.kho = (c.khoXuatBan && c.khoXuatBan[0]) || khos[0] || '';
      const autoTu = '9999';
      const inR = p => p.kho === CD.kho && E.isActive(p) && !p.tuDong && p.ngay < autoTu && (!CD.tu || p.ngay >= CD.tu) && (!CD.den || p.ngay <= CD.den) && !['CDXB', 'DGL', 'TON_DAU', 'CHUYEN_LO', 'KQL'].includes(p.hinhThuc) && p.loai !== 'SX' && (CD.showDone || !p.canDoiId);
      const nh = list.filter(p => inR(p) && p.loai === 'TT').sort((a, b) => a.ngay.localeCompare(b.ngay)), xu = list.filter(p => inR(p) && p.loai === 'XK').sort((a, b) => a.ngay.localeCompare(b.ngay));
      const sn = nh.filter(p => CD.selN.has(p.id)), sx = xu.filter(p => CD.selX.has(p.id)), sxb = sx.filter(p => p.hinhThuc === 'XB');
      const nBD = sumBD(sn), xBD = sumBD(sx), remain = nBD - xBD, base = sxb.length ? sxb : sx, dkXB = sumMT(base) > 0 ? sumBD(base) / sumMT(base) : null;
      return tabs + `<div class="panel"><div class="bar-f"><label>Kho <select id="cd_kho">${khos.map(k => `<option ${k === CD.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
        <label>Từ <input type="date" id="cd_tu" value="${CD.tu}"></label><label>đến <input type="date" id="cd_den" value="${CD.den}"></label>
        <label><input type="checkbox" id="cd_done" ${CD.showDone ? 'checked' : ''}> Hiện phiếu đã cân đối</label></div>
        ${true ? `<div class="msg ok" style="margin:10px 16px 0">Kho <b>${esc(CD.kho)}</b> cân đối <b>theo tàu</b>: sau mỗi tàu chọn các phiếu nhập và xuất bán của tàu – phiếu cân đối đưa kho về 0 cả <b>BDMT</b> (chuyển phần chênh về kho nhà máy theo độ khô xuất bán) và <b>MT</b> (phần MT còn lại do chênh cân – giám định ghi phiếu cân bằng MT tại kho). Phiếu tự động không chọn được ở đây.</div>` : ''}
        ${autoTu !== '9999' ? `<div class="msg warn" style="margin:10px 16px 0">Từ ngày <b>${dVN(autoTu)}</b> chênh lệch được xử lý bằng <b>phiếu tự động</b> (chênh lệch trung chuyển / trao đổi / trả mượn, cân bằng độ khô khi xuất bán) – màn hình này chỉ cân đối phiếu <b>trước ngày ${dVN(autoTu)}</b> để không tính hai lần. Phiếu tự động không chọn được ở đây.</div>` : ''}
        <div class="pad muted" style="font-size:12.5px">Chọn các phiếu nhập và xuất của kho cần cân đối (VD hàng đưa ra cảng cho một tàu và các phiếu XB của tàu đó). <b>Còn lệch = BDMT nhập chọn − BDMT xuất chọn</b>; phiếu cân đối chuyển phần chênh về kho nhà máy <b>${esc(c.khoNhaMay)}</b>, lượng tươi = BDMT ÷ độ khô xuất bán bình quân của các phiếu XB được chọn. Phiếu đã đưa vào một lần cân đối sẽ không được chọn lại.</div></div>
      <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div><small>Nhập chọn</small><strong>${f2(nBD)}</strong><em>BDMT · ${sn.length} phiếu</em></div><div><small>Xuất chọn</small><strong>${f2(xBD)}</strong><em>BDMT · ${sx.length} phiếu (${sxb.length} XB)</em></div>
        <div><small>Còn lệch</small><strong class="${sgn(remain)}">${f2(remain)}</strong><em>BDMT · quy đổi ${dkXB ? f2(remain / dkXB) : '—'} MT</em></div><div><small>Độ khô xuất bán</small><strong>${f4(dkXB)}</strong><em>${(sn.length || sx.length) && Math.abs(remain) < 0.005 ? `<button class="btn sm pri" id="cd_khop">Đánh dấu đã khớp</button>` : `<button class="btn sm pri" id="cd_go" ${(sn.length || sx.length) && dkXB && CD.kho !== c.khoNhaMay ? '' : 'disabled'}>Ghi phiếu cân đối</button>`}</em></div></div>
      <div class="grid2">${tblP('Phiếu nhập kho ' + esc(CD.kho), nh, CD.selN, 'N')}${tblP('Phiếu xuất kho ' + esc(CD.kho), xu, CD.selX, 'X')}</div>`;
    }
    const ds = S.phieu.filter(p => !p.deleted && !p.canBang && ((p.nguon === 'CDXB' && p.loai === 'XK') || p.nguon === 'CDTC' || p.nguon === 'CDTD' || (p.nguon === 'DGL' && p.dglRole === 'MAIN'))).sort((a, b) => b.ngay.localeCompare(a.ngay));
    const RR = new Map(RP().map(p => [p.id, p]));
    const thanhPhan = p => S.phieu.filter(q => !q.deleted && (q.canDoiId === p.id || q.canDoiTcId === p.id || (p.pairId && q.canDoiId === p.pairId))).map(q => RR.get(q.id) || q).sort((a, b) => a.loai.localeCompare(b.loai) || a.ngay.localeCompare(b.ngay));
    const ctRow = (key, ps, note) => CD.openCd === key ? `<tr><td colspan="10" style="background:var(--head);padding:10px 14px">${note ? `<div class="muted" style="margin-bottom:6px">${note}</div>` : ''}${ps.length ? `<table class="g compact nostick"><thead><tr><th>Ngày</th><th>Loại</th><th>Kho</th><th>Hình thức</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th></th></tr></thead><tbody>${ps.map(q => `<tr><td>${dVN(q.ngay)}</td><td>${q.loai === 'XK' ? 'Xuất' : q.loai === 'SX' ? 'Nhập SX' : 'Nhập'}</td><td>${esc(q.kho)}</td><td>${esc(q.hinhThuc)}</td><td>${esc(q.dot)}</td><td class="num">${f2(q.mt)}</td><td class="num">${f4(q.doKho)}</td><td class="num">${f2(E.effBdmt(q))}</td><td><button class="btn sm" data-open="${q.id}">Mở</button></td></tr>`).join('')}<tr class="sub"><td colspan="5">Cộng nhập</td><td class="num">${f2(ps.filter(q => q.loai !== 'XK').reduce((a, q) => a + (q.mt || 0), 0))}</td><td></td><td class="num">${f2(ps.filter(q => q.loai !== 'XK').reduce((a, q) => a + (E.effBdmt(q) || 0), 0))}</td><td></td></tr><tr class="sub"><td colspan="5">Cộng xuất</td><td class="num">${f2(ps.filter(q => q.loai === 'XK').reduce((a, q) => a + (q.mt || 0), 0))}</td><td></td><td class="num">${f2(ps.filter(q => q.loai === 'XK').reduce((a, q) => a + (E.effBdmt(q) || 0), 0))}</td><td></td></tr></tbody></table>` : '<span class="muted">Không có phiếu thành phần (phiếu cân đối kho định kỳ tính trên tồn của kho).</span>'}</td></tr>` : '';
    const pm = new Map(S.phieu.map(p => [p.id, p]));
    const canBS = S.phieu.some(x => !x.deleted && x.nguon === 'CDXB' && x.loai === 'XK' && x.cdxbKho && cbMode(x.cdxbKho) === 'TAU' && !x.canBang && !S.phieu.some(q => !q.deleted && q.cdxbMain === x.id));
    return tabs + `${canBS ? `<div class="msg warn" style="margin-bottom:10px">Có phiếu cân đối kho (theo tàu) lập trước bản 2.11 chưa đưa MT của kho về 0. <button class="btn sm pri" id="cd_bsmt">Bổ sung phiếu cân bằng MT</button></div>` : ''}<div class="panel"><table class="g compact"><thead><tr><th>Ngày</th><th>Loại</th><th>Kho</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th class="num">Số phiếu đưa vào</th><th>Trạng thái</th><th>Diễn giải</th><th></th></tr></thead><tbody>
      ${ds.map(p => `<tr><td>${dVN(p.ngay)}</td><td>${p.nguon === 'CDXB' ? 'Cân đối xuất bán' : p.nguon === 'CDTC' ? (p.cdtcMuonIds ? 'Cân đối trả mượn' : 'Cân đối trung chuyển') : p.nguon === 'CDTD' ? 'Cân đối trao đổi' + (p.doiTac ? ' ' + esc(p.doiTac) : '') : 'Cân đối kho định kỳ'}</td><td>${esc(p.kho)}${p.nguon === 'CDXB' ? ' → ' + esc((pm.get(p.pairId) || {}).kho || '') : ''}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(p.bdmt)}</td><td class="num">${S.phieu.filter(q => !q.deleted && (q.canDoiId === p.id || q.canDoiTcId === p.id || (p.pairId && q.canDoiId === p.pairId))).length || (p.cdxbPhieuIds || p.cdtcPairIds || []).length || '—'}</td><td>${p.daHuy ? 'Đã hủy (đảo)' : ST[p.trangThai || 'THUC_TE']}</td><td class="wrap muted">${esc(p.ghiChu || '')}</td><td style="white-space:nowrap"><button class="btn sm" data-ctcd="${p.id}">${CD.openCd === p.id ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm" data-open="${p.id}">Mở</button> ${p.tuDong ? '<span class="tag">tự động</span>' : loDong(p.dot) ? '<span class="tag">lô đã đóng</span>' : `<button class="btn sm" data-suacd="${p.id}">Sửa</button> <button class="btn sm danger" data-delcd="${p.id}">Xóa</button>`}</td></tr>${ctRow(p.id, thanhPhan(p))}`).join('') || '<tr><td colspan="10" class="empty">Chưa có phiếu cân đối.</td></tr>'}
      </tbody></table></div>
      ${(S.canDoiKhop || []).length ? `<div class="panel"><header><h2>Các lần đánh dấu khớp (không phát sinh phiếu)</h2></header><table class="g compact"><thead><tr><th>Ngày</th><th>Kho</th><th class="num">Số phiếu</th><th>Người làm</th><th></th></tr></thead><tbody>${S.canDoiKhop.map(k => `<tr><td>${dVN(k.ngay)}</td><td>${esc(k.kho)}</td><td class="num">${S.phieu.filter(q => q.canDoiId === k.id).length}</td><td>${esc(k.nguoi || '')}</td><td style="white-space:nowrap"><button class="btn sm" data-ctcd="${k.id}">${CD.openCd === k.id ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm danger" data-bokhop="${k.id}">Bỏ đánh dấu khớp</button></td></tr>${ctRow(k.id, S.phieu.filter(q => !q.deleted && q.canDoiId === k.id).map(q => RR.get(q.id) || q))}`).join('')}</tbody></table></div>` : ''}`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-tab]').forEach(a => a.onclick = e => { e.preventDefault(); CD.tab = a.dataset.tab; render(); });
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => editPhieu(b.dataset.open));
    document.querySelectorAll('[data-suacd]').forEach(b => b.onclick = () => { const p = S.phieu.find(x => x.id === b.dataset.suacd); if (p) suaCanDoi(p); });
    document.querySelectorAll('[data-delcd]').forEach(b => b.onclick = () => { const p = S.phieu.find(x => x.id === b.dataset.delcd); if (p) xoaCanDoi(p); });
    document.querySelectorAll('[data-bokhop]').forEach(b => b.onclick = () => boKhop(b.dataset.bokhop));
    document.querySelectorAll('[data-ctcd]').forEach(b => b.onclick = () => { CD.openCd = CD.openCd === b.dataset.ctcd ? '' : b.dataset.ctcd; render(); });
    const bsm = $('#cd_bsmt'); if (bsm) bsm.onclick = () => { snapshotUndo(); const n = boSungCanBangMT(); if (!n) return toast('Không có phiếu cân đối nào cần bổ sung cân bằng MT.'); log('CAN_DOI_KHO', null, `Bổ sung ${n} phiếu cân bằng MT cho phiếu cân đối cũ`); save(); render(); toast(`Đã bổ sung ${n} phiếu cân bằng MT – kho xuất bán về 0 cả MT sau mỗi lần cân đối.`); };
    const set = t => (t === 'N' ? CD.selN : t === 'X' ? CD.selX : t === 'D' ? CD.selD : t === 'M' ? CD.selM : t === 'G' ? CD.selG : t === 'R' ? CD.selR : CD.selT);
    document.querySelectorAll('[data-ghep]').forEach(b => b.onclick = () => ghepTay(b.dataset.ghep));
    { const e0 = $('#cd_dt'); if (e0) e0.onchange = e => { CD.dt = e.target.value; CD.selG.clear(); CD.selR.clear(); render(); }; }
    const tdSel = () => { const R0 = new Map(RP().map(p => [p.id, p])); return [...CD.selG, ...CD.selR].map(id => R0.get(id)).filter(Boolean); };
    const tdk = $('#td_khop'); if (tdk) tdk.onclick = () => { const ps = tdSel(); if (ps.some(p => chanKhoa(p.ngay, 'cân đối'))) return; snapshotUndo(); const mk = uid('KHOP'); ps.forEach(p => { const o = S.phieu.find(x => x.id === p.id); if (o) o.canDoiId = mk; }); S.canDoiKhop = S.canDoiKhop || []; S.canDoiKhop.push({ id: mk, kho: 'Trao đổi ' + CD.dt, ngay: todayISO(), ids: ps.map(p => p.id), nguoi: curUser() }); log('CAN_DOI_KHOP', null, `Trao đổi ${CD.dt}: khớp ${ps.length} phiếu`); CD.selG.clear(); CD.selR.clear(); save(); render(); toast('Đã đánh dấu khớp.'); };
    const tdg = $('#td_go'); if (tdg) tdg.onclick = () => {
      const ps = tdSel(), sg = ps.filter(p => p.loai === 'XK'), sn = ps.filter(p => p.loai === 'TT'), sb = a => a.reduce((x, p) => x + (E.effBdmt(p) || 0), 0), sm = a => a.reduce((x, p) => x + (p.mt || 0), 0);
      const ch = sb(sn) - sb(sg), base = sn.length ? sn : sg, dk = sm(base) > 0 ? sb(base) / sm(base) : null; if (!dk) return;
      const last = ps.map(p => p.ngay).sort().pop(), c0 = cfg(), htTD = (S.danhMuc.hinhThuc.find(h => h.nhom === 'TRAO_DOI') || {}).ma || 'TĐ';
      const khoDf = ch > 0 ? ((sn[0] || {}).kho || c0.khoNhaMay) : ((sg[0] || {}).kho || c0.khoNhaMay);
      modal('Ghi phiếu cân đối trao đổi', `<p>Chênh ${f2(ch)} BDMT (${ch > 0 ? 'HAK nhận nhiều hơn giao → ghi <b>xuất bù</b>' : 'HAK giao nhiều hơn nhận → ghi <b>nhập bù</b>'}) ${f2(Math.abs(ch) / dk)} MT, độ khô ${f4(dk)}.</p>
        <div class="form"><label for="tg_ngay">Ngày ghi</label><input type="date" id="tg_ngay" value="${last}"><label for="tg_kho">Kho ghi</label><select id="tg_kho">${khoOptions(khoDf)}</select>
        <label for="tg_dot">Lô</label><select id="tg_dot">${(S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG').map(l => `<option ${l.ma === (ps[ps.length - 1] || {}).dot ? 'selected' : ''}>${esc(l.ma)}</option>`).join('')}</select></div>`,
        [{ label: 'Huỷ' }, { label: 'Ghi phiếu', cls: 'pri', fn: d => {
          const ngay = d.querySelector('#tg_ngay').value, kho = d.querySelector('#tg_kho').value, dot = d.querySelector('#tg_dot').value;
          if (!ngay || !kho || !dot) { toast('Thiếu ngày / kho / lô.'); return false; } if (chanKhoa(ngay, 'lập phiếu cân đối')) return false;
          snapshotUndo();
          const p = { id: uid('CDTD'), loai: ch > 0 ? 'XK' : 'TT', ngay, ky: E.kyOf(ngay), dot, hinhThuc: htTD, kho, doiTac: CD.dt, mt: Math.abs(ch) / dk, doKho: dk, bdmt: Math.abs(ch), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'CDTD', trangThai: 'THUC_TE', deleted: false,
            ghiChu: `Cân đối trao đổi ${CD.dt}: nhận ${f2(sb(sn))} − giao ${f2(sb(sg))} = ${f2(ch)} BDMT (${ps.length} phiếu)`, createdAt: nowStr(), createdBy: curUser(), version: 1 };
          S.phieu.push(p); ps.forEach(q => { const o = S.phieu.find(x => x.id === q.id); if (o) { o.canDoiId = p.id; bump(o); } });
          log('CAN_DOI_TD', p.id, p.ghiChu); CD.selG.clear(); CD.selR.clear(); save(); render(); toast('Đã ghi phiếu cân đối trao đổi.');
        } }]);
    };
    document.querySelectorAll('input.cdk').forEach(cb => cb.onchange = () => { const st = set(cb.dataset.tag); cb.checked ? st.add(cb.dataset.id) : st.delete(cb.dataset.id); render(); });
    document.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { document.querySelectorAll(`input.cdk[data-tag="${b.dataset.all}"]:not([disabled])`).forEach(cb => set(b.dataset.all).add(cb.dataset.id)); render(); });
    document.querySelectorAll('[data-none]').forEach(b => b.onclick = () => { set(b.dataset.none).clear(); render(); });
    const on = (id, f) => { const e0 = $(id); if (e0) e0.onchange = f; };
    on('#cd_kho', e => { CD.kho = e.target.value; CD.selN.clear(); CD.selX.clear(); render(); });
    on('#cd_tu', e => { CD.tu = e.target.value; render(); });
    on('#cd_den', e => { CD.den = e.target.value; render(); });
    on('#cd_done', e => { CD.showDone = e.target.checked; render(); });
    on('#cd_dot', e => { CD.dot = e.target.value; render(); });
    const kh = $('#cd_khop');
    if (kh) kh.onclick = () => {
      const ids = RP().filter(p => (CD.selN.has(p.id) || CD.selX.has(p.id)) && !p.canDoiId).map(p => p.id), mk = 'KHOP-' + uid('CD');
      snapshotUndo(); S.phieu.forEach(p => { if (ids.includes(p.id)) p.canDoiId = mk; });
      S.canDoiKhop = S.canDoiKhop || []; S.canDoiKhop.push({ id: mk, kho: CD.kho, ngay: todayISO(), ids, nguoi: curUser() });
      CD.selN.clear(); CD.selX.clear(); log('CAN_DOI_KHO', null, `Kho ${CD.kho}: ${ids.length} phiếu khớp, không phát sinh chênh lệch`); save(); render(); toast(`Đã đánh dấu ${ids.length} phiếu đã cân đối (khớp).`);
    };
    const go = $('#cd_go');
    if (go) go.onclick = () => {
      const c = cfg(), list = RP(), sn = list.filter(p => CD.selN.has(p.id) && !p.canDoiId), sx = list.filter(p => CD.selX.has(p.id) && !p.canDoiId);
      const sB = a => a.reduce((s, p) => s + (E.effBdmt(p) || 0), 0), sM = a => a.reduce((s, p) => s + (p.mt || 0), 0);
      const xb = sx.filter(p => p.hinhThuc === 'XB'), base = xb.length ? xb : sx, dk = sB(base) / sM(base), remain = sB(sn) - sB(sx), pos = remain > 0;
      const from = pos ? CD.kho : c.khoNhaMay, to = pos ? c.khoNhaMay : CD.kho, last = [...sn, ...sx].map(p => p.ngay).sort().pop() || todayISO();
      const dotDf = (xb[xb.length - 1] || sx[sx.length - 1] || sn[sn.length - 1] || {}).dot;
      modal(`Cân đối kho ${CD.kho}`, `<div class="kv"><span>BDMT nhập (${sn.length} phiếu)</span><b class="num">${f2(sB(sn))}</b><span>BDMT xuất (${sx.length} phiếu)</span><b class="num">${f2(sB(sx))}</b><span>Còn lệch</span><b class="num ${sgn(remain)}">${f2(remain)} BDMT</b><span>Độ khô xuất bán</span><b class="num">${f4(dk)}</b><span>Lượng tươi quy đổi</span><b class="num">${f2(Math.abs(remain / dk))} MT</b></div>
        <div class="msg warn">Sẽ ghi: <b>xuất ${esc(from)}</b> → <b>nhập ${esc(to)}</b>, hình thức CDXB. ${sn.length + sx.length} phiếu được đánh dấu đã cân đối.</div>
        ${Math.abs((sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk)) >= 0.005 ? `<div class="msg ok">MT nhập − xuất = ${f2(sM(sn) - sM(sx))}; sau khi chuyển phần BDMT còn <b>${f2((sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk))} MT</b> (chênh cân – giám định) → ghi thêm <b>phiếu cân bằng MT</b> tại kho ${esc(CD.kho)} (BDMT 0) để kho về 0 cả MT.</div>` : ''}
        <div class="form"><label for="cg_ngay">Ngày ghi phiếu</label><input type="date" id="cg_ngay" value="${last}"><label for="cg_dot">Lô</label><select id="cg_dot">${loMoList(dotDf).map(d => `<option ${d === dotDf ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div>`,
        [{ label: 'Huỷ' }, { label: 'Ghi phiếu cân đối', cls: 'pri', fn: d => {
          const ngay = d.querySelector('#cg_ngay').value || last, dot = d.querySelector('#cg_dot').value; if (loDong(dot)) { toast('Lô đã đóng.'); return false; } if (chanKhoa(ngay, 'lập phiếu cân đối')) return false;
          snapshotUndo();
          const ids = [...sn, ...sx].map(p => p.id), gc = `Cân đối kho ${CD.kho}: nhập ${f2(sB(sn))} − xuất ${f2(sB(sx))} = ${f2(remain)} BDMT (${ids.length} phiếu), độ khô XB ${f4(dk)}`;
          const base0 = { ngay, ky: E.kyOf(ngay), dot, hinhThuc: 'CDXB', mt: Math.abs(remain / dk), doKho: dk, bdmt: Math.abs(remain), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'CDXB', cdxbKho: CD.kho, trangThai: 'THUC_TE', deleted: false, ghiChu: gc, createdAt: nowStr(), createdBy: curUser(), version: 1 };
          const x = Object.assign({ id: uid('XK'), loai: 'XK', kho: from, cdxbPhieuIds: ids }, base0), n = Object.assign({ id: uid('TT'), loai: 'TT', kho: to, pairId: x.id, cdxbPhieuIds: ids }, base0);
          x.pairId = n.id; S.phieu.push(x, n);
          const mtCon = (sM(sn) - sM(sx)) - (pos ? 1 : -1) * Math.abs(remain / dk);
          if (Math.abs(mtCon) >= 0.005) S.phieu.push(Object.assign({}, base0, { id: uid(mtCon > 0 ? 'XK' : 'TT'), loai: mtCon > 0 ? 'XK' : 'TT', kho: CD.kho, mt: Math.abs(mtCon), bdmt: 0, doKho: null, canBang: true, cbBD: 0, cdxbMain: x.id, ghiChu: `Cân bằng MT kho ${CD.kho} sau cân đối: chênh cân – giám định ${f2(mtCon)} MT (BDMT 0)` }));
          S.phieu.forEach(p => { if (ids.includes(p.id)) p.canDoiId = x.id; });
          CD.selN.clear(); CD.selX.clear(); log('CAN_DOI_KHO', x.id, gc); save(); render(); toast('Đã ghi phiếu cân đối kho.');
        } }]);
    };
    const tmg = $('#tm_go');
    const tg = $('#tc_go');
  },
};
const sel_ = (id, opts, cur, all) => sel(id, opts, cur, all);


// ---------- Báo cáo pivot tùy biến ----------
const PV_DIM = {
  kho: ['Kho', p => p.kho], dot: ['Lô', p => p.dot || '(trống)'], hinhThuc: ['Hình thức', p => p.hinhThuc],
  nhomHT: ['Nhóm hình thức', p => { const h = S.danhMuc.hinhThuc.find(x => x.ma === p.hinhThuc); return h ? (HT_NHOM[h.nhom] || h.nhom) : '(khác)'; }],
  loai: ['Loại phiếu', p => (p.loai === 'XK' ? 'Xuất' : p.loai === 'SX' ? 'Nhập sản xuất' : 'Nhập')],
  kieu: ['Kiểu phiếu', p => kieuOf(p)],
  nam: ['Năm', p => p.ngay.slice(0, 4)], quy: ['Quý', p => `${p.ngay.slice(0, 4)}-Q${Math.ceil(+p.ngay.slice(5, 7) / 3)}`],
  thang: ['Tháng', p => p.ngay.slice(0, 7)], ngay: ['Ngày', p => p.ngay],
  doiTac: ['Đối tác', p => p.doiTac || (dtOfHt(p.hinhThuc) || {}).ma || '(không)'], chieu: ['Nhận / trả mượn', p => { const h = S.danhMuc.hinhThuc.find(x => x.ma === p.hinhThuc); return h && h.nhom === 'MUON' ? (p.loai === 'TT' ? 'Nhận mượn' : 'Trả mượn') : h && h.nhom === 'TRAO_DOI' ? (p.loai === 'TT' ? 'Nhận trao đổi' : 'Giao trao đổi') : '(không)'; }],
  nguon: ['Nguồn chứng từ', p => (p.nguon === 'CAN' ? 'Phiếu cân' : p.src && p.src.row ? 'File cũ' : p.nguon && p.nguon !== 'DAO' ? p.nguon : p.nguon === 'DAO' ? 'Phiếu đảo' : 'Thủ công')],
  dkCach: ['Cách tính độ khô', p => (p.loai === 'SX' ? 'Mẫu / BQ tháng' : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo kho xuất' : 'Thực tế / chứng từ')],
};
const PV_MEA = {
  dauMT: ['Tồn đầu MT', a => a.dMT, 'n2'], dauBD: ['Tồn đầu BDMT', a => a.dBD, 'n2'],
  nMT: ['Nhập MT', a => a.nMT, 'n2'], nBD: ['Nhập BDMT', a => a.nBD, 'n2'], dkN: ['Độ khô nhập', a => (a.nMT > 0.005 && a.nBD > 0 ? a.nBD / a.nMT : null), 'n4'],
  xMT: ['Xuất MT', a => a.xMT, 'n2'], xBD: ['Xuất BDMT', a => a.xBD, 'n2'], dkX: ['Độ khô xuất', a => (a.xMT > 0.005 && a.xBD > 0 ? a.xBD / a.xMT : null), 'n4'],
  clMT: ['Chênh lệch MT', a => a.nMT - a.xMT, 'n2'], clBD: ['Chênh lệch BDMT', a => a.nBD - a.xBD, 'n2'],
  cuoiMT: ['Tồn cuối MT', a => a.dMT + a.nMT - a.xMT, 'n2'], cuoiBD: ['Tồn cuối BDMT', a => a.dBD + a.nBD - a.xBD, 'n2'],
  dkTon: ['Độ khô tồn', a => { const m = a.dMT + a.nMT - a.xMT, b = a.dBD + a.nBD - a.xBD; return m > 0.005 && b > 0 && b / m < 1 ? b / m : null; }, 'n4'],
  n: ['Số phiếu', a => a.n, 'n0'],
};
const PV_PRESET = {
  bckk: { ten: 'Tồn theo lô – kho (thay BCKK)', rows: ['dot', 'kho'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'] },
  nxt: { ten: 'Nhập xuất theo hình thức (thay NXT_HTNX)', rows: ['hinhThuc', 'dot'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD'] },
  th: { ten: 'Tổng hợp lô × kho × hình thức (thay TH_NXT)', rows: ['dot', 'kho', 'hinhThuc'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'] },
  thangKho: { ten: 'Nhập – xuất BDMT theo tháng × kho', rows: ['thang'], col: 'kho', mea: ['nBD', 'xBD'] },
  tonKy: { ten: 'Tồn đầu – nhập – xuất – tồn cuối theo kho', rows: ['kho', 'hinhThuc'], col: '', mea: ['dauBD', 'nBD', 'xBD', 'cuoiBD', 'dkTon'] },
  muon: { ten: 'Mượn / trả theo đối tác và chiều', rows: ['doiTac', 'chieu'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD', 'n'], f: { nhomHT: ['Mượn / trả'] } },
  td: { ten: 'Trao đổi theo đối tác (HAKQN)', rows: ['doiTac', 'kho'], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clBD', 'n'], f: { nhomHT: ['Trao đổi'] } },
  dk: { ten: 'Độ khô bình quân nhập / xuất theo lô – kho', rows: ['dot', 'kho'], col: '', mea: ['nMT', 'dkN', 'xMT', 'dkX'] },
};
const PV = { preset: 'bckk', rows: ['dot', 'kho', ''], col: '', mea: ['nMT', 'nBD', 'xMT', 'xBD', 'clMT', 'clBD'], from: '', to: '', f: {}, hideZero: true, open: new Set(), sortBy: '', sortDir: -1, openAll: true };
function pvApply(cfg0) { PV.rows = [...cfg0.rows, '', '', ''].slice(0, 3); PV.col = cfg0.col || ''; PV.mea = cfg0.mea.slice(); PV.f = JSON.parse(JSON.stringify(cfg0.f || {})); PV.open.clear(); PV.openAll = true; }
function pvData() {
  const thm = E.thMap(S.tieuHao), from = PV.from || '0000', to = PV.to || '9999';
  const fs = Object.entries(PV.f).filter(([, v]) => v && v.length);
  return RP().filter(p => E.isActive(p) && p.ngay <= to && fs.every(([d, v]) => v.includes(String(PV_DIM[d][1](p))))).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
}
function pvAgg(arr) { const a = { dMT: 0, dBD: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0, n: 0 }; for (const m of arr) { if (m.op) { a.dMT += m.nMT - m.xMT; a.dBD += m.nBD - m.xBD; } else { a.n++; a.nMT += m.nMT; a.nBD += m.nBD; a.xMT += m.xMT; a.xBD += m.xBD; } } return a; }
const pvZero = a => !a.n && Math.abs(a.dBD) < 0.005 && Math.abs(a.dMT) < 0.005;
const pvLbl = (d, v) => d === 'thang' ? `${v.slice(5)}/${v.slice(0, 4)}` : d === 'ngay' ? dVN(v) : d === 'kho' ? `${v}${khoTen(v) !== v ? ' – ' + khoTen(v) : ''}` : d === 'hinhThuc' ? `${v} – ${htTen(v)}` : d === 'dot' ? `Lô ${v}` : String(v);
function pvBuild() {
  const mv = pvData(), rows = PV.rows.filter(Boolean), colVals = PV.col ? [...new Set(mv.filter(m => !m.op || true).map(m => String(PV_DIM[PV.col][1](m.p))))].sort() : [];
  const cells = arr => { const out = { all: pvAgg(arr) }; if (PV.col) colVals.forEach(cv => (out[cv] = pvAgg(arr.filter(m => String(PV_DIM[PV.col][1](m.p)) === cv)))); return out; };
  const sortKey = (v, sub) => { if (!PV.sortBy) return null; const [cv, mk] = PV.sortBy.split('¦'); const a = pvAgg(PV.col && cv !== 'all' ? sub.filter(m => String(PV_DIM[PV.col][1](m.p)) === cv) : sub); return PV_MEA[mk][1](a) ?? -1e18; };
  const out = [];
  const walk = (arr, lv, path) => {
    const d = rows[lv]; let vals = [...new Set(arr.map(m => String(PV_DIM[d][1](m.p))))].map(v => ({ v, sub: arr.filter(m => String(PV_DIM[d][1](m.p)) === v) }));
    if (PV.sortBy) vals.forEach(o => (o.k = sortKey(o.v, o.sub))), vals.sort((a, b) => (a.k - b.k) * PV.sortDir); else vals.sort((a, b) => a.v.localeCompare(b.v));
    for (const { v, sub } of vals) {
      const c = cells(sub); if (PV.hideZero && pvZero(c.all)) continue;
      const key = path.concat(v).join('¦'), leaf = lv === rows.length - 1;
      out.push({ lv, key, d, v, c, leaf });
      if (!leaf && (PV.openAll ? !PV.open.has(key) : PV.open.has(key))) walk(sub, lv + 1, path.concat(v));
    }
  };
  if (rows.length) walk(mv, 0, []);
  return { out, total: cells(mv), colVals, rows };
}
function pvMulti(dim, label) {
  const vals = [...new Set(RP().filter(E.isActive).map(p => String(PV_DIM[dim][1](p))))].sort(), sel0 = PV.f[dim] || [];
  return `<div style="position:relative;display:inline-block"><button class="btn sm pvm" data-d="${dim}">${label}: ${sel0.length ? sel0.length + ' chọn' : 'tất cả'} ▾</button><div class="pop pvp" data-d="${dim}" hidden style="max-height:320px;overflow:auto"><label><input type="checkbox" class="pvall" data-d="${dim}" ${sel0.length ? '' : 'checked'}> <b>Tất cả</b></label>${vals.map(v => `<label><input type="checkbox" class="pvv" data-d="${dim}" value="${esc(v)}" ${sel0.includes(v) ? 'checked' : ''}> ${esc(pvLbl(dim, v))}</label>`).join('')}</div></div>`;
}
VIEWS['pivot'] = {
  html() {
    const r = pvBuild(), mea = PV.mea.filter(k => PV_MEA[k]);
    const views = S.pivotViews || [];
    const dimOpts = (cur, blank) => `${blank ? `<option value="">${blank}</option>` : ''}${Object.entries(PV_DIM).map(([k, [t]]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t}</option>`).join('')}`;
    const fmtM = (k, a) => { const v = PV_MEA[k][1](a), f = PV_MEA[k][2]; return v == null ? '' : f === 'n4' ? f4(v) : f === 'n0' ? String(v) : f2(v); };
    const cls = (k, a) => { const v = PV_MEA[k][1](a); return /cl|cuoi|dau/.test(k) ? sgn(v) : ''; };
    const groups = PV.col ? [...r.colVals, 'all'] : ['all'];
    const head1 = PV.col ? `<tr><th rowspan="2">${r.rows.map(d => PV_DIM[d][0]).join(' → ')}</th>${groups.map(g => `<th colspan="${mea.length}" style="text-align:center;border-left:1px solid var(--line)">${g === 'all' ? 'Tổng' : esc(pvLbl(PV.col, g))}</th>`).join('')}</tr>` : '';
    const head2 = `<tr>${PV.col ? '' : `<th>${r.rows.map(d => PV_DIM[d][0]).join(' → ') || 'Chọn chiều hàng'}</th>`}${groups.map((g, gi) => mea.map((k, ki) => `<th class="num sort pvs" data-s="${esc(g)}¦${k}" style="${ki === 0 && PV.col ? 'border-left:1px solid var(--line)' : ''}">${PV_MEA[k][0]}${PV.sortBy === g + '¦' + k ? (PV.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')).join('')}</tr>`;
    const tds = c => groups.map(g => mea.map((k, ki) => `<td class="num ${cls(k, c[g])}" style="${ki === 0 && PV.col ? 'border-left:1px solid var(--line2)' : ''}">${fmtM(k, c[g])}</td>`).join('')).join('');
    return `<div class="panel"><div class="bar-f">
      <label>Mẫu <select id="pv_pre"><optgroup label="Mẫu có sẵn">${Object.entries(PV_PRESET).map(([k, v]) => `<option value="p:${k}" ${PV.preset === 'p:' + k || PV.preset === k ? 'selected' : ''}>${esc(v.ten)}</option>`).join('')}</optgroup>${views.length ? `<optgroup label="Mẫu đã lưu">${views.map((v, i) => `<option value="u:${i}" ${PV.preset === 'u:' + i ? 'selected' : ''}>${esc(v.ten)}</option>`).join('')}</optgroup>` : ''}</select></label>
      <button class="btn sm" id="pv_save">Lưu mẫu…</button>${String(PV.preset).startsWith('u:') ? '<button class="btn sm danger" id="pv_del">Xoá mẫu</button>' : ''}
      <span style="flex:1"></span><button class="btn sm" id="pv_xls">Xuất Excel</button><button class="btn sm" id="pv_print">In / PDF</button></div>
      <div class="bar-f"><label>Hàng</label><select class="pvr" data-i="0">${dimOpts(PV.rows[0])}</select>→<select class="pvr" data-i="1">${dimOpts(PV.rows[1], '—')}</select>→<select class="pvr" data-i="2">${dimOpts(PV.rows[2], '—')}</select>
        <label style="margin-left:10px">Cột</label><select id="pv_col">${dimOpts(PV.col, 'Không chia cột')}</select>
        <div style="position:relative;display:inline-block"><button class="btn sm" id="pv_mb">Chỉ tiêu (${mea.length}) ▾</button><div class="pop" id="pv_mp" hidden>${Object.entries(PV_MEA).map(([k, [t]]) => `<label><input type="checkbox" class="pvme" value="${k}" ${mea.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div></div></div>
      <div class="bar-f"><label>Từ <input type="date" id="pv_from" value="${PV.from}"></label><label>đến <input type="date" id="pv_to" value="${PV.to}"></label>
        ${pvMulti('kho', 'Kho')}${pvMulti('dot', 'Lô')}${pvMulti('hinhThuc', 'Hình thức')}${pvMulti('loai', 'Loại phiếu')}${pvMulti('nhomHT', 'Nhóm')}${pvMulti('doiTac', 'Đối tác')}${pvMulti('thang', 'Tháng')}
        <label><input type="checkbox" id="pv_hz" ${PV.hideZero ? 'checked' : ''}> Ẩn dòng bằng 0</label>
        <button class="btn sm" id="pv_open">Mở hết</button><button class="btn sm" id="pv_close">Thu gọn</button>${Object.values(PV.f).some(v => v && v.length) ? '<button class="btn sm" id="pv_clr">Bỏ lọc</button>' : ''}</div>
      <div class="pad muted" style="font-size:12px;padding:6px 16px">Chỉ tính phiếu đã ghi sổ. Tồn đầu là số dư trước ngày "Từ". Bấm tên cột để sắp xếp nhóm theo chỉ tiêu; bấm dòng có ▸ để mở / thu cấp con.</div>
      <div class="tw" style="height:calc(100vh - 330px);max-height:none"><table class="g"><thead>${head1}${head2}</thead><tbody>
      ${r.out.map(x => `<tr class="${x.leaf ? '' : 'click pvrow'}" data-key="${esc(x.key)}" style="${x.lv === 0 && !x.leaf ? 'font-weight:600;background:var(--head)' : ''}"><td style="padding-left:${10 + x.lv * 22}px">${x.leaf ? '' : (PV.openAll ? !PV.open.has(x.key) : PV.open.has(x.key)) ? '▾ ' : '▸ '}${esc(pvLbl(x.d, x.v))}</td>${tds(x.c)}</tr>`).join('') || `<tr><td colspan="${1 + groups.length * mea.length}" class="empty">Không có số liệu với bộ lọc này.</td></tr>`}
      </tbody><tfoot><tr><td>Tổng cộng</td>${tds(r.total)}</tr></tfoot></table></div></div>`;
  },
  bind() {
    const re = () => render();
    $('#pv_pre').onchange = e => { const v = e.target.value; PV.preset = v; if (v.startsWith('p:')) pvApply(PV_PRESET[v.slice(2)]); else { const u = (S.pivotViews || [])[+v.slice(2)]; if (u) { pvApply(u); PV.from = u.from || ''; PV.to = u.to || ''; PV.hideZero = u.hideZero !== false; } } re(); };
    document.querySelectorAll('.pvr').forEach(sl => sl.onchange = () => { PV.rows[+sl.dataset.i] = sl.value; PV.rows = PV.rows.filter(Boolean).concat(['', '', '']).slice(0, 3); PV.open.clear(); re(); });
    $('#pv_col').onchange = e => { PV.col = e.target.value; re(); };
    $('#pv_from').onchange = e => { PV.from = e.target.value; re(); };
    $('#pv_to').onchange = e => { PV.to = e.target.value; re(); };
    $('#pv_hz').onchange = e => { PV.hideZero = e.target.checked; re(); };
    $('#pv_open').onclick = () => { PV.openAll = true; PV.open.clear(); re(); };
    $('#pv_close').onclick = () => { PV.openAll = false; PV.open.clear(); re(); };
    const clr = $('#pv_clr'); if (clr) clr.onclick = () => { PV.f = {}; re(); };
    document.querySelectorAll('tr.pvrow').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; PV.open.has(k) ? PV.open.delete(k) : PV.open.add(k); re(); });
    document.querySelectorAll('th.pvs').forEach(th => th.onclick = () => { const k = th.dataset.s; if (PV.sortBy === k) PV.sortDir = -PV.sortDir; else { PV.sortBy = k; PV.sortDir = -1; } re(); });
    const pop = (btn, p) => { btn.onclick = e => { e.stopPropagation(); document.querySelectorAll('.pop').forEach(x => { if (x !== p) x.hidden = true; }); p.hidden = !p.hidden; }; p.onclick = e => e.stopPropagation(); };
    pop($('#pv_mb'), $('#pv_mp'));
    document.querySelectorAll('.pvm').forEach(b => pop(b, document.querySelector(`.pvp[data-d="${b.dataset.d}"]`)));
    document.addEventListener('click', () => document.querySelectorAll('.pop').forEach(x => (x.hidden = true)), { once: true });
    document.querySelectorAll('.pvme').forEach(cb => cb.onchange = () => { PV.mea = [...document.querySelectorAll('.pvme:checked')].map(x => x.value); re(); });
    document.querySelectorAll('.pvv').forEach(cb => cb.onchange = () => { const d = cb.dataset.d; PV.f[d] = [...document.querySelectorAll(`.pvv[data-d="${d}"]:checked`)].map(x => x.value); re(); });
    document.querySelectorAll('.pvall').forEach(cb => cb.onchange = () => { PV.f[cb.dataset.d] = []; re(); });
    $('#pv_save').onclick = () => modal('Lưu mẫu báo cáo', `<div class="form"><label for="pv_ten">Tên mẫu</label><input id="pv_ten" placeholder="VD Nhập xuất kho TS theo tháng"><label>Lưu cả kỳ lọc</label><label><input type="checkbox" id="pv_ky"> Từ – đến ngày đang chọn</label></div>`, [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ten = d.querySelector('#pv_ten').value.trim(); if (!ten) { toast('Nhập tên mẫu.'); return false; }
      S.pivotViews = S.pivotViews || []; const v = { ten, rows: PV.rows.filter(Boolean), col: PV.col, mea: PV.mea.slice(), f: JSON.parse(JSON.stringify(PV.f)), hideZero: PV.hideZero };
      if (d.querySelector('#pv_ky').checked) { v.from = PV.from; v.to = PV.to; }
      S.pivotViews.push(v); PV.preset = 'u:' + (S.pivotViews.length - 1); log('LUU_MAU_PIVOT', null, ten); save(); re(); toast('Đã lưu mẫu.');
    } }]);
    const del = $('#pv_del'); if (del) del.onclick = () => { const i = +String(PV.preset).slice(2); const v = S.pivotViews[i]; S.pivotViews.splice(i, 1); PV.preset = 'p:bckk'; pvApply(PV_PRESET.bckk); log('XOA_MAU_PIVOT', null, v ? v.ten : ''); save(); re(); };
    const model = () => {
      const r = pvBuild(), mea = PV.mea.filter(k => PV_MEA[k]), groups = PV.col ? [...r.colVals, 'all'] : ['all'], cty = company();
      const cols = [{ h: r.rows.map(d => PV_DIM[d][0]).join(' → '), w: 34, a: 'l' }].concat(groups.flatMap(g => mea.map(k => ({ h: (PV.col ? (g === 'all' ? 'Tổng' : pvLbl(PV.col, g)) + ' – ' : '') + PV_MEA[k][0], w: 13, a: 'r', f: PV_MEA[k][2] }))));
      const vals = c => groups.flatMap(g => mea.map(k => PV_MEA[k][1](c[g])));
      const rows = r.out.map(x => ({ kind: x.leaf ? '' : x.lv === 0 ? 'group' : 'sub', cells: ['   '.repeat(x.lv) + pvLbl(x.d, x.v)].concat(vals(x.c)) }));
      rows.push({ kind: 'total', cells: ['Tổng cộng'].concat(vals(r.total)) });
      const fl = Object.entries(PV.f).filter(([, v]) => v && v.length).map(([d, v]) => `${PV_DIM[d][0]}: ${v.map(x => pvLbl(d, x)).join(', ')}`).join(' · ');
      const ky = PV.from && PV.to ? `Từ ngày ${dVN(PV.from)} đến ngày ${dVN(PV.to)}` : PV.from ? `Từ ngày ${dVN(PV.from)} đến nay` : PV.to ? `Đến ngày ${dVN(PV.to)}` : 'Toàn bộ số liệu';
      const sel0 = $('#pv_pre'), ten = sel0 ? sel0.options[sel0.selectedIndex].textContent : 'Báo cáo pivot';
      return { cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: ten.toUpperCase().replace(/\s*\(THAY [^)]*\)/, ''), sub: [ky, fl].filter(Boolean), landscape: cols.length > 6, cols, rows };
    };
    $('#pv_xls').onclick = () => reportExcel(model());
    $('#pv_print').onclick = async () => { const m = model(), html = reportHtml(m); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: m.landscape, defaultName: 'Bao_cao_pivot_' + todayISO() + '.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } };
  },
};

// ---------- Báo cáo in ấn ----------
const BC = { kind: 'nxt', from: '', to: '', kho: '', dot: '', den: '', ht: '', loai: '' };
const BC_KINDS = { nkk: 'Sổ nhật ký kho (tất cả phiếu)', nxt: 'Báo cáo nhập – xuất – tồn kho', ct: 'Bảng kê chi tiết phiếu nhập / xuất', the: 'Thẻ kho', cancT: 'Bảng kê chi tiết phiếu cân (từng xe)', muonCT: 'Sổ chi tiết mượn / trả / trao đổi', dcCT: 'Bảng kê điều chỉnh (DC)', kql: 'Báo cáo kết quả lô', dgl: 'Báo cáo cân đối kho định kỳ', cdxb: 'Cân đối kho theo kho xuất bán', lo: 'Tồn kho theo lô', can: 'Tổng hợp phiếu cân' };
const CO_FIELDS = [['ten', 'Tên đơn vị'], ['diaChi', 'Địa chỉ'], ['mst', 'Mã số thuế'], ['noiLap', 'Nơi lập (ngày tháng)'], ['nguoiLap', 'Người lập biểu'], ['keToan', 'Kế toán trưởng'], ['giamDoc', 'Giám đốc'],
  ['tat', 'Tên viết tắt (dùng trong sổ mượn: "… còn mượn")'], ['mau1', 'Tên mẫu độ khô ưu tiên 1 (nhập sản xuất)'], ['mau2', 'Tên mẫu độ khô ưu tiên 2']];
function company() { return Object.assign({ tat: 'HAK', mau1: 'ĐN', mau2: 'ĐH', ten: 'CÔNG TY TNHH HOÀNG ANH KHÔI', diaChi: 'Thửa đất số 1182, tờ bản đồ số 38, Thôn Thạch Nham Tây, Xã Bà Nà, TP. Đà Nẵng', mst: '0401447476', noiLap: 'Đà Nẵng', nguoiLap: '', keToan: '', giamDoc: 'Võ Văn Phụng' }, S.company || {}); }
const dVN = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
function srcTxt(p) { return p.nguon === 'CAN' ? `Cân ${(p.canIds || []).length} xe` : p.nguon === 'CDXB' ? 'CDXB' : p.src && p.src.row ? `File cũ d.${p.src.row}` : 'Thủ công'; }
function movesOf(list, thm) {
  return list.filter(E.isActive).map(p => { const c = E.calc(p, thm); return { p, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
}
function reportModel() {
  const cty = company(), thm = E.thMap(S.tieuHao), list = RP(), c = cfg();
  const L = lists(), from = BC.from || '0000', to = BC.to || '9999';
  const ky = BC.from && BC.to ? `Từ ngày ${dVN(BC.from)} đến ngày ${dVN(BC.to)}` : BC.from ? `Từ ngày ${dVN(BC.from)} đến nay` : BC.to ? `Đến ngày ${dVN(BC.to)}` : 'Toàn bộ số liệu';
  const base = { cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]] };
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
    const den = BC.to || todayISO(), rs = E.canDoiXuatBan(list, c, den).filter(r => !BC.kho || r.kho === BC.kho);
    const t = rs.reduce((s, r) => [s[0] + r.ttBD, s[1] + r.xbMT, s[2] + r.xbBD, s[3] + r.xkBD, s[4] + r.cdBD, s[5] + r.remain], [0, 0, 0, 0, 0, 0]);
    const rows = rs.map((r, i) => ({ cells: [i + 1, r.kho, r.ttBD, r.xbMT, r.xbBD, r.xkBD, r.cdBD, r.remain, r.dkXB, r.mtQD, CD_ST[r.st][1]] }));
    rows.push({ kind: 'total', cells: ['', 'Cộng', t[0], t[1], t[2], t[3], t[4], t[5], null, null, ''] });
    const cds = list.filter(p => E.isActive(p) && p.nguon === 'CDXB' && p.loai === 'XK' && p.ngay <= den && (!BC.kho || p.cdxbKho === BC.kho));
    cds.forEach(x => rows.push({ cells: ['', `CDXB ${dVN(x.ngay)}`, null, null, null, null, x.bdmt * (x.kho === x.cdxbKho ? 1 : -1), null, x.doKho, x.mt, `Xuất ${x.kho} → nhập ${(list.find(n => n.id === x.pairId) || {}).kho || ''}`] }));
    return Object.assign(base, { title: 'BÁO CÁO CÂN ĐỐI KHO', sub: [`Lũy kế đến ngày ${dVN(den)}`], landscape: true,
      note: `Còn lệch = BDMT nhập kho xuất bán (TTXB, TĐ, mượn, DC…) − BDMT xuất bán (XB) − BDMT xuất khác − BDMT đã cân đối. Phần còn lệch ghi phiếu CDXB về kho nhà máy ${c.khoNhaMay}; lượng tươi = BDMT ÷ độ khô xuất bán bình quân kể từ lần cân đối trước.`,
      cols: [{ h: 'STT', w: 6, a: 'c' }, { h: 'Kho xuất bán', w: 14, a: 'c' }, { h: 'Nhập kho – BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất bán – MT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất bán – BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất khác – BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Đã cân đối BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Còn lệch BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Độ khô XB', w: 10, a: 'r', f: 'n4' }, { h: 'Quy đổi MT', w: 12, a: 'r', f: 'n2' }, { h: 'Tình trạng', w: 22, a: 'l' }], rows });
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
      rows.push({ kind: 'sub', cells: ['', 'Số dư đầu kỳ', '', '', null, null, null, du, ''] });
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
  if (BC.kind === 'kql') {
    const los = (S.danhMuc.lo || []).filter(l => l.kiemKe && (!BC.dot || l.ma === BC.dot));
    const rows = [];
    los.forEach(l => {
      rows.push({ kind: 'group', label: `Lô ${l.ma} – kiểm kê ${dVN(l.kiemKe.ngay)} · ${l.trangThai === 'DONG' ? 'đã đóng' : 'chờ duyệt'} · lô sau ${l.kiemKe.loSau}`, cells: [] });
      l.kiemKe.rows.forEach(r => rows.push({ cells: [r.kho, '', r.sbd, r.bd, r.dk, r.bd - r.sbd, r.gt || ''] }));
      const s1 = l.kiemKe.rows.reduce((s, r) => [s[0] + r.sbd, s[1] + r.bd], [0, 0]);
      rows.push({ kind: 'total', cells: ['Cộng', '', s1[0], s1[1], null, s1[1] - s1[0], ''] });
    });
    return Object.assign(base, { title: 'BÁO CÁO KẾT QUẢ LÔ (KIỂM KÊ ĐÓNG LÔ)', sub: [BC.dot ? 'Lô ' + BC.dot : 'Các lô đã kiểm kê'], landscape: true, note: 'Kết quả lô = tồn thực tế − tồn sổ (BDMT). Tồn thực tế chuyển thành tồn đầu lô kế tiếp khi đóng lô.',
      cols: [{ h: 'Kho', w: 10, a: 'c' }, { h: '', w: 34, a: 'l' }, { h: 'Tồn sổ BDMT', w: 14, a: 'r', f: 'n2' }, { h: 'Thực tế BDMT', w: 14, a: 'r', f: 'n2' }, { h: 'Độ khô thực tế', w: 12, a: 'r', f: 'n4' }, { h: 'Kết quả lô BDMT', w: 14, a: 'r', f: 'n2' }, { h: 'Giải trình', w: 40, a: 'l' }], rows });
  }
  if (BC.kind === 'dgl') {
    const ym = (BC.to || endOfMonth(prevMonth())).slice(0, 7), den = endOfMonth(ym);
    const ps = S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglRole === 'MAIN' && p.dglThang === ym && (!BC.kho || p.dglKho === BC.kho));
    const rows = ps.map((p, i) => { const s1 = (p.loai === 'XK' ? -1 : 1) * p.mt; const t = E.tonKho(list, S.tieuHao, p.kho, den); const bd = t.bd, mtDg = p.dglDk ? bd / p.dglDk : null; return { cells: [i + 1, p.kho, mtDg != null ? mtDg - s1 : null, bd, mtDg != null && mtDg - s1 > 0 ? bd / (mtDg - s1) : null, p.dglDk, mtDg, s1, p.kho === c.khoNhaMay ? '' : c.khoNhaMay] }; });
    const t = rows.reduce((s, r) => s + (r.cells[7] || 0), 0);
    rows.push({ kind: 'total', cells: ['', 'Cộng chênh lệch', null, null, null, null, null, t, ''] });
    return Object.assign(base, { title: 'BÁO CÁO CÂN ĐỐI KHO ĐỊNH KỲ', sub: [`Tháng ${ym.slice(5)}/${ym.slice(0, 4)} – ngày đánh giá ${dVN(den)}`], landscape: true,
      note: 'BDMT tồn giữ nguyên; MT đánh giá = BDMT ÷ độ khô giám định; chênh lệch MT ghi ở kho được đánh giá, kho nhà máy nhận phần đối ứng (BDMT = 0).',
      cols: [{ h: 'STT', w: 6, a: 'c' }, { h: 'Kho', w: 10, a: 'c' }, { h: 'Tồn sổ MT', w: 14, a: 'r', f: 'n2' }, { h: 'Tồn BDMT', w: 14, a: 'r', f: 'n2' }, { h: 'Độ khô sổ', w: 10, a: 'r', f: 'n4' }, { h: 'Độ khô giám định', w: 12, a: 'r', f: 'n4' }, { h: 'MT đánh giá', w: 14, a: 'r', f: 'n2' }, { h: 'Chênh lệch MT', w: 14, a: 'r', f: 'n2' }, { h: 'Kho nhận đối ứng', w: 14, a: 'c' }], rows });
  }
  if (BC.kind === 'lo') {
    const den = BC.den || todayISO();
    const R = E.resolve(S.phieu.filter(p => p.ngay <= den), S.tieuHao, c);
    const rows = []; const pm = new Map(S.phieu.map(p => [p.id, p]));
    // Cùng công thức với bộ đối soát tồn theo lô của engine (E.doiSoatLo): tồn bảng kê = Σ phiếu nhập còn tồn − xuất vượt chưa bù (MT và BDMT) + BDMT dư − BDMT tạm; đối chiếu Sổ kho
    const kg = v => E.fmt(Math.abs(v) * 1000, 0), kgTxt = (m, b) => `${m < 0 ? '−' : ''}${kg(m)} kg tươi / ${b < 0 ? '−' : ''}${kg(b)} kg khô`;
    E.doiSoatLo(R, S.tieuHao).filter(d => !BC.kho || d.kho === BC.kho).forEach(d => {
      const k = R.kho.get(d.kho) || { q: [] };
      rows.push({ kind: 'group', cells: [`KHO ${d.kho}`, '', '', '', '', ''] });
      let m = 0, b = 0;
      k.q.forEach(l => { m += l.mt; b += l.bd || 0; rows.push({ cells: [dVN(l.ngay), l.hinhThuc, (pm.get(l.id) || {}).dot || '', l.mt, l.bd != null && l.mt ? l.bd / l.mt : null, l.bd] }); });
      if (k.q.length) rows.push({ kind: 'sub', cells: ['', 'Cộng phiếu nhập còn tồn', '', m, dk(m, b), b] });
      if (d.debt > 1e-9 || Math.abs(d.debtBD) > 1e-9) rows.push({ cells: ['', `Trừ: xuất vượt tồn chưa bù – ${kgTxt(-d.debt, -d.debtBD)}`, '', -d.debt, null, -d.debtBD] });
      if (Math.abs(d.resid) > 1e-9) rows.push({ cells: ['', `${d.resid < 0 ? 'Trừ' : 'Cộng'}: BDMT dư không còn MT (chênh chứng thư / điều chỉnh BDMT) – ${kg(d.resid)} kg khô`, '', null, null, d.resid] });
      if (Math.abs(d.tamBD) > 1e-9) rows.push({ cells: ['', `Trừ: BDMT tạm của phiếu chờ độ khô – ${kg(d.tamBD)} kg khô`, '', null, null, -d.tamBD] });
      const tm = d.loMT - d.debt, tb = d.loBD + d.resid - d.debtBD - d.tamBD;
      rows.push({ kind: 'total', cells: ['Cộng tồn theo bảng kê', `${kgTxt(tm, tb)}`, '', tm, dk(tm, tb), tb] });
      rows.push({ cells: ['Tồn theo Sổ kho', `${kgTxt(d.soMT, d.soBD)}`, '', d.soMT, dk(d.soMT, d.soBD), d.soBD] });
      if (Math.abs(d.lechMT) > 0.0005 || Math.abs(d.lechBD) > 0.0005) rows.push({ cells: ['', 'Lệch Sổ kho − bảng kê (cần đối soát)', '', d.lechMT, null, d.lechBD] });
    });
    return Object.assign(base, { title: 'BẢNG KÊ TỒN KHO THEO PHIẾU NHẬP CÒN TỒN', sub: [`Đến ngày ${dVN(den)}`], landscape: false,
      note: 'Phần còn lại của từng phiếu nhập sau các lần xuất (mỗi lần xuất lấy đều theo tỷ lệ, độ khô bình quân thời điểm của kho). Cộng tồn có thể khác tồn sổ nếu có phiếu xuất ghi độ khô thực tế / chứng thư.',
      cols: [{ h: 'Ngày nhập', w: 14, a: 'c' }, { h: 'Hình thức', w: 22, a: 'l' }, { h: 'Đợt', w: 10, a: 'c' }, { h: 'MT còn lại (tấn)', w: 15, a: 'r', f: 'n3' }, { h: 'Độ khô', w: 10, a: 'r', f: 'n4' }, { h: 'BDMT còn lại (tấn)', w: 15, a: 'r', f: 'n3' }], rows });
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
  const body = m.rows.map(r => r.label != null ? `<tr class="${r.kind || ''}"><td colspan="${m.cols.length}" class="l">${esc(r.label)}</td></tr>` : `<tr class="${r.kind || ''}">${r.cells.map((v, i) => { const o = v && typeof v === 'object'; return `<td class="${m.cols[i].a || 'l'}">${fmtCell(o ? v.v : v, (o && v.f) || m.cols[i].f)}</td>`; }).join('')}</tr>`).join('');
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
  <div class="foot">Lập từ phần mềm Kho dăm keo HAK lúc ${now.toLocaleString('vi-VN')}</div>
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
      cell.alignment = { horizontal: col.a === 'r' ? 'right' : col.a === 'c' ? 'center' : 'left', vertical: 'middle', wrapText: col.a === 'l' };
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
// Sổ nhật ký kho – dạng bảng xem trên màn hình (bấm dòng mở phiếu); In / PDF / Excel dùng mẫu báo cáo
const NKK = { from: '', to: '', kho: '', dot: '', ht: '', kieu: '', q: '', lim: 800 };
/* ===== Gửi báo cáo tồn kho ngày lên Web App "Quản lý tồn kho dăm" (Form Responses 1) =====
   App KHÔNG tự ghi vào Google Sheet: mở Web App trên trình duyệt kèm số liệu điền sẵn,
   người dùng đăng nhập Google, xem lại rồi bấm Lưu (Web App tự kiểm tra phân quyền,
   lệch đầu kỳ, định mức, phiếu cân như nhập tay). */
const GBC_DONVI = ['HAK (Bà Nà)', 'CNHAK (QS)', 'Đại Hiệp (Đại Lộc)', 'HAKQN (QS Trung)'];
const GBC_COT = [['', '— Không gửi —'], ['hoaNhon', 'Hòa Nhơn'], ['queSon', 'Quế Sơn'], ['daiHiep', 'Đại Hiệp'], ['hakqn', 'HAKQN'], ['tienSa', 'Kho Tiên Sa'], ['dungQuat', 'Kho Dung Quất']];
const GBC_NHA_MAY = ['hoaNhon', 'queSon', 'daiHiep', 'hakqn'];
const GBC = { ngay: '' };
// Nhóm hình thức tính vào "Điều chỉnh KL" của Web App: Nhập trong kỳ = Tồn CK − Tồn đầu + Mượn/trả + Điều chỉnh KL
// phải ra đúng MT dăm sản xuất (đã đối chiếu 314 ngày dữ liệu HAK, định mức = tỷ lệ tiêu hao).
const GBC_NHOM_DC = ['DIEU_CHINH', 'CDXB', 'DGL', 'CDTC', 'KET_QUA_LO'];
const addDaysISO = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function gbcCfg() {
  const c = (S.company && S.company.dongBo) || {}, tat = String(company().tat || '').toUpperCase();
  const nhaMay = { HAK: 'hoaNhon', CNHAK: 'queSon', QS: 'queSon', HAKQN: 'hakqn', QC: 'hakqn', DH: 'daiHiep', 'ĐH': 'daiHiep' }[tat] || 'hoaNhon';
  const donVi = c.donVi || { hoaNhon: 'HAK (Bà Nà)', queSon: 'CNHAK (QS)', hakqn: 'HAKQN (QS Trung)', daiHiep: 'Đại Hiệp (Đại Lộc)' }[nhaMay];
  const map = {};
  (S.danhMuc.kho || []).forEach(k => {
    if (c.map && Object.prototype.hasOwnProperty.call(c.map, k.ma)) { map[k.ma] = c.map[k.ma]; return; }
    map[k.ma] = k.vaiTro === 'NHA_MAY' ? nhaMay : /^TS$|TIEN.?SA/i.test(k.ma) ? 'tienSa' : /^CANG_DQ$/i.test(k.ma) ? 'dungQuat' : '';
  });
  return { url: c.url || '', donVi, map };
}
function gbcTinh(ngay, map) {
  const thm = E.thMap(S.tieuHao), cot = {}, tonDau = {}, r = { nhapGo: 0, muonRa: 0, muonVao: 0, soPhieu: 0 };
  const dc = { mt: 0, ds: [] }; // Điều chỉnh KL: MT thay đổi do phiếu điều chỉnh/cân đối/kiểm kê (không phải sản xuất, mượn, xuất bán)
  const xb = {}, tatToan = {}; // xuất bán trong ngày + bút toán tất toán (XB/CDXB/KQL) tại kho xuất hàng
  GBC_COT.forEach(([k]) => { if (k) { cot[k] = { mt: 0, bd: 0 }; xb[k] = { mt: 0, bd: 0, n: 0 }; tatToan[k] = { list: [] }; } });
  for (const p of RP()) {
    if (!E.isActive(p) || p.ngay > ngay) continue;
    const k = map[p.kho], c = E.calc(p, thm), dm = c.nMT + c.sMT - c.xMT, db = c.nBD + c.sBD - c.xBD;
    if (k) { cot[k].mt += dm; cot[k].bd += db; if (p.ngay < ngay) tonDau[k] = (tonDau[k] || 0) + dm; }
    if (p.ngay !== ngay) continue;
    r.soPhieu++;
    if (k && GBC_NHOM_DC.includes(nhomHT(p.hinhThuc)) && Math.abs(dm) >= 0.005) { dc.mt += dm; dc.ds.push(p); }
    if (p.hinhThuc === 'NTP') r.nhapGo += +p.klGo || 0;
    if (/^MUON/.test(p.hinhThuc || '')) { if (p.loai === 'XK') r.muonRa += c.xMT; else r.muonVao += c.nMT + c.sMT; }
    if ((k === 'tienSa' || k === 'dungQuat') && ['XB', 'CDXB', 'KQL'].includes(p.hinhThuc)) {
      if (p.hinhThuc === 'XB' && p.loai === 'XK') { xb[k].mt += c.xMT; xb[k].bd += c.xBD; xb[k].n++; }
      else tatToan[k].list.push(p);
    }
  }
  const r2 = v => Math.round(v * 100) / 100;
  const out = { soPhieu: r.soPhieu, nhapGo: r2(r.nhapGo), muonTra: r2(r.muonRa - r.muonVao), muonRa: r2(r.muonRa), muonVao: r2(r.muonVao), cot: {}, dung: new Set(Object.values(map).filter(Boolean)) };
  GBC_COT.forEach(([k]) => { if (k) out.cot[k] = { mt: r2(cot[k].mt), bd: r2(cot[k].bd) }; });
  out.dieuChinh = r2(-dc.mt); out.dieuChinhDs = dc.ds;
  out.tonDauNgay = r2(GBC_NHA_MAY.reduce((a, k) => a + (out.dung.has(k) ? (tonDau[k] || 0) : 0), 0));
  // Cân đối BDMT xuất hàng: ngày có xuất bán tại Tiên Sa/Dung Quất -> KL thực tế MT = MT xuất bán,
  // Độ ẩm cân đối = 100% − độ khô xuất bán; ô tồn kho xuất hàng = tồn TRƯỚC xuất bán và tất toán
  // (Web App lấy làm "MT kho/BDMT kho"). Mỗi lần chỉ cân đối 1 kho -> chọn kho xuất nhiều nhất.
  const khoXB = ['tienSa', 'dungQuat'].filter(k => out.dung.has(k) && xb[k].n && xb[k].mt > 0).sort((a, b) => xb[b].mt - xb[a].mt);
  out.xbKhoKhac = khoXB.slice(1);
  if (khoXB.length) {
    const k = khoXB[0];
    // Chênh lệch đã tất toán trong phần mềm (CDXB/KQL) -> Web App ghi Điều chỉnh = 0, chỉ trừ KL thực tế.
    // Ô kho xuất hàng = tồn cuối ngày + lượng xuất bán (để Tồn CK − KL thực tế = tồn thật đầu ngày sau).
    const tt = tatToan[k].list, ghiChu = tt.length ? tt.map(p => (p.soCT || p.hinhThuc) + (p.ghiChu ? ': ' + p.ghiChu : '')).join('; ') : 'không có chênh lệch cần tất toán';
    out.candoi = { cot: k, kho: k === 'tienSa' ? 'Kho Tiên Sa' : 'Kho Dung Quất', mtThucTe: r2(xb[k].mt), bdThucTe: r2(xb[k].bd), doAm: r2((1 - xb[k].bd / xb[k].mt) * 100), n: xb[k].n,
      cuoiNgay: out.cot[k], tatToan: tt, ghiChu: ghiChu.slice(0, 300) };
    out.cot[k] = { mt: r2(cot[k].mt + xb[k].mt), bd: r2(cot[k].bd + xb[k].bd) };
  }
  // Kiểm kê vét bãi: lô có biên bản kiểm kê đúng ngày này (đóng lô), cộng các kho thuộc đơn vị
  const vb = { mt: 0, bd: 0, clMt: 0, clBd: 0, lo: [] };
  (S.danhMuc.lo || []).forEach(l => {
    const kk = l.kiemKe; if (!kk || kk.ngay !== ngay) return;
    let co = false;
    (kk.rows || []).forEach(x => { if (!map[x.kho] || !(+x.dk > 0)) return; co = true; const bd = +x.bd || 0, sbd = +x.sbd || 0;
      vb.mt += bd / x.dk; vb.bd += bd; vb.clMt += (bd - sbd) / x.dk; vb.clBd += bd - sbd; });
    if (co) vb.lo.push(l.ma);
  });
  // Kho xuất hàng đã hết MT nhưng còn BDMT dư (bán theo độ khô chứng thư khác độ khô lô): Web App vẫn báo tồn BDMT đó từ ngày sau → cần tất toán
  out.bdDu = ['tienSa', 'dungQuat'].filter(k => out.dung.has(k)).map(k => { const c = out.candoi && out.candoi.cot === k ? out.candoi.cuoiNgay : out.cot[k]; return { k, kho: k === 'tienSa' ? 'Kho Tiên Sa' : 'Kho Dung Quất', mt: c.mt, bd: c.bd }; })
    .filter(x => Math.abs(x.mt) < 0.005 && Math.abs(x.bd) >= 0.05);
  if (vb.lo.length) out.vetBai = { ngay, lo: vb.lo, mt: r2(vb.mt), bd: r2(vb.bd), clMt: r2(vb.clMt), clBd: r2(vb.clBd) };
  return out;
}
function gbcLink(cf, ngay, v) {
  const q = new URLSearchParams({ nguon: 'app_kho', donVi: cf.donVi, ngayTonKho: ngay });
  GBC_COT.forEach(([k]) => { if (k && v.dung.has(k)) { q.set(k + 'MT', v.cot[k].mt); q.set(k + 'BDMT', v.cot[k].bd); } });
  q.set('nhapGo', v.nhapGo); q.set('muonTra', v.muonTra); q.set('dieuChinh', v.dieuChinh); q.set('tonDauNgayApp', v.tonDauNgay); q.set('soPhieuApp', v.soPhieu);
  if (v.vetBai) { q.set('kiemKeVetBai', '1'); q.set('thoiDiemVetBai', v.vetBai.ngay); q.set('klUocTinhConLai', v.vetBai.mt); q.set('chenhLechVetBai', v.vetBai.clMt); }
  if (v.candoi) { q.set('candoiCo', '1'); q.set('candoiKho', v.candoi.kho); q.set('candoiDoAm', v.candoi.doAm); q.set('candoiMTThucTe', v.candoi.mtThucTe); q.set('candoiGhiChuApp', v.candoi.ghiChu); }
  if (appInfo && appInfo.version) q.set('phienBanApp', appInfo.version);
  return cf.url.replace(/[?#].*$/, '') + '?' + q.toString();
}
// ---- Lưu lại từng lần mở gửi: đúng số liệu đã điền sang Web App, để đối chiếu / tra cứu sau này ----
const GBC_NHAN = { nhapGo: 'Nhập gỗ keo', muonTra: 'Mượn / trả', dieuChinh: 'Điều chỉnh KL', tonDauNgayApp: 'Tồn đầu ngày (phần mềm)', soPhieuApp: 'Số phiếu trong ngày', kiemKeVetBai: 'Kiểm kê vét bãi', thoiDiemVetBai: 'Thời điểm vét bãi', klUocTinhConLai: 'KL ước tính còn lại', chenhLechVetBai: 'Chênh lệch vét bãi', candoiCo: 'Cân đối BDMT xuất hàng', candoiKho: 'Kho cân đối', candoiDoAm: 'Độ ẩm cân đối (%)', candoiMTThucTe: 'KL thực tế xuất', candoiGhiChuApp: 'Ghi chú cân đối' };
const gbcNhan = k => { const m = k.match(/^(\w+?)(MT|BDMT)$/); if (m) { const c = GBC_COT.find(x => x[0] === m[1]); return (c ? c[1] : m[1]) + ' – ' + m[2]; } return GBC_NHAN[k] || k; };
function gbcThamSo(cf, ngay, v) { const o = {}; new URL(gbcLink(cf, ngay, v)).searchParams.forEach((val, k) => { if (!['nguon', 'phienBanApp', 'donVi', 'ngayTonKho'].includes(k)) o[k] = val; }); return o; }
const gbcLichSu = () => ((S.company && S.company.dongBo && S.company.dongBo.lichSuGui) || []);
const gbcLanTruoc = (ngay, donVi) => gbcLichSu().filter(x => x.ngay === ngay && x.donVi === donVi);
function gbcKhac(a, b) { // các mục khác nhau giữa 2 bộ số liệu đã / sẽ gửi
  const out = [], keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  keys.forEach(k => { const x = a[k], y = b[k], nx = parseFloat(x), ny = parseFloat(y), so = x != null && y != null && isFinite(nx) && isFinite(ny) && /^-?[\d.]+$/.test(String(x)) && /^-?[\d.]+$/.test(String(y)); if (so ? Math.abs(nx - ny) > 0.0049 : String(x ?? '') !== String(y ?? '')) out.push({ k, truoc: x, nay: y }); });
  return out;
}
const gbcSoTxt = x => (x == null ? '—' : isFinite(parseFloat(x)) && /^-?[\d.]+$/.test(String(x)) ? f2(parseFloat(x)) : esc(String(x)));
function gbcXemLan(r) {
  const rows = Object.entries(r.thamSo).map(([k, v]) => `<tr><td>${esc(gbcNhan(k))}</td><td class="num">${gbcSoTxt(v)}</td></tr>`).join('');
  modal(`Số liệu đã điền sang Web App – ngày ${dVN(r.ngay)} · lần ${r.lan}`, `<p class="muted">${esc(r.donVi)} · mở lúc ${esc(r.luc)}${r.phienBan ? ' · phần mềm bản ' + esc(r.phienBan) : ''}${r.daLuu ? ' · <b>đã xác nhận lưu trên Web App lúc ' + esc(r.daLuu) + '</b>' : ' · chưa xác nhận đã bấm Lưu trên Web App'}</p><table class="g compact"><thead><tr><th>Mục</th><th class="num">Giá trị đã điền</th></tr></thead><tbody>${rows}</tbody></table>`, [{ label: 'Đóng', cls: 'pri' }]);
}
function gbcCaiDatHtml() {
  const cf = gbcCfg();
  return `<div class="panel"><details><summary style="cursor:pointer;padding:14px 16px;font-weight:700">Cài đặt gửi báo cáo tồn ngày lên Web App <span class="muted" style="font-weight:400">${cf.url ? '· đã có địa chỉ' : '· chưa có địa chỉ'}</span></summary>
      <div class="form">
        <label for="gb_url">Địa chỉ Web App</label><input id="gb_url" value="${esc(cf.url)}" placeholder="https://script.google.com/macros/s/…/exec">
        <div class="full muted">Lấy trong Apps Script: Triển khai → Quản lý triển khai → sao chép URL ứng dụng web (kết thúc bằng /exec).</div>
        <label for="gb_dv">Đơn vị báo cáo</label><select id="gb_dv">${GBC_DONVI.map(d => `<option ${d === cf.donVi ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
        ${(S.danhMuc.kho || []).map(k => `<label>Kho ${esc(k.ma)}</label><select data-gbk="${esc(k.ma)}">${GBC_COT.map(([c, t]) => `<option value="${c}" ${cf.map[k.ma] === c ? 'selected' : ''}>${t}</option>`).join('')}</select>`).join('')}
        <div class="full"><button class="btn sm" id="gb_luu">Lưu cài đặt</button></div>
      </div></details></div>`;
}
function gbcCaiDatBind() {
  if (!$('#gb_luu')) return;
    $('#gb_luu').onclick = () => {
      const url = $('#gb_url').value.trim(), map = {};
      document.querySelectorAll('[data-gbk]').forEach(s => { map[s.dataset.gbk] = s.value; });
      if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/(exec|dev)$/.test(url.replace(/[?#].*$/, ''))) return toast('Địa chỉ Web App phải có dạng https://script.google.com/macros/s/…/exec');
      const dupe = GBC_NHA_MAY.concat(['tienSa', 'dungQuat']).filter(c => Object.values(map).filter(x => x === c).length > 1);
      S.company = Object.assign({}, S.company, { dongBo: Object.assign({}, (S.company || {}).dongBo, { url, donVi: $('#gb_dv').value, map }) });
      log('CAI_DAT', null, 'Cài đặt gửi báo cáo tồn ngày: ' + $('#gb_dv').value);
      save(); render(); toast(dupe.length ? 'Đã lưu. Lưu ý: nhiều kho cùng gửi vào một cột – số sẽ được cộng dồn.' : 'Đã lưu cài đặt gửi báo cáo.');
    };
}
VIEWS['gui-bao-cao'] = {
  html() {
    const cf = gbcCfg(), ngay = GBC.ngay || addDaysISO(todayISO(), -1), v = gbcTinh(ngay, cf.map);
    const am = GBC_COT.filter(([k]) => k && v.dung.has(k) && (v.cot[k].mt < -0.005 || v.cot[k].bd < -0.005)).map(([k, t]) => t);
    const urlOk = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/(exec|dev)$/.test(cf.url.replace(/[?#].*$/, ''));
    const lanTr = gbcLanTruoc(ngay, cf.donVi), khacTr = lanTr.length ? gbcKhac(lanTr[lanTr.length - 1].thamSo, gbcThamSo(cf, ngay, v)) : null;
    const row = (t, mt, bd, note) => `<tr><td>${t}</td><td class="num">${mt == null ? '' : f2(mt)}</td><td class="num">${bd == null ? '' : f2(bd)}</td><td class="muted" style="font-size:12.5px">${note || ''}</td></tr>`;
    return `
    <div class="panel"><header><h2>Gửi báo cáo tồn kho ngày lên Web App</h2><span class="hint">Số liệu điền vào trang "Nhập Tồn Kho" của Web App Quản lý tồn kho dăm (sheet Form Responses 1). Bạn đăng nhập Google, xem lại rồi bấm Lưu trên Web App.</span></header>
      <div class="bar-f"><label>Ngày tồn kho <input type="date" id="gb_ngay" value="${esc(ngay)}"></label><span class="muted">Đơn vị: <b>${esc(cf.donVi)}</b> · ${v.soPhieu} phiếu trong ngày${lanTr.length ? ` · đã mở gửi ${lanTr.length} lần, gần nhất lúc ${esc(lanTr[lanTr.length - 1].luc)}` : ''}</span></div>
      ${khacTr ? (khacTr.length ? `<div class="msg warn"><b>Số liệu hiện tại khác lần mở gửi gần nhất (${esc(lanTr[lanTr.length - 1].luc)}):</b><br>${khacTr.map(d => `${esc(gbcNhan(d.k))}: ${gbcSoTxt(d.truoc)} → <b>${gbcSoTxt(d.nay)}</b>`).join('<br>')}<br>Gửi lại sẽ sửa báo cáo ngày này trên Web App.</div>` : `<div class="msg ok">Số liệu hiện tại giống hệt lần mở gửi gần nhất.</div>`) : ''}
      ${!v.soPhieu ? `<div class="msg warn">Ngày ${esc(ngay)} chưa có phiếu nào trong phần mềm – kiểm tra đã nhập đủ số liệu ngày này chưa trước khi gửi.</div>` : ''}
      ${v.bdDu.map(x => `<div class="msg warn"><b>${esc(x.kho)} đã hết MT nhưng còn ${f2(x.bd)} BDMT dư</b> (chênh độ khô giữa hàng bán theo chứng thư và độ khô lô). Web App sẽ báo tồn ${f2(x.bd)} BDMT cho kho này từ ngày sau. Tất toán trước khi gửi: <a href="#danh-gia">Cân đối kho định kỳ</a> hoặc phiếu cân đối xuất bán / kết quả lô, rồi mở lại màn này.</div>`).join('')}
      ${am.length ? `<div class="msg err">Tồn đang âm ở ${esc(am.join(', '))} – Web App không nhận số âm. Kiểm tra lại phiếu trước khi gửi. ${dcamNutLap('')}</div>` : ''}
      <table class="tbl"><thead><tr><th>Mục trên Web App</th><th class="num">MT</th><th class="num">BDMT</th><th>Cách tính trong phần mềm</th></tr></thead><tbody>
      ${GBC_COT.filter(([k]) => k && v.dung.has(k)).map(([k, t]) => row(t, v.cot[k].mt, v.cot[k].bd, (v.candoi && v.candoi.cot === k ? `Tồn cuối ngày kho ${esc(Object.keys(cf.map).filter(m => cf.map[m] === k).join(', '))} (${f2(v.candoi.cuoiNgay.mt)} MT / ${f2(v.candoi.cuoiNgay.bd)} BDMT) + lượng xuất bán trong ngày – Web App lấy làm "MT kho", ngày sau trừ KL thực tế ra đúng tồn thật` : 'Tồn cuối ngày kho ' + esc(Object.keys(cf.map).filter(m => cf.map[m] === k).join(', '))))).join('')}
      ${row('Nhập gỗ keo trong ngày', v.nhapGo, null, 'Tổng KL gỗ keo của phiếu NTP trong ngày')}
      ${row('Mượn / trả', v.muonTra, null, `Cho mượn/trả đi ${f2(v.muonRa)} − nhận mượn/được trả ${f2(v.muonVao)} (dương = hàng ra, âm = hàng vào)`)}
      ${row('Tồn kho đầu ngày (đối chiếu)', v.tonDauNgay, null, 'Tồn kho nhà máy cuối ngày hôm trước – Web App giữ số Đầu kỳ dự kiến của nó, số này chỉ để so')}
      ${row('Điều chỉnh KL (chênh lệch độ ẩm)', v.dieuChinh, null, v.dieuChinhDs.length ? `= −(MT thay đổi do ${v.dieuChinhDs.length} phiếu điều chỉnh / cân đối / kiểm kê: ${esc([...new Set(v.dieuChinhDs.map(p => p.hinhThuc))].join(', '))}) – để "Nhập trong kỳ" trên Web App ra đúng sản lượng, định mức không bị lệch` : 'Không có phiếu điều chỉnh / cân đối / kiểm kê trong ngày')}
      </tbody></table>
      <h3 style="margin:16px 0 6px">Cân đối BDMT xuất hàng</h3>
      ${v.candoi ? `<table class="tbl"><tbody>
        ${row('Kho xuất hàng cần cân đối', null, null, esc(v.candoi.kho) + ` – ${v.candoi.n} phiếu xuất bán trong ngày`)}
        ${row('Khối lượng thực tế', v.candoi.mtThucTe, v.candoi.bdThucTe, 'Tổng phiếu xuất bán (XB) trong ngày')}
        <tr><td>Độ ẩm cân đối (%)</td><td class="num">${f2(v.candoi.doAm)}</td><td></td><td class="muted" style="font-size:12.5px">= 100% − độ khô xuất bán (${f4(v.candoi.bdThucTe / v.candoi.mtThucTe)})</td></tr>
        <tr><td>Điều chỉnh MT / BDMT</td><td class="num">0,00</td><td class="num">0,00</td><td class="muted" style="font-size:12.5px">Đã tất toán trong phần mềm – Web App không tính lại. ${v.candoi.tatToan.length ? 'Phiếu tất toán: ' + esc(v.candoi.tatToan.map(p => p.soCT || p.hinhThuc).join(', ')) : 'Ngày này không có phiếu CDXB/KQL tại kho xuất hàng.'}</td></tr>
        </tbody></table>${v.xbKhoKhac.length ? `<div class="msg warn">Ngày này còn xuất bán ở ${esc(v.xbKhoKhac.map(k => k === 'tienSa' ? 'Kho Tiên Sa' : 'Kho Dung Quất').join(', '))} – Web App mỗi lần chỉ cân đối 1 kho, kho còn lại nhập tay trên Web App.</div>` : ''}`
      : '<p class="muted">Không có phiếu xuất bán tại kho xuất hàng trong ngày – không gửi cân đối.</p>'}
      <h3 style="margin:16px 0 6px">Kiểm kê vét bãi</h3>
      ${v.vetBai ? `<table class="tbl"><tbody>
        ${row('Thời điểm vét bãi', null, null, esc(v.vetBai.ngay) + ' – biên bản kiểm kê lô ' + esc(v.vetBai.lo.join(', ')))}
        ${row('KL ước tính còn lại ở kho', v.vetBai.mt, v.vetBai.bd, 'Tồn thực tế theo biên bản (MT = BDMT ÷ độ khô kiểm kê) – Web App nhận cột MT')}
        ${row('Chênh lệch sau vét bãi', v.vetBai.clMt, v.vetBai.clBd, 'Thực tế − sổ sách lúc kiểm kê – Web App nhận cột MT')}
        </tbody></table>` : '<p class="muted">Không có biên bản kiểm kê lô đúng ngày này – không gửi vét bãi.</p>'}
      <div class="bar-f" style="margin-top:12px"><button class="btn pri" id="gb_gui" ${urlOk && !am.length ? '' : 'disabled'}>Mở Web App để gửi</button>${urlOk ? '' : '<span class="muted">Chưa có địa chỉ Web App – nhập ở <a href="#cai-dat">Cài đặt &amp; sao lưu → Cài đặt gửi báo cáo</a>.</span>'}</div>
    </div>
    <div class="panel"><header><h2>Lịch sử đã mở gửi</h2></header><div class="muted" style="font-size:12.5px;padding:8px 16px 0">Mỗi lần bấm "Mở Web App để gửi", phần mềm lưu lại đúng số liệu đã điền sang Web App. Phần mềm không biết bạn có bấm Lưu trên Web App hay không – bấm "Đã lưu" sau khi lưu xong để đánh dấu.</div>
      ${gbcLichSu().length ? `<div class="tw"><table class="g compact"><thead><tr><th>Ngày tồn kho</th><th>Lần</th><th>Đơn vị</th><th>Mở lúc</th><th class="num">Nhập gỗ</th><th class="num">Mượn / trả</th><th class="num">Điều chỉnh</th><th class="num">Số phiếu</th><th>Đã lưu trên Web App</th><th></th></tr></thead><tbody>
      ${gbcLichSu().slice().reverse().slice(0, 200).map(r => `<tr><td>${dVN(r.ngay)}</td><td class="num">${r.lan}</td><td>${esc(r.donVi)}</td><td>${esc(r.luc)}</td><td class="num">${gbcSoTxt(r.thamSo.nhapGo)}</td><td class="num">${gbcSoTxt(r.thamSo.muonTra)}</td><td class="num">${gbcSoTxt(r.thamSo.dieuChinh)}</td><td class="num">${gbcSoTxt(r.thamSo.soPhieuApp)}</td><td>${r.daLuu ? esc(r.daLuu) : `<button class="btn sm" data-gbluu="${esc(r.id)}">Đã lưu</button>`}</td><td><button class="btn sm" data-gbxem="${esc(r.id)}">Xem số liệu</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Chưa mở gửi lần nào.</div>'}
    </div>
`;
  },
  bind() {
    bindDcam();
    if (NATIVE && !(appInfo && appInfo.version)) window.native.info().then(i => { appInfo = Object.assign(appInfo || {}, { version: i.version }); }).catch(() => {});
    $('#gb_ngay').onchange = e => { GBC.ngay = e.target.value; render(); };
    document.querySelectorAll('[data-gbxem]').forEach(bt => bt.onclick = () => { const r = gbcLichSu().find(x => x.id === bt.dataset.gbxem); if (r) gbcXemLan(r); });
    document.querySelectorAll('[data-gbluu]').forEach(bt => bt.onclick = () => {
      const ds = gbcLichSu().map(x => (x.id === bt.dataset.gbluu ? Object.assign({}, x, { daLuu: new Date().toLocaleString('vi-VN') }) : x));
      S.company = Object.assign({}, S.company, { dongBo: Object.assign({}, S.company.dongBo, { lichSuGui: ds }) });
      log('GUI_BAO_CAO', null, 'Xác nhận đã lưu trên Web App: ' + (ds.find(x => x.id === bt.dataset.gbluu) || {}).ngay); save(); render();
    });
    const b = $('#gb_gui');
    if (b) b.onclick = () => {
      const cf = gbcCfg(), ngay = GBC.ngay || addDaysISO(todayISO(), -1), v = gbcTinh(ngay, cf.map), thamSo = gbcThamSo(cf, ngay, v);
      const lanTr = gbcLanTruoc(ngay, cf.donVi), cuoi = lanTr[lanTr.length - 1], khac = cuoi ? gbcKhac(cuoi.thamSo, thamSo) : null;
      const go = () => {
        window.open(gbcLink(cf, ngay, v), '_blank');
        const luc = new Date().toLocaleString('vi-VN'), r = { id: 'G' + Date.now().toString(36), ngay, donVi: cf.donVi, luc, lan: lanTr.length + 1, phienBan: appInfo && appInfo.version || '', thamSo };
        let ds = gbcLichSu().concat([r]); if (ds.length > 600) ds = ds.slice(ds.length - 600);
        const daGui = Object.assign({}, (S.company.dongBo || {}).daGui); daGui[ngay] = luc;
        S.company = Object.assign({}, S.company, { dongBo: Object.assign({}, S.company.dongBo, { lichSuGui: ds, daGui }) });
        log('GUI_BAO_CAO', null, `Mở Web App gửi báo cáo tồn ngày ${ngay} – ${cf.donVi} (lần ${r.lan})`);
        save(); render(); toast('Đã mở Web App và lưu số liệu lần gửi này – kiểm tra rồi bấm Lưu ở đó.');
      };
      if (cuoi) modal('Ngày này đã mở gửi', `<p>Ngày ${esc(ngay)} (${esc(cf.donVi)}) đã mở Web App <b>${lanTr.length} lần</b>, gần nhất lúc ${esc(cuoi.luc)}${cuoi.daLuu ? ' (đã xác nhận lưu trên Web App)' : ' (chưa xác nhận đã bấm Lưu)'}. Gửi lại sẽ thành bản <b>sửa</b> báo cáo ngày đó trên Web App (Web App tự chuyển sang "Cập nhật", chỉ giữ một dòng cho mỗi đơn vị + ngày).</p>
        ${khac.length ? `<p><b>Số liệu khác lần trước:</b></p><table class="g compact"><tbody>${khac.map(d => `<tr><td>${esc(gbcNhan(d.k))}</td><td class="num">${gbcSoTxt(d.truoc)}</td><td class="num"><b>${gbcSoTxt(d.nay)}</b></td></tr>`).join('')}</tbody></table>` : '<p>Số liệu <b>giống hệt</b> lần trước – không cần gửi lại nếu lần trước đã bấm Lưu.</p>'}`, [{ label: 'Huỷ' }, { label: 'Vẫn mở', cls: 'pri', fn: go }]);
      else go();
    };
  },
};
VIEWS['so-nhat-ky'] = {
  html() {
    const L = lists(), thm = E.thMap(S.tieuHao), R = RP(), from = NKK.from || '0000', to = NKK.to || '9999';
    const base = R.filter(p => E.isActive(p) && (!NKK.kho || p.kho === NKK.kho) && (!NKK.dot || p.dot === NKK.dot));
    const val = p => { const c = E.calc(p, thm); return p.loai === 'XK' ? [0, 0, c.xMT, c.xBD] : [c.nMT + c.sMT, c.nBD + c.sBD, 0, 0]; };
    // Tồn đầu lô (TON_DAU) là tồn đầu của lô, không phải nhập/xuất: không đưa vào dòng phát sinh; khi lọc đúng một lô thì cộng vào tồn đầu kỳ
    const carry = p => p.nguon === 'TON_DAU', flow = base.filter(p => !carry(p));
    let tM = 0, tB = 0; flow.filter(p => p.ngay < from).forEach(p => { const v = val(p); tM += v[0] - v[2]; tB += v[1] - v[3]; });
    if (NKK.dot) base.filter(p => carry(p) && p.loai === 'TT').forEach(p => { const v = val(p); tM += v[0]; tB += v[1]; });
    const oB = tB, RM = new Map(R.map(p => [p.id, p])), q = NKK.q.trim().toLowerCase();
    const doiUng = p => { const pr = (p.pairId && RM.get(p.pairId)) || (p.refN && RM.get(p.refN)) || (p.refX && RM.get(p.refX)); return pr ? (pr.loai === 'XK' ? '← ' : '→ ') + pr.kho + (pr.soCT ? ' · ' + pr.soCT : '') : p.doiTac ? 'ĐT ' + p.doiTac : ''; };
    const kieus = [...new Set(base.map(kieuOf))].sort();
    const ky = flow.filter(p => p.ngay >= from && p.ngay <= to).sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.loai === 'XK') - (b.loai === 'XK') || String(a.soCT || '').localeCompare(String(b.soCT || '')));
    const out = []; let ym = null, mm = [0, 0, 0, 0], tot = [0, 0, 0, 0], n = 0;
    const loc = p => (!NKK.ht || p.hinhThuc === NKK.ht) && (!NKK.kieu || kieuOf(p) === NKK.kieu) && (!q || [p.soCT, p.ghiChu, p.hinhThuc, p.kho, p.dot, p.doiTac].join(' ').toLowerCase().includes(q));
    const loc0 = !(NKK.ht || NKK.kieu || q);
    ky.forEach(p => {
      const y = p.ngay.slice(0, 7); if (y !== ym) { if (ym && loc0) out.push({ sub: `Cộng tháng ${ym.slice(5)}/${ym.slice(0, 4)}`, v: mm, t: tB }); ym = y; mm = [0, 0, 0, 0]; }
      const v = val(p); tM += v[0] - v[2]; tB += v[1] - v[3]; v.forEach((x, i) => (mm[i] += x));
      if (!loc(p)) return; n++; v.forEach((x, i) => (tot[i] += x));
      out.push({ p, v, t: tB, du: doiUng(p) });
    });
    if (ym && loc0) out.push({ sub: `Cộng tháng ${ym.slice(5)}/${ym.slice(0, 4)}`, v: mm, t: tB });
    const nm = x => (x ? f2(x) : '');
    const coCon = out.some(r => r.sub); // có dòng cộng tháng thì các dòng phiếu là con của tháng
    const body = out.slice(0, NKK.lim).map(r => r.sub ? `<tr class="sub"><td colspan="8">${r.sub}</td><td class="num">${f2(r.v[0])}</td><td class="num">${f2(r.v[1])}</td><td class="num">${f2(r.v[2])}</td><td class="num">${f2(r.v[3])}</td><td></td><td class="num">${f2(r.t)}</td><td></td></tr>`
      : `<tr class="click${coCon ? ' kid' : ''}" data-id="${r.p.id}"><td class="num muted">${''}</td><td${coCon ? ' class="kid-l"' : ''}>${dVN(r.p.ngay)}</td><td><b>${esc(r.p.soCT || '')}</b></td><td>${esc(kieuOf(r.p))}</td><td>${esc(r.p.hinhThuc)}</td><td>${esc(r.p.kho)}</td><td class="muted">${esc(r.du)}</td><td>${esc(r.p.dot)}</td><td class="num">${nm(r.v[0])}</td><td class="num">${nm(r.v[1])}</td><td class="num">${nm(r.v[2])}</td><td class="num">${nm(r.v[3])}</td><td class="num">${f4((r.v[0] || r.v[2]) > 0 && (r.v[1] || r.v[3]) > 0 ? (r.v[1] || r.v[3]) / (r.v[0] || r.v[2]) : null)}</td><td class="num ${sgn(r.t)}"><b>${f2(r.t)}</b></td><td class="wrap muted">${esc((r.p.ghiChu || '').slice(0, 140))}</td></tr>`).join('');
    let i = 0; const bodyN = body.replace(/<td class="num muted"><\/td>/g, () => `<td class="num muted">${++i}</td>`);
    const sel2 = (id, opts, cur, all) => `<select id="${id}"><option value="">${all}</option>${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    return `${sfTopBar('so-nhat-ky')}<div class="panel"><div class="bar-f">
      <input type="search" id="nk_q" placeholder="Tìm số phiếu, diễn giải…" value="${esc(NKK.q)}" style="min-width:200px">
      <label>Từ <input type="date" id="nk_f" value="${NKK.from}"></label><label>đến <input type="date" id="nk_t" value="${NKK.to}"></label>
      ${sel2('nk_k', L.kho, NKK.kho, 'Mọi kho')}${sel2('nk_d', L.dot, NKK.dot, 'Mọi lô')}${sel2('nk_h', L.hinhThuc, NKK.ht, 'Mọi hình thức')}${sel2('nk_ki', kieus, NKK.kieu, 'Mọi kiểu phiếu')}
      <span style="flex:1"></span><span class="muted">${n} phiếu</span><button class="btn sm" id="nk_in">In / PDF</button><button class="btn sm pri" id="nk_x">Xuất Excel</button></div>
      <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:12px 16px">
        <div><small>Tồn đầu kỳ</small><strong class="${sgn(oB)}">${f2(oB)}</strong><em>BDMT${NKK.kho ? ' · kho ' + esc(NKK.kho) : ' · mọi kho'}</em></div>
        <div><small>Nhập trong kỳ</small><strong>${f2(tot[1])}</strong><em>BDMT · ${f2(tot[0])} MT</em></div>
        <div><small>Xuất trong kỳ</small><strong>${f2(tot[3])}</strong><em>BDMT · ${f2(tot[2])} MT</em></div>
        <div><small>Tồn cuối kỳ</small><strong class="${sgn(tB)}">${f2(tB)}</strong><em>BDMT · ${f2(tM)} MT</em></div></div>
      <div class="tw" style="max-height:calc(100vh - 300px)"><table class="g nkk"><thead><tr><th class="num">STT</th><th>Ngày</th><th>Số phiếu</th><th>Kiểu phiếu</th><th>HT</th><th>Kho</th><th>Đối ứng</th><th>Lô</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Độ khô</th><th class="num">Tồn BDMT</th><th>Diễn giải</th></tr></thead>
      <tbody><tr class="sub"><td colspan="13">Tồn đầu kỳ</td><td class="num">${f2(oB)}</td><td></td></tr>${bodyN || '<tr><td colspan="15" class="empty">Không có phiếu.</td></tr>'}
      ${out.length > NKK.lim ? `<tr><td colspan="15" class="empty">Đang hiện ${NKK.lim} / ${out.length} dòng. <button class="btn sm" id="nk_more">Hiện thêm 800</button></td></tr>` : ''}</tbody>
      <tfoot><tr><td colspan="8">Cộng phát sinh (${n} phiếu)</td><td class="num">${f2(tot[0])}</td><td class="num">${f2(tot[1])}</td><td class="num">${f2(tot[2])}</td><td class="num">${f2(tot[3])}</td><td></td><td class="num">${f2(tB)}</td><td></td></tr></tfoot></table></div>
      <div class="pad muted" style="font-size:12px;padding:8px 16px">Bấm một dòng để mở phiếu. Tồn BDMT lũy kế tính theo ${NKK.kho ? 'kho đang lọc' : 'mọi kho'} và gồm mọi phiếu (kể cả khi đang lọc hình thức / kiểu / tìm kiếm). Đối ứng: → kho nhận, ← kho xuất của phiếu đi cặp; ĐT = đối tác.</div></div>`;
  },
  bind() {
    sfBind('so-nhat-ky');
    const re = () => { NKK.lim = 800; render(); };
    const on = (id, k) => { const e = $(id); if (e) e.onchange = () => { NKK[k] = e.value; re(); }; };
    on('#nk_f', 'from'); on('#nk_t', 'to'); on('#nk_k', 'kho'); on('#nk_d', 'dot'); on('#nk_h', 'ht'); on('#nk_ki', 'kieu');
    $('#nk_q').oninput = e => { NKK.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#nk_q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
    const mo = $('#nk_more'); if (mo) mo.onclick = () => { NKK.lim += 800; render(); };
    bindRowOpen();
    const sang = () => Object.assign(BC, { kind: 'nkk', from: NKK.from, to: NKK.to, kho: NKK.kho, dot: NKK.dot, ht: NKK.ht, loai: '' });
    $('#nk_x').onclick = () => { sang(); reportExcel(reportModel()); };
    $('#nk_in').onclick = () => { sang(); location.hash = 'bao-cao'; };
  },
};
VIEWS['bao-cao'] = {
  html() {
    const L = lists(), trams = [...new Set(S.canXe.map(t => t.tram))].sort();
    const kOpts = BC.kind === 'can' || BC.kind === 'cancT' ? trams : L.kho;
    if (BC.kind === 'the' && !BC.kho) BC.kho = L.kho[0] || '';
    return `<div class="panel"><div class="bar-f">
      <select id="bk">${Object.entries(BC_KINDS).map(([k, t]) => `<option value="${k}" ${BC.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${BC.kind === 'dgl' ? `<label>Tháng <input type="month" id="bto" value="${(BC.to || endOfMonth(prevMonth())).slice(0, 7)}"></label>` : BC.kind === 'lo' ? `<label>Đến ngày <input type="date" id="bden" value="${BC.den || todayISO()}"></label>` : BC.kind === 'cdxb' ? `<label>Lũy kế đến ngày <input type="date" id="bto" value="${BC.to || todayISO()}"></label>` : `<label>Từ <input type="date" id="bfrom" value="${BC.from}"></label><label>đến <input type="date" id="bto" value="${BC.to}"></label>`}
      ${`<select id="bkho">${BC.kind === 'the' ? '' : `<option value="">${BC.kind === 'can' || BC.kind === 'cancT' ? 'Mọi trạm cân' : 'Mọi kho'}</option>`}${kOpts.map(k => `<option ${BC.kho === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`}
      ${['nxt', 'the', 'ct', 'muonCT', 'dcCT', 'kql', 'nkk'].includes(BC.kind) ? sel('bdot', L.dot, BC.dot, 'Mọi lô') : ''}
      ${BC.kind === 'nkk' ? sel('bht', L.hinhThuc, BC.ht, 'Mọi hình thức') + `<select id="bloai"><option value="">Nhập và xuất</option><option value="N" ${BC.loai === 'N' ? 'selected' : ''}>Chỉ nhập</option><option value="X" ${BC.loai === 'X' ? 'selected' : ''}>Chỉ xuất</option></select>` : ''}
      ${BC.kind === 'ct' ? sel('bht', L.hinhThuc, BC.ht, 'Mọi hình thức') + `<select id="bloai"><option value="">Nhập và xuất</option><option value="N" ${BC.loai === 'N' ? 'selected' : ''}>Chỉ nhập</option><option value="X" ${BC.loai === 'X' ? 'selected' : ''}>Chỉ xuất</option></select>` : ''}
      ${BC.kind === 'muonCT' ? sel('bht', S.danhMuc.hinhThuc.filter(h => h.nhom === 'MUON' || h.nhom === 'TRAO_DOI').map(h => h.ma), BC.ht, 'Mọi đối tác') : ''}
      <span style="flex:1"></span>
      <button class="btn" id="bprint">In…</button><button class="btn" id="bpdf">Lưu PDF</button><button class="btn pri" id="bxls">Xuất Excel</button></div>
      <div style="background:var(--preview);padding:18px;overflow:auto;height:calc(100vh - 200px)"><iframe id="bframe" title="Xem trước báo cáo" style="display:block;margin:0 auto;background:#fff;border:0;box-shadow:0 2px 14px rgba(0,0,0,.35)"></iframe></div></div>`;
  },
  bind() {
    const set = (id, k) => { const e = $(id); if (e) e.onchange = () => { BC[k] = e.value; if (k === 'kind') { BC.kho = ''; BC.to = ''; BC.ht = ''; BC.loai = ''; } render(); }; };
    set('#bk', 'kind'); set('#bfrom', 'from'); set('#bto', 'to'); set('#bkho', 'kho'); set('#bdot', 'dot'); set('#bden', 'den'); set('#bht', 'ht'); set('#bloai', 'loai');
    const m = reportModel(), html = reportHtml(m), fr = $('#bframe');
    fr.style.width = m.landscape ? '297mm' : '210mm'; fr.style.minHeight = m.landscape ? '210mm' : '297mm';
    fr.srcdoc = html;
    fr.onload = () => { try { fr.style.height = Math.max(fr.contentDocument.body.scrollHeight + 60, m.landscape ? 794 : 1123) + 'px'; } catch (e) {} };
    const fname = m.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + todayISO();
    $('#bprint').onclick = () => { if (NATIVE) window.native.printHtml({ html, landscape: m.landscape }); else fr.contentWindow.print(); };
    $('#bpdf').onclick = async () => {
      if (!NATIVE) { toast('Chọn "Lưu dưới dạng PDF" trong hộp thoại in.'); fr.contentWindow.print(); return; }
      const p = await window.native.savePdf({ html, landscape: m.landscape, defaultName: fname + '.pdf' });
      if (p) { toastAction('Đã lưu ' + p.split(/[\\/]/).pop(), 'Mở thư mục', () => window.native.reveal(p)); log('XUAT_BAO_CAO', null, `${m.title} (PDF)`); save(); }
    };
    $('#bxls').onclick = () => reportExcel(m);
  },
};


// ---------- Danh mục ----------
VIEWS['danh-muc'] = {
  html() {
    const dm = S.danhMuc, cnt = (f, v) => S.phieu.filter(p => !p.deleted && p[f] === v).length;
    return `<div class="panel"><header><h2>Danh mục kho</h2><span class="hint">Mỗi kho chọn một cách tính độ khô: bình quân thời điểm hoặc thực tế</span><button class="btn pri sm" id="dk_add">Thêm kho</button></header>
    <table class="g"><thead><tr><th>Mã kho</th><th>Tên kho</th><th>Vai trò</th><th>Tính độ khô</th><th>Ghi chú</th><th class="num">Số phiếu</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${dm.kho.map((k, i) => `<tr style="${k.active ? '' : 'opacity:.55'}"><td><b>${esc(k.ma)}</b></td><td>${esc(k.ten)}</td><td>${k.vaiTro === 'KHAC' ? '<span class="muted">Kho khác</span>' : `<span class="lv THAP">${KHO_VAITRO[k.vaiTro]}</span>`}</td><td><b>${DK_TEN[k.dkMethod || 'BQ_TT']}</b></td><td class="muted">${esc(k.ghiChu || '')}</td><td class="num">${cnt('kho', k.ma)}</td><td>${k.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-ek="${i}">Sửa</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục trạm cân</h2><span class="hint">Trạm cân + số phiếu dùng để chống nhập trùng; kho gắn với trạm được gợi ý khi nhập phiếu cân</span><button class="btn pri sm" id="tc_add">Thêm trạm cân</button></header>
    <table class="g"><thead><tr><th>Mã trạm</th><th>Tên</th><th>Kho gắn</th><th class="num">Số phiếu cân</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${(dm.tramCan || []).map((t, i) => `<tr style="${t.active ? '' : 'opacity:.55'}"><td><b>${esc(t.ma)}</b></td><td>${esc(t.ten)}</td><td>${esc(t.kho || '—')}</td><td class="num">${S.canXe.filter(x => x.tram === t.ma).length}</td><td class="muted">${esc(t.ghiChu || '')}</td><td>${t.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-etc="${i}">Sửa</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục đối tác</h2><span class="hint">Nhà máy mượn / trả, đối tác trao đổi, khách mua</span><button class="btn pri sm" id="dt_add">Thêm đối tác</button></header>
    <table class="g"><thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Hình thức mượn</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${(dm.doiTac || []).map((d, i) => `<tr style="${d.active ? '' : 'opacity:.55'}"><td><b>${esc(d.ma)}</b></td><td>${esc(d.ten)}</td><td>${DT_LOAI[d.loai] || d.loai}</td><td>${esc(d.htMuon || '')}</td><td class="muted">${esc(d.ghiChu || '')}</td><td>${d.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}${khoCuaDT(d.ma) ? `<br><span class="tag">kho ${esc(khoCuaDT(d.ma).ma)}</span>` : ''}</td><td style="white-space:nowrap"><button class="btn sm" data-edt="${i}">Sửa</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục lô (đợt vét bãi)</h2><span class="hint">Lô đóng bằng kiểm kê ở mục Kiểm kê & đóng lô; phiếu của lô đã đóng chỉ xem</span><button class="btn pri sm" id="dl_add">Thêm lô</button></header>
    <table class="g"><thead><tr><th>Mã lô</th><th>Tên</th><th>Ngày mở</th><th>Ngày đóng</th><th>Trạng thái</th><th class="num">Số phiếu</th><th></th></tr></thead><tbody>
    ${(dm.lo || []).map((l, i) => `<tr><td><b>${esc(l.ma)}</b></td><td>${esc(l.ten || '')}</td><td>${dVN(l.ngayMo)}</td><td>${dVN(l.ngayDong)}</td><td>${l.trangThai === 'DONG' ? '<span class="muted">Đã đóng</span>' : l.trangThai === 'KIEM_KE' ? '<span class="lv TRUNG_BINH">Chờ duyệt đóng</span>' : 'Đang mở'}</td><td class="num">${S.phieu.filter(p => !p.deleted && p.dot === l.ma).length}</td><td style="white-space:nowrap"><button class="btn sm" data-elo="${i}">Sửa</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><header><h2>Danh mục hình thức nhập / xuất</h2><span class="hint">Chiều và nhóm quyết định hình thức nào hiện khi lập phiếu nhập, phiếu xuất, nhập sản xuất</span><button class="btn sm" id="dh_bulk">Đổi hình thức hàng loạt…</button><button class="btn pri sm" id="dh_add">Thêm hình thức</button></header>
    <table class="g"><thead><tr><th>Mã</th><th>Tên / ý nghĩa</th><th>Dùng cho</th><th>Nhóm</th><th>Cần phiếu đối ứng</th><th class="num">Số phiếu</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${dm.hinhThuc.map((h, i) => `<tr><td><b>${esc(h.ma)}</b></td><td>${esc(h.ten)}</td><td>${HT_HUONG[h.huong]}</td><td>${HT_NHOM[h.nhom] || h.nhom}</td><td>${h.doiUng ? 'Có' : ''}</td><td class="num">${cnt('hinhThuc', h.ma)}</td><td>${h.active ? 'Đang dùng' : '<span class="muted">Ngưng dùng</span>'}</td><td><button class="btn sm" data-eh="${i}">Sửa</button></td></tr>`).join('')}
    </tbody></table>
    <div class="pad muted" style="font-size:12.5px">Nhóm <b>Trung chuyển nội bộ</b> và <b>Trung chuyển xuất bán</b> được xử lý xuất kho đi trước, nhập kho đến sau trong cùng ngày; độ khô phiếu nhập lấy theo phiếu xuất. Nhóm <b>Trung chuyển xuất bán</b> được đưa vào cân đối xuất bán.</div></div>`;
  },
  bind() {
    $('#dk_add').onclick = () => editKho(-1);
    $('#dt_add').onclick = () => editDT(-1);
    document.querySelectorAll('[data-tkdt]').forEach(b => b.onclick = () => { const d0 = S.danhMuc.doiTac.find(x => x.ma === b.dataset.tkdt); if (!d0) return; let ma = 'KTD-' + d0.ma; if (S.danhMuc.kho.some(k => k.ma === ma)) ma += '-2';
      snapshotUndo(); S.danhMuc.kho.push({ ma, ten: 'Kho trao đổi / mượn ' + d0.ten, vaiTro: 'DOI_TAC', dkMethod: 'THUC_TE', doiTac: d0.ma, ghiChu: 'Nhập độ khô thực tế; xuất bán độ khô chứng thư', active: true });
      log('DANH_MUC', null, `Tạo kho đối tác ${ma} cho ${d0.ma}`); save(); render(); toast(`Đã tạo kho ${ma}.`); });
    $('#tc_add').onclick = () => editTram(-1);
    document.querySelectorAll('[data-etc]').forEach(b => b.onclick = () => editTram(+b.dataset.etc));
    document.querySelectorAll('[data-edt]').forEach(b => b.onclick = () => editDT(+b.dataset.edt));
    $('#dl_add').onclick = () => modal('Thêm lô', `<div class="form"><label for="nl_ma">Mã lô</label><input id="nl_ma" placeholder="VD 32026"><label for="nl_ten">Tên</label><input id="nl_ten" placeholder="VD Lô 3 năm 2026"><label for="nl_ngay">Ngày mở</label><input type="date" id="nl_ngay" value="${todayISO()}"></div>`, [{ label: 'Huỷ' }, { label: 'Thêm', cls: 'pri', fn: d => {
      const ma = d.querySelector('#nl_ma').value.trim(); if (!ma || loOf(ma)) { toast(ma ? 'Mã lô đã có.' : 'Nhập mã lô.'); return false; }
      S.danhMuc.lo.push({ ma, ten: d.querySelector('#nl_ten').value.trim() || 'Lô ' + ma, ngayMo: d.querySelector('#nl_ngay').value || todayISO(), trangThai: 'MO' }); log('DANH_MUC', null, 'Thêm lô ' + ma); save(); render();
    } }]);
    document.querySelectorAll('[data-elo]').forEach(b => b.onclick = () => editLo(+b.dataset.elo));
    $('#dh_add').onclick = () => editHT(-1);
    $('#dh_bulk').onclick = () => bulkHT();
    document.querySelectorAll('[data-ek]').forEach(b => b.onclick = () => editKho(+b.dataset.ek));
    document.querySelectorAll('[data-eh]').forEach(b => b.onclick = () => editHT(+b.dataset.eh));
  },
};
function renameCode(field, from, to) {
  let n = 0;
  S.phieu.forEach(p => { if (p[field] === from) { p[field] = to; bump(p); n++; } });
  if (field === 'kho') S.canXe.forEach(t => { if (t.tram === from) t.tram = to; });
  Object.values(S.canMap || {}).forEach(m => { if (field === 'kho') { if (m.kho === from) m.kho = to; if (m.khoDen === from) m.khoDen = to; } else if (m.hinhThuc === from) m.hinhThuc = to; });
  return n;
}
function editLo(i) {
  const l0 = (S.danhMuc.lo || [])[i]; if (!l0) return;
  const dong = l0.trangThai === 'DONG', kiemKe = l0.trangThai === 'KIEM_KE';
  const live = S.phieu.filter(p => !p.deleted && p.dot === l0.ma), nTh = (S.tieuHao || []).filter(t => t.dot === l0.ma).length;
  const refBy = (S.danhMuc.lo || []).filter(x => x !== l0 && x.kiemKe && x.kiemKe.loSau === l0.ma).map(x => x.ma);
  const khoaKy = live.some(p => daKhoa(p.ngay));
  const khoaMa = dong || kiemKe || khoaKy;
  const chanXoa = dong ? 'Lô đã đóng – không xoá.' : kiemKe ? 'Lô đang chờ duyệt đóng – không xoá.' : live.length ? `Lô còn ${live.length} phiếu – chuyển hoặc xoá hết phiếu trước.` : nTh ? `Lô còn ${nTh} dòng tỷ lệ tiêu hao – xoá ở mục Tỷ lệ tiêu hao trước.` : refBy.length ? `Lô ${esc(refBy.join(', '))} đang dùng lô này làm lô kế tiếp.` : '';
  modal(`Sửa lô ${l0.ma}`, `<div class="form">
    <label for="el_ma">Mã lô</label><input id="el_ma" value="${esc(l0.ma)}" ${khoaMa ? 'disabled' : ''}>
    <label for="el_ten">Tên</label><input id="el_ten" value="${esc(l0.ten || '')}">
    <label for="el_ngay">Ngày mở</label><input type="date" id="el_ngay" value="${esc(l0.ngayMo || '')}" ${dong || kiemKe ? 'disabled' : ''}>
    ${khoaMa ? `<div class="full muted">${dong ? 'Lô đã đóng: chỉ sửa tên.' : kiemKe ? 'Lô đang chờ duyệt đóng: chỉ sửa tên.' : 'Lô có phiếu thuộc kỳ đã khoá sổ: không đổi mã lô, chỉ sửa tên và ngày mở.'}</div>` : (live.length || nTh) ? `<div class="full muted">Đổi mã sẽ cập nhật theo ${live.length} phiếu${nTh ? ` và ${nTh} dòng tỷ lệ tiêu hao` : ''} của lô.</div>` : ''}
    ${chanXoa ? `<div class="full muted">Chưa xoá được lô: ${chanXoa}</div>` : ''}<div class="full" id="el_err"></div></div>`,
    [...(chanXoa ? [] : [{ label: 'Xoá', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.lo.splice(i, 1); log('DANH_MUC', null, `Xoá lô ${l0.ma}`); save(); render(); toast(`Đã xoá lô ${l0.ma}.`); } }]),
    { label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = khoaMa ? l0.ma : d.querySelector('#el_ma').value.trim(), ten = d.querySelector('#el_ten').value.trim() || 'Lô ' + ma;
      const ngay = (dong || kiemKe) ? l0.ngayMo : (d.querySelector('#el_ngay').value || l0.ngayMo);
      const err = !ma ? 'Chưa nhập mã lô.' : (S.danhMuc.lo || []).some((x, j) => j !== i && x.ma === ma) ? `Mã lô ${ma} đã có.` : null;
      if (err) { d.querySelector('#el_err').innerHTML = `<div class="msg err">${err}</div>`; return false; }
      snapshotUndo();
      let n = 0;
      if (ma !== l0.ma) {
        n = renameCode('dot', l0.ma, ma);
        (S.tieuHao || []).forEach(t => { if (t.dot === l0.ma) t.dot = ma; });
        Object.values(S.canMap || {}).forEach(m => { if (m.dot === l0.ma) m.dot = ma; });
        S.phieu.forEach(p => { if (p.kqlLo === l0.ma) p.kqlLo = ma; });
        (S.danhMuc.lo || []).forEach(x => { if (x.kiemKe && x.kiemKe.loSau === l0.ma) x.kiemKe.loSau = ma; });
        (S.kiemKe || []).forEach(k => { if (k.dot === l0.ma) k.dot = ma; });
        if (TQ.lo === l0.ma) TQ.lo = ma; if (TL.lo === l0.ma) TL.lo = ma;
      }
      const cu = l0.ma; Object.assign(l0, { ma, ten, ngayMo: ngay });
      log('DANH_MUC', null, cu !== ma ? `Đổi mã lô ${cu} → ${ma} (${n} phiếu)` : `Sửa lô ${ma} – ${ten}`);
      save(); render(); toast(n ? `Đã sửa lô, cập nhật ${n} phiếu.` : 'Đã sửa lô.');
    } }]);
}
function editTram(i) {
  const t0 = i >= 0 ? S.danhMuc.tramCan[i] : { ma: '', ten: '', kho: '', ghiChu: '', active: true };
  const used = i >= 0 ? S.canXe.filter(x => x.tram === t0.ma).length : 0;
  modal(i >= 0 ? `Sửa trạm cân ${t0.ma}` : 'Thêm trạm cân', `<div class="form">
    <label for="tc_ma">Mã trạm</label><input id="tc_ma" value="${esc(t0.ma)}" placeholder="VD QS">
    <label for="tc_ten">Tên trạm</label><input id="tc_ten" value="${esc(t0.ten)}" placeholder="VD Trạm cân Quế Sơn">
    <label for="tc_kho">Kho gắn với trạm</label><select id="tc_kho">${khoOptions(t0.kho, { blank: '— Không gắn —' })}</select>
    <label for="tc_gc">Ghi chú</label><input id="tc_gc" value="${esc(t0.ghiChu || '')}" placeholder="Loại đầu cân, phần mềm cân…">
    <label>Trạng thái</label><label><input type="checkbox" id="tc_act" ${t0.active ? 'checked' : ''}> Đang dùng</label>
    ${used ? `<div class="full muted">Trạm đang có ${used} phiếu cân; đổi mã sẽ cập nhật theo các phiếu cân đó.</div>` : ''}<div class="full" id="tc_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xoá', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.tramCan.splice(i, 1); log('DANH_MUC', null, 'Xoá trạm cân ' + t0.ma); save(); render(); } }] : []),
    { label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#tc_ma').value.trim().toUpperCase(), ten = d.querySelector('#tc_ten').value.trim() || 'Trạm cân ' + ma;
      const err = !ma ? 'Chưa nhập mã trạm.' : S.danhMuc.tramCan.some((x, j) => j !== i && x.ma === ma) ? `Mã ${ma} đã có.` : null;
      if (err) { d.querySelector('#tc_err').innerHTML = `<div class="msg err">${err}</div>`; return false; }
      snapshotUndo();
      const nt = { ma, ten, kho: d.querySelector('#tc_kho').value, ghiChu: d.querySelector('#tc_gc').value.trim(), active: d.querySelector('#tc_act').checked };
      if (i >= 0 && t0.ma !== ma) S.canXe.forEach(x => { if (x.tram === t0.ma) x.tram = ma; });
      if (i >= 0) S.danhMuc.tramCan[i] = nt; else S.danhMuc.tramCan.push(nt);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} trạm cân ${ma} – ${ten}`); save(); render();
    } }]);
}
function editDT(i) {
  const d0 = i >= 0 ? S.danhMuc.doiTac[i] : { ma: '', ten: '', loai: 'MUON', htMuon: '', ghiChu: '', active: true };
  const mh = S.danhMuc.hinhThuc.filter(h => h.nhom === 'MUON' || h.nhom === 'TRAO_DOI').map(h => h.ma);
  modal(i >= 0 ? `Sửa đối tác ${d0.ma}` : 'Thêm đối tác', `<div class="form">
    <label for="dt_ma">Mã</label><input id="dt_ma" value="${esc(d0.ma)}" placeholder="VD QS">
    <label for="dt_ten">Tên</label><input id="dt_ten" value="${esc(d0.ten)}">
    <label for="dt_lo">Loại</label><select id="dt_lo">${Object.entries(DT_LOAI).map(([k, t]) => `<option value="${k}" ${d0.loai === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="dt_ht">Hình thức mượn / trao đổi</label><select id="dt_ht"><option value="">— Không —</option>${mh.map(m => `<option ${m === d0.htMuon ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
    <label for="dt_gc">Ghi chú</label><input id="dt_gc" value="${esc(d0.ghiChu || '')}">
    <label>Trạng thái</label><label><input type="checkbox" id="dt_act" ${d0.active ? 'checked' : ''}> Đang dùng</label><div class="full" id="dt_err"></div></div>`,
    [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#dt_ma').value.trim().toUpperCase(), ten = d.querySelector('#dt_ten').value.trim();
      const err = !ma ? 'Chưa nhập mã.' : S.danhMuc.doiTac.some((x, j) => j !== i && x.ma === ma) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên.' : null;
      if (err) { d.querySelector('#dt_err').innerHTML = `<div class="msg err">${err}</div>`; return false; }
      snapshotUndo();
      const nd = { ma, ten, loai: d.querySelector('#dt_lo').value, htMuon: d.querySelector('#dt_ht').value, ghiChu: d.querySelector('#dt_gc').value.trim(), active: d.querySelector('#dt_act').checked };
      if (i >= 0 && d0.ma !== ma) S.phieu.forEach(p => { if (p.doiTac === d0.ma) p.doiTac = ma; });
      if (i >= 0) S.danhMuc.doiTac[i] = nd; else S.danhMuc.doiTac.push(nd);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} đối tác ${ma} – ${ten}`); save(); render();
    } }]);
}
function editKho(i) {
  const k = i >= 0 ? S.danhMuc.kho[i] : { ma: '', ten: '', vaiTro: 'KHAC', ghiChu: '', active: true };
  const nPhieuKho = i >= 0 ? S.phieu.filter(p => p.kho === k.ma).length : 0;
  const nCanKho = i >= 0 ? S.canXe.filter(t => t.tram === k.ma).length : 0;
  const used = nPhieuKho + nCanKho;
  modal(i >= 0 ? `Sửa kho ${k.ma}` : 'Thêm kho', `<div class="form">
    <label for="k_ma">Mã kho</label><input id="k_ma" value="${esc(k.ma)}" placeholder="VD HAKDN">
    <label for="k_ten">Tên kho</label><input id="k_ten" value="${esc(k.ten)}">
    <label for="k_vt">Vai trò</label><select id="k_vt">${Object.entries(KHO_VAITRO).map(([v, t]) => `<option value="${v}" ${k.vaiTro === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="k_dk">Cách tính độ khô</label><div><select id="k_dk" style="width:100%">${Object.entries(KHO_DK).map(([v, t]) => `<option value="${v}" ${(k.dkMethod || 'BQ_TT') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <div class="muted" style="font-size:12px;margin-top:4px"><b>Bình quân thời điểm</b>: phiếu xuất tự lấy độ khô bình quân (BDMT tồn ÷ MT tồn) của kho ngay lúc xuất.<br><b>Thực tế</b>: phiếu xuất ghi độ khô đo / giám định trên từng phiếu (nhập tay hoặc "Gán độ khô"); phiếu không nhập tay thì tạm tính bình quân thời điểm.</div></div>
    <label for="k_cb" hidden>Chênh chứng thư khi xuất bán</label><select id="k_cb" hidden>${[['', 'Theo vai trò (kho xuất bán: theo tàu; kho khác: tự động)'], ['TAU', 'Cân đối theo tàu – kho về 0 sau mỗi tàu'], ['TU_DONG', 'Cân bằng độ khô tự động sau mỗi phiếu xuất bán']].map(([v, t]) => `<option value="${v}" ${(k.canBangXB || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label for="k_dt">Đối tác (kho đối tác)</label><select id="k_dt"><option value="">— Không —</option>${(S.danhMuc.doiTac || []).map(x => `<option value="${esc(x.ma)}" ${k.doiTac === x.ma ? 'selected' : ''}>${esc(x.ma)} — ${esc(x.ten)}</option>`).join('')}</select>
    <label for="k_gc">Ghi chú</label><input id="k_gc" value="${esc(k.ghiChu || '')}">
    <label>Trạng thái</label><label><input type="checkbox" id="k_act" ${k.active ? 'checked' : ''}> Đang dùng (bỏ chọn để ẩn khỏi danh sách chọn, phiếu cũ giữ nguyên)</label>
    ${used ? `<div class="full msg warn">Không xóa được: đang có ${nPhieuKho} phiếu và ${nCanKho} lượt cân dùng mã này. Đổi mã sẽ cập nhật theo toàn bộ các phiếu. Bỏ chọn "Đang dùng" để ngưng dùng (phiếu cũ giữ nguyên).</div>` : ''}<div class="full" id="k_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xoá', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.kho.splice(i, 1); log('DANH_MUC', null, `Xoá kho ${k.ma}`); save(); render(); } }] : []),
    { label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#k_ma').value.trim().toUpperCase(), ten = d.querySelector('#k_ten').value.trim(), vt = d.querySelector('#k_vt').value;
      const err = !ma ? 'Chưa nhập mã kho.' : S.danhMuc.kho.some((x, j) => j !== i && x.ma === ma) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên kho.' : null;
      if (err) { d.querySelector('#k_err').innerHTML = `<div class="msg err">${err}</div>`; return false; }
      snapshotUndo();
      if (vt === 'NHA_MAY') S.danhMuc.kho.forEach((x, j) => { if (j !== i && x.vaiTro === vt) x.vaiTro = 'KHAC'; });
      const nk = { ma, ten, vaiTro: vt, dkMethod: d.querySelector('#k_dk').value, doiTac: vt === 'DOI_TAC' ? d.querySelector('#k_dt').value : '', canBangXB: d.querySelector('#k_cb').value || undefined, ghiChu: d.querySelector('#k_gc').value.trim(), active: d.querySelector('#k_act').checked };
      if (vt === 'DOI_TAC' && !nk.doiTac) { d.querySelector('#k_err').innerHTML = '<div class="msg err">Kho đối tác phải chọn đối tác.</div>'; return false; }
      if (i >= 0 && (k.dkMethod || 'BQ_TT') !== nk.dkMethod) setTimeout(() => toast('Phiếu mới của kho sẽ theo cách tính mới. Phiếu đã có: Cài đặt → "Áp dụng cách tính độ khô cho phiếu đã có".'), 400);
      let n = 0; if (i >= 0 && k.ma !== ma) n = renameCode('kho', k.ma, ma);
      if (i >= 0) S.danhMuc.kho[i] = nk; else S.danhMuc.kho.push(nk);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} kho ${ma} – ${ten}${n ? ` (đổi mã từ ${k.ma}, cập nhật ${n} phiếu)` : ''}`); save(); render(); toast('Đã lưu danh mục kho.');
    } }]);
}
function editHT(i) {
  const h = i >= 0 ? S.danhMuc.hinhThuc[i] : { ma: '', ten: '', huong: 'NX', nhom: 'KHAC', doiUng: false, active: true };
  const used = i >= 0 ? S.phieu.filter(p => p.hinhThuc === h.ma).length : 0;
  const opts = (o, cur) => Object.entries(o).map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`).join('');
  modal(i >= 0 ? `Sửa hình thức ${h.ma}` : 'Thêm hình thức', `<div class="form">
    <label for="h_ma">Mã</label><input id="h_ma" value="${esc(h.ma)}" placeholder="VD TTXB">
    <label for="h_ten">Tên / ý nghĩa</label><input id="h_ten" value="${esc(h.ten)}">
    <label for="h_hg">Dùng cho</label><select id="h_hg">${opts(HT_HUONG, h.huong)}</select>
    <label for="h_nh">Nhóm</label><select id="h_nh">${opts(HT_NHOM, h.nhom)}</select>
    <label>Đối ứng</label><label><input type="checkbox" id="h_du" ${h.doiUng ? 'checked' : ''}> Xuất kho này phải có phiếu nhập ở kho kia (kiểm tra ghép cặp)</label>
    <label>Trạng thái</label><label><input type="checkbox" id="h_act" ${h.active ? 'checked' : ''}> Đang dùng</label>
    ${used ? `<div class="full muted">Đang có ${used} phiếu dùng mã này. Đổi mã sẽ cập nhật theo toàn bộ các phiếu.</div>` : ''}<div class="full" id="h_err"></div></div>`,
    [...(i >= 0 && !used ? [{ label: 'Xoá', cls: 'danger', fn: () => { snapshotUndo(); S.danhMuc.hinhThuc.splice(i, 1); log('DANH_MUC', null, `Xoá hình thức ${h.ma}`); save(); render(); } }] : []),
    { label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ma = d.querySelector('#h_ma').value.trim().toUpperCase(), ten = d.querySelector('#h_ten').value.trim();
      const err = !ma ? 'Chưa nhập mã.' : S.danhMuc.hinhThuc.some((x, j) => j !== i && x.ma === ma) ? `Mã ${ma} đã có.` : !ten ? 'Chưa nhập tên.' : null;
      if (err) { d.querySelector('#h_err').innerHTML = `<div class="msg err">${err}</div>`; return false; }
      snapshotUndo();
      const nh = { ma, ten, huong: d.querySelector('#h_hg').value, nhom: d.querySelector('#h_nh').value, doiUng: d.querySelector('#h_du').checked, active: d.querySelector('#h_act').checked };
      let n = 0; if (i >= 0 && h.ma !== ma) n = renameCode('hinhThuc', h.ma, ma);
      if (i >= 0) S.danhMuc.hinhThuc[i] = nh; else S.danhMuc.hinhThuc.push(nh);
      log('DANH_MUC', null, `${i >= 0 ? 'Sửa' : 'Thêm'} hình thức ${ma} – ${ten}${n ? ` (đổi mã từ ${h.ma}, cập nhật ${n} phiếu)` : ''}`); save(); render(); toast('Đã lưu danh mục hình thức.');
    } }]);
}


// Tìm phiếu đối ứng của một phiếu chuyển kho: theo cặp gắn sẵn (pairId / cùng phiếu cân), không có thì ghép cùng MT, khác kho, gần ngày nhất
function counterpartMap(list, wantLoai, wantKho, wantHt) {
  const c = cfg(), used = new Set(), res = new Map();
  const pool = S.phieu.filter(q => !q.deleted && q.loai === wantLoai && (!wantKho || q.kho === wantKho) && (!wantHt || q.hinhThuc === wantHt));
  for (const p of list) {
    let q = (p.pairId && pool.find(x => x.id === p.pairId)) || pool.find(x => x.pairId === p.id) || null;
    if (!q && p.nguon === 'CAN') { const pp = pairOf(p); if (pp && pool.includes(pp)) q = pp; }
    if (!q) {
      let best = null, bd = 1e9;
      for (const x of pool) {
        if (used.has(x.id) || x.kho === p.kho || E.r2(x.mt || 0) !== E.r2(p.mt || 0)) continue;
        const dd = Math.abs(Date.parse(x.ngay) - Date.parse(p.ngay)) / 864e5;
        if (dd <= c.pairDayTol && dd < bd) { best = x; bd = dd; }
      }
      q = best;
    }
    if (q && !used.has(q.id)) { used.add(q.id); res.set(p.id, q); }
  }
  return res;
}
function bulkHT(preset) {
  const c = cfg(), L = lists();
  const v = Object.assign({ loai: 'TT', kho: c.khoTrungChuyen, from: 'TT', to: 'TTXB', loai2: true, kho2: c.khoNhaMay, from2: 'TT', to2: 'TTXB', tu: '', den: '' }, preset || {});
  const lo = (id, cur) => `<select id="${id}"><option value="TT" ${cur === 'TT' ? 'selected' : ''}>Phiếu nhập</option><option value="XK" ${cur === 'XK' ? 'selected' : ''}>Phiếu xuất</option><option value="SX" ${cur === 'SX' ? 'selected' : ''}>Nhập sản xuất</option></select>`;
  const d = modal('Đổi hình thức hàng loạt', `<div class="form">
    <label>Phiếu cần đổi</label><div style="display:flex;gap:6px;flex-wrap:wrap">${lo('b_loai', v.loai)}<select id="b_kho">${khoOptions(v.kho, { blank: 'Mọi kho' })}</select></div>
    <label>Hình thức</label><div style="display:flex;gap:6px;align-items:center"><select id="b_from">${htOptions(v.from, '', {})}</select> → <select id="b_to">${htOptions(v.to, '', {})}</select></div>
    <label>Khoảng ngày</label><div style="display:flex;gap:6px"><input type="date" id="b_tu" value="${v.tu}"><input type="date" id="b_den" value="${v.den}"></div>
    <label>Phiếu đối ứng</label><label><input type="checkbox" id="b_pair" ${v.loai2 ? 'checked' : ''}> Đổi luôn phiếu đối ứng ở kho kia</label>
    <label></label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap" id="b_pw"><select id="b_kho2">${khoOptions(v.kho2, { blank: 'Mọi kho' })}</select><select id="b_from2">${htOptions(v.from2, '', {})}</select> → <select id="b_to2">${htOptions(v.to2, '', {})}</select></div>
    <div class="full" id="b_prev"></div></div>`,
    [{ label: 'Huỷ' }, { label: 'Đổi hình thức', cls: 'pri', fn: dd => {
      const pl = plan(dd); if (!pl.main.length) { toast('Không có phiếu nào phù hợp.'); return false; }
      snapshotUndo();
      const chg = (p, to, why) => { const before = JSON.parse(JSON.stringify(p)); p.hinhThuc = to; bump(p); log('DOI_HINH_THUC', p.id, `${before.hinhThuc} → ${to}${why}`, { before }); };
      pl.main.forEach(x => chg(x.p, x.to, ''));
      pl.pairs.forEach(x => chg(x.q, x.to, ' (phiếu đối ứng)'));
      log('DOI_HINH_THUC', null, `Đổi hàng loạt: ${pl.main.length} phiếu + ${pl.pairs.length} phiếu đối ứng`);
      save(); render(); toast(`Đã đổi ${pl.main.length} phiếu và ${pl.pairs.length} phiếu đối ứng.`);
    } }]);
  d.style.width = 'min(860px,96vw)';
  const plan = dd => {
    const g = x => dd.querySelector(x).value;
    const loai = g('#b_loai'), kho = g('#b_kho'), from = g('#b_from'), to = g('#b_to'), tu = g('#b_tu'), den = g('#b_den');
    const main = S.phieu.filter(p => !p.deleted && p.loai === loai && (!kho || p.kho === kho) && p.hinhThuc === from && (!tu || p.ngay >= tu) && (!den || p.ngay <= den)).map(p => ({ p, to }));
    let pairs = [], miss = [];
    if (dd.querySelector('#b_pair').checked && loai !== 'SX') {
      const m = counterpartMap(main.map(x => x.p), loai === 'TT' ? 'XK' : 'TT', g('#b_kho2'), g('#b_from2'));
      main.forEach(x => { const q = m.get(x.p.id); if (q) pairs.push({ q, to: g('#b_to2'), p: x.p }); else miss.push(x.p); });
    }
    return { main, pairs, miss, from, to };
  };
  const prev = () => {
    const pl = plan(d), sum = a => a.reduce((s, p) => s + (p.mt || 0), 0);
    d.querySelector('#b_pw').style.opacity = d.querySelector('#b_pair').checked ? 1 : 0.4;
    d.querySelector('#b_prev').innerHTML = `<div class="msg ${pl.main.length ? 'ok' : 'warn'}">${pl.main.length} phiếu (${f2(sum(pl.main.map(x => x.p)))} MT) đổi ${esc(pl.from)} → ${esc(pl.to)}${d.querySelector('#b_pair').checked ? `; ${pl.pairs.length} phiếu đối ứng (${f2(sum(pl.pairs.map(x => x.q)))} MT) cũng được đổi` : ''}.</div>
      ${pl.miss.length ? `<div class="msg warn">${pl.miss.length} phiếu không tìm thấy phiếu đối ứng (vẫn được đổi, phiếu kia giữ nguyên): ${pl.miss.slice(0, 8).map(p => `${p.ngay} ${f2(p.mt)} MT${p.src && p.src.row ? ' (dòng ' + p.src.row + ')' : ''}`).join('; ')}${pl.miss.length > 8 ? '…' : ''}</div>` : ''}
      ${pl.main.length ? `<details><summary>Xem danh sách</summary><table class="g compact"><thead><tr><th>Ngày</th><th>Kho</th><th class="num">MT</th><th>Đợt</th><th>Phiếu đối ứng</th></tr></thead><tbody>${pl.main.map(x => { const pr = pl.pairs.find(y => y.p === x.p); return `<tr><td>${x.p.ngay}</td><td>${esc(x.p.kho)}</td><td class="num">${f2(x.p.mt)}</td><td>${esc(x.p.dot)}</td><td>${pr ? `${esc(pr.q.kho)} ${pr.q.ngay} ${esc(pr.q.hinhThuc)} → ${esc(pr.to)}` : '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></details>` : ''}`;
  };
  d.querySelectorAll('select,input').forEach(e => e.addEventListener('change', prev)); prev();
}


// ---------- Đánh giá lại độ khô tồn kho (DGL) cuối tháng ----------
const DG = { thang: '' };
const endOfMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const prevMonth = () => { const d = new Date(); d.setDate(0); return d.toISOString().slice(0, 7); };
function dglRows(ym) {
  const den = endOfMonth(ym), c = cfg(), list = RP();
  return S.danhMuc.kho.filter(k => k.active).map(k => {
    const t = E.tonKho(list, S.tieuHao, k.ma, den);
    const done = S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglRole === 'MAIN' && p.dglKho === k.ma && p.dglThang === ym);
    return { kho: k.ma, ten: k.ten, nm: k.ma === c.khoNhaMay, mt: t.mt, bd: t.bd, dk: t.mt > 0.005 ? t.bd / t.mt : null, done: done[0] || null };
  }).sort((a, b) => (a.nm - b.nm) || a.kho.localeCompare(b.kho)); // kho nhà máy làm sau cùng
}
VIEWS['danh-gia'] = {
  html() {
    const ym = DG.thang || prevMonth(), den = endOfMonth(ym), c = cfg(), rows = dglRows(ym);
    const kd = khoaDen(), ymEnd = (() => { const [yy, mm] = ym.split('-').map(Number); return new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10); })();
    const ksPanel = `<div class="panel"><header><h2>Khóa sổ</h2><span class="hint">${kd ? `Đã khóa đến hết ngày <b>${dVN(kd)}</b>` : 'Chưa khóa sổ kỳ nào'}</span>
      <button class="btn sm pri" id="ks_khoa" data-den="${ymEnd}" ${kd && kd >= ymEnd ? 'disabled' : ''}>Khóa sổ đến hết ${ym.slice(5)}/${ym.slice(0, 4)}</button>${kd ? '<button class="btn sm danger" id="ks_mo">Mở khóa…</button>' : ''}</header>
      <div class="pad muted" style="font-size:12.5px">Làm sau khi cân đối kho định kỳ và in báo cáo tháng. Phiếu có ngày ≤ ngày khóa không thêm / sửa / hủy được; không nhập phiếu cân, không lập cân đối, bù trừ, kiểm kê vào kỳ đã khóa. Mở khóa phải ghi lý do và được ghi nhật ký.</div></div>`;
    return ksPanel + `<div class="panel"><header><h2>Cân đối kho định kỳ (đánh giá lại độ khô tồn)</h2><label>Tháng <input type="month" id="dg_m" value="${ym}"></label></header>
    <div class="pad muted" style="font-size:13px">Đánh giá ngày ${dVN(den)}: <b>giữ nguyên BDMT tồn</b>, MT đánh giá = BDMT tồn ÷ độ khô giám định; chênh lệch MT (BDMT = 0) ghi ở kho được đánh giá và kho nhà máy <b>${esc(c.khoNhaMay)}</b> nhận phần đối ứng. Tồn sau đánh giá mang độ khô giám định; các phiếu xuất sau đó tính bình quân từ mức này. Kho nhà máy nên đánh giá sau cùng.</div>
    <div class="tw"><table class="g compact cdk"><thead><tr><th>Kho</th><th class="num">Tồn sổ MT</th><th class="num">Tồn sổ BDMT</th><th class="num">Độ khô sổ</th><th class="num">Độ khô giám định</th><th class="num">MT đánh giá</th><th class="num">Chênh lệch MT</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr data-k="${esc(r.kho)}"><td><b>${esc(r.kho)}</b>${r.nm ? ' <span class="tag">nhà máy</span>' : ''}<br><span class="muted">${esc(r.ten)}</span></td><td class="num">${f2(r.mt)}</td><td class="num">${f2(r.bd)}</td><td class="num">${f4(r.dk)}</td>
      <td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" class="dg_dk" style="width:96px" value="${r.done ? r.done.dglDk : ''}" placeholder="0,xxxx" ${r.bd < 0.005 ? 'disabled' : ''}></td>
      <td class="num dg_mt">—</td><td class="num dg_cl">—</td><td>${r.done ? `<span class="muted">Đã đánh giá (${f2((r.done.loai === 'XK' ? -1 : 1) * r.done.mt)} MT)</span>` : r.bd < 0.005 ? `<span class="muted">${r.bd < -0.005 ? 'Tồn BDMT âm – xử lý trước khi đánh giá' : 'Không có tồn'}</span>` : '<span class="lv THAP">Chưa đánh giá</span>'}</td>
      <td><button class="btn sm pri dg_go" ${r.bd < 0.005 ? 'disabled' : ''}>${r.done ? 'Đánh giá lại' : 'Ghi phiếu DGL'}</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
  },
  bind() {
    const kb = $('#ks_khoa'); if (kb) kb.onclick = () => { const den = kb.dataset.den;
      modal('Khóa sổ', `<p>Khóa sổ đến hết ngày <b>${dVN(den)}</b>. Sau khi khóa, mọi phiếu ngày ≤ ${dVN(den)} chỉ xem được.</p><p class="muted">Nên làm sau khi đã cân đối kho định kỳ, bù trừ mượn và in báo cáo tháng.</p>`, [{ label: 'Huỷ' }, { label: 'Khóa sổ', cls: 'pri', fn: () => {
        snapshotUndo(); const ks = S.khoaSo || { den: '', lichSu: [] }; ks.lichSu = ks.lichSu || []; ks.lichSu.push({ loai: 'KHOA', tu: ks.den || '', den, nguoi: curUser(), luc: nowStr() }); const nCD = ksCoDinh(den); ks.den = den; ks.coDinh = true; S.khoaSo = ks;
        log('KHOA_SO', null, `Khóa sổ đến ${den}${nCD ? `; cố định độ khô ${nCD} phiếu tự tính` : ''}`); save(); render(); toast(`Đã khóa sổ đến ${dVN(den)}${nCD ? ` – cố định độ khô ${nCD} phiếu tự tính` : ''}.`); } }]); };
    const mb = $('#ks_mo'); if (mb) mb.onclick = () => modal('Mở khóa sổ', `<div class="form"><label for="ks_den">Khóa lại đến ngày</label><input type="date" id="ks_den" value=""><label></label><span class="muted">Để trống = mở toàn bộ. Chỉ chọn được ngày trước ngày khóa hiện tại (${dVN(khoaDen())}).</span><label for="ks_ld">Lý do mở khóa</label><input id="ks_ld" placeholder="Bắt buộc"></div>`, [{ label: 'Huỷ' }, { label: 'Mở khóa', cls: 'danger', fn: d => {
      const den = d.querySelector('#ks_den').value, ld = d.querySelector('#ks_ld').value.trim();
      if (!ld) { toast('Phải ghi lý do mở khóa.'); return false; } if (den && den >= khoaDen()) { toast('Ngày khóa mới phải trước ngày khóa hiện tại.'); return false; }
      { const lt = (S.luuTru || []).slice().sort((a, b) => b.ngayDong.localeCompare(a.ngayDong))[0]; // kỳ của lô đã lưu trữ phải luôn khóa: phiếu đã tách ra tệp, tổng theo tháng đã chốt
        if (lt && (!den || den < lt.ngayDong)) { toastLong(`Lô ${lt.lo} đã lưu trữ (đóng ngày ${dVN(lt.ngayDong)}) nên không mở khóa trước ngày này được. Chọn ngày khóa từ ${dVN(lt.ngayDong)} trở đi, hoặc Khôi phục lô trước (Cài đặt & sao lưu → Lưu trữ).`, 'warn'); return false; } }
      snapshotUndo(); const ks = S.khoaSo; ks.lichSu = ks.lichSu || []; ks.lichSu.push({ loai: 'MO', tu: ks.den, den, lyDo: ld, nguoi: curUser(), luc: nowStr() }); ks.den = den; const nMo = ksBoCoDinh(den); if (nMo) syncDieuChinh();
      log('MO_KHOA_SO', null, `Mở khóa sổ ${ks.lichSu[ks.lichSu.length - 1].tu} → ${den || 'không khóa'}: ${ld}${nMo ? `; ${nMo} phiếu trở lại tự tính độ khô` : ''}`); save(); render(); toast(den ? `Đã lùi ngày khóa về ${dVN(den)}.` : 'Đã mở khóa toàn bộ.'); } }]);
    const ym = DG.thang || prevMonth(), den = endOfMonth(ym), c = cfg();
    $('#dg_m').onchange = e => { DG.thang = e.target.value; render(); };
    document.querySelectorAll('tr[data-k]').forEach(tr => {
      const r = dglRows(ym).find(x => x.kho === tr.dataset.k), inp = tr.querySelector('.dg_dk');
      const calc = () => {
        const v = E.toNum(inp.value);
        // nếu đã có DGL tháng này thì tồn sổ đang tính cả phiếu đó → trừ ra để tính lại từ tồn trước đánh giá
        const base = r.done ? r.mt - (r.done.loai === 'XK' ? -1 : 1) * r.done.mt : r.mt;
        if (!v || v <= 0 || v >= 1) { tr.querySelector('.dg_mt').textContent = '—'; tr.querySelector('.dg_cl').textContent = '—'; return null; }
        const mtDg = r.bd / v, cl = mtDg - base;
        tr.querySelector('.dg_mt').textContent = f2(mtDg); tr.querySelector('.dg_cl').innerHTML = `<b class="${sgn(cl)}">${f2(cl)}</b>`;
        return { v, mtDg, cl, base };
      };
      inp.addEventListener('input', calc); calc();
      tr.querySelector('.dg_go').onclick = () => {
        const x = calc(); if (!x) return toast('Nhập độ khô giám định trong khoảng 0–1.');
        // lô nhập chưa có độ khô: sổ chưa tính BDMT của lô đó nên MT đánh giá (BDMT ÷ độ khô) sẽ thiếu và Tồn kho theo lô lệch sổ
        { const cho = RP().filter(p => E.isActive(p) && p.kho === r.kho && p.ngay <= den && p.loai !== 'XK' && p.nguon !== 'DAO' && !p.canBang && p.hinhThuc !== 'DGL' && (p.mt > 0 || p.klGo > 0) && p.doKho == null && p.bdmt == null);
          if (cho.length) return toastLong(`Kho ${r.kho} còn ${cho.length} phiếu nhập chưa có độ khô đến ${dVN(den)} (VD ${cho[0].soCT || dVN(cho[0].ngay)}). Bổ sung độ khô các phiếu này trước khi đánh giá lại.`, 'warn'); }
        const off = r.kho !== c.khoNhaMay;
        modal(`Đánh giá lại kho ${r.kho} – tháng ${ym.slice(5)}/${ym.slice(0, 4)}`, `<div class="kv"><span>Tồn BDMT (giữ nguyên)</span><b class="num">${f2(r.bd)}</b><span>Tồn sổ MT</span><b class="num">${f2(x.base)}</b><span>Độ khô giám định</span><b class="num">${f4(x.v)}</b><span>MT đánh giá</span><b class="num">${f2(x.mtDg)}</b><span>Chênh lệch MT</span><b class="num ${sgn(x.cl)}">${f2(x.cl)}</b></div>
          <div class="msg warn">Ghi ngày ${dVN(den)}: ${x.cl < 0 ? 'xuất' : 'nhập'} kho ${esc(r.kho)} ${f2(Math.abs(x.cl))} MT, BDMT 0${off ? `; kho nhà máy ${esc(c.khoNhaMay)} ${x.cl < 0 ? 'nhập' : 'xuất'} ${f2(Math.abs(x.cl))} MT, BDMT 0` : ''}.</div>
          <div class="form"><label for="dg_gc">Căn cứ giám định</label><input id="dg_gc" placeholder="Số chứng thư / biên bản"></div>${r.done ? '<p class="muted">Phiếu DGL cũ của tháng này được huỷ (giữ trong lịch sử) và thay bằng phiếu mới.</p>' : ''}`,
          [{ label: 'Huỷ' }, { label: 'Ghi phiếu DGL', cls: 'pri', fn: d => {
            if (chanKhoa(den, 'ghi phiếu cân đối kho định kỳ')) return false;
            snapshotUndo();
            S.phieu.filter(p => !p.deleted && p.nguon === 'DGL' && p.dglKho === r.kho && p.dglThang === ym).forEach(p => { const before = JSON.parse(JSON.stringify(p)); p.deleted = true; p.deletedReason = 'Đánh giá lại tháng'; bump(p); log('HUY', p.id, 'Đánh giá lại tháng', { before }); });
            if (Math.abs(x.cl) >= 0.005) {
              const gc = `Đánh giá lại ${r.kho} tháng ${ym.slice(5)}/${ym.slice(0, 4)}: BDMT ${f2(r.bd)} ÷ độ khô ${f4(x.v)} = ${f2(x.mtDg)} MT, sổ ${f2(x.base)} MT, chênh lệch ${f2(x.cl)} MT${d.querySelector('#dg_gc').value.trim() ? ' – ' + d.querySelector('#dg_gc').value.trim() : ''}`;
              const dot = (S.phieu.filter(p => !p.deleted && p.kho === r.kho && p.ngay <= den).sort((a, b) => b.ngay.localeCompare(a.ngay))[0] || {}).dot || lists().dot.slice(-1)[0] || '';
              const base = { ngay: den, ky: E.kyOf(den), dot, hinhThuc: 'DGL', mt: Math.abs(x.cl), doKho: null, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DGL', dglKho: r.kho, dglThang: ym, dglDk: x.v, trangThai: 'THUC_TE', deleted: false, ghiChu: gc, createdAt: nowStr(), version: 1 };
              const m = Object.assign({ id: uid('DGL'), loai: x.cl < 0 ? 'XK' : 'TT', kho: r.kho, dglRole: 'MAIN' }, base);
              S.phieu.push(m);
              if (off) { const o = Object.assign({ id: uid('DGL'), loai: x.cl < 0 ? 'TT' : 'XK', kho: c.khoNhaMay, dglRole: 'OFFSET', pairId: m.id }, base); m.pairId = o.id; S.phieu.push(o); }
              log('DANH_GIA_LAI', m.id, gc);
            } else {
              // không chênh lệch vẫn ghi mốc để FIFO đặt lại độ khô
              const m = { id: uid('DGL'), loai: 'TT', kho: r.kho, ngay: den, ky: E.kyOf(den), dot: '', hinhThuc: 'DGL', mt: 0, bdmt: 0, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'DGL', dglKho: r.kho, dglThang: ym, dglDk: x.v, dglRole: 'MAIN', trangThai: 'THUC_TE', deleted: false, ghiChu: `Đánh giá lại ${r.kho}: không chênh lệch`, createdAt: nowStr(), version: 1 };
              S.phieu.push(m); log('DANH_GIA_LAI', m.id, m.ghiChu);
            }
            save(); render(); toast('Đã ghi phiếu đánh giá lại.');
          } }]);
      };
    });
  },
};

// ---------- Trao đổi dữ liệu JSON ----------
function exportExchange() {
  modal('Xuất dữ liệu trao đổi (JSON)', `<div class="form"><label for="ex_tu">Từ ngày</label><input type="date" id="ex_tu"><label for="ex_den">Đến ngày</label><input type="date" id="ex_den">
    <label for="ex_kho">Kho</label><select id="ex_kho">${khoOptions('', { blank: 'Mọi kho' })}</select></div><p class="muted">Gồm phiếu kho (kể cả phiếu đã huỷ để bên nhận cập nhật), phiếu cân, tỷ lệ tiêu hao, danh mục. Bên nhận dùng "Nhập dữ liệu trao đổi" để gộp, không ghi đè dữ liệu khác.</p>`,
    [{ label: 'Huỷ' }, { label: 'Xuất file', cls: 'pri', fn: async d => {
      const tu = d.querySelector('#ex_tu').value, den = d.querySelector('#ex_den').value, k = d.querySelector('#ex_kho').value;
      const inR = x => (!tu || x >= tu) && (!den || x <= den);
      const phieu = S.phieu.filter(p => inR(p.ngay) && (!k || p.kho === k));
      const ids = new Set(phieu.map(p => p.id));
      const canXe = S.canXe.filter(t => inR(t.ngay) && (!k || t.tram === k || (t.phieuIds || []).some(i => ids.has(i))));
      const data = JSON.stringify({ app: 'kho-dam-keo-hak', type: 'trao-doi', version: 1, exportedAt: new Date().toISOString(), filter: { tu, den, kho: k }, phieu, canXe, tieuHao: S.tieuHao, danhMuc: S.danhMuc, company: S.company || null });
      const name = `Trao_doi_kho_${k || 'tat-ca'}_${tu || 'dau'}_${den || todayISO()}.json`;
      if (NATIVE) { const p = await window.native.saveFile({ defaultName: name, data, kind: 'json' }); if (p) toastAction(`Đã xuất ${phieu.length} phiếu, ${canXe.length} phiếu cân.`, 'Mở thư mục', () => window.native.reveal(p)); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); }
      log('XUAT_TRAO_DOI', null, `${phieu.length} phiếu, ${canXe.length} phiếu cân`); save();
    } }]);
}
async function importExchange(file) {
  if (!file) return;
  let j; try { j = JSON.parse(await file.text()); } catch (e) { return toast('File không phải JSON hợp lệ.'); }
  if (j.app !== 'kho-dam-keo-hak') return toast('File không phải dữ liệu của phần mềm kho dăm keo.');
  if (j.type !== 'trao-doi' && j.state) return toast('Đây là file sao lưu toàn bộ — dùng "Khôi phục từ file" thay vì nhập trao đổi.');
  const cur = new Map(S.phieu.map(p => [p.id, p]));
  const add = [], upd = [], same = [], older = [];
  (j.phieu || []).forEach(p => { const c0 = cur.get(p.id); if (!c0) add.push(p); else if ((p.version || 1) > (c0.version || 1)) upd.push(p); else if ((p.version || 1) === (c0.version || 1)) same.push(p); else older.push(p); });
  const canAdd = E.canXeChuaCo(S.canXe, j.canXe || []);
  // làm sạch dữ liệu nhập từ máy khác: bỏ khóa lạ, giới hạn độ dài chuỗi
  const sach = o => { Object.keys(o).forEach(k => { if (k.startsWith('__') || k === 'constructor' || k === 'prototype') delete o[k]; else if (typeof o[k] === 'string' && o[k].length > 2000) o[k] = o[k].slice(0, 2000); }); return o; };
  add.forEach(sach); upd.forEach(sach); canAdd.forEach(sach);
  // không ghi vào kỳ đã khóa sổ
  let boKhoa = 0; [add, upd].forEach(arr => { for (let i = arr.length - 1; i >= 0; i--) { const p = arr[i], c0 = cur.get(p.id); if (daKhoa(p.ngay) || (c0 && daKhoa(c0.ngay))) { arr.splice(i, 1); boKhoa++; } } });
  // trùng nội dung với phiếu đang có nhưng khác mã (cùng dữ liệu nhập trên 2 máy) → mặc định bỏ qua
  const bk = p => [p.loai, p.ngay, p.kho, p.hinhThuc, p.dot, E.r2(+p.mt || 0), E.r2(+p.klGo || 0), E.r2(+p.bdmt || 0)].join('|');
  const curBK = new Set(S.phieu.filter(p => !p.deleted).map(bk));
  const trung = add.filter(p => !p.deleted && curBK.has(bk(p)));
  const khoAdd = ((j.danhMuc || {}).kho || []).filter(k => !S.danhMuc.kho.some(x => x.ma === k.ma));
  const htAdd = ((j.danhMuc || {}).hinhThuc || []).filter(h => !S.danhMuc.hinhThuc.some(x => x.ma === h.ma));
  const thAdd = (j.tieuHao || []).filter(t => !S.tieuHao.some(x => x.thang === t.thang && x.dot === t.dot));
  modal('Nhập dữ liệu trao đổi', `<p>File xuất lúc ${esc(new Date(j.exportedAt).toLocaleString('vi-VN'))}${j.filter && (j.filter.tu || j.filter.den || j.filter.kho) ? ` · lọc ${esc([j.filter.kho, j.filter.tu, j.filter.den].filter(Boolean).join(' · '))}` : ''}.</p>
    <table class="g"><tbody><tr><td>Phiếu kho mới</td><td class="num"><b>${add.length}</b></td></tr><tr><td>Phiếu kho có phiên bản mới hơn (cập nhật)</td><td class="num"><b>${upd.length}</b></td></tr><tr><td>Phiếu giống hệt (bỏ qua)</td><td class="num">${same.length}</td></tr><tr><td>Phiếu cũ hơn bản đang có (bỏ qua)</td><td class="num">${older.length}</td></tr>
    ${boKhoa ? `<tr><td>Phiếu thuộc kỳ đã khóa sổ (đến ${dVN(khoaDen())}) – bỏ qua</td><td class="num">${boKhoa}</td></tr>` : ''}${trung.length ? `<tr><td>Phiếu <b>trùng nội dung</b> với phiếu đang có (cùng ngày, kho, hình thức, lô, số lượng nhưng khác mã) – mặc định bỏ qua<br><label><input type="checkbox" id="ix_trung"> Vẫn nhập các phiếu này</label></td><td class="num"><b>${trung.length}</b></td></tr>` : ''}
    <tr><td>Phiếu cân mới</td><td class="num"><b>${canAdd.length}</b></td></tr><tr><td>Danh mục kho / hình thức mới</td><td class="num">${khoAdd.length} / ${htAdd.length}</td></tr><tr><td>Tỷ lệ tiêu hao mới</td><td class="num">${thAdd.length}</td></tr></tbody></table>
    <p class="muted">Dữ liệu hiện có không bị xoá; trước khi nhập app tự chốt một bản để đối chiếu hoặc quay lại.</p>`,
    [{ label: 'Huỷ' }, { label: 'Nhập dữ liệu', cls: 'pri', fn: () => {
      snapshotUndo(); addSnapshot('Trước khi nhập ' + file.name, 'Tự động');
      const lay = trung.length && document.querySelector('#ix_trung') && document.querySelector('#ix_trung').checked;
      add.filter(p => lay || !trung.includes(p)).forEach(p => S.phieu.push(p));
      upd.forEach(p => { const c0 = cur.get(p.id); const before = JSON.parse(JSON.stringify(c0)); Object.assign(c0, p); log('SUA', c0.id, 'Cập nhật từ dữ liệu trao đổi', { before }); });
      canAdd.forEach(t => S.canXe.push(t)); khoAdd.forEach(k => S.danhMuc.kho.push(k)); htAdd.forEach(h => S.danhMuc.hinhThuc.push(h)); thAdd.forEach(t => S.tieuHao.push(t));
      log('NHAP_TRAO_DOI', null, `${file.name}: ${add.length} phiếu mới, ${upd.length} cập nhật, ${canAdd.length} phiếu cân`);
      save(); render(); toast(`Đã nhập ${add.length} phiếu mới, cập nhật ${upd.length} phiếu.`);
    } }]);
}


// ---------- Phiếu chờ duyệt ----------
function finalizeLo(ma) {
  const lo = loOf(ma); if (!lo || !lo.kiemKe) return;
  const kq = S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === ma);
  if (kq.some(p => p.trangThai !== 'THUC_TE')) return;
  syncHHPhieu({ lo: ma }); // trước khi khóa: hao hụt vận chuyển của các phiếu xuất trong lô được đồng bộ
  const kk = lo.kiemKe, loSau = kk.loSau;
  if (!loOf(loSau)) S.danhMuc.lo.push({ ma: loSau, ten: 'Lô ' + loSau, ngayMo: kk.ngay, trangThai: 'MO' });
  for (const r of kk.rows) {
    if (!(r.bd > 0.005)) continue;
    const mt = r.dk ? r.bd / r.dk : 0, base = { ngay: kk.ngay, ky: E.kyOf(kk.ngay), kho: r.kho, mt, doKho: r.dk, bdmt: r.bd, bdmtTay: true, doKhoTheo: 'TAY', nguon: 'TON_DAU', trangThai: 'THUC_TE', deleted: false, createdAt: nowStr(), createdBy: curUser(), version: 1 };
    const x = Object.assign({ id: uid('XK'), loai: 'XK', dot: ma, hinhThuc: 'CHUYEN_LO', ghiChu: `Chuyển tồn kiểm kê kho ${r.kho} sang lô ${loSau}` }, base);
    const n = Object.assign({ id: uid('TT'), loai: 'TT', dot: loSau, hinhThuc: 'TON_DAU', ghiChu: `Tồn đầu lô ${loSau} từ kiểm kê lô ${ma}`, pairId: x.id }, base);
    x.pairId = n.id; S.phieu.push(x, n);
  }
  { dataVer++; resolvedCache = null; issuesCache = null; const thm = E.thMap(S.tieuHao), du = new Map();
    RP().filter(p => E.isActive(p) && p.dot === ma && p.ngay <= kk.ngay).forEach(p => { const c = E.calc(p, thm); du.set(p.kho, (du.get(p.kho) || 0) + c.nMT + c.sMT - c.xMT); });
    du.forEach((m, kho) => { if (Math.abs(m) < 0.005) return; S.phieu.push({ id: uid('KQL'), loai: m > 0 ? 'XK' : 'TT', ngay: kk.ngay, ky: E.kyOf(kk.ngay), dot: ma, kho, hinhThuc: 'KQL', nguon: 'KQL', kqlLo: ma, mt: Math.abs(m), bdmt: 0, doKho: null, canBang: true, cbBD: 0, bdmtTay: true, doKhoTheo: 'TAY', trangThai: 'THUC_TE', deleted: false, ghiChu: `Đóng lô ${ma} kho ${kho}: MT còn lại ${f2(m)} (chênh cân – giám định, BDMT 0) đưa về 0`, createdAt: nowStr(), createdBy: curUser(), version: 1 }); }); }
  syncDieuChinh(); // đồng bộ chốt kho trước khi khóa lô: sau khi khóa, chốt của lô này không còn tự cập nhật
  lo.trangThai = 'DONG'; lo.ngayDong = kk.ngay; lo.dongBoi = curUser();
  log('DONG_LO', null, `Đóng lô ${ma} ngày ${kk.ngay}, chuyển tồn kiểm kê sang lô ${loSau}`);
  toast(`Đã đóng lô ${ma}. Tồn kiểm kê đã chuyển sang lô ${loSau}.`);
}
VIEWS['duyet'] = {
  html() {
    const ps = RP().filter(p => !p.deleted && p.trangThai === 'CHO_DUYET').sort((a, b) => a.ngay.localeCompare(b.ngay));
    return `<div class="panel"><header><h2>Phiếu chờ duyệt</h2><span class="hint">Điều chỉnh (DC), cân đối trung chuyển (CĐTC), kết quả lô. Người tạo không được tự duyệt. Bạn đang là <b>${esc(curUser())}</b>.</span></header>
    <div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Phiếu</th><th>Kho</th><th>Lô</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th><th>Lý do / diễn giải</th><th>Người tạo</th><th></th></tr></thead><tbody>
    ${ps.map(p => `<tr><td>${dVN(p.ngay)}</td><td><b>${LOAI[p.loai]}</b> ${esc(p.hinhThuc)}<br><span class="muted">${esc(htTen(p.hinhThuc))}</span></td><td>${esc(p.kho)}</td><td>${esc(p.dot)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num">${f2(E.effBdmt(p))}</td>
      <td class="wrap">${esc([p.lyDo, p.thamChieu, p.ghiChu].filter(Boolean).join(' · '))}</td><td>${esc(p.createdBy || '')}</td>
      <td style="white-space:nowrap"><button class="btn sm pri" data-ok="${p.id}" ${p.createdBy && p.createdBy === curUser() ? 'disabled title="Người tạo không được tự duyệt"' : ''}>Duyệt</button> <button class="btn sm" data-back="${p.id}">Trả lại</button> <button class="btn sm" data-open="${p.id}">Mở</button></td></tr>`).join('') || '<tr><td colspan="10" class="empty">Không có phiếu chờ duyệt.</td></tr>'}
    </tbody></table></div></div>`;
  },
  bind() {
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => editPhieu(b.dataset.open));
    document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => {
      const p = S.phieu.find(x => x.id === b.dataset.ok); if (!p) return;
      if (p.createdBy && p.createdBy === curUser()) return toast('Người tạo phiếu không được tự duyệt.');
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p));
      p.trangThai = 'THUC_TE'; p.duyetBoi = curUser(); p.duyetLuc = nowStr(); bump(p); log('DUYET', p.id, `${p.hinhThuc} ${f2(p.mt)} MT – duyệt bởi ${curUser()}`, { before });
      if (p.nguon === 'KQL') finalizeLo(p.kqlLo);
      if (p.nguon === 'DAO') { const o = S.phieu.find(x => x.id === p.daoCua); if (o) clearCanDoiMarks(o); if (o) { o.daHuy = true; o.phieuDaoId = p.id; o.lyDoHuy = p.lyDo; bump(o); log('HUY_BANG_PHIEU_DAO', o.id, p.lyDo || ''); } }
      save(); render(); toast('Đã duyệt và ghi sổ.');
    });
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = async () => {
      const p = S.phieu.find(x => x.id === b.dataset.back); if (!p) return;
      const r = await confirmReason('Trả lại phiếu', 'Lý do trả lại:'); if (!r) return;
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p));
      p.trangThai = 'NHAP'; bump(p); log('TRA_LAI', p.id, r, { before });
      if (p.nguon === 'DAO') { p.deleted = true; p.deletedReason = 'Phiếu đảo bị trả lại: ' + r; }
      if (p.nguon === 'CDTC') { clearCanDoiMarks(p); p.deleted = true; p.deletedReason = 'Trả lại: ' + r; }
      if (p.nguon === 'KQL') { const lo = loOf(p.kqlLo); if (lo && lo.trangThai === 'KIEM_KE') { S.phieu.filter(x => !x.deleted && x.nguon === 'KQL' && x.kqlLo === p.kqlLo).forEach(x => { x.deleted = true; x.deletedReason = 'Trả lại đóng lô: ' + r; }); lo.trangThai = 'MO'; log('MO_LAI_LO', null, `Lô ${p.kqlLo}: trả lại đóng lô – ${r}`); } }
      save(); render(); toast('Đã trả lại phiếu.');
    });
  },
};

// ---------- Sổ mượn / trả / trao đổi ----------
// Theo dõi chung: phiếu nhập = NHẬN MƯỢN (đối tác giao), phiếu xuất = TRẢ MƯỢN (HAK giao). Định kỳ lập PHIẾU BÙ TRỪ:
// số dư đầu (sau lần bù trừ trước) + nhận − trả = số dư cuối → dương: HAK còn mượn; âm: HAK cho mượn.
const SM = { den: '', lo: '', open: '' };
const bdMuon = p => E.effBdmt(p) || 0; // BDMT ghi sổ của phiếu (trao đổi)
// Sổ mượn: phiếu trả mượn tính theo BDMT thực tế điền tay (MT × độ khô thực tế) – độ khô xuất đổi chỉ làm đổi phiếu điều chỉnh, không đổi số dư; tích "lấy theo độ khô xuất" thì theo BDMT xuất
const vSo = p => { const ht = htCha(p); if (nhomHT(ht) === 'MUON') return p.chenhCua ? 0 : (p.loai === 'TT' ? 1 : -1) * bdSoMuon(p); return (p.loai === 'TT' ? 1 : -1) * bdMuon(p); };
const bdSoMuon = p => (p.loai === 'XK' && nhomHT(p.hinhThuc) === 'MUON' && p.dkThucTe != null && !p.dkTraTheoXuat && p.mt != null ? p.mt * p.dkThucTe : E.effBdmt(p) || 0);
const bdThucTe = p => (p.dkThucTe != null && p.mt != null ? p.mt * p.dkThucTe : E.effBdmt(p) || 0);
const htCha = p => { if (!p.chenhCua) return p.hinhThuc; const x = S.phieu.find(q => q.id === p.chenhCua); return x ? x.hinhThuc : null; };
const muonLbl = (p, td) => (p.chenhCua ? `Điều chỉnh độ khô ${((S.phieu.find(q => q.id === p.chenhCua) || {}).soCT) || ''} (${p.loai === 'TT' ? '+' : '−'}${f2(p.bdmt)})${nhomHT(htCha(p)) === 'MUON' ? ' – kho, không đổi số dư' : ''}` : p.loai === 'XK' && nhomHT(p.hinhThuc) === 'MUON' && p.dkThucTe != null && !p.dkTraTheoXuat ? `Trả mượn – độ khô thực tế ${f4(p.dkThucTe)} (ghi sổ kho ${f2(E.effBdmt(p))})` : td ? (p.loai === 'TT' ? 'HAK nhận (trao đổi)' : 'HAK giao (trao đổi)') : p.loai === 'TT' ? 'Nhận mượn' : 'Trả mượn');
const ketLuan = v => (v > cfg().muonDungSai ? `HAK còn mượn ${f2(v)} BDMT` : v < -cfg().muonDungSai ? `HAK cho mượn ${f2(-v)} BDMT` : 'Cân bằng (đã tất toán)');
function smData(ht, den) {
  const bd = p => bdMuon(p);
  const ps = RP().filter(p => E.isActive(p) && p.loai !== 'SX' && p.ngay <= den && (p.chenhCua ? htCha(p) === ht : p.hinhThuc === ht)).sort((a, b) => a.ngay.localeCompare(b.ngay) || (a.chenhCua ? 1 : 0) - (b.chenhCua ? 1 : 0));
  const bts = (S.buTruMuon || []).filter(b => b.ht === ht).sort((a, b) => a.den.localeCompare(b.den) || a.luc.localeCompare(b.luc));
  const last = bts[bts.length - 1] || null, done = new Set(bts.flatMap(b => b.phieuIds));
  const moi = ps.filter(p => !done.has(p.id));
  const dau = last ? last.cuoiKy : 0;
  const laMuon = nhomHT(ht) === 'MUON', nh = moi.filter(p => p.loai === 'TT' && !p.chenhCua), tr = moi.filter(p => p.loai === 'XK' && !p.chenhCua), dc = moi.filter(p => p.chenhCua);
  const s = (a, f) => a.reduce((x, p) => x + (f === 'mt' ? p.mt || 0 : bd(p)), 0);
  const trThuc = tr.reduce((x, p) => x + bdSoMuon(p), 0);
  const res = { ps, bts, last, moi, dau, nhMT: s(nh, 'mt'), nhBD: s(nh), trMT: s(tr, 'mt'), trBD: s(tr), nNh: nh.length, nTr: tr.length, dcBD: laMuon ? s(tr) - trThuc : dc.reduce((x, p) => x + (p.loai === 'TT' ? 1 : -1) * bd(p), 0), nDc: dc.length };
  res.cuoi = dau + res.nhBD - res.trBD + res.dcBD; // trả mượn: = nhận − BDMT thực tế điền tay
  return res;
}
VIEWS['so-muon'] = {
  html() {
    const den = SM.den || todayISO(), hts = S.danhMuc.hinhThuc.filter(h => h.nhom === 'MUON' || h.nhom === 'TRAO_DOI');
    const rows = hts.map(h => Object.assign({ h, td: h.nhom === 'TRAO_DOI', dt: dtOfHt(h.ma) }, smData(h.ma, den)));
    const kl = v => `<b class="${Math.abs(v) <= cfg().muonDungSai ? '' : v > 0 ? 'neg' : 'pos'}">${esc(ketLuan(v))}</b>`;
    return `${sfTopBar('so-muon')}<div class="panel"><header><h2>Sổ mượn / trả / trao đổi theo đối tác</h2><span style="flex:1"></span><button class="btn sm" id="sm_xuat" title="Xuất phiếu mượn / trả với một đối tác ra file để gửi đối tác">Xuất phiếu mượn cho đối tác</button> <button class="btn sm" id="sm_nhap" title="Nhập file phiếu mượn do đối tác gửi">Nhập phiếu mượn của đối tác</button> <label>Đến ngày <input type="date" id="sm_den" value="${den}"></label></header>
    <div class="pad muted" style="font-size:12.5px">Theo dõi chung: <b>phiếu nhập = nhận mượn</b>, <b>phiếu xuất = trả mượn</b> (BDMT ghi sổ) và <b>phiếu điều chỉnh độ khô</b> đi kèm (chênh ghi sổ – thực tế) → nhận − trả + điều chỉnh = lượng thực tế đối tác xác nhận. Định kỳ bấm <b>Lập phiếu bù trừ</b>: số dư đầu kỳ + nhận − trả = số dư cuối kỳ; dương là <b>HAK còn mượn</b>, âm là <b>HAK cho mượn</b>. Phiếu đã bù trừ không tính lại ở kỳ sau.</div>
    <div class="tw"><table class="g compact cdk"><thead><tr><th>Đối tác</th><th class="num">Số dư đầu kỳ<br>(lần bù trừ trước)</th><th class="num">Nhận mượn chưa bù trừ</th><th class="num">Trả mượn chưa bù trừ</th><th class="num">Điều chỉnh độ khô<br>(phiếu chênh lệch)</th><th class="num">Số dư hiện tại BDMT</th><th>Kết luận</th><th>Bù trừ gần nhất</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b>${esc(r.dt ? r.dt.ma : r.h.ma)}</b><br><span class="muted">${esc(r.h.ma)} · ${esc(r.dt ? r.dt.ten : r.h.ten)}</span></td>
      <td class="num">${f2(r.dau)}</td><td class="num">${f2(r.nhBD)}<br><span class="muted">${r.nNh} phiếu · ${f2(r.nhMT)} MT</span></td><td class="num">${f2(r.trBD)}<br><span class="muted">${r.nTr} phiếu · ${f2(r.trMT)} MT</span></td><td class="num ${sgn(r.dcBD)}">${r.nDc ? f2(r.dcBD) : ''}<br><span class="muted">${r.nDc ? r.nDc + ' phiếu' : ''}</span></td>
      <td class="num"><b>${f2(r.cuoi)}</b></td><td>${kl(r.cuoi)}</td>
      <td>${r.last ? `${dVN(r.last.den)}<br><span class="muted">${esc(ketLuan(r.last.cuoiKy))}</span>` : '<span class="muted">Chưa bù trừ</span>'}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-det="${esc(r.h.ma)}">${SM.open === r.h.ma ? 'Ẩn' : 'Chi tiết'}</button> <button class="btn sm pri" data-bt="${esc(r.h.ma)}" ${r.moi.length ? '' : 'disabled title="Không có phiếu mới để bù trừ"'}>Lập phiếu bù trừ</button></td></tr>
      ${SM.open === r.h.ma ? `<tr><td colspan="8" style="background:var(--head);padding:12px">
        <div class="grid2"><div class="panel" style="margin:0"><header><h2>Phiếu chưa bù trừ</h2><span class="hint">${r.moi.length} phiếu</span></header><table class="g compact"><thead><tr><th>Ngày</th><th>Lô</th><th>Loại</th><th>Kho</th><th class="num">MT</th><th class="num">Độ khô</th><th class="num">BDMT</th></tr></thead><tbody>
          ${r.moi.map(p => { const v = vSo(p); return `<tr class="click" data-id="${p.id}"><td>${dVN(p.ngay)}</td><td>${esc(p.dot)}</td><td>${muonLbl(p, r.td)}${p.soCT && !p.chenhCua ? ' · ' + esc(p.soCT) : ''}</td><td>${esc(p.kho)}</td><td class="num">${f2(p.mt)}</td><td class="num">${f4(p.doKho)}</td><td class="num ${sgn(v)}">${f2(v)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Không có.</td></tr>'}</tbody></table></div>
        <div class="panel" style="margin:0"><header><h2>Các phiếu bù trừ</h2></header><table class="g compact"><thead><tr><th>Đến ngày</th><th class="num">Đầu kỳ</th><th class="num">Nhận</th><th class="num">Trả</th><th class="num">Cuối kỳ</th><th>Kết luận</th><th></th></tr></thead><tbody>
          ${r.bts.slice().reverse().map((b, i) => `<tr><td>${dVN(b.den)}<br><span class="muted">${esc(b.nguoi || '')}</span></td><td class="num">${f2(b.dauKy)}</td><td class="num">${f2(b.nhBD)}</td><td class="num">${f2(b.trBD)}</td><td class="num"><b>${f2(b.cuoiKy)}</b></td><td>${esc(ketLuan(b.cuoiKy))}${b.soDoiTac != null ? `<br><span class="muted">đối tác xác nhận ${f2(b.soDoiTac)}</span>` : ''}</td><td style="white-space:nowrap"><button class="btn sm" data-btin="${b.id}">In</button>${i === 0 ? ` <button class="btn sm danger" data-btdel="${b.id}">Xóa</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có phiếu bù trừ.</td></tr>'}</tbody></table></div></div></td></tr>` : ''}`).join('')}
    </tbody></table></div></div>`;
  },
  bind() {
    sfBind('so-muon');
    $('#sm_den').onchange = e => { SM.den = e.target.value; render(); };
    { const a = $('#sm_xuat'); if (a) a.onclick = xuatPhieuMuon; const b = $('#sm_nhap'); if (b) b.onclick = nhapPhieuMuon; }
    document.querySelectorAll('[data-det]').forEach(b => b.onclick = () => { SM.open = SM.open === b.dataset.det ? '' : b.dataset.det; render(); });
    bindRowOpen();
    document.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => {
      const ht = b.dataset.bt, den = SM.den || todayISO(), r = smData(ht, den), dt = dtOfHt(ht);
      modal(`Phiếu bù trừ mượn ${dt ? dt.ma : ht} đến ${dVN(den)}`, `<div class="kv"><span>Số dư đầu kỳ${r.last ? ` (bù trừ ngày ${dVN(r.last.den)})` : ''}</span><b class="num">${f2(r.dau)} BDMT</b>
        <span>Nhận mượn (${r.nNh} phiếu, ${f2(r.nhMT)} MT)</span><b class="num">+ ${f2(r.nhBD)} BDMT</b>
        <span>Trả mượn (${r.nTr} phiếu, ${f2(r.trMT)} MT)</span><b class="num">− ${f2(r.trBD)} BDMT</b>
        <span>Số dư cuối kỳ</span><b class="num">${f2(r.cuoi)} BDMT</b><span>Kết luận</span><b>${esc(ketLuan(r.cuoi))}</b></div>
        <div class="form" style="margin-top:12px"><label for="bt_dt">Số đối tác xác nhận (BDMT)</label><input type="text" inputmode="decimal" id="bt_dt" placeholder="để trống nếu chưa đối chiếu"><label for="bt_gc">Ghi chú / số biên bản</label><input id="bt_gc"></div>
        <p class="muted">Phiếu bù trừ không làm thay đổi tồn kho; các phiếu trong kỳ được đánh dấu đã bù trừ, số dư cuối kỳ là số dư đầu kỳ lần sau.</p>`,
        [{ label: 'Huỷ' }, { label: 'Lập phiếu bù trừ', cls: 'pri', fn: d => {
          if (chanKhoa(den, 'lập phiếu bù trừ')) return false;
          snapshotUndo(); S.buTruMuon = S.buTruMuon || [];
          const bt = { id: uid('BT'), ht, doiTac: dt ? dt.ma : '', tu: r.moi.length ? r.moi[0].ngay : den, den, dauKy: r.dau, nhMT: r.nhMT, nhBD: r.nhBD, trMT: r.trMT, trBD: r.trBD, cuoiKy: r.cuoi, soDoiTac: E.toNum(d.querySelector('#bt_dt').value), ghiChu: d.querySelector('#bt_gc').value.trim(), phieuIds: r.moi.map(p => p.id), nguoi: curUser(), luc: nowStr() };
          S.buTruMuon.push(bt); log('BU_TRU_MUON', null, `${bt.doiTac || ht} đến ${den}: đầu ${f2(bt.dauKy)} + nhận ${f2(bt.nhBD)} − trả ${f2(bt.trBD)} = ${f2(bt.cuoiKy)} → ${ketLuan(bt.cuoiKy)}`);
          save(); render(); toast('Đã lập phiếu bù trừ: ' + ketLuan(bt.cuoiKy));
        } }]);
    });
    document.querySelectorAll('[data-btdel]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xóa phiếu bù trừ', 'Xóa phiếu bù trừ gần nhất; các phiếu trong kỳ trở lại trạng thái chưa bù trừ. Lý do:'); if (!r) return;
      snapshotUndo(); const bt = S.buTruMuon.find(x => x.id === b.dataset.btdel); S.buTruMuon = S.buTruMuon.filter(x => x.id !== b.dataset.btdel);
      log('XOA_BU_TRU_MUON', null, `${bt ? bt.doiTac || bt.ht : ''} đến ${bt ? bt.den : ''}: ${r}`, { before: bt }); save(); render(); toast('Đã xóa phiếu bù trừ.');
    });
    document.querySelectorAll('[data-btin]').forEach(b => b.onclick = async () => {
      const bt = S.buTruMuon.find(x => x.id === b.dataset.btin); if (!bt) return;
      const pm = new Map(RP().map(p => [p.id, p])), ps = bt.phieuIds.map(id => pm.get(id)).filter(Boolean).sort((a, b2) => a.ngay.localeCompare(b2.ngay)), cty = company();
      const rows = [{ kind: 'sub', cells: ['', 'Số dư đầu kỳ', '', '', null, null, bt.dauKy] }].concat(ps.map(p => ({ cells: [dVN(p.ngay), muonLbl(p, false), p.kho, p.dot, p.mt, p.doKho, vSo(p)] })));
      rows.push({ kind: 'sub', cells: ['', 'Cộng nhận mượn', '', '', bt.nhMT, null, bt.nhBD] }, { kind: 'sub', cells: ['', 'Cộng trả mượn', '', '', bt.trMT, null, -bt.trBD] }, { kind: 'total', cells: ['', 'Số dư cuối kỳ – ' + ketLuan(bt.cuoiKy), '', '', null, null, bt.cuoiKy] });
      const m = { cty, unit: 'Đơn vị tính: tấn', signers: [['Đại diện HAK', cty.giamDoc], [`Đại diện ${bt.doiTac || 'đối tác'}`, ''], ['Người lập', cty.nguoiLap || bt.nguoi]], title: `BIÊN BẢN BÙ TRỪ MƯỢN DĂM – ${bt.doiTac || bt.ht}`, sub: [`Từ ngày ${dVN(bt.tu)} đến ngày ${dVN(bt.den)}`], landscape: false,
        note: `Phiếu nhập là nhận mượn (độ khô đối tác giao), phiếu xuất là trả mượn (độ khô HAK). Số dư dương: HAK còn mượn; âm: HAK cho mượn.${bt.soDoiTac != null ? ` Đối tác xác nhận ${f2(bt.soDoiTac)} BDMT.` : ''} ${bt.ghiChu || ''}`,
        cols: [{ h: 'Ngày', w: 11, a: 'c' }, { h: 'Diễn giải', w: 34, a: 'l' }, { h: 'Kho', w: 8, a: 'c' }, { h: 'Lô', w: 8, a: 'c' }, { h: 'MT', w: 12, a: 'r', f: 'n2' }, { h: 'Độ khô', w: 9, a: 'r', f: 'n4' }, { h: 'BDMT (+ nhận / − trả)', w: 15, a: 'r', f: 'n2' }], rows };
      const html = reportHtml(m);
      if (NATIVE) { const p = await window.native.savePdf({ html, landscape: false, defaultName: `Bu_tru_muon_${bt.doiTac || bt.ht}_${bt.den}.pdf` }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); }
      else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
    });
  },
};

// ---------- Kiểm kê & đóng lô ----------
const DL = { lo: '' };
// Tồn sổ của lô tính ĐẾN đúng ngày kiểm kê (dùng chung cho bảng xem trước, kiểm tra khi bấm Đóng lô và phiếu kết quả lô). Phiếu của lô sau ngày đó không được đưa vào số kiểm kê: trả riêng để người dùng xử lý.
function tonLoDen(lo, ngay) {
  const thm = E.thMap(S.tieuHao), m = new Map(), sau = [], dcam = new Map();
  RP().filter(p => E.isActive(p) && p.dot === lo.ma).forEach(p => {
    if (ngay && p.ngay > ngay) { if (!['KQL', 'TON_DAU', 'CHUYEN_LO'].includes(p.nguon || p.hinhThuc)) sau.push(p); return; }
    const c = E.calc(p, thm), r = m.get(p.kho) || { mt: 0, bd: 0 }; r.mt += c.nMT + c.sMT - c.xMT; r.bd += c.nBD + c.sBD - c.xBD; m.set(p.kho, r);
    if (p.nguon === 'DCAM') dcam.set(p.kho, (dcam.get(p.kho) || 0) + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0));
  });
  return { m, sau, dcam };
}
const dlCanhSau = (tl, ngay) => tl.sau.length ? `<div class="msg err">Lô còn ${tl.sau.length} phiếu có ngày SAU ngày kiểm kê ${dVN(ngay)} (không được tính vào tồn kiểm kê): ${tl.sau.slice(0, 8).map(p => `${esc(p.soCT || p.id)} (kho ${esc(p.kho)}, ${dVN(p.ngay)})`).join('; ')}${tl.sau.length > 8 ? '…' : ''}. Đổi ngày kiểm kê hoặc chuyển các phiếu này sang lô kế tiếp trước khi đóng lô.</div>` : '';
const dlGhiChuDcam = (tl, kho) => tl.dcam.has(kho) && Math.abs(tl.dcam.get(kho)) > 1e-9 ? `Tồn sổ đã gồm điều chỉnh âm kho ${E.fmt(E.dcamKg(tl.dcam.get(kho)), 3)} kg khô (ghi một lần ở phiếu DCAM, không ghi lại ở kết quả lô). ` : '';
VIEWS['dong-lo'] = {
  html() {
    const los = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG');
    if (!DL.lo || !los.some(l => l.ma === DL.lo)) DL.lo = (los[0] || {}).ma || '';
    const lo = loOf(DL.lo), list = RP();
    const closed = (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG');
    if (!lo) return `<div class="panel"><div class="empty"><b>Không có lô đang mở</b>Thêm lô ở mục Danh mục.</div></div>`;
    const kk = lo.kiemKe;
    const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
    const ngayKK = (lo.kiemKeCu && lo.kiemKeCu.ngay) || todayISO(), tlKK = tonLoDen(lo, ngayKK);
    const rows = khos.map(k => ({ kho: k, mt: (tlKK.m.get(k) || { mt: 0 }).mt, bd: (tlKK.m.get(k) || { bd: 0 }).bd }));
    const pIds = new Set(list.filter(p => p.dot === lo.ma).map(p => p.id));
    const nv = issues().filter(i => i.id && pIds.has(i.id) && i.level !== 'THAP');
    const pending = S.phieu.filter(p => !p.deleted && p.dot === lo.ma && p.trangThai === 'CHO_DUYET' && p.nguon !== 'KQL');
    const cdtc = E.canDoiTrungChuyen(list, cfg()).filter(r => r.dot === lo.ma && r.st === 'CHUA_TAO');
    const dcs = list.filter(p => E.isActive(p) && p.dot === lo.ma && (cfg().dcCodes || []).includes(p.hinhThuc));
    const others = (S.danhMuc.lo || []).filter(l => l.ma !== lo.ma && l.trangThai !== 'DONG').map(l => l.ma);
    return `<div class="panel"><header><h2>Kiểm kê và đóng lô</h2>${sel('dl_lo', los.map(l => l.ma), DL.lo)}<span class="hint">Trạng thái: <b>${lo.trangThai === 'KIEM_KE' ? 'Đang chờ duyệt đóng lô' : 'Đang mở'}</b> · mở từ ${dVN(lo.ngayMo)}</span></header>
    ${kk && lo.trangThai === 'KIEM_KE' ? `<div class="pad"><div class="msg warn">Lô đang ở trạng thái kiểm kê dở (ngày ${dVN(kk.ngay)}, lô sau ${esc(kk.loSau)}). <button class="btn sm pri" id="dl_fin">Hoàn tất đóng lô</button></div></div>` : `
    <div class="pad"><div class="form"><label for="dl_ngay">Ngày kiểm kê</label><input type="date" id="dl_ngay" value="${ngayKK}">
      <label for="dl_sau">Lô kế tiếp (nhận tồn đầu)</label><div><input id="dl_sau" list="dl_saul" placeholder="VD 32026" value="${esc((lo.kiemKeCu && lo.kiemKeCu.loSau) || others[0] || '')}"><datalist id="dl_saul">${others.map(o => `<option value="${esc(o)}">`).join('')}</datalist></div></div></div>
    <div id="dl_canh" class="pad">${dlCanhSau(tlKK, ngayKK)}</div>
    <table class="g compact"><thead><tr><th>Kho</th><th class="num">Tồn sổ MT (đến ngày kiểm kê)</th><th class="num">Tồn sổ BDMT (đến ngày kiểm kê)</th><th class="num">Thực tế BDMT</th><th class="num">Độ khô thực tế</th><th class="num">Kết quả lô BDMT</th><th>Giải trình</th></tr></thead><tbody>
    ${rows.map(r => `<tr data-k="${esc(r.kho)}" data-mt="${r.mt}" data-bd="${r.bd}"><td><b>${esc(r.kho)}</b></td><td class="num">${f2(r.mt)}</td><td class="num">${f2(r.bd)}</td><td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.01" class="dl_bd" style="width:110px" value="${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? vnIn(o.bd, 4) : ''; })()}"></td><td class="num"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" class="dl_dk" style="width:90px" placeholder="0,xxxx" value="${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? vnIn(o.dk) : ''; })()}"></td><td class="num dl_kq">—</td><td><textarea class="dl_gt" rows="2" style="width:100%;min-width:220px" placeholder="Giải trình chênh lệch">${(() => { const o = lo.kiemKeCu && (lo.kiemKeCu.rows || []).find(x => x.kho === r.kho); return o ? esc(o.gt || '') : ''; })()}</textarea></td></tr>`).join('')}
    </tbody></table>
    <div class="pad"><button class="btn pri" id="dl_go">Đóng lô</button> <span class="muted">Ghi phiếu kết quả lô cho từng kho (thực tế − sổ), chuyển tồn thực tế sang lô kế tiếp và khóa mọi phiếu của lô.</span></div>`}
    </div>
    <div class="panel"><header><h2>Danh sách giải trình tự lập cho lô ${esc(lo.ma)}</h2></header><div class="pad">
      ${pending.length ? `<div class="msg err">${pending.length} phiếu của lô đang chờ duyệt – phải xử lý trước khi đóng lô.</div>` : ''}
      ${cdtc.length ? `<div class="msg warn">Cân đối trung chuyển chưa ghi: ${cdtc.map(r => `${esc(r.khoXuat)} → ${esc(r.khoNhap)} ${f2(r.remain)} BDMT`).join('; ')} (<a href="#can-doi">lập phiếu CĐTC</a>).</div>` : ''}
      <div class="kv"><span>Phiếu DC đã ghi sổ trong lô</span><b>${dcs.length} phiếu · ${f2(dcs.reduce((s, p) => s + (p.loai === 'TT' ? 1 : -1) * (E.effBdmt(p) || 0), 0))} BDMT</b><span>Phiếu nghi vấn (cao, trung bình)</span><b>${nv.length}</b></div></div>
      <table class="g compact"><tbody>${nv.slice(0, 40).map(i => { const p = list.find(x => x.id === i.id); return `<tr class="click" data-id="${i.id}"><td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${p ? `${LOAI[p.loai]} ${dVN(p.ngay)} · ${esc(p.kho)} · ${esc(p.hinhThuc)}` : ''}</td><td class="wrap">${esc(i.msg)}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="panel"><header><h2>Chốt kho (kiểm kê nhanh, không đóng lô)</h2><span class="hint">sau mỗi tàu: chốt kho xuất bán về thực tế (thường bằng 0)</span><button class="btn sm pri" id="ck_mo">+ Chốt kho</button></header>
      <div class="tw"><table class="g compact"><thead><tr><th>Ngày</th><th>Kho chốt</th><th>Lô</th><th class="num">Thực tế</th><th class="num">Chênh MT</th><th class="num">Chênh BDMT</th><th>Ghi kết quả</th><th>Ghi chú</th><th></th></tr></thead><tbody>
      ${(() => { const rows = []; nhomChot().forEach((g, id0) => { const h = g.find(p => p.ckMT != null) || g[0]; if (g.some(p => p.deleted && !/^Chốt kho:/.test(p.deletedReason || ''))) return; const kho = h.ckKho || h.kho, con = g.filter(p => !p.deleted);
          const tai = con.filter(p => p.kho === kho), mt = tai.reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.mt || 0), 0), bd = tai.reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.bdmt || 0), 0);
          rows.push({ id0, ngay: h.ngay, kho, dich: h.ckDich || kho, dot: h.dot, mt, bd, tt: h.ckMT != null ? `${f2(h.ckMT)} MT / ${f2(h.ckBD)} BDMT` : '', gc: h.ckGc || '', open: (con[0] || h).id }); });
        return rows.sort((a, b) => b.ngay.localeCompare(a.ngay)).map(r => `<tr><td>${dVN(r.ngay)}</td><td>${esc(r.kho)}</td><td>${esc(r.dot)}</td><td class="num">${r.tt}</td><td class="num ${sgn(r.mt)}">${f2(r.mt)}</td><td class="num ${sgn(r.bd)}">${f2(r.bd)}</td><td>${r.dich === r.kho ? 'tại ' + esc(r.kho) : '→ ' + esc(r.dich)}</td><td class="wrap muted">${esc(r.gc)}</td><td style="white-space:nowrap">${r.open ? `<button class="btn sm" data-ckopen="${r.open}">Xem</button> ` : ''}<button class="btn sm" data-ckhuy="${r.id0}">Hủy</button></td></tr>`).join('') || '<tr><td colspan="9" class="empty">Chưa chốt kho lần nào.</td></tr>'; })()}
      </tbody></table></div></div>
    ${closed.length ? `<div class="panel"><header><h2>Lô đã đóng</h2></header><table class="g"><thead><tr><th>Lô</th><th>Mở</th><th>Đóng</th><th>Người duyệt cuối</th><th></th></tr></thead><tbody>${closed.map(l => `<tr><td><b>${esc(l.ma)}</b></td><td>${dVN(l.ngayMo)}</td><td>${dVN(l.ngayDong)}</td><td>${esc(l.dongBoi || '')}</td><td style="white-space:nowrap">${l.luuTru ? `<span class="muted">Đã lưu trữ: ${esc(l.luuTru.file)}</span> <a class="btn sm" href="#cai-dat">Xem / Khôi phục</a>` : `<button class="btn sm pri" data-molo="${esc(l.ma)}">Mở lại lô</button> ${l.kiemKe ? `<button class="btn sm" data-tlkq="${esc(l.ma)}" title="Dùng khi số liệu trong lô được sửa / dọn sau khi đóng">Tính lại kết quả lô (giữ số thực tế)</button> <button class="btn sm" data-ltlo="${esc(l.ma)}" title="Chuyển phiếu của lô sang tệp lưu trữ riêng">Lưu trữ lô</button>` : ''}`}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  },
  bind() {
    const e0 = $('#dl_lo'); if (e0) e0.onchange = e => { DL.lo = e.target.value; render(); };
    { const ck = $('#ck_mo'); if (ck) ck.onclick = () => chotKho(); }
    document.querySelectorAll('[data-ckopen]').forEach(b => b.onclick = () => editPhieu(b.dataset.ckopen));
    document.querySelectorAll('[data-ckhuy]').forEach(b => b.onclick = async () => { const id0 = b.dataset.ckhuy, g = nhomChot().get(id0) || []; if (g.some(p => daKhoa(p.ngay) || loDong(p.dot))) return toast('Lần chốt thuộc kỳ đã khóa sổ / lô đã đóng.'); const r = await confirmReason('Hủy lần chốt kho', 'Bỏ toàn bộ phiếu của lần chốt này. Lý do:'); if (!r) return; snapshotUndo(); g.forEach(p => { if (!p.deleted) { p.deleted = true; bump(p); } p.deletedReason = 'Hủy chốt kho: ' + r; }); log('HUY_CHOT_KHO', id0, r); save(); render(); });
    document.querySelectorAll('[data-molo]').forEach(b => b.onclick = async () => { const r = await confirmReason('Mở lại lô ' + b.dataset.molo, 'Phần mềm bỏ phiếu kết quả lô và phiếu chuyển tồn sang lô sau (tồn đầu lô sau tạm mất cho đến khi đóng lại). Số kiểm kê cũ được điền sẵn khi đóng lại. Lý do:'); if (r) moLaiLo(b.dataset.molo, r); });
    ltBind();
    document.querySelectorAll('[data-tlkq]').forEach(b => b.onclick = async () => { const r = await confirmReason('Tính lại kết quả lô ' + b.dataset.tlkq, 'Phần mềm mở lại lô, dọn phiếu cân đối kiểu cũ, tính lại phiếu chênh lệch, rồi đóng lô lại với đúng số thực tế đã kiểm kê. Lý do:'); if (r) tinhLaiKetQuaLo(b.dataset.tlkq, r); });
    bindRowOpen();
    document.querySelectorAll('tr[data-k]').forEach(tr => {
      const sbd = +tr.dataset.bd;
      const up = () => { const v = E.toNum(tr.querySelector('.dl_bd').value); tr.querySelector('.dl_kq').innerHTML = v == null ? '—' : `<b class="${sgn(v - sbd)}">${f2(v - sbd)}</b>`; };
      tr.querySelector('.dl_bd').addEventListener('input', up);
    });
    const fin = $('#dl_fin'); if (fin) fin.onclick = () => { snapshotUndo(); S.phieu.filter(p => !p.deleted && p.nguon === 'KQL' && p.kqlLo === DL.lo).forEach(p => (p.trangThai = 'THUC_TE')); finalizeLo(DL.lo); save(); render(); };
    const go = $('#dl_go'); if (!go) return;
    const tinhLai = () => { const lo = loOf(DL.lo), ngay = $('#dl_ngay').value; if (!lo || !ngay) return null; const tl = tonLoDen(lo, ngay);
      document.querySelectorAll('tr[data-k]').forEach(tr => { const r = tl.m.get(tr.dataset.k) || { mt: 0, bd: 0 }; tr.dataset.mt = r.mt; tr.dataset.bd = r.bd; tr.children[1].textContent = f2(r.mt); tr.children[2].textContent = f2(r.bd); });
      $('#dl_canh').innerHTML = dlCanhSau(tl, ngay); return tl; };
    $('#dl_ngay').onchange = tinhLai; $('#dl_ngay').oninput = tinhLai;
    go.onclick = () => {
      const lo = loOf(DL.lo), ngay = $('#dl_ngay').value, loSau = $('#dl_sau').value.trim();
      if (!ngay || !loSau) return toast('Nhập ngày kiểm kê và lô kế tiếp.');
      if (loSau === lo.ma) return toast('Lô kế tiếp phải khác lô đang đóng.');
      if (S.phieu.some(p => !p.deleted && p.dot === lo.ma && p.trangThai === 'CHO_DUYET')) return toast('Còn phiếu của lô đang chờ duyệt.');
      const rows = [], err = [], tlGo = tonLoDen(lo, ngay);
      document.querySelectorAll('tr[data-k]').forEach(tr => {
        const kho = tr.dataset.k, bd = E.toNum(tr.querySelector('.dl_bd').value), dk = E.toNum(tr.querySelector('.dl_dk').value), gt = tr.querySelector('.dl_gt').value.trim();
        const sk = tlGo.m.get(kho) || { mt: 0, bd: 0 }, sbd = sk.bd, smt = sk.mt, gtDcam = dlGhiChuDcam(tlGo, kho); // tính lại ngay khi bấm, không tin số hiển thị cũ
        if (bd == null) { if (Math.abs(sbd) > 0.005) err.push(`Kho ${kho}: chưa nhập tồn thực tế.`); return; }
        if (bd > 0.005 && (dk == null || dk <= 0 || dk >= 1)) err.push(`Kho ${kho}: cần độ khô thực tế (0–1).`);
        if (Math.abs(bd - sbd) >= 0.005 && !gt) err.push(`Kho ${kho}: có chênh lệch, cần giải trình.`);
        rows.push({ kho, bd, dk, gt, sbd, smt, gtDcam });
      });
      if (daKhoa(ngay)) err.push(`Đã khóa sổ đến ${dVN(khoaDen())}: ngày kiểm kê phải sau ngày khóa sổ.`);
      { // phiếu của lô nằm SAU ngày kiểm kê sẽ không được tồn kiểm kê tính tới → chặn và nêu rõ kho / chứng từ
        const sau = tlGo.sau;
        if (sau.length) err.push(`Lô ${lo.ma} còn ${sau.length} phiếu có ngày sau ngày kiểm kê ${dVN(ngay)}: ${sau.slice(0, 6).map(p => `${p.soCT || p.id} (kho ${p.kho}, ${dVN(p.ngay)})`).join('; ')}${sau.length > 6 ? '…' : ''}. Đổi ngày kiểm kê hoặc chuyển các phiếu này sang lô kế tiếp.`);
        const nhap = S.phieu.filter(p => !p.deleted && p.nguon === 'DCAM' && p.dot === lo.ma && !E.isActive(p));
        if (nhap.length) err.push(`Lô ${lo.ma} còn phiếu điều chỉnh âm kho ở trạng thái nháp (${[...new Set(nhap.map(p => p.dcamId))].join(', ')}) – ghi sổ hoặc hủy trước khi đóng lô.`);
      }
      if (err.length) return modal('Chưa gửi được', err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''));
      snapshotUndo();
      for (const r of rows) {
        const diff = r.bd - r.sbd, dk = r.dk || (r.smt > 0 ? r.sbd / r.smt : null) || 0.47;
        S.phieu.push({ id: uid('KQL'), loai: diff >= 0 ? 'TT' : 'XK', ngay, ky: E.kyOf(ngay), dot: lo.ma, hinhThuc: 'KQL', kho: r.kho, mt: Math.abs(diff) / dk, doKho: dk, bdmt: Math.abs(diff), bdmtTay: true, doKhoTheo: 'TAY', nguon: 'KQL', kqlLo: lo.ma, trangThai: 'THUC_TE', deleted: false, ghiChu: `Kết quả lô ${lo.ma} kho ${r.kho}: thực tế ${f2(r.bd)} − sổ ${f2(r.sbd)} = ${f2(diff)} BDMT. ${r.gtDcam || ''}${r.gt}`, createdAt: nowStr(), createdBy: curUser(), version: 1 });
      }
      delete lo.kiemKeCu; lo.trangThai = 'KIEM_KE'; lo.kiemKe = { ngay, loSau, rows: rows.map(r => ({ kho: r.kho, bd: r.bd, dk: r.dk, gt: r.gt, sbd: r.sbd })) };
      log('KIEM_KE_LO', null, `Lô ${lo.ma}: kiểm kê ${rows.length} kho`); finalizeLo(lo.ma); save(); render();
    };
  },
};



// ---------- Nhập – xuất theo kho ----------
// Mặc định khoảng ngày là đầu tháng → cuối tháng hiện tại
const thangHienTai = () => { const d = new Date(), y = d.getFullYear(), m = d.getMonth(), p = n => String(n).padStart(2, '0'); return { from: `${y}-${p(m + 1)}-01`, to: `${y}-${p(m + 1)}-${p(new Date(y, m + 1, 0).getDate())}` }; };
const NK = Object.assign({ kho: '', dot: '', open: new Set(), openM: new Set() }, thangHienTai());
function nkData() {
  const thm = E.thMap(S.tieuHao), from = NK.from || '0000', to = NK.to || '9999';
  // Tồn đầu lô (TON_DAU, TT) là tồn đầu kỳ của lô đang lọc, tính như phiếu trước kỳ
  const dau = NK.dot ? RP().filter(p => E.isActive(p) && p.kho === NK.kho && p.nguon === 'TON_DAU' && p.loai === 'TT' && p.dot === NK.dot && p.ngay <= to).map(p => { const c = E.calc(p, thm); return { p, op: true, x: false, mt: c.nMT + c.sMT, bd: c.nBD + c.sBD }; }) : [];
  return dau.concat(RP().filter(p => E.isActive(p) && p.kho === NK.kho && p.ngay <= to && p.nguon !== 'TON_DAU' && (!NK.dot || p.dot === NK.dot)).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, x: p.loai === 'XK', mt: p.loai === 'XK' ? c.xMT : c.nMT + c.sMT, bd: p.loai === 'XK' ? c.xBD : c.nBD + c.sBD }; }));
}
VIEWS['nxt-kho'] = {
  html() {
    const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
    if (!NK.kho || !khos.includes(NK.kho)) NK.kho = khos[0] || '';
    const mv = nkData(), per = mv.filter(m => !m.op), op = mv.filter(m => m.op);
    const sum = (a, f) => a.reduce((s, m) => s + m[f], 0), sg = (a, f) => a.reduce((s, m) => s + (m.x ? -1 : 1) * m[f], 0);
    const dMT = sg(op, 'mt'), dBD = sg(op, 'bd'), nh = per.filter(m => !m.x), xu = per.filter(m => m.x);
    const nMT = sum(nh, 'mt'), nBD = sum(nh, 'bd'), xMT = sum(xu, 'mt'), xBD = sum(xu, 'bd'), cMT = dMT + nMT - xMT, cBD = dBD + nBD - xBD;
    const dk = (m, b) => (m > 0.005 && b > 0 && b / m < 1 ? b / m : null);
    const byHt = arr => { const g = new Map(); arr.forEach(m => { const r = g.get(m.p.hinhThuc) || { ht: m.p.hinhThuc, n: 0, mt: 0, bd: 0, ps: [] }; r.n++; r.mt += m.mt; r.bd += m.bd; r.ps.push(m); g.set(m.p.hinhThuc, r); }); return [...g.values()].sort((a, b) => b.bd - a.bd); };
    const tbl = (title, arr, tag) => `<div class="panel"><header><h2>${title}</h2><span class="hint">${arr.length} phiếu</span></header><table class="g compact nostick"><thead><tr><th>Hình thức</th><th class="num">Số phiếu</th><th class="num">MT</th><th class="num">Độ khô BQ</th><th class="num">BDMT</th></tr></thead><tbody>
      ${byHt(arr).map(r => { const k = tag + '|' + r.ht, on = NK.open.has(k); return `<tr class="click nkr" data-key="${esc(k)}"><td>${on ? '▾' : '▸'} <b>${esc(r.ht)}</b> <span class="muted">${esc(htTen(r.ht))}</span></td><td class="num">${r.n}</td><td class="num">${f2(r.mt)}</td><td class="num">${f4(dk(r.mt, r.bd))}</td><td class="num"><b>${f2(r.bd)}</b></td></tr>` +
        (on ? r.ps.sort((a, b) => a.p.ngay.localeCompare(b.p.ngay)).map(m => `<tr class="click" data-id="${m.p.id}" style="background:var(--bg)"><td style="padding-left:30px">${dVN(m.p.ngay)} · lô ${esc(m.p.dot)} · <span class="muted">${esc(srcTxt(m.p))}</span></td><td></td><td class="num">${f2(m.mt)}</td><td class="num">${f4(dk(m.mt, m.bd))}</td><td class="num">${f2(m.bd)}</td></tr>`).join('') : ''); }).join('') || '<tr><td colspan="5" class="empty">Không có phiếu trong kỳ.</td></tr>'}
      </tbody><tfoot><tr><td>Cộng</td><td class="num">${arr.length}</td><td class="num">${f2(sum(arr, 'mt'))}</td><td class="num">${f4(dk(sum(arr, 'mt'), sum(arr, 'bd')))}</td><td class="num">${f2(sum(arr, 'bd'))}</td></tr></tfoot></table></div>`;
    // theo tháng
    const months = [...new Set(per.map(m => m.p.ngay.slice(0, 7)))].sort();
    let runM = dMT, runB = dBD;
    const agg = a => { const n1 = a.filter(m => !m.x), x1 = a.filter(m => m.x); return { nMT: sum(n1, 'mt'), nBD: sum(n1, 'bd'), xMT: sum(x1, 'mt'), xBD: sum(x1, 'bd') }; };
    const mrows = months.map(ym => {
      const a = per.filter(m => m.p.ngay.slice(0, 7) === ym), r = Object.assign({ ym }, agg(a));
      const days = [...new Set(a.map(m => m.p.ngay))].sort().map(d => { const ad = a.filter(m => m.p.ngay === d), rd = Object.assign({ d, ps: ad }, agg(ad)); runM += rd.nMT - rd.xMT; runB += rd.nBD - rd.xBD; return Object.assign(rd, { cMT: runM, cBD: runB }); });
      return Object.assign(r, { days, cMT: runM, cBD: runB });
    });
    return `<div class="tabs">${khos.map(k => `<a href="#nxt-kho" data-k="${esc(k)}" class="${NK.kho === k ? 'on' : ''}">${esc(k)} <span class="muted">${esc(khoTen(k) !== k ? khoTen(k) : '')}</span></a>`).join('')}</div>
    <div class="panel"><div class="bar-f"><label>Từ <input type="date" id="nk_from" value="${NK.from}"></label><label>đến <input type="date" id="nk_to" value="${NK.to}"></label>${sel('nk_dot', (S.danhMuc.lo || []).map(l => l.ma), NK.dot, 'Mọi lô')}
      <span style="flex:1"></span><button class="btn sm" id="nk_the">In thẻ kho</button><button class="btn sm" id="nk_nxt">In báo cáo NXT</button><button class="btn sm" id="nk_xls">Xuất Excel</button></div></div>
    <div class="ledger" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div><small>Tồn đầu kỳ</small><strong class="${sgn(dBD)}">${f2(dBD)}</strong><em>BDMT · ${f2(dMT)} MT</em></div>
      <div><small>Nhập trong kỳ</small><strong>${f2(nBD)}</strong><em>BDMT · ${f2(nMT)} MT · độ khô ${f4(dk(nMT, nBD))}</em></div>
      <div><small>Xuất trong kỳ</small><strong>${f2(xBD)}</strong><em>BDMT · ${f2(xMT)} MT · độ khô ${f4(dk(xMT, xBD))}</em></div>
      <div><small>Tồn cuối kỳ</small><strong class="${sgn(cBD)}">${f2(cBD)}</strong><em>BDMT · ${f2(cMT)} MT · độ khô ${f4(dk(cMT, cBD))}</em></div>
    </div>
    <div class="grid2">${tbl('Nhập kho ' + esc(NK.kho), nh, 'N')}${tbl('Xuất kho ' + esc(NK.kho), xu, 'X')}</div>
    <div class="panel"><header><h2>Theo tháng</h2><span class="hint">Bấm tháng để xem từng ngày, bấm ngày để xem từng phiếu</span></header><div class="tw"><table class="g"><thead><tr><th>Tháng</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Tồn cuối MT</th><th class="num">Tồn cuối BDMT</th></tr></thead><tbody>
    ${mrows.map(r => { const on = NK.openM.has(r.ym); return `<tr class="click nkm" data-m="${r.ym}" style="font-weight:600"><td>${on ? '▾' : '▸'} ${r.ym.slice(5)}/${r.ym.slice(0, 4)} <span class="muted" style="font-weight:400">· ${r.days.length} ngày</span></td><td class="num">${f2(r.nMT)}</td><td class="num">${f2(r.nBD)}</td><td class="num">${f2(r.xMT)}</td><td class="num">${f2(r.xBD)}</td><td class="num ${sgn(r.cMT)}">${f2(r.cMT)}</td><td class="num ${sgn(r.cBD)}"><b>${f2(r.cBD)}</b></td></tr>` +
      (on ? r.days.map(dd => { const od = NK.openM.has(dd.d); return `<tr class="click nkd" data-d="${dd.d}" style="background:var(--bg)"><td style="padding-left:30px">${od ? '▾' : '▸'} ${dVN(dd.d)} <span class="muted">· ${dd.ps.length} phiếu</span></td><td class="num">${dd.nMT ? f2(dd.nMT) : ''}</td><td class="num">${dd.nBD ? f2(dd.nBD) : ''}</td><td class="num">${dd.xMT ? f2(dd.xMT) : ''}</td><td class="num">${dd.xBD ? f2(dd.xBD) : ''}</td><td class="num ${sgn(dd.cMT)}">${f2(dd.cMT)}</td><td class="num ${sgn(dd.cBD)}">${f2(dd.cBD)}</td></tr>` +
        (od ? dd.ps.map(m => `<tr class="click" data-id="${m.p.id}"><td style="padding-left:56px">${m.x ? 'Xuất' : m.p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} · ${esc(m.p.hinhThuc)} · lô ${esc(m.p.dot)} · <span class="muted">${esc(srcTxt(m.p))}</span></td><td class="num">${m.x ? '' : f2(m.mt)}</td><td class="num">${m.x ? '' : f2(m.bd)}</td><td class="num">${m.x ? f2(m.mt) : ''}</td><td class="num">${m.x ? f2(m.bd) : ''}</td><td class="num muted" colspan="2">độ khô ${f4(m.mt > 0 && m.bd > 0 ? m.bd / m.mt : null)}</td></tr>`).join('') : ''); }).join('') : ''); }).join('') || '<tr><td colspan="7" class="empty">Không có số liệu.</td></tr>'}
    </tbody></table></div></div>`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-k]').forEach(a => a.onclick = e => { e.preventDefault(); NK.kho = a.dataset.k; NK.open.clear(); render(); });
    $('#nk_from').onchange = e => { NK.from = e.target.value; render(); };
    $('#nk_to').onchange = e => { NK.to = e.target.value; render(); };
    $('#nk_dot').onchange = e => { NK.dot = e.target.value; render(); };
    document.querySelectorAll('tr.nkr').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; NK.open.has(k) ? NK.open.delete(k) : NK.open.add(k); render(); });
    document.querySelectorAll('tr.nkm').forEach(tr => tr.onclick = () => { const k = tr.dataset.m; if (NK.openM.has(k)) [...NK.openM].forEach(x => { if (x.startsWith(k)) NK.openM.delete(x); }); else NK.openM.add(k); render(); });
    document.querySelectorAll('tr.nkd').forEach(tr => tr.onclick = () => { const k = tr.dataset.d; NK.openM.has(k) ? NK.openM.delete(k) : NK.openM.add(k); render(); });
    bindRowOpen();
    const go = kind => { Object.assign(BC, { kind, kho: NK.kho, from: NK.from, to: NK.to, dot: NK.dot, ht: '', loai: '' }); location.hash = 'bao-cao'; };
    $('#nk_the').onclick = () => go('the');
    $('#nk_nxt').onclick = () => go('nxt');
    $('#nk_xls').onclick = () => { Object.assign(BC, { kind: 'ct', kho: NK.kho, from: NK.from, to: NK.to, dot: NK.dot, ht: '', loai: '' }); reportExcel(reportModel()); };
  },
};

// ---------- Tra cứu theo kho – lô – hình thức (đào sâu) ----------
const TC = { order: 'kho,dot,hinhThuc', from: '', to: '', open: new Set() };
const TC_DIM = { kho: 'Kho', dot: 'Lô', hinhThuc: 'Hình thức' };
function tcData() {
  const thm = E.thMap(S.tieuHao), from = TC.from || '0000', to = TC.to || '9999';
  const mv = RP().filter(E.isActive).filter(p => p.ngay <= to).map(p => { const c = E.calc(p, thm); return { p, op: p.ngay < from, nMT: c.nMT + c.sMT, nBD: c.nBD + c.sBD, xMT: c.xMT, xBD: c.xBD }; });
  return mv;
}
function tcAgg(arr) {
  const a = { n: 0, dMT: 0, dBD: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0 };
  for (const m of arr) { if (m.op) { a.dMT += m.nMT - m.xMT; a.dBD += m.nBD - m.xBD; } else { a.n++; a.nMT += m.nMT; a.nBD += m.nBD; a.xMT += m.xMT; a.xBD += m.xBD; } }
  a.cMT = a.dMT + a.nMT - a.xMT; a.cBD = a.dBD + a.nBD - a.xBD; a.dk = a.cMT > 0.005 && a.cBD > 0 && a.cBD / a.cMT < 1 ? a.cBD / a.cMT : null;
  return a;
}
function tcTree(mv) {
  const ord = TC.order.split(','), out = [];
  const walk = (arr, lv, path) => {
    const vals = [...new Set(arr.map(m => m.p[ord[lv]]))].sort((x, y) => String(x).localeCompare(String(y)));
    for (const v of vals) {
      const sub = arr.filter(m => m.p[ord[lv]] === v), key = path.concat(v).join('¦'), a = tcAgg(sub);
      if (!a.n && Math.abs(a.dBD) < 0.005 && Math.abs(a.dMT) < 0.005) continue;
      out.push({ lv, key, dim: ord[lv], v, a, sub });
      if (TC.open.has(key)) { if (lv < 2) walk(sub, lv + 1, path.concat(v)); else out.push({ leaf: true, lv: 3, key: key + '¦p', sub: sub.filter(m => !m.op).sort((x, y) => x.p.ngay.localeCompare(y.p.ngay)) }); }
    }
  };
  walk(mv, 0, []);
  return out;
}
VIEWS['tra-cuu'] = {
  html() {
    const mv = tcData(), tree = tcTree(mv), tot = tcAgg(mv), ord = TC.order.split(',');
    const nm = (dim, v) => dim === 'kho' ? `${esc(v)} <span class="muted">${esc(khoTen(v) !== v ? khoTen(v) : '')}</span>` : dim === 'hinhThuc' ? `${esc(v)} <span class="muted">${esc(htTen(v))}</span>` : `Lô ${esc(v)}${loDong(v) ? ' <span class="tag">đã đóng</span>' : ''}`;
    const nums = a => `<td class="num">${f2(a.dBD)}</td><td class="num">${f2(a.nMT)}</td><td class="num">${f2(a.nBD)}</td><td class="num">${f2(a.xMT)}</td><td class="num">${f2(a.xBD)}</td><td class="num ${sgn(a.cMT)}">${f2(a.cMT)}</td><td class="num ${sgn(a.cBD)}"><b>${f2(a.cBD)}</b></td><td class="num">${f4(a.dk)}</td><td class="num">${a.n}</td>`;
    const orders = ['kho,dot,hinhThuc', 'kho,hinhThuc,dot', 'dot,kho,hinhThuc', 'dot,hinhThuc,kho', 'hinhThuc,kho,dot', 'hinhThuc,dot,kho'];
    return `${sfTopBar('tra-cuu')}<div class="panel"><div class="bar-f">
      <label>Xem theo <select id="tc_ord">${orders.map(o => `<option value="${o}" ${TC.order === o ? 'selected' : ''}>${o.split(',').map(d => TC_DIM[d]).join(' → ')}</option>`).join('')}</select></label>
      <label>Từ <input type="date" id="tc_from" value="${TC.from}"></label><label>đến <input type="date" id="tc_to" value="${TC.to}"></label>
      <button class="btn sm" id="tc_all">Mở hết cấp 1–2</button><button class="btn sm" id="tc_none">Thu gọn</button>
      <span style="flex:1"></span><button class="btn sm" id="tc_xls">Xuất Excel</button></div>
    <div class="pad muted" style="font-size:12.5px">Bấm vào dòng để xem cấp tiếp theo; cấp cuối mở danh sách phiếu, bấm phiếu để mở chi tiết. Chỉ tính phiếu đã ghi sổ. Tồn đầu là số dư trước ngày "Từ".</div>
    <div class="tw"><table class="g"><thead><tr><th>${ord.map(d => TC_DIM[d]).join(' → ')}</th><th class="num">Tồn đầu BDMT</th><th class="num">Nhập MT</th><th class="num">Nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Tồn cuối MT</th><th class="num">Tồn cuối BDMT</th><th class="num">Độ khô tồn</th><th class="num">Số phiếu</th></tr></thead><tbody>
    ${tree.map(r => r.leaf ? `<tr><td colspan="10" style="padding:0 0 0 ${16 + r.lv * 22}px;background:var(--bg)"><table class="g compact"><thead><tr><th>Ngày</th><th>Phiếu</th><th>Chứng từ</th><th class="num">MT</th><th class="num">Độ khô</th><th>Nguồn độ khô</th><th class="num">BDMT</th><th>Ghi chú</th></tr></thead><tbody>
        ${r.sub.map(m => { const p = m.p, x = p.loai === 'XK', mt = x ? -m.xMT : m.nMT, bd = x ? -m.xBD : m.nBD; return `<tr class="click" data-id="${p.id}"><td>${dVN(p.ngay)}</td><td>${p.loai === 'XK' ? 'Xuất' : p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} ${esc(p.kho)} · ${esc(p.hinhThuc)} · lô ${esc(p.dot)}</td><td>${esc(srcTxt(p))}</td><td class="num ${sgn(mt)}">${f2(mt)}</td><td class="num">${f4(Math.abs(mt) > 0 && Math.abs(bd) > 0 ? bd / mt : null)}</td><td>${esc(p.loai === 'SX' ? (p.dkNguon || 'Áp dụng') : isAutoDk(p.doKhoTheo) ? DK_TEN[p.doKhoTheo] : p.doKhoTheo === 'THEO_XUAT' ? 'Theo kho xuất' : p.hinhThuc === 'XB' ? 'Giám định' : 'Thực tế / chứng từ')}</td><td class="num ${sgn(bd)}">${f2(bd)}</td><td class="wrap muted">${esc(p.ghiChu || '')}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Không có phiếu trong kỳ.</td></tr>'}</tbody></table></td></tr>`
      : `<tr class="click tcr" data-key="${esc(r.key)}" style="${r.lv === 0 ? 'font-weight:600' : ''}"><td style="padding-left:${10 + r.lv * 22}px">${TC.open.has(r.key) ? '▾' : '▸'} ${nm(r.dim, r.v)}</td>${nums(r.a)}</tr>`).join('') || '<tr><td colspan="10" class="empty">Không có số liệu.</td></tr>'}
    </tbody><tfoot><tr><td>Tổng cộng</td>${nums(tot)}</tr></tfoot></table></div></div>`;
  },
  bind() {
    sfBind('tra-cuu');
    $('#tc_ord').onchange = e => { TC.order = e.target.value; TC.open.clear(); render(); };
    $('#tc_from').onchange = e => { TC.from = e.target.value; render(); };
    $('#tc_to').onchange = e => { TC.to = e.target.value; render(); };
    $('#tc_none').onclick = () => { TC.open.clear(); render(); };
    $('#tc_all').onclick = () => { const mv = tcData(), ord = TC.order.split(','); mv.forEach(m => { TC.open.add(String(m.p[ord[0]])); TC.open.add([m.p[ord[0]], m.p[ord[1]]].join('¦')); }); render(); };
    document.querySelectorAll('tr.tcr').forEach(tr => tr.onclick = () => { const k = tr.dataset.key; if (TC.open.has(k)) { [...TC.open].forEach(x => { if (x === k || x.startsWith(k + '¦')) TC.open.delete(x); }); } else TC.open.add(k); render(); });
    bindRowOpen();
    $('#tc_xls').onclick = () => {
      const mv = tcData(), ord = TC.order.split(','), rows = [];
      const walk = (arr, lv, path) => { [...new Set(arr.map(m => m.p[ord[lv]]))].sort((x, y) => String(x).localeCompare(String(y))).forEach(v => { const sub = arr.filter(m => m.p[ord[lv]] === v), a = tcAgg(sub); if (!a.n && Math.abs(a.dBD) < 0.005) return; rows.push({ kind: lv === 0 ? 'group' : lv === 1 ? 'sub' : '', cells: ['   '.repeat(lv) + `${TC_DIM[ord[lv]]} ${v}`, a.dBD, a.nMT, a.nBD, a.xMT, a.xBD, a.cMT, a.cBD, a.dk, a.n] }); if (lv < 2) walk(sub, lv + 1, path.concat(v)); }); };
      walk(mv, 0, []);
      const t = tcAgg(mv); rows.push({ kind: 'total', cells: ['Tổng cộng', t.dBD, t.nMT, t.nBD, t.xMT, t.xBD, t.cMT, t.cBD, t.dk, t.n] });
      const cty = company(), ky = TC.from && TC.to ? `Từ ngày ${dVN(TC.from)} đến ngày ${dVN(TC.to)}` : TC.from ? `Từ ngày ${dVN(TC.from)} đến nay` : TC.to ? `Đến ngày ${dVN(TC.to)}` : 'Toàn bộ số liệu';
      reportExcel({ cty, unit: 'Đơn vị tính: tấn', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'TỔNG HỢP NHẬP – XUẤT – TỒN THEO ' + ord.map(d => TC_DIM[d].toUpperCase()).join(' – '), sub: [ky], landscape: true,
        cols: [{ h: ord.map(d => TC_DIM[d]).join(' → '), w: 34, a: 'l' }, { h: 'Tồn đầu BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Nhập MT', w: 13, a: 'r', f: 'n2' }, { h: 'Nhập BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất MT', w: 13, a: 'r', f: 'n2' }, { h: 'Xuất BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Tồn cuối MT', w: 13, a: 'r', f: 'n2' }, { h: 'Tồn cuối BDMT', w: 13, a: 'r', f: 'n2' }, { h: 'Độ khô tồn', w: 10, a: 'r', f: 'n4' }, { h: 'Số phiếu', w: 9, a: 'r', f: 'n0' }], rows });
    };
  },
};


// ---------- Màn hình tại bãi (tablet) ----------
const TB = { kho: '' };
VIEWS['tablet'] = {
  html() {
    const khos = S.danhMuc.kho.filter(k => k.active).map(k => k.ma);
    if (!TB.kho || !khos.includes(TB.kho)) TB.kho = khos[0] || '';
    const R = RP();
    const cho = R.filter(p => !p.deleted && p.loai === 'TT' && p.kho === TB.kho && (cfg().chuyenCodes || []).includes(p.hinhThuc) && p.doKhoTheo !== 'THEO_XUAT' && p.doKho == null && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)).slice(0, 30);
    const sx = R.filter(p => !p.deleted && p.loai === 'SX' && p.kho === TB.kho && p.mauDN == null && p.mauDH == null && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)).slice(0, 15);
    const ton = E.tonKho(R, S.tieuHao, TB.kho, todayISO());
    return `<div class="tb">
    <div class="tabs">${khos.map(k => `<a href="#tablet" data-k="${esc(k)}" class="${TB.kho === k ? 'on' : ''}">Kho ${esc(k)}</a>`).join('')}</div>
    <div class="tbgrid">
      <section class="panel"><header><h2>1. Xác nhận nhận hàng trung chuyển</h2><span class="hint">${cho.length} phiếu chờ độ khô thực tế</span></header>
        ${cho.map(p => `<div class="tbrow" data-id="${p.id}"><div><b>${dVN(p.ngay)}</b> · ${esc(p.hinhThuc)} · lô ${esc(p.dot)}<br><span class="muted">${f2(p.mt)} MT${p.nguon === 'CAN' ? ` · ${(p.canIds || []).length} xe` : ''}</span></div><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Độ khô 0,xxxx" class="tbdk"><button class="btn pri tbok">Xác nhận</button></div>`).join('') || '<div class="empty">Không có phiếu nào chờ độ khô.</div>'}
      </section>
      <section class="panel"><header><h2>2. Ghi mẫu độ khô sản xuất (NTP)</h2><span class="hint">${sx.length} phiếu chưa có mẫu</span></header>
        ${sx.map(p => `<div class="tbrow" data-id="${p.id}"><div><b>${dVN(p.ngay)}</b> · lô ${esc(p.dot)}<br><span class="muted">${f2(p.klGo)} tấn gỗ</span></div><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Mẫu ĐN" class="tbdn"><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" placeholder="Mẫu ĐH" class="tbdh"><button class="btn pri tbmau">Lưu</button></div>`).join('') || '<div class="empty">Các phiếu sản xuất đã có mẫu.</div>'}
      </section>
      <section class="panel"><header><h2>3. Kiểm kê nhanh kho ${esc(TB.kho)}</h2><span class="hint">Tồn sổ hiện tại ${f2(ton.bd)} BDMT · ${f2(ton.mt)} MT</span></header><div class="pad">
        <div class="form"><label for="tb_bd">Tồn thực tế BDMT</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="tb_bd">
        <label for="tb_dk">Độ khô thực tế</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="tb_dk">
        <label for="tb_gc">Ghi chú / số đống</label><input id="tb_gc"></div>
        <p><button class="btn pri" id="tb_kk" style="width:100%">Lưu biên bản kiểm kê</button></p><p class="muted" style="font-size:12.5px">Biên bản dùng để đối chiếu; đóng lô làm ở mục Kiểm kê & đóng lô.</p></div>
      </section>
    </div></div>`;
  },
  bind() {
    document.querySelectorAll('.tabs a[data-k]').forEach(a => a.onclick = e => { e.preventDefault(); TB.kho = a.dataset.k; render(); });
    document.querySelectorAll('.tbok').forEach(b => b.onclick = () => {
      const row = b.closest('.tbrow'), p = S.phieu.find(x => x.id === row.dataset.id), v = E.toNum(row.querySelector('.tbdk').value);
      if (p && chanKhoa(p.ngay, 'sửa')) return;
      if (!p || v == null || v <= 0 || v >= 1) return toast('Nhập độ khô trong khoảng 0–1.');
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p)); p.doKho = v; p.doKhoTheo = 'TAY'; p.bdmtTay = false; p.bdmt = p.mt != null ? p.mt * v : null; p.nhanBoi = curUser(); bump(p);
      log('XAC_NHAN_NHAN_HANG', p.id, `Độ khô thực tế ${v} tại kho ${p.kho}`, { before }); save(); render(); toast('Đã xác nhận nhận hàng.');
    });
    document.querySelectorAll('.tbmau').forEach(b => b.onclick = () => {
      const row = b.closest('.tbrow'), p = S.phieu.find(x => x.id === row.dataset.id), dn = E.toNum(row.querySelector('.tbdn').value), dh = E.toNum(row.querySelector('.tbdh').value);
      if (p && chanKhoa(p.ngay, 'sửa')) return;
      if (!p || (dn == null && dh == null) || [dn, dh].some(v => v != null && (v <= 0 || v >= 1))) return toast('Nhập mẫu ĐN hoặc ĐH trong khoảng 0–1.');
      snapshotUndo(); const before = JSON.parse(JSON.stringify(p)); p.mauDN = dn; p.mauDH = dh; p.doKho = null; bump(p);
      log('GHI_MAU', p.id, `Mẫu ĐN ${dn ?? '—'}, ĐH ${dh ?? '—'}`, { before }); save(); render(); toast('Đã lưu mẫu độ khô.');
    });
    $('#tb_kk').onclick = () => {
      const bd = E.toNum($('#tb_bd').value); if (bd == null) return toast('Nhập tồn thực tế BDMT.');
      snapshotUndo(); const k = { id: uid('KK'), ngay: todayISO(), kho: TB.kho, bdmt: bd, mt: (() => { const d = E.toNum($('#tb_dk').value); return d ? bd / d : null; })(), nguoi: curUser(), ghiChu: $('#tb_gc').value.trim() };
      S.kiemKe.push(k); log('KIEM_KE', k.id, `${k.ngay} ${k.kho} ${f2(bd)} BDMT (tại bãi)`); save(); render(); toast('Đã lưu biên bản kiểm kê.');
    };
  },
};


// ---------- Hướng dẫn & quy trình ----------
const HD = { tab: 'qt', q: '' };
const QUY_TRINH = [
  ['Hằng ngày', 'Ghi nhận khối lượng và độ khô trong ngày', [
    ['Nhập phiếu cân', 'Xuất file báo cáo xe đã cân của từng trạm, bấm Nhập phiếu cân, gán kiểu cân vào kho, hình thức, lô. Phiếu trùng được hỏi; nhập sai thì xóa theo lần nhập.', 'phieu-can'],
    ['Bổ sung độ khô', 'Nhập sản xuất: mẫu ĐN / ĐH. Phiếu nhập trung chuyển / trao đổi: độ khô thực tế tại kho nhận (Tại bãi hoặc trên phiếu). Trả mượn: độ khô giao dịch đối tác xác nhận.', 'khoi'],
    ['Đối chiếu liên kho & đối tác', 'Kiểm soát → Đối chiếu liên kho & đối tác: bảng từng cặp xuất kho đi ↔ nhập kho đến với phiếu chênh lệch (CL) thiếu / sai / thừa; tab “So với dữ liệu đối tác” chọn file Phiếu mượn đối tác gửi để so từng phiếu (chỉ đọc); nút “Chạy thử xuất – nhập” xem trước CL khi chưa ghi sổ.', 'doi-chieu-lk'],
    ['Xử lý nghi vấn', 'Dòng nghi vấn mức Cao: độ khô bất thường, thiếu đối ứng, phiếu chênh lệch thừa / trùng, lệch bảo toàn… sửa phiếu hoặc đánh dấu đã xem.', 'nghi-van'],
    ['Xem tồn', 'Nhập – xuất theo kho: tồn đầu, nhập, xuất, tồn cuối từng kho; bấm tháng xem từng ngày.', 'nxt-kho'],
    ['Gửi báo cáo tồn ngày', 'Báo cáo → Gửi báo cáo tồn ngày: chọn ngày hôm trước → Mở Web App để gửi → kiểm tra số điền sẵn trên trình duyệt → Lưu.', 'gui-bao-cao']]],
  ['Trung chuyển, trao đổi, trả mượn', 'Một lần lập phiếu – phần mềm tự tính độ khô xuất và phiếu chênh lệch', [
    ['Lập phiếu xuất', 'Phiếu theo nghiệp vụ → Xuất trung chuyển / trao đổi hoặc Xuất mượn. Độ khô xuất ghi sổ tự tính bình quân thời điểm của kho xuất.', 'khoi'],
    ['Ghi độ khô thực tế', 'Trung chuyển / trao đổi: độ khô nhập thực tế ở phiếu nhập đi cặp. Trả mượn: độ khô giao dịch. Tích "Lấy theo độ khô xuất" nếu không có số thực tế.', 'tablet'],
    ['Phiếu chênh lệch tự sinh', 'Chênh BDMT xuất ghi sổ − BDMT thực tế ghi ngay tại kho xuất (phiếu CL). Sửa phiếu gốc thì phiếu CL tự cập nhật; xem ở khối xuất hoặc Nhật ký (TU_DONG).', 'khoi']]],
  ['Khi có tàu xuất bán', 'Xuất bán theo chứng thư, chốt kho TS sau tàu', [
    ['Tạo phiếu từ chứng thư', 'Tất cả phiếu → nút Thêm phiếu ▾ (góc phải, phía trên bảng) → 📎 Phiếu xuất bán từ chứng thư (PDF)… → chọn file PDF → tích nội dung cần điền → Tạo phiếu → chọn kho xuất, lô → Thêm phiếu. Ngày chứng thư thành ngày xuất; người mua chưa có trong danh mục thì bấm ➕ Thêm đối tác.', 'phieu'],
    ['Ghi phiếu xuất bán', 'Khối Xuất bán: kho TS, MT theo cân / mớn nước, độ khô chứng thư giám định. Ghi sổ đúng theo chứng thư, không có phiếu chênh lệch.', 'khoi'],
    ['Đính kèm chứng thư PDF', 'Phiếu xuất đã lưu → mục File chứng thư (PDF) → Đính kèm PDF… để lưu bản sao file chứng thư vào thư mục dữ liệu; Mở để xem lại, Gỡ nếu đính sai.', 'khoi'],
    ['Kiểm tra kho TS', 'Nhập – xuất theo kho TS: hàng đưa ra cảng và hàng đã xuất tàu; phần còn lại là chênh giữa độ khô nhập và chứng thư.', 'nxt-kho'],
    ['Chốt kho TS → HAKDN', 'Kiểm kê & đóng lô → + Chốt kho: kho TS, ngày sau tàu, đúng lô, thực tế (thường 0 / 0), ghi kết quả vào HAKDN. Chênh BDMT chuyển về HAKDN một lần duy nhất.', 'dong-lo'],
    ['Gửi báo cáo ngày xuất tàu', 'Gửi báo cáo tồn ngày có xuất bán: phần mềm tự tick Cân đối BDMT xuất hàng (KL thực tế, độ ẩm theo chứng thư, điều chỉnh = 0 vì đã tất toán trong phần mềm).', 'gui-bao-cao']]],
  ['Cuối tháng', 'Khóa số liệu tháng', [
    ['Tỷ lệ tiêu hao tháng sau', 'Thêm tỷ lệ cho tháng – lô kế tiếp; thiếu thì phiếu sản xuất không được tính.', 'tieu-hao'],
    ['Kiểm tra tồn kho', 'Đối soát nhanh, bảo toàn tồn kho, phiếu gây lệch – xử lý hết lỗi trước khi khóa.', 'kiem-tra'],
    ['Đối chiếu số dư mượn', 'Sổ mượn / trả / trao đổi: đối chiếu với từng đối tác, lập phiếu bù trừ, in biên bản.', 'so-muon'],
    ['Cân đối định kỳ (nếu có giám định)', 'Nhập độ khô giám định của kho: giữ BDMT, điều chỉnh MT.', 'danh-gia'],
    ['Khóa sổ, sao lưu', 'Cân đối kho định kỳ → Khóa sổ đến hết tháng; Đối chiếu phiên bản → Chốt dữ liệu; sao lưu ra file.', 'cai-dat'],
    ['Đổi thư mục lưu dữ liệu', 'Cài đặt & sao lưu → Thư mục lưu dữ liệu → Đổi thư mục: nếu thư mục mới trống, dữ liệu và chứng thư được chép sang; nếu đã có dữ liệu thì chỉ chuyển sang dùng. App khởi động lại sau khi đổi.', 'cai-dat']]],
  ['Cuối lô (vét bãi xong)', 'Kiểm kê và đóng lô', [
    ['Xử lý hết nghi vấn', 'Dòng nghi vấn mức Cao của lô phải được sửa hoặc giải trình; Kiểm tra tồn kho phải khớp.', 'kiem-tra'],
    ['Kiểm kê & đóng lô', 'Nhập tồn thực tế BDMT, độ khô, giải trình từng kho; Đóng lô: kết quả lô = thực tế − sổ, MT và BDMT của lô về 0, tồn thực tế thành tồn đầu lô sau.', 'dong-lo'],
    ['Cần sửa sau khi đóng', 'Mở lại lô (ghi lý do) → sửa phiếu → đóng lại (số kiểm kê cũ điền sẵn). Hoặc Tính lại kết quả lô giữ nguyên số thực tế.', 'dong-lo'],
    ['Báo cáo kết quả lô', 'Báo cáo in ấn → Báo cáo kết quả lô.', 'bao-cao'],
    ['Gửi báo cáo ngày kiểm kê', 'Gửi báo cáo tồn ngày kiểm kê: phần mềm tự tick Kiểm kê vét bãi (KL còn lại, chênh lệch) và điền Điều chỉnh KL để định mức trên Web App không bị lệch.', 'gui-bao-cao']]],
];
VIEWS['huong-dan'] = {
  html() {
    const tabs = `<div class="tabs"><a href="#huong-dan" data-hd="qt" class="${HD.tab === 'qt' ? 'on' : ''}">Quy trình làm việc</a><a href="#huong-dan" data-hd="hd" class="${HD.tab === 'hd' ? 'on' : ''}">Hướng dẫn sử dụng</a></div>`;
    if (HD.tab === 'qt') return tabs + QUY_TRINH.map(([t, sub, steps]) => `<div class="panel"><header><h2>${esc(t)}</h2><span class="hint">${esc(sub)}</span></header>
      <div class="qt">${steps.map(([n, d, go], i) => `${i ? '<div class="qt-ar">→</div>' : ''}<div class="qt-st"><div class="qt-n">${i + 1}</div><b>${esc(n)}</b><p>${esc(d)}</p><a href="#${go}" class="btn sm">Mở màn hình</a></div>`).join('')}</div></div>`).join('');
    const html = window.HUONG_DAN_HTML || '<p>Chưa có nội dung hướng dẫn.</p>';
    return tabs + `<div class="hd-wrap"><aside class="panel hd-toc"><div class="pad"><input type="search" id="hd_q" placeholder="Tìm trong hướng dẫn…" value="${esc(HD.q)}" style="width:100%"></div><nav id="hd_nav"></nav></aside><article class="panel hd-body" id="hd_body">${html}</article></div>`;
  },
  bind() {
    document.querySelectorAll('[data-hd]').forEach(a => a.onclick = e => { e.preventDefault(); HD.tab = a.dataset.hd; render(); });
    const body = $('#hd_body'); if (!body) return;
    const hs = [...body.querySelectorAll('h2, h3')];
    hs.forEach((h, i) => (h.id = 'hd' + i));
    $('#hd_nav').innerHTML = hs.map((h, i) => `<a href="#huong-dan" data-to="hd${i}" class="${h.tagName === 'H3' ? 'l3' : ''}">${esc(h.textContent)}</a>`).join('');
    document.querySelectorAll('#hd_nav a').forEach(a => a.onclick = e => { e.preventDefault(); const t = document.getElementById(a.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const hl = q => {
      body.querySelectorAll('mark').forEach(m => m.replaceWith(m.textContent)); body.normalize();
      if (!q) return;
      const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = []; let n; const ql = q.toLowerCase();
      while ((n = w.nextNode())) if (n.nodeValue.toLowerCase().includes(ql)) nodes.push(n);
      nodes.forEach(nd => { const i = nd.nodeValue.toLowerCase().indexOf(ql), r = document.createRange(); r.setStart(nd, i); r.setEnd(nd, i + q.length); const m = document.createElement('mark'); r.surroundContents(m); });
      const f = body.querySelector('mark'); if (f) f.scrollIntoView({ block: 'center' });
    };
    $('#hd_q').oninput = e => { HD.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => hl(HD.q.trim()), 250); };
    if (HD.q) hl(HD.q);
  },
};

// ---------- Phiếu cân ----------
const CF = { q: '', tram: '', nhom: '', lan: '', from: '', to: '', only: '', sel: new Set() };
// Thời điểm nhập file ("14:05:33 16/11/2026" – giờ phút giây ngày/tháng/năm theo vi-VN) → mili giây, để xếp lần nhập mới nhất lên đầu; không đọc được thì 0
const tsNhap = str => { const x = String(str || ''), m = /(\d{1,2}):(\d{2}):(\d{2})\D+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(x), n = m ? null : /(\d{1,2})\/(\d{1,2})\/(\d{4})\D+(\d{1,2}):(\d{2}):(\d{2})/.exec(x); // giờ trước ngày (vi-VN) hoặc ngày trước giờ
  return m ? Date.UTC(+m[6], +m[5] - 1, +m[4], +m[1], +m[2], +m[3]) : n ? Date.UTC(+n[3], +n[2] - 1, +n[1], +n[4], +n[5], +n[6]) : 0; };
const lanNhapKey = t => t.importId || t.importedAt || '(không rõ)'; // importId duy nhất mỗi lần nhập: hai lần nhập trong cùng một giây vẫn tách riêng
// Các lần nhập (mỗi lần bấm "Nhập phiếu cân" = một nhóm importedAt): mới nhất trước
function lanNhapDs() {
  const g = new Map(); S.canXe.forEach(t => { const k = lanNhapKey(t), r = g.get(k) || { k, at: t.importedAt || '(không rõ)', trams: new Set(), n: 0, kg: 0, ts: tsNhap(t.importedAt) }; r.trams.add(t.tram); r.n++; r.kg += t.kl || 0; g.set(k, r); });
  return [...g.values()].sort((a, b) => b.ts - a.ts || String(b.k).localeCompare(String(a.k)));
}
function xoaPhieuCan(ids, nhan) {
  const set = new Set(ids), ts = S.canXe.filter(t => set.has(t.id)); if (!ts.length) return toast('Chưa chọn phiếu cân nào.');
  const pids = new Set(); ts.forEach(t => (t.phieuIds || []).forEach(id => pids.add(id)));
  const ps = S.phieu.filter(p => pids.has(p.id) && !p.deleted);
  const khoa = ps.filter(p => loDong(p.dot) || daKhoa(p.ngay));
  if (khoa.length) return modal('Không xóa được', `<div class="msg err">${khoa.length} phiếu kho tạo từ các phiếu cân này thuộc lô đã đóng hoặc kỳ đã khóa sổ (${[...new Set(khoa.map(p => p.dot + ' ' + dVN(p.ngay)))].slice(0, 5).join(', ')}). Phiếu cân của kỳ / lô đã khóa không xóa được.</div>`);
  { const tk = ts.filter(t => daKhoa(t.ngay)); if (tk.length) return modal('Không xóa được', `<div class="msg err">${tk.length} phiếu cân có ngày thuộc kỳ đã khóa sổ (đến ${dVN(khoaDen())}): ${[...new Set(tk.map(t => t.tram + '/' + t.soPhieu + ' ' + dVN(t.ngay)))].slice(0, 5).join(', ')}. Phiếu cân của kỳ đã khóa (kể cả phiếu chưa ghi sang kho hoặc bị bỏ qua) không xóa được – mở khóa sổ nếu cần sửa.</div>`); }
  const remain = new Map(S.canXe.filter(t => !set.has(t.id)).map(t => [t.id, t]));
  const plan = ps.map(p => { const left = (p.canIds || []).filter(id => !set.has(id)); const kg = left.reduce((a, id) => a + ((remain.get(id) || {}).kl || 0), 0); return { p, left, sau: kg / 1000, truoc: p.loai === 'SX' ? p.klGo : p.mt }; });
  const kg = ts.reduce((a, t) => a + (t.kl || 0), 0), cd = ps.filter(p => p.canDoiId || p.canDoiTcId);
  modal('Xóa phiếu cân', `<p>Xóa <b>${ts.length} phiếu cân</b> (${E.fmt(kg / 1000, 2)} tấn)${nhan ? ' – ' + esc(nhan) : ''}. Các phiếu kho tạo từ những phiếu cân này được tính lại; phiếu kho không còn xe nào thì bị hủy.</p>
    ${plan.length ? `<table class="g compact"><thead><tr><th>Phiếu kho</th><th class="num">Trước</th><th class="num">Sau</th><th>Kết quả</th></tr></thead><tbody>${plan.map(x => `<tr><td>${x.p.loai === 'XK' ? 'Xuất' : x.p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} ${esc(x.p.kho)} · ${dVN(x.p.ngay)} · ${esc(x.p.hinhThuc)} · lô ${esc(x.p.dot)}</td><td class="num">${f2(x.truoc)}</td><td class="num">${x.left.length ? f2(x.sau) : '—'}</td><td>${x.left.length ? 'Tính lại' : '<span class="neg">Hủy phiếu</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Các phiếu cân này chưa ghi vào phiếu kho nào.</p>'}
    ${cd.length ? `<div class="msg warn">${cd.length} phiếu kho đã nằm trong phiếu cân đối – sau khi xóa nên vào Cân đối kho và trung chuyển để sửa hoặc xóa cân đối đó.</div>` : ''}
    <p class="muted">Có thể hoàn tác bằng Ctrl+Z ngay sau khi xóa.</p>`,
    [{ label: 'Huỷ' }, { label: `Xóa ${ts.length} phiếu cân`, cls: 'danger', fn: () => {
      snapshotUndo();
      boPhieuCan(set, plan, remain);
      CF.sel.clear();
      log('XOA_PHIEU_CAN', null, `${ts.length} phiếu cân, ${E.fmt(kg / 1000, 2)} tấn${nhan ? ' – ' + nhan : ''}: ${ts.slice(0, 20).map(t => t.tram + '/' + t.soPhieu).join(', ')}${ts.length > 20 ? '…' : ''}`, { before: { canXe: ts } });
      save(); render(); toast(`Đã xóa ${ts.length} phiếu cân.`);
    } }]);
}
function canPlan(set) {
  const ts = S.canXe.filter(t => set.has(t.id)), pids = new Set(); ts.forEach(t => (t.phieuIds || []).forEach(id => pids.add(id)));
  const remain = new Map(S.canXe.filter(t => !set.has(t.id)).map(t => [t.id, t]));
  const plan = S.phieu.filter(p => pids.has(p.id) && !p.deleted).map(p => { const left = (p.canIds || []).filter(id => !set.has(id)); return { p, left }; });
  return { ts, plan, remain };
}
function boPhieuCan(set, plan, remain) {
      for (const x of plan) {
        const before = JSON.parse(JSON.stringify(x.p));
        x.p.canIds = x.left;
        if (!x.left.length) { x.p.deleted = true; x.p.deletedReason = 'Xóa phiếu cân đã nhập sai'; }
        else E.recalcFromCan(x.p, remain);
        bump(x.p); log(x.left.length ? 'SUA' : 'HUY', x.p.id, x.left.length ? 'Tính lại sau khi xóa phiếu cân' : 'Hủy do xóa hết phiếu cân', { before });
      }
      S.canXe = S.canXe.filter(t => !set.has(t.id));
}
function xoaTheoLanNhap() {
  const g = new Map(); S.canXe.forEach(t => { const k = lanNhapKey(t) + '|' + t.tram; const r = g.get(k) || { k, at: t.importedAt || '(không rõ)', tram: t.tram, ids: [], kg: 0, d1: t.ngay, d2: t.ngay, file: t.file || '' }; r.ids.push(t.id); r.kg += t.kl || 0; if (t.ngay < r.d1) r.d1 = t.ngay; if (t.ngay > r.d2) r.d2 = t.ngay; g.set(k, r); });
  const rs = [...g.values()].sort((a, b) => tsNhap(b.at) - tsNhap(a.at) || String(b.at).localeCompare(String(a.at)));
  const d = modal('Xóa phiếu cân theo lần nhập', `<p>Mỗi dòng là một lần bấm "Nhập phiếu cân". Chọn lần nhập sai để xóa toàn bộ phiếu cân của lần đó.</p>
    <table class="g compact"><thead><tr><th>Thời điểm nhập</th><th>Trạm</th><th>Ngày cân</th><th class="num">Số phiếu</th><th class="num">Tấn</th><th></th></tr></thead><tbody>
    ${rs.map((r, i) => `<tr><td>${esc(r.at)}</td><td>${esc(r.tram)}</td><td>${dVN(r.d1)}${r.d2 !== r.d1 ? ' – ' + dVN(r.d2) : ''}</td><td class="num">${r.ids.length}</td><td class="num">${E.fmt(r.kg / 1000, 2)}</td><td><button class="btn sm danger" data-lan="${i}">Xóa lần nhập này</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Chưa có phiếu cân.</td></tr>'}</tbody></table>`, [{ label: 'Đóng' }]);
  d.style.width = 'min(820px,96vw)';
  d.querySelectorAll('[data-lan]').forEach(b => b.onclick = () => { const r = rs[+b.dataset.lan]; d.close(); xoaPhieuCan(r.ids, `lần nhập ${r.at} trạm ${r.tram}`); });
}
let _pmKey = null, _pm = null;
function phieuMap() { if (_pmKey !== S.phieu || _pm._v !== dataVer) { _pm = new Map(S.phieu.map(p => [p.id, p])); _pm._v = dataVer; _pmKey = S.phieu; } return _pm; }
function canDest(t) {
  const m = phieuMap();
  return (t.phieuIds || []).map(id => m.get(id)).filter(Boolean).map(p => `${LOAI[p.loai]} ${p.kho} ${p.hinhThuc}`).join(' + ');
}
// Đổi số phiếu của một phiếu cân đã nhập (VD thêm hậu tố khi trùng số). Kỳ khóa sổ / lô đã đóng: phải ghi lý do. Không đổi MT / BDMT.
async function doiSoPhieuCanUI(id) {
  const t = S.canXe.find(x => x.id === id); if (!t) return;
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – không sửa được.');
  const khoa = daKhoa(t.ngay) || (t.phieuIds || []).some(pid => { const p = S.phieu.find(q => q.id === pid); return p && !p.deleted && loDong(p.dot); });
  let lyDo = '';
  if (khoa) { lyDo = await confirmReason('Đổi số phiếu cân trong kỳ đã khóa', `Phiếu cân ${esc(t.tram)} / ${esc(t.soPhieu)} thuộc kỳ đã khóa sổ hoặc lô đã đóng. Đổi số phiếu chỉ đổi mã tra cứu, không đổi MT / BDMT. Lý do:`); if (!lyDo) return; }
  modal('Đổi số phiếu cân', `<div class="kv"><span>Trạm cân</span><b>${esc(t.tram)}</b><span>Số phiếu hiện tại</span><b>${esc(t.soPhieu)}</b><span>Ngày · biển số · KL</span><b>${dVN(t.ngay)} · ${esc(t.bienSo || '—')} · ${E.fmt(t.kl, 0)} kg</b></div>
    <div class="form"><label for="dsp_moi">Số phiếu mới</label><input id="dsp_moi" value="${esc(E.goiYSoPhieuCan(S.canXe, id, '-B'))}" maxlength="40"></div><div id="dsp_err"></div>
    <p class="muted">Gợi ý đã thêm hậu tố <b>-B</b>; sửa tùy ý. Số phiếu mới không được trùng phiếu khác của cùng trạm. Số gốc được giữ lại và ghi trong Nhật ký.</p>`,
    [{ label: 'Huỷ' }, { label: 'Đổi số phiếu', cls: 'pri', fn: d => {
      const moi = d.querySelector('#dsp_moi').value, kq = E.doiSoPhieuCan(S.canXe.map(x => (x.id === id ? Object.assign({}, x) : x)), id, moi);
      if (!kq.ok) { d.querySelector('#dsp_err').innerHTML = `<div class="msg err">${esc(kq.loi)}</div>`; return false; }
      snapshotUndo(); E.doiSoPhieuCan(S.canXe, id, moi);
      log('DOI_SO_PHIEU_CAN', id, `Phiếu cân ${t.tram}: số ${kq.cu} → ${kq.moi}${lyDo ? ' – ' + lyDo : ''}`); save(); render(); toast(`Đã đổi số phiếu ${kq.cu} → ${kq.moi}.`); } }]);
}
const capNhatNutChon = () => { const b = $('#cSuf'); if (b) { b.disabled = !CF.sel.size; b.textContent = `Thêm hậu tố cho ${CF.sel.size || ''} phiếu đã chọn`; } };
// Thêm hậu tố cho nhiều phiếu cân đã chọn trong danh sách. Kỳ khóa sổ / lô đã đóng: phải ghi lý do. Không đổi MT / BDMT.
async function doiSoHangLoatUI(ids) {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – không sửa được.');
  const ds = S.canXe.filter(t => ids.includes(t.id)); if (!ds.length) return toast('Chưa chọn phiếu cân nào.');
  const khoa = ds.filter(t => daKhoa(t.ngay) || (t.phieuIds || []).some(pid => { const p = S.phieu.find(q => q.id === pid); return p && !p.deleted && loDong(p.dot); }));
  let lyDo = '';
  if (khoa.length) { lyDo = await confirmReason('Đổi số phiếu cân trong kỳ đã khóa', `${khoa.length} / ${ds.length} phiếu cân đã chọn thuộc kỳ đã khóa sổ hoặc lô đã đóng. Đổi số phiếu chỉ đổi mã tra cứu, không đổi MT / BDMT. Lý do:`); if (!lyDo) return; }
  const xem = ht => { const kh = E.keHoachDoiSoHauTo(S.canXe, ids, ht); return kh.loi ? `<div class="msg err">${esc(kh.loi)}</div>` : `<table class="g compact nostick"><thead><tr><th>Trạm</th><th>Số phiếu cũ</th><th>Số phiếu mới</th></tr></thead><tbody>${kh.plan.slice(0, 8).map(x => `<tr><td>${esc(x.tram)}</td><td>${esc(x.cu)}</td><td><b>${esc(x.moi)}</b></td></tr>`).join('')}${kh.plan.length > 8 ? `<tr><td colspan="3" class="muted">… và ${kh.plan.length - 8} phiếu nữa</td></tr>` : ''}</tbody></table>`; };
  const d = modal('Thêm hậu tố cho ' + ds.length + ' phiếu cân', `<div class="form"><label for="hl_ht">Hậu tố</label><input id="hl_ht" value="-B" maxlength="12" style="width:120px"></div>
    <div id="hl_xem" style="margin:8px 0">${xem('-B')}</div><div id="hl_err"></div>
    <p class="muted">Số mới = số hiện tại + hậu tố (VD 12345 → 12345-B). Nếu trùng phiếu khác của cùng trạm thì thêm 2, 3… (12345-B2). Số gốc được giữ lại và ghi trong Nhật ký; MT / BDMT không đổi.</p>`,
    [{ label: 'Huỷ' }, { label: 'Đổi số', cls: 'pri', fn: dd => {
      const ht = dd.querySelector('#hl_ht').value, kh = E.keHoachDoiSoHauTo(S.canXe, ids, ht);
      if (kh.loi) { dd.querySelector('#hl_err').innerHTML = `<div class="msg err">${esc(kh.loi)}</div>`; return false; }
      snapshotUndo(); let loi = 0; kh.plan.forEach(x => { const r = E.doiSoPhieuCan(S.canXe, x.id, x.moi); if (!r.ok) loi++; });
      log('DOI_SO_PHIEU_CAN', null, `Thêm hậu tố "${ht.trim()}" cho ${kh.plan.length - loi} phiếu cân: ${kh.plan.slice(0, 20).map(x => x.tram + '/' + x.cu + ' → ' + x.moi).join(', ')}${kh.plan.length > 20 ? ', …' : ''}${lyDo ? ' – ' + lyDo : ''}`);
      CF.sel.clear(); save(); render(); toast(`Đã đổi số ${kh.plan.length - loi} phiếu cân${loi ? `, ${loi} phiếu không đổi được` : ''}.`); } }]);
  const inp = d.querySelector('#hl_ht'); inp.oninput = () => { d.querySelector('#hl_xem').innerHTML = xem(inp.value); }; inp.focus(); inp.select();
}
VIEWS['phieu-can'] = {
  html() {
    const pm = new Map(S.phieu.map(p => [p.id, p]));
    if (!window._ciCache || window._ciCache.k !== S.canXe || window._ciCache.v !== dataVer || window._ciCache.n !== S.canXe.length) window._ciCache = { k: S.canXe, v: dataVer, n: S.canXe.length, ci: E.canIssues(S.canXe) };
    const ci = window._ciCache.ci, cim = new Map(); ci.forEach(i => { if (!cim.has(i.id)) cim.set(i.id, []); cim.get(i.id).push(i); });
    const trams = [...new Set(S.canXe.map(t => t.tram))].sort(), nhoms = [...new Set(S.canXe.map(t => t.nhom))].sort();
    const lanDs = lanNhapDs(); if (CF.lan && !lanDs.some(r => r.k === CF.lan)) CF.lan = ''; // lần nhập đã xóa hết phiếu thì bỏ lọc
    let rows = S.canXe.slice();
    if (CF.tram) rows = rows.filter(t => t.tram === CF.tram);
    if (CF.nhom) rows = rows.filter(t => t.nhom === CF.nhom);
    if (CF.lan) rows = rows.filter(t => lanNhapKey(t) === CF.lan);
    if (CF.from) rows = rows.filter(t => t.ngay >= CF.from);
    if (CF.to) rows = rows.filter(t => t.ngay <= CF.to);
    if (CF.only === 'loi') rows = rows.filter(t => cim.has(t.id));
    if (CF.only === 'boqua') rows = rows.filter(t => t.boQua);
    if (CF.q) { const q = CF.q.toLowerCase(); rows = rows.filter(t => [t.soPhieu, t.soPhieuGoc, t.bienSo, t.khachHang, t.loaiHang, t.kl].join(' ').toLowerCase().includes(q)); }
    rows.sort((a, b) => (b.ngay + (b.gio1 || '')).localeCompare(a.ngay + (a.gio1 || '')));
    const tong = rows.reduce((s, t) => s + (t.kl || 0), 0);
    CF.lim = CF.lim || 500; const shown = rows.slice(0, CF.lim);
    // chỉ giữ trong phần chọn những phiếu đang nằm trong bộ lọc hiện tại: đổi bộ lọc không để lại phiếu đã chọn mà không nhìn thấy (xóa / đổi số nhầm)
    CF.ids = rows.map(t => t.id); { const ok = new Set(CF.ids); CF.sel = new Set([...CF.sel].filter(id => ok.has(id))); }
    return `${sfTopBar('phieu-can')}<div class="panel"><header><h2>Phiếu cân đã nhập</h2><span class="hint">Mỗi phiếu cân chỉ nhập một lần (theo trạm cân + số phiếu). Phiếu kho được gom theo ngày.</span><button class="btn pri" id="cImp">Nhập phiếu cân</button></header>
    <div class="bar-f"><input type="search" id="cq" placeholder="Số phiếu, biển số, khách hàng…" value="${esc(CF.q)}">
      ${sel('ctram', trams, CF.tram, 'Mọi trạm cân')}${sel('cnhom', nhoms, CF.nhom, 'Mọi kiểu cân')}
      <select id="clan" title="Lọc theo thời điểm nhập file" style="max-width:290px"><option value="">Mọi lần nhập</option>${lanDs.slice(0, 300).map(r => `<option value="${esc(r.k)}" ${r.k === CF.lan ? 'selected' : ''}>${esc(r.at)} · ${esc([...r.trams].join(', '))} · ${r.n} phiếu · ${E.fmt(r.kg / 1000, 1)} tấn</option>`).join('')}</select>
      <label>Từ <input type="date" id="cfrom" value="${CF.from}"></label><label>đến <input type="date" id="cto" value="${CF.to}"></label>
      <select id="conly"><option value="">Tất cả</option><option value="loi" ${CF.only === 'loi' ? 'selected' : ''}>Có cảnh báo (${ci.length})</option><option value="boqua" ${CF.only === 'boqua' ? 'selected' : ''}>Không ghi vào kho</option></select>
      <span style="flex:1"></span><span class="muted">${rows.length} phiếu · ${E.fmt(tong / 1000, 2)} tấn</span>
      <button class="btn sm" id="cSuf" ${CF.sel.size ? '' : 'disabled'} title="Thêm hậu tố phía sau số phiếu của các phiếu cân đã tích chọn">Thêm hậu tố cho ${CF.sel.size || ''} phiếu đã chọn</button><button class="btn sm danger" id="cDel" ${CF.sel.size ? '' : 'disabled'}>Xóa ${CF.sel.size || ''} phiếu cân đã chọn</button><button class="btn sm" id="cDelLan">Xóa theo lần nhập…</button></div>
    <div class="tw"><table class="g"><thead><tr><th><input type="checkbox" id="cAll" title="Chọn tất cả ${rows.length.toLocaleString('vi-VN')} phiếu đang lọc (kể cả phiếu chưa hiện)" ${rows.length && CF.sel.size === rows.length ? 'checked' : ''}></th><th></th><th>Trạm</th><th>Số phiếu</th><th>Ngày ghi sổ</th><th>Ngày cân 1</th><th>Ngày cân 2</th><th>Giờ cân</th><th>Biển số</th><th class="num">Cân lần 1</th><th class="num">Cân lần 2</th><th class="num">KL hàng (kg)</th><th>Kiểu cân</th><th>Loại hàng</th><th>Ghi vào kho</th></tr></thead><tbody>
    ${shown.map(t => { const is = cim.get(t.id); const ps = (t.phieuIds || []).map(id => pm.get(id)).filter(Boolean);
      return `<tr class="${CF.sel.has(t.id) ? 'sel' : ''}"><td><input type="checkbox" class="cchk" data-cid="${t.id}" ${CF.sel.has(t.id) ? 'checked' : ''}></td><td>${is ? `<span class="dot ${is[0].level}" title="${esc(is.map(i => i.msg).join('\n'))}"></span>` : ''}</td><td>${esc(t.tram)}</td><td>${esc(t.soPhieu)}${t.soPhieuGoc ? ` <span class="muted" title="Số phiếu gốc">(gốc ${esc(t.soPhieuGoc)})</span>` : ''} <a href="#" class="muted" data-dsp="${t.id}" title="Đổi số phiếu cân (VD thêm hậu tố khi trùng số)">Đổi số</a></td><td>${t.ngay}</td><td>${t.ngay1 || ''}</td><td>${t.ngay2 || ''}</td><td>${esc(t.gio1)}${t.gio2 ? '–' + esc(t.gio2) : ''}</td><td title="${esc(t.khachHang)}">${esc(t.bienSo)}</td>
      <td class="num">${E.fmt(t.can1, 0)}</td><td class="num">${E.fmt(t.can2, 0)}</td><td class="num">${E.fmt(t.kl, 0)}</td><td>${esc(t.kieuCan)}</td><td>${esc(t.loaiHang)}</td>
      <td>${t.boQua ? '<span class="muted">Không ghi</span>' : ps.map(p => `<a href="#phieu" data-open="${p.id}" class="${p.deleted ? 'muted' : ''}">${p.loai === 'XK' ? 'Xuất' : 'Nhập'} ${esc(p.kho)}${p.deleted ? ' (đã huỷ)' : ''}</a>`).join(' → ')}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">Chưa có phiếu cân nào. Bấm "Nhập phiếu cân" và chọn file báo cáo xe đã cân.</td></tr>'}
    </tbody></table>${rows.length > shown.length ? `<div class="pad muted">Đang hiện ${shown.length.toLocaleString('vi-VN')} / ${rows.length.toLocaleString('vi-VN')} phiếu mới nhất. <button class="btn sm" id="cmore">Hiện thêm 500</button> hoặc dùng bộ lọc để thu hẹp.</div>` : ''}</div></div>`;
  },
  bind() {
    sfBind('phieu-can');
    $('#cImp').onclick = () => $('#fImport').click();
    const re = () => render();
    $('#cq').oninput = e => { CF.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#cq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    $('#ctram').onchange = e => { CF.tram = e.target.value; re(); };
    $('#cnhom').onchange = e => { CF.nhom = e.target.value; re(); };
    $('#clan').onchange = e => { CF.lan = e.target.value; re(); };
    $('#cfrom').onchange = e => { CF.from = e.target.value; re(); };
    $('#cto').onchange = e => { CF.to = e.target.value; re(); };
    $('#conly').onchange = e => { CF.only = e.target.value; re(); };
    document.querySelectorAll('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); editPhieu(a.dataset.open); });
    document.querySelectorAll('[data-dsp]').forEach(a => a.onclick = e => { e.preventDefault(); doiSoPhieuCanUI(a.dataset.dsp); });
    document.querySelectorAll('.cchk').forEach(cb => cb.onchange = () => { cb.checked ? CF.sel.add(cb.dataset.cid) : CF.sel.delete(cb.dataset.cid); const b = $('#cDel'); b.disabled = !CF.sel.size; b.textContent = `Xóa ${CF.sel.size || ''} phiếu cân đã chọn`; capNhatNutChon(); });
    $('#cAll').onchange = e => { // chọn / bỏ chọn TẤT CẢ phiếu đang lọc, không chỉ phần đang hiện (tối đa 500 dòng)
      (CF.ids || []).forEach(id => (e.target.checked ? CF.sel.add(id) : CF.sel.delete(id))); document.querySelectorAll('.cchk').forEach(cb => (cb.checked = e.target.checked));
      const b = $('#cDel'); b.disabled = !CF.sel.size; b.textContent = `Xóa ${CF.sel.size || ''} phiếu cân đã chọn`; capNhatNutChon(); };
    $('#cDel').onclick = () => xoaPhieuCan([...CF.sel]);
    $('#cSuf').onclick = () => doiSoHangLoatUI([...CF.sel]);
    $('#cDelLan').onclick = xoaTheoLanNhap;
    const cm = $('#cmore'); if (cm) cm.onclick = () => { CF.lim += 500; render(); };
  },
};

// ================= NHẬP PHIẾU CÂN =================
async function handleCanImport(files) {
  if (!files || !files.length) return;
  const all = [], skipped = [], info = [];
  let tramGuess = '';
  for (const f of files) {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const r = E.parseCanWorkbook(wb, XLSX, f.name);
      if (!r.ok) { info.push(`<div class="msg err">${esc(f.name)}: không nhận ra bảng phiếu cân (cần các cột Số phiếu, Ngày cân, KL hàng).</div>`); continue; }
      all.push(...r.rows); skipped.push(...r.skipped); tramGuess = tramGuess || r.tramGuess;
      info.push(`<div class="kv"><span>${esc(f.name)}</span><b>${r.rows.length} phiếu hợp lệ${r.skipped.length ? `, bỏ ${r.skipped.length}` : ''}</b></div>`);
    } catch (e) { info.push(`<div class="msg err">${esc(f.name)}: ${esc(e.message)}</div>`); }
  }
  if (!all.length) return modal('Không có phiếu cân để nhập', info.join('') + (skipped.length ? `<p>${skipped.length} dòng bị bỏ (bỏ cân, KL = 0…).</p>` : ''));
  const L = lists(), khos = [...new Set([...L.kho, 'HAKDN', 'TS'])];
  const groups = new Map();
  all.forEach(t => { const g = groups.get(t.nhom) || { n: 0, kg: 0, loai: new Set() }; g.n++; g.kg += t.kl; if (t.loaiHang) g.loai.add(t.loaiHang); groups.set(t.nhom, g); });
  const dates = all.map(t => t.ngay1 || t.ngay2).filter(Boolean).sort();
  const lastDot = L.dot.slice().sort().pop() || '';
  const guess = (nhom, tram) => {
    if (S.canMap[nhom]) return Object.assign({}, S.canMap[nhom]);
    const n = nhom.toLowerCase();
    const k0 = tramKho(tram) || (S.danhMuc.kho.some(k => k.ma === tram) ? tram : '');
    if (n.includes('xuất bán') || n.includes('ttxb')) return { loai: 'CHUYEN', hinhThuc: 'TTXB', kho: k0 || cfg().khoNhaMay, khoDen: cfg().khoTrungChuyen, dot: lastDot };
    if (n.includes('trung')) return { loai: 'CHUYEN', hinhThuc: 'TT', kho: k0 || cfg().khoNhaMay, khoDen: cfg().khoTrungChuyen, dot: lastDot };
    return { loai: '', hinhThuc: '', kho: k0, khoDen: '', dot: lastDot };
  };
  const dl = (id, arr) => `<datalist id="${id}">${arr.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const opt = (v, cur, t) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
  const rowsHtml = tram => [...groups.entries()].map(([nhom, g], i) => { const m = guess(nhom, tram); return `<tr data-nhom="${esc(nhom)}">
    <td><b>${esc(nhom)}</b><br><span class="muted">${g.n} xe · ${E.fmt(g.kg / 1000, 2)} tấn${g.loai.size ? ' · ' + esc([...g.loai].slice(0, 3).join(', ')) : ''}</span></td>
    <td><select class="m_loai">${opt('', m.loai, 'Không ghi vào kho')}${opt('TT', m.loai, 'Nhập kho')}${opt('SX', m.loai, 'Nhập sản xuất (gỗ keo)')}${opt('XK', m.loai, 'Xuất kho')}${opt('CHUYEN', m.loai, 'Trung chuyển: xuất → nhập')}</select></td>
    <td><select class="m_ht" style="max-width:230px">${htOptions(m.hinhThuc, m.loai === 'SX' ? 'SX' : m.loai === 'XK' ? 'XK' : m.loai === 'CHUYEN' ? 'CHUYEN' : m.loai === 'TT' ? 'TT' : '', { blank: '— Chọn —' })}</select></td>
    <td style="white-space:nowrap"><select class="m_kho" style="max-width:190px">${khoOptions(m.kho, { blank: '— Kho —' })}</select><span class="m_den" ${m.loai === 'CHUYEN' ? '' : 'hidden'}> → <select class="m_khoDen" style="max-width:190px">${khoOptions(m.khoDen, { blank: '— Kho đến —' })}</select></span></td>
    <td><input class="m_dot" list="w_dot" size="7" value="${esc(m.dot)}"></td>
    <td><input class="m_dk" type="text" inputmode="decimal" autocomplete="off" step="0.0001" style="width:90px" value="${m.doKho ?? ''}" placeholder="tự tính"></td></tr>`; }).join('');
  const body = `${info.join('')}
  <p class="muted">Ngày cân từ ${dates[0] || '—'} đến ${dates[dates.length - 1] || '—'}. ${skipped.length ? `Đã bỏ ${skipped.length} dòng: ${[...new Set(skipped.map(s => s.why))].join(', ')}.` : ''}</p>
  <div class="form"><label for="w_tram">Trạm cân</label><div><select id="w_tram">${tramOptions(tramGuess, { blank: '— Chọn trạm cân —' })}</select> <button class="btn sm" type="button" id="w_tadd">+ Trạm mới</button> <span class="muted">dùng để nhận ra phiếu đã nhập (trạm + số phiếu)</span>
      <div id="w_tnew" hidden style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="w_tma" placeholder="Mã trạm (VD QS)" style="width:130px"><input id="w_tten" placeholder="Tên trạm" style="width:200px"><select id="w_tkho">${khoOptions('', { blank: '— Kho gắn với trạm —' })}</select><button class="btn sm pri" type="button" id="w_tok">Thêm trạm</button></div></div>
  <label>Ngày ghi sổ theo</label><div><label><input type="radio" name="w_basis" value="1" checked> Ngày cân lần 1</label> &nbsp; <label><input type="radio" name="w_basis" value="2"> Ngày cân lần 2</label> &nbsp; <label><input type="radio" name="w_basis" value="fx"> Ngày tự chọn: <input type="date" id="w_ngayBasis" value="${todayISO()}"></label></div></div>
  <h3 style="font:600 14.5px var(--f-num);margin:14px 0 6px">Ghi từng kiểu cân vào kho như thế nào</h3>
  <div style="overflow:auto"><table class="g compact" id="w_map"><thead><tr><th>Kiểu cân</th><th>Ghi vào</th><th>Hình thức</th><th>Kho</th><th>Đợt</th><th>Độ khô</th></tr></thead><tbody>${rowsHtml(tramGuess)}</tbody></table></div>
  <p class="muted" style="font-size:12.5px">Phiếu cân cùng ngày, cùng kiểu cân được gom thành một phiếu kho (MT = tổng KL / 1000). Độ khô theo cách tính của từng kho trong danh mục: kho <b>bình quân thời điểm</b> tự tính phiếu xuất, phiếu nhập trung chuyển lấy theo phiếu xuất; kho <b>thực tế</b> để trống rồi ghi độ khô đo tại kho. Phiếu nhập khác để trống thì nhập sau bằng "Gán độ khô". Lựa chọn được nhớ cho lần nhập sau.</p>
  <div id="w_dup"></div><div id="w_err"></div>${dl('w_ht', L.hinhThuc)}${dl('w_kho', khos)}${dl('w_dot', L.dot)}`;
  const d = modal(`Nhập ${all.length} phiếu cân`, body, [{ label: 'Huỷ' }, { label: 'Nhập vào kho', cls: 'pri', fn: d => {
    const tram = d.querySelector('#w_tram').value.trim().toUpperCase();
    const err = [];
    if (!tram) err.push('Chưa nhập trạm cân.');
    const map = {};
    d.querySelectorAll('#w_map tbody tr').forEach(tr => {
      const q = c => tr.querySelector(c).value.trim();
      const m = { loai: q('.m_loai'), hinhThuc: q('.m_ht').toUpperCase(), kho: q('.m_kho').toUpperCase(), khoDen: q('.m_khoDen').toUpperCase(), dot: q('.m_dot'), doKho: E.toNum(q('.m_dk')) };
      const nhom = tr.dataset.nhom;
      if (m.loai) {
        if (!m.hinhThuc || !m.kho || !m.dot) err.push(`"${nhom}": cần hình thức, kho và đợt.`);
        if (m.loai === 'CHUYEN' && (!m.khoDen || m.khoDen === m.kho)) err.push(`"${nhom}": trung chuyển cần kho đến khác kho đi.`);
        if (loDong(m.dot)) err.push(`"${nhom}": lô ${m.dot} đã đóng.`);
        if (m.doKho != null && (m.doKho <= 0 || m.doKho >= 1)) err.push(`"${nhom}": độ khô phải trong khoảng 0–1.`);
      }
      map[nhom] = m;
    });
    if (err.length) { d.querySelector('#w_err').innerHTML = err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''); return false; }
    const basis = d.querySelector('input[name=w_basis]:checked').value;
    const fxDate = basis === 'fx' ? d.querySelector('#w_ngayBasis').value : '';
    if (basis === 'fx' && !fxDate) { d.querySelector('#w_err').innerHTML = '<div class="msg err">Chọn ngày ghi sổ tự chọn.</div>'; return false; }
    const ngayRow = r0 => (fxDate || (basis === '2' ? (r0.ngay2 || r0.ngay1) : (r0.ngay1 || r0.ngay2)));
    let nKhoa = 0; for (let i = all.length - 1; i >= 0; i--) if (daKhoa(ngayRow(all[i]))) { all.splice(i, 1); nKhoa++; }
    if (nKhoa && !all.length) { toast(`Tất cả phiếu cân có ngày trong kỳ đã khóa sổ (đến ${dVN(khoaDen())}) – không nhập.`); return false; }
    const haveK = new Map(S.canXe.filter(t => t.tram === tram).map(t => [String(t.soPhieu), t]));
    const chiMucGoc = E.chiMucSoGoc(S.canXe), dups = all.filter(r0 => haveK.has(String(r0.soPhieu)) && !E.daNhapDuoiSoKhac(chiMucGoc, tram, r0)); // dòng đã nhập dưới số khác (đã đổi số) tự bỏ qua, không hỏi
    const doImport = dec => {
    snapshotUndo(); const nLog0 = S.log.length, seq0 = logSeq, dau = undo[undo.length - 1];
      let replaced = 0, keptOld = 0;
      if (dec.mode === 'replace' && dec.keys.size) {
        const olds = [...dec.keys].map(k => haveK.get(k)).filter(Boolean).filter(o => { const lock = S.phieu.some(p => (o.phieuIds || []).includes(p.id) && !p.deleted && loDong(p.dot)); if (lock) { dec.keys.delete(String(o.soPhieu)); keptOld++; } return !lock; });
        const set = new Set(olds.map(o => o.id)), cp = canPlan(set);
        boPhieuCan(set, cp.plan, cp.remain); replaced = olds.length;
        log('THAY_PHIEU_CAN', null, `Thay ${replaced} phiếu cân trùng số: ${olds.slice(0, 20).map(o => o.soPhieu).join(', ')}`, { before: { canXe: cp.ts } });
      }
      const dkMethod = Object.fromEntries(S.danhMuc.kho.map(k => [k.ma, k.dkMethod || 'BQ_TT']));
      let doiSo = [], rowsNhap = all;
      if (dec.mode === 'suffix' && dec.keys.size) { const kq = E.doiSoPhieuHauTo(all, S.canXe.filter(t => t.tram === tram).map(t => t.soPhieu), dec.keys, dec.hauTo, S.canXe.filter(t => t.tram === tram)); rowsNhap = kq.rows; doiSo = kq.doi; }
      const r = E.applyCanImport(S, rowsNhap, map, { tram, dateBasis: basis, dateFixed: fxDate || null, at: nowStr(), importId: uid('IMP'), dkMethod, forceAdd: dec.mode === 'add' ? dec.keys : null });
      { // xuất vượt tồn: mô phỏng CẢ lượt nhập (phiếu mới, phiếu kho được cộng thêm, phiếu cũ bị thay, vế trung chuyển) theo kho và ngày, tới kg
        const md = cfg().xuatVuot || (cfg().chanXuatAm === false ? 'KHONG' : 'CANH_BAO');
        const vv = md === 'KHONG' ? [] : E.xuatVuotCongDon(JSON.parse(dau).phieu, S.phieu, S.tieuHao);
        if (vv.length && (md === 'CHAN' || !dec.vuotOk)) {
          Object.assign(S, JSON.parse(undo.pop())); S.log.splice(0, S.log.length - nLog0); logSeq = seq0; dataVer++; resolvedCache = null; issuesCache = null; // trả lại nguyên trạng: không để phiếu cân / phiếu kho / vế trung chuyển ghi dở
          const ds = vv.map(x => `<li>Kho <b>${esc(x.kho)}</b>, ngày <b>${dVN(x.ngay)}</b>: tồn âm ${E.fmt(x.ton, 3)} MT – vượt thêm <b>${E.fmt(x.vuot * 1000, 0)} kg</b> (${E.fmt(x.vuot, 3)} MT)</li>`).join('');
          if (md === 'CHAN') { modal('Không nhập được – xuất vượt tồn', `<div class="msg err">Cả lượt nhập làm tồn MT các kho dưới đây âm (cấu hình Xuất vượt tồn: Chặn). Chưa có phiếu cân hay phiếu kho nào được ghi.</div><ul>${ds}</ul><p class="muted">Nhập phiếu nhập hàng về trước, hoặc đổi Cài đặt → Xuất vượt tồn.</p>`); return false; }
          modal('Cảnh báo xuất vượt tồn', `<div class="msg warn">Cả lượt nhập làm tồn MT các kho dưới đây âm:</div><ul>${ds}</ul><p>Phần vượt tạm dùng độ khô lô gần nhất, chờ hàng về bù. Chưa có gì được ghi – bấm <b>Vẫn nhập</b> nếu muốn tiếp tục.</p>`, [{ label: 'Huỷ' }, { label: 'Vẫn nhập', cls: 'pri', fn: () => { doImport(Object.assign({}, dec, { vuotOk: true })); } }]);
          return false;
        }
      }
      if (doiSo.length) log('DOI_SO_PHIEU_CAN', null, `Nhập ${doiSo.length} phiếu cân trùng số bằng cách thêm hậu tố "${dec.hauTo}": ${doiSo.slice(0, 20).map(x => x.cu + ' → ' + x.moi).join(', ')}`);
      Object.entries(map).forEach(([k, m]) => { S.canMap[k] = Object.assign({}, m); delete S.canMap[k].doKho; });
      log('NHAP_PHIEU_CAN', null, `${files.map(f => f.name).join(', ')} — trạm ${tram}: ${r.added} phiếu mới, ${r.dup.length} đã có, ${r.changed.length} trùng số khác KL, ${r.phieuNew.length} phiếu kho mới, ${r.phieuUpd.length} phiếu kho cập nhật`);
      save(); location.hash = 'phieu-can'; render();
      const msg = [`Đã nhập ${r.added} phiếu cân: tạo ${r.phieuNew.length} phiếu kho, cập nhật ${r.phieuUpd.length}.`];
      if (nKhoa) msg.push(`${nKhoa} phiếu cân có ngày trong kỳ đã khóa sổ (đến ${dVN(khoaDen())}) không được nhập.`);
    if (replaced) msg.push(`${replaced} phiếu cũ đã được thay bằng phiếu mới.`);
      if (r.forced) msg.push(`${r.forced} phiếu trùng được nhập thêm (đánh dấu cảnh báo).`);
      if (doiSo.length) msg.push(`${doiSo.length} phiếu trùng số được nhập với số mới (${doiSo.slice(0, 3).map(x => x.cu + ' → ' + x.moi).join(', ')}${doiSo.length > 3 ? ', …' : ''}).`);
      if (keptOld) msg.push(`${keptOld} phiếu trùng thuộc lô đã đóng nên giữ phiếu cũ.`);
      if (r.dup.length + r.changed.length) msg.push(`${r.dup.length + r.changed.length} phiếu trùng được bỏ qua.`);
      if (r.ignored) msg.push(`${r.ignored} phiếu thuộc kiểu cân "không ghi vào kho".`);
      if (r.changed.length && dec.mode === 'skip' && false) modal('Phiếu cân trùng số nhưng khác khối lượng', `<p>${msg.join(' ')}</p><div class="msg warn">${r.changed.length} phiếu có số phiếu đã tồn tại nhưng KL khác — <b>chưa ghi</b>, cần kiểm tra phiếu gốc:</div>
        <table class="g"><thead><tr><th>Số phiếu</th><th>Đã nhập</th><th>File mới</th></tr></thead><tbody>${r.changed.map(c => `<tr><td>${esc(c.now.soPhieu)}</td><td>${c.old.ngay} · ${esc(c.old.bienSo)} · ${E.fmt(c.old.kl, 0)} kg</td><td>${c.now.ngay1 || ''} · ${esc(c.now.bienSo)} · ${E.fmt(c.now.kl, 0)} kg</td></tr>`).join('')}</tbody></table>`);
      else toast(msg.join(' '));
    };
    if (!dups.length) { doImport({ mode: 'skip', keys: new Set() }); return; }
    const dd = modal(`Có ${dups.length} phiếu cân trùng số với phiếu đã nhập`, `<p>Các phiếu dưới đây đã có trong phần mềm (cùng trạm ${esc(tram)}, cùng số phiếu). Mặc định sẽ <b>bỏ qua</b>. Tích chọn phiếu muốn vẫn nhập và chọn cách xử lý:</p>
      <div class="kv" style="margin-bottom:8px"><label><input type="radio" name="dmode" value="replace" checked> <b>Thay phiếu cũ</b> bằng phiếu mới (phiếu kho tự tính lại)</label><span></span><label><input type="radio" name="dmode" value="add"> <b>Nhập thêm</b>, giữ cả hai (đánh dấu cảnh báo trùng)</label><span></span>
        <label><input type="radio" name="dmode" value="suffix"> <b>Đổi số phiếu</b>: thêm hậu tố phía sau số phiếu mới <input id="dsuf" value="-B" maxlength="12" style="width:84px" aria-label="Hậu tố"> <span class="muted">(VD 12345 → 12345-B; dòng giống hệt phiếu đã nhập – cùng biển số, KL – vẫn bị bỏ qua, không nhập đôi)</span></label><span></span></div>
      <div class="tw" style="max-height:340px"><table class="g compact nostick"><thead><tr><th><input type="checkbox" id="dall"></th><th>Số phiếu</th><th>Đã nhập</th><th>File mới</th><th>So sánh</th></tr></thead><tbody>
      ${dups.map(r0 => { const o = haveK.get(String(r0.soPhieu)), same = Math.abs((o.kl || 0) - (r0.kl || 0)) < 0.5; return `<tr><td><input type="checkbox" class="dchk" value="${esc(r0.soPhieu)}"></td><td><b>${esc(r0.soPhieu)}</b></td><td>${dVN(o.ngay)} · ${esc(o.bienSo || '')} · ${E.fmt(o.kl, 0)} kg${loDong((S.phieu.find(p => (o.phieuIds || []).includes(p.id)) || {}).dot) ? ' <span class="tag">lô đã đóng</span>' : ''}</td><td>${dVN(r0.ngay1 || r0.ngay2 || '')} · ${esc(r0.bienSo || '')} · ${E.fmt(r0.kl, 0)} kg</td><td>${same ? '<span class="muted">Giống hệt</span>' : '<span class="neg">Khác KL ' + E.fmt((r0.kl || 0) - (o.kl || 0), 0) + ' kg</span>'}</td></tr>`; }).join('')}
      </tbody></table></div><p class="muted">${all.length - dups.length} phiếu không trùng sẽ được nhập bình thường.</p>`, [{ label: 'Huỷ nhập' }, { label: 'Bỏ qua tất cả phiếu trùng', fn: () => { doImport({ mode: 'skip', keys: new Set() }); } },
      { label: 'Nhập', cls: 'pri', fn: x => { const keys = new Set([...x.querySelectorAll('.dchk:checked')].map(c => c.value)), mode = keys.size ? x.querySelector('input[name=dmode]:checked').value : 'skip', hauTo = x.querySelector('#dsuf').value.trim();
        if (mode === 'suffix' && !hauTo) { toast('Nhập hậu tố cho số phiếu mới (VD -B).'); return false; }
        doImport({ mode, keys, hauTo }); } }]);
    dd.style.width = 'min(860px,96vw)';
    dd.querySelector('#dsuf').onfocus = () => { dd.querySelector('input[name=dmode][value=suffix]').checked = true; };
    dd.querySelector('#dall').onchange = e => dd.querySelectorAll('.dchk').forEach(c => (c.checked = e.target.checked));
    return false;
  } }]);
  // hiện số phiếu trùng theo trạm đang chọn
  const upd = () => {
    const tram = d.querySelector('#w_tram').value.trim().toUpperCase();
    const have = new Map(S.canXe.filter(t => t.tram === tram).map(t => [t.soPhieu, t]));
    const dup = all.filter(t => have.has(t.soPhieu));
    const diff = dup.filter(t => Math.abs(have.get(t.soPhieu).kl - t.kl) >= 0.5);
    d.querySelector('#w_dup').innerHTML = dup.length ? `<div class="msg warn">${dup.length} phiếu đã nhập trước đó ở trạm ${esc(tram)}${diff.length ? ` (${diff.length} phiếu khác KL)` : ''} – khi bấm Nhập vào kho sẽ hỏi bỏ qua, thay hay nhập thêm.</div>` : '';
  };
  d.querySelector('#w_tram').addEventListener('change', () => { const k = tramKho(d.querySelector('#w_tram').value); if (k) d.querySelectorAll('#w_map tbody tr').forEach(tr => { if (!S.canMap[tr.dataset.nhom]) tr.querySelector('.m_kho').value = k; }); upd(); });
  upd();
  d.querySelector('#w_tadd').onclick = () => { const b = d.querySelector('#w_tnew'); b.hidden = !b.hidden; b.style.display = b.hidden ? 'none' : 'flex'; };
  d.querySelector('#w_tnew').style.display = 'none';
  d.querySelector('#w_tok').onclick = () => {
    const ma = d.querySelector('#w_tma').value.trim().toUpperCase(), ten = d.querySelector('#w_tten').value.trim() || 'Trạm cân ' + ma, kho = d.querySelector('#w_tkho').value;
    if (!ma) return toast('Nhập mã trạm.'); if (S.danhMuc.tramCan.some(t => t.ma === ma)) return toast('Mã trạm đã có.');
    S.danhMuc.tramCan.push({ ma, ten, kho, ghiChu: '', active: true }); log('DANH_MUC', null, `Thêm trạm cân ${ma} – ${ten}`); save();
    const sl = d.querySelector('#w_tram'); sl.innerHTML = tramOptions(ma, { blank: '— Chọn trạm cân —' }); sl.dispatchEvent(new Event('change'));
    d.querySelector('#w_tnew').hidden = true; d.querySelector('#w_tnew').style.display = 'none'; toast(`Đã thêm trạm cân ${ma}.`);
  };
  d.querySelectorAll('.m_loai').forEach(s => s.addEventListener('change', () => {
    const tr = s.closest('tr'), ht = tr.querySelector('.m_ht'), cur = ht.value;
    tr.querySelector('.m_den').hidden = s.value !== 'CHUYEN';
    ht.innerHTML = htOptions(cur, s.value, { blank: '— Chọn —' });
    if (![...ht.options].some(o => o.value === cur && !/ngoài danh mục/.test(o.textContent))) ht.value = '';
  }));
  d.style.width = 'min(980px,96vw)';
}

function convertFifo() {
  // Đưa phiếu đã có về đúng cách tính của kho: kho FIFO → phiếu xuất FIFO, nhập trung chuyển theo xuất; kho thực tế → nhập tay (giữ độ khô đang có)
  const R = RS(), rmap = new Map(R.list.map(p => [p.id, p]));
  const plan = [];
  // Chỉ áp cho PHIẾU XUẤT nghiệp vụ ở kho tự tính (FIFO / bình quân). Không đụng: phiếu điều chỉnh, phiếu cân đối, phiếu hệ thống,
  // phiếu nhập (độ khô ghi sổ / thực tế / "lấy theo độ khô xuất" là lựa chọn của người nhập), phiếu nhập tay BDMT.
  const heThong = p => p.chenhCua || p.tuDong || p.canBang || ['CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DAO', 'CL'].includes(p.nguon) || ['CL', 'CDXB', 'CDTC', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO'].includes(p.hinhThuc);
  for (const p of S.phieu) {
    if (p.deleted || heThong(p) || p.loai !== 'XK' || p.bdmtTay) continue;
    if (p.dkTheoCT || (nhomHT(p.hinhThuc) === 'XUAT_BAN' && p.dkThucTe != null && !p.dkTraTheoXuat)) continue; // xuất bán ghi sổ theo độ khô chứng thư: đã đúng, không phải "chưa theo cách tính của kho"
    const m = khoMethod(p.kho), cur = p.doKhoTheo || 'TAY';
    if (isAutoDk(m) && cur !== m) plan.push({ p, to: m });
  }
  if (!plan.length) return toast('Các phiếu đã đúng cách tính độ khô của từng kho.');
  const ht = [...new Set(plan.map(x => x.p.hinhThuc))].sort();
  modal('Áp dụng cách tính độ khô theo kho', `<p>${plan.length} phiếu xuất chưa theo cách tính của kho (phiếu nhập, phiếu điều chỉnh, phiếu cân đối không bị thay đổi). Chọn hình thức cần áp dụng (phiếu XB mặc định không chọn). Sau khi áp dụng, phiếu điều chỉnh và cân đối tàu tự tính lại.</p>
    <div class="kv">${ht.map(h => `<label><input type="checkbox" class="fh" value="${esc(h)}" ${h === 'XB' || h === 'CDXB' ? '' : 'checked'}> ${esc(h)}</label><span class="muted">${plan.filter(x => x.p.hinhThuc === h).map(x => `${x.p.kho} → ${isAutoDk(x.to) ? DK_TEN[x.to] : x.to === 'THEO_XUAT' ? 'theo xuất' : 'thực tế'}`).filter((v, i, a) => a.indexOf(v) === i).join(', ')} · ${plan.filter(x => x.p.hinhThuc === h).length} phiếu</span>`).join('')}</div>
    <div class="form" style="margin-top:10px"><label for="ff">Chỉ phiếu từ ngày</label><input type="date" id="ff"></div><div id="fprev"></div>`,
    [{ label: 'Huỷ' }, { label: 'Xem trước', fn: d => { prev(d); return false; } }, { label: 'Áp dụng', cls: 'pri', fn: d => {
      const sel = pick(d); if (!sel.length) { toast('Chưa chọn phiếu nào.'); return false; }
      snapshotUndo();
      sel.forEach(({ p, to }) => {
        const before = JSON.parse(JSON.stringify(p));
        if (to === 'TAY') { const r = rmap.get(p.id); if (r && r.doKho != null) { p.doKho = r.doKho; p.bdmt = r.bdmt; p.bdmtTay = false; } }
        p.doKhoTheo = to; bump(p); log('SUA', p.id, `Cách tính độ khô: ${before.doKhoTheo || 'TAY'} → ${to}`, { before });
      });
      save(); render(); toast(`Đã áp dụng cho ${sel.length} phiếu.`);
    } }]);
  const pick = d => { const hs = [...d.querySelectorAll('.fh:checked')].map(x => x.value), f = d.querySelector('#ff').value; return plan.filter(x => hs.includes(x.p.hinhThuc) && (!f || x.p.ngay >= f)); };
  const prev = d => {
    const sel = new Map(pick(d).map(x => [x.p.id, x.to]));
    const sim = S.phieu.map(p => { if (!sel.has(p.id)) return p; const q = Object.assign({}, p, { doKhoTheo: sel.get(p.id) }); if (q.doKhoTheo === 'TAY') { const r = rmap.get(p.id); if (r && r.doKho != null) { q.doKho = r.doKho; q.bdmt = r.bdmt; } } return q; });
    const a = E.sumRows(E.thNxt(RP(), S.tieuHao)), b = E.sumRows(E.thNxt(E.resolve(sim, S.tieuHao, cfg()).list, S.tieuHao));
    d.querySelector('#fprev').innerHTML = `<table class="g" style="margin-top:10px"><thead><tr><th></th><th class="num">Hiện tại</th><th class="num">Sau khi áp dụng</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      <tr><td>Nhập BDMT</td><td class="num">${f2(a.tnBD)}</td><td class="num">${f2(b.tnBD)}</td><td class="num ${sgn(b.tnBD - a.tnBD)}">${f2(b.tnBD - a.tnBD)}</td></tr>
      <tr><td>Xuất BDMT</td><td class="num">${f2(a.xBD)}</td><td class="num">${f2(b.xBD)}</td><td class="num ${sgn(b.xBD - a.xBD)}">${f2(b.xBD - a.xBD)}</td></tr>
      <tr><td>Tồn BDMT</td><td class="num">${f2(a.clBD)}</td><td class="num">${f2(b.clBD)}</td><td class="num ${sgn(b.clBD - a.clBD)}">${f2(b.clBD - a.clBD)}</td></tr></tbody></table><p class="muted">${sel.size} phiếu sẽ áp dụng.</p>`;
  };
}
async function loadNativePanel() {
  const info = await window.native.info(); appInfo = info;
  const el = $('#n_info'); if (!el) return;
  el.innerHTML = `<span>File dữ liệu</span><span>${esc(info.file)}</span><span>Phiên bản</span><span>${esc(info.version)}${info.portable ? ' · bản portable' : ''}</span>`;
  const list = await window.native.listBackups();
  const kb = b => E.fmt(b.size / 1024, 0) + ' KB', lbl = b => `${new Date(b.mtime).toLocaleString('vi-VN')} · ${b.name} · ${kb(b)}`;
  const sorted = list.slice().sort((x, y) => y.mtime - x.mtime), an = sorted.filter(b => /^kho-truoc-/.test(b.name)), nam = sorted.filter(b => /^kho-nam-/.test(b.name)), ngay = sorted.filter(b => !/^kho-truoc-|^kho-nam-/.test(b.name));
  const grp = (t, a) => (a.length ? `<optgroup label="${t} (${a.length})">${a.map(b => `<option value="${esc(b.name)}">${esc(lbl(b))}</option>`).join('')}</optgroup>` : '');
  $('#n_sel').innerHTML = sorted.length ? grp('Tự động theo ngày', ngay) + grp('Bản chốt cuối năm (không tự xóa)', nam) + grp('Sao lưu an toàn trước thao tác lớn / khôi phục / nâng cấp', an) : '<option value="">Chưa có bản sao lưu nào</option>';
  $('#n_cnt').textContent = sorted.length ? `${sorted.length} bản` : '';
  $('#n_rb').disabled = !sorted.length;
  $('#n_open').onclick = () => window.native.openDataDir();
  const di = await window.native.dirGet(); if ($('#d_cur')) $('#d_cur').textContent = di.current + (di.custom ? ' (đã chọn)' : ' (mặc định)');
  // Khởi động lại ngay, không cho hủy: nếu tiếp tục làm việc ở thư mục cũ thì dữ liệu mới nhập sẽ không có ở thư mục mới
  const restartNote = () => { toast('Đã đổi thư mục dữ liệu. Phần mềm đang khởi động lại…'); setTimeout(() => window.native.dirRestart(), 900); };
  if ($('#d_choose')) $('#d_choose').onclick = async () => {
    await saveNow();
    let r; try { r = await window.native.dirPick(); } catch (err) { toast(err.message || String(err)); return; }
    if (!r) return;
    if (r.same) { toast('Thư mục này đang được dùng.'); return; }
    const msg = r.hasDb ? `Thư mục đã có dữ liệu (kho.sqlite) và sẽ được dùng làm dữ liệu chính:\n${r.path}\n\nDữ liệu hiện tại sẽ KHÔNG bị ghi đè. Phần mềm sẽ tự khởi động lại ngay sau đó. Tiếp tục?` : `Chép dữ liệu hiện tại sang thư mục mới:\n${r.path}\n\nPhần mềm sẽ tự khởi động lại ngay sau đó. Tiếp tục?`;
    if (!confirm(msg)) return;
    try { await window.native.dirApply(r.path); } catch (err) { toast(err.message || String(err)); return; }
    restartNote();
  };
  if ($('#d_reset')) $('#d_reset').onclick = async () => { if (!confirm('Quay về thư mục dữ liệu mặc định? Dữ liệu ở thư mục đang chọn vẫn được giữ nguyên.')) return; await saveNow(); await window.native.dirReset(); restartNote(); };
  $('#n_bk').onclick = async () => { await saveNow(); try { const n = await window.native.backupNow(); toast('Đã sao lưu: ' + n); } catch (e) { toastLong('Sao lưu thất bại: ' + (e.message || e), 'warn'); } loadNativePanel(); };
  $('#n_rb').onclick = async () => {
    const ten = $('#n_sel').value; if (!ten) return;
    const r = await confirmReason('Khôi phục bản sao lưu', `Dữ liệu hiện tại sẽ được sao lưu lại rồi thay bằng bản <b>${esc(ten)}</b>. Lý do khôi phục:`); if (!r) return;
    await saveNow();
    const st = await window.native.restoreBackup(ten); delete st._meta;
    S = Object.assign({ phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, canXe: [], canMap: {} }, st);
    savedSig = sigSnapshot(); // CSDL đã là bản sao lưu → mốc so sánh mới
    log('KHOI_PHUC_SAO_LUU', null, `${ten} — ${r}`); save(); applyTheme(); render(); toast('Đã khôi phục.');
  };
}

// ================= IMPORT FILE KHO CŨ (một lần) =================
let importMode = 'main';
async function handleKhoImport(file) {
  if (!file) return;
  let parsed;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    parsed = E.parseWorkbook(wb, XLSX, file.name);
  } catch (e) { return toast('Không đọc được file: ' + e.message); }
  const rp = parsed.report;
  if (!parsed.phieu.length) return modal('Không nhận ra dữ liệu kho', `<div class="msg err">File "${esc(file.name)}" không có sheet NL_NHAPTT / NL_NHAPSX / NL_XUATKHO đúng cấu trúc.</div>${rp.warnings.map(w => `<div class="msg warn">${esc(w)}</div>`).join('')}`);
  const t = E.sumRows(E.thNxt(parsed.phieu, parsed.tieuHao));
  const iss = E.validate(parsed.phieu, parsed.tieuHao, cfg(), todayISO());
  const c = l => iss.filter(i => i.level === l).length;
  const defName = file.name.replace(/\.[^.]+$/, '');
  const body = `<div class="kv">${Object.entries(rp.sheets).map(([k, v]) => `<span>${esc(v.sheet)}</span><b>${v.rows} dòng</b>`).join('')}</div>
  <table class="g" style="margin:12px 0"><tbody><tr><td>Tổng nhập</td><td class="num">${f2(t.tnMT)} MT</td><td class="num">${f2(t.tnBD)} BDMT</td></tr><tr><td>Tổng xuất</td><td class="num">${f2(t.xMT)} MT</td><td class="num">${f2(t.xBD)} BDMT</td></tr><tr><td><b>Tồn</b></td><td class="num ${sgn(t.clMT)}"><b>${f2(t.clMT)}</b> MT</td><td class="num ${sgn(t.clBD)}"><b>${f2(t.clBD)}</b> BDMT</td></tr></tbody></table>
  <div class="msg ${c('CAO') ? 'err' : 'ok'}">Phát hiện ${iss.length} nghi vấn: ${c('CAO')} cao, ${c('TRUNG_BINH')} trung bình, ${c('THAP')} thấp.</div>
  ${rp.warnings.map(w => `<div class="msg warn">${esc(w)}</div>`).join('')}
  <div class="form" style="margin-top:10px"><label for="i_name">Tên bản chốt</label><input id="i_name" value="${esc(defName)}"></div>
  ${S.phieu.length && importMode === 'main' ? '<p class="muted">Dữ liệu chính hiện tại sẽ được chốt lại trước khi thay, để có thể đối chiếu hoặc quay lại.</p>' : ''}`;
  const btns = [{ label: 'Huỷ' }, { label: 'Chỉ lưu để đối chiếu', fn: d => { addSnapshot(d.querySelector('#i_name').value.trim() || defName, file.name, parsed); log('NHAP_DOI_CHIEU', null, `${file.name}: ${parsed.phieu.length} phiếu`); save(); location.hash = 'doi-chieu'; render(); toast('Đã lưu bản để đối chiếu.'); } }];
  btns.push({ label: 'Dùng làm dữ liệu chính', cls: 'pri', fn: d => {
    snapshotUndo();
    if (S.phieu.length) addSnapshot('Trước khi nhập ' + file.name, 'Tự động');
    addSnapshot(d.querySelector('#i_name').value.trim() || defName, file.name, parsed);
    S.phieu = parsed.phieu; S.tieuHao = parsed.tieuHao; S.source = file.name;
    log('NHAP_EXCEL', null, `${file.name}: ${parsed.phieu.length} phiếu, ${parsed.tieuHao.length} dòng tiêu hao`);
    save(); render(); toast('Đã nhập dữ liệu.');
  } });
  if (importMode === 'snapshot') btns.pop();
  modal(`Nhập ${file.name}`, body, btns);
  importMode = 'main';
}

// ================= EXPORT =================
function exportExcel(what) {
  const wb = XLSX.utils.book_new();
  const add = (name, aoa, widths) => { const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }); if (widths) ws['!cols'] = widths.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31)); };
  const pivAoa = (pv, l1, l2) => {
    const h = [l1, l2, 'Nhập TT MT', 'Nhập TT BDMT', 'Nhập SX MT', 'Nhập SX BDMT', 'Tổng nhập MT', 'Tổng nhập BDMT', 'Xuất MT', 'Xuất BDMT', 'Chênh lệch MT', 'Chênh lệch BDMT'];
    const v = r => ['nMT', 'nBD', 'sMT', 'sBD', 'tnMT', 'tnBD', 'xMT', 'xBD', 'clMT', 'clBD'].map(k => E.r6(r[k]));
    const a = [h]; pv.groups.forEach(g => { a.push([g.key, 'Tổng', ...v(g.total)]); g.kids.forEach(k => a.push([g.key, k.key, ...v(k)])); }); a.push(['Tổng cộng', '', ...v(pv.grand)]); return a;
  };
  const thAoa = () => [['Đợt vét bãi', 'Kho', 'Hình thức N/X', 'Nhập TT MT', 'Nhập TT BDMT', 'Nhập SX MT', 'Nhập SX BDMT', 'Tổng nhập MT', 'Tổng nhập BDMT', 'Xuất MT', 'Xuất BDMT', 'Chênh lệch MT', 'Chênh lệch BDMT']]
    .concat(E.thNxt(RP(), S.tieuHao).map(r => [r.dot, r.kho, r.hinhThuc, ...['nMT', 'nBD', 'sMT', 'sBD', 'tnMT', 'tnBD', 'xMT', 'xBD', 'clMT', 'clBD'].map(k => E.r6(r[k]))]));
  const nvAoa = () => { const m = byId(); return [['Mức', 'Loại', 'Phiếu', 'Ngày', 'Kho', 'Hình thức', 'Đợt', 'MT / KL gỗ', 'BDMT', 'Dòng Excel', 'Nhận xét', 'Đã xem xét']].concat(issues().map(i => { const p = m.get(i.id) || {}; const rv = S.reviewed[revKey(i)]; return [LV[i.level], RULES[i.rule] || i.rule, LOAI[p.loai] || '', p.ngay || '', p.kho || '', p.hinhThuc || '', p.dot || '', p.loai === 'SX' ? p.klGo : p.mt, p.loai && p.loai !== 'SX' ? E.effBdmt(p) : '', p.src ? p.src.row : '', i.msg, rv ? `${rv.at}: ${rv.note}` : '']; })); };
  let fname = `Kho_dam_keo_${todayISO()}`;
  if (what === 'bckk') { add('BCKK', pivAoa(E.bckk(RP(), S.tieuHao), 'Đợt', 'Kho'), [10, 10, ...Array(10).fill(15)]); fname = 'BCKK_' + todayISO(); }
  else if (what === 'nxt') { add('NXT_HTNX', pivAoa(E.nxtHT(RP(), S.tieuHao), 'Hình thức', 'Đợt'), [12, 10, ...Array(10).fill(15)]); fname = 'NXT_HTNX_' + todayISO(); }
  else if (what === 'th') { add('TH_NXT', thAoa(), [10, 10, 12, ...Array(10).fill(15)]); fname = 'TH_NXT_' + todayISO(); }
  else if (what === 'lk_cap') { add('Cap lien kho', lkCapAoa(lkCap()), [11, 10, 8, 14, 9, 12, 14, 9, 12, 14, 14, 18, 20, 70]); fname = 'Doi_chieu_lien_kho_' + todayISO(); }
  else if (what === 'lk_dt') { add('So voi doi tac', lkDtAoa(lkSoSanh()), [18, 11, 14, 12, 12, 14, 12, 12, 16, 70]); fname = 'So_sanh_doi_tac_' + todayISO(); }
  else if (what === 'nv') { add('Nghi van', nvAoa(), [11, 24, 10, 11, 8, 11, 8, 12, 12, 9, 90, 40]); fname = 'Dong_nghi_van_' + todayISO(); }
  else if (what === 'diff' && DC.res) {
    const r = DC.res, A = versionData(DC.a), B = versionData(DC.b);
    add('Tong quan', [['Chỉ tiêu', A.ten, B.ten, 'Chênh lệch'], ...[['Tổng nhập MT', 'tnMT'], ['Tổng nhập BDMT', 'tnBD'], ['Tổng xuất MT', 'xMT'], ['Tổng xuất BDMT', 'xBD'], ['Tồn MT', 'clMT'], ['Tồn BDMT', 'clBD']].map(([t, k]) => [t, E.r6(r.tA[k]), E.r6(r.tB[k]), E.r6(r.tB[k] - r.tA[k])]), [], ['Khớp tổng ảnh hưởng', r.khop ? 'Có' : 'Không']], [28, 22, 22, 16]);
    const lr = p => `${LOAI[p.loai]} ${p.ngay} ${p.kho} ${p.hinhThuc} đợt ${p.dot} ${E.r6(p.loai === 'SX' ? p.klGo : p.mt)}${p.src ? ` (dòng ${p.src.row})` : ''}`;
    add('Chi tiet', [['Loại thay đổi', 'Bản trước', 'Bản sau', 'Diễn giải', 'Ả/h nhập MT', 'Ả/h nhập BDMT', 'Ả/h xuất MT', 'Ả/h xuất BDMT']].concat(r.changes.map(c => [TYPE[c.type], c.a.map(lr).join('\n'), c.b.map(lr).join('\n'), c.note, E.r6(c.imp.nMT), E.r6(c.imp.nBD), E.r6(c.imp.xMT), E.r6(c.imp.xBD)])), [18, 55, 55, 60, 12, 12, 12, 12]);
    fname = `Doi_chieu_${todayISO()}`;
  } else {
    const sh = E.toSheetsAOA(RP(), S.tieuHao);
    add('NL_NHAPTT', sh.NL_NHAPTT, [11, 9, 10, 13, 14, 10, 12, 9, 10, 40]);
    add('NL_NHAPSX', sh.NL_NHAPSX, [11, 9, 12, 13, 10, 12, 9, 10, 40]);
    add('NL_XUATKHO', sh.NL_XUATKHO, [11, 9, 12, 10, 13, 14, 12, 9, 10, 40]);
    add('Nhaplieu_tieuhao', sh.Nhaplieu_tieuhao, [10, 14, 14]);
    add('BCKK', pivAoa(E.bckk(RP(), S.tieuHao), 'Đợt', 'Kho'));
    add('NXT_HTNX', pivAoa(E.nxtHT(RP(), S.tieuHao), 'Hình thức', 'Đợt'));
    add('TH_NXT', thAoa());
    add('Nghi van', nvAoa());
    if (S.canXe.length) add('Phieu can', [['Trạm cân', 'Số phiếu', 'Ngày ghi sổ', 'Ngày cân 1', 'Giờ cân 1', 'Ngày cân 2', 'Giờ cân 2', 'Biển số', 'Cân lần 1', 'Cân lần 2', 'KL hàng (kg)', 'Kiểu cân', 'Loại hàng', 'Khách hàng', 'Ghi vào', 'File nguồn', 'Số phiếu gốc']].concat(S.canXe.map(t => [t.tram, t.soPhieu, t.ngay, t.ngay1, t.gio1, t.ngay2, t.gio2, t.bienSo, t.can1, t.can2, t.kl, t.kieuCan, t.loaiHang, t.khachHang, t.boQua ? 'Bỏ qua' : canDest(t), t.src ? t.src.file : '', t.soPhieuGoc || ''])), [8, 9, 11, 11, 7, 11, 7, 11, 10, 10, 11, 14, 12, 16, 30, 30, 12]);
    add('Kiem ke', [['Ngày', 'Kho', 'BDMT', 'MT', 'Người kiểm kê', 'Diễn giải']].concat(S.kiemKe.map(k => [k.ngay, k.kho, k.bdmt, k.mt, k.nguoi, k.ghiChu])));
    const huy = S.phieu.filter(p => p.deleted);
    if (huy.length) add('Phieu da huy', [['Loại', 'Ngày', 'Đợt', 'Hình thức', 'Kho', 'MT / KL gỗ', 'BDMT', 'Lý do huỷ', 'Dòng Excel gốc']].concat(huy.map(p => [LOAI[p.loai], p.ngay, p.dot, p.hinhThuc, p.kho, p.loai === 'SX' ? p.klGo : p.mt, p.bdmt, p.deletedReason, p.src ? p.src.row : ''])));
  }
  writeXlsx(wb, fname + '.xlsx').then(p => { if (p) { log('XUAT_EXCEL', null, p); save(); } });
}
async function writeXlsx(wb, name) {
  if (!NATIVE) { XLSX.writeFile(wb, name); return name; }
  const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  try {
    const p = await window.native.saveFile({ defaultName: name, data: new Uint8Array(data), kind: 'xlsx' });
    if (p) toastAction(`Đã lưu ${p.split(/[\\/]/).pop()}`, 'Mở thư mục', () => window.native.reveal(p));
    return p;
  } catch (e) { toast('Không lưu được file: ' + e.message); return null; }
}
function toastAction(m, label, fn) {
  const d = document.createElement('div'); d.textContent = m + ' ';
  const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = label; b.style.cssText = 'margin-left:8px;background:transparent;color:inherit;border-color:currentColor'; b.onclick = fn; d.appendChild(b);
  $('#toast').appendChild(d); setTimeout(() => d.remove(), 7000);
}
// Gói sao lưu: trạng thái + file chứng thư (PDF) đính kèm phiếu, để khôi phục trên máy mới
async function backupPayload() {
  const bundle = { app: 'kho-dam-keo-hak', version: 2, savedAt: new Date().toISOString(), state: S };
  const rels = [...new Set(S.phieu.map(p => p.chungThuFile).filter(Boolean))];
  if (rels.length && NATIVE) {
    try { bundle.chungThu = await window.native.ctBundle(rels); }
    catch (e) { toast('Không đọc được file chứng thư đính kèm: ' + (e.message || e)); }
  }
  return bundle;
}
async function backup() {
  const payload = JSON.stringify(await backupPayload());
  if (NATIVE) {
    const p = await window.native.saveFile({ defaultName: `Sao_luu_kho_${todayISO()}.json`, data: payload, kind: 'json' });
    if (p) { log('SAO_LUU', null, p); save(); toastAction('Đã tạo file sao lưu.', 'Mở thư mục', () => window.native.reveal(p)); }
    return;
  }
  const blob = new Blob([payload], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Sao_luu_kho_${todayISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  log('SAO_LUU', null, a.download); save(); toast('Đã tạo file sao lưu.');
}

async function restore(file) {
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'kho-dam-keo-hak' || !j.state) throw new Error('không phải file sao lưu của ứng dụng này');
    const nCT = j.chungThu ? Object.keys(j.chungThu).length : 0;
    modal('Khôi phục dữ liệu', `<p>File sao lưu lúc ${esc(new Date(j.savedAt).toLocaleString('vi-VN'))}: ${j.state.phieu.length} phiếu, ${j.state.snapshots.length} bản chốt${nCT ? `, ${nCT} file chứng thư PDF` : ''}.</p><div class="msg warn">Toàn bộ dữ liệu hiện tại trên máy này sẽ bị thay thế.</div>`, [{ label: 'Huỷ' }, { label: 'Khôi phục', cls: 'pri', fn: () => {
      S = Object.assign({ phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, canXe: [], canMap: {} }, j.state);
      log('KHOI_PHUC_SAO_LUU', null, file.name); save(); applyTheme(); render(); toast('Đã khôi phục.');
      if (nCT && NATIVE) window.native.ctRestore(j.chungThu).then(n => toast(`Đã ghi ${n} file chứng thư PDF.`)).catch(e => toast('Không ghi được file chứng thư: ' + (e.message || e)));
    } }]);
  } catch (e) { toast('Không khôi phục được: ' + e.message); }
}

// ================= XUẤT / NHẬP PHIẾU MƯỢN GIỮA CÁC ĐƠN VỊ =================
// Đơn vị A xuất phiếu mượn / trả / trao đổi với một đối tác ra file; đối tác nhập file vào app của mình:
// A nhận (phiếu nhập) → đối tác xuất cho mượn; A trả / giao (phiếu xuất) → đối tác nhập. Số lượng và BDMT theo độ khô giao dịch của A.
const htMuonList = () => (S.danhMuc.hinhThuc || []).filter(h => ['MUON', 'TRAO_DOI'].includes(h.nhom));
function pmPhieuXuat(ht, tu, den) {
  return RP().filter(p => E.isActive(p) && !p.chenhCua && p.hinhThuc === ht && p.loai !== 'SX' && (!tu || p.ngay >= tu) && (!den || p.ngay <= den))
    .sort((a, b) => a.ngay.localeCompare(b.ngay) || String(a.soCT).localeCompare(String(b.soCT)))
    .map(p => { const bd = bdSoMuon(p); return { id: p.id, so: p.soCT || '', ngay: p.ngay, loai: p.loai, kho: p.kho, dot: p.dot, mt: p.mt, bdmt: bd, doKho: p.mt ? bd / p.mt : null, ghiChu: p.ghiChu || '' }; });
}
function xuatPhieuMuon() {
  const hs = htMuonList(); if (!hs.length) return toast('Chưa có hình thức mượn / trao đổi.');
  const d0 = (S.phieu.filter(p => !p.deleted && hs.some(h => h.ma === p.hinhThuc)).map(p => p.ngay).sort()[0]) || todayISO();
  modal('Xuất phiếu mượn cho đối tác', `<div class="form">
    <label for="pm_ht">Đối tác / hình thức</label><select id="pm_ht">${hs.map(h => { const dt = dtOfHt(h.ma); return `<option value="${esc(h.ma)}">${esc(dt ? dt.ma + ' – ' + dt.ten : h.ma)} (${esc(h.ma)})</option>`; }).join('')}</select>
    <label for="pm_tu">Từ ngày</label><input type="date" id="pm_tu" value="${d0}"><label for="pm_den">Đến ngày</label><input type="date" id="pm_den" value="${todayISO()}"></div>
    <div id="pm_xem" style="margin-top:10px"></div>
    <p class="muted">File gồm mọi phiếu mượn / trả của đối tác trong kỳ, BDMT theo độ khô giao dịch (đúng số trên sổ mượn). Gửi file cho đối tác; đối tác vào Sổ mượn → <b>Nhập phiếu mượn của đối tác</b>. Gửi lại file cùng kỳ thì phiếu đã nhập được cập nhật, không nhập trùng.</p>`,
    [{ label: 'Huỷ' }, { label: 'Xuất file', cls: 'pri', fn: async d => {
      const ht = d.querySelector('#pm_ht').value, tu = d.querySelector('#pm_tu').value, den = d.querySelector('#pm_den').value, dt = dtOfHt(ht), ps = pmPhieuXuat(ht, tu, den);
      if (!ps.length) { toast('Không có phiếu trong kỳ.'); return false; }
      const c = company(), data = JSON.stringify({ app: 'kho-dam-keo-hak', type: 'phieu-muon', version: 1, exportedAt: new Date().toISOString(), tu: { tat: c.tat || 'HAK', ten: c.ten || '' }, doiTac: dt ? { ma: dt.ma, ten: dt.ten } : { ma: ht }, hinhThuc: ht, kyTu: tu, kyDen: den, phieu: ps,
        tong: { nhan: ps.filter(p => p.loai === 'TT').reduce((a, p) => a + p.bdmt, 0), giao: ps.filter(p => p.loai === 'XK').reduce((a, p) => a + p.bdmt, 0) } });
      const name = `Phieu_muon_${c.tat || 'HAK'}_gui_${dt ? dt.ma : ht}_${tu}_${den}.json`.replace(/[^\w.\-]/g, '_');
      if (NATIVE) { const p = await window.native.saveFile({ defaultName: name, data, kind: 'json' }); if (p) toastAction(`Đã xuất ${ps.length} phiếu mượn.`, 'Mở thư mục', () => window.native.reveal(p)); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); }
      log('XUAT_PHIEU_MUON', null, `${ht} ${tu} → ${den}: ${ps.length} phiếu`); save();
    } }]);
  const xem = () => { const d = $('#dlg'), ps = pmPhieuXuat(d.querySelector('#pm_ht').value, d.querySelector('#pm_tu').value, d.querySelector('#pm_den').value);
    const n = ps.filter(p => p.loai === 'TT'), x = ps.filter(p => p.loai === 'XK'), s = a => a.reduce((t, p) => t + p.bdmt, 0);
    d.querySelector('#pm_xem').innerHTML = `<div class="kv"><span>Phiếu nhận (${n.length})</span><b>${f2(s(n))} BDMT</b><span>Phiếu trả / giao (${x.length})</span><b>${f2(s(x))} BDMT</b><span>Số dư trong kỳ</span><b>${f2(s(n) - s(x))} BDMT</b></div>`; };
  ['#pm_ht', '#pm_tu', '#pm_den'].forEach(i => { $('#dlg').querySelector(i).onchange = xem; }); xem();
}
// lô đang mở phù hợp với ngày: lô mở có ngày mở gần nhất trước ngày đó
const loTheoNgay = ngay => { const ls = (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG' && (l.ngayMo || '') <= ngay).sort((a, b) => (b.ngayMo || '').localeCompare(a.ngayMo || '')); return ls[0] ? ls[0].ma : ((S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG')[0] || {}).ma || ''; };
function nhapPhieuMuon() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => { const file = f.files[0]; if (!file) return; let j; try { j = JSON.parse(await file.text()); if (j.app !== 'kho-dam-keo-hak' || j.type !== 'phieu-muon') throw new Error('không phải file phiếu mượn của app'); } catch (e) { return toast('Không đọc được file: ' + e.message); } nhapPhieuMuonFile(j, file.name); };
  f.click();
}
function pmKeHoach(j, o) {
  // o: { ht, khoGiao, khoNhan: {khoNguon: khoDich}, boTuLap }
  const nguon = j.tu.tat, cu = new Map(S.phieu.filter(p => p.muonNguon && p.muonNguon.don === nguon && p.hinhThuc === o.ht).map(p => [p.muonNguon.id, p]));
  const out = { them: [], sua: [], xoa: [], bo: [], khoa: [] }, ids = new Set();
  j.phieu.forEach(s => {
    ids.add(s.id);
    const loai = s.loai === 'TT' ? 'XK' : 'TT', kho = loai === 'XK' ? o.khoGiao : (o.khoNhan[s.kho] || o.khoGiao), dk = s.mt ? s.bdmt / s.mt : null;
    const want = { loai, ngay: s.ngay, ky: E.kyOf(s.ngay), kho, mt: s.mt, doKho: dk, bdmt: s.bdmt, bdmtTay: true, doKhoTheo: 'TAY', hinhThuc: o.ht, doiTac: (dtOfHt(o.ht) || {}).ma };
    const p = cu.get(s.id);
    if (!p) { const dot = loTheoNgay(s.ngay); if (!dot || daKhoa(s.ngay) || loDong(dot)) { out.khoa.push(s); return; } out.them.push(Object.assign({ id: uid(loai), dot, trangThai: 'THUC_TE', deleted: false, ghiChu: `Theo phiếu ${nguon} ${s.so}${s.ghiChu ? ' – ' + s.ghiChu : ''}`, muonNguon: { don: nguon, id: s.id, so: s.so, kho: s.kho, file: o.file }, createdAt: nowStr(), createdBy: curUser(), version: 1 }, want)); return; }
    const doi = p.deleted || ['loai', 'ngay', 'kho', 'mt', 'bdmt'].some(k => (typeof want[k] === 'number' ? Math.abs((p[k] || 0) - want[k]) > 1e-6 : p[k] !== want[k]));
    if (!doi) return; if (daKhoa(p.ngay) || loDong(p.dot) || daKhoa(s.ngay)) { out.khoa.push(s); return; }
    out.sua.push({ p, want, s });
  });
  const trong = p => (!j.kyTu || p.ngay >= j.kyTu) && (!j.kyDen || p.ngay <= j.kyDen);
  cu.forEach((p, id) => { if (!ids.has(id) && !p.deleted && trong(p)) { if (daKhoa(p.ngay) || loDong(p.dot)) out.khoa.push(p); else out.xoa.push(p); } });
  if (o.boTuLap) S.phieu.filter(p => !p.deleted && !p.muonNguon && !p.chenhCua && p.hinhThuc === o.ht && trong(p)).forEach(p => { if (daKhoa(p.ngay) || loDong(p.dot)) out.khoa.push(p); else out.bo.push(p); });
  return out;
}
function nhapPhieuMuonFile(j, fname) {
  const hs = htMuonList(), tat = String(j.tu.tat || '').toUpperCase();
  const goiY = (hs.find(h => { const dt = dtOfHt(h.ma); return dt && (String(dt.ma).toUpperCase() === tat || new RegExp('\\b' + tat + '\\b', 'i').test(dt.ten || '')); }) || hs.find(h => /DN|HAK/i.test(h.ma)) || hs[0] || {}).ma;
  const khos = (S.danhMuc.kho || []).filter(k => k.active !== false), nm = cfg().khoNhaMay, khoNguon = [...new Set(j.phieu.filter(p => p.loai === 'XK').map(p => p.kho))];
  const kOpt = (cur, id) => `<select id="${id}">${khos.map(k => `<option value="${esc(k.ma)}" ${k.ma === cur ? 'selected' : ''}>${esc(k.ma)} – ${esc(k.ten)}</option>`).join('')}</select>`;
  const daDung = kn => { const q = S.phieu.filter(p => p.muonNguon && p.muonNguon.don === j.tu.tat && p.muonNguon.kho === kn && p.loai === 'TT').sort((x, y) => y.ngay.localeCompare(x.ngay))[0]; return q && q.kho; };
  const goiYNhan = kn => daDung(kn) || (khos.find(k => k.ma === kn) || khos.find(k => k.ma === String(kn).replace(/^HAK/, '')) || khos.find(k => k.vaiTro === 'TRUNG_CHUYEN') || { ma: nm }).ma;
  modal(`Nhập phiếu mượn của ${j.tu.tat}`, `<p>File <b>${esc(fname)}</b>: ${j.phieu.length} phiếu của <b>${esc(j.tu.ten || j.tu.tat)}</b> với đối tác ${esc(j.doiTac.ma)}, kỳ ${dVN(j.kyTu)} – ${dVN(j.kyDen)}. <b>${esc(j.tu.tat)}</b> nhận ${f2(j.tong.nhan)} BDMT, giao / trả ${f2(j.tong.giao)} BDMT.</p>
    <div class="form"><label for="pn_ht">Ghi vào hình thức (đối tác <b>${esc(j.tu.tat)}</b>)</label><select id="pn_ht">${hs.map(h => { const dt = dtOfHt(h.ma); return `<option value="${esc(h.ma)}" ${h.ma === goiY ? 'selected' : ''}>${esc(h.ma)}${dt ? ' – ' + esc(dt.ten) : ''}</option>`; }).join('')}</select>
    <label for="pn_kg">Kho xuất khi <b>${esc(j.tu.tat)}</b> nhận mượn</label>${kOpt(nm, 'pn_kg')}
    ${khoNguon.map((kn, i) => `<label for="pn_kn${i}">Kho nhập khi <b>${esc(j.tu.tat)}</b> trả tại ${esc(kn)}</label>${kOpt(goiYNhan(kn), 'pn_kn' + i)}`).join('')}
    <label></label><label><input type="checkbox" id="pn_bo"> Bỏ các phiếu mượn tự lập của đơn vị với đối tác này trong kỳ (thay bằng phiếu của <b>${esc(j.tu.tat)}</b>)</label></div>
    <div id="pn_xem" style="margin-top:10px"></div>`,
    [{ label: 'Huỷ' }, { label: 'Nhập phiếu', cls: 'pri', fn: d => {
      const o = doc(d), k = pmKeHoach(j, o); if (!k.them.length && !k.sua.length && !k.xoa.length && !k.bo.length) { toast('Không có thay đổi.'); return; }
      snapshotUndo();
      k.bo.forEach(p => { p.deleted = true; p.deletedReason = `Thay bằng phiếu mượn của ${j.tu.tat} (file ${fname})`; bump(p); });
      k.xoa.forEach(p => { p.deleted = true; p.deletedReason = `${j.tu.tat} đã bỏ phiếu ${p.muonNguon.so} (file ${fname})`; bump(p); });
      k.sua.forEach(({ p, want, s }) => { Object.assign(p, want, { deleted: false }); delete p.deletedReason; p.muonNguon.file = fname; if (s) p.muonNguon.kho = s.kho; bump(p); });
      k.them.forEach(p => S.phieu.push(p));
      log('NHAP_PHIEU_MUON', null, `${fname}: thêm ${k.them.length}, sửa ${k.sua.length}, bỏ ${k.xoa.length + k.bo.length}, không ghi được (khóa sổ / lô đóng) ${k.khoa.length}`);
      save(); render(); toast(`Đã nhập phiếu mượn của ${j.tu.tat}: thêm ${k.them.length}, sửa ${k.sua.length}, bỏ ${k.xoa.length + k.bo.length}.`);
    } }]);
  const doc = d => ({ ht: d.querySelector('#pn_ht').value, khoGiao: d.querySelector('#pn_kg').value, khoNhan: Object.fromEntries(khoNguon.map((kn, i) => [kn, d.querySelector('#pn_kn' + i).value])), boTuLap: d.querySelector('#pn_bo').checked, file: fname });
  const xem = () => { const d = $('#dlg'), o = doc(d), k = pmKeHoach(j, o);
    const sd = S.phieu.filter(p => p.hinhThuc === o.ht && !p.deleted && !p.chenhCua && (!j.kyTu || p.ngay >= j.kyTu) && (!j.kyDen || p.ngay <= j.kyDen)), boIds = new Set(k.bo.concat(k.xoa).map(p => p.id)), suaM = new Map(k.sua.map(x => [x.p.id, x.want]));
    const sau = sd.filter(p => !boIds.has(p.id)).map(p => Object.assign({}, p, suaM.get(p.id) || {})).concat(k.them).reduce((a, p) => a + (p.loai === 'TT' ? 1 : -1) * (p.muonNguon ? p.bdmt : bdSoMuon(RP().find(r => r.id === p.id) || p)), 0);
    d.querySelector('#pn_xem').innerHTML = `<div class="kv"><span>Thêm mới</span><b>${k.them.length} phiếu</b><span>Cập nhật theo file</span><b>${k.sua.length} phiếu</b><span>Bỏ (đối tác đã bỏ)</span><b>${k.xoa.length} phiếu</b><span>Bỏ phiếu tự lập</span><b>${k.bo.length} phiếu</b>
      <span>Số dư trong kỳ theo <b>${esc(j.tu.tat)}</b></span><b>${f2(j.tong.nhan - j.tong.giao)} BDMT (<b>${esc(j.tu.tat)}</b> ${j.tong.nhan - j.tong.giao >= 0 ? 'đang mượn' : 'cho mượn'})</b><span>Số dư trong kỳ trên sổ đơn vị sau khi nhập</span><b>${f2(sau)} BDMT ${Math.abs(sau + (j.tong.nhan - j.tong.giao)) < 0.05 ? '✓ khớp (ngược dấu)' : k.bo.length || !o.boTuLap && S.phieu.some(p => !p.deleted && !p.muonNguon && !p.chenhCua && p.hinhThuc === o.ht && (!j.kyTu || p.ngay >= j.kyTu) && (!j.kyDen || p.ngay <= j.kyDen)) ? '– chưa khớp: đơn vị còn phiếu mượn tự lập trong kỳ (tích ô Bỏ phiếu tự lập để thay bằng phiếu của đối tác)' : '– chưa khớp, xem phiếu không ghi được'}</b></div>
      ${k.khoa.length ? `<div class="msg warn">${k.khoa.length} phiếu thuộc kỳ đã khóa sổ / lô đã đóng nên không ghi được (VD ${esc(k.khoa[0].so || k.khoa[0].soCT || '')} ngày ${dVN(k.khoa[0].ngay)}). Mở khóa sổ hoặc mở lại lô rồi nhập lại file.</div>` : ''}`; };
  ['#pn_ht', '#pn_kg', '#pn_bo'].concat(khoNguon.map((_, i) => '#pn_kn' + i)).forEach(i => { $('#dlg').querySelector(i).onchange = xem; }); xem();
}

// ================= LƯU TRỮ THEO LÔ / NĂM =================
// Lô đã đóng + kỳ đã khóa sổ → chuyển toàn bộ phiếu, phiếu cân, bản chốt cũ sang tệp LuuTru/…sqlite.
// Dữ liệu đang dùng giữ: tồn đầu lô sau, tổng theo tháng của lô (để kiểm tra tồn kho / đối soát vẫn đủ), số dư mượn chốt bằng phiếu bù trừ.
const LT_DK = ['doKho', 'bdmt', 'bdmtTay', 'doKhoTheo'];
const ltTat = () => String(company().tat || 'HAK').replace(/[^A-Za-z0-9]/g, '') || 'HAK';
const ltTenLo = ma => `LuuTru_${ltTat()}_lo_${String(ma).replace(/[^A-Za-z0-9.-]/g, '_')}.sqlite`;
function ltNote(r) {
  if (!(S.luuTru || []).length || !['nxt-kho', 'so-nhat-ky', 'bao-cao', 'tra-cuu', 'pivot', 'phieu', 'khoi', 'tk-do-kho'].includes(r)) return '';
  const ls = S.luuTru.slice().sort((a, b) => a.ngayDong.localeCompare(b.ngayDong));
  return `<div class="msg" style="margin-bottom:12px">Lô ${ls.map(e => `<b>${esc(e.lo)}</b>`).join(', ')} (đến ${dVN(ls[ls.length - 1].ngayDong)}) đã chuyển vào tệp lưu trữ – màn hình này chỉ có số liệu đang dùng. Xem chi tiết lô cũ: <a href="#cai-dat">Cài đặt & sao lưu → Lưu trữ</a>.</div>`;
}
// cần cố định độ khô khi tách lô: phiếu tự tính (bình quân, theo xuất) và nhập sản xuất chưa có mẫu / độ khô
const ltCanCoDinh = p => (p.loai === 'SX' ? p.mauDN == null && p.mauDH == null && p.doKho == null : (p.doKhoTheo && p.doKhoTheo !== 'TAY') || p.bdmt == null);
function ltCoDinh(p, r) { // trả bản sao đã cố định theo kết quả tính r, giữ giá trị gốc ở _goc
  const q = JSON.parse(JSON.stringify(p)); if (!r || !ltCanCoDinh(p)) return q;
  q._goc = {}; LT_DK.forEach(k => (q._goc[k] = p[k] === undefined ? null : p[k]));
  if (p.loai === 'SX') q.doKho = r.doKho; else { q.doKho = r.doKho; q.bdmt = E.effBdmt(r); q.bdmtTay = true; q.doKhoTheo = 'TAY'; }
  return q;
}
function ltBoCoDinh(p) { if (!p._goc) return p; LT_DK.forEach(k => { if (p._goc[k] == null) delete p[k]; else p[k] = p._goc[k]; }); delete p._goc; return p; }
// tổng theo tháng của một nhóm phiếu đã tính (dùng cho kiểm tra tồn kho và đối soát nhanh)
function ltTongThang(R, PM, tieuHao) {
  const thm = E.thMap(tieuHao || S.tieuHao), out = {};
  const daDaoLT = new Set(R.filter(p => p.nguon === 'DAO' && p.daoCua && E.isActive(p)).map(p => p.daoCua)); // phiếu đã đảo: ra ngoài tính theo ghi sổ để triệt tiêu với phiếu đảo
  R.filter(E.isActive).forEach(p => {
    const c = E.calc(p, thm), v = (c.nBD + c.sBD) - c.xBD, m = p.ngay.slice(0, 7);
    const o = out[m] || (out[m] = { so: 0, vao: 0, ra: 0, raGhi: 0, g: {}, d: {}, muon: {}, nMT: 0, nBD: 0, xMT: 0, xBD: 0, k: {} });
    const ok = o.k[p.kho || ''] || (o.k[p.kho || ''] = { so: 0, vao: 0, ra: 0, nMT: 0, nBD: 0, xMT: 0, xBD: 0, kql: 0, hhc: 0 }); // tách theo kho để So sánh nhiều năm lọc được kho
    o.so += v; o.nMT += c.nMT + c.sMT; o.nBD += c.nBD + c.sBD; o.xMT += c.xMT; o.xBD += c.xBD;
    ok.so += v; ok.nMT += c.nMT + c.sMT; ok.nBD += c.nBD + c.sBD; ok.xMT += c.xMT; ok.xBD += c.xBD;
    const k = nhomBT(p); o.g[k] = (o.g[k] || 0) + v;
    if (k === 'NGOAI') { if (p.loai === 'XK') { const ra = !(p.nguon === 'DAO' || daDaoLT.has(p.id)) && p.dkThucTe != null && !p.dkTraTheoXuat ? (p.mt || 0) * p.dkThucTe : c.xBD; o.ra += ra; ok.ra += ra; o.raGhi += c.xBD; } else { o.vao += v; ok.vao += v; } }
    const [dk, mk] = loaiDS(p, PM); if (dk) o.d[dk] = (o.d[dk] || 0) + v; if (dk === 'kql' || dk === 'hhc') ok[dk] += v; if (dk && mk) o.muon[mk] = (o.muon[mk] || 0) + v;
  });
  return out;
}
function ltKiemTra(ma) {
  const lo = loOf(ma), loi = [], canhBao = [];
  if (XEM_LT) loi.push('Đang xem tệp lưu trữ.');
  if (!lo || lo.trangThai !== 'DONG' || !lo.kiemKe) loi.push(`Lô ${ma} chưa đóng (phải kiểm kê và đóng lô trước).`);
  if (lo && lo.luuTru) loi.push(`Lô ${ma} đã lưu trữ ở tệp ${lo.luuTru.file}.`);
  if (loi.length) return { loi, canhBao };
  const ngayDong = lo.kiemKe.ngay || lo.ngayDong;
  const L = S.phieu.filter(p => p.dot === ma), idL = new Set(L.map(p => p.id)), conLai = S.phieu.filter(p => !idL.has(p.id)), idR = new Set(conLai.map(p => p.id));
  E.dcamKiemLuuTru(S.phieu, idL).forEach(m => loi.push(m)); // chứng từ điều chỉnh âm kho dùng chung mã chứng từ, hai vế có thể ở hai lô: không tách riêng
  const sau = L.filter(p => !p.deleted && p.ngay > ngayDong); if (sau.length) loi.push(`${sau.length} phiếu của lô có ngày sau ngày đóng lô ${dVN(ngayDong)} (VD ${sau[0].soCT || sau[0].id}).`);
  // liên kết chéo giữa lô và phần còn lại (trừ cặp chuyển tồn → tồn đầu lô sau)
  const refs = p => { const o = []; Object.entries(p).forEach(([k, v]) => { if (k === 'id') return; (Array.isArray(v) ? v : [v]).forEach(x => { if (typeof x === 'string') o.push([k, x]); }); }); return o; };
  const cheo = [];
  S.phieu.filter(p => !p.deleted).forEach(p => { const trong = idL.has(p.id); refs(p).forEach(([k, x]) => {
    if (trong ? !idR.has(x) : !idL.has(x)) return; const q = S.phieu.find(z => z.id === x); if (!q || q.deleted) return;
    const tonDau = z => z.nguon === 'TON_DAU' || z.hinhThuc === 'TON_DAU' || z.hinhThuc === 'CHUYEN_LO';
    if (k === 'pairId' && tonDau(p) && tonDau(q)) return;
    cheo.push(`${p.soCT || p.id} (lô ${p.dot}) liên kết ${k} với ${q.soCT || q.id} (lô ${q.dot})`); }); });
  if (cheo.length) loi.push(`Có ${cheo.length} liên kết giữa phiếu của lô và phiếu lô khác – không tách được: ${cheo.slice(0, 5).join('; ')}${cheo.length > 5 ? '…' : ''}`);
  // tính thử: phần còn lại phải giữ nguyên số liệu
  const R0 = RS().list, M0 = new Map(R0.map(r => [r.id, r]));
  const dongBang = [], conLai2 = conLai.map(p => { if (p.ngay <= ngayDong && !p.deleted && ltCanCoDinh(p)) { dongBang.push(p.id); return ltCoDinh(p, M0.get(p.id)); } return p; });
  const R1 = E.resolve(conLai2, S.tieuHao, cfg()).list, thm = E.thMap(S.tieuHao), doi = [];
  R1.filter(E.isActive).forEach(r => { const a = M0.get(r.id); if (!a) return; const ca = E.calc(a, thm), cb = E.calc(r, thm);
    if (['nMT', 'nBD', 'sMT', 'sBD', 'xMT', 'xBD'].some(k => Math.abs((ca[k] || 0) - (cb[k] || 0)) > 1e-6)) doi.push(r); });
  if (doi.length) loi.push(`${doi.length} phiếu còn lại sẽ đổi số liệu nếu tách lô (VD ${doi.slice(0, 3).map(r => `${r.soCT || r.id} ngày ${dVN(r.ngay)}`).join(', ')}) – không tách được.`);
  const bt = kiemTraBaoToan(); if (Math.abs(bt.lech) >= 0.05) loi.push(`Kiểm tra tồn kho đang lệch ${f2(bt.lech)} BDMT – xử lý ở Kiểm soát → Kiểm tra tồn kho trước.`);
  if (!daKhoa(ngayDong)) canhBao.push(`Kỳ chưa khóa sổ đến ${dVN(ngayDong)} – phần mềm sẽ khóa sổ đến ngày đóng lô khi lưu trữ.`);
  const PM = new Map(R0.map(r => [r.id, r])), RL = R0.filter(r => idL.has(r.id));
  const thang = ltTongThang(RL, PM);
  const canXe = (S.canXe || []).filter(t => (t.phieuIds || []).length && t.phieuIds.every(i => idL.has(i)));
  const snaps = (S.snapshots || []).slice(0, Math.max(0, (S.snapshots || []).length - 1));
  // số dư mượn / trao đổi: phiếu của lô chưa nằm trong phiếu bù trừ nào → lập phiếu bù trừ tự động đến ngày đóng lô
  const daBT = new Set((S.buTruMuon || []).flatMap(b => b.phieuIds || []));
  const htMuon = [...new Set(RL.filter(p => E.isActive(p) && !daBT.has(p.id)).map(p => (p.chenhCua ? (PM.get(p.chenhCua) || {}).hinhThuc : p.hinhThuc)).filter(h => ['MUON', 'TRAO_DOI'].includes(nhomHT(h))))];
  return { loi, canhBao, lo, ngayDong, L, idL, conLai2, dongBang, thang, canXe, snaps, htMuon, R0 };
}
async function luuTruLo(ma) {
  if (!NATIVE || !window.native.archiveWrite) return toast('Lưu trữ chỉ dùng trong ứng dụng cài trên máy.');
  const k = ltKiemTra(ma);
  const tong = Object.values(k.thang || {}).reduce((a, c) => { a.nMT += c.nMT; a.nBD += c.nBD; a.xMT += c.xMT; a.xBD += c.xBD; return a; }, { nMT: 0, nBD: 0, xMT: 0, xBD: 0 });
  const body = k.loi.length ? `<div class="msg err">${k.loi.map(esc).join('<br>')}</div>` : `
    <p>Chuyển lô <b>${esc(ma)}</b> (đóng ngày ${dVN(k.ngayDong)}) vào tệp <b>LuuTru\\${esc(ltTenLo(ma))}</b>:</p>
    <div class="kv"><span>Phiếu của lô (kể cả phiếu đã xóa)</span><b>${k.L.length}</b><span>Phiếu cân từng xe</span><b>${k.canXe.length}</b><span>Bản chốt dữ liệu cũ (giữ lại bản mới nhất)</span><b>${k.snaps.length}</b>
    <span>Nhập trong lô</span><b>${f2(tong.nMT)} MT · ${f2(tong.nBD)} BDMT</b><span>Xuất trong lô</span><b>${f2(tong.xMT)} MT · ${f2(tong.xBD)} BDMT</b>
    <span>Phiếu lô sau cố định độ khô (đã khóa sổ)</span><b>${k.dongBang.length}</b><span>Phiếu bù trừ mượn tự lập đến ngày đóng lô</span><b>${k.htMuon.length ? k.htMuon.join(', ') : 'không cần'}</b></div>
    ${k.canhBao.map(c => `<div class="msg warn">${esc(c)}</div>`).join('')}
    <p class="muted">Dữ liệu đang dùng giữ: tồn đầu lô sau, tổng theo tháng của lô (Kiểm tra tồn kho, Đối soát nhanh vẫn đủ số), số dư mượn. Trước khi tách, phần mềm lưu ngay một bản sao lưu đầy đủ và đối chiếu tệp lưu trữ. Xem lại lô: Cài đặt & sao lưu → Lưu trữ → Xem; cần sửa thì Khôi phục lô.</p>`;
  modal('Lưu trữ lô ' + ma, body, k.loi.length ? [{ label: 'Đóng' }] : [{ label: 'Huỷ' }, { label: 'Lưu trữ lô', cls: 'pri', fn: async () => { await thucHienLuuTru(ma); } }]);
}
async function thucHienLuuTru(ma, quiet) { // quiet: dùng khi lưu trữ cả năm – không hiện hộp thoại từng lô, trả { ok, msg }
  const k = ltKiemTra(ma); if (k.loi.length) { if (!quiet) toast(k.loi[0]); return { ok: false, msg: k.loi[0] }; }
  const truoc = kiemTraBaoToan(), dsTruoc = doiSoatNhanh();
  try {
    dirty = true; await saveNow(); await window.native.backupNow();
    const M0 = new Map(k.R0.map(r => [r.id, r])), at = nowStr(), name = ltTenLo(ma);
    const info = { lo: ma, ngayDong: k.ngayDong, at, nguoi: curUser(), nPhieu: k.L.length, nCan: k.canXe.length, nSnap: k.snaps.length, kiemKe: k.lo.kiemKe };
    const st = { phieu: k.L.map(p => ltCoDinh(p, M0.get(p.id))), canXe: k.canXe, snapshots: k.snaps, tieuHao: (S.tieuHao || []).filter(t => t.dot === ma), kiemKe: [], log: [{ at, action: 'LUU_TRU_LO', id: null, detail: `Lưu trữ lô ${ma}: ${k.L.length} phiếu` }],
      cfg: S.cfg, company: S.company, danhMuc: S.danhMuc, users: S.users, buTruMuon: S.buTruMuon, khoaSo: { den: '9999-12-31', lichSu: [] }, luuTruInfo: [info] };
    const r = await window.native.archiveWrite({ name, state: JSON.parse(JSON.stringify(st)) });
    if (!r || r.check.phieu !== k.L.length || r.check.canXe !== k.canXe.length) throw new Error('Đối chiếu tệp lưu trữ không khớp.');
    snapshotUndo();
    if (!daKhoa(k.ngayDong)) { const ks = S.khoaSo || { den: '', lichSu: [] }; ks.lichSu = ks.lichSu || []; ks.lichSu.push({ loai: 'KHOA', tu: ks.den || '', den: k.ngayDong, nguoi: curUser(), luc: at, ghiChu: 'Khóa khi lưu trữ lô ' + ma }); ks.den = k.ngayDong; S.khoaSo = ks; }
    // phiếu bù trừ mượn đến ngày đóng lô (giữ số dư khi phiếu của lô rời dữ liệu đang dùng)
    const btIds = []; S.buTruMuon = S.buTruMuon || [];
    k.htMuon.forEach(ht => { const d = smData(ht, k.ngayDong), dt = dtOfHt(ht); if (!d.moi.length) return;
      const bt = { id: uid('BT'), ht, doiTac: dt ? dt.ma : '', tu: d.moi[0].ngay, den: k.ngayDong, dauKy: d.dau, nhMT: d.nhMT, nhBD: d.nhBD, trMT: d.trMT, trBD: d.trBD, cuoiKy: d.cuoi, soDoiTac: null, ghiChu: 'Tự lập khi lưu trữ lô ' + ma, phieuIds: d.moi.map(p => p.id), nguoi: curUser(), luc: at, tuDongLT: ma };
      S.buTruMuon.push(bt); btIds.push(bt.id); });
    const giu = new Set(k.conLai2.map(p => p.id)); S.phieu = k.conLai2;
    const canIds = new Set(k.canXe.map(t => t.id)); S.canXe = (S.canXe || []).filter(t => !canIds.has(t.id));
    const snapIds = new Set(k.snaps.map(s => s.id)); S.snapshots = (S.snapshots || []).filter(s => !snapIds.has(s.id));
    k.lo.luuTru = { file: name, at, nguoi: curUser(), nPhieu: k.L.length };
    S.luuTru = (S.luuTru || []).concat([Object.assign({}, info, { file: name, thang: k.thang, dongBang: k.dongBang, btIds, snapIds: [...snapIds] })]);
    log('LUU_TRU_LO', null, `Lưu trữ lô ${ma} → ${name}: ${k.L.length} phiếu, ${k.canXe.length} phiếu cân, ${k.snaps.length} bản chốt; cố định độ khô ${k.dongBang.length} phiếu; ${btIds.length} phiếu bù trừ tự lập; còn ${giu.size} phiếu`);
    save(); await saveNow();
    const tvSau = E.dcamToanVen(S.phieu), tvLt = E.dcamToanVen(st.phieu), sau = kiemTraBaoToan(), ok = !tvSau.length && !tvLt.length && Math.abs(sau.so - truoc.so) < 0.01 && Math.abs(sau.lech - truoc.lech) < 0.01; // + toàn vẹn chứng từ điều chỉnh âm kho ở dữ liệu đang dùng và tệp lưu trữ
    render();
    if (quiet) return { ok, msg: ok ? '' : 'Kiểm tra sau khi tách không khớp (tồn theo sổ ' + f2(truoc.so) + ' → ' + f2(sau.so) + ').' };
    modal('Đã lưu trữ lô ' + ma, `<div class="msg ${ok ? 'ok' : 'err'}">${ok ? '✓ Kiểm tra sau khi tách khớp' : '✗ Kiểm tra sau khi tách KHÔNG khớp – hãy Khôi phục lô và báo lại'}: tồn theo sổ ${f2(truoc.so)} → ${f2(sau.so)} BDMT; lệch bảo toàn ${f2(truoc.lech)} → ${f2(sau.lech)}.</div>
      <p>Tệp: <b>LuuTru\\${esc(name)}</b> (${(r.size / 1048576).toFixed(2)} MB, ${r.check.phieu} phiếu). Dữ liệu đang dùng còn ${S.phieu.length} phiếu.</p>`);
    void dsTruoc;
    return { ok, msg: '' };
  } catch (e) { if (!quiet) toast('Không lưu trữ được: ' + e.message); return { ok: false, msg: e.message }; }
}
// Lưu trữ cả năm: lần lượt các lô đã đóng trong năm chưa lưu trữ (theo ngày đóng), dừng ở lô đầu tiên không tách được, rồi gộp thành tệp năm
const ltLoNam = nam => (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG' && !l.luuTru && l.kiemKe && String(l.kiemKe.ngay || l.ngayDong || '').slice(0, 4) === nam)
  .sort((a, b) => String(a.kiemKe.ngay || a.ngayDong).localeCompare(String(b.kiemKe.ngay || b.ngayDong)));
function luuTruNam(nam) {
  if (!NATIVE || !window.native.archiveWrite) return toast('Lưu trữ chỉ dùng trong ứng dụng cài trên máy.');
  if (XEM_LT) return toast('Đang xem tệp lưu trữ.');
  const ds = ltLoNam(nam); if (!ds.length) return toast(`Năm ${nam} không có lô đã đóng nào chưa lưu trữ.`);
  const kt = ds.map(l => ({ l, k: ltKiemTra(l.ma) }));
  modal('Lưu trữ cả năm ' + nam, `<p>Lần lượt lưu trữ ${ds.length} lô đã đóng trong năm ${esc(nam)}, rồi gộp thành <b>LuuTru\\${esc(`LuuTru_${ltTat()}_${nam}.sqlite`)}</b>. Mỗi lô tự sao lưu trước khi tách; gặp lô không tách được thì dừng, các lô đã tách vẫn giữ.</p>
    <div class="tw"><table class="g compact nostick"><thead><tr><th>Lô</th><th>Đóng</th><th>Kiểm tra sơ bộ</th></tr></thead><tbody>${kt.map(({ l, k }) => `<tr><td><b>${esc(l.ma)}</b></td><td>${dVN(l.kiemKe.ngay || l.ngayDong)}</td><td>${k.loi.length ? `<span class="neg">${esc(k.loi[0])}</span>` : 'Tách được'}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">Kiểm tra sơ bộ tính cho từng lô độc lập; kiểm tra lại đầy đủ trước khi tách từng lô.</p>`,
  [{ label: 'Huỷ' }, { label: 'Lưu trữ cả năm', cls: 'pri', fn: async () => {
    const okLo = [], loi = [];
    for (const l of ds) { const r = await thucHienLuuTru(l.ma, true); if (r.ok) okLo.push(l.ma); else { loi.push(`${l.ma}: ${r.msg}`); break; } }
    let gop = '';
    if (okLo.length && !loi.length) { await gopNam(nam); gop = ` Đã gộp thành LuuTru_${ltTat()}_${nam}.sqlite.`; }
    render();
    modal('Lưu trữ cả năm ' + nam, `<div class="msg ${loi.length ? 'warn' : 'ok'}">Đã lưu trữ ${okLo.length}/${ds.length} lô${okLo.length ? ': ' + okLo.map(esc).join(', ') : ''}.${gop}</div>${loi.length ? `<div class="msg err">Dừng ở ${loi.map(esc).join('<br>')}<br>Xử lý lô này rồi bấm lại để tiếp tục các lô còn lại.</div>` : ''}`, [{ label: 'Đóng' }]);
  } }]);
}
async function khoiPhucLo(ma) {
  const e = (S.luuTru || []).find(x => x.lo === ma); if (!e) return;
  const r0 = await confirmReason('Khôi phục lô ' + ma, `Đưa ${e.nPhieu} phiếu của lô từ tệp ${e.file} trở lại dữ liệu đang dùng (lô vẫn ở trạng thái đã đóng; muốn sửa thì Mở lại lô sau đó). Lý do:`); if (!r0) return;
  try {
    const st = await window.native.archiveRead(e.file);
    const L = (st.phieu || []).filter(p => p.dot === ma).map(ltBoCoDinh), have = new Set(S.phieu.map(p => p.id));
    const trung = L.filter(p => have.has(p.id)); if (trung.length) throw new Error(`${trung.length} phiếu trùng mã với dữ liệu đang dùng.`);
    const idL = new Set(L.map(p => p.id)), canHave = new Set((S.canXe || []).map(t => t.id)), snapHave = new Set((S.snapshots || []).map(s => s.id)), snapIds = new Set(e.snapIds || []);
    { const tv = E.dcamToanVen(S.phieu.concat(L)); if (tv.length) throw new Error('chứng từ điều chỉnh âm kho không toàn vẹn sau khôi phục (' + tv.slice(0, 2).map(x => x.msg).join('; ') + ') – chưa đổi dữ liệu.'); }
    snapshotUndo();
    S.phieu = S.phieu.map(p => ((e.dongBang || []).includes(p.id) && p._goc ? ltBoCoDinh(p) : p)).concat(L);
    S.canXe = (S.canXe || []).concat((st.canXe || []).filter(t => !canHave.has(t.id) && (t.phieuIds || []).some(i => idL.has(i))));
    S.snapshots = (st.snapshots || []).filter(s => snapIds.has(s.id) && !snapHave.has(s.id)).concat(S.snapshots || []);
    S.luuTru = S.luuTru.filter(x => x !== e); const lo = loOf(ma); if (lo) delete lo.luuTru;
    await window.native.archiveRemoveLo({ name: e.file, lo: ma });
    log('KHOI_PHUC_LO', null, `Khôi phục lô ${ma} từ ${e.file}: ${L.length} phiếu – ${r0}`);
    save(); await saveNow(); render(); toast(`Đã khôi phục lô ${ma}: ${L.length} phiếu.`);
  } catch (x) { toast('Không khôi phục được: ' + x.message); }
}
async function xemLuuTru(file) {
  try {
    dirty = true; await saveNow();
    const st = await window.native.archiveRead(file);
    const md = { phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, canXe: [], canMap: {}, buTruMuon: [], luuTru: [], xacNhanMuon: {}, canDoiKhop: [], pivotViews: [] };
    Object.keys(md).forEach(k => { if (st[k] == null) st[k] = md[k]; });
    if (!st.danhMuc) st.danhMuc = JSON.parse(JSON.stringify(S.danhMuc)); if (!st.company) st.company = S.company;
    XEM_LT = { file, giu: S };
    S = Object.assign({}, st, { theme: XEM_LT.giu.theme, users: XEM_LT.giu.users, currentUser: XEM_LT.giu.currentUser, luuTru: [] });
    dataVer++; resolvedCache = null; issuesCache = null; location.hash = 'tong-quan'; render();
  } catch (e) { if (XEM_LT) { S = XEM_LT.giu; XEM_LT = null; dataVer++; resolvedCache = null; issuesCache = null; render(); } toast('Không mở được tệp lưu trữ: ' + e.message); }
}
function thoatXemLT() { if (!XEM_LT) return; S = XEM_LT.giu; XEM_LT = null; dataVer++; resolvedCache = null; issuesCache = null; location.hash = 'cai-dat'; render(); }
async function gopNam(nam) {
  const ds = (S.luuTru || []).filter(e => e.ngayDong.slice(0, 4) === nam && /_lo_/.test(e.file)); if (!ds.length) return;
  const target = `LuuTru_${ltTat()}_${nam}.sqlite`;
  try {
    const r = await window.native.archiveMerge({ names: [...new Set(ds.map(e => e.file))], target });
    ds.forEach(e => { e.file = target; const lo = loOf(e.lo); if (lo && lo.luuTru) lo.luuTru.file = target; });
    log('GOP_LUU_TRU', null, `Gộp ${ds.length} lô năm ${nam} → ${target} (${r.check.phieu} phiếu)`); save(); await saveNow(); render(); toast(`Đã gộp ${ds.length} lô vào ${target}.`);
  } catch (e) { toast('Không gộp được: ' + e.message); }
}
// Lô lưu trữ từ bản cũ chưa có số theo kho: đọc lại tệp lưu trữ, tính lại tổng theo tháng và chỉ ghi khi khớp số đã lưu
const ltThieuKho = () => (XEM_LT ? [] : S.luuTru || []).filter(e => Object.values(e.thang || {}).some(o => !o.k || Object.values(o.k).some(z => z.hhc === undefined)));
function ltTachKho(st, e) {
  const L = (st.phieu || []).filter(p => p.dot === e.lo), R = E.resolve(L, st.tieuHao || [], Object.assign({}, cfg(), st.cfg || {})).list;
  const moi = ltTongThang(R, new Map(R.map(r => [r.id, r])), st.tieuHao || []), cu = e.thang || {}, F = ['so', 'vao', 'ra', 'nMT', 'nBD', 'xMT', 'xBD'];
  const ms = [...new Set(Object.keys(cu).concat(Object.keys(moi)))];
  for (const m of ms) {
    const a = cu[m] || {}, b = moi[m] || {}, f = F.find(x => Math.abs((+a[x] || 0) - (+b[x] || 0)) > 0.01);
    if (f) return { ok: false, why: `tháng ${m}: ${f} đã lưu ${f2(+a[f] || 0)} ≠ tính lại ${f2(+b[f] || 0)}` };
  }
  const out = {}; ms.forEach(m => { out[m] = Object.assign({}, cu[m], { k: moi[m] ? moi[m].k : {} }); });
  return { ok: true, thang: out };
}
async function ltBoSungKho() {
  const ds = ltThieuKho(), done = [], loi = [], docs = new Map();
  for (const e of ds) {
    try {
      if (!docs.has(e.file)) docs.set(e.file, await window.native.archiveRead(e.file));
      const r = ltTachKho(docs.get(e.file), e);
      if (r.ok) { e.thang = r.thang; done.push(e.lo); } else loi.push(`${e.lo}: ${r.why}`);
    } catch (x) { loi.push(`${e.lo}: ${x.message}`); }
  }
  if (done.length) { log('LT_TACH_KHO', null, `Bổ sung số theo kho cho lô ${done.join(', ')}`); save(); await saveNow(); }
  render();
  if (loi.length) modal('Chưa bổ sung được một số lô', `<div class="msg warn">${loi.map(esc).join('<br>')}</div><p class="muted">Các lô này giữ nguyên, số tính lại không khớp số đã lưu nên không ghi đè. ${done.length ? `Đã bổ sung ${done.length} lô.` : ''}</p>`, [{ label: 'Đóng' }]);
  else toast(`Đã bổ sung số theo kho cho ${done.length} lô.`);
}
function ltPanel() {
  if (XEM_LT) return `<div class="panel"><header><h2>Lưu trữ</h2></header><div class="pad"><div class="msg warn">Đang xem tệp ${esc(XEM_LT.file)}.</div><button class="btn pri" id="lt_thoat2">Thoát xem lưu trữ</button></div></div>`;
  const ls = (S.luuTru || []).slice().sort((a, b) => a.ngayDong.localeCompare(b.ngayDong));
  const nams = [...new Set(ls.filter(e => /_lo_/.test(e.file)).map(e => e.ngayDong.slice(0, 4)))];
  const choLT = (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG' && !l.luuTru);
  return `<div class="panel"><header><h2>Lưu trữ theo lô / năm</h2><span class="hint">Tách lô đã đóng ra tệp riêng để dữ liệu đang dùng luôn gọn và nhanh</span>
    ${NATIVE ? '<button class="btn sm" id="lt_dir">Mở thư mục lưu trữ</button>' : ''}</header>
    <div class="pad muted" style="font-size:12.5px">Lưu trữ ở <a href="#dong-lo">Kiểm kê & đóng lô</a> → bảng Lô đã đóng → <b>Lưu trữ lô</b> (lô phải đã đóng; phần mềm tự khóa sổ đến ngày đóng lô, tự sao lưu trước khi tách). Cuối năm bấm <b>Gộp năm</b> để gộp các tệp lô thành một tệp năm. Tệp lưu trữ nằm trong thư mục dữ liệu\\LuuTru – khi sao lưu sang máy khác nhớ chép cả thư mục này.</div>
    <div class="tw"><table class="g compact"><thead><tr><th>Lô</th><th>Đóng</th><th>Tệp lưu trữ</th><th>Lưu lúc</th><th class="num">Phiếu</th><th class="num">Phiếu cân</th><th></th></tr></thead><tbody>
    ${ls.map(e => `<tr><td><b>${esc(e.lo)}</b></td><td>${dVN(e.ngayDong)}</td><td>${esc(e.file)}</td><td>${esc(e.at)}<br><span class="muted">${esc(e.nguoi || '')}</span></td><td class="num">${e.nPhieu}</td><td class="num">${e.nCan}</td>
      <td style="white-space:nowrap">${NATIVE ? `<button class="btn sm pri" data-ltxem="${esc(e.file)}">Xem</button> <button class="btn sm" data-ltkp="${esc(e.lo)}">Khôi phục lô</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Chưa lưu trữ lô nào.</td></tr>'}
    </tbody></table></div>
    <div class="pad">${nams.map(n => `<button class="btn sm" data-ltgop="${n}">Gộp các tệp lô năm ${n} thành LuuTru_${esc(ltTat())}_${n}.sqlite</button> `).join('')}
    ${NATIVE ? [...new Set(choLT.map(l => String((l.kiemKe && l.kiemKe.ngay) || l.ngayDong || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))].sort().map(y => `<button class="btn sm pri" data-ltnam="${y}">Lưu trữ cả năm ${y}</button> `).join('') : ''}
    ${choLT.length ? `<span class="muted">Lô đã đóng chưa lưu trữ: ${choLT.map(l => `<a href="#dong-lo">${esc(l.ma)}</a>`).join(', ')}</span>` : ''}</div></div>`;
}
function ltBind() {
  { const b = $('#lt_thoat2'); if (b) b.onclick = thoatXemLT; }
  { const b = $('#lt_dir'); if (b) b.onclick = () => window.native.archiveOpenDir(); }
  document.querySelectorAll('[data-ltxem]').forEach(b => b.onclick = () => xemLuuTru(b.dataset.ltxem));
  document.querySelectorAll('[data-ltkp]').forEach(b => b.onclick = () => khoiPhucLo(b.dataset.ltkp));
  document.querySelectorAll('[data-ltnam]').forEach(b => b.onclick = () => luuTruNam(b.dataset.ltnam));
  document.querySelectorAll('[data-ltgop]').forEach(b => b.onclick = () => gopNam(b.dataset.ltgop));
  document.querySelectorAll('[data-ltlo]').forEach(b => b.onclick = () => luuTruLo(b.dataset.ltlo));
}

// ================= KHỞI ĐỘNG =================
// Nhãn theo đơn vị: tên viết tắt (thay "HAK" trong các câu sổ mượn) và tên mẫu độ khô (thay "ĐN" / "ĐH")
function nhanDonVi(root) {
  const c = company(), tat = c.tat || 'HAK', m1 = c.mau1 || 'ĐN', m2 = c.mau2 || 'ĐH';
  if (tat === 'HAK' && m1 === 'ĐN' && m2 === 'ĐH') return;
  const fix = t => {
    let v = t;
    if (tat !== 'HAK') v = v.replace(/\bHAK (còn mượn|cho mượn|đi mượn|đi trả|giao|nhận|đang nợ)/g, tat + ' $1').replace(/(trả|nợ) HAK\b(?![A-Z])/g, '$1 ' + tat).replace(/độ khô HAK\b(?![A-Z])/g, 'độ khô ' + tat).replace(/Kho dăm keo HAK\b(?![A-Z])/g, 'Kho dăm keo ' + tat);
    if (m1 !== 'ĐN' || m2 !== 'ĐH') v = v.replace(/([Mm]ẫu) ĐN\b/g, '$1 ' + m1).replace(/([Mm]ẫu) ĐH\b/g, '$1 ' + m2).replace(/ĐN \/ ĐH/g, m1 + ' / ' + m2).replace(/ĐN → ĐH/g, m1 + ' → ' + m2);
    return v;
  };
  const walk = n => {
    if (n.nodeType === 3) { const v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'TEXTAREA') return;
    if (n.placeholder) { const v = fix(n.placeholder); if (v !== n.placeholder) n.placeholder = v; }
    if (n.title) { const v = fix(n.title); if (v !== n.title) n.title = v; }
    for (const k of n.childNodes) walk(k);
  };
  walk(root || document.body);
}
let nhanBusy = false;
new MutationObserver(ms => { if (nhanBusy) return; nhanBusy = true; try { ms.forEach(m => m.addedNodes.forEach(n => nhanDonVi(n))); } finally { nhanBusy = false; } }).observe(document.documentElement, { childList: true, subtree: true });
function brand() { const c = company(), l = document.getElementById('brLogo'), t = document.getElementById('brTen'); if (l) l.textContent = (c.tat || 'HAK').slice(0, 5); if (t) t.textContent = c.tat && c.tat !== 'HAK' ? c.ten : 'Hoàng Anh Khôi'; }
function applyTheme() { brand(); document.documentElement.dataset.theme = S.theme === 'dark' ? 'dark' : 'light'; applySkin(skinPref()); }
// Bảng màu (luxe / classic / neutral / champagne) là tùy chọn của từng người dùng trên máy này, không ghi vào dữ liệu nghiệp vụ
const SKINS = ['luxe', 'ngoc', 'emerald', 'sapphire', 'ruby', 'champagne', 'neutral'];
const SKIN_CU = { classic: 'ngoc' }; // bản cũ gọi "classic" là xanh ngọc
function skinPref() { try { const v = localStorage.getItem('hak.kho.skin'); return SKINS.includes(v) ? v : SKIN_CU[v] || 'luxe'; } catch (e) { return 'luxe'; } }
function applySkin(v) { const k = SKINS.includes(v) ? v : 'luxe'; document.documentElement.dataset.skin = k; const sel = document.getElementById('bSkin'); if (sel) sel.value = k; }
async function init() {
  if (NATIVE) {
    try {
      const st = await window.native.loadState(); const meta = st._meta || {}; delete st._meta;
      S = Object.assign(S, st);
      if (meta.savedAt) lastSavedAt = new Date(meta.savedAt);
      appInfo = Object.assign(appInfo || {}, { logTotal: meta.logTotal, schema: meta.schema });
      savedSig = sigSnapshot(); // mốc so sánh cho lưu theo thay đổi
      if (meta.migrated) setTimeout(() => toast(`Đã nâng cấp dữ liệu lên cấu trúc v${meta.migrated.to} (${meta.migrated.check.n} phiếu, khớp số liệu; bản cũ lưu tại backups\\${meta.migrated.backup}).`), 600);
      if (meta.recovered) setTimeout(() => modal('Đã phục hồi dữ liệu', `<div class="msg warn">${meta.recovered.bad ? 'File dữ liệu cũ được giữ lại (không xóa) tại:<br>' + esc(meta.recovered.bad) : 'Không có file dữ liệu cũ để giữ lại.'}</div><p>${meta.recovered.from ? 'Đang dùng bản sao lưu <b>' + esc(meta.recovered.from) + '</b>. Các thay đổi sau thời điểm sao lưu đó không có trong dữ liệu; hãy kiểm tra lại các phiếu nhập gần nhất.' : '<b>Đang dùng dữ liệu trống</b> theo lựa chọn của bạn. Nếu cần lấy lại số liệu cũ, hãy liên hệ người hỗ trợ kèm file dữ liệu cũ nói trên.'}</p>`), 300);
      if (meta.tamThoi) setTimeout(() => toastLong('Đang dùng thư mục dữ liệu MẶC ĐỊNH lần này vì không mở được thư mục đã chọn. Dữ liệu ở đây có thể cũ hơn; cắm lại ổ đĩa/thư mục đã chọn rồi khởi động lại phần mềm.', 'warn'), 900);
    } catch (e) { toast('Không đọc được dữ liệu: ' + e.message); }
    window.native.onMenu(cmd => {
      if ($('#dlg').open && cmd !== 'backup-now') return;
      if (cmd === 'import-can') $('#fImport').click();
      else if (cmd === 'export') S.phieu.length ? exportExcel('all') : toast('Chưa có số liệu để xuất.');
      else if (cmd === 'backup-now') saveNow().then(() => window.native.backupNow()).then(n => toast('Đã sao lưu: ' + n)).catch(e => toastLong('Sao lưu thất bại: ' + (e.message || e), 'warn'));
      else if (cmd === 'undo') doUndo();
      else if (cmd === 'backup-file' || cmd === 'restore-file' || cmd === 'restore-backup') {
        location.hash = 'cai-dat';
        setTimeout(() => { if (cmd === 'restore-backup') { const s = $('#n_sel'); if (s) s.scrollIntoView({ block: 'center' }); } else toast(cmd === 'backup-file' ? 'Bấm "Sao lưu ra file (.json)" ở đây.' : 'Bấm "Khôi phục từ file" ở đây.'); }, 400);
      }
      else if (cmd.startsWith('go:')) location.hash = cmd.slice(3);
    });
    // Đóng ứng dụng: báo kết quả lưu thật; lỗi thì tiến trình chính hỏi lại người dùng thay vì thoát im lặng
    window.native.onFlush(async () => { const r = await saveNow(); if (r && r.ok === false) throw new Error(r.error || 'không rõ nguyên nhân'); });
    if (window.native.onNotice) window.native.onNotice(n => toastLong(n.msg, n.level));
    if (window.native.onCtProgress) window.native.onCtProgress(m => ctStatus(m));
  } else {
    const ok = await DB.open();
    if (ok) { const st = await DB.get('state'); if (st) S = Object.assign(S, st); }
    else toast('Trình duyệt không cho lưu dữ liệu cục bộ. Hãy sao lưu ra file thường xuyên.');
  }
  S.canXe = S.canXe || []; S.canMap = S.canMap || {};
  if (ensureCatalog()) save();
  if (capSoCT()) { log('CAP_SO_CT', null, 'Cấp số chứng từ cho phiếu cũ'); save(); }
  if (!(S.cfg && S.cfg._boTuDong)) { // bản 2.12: bỏ phiếu chênh lệch / cân bằng tự động – chênh lệch cân đối tay ở màn hình Cân đối
    const au = S.phieu.filter(p => p.tuDong && !p.deleted);
    au.forEach(p => { p.deleted = true; p.deletedReason = 'Bỏ phiếu tự động (bản 2.12) – cân đối tay ở màn hình Cân đối'; bump(p); });
    S.phieu.forEach(p => { if (String(p.canDoiTcId || '').startsWith('CDTCA-')) delete p.canDoiTcId; });
    S.cfg = Object.assign({}, S.cfg, { _boTuDong: true, tuDongChenhLech: false });
    if (au.length) { log('BO_TU_DONG', null, `Bỏ ${au.length} phiếu tự động – chuyển sang cân đối tay`); setTimeout(() => toast(`Đã bỏ ${au.length} phiếu chênh lệch tự động. Chênh lệch trung chuyển / trao đổi / trả mượn / xuất bán cân đối ở màn hình Cân đối.`), 1500); }
    save();
  }  if (!(S.cfg && S.cfg._hai_pp)) { // bản 3.2: chỉ còn 2 phương pháp – bình quân thời điểm, thực tế
    let nk = 0, np = 0;
    (S.danhMuc.kho || []).forEach(k => { const m = k.dkMethod || 'FIFO'; if (m === 'FIFO' || m === 'BQ_KY') { k.dkMethod = 'BQ_TT'; nk++; } });
    S.phieu.forEach(p => { if (!p.deleted && ['FIFO', 'BQ_KY'].includes(p.doKhoTheo) && !daKhoa(p.ngay) && !loDong(p.dot)) { p.doKhoTheo = 'BQ_TT'; bump(p); np++; } });
    S.cfg = Object.assign({}, S.cfg, { _hai_pp: true });
    if (nk || np) log('CAI_DAT', null, `Chuyển ${nk} kho, ${np} phiếu từ FIFO / bình quân tháng sang bình quân thời điểm`);
    save();
  }
  if (!(S.cfg && S.cfg._traDK)) { // bản 3.2: trả mượn cũ – độ khô giao dịch là số điền tay ban đầu (số dư mượn không đổi khi độ khô xuất ghi sổ thay đổi)
    let n = 0;
    S.phieu.forEach(p => { if (!p.deleted && p.loai === 'XK' && nhomHT(p.hinhThuc) === 'MUON' && isAutoDk(p.doKhoTheo) && p.dkThucTe == null && !p.dkTraTheoXuat && p.doKho > 0 && p.doKho < 1 && !daKhoa(p.ngay) && !loDong(p.dot)) { p.dkThucTe = p.doKho; bump(p); n++; } });
    S.cfg = Object.assign({}, S.cfg, { _traDK: true });
    if (n) { log('TRA_MUON_DK', null, `Giữ độ khô giao dịch điền tay cho ${n} phiếu trả mượn`); setTimeout(() => toast(`Đã giữ độ khô giao dịch điền tay cho ${n} phiếu trả mượn – số dư mượn theo số này, độ khô xuất chỉ ảnh hưởng phiếu chênh lệch.`), 2600); }
    save();
  }
  if (!(S.cfg && S.cfg._v3CL)) { // bản 3.1: phiếu cân đối trao đổi / trung chuyển / trả mượn lập tay (bản 2.12) → phiếu điều chỉnh gắn theo từng phiếu xuất
    let nb = 0; const bo = S.phieu.filter(p => !p.deleted && (p.nguon === 'CDTD' || (p.nguon === 'CDTC' && (p.cdtcPairIds || p.cdtcMuonIds))) && !daKhoa(p.ngay) && !loDong(p.dot));
    const ids = new Set(bo.map(p => p.id));
    bo.forEach(p => { p.deleted = true; p.deletedReason = 'Chuyển sang phiếu điều chỉnh theo phiếu xuất (bản 3.1)'; bump(p); nb++; });
    S.phieu.forEach(p => { if (p.canDoiTcId && ids.has(p.canDoiTcId)) delete p.canDoiTcId; });
    S.cfg = Object.assign({}, S.cfg, { _v3CL: true });
    if (nb) { log('CHUYEN_DIEU_CHINH', null, `Chuyển ${nb} phiếu cân đối trao đổi / trung chuyển / trả mượn sang phiếu điều chỉnh theo phiếu xuất`); setTimeout(() => toast(`Đã chuyển ${nb} phiếu cân đối tay sang phiếu điều chỉnh gắn theo phiếu xuất – sổ mượn / trao đổi hiện đủ điều chỉnh.`), 1800); }
    save();
  }
  { // trả về cách 3.1.1: khôi phục cân đối xuất bán theo tàu nếu dữ liệu đã bị bản 3.2.0 chuyển sang phiếu điều chỉnh tại kho xuất
    const LYDO = 'Chuyển cân đối xuất bán sang phiếu điều chỉnh tại kho xuất (bản 3.2)';
    const bo = S.phieu.filter(p => p.deleted && p.deletedReason === LYDO);
    if (bo.length) {
      bo.forEach(p => { p.deleted = false; delete p.deletedReason; bump(p); });
      bo.filter(p => p.loai === 'XK' && !p.canBang && p.cdxbPhieuIds).forEach(x => {
        const ids = new Set(x.cdxbPhieuIds);
        S.phieu.forEach(q => { if (!q.deleted && ids.has(q.id)) {
          q.canDoiId = x.id;
          if (q.loai === 'XK' && nhomHT(q.hinhThuc) === 'XUAT_BAN' && q.dkThucTe != null && q.doKho == null) { q.doKho = q.dkThucTe; delete q.dkThucTe; q.doKhoTheo = 'TAY'; q.bdmt = (q.mt || 0) * q.doKho; q.bdmtTay = false; bump(q); }
        } });
      });
      S.cfg = Object.assign({}, S.cfg); delete S.cfg._v3XB;
      log('KHOI_PHUC', null, `Trả về cách 3.1.1: khôi phục ${bo.length} phiếu cân đối xuất bán theo tàu`);
      setTimeout(() => toast(`Đã trả về cách 3.1.1: khôi phục ${bo.length} phiếu cân đối xuất bán theo tàu.`), 2200);
      save();
    }
  }
  if (!(S.cfg && S.cfg._dk2)) { // bản 3.2: chỉ còn 2 cách tính độ khô xuất kho – bình quân thời điểm và thực tế
    let nk = 0, np = 0;
    (S.danhMuc.kho || []).forEach(k => { if (k.dkMethod !== 'THUC_TE' && k.dkMethod !== 'BQ_TT') { k.dkMethod = 'BQ_TT'; nk++; } });
    S.phieu.forEach(p => { if (!p.deleted && (p.doKhoTheo === 'FIFO' || p.doKhoTheo === 'BQ_KY') && !daKhoa(p.ngay)) { p.doKhoTheo = 'BQ_TT'; bump(p); np++; } });
    // trả mượn chưa ghi độ khô thực tế: chốt đúng độ khô hiện tại làm độ khô thực tế (số dư mượn không trôi theo độ khô xuất)
    let nt = 0; resolvedCache = null; const RR = RS();
    RR.list.forEach(r => { if (r.loai === 'XK' && E.isActive(r) && !r.chenhCua && nhomHT(r.hinhThuc) === 'MUON' && r.dkThucTe == null && !r.dkTraTheoXuat && r.doKho > 0 && r.doKho < 1 && !daKhoa(r.ngay)) { const p = S.phieu.find(x => x.id === r.id); if (p) { p.dkThucTe = E.r6(r.doKho); bump(p); nt++; } } });
    S.cfg = Object.assign({}, S.cfg, { _dk2: true });
    if (nk + np + nt) { log('CAI_DAT', null, `2 cách tính độ khô: ${nk} kho, ${np} phiếu chuyển sang bình quân thời điểm; ${nt} phiếu trả mượn chốt độ khô thực tế`); setTimeout(() => toast(`Chuyển ${nk} kho, ${np} phiếu sang bình quân thời điểm; chốt độ khô thực tế cho ${nt} phiếu trả mượn.`), 2600); }
    save();
  }
  if (!(S.cfg && S.cfg._v3CL2)) { donCanDoiCu(); S.cfg = Object.assign({}, S.cfg, { _v3CL2: true }); save(); }
  if (false) {
    let nb = 0, nc = 0; const bo = S.phieu.filter(p => !p.deleted && (p.nguon === 'CDTD' || (p.nguon === 'CDTC' && (p.cdtcPairIds || p.cdtcMuonIds))) && !daKhoa(p.ngay) && !loDong(p.dot));
    const ids = new Set(bo.map(p => p.id)); bo.forEach(p => { p.deleted = true; p.deletedReason = 'Phiếu cân đối kiểu cũ – chuyển sang phiếu chênh lệch theo phiếu xuất (bản 3.1.13)'; bump(p); nb++; });
    S.phieu.forEach(p => { if (p.canDoiTcId && ids.has(p.canDoiTcId)) { delete p.canDoiTcId; bump(p); } });
    const PM = new Map(S.phieu.map(p => [p.id, p]));
    S.phieu.forEach(p => { if (!p.deleted && p.cdxbPhieuIds) { const k = p.cdxbPhieuIds.filter(i => PM.get(i) && !PM.get(i).deleted); if (k.length !== p.cdxbPhieuIds.length) { p.cdxbPhieuIds = k; bump(p); nc++; } } });
    S.cfg = Object.assign({}, S.cfg, { _v3CL2: true });
    if (nb || nc) log('DON_DU_LIEU', null, `Chuyển ${nb} phiếu cân đối kiểu cũ sang phiếu chênh lệch; làm sạch ${nc} danh sách phiếu trong cân đối tàu`);
    save();
  }
  { let nm = 0; nhomChot().forEach(g => { if (g.some(p => p.ckMT != null)) return; const p0 = g[0], m = /thực tế ([\d.,-]+) MT \/ ([\d.,-]+) BDMT/.exec(p0.ghiChu || ''); if (!m) return; const dich = p0.kho !== cfg().khoNhaMay ? cfg().khoNhaMay : p0.kho; g.forEach(p => { Object.assign(p, { ckMT: E.toNum(m[1]), ckBD: E.toNum(m[2]), ckKho: p0.kho, ckDich: dich }); bump(p); }); nm++; }); if (nm) { log('CHOT_KHO', null, `Cập nhật ${nm} lần chốt kho cũ: lưu số thực tế, ghi kết quả về kho nhà máy`); save(); } }
  if (syncDieuChinh()) save();
  // dữ liệu đã khóa sổ từ bản cũ: cố định độ khô phiếu tự tính trong kỳ khóa (một lần)
  if (!XEM_LT && S.khoaSo && S.khoaSo.den && !S.khoaSo.coDinh) { const nCD = ksCoDinh(S.khoaSo.den); S.khoaSo.coDinh = true; if (nCD) log('KHOA_SO', null, `Cố định độ khô ${nCD} phiếu tự tính trong kỳ đã khóa đến ${S.khoaSo.den} (nâng cấp 3.1.59)`); save(); }

  { const dq = (S.danhMuc.doiTac || []).find(d => d.htMuon === 'TĐ'); let nt = 0; if (dq) S.phieu.forEach(p => { if (p.hinhThuc === 'TĐ' && !p.doiTac) { p.doiTac = dq.ma; nt++; } }); if (nt) { log('GAN_DOI_TAC', null, `Gán đối tác ${dq.ma} cho ${nt} phiếu trao đổi (TĐ)`); save(); } }
  { let mg = 0; S.phieu.forEach(p => { if (!p.deleted && p.trangThai === 'CHO_DUYET') { p.trangThai = 'THUC_TE'; mg++; if (p.nguon === 'DAO') { const o = S.phieu.find(x => x.id === p.daoCua); if (o) { o.daHuy = true; o.phieuDaoId = p.id; } } } });
    (S.danhMuc.lo || []).filter(l => l.trangThai === 'KIEM_KE').forEach(l => finalizeLo(l.ma));
    if (mg) { log('BO_DUYET', null, `Bỏ chức năng duyệt: ${mg} phiếu chờ duyệt chuyển sang ghi sổ`); save(); } }
  if (!S.theme) S.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme();
  $('#bImport').onclick = () => $('#fImport').click();
  $('#uSel').onchange = e => { S.currentUser = e.target.value; log('DOI_NGUOI_DUNG', null, e.target.value); save(); render(); };
  $('#fImport').onchange = e => { handleCanImport([...e.target.files]); e.target.value = ''; };
  $('#fKho').onchange = e => { importMode = 'main'; handleKhoImport(e.target.files[0]); e.target.value = ''; };
  $('#fRestore').onchange = e => { restore(e.target.files[0]); e.target.value = ''; };
  $('#fExch').onchange = e => { importExchange(e.target.files[0]); e.target.value = ''; };
  $('#bExport').onclick = () => xuatManHinh('xlsx');
  { const bp = $('#bPdf'); if (bp) bp.onclick = () => xuatManHinh('pdf'); }
  $('#bTheme').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; applyTheme(); save(); };
  $('#bSkin').onchange = e => { try { localStorage.setItem('hak.kho.skin', e.target.value); } catch (err) { /* không lưu được: vẫn đổi trong phiên này */ } applySkin(e.target.value); };
  window.addEventListener('hashchange', render);
  setTimeout(() => { try { vcNhacDinhKy(); } catch (e) { console.warn('vcNhacDinhKy', e); } }, 1500);
  document.addEventListener('keydown', e => { if (e.key === 'F1') { e.preventDefault(); location.hash = 'huong-dan'; } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { const b = document.querySelector('dialog[open] footer button.pri'); if (b) { e.preventDefault(); b.click(); } } });
  // Ô ngày: khi đang gõ ngày / tháng / năm thì chưa lọc (tránh nhảy lung tung); lọc khi bấm Enter, rời ô, hoặc chọn từ lịch
  const isD = t => t && t.tagName === 'INPUT' && (t.type === 'date' || t.type === 'month');
  document.addEventListener('keydown', e => { const t = e.target; if (!isD(t)) return; if (e.key === 'Enter') { if (t.dataset.pending) { t.dataset.typing = ''; t.dataset.pending = ''; t.dispatchEvent(new Event('change', { bubbles: true })); } } else if (e.key.length === 1 || ['Backspace', 'Delete', 'ArrowUp', 'ArrowDown'].includes(e.key)) t.dataset.typing = '1'; }, true);
  document.addEventListener('change', e => { const t = e.target; if (isD(t) && t.dataset.typing === '1' && !t.closest('dialog')) { e.stopImmediatePropagation(); t.dataset.pending = '1'; } }, true);
  document.addEventListener('blur', e => { const t = e.target; if (isD(t)) { const p = t.dataset.pending; t.dataset.typing = ''; t.dataset.pending = ''; if (p) t.dispatchEvent(new Event('change', { bubbles: true })); } }, true);
  document.addEventListener('input', e => { const t = e.target; if (t.matches && t.matches('input[inputmode=decimal]')) { const v = t.value, c = v.replace(/[^0-9.,\-<>=]/g, ''); if (c !== v) t.value = c; } });
  window.addEventListener('beforeunload', () => { if (dirty) saveNow(); });
  document.addEventListener('keydown', e => {
    if ($('#dlg').open) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); doUndo(); }
    if (!NATIVE && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#bImport').click(); }
  });
  render();
}
// nút trong bảng gọi bằng onclick nên phải là thuộc tính của window (app nằm trong IIFE)
window.tinhLaiHHVC = tinhLaiHHVC;
window.__app = { finalizeLo, syncHHPhieu, XB, NV, NKK, TL, TKD, NK, HH, vcNhacDinhKy, tinhLaiHHVC, vcDangCho, chotKhoCanhBao, cfg, setLK: o => Object.assign(LK, o), chayThuCap, lkCap, lkSoSanh, taoPhieuTuChungThu, pmPhieuXuat, pmKeHoach, nhapPhieuMuonFile, xuatPhieuMuon, ltKiemTra, thucHienLuuTru, khoiPhucLo, xemLuuTru, thoatXemLT, gopNam, smData, get XEM_LT() { return XEM_LT; }, doiSoatNhanh, syncChotKho, nhomChot, chotKho, tonKhoNgay, kiemTraBaoToan, syncDieuChinh, tinhLaiKetQuaLo, kiemTraChongLan, rounds: () => lastSyncRounds, get S() { return S; }, render, save, saveNow, log, editPhieu, bulkHT, counterpartMap, handleKhoImport, handleCanImport, E };
init();

})();
