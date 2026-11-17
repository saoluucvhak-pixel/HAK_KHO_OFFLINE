// Mô-đun: view-pivot. Build ghép vào app.js tại dấu «MODULE:view-pivot» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Báo cáo pivot ----------
function pivotTable(pv, l1, l2, withSX) {
  const c = withSX
    ? [['nMT', 'Nhập TT MT'], ['nBD', 'Nhập TT BDMT'], ['sMT', 'Nhập SX MT'], ['sBD', 'Nhập SX BDMT'], ['tnMT', 'Tổng nhập MT'], ['tnBD', 'Tổng nhập BDMT'], ['xMT', 'Xuất MT'], ['xBD', 'Xuất BDMT'], ['clMT', 'Chênh lệch MT'], ['clBD', 'Chênh lệch BDMT']]
    : [['tnMT', 'Tổng nhập MT'], ['tnBD', 'Tổng nhập BDMT'], ['xMT', 'Xuất MT'], ['xBD', 'Xuất BDMT'], ['clMT', 'Chênh lệch MT'], ['clBD', 'Chênh lệch BDMT']];
  const td = r => c.map(([k]) => `<td class="num ${k.startsWith('cl') ? sgn(r[k]) : ''}">${f2(r[k])}</td>`).join('');
  return `<div class="tw"><table class="g"><thead><tr><th>${l1}</th><th>${l2}</th>${c.map(x => `<th class="num">${x[1]}</th>`).join('')}</tr></thead><tbody>
  ${pv.groups.map(g => `<tr class="sub"><td>${esc(g.key)}</td><td></td>${td(g.total)}</tr>` + g.kids.map(k => `<tr class="kid"><td></td><td class="kid-l">${esc(k.key)}</td>${td(k)}</tr>`).join('')).join('')}
  </tbody><tfoot><tr><td>Tổng cộng</td><td></td>${td(pv.grand)}</tr></tfoot></table></div>`;
}
VIEWS['bckk'] = { html: () => `<div class="panel"><header><h2>Tồn theo đợt – kho</h2><span class="hint">Thay pivot BCKK</span><button class="btn sm" data-x="bckk">Xuất Excel</button></header>${pivotTable(E.bckk(RP(), S.tieuHao), 'Đợt', 'Kho', true)}</div>`, bind: bindX };
VIEWS['nxt'] = { html: () => `<div class="panel"><header><h2>Nhập xuất theo hình thức</h2><span class="hint">Thay pivot NXT_HTNX</span><button class="btn sm" data-x="nxt">Xuất Excel</button></header>${pivotTable(E.nxtHT(RP(), S.tieuHao), 'Hình thức', 'Đợt', false)}</div>`, bind: bindX };
VIEWS['th-nxt'] = {
  html() {
    const rows = E.thNxt(RP(), S.tieuHao), t = E.sumRows(rows);
    const c = ['nMT', 'nBD', 'sMT', 'sBD', 'tnMT', 'tnBD', 'xMT', 'xBD', 'clMT', 'clBD'];
    return `<div class="panel"><header><h2>Tổng hợp theo đợt, kho, hình thức</h2><span class="hint">Thay query TH_NXT</span><button class="btn sm" data-x="th">Xuất Excel</button></header>
    <div class="tw"><table class="g"><thead><tr><th>Đợt</th><th>Kho</th><th>Hình thức</th><th class="num">Nhập TT MT</th><th class="num">Nhập TT BDMT</th><th class="num">SX MT</th><th class="num">SX BDMT</th><th class="num">Tổng nhập MT</th><th class="num">Tổng nhập BDMT</th><th class="num">Xuất MT</th><th class="num">Xuất BDMT</th><th class="num">Chênh lệch MT</th><th class="num">Chênh lệch BDMT</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.dot)}</td><td>${esc(r.kho)}</td><td>${esc(r.hinhThuc)}</td>${c.map(k => `<td class="num ${k.startsWith('cl') ? sgn(r[k]) : ''}">${f2(r[k])}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="3">Tổng cộng</td>${c.map(k => `<td class="num">${f2(t[k])}</td>`).join('')}</tr></tfoot></table></div></div>`;
  }, bind: bindX,
};
function bindX() { document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => exportExcel(b.dataset.x)); }
