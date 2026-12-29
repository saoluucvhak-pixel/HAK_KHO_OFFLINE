(function () {
'use strict';
const E = window.Engine;
const SF = window.HAKCore.sf; // lõi bộ lọc thông minh (tìm không dấu, khoảng ngày)
const NATIVE = !!window.native;
let lastSavedAt = null, appInfo = null;
let access = { mode: 'single', username: null };
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = x => E.fmt(x, 2), f4 = x => E.fmt(x, 4), f6 = x => E.fmt(x, 6);
const sgn = x => (x < -0.005 ? 'neg' : '');
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hai = n => String(n).padStart(2, '0');
// Mốc thời gian hiển thị: ngày trước giờ (dd/mm/yyyy HH:mm:ss), thay cho toLocaleString('vi-VN') ra "09:05:03 13/12/2026"; giá trị không phải ngày giữ nguyên nhưng thoát ký tự HTML
const dtVN = (v, giay) => { const d = v instanceof Date ? v : new Date(v); if (isNaN(d)) return String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); return `${hai(d.getDate())}/${hai(d.getMonth() + 1)}/${d.getFullYear()} ${hai(d.getHours())}:${hai(d.getMinutes())}${giay === false ? '' : ':' + hai(d.getSeconds())}`; };
const nowStr = () => dtVN(new Date());
const uid = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const kyTxt = k => (k ? String(k).slice(0, -4) + '/' + String(k).slice(-4) : '—');
const LOAI = { TT: 'Nhập TT', SX: 'Nhập SX', XK: 'Xuất kho' };
const LV = { CAO: 'Cao', TRUNG_BINH: 'Trung bình', THAP: 'Thấp' };

/*__MODULE:core-state__*/

/*__MODULE:account-ui__*/

/*__MODULE:core-danh-muc__*/

/*__MODULE:core-tien-ich__*/
/*__MODULE:chot-kho__*/
/*__MODULE:kiem-tra-ton-kho__*/

/*__MODULE:dieu-huong-xuat-man-hinh__*/

/*__MODULE:view-tong-quan__*/

/*__MODULE:view-phieu__*/

/*__MODULE:view-in-phieu__*/
/*__MODULE:view-thong-ke-do-kho__*/
/*__MODULE:so-sanh-nam__*/

/*__MODULE:view-hao-hut__*/
/*__MODULE:view-ton-lo__*/

/*__MODULE:bao-cao-xuat-ban__*/

/*__MODULE:view-phieu-nghiep-vu__*/
/*__MODULE:view-lap-phieu__*/

/*__MODULE:view-pivot__*/

/*__MODULE:view-tieu-hao__*/


/*__MODULE:view-kiem-ke__*/

/*__MODULE:view-nghi-van__*/
/*__MODULE:view-radar-doi-soat__*/

/*__MODULE:view-doi-chieu__*/

// ---------- Nhật ký ----------
/*__MODULE:dcam-ui__*/
VIEWS['nhat-ky'] = {
  html() {
    return `<div class="panel"><header><h2>Nhật ký thao tác</h2><span class="hint">${S.log.length} dòng · không sửa, không xóa được</span></header>
    <div class="tw"><table class="g"><thead><tr><th>Thời điểm</th><th>Thao tác</th><th>Phiếu</th><th>Chi tiết</th></tr></thead><tbody>
    ${(() => { const PM = new Map(S.phieu.map(x => [x.id, x])); return S.log.slice(0, 1000).map(l => { const p = l.id && PM.get(l.id); return `<tr class="${p ? 'click' : ''}" data-id="${esc(p ? p.id : '')}"><td class="muted">${esc(l.at)}</td><td>${esc(l.action)}</td><td>${p ? `${LOAI[p.loai]} ${dVN(p.ngay)}` : ''}</td><td class="wrap">${esc(l.detail)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Chưa có thao tác nào.</td></tr>'; })()}
    </tbody></table></div></div>`;
  }, bind: bindRowOpen,
};

/*__MODULE:view-mau-excel__*/
/*__MODULE:view-cai-dat__*/



/*__MODULE:view-can-doi__*/


/*__MODULE:view-pivot-tuy-bien__*/

/*__MODULE:bao-cao-in__*/

/*__MODULE:webapp-source__*/
/*__MODULE:gui-bao-cao__*/
/*__MODULE:nghiem-thu__*/

/*__MODULE:danh-muc__*/

/*__MODULE:view-danh-gia-lai__*/

/*__MODULE:view-trao-doi-json__*/


/*__MODULE:view-phieu-cho-duyet__*/

/*__MODULE:view-so-muon__*/

/*__MODULE:dong-lo__*/

/*__MODULE:view-nxt-kho__*/

/*__MODULE:view-tra-cuu__*/


/*__MODULE:view-tablet__*/


/*__MODULE:view-huong-dan__*/

/*__MODULE:phieu-can-nhap__*/

/*__MODULE:view-bc-can-hang__*/

/*__MODULE:import-kho-cu__*/

/*__MODULE:export-du-lieu__*/

/*__MODULE:muon-giua-don-vi__*/

/*__MODULE:luu-tru__*/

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
// Căn lề mọi bảng dữ liệu theo nội dung cột (số phải, ngày giữa, chuỗi trái); gom theo khung hình để không chậm khi bảng dài.
const bangCho = new Set(); let bangHen = 0;
function hen(n) { const ts = n.matches && n.matches('table.g') ? [n] : n.closest ? [n.closest('table.g')].filter(Boolean) : []; if (n.querySelectorAll) ts.push(...n.querySelectorAll('table.g')); ts.forEach(t => bangCho.add(t)); if (bangCho.size && !bangHen) bangHen = requestAnimationFrame(() => { bangHen = 0; const l = [...bangCho]; bangCho.clear(); l.forEach(t => { try { canhLeBang(t); } catch (e) { /* bảng hỏng không được chặn giao diện */ } }); }); }
// Một bộ theo dõi DOM duy nhất (trước đây 2 bộ cùng theo dõi cả trang): đổi nhãn đơn vị — chỉ khi đơn vị dùng nhãn khác mặc định,
// tính một lần cho cả lô thay đổi — và hẹn căn lề bảng theo khung hình. Đổi nhãn chỉ sửa nội dung chữ / thuộc tính, không thêm nút,
// nên không tự kích lại bộ theo dõi.
const nhanMacDinh = () => { const c = company(); return (c.tat || 'HAK') === 'HAK' && (c.mau1 || 'ĐN') === 'ĐN' && (c.mau2 || 'ĐH') === 'ĐH'; };
new MutationObserver(ms => {
  const doiNhan = !nhanMacDinh();
  for (const m of ms) for (const n of m.addedNodes) { if (doiNhan) nhanDonVi(n); if (n.nodeType === 1) hen(n); }
}).observe(document.documentElement, { childList: true, subtree: true });
function brand() { const c = company(), l = document.getElementById('brLogo'), t = document.getElementById('brTen'); if (l) l.textContent = (c.tat || 'HAK').slice(0, 5); if (t) t.textContent = c.tat && c.tat !== 'HAK' ? c.ten : 'Hoàng Anh Khôi'; }
function applyTheme() { brand(); const sk = skinPref(); document.documentElement.dataset.theme = sk === 'dem' || S.theme === 'dark' ? 'dark' : 'light'; applySkin(sk); }
// Bảng màu là tùy chọn của từng người dùng trên máy này (localStorage), không ghi vào dữ liệu nghiệp vụ.
// Kính Sương / Lục / Đêm là bộ mới (Kính Sương mặc định cho người dùng mới); các bảng màu cũ vẫn giữ nguyên và vẫn chọn được.
const SKINS = ['suong', 'luc', 'dem', 'luxe', 'ngoc', 'emerald', 'sapphire', 'ruby', 'champagne', 'neutral'];
const SKIN_CU = { classic: 'ngoc' }; // bản cũ gọi "classic" là xanh ngọc
const SKIN_DS = [ // [mã, tên, mô tả, màu nền, màu nút chính, nhóm]
  ['suong', 'Kính Sương', 'Nền trắng xanh như sương sớm, nút xanh dương', '#E9F1F8', '#175C9C', 'kinh'],
  ['luc', 'Kính Lục', 'Nền xanh lá nhạt, nút xanh rừng, menu xanh dịu', '#E8F2EA', '#20653E', 'kinh'],
  ['dem', 'Kính Đêm', 'Nền xanh đen, nút xanh ngọc, luôn ở chế độ tối', '#0D1D2C', '#59DCEA', 'kinh'],
  ['luxe', 'Luxe', 'Xanh navy và vàng đồng', '#f5f2ec', '#1d3a63', 'cu'], ['ngoc', 'Xanh ngọc (Classic)', 'Xanh ngọc, menu xanh navy', '#f3f6fa', '#0e7c86', 'cu'],
  ['emerald', 'Lục bảo', 'Xanh lục bảo', '#f2f7f4', '#1f7a4d', 'cu'], ['sapphire', 'Sapphire', 'Xanh lam đậm', '#f3f6fc', '#2453a6', 'cu'],
  ['ruby', 'Ruby', 'Đỏ rượu vang', '#faf5f5', '#8c2a3d', 'cu'], ['champagne', 'Champagne', 'Vàng sâm banh', '#faf6ee', '#a67c2e', 'cu'], ['neutral', 'Neutral', 'Xám trung tính', '#f1f5f9', '#334155', 'cu'],
];
// Ảnh nền của ba theme Kính: 'keo' (rừng keo) | 'thung' (thung lũng sương). Chưa chọn → mặc định theo theme (Sương/Lục: keo, Đêm: thung). Lưu riêng từng máy, không vào dữ liệu nghiệp vụ.
const ANH_DS = [['keo', 'Rừng keo phủ sương', 'Ảnh rừng keo trồng, hợp kho dăm keo'], ['thung', 'Thung lũng sương mờ', 'Rừng nhiệt đới phủ sương lúc bình minh']];
function anhLuu() { try { const v = localStorage.getItem('hak.kho.anh'); return ANH_DS.some(a => a[0] === v) ? v : ''; } catch (e) { return ''; } }
function anhHieuLuc() { return anhLuu() || (skinPref() === 'dem' ? 'thung' : 'keo'); }
function chonAnh(v) { if (!ANH_DS.some(a => a[0] === v)) return; try { localStorage.setItem('hak.kho.anh', v); } catch (e) { /* không lưu được: vẫn đổi trong phiên này */ } applySkin(skinPref()); }
function skinLuu() { try { return localStorage.getItem('hak.kho.skin'); } catch (e) { return null; } }
function skinPref() {
  const v = skinLuu(); if (SKINS.includes(v)) return v; if (SKIN_CU[v]) return SKIN_CU[v];
  // Chưa từng chọn: máy đã có dữ liệu = người dùng hiện tại → giữ giao diện Luxe cũ; máy mới tinh → Kính Sương. Ghi lại để không đổi giữa các lần mở.
  const coDuLieu = !!((S.phieu && S.phieu.length) || (S.log && S.log.length) || (S.canXe && S.canXe.length) || (typeof lastSavedAt !== 'undefined' && lastSavedAt));
  const m = coDuLieu ? 'luxe' : 'suong';
  try { localStorage.setItem('hak.kho.skin', m); } catch (e) { /* không lưu được: vẫn dùng trong phiên */ }
  return m;
}
function applySkin(v) {
  const k = SKINS.includes(v) ? v : 'suong'; document.documentElement.dataset.skin = k;
  const sel = document.getElementById('bSkin'); if (sel) sel.value = k;
  document.querySelectorAll('input[name=cd_skin]').forEach(r => { r.checked = r.value === k; });
  const al = anhLuu(); if (al) document.documentElement.dataset.anh = al; else delete document.documentElement.dataset.anh;
  document.querySelectorAll('input[name=cd_anh]').forEach(r => { r.checked = r.value === anhHieuLuc(); });
  const dem = k === 'dem', bt = document.getElementById('bTheme');
  if (bt) { bt.setAttribute('aria-disabled', dem ? 'true' : 'false'); bt.title = dem ? 'Kính Đêm luôn ở chế độ tối — chọn bảng màu khác để đổi sáng/tối' : 'Đổi giao diện sáng/tối'; }
  document.querySelectorAll('input[name=cd_mode]').forEach(r => { r.checked = r.value === (dem || S.theme === 'dark' ? 'dark' : 'light'); r.disabled = dem; });
}
// Chọn bảng màu (từ ô chọn nhanh hoặc Cài đặt → Giao diện): nhớ lại, đồng bộ cả hai nơi. Kính Đêm tự bật chế độ tối; rời Kính Đêm thì trả lại chế độ trước đó.
function chonSkin(v) {
  const truoc = skinPref(), k = SKINS.includes(v) ? v : 'suong';
  try { localStorage.setItem('hak.kho.skin', k); } catch (e) { /* không lưu được: vẫn đổi trong phiên này */ }
  // Kính Đêm chỉ là lựa chọn trên máy này (localStorage): applyTheme tự bật tối khi đang ở Kính Đêm, không ghi S.theme / không save().
  // Nhánh dưới chỉ để trả lại chế độ cũ cho máy đã dùng bản trước (bản trước có ghi S.theme = 'dark' khi chọn Kính Đêm).
  if (truoc === 'dem' && k !== 'dem') {
    let t = null; try { t = localStorage.getItem('hak.kho.themeTruocDem'); localStorage.removeItem('hak.kho.themeTruocDem'); } catch (e) { /* bỏ qua */ }
    if (t === 'light' && S.theme === 'dark') { S.theme = 'light'; save(); }
  }
  applyTheme();
}
function doiSangToi(toi) { if (skinPref() === 'dem') return toast('Kính Đêm luôn ở chế độ tối. Chọn bảng màu khác để dùng chế độ sáng.'); S.theme = toi === undefined ? (S.theme === 'dark' ? 'light' : 'dark') : (toi ? 'dark' : 'light'); applyTheme(); save(); }
async function init() {
  if (NATIVE) {
    if (!await startAccount()) return;
    try {
      await initStoreScope();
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
      if (cmd === 'import-can') openCanImportDialog();
      else if (cmd === 'export') S.phieu.length ? exportExcel('all') : toast('Chưa có số liệu để xuất.');
      else if (cmd === 'backup-now') saveNow().then(() => window.native.backupNow()).then(n => { lamMoiBackupMeta(); toast('Đã sao lưu: ' + n); }).catch(e => toastLong('Sao lưu thất bại: ' + (e.message || e), 'warn'));
      else if (cmd === 'backup-full') backupFull();
      else if (cmd === 'undo') doUndo();
      else if (cmd === 'backup-file' || cmd === 'restore-file' || cmd === 'restore-backup') {
        moCaiDat('saoluu', () => { const el = $(cmd === 'restore-backup' ? '#n_sel' : cmd === 'backup-file' ? '#c_bk' : '#c_rs'); if (el) { el.scrollIntoView({ block: 'center' }); if (cmd !== 'restore-backup') el.focus(); } if (cmd !== 'restore-backup') toast(cmd === 'backup-file' ? 'Bấm "Sao lưu ra file (.json)" ở đây.' : 'Bấm "Khôi phục từ file (.json / .zip)" ở đây.'); });
      }
      else if (cmd.startsWith('go:')) location.hash = cmd.slice(3);
    });
    // Đóng ứng dụng: báo kết quả lưu thật; lỗi thì tiến trình chính hỏi lại người dùng thay vì thoát im lặng
    window.native.onFlush(async () => { const r = await saveNow(); if (r && r.ok === false) throw new Error(r.error || 'không rõ nguyên nhân'); });
    if (window.native.onNotice) window.native.onNotice(n => toastLong(n.msg, n.level));
    if (window.native.onCtProgress) window.native.onCtProgress(m => ctStatus(m));
  } else {
    await initStoreScope();
    const ok = await DB.open();
    if (ok) { const st = await DB.get('state'); if (st) S = Object.assign(S, st); }
    else toast('Trình duyệt không cho lưu dữ liệu cục bộ. Hãy sao lưu ra file thường xuyên.');
  }
  S.canXe = S.canXe || []; S.canMap = S.canMap || {}; S.canTemplates = S.canTemplates || []; S.canDefaultTemplate = S.canDefaultTemplate || 'auto'; S.canImportBatches = S.canImportBatches || {};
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
  $('#bImport').onclick = () => (typeof openCanImportDialog === 'function' ? openCanImportDialog() : $('#fImport').click());
  $('#fImport').onchange = e => { handleCanImport([...e.target.files]); e.target.value = ''; };
  $('#fKho').onchange = e => { importMode = 'main'; handleKhoImport(e.target.files[0]); e.target.value = ''; };
  $('#fRestore').onchange = e => { restore(e.target.files[0]); e.target.value = ''; };
  $('#fKiem').onchange = e => { kiemTraFile(e.target.files[0]); e.target.value = ''; };
  $('#fExch').onchange = e => { importExchange(e.target.files[0]); e.target.value = ''; };
  $('#bExport').onclick = () => xuatManHinh('xlsx');
  { const bp = $('#bPdf'); if (bp) bp.onclick = () => xuatManHinh('pdf'); }
  $('#bTheme').onclick = () => doiSangToi();
  $('#bSkin').onchange = e => chonSkin(e.target.value);
  window.addEventListener('hashchange', render);
  setTimeout(() => { try { vcNhacDinhKy(); } catch (e) { console.warn('vcNhacDinhKy', e); } }, 1500);
  document.addEventListener('keydown', e => { if (e.key === 'F1') { e.preventDefault(); location.hash = 'huong-dan'; } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { const b = document.querySelector('dialog[open] footer button.pri'); if (b) { e.preventDefault(); b.click(); } } });
  // Ô ngày: khi đang gõ ngày / tháng / năm thì chưa lọc (tránh nhảy lung tung); lọc khi bấm Enter, rời ô, hoặc chọn từ lịch
  const isD = t => t && t.tagName === 'INPUT' && (t.type === 'date' || t.type === 'month');
  document.addEventListener('keydown', e => { const t = e.target; if (!isD(t)) return; if (e.key === 'Enter') { if (t.dataset.pending) { t.dataset.typing = ''; t.dataset.pending = ''; t.dispatchEvent(new Event('change', { bubbles: true })); } } else if (e.key.length === 1 || ['Backspace', 'Delete', 'ArrowUp', 'ArrowDown'].includes(e.key)) t.dataset.typing = '1'; }, true);
  document.addEventListener('change', e => { const t = e.target; if (isD(t) && t.dataset.typing === '1' && !t.closest('dialog')) { e.stopImmediatePropagation(); t.dataset.pending = '1'; } }, true);
  document.addEventListener('blur', e => { const t = e.target; if (isD(t)) { const p = t.dataset.pending; t.dataset.typing = ''; t.dataset.pending = ''; if (p) t.dispatchEvent(new Event('change', { bubbles: true })); } }, true);
  document.addEventListener('input', e => { const t = e.target; if (t.matches && t.matches('input[inputmode=decimal]')) { const v = t.value, c = v.replace(/[^0-9.,\-<>=]/g, ''); if (c !== v) t.value = c; } });
  window.addEventListener('beforeunload', () => { if (dirty && !discardingSwitch) saveNow(); });
  document.addEventListener('keydown', e => {
    if ($('#dlg').open) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); doUndo(); }
    if (!NATIVE && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#bImport').click(); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      if (typeof downloadPhieuCanTemplate === 'function') downloadPhieuCanTemplate();
      else if (typeof window.downloadPhieuCanTemplate === 'function') window.downloadPhieuCanTemplate();
    }
  });
  render();
}
async function confirmUnsavedBeforeSwitch(actionFn) {
  if (!hasUnsavedChanges()) return await actionFn();
  let d = document.getElementById('unsavedSwitchDlg');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'unsavedSwitchDlg';
    // cùng khung với các hộp thoại khác (header / body / footer, nút .btn, nút chính đứng cuối)
    d.innerHTML = `<header>Có thay đổi chưa lưu</header><div class="body"><p>Hồ sơ hiện tại đang có nội dung chưa lưu. Bạn muốn lưu trước khi chuyển công ty không?</p></div><footer><button id="btnSwitchCancel" class="btn">Hủy</button><button id="btnSwitchDiscard" class="btn">Bỏ thay đổi</button><button id="btnSwitchSave" class="btn pri">Lưu</button></footer>`;
    document.body.appendChild(d);
  }
  return await new Promise(resolve => {
    const cleanup = () => { try { if (d.open) d.close(); } catch (_) {} };
    d.querySelector('#btnSwitchSave').onclick = async () => {
      const sv = await saveNow();
      if (!sv || sv.ok === false || dirty) {
        cleanup();
        return resolve({ ok: false, saveFailed: true, error: (sv && sv.error) || 'Không lưu được dữ liệu' });
      }
      formDirty = false;
      cleanup();
      resolve(await actionFn());
    };
    d.querySelector('#btnSwitchDiscard').onclick = async () => {
      discardingSwitch = true;
      dirty = false;
      formDirty = false;
      cleanup();
      resolve(await actionFn());
    };
    d.querySelector('#btnSwitchCancel').onclick = () => {
      cleanup();
      resolve({ ok: false, canceled: true });
    };
    // Esc = Hủy (trước đây Esc đóng hộp thoại mà lời hứa không kết thúc → nút chuyển công ty đứng im)
    d.oncancel = e => { e.preventDefault(); cleanup(); resolve({ ok: false, canceled: true }); };
    d.showModal();
  });
}
function switchCompanySafe(companyId) {
  return confirmUnsavedBeforeSwitch(() => window.native.companySwitch(companyId));
}
function openLauncherSafe() {
  return confirmUnsavedBeforeSwitch(() => window.native.companyOpenLauncher());
}
window.__app = { downloadPhieuCanTemplate, finalizeLo, syncHHPhieu, XB, NV, NKK, TL, TKD, NK, HH, vcNhacDinhKy, tinhLaiHHVC, vcDangCho, chotKhoCanhBao, cfg, setLK: o => Object.assign(LK, o), chayThuCap, lkCap, lkSoSanh, taoPhieuTuChungThu, pmPhieuXuat, pmKeHoach, nhapPhieuMuonFile, xuatPhieuMuon, ltKiemTra, thucHienLuuTru, khoiPhucLo, xemLuuTru, thoatXemLT, gopNam, smData, get XEM_LT() { return XEM_LT; }, doiSoatNhanh, syncChotKho, nhomChot, chotKho, tonKhoNgay, kiemTraBaoToan, syncDieuChinh, tinhLaiKetQuaLo, kiemTraChongLan, rounds: () => lastSyncRounds, get S() { return S; }, get dirty() { return dirty; }, set dirty(v) { dirty = !!v; }, setFormDirty, hasUnsavedChanges, switchCompanySafe, openLauncherSafe, render, save, saveNow, log, editPhieu, bulkHT, counterpartMap, handleKhoImport, handleCanImport, E };
init();

})();
