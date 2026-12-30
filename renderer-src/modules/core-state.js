// Mô-đun: core-state. Build ghép vào app.js tại dấu «MODULE:core-state» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= STATE & LƯU TRỮ (IndexedDB) =================
let S = { phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, source: null, theme: 'light', canXe: [], canMap: {}, canTemplates: [], canDefaultTemplate: 'auto', canImportBatches: {} };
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
let formDirty = false;
let discardingSwitch = false;
const hasUnsavedChanges = () => dirty || formDirty;
const setFormDirty = v => { formDirty = !!v; };
// Đánh dấu "đang nhập dở" bằng ủy quyền sự kiện: gõ / chọn trong một hộp thoại đang mở (không tính ô tìm kiếm / lọc,
// không tính hộp thoại hỏi lưu khi chuyển công ty). Đóng hết hộp thoại hoặc ghi dữ liệu (save) thì bỏ đánh dấu.
function laOFormDirty(t) {
  if (!t || !t.matches || !t.matches('input,select,textarea') || t.type === 'search' || t.matches('[data-no-dirty]')) return false;
  const d = t.closest('dialog[open]'); return !!d && d.id !== 'unsavedSwitchDlg' && !d.matches('[data-no-dirty]');
}
if (typeof document !== 'undefined' && document.addEventListener) {
  ['input', 'change'].forEach(ev => document.addEventListener(ev, e => { if (laOFormDirty(e.target)) setFormDirty(true); }, true));
  document.addEventListener('close', e => {
    if (e.target && e.target.tagName === 'DIALOG' && !document.querySelector('dialog[open]:not(#unsavedSwitchDlg)')) setFormDirty(false);
  }, true);
}
// ---- Lưu theo thay đổi (v2): so từng dòng với lần lưu trước, chỉ gửi dòng thêm / sửa / xóa ----
const DELTA_TABLES = { phieu: 'phieu', can_xe: 'canXe', kiem_ke: 'kiemKe', snapshot: 'snapshots' };
const DELTA_META = ['cfg', 'canMap', 'reviewed', 'theme', 'source', 'company', 'danhMuc', 'users', 'currentUser', 'xacNhanMuon', 'canDoiKhop', 'pivotViews', 'buTruMuon', 'khoaSo', 'luuTru', 'luuTruChoDon', 'luuTruGopChoDon', 'canTemplates', 'canDefaultTemplate', 'canImportBatches', 'chotDa'];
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
      } else if (NATIVE) { const snapSig = sigSnapshot(), snapLog = logSeq; await window.native.saveState(S); savedSig = snapSig; logSavedSeq = snapLog; lastSavedAt = new Date(); }   // chụp mốc TRƯỚC khi ghi: sửa trong lúc đang ghi vẫn được lần lưu sau nhận ra
      else { const ok = await DB.put('state', S); if (!ok) { dirty = true; toast('Không lưu được vào trình duyệt. Hãy dùng Cài đặt → Sao lưu ra file.'); res = { ok: false, error: 'Trình duyệt không cho lưu dữ liệu cục bộ' }; } }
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
// Phiếu tự tính độ khô trong kỳ sắp khóa mà CHƯA tính được độ khô (ksCoDinh bỏ qua, sau khi khóa sẽ nằm lại không có độ khô)
function ksChuaTinh(den) {
  if (XEM_LT || !den) return []; const M = new Map(RP().map(r => [r.id, r]));
  return S.phieu.filter(p => {
    if (p.deleted || p._goc || p._ks || p.tuDong || p.nguon === 'DAO' || !p.ngay || p.ngay > den || !E.isActive(p)) return false;
    const tuTinh = p.loai === 'SX' ? p.mauDN == null && p.mauDH == null && p.doKho == null : !!p.doKhoTheo && p.doKhoTheo !== 'TAY'; if (!tuTinh) return false;
    const r = M.get(p.id); return !r || r.doKho == null;
  }).sort((a, b) => a.ngay.localeCompare(b.ngay));
}
function ksBoCoDinh(denMoi) { // mở khóa: phiếu sau ngày khóa mới trở lại tự tính
  let n = 0; S.phieu.forEach(p => { if (!p._ks || (denMoi && p.ngay <= denMoi)) return; KS_DK.forEach(k => { if (p._ks[k] == null) delete p[k]; else p[k] = p._ks[k]; }); delete p._ks; n++; });
  if (n) { dataVer++; resolvedCache = null; issuesCache = null; }
  return n;
}
const daKhoa = ngay => !!XEM_LT || (!!ngay && !!khoaDen() && ngay <= khoaDen());
// Kiểm tra quyền ghi dùng chung cho mọi thao tác ghi: đang xem tệp lưu trữ, kỳ đã khóa sổ, lô đã đóng.
// ds: một phiếu hoặc mảng phiếu / đối tượng có { ngay, dot }. Được ghi → true; không → báo một dòng và trả false.
function assertWritable(ds, viec) {
  viec = viec || 'ghi';
  if (XEM_LT) { toast(`Đang xem tệp lưu trữ (chỉ xem) – không ${viec} được.`); return false; }
  for (const p of [].concat(ds || []).filter(Boolean)) {
    if (p.ngay && daKhoa(p.ngay)) { toast(`Đã khóa sổ đến ${dVN(khoaDen())} – không ${viec} được (phiếu ngày ${dVN(p.ngay)}).`); return false; }
    if (p.dot && loDong(p.dot)) { toast(`Lô ${p.dot} đã đóng – không ${viec} được.`); return false; }
  }
  return true;
}
const chanKhoa = (ngay, viec) => { if (daKhoa(ngay)) { toast(`Đã khóa sổ đến ${dVN(khoaDen())} – không ${viec || 'ghi'} được phiếu ngày ${dVN(ngay)}.`); return true; } return false; };
const PER_PHIEU_CAO = ['DO_KHO', 'THIEU_TIEU_HAO'];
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
let lastSyncRounds = 0;
const _sync = window.HakSync.create({
  E,
  S: () => S,
  cfg: () => cfg(),
  RS: () => RS(),
  nhomHT: ma => nhomHT(ma),
  daKhoa: ngay => daKhoa(ngay),
  loDong: dot => loDong(dot),
  bump: p => bump(p),
  log: (a, id, msg, ex) => log(a, id, msg, ex),
  f2, f4, nowStr,
  dVN: iso => dVN(iso),
  xuatMethod: kho => xuatMethod(kho),
  syncChotKho: () => syncChotKho(),
  syncHHPhieu: () => syncHHPhieu(),
  invalidate: () => { dataVer++; resolvedCache = null; issuesCache = null; },
});
function tonMTNgay(kho, ngay, boId) { return _sync.tonMTNgay(kho, ngay, boId); }
function kiemXuatVuot(q, old) { return _sync.kiemXuatVuot(q, old); }
function syncChenhLech() { return _sync.syncChenhLech(); }
function syncCanDoiXB() { return _sync.syncCanDoiXB(); }
function syncDieuChinh() { const r = _sync.syncDieuChinh(); lastSyncRounds = _sync.lastSyncRounds(); return r; }
function save() { dataVer++; resolvedCache = null; issuesCache = null; if (XEM_LT) return; syncDieuChinh(); capSoCT(); dirty = true; formDirty = false; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); }
const UNDO_KEYS = ['phieu', 'tieuHao', 'kiemKe', 'canXe', 'danhMuc', 'buTruMuon', 'canDoiKhop', 'cfg', 'xacNhanMuon', 'khoaSo'];
const UNDO_MAX = 30;
function snapshotUndo() { const o = {}; UNDO_KEYS.forEach(k => (o[k] = S[k] === undefined ? null : S[k]));undo.push(JSON.stringify(o)); if (undo.length > UNDO_MAX) undo.shift(); }
function doUndo() {
  if (dangGhiPhieuCan) return;
  if (XEM_LT) return toast('Đang xem tệp lưu trữ (chỉ xem) – không hoàn tác được.');
  const u = undo[undo.length - 1]; if (!u) return toast('Không còn thao tác để hoàn tác.');
  const o = JSON.parse(u), lam = () => { if (undo[undo.length - 1] !== u) return; undo.pop(); Object.assign(S, o); log('HOAN_TAC', null, 'Hoàn tác thao tác gần nhất'); save(); render(); toast('Đã hoàn tác.'); };
  // hoàn tác lần khóa sổ = mở khóa sổ: chỉ ADMIN (main process cũng chặn khi ghi)
  if (((o.khoaSo && o.khoaSo.den) || '') < khoaDen()) { chiAdmin('Hoàn tác khóa sổ (mở lại kỳ đã khóa)').then(ok => { if (ok) lam(); }); return; }
  lam();
}
function log(action, id, detail, extra) { S.log.unshift(Object.assign({ at: nowStr(), action, id, detail }, extra || {}, { _n: ++logSeq })); while (S.log.length > 3000 && !(S.log[S.log.length - 1]._n > logSavedSeq)) S.log.pop(); } // CSDL giữ toàn bộ nhật ký; bộ nhớ chỉ 3.000 dòng mới nhất
const cfg = () => Object.assign({}, E.DEFAULT_CFG, S.cfg, catalogCfg());
