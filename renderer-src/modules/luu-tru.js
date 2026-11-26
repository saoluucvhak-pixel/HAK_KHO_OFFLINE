// Mô-đun: Lưu trữ theo lô / năm (ltKiemTra, luuTruLo, thucHienLuuTru, luuTruNam, khoiPhucLo, xemLuuTru, gopNam, ltPanel, ltBind…). Build ghép vào app.js tại dấu «MODULE:luu-tru», cùng phạm vi toàn cục.
// ================= LƯU TRỮ THEO LÔ / NĂM =================
// Lô đã đóng + kỳ đã khóa sổ → chuyển toàn bộ phiếu, phiếu cân, bản chốt cũ sang tệp LuuTru/…sqlite.
// Dữ liệu đang dùng giữ: tồn đầu lô sau, tổng theo tháng của lô (để kiểm tra tồn kho / đối soát vẫn đủ), số dư mượn chốt bằng phiếu bù trừ.
let ltDangDoiTep = false;
const ltChoDon = ma => (S.luuTruChoDon || []).find(e => e.lo === ma);
const LT_DK = ['doKho', 'bdmt', 'bdmtTay', 'doKhoTheo'];
const ltTat = () => String(company().tat || 'HAK').replace(/[^A-Za-z0-9]/g, '') || 'HAK';
const ltTenLo = ma => `LuuTru_${ltTat()}_lo_${String(ma).replace(/[^A-Za-z0-9.-]/g, '_')}.sqlite`;
function ltNote(r) {
  if (!(S.luuTru || []).length || !['nxt-kho', 'so-nhat-ky', 'bao-cao', 'tra-cuu', 'pivot', 'phieu', 'khoi', 'tk-do-kho'].includes(r)) return '';
  const ls = S.luuTru.slice().sort((a, b) => a.ngayDong.localeCompare(b.ngayDong));
  return `<div class="msg" style="margin-bottom:12px">Lô ${ls.map(e => `<b>${esc(e.lo)}</b>`).join(', ')} (đến ${dVN(ls[ls.length - 1].ngayDong)}) đã chuyển vào tệp lưu trữ – màn hình này chỉ có số liệu đang dùng. Xem chi tiết lô cũ: <a href="#cai-dat?tab=luutru">Cài đặt & sao lưu → Lưu trữ</a>.</div>`;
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
  const chan = ltDangDoiTep ? 'Đang xử lý tệp lưu trữ khác.' : ltChoDon(ma) ? 'Hãy hoàn tất khôi phục lô trước khi lưu trữ lại.' : '';
  if (chan) { if (!quiet) toast(chan); return { ok: false, msg: chan }; }
  const k = ltKiemTra(ma); if (k.loi.length) { if (!quiet) toast(k.loi[0]); return { ok: false, msg: k.loi[0] }; }
  const truoc = kiemTraBaoToan(), dsTruoc = doiSoatNhanh();
  ltDangDoiTep = true;
  try {
    dirty = true;
    const ghiTruoc = await saveNow();
    if (!ghiTruoc.ok) throw new Error('Chưa lưu được dữ liệu trước khi tách lô: ' + ghiTruoc.error);
    await window.native.backupNow();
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
    save();
    const ghiSau = await saveNow();
    if (!ghiSau.ok) throw new Error('Đã tạo tệp lưu trữ nhưng chưa lưu được thay đổi vào sổ kho: ' + ghiSau.error);
    const tvSau = E.dcamToanVen(S.phieu), tvLt = E.dcamToanVen(st.phieu), sau = kiemTraBaoToan(), ok = !tvSau.length && !tvLt.length && Math.abs(sau.so - truoc.so) < 0.01 && Math.abs(sau.lech - truoc.lech) < 0.01; // + toàn vẹn chứng từ điều chỉnh âm kho ở dữ liệu đang dùng và tệp lưu trữ
    render();
    if (quiet) return { ok, msg: ok ? '' : 'Kiểm tra sau khi tách không khớp (tồn theo sổ ' + f2(truoc.so) + ' → ' + f2(sau.so) + ').' };
    modal('Đã lưu trữ lô ' + ma, `<div class="msg ${ok ? 'ok' : 'err'}">${ok ? '✓ Kiểm tra sau khi tách khớp' : '✗ Kiểm tra sau khi tách KHÔNG khớp – hãy Khôi phục lô và báo lại'}: tồn theo sổ ${f2(truoc.so)} → ${f2(sau.so)} BDMT; lệch bảo toàn ${f2(truoc.lech)} → ${f2(sau.lech)}.</div>
      <p>Tệp: <b>LuuTru\\${esc(name)}</b> (${(r.size / 1048576).toFixed(2)} MB, ${r.check.phieu} phiếu). Dữ liệu đang dùng còn ${S.phieu.length} phiếu.</p>`);
    void dsTruoc;
    return { ok, msg: '' };
  } catch (e) { if (!quiet) toast('Không lưu trữ được: ' + e.message); return { ok: false, msg: e.message }; }
  finally { ltDangDoiTep = false; }
}
// Lưu trữ cả năm: lần lượt các lô đã đóng trong năm chưa lưu trữ (theo ngày đóng), dừng ở lô đầu tiên không tách được, rồi gộp thành tệp năm
const ltLoNam = nam => (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG' && !l.luuTru && !ltChoDon(l.ma) && l.kiemKe && String(l.kiemKe.ngay || l.ngayDong || '').slice(0, 4) === nam)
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
    if (okLo.length && !loi.length && await gopNam(nam)) { gop = ` Đã gộp thành LuuTru_${ltTat()}_${nam}.sqlite.`; }
    render();
    modal('Lưu trữ cả năm ' + nam, `<div class="msg ${loi.length ? 'warn' : 'ok'}">Đã lưu trữ ${okLo.length}/${ds.length} lô${okLo.length ? ': ' + okLo.map(esc).join(', ') : ''}.${gop}</div>${loi.length ? `<div class="msg err">Dừng ở ${loi.map(esc).join('<br>')}<br>Xử lý lô này rồi bấm lại để tiếp tục các lô còn lại.</div>` : ''}`, [{ label: 'Đóng' }]);
  } }]);
}
async function khoiPhucLo(ma) {
  if (ltDangDoiTep || XEM_LT) return;
  let choDon = ltChoDon(ma);
  const e = (S.luuTru || []).find(x => x.lo === ma);
  if (!choDon && !e) return;
  const state = S;
  const r0 = choDon ? null : await confirmReason('Khôi phục lô ' + ma, `Đưa ${e.nPhieu} phiếu của lô từ tệp ${esc(e.file)} trở lại dữ liệu đang dùng (lô vẫn ở trạng thái đã đóng; muốn sửa thì Mở lại lô sau đó). Lý do:`);
  if (ltDangDoiTep || XEM_LT || S !== state || (!choDon && (!r0 || !(S.luuTru || []).includes(e)))) return;
  ltDangDoiTep = true;
  try {
    if (!choDon) {
      const st = await window.native.archiveRead(e.file);
      if (S !== state || XEM_LT || !(S.luuTru || []).includes(e)) throw new Error('Dữ liệu đang dùng đã đổi, vui lòng thử lại.');
      const L = (st.phieu || []).filter(p => p.dot === ma).map(ltBoCoDinh);
      if (!L.length || (Number.isInteger(e.nPhieu) && L.length !== e.nPhieu)) throw new Error('Số phiếu trong tệp lưu trữ không khớp sổ kho.');
      const have = new Set(S.phieu.map(p => p.id));
      const trung = L.filter(p => have.has(p.id)); if (trung.length) throw new Error(`${trung.length} phiếu trùng mã với dữ liệu đang dùng.`);
      const idL = new Set(L.map(p => p.id)), canHave = new Set((S.canXe || []).map(t => t.id)), snapHave = new Set((S.snapshots || []).map(s => s.id)), snapIds = new Set(e.snapIds || []);
      const tv = E.dcamToanVen(S.phieu.concat(L));
      if (tv.length) throw new Error('chứng từ điều chỉnh âm kho không toàn vẹn sau khôi phục (' + tv.slice(0, 2).map(x => x.msg).join('; ') + ') – chưa đổi dữ liệu.');
      // Hoàn tác trong phiên chỉ đổi sổ đang dùng, không thể khôi phục tệp lưu trữ.
      undo.length = 0;
      const dongBang = new Set(e.dongBang || []);
      S.phieu = S.phieu.map(p => (dongBang.has(p.id) && p._goc ? ltBoCoDinh(p) : p)).concat(L);
      S.canXe = (S.canXe || []).concat((st.canXe || []).filter(t => !canHave.has(t.id) && (t.phieuIds || []).some(i => idL.has(i))));
      S.snapshots = (st.snapshots || []).filter(s => snapIds.has(s.id) && !snapHave.has(s.id)).concat(S.snapshots || []);
      S.luuTru = S.luuTru.filter(x => x !== e); const lo = loOf(ma); if (lo) delete lo.luuTru;
      choDon = { lo: ma, file: e.file, nPhieu: L.length };
      S.luuTruChoDon = (S.luuTruChoDon || []).concat(choDon);
      log('KHOI_PHUC_LO', null, `Khôi phục lô ${ma} từ ${e.file}: ${L.length} phiếu – ${r0}`);
      save();
    }
    const ghi = await saveNow();
    if (!ghi.ok) throw new Error('Chưa ghi được vào sổ kho: ' + ghi.error);
    if (S !== state || XEM_LT) return;
    await window.native.archiveRemoveLo({ name: choDon.file, lo: ma });
    if (S !== state || XEM_LT) return;
    S.luuTruChoDon = S.luuTruChoDon.filter(x => x !== choDon);
    dirty = true;
    const ghiDon = await saveNow();
    if (!ghiDon.ok) {
      state.luuTruChoDon = state.luuTruChoDon.concat(choDon);
      if (S === state) dirty = true;
      throw new Error('Chưa lưu được trạng thái hoàn tất: ' + ghiDon.error);
    }
    render();
    toast(`Đã khôi phục lô ${ma}: ${choDon.nPhieu} phiếu.`);
  } catch (x) {
    if (choDon && S === state && !XEM_LT) render();
    toast((choDon ? 'Chưa hoàn tất khôi phục. Có thể thử lại tại mục Lưu trữ: ' : 'Không khôi phục được: ') + x.message);
  } finally { ltDangDoiTep = false; }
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
function thoatXemLT() { if (!XEM_LT) return; S = XEM_LT.giu; XEM_LT = null; dataVer++; resolvedCache = null; issuesCache = null; location.hash = 'cai-dat?tab=luutru'; render(); }
async function donTepGopNam() {
  if (!S.luuTruGopChoDon || ltDangDoiTep) return;
  ltDangDoiTep = true;
  try {
    const { names, target, nam } = S.luuTruGopChoDon;
    if (window.native && window.native.archiveCleanupMerged) {
      await window.native.archiveCleanupMerged({ names, target });
    }
    delete S.luuTruGopChoDon;
    dirty = true;
    await saveNow();
    render();
    toast(`Đã hoàn tất dọn tệp nguồn năm ${nam}.`);
  } catch (e) {
    toast('Chưa dọn được tệp nguồn: ' + e.message);
  } finally {
    ltDangDoiTep = false;
  }
}

async function gopNam(nam) {
  if (ltDangDoiTep || XEM_LT) return false;
  if (S.luuTruGopChoDon && S.luuTruGopChoDon.nam === nam) {
    return donTepGopNam();
  }
  const ds = (S.luuTru || []).filter(e => e.ngayDong.slice(0, 4) === nam && /_lo_/.test(e.file));
  if (!ds.length) return false;
  const target = `LuuTru_${ltTat()}_${nam}.sqlite`;
  const names = [...new Set(ds.map(e => e.file))];
  if ((S.luuTruChoDon || []).some(e => e.file === target || names.includes(e.file))) {
    toast('Hãy hoàn tất khôi phục lô trước khi gộp tệp.');
    return false;
  }
  ltDangDoiTep = true;
  try {
    // Bước 1: Tạo và kiểm tra tệp năm. Tệp nguồn vẫn ở vị trí cũ!
    const r = await window.native.archiveMerge({ names, target });

    // Bước 2: Ghi nhận đường dẫn mới vào sổ kho (SQLite)
    const backupFiles = ds.map(e => ({ e, oldFile: e.file, loObj: loOf(e.lo), oldLoFile: loOf(e.lo)?.luuTru?.file }));
    ds.forEach(e => { e.file = target; const lo = loOf(e.lo); if (lo && lo.luuTru) lo.luuTru.file = target; });
    S.luuTruGopChoDon = { target, names, nam, at: nowStr() };
    log('GOP_LUU_TRU', null, `Gộp ${ds.length} lô năm ${nam} → ${target} (${r.check?.phieu || r.check || 0} phiếu)`);
    dirty = true;
    try {
      await saveNow();
    } catch (saveErr) {
      // Ghi SQLite lỗi: Rollback bộ nhớ về nguyên trạng!
      backupFiles.forEach(({ e, oldFile, loObj, oldLoFile }) => {
        e.file = oldFile;
        if (loObj && loObj.luuTru) loObj.luuTru.file = oldLoFile;
      });
      delete S.luuTruGopChoDon;
      throw new Error('Ghi sổ kho thất bại: ' + saveErr.message + '. Tệp nguồn được giữ nguyên.');
    }

    // Bước 3: Dọn tệp nguồn sau khi SQLite đã xác nhận lưu
    try {
      if (window.native && window.native.archiveCleanupMerged) {
        await window.native.archiveCleanupMerged({ names, target });
      }
      delete S.luuTruGopChoDon;
      dirty = true;
      await saveNow();
    } catch (cleanErr) {
      render();
      toast('Đã ghi sổ kho gộp năm nhưng chưa dọn xong tệp nguồn: ' + cleanErr.message + '. Có thể bấm "Dọn tệp nguồn" để thử lại.');
      return true;
    }

    render();
    toast(`Đã gộp ${ds.length} lô vào ${target}.`);
    return true;
  } catch (e) {
    toast('Không gộp được: ' + e.message);
    return false;
  } finally {
    ltDangDoiTep = false;
  }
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
  const choLT = (S.danhMuc.lo || []).filter(l => l.trangThai === 'DONG' && !l.luuTru && !ltChoDon(l.ma));
  return `<div class="panel"><header><h2>Lưu trữ theo lô / năm</h2><span class="hint">Tách lô đã đóng ra tệp riêng để dữ liệu đang dùng luôn gọn và nhanh</span>
    ${NATIVE ? '<button class="btn sm" id="lt_dir">Mở thư mục lưu trữ</button>' : ''}</header>
    <div class="pad muted" style="font-size:12.5px">Lưu trữ ở <a href="#dong-lo">Kiểm kê & đóng lô</a> → bảng Lô đã đóng → <b>Lưu trữ lô</b> (lô phải đã đóng; phần mềm tự khóa sổ đến ngày đóng lô, tự sao lưu trước khi tách). Cuối năm bấm <b>Gộp năm</b> để gộp các tệp lô thành một tệp năm. Tệp lưu trữ nằm trong thư mục dữ liệu\\LuuTru – khi sao lưu sang máy khác nhớ chép cả thư mục này.</div>
    ${NATIVE ? (S.luuTruChoDon || []).map(e => `<div class="msg warn">Đang chờ hoàn tất khôi phục lô ${esc(e.lo)}. <button class="btn sm" data-ltkp="${esc(e.lo)}">Thử lại</button></div>`).join('') : ''}
    ${NATIVE && S.luuTruGopChoDon ? `<div class="msg warn">Đã ghi sổ gộp năm ${esc(S.luuTruGopChoDon.nam)} nhưng còn chờ dọn tệp nguồn (${(S.luuTruGopChoDon.names || []).length} tệp). <button class="btn sm" id="lt_don_gop">Dọn tệp nguồn ngay</button></div>` : ''}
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
  { const b = $('#lt_don_gop'); if (b) b.onclick = donTepGopNam; }
  document.querySelectorAll('[data-ltxem]').forEach(b => b.onclick = () => xemLuuTru(b.dataset.ltxem));
  document.querySelectorAll('[data-ltkp]').forEach(b => b.onclick = () => khoiPhucLo(b.dataset.ltkp));
  document.querySelectorAll('[data-ltnam]').forEach(b => b.onclick = () => luuTruNam(b.dataset.ltnam));
  document.querySelectorAll('[data-ltgop]').forEach(b => b.onclick = () => gopNam(b.dataset.ltgop));
  document.querySelectorAll('[data-ltlo]').forEach(b => b.onclick = () => luuTruLo(b.dataset.ltlo));
}
