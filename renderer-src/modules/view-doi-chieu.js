// Mô-đun: view-doi-chieu. Build ghép vào app.js tại dấu «MODULE:view-doi-chieu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Đối chiếu liên kho & đối tác ----------
const LK = { tab: 'cap', st: '', kho: '', dot: '', tu: '', den: '', dt: null, dtHt: '', dtTen: '' };
const LK_ST = { KHOP: 'Khớp', DA_CL: 'Đã có phiếu CL', THIEU_CL: 'THIẾU phiếu CL', CL_LECH: 'CL sai số', CL_THUA: 'CL thừa', THIEU_NHAP: 'Thiếu phiếu nhập', THIEU_XUAT: 'Thiếu phiếu xuất', KHAC_DOT: 'Khác đợt', CHUA_CO_DK: 'Chưa có độ khô nhập', LECH_MT: 'Lệch MT', NHAP_TRUOC_XUAT: 'Nhập trước xuất sau', LECH: 'Lệch', THIEU_BEN_MINH: 'Thiếu bên mình', THIEU_BEN_DT: 'Thiếu bên đối tác' };
const lkXau = st => ['KHOP', 'DA_CL'].includes(st) ? 'ok' : (['CHUA_CO_DK', 'NHAP_TRUOC_XUAT'].includes(st) ? 'warn' : 'err');
function lkCap() {
  let rows = E.doiChieuCap(RP(), cfg());
  rows = rows.filter(r => {
    const p = r.x || r.n;
    const matchSt = !LK.st || r.status === LK.st || (LK.st === 'LECH_MT' && r.coLechMT) || (LK.st === 'NHAP_TRUOC_XUAT' && r.nhapTruocXuat);
    return matchSt && (!LK.kho || p.kho === LK.kho || (r.n && r.n.kho === LK.kho)) && (!LK.dot || p.dot === LK.dot || (r.n && r.n.dot === LK.dot)) && (!LK.tu || p.ngay >= LK.tu) && (!LK.den || p.ngay <= LK.den);
  });
  return rows.sort((a, b) => (a.x || a.n).ngay.localeCompare((b.x || b.n).ngay));
}
function lkCapAoa(rows) {
  return [['Ngày', 'Hình thức', 'Đợt', 'Số phiếu xuất', 'Kho xuất', 'MT xuất', 'BDMT xuất (ghi sổ)', 'Kho nhập', 'MT nhập', 'BDMT nhập (thực tế)', 'Lệch ngày (Nhập − Xuất)', 'Lệch MT', 'Chênh lệch BDMT', 'Phiếu CL (BDMT, +nhập lại / −xuất thêm)', 'Trạng thái', 'Ghi chú']].concat(rows.map(r => { const p = r.x || r.n;
    return [p.ngay, p.hinhThuc, p.dot || '', r.x ? r.x.soCT || '' : '', r.x ? r.x.kho : '', r.x ? E.r6(r.x.mt) : '', r.bdX == null ? '' : E.r6(r.bdX), r.n ? r.n.kho : '', r.n ? E.r6(r.n.mt) : '', r.bdN == null ? '' : E.r6(r.bdN), r.lechNgay == null ? '' : r.lechNgay, r.lechMT == null ? '' : E.r6(r.lechMT), r.chenh == null ? '' : E.r6(r.chenh), r.cl ? E.r6(r.clBdmt) : '', LK_ST[r.status], r.ghiChu.join(' ')]; }));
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
function lkTomTat(rows) {
  const c = {};
  rows.forEach(r => {
    c[r.status] = (c[r.status] || 0) + 1;
    if (r.coLechMT) c.LECH_MT = (c.LECH_MT || 0) + 1;
    if (r.nhapTruocXuat) c.NHAP_TRUOC_XUAT = (c.NHAP_TRUOC_XUAT || 0) + 1;
  });
  return Object.entries(c).map(([k, v]) => `<span class="lv ${lkXau(k) === 'err' ? 'CAO' : lkXau(k) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[k]}: ${v}</span>`).join(' ');
}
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
    <label for="th_kx">Kho xuất</label><select id="th_kx">${ko(khos[0] && khos[0].ma)}</select><label for="th_mx">MT xuất</label><input inputmode="decimal" id="th_mx"><label for="th_dx">Độ khô xuất</label><input inputmode="decimal" id="th_dx" placeholder="VD 0,5000">
    <label for="th_kn">Kho nhập</label><select id="th_kn">${ko(khos[1] && khos[1].ma)}</select><label for="th_mn">MT nhập</label><input inputmode="decimal" id="th_mn"><label for="th_dn">Độ khô nhập</label><input inputmode="decimal" id="th_dn" placeholder="trống = lấy theo độ khô xuất"></div>
    <div id="th_kq" style="margin-top:10px"></div><p class="muted">Dựng hai phiếu tạm rồi tính bằng đúng bộ máy của phần mềm (ghép cặp, độ khô, chênh lệch). Không lưu gì vào sổ.</p>`,
    [{ label: 'Đóng' }]);
  const run = () => {
    const d = $('#dlg'), v = id => d.querySelector(id).value, nm = id => { const x = E.toNum(v(id)); return x == null ? NaN : x; };   // ô số kiểu Việt (0,5000 / 1.234,5)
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
    const pl = pmLocPhieu(j.phieu); j.phieu = pl.ok; if (pl.bo.length) toastLong(`Bỏ ${pl.bo.length} dòng không hợp lệ trong file đối tác (mã, ngày yyyy-mm-dd, loại TT / XK hoặc MT / BDMT không phải số).`, 'warn');
    LK.dt = j; LK.dtTen = file.name; const tat = String((j.tu || {}).tat || '').toUpperCase(), hs = htMuonList();
    LK.dtHt = (hs.find(h => { const dt = dtOfHt(h.ma); return dt && (String(dt.ma).toUpperCase() === tat || new RegExp('\\b' + tat + '\\b', 'i').test(dt.ten || '')); }) || hs[0] || {}).ma || ''; render(); };
  f.click();
}

// Hộp thoại tạo phiếu đối ứng còn thiếu (tạo phiếu nhập từ phiếu xuất HOẶC tạo phiếu xuất từ phiếu nhập khi nhập trước)
function lkTaoDoiUngModal(id) {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – chỉ xem.');
  const goc = S.phieu.find(p => p.id === id && !p.deleted); if (!goc) return;
  if (daKhoa(goc.ngay) || loDong(goc.dot)) return toast('Phiếu thuộc kỳ đã khóa sổ hoặc lô đã đóng.');
  const isX = goc.loai === 'XK', c = cfg();
  const hTD = (S.danhMuc.hinhThuc.find(h => h.ma === goc.hinhThuc) || {}).nhom === 'TRAO_DOI', kDT = hTD && khoCuaDT(goc.doiTac || ((dtOfHt(goc.hinhThuc) || {}).ma));
  const khoDf = kDT ? kDT.ma : c.ttxbCodes.includes(goc.hinhThuc) ? (isX ? c.khoTrungChuyen : c.khoNhaMay) : (goc.kho === c.khoTrungChuyen ? c.khoNhaMay : c.khoTrungChuyen);
  const d = modal(`Tạo phiếu ${isX ? 'nhập' : 'xuất'} đối ứng cho ${goc.soCT || goc.id}`, `<div class="kv">
      <span>Phiếu gốc đã nhập</span><b>${LOAI[goc.loai]} ${esc(goc.soCT || '')} · kho ${esc(goc.kho)} · ngày ${dVN(goc.ngay)} · lô ${esc(goc.dot)}</b>
      <span>Khối lượng · Hình thức</span><b>${f2(goc.mt)} MT · ${esc(goc.hinhThuc)}</b>
    </div>
    <div class="form" style="margin-top:10px">
      <label for="tdu_kho">${isX ? 'Kho nhận (nhập vào)' : 'Kho xuất (xuất từ)'}</label><select id="tdu_kho">${khoOptions(khoDf)}</select>
      <label for="tdu_ngay">Ngày ghi sổ</label><input type="date" id="tdu_ngay" value="${esc(goc.ngay)}">
      <label for="tdu_dot">Lô (đợt)</label><select id="tdu_dot">${loMoList(goc.dot).map(m => `<option ${m === goc.dot ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
      <label for="tdu_mt">Số lượng tươi (MT)</label><input id="tdu_mt" inputmode="decimal" value="${vnIn(goc.mt, 4)}">
      <label for="tdu_dk">Độ khô ${isX ? 'nhập thực tế' : 'xuất'}</label><input id="tdu_dk" inputmode="decimal" value="" placeholder="${isX ? 'trống = lấy theo độ khô phiếu xuất' : 'trống = tự tính theo kho xuất'}">
    </div>
    <div id="tdu_err"></div>
    <p class="muted">${isX ? 'Nếu để trống độ khô: phiếu nhập tự lấy theo độ khô phiếu xuất. Nếu nhập độ khô thực tế khác độ khô xuất hoặc MT khác MT xuất: phần mềm tự tính chênh lệch.' : 'Trường hợp nhập phiếu nhập trước: tạo bổ sung phiếu xuất đối ứng ở kho đi và tự động ghép cặp với phiếu nhập này.'}</p>`,
    [{ label: 'Hủy' }, { label: `Tạo phiếu ${isX ? 'nhập' : 'xuất'} & Ghép cặp`, cls: 'pri', fn: dd => {
      const khoDoi = dd.querySelector('#tdu_kho').value.trim().toUpperCase();
      const ngay = dd.querySelector('#tdu_ngay').value, dot = dd.querySelector('#tdu_dot').value;
      const mt = E.toNum(dd.querySelector('#tdu_mt').value), dk = E.toNum(dd.querySelector('#tdu_dk').value);
      const err = [];
      if (!khoDoi || khoDoi === goc.kho) err.push('Kho đối ứng phải khác kho của phiếu gốc.');
      if (!ngay) err.push('Chưa chọn ngày ghi sổ.');
      if (daKhoa(ngay)) err.push(`Ngày ${dVN(ngay)} thuộc kỳ đã khóa sổ.`);
      if (!dot || loDong(dot)) err.push('Lô không hợp lệ hoặc đã đóng.');
      if (!(mt > 0)) err.push('Số lượng MT phải > 0.');
      if (dk != null && !(dk > 0 && dk < 1)) err.push('Độ khô phải nằm trong khoảng 0–1.');
      if (!err.length && !isX) {
        const xv = kiemXuatVuot({ loai: 'XK', kho: khoDoi, ngay, mt, trangThai: 'THUC_TE' }, null);
        if (xv && (xv.chan || !dd.dataset.xvOk)) { err.push(xv.msg); if (!xv.chan) dd.dataset.xvOk = '1'; }
      }
      if (err.length) { dd.querySelector('#tdu_err').innerHTML = err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''); return false; }
      snapshotUndo();
      const dkt = isX ? (dk != null ? 'TAY' : 'THEO_XUAT') : (dk != null ? 'TAY' : (isAutoDk(khoMethod(khoDoi)) ? khoMethod(khoDoi) : 'BQ_TT'));
      const kq = E.xuLyChenhLechCap(S.phieu, 'TAO_DOI_UNG', {
        idX: isX ? goc.id : null, idN: isX ? null : goc.id, khoDoiUng: khoDoi, ngay, dot, mt,
        doKho: dk, doKhoTheo: dkt, newId: uid(isX ? 'TT' : 'XK'), at: nowStr(), by: curUser()
      });
      if (!kq.ok) { dd.querySelector('#tdu_err').innerHTML = `<div class="msg err">${esc(kq.loi)}</div>`; return false; }
      if (dk == null && Math.abs(mt - (goc.mt || 0)) >= 0.005) {
        const rx = RP().find(p => p.id === kq.x.id);
        E.xuLyChenhLechCap(S.phieu, 'GHI_CL', { idX: kq.x.id, idN: kq.n.id, dkX: rx && rx.doKho, at: nowStr(), by: curUser() });
      }
      log('THEM', kq.moi.id, `Tạo phiếu ${isX ? 'nhập' : 'xuất'} đối ứng & ghép với ${goc.soCT || goc.id}`);
      save(); render(); toast(`Đã tạo phiếu ${isX ? 'nhập' : 'xuất'} đối ứng tại kho ${khoDoi} và ghép cặp.`);
    } }]);
  d.style.width = 'min(640px,96vw)';
}

