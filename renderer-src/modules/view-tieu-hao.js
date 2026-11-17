// Mô-đun: view-tieu-hao. Build ghép vào app.js tại dấu «MODULE:view-tieu-hao» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Tiêu hao ----------
VIEWS['tieu-hao'] = {
  html() {
    const need = [...new Set(S.phieu.filter(p => p.loai === 'SX' && !p.deleted).map(p => `${p.ky}|${p.dot}`))];
    const have = new Set(S.tieuHao.map(t => `${t.thang}|${t.dot}`));
    const miss = need.filter(k => !have.has(k));
    const kyTxt = k => (k && k.length >= 5 ? `${k.slice(0, k.length - 4)}/${k.slice(-4)}` : k);
    return `${miss.length ? `<div class="msg err">Thiếu tỷ lệ tiêu hao cho: ${miss.map(k => { const [a, b] = k.split('|'); return `tháng ${kyTxt(a)} / lô ${b}`; }).join(', ')}. Các phiếu nhập sản xuất này đang không được tính vào tồn.</div>` : ''}
    <div class="panel"><header><h2>Tỷ lệ tiêu hao áp dụng</h2><span class="hint">Thay đổi tỷ lệ sẽ tính lại MT / BDMT các phiếu sản xuất của tháng – lô đó</span><button class="btn pri sm" id="thAdd">Thêm tỷ lệ</button></header>
    <table class="g"><thead><tr><th>Tháng</th><th>Lô</th><th class="num">Tỷ lệ (%)</th><th class="num">Số phiếu SX dùng</th><th class="num">MT sau tiêu hao</th><th></th></tr></thead><tbody>
    ${S.tieuHao.map((t, i) => { const ps = S.phieu.filter(p => p.loai === 'SX' && E.isActive(p) && p.ky === t.thang && p.dot === t.dot), thm = E.thMap(S.tieuHao); return `<tr><td>${esc(kyTxt(t.thang))}</td><td>${esc(t.dot)}</td><td class="num"><b>${E.fmt(t.tyLe * 100, 2)}</b></td><td class="num">${ps.length}</td><td class="num">${f2(ps.reduce((a, p) => a + E.calc(p, thm).sMT, 0))}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-ed="${i}">Sửa</button> <button class="btn sm danger" data-rm="${i}">Xóa</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Chưa có tỷ lệ tiêu hao.</td></tr>'}
    </tbody></table></div>`;
  },
  bind() {
    document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editTieuHao(+b.dataset.ed));
    $('#thAdd').onclick = () => editTieuHao(-1);
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => xoaTieuHao(+b.dataset.rm));
  },
};
// Ảnh hưởng khi đổi tiêu hao: các phiếu SX của tháng – lô, MT/BDMT trước – sau
function anhHuongTH(oldList, newList, keys) {
  const R0 = E.resolve(S.phieu, oldList, cfg()).list, R1 = E.resolve(S.phieu, newList, cfg()).list, m0 = E.thMap(oldList), m1 = E.thMap(newList);
  const ps = R0.filter(p => p.loai === 'SX' && E.isActive(p) && keys.includes(`${p.ky}|${p.dot}`)), r1 = new Map(R1.map(p => [p.id, p]));
  const sum = (arr, m, f) => arr.reduce((a, p) => a + (E.calc(p, m)[f] || 0), 0);
  const ps1 = ps.map(p => r1.get(p.id) || p);
  return { ps, mt0: sum(ps, m0, 'sMT'), mt1: sum(ps1, m1, 'sMT'), bd0: sum(ps, m0, 'sBD'), bd1: sum(ps1, m1, 'sBD'),
    khoa: ps.filter(p => daKhoa(p.ngay) || loDong(p.dot)), cd: ps.filter(p => p.canDoiId || p.canDoiTcId),
    ton0: E.sumRows(E.thNxt(R0, oldList)).clBD, ton1: E.sumRows(E.thNxt(R1, newList)).clBD };
}
function bangAnhHuong(a, moTa) {
  return `<div class="msg warn"><b>${moTa}</b> sẽ tính lại <b>${a.ps.length}</b> phiếu nhập sản xuất:<br>MT sau tiêu hao ${f2(a.mt0)} → <b>${f2(a.mt1)}</b> (${a.mt1 - a.mt0 >= 0 ? '+' : ''}${f2(a.mt1 - a.mt0)}); BDMT ${f2(a.bd0)} → <b>${f2(a.bd1)}</b> (${a.bd1 - a.bd0 >= 0 ? '+' : ''}${f2(a.bd1 - a.bd0)}).<br>Tồn BDMT toàn hệ thống ${f2(a.ton0)} → <b>${f2(a.ton1)}</b>. Độ khô bình quân của các phiếu xuất sau đó, báo cáo và cân đối cũng thay đổi theo.</div>
    ${a.cd.length ? `<div class="msg warn">${a.cd.length} phiếu sản xuất đã nằm trong phiếu cân đối – sau khi đổi nên vào Cân đối kho và trung chuyển để làm lại.</div>` : ''}`;
}
function editTieuHao(i) {
  const t0 = i >= 0 ? S.tieuHao[i] : { thang: E.kyOf(todayISO()), dot: lists().dot[0] || '', tyLe: 0.0315 };
  const ymOf = k => (k ? `${k.slice(-4)}-${String(k.slice(0, k.length - 4)).padStart(2, '0')}` : '');
  let xacNhan = false;
  modal(i >= 0 ? 'Sửa tỷ lệ tiêu hao' : 'Thêm tỷ lệ tiêu hao', `<div class="form">
    <label for="th_m">Tháng</label><input type="month" id="th_m" value="${ymOf(t0.thang)}">
    <label for="th_lo">Lô</label><select id="th_lo">${(S.danhMuc.lo || []).map(l => `<option ${l.ma === t0.dot ? 'selected' : ''}>${esc(l.ma)}</option>`).join('')}</select>
    <label for="th_tl">Tỷ lệ (%)</label><input type="text" inputmode="decimal" id="th_tl" value="${vnIn(t0.tyLe * 100)}">
    <div class="full" id="th_msg"></div></div>`,
    [{ label: 'Huỷ' }, { label: 'Lưu', cls: 'pri', fn: d => {
      const ym = d.querySelector('#th_m').value, dot = d.querySelector('#th_lo').value, v = E.toNum(d.querySelector('#th_tl').value), box = d.querySelector('#th_msg');
      const thang = ym ? E.kyOf(ym + '-01') : '';
      const err = !thang ? 'Chưa chọn tháng.' : !dot ? 'Chưa chọn lô.' : v == null || v < 0 || v >= 100 ? 'Tỷ lệ phải từ 0 đến dưới 100%.' : S.tieuHao.some((x, j) => j !== i && x.thang === thang && x.dot === dot) ? 'Tháng – lô này đã có tỷ lệ.' : null;
      if (err) { box.innerHTML = `<div class="msg err">${esc(err)}</div>`; return false; }
      const nt = { thang, dot, tyLe: v / 100 }, newList = S.tieuHao.slice(); if (i >= 0) newList[i] = nt; else newList.push(nt);
      const keys = [...new Set([`${thang}|${dot}`].concat(i >= 0 ? [`${t0.thang}|${t0.dot}`] : []))];
      const a = anhHuongTH(S.tieuHao, newList, keys);
      if (a.khoa.length) { box.innerHTML = `<div class="msg err">${a.khoa.length} phiếu sản xuất bị ảnh hưởng thuộc kỳ đã khóa sổ hoặc lô đã đóng – không đổi được tỷ lệ.</div>`; return false; }
      if (a.ps.length && !xacNhan) { xacNhan = true; box.innerHTML = bangAnhHuong(a, i >= 0 ? `Đổi tỷ lệ ${E.fmt(t0.tyLe * 100, 2)}% → ${E.fmt(v, 2)}%` : `Thêm tỷ lệ ${E.fmt(v, 2)}%`) + '<p>Bấm <b>Lưu</b> lần nữa để xác nhận tính lại.</p>'; return false; }
      snapshotUndo(); if (i >= 0) S.tieuHao[i] = nt; else S.tieuHao.push(nt);
      log('TIEU_HAO', null, `${i >= 0 ? JSON.stringify(t0) + ' → ' : 'Thêm '}${JSON.stringify(nt)}; tính lại ${a.ps.length} phiếu SX, BDMT ${f2(a.bd0)} → ${f2(a.bd1)}`); save(); render();
      toast(a.ps.length ? `Đã lưu và tính lại ${a.ps.length} phiếu sản xuất.` : 'Đã lưu tỷ lệ tiêu hao.');
    } }]);
}
async function xoaTieuHao(i) {
  const t = S.tieuHao[i], newList = S.tieuHao.filter((x, j) => j !== i), a = anhHuongTH(S.tieuHao, newList, [`${t.thang}|${t.dot}`]);
  if (a.khoa.length) return toast('Phiếu sản xuất dùng tỷ lệ này thuộc kỳ đã khóa sổ hoặc lô đã đóng – không xóa được.');
  const r = await confirmReason('Xóa tỷ lệ tiêu hao', `${a.ps.length ? `<div class="msg err">Xóa tỷ lệ tháng ${esc(t.thang)} / lô ${esc(t.dot)} thì <b>${a.ps.length}</b> phiếu sản xuất (BDMT ${f2(a.bd0)}) sẽ <b>không được tính vào tồn</b> cho đến khi thêm lại tỷ lệ. Tồn BDMT ${f2(a.ton0)} → ${f2(a.ton1)}.</div>` : ''}Lý do xóa:`);
  if (!r) return;
  snapshotUndo(); S.tieuHao.splice(i, 1); log('TIEU_HAO_XOA', null, `${JSON.stringify(t)} — ${r}`); save(); render();
}
