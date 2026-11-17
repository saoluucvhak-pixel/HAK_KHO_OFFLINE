// Mô-đun giao diện: so-sanh-nam. Build ghép vào app.js tại dấu /*__MODULE:so-sanh-nam__*/ (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- So sánh nhiều năm ----------
// Mỗi tháng = dữ liệu đang dùng + tổng theo tháng của các lô đã lưu trữ (S.luuTru[].thang), nên không cần mở từng tệp lưu trữ
const SSN = { chi: 'nBD', nam: [], kho: '', tu: 1, den: 12, chung: false, gop: 'thang' };
const SSN_CHI = { nBD: ['Nhập (BDMT)', 'n2'], xBD: ['Xuất (BDMT)', 'n2'], nMT: ['Nhập (MT)', 'n2'], xMT: ['Xuất (MT)', 'n2'], vao: ['Nhập ngoài (BDMT)', 'n2'], ra: ['Xuất ngoài (BDMT)', 'n2'], so: ['Nhập − xuất (BDMT)', 'n2'], dkN: ['Độ khô nhập bình quân', 'n4'], dkX: ['Độ khô xuất bình quân', 'n4'], dkC: ['Chênh độ khô (xuất − nhập)', 'n4'],
  hhBai: ['Hao hụt bãi (BDMT)', 'n2'], tlBai: ['Tỷ lệ hao hụt bãi (% nhập ngoài)', 'n2'], hhVC: ['Hao hụt vận chuyển (BDMT)', 'n2'], tlVC: ['Tỷ lệ hao hụt vận chuyển (% nhập ngoài)', 'n2'], tlHH: ['Tổng hao hụt (% nhập ngoài)', 'n2'] };