// Hộp thoại gợi ý ghép cặp tự động cho các phiếu nhập – xuất trung chuyển nhập rời trước / sau
function lkGoiYGhepModal() {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – chỉ xem.');
  const cands = E.goiYGhepCap(RP(), cfg(), { maxDays: 31 }).filter(c => !daKhoa(c.x.ngay) && !daKhoa(c.n.ngay) && !loDong(c.x.dot) && !loDong(c.n.dot));
  if (!cands.length) return modal('Đối chiếu & Ghép cặp tự động', '<div class="msg ok">Không tìm thấy cặp phiếu xuất – nhập trung chuyển rời nào chưa ghép trong phạm vi 31 ngày.</div><p class="muted">Nếu mới nhập một đầu (chỉ mới có phiếu xuất hoặc chỉ mới có phiếu nhập), dùng nút <b>+ Tạo nhập</b> / <b>+ Tạo xuất</b> trên dòng tương ứng.</p>', [{ label: 'Đóng' }]);
  const d = modal(`Gợi ý ghép ${cands.length} cặp phiếu nhập – xuất trung chuyển (nhập trước – xuất sau)`,
    `<p>Phần mềm tự động đối chiếu các phiếu xuất chưa có phiếu nhập (<b>Thiếu phiếu nhập</b>) và phiếu nhập chưa có phiếu xuất (<b>Thiếu phiếu xuất</b>) theo hình thức, kho đi → kho đến, ngày và khối lượng gần nhất:</p>
    <div class="bar-f" style="padding:6px 0">
      <label><input type="checkbox" id="gg_dot" checked> Đồng bộ đợt (lô) theo phiếu xuất nếu khác đợt</label>
      <label>Xử lý chênh lệch sau khi ghép:
        <select id="gg_mode">
          <option value="GIU_CL">Giữ số cân 2 đầu & tự lập phiếu chênh lệch (CL)</option>
          <option value="THEO_XUAT">Chuẩn hóa phiếu nhập theo phiếu xuất (khớp MT & BDMT)</option>
          <option value="THEO_NHAP">Chuẩn hóa phiếu xuất theo phiếu nhập (khớp MT theo thực nhận)</option>
          <option value="DONG_BO_NGAY">Đồng bộ ngày ghi sổ về cùng ngày xuất (xóa lệch ngày trước/sau)</option>
        </select>
      </label>
    </div>
    <div class="tw" style="max-height:52vh"><table class="g compact nostick"><thead><tr>
      <th><input type="checkbox" id="gg_all" checked></th><th>Hình thức</th><th>Phiếu xuất (Kho đi)</th><th class="num">MT xuất</th><th>Phiếu nhập (Kho đến)</th><th class="num">MT nhập</th><th>Lệch ngày (Trước/Sau)</th><th class="num">Lệch MT</th><th class="num">Chênh BDMT</th>
    </tr></thead><tbody>
    ${cands.map((c, i) => `<tr>
      <td><input type="checkbox" class="gg_chk" data-idx="${i}" checked></td>
      <td><b>${esc(c.x.hinhThuc)}</b></td>
      <td><b>${esc(c.x.kho)}</b> · ${dVN(c.x.ngay)}<br><span class="muted">${esc(c.x.soCT || c.x.id)} · lô ${esc(c.x.dot || '—')}</span></td>
      <td class="num">${f2(c.x.mt)}</td>
      <td><b>${esc(c.n.kho)}</b> · ${dVN(c.n.ngay)}<br><span class="muted">${esc(c.n.soCT || c.n.id)} · lô ${esc(c.n.dot || '—')}${c.khacDot ? ' <b class="neg">(khác đợt)</b>' : ''}</span></td>
      <td class="num">${f2(c.n.mt)}</td>
      <td>${c.lechNgay === 0 ? '<span class="muted">Cùng ngày</span>' : c.lechNgay < 0 ? `<span class="lv TRUNG_BINH">Nhập trước ${Math.abs(c.lechNgay)} ngày</span>` : `<span class="muted">Nhập sau ${c.lechNgay} ngày</span>`}</td>
      <td class="num ${Math.abs(c.lechMT) > 0.005 ? 'neg' : ''}">${f2(c.lechMT)}</td>
      <td class="num ${c.chenh != null && Math.abs(c.chenh) > 0.005 ? 'neg' : ''}">${c.chenh == null ? '—' : f2(c.chenh)}</td>
    </tr>`).join('')}
    </tbody></table></div>`,
    [{ label: 'Hủy' }, { label: 'Ghép & Xử lý các cặp đã chọn', cls: 'pri', fn: dd => {
      const idxs = [...dd.querySelectorAll('.gg_chk:checked')].map(el => +el.dataset.idx);
      if (!idxs.length) { toast('Chưa chọn cặp nào.'); return false; }
      const dongBoDot = dd.querySelector('#gg_dot').checked, mode = dd.querySelector('#gg_mode').value;
      snapshotUndo();
      const Rmap = new Map(RP().map(p => [p.id, p]));
      let nGhep = 0;
      idxs.forEach(idx => {
        const c = cands[idx];
        E.xuLyChenhLechCap(S.phieu, 'GHEP_CAP', { idX: c.x.id, idN: c.n.id, dongBoDot, dongBoNgay: mode === 'DONG_BO_NGAY' ? 'THEO_XUAT' : false, at: nowStr() });
        if (mode === 'THEO_XUAT') E.xuLyChenhLechCap(S.phieu, 'THEO_XUAT', { idX: c.x.id, idN: c.n.id, dongBoDot, at: nowStr() });
        else if (mode === 'THEO_NHAP') E.xuLyChenhLechCap(S.phieu, 'THEO_NHAP', { idX: c.x.id, idN: c.n.id, dongBoDot, at: nowStr() });
        else if (Math.abs(c.lechMT) >= 0.005 || (c.chenh != null && Math.abs(c.chenh) >= 0.005)) {
          const rx = Rmap.get(c.x.id) || c.x;
          E.xuLyChenhLechCap(S.phieu, 'GHI_CL', { idX: c.x.id, idN: c.n.id, dkX: rx.doKho, dongBoDot, at: nowStr(), by: curUser() });
        }
        nGhep++;
      });
      log('GHEP_CAP', null, `Đối chiếu liên kho: ghép tự động ${nGhep} cặp trung chuyển (${mode})`);
      save(); render(); toast(`Đã ghép và xử lý ${nGhep} cặp phiếu trung chuyển.`);
    } }]);
  d.style.width = 'min(960px,96vw)';
  const allCb = d.querySelector('#gg_all');
  if (allCb) allCb.onchange = e => d.querySelectorAll('.gg_chk').forEach(c => (c.checked = e.target.checked));
}

