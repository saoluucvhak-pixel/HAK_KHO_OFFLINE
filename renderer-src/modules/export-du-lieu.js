// Mô-đun: export-du-lieu. Build ghép vào app.js tại dấu «MODULE:export-du-lieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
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
