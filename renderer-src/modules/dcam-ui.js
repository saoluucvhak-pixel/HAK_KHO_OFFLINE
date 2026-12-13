// Mô-đun giao diện: Lập / sửa / hủy phiếu điều chỉnh âm kho (DCAM). Build ghép vào app.js tại dấu «MODULE:dcam-ui» (dùng chung phạm vi toàn cục với app.js).
/* ===== Lập phiếu điều chỉnh âm kho (DCAM): chuyển BDMT giữa hai kho, MT không đổi ===== */
// Kho đang âm / dương BDMT theo số dư hiện tại (gợi ý – BDMT âm chỉ là dấu hiệu, người lập phải có chứng từ chứng minh cùng chênh quy đổi).
function dcamGoiY() {
  const bal = E.runningBalance(RP(), S.tieuHao), am = bal.filter(s => s.bd < -0.0005).sort((a, b) => a.bd - b.bd), duong = bal.filter(s => s.bd > 0.0005).sort((a, b) => b.bd - a.bd);
  return { am, duong, bal };
}
const dcamLoMacDinh = kho => { const ps = RP().filter(p => p.kho === kho && p.dot && E.isActive(p) && !loDong(p.dot)).sort((a, b) => b.ngay.localeCompare(a.ngay)); return ps.length ? ps[0].dot : (loChoices().find(l => !loDong(l)) || ''); };
const dcamCtx = (mode, sigXem) => ({ mode, sigXem, daKhoa, loDong, loTonTai: lo => loChoices().includes(lo) });
// Ghi MỘT thay đổi gồm cả hai vế: lưu bền xong mới báo thành công; lỗi lưu thì trả lại đúng trạng thái trước, không để nửa chừng.
async function dcamCommit(mutate, action, ids, detail) {
  const before = S.phieu, nLog = S.log.length, seq = logSeq;
  snapshotUndo(); S.phieu = mutate(before); ids.forEach((id, i) => log(action, id, i === 0 ? detail : detail + ' (vế đối ứng)'));
  save(); const r = await saveNow();
  if (!r.ok) { S.phieu = before; S.log.splice(0, S.log.length - nLog); logSeq = seq; undo.pop(); save(); render(); }
  return r;
}
const dcamVeCu = ma => S.phieu.filter(p => E.dcamIsVe(p) && p.dcamId === ma);
const dcamForm = ma => { const vs = dcamVeCu(ma), n = vs.find(p => p.loai === 'TT'), g = vs.find(p => p.loai === 'XK'); if (!n || !g) return null;
  return { ma, ngay: n.ngay, khoNhan: n.kho, loNhan: n.dot, khoGiam: g.kho, loGiam: g.dot, kg: E.dcamKg(n.bdmt), lyDo: n.dcamLyDo || '', chungTu: n.dcamChungTu || '', chenhKg: n.dcamChenhKg, trangThai: n.deleted ? 'HUY' : (n.trangThai || 'THUC_TE') }; };
