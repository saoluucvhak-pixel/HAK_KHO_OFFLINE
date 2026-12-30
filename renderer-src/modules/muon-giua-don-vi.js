// Mô-đun: muon-giua-don-vi. Build ghép vào app.js tại dấu «MODULE:muon-giua-don-vi» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= XUẤT / NHẬP PHIẾU MƯỢN GIỮA CÁC ĐƠN VỊ =================
// Đơn vị A xuất phiếu mượn / trả / trao đổi với một đối tác ra file; đối tác nhập file vào app của mình:
// A nhận (phiếu nhập) → đối tác xuất cho mượn; A trả / giao (phiếu xuất) → đối tác nhập. Số lượng và BDMT theo độ khô giao dịch của A.
const htMuonList = () => (S.danhMuc.hinhThuc || []).filter(h => ['MUON', 'TRAO_DOI'].includes(h.nhom));
// Phiếu trong tệp phiếu mượn do đơn vị khác xuất: tệp ngoài, không tin. Chỉ nhận dòng có mã an toàn, ngày yyyy-mm-dd có thật, loại TT / XK, MT và BDMT là số.
function pmLocPhieu(ds) {
  const ok = [], bo = [];
  (Array.isArray(ds) ? ds : []).forEach(s => (laObj(s) && maAnToan(s.id) && ngayHopLe(s.ngay) && (s.loai === 'TT' || s.loai === 'XK') && typeof s.mt === 'number' && isFinite(s.mt) && typeof s.bdmt === 'number' && isFinite(s.bdmt) && chuoiAnToan(s.kho) && chuoiAnToan(s.dot) ? ok : bo).push(s));
  return { ok, bo };
}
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
    [{ label: 'Hủy' }, { label: 'Xuất file', cls: 'pri', fn: async d => {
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
  f.onchange = async () => { const file = f.files[0]; if (!file) return; let j; try { j = JSON.parse(await file.text()); if (j.app !== 'kho-dam-keo-hak' || j.type !== 'phieu-muon') throw new Error('không phải file phiếu mượn của app'); } catch (e) { return toast('Không đọc được file: ' + e.message); }
    const pl = pmLocPhieu(j.phieu); if (!Array.isArray(j.phieu) || pl.bo.length) return toastLong(`Không nhập file phiếu mượn: ${Array.isArray(j.phieu) ? pl.bo.length + ' phiếu' : 'danh sách phiếu'} không hợp lệ (mã, ngày yyyy-mm-dd, loại TT / XK hoặc MT / BDMT không phải số). Đề nghị đối tác xuất lại file.`, 'warn');
    nhapPhieuMuonFile(j, file.name); };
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
    [{ label: 'Hủy' }, { label: 'Nhập phiếu', cls: 'pri', fn: d => {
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