const SSN_FT = { n2: x => f2(x), n4: x => f4(x) };
const SSN_MAU = ['var(--pri)', '#d97706', '#059669', '#9333ea', '#dc2626', '#0891b2', '#65a30d', '#be185d'];
function ssNam() {
  const R = RP(), PM = new Map(R.map(r => [r.id, r]));
  const nguon = [{ thang: ltTongThang(R.filter(r => !SSN.kho || r.kho === SSN.kho), PM), daLoc: true }].concat((S.luuTru || []).map(e => ({ thang: e.thang, lo: e.lo })));
  const g = E.ssnGom(nguon, SSN.kho), d = E.ssnTinh(g.by, SSN);
  d.thieu = g.thieu; d.by = g.by; return d;
}
function ssnChart(d) {
  const co = d.rows.some(r => r.v.some(x => x != null)); if (!co || !d.chon.length) return '';
  const vals = d.rows.flatMap(r => r.v).filter(x => x != null); let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!d.dk) lo = Math.min(0, lo); if (hi === lo) hi = lo + 1; const pad = (hi - lo) * 0.06; hi += pad; if (d.dk) lo -= pad;
  const W = 900, H = 240, Lm = 56, B = 30, T = 14, xs = i => Lm + (d.rows.length > 1 ? i * (W - Lm - 14) / (d.rows.length - 1) : (W - Lm - 14) / 2), ys = v => T + (hi - v) / (hi - lo) * (H - T - B), ft = d.dk ? f4 : f2;
  const line = (j, col) => {
    const segs = []; let cur = [];
    d.rows.forEach((r, i) => { if (r.v[j] == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([i, r.v[j]]); }); if (cur.length) segs.push(cur);
    return segs.map(s => (s.length > 1 ? `<polyline fill="none" stroke="${col}" stroke-width="2.2" points="${s.map(([i, v]) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(' ')}"/>` : '')).join('')
      + segs.flat().map(([i, v]) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(v).toFixed(1)}" r="3" fill="${col}"><title>${esc(d.chon[j])} – ${d.rows[i].nhan}: ${ft(v)}</title></circle>`).join('');
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => lo + t * (hi - lo));
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Biểu đồ so sánh các năm theo tháng">${ticks.map(v => `<line x1="${Lm}" x2="${W - 14}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${Lm - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--ink2)">${d.dk ? E.fmt(v, 3) : E.fmt(v, 0)}</text>`).join('')}
    ${d.rows.map((r, i) => `<text x="${xs(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink2)">${r.nhan}</text>`).join('')}
    ${d.chon.map((n, j) => line(j, SSN_MAU[j % SSN_MAU.length])).join('')}</svg>
    <div class="muted" style="font-size:12.5px;display:flex;gap:16px;flex-wrap:wrap;margin-top:4px">${d.chon.map((n, j) => `<span><b style="color:${SSN_MAU[j % SSN_MAU.length]}">━</b> ${esc(n)}</span>`).join('')}</div>`;
}
// Dòng chỉ tiêu × năm (+ chênh, % hai năm cuối) dùng chung cho màn hình và xuất báo cáo
const ssnSg = (v, f) => (v == null ? '' : (v >= 0 ? '+' : '') + f(v));
const ssnCl = v => (v == null ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : '');
function ssnMua(d) { // 4 mùa × 4 chỉ tiêu, cùng bộ lọc năm / tháng / kho
  return ['dkN', 'dkX', 'tlBai', 'tlVC'].map(chi => ({ chi, ten: SSN_CHI[chi][0], f: SSN_CHI[chi][1], d: E.ssnTinh(d.by, Object.assign({}, SSN, { chi, gop: 'mua' })) }));
}
// Hao hụt so với mức bình quân các năm – chỉ để tham khảo, tính tại chỗ từ số liệu đã có (không tạo phiếu, không ghi dữ liệu)
function ssnThamKhaoRows(by) {
  const tk = E.ssnThamKhao(by, SSN), out = [];
  [['bai', 'Hao hụt bãi'], ['vc', 'Hao hụt vận chuyển']].forEach(([k, ten]) => {
    out.push({ ten: `${ten} – thực tế (BDMT)`, f: 'n2', v: tk.rows.map(r => r[k].hao) });
    out.push({ ten: `${ten} – tỷ lệ (% nhập ngoài)`, f: 'n2', v: tk.rows.map(r => r[k].tl), bq: tk.du && tk.rows.length ? tk.rows[0][k].bq : null });
    if (tk.du) { out.push({ ten: `${ten} – ước theo tỷ lệ bình quân (BDMT)`, f: 'n2', v: tk.rows.map(r => r[k].uoc) });
      out.push({ ten: `${ten} – chênh so với ước tính (BDMT; + là hao nhiều hơn mức bình quân)`, f: 'n2', v: tk.rows.map(r => r[k].chenh), nhan: true }); }
  });
  const L = tk.chon.length; out.forEach(r => { const x = r.v[L - 1], y = r.v[L - 2]; r.d = L >= 2 && x != null && y != null ? x - y : null; r.p = null; });
  return out;
}
const SSN_TK_GHICHU = 'Chỉ để tham khảo: hệ thống tự tính tỷ lệ hao hụt bình quân gia quyền của các năm đã chọn rồi ước tính hao hụt của từng năm theo tỷ lệ đó. Không tạo phiếu và không thay đổi số liệu đang quản lý; định mức hao hụt vận chuyển, kiểm kê và phiếu HH vẫn theo cấu hình hiện hành.';
function ssnModel(d) {
  const cty = company(), L = d.chon.length, ky = L >= 2 ? `${d.chon[L - 1]} so với ${d.chon[L - 2]}` : '', nf = SSN_CHI[SSN.chi][1];
  const cols = [{ h: 'Chỉ tiêu / kỳ', w: 36, a: 'l' }].concat(d.chon.map(n => ({ h: n, w: 13, a: 'r' })));
  if (L >= 2) cols.push({ h: 'Bình quân các năm', w: 13, a: 'r' }, { h: 'Chênh ' + ky, w: 15, a: 'r' }, { h: '% ' + ky, w: 11, a: 'r' });
  const cell = (v, f) => (v == null ? null : { v, f });
  const line = (ten, v, f, dd, pp, kind, bq) => ({ kind, cells: [ten].concat(v.map(x => cell(x, f)), L >= 2 ? [cell(bq, f), cell(dd, f), cell(pp, 'n2')] : []) });
  const tt = E.ssnTomTat(d.by, SSN), rows = [{ label: 'A. Chỉ số chính theo năm' }].concat(tt.rows.map(r => line(r.ten, r.v, r.f, r.d, r.p, null, r.bq)));
  rows.push({ label: `B. ${SSN_CHI[SSN.chi][0]} – ${SSN.gop === 'mua' ? 'theo mùa' : 'theo tháng'}` });
  d.rows.forEach(r => rows.push(line(r.ten, r.v, nf, r.d, r.p, null, r.bq)));
  rows.push(line(d.dk ? 'Bình quân' : 'Cộng', d.tong, nf, d.td, d.tp, 'total', d.tongBq));
  rows.push({ label: 'C. So sánh theo mùa (xuân T1–3, hạ T4–6, thu T7–9, đông T10–12)' });
  ssnMua(d).forEach(m => { rows.push({ label: m.ten, kind: 'group' }); m.d.rows.forEach(r => rows.push(line(r.ten, r.v, m.f, r.d, r.p, null, r.bq))); });
  rows.push({ label: 'D. Hao hụt so với mức bình quân các năm (tham khảo)' });
  ssnThamKhaoRows(d.by).forEach(r => rows.push(line(r.ten, r.v, r.f, r.d, r.p, null, r.bq)));
  return { cty, unit: '', signers: [['Người lập biểu', cty.nguoiLap], ['Kế toán trưởng', cty.keToan], ['Giám đốc', cty.giamDoc]], title: 'SO SÁNH SỐ LIỆU NHIỀU NĂM', landscape: true,
    sub: [`các năm ${d.chon.join(', ')} · ${d.tu === d.den ? 'tháng ' + d.tu : `tháng ${d.tu} – ${d.den}`}${SSN.chung ? ' (chỉ tháng có số ở mọi năm)' : ''} · ${SSN.kho ? 'kho ' + SSN.kho : 'mọi kho'}`],
    note: 'Gồm dữ liệu đang dùng và tổng theo tháng của các lô đã lưu trữ. Độ khô bình quân = Σ BDMT ÷ Σ MT. Tỷ lệ hao hụt = hao hụt BDMT ÷ nhập từ ngoài BDMT cùng kỳ. Hao hụt bãi = kết quả kiểm kê lô, tính vào tháng kiểm kê; hao hụt vận chuyển = phiếu HH. Chênh của tỷ lệ và độ khô là hiệu số điểm, không có %. Bình quân các năm = gia quyền (cộng tổng rồi chia). ' + SSN_TK_GHICHU,
    cols, rows };
}
VIEWS['so-sanh-nam'] = {
  html() {
    const d = ssNam(), ft = SSN_FT[SSN_CHI[SSN.chi][1]], L = d.chon.length, sg = ssnSg, cl = ssnCl;
    const ky = L >= 2 ? `${d.chon[L - 1]} so ${d.chon[L - 2]}` : '';
    const head = first => `<thead><tr><th>${first}</th>${d.chon.map(n => `<th class="num">${n}</th>`).join('')}${L >= 2 ? `<th class="num">Bình quân các năm</th><th class="num">Chênh ${ky}</th><th class="num">% ${ky}</th>` : ''}</tr></thead>`;
    const tail = (f, r) => (L >= 2 ? `<td class="num muted">${r.bq == null ? '' : f(r.bq)}</td><td class="num ${cl(r.d)}">${sg(r.d, f)}</td><td class="num ${cl(r.p)}">${sg(r.p, f2)}</td>` : '');
    const ngay = `${d.tu === d.den ? 'tháng ' + d.tu : `tháng ${d.tu} – ${d.den}`}${SSN.chung ? ', chỉ tháng có số ở mọi năm' : ''}`;
    const tt = E.ssnTomTat(d.by, SSN), mua = ssnMua(d), tkRows = ssnThamKhaoRows(d.by);
    const opt = (a, cur) => a.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('');
    return `<div class="panel"><div class="bar-f"><select id="ss_chi" aria-label="Chỉ tiêu">${Object.entries(SSN_CHI).map(([k, v]) => `<option value="${k}" ${k === SSN.chi ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
      <select id="ss_gop" aria-label="Chia kỳ">${opt([['thang', 'Theo tháng'], ['mua', 'Theo mùa (xuân hạ thu đông)']], SSN.gop)}</select>
      <select id="ss_kho" aria-label="Kho"><option value="">Mọi kho</option>${lists().kho.map(k => `<option ${k === SSN.kho ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
      <label>Từ tháng <select id="ss_tu">${Array.from({ length: 12 }, (_, i) => `<option ${i + 1 === d.tu ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label>đến <select id="ss_den">${Array.from({ length: 12 }, (_, i) => `<option ${i + 1 === d.den ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label title="Bỏ các tháng mà một trong các năm đã chọn chưa có số (VD năm đang chạy) để so cùng kỳ"><input type="checkbox" id="ss_chung" ${SSN.chung ? 'checked' : ''}> Chỉ tháng có số ở mọi năm</label>
      ${d.nams.map(n => `<label><input type="checkbox" data-ssn="${n}" ${d.chon.includes(n) ? 'checked' : ''}> ${n}</label>`).join(' ')}
      <span style="flex:1"></span><button class="btn sm" id="ss_in">In / PDF</button><button class="btn sm pri" id="ss_x">Xuất Excel</button></div>
      ${d.thieu.length ? `<div class="msg warn" style="margin:12px 16px">Lô ${d.thieu.map(esc).join(', ')} đã lưu trữ từ bản cũ, chưa có số liệu tách theo kho (hoặc chưa có hao hụt theo kho) nên không tính vào kết quả lọc kho. ${NATIVE && window.native.archiveRead ? '<button class="btn sm pri" id="ss_tk">Tự bổ sung số theo kho</button>' : 'Muốn có đủ số: Khôi phục lô rồi Lưu trữ lại.'}</div>` : ''}</div>
    ${d.nams.length ? `<div class="panel"><header><h2>Chỉ số chính theo năm</h2><span class="hint">${ngay} · ${SSN.kho ? 'kho ' + esc(SSN.kho) : 'mọi kho'}</span></header><div class="tw"><table class="g compact">${head('Chỉ số')}<tbody>
      ${tt.rows.map(r => `<tr><td>${esc(r.ten)}</td>${r.v.map(v => `<td class="num">${v == null ? '' : SSN_FT[r.f](v)}</td>`).join('')}${tail(SSN_FT[r.f], r)}</tr>`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">Tỷ lệ hao hụt = hao hụt BDMT ÷ nhập từ ngoài BDMT cùng kỳ. Chênh của độ khô và tỷ lệ là hiệu số điểm (không tính %).</div></div>
    <div class="panel"><header><h2>${esc(SSN_CHI[SSN.chi][0])} – ${SSN.gop === 'mua' ? 'theo mùa' : 'theo tháng'}</h2></header><div class="pad">${ssnChart(d)}</div>
      <div class="tw"><table class="g compact">${head(SSN.gop === 'mua' ? 'Mùa' : 'Tháng')}<tbody>
      ${d.rows.map(r => `<tr><td><b>${esc(r.ten)}</b></td>${r.v.map(v => `<td class="num">${v == null ? '' : ft(v)}</td>`).join('')}${L >= 2 ? tail(ft, r) : ''}</tr>`).join('')}
      <tr class="tot"><td><b>${d.dk ? 'Bình quân' : 'Cộng'}${SSN.chung ? ' (tháng chung)' : d.tu === 1 && d.den === 12 ? '' : ` T${d.tu}–${d.den}`}</b></td>${d.tong.map(v => `<td class="num"><b>${v == null ? '' : ft(v)}</b></td>`).join('')}${L >= 2 ? `<td class="num muted">${d.tongBq == null ? '' : ft(d.tongBq)}</td><td class="num ${cl(d.td)}"><b>${sg(d.td, ft)}</b></td><td class="num ${cl(d.tp)}"><b>${sg(d.tp, f2)}</b></td>` : ''}</tr>
      </tbody></table></div></div>
    <div class="panel"><header><h2>So sánh theo mùa giữa các năm</h2><span class="hint">Xuân T1–3 · Hạ T4–6 · Thu T7–9 · Đông T10–12 · độ khô nhập / xuất và tỷ lệ hao hụt</span></header><div class="tw"><table class="g compact">${head('Mùa')}<tbody>
      ${mua.map(m => `<tr class="group"><td colspan="${d.chon.length + (L >= 2 ? 4 : 1)}"><b>${esc(m.ten)}</b></td></tr>${m.d.rows.map(r => `<tr><td>${esc(r.ten)}</td>${r.v.map(v => `<td class="num">${v == null ? '' : SSN_FT[m.f](v)}</td>`).join('')}${tail(SSN_FT[m.f], r)}</tr>`).join('')}`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px"><b>Đọc số:</b> độ khô nhập thường cao vào mùa khô, giảm vào mùa mưa; chênh độ khô xuất − nhập dương là hàng khô thêm khi tồn bãi, âm là hàng ẩm lên. Hao hụt bãi lấy từ kết quả kiểm kê lô và tính vào tháng kiểm kê (không rải theo tháng tồn), nên theo mùa chỉ mang tính tham khảo; số theo năm đáng tin hơn. Ở miền Trung mưa thường tập trung vào khoảng tháng 9–12 – nên đối chiếu nhóm Thu – Đông với số liệu của chính HAK.<br>
      <b>Tham khảo ngoài:</b> nghiên cứu bảo quản dăm gỗ ngoài trời cho thấy độ ẩm và nhiệt độ quyết định tốc độ phân hủy; mưa làm dăm ướt lại. Dăm bạch đàn ở Ý: hao hụt chất khô 8,5% khi để không che so với 2,7% khi che phủ; dăm bạch đàn ở Brazil: bãi không che kết thúc ở độ ẩm 48–54%, che phủ giữ dưới 35%. Chưa tìm được số liệu riêng cho dăm keo vùng nhiệt đới – chỉ dùng để tham khảo.</div></div>` : '<div class="panel"><div class="pad empty">Chưa có số liệu.</div></div>'}
    ${d.nams.length ? `<div class="panel"><header><h2>Hao hụt so với mức bình quân các năm</h2><span class="hint">tham khảo – không tạo phiếu, không đổi số liệu</span></header><div class="tw"><table class="g compact">${head('Chỉ tiêu')}<tbody>
      ${tkRows.map(r => `<tr><td${r.nhan ? ' class="wrap"' : ''}>${r.nhan ? '<b>' + esc(r.ten) + '</b>' : esc(r.ten)}</td>${r.v.map(v => `<td class="num ${r.nhan ? cl(v) : ''}">${v == null ? '' : r.nhan ? sg(v, f2) : f2(v)}</td>`).join('')}${tail(f2, r)}</tr>`).join('')}</tbody></table></div>
      <div class="pad muted" style="font-size:12.5px">${esc(SSN_TK_GHICHU)} Cần chọn từ 2 năm để có mức bình quân; cộng chênh các năm bằng 0 vì bình quân gia quyền.</div></div>` : ''}
    <div class="pad muted" style="font-size:12.5px">Mỗi tháng gồm phiếu đang dùng cộng tổng theo tháng của các lô đã lưu trữ. Chọn kho để xem riêng một kho. <b>Nhập/Xuất</b> gồm cả chuyển kho nội bộ; <b>Nhập ngoài/Xuất ngoài</b> chỉ tính hàng vào/ra khỏi công ty. Chênh và % so sánh hai năm chọn cuối cùng. Muốn xem chi tiết từng phiếu của một năm: Cài đặt & sao lưu → Lưu trữ → Xem.</div>`;
  },
  bind() {
    $('#ss_chi').onchange = e => { SSN.chi = e.target.value; render(); };
    $('#ss_gop').onchange = e => { SSN.gop = e.target.value; render(); };
    $('#ss_tu').onchange = e => { SSN.tu = +e.target.value; render(); };
    $('#ss_den').onchange = e => { SSN.den = +e.target.value; render(); };
    { const b = $('#ss_tk'); if (b) b.onclick = ltBoSungKho; }
    $('#ss_chung').onchange = e => { SSN.chung = e.target.checked; render(); };
    $('#ss_kho').onchange = e => { SSN.kho = e.target.value; render(); };
    document.querySelectorAll('[data-ssn]').forEach(c => c.onchange = () => { SSN.nam = [...document.querySelectorAll('[data-ssn]')].filter(x => x.checked).map(x => x.dataset.ssn); render(); });
    $('#ss_x') && ($('#ss_x').onclick = () => reportExcel(ssnModel(ssNam())));
    $('#ss_in') && ($('#ss_in').onclick = async () => { const html = reportHtml(ssnModel(ssNam())); if (NATIVE) { const p = await window.native.savePdf({ html, landscape: true, defaultName: 'So_sanh_nhieu_nam.pdf' }); if (p) toastAction('Đã lưu PDF', 'Mở thư mục', () => window.native.reveal(p)); } else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); } });
  },
};