// Hộp thoại xử lý chênh lệch cho 1 cặp phiếu nhập – xuất trung chuyển (nhập trước – xuất sau)
function lkXuLyCapModal(idX, idN) {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – chỉ xem.');
  const R = RP(), r = E.doiChieuCap(R, cfg(), idX ? { ids: [idX] } : null)[0] || { x: R.find(p => p.id === idX), n: R.find(p => p.id === idN) };
  const x = r.x, n = r.n;
  if (!x || !n) return toast('Cặp phiếu chưa đủ 2 vế xuất – nhập.');
  const khoa = daKhoa(x.ngay) || daKhoa(n.ngay) || loDong(x.dot) || loDong(n.dot);
  const lechMT = E.r6((x.mt || 0) - (n.mt || 0)), lechBD = (r.bdX != null && r.bdN != null) ? E.r6(r.bdX - r.bdN) : 0;
  const lechNgay = Math.round((Date.parse(n.ngay) - Date.parse(x.ngay)) / 864e5);
  const dkX = r.dkX != null ? r.dkX : (x.mt > 0 && r.bdX != null ? E.r6(r.bdX / x.mt) : x.doKho);
  const dkN = r.dkN != null ? r.dkN : (n.mt > 0 && r.bdN != null ? E.r6(r.bdN / n.mt) : (n.doKho != null ? n.doKho : dkX));
  const d = modal(`Xử lý chênh lệch cặp trung chuyển ${x.soCT || x.id} ↔ ${n.soCT || n.id}`,
    `${khoa ? '<div class="msg err">Một trong hai phiếu thuộc kỳ đã khóa sổ hoặc lô đã đóng – chỉ có thể xem hoặc chuyển sang lập phiếu Điều chỉnh âm kho (DCAM) ở lô đang mở.</div>' : ''}
    <div class="kv">
      <span>Phiếu xuất (Kho đi)</span><b>${esc(x.soCT || x.id)} · Kho ${esc(x.kho)} · Ngày ${dVN(x.ngay)} · Lô ${esc(x.dot)} · ${f2(x.mt)} MT · Độ khô ${f4(dkX)} · ${f2(r.bdX)} BDMT</b>
      <span>Phiếu nhập (Kho đến)</span><b>${esc(n.soCT || n.id)} · Kho ${esc(n.kho)} · Ngày ${dVN(n.ngay)} · Lô ${esc(n.dot)} · ${f2(n.mt)} MT · Độ khô ${f4(dkN)} · ${f2(r.bdN)} BDMT</b>
      <span>Chênh lệch khối lượng</span><b class="${Math.abs(lechMT) >= 0.005 || Math.abs(lechBD) >= 0.005 ? 'neg' : ''}">Lệch tươi: ${f2(lechMT)} MT (${E.fmt(lechMT * 1000, 0)} kg) · Lệch khô: ${f2(lechBD)} BDMT (${E.fmt(lechBD * 1000, 0)} kg khô)</b>
      <span>Chênh lệch thời gian / đợt</span><b>${lechNgay === 0 ? 'Cùng ngày' : lechNgay < 0 ? `<span class="neg">Nhập trước xuất sau ${Math.abs(lechNgay)} ngày (nhập ${dVN(n.ngay)} < xuất ${dVN(x.ngay)})</span>` : `Xuất trước nhập sau ${lechNgay} ngày`} · ${(x.dot || '') === (n.dot || '') ? 'Cùng đợt ' + esc(x.dot) : `<span class="neg">Khác đợt (${esc(x.dot)} ≠ ${esc(n.dot)})</span>`}</b>
      <span>Phiếu chênh lệch (CL) hiện có</span><b>${r.cl ? `${esc(r.cl.soCT || r.cl.id)}: ${r.cl.loai === 'TT' ? 'Nhập lại' : 'Xuất thêm'} ${f2(r.cl.bdmt)} BDMT tại kho ${esc(r.cl.kho)}` : 'Chưa có phiếu CL'}</b>
    </div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">
      <label><input type="radio" name="xl_act" value="GHI_CL" checked ${khoa ? 'disabled' : ''}> <b>1. Ghi nhận / Cập nhật phiếu chênh lệch chuyển kho (CL)</b> — giữ số cân thực tế ở hai kho, ghi phần chênh BDMT vào phiếu CL tại kho xuất ${esc(x.kho)}</label>
      <div id="xl_cl_box" class="form" style="margin-left:22px;padding:8px 12px;background:var(--head);border-radius:8px">
        <label for="xl_mtn">MT thực nhận tại kho ${esc(n.kho)}</label><input id="xl_mtn" inputmode="decimal" value="${vnIn(n.mt, 4)}">
        <label for="xl_dkn">Độ khô thực nhận tại kho ${esc(n.kho)}</label><input id="xl_dkn" inputmode="decimal" value="${vnIn(dkN, 4)}" placeholder="VD 0,4800">
      </div>
      <label><input type="radio" name="xl_act" value="THEO_XUAT" ${khoa ? 'disabled' : ''}> <b>2. Chuẩn hóa phiếu nhập theo phiếu xuất</b> — cập nhật phiếu nhập kho ${esc(n.kho)} thành <b>${f2(x.mt)} MT</b>, độ khô theo phiếu xuất (${f4(dkX)}), xóa chênh lệch về 0</label>
      <label><input type="radio" name="xl_act" value="THEO_NHAP" ${khoa ? 'disabled' : ''}> <b>3. Chuẩn hóa phiếu xuất theo phiếu nhập</b> — cập nhật phiếu xuất kho ${esc(x.kho)} thành <b>${f2(n.mt)} MT</b> theo số cân thực nhận tại kho đến</label>
      <label><input type="radio" name="xl_act" value="DONG_BO_NGAY_DOT" ${khoa ? 'disabled' : ''}> <b>4. Đồng bộ Ngày ghi sổ & Đợt (xử lý lệch kỳ khi nhập trước – xuất sau)</b> — giữ nguyên số cân 2 đầu, đưa cả 2 phiếu về cùng ngày & cùng đợt theo:
        <select id="xl_moc" style="width:auto;margin-left:6px"><option value="XUAT">Phiếu xuất (${dVN(x.ngay)} · lô ${esc(x.dot)})</option><option value="NHAP">Phiếu nhập (${dVN(n.ngay)} · lô ${esc(n.dot)})</option></select>
      </label>
      <label><input type="radio" name="xl_act" value="DCAM"> <b>5. Lập phiếu Điều chỉnh âm kho (DCAM) giữa hai kho</b> — chuyển phần BDMT chênh lệch (${E.fmt(Math.abs(lechBD) * 1000, 0)} kg khô) giữa kho ${esc(x.kho)} và kho ${esc(n.kho)} (MT không đổi)</label>
      <label style="margin-top:4px"><input type="checkbox" id="xl_dbdot" checked ${khoa ? 'disabled' : ''}> Đồng bộ luôn Đợt (lô) của hai phiếu nếu đang khác đợt</label>
    </div>
    <div id="xl_err" style="margin-top:8px"></div>`,
    [{ label: 'Đóng' }, { label: 'Thực hiện xử lý', cls: 'pri', fn: dd => {
      const act = (dd.querySelector('input[name=xl_act]:checked') || {}).value;
      if (!act) return false;
      if (act === 'DCAM') {
        dd.close();
        const kg = Math.abs(lechBD) >= 0.0005 ? E.dcamKg(Math.abs(lechBD)) : '';
        const khoNhan = lechBD >= 0 ? x.kho : n.kho, khoGiam = lechBD >= 0 ? n.kho : x.kho;
        lapPhieuDCAM({ ngay: x.ngay >= n.ngay ? x.ngay : n.ngay, khoNhan, khoGiam, loNhan: x.dot || n.dot, loGiam: n.dot || x.dot, kg, chungTu: `${x.soCT || x.id} ↔ ${n.soCT || n.id}`, lyDo: `Xử lý chênh lệch trung chuyển ${x.hinhThuc} (${x.kho} → ${n.kho})` });
        return false;
      }
      if (khoa) { toast('Phiếu thuộc kỳ đã khóa hoặc lô đã đóng.'); return false; }
      const dongBoDot = dd.querySelector('#xl_dbdot').checked;
      const mtNhap = E.toNum(dd.querySelector('#xl_mtn').value), dkNhap = E.toNum(dd.querySelector('#xl_dkn').value);
      if (act === 'GHI_CL' && (!(mtNhap > 0) || !(dkNhap > 0 && dkNhap < 1))) {
        dd.querySelector('#xl_err').innerHTML = '<div class="msg err">MT thực nhận phải > 0 và độ khô thực nhận phải trong khoảng 0–1.</div>';
        return false;
      }
      snapshotUndo();
      const moc = dd.querySelector('#xl_moc').value;
      const kq = E.xuLyChenhLechCap(S.phieu, act, { idX: x.id, idN: n.id, mtNhap, dkNhap, dkX, dongBoDot, dongBoNgay: act === 'DONG_BO_NGAY_DOT', moc, at: nowStr(), by: curUser() });
      if (!kq.ok) { dd.querySelector('#xl_err').innerHTML = `<div class="msg err">${esc(kq.loi)}</div>`; return false; }
      log('XU_LY_CHENH_LECH', x.id, `Xử lý chênh lệch cặp ${x.soCT || x.id} ↔ ${n.soCT || n.id}: ${act}`);
      save(); render(); toast('Đã xử lý chênh lệch cặp phiếu trung chuyển.');
    } }]);
  d.style.width = 'min(820px,96vw)';
}

