// Mô-đun: view-trao-doi-json. Build ghép vào app.js tại dấu «MODULE:view-trao-doi-json» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Trao đổi dữ liệu JSON ----------
function exportExchange() {
  modal('Xuất dữ liệu trao đổi (JSON)', `<div class="form"><label for="ex_tu">Từ ngày</label><input type="date" id="ex_tu"><label for="ex_den">Đến ngày</label><input type="date" id="ex_den">
    <label for="ex_kho">Kho</label><select id="ex_kho">${khoOptions('', { blank: 'Mọi kho' })}</select></div><p class="muted">Gồm phiếu kho (kể cả phiếu đã hủy để bên nhận cập nhật), phiếu cân, tỷ lệ tiêu hao, danh mục. Bên nhận dùng "Nhập dữ liệu trao đổi" để gộp, không ghi đè dữ liệu khác.</p>`,
    [{ label: 'Hủy' }, { label: 'Xuất file', cls: 'pri', fn: async d => {
      const tu = d.querySelector('#ex_tu').value, den = d.querySelector('#ex_den').value, k = d.querySelector('#ex_kho').value;
      const inR = x => (!tu || x >= tu) && (!den || x <= den);
      const phieu = S.phieu.filter(p => inR(p.ngay) && (!k || p.kho === k));
      const ids = new Set(phieu.map(p => p.id));
      const canXe = S.canXe.filter(t => inR(t.ngay) && (!k || t.tram === k || (t.phieuIds || []).some(i => ids.has(i))));
      const data = JSON.stringify({ app: 'kho-dam-keo-hak', type: 'trao-doi', version: 1, exportedAt: new Date().toISOString(), filter: { tu, den, kho: k }, phieu, canXe, tieuHao: S.tieuHao, danhMuc: S.danhMuc, company: S.company || null });
      const name = `Trao_doi_kho_${k || 'tat-ca'}_${tu || 'dau'}_${den || todayISO()}.json`;
      if (NATIVE) { const p = await window.native.saveFile({ defaultName: name, data, kind: 'json' }); if (p) toastAction(`Đã xuất ${phieu.length} phiếu, ${canXe.length} phiếu cân.`, 'Mở thư mục', () => window.native.reveal(p)); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); }
      log('XUAT_TRAO_DOI', null, `${phieu.length} phiếu, ${canXe.length} phiếu cân`); save();
    } }]);
}
async function importExchange(file) {
  if (!file) return;
  if (!assertWritable([], 'nhập dữ liệu trao đổi')) return;
  let j; try { j = JSON.parse(await file.text()); } catch (e) { return toast('File không phải JSON hợp lệ.'); }
  if (j.app !== 'kho-dam-keo-hak') return toast('File không phải dữ liệu của phần mềm kho dăm keo.');
  if (j.type !== 'trao-doi' && j.state) return toast('Đây là file sao lưu toàn bộ — dùng "Khôi phục từ file" thay vì nhập trao đổi.');
  const cur = new Map(S.phieu.map(p => [p.id, p]));
  const add = [], upd = [], same = [], older = [];
  (j.phieu || []).forEach(p => { const c0 = cur.get(p.id); if (!c0) add.push(p); else if ((p.version || 1) > (c0.version || 1)) upd.push(p); else if ((p.version || 1) === (c0.version || 1)) same.push(p); else older.push(p); });
  const canAdd = E.canXeChuaCo(S.canXe, j.canXe || []);
  // làm sạch dữ liệu nhập từ máy khác: bỏ khóa lạ, giới hạn độ dài chuỗi
  const sach = o => { Object.keys(o).forEach(k => { if (k.startsWith('__') || k === 'constructor' || k === 'prototype') delete o[k]; else if (typeof o[k] === 'string' && o[k].length > 2000) o[k] = o[k].slice(0, 2000); }); return o; };
  add.forEach(sach); upd.forEach(sach); canAdd.forEach(sach);
  // không ghi vào kỳ đã khóa sổ
  let boKhoa = 0; [add, upd].forEach(arr => { for (let i = arr.length - 1; i >= 0; i--) { const p = arr[i], c0 = cur.get(p.id); if (daKhoa(p.ngay) || (c0 && daKhoa(c0.ngay)) || loDong(p.dot) || (c0 && loDong(c0.dot))) { arr.splice(i, 1); boKhoa++; } } });
  // trùng nội dung với phiếu đang có nhưng khác mã (cùng dữ liệu nhập trên 2 máy) → mặc định bỏ qua
  const bk = p => [p.loai, p.ngay, p.kho, p.hinhThuc, p.dot, E.r2(+p.mt || 0), E.r2(+p.klGo || 0), E.r2(+p.bdmt || 0)].join('|');
  const curBK = new Set(S.phieu.filter(p => !p.deleted).map(bk));
  const trung = add.filter(p => !p.deleted && curBK.has(bk(p)));
  const khoAdd = ((j.danhMuc || {}).kho || []).filter(k => !trungMa(S.danhMuc.kho, k.ma, -1));
  const htAdd = ((j.danhMuc || {}).hinhThuc || []).filter(h => !trungMa(S.danhMuc.hinhThuc, h.ma, -1));
  const thAdd = (j.tieuHao || []).filter(t => !S.tieuHao.some(x => x.thang === t.thang && x.dot === t.dot));
  modal('Nhập dữ liệu trao đổi', `<p>File xuất lúc ${esc(dtVN(j.exportedAt))}${j.filter && (j.filter.tu || j.filter.den || j.filter.kho) ? ` · lọc ${esc([j.filter.kho, j.filter.tu, j.filter.den].filter(Boolean).join(' · '))}` : ''}.</p>
    <table class="g"><tbody><tr><td>Phiếu kho mới</td><td class="num"><b>${add.length}</b></td></tr><tr><td>Phiếu kho có phiên bản mới hơn (cập nhật)</td><td class="num"><b>${upd.length}</b></td></tr><tr><td>Phiếu giống hệt (bỏ qua)</td><td class="num">${same.length}</td></tr><tr><td>Phiếu cũ hơn bản đang có (bỏ qua)</td><td class="num">${older.length}</td></tr>
    ${boKhoa ? `<tr><td>Phiếu thuộc kỳ đã khóa sổ${khoaDen() ? ` (đến ${dVN(khoaDen())})` : ''} / lô đã đóng – bỏ qua</td><td class="num">${boKhoa}</td></tr>` : ''}${trung.length ? `<tr><td>Phiếu <b>trùng nội dung</b> với phiếu đang có (cùng ngày, kho, hình thức, lô, số lượng nhưng khác mã) – mặc định bỏ qua<br><label><input type="checkbox" id="ix_trung"> Vẫn nhập các phiếu này</label></td><td class="num"><b>${trung.length}</b></td></tr>` : ''}
    <tr><td>Phiếu cân mới</td><td class="num"><b>${canAdd.length}</b></td></tr><tr><td>Danh mục kho / hình thức mới</td><td class="num">${khoAdd.length} / ${htAdd.length}</td></tr><tr><td>Tỷ lệ tiêu hao mới</td><td class="num">${thAdd.length}</td></tr></tbody></table>
    <p class="muted">Dữ liệu hiện có không bị xóa; trước khi nhập app tự chốt một bản để đối chiếu hoặc quay lại.</p>`,
    [{ label: 'Hủy' }, { label: 'Nhập dữ liệu', cls: 'pri', fn: () => {
      snapshotUndo(); addSnapshot('Trước khi nhập ' + file.name, 'Tự động');
      const lay = trung.length && document.querySelector('#ix_trung') && document.querySelector('#ix_trung').checked;
      const addGhi = add.filter(p => lay || !trung.includes(p)); addGhi.forEach(p => S.phieu.push(p));
      upd.forEach(p => { const c0 = cur.get(p.id); const before = JSON.parse(JSON.stringify(c0)); Object.assign(c0, p); log('SUA', c0.id, 'Cập nhật từ dữ liệu trao đổi', { before }); });
      canAdd.forEach(t => S.canXe.push(t)); khoAdd.forEach(k => S.danhMuc.kho.push(k)); htAdd.forEach(h => S.danhMuc.hinhThuc.push(h)); thAdd.forEach(t => S.tieuHao.push(t));
      const boTrung = add.length - addGhi.length;   // số thực tế đã ghi (sau khi bỏ phiếu trùng nội dung)
      log('NHAP_TRAO_DOI', null, `${file.name}: ${addGhi.length} phiếu mới, ${upd.length} cập nhật, ${canAdd.length} phiếu cân${boTrung ? `, bỏ qua ${boTrung} phiếu trùng nội dung` : ''}${boKhoa ? `, bỏ qua ${boKhoa} phiếu kỳ khóa / lô đóng` : ''}`);
      save(); render(); toast(`Đã nhập ${addGhi.length} phiếu mới, cập nhật ${upd.length} phiếu, ${canAdd.length} phiếu cân.${boTrung ? ` Bỏ qua ${boTrung} phiếu trùng nội dung.` : ''}`);
    } }]);
}