function lapPhieuDCAM(pre) {
  if (XEM_LT) { toast('Đang xem tệp lưu trữ – chỉ xem, không lập phiếu.'); return; }
  if (pre && pre.ma) { const dc = E.dcamDoiSoatCap(S.phieu, pre.ma); if (dc) { modal('Chứng từ cần đối soát', `<div class="msg err">${esc(dc)}</div>`); return; } }
  const gy = dcamGoiY(), kho = (S.danhMuc.kho || []).filter(k => k.active !== false).map(k => k.ma);
  const f0 = Object.assign({ ma: E.dcamMaMoi(), ngay: todayISO(), khoNhan: gy.am[0] ? gy.am[0].kho : '', khoGiam: gy.duong[0] ? gy.duong[0].kho : '', loNhan: '', loGiam: '', kg: gy.am[0] && gy.duong[0] ? E.dcamKg(Math.min(-gy.am[0].bd, gy.duong[0].bd)) : '', chenhKg: '', lyDo: '', chungTu: '' }, pre || {});
  if (!f0.loNhan) f0.loNhan = dcamLoMacDinh(f0.khoNhan); if (!f0.loGiam) f0.loGiam = dcamLoMacDinh(f0.khoGiam);
  const opt = (arr, v) => arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const sua = !!(pre && pre.ma), veCu0 = sua ? dcamVeCu(f0.ma) : [], daGhiSo = veCu0.some(p => !p.deleted && E.isActive(p));
  const d = modal(sua ? `Sửa phiếu điều chỉnh âm kho ${f0.ma}` : 'Lập phiếu điều chỉnh âm kho', `<div class="msg warn" style="margin-bottom:8px">Chuyển <b>BDMT</b> từ kho đang dương sang kho đang âm khi hai số dư cùng do chênh quy đổi (mưa làm MT tăng, độ khô giảm). <b>MT hai kho và tổng BDMT không đổi.</b> BDMT âm chỉ là gợi ý – chỉ ghi sổ phần đã có chứng từ xác nhận.</div>
  <div class="form" style="display:grid;grid-template-columns:150px 1fr 150px 1fr;gap:6px 10px;align-items:center">
    <label for="dc_ngay">Ngày ghi sổ</label><input type="date" id="dc_ngay" value="${esc(f0.ngay)}"><label for="dc_kg">Số kg khô điều chỉnh</label><input id="dc_kg" inputmode="decimal" value="${esc(typeof f0.kg === 'number' ? String(f0.kg).replace('.', ',') : f0.kg)}" placeholder="VD 5000">
    <label for="dc_kn">Kho nhận (đang âm BDMT)</label><select id="dc_kn"><option value=""></option>${opt(kho, f0.khoNhan)}</select><label for="dc_kg2">Kho giảm (đang dương BDMT)</label><select id="dc_kg2"><option value=""></option>${opt(kho, f0.khoGiam)}</select>
    <label for="dc_ln">Lô vế nhận</label><select id="dc_ln">${opt(loChoices(), f0.loNhan)}</select><label for="dc_lg">Lô vế giảm</label><select id="dc_lg">${opt(loChoices(), f0.loGiam)}</select>
    <label for="dc_cx">Chênh đã xác nhận (kg khô)</label><input id="dc_cx" inputmode="decimal" value="${esc(f0.chenhKg == null ? '' : typeof f0.chenhKg === 'number' ? String(f0.chenhKg).replace('.', ',') : f0.chenhKg)}" placeholder="để trống = tối đa theo số dư"><label for="dc_ct">Chứng từ tham chiếu</label><input id="dc_ct" value="${esc(f0.chungTu)}" placeholder="biên bản / phiếu giám định…">
    <label for="dc_ly">Lý do</label><input id="dc_ly" style="grid-column:2/5" value="${esc(f0.lyDo)}" placeholder="VD: mưa làm tăng MT, độ khô giảm"></div>
  <div id="dc_pre" style="margin-top:10px"></div><label style="display:none" id="dc_xnw"><input type="checkbox" id="dc_xn"> Đã xem bảng số dư cập nhật ở trên và xác nhận ghi sổ</label>`, []);
  d.style.width = 'min(920px,96vw)';
  let shown = null;   // chữ ký bảng đã hiển thị cho người dùng
  const get = () => ({ ma: f0.ma, ngay: $('#dc_ngay').value, khoNhan: $('#dc_kn').value, khoGiam: $('#dc_kg2').value, loNhan: $('#dc_ln').value, loGiam: $('#dc_lg').value, kg: $('#dc_kg').value.trim(), chenhKg: $('#dc_cx').value.trim(), lyDo: $('#dc_ly').value.trim(), chungTu: $('#dc_ct').value.trim() });
  const gk = n => f2(E.dcamKg(n)).replace(/\.00$/, '');
  const preview = (them) => { const f = get(), k = E.dcamKiemTra(RP(), S.tieuHao, f, dcamCtx('GHI_SO')); shown = k.sig;
    const f3 = v => E.fmt(v, 3), row = (t, x, lo) => `<tr><td><b>${t}</b> ${esc(x.kho || '—')}${lo ? ' / lô ' + esc(lo) : ''}</td><td class="num">${f3(E.dcamKg(x.truoc))}</td><td class="num ${x.dc < 0 ? 'neg' : ''}">${x.dc > 0 ? '+' : ''}${f3(E.dcamKg(x.dc))}</td><td class="num ${x.sau < -1e-9 ? 'neg' : ''}"><b>${f3(E.dcamKg(x.sau))}</b></td><td class="num">${f3(x.mtTruoc * 1000)}</td><td class="num">${f3(x.mtSau * 1000)}</td></tr>`;
    $('#dc_pre').innerHTML = `<table class="g compact"><thead><tr><th>Kho</th><th class="num">BDMT trước (kg khô)</th><th class="num">Điều chỉnh</th><th class="num">BDMT sau</th><th class="num">MT trước (kg)</th><th class="num">MT sau (kg)</th></tr></thead><tbody>${row('Nhận', k.nhanLo, f.loNhan)}${row('Giảm', k.giamLo, f.loGiam)}<tr><td colspan="6" class="muted">Tổng toàn kho (đối chiếu – số dư kiểm tra tính theo từng lô ở trên)</td></tr>${row('Tổng kho', k.nhan)}${row('Tổng kho', k.giam)}</tbody><tfoot><tr><td>Tổng BDMT hai kho</td><td class="num">${f3(E.dcamKg(k.nhan.truoc + k.giam.truoc))}</td><td class="num">${f3(E.dcamKg(k.nhan.dc + k.giam.dc))}</td><td class="num">${f3(E.dcamKg(k.nhan.sau + k.giam.sau))}</td><td colspan="2" class="muted">MT không đổi</td></tr></tfoot></table>`
      + k.errs.map(e => e.msg).concat((them || []).filter(m => !k.errs.some(e => e.msg === m))).map(m => `<div class="msg err" style="margin-top:6px">${esc(m)}</div>`).join('') + k.warns.map(w => `<div class="msg warn" style="margin-top:6px">${esc(w)}</div>`).join('') + k.review.map(w => `<div class="msg" style="margin-top:6px">Cần xem xét: ${esc(w)}</div>`).join('');
    return k; };
  const redo = () => { $('#dc_xnw').style.display = 'none'; $('#dc_xn').checked = false; preview(); };
  ['dc_ngay', 'dc_kn', 'dc_kg2', 'dc_ln', 'dc_lg', 'dc_kg', 'dc_cx', 'dc_ct', 'dc_ly'].forEach(i => $('#' + i).addEventListener(i === 'dc_kg' || i === 'dc_cx' || i === 'dc_ct' || i === 'dc_ly' ? 'input' : 'change', redo));
  $('#dc_kn').addEventListener('change', () => { $('#dc_ln').value = dcamLoMacDinh($('#dc_kn').value) || $('#dc_ln').value; redo(); });
  $('#dc_kg2').addEventListener('change', () => { $('#dc_lg').value = dcamLoMacDinh($('#dc_kg2').value) || $('#dc_lg').value; redo(); });
  preview();
  const ft = d.querySelector('footer'); let busy = false;
  const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.onclick = async () => { if (busy) return; busy = true; b.disabled = true; try { await fn(); } finally { busy = false; b.disabled = false; } }; ft.appendChild(b); return b; };
  btn('Đóng', '', async () => d.close());
  let canXacNhan = false;   // số dư đổi sau khi xem trước → bắt buộc tick xác nhận lại
  const luu = async trangThai => {
    const f = get(), ghiSo = trangThai === 'THUC_TE', ma = f0.ma, cu = dcamVeCu(ma), meta = { by: curUser(), at: nowStr() };
    // Mọi kiểm tra bắt buộc (cặp vế, khóa sổ / lô đóng của vế cũ và mới, nháp → ghi sổ, số dư) chạy trong engine, ngay trước khi ghi
    const r = E.dcamGhiAnToan(S.phieu, RP(), S.tieuHao, f, ma, trangThai, meta, dcamCtx(ghiSo ? 'GHI_SO' : 'NHAP', ghiSo ? shown : undefined));
    if (!r.ok) { const doi = r.errs.some(m => /Số dư hai kho đã thay đổi/.test(m)); preview(r.errs); if (doi) { canXacNhan = true; $('#dc_xnw').style.display = ''; $('#dc_xn').checked = false; toast('Số dư hai kho đã đổi – xem bảng cập nhật rồi tick xác nhận lại.'); } else toast('Chưa lưu: ' + r.errs[0]); return; }
    if (ghiSo) {
      const k = r.kq;
      if (canXacNhan && !$('#dc_xn').checked) { toast('Hãy tick xác nhận đã xem bảng số dư cập nhật.'); return; }
      if (k.review.length && !$('#dc_xn').checked) { $('#dc_xnw').style.display = ''; toast('Có mục cần xem xét (chênh lệch đã xử lý / chốt kho / kết quả lô) – đọc rồi tick xác nhận để ghi sổ.'); return; }
    }
    const key = v => JSON.stringify(['ngay', 'kho', 'dot', 'loai', 'bdmt', 'trangThai', 'dcamLyDo', 'dcamChungTu', 'dcamChenhKg', 'deleted'].map(x => v[x])), moi = r.list.filter(x => E.dcamIsVe(x) && x.dcamId === ma);
    if (cu.length === 2 && cu.every(c => moi.some(m => m.id === c.id && key(m) === key(c)))) { toast('Chứng từ ' + ma + ' đã có đúng nội dung này – không ghi thêm.'); d.close(); render(); return; }
    const k2 = r.kq, ct = `${ghiSo ? (cu.length ? 'Cập nhật ghi sổ' : 'Ghi sổ') : 'Lưu nháp'} ${ma}: ${f.khoGiam || '?'} → ${f.khoNhan || '?'} ${f2(E.dcamKg(E.dcamTan(f.kg)))} kg khô ngày ${dVN(f.ngay)}; kho nhận ${f4(E.dcamKg(k2.nhan.truoc))} → ${f4(E.dcamKg(k2.nhan.sau))}, kho giảm ${f4(E.dcamKg(k2.giam.truoc))} → ${f4(E.dcamKg(k2.giam.sau))} kg khô; lý do: ${f.lyDo}; chứng từ: ${f.chungTu}; người lập ${curUser()}`;
    const res = await dcamCommit(() => r.list, cu.length ? (ghiSo ? 'DCAM_SUA' : 'DCAM_NHAP') : (ghiSo ? 'DCAM_GHI' : 'DCAM_NHAP'), [E.dcamIdN(ma), E.dcamIdG(ma)], ct);
    if (!res.ok) { toastLong('Chưa lưu được phiếu điều chỉnh: ' + res.error + '. Dữ liệu giữ nguyên như trước; thử lại (cùng mã chứng từ nên không tạo bản thứ hai).', 'warn'); return; }
    toast(ghiSo ? `Đã ghi sổ ${ma} (2 vế) và lưu dữ liệu.` : `Đã lưu nháp ${ma} – nháp chưa ảnh hưởng tồn kho.`); d.close(); render();
  };
  if (!daGhiSo) btn('Lưu nháp', '', () => luu('NHAP')); // chứng từ đã ghi sổ không đưa về nháp
  btn(daGhiSo ? 'Cập nhật chứng từ' : 'Ghi sổ', 'pri', () => luu('THUC_TE'));
}
async function huyDCAM(ma) {
  const meta0 = { by: curUser(), at: nowStr() }, ctx = { daKhoa, loDong };
  const t = E.dcamHuyAnToan(S.phieu, ma, 'kiểm tra', meta0, ctx);   // kiểm cặp vế + khóa sổ / lô đóng của CẢ HAI vế trước khi hỏi lý do
  if (!t.ok && !t.errs.every(e => /lý do hủy/.test(e))) { modal('Không hủy được chứng từ ' + ma, t.errs.map(e => `<div class="msg err">${esc(e)}</div>`).join('')); return; }
  const lyDo = await confirmReason('Hủy phiếu điều chỉnh âm kho ' + ma, 'Hủy cả hai vế. Lý do hủy:'); if (!lyDo) return;
  const r = E.dcamHuyAnToan(S.phieu, ma, lyDo, { by: curUser(), at: nowStr() }, ctx);   // kiểm lại ngay trước khi ghi
  if (!r.ok) { modal('Không hủy được chứng từ ' + ma, r.errs.map(e => `<div class="msg err">${esc(e)}</div>`).join('')); return; }
  if (r.khongDoi) { toast('Chứng từ ' + ma + ' đã hủy trước đó.'); return; }
  const res = await dcamCommit(() => r.list, 'DCAM_HUY', [E.dcamIdN(ma), E.dcamIdG(ma)], `Hủy ${ma} (người hủy ${curUser()}): ${lyDo}`);
  if (!res.ok) { toastLong('Chưa hủy được: ' + res.error + '. Dữ liệu giữ nguyên.', 'warn'); return; }
  toast('Đã hủy ' + ma + ' (cả hai vế).'); render();
}
function dcamNutLap(kho) { return `<button class="btn sm" data-dcam="${esc(kho || '')}" title="Chuyển BDMT giữa hai kho khi cùng một chênh quy đổi">Lập phiếu điều chỉnh âm kho</button>`; }
function bindDcam() {
  document.querySelectorAll('[data-dcam]').forEach(b => b.onclick = e => { e.stopPropagation(); const k = b.dataset.dcam; lapPhieuDCAM(k ? { khoNhan: k, khoGiam: '', loNhan: '', loGiam: '', kg: '' } : null); });
  document.querySelectorAll('[data-dcam-sua]').forEach(b => b.onclick = () => { const f = dcamForm(b.dataset.dcamSua); if (f) lapPhieuDCAM(f); else modal('Chứng từ cần đối soát', `<div class="msg err">Chứng từ ${esc(b.dataset.dcamSua)} không còn đủ hai vế – cần đối soát, đã dừng thao tác.</div>`); });
  document.querySelectorAll('[data-dcam-huy]').forEach(b => b.onclick = () => huyDCAM(b.dataset.dcamHuy));
}
VIEWS['dcam'] = {
  html() {
    const gy = dcamGoiY(), ds = E.dcamDanhSach(S.phieu), TT = { THUC_TE: 'Đã ghi sổ', NHAP: 'Nháp' }, f3 = v => E.fmt(v, 3);
    return `<div class="panel"><header><h2>Điều chỉnh âm kho giữa hai kho</h2><span style="flex:1"></span>${dcamNutLap('')}</header>
    <div class="pad muted" style="padding:8px 16px 12px">Chuyển BDMT giữa hai kho khi cùng một chênh quy đổi · MT và tổng BDMT không đổi · luôn gồm đúng 2 vế (cùng mã chứng từ, cùng ngày, cùng độ lớn, ngược dấu).</div>
    <div class="tw"><table class="g compact"><thead><tr><th>Kho</th><th class="num">BDMT hiện tại (kg khô)</th><th class="num">MT hiện tại (kg tươi)</th><th>Gợi ý</th></tr></thead><tbody>
    ${gy.bal.map(s => `<tr><td><b>${esc(s.kho)}</b></td><td class="num ${s.bd < -0.0005 ? 'neg' : ''}">${f3(s.bd * 1000)}</td><td class="num ${s.mt < -0.0005 ? 'neg' : ''}">${f3(s.mt * 1000)}</td><td>${s.bd < -0.0005 ? 'BDMT âm – ' + dcamNutLap(s.kho) : s.mt < -0.0005 ? '<span class="muted">MT âm – điều chỉnh BDMT không sửa được</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có dữ liệu</td></tr>'}</tbody></table></div></div>
    <div class="panel"><header><h2>Chứng từ điều chỉnh (${ds.length})</h2></header><div class="tw"><table class="g"><thead><tr><th>Mã chứng từ</th><th>Ngày</th><th>Kho / lô giảm → nhận</th><th class="num">Kg khô</th><th>Chứng từ gốc · lý do</th><th>Người lập</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${ds.map(r => `<tr style="${r.huy ? 'opacity:.55;text-decoration:line-through' : ''}"><td><b>${esc(r.ma)}</b></td><td>${dVN(r.ngay)}</td><td>${esc(r.giam)}/${esc(r.loGiam)} → ${esc(r.nhan)}/${esc(r.loNhan)}</td><td class="num">${f3(r.kg)}</td><td class="wrap"><b>${esc(r.chungTu)}</b> · ${esc(r.lyDo)}</td><td>${esc(r.createdBy)}</td><td>${r.huy ? 'Đã hủy' : TT[r.trangThai] || esc(r.trangThai)}</td><td style="white-space:nowrap">${r.huy ? '' : `<button class="btn sm" data-dcam-sua="${esc(r.ma)}">Sửa</button> <button class="btn sm" data-dcam-huy="${esc(r.ma)}">Hủy</button>`}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Chưa có phiếu điều chỉnh âm kho</td></tr>'}</tbody></table></div></div>`;
  },
  bind: bindDcam,
};