// Hộp thoại xử lý chênh lệch hàng loạt cho tất cả các cặp đang lệch
function lkXuLyHangLoatModal() {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – chỉ xem.');
  const all = lkCap().filter(r => r.x && r.n && (r.status !== 'KHOP' && r.status !== 'DA_CL' || r.coLechMT || r.nhapTruocXuat) && !daKhoa(r.x.ngay) && !daKhoa(r.n.ngay) && !loDong(r.x.dot) && !loDong(r.n.dot));
  if (!all.length) return modal('Xử lý chênh lệch hàng loạt', '<div class="msg ok">Tất cả các cặp đã ghép trong bộ lọc hiện tại đều đã khớp hoặc đã có phiếu chênh lệch đúng.</div><p class="muted">Nếu còn phiếu xuất / nhập rời chưa ghép, bấm <b>⚡ Ghép cặp tự động</b> trước.</p>', [{ label: 'Đóng' }]);
  const d = modal(`Xử lý chênh lệch hàng loạt (${all.length} cặp đang lệch)`,
    `<div class="bar-f" style="padding:6px 0">
      <label>Phương án xử lý cho các cặp đã chọn:
        <select id="xlh_act">
          <option value="GHI_CL">1. Lập / Cập nhật phiếu chênh lệch (CL) theo số cân & độ khô thực nhận</option>
          <option value="THEO_XUAT">2. Chuẩn hóa phiếu nhập theo phiếu xuất (đưa chênh lệch MT & BDMT về 0)</option>
          <option value="THEO_NHAP">3. Chuẩn hóa phiếu xuất theo phiếu nhập (theo MT thực nhận)</option>
          <option value="DONG_BO_NGAY_DOT">4. Đồng bộ Ngày ghi sổ & Đợt theo phiếu xuất (xóa lệch ngày nhập trước – xuất sau)</option>
        </select>
      </label>
      <label><input type="checkbox" id="xlh_dot" checked> Đồng bộ luôn Đợt (lô) theo phiếu xuất</label>
    </div>
    <div class="tw" style="max-height:52vh"><table class="g compact nostick"><thead><tr>
      <th><input type="checkbox" id="xlh_all" checked></th><th>Phiếu xuất</th><th class="num">MT / BDMT xuất</th><th>Phiếu nhập</th><th class="num">MT / BDMT nhập</th><th>Lệch ngày</th><th class="num">Lệch MT</th><th class="num">Chênh BDMT</th><th>Trạng thái</th>
    </tr></thead><tbody>
    ${all.map((r, i) => `<tr>
      <td><input type="checkbox" class="xlh_chk" data-idx="${i}" checked></td>
      <td><b>${esc(r.x.kho)}</b> · ${dVN(r.x.ngay)}<br><span class="muted">${esc(r.x.soCT || r.x.id)} · lô ${esc(r.x.dot)}</span></td>
      <td class="num">${f2(r.x.mt)} MT<br><span class="muted">${f2(r.bdX)} BDMT</span></td>
      <td><b>${esc(r.n.kho)}</b> · ${dVN(r.n.ngay)}<br><span class="muted">${esc(r.n.soCT || r.n.id)} · lô ${esc(r.n.dot)}</span></td>
      <td class="num">${f2(r.n.mt)} MT<br><span class="muted">${f2(r.bdN)} BDMT</span></td>
      <td>${r.lechNgay === 0 ? 'Cùng ngày' : r.lechNgay < 0 ? `<span class="neg">Nhập trước ${Math.abs(r.lechNgay)} ngày</span>` : `Sau ${r.lechNgay} ngày`}</td>
      <td class="num ${r.coLechMT ? 'neg' : ''}">${f2(r.lechMT)}</td>
      <td class="num ${r.chenh != null && Math.abs(r.chenh) >= 0.005 ? 'neg' : ''}">${r.chenh == null ? '—' : f2(r.chenh)}</td>
      <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : 'TRUNG_BINH'}">${LK_ST[r.status]}</span></td>
    </tr>`).join('')}
    </tbody></table></div>`,
    [{ label: 'Hủy' }, { label: 'Áp dụng cho các cặp đã chọn', cls: 'pri', fn: dd => {
      const idxs = [...dd.querySelectorAll('.xlh_chk:checked')].map(el => +el.dataset.idx);
      if (!idxs.length) { toast('Chưa chọn cặp nào.'); return false; }
      const act = dd.querySelector('#xlh_act').value, dongBoDot = dd.querySelector('#xlh_dot').checked;
      snapshotUndo();
      let okCnt = 0;
      idxs.forEach(idx => {
        const r = all[idx];
        const kq = E.xuLyChenhLechCap(S.phieu, act, { idX: r.x.id, idN: r.n.id, dkX: r.dkX, dkNhap: r.dkN || r.dkX, dongBoDot, dongBoNgay: act === 'DONG_BO_NGAY_DOT', moc: 'XUAT', at: nowStr(), by: curUser() });
        if (kq.ok) okCnt++;
      });
      syncChenhLech();
      log('XU_LY_CHENH_LECH', null, `Xử lý chênh lệch hàng loạt (${act}) cho ${okCnt} cặp trung chuyển`);
      save(); render(); toast(`Đã xử lý chênh lệch cho ${okCnt} cặp phiếu trung chuyển.`);
    } }]);
  d.style.width = 'min(960px,96vw)';
  const allCb = d.querySelector('#xlh_all');
  if (allCb) allCb.onchange = e => d.querySelectorAll('.xlh_chk').forEach(c => (c.checked = e.target.checked));
}

