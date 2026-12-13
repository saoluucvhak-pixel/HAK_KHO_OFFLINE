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
    const lr = p => `${LOAI[p.loai]} ${dVN(p.ngay)} ${p.kho} ${p.hinhThuc} đợt ${p.dot} ${E.r6(p.loai === 'SX' ? p.klGo : p.mt)}${p.src ? ` (dòng ${p.src.row})` : ''}`;
    add('Chi tiet', [['Loại thay đổi', 'Bản trước', 'Bản sau', 'Diễn giải', 'Ả/h nhập MT', 'Ả/h nhập BDMT', 'Ả/h xuất MT', 'Ả/h xuất BDMT']].concat(r.changes.map(c => [TYPE[c.type], c.a.map(lr).join('\n'), c.b.map(lr).join('\n'), c.note, E.r6(c.imp.nMT), E.r6(c.imp.nBD), E.r6(c.imp.xMT), E.r6(c.imp.xBD)])), [18, 55, 55, 60, 12, 12, 12, 12]);
    fname = `Doi_chieu_${todayISO()}`;
  } else if (what === 'executive') {
    const b = E.bckk(RP(), S.tieuHao), g = b.grand;
    const thmK = E.thMap(S.tieuHao);
    const sx = RP().filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const c = E.calc(p, thmK); a.mt += c.sMT; a.bd += c.sBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const xb = RP().filter(p => p.loai === 'XK' && E.isActive(p) && !p.canBang && nhomHT(p.hinhThuc) === 'XUAT_BAN').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const tc = RP().filter(p => p.loai === 'XK' && E.isActive(p) && kieuOf(p) === 'Xuất trung chuyển').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const haoBai = RP().filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const th = thmK.get(`${p.ky}|${p.dot}`); if (th == null) return a; const mt = (p.klGo || 0) * th; a.mt += mt; a.bd += mt * (p.doKho || 0); a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const haoVC = RP().filter(p => p.loai === 'XK' && E.isActive(p) && (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC')).reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.effBdmt(p) || 0; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const kk = typeof latestKiemKe === 'function' ? latestKiemKe() : null;
    const iss = typeof openIssues === 'function' ? openIssues() : [];

    const kpiAoa = [
      ['GÓI BÁO CÁO QUẢN TRỊ KHO & CHUỖI CUNG ỨNG DĂM GỖ (EXECUTIVE SUMMARY PACK)'],
      ['Ngày xuất báo cáo:', todayISO(), 'Thời gian:', new Date().toLocaleTimeString('vi-VN')],
      ['Đơn vị lập biểu:', (typeof company === 'function' && company().ten) || 'CÔNG TY TNHH HOÀNG ANH KHÔI'],
      [],
      ['I. CÁC CHỈ SỐ KPI CHÍNH (KEY PERFORMANCE INDICATORS)'],
      ['Chỉ tiêu', 'Đơn vị', 'Giá trị', 'Ghi chú'],
      ['Tồn sổ BDMT hiện tại', 'BDMT', E.r6(g.clBD), g.clBD >= 0 ? 'Dương' : 'Âm'],
      ['Tồn sổ MT hiện tại', 'MT', E.r6(g.clMT), 'Khối lượng tươi thực tế'],
      ['Tổng nhập sản xuất (SX)', 'MT', E.r6(sx.mt), `${sx.n} phiếu - ${E.r6(sx.bd)} BDMT`],
      ['Tổng xuất bán tàu (XK)', 'MT', E.r6(xb.mt), `${xb.n} phiếu - ${E.r6(xb.bd)} BDMT`],
      ['Tổng xuất trung chuyển cảng', 'MT', E.r6(tc.mt), `${tc.n} phiếu - ${E.r6(tc.bd)} BDMT`],
      ['Tiêu hao bãi nguyên liệu', 'MT', E.r6(haoBai.mt), `${E.r6(haoBai.bd)} BDMT`],
      ['Hao hụt vận chuyển đường bộ', 'MT', E.r6(haoVC.mt), `${E.r6(haoVC.bd)} BDMT`],
      ['Lệch kiểm kê bãi', 'BDMT', kk ? E.r6(g.clBD - kk.total) : 'Chưa kiểm kê', kk ? `Kiểm kê ngày ${dVN(kk.ngay)}: ${E.r6(kk.total)}` : ''],
      ['Số lượng nghi vấn chưa giải quyết', 'Mục', iss.length, `${iss.filter(i => i.level === 'CAO').length} mức độ cao`],
    ];
    add('TongQuan_KPI', kpiAoa, [35, 12, 18, 35]);

    add('NXT_Kho', pivAoa(E.nxtHT(RP(), S.tieuHao), 'Hình thức', 'Đợt'), [15, 12, ...Array(10).fill(15)]);

    const flow = E.dongChayHangHoa ? E.dongChayHangHoa(RP(), S.tieuHao) : null;
    const flowAoa = [
      ['BÁO CÁO DÒNG CHẢY HÀNG HÓA VÀ CÂN ĐỐI CHUỖI CUNG ỨNG (SANKEY MATERIAL FLOW)'],
      ['Chặng lưu chuyển', 'Chỉ tiêu', 'Khối lượng MT', 'Khối lượng BDMT', 'Tỷ lệ / Diễn giải'],
      ['1. Gỗ nhập bãi', 'Gỗ tươi nhập', flow ? E.r6(flow.summary.goNhap) : 0, '', 'Nguyên liệu đầu vào'],
      ['1. Gỗ nhập bãi', 'Tiêu hao bãi', flow ? E.r6(flow.summary.haoBai) : 0, '', 'Hao hụt băm dăm bãi gỗ'],
      ['2. Sản xuất Dăm', 'Dăm thành phẩm', flow ? E.r6(flow.summary.damSanXuatMT) : 0, flow ? E.r6(flow.summary.damSanXuatBD) : 0, 'Sản xuất nhập kho NM'],
      ['3. Kho Nhà Máy', 'Tồn tại kho NM', flow ? E.r6(flow.summary.tonKhoNhaMayMT) : 0, flow ? E.r6(flow.summary.tonKhoNhaMayBD) : 0, 'Tồn bãi chứa nhà máy'],
      ['3. Kho Nhà Máy', 'Trung chuyển đi cảng', flow ? E.r6(flow.summary.ttNhaMayDenCangMT) : 0, flow ? E.r6(flow.summary.ttNhaMayDenCangBD) : 0, 'Xuất trung chuyển xe tải'],
      ['4. Kho Cảng', 'Hao hụt vận chuyển', flow ? E.r6(flow.summary.haoVanChuyenMT) : 0, flow ? E.r6(flow.summary.haoVanChuyenBD) : 0, 'Hao hụt đường bộ'],
      ['4. Kho Cảng', 'Tồn bãi cảng (TS/DQ)', flow ? E.r6(flow.summary.tonKhoCangMT) : 0, flow ? E.r6(flow.summary.tonKhoCangBD) : 0, 'Tồn sẵn sàng xếp tàu'],
      ['5. Xuất bán tàu', 'Xuất tàu hoàn tất', flow ? E.r6(flow.summary.xuatBanTauMT) : 0, flow ? E.r6(flow.summary.xuatBanTauBD) : 0, 'Giao cho đối tác']
    ];
    add('DongChay_VatTu', flowAoa, [22, 25, 18, 18, 30]);

    const radar = radarKhoHienTai();
    const radarAoa = [
      ['RADAR ĐỐI SOÁT 3 CHIỀU: TRẠM CÂN <-> SỔ KHO <-> WEB APP'],
      ['Ngày', 'Trạm cân (Phiếu)', 'Trạm cân (Tấn)', 'Sổ kho (Phiếu)', 'Sổ kho (Tấn)', 'Chênh lệch KL (Tấn)', 'Web App (Trạng thái)', 'Khớp Cân-Kho', 'Đánh giá chung']
    ];
    if (radar && radar.rows) {
      radar.rows.forEach(r => {
        radarAoa.push([
          r.ngay,
          r.canXe.soPhieu,
          E.r6(r.canXe.tongTan),
          r.phieuKho.soPhieu,
          E.r6(r.phieuKho.tongTan),
          E.r6(r.lechTan),
          r.webApp.trangThai,
          r.khopCanKho ? 'Khớp' : 'Lệch',
          r.status.text
        ]);
      });
    }
    add('Radar_DoiSoat', radarAoa, [12, 16, 16, 16, 16, 18, 20, 15, 25]);
    fname = `Bao_cao_quan_tri_ExecutivePack_${todayISO()}`;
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
    if (huy.length) add('Phieu da huy', [['Loại', 'Ngày', 'Đợt', 'Hình thức', 'Kho', 'MT / KL gỗ', 'BDMT', 'Lý do hủy', 'Dòng Excel gốc']].concat(huy.map(p => [LOAI[p.loai], p.ngay, p.dot, p.hinhThuc, p.kho, p.loai === 'SX' ? p.klGo : p.mt, p.bdmt, p.deletedReason, p.src ? p.src.row : ''])));
  }
  writeXlsx(wb, fname + '.xlsx').then(p => { if (p) { log('XUAT_EXCEL', null, p); save(); } });
}
function xuatGoiBaoCaoQuanTri() {
  exportExcel('executive');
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
// Lỗi từ tiến trình chính có tiền tố của Electron: bỏ đi cho người dùng dễ đọc
const loiIpc = e => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
// Gói sao lưu JSON: trạng thái + file chứng thư (PDF) đính kèm phiếu (+ tệp lưu trữ lô / năm nếu kemLuuTru), để khôi phục trên máy mới
async function backupPayload(kemLuuTru) {
  const bundle = { app: 'kho-dam-keo-hak', version: 2, savedAt: new Date().toISOString(), state: S };
  const rels = [...new Set(S.phieu.map(p => p.chungThuFile).filter(Boolean))];
  if (rels.length && NATIVE) {
    try { bundle.chungThu = await window.native.ctBundle(rels); }
    catch (e) { toast('Không đọc được file chứng thư đính kèm: ' + (e.message || e)); }
  }
  if (kemLuuTru && NATIVE) bundle.luuTru = await window.native.ltBundle();   // lỗi (quá lớn…) được ném ra để người dùng biết, không âm thầm bỏ qua
  return bundle;
}
async function backup() {
  const kem = !!($('#c_bk_lt') && $('#c_bk_lt').checked);
  let payload;
  try { payload = JSON.stringify(await backupPayload(kem)); } catch (e) { toastLong('Không tạo được file sao lưu: ' + loiIpc(e), 'warn'); return; }
  if (NATIVE) {
    const p = await window.native.saveFile({ defaultName: `Sao_luu_kho_${todayISO()}.json`, data: payload, kind: 'json' });
    if (p) { log('SAO_LUU', null, p + (kem ? ' (kèm lưu trữ)' : '')); save(); toastAction('Đã tạo file sao lưu' + (kem ? ' kèm tệp lưu trữ.' : '.'), 'Mở thư mục', () => window.native.reveal(p)); }
    return;
  }
  const blob = new Blob([payload], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Sao_luu_kho_${todayISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  log('SAO_LUU', null, a.download); save(); toast('Đã tạo file sao lưu.');
}
// Sao lưu đầy đủ: một tệp .zip gồm trạng thái + ChungThu + LuuTru + manifest.json (SHA-256)
async function backupFull() {
  if (!NATIVE) { toast('Sao lưu đầy đủ chỉ có trong ứng dụng cài trên máy. Bản Web dùng "Sao lưu ra file (.json)".'); return; }
  try {
    const sv = await saveNow(); if (sv && sv.ok === false) throw new Error('Chưa lưu được dữ liệu hiện tại: ' + (sv.error || 'không rõ nguyên nhân'));
    const r = await window.native.backupFull({ state: S, defaultName: `Sao_luu_day_du_kho_${todayISO()}.zip` });
    if (!r) return;
    log('SAO_LUU', null, `Gói đầy đủ ${r.path} (${r.files} tệp)`); save();
    toastAction(`Đã tạo gói sao lưu đầy đủ: ${r.tong.phieu} phiếu, ${r.tong.chungThu} chứng thư, ${r.tong.luuTru} tệp lưu trữ; đã kiểm SHA-256.`, 'Mở thư mục', () => window.native.reveal(r.path));
  } catch (e) { toastLong('Sao lưu đầy đủ thất bại: ' + loiIpc(e), 'warn'); }
}
// Đọc và kiểm tra một file sao lưu (JSON hoặc gói .zip) ở bộ nhớ, KHÔNG thay dữ liệu đang dùng
async function docFileSaoLuu(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (!buf.length) throw new Error('Tệp rỗng.');
  const isZip = buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4B;
  let j, goi = null;
  if (isZip) {
    if (!NATIVE) throw new Error('Gói .zip chỉ mở được trong ứng dụng cài trên máy (bản Web dùng file .json).');
    try { goi = await window.native.bundleOpen(buf); } catch (e) { throw new Error(loiIpc(e)); }
    j = goi.payload;
    if (!j) throw new Error('Gói không có dữ liệu trạng thái đọc được: ' + goi.problems.join('; '));
  } else {
    try { j = JSON.parse(new TextDecoder('utf-8').decode(buf)); } catch (e) { throw new Error('Tệp không phải JSON hợp lệ hoặc bị cắt dở (' + e.message + ').'); }
  }
  const v = HakSaoLuu.kiemCauTruc(j);
  return { j, goi, v, isZip, nCT: goi ? goi.nChungThu : (j && j.chungThu && typeof j.chungThu === 'object' ? Object.keys(j.chungThu).length : 0), nLT: goi ? goi.nLuuTru : (j && j.luuTru && typeof j.luuTru === 'object' ? Object.keys(j.luuTru).length : 0) };
}
const dsLoi = (a, cls) => a.length ? `<ul class="${cls || ''}" style="margin:6px 0 6px 18px">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
function bangSoSanh(cur, nw, tieuDe) {
  const row = (t, a, b, ng) => `<tr><td>${t}</td><td class="num">${esc(String(a == null ? '—' : a))}</td><td class="num">${esc(String(b == null ? '—' : b))}</td>${ng ? '' : `<td class="num ${(+b - +a) < 0 ? 'neg' : ''}">${(+b - +a) > 0 ? '+' : ''}${+b - +a}</td>`}</tr>`;
  return `<table class="g" style="margin:8px 0" id="bangSoSanh"><thead><tr><th></th><th class="num">Hiện tại trên máy</th><th class="num">${esc(tieuDe)}</th><th class="num">Chênh</th></tr></thead><tbody>${row('Số phiếu', cur.phieu, nw.phieu)}${row('Số lô (đợt)', cur.lo, nw.lo)}<tr><td>Ngày phiếu cuối</td><td class="num">${esc(cur.ngayCuoi || '—')}</td><td class="num">${esc(nw.ngayCuoi || '—')}</td><td></td></tr>${row('Số bản chốt', cur.snapshots, nw.snapshots)}</tbody></table>`;
}
// Kiểm tra bản sao lưu (không ghi đè): hiện số phiếu / lô / ngày cuối / tính toàn vẹn
async function kiemTraFile(file) {
  if (!file) return;
  let r; try { r = await docFileSaoLuu(file); } catch (e) { modal('Kiểm tra bản sao lưu', `<div class="msg err">${esc(loiIpc(e))}</div><p class="muted">Dữ liệu hiện tại không bị thay đổi.</p>`); return; }
  const tt = r.v.tomTat, cur = HakSaoLuu.tomTat(S), okAll = r.v.ok && (!r.goi || r.goi.ok);
  const toanVen = r.goi ? (r.goi.ok ? `Đã kiểm SHA-256 từng tệp trong gói: <b>khớp hết</b>.` : 'Gói có tệp sai hoặc thiếu (xem bên dưới).') : 'Cấu trúc JSON hợp lệ (không có mã băm nội dung để đối chiếu).';
  modal('Kiểm tra bản sao lưu (không ghi đè)', `<div class="msg ${okAll ? 'ok' : 'err'}">${okAll ? 'Bản sao lưu đọc được và toàn vẹn.' : 'Bản sao lưu CÓ VẤN ĐỀ, không nên dùng để khôi phục.'}</div>
    <p>Tệp <b>${esc(file.name)}</b>${r.j.savedAt ? ` · tạo lúc ${esc(new Date(r.j.savedAt).toLocaleString('vi-VN'))}` : ''}${r.goi && r.goi.manifest.appVersion ? ` · app ${esc(r.goi.manifest.appVersion)}` : ''}. ${toanVen}</p>
    ${tt ? bangSoSanh(cur, tt, 'Trong bản sao lưu') : ''}
    <p class="muted">Kèm ${r.nCT} file chứng thư PDF, ${r.nLT} tệp lưu trữ lô / năm.</p>${dsLoi(r.v.errors.concat(r.goi ? r.goi.problems : []), 'err')}${dsLoi(r.v.warnings)}
    <p class="muted">Chỉ mở trong bộ nhớ để xem; dữ liệu đang dùng không bị thay đổi.</p>`);
}
async function kiemTraBanTuDong(ten) {
  if (!ten) return;
  let r; try { r = await window.native.inspectBackup(ten); } catch (e) { toastLong('Không kiểm tra được: ' + loiIpc(e), 'warn'); return; }
  if (!r.ok) { modal('Kiểm tra bản sao lưu (không ghi đè)', `<div class="msg err">Bản <b>${esc(ten)}</b> KHÔNG đọc được: ${esc(r.reason || '')}</div><p class="muted">Dữ liệu hiện tại không bị thay đổi.</p>`); return; }
  modal('Kiểm tra bản sao lưu (không ghi đè)', `<div class="msg ok">Bản đọc được; kiểm tra toàn vẹn của SQLite (integrity_check) đạt.</div><p><b>${esc(ten)}</b> · ${E.fmt(r.size / 1024, 0)} KB${r.savedAt ? ` · ghi lúc ${esc(new Date(r.savedAt).toLocaleString('vi-VN'))}` : ''}</p>${bangSoSanh(HakSaoLuu.tomTat(S), r, 'Trong bản sao lưu')}<p class="muted">Chỉ mở trong bộ nhớ để xem; dữ liệu đang dùng không bị thay đổi.</p>`);
}

async function restore(file) {
  if (!file) return;
  let r; try { r = await docFileSaoLuu(file); } catch (e) { toastLong('Không khôi phục được: ' + loiIpc(e), 'warn'); return; }
  const loi = r.v.errors.concat(r.goi ? r.goi.problems : []);
  if (!r.v.ok || (r.goi && !r.goi.ok)) {
    modal('Không khôi phục được – file sao lưu không hợp lệ', `<div class="msg err">File <b>${esc(file.name)}</b> không đạt kiểm tra nên KHÔNG được khôi phục:</div>${dsLoi(loi, 'err')}<p class="muted">Dữ liệu hiện tại trên máy không bị thay đổi.</p>`);
    return;
  }
  const khac = khacCongTyGiayPhep(r.j && r.j.state);
  if (khac) { modal('Không khôi phục – dữ liệu của công ty khác', `<div class="msg err">${esc(khac)}</div>`); return; }
  const j = r.j, cur = HakSaoLuu.tomTat(S), nw = r.v.tomTat;
  const cu = cur.ngayCuoi && nw.ngayCuoi && nw.ngayCuoi < cur.ngayCuoi, it = nw.phieu < cur.phieu;
  modal('Khôi phục dữ liệu', `<p>File <b>${esc(file.name)}</b> sao lưu lúc ${esc(j.savedAt ? new Date(j.savedAt).toLocaleString('vi-VN') : 'không rõ')}${r.nCT ? `, kèm ${r.nCT} file chứng thư PDF` : ''}${r.nLT ? `, ${r.nLT} tệp lưu trữ` : ''}.</p>
    ${bangSoSanh(cur, nw, 'Sau khi khôi phục')}
    ${cu || it ? `<div class="msg warn">Chú ý: file này ${cu ? 'cũ hơn dữ liệu hiện tại (ngày phiếu cuối sớm hơn)' : ''}${cu && it ? ' và ' : ''}${it ? 'có ít phiếu hơn dữ liệu hiện tại' : ''}.</div>` : ''}
    ${dsLoi(r.v.warnings)}
    <div class="msg warn">Toàn bộ dữ liệu phiếu hiện tại trên máy này sẽ bị thay thế. ${NATIVE ? 'Trước đó ứng dụng tự tạo bản an toàn <b>kho-truoc-khoi-phuc-…</b> trong thư mục sao lưu.' : ''} Tệp lưu trữ và chứng thư đang có không bị ghi đè.</div>`, [{ label: 'Hủy' }, { label: 'Khôi phục', cls: 'pri', fn: async () => {
      let an = null;
      try {
        const sv = await saveNow();
        if (sv && sv.ok === false) throw new Error('Chưa lưu được dữ liệu hiện tại: ' + (sv.error || 'không rõ nguyên nhân'));
        if (NATIVE && !r.goi) an = await window.native.safetyBackup('khoi-phuc-json');
      } catch (e) { toastLong('Dừng khôi phục, dữ liệu giữ nguyên: ' + loiIpc(e), 'warn'); return false; }

      let restored = j.state;
      if (r.goi) {
        try {
          const result = await window.native.bundleApply(r.goi.token, file.name);
          restored = result.state;
          an = result.backup;
        } catch (e) { toastLong('Không hoàn tất khôi phục ZIP: ' + loiIpc(e), 'warn'); return false; }
      }
      const previous = S;
      const st = Object.assign({}, restored); delete st._meta; Object.keys(st).forEach(k => { if (st[k] == null) delete st[k]; });
      S = Object.assign({ phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, canXe: [], canMap: {} }, st);
      if (r.goi) {
        savedSig = sigSnapshot();
        logSavedSeq = logSeq;
        dirty = false;
        lastSavedAt = new Date();
        dataVer++; resolvedCache = null; issuesCache = null;
      } else {
        log('KHOI_PHUC_SAO_LUU', null, file.name + (an ? ' (bản an toàn ' + an + ')' : ''));
        save();
        const result = await saveNow();
        if (!result.ok) {
          S = previous; dirty = false;
          dataVer++; resolvedCache = null; issuesCache = null;
          render();
          return false;
        }
      }
      applyTheme(); render();
      if (NATIVE && !r.goi) {
        try {
          if (r.nCT) await window.native.ctRestore(j.chungThu);
          if (r.nLT) {
            const result = await window.native.ltRestore(j.luuTru);
            if (result.bad.length) throw new Error(result.bad.length + ' tệp lưu trữ sai băm');
          }
        } catch (e) { toastLong('Đã lưu dữ liệu phiếu, nhưng khôi phục tệp đính kèm chưa hoàn tất: ' + loiIpc(e), 'warn'); return; }
      }
      toast('Đã khôi phục.' + (an ? ' Bản an toàn: ' + an : ''));
    } }]);
}
