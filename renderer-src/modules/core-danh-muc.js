// Mô-đun: core-danh-muc. Build ghép vào app.js tại dấu «MODULE:core-danh-muc» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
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
  // Kho cảng cho báo cáo dòng chảy hàng hóa: gồm cả kho đã ngừng dùng (khoXuatBan chỉ giữ kho đang dùng để chọn khi nhập).
  o.khoCang = dm.kho.filter(k => k.vaiTro === 'TRUNG_CHUYEN' || k.vaiTro === 'DOI_TAC').map(k => k.ma);
  const by = f => dm.hinhThuc.filter(f).map(h => h.ma);
  o.ttxbCodes = by(h => h.nhom === 'TTXB');
  o.chuyenCodes = by(h => h.nhom === 'CHUYEN_KHO' || h.nhom === 'TTXB' || (h.nhom === 'TRAO_DOI' && h.doiUng));
  o.dcCodes = by(h => h.nhom === 'DIEU_CHINH');
  o.noiBo = by(h => h.doiUng && h.nhom !== 'TTXB');
  return o;
}
// Chống trùng mã danh mục: bỏ khoảng trắng đầu/cuối, không phân biệt hoa/thường (L1 = l1 = « L1 »). boQua = chỉ số dòng đang sửa.
const maKey = s => String(s == null ? '' : s).normalize('NFC').trim().toUpperCase();
const trungMa = (ds, ma, boQua) => (ds || []).some((x, j) => j !== boQua && maKey(x.ma) === maKey(ma));
const loOf = ma => (S.danhMuc && S.danhMuc.lo || []).find(l => l.ma === ma);
const loDong = ma => { const l = loOf(ma); return !!l && l.trangThai === 'DONG'; };
// Lô kế tiếp (nhận tồn đầu từ kiểm kê) đã đóng, đang chờ duyệt đóng (đã kiểm kê) hoặc đã lưu trữ: không được mở lại / tính lại / hoàn tất đóng lô trước –
// phiếu tồn đầu lô sau đã nằm trong số liệu đã chốt (hoặc đã kiểm kê)
const loSauDaChot = kk => { const ls = kk && kk.loSau ? loOf(kk.loSau) : null; return ls && (ls.trangThai === 'DONG' || ls.trangThai === 'KIEM_KE' || ls.luuTru) ? ls : null; };
const loSauTrangThai = ls => (ls.luuTru ? 'đã lưu trữ' : ls.trangThai === 'KIEM_KE' ? 'đang chờ duyệt đóng (đã kiểm kê)' : 'đã đóng');
// Lô gõ tay (ô có gợi ý nhưng cho gõ tự do): khớp mã danh mục không phân biệt hoa/thường, khoảng trắng.
// Trước đây gõ "l01" khi danh mục có "L01" (đã đóng) thì loDong("l01") = false → phiếu vào lô "l01" mới, tự sinh trong danh mục.
// Trả { ma } (mã đúng trong danh mục), { ma, moi: true } (lô mới, chỉ khi o.choMoi) hoặc { loi }.
function loTuNhap(s, o = {}) {
  const k = maKey(s); if (!k) return { loi: 'Chưa nhập lô.' };
  const l = (S.danhMuc && S.danhMuc.lo || []).find(x => maKey(x.ma) === k);
  if (!l && o.choMoi) return { ma: String(s).normalize('NFC').trim(), moi: true };
  if (!l) return { loi: `Lô ${String(s).trim()} chưa có trong danh mục Lô – kiểm tra lại mã hoặc thêm lô ở Danh mục trước.` };
  if (l.trangThai === 'DONG' && !o.choDong) return { loi: `Lô ${l.ma} đã đóng.` };
  if (l.trangThai === 'KIEM_KE' && o.chanKiemKe) return { loi: `Lô ${l.ma} đang chờ duyệt đóng.` };
  return { ma: l.ma };
}
const loChoices = () => [...new Set([...(S.danhMuc.lo || []).map(l => l.ma), ...S.phieu.filter(p => !p.deleted).map(p => p.dot).filter(Boolean)])];
const loMoList = cur => (S.danhMuc.lo || []).filter(l => l.trangThai !== 'DONG' || l.ma === cur).map(l => l.ma);
const DT_LOAI = { MUON: 'Mượn / trả, trao đổi', KHACH: 'Khách mua (XB)', NCC: 'Nhà cung cấp', KHAC: 'Khác' };
const CHIEU = { NHAN_MUON: 'HAK đi mượn – nhận hàng', NHAN_TRA: 'Đối tác trả HAK', CHO_MUON: 'HAK cho mượn – giao hàng', DI_TRA: 'HAK đi trả' };
const dtOfHt = ht => ((S.danhMuc && S.danhMuc.doiTac) || []).find(d => d.htMuon === ht);
const ST = { THUC_TE: 'Đã ghi sổ', KE_HOACH: 'Kế hoạch', NHAP: 'Nháp', CHO_DUYET: 'Chờ duyệt' };
const curUser = () => access.username || 'None';
// Tên hiển thị trên giao diện: không hiện giá trị kỹ thuật 'None' (vẫn dùng curUser() khi ghi createdBy/nhật ký như cũ)
const curUserTen = () => access.username || (access.mode === 'account' ? 'Chưa đăng nhập' : '1 người sử dụng');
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
  const ok = h => (h.active || h.ma === cur) && (h.ma === cur || !['CDXB', 'DGL', 'CDTC', 'KET_QUA_LO', 'TON_DAU', 'DCAM'].includes(h.nhom)) && (!loai || (loai === 'SX' ? h.nhom === 'SAN_XUAT' : loai === 'XK' ? h.huong !== 'N' && h.nhom !== 'SAN_XUAT' : loai === 'TT' ? h.huong !== 'X' && h.nhom !== 'SAN_XUAT' : loai === 'CHUYEN' ? h.huong === 'NX' && (h.nhom === 'CHUYEN_KHO' || h.nhom === 'TTXB') : true));
  const hs = (S.danhMuc.hinhThuc || []).filter(ok);
  let h = (opt && opt.blank ? `<option value="">${opt.blank}</option>` : '') + hs.map(x => `<option value="${esc(x.ma)}" ${x.ma === cur ? 'selected' : ''}>${esc(x.ma)} — ${esc(x.ten)}</option>`).join('');
  if (cur && !hs.some(x => x.ma === cur)) h += `<option value="${esc(cur)}" selected>${esc(cur)} (ngoài danh mục)</option>`;
  return h;
}