function lkCapSectionHtml() {
  const khos = (S.danhMuc.kho || []).map(k => k.ma), dots = [...new Set(S.phieu.map(p => p.dot).filter(Boolean))].sort();
  const all0 = E.doiChieuCap(RP(), cfg()), rows = lkCap(), tong = rows.reduce((a, r) => a + (r.chenh || 0), 0), tongMT = rows.reduce((a, r) => a + (r.lechMT || 0), 0);
  const goiY = E.goiYGhepCap(RP(), cfg(), { maxDays: 31 });
  const nLech = rows.filter(r => r.x && r.n && (r.status !== 'KHOP' && r.status !== 'DA_CL' || r.coLechMT || r.nhapTruocXuat)).length;
  return `<div class="bar-f"><select id="lk_kho"><option value="">Mọi kho</option>${khos.map(k => `<option ${LK.kho === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <select id="lk_dot"><option value="">Mọi đợt</option>${dots.map(k => `<option ${LK.dot === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <input type="date" id="lk_tu" value="${LK.tu}"> – <input type="date" id="lk_den" value="${LK.den}">
    <select id="lk_st"><option value="">Mọi trạng thái</option>${Object.keys(LK_ST).filter(k => all0.some(r => r.status === k || (k === 'LECH_MT' && r.coLechMT) || (k === 'NHAP_TRUOC_XUAT' && r.nhapTruocXuat))).map(k => `<option value="${k}" ${LK.st === k ? 'selected' : ''}>${LK_ST[k]}</option>`).join('')}</select>
    <span style="flex:1"></span>
    <button class="btn sm ${goiY.length ? 'pri' : ''}" id="lk_auto" title="Tự động tìm và ghép các phiếu nhập – xuất trung chuyển nhập rời trước/sau">⚡ Ghép cặp tự động${goiY.length ? ` (${goiY.length})` : ''}</button>
    <button class="btn sm ${nLech ? 'pri' : ''}" id="lk_xlhl" title="Xử lý khoảng chênh lệch MT / BDMT / lệch ngày nhập trước xuất sau">⚖ Xử lý chênh lệch${nLech ? ` (${nLech})` : ''}</button>
    <button class="btn sm" id="lk_fix">↻ Tính lại phiếu CL</button><button class="btn sm" data-lkx="cap">Xuất Excel</button></div>
    <p>${lkTomTat(all0)} <span class="muted">· ${rows.length} dòng · tổng lệch tươi ${f2(tongMT)} MT · tổng chênh khô ${f2(tong)} BDMT</span></p>
    <div class="tw"><table class="g"><thead><tr><th>Ngày</th><th>Hình thức</th><th>Đợt</th><th>Phiếu xuất</th><th class="num">MT xuất</th><th class="num">BDMT xuất</th><th>Phiếu nhập</th><th class="num">MT nhập</th><th class="num">BDMT nhập</th><th>Trước / Sau</th><th class="num">Lệch MT</th><th class="num">Chênh BDMT</th><th class="num">Phiếu CL</th><th>Trạng thái</th><th>Thao tác xử lý</th></tr></thead><tbody>
    ${rows.slice(0, 1000).map(r => {
      const p = r.x || r.n;
      const actBtns = !r.n && r.x
        ? `<button class="btn sm pri" data-lkghep="${esc(r.x.id)}">Ghép nhập</button> <button class="btn sm" data-lktao="${esc(r.x.id)}">+ Tạo nhập</button>`
        : !r.x && r.n
        ? `<button class="btn sm pri" data-lkghep="${esc(r.n.id)}">Ghép xuất</button> <button class="btn sm" data-lktao="${esc(r.n.id)}">+ Tạo xuất</button>`
        : `<button class="btn sm ${r.status !== 'KHOP' && r.status !== 'DA_CL' || r.coLechMT || r.nhapTruocXuat ? 'pri' : ''}" data-lkxl="${esc(r.x.id)}|${esc(r.n.id)}">Xử lý chênh lệch</button>`;
      const tsTxt = !r.x || !r.n ? '—' : r.lechNgay === 0 ? '<span class="muted">Cùng ngày</span>' : r.lechNgay < 0 ? `<span class="lv TRUNG_BINH" title="Phiếu nhập ghi ngày trước phiếu xuất">Nhập trước ${Math.abs(r.lechNgay)}ng</span>` : `<span class="muted">Sau ${r.lechNgay}ng</span>`;
      return `<tr class="click" data-id="${esc(p.id)}"><td>${dVN(p.ngay)}${r.x && r.n && r.x.ngay !== r.n.ngay ? `<br><span class="muted">→ ${dVN(r.n.ngay)}</span>` : ''}</td><td>${esc(p.hinhThuc)}</td><td>${esc(p.dot || '')}${r.x && r.n && r.x.dot !== r.n.dot ? `<br><span class="neg">≠ ${esc(r.n.dot || '')}</span>` : ''}</td>
      <td>${r.x ? `${esc(r.x.kho)}<br><span class="muted">${esc(r.x.soCT || '')}</span>` : '—'}</td><td class="num">${r.x ? f2(r.x.mt) : ''}</td><td class="num">${r.bdX == null ? '' : f2(r.bdX)}</td>
      <td>${r.n ? `${esc(r.n.kho)}<br><span class="muted">${esc(r.n.soCT || '')}</span>` : '—'}</td><td class="num">${r.n ? f2(r.n.mt) : ''}</td><td class="num">${r.bdN == null ? '' : f2(r.bdN)}</td>
      <td>${tsTxt}</td>
      <td class="num ${r.coLechMT ? 'neg' : ''}">${r.lechMT == null ? '' : f2(r.lechMT)}</td>
      <td class="num ${r.chenh != null && Math.abs(r.chenh) >= 0.005 ? 'neg' : ''}">${r.chenh == null ? '' : f2(r.chenh)}</td><td class="num">${r.cl ? f2(r.clBdmt) : ''}</td>
      <td><span class="lv ${lkXau(r.status) === 'err' ? 'CAO' : lkXau(r.status) === 'warn' ? 'TRUNG_BINH' : 'THAP'}">${LK_ST[r.status]}</span>${r.ghiChu.length ? `<br><span class="muted">${esc(r.ghiChu.join(' '))}</span>` : ''}</td>
      <td style="white-space:nowrap" data-lkstop>${actBtns}</td></tr>`;
    }).join('') || '<tr><td colspan="15" class="empty">Không có cặp nào.</td></tr>'}</tbody></table></div>
    ${rows.length > 1000 ? `<p class="muted">Đang hiện 1.000 / ${rows.length} dòng; lọc hoặc xuất Excel để xem đủ.</p>` : ''}`;
}
function lkCapSectionBind() {
  const on = (id, k) => { const el = $(id); if (el) el.onchange = e => { LK[k] = e.target.value; render(); }; };
  on('#lk_kho', 'kho'); on('#lk_dot', 'dot'); on('#lk_tu', 'tu'); on('#lk_den', 'den'); on('#lk_st', 'st');
  const au = $('#lk_auto'); if (au) au.onclick = lkGoiYGhepModal;
  const xh = $('#lk_xlhl'); if (xh) xh.onclick = lkXuLyHangLoatModal;
  const fx = $('#lk_fix'); if (fx) fx.onclick = () => { snapshotUndo(); const n = syncChenhLech(); if (n) { log('TU_DONG', null, `Đối chiếu liên kho: tính lại phiếu CL (${n} thay đổi)`); save(); } render(); toast(n ? `Đã tính lại phiếu chênh lệch: ${n} thay đổi.` : 'Phiếu chênh lệch đã đúng, không có thay đổi.'); };
  document.querySelectorAll('[data-lkghep]').forEach(b => b.onclick = e => { e.stopPropagation(); ghepTay(b.dataset.lkghep); });
  document.querySelectorAll('[data-lktao]').forEach(b => b.onclick = e => { e.stopPropagation(); lkTaoDoiUngModal(b.dataset.lktao); });
  document.querySelectorAll('[data-lkxl]').forEach(b => b.onclick = e => { e.stopPropagation(); const [ix, in0] = b.dataset.lkxl.split('|'); lkXuLyCapModal(ix, in0); });
  document.querySelectorAll('[data-lkx]').forEach(b => b.onclick = () => exportExcel('lk_' + b.dataset.lkx));
  document.querySelectorAll('[data-lkstop]').forEach(td => td.onclick = e => e.stopPropagation()); // ô nút thao tác: không mở chi tiết dòng (thay onclick nội tuyến)
}

VIEWS['doi-chieu-lk'] = {
  html() {
    const tab = (k, t) => `<button class="btn sm ${LK.tab === k ? 'pri' : ''}" data-lktab="${k}">${t}</button>`;
    let body = '';
    if (LK.tab === 'cap') {
      body = lkCapSectionHtml();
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
    return `<div class="panel"><div class="bar-f">${tab('cap', 'Đối chiếu nhập – xuất trung chuyển & xử lý chênh lệch')}${tab('dt', 'So với dữ liệu đối tác')}<span style="flex:1"></span><button class="btn sm" id="lk_thu">Chạy thử xuất – nhập…</button></div>${body}</div>`;
  },
  bind() {
    document.querySelectorAll('[data-lktab]').forEach(b => b.onclick = () => { LK.tab = b.dataset.lktab; render(); });
    const on = (id, k) => { const el = $(id); if (el) el.onchange = e => { LK[k] = e.target.value; render(); }; };
    on('#lk_ht', 'dtHt');
    const t = $('#lk_thu'); if (t) t.onclick = lkThuModal; const f = $('#lk_file'); if (f) f.onclick = lkChonFileDt;
    lkCapSectionBind();
    bindRowOpen();
  },
};

// ---------- Đối chiếu phiên bản ----------
const DC = { a: '', b: 'CUR', res: null };
const TYPE = { XOA: 'Bị xóa', THEM: 'Thêm mới', SUA_SO: 'Sửa số', SUA: 'Sửa thông tin', TACH: 'Tách dòng', TACH_SUA: 'Tách dòng + sửa', GOP: 'Gộp dòng', GOP_SUA: 'Gộp dòng + sửa' };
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
      const lr = p => `${LOAI[p.loai]} ${dVN(p.ngay)} · ${esc(p.kho)} · ${esc(p.hinhThuc)} · đợt ${esc(p.dot)} · ${f2(p.loai === 'SX' ? p.klGo : p.mt)}${p.loai !== 'SX' ? ` MT / ${f2(E.effBdmt(p))} BDMT` : ' tấn gỗ'}${p.src ? ` <span class="muted">(dòng ${p.src.row})</span>` : ''}`;
      out = `<div class="panel"><header><h2>Tổng hợp</h2><span class="hint">${r.same} phiếu giống hệt · ${r.changes.length} thay đổi</span><button class="btn sm" id="dcX">Xuất Excel</button></header>
      <div class="grid2"><table class="g"><thead><tr><th></th><th class="num">${esc(A.ten)}</th><th class="num">${esc(B.ten)}</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      ${line('Tổng nhập MT', r.tA.tnMT, r.tB.tnMT)}${line('Tổng nhập BDMT', r.tA.tnBD, r.tB.tnBD)}${line('Tổng xuất MT', r.tA.xMT, r.tB.xMT)}${line('Tổng xuất BDMT', r.tA.xBD, r.tB.xBD)}${line('Tồn MT', r.tA.clMT, r.tB.clMT)}${line('Tồn BDMT', r.tA.clBD, r.tB.clBD)}</tbody></table>
      <div class="pad"><div class="msg ${r.khop ? 'ok' : 'warn'}">${r.khop ? 'Tổng ảnh hưởng của các thay đổi khớp đúng với chênh lệch tổng — không có thay đổi nào bị bỏ sót.' : 'Tổng ảnh hưởng chưa khớp chênh lệch tổng. Kiểm tra thay đổi tỷ lệ tiêu hao bên dưới.'}</div>
      <div class="kv"><span>Ảnh hưởng nhập</span><b class="num">${f2(r.imp.nMT)} MT / ${f2(r.imp.nBD)} BDMT</b><span>Ảnh hưởng xuất</span><b class="num">${f2(r.imp.xMT)} MT / ${f2(r.imp.xBD)} BDMT</b></div>
      ${r.thChanges.length ? `<div class="msg warn">Tỷ lệ tiêu hao thay đổi: ${r.thChanges.map(c => `${c.key.replace('|', ' / ')}: ${c.a == null ? 'không có' : fmtPct(c.a * 100, 2)} → ${c.b == null ? 'không có' : fmtPct(c.b * 100, 2)}`).join('; ')}</div>` : ''}</div></div></div>
      <div class="panel"><header><h2>Chi tiết thay đổi</h2></header><div class="tw"><table class="g compact"><thead><tr><th>Loại thay đổi</th><th>Bản trước</th><th>Bản sau</th><th>Diễn giải</th><th class="num">Ả/h nhập MT</th><th class="num">Ả/h nhập BDMT</th><th class="num">Ả/h xuất MT</th><th class="num">Ả/h xuất BDMT</th></tr></thead><tbody>
      ${r.changes.map(c => `<tr><td><span class="lv ${c.type === 'XOA' ? 'CAO' : c.type === 'THEM' || c.type.startsWith('SUA_SO') ? 'TRUNG_BINH' : 'THAP'}">${TYPE[c.type]}</span></td>
        <td class="wrap">${c.a.map(lr).join('<br>') || '—'}</td><td class="wrap">${c.b.map(lr).join('<br>') || '—'}</td><td class="wrap">${esc(c.note)}</td>
        <td class="num ${sgn(c.imp.nMT)}">${f2(c.imp.nMT)}</td><td class="num ${sgn(c.imp.nBD)}">${f2(c.imp.nBD)}</td><td class="num ${sgn(c.imp.xMT)}">${f2(c.imp.xMT)}</td><td class="num ${sgn(c.imp.xBD)}">${f2(c.imp.xBD)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Hai bản giống hệt nhau.</td></tr>'}
      </tbody></table></div></div>`;
    }
    return `<div class="panel"><header><h2>Chọn hai bản để so sánh</h2><span class="hint">Chốt số liệu tại các thời điểm cần so (VD cuối tuần, trước khi sửa lớn), rồi so hai bản bất kỳ.</span></header>
    <div class="bar-f"><label>Bản trước ${`<select id="dA">${o(DC.a)}</select>`}</label><label>Bản sau <select id="dB">${o(DC.b)}</select></label>
    <button class="btn pri" id="dRun" ${opts.length < 2 ? 'disabled' : ''}>So sánh</button><span style="flex:1"></span><button class="btn" id="dSnap" ${S.phieu.length ? '' : 'disabled'}>Chốt dữ liệu hiện tại</button></div>
    ${S.snapshots.length ? `<table class="g"><thead><tr><th>Bản chốt</th><th>Thời điểm</th><th>Nguồn</th><th class="num">Số phiếu</th><th class="num">Tồn BDMT</th><th></th></tr></thead><tbody>${S.snapshots.map(s => `<tr><td>${esc(s.ten)}</td><td>${esc(s.createdAt)}</td><td class="muted">${esc(s.source || '')}</td><td class="num">${s.phieu.filter(p => !p.deleted).length}</td><td class="num">${f2(E.sumRows(E.thNxt(E.resolve(s.phieu, s.tieuHao, cfg()).list, s.tieuHao)).clBD)}</td><td><button class="btn sm" data-use="${esc(s.id)}">Dùng làm dữ liệu chính</button> <button class="btn sm danger" data-rms="${esc(s.id)}">Xóa</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Chưa có bản chốt nào. Bấm "Chốt dữ liệu hiện tại" để tạo.</div>'}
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
      modal('Chốt dữ liệu hiện tại', `<div class="form"><label for="sn">Tên bản chốt</label><input id="sn" value="Chốt ${todayISO()}"></div>`, [{ label: 'Hủy' }, { label: 'Chốt', cls: 'pri', fn: d => { addSnapshot(d.querySelector('#sn').value.trim() || 'Bản chốt', 'Chốt thủ công'); save(); render(); toast('Đã chốt dữ liệu.'); } }]);
    };
    document.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
      const s = S.snapshots.find(x => x.id === b.dataset.use);
      const r = await confirmReason('Dùng bản chốt làm dữ liệu chính', `Dữ liệu hiện tại sẽ được chốt lại trước khi thay bằng "${esc(s.ten)}". Lý do:`); if (!r) return;
      snapshotUndo(); addSnapshot('Trước khi thay bằng ' + s.ten, 'Tự động');
      S.phieu = JSON.parse(JSON.stringify(s.phieu)); S.tieuHao = JSON.parse(JSON.stringify(s.tieuHao)); S.source = s.source;
      log('THAY_DU_LIEU', null, `Dùng "${s.ten}" làm dữ liệu chính — ${r}`); save(); render();
    });
    document.querySelectorAll('[data-rms]').forEach(b => b.onclick = async () => {
      const r = await confirmReason('Xóa bản chốt', 'Lý do xóa:'); if (!r) return;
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
