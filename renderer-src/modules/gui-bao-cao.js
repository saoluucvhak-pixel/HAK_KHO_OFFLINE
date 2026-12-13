// Mô-đun giao diện: gui-bao-cao. Build ghép vào app.js tại dấu «MODULE:gui-bao-cao» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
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
  const webChinhXac = c.webChinhXac !== undefined ? !!c.webChinhXac : true; // Mặc định true: Web App đã nâng cấp tiếp nhận candoiBDMTThucTe khớp 100%
  return { url: c.url || '', donVi, map, webChinhXac };
}
function gbcTinh(ngay, map) {
  const thm = E.thMap(S.tieuHao), cot = {}, tonDau = {}, r = { nhapGo: 0, damSX: 0, muonRa: 0, muonVao: 0, soPhieu: 0 };
  const dc = { mt: 0, ds: [] }; // Điều chỉnh KL: MT thay đổi do phiếu điều chỉnh/cân đối/kiểm kê/trung chuyển
  const xb = {}, tatToan = {}; // xuất bán trong ngày + bút toán tất toán (XB/CDXB/KQL) tại kho xuất hàng
  GBC_COT.forEach(([k]) => { if (k) { cot[k] = { mt: 0, bd: 0 }; xb[k] = { mt: 0, bd: 0, n: 0 }; tatToan[k] = { list: [] }; } });
  for (const p of RP()) {
    if (!E.isActive(p) || p.ngay > ngay) continue;
    const k = map[p.kho], c = E.calc(p, thm), dm = c.nMT + c.sMT - c.xMT, db = c.nBD + c.sBD - c.xBD;
    if (k) { cot[k].mt += dm; cot[k].bd += db; if (p.ngay < ngay) tonDau[k] = (tonDau[k] || 0) + dm; }
    if (p.ngay !== ngay) continue;
    r.soPhieu++;
    const nh = nhomHT(p.hinhThuc);
    if (p.loai === 'SX' || p.hinhThuc === 'NTP') {
      r.damSX += (c.nMT + c.sMT);
      if (p.hinhThuc === 'NTP') r.nhapGo += +p.klGo || 0;
    }
    if (nh === 'MUON' || /^MUON/.test(p.hinhThuc || '')) {
      if (p.loai === 'XK') r.muonRa += c.xMT;
      else r.muonVao += c.nMT + c.sMT;
    }
    if ((k === 'tienSa' || k === 'dungQuat') && ['XB', 'CDXB', 'KQL'].includes(p.hinhThuc)) {
      if (p.hinhThuc === 'XB' && p.loai === 'XK') { xb[k].mt += c.xMT; xb[k].bd += c.xBD; xb[k].n++; }
      else tatToan[k].list.push(p);
    }
    if (k && (GBC_NHOM_DC.includes(nh) || ['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'].includes(nh) || ['TC', 'TT', 'TTXB', 'TĐ'].includes(p.hinhThuc)) && Math.abs(dm) >= 0.005) {
      dc.mt += dm;
      dc.ds.push(p);
    }
  }
  const r2 = v => Math.round(v * 100) / 100;
  const out = { soPhieu: r.soPhieu, nhapGo: r2(r.nhapGo), damSX: r2(r.damSX), muonTra: r2(r.muonRa - r.muonVao), muonRa: r2(r.muonRa), muonVao: r2(r.muonVao), cot: {}, dung: new Set(Object.values(map).filter(Boolean)) };
  GBC_COT.forEach(([k]) => { if (k) out.cot[k] = { mt: r2(cot[k].mt), bd: r2(cot[k].bd) }; });
  // Tồn kho đầu ngày = tồn MT cuối ngày hôm trước của MỌI cột gửi (gồm Kho Tiên Sa / Dung Quất đang còn hàng): đúng cơ sở của "Đầu kỳ dự kiến" Web App
  // (= Tồn CK hôm trước gồm Cộng MT nhà máy + MT Tiên Sa + MT Dung Quất − MT thực tế đã bán). Trước 3.1.73 chỉ cộng kho nhà máy nên lệch đúng bằng MT kho xuất hàng còn tồn.
  out.tonDauNgay = r2(Object.keys(tonDau).reduce((a, k) => a + (out.dung.has(k) ? (tonDau[k] || 0) : 0), 0));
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
      doAmGui: E.r6((1 - xb[k].bd / xb[k].mt) * 100), mtThucTeGui: E.r6(xb[k].mt), venh: E.gbcVenhWeb(xb[k].mt, xb[k].bd, 2), // gửi đủ độ chính xác; venh = Web App (làm tròn 2 số) tính lại BDMT thực tế lệch bao nhiêu
      cuoiNgay: out.cot[k], tatToan: tt, ghiChu: ghiChu.slice(0, 300) };
    out.cot[k] = { mt: r2(cot[k].mt + xb[k].mt), bd: r2(cot[k].bd + xb[k].bd) };
  }
  // TÍNH ĐIỀU CHỈNH KL (cột O trên Web App):
  // Công thức trên Sheet: Nhập trong kỳ (AJ) = Tồn CK (AI) - Tồn đầu (E) + Mượn/trả (P) + Điều chỉnh KL (O)
  // Để Nhập trong kỳ ra đúng chuẩn MT dăm sản xuất từ gỗ keo (damSX), bảo toàn định mức khi có trung chuyển kho,
  // điều chỉnh chênh lệch hoặc hao hụt:
  const tonCKGui = r2(Object.keys(out.cot).reduce((a, k) => a + (out.dung.has(k) ? (out.cot[k].mt || 0) : 0), 0));
  const deltaTon = r2(tonCKGui - out.tonDauNgay);
  out.dieuChinh = r2(out.damSX - deltaTon - out.muonTra);
  out.dieuChinhDs = dc.ds;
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
  if (v.vetBai) { q.set('kiemKeVetBai', '1'); q.set('thoiDiemVetBai', v.vetBai.ngay); q.set('klUocTinhConLai', v.vetBai.mt); q.set('chenhLechVetBai', v.vetBai.clMt); if (v.vetBai.lo && v.vetBai.lo.length) q.set('loVetBaiApp', v.vetBai.lo.join(', ')); }
  if (v.candoi) { q.set('candoiCo', '1'); q.set('candoiKho', v.candoi.kho); q.set('candoiDoAm', v.candoi.doAmGui); q.set('candoiMTThucTe', v.candoi.mtThucTeGui); q.set('candoiBDMTThucTe', v.candoi.bdThucTe); q.set('candoiGhiChuApp', v.candoi.ghiChu); }
  if (appInfo && appInfo.version) q.set('phienBanApp', appInfo.version);
  return cf.url.replace(/[?#].*$/, '') + '?' + q.toString();
}
// ---- Lưu lại từng lần mở gửi: đúng số liệu đã điền sang Web App, để đối chiếu / tra cứu sau này ----
const GBC_NHAN = { nhapGo: 'Nhập gỗ keo', muonTra: 'Mượn / trả', dieuChinh: 'Điều chỉnh KL', tonDauNgayApp: 'Tồn đầu ngày (phần mềm)', soPhieuApp: 'Số phiếu trong ngày', kiemKeVetBai: 'Kiểm kê vét bãi', thoiDiemVetBai: 'Thời điểm vét bãi', klUocTinhConLai: 'KL ước tính còn lại', chenhLechVetBai: 'Chênh lệch vét bãi', loVetBaiApp: 'Lô vét bãi', candoiCo: 'Cân đối BDMT xuất hàng', candoiKho: 'Kho cân đối', candoiDoAm: 'Độ ẩm cân đối (%)', candoiMTThucTe: 'KL thực tế xuất MT', candoiBDMTThucTe: 'KL thực tế xuất BDMT', candoiGhiChuApp: 'Ghi chú cân đối', phienBanApp: 'Phiên bản App' };
const gbcNhan = k => { const m = k.match(/^(\w+?)(MT|BDMT)$/); if (m) { const c = GBC_COT.find(x => x[0] === m[1]); return (c ? c[1] : m[1]) + ' – ' + m[2]; } return GBC_NHAN[k] || k; };
function gbcThamSo(cf, ngay, v) { const o = {}; new URL(gbcLink(cf, ngay, v), 'https://script.google.com').searchParams.forEach((val, k) => { if (!['nguon', 'phienBanApp', 'donVi', 'ngayTonKho'].includes(k)) o[k] = val; }); return o; }
const gbcLichSu = () => ((S.company && S.company.dongBo && S.company.dongBo.lichSuGui) || []);
const gbcLanTruoc = (ngay, donVi) => gbcLichSu().filter(x => x.ngay === ngay && x.donVi === donVi);
function gbcKhac(a, b) { // các mục khác nhau giữa 2 bộ số liệu đã / sẽ gửi
  const out = [], keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  keys.forEach(k => { const x = a[k], y = b[k], nx = parseFloat(x), ny = parseFloat(y), so = x != null && y != null && isFinite(nx) && isFinite(ny) && /^-?[\d.]+$/.test(String(x)) && /^-?[\d.]+$/.test(String(y)); if (so ? Math.abs(nx - ny) > 0.0049 : String(x ?? '') !== String(y ?? '')) out.push({ k, truoc: x, nay: y }); });
  return out;
}
function radarKhoHienTai(shouldCompare = () => true) {
  const cf = gbcCfg();
  const history = gbcLichSu().filter(row => row.donVi === cf.donVi);
  return E.radarDoiSoat3Ben(S.canXe, RP(), history, {
    soSanhBanGui: (ngay, thamSo) => shouldCompare(ngay)
      ? gbcKhac(thamSo, gbcThamSo(cf, ngay, gbcTinh(ngay, cf.map))).length === 0
      : null,
  });
}
const gbcSoTxt = x => (x == null ? '—' : isFinite(parseFloat(x)) && /^-?[\d.]+$/.test(String(x)) ? f2(parseFloat(x)) : esc(String(x)));
function gbcXemLan(r) {
  const rows = Object.entries(r.thamSo).map(([k, v]) => `<tr><td>${esc(gbcNhan(k))}</td><td class="num">${gbcSoTxt(v)}</td></tr>`).join('');
  modal(`Số liệu đã điền sang Web App – ngày ${dVN(r.ngay)} · lần ${r.lan}`, `<p class="muted">${esc(r.donVi)} · mở lúc ${esc(r.luc)}${r.phienBan ? ' · phần mềm bản ' + esc(r.phienBan) : ''}${r.daLuu ? ' · <b>đã xác nhận lưu trên Web App lúc ' + esc(r.daLuu) + '</b>' : ' · chưa xác nhận đã bấm Lưu trên Web App'}</p><table class="g compact"><thead><tr><th>Mục</th><th class="num">Giá trị đã điền</th></tr></thead><tbody>${rows}</tbody></table>`, [{ label: 'Đóng', cls: 'pri' }]);
}
// Cảnh báo độ vênh khi gửi: Web App làm tròn độ ẩm / MT thực tế 2 chữ số rồi tự tính lại BDMT thực tế → lệch so với phần mềm.
// Tắt khi Web App đã cập nhật bản vá (Cài đặt gửi báo cáo → "Web App đã vá làm tròn", mặc định bật). Xem docs/WEBAPP_DONG_BO.md.
function gbcVenhHtml(v, cf) {
  const c = v.candoi;
  const cx = cf && cf.webChinhXac !== undefined ? cf.webChinhXac : ((S.company && S.company.dongBo && S.company.dongBo.webChinhXac !== undefined) ? S.company.dongBo.webChinhXac : true);
  if (!c || !c.venh || cx) return '';
  const kg = Math.round(c.venh.venh * 1000); if (Math.abs(kg) < 5) return '';
  return `<div class="msg warn"><b>Độ vênh khi gửi (${esc(c.kho)}):</b> Web App cũ làm tròn độ ẩm cân đối (${f4(c.doAmGui)}% → ${f2(c.doAm)}%) rồi tự tính lại BDMT thực tế = <b>${f2(c.venh.bdWeb)}</b> thay vì <b>${f2(c.bdThucTe)}</b> của phần mềm → <b>${kg > 0 ? '+' : '−'}${Math.abs(kg).toLocaleString('vi-VN')} kg khô</b>. Với Web App đã nâng cấp nhận trực tiếp candoiBDMTThucTe, số liệu sẽ khớp 100% từng kg khô; hãy bật "Web App đã vá làm tròn" ở Cài đặt gửi báo cáo để tắt cảnh báo này.</div>`;
}
function gbcCaiDatHtml() {
  const cf = gbcCfg();
  return `<div class="panel"><details open><summary style="cursor:pointer;padding:14px 16px;font-weight:700">Cài đặt gửi báo cáo tồn ngày lên Web App <span class="muted" style="font-weight:400">${cf.url ? '· đã có địa chỉ' : '· chưa có địa chỉ'}</span></summary>
      <div class="form">
        <label for="gb_url">Địa chỉ Web App</label><input id="gb_url" value="${esc(cf.url)}" placeholder="https://script.google.com/macros/s/…/exec">
        <div class="full muted">Lấy trong Apps Script: Triển khai → Quản lý triển khai → sao chép URL ứng dụng web (kết thúc bằng /exec).</div>
        <label for="gb_dv">Đơn vị báo cáo</label><select id="gb_dv">${GBC_DONVI.map(d => `<option ${d === cf.donVi ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
        ${(S.danhMuc.kho || []).map(k => `<label>Kho ${esc(k.ma)}</label><select data-gbk="${esc(k.ma)}">${GBC_COT.map(([c, t]) => `<option value="${c}" ${cf.map[k.ma] === c ? 'selected' : ''}>${t}</option>`).join('')}</select>`).join('')}
        <label for="gb_cx">Web App đã vá làm tròn</label><div><label><input type="checkbox" id="gb_cx" ${cf.webChinhXac ? 'checked' : ''}> Web App nhận trực tiếp BDMT thực tế và độ ẩm đủ độ chính xác (mặc định bật khớp 100%; tắt nếu Web App chưa nâng cấp để theo dõi cảnh báo vênh)</label></div>
        <div class="full"><button class="btn sm" id="gb_luu">Lưu cài đặt</button></div>
      </div></details></div>
      <div class="panel" style="margin-top:16px"><header><h2>Mã nguồn Web App đồng bộ (Apps Script)</h2><span class="hint">Bản chuẩn chính thức từ saoluucvhak-pixel/TH_NHAPKHO_HAK (nhánh main)</span></header>
        <div class="pad">
          <p class="muted" style="margin-bottom:12px">Để đồng bộ báo cáo chuẩn xác từng kg khô giữa phần mềm kho và Web App Google Sheet, bạn chỉ cần mở dự án <b>Google Apps Script</b> của Web App, sao chép mã nguồn bên dưới và dán đè vào 2 tệp tương ứng:</p>
          <div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">
            <button class="btn sm pri" id="gbc_cp_cgs" type="button">📋 Sao chép Code.gs (Apps Script)</button>
            <button class="btn sm pri" id="gbc_cp_html" type="button">📋 Sao chép Index.html (Giao diện Web App)</button>
            <button class="btn sm" id="gbc_view_cgs" type="button">👁 Xem trước Code.gs</button>
            <button class="btn sm" id="gbc_view_html" type="button">👁 Xem trước Index.html</button>
          </div>
          <div class="msg ok" style="font-size:13px;line-height:1.6">
            <b>3 bước triển khai nhanh:</b><br>
            1. Mở dự án Google Apps Script của Web App: dán mã <b>Code.gs</b> vào tệp <code>Code.gs</code> và dán mã <b>Index.html</b> vào tệp <code>Index.html</code>.<br>
            2. Bấm nút <b>Triển khai</b> → <b>Quản lý triển khai</b> → bấm biểu tượng cây bút (Chỉnh sửa) → chọn <b>Phiên bản mới</b> → <b>Triển khai</b>.<br>
            3. Sao chép URL kết thúc bằng <code>/exec</code> dán vào ô <b>Địa chỉ Web App</b> ở trên và bấm <b>Lưu cài đặt</b>.
          </div>
          <div id="gbc_code_box" hidden style="margin-top:12px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <b id="gbc_code_title">Xem mã</b>
              <button class="btn sm" type="button" id="gbc_code_close">Đóng khung xem</button>
            </div>
            <textarea id="gbc_code_txt" readonly style="width:100%;height:320px;font-family:monospace;font-size:12px;background:var(--bg-box);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:8px"></textarea>
          </div>
        </div>
      </div>`;
}
function gbcCaiDatBind() {
  if (!$('#gb_luu')) return;
    $('#gb_luu').onclick = () => {
      const url = $('#gb_url').value.trim(), map = {};
      document.querySelectorAll('[data-gbk]').forEach(s => { map[s.dataset.gbk] = s.value; });
      if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/(exec|dev)$/.test(url.replace(/[?#].*$/, ''))) return toast('Địa chỉ Web App phải có dạng https://script.google.com/macros/s/…/exec');
      const dupe = GBC_NHA_MAY.concat(['tienSa', 'dungQuat']).filter(c => Object.values(map).filter(x => x === c).length > 1);
      S.company = Object.assign({}, S.company, { dongBo: Object.assign({}, (S.company || {}).dongBo, { url, donVi: $('#gb_dv').value, map, webChinhXac: !!$('#gb_cx').checked }) });
      log('CAI_DAT', null, 'Cài đặt gửi báo cáo tồn ngày: ' + $('#gb_dv').value);
      save(); render(); toast(dupe.length ? 'Đã lưu. Lưu ý: nhiều kho cùng gửi vào một cột – số sẽ được cộng dồn.' : 'Đã lưu cài đặt gửi báo cáo.');
    };

    const copyText = async (text, name) => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        toast(`Đã sao chép toàn bộ mã ${name} vào bộ nhớ tạm!`);
      } catch (e) {
        toast(`Lỗi sao chép ${name}: ` + (e.message || e));
      }
    };

    const cpCgs = $('#gbc_cp_cgs');
    if (cpCgs) {
      cpCgs.onclick = async () => {
        if (typeof WEBAPP_SOURCE === 'undefined') return toast('Chưa nạp bộ nguồn Web App.');
        cpCgs.disabled = true;
        try {
          const src = await WEBAPP_SOURCE.getCodeGs();
          await copyText(src, 'Code.gs');
        } catch (e) {
          toast('Lỗi giải nén Code.gs: ' + (e.message || e));
        } finally {
          cpCgs.disabled = false;
        }
      };
    }

    const cpHtml = $('#gbc_cp_html');
    if (cpHtml) {
      cpHtml.onclick = async () => {
        if (typeof WEBAPP_SOURCE === 'undefined') return toast('Chưa nạp bộ nguồn Web App.');
        cpHtml.disabled = true;
        try {
          const src = await WEBAPP_SOURCE.getIndexHtml();
          await copyText(src, 'Index.html');
        } catch (e) {
          toast('Lỗi giải nén Index.html: ' + (e.message || e));
        } finally {
          cpHtml.disabled = false;
        }
      };
    }

    const viewCgs = $('#gbc_view_cgs');
    const viewHtml = $('#gbc_view_html');
    const box = $('#gbc_code_box');
    const boxTxt = $('#gbc_code_txt');
    const boxTitle = $('#gbc_code_title');
    const boxClose = $('#gbc_code_close');

    if (boxClose) {
      boxClose.onclick = () => { if (box) box.hidden = true; };
    }

    if (viewCgs) {
      viewCgs.onclick = async () => {
        if (typeof WEBAPP_SOURCE === 'undefined') return toast('Chưa nạp bộ nguồn Web App.');
        try {
          const src = await WEBAPP_SOURCE.getCodeGs();
          if (box && boxTxt && boxTitle) {
            boxTitle.textContent = 'Mã nguồn Code.gs (Apps Script)';
            boxTxt.value = src;
            box.hidden = false;
            box.scrollIntoView({ behavior: 'smooth' });
          }
        } catch (e) {
          toast('Lỗi đọc Code.gs: ' + (e.message || e));
        }
      };
    }

    if (viewHtml) {
      viewHtml.onclick = async () => {
        if (typeof WEBAPP_SOURCE === 'undefined') return toast('Chưa nạp bộ nguồn Web App.');
        try {
          const src = await WEBAPP_SOURCE.getIndexHtml();
          if (box && boxTxt && boxTitle) {
            boxTitle.textContent = 'Mã nguồn Index.html (Giao diện Web App)';
            boxTxt.value = src;
            box.hidden = false;
            box.scrollIntoView({ behavior: 'smooth' });
          }
        } catch (e) {
          toast('Lỗi đọc Index.html: ' + (e.message || e));
        }
      };
    }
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
      ${gbcVenhHtml(v, cf)}
      ${am.length ? `<div class="msg err">Tồn đang âm ở ${esc(am.join(', '))} – Web App không nhận số âm. Kiểm tra lại phiếu trước khi gửi. ${dcamNutLap('')}</div>` : ''}
      <table class="g compact"><thead><tr><th>Mục trên Web App</th><th class="num">MT</th><th class="num">BDMT</th><th>Cách tính trong phần mềm</th></tr></thead><tbody>
      ${GBC_COT.filter(([k]) => k && v.dung.has(k)).map(([k, t]) => row(t, v.cot[k].mt, v.cot[k].bd, (v.candoi && v.candoi.cot === k ? `Tồn cuối ngày kho ${esc(Object.keys(cf.map).filter(m => cf.map[m] === k).join(', '))} (${f2(v.candoi.cuoiNgay.mt)} MT / ${f2(v.candoi.cuoiNgay.bd)} BDMT) + lượng xuất bán trong ngày – Web App lấy làm "MT kho", ngày sau trừ KL thực tế ra đúng tồn thật` : 'Tồn cuối ngày kho ' + esc(Object.keys(cf.map).filter(m => cf.map[m] === k).join(', '))))).join('')}
      ${row('Nhập gỗ keo trong ngày', v.nhapGo, null, 'Tổng KL gỗ keo của phiếu NTP trong ngày')}
      ${row('Mượn / trả', v.muonTra, null, `Cho mượn/trả đi ${f2(v.muonRa)} − nhận mượn/được trả ${f2(v.muonVao)} (dương = hàng ra, âm = hàng vào)`)}
      ${row('Tồn kho đầu ngày (đối chiếu)', v.tonDauNgay, null, 'Tổng tồn MT cuối ngày hôm trước của MỌI kho gửi (kể cả Tiên Sa / Dung Quất còn hàng) = Đầu kỳ dự kiến của Web App; Web App giữ số của nó, số này chỉ để so')}
      ${row('Điều chỉnh KL (chênh lệch độ ẩm)', v.dieuChinh, null, v.dieuChinhDs.length ? `= Điều chỉnh bù để "Nhập trong kỳ" trên Web App khớp đúng ${f2(v.damSX)} MT dăm sản xuất (gồm ${v.dieuChinhDs.length} phiếu ${esc([...new Set(v.dieuChinhDs.map(p => p.hinhThuc))].join(', '))}) – bảo toàn định mức khi có trung chuyển kho, hao hụt hoặc điều chỉnh` : (Math.abs(v.dieuChinh) >= 0.005 ? `= Điều chỉnh bù ${f2(v.dieuChinh)} MT để "Nhập trong kỳ" trên Web App khớp đúng ${f2(v.damSX)} MT dăm sản xuất – định mức không bị lệch` : 'Không có chênh lệch / điều chỉnh trong ngày'))}
      </tbody></table>
      <h3 style="margin:16px 0 6px">Cân đối BDMT xuất hàng</h3>
      ${v.candoi ? `<table class="g compact"><tbody>
        ${row('Kho xuất hàng cần cân đối', null, null, esc(v.candoi.kho) + ` – ${v.candoi.n} phiếu xuất bán trong ngày`)}
        ${row('Khối lượng thực tế', v.candoi.mtThucTe, v.candoi.bdThucTe, 'Tổng phiếu xuất bán (XB) trong ngày – Web App nhận trực tiếp candoiBDMTThucTe khớp 100%')}
        <tr><td>Độ ẩm cân đối (%)</td><td class="num">${f2(v.candoi.doAm)}</td><td></td><td class="muted" style="font-size:12.5px">= 100% − độ khô xuất bán (${f4(v.candoi.bdThucTe / v.candoi.mtThucTe)})</td></tr>
        <tr><td>Điều chỉnh MT / BDMT</td><td class="num">0,00</td><td class="num">0,00</td><td class="muted" style="font-size:12.5px">Đã tất toán trong phần mềm – Web App không tính lại. ${v.candoi.tatToan.length ? 'Phiếu tất toán: ' + esc(v.candoi.tatToan.map(p => p.soCT || p.hinhThuc).join(', ')) : 'Ngày này không có phiếu CDXB/KQL tại kho xuất hàng.'}</td></tr>
        </tbody></table>${v.xbKhoKhac.length ? `<div class="msg warn">Ngày này còn xuất bán ở ${esc(v.xbKhoKhac.map(k => k === 'tienSa' ? 'Kho Tiên Sa' : 'Kho Dung Quất').join(', '))} – Web App mỗi lần chỉ cân đối 1 kho, kho còn lại nhập tay trên Web App.</div>` : ''}`
      : '<p class="muted">Không có phiếu xuất bán tại kho xuất hàng trong ngày – không gửi cân đối.</p>'}
      <h3 style="margin:16px 0 6px">Kiểm kê vét bãi</h3>
      ${v.vetBai ? `<table class="g compact"><tbody>
        ${row('Thời điểm vét bãi', null, null, esc(v.vetBai.ngay) + ' – biên bản kiểm kê lô ' + esc(v.vetBai.lo.join(', ')))}
        ${row('KL ước tính còn lại ở kho', v.vetBai.mt, v.vetBai.bd, 'Tồn thực tế theo biên bản (MT = BDMT ÷ độ khô kiểm kê) – Web App nhận cột MT')}
        ${row('Chênh lệch sau vét bãi', v.vetBai.clMt, v.vetBai.clBd, 'Thực tế − sổ sách lúc kiểm kê – Web App nhận cột MT')}
        </tbody></table>` : '<p class="muted">Không có biên bản kiểm kê lô đúng ngày này – không gửi vét bãi.</p>'}
      <div class="bar-f" style="margin-top:12px"><button class="btn pri" id="gb_gui" ${urlOk && !am.length ? '' : 'disabled'}>Mở Web App để gửi</button>${urlOk ? '' : '<span class="muted">Chưa có địa chỉ Web App – nhập ở <a href="#cai-dat?tab=dongbo">Cài đặt &amp; sao lưu → Cài đặt gửi báo cáo</a>.</span>'}</div>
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
        ${khac.length ? `<p><b>Số liệu khác lần trước:</b></p><table class="g compact"><tbody>${khac.map(d => `<tr><td>${esc(gbcNhan(d.k))}</td><td class="num">${gbcSoTxt(d.truoc)}</td><td class="num"><b>${gbcSoTxt(d.nay)}</b></td></tr>`).join('')}</tbody></table>` : '<p>Số liệu <b>giống hệt</b> lần trước – không cần gửi lại nếu lần trước đã bấm Lưu.</p>'}`, [{ label: 'Hủy' }, { label: 'Vẫn mở', cls: 'pri', fn: go }]);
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
    $('#nk_q').oninput = e => { NKK.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#nk_q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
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
      ${['nxt', 'the', 'ct', 'muonCT', 'dcCT', 'kql', 'hh', 'dh', 'cdxb', 'nkk'].includes(BC.kind) ? sel('bdot', L.dot, BC.dot, 'Mọi lô') : ''}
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
