// Mô-đun: view-phieu-nghiep-vu. Build ghép vào app.js tại dấu «MODULE:view-phieu-nghiep-vu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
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
      ${b.loi.map(l => `<tr class="${l.id ? 'click' : ''}" data-id="${esc(l.id || '')}"><td>${esc(l.nhom)}</td><td class="wrap">${esc(l.msg)}</td><td class="num neg">${f2(l.lech)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Không có phiếu gây lệch.</td></tr>'}</tbody></table></div></div>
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
  NSX: { ten: 'Nhập sản xuất', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21V10l6 4v-4l6 4V5h4v16z"/><path d="M8 17h2M13 17h2"/></svg>', nhom: ['SAN_XUAT'], ghiSo: 'Mẫu ĐN → mẫu ĐH', doiChieu: '', mau: 'var(--block-nhap)' },
  NMU: { ten: 'Nhập mượn', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7 7 17M7 9v8h8"/></svg>', nhom: ['MUON'], ghiSo: 'Độ khô thực tế bên đối tác giao', doiChieu: '', mau: 'var(--block-nhap)' },
  NKH: { ten: 'Nhập khác', chieu: 'N', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>', nhom: ['DIEU_CHINH'], ghiSo: 'Độ khô thực tế theo biên bản', doiChieu: '', mau: 'var(--block-nhap)' },
  XBA: { ten: 'Xuất bán', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15h18l-2.5 4.5h-13z"/><path d="M7 15V9h7v6M14 11h3l2 4M10 9V5h2"/></svg>', nhom: ['XUAT_BAN'], ghiSo: 'Độ khô chứng thư', doiChieu: 'Không có phiếu chênh lệch – chênh tính một lần khi chốt kho / đóng lô', mau: 'var(--block-xuat)' },
  XTC: { ten: 'Xuất trung chuyển / trao đổi', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>', nhom: ['CHUYEN_KHO', 'TTXB', 'TRAO_DOI'], ghiSo: 'Theo cách tính kho xuất', doiChieu: 'Độ khô thực tế (giao dịch, chứng thư) → phiếu nhập kho nhập + phiếu chênh lệch tại kho xuất', mau: 'var(--block-xuat)' },
  XMU: { ten: 'Xuất mượn (trả mượn)', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>', nhom: ['MUON'], ghiSo: 'Theo cách tính kho xuất', doiChieu: 'Độ khô thực tế (đối tác xác nhận) → phiếu chênh lệch tại kho xuất', mau: 'var(--block-xuat)' },
  XKH: { ten: 'Xuất khác', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>', nhom: ['DIEU_CHINH'], ghiSo: 'Theo cách tính kho xuất, hoặc nhập tay', doiChieu: '', mau: 'var(--block-xuat)' },
  XHH: { ten: 'Xuất hao hụt vận chuyển', chieu: 'X', icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/></svg>', nhom: [], ghiSo: 'Định mức BDMT theo lần bốc xếp; không có kho đến', doiChieu: '', mau: 'var(--block-hh)' },
};
const KH = { blk: '', from: '', to: '', kho: '', dot: '', ht: '', q: '' };
const nhomHT = ma => (S.danhMuc.hinhThuc.find(x => x.ma === ma) || {}).nhom;
const khoiOf = p => { if (p.deleted || p.tuDong || p.canBang || E.HE_THONG_NGUON.includes(p.nguon)) return null; if (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC') return 'XHH'; const n = nhomHT(p.hinhThuc); if (p.loai === 'SX') return 'NSX'; for (const [k, b] of Object.entries(KHOI)) { if (b.nhom.includes(n) && (b.chieu === 'X') === (p.loai === 'XK')) return k; } return null; };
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
    const q = $('#kh_q'); if (q) q.oninput = () => { KH.q = q.value; clearTimeout(this.t); this.t = setTimeout(() => { render(); const i = $('#kh_q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); };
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
    ${ps.map(p => `<tr class="click" data-id="${esc(p.id)}">${C.map(c => `<td class="${c.num ? 'num' : ''}">${c.f(p) ?? ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${C.length}" class="empty">Chưa có phiếu. Bấm "+ Lập phiếu".</td></tr>`}
    </tbody><tfoot><tr>${C.map((c, i) => `<td class="${c.num ? 'num' : ''}">${i === 0 ? 'Cộng' : c.sum ? f2(ps.reduce((a, p) => a + (c.sum(p) || 0), 0)) : ''}</td>`).join('')}</tr></tfoot></table></div></div>`;
}
