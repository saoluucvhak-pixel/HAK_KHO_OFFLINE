// Mô-đun giao diện: phieu-can-nhap. Build ghép vào app.js tại dấu «MODULE:phieu-can-nhap» (cùng phạm vi toàn cục, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Phiếu cân ----------
const CF = { q: '', tram: '', nhom: '', lan: '', from: '', to: '', only: '', sel: new Set() };
// Thời điểm nhập file ("14:05:33 16/11/2026" – giờ phút giây ngày/tháng/năm theo vi-VN) → mili giây, để xếp lần nhập mới nhất lên đầu; không đọc được thì 0
const tsNhap = str => { const x = String(str || ''), m = /(\d{1,2}):(\d{2}):(\d{2})\D+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(x), n = m ? null : /(\d{1,2})\/(\d{1,2})\/(\d{4})\D+(\d{1,2}):(\d{2}):(\d{2})/.exec(x); // giờ trước ngày (vi-VN) hoặc ngày trước giờ
  return m ? Date.UTC(+m[6], +m[5] - 1, +m[4], +m[1], +m[2], +m[3]) : n ? Date.UTC(+n[3], +n[2] - 1, +n[1], +n[4], +n[5], +n[6]) : 0; };
const lanNhapKey = t => t.importId || t.importedAt || '(không rõ)'; // importId duy nhất mỗi lần nhập: hai lần nhập trong cùng một giây vẫn tách riêng
// Các lần nhập (mỗi lần bấm "Nhập phiếu cân" = một nhóm importedAt): mới nhất trước
function lanNhapDs() {
  const g = new Map(); S.canXe.forEach(t => { const k = lanNhapKey(t), r = g.get(k) || { k, at: t.importedAt || '(không rõ)', trams: new Set(), n: 0, kg: 0, ts: tsNhap(t.importedAt) }; r.trams.add(t.tram); r.n++; r.kg += t.kl || 0; g.set(k, r); });
  return [...g.values()].sort((a, b) => b.ts - a.ts || String(b.k).localeCompare(String(a.k)));
}
function phieuKhoCuaPhieuCan(ts) {
  const pids = new Set(ts.flatMap(t => t.phieuIds || []));
  return S.phieu.filter(p => pids.has(p.id) && !p.deleted);
}
const khoaPhieuKhoTuCan = p => loDong(p.dot) || daKhoa(p.ngay);
function phieuCanBiKhoa(t, phieuKhoTheoId) {
  return daKhoa(t.ngay) || (t.phieuIds || []).some(id => {
    const p = phieuKhoTheoId.get(id);
    return p && khoaPhieuKhoTuCan(p);
  });
}
function xoaPhieuCan(ids, nhan) {
  const set = new Set(ids), ts = S.canXe.filter(t => set.has(t.id)); if (!ts.length) return toast('Chưa chọn phiếu cân nào.');
  const ps = phieuKhoCuaPhieuCan(ts);
  const khoa = ps.filter(khoaPhieuKhoTuCan);
  if (khoa.length) return modal('Không xóa được', `<div class="msg err">${khoa.length} phiếu kho tạo từ các phiếu cân này thuộc lô đã đóng hoặc kỳ đã khóa sổ (${esc([...new Set(khoa.map(p => p.dot + ' ' + dVN(p.ngay)))].slice(0, 5).join(', '))}). Phiếu cân của kỳ / lô đã khóa không xóa được.</div>`);
  { const tk = ts.filter(t => daKhoa(t.ngay)); if (tk.length) return modal('Không xóa được', `<div class="msg err">${tk.length} phiếu cân có ngày thuộc kỳ đã khóa sổ (đến ${dVN(khoaDen())}): ${esc([...new Set(tk.map(t => t.tram + '/' + t.soPhieu + ' ' + dVN(t.ngay)))].slice(0, 5).join(', '))}. Phiếu cân của kỳ đã khóa (kể cả phiếu chưa ghi sang kho hoặc bị bỏ qua) không xóa được – mở khóa sổ nếu cần sửa.</div>`); }
  const remain = new Map(S.canXe.filter(t => !set.has(t.id)).map(t => [t.id, t]));
  const plan = ps.map(p => { const left = (p.canIds || []).filter(id => !set.has(id)); const kg = left.reduce((a, id) => a + ((remain.get(id) || {}).kl || 0), 0); return { p, left, sau: kg / 1000, truoc: p.loai === 'SX' ? p.klGo : p.mt }; });
  const kg = ts.reduce((a, t) => a + (t.kl || 0), 0), cd = ps.filter(p => p.canDoiId || p.canDoiTcId);
  modal('Xóa phiếu cân', `<p>Xóa <b>${ts.length} phiếu cân</b> (${E.fmt(kg / 1000, 2)} tấn)${nhan ? ' – ' + esc(nhan) : ''}. Các phiếu kho tạo từ những phiếu cân này được tính lại; phiếu kho không còn xe nào thì bị hủy.</p>
    ${plan.length ? `<table class="g compact"><thead><tr><th>Phiếu kho</th><th class="num">Trước</th><th class="num">Sau</th><th>Kết quả</th></tr></thead><tbody>${plan.map(x => `<tr><td>${x.p.loai === 'XK' ? 'Xuất' : x.p.loai === 'SX' ? 'Nhập SX' : 'Nhập'} ${esc(x.p.kho)} · ${dVN(x.p.ngay)} · ${esc(x.p.hinhThuc)} · lô ${esc(x.p.dot)}</td><td class="num">${f2(x.truoc)}</td><td class="num">${x.left.length ? f2(x.sau) : '—'}</td><td>${x.left.length ? 'Tính lại' : '<span class="neg">Hủy phiếu</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Các phiếu cân này chưa ghi vào phiếu kho nào.</p>'}
    ${cd.length ? `<div class="msg warn">${cd.length} phiếu kho đã nằm trong phiếu cân đối – sau khi xóa nên vào Cân đối kho và trung chuyển để sửa hoặc xóa cân đối đó.</div>` : ''}
    <p class="muted">Có thể hoàn tác bằng Ctrl+Z ngay sau khi xóa.</p>`,
    [{ label: 'Hủy' }, { label: `Xóa ${ts.length} phiếu cân`, cls: 'danger', fn: () => {
      snapshotUndo();
      boPhieuCan(set, plan, remain);
      CF.sel.clear();
      log('XOA_PHIEU_CAN', null, `${ts.length} phiếu cân, ${E.fmt(kg / 1000, 2)} tấn${nhan ? ' – ' + nhan : ''}: ${ts.slice(0, 20).map(t => t.tram + '/' + t.soPhieu).join(', ')}${ts.length > 20 ? '…' : ''}`, { before: { canXe: ts } });
      save(); render(); toast(`Đã xóa ${ts.length} phiếu cân.`);
    } }]);
}
function canPlan(set) {
  const ts = S.canXe.filter(t => set.has(t.id));
  const remain = new Map(S.canXe.filter(t => !set.has(t.id)).map(t => [t.id, t]));
  const plan = phieuKhoCuaPhieuCan(ts).map(p => { const left = (p.canIds || []).filter(id => !set.has(id)); return { p, left }; });
  return { ts, plan, remain };
}
function boPhieuCan(set, plan, remain) {
      for (const x of plan) {
        const before = JSON.parse(JSON.stringify(x.p));
        x.p.canIds = x.left;
        if (!x.left.length) { x.p.deleted = true; x.p.deletedReason = 'Xóa phiếu cân đã nhập sai'; }
        else E.recalcFromCan(x.p, remain);
        bump(x.p); log(x.left.length ? 'SUA' : 'HUY', x.p.id, x.left.length ? 'Tính lại sau khi xóa phiếu cân' : 'Hủy do xóa hết phiếu cân', { before });
      }
      S.canXe = S.canXe.filter(t => !set.has(t.id));
}
function xoaTheoLanNhap() {
  const g = new Map(); S.canXe.forEach(t => { const k = lanNhapKey(t) + '|' + t.tram; const r = g.get(k) || { k, at: t.importedAt || '(không rõ)', tram: t.tram, ids: [], kg: 0, d1: t.ngay, d2: t.ngay, file: t.file || '' }; r.ids.push(t.id); r.kg += t.kl || 0; if (t.ngay < r.d1) r.d1 = t.ngay; if (t.ngay > r.d2) r.d2 = t.ngay; g.set(k, r); });
  const rs = [...g.values()].sort((a, b) => tsNhap(b.at) - tsNhap(a.at) || String(b.at).localeCompare(String(a.at)));
  const d = modal('Xóa phiếu cân theo lần nhập', `<p>Mỗi dòng là một lần bấm "Nhập phiếu cân". Chọn lần nhập sai để xóa toàn bộ phiếu cân của lần đó.</p>
    <table class="g compact"><thead><tr><th>Thời điểm nhập</th><th>Trạm</th><th>Ngày cân</th><th class="num">Số phiếu</th><th class="num">Tấn</th><th></th></tr></thead><tbody>
    ${rs.map((r, i) => `<tr><td>${esc(r.at)}</td><td>${esc(r.tram)}</td><td>${dVN(r.d1)}${r.d2 !== r.d1 ? ' – ' + dVN(r.d2) : ''}</td><td class="num">${r.ids.length}</td><td class="num">${E.fmt(r.kg / 1000, 2)}</td><td><button class="btn sm danger" data-lan="${i}">Xóa lần nhập này</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Chưa có phiếu cân.</td></tr>'}</tbody></table>`, [{ label: 'Đóng' }]);
  d.style.width = 'min(820px,96vw)';
  d.querySelectorAll('[data-lan]').forEach(b => b.onclick = () => { const r = rs[+b.dataset.lan]; d.close(); xoaPhieuCan(r.ids, `lần nhập ${r.at} trạm ${r.tram}`); });
}
let _pmKey = null, _pm = null;
function phieuMap() { if (_pmKey !== S.phieu || _pm._v !== dataVer) { _pm = new Map(S.phieu.map(p => [p.id, p])); _pm._v = dataVer; _pmKey = S.phieu; } return _pm; }
function canDest(t) {
  const m = phieuMap();
  return (t.phieuIds || []).map(id => m.get(id)).filter(Boolean).map(p => `${LOAI[p.loai]} ${p.kho} ${p.hinhThuc}`).join(' + ');
}
// Đổi số phiếu của một phiếu cân đã nhập (VD thêm hậu tố khi trùng số). Kỳ khóa sổ / lô đã đóng: phải ghi lý do. Không đổi MT / BDMT.
async function doiSoPhieuCanUI(id) {
  const t = S.canXe.find(x => x.id === id); if (!t) return;
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – không sửa được.');
  const khoa = daKhoa(t.ngay) || (t.phieuIds || []).some(pid => { const p = S.phieu.find(q => q.id === pid); return p && !p.deleted && loDong(p.dot); });
  let lyDo = '';
  if (khoa) { lyDo = await confirmReason('Đổi số phiếu cân trong kỳ đã khóa', `Phiếu cân ${esc(t.tram)} / ${esc(t.soPhieu)} thuộc kỳ đã khóa sổ hoặc lô đã đóng. Đổi số phiếu chỉ đổi mã tra cứu, không đổi MT / BDMT. Lý do:`); if (!lyDo) return; }
  modal('Đổi số phiếu cân', `<div class="kv"><span>Trạm cân</span><b>${esc(t.tram)}</b><span>Số phiếu hiện tại</span><b>${esc(t.soPhieu)}</b><span>Ngày · biển số · KL</span><b>${dVN(t.ngay)} · ${esc(t.bienSo || '—')} · ${E.fmt(t.kl, 0)} kg</b></div>
    <div class="form"><label for="dsp_moi">Số phiếu mới</label><input id="dsp_moi" value="${esc(E.goiYSoPhieuCan(S.canXe, id, '-B'))}" maxlength="40"></div><div id="dsp_err"></div>
    <p class="muted">Gợi ý đã thêm hậu tố <b>-B</b>; sửa tùy ý. Số phiếu mới không được trùng phiếu khác của cùng trạm. Số gốc được giữ lại và ghi trong Nhật ký.</p>`,
    [{ label: 'Hủy' }, { label: 'Đổi số phiếu', cls: 'pri', fn: d => {
      const moi = d.querySelector('#dsp_moi').value, kq = E.doiSoPhieuCan(S.canXe.map(x => (x.id === id ? Object.assign({}, x) : x)), id, moi);
      if (!kq.ok) { d.querySelector('#dsp_err').innerHTML = `<div class="msg err">${esc(kq.loi)}</div>`; return false; }
      snapshotUndo(); E.doiSoPhieuCan(S.canXe, id, moi);
      log('DOI_SO_PHIEU_CAN', id, `Phiếu cân ${t.tram}: số ${kq.cu} → ${kq.moi}${lyDo ? ' – ' + lyDo : ''}`); save(); render(); toast(`Đã đổi số phiếu ${kq.cu} → ${kq.moi}.`); } }]);
}
const capNhatNutChon = () => { const b = $('#cSuf'); if (b) { b.disabled = !CF.sel.size; b.textContent = `Thêm hậu tố cho ${CF.sel.size || ''} phiếu đã chọn`; } };
// Thêm hậu tố cho nhiều phiếu cân đã chọn trong danh sách. Kỳ khóa sổ / lô đã đóng: phải ghi lý do. Không đổi MT / BDMT.
async function doiSoHangLoatUI(ids) {
  if (XEM_LT) return toast('Đang xem tệp lưu trữ – không sửa được.');
  const ds = S.canXe.filter(t => ids.includes(t.id)); if (!ds.length) return toast('Chưa chọn phiếu cân nào.');
  const khoa = ds.filter(t => daKhoa(t.ngay) || (t.phieuIds || []).some(pid => { const p = S.phieu.find(q => q.id === pid); return p && !p.deleted && loDong(p.dot); }));
  let lyDo = '';
  if (khoa.length) { lyDo = await confirmReason('Đổi số phiếu cân trong kỳ đã khóa', `${khoa.length} / ${ds.length} phiếu cân đã chọn thuộc kỳ đã khóa sổ hoặc lô đã đóng. Đổi số phiếu chỉ đổi mã tra cứu, không đổi MT / BDMT. Lý do:`); if (!lyDo) return; }
  const xem = ht => { const kh = E.keHoachDoiSoHauTo(S.canXe, ids, ht); return kh.loi ? `<div class="msg err">${esc(kh.loi)}</div>` : `<table class="g compact nostick"><thead><tr><th>Trạm</th><th>Số phiếu cũ</th><th>Số phiếu mới</th></tr></thead><tbody>${kh.plan.slice(0, 8).map(x => `<tr><td>${esc(x.tram)}</td><td>${esc(x.cu)}</td><td><b>${esc(x.moi)}</b></td></tr>`).join('')}${kh.plan.length > 8 ? `<tr><td colspan="3" class="muted">… và ${kh.plan.length - 8} phiếu nữa</td></tr>` : ''}</tbody></table>`; };
  const d = modal('Thêm hậu tố cho ' + ds.length + ' phiếu cân', `<div class="form"><label for="hl_ht">Hậu tố</label><input id="hl_ht" value="-B" maxlength="12" style="width:120px"></div>
    <div id="hl_xem" style="margin:8px 0">${xem('-B')}</div><div id="hl_err"></div>
    <p class="muted">Số mới = số hiện tại + hậu tố (VD 12345 → 12345-B). Nếu trùng phiếu khác của cùng trạm thì thêm 2, 3… (12345-B2). Số gốc được giữ lại và ghi trong Nhật ký; MT / BDMT không đổi.</p>`,
    [{ label: 'Hủy' }, { label: 'Đổi số', cls: 'pri', fn: dd => {
      const ht = dd.querySelector('#hl_ht').value, kh = E.keHoachDoiSoHauTo(S.canXe, ids, ht);
      if (kh.loi) { dd.querySelector('#hl_err').innerHTML = `<div class="msg err">${esc(kh.loi)}</div>`; return false; }
      snapshotUndo(); let loi = 0; kh.plan.forEach(x => { const r = E.doiSoPhieuCan(S.canXe, x.id, x.moi); if (!r.ok) loi++; });
      log('DOI_SO_PHIEU_CAN', null, `Thêm hậu tố "${ht.trim()}" cho ${kh.plan.length - loi} phiếu cân: ${kh.plan.slice(0, 20).map(x => x.tram + '/' + x.cu + ' → ' + x.moi).join(', ')}${kh.plan.length > 20 ? ', …' : ''}${lyDo ? ' – ' + lyDo : ''}`);
      CF.sel.clear(); save(); render(); toast(`Đã đổi số ${kh.plan.length - loi} phiếu cân${loi ? `, ${loi} phiếu không đổi được` : ''}.`); } }]);
  const inp = d.querySelector('#hl_ht'); inp.oninput = () => { d.querySelector('#hl_xem').innerHTML = xem(inp.value); }; inp.focus(); inp.select();
}

// Chức năng tải file Excel mẫu nhập liệu chuẩn (v3.2.2 & v3.2.4 tự động thích ứng theo mẫu cấu hình mặc định)
async function downloadPhieuCanTemplate(targetTplId) {
  if (typeof ExcelJS === 'undefined') return toast('Thiếu thư viện ExcelJS xuất định dạng.');

  let tpl = null;
  const defId = targetTplId || (S.canDefaultTemplate || 'auto');
  if (defId && defId !== 'auto') {
    const list = Array.isArray(S.canTemplates) ? S.canTemplates : [];
    tpl = list.find(t => t.id === defId);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kho dăm keo HAK';
  wb.created = new Date();

  const thinBorder = {
    top: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    left: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    bottom: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    right: { style: 'thin', color:{ argb: 'FFD0D7DE' } }
  };

  let name = `Mau_Nhap_Phieu_Can_HAK_${todayISO()}.xlsx`;

  if (tpl && tpl.mapping && Object.keys(tpl.mapping).length) {
    // Xuất file mẫu tự động thích ứng theo cấu hình mẫu tùy chỉnh đã đặt mặc định
    const sName = (tpl.sheetName || 'Mau_Phieu_Can').replace(/[\\/?*\[\]:]/g, '_').slice(0, 31) || 'Mau_Phieu_Can';
    const hRowIdx = Math.max(1, parseInt(tpl.headerRow, 10) || 1);

    const ws1 = wb.addWorksheet(sName, {
      views: [{ state: 'frozen', ySplit: hRowIdx, showGridLines: true }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 }
    });

    if (hRowIdx > 1) {
      const topRow = ws1.getRow(1);
      topRow.getCell(1).value = `PHIẾU CÂN - ${tpl.name.toUpperCase()}`;
      topRow.getCell(1).font = { name: 'Arial', size: 14, bold: true, color:{ argb: 'FF1B365D' } };
      topRow.height = 30;
    }

    // Nhiều trường có thể cùng trỏ một tiêu đề (vd ngay = ngay1, kho = khoHang): chỉ ghi MỘT cột cho mỗi tiêu đề,
    // nếu ghi trùng thì khi nhập lại mẫu sẽ báo "Trùng tiêu đề cột".
    const seenHeaders = new Set();
    const cols = [];
    Object.entries(tpl.mapping).forEach(([fKey, hName]) => {
      const h = String(hName || '').trim();
      if (!h) return;
      const nk = h.toLowerCase();
      if (seenHeaders.has(nk)) return;
      seenHeaders.add(nk);
      cols.push({ key: fKey, header: h, width: Math.max(14, Math.min(36, h.length * 1.5 + 4)) });
    });

    const hr = ws1.getRow(hRowIdx);
    hr.height = 28;
    cols.forEach((c, idx) => {
      const cell = hr.getCell(idx + 1);
      cell.value = c.header;
      cell.font = { name: 'Arial', size: 10, bold: true, color:{ argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
      ws1.getColumn(idx + 1).width = c.width;
    });

    const isTan = /tấn|tan|\bt\b/i.test(tpl.fallbackUnit || '');
    const sampleRows = [
      { tram: 'Trạm Cân 1', soPhieu: '00101', ngayGhiSo: todayISO(), ngay1: todayISO(), ngay2: todayISO(), ngay: todayISO(), gio: '07:45', gio1: '07:45', gio2: '08:15', ngayGio: `${todayISO()} 07:45`, bienSo: '43C-123.45', can1: isTan ? 35.0 : 35000, can2: isTan ? 12.0 : 12000, kl: isTan ? 23.0 : 23000, kieuCan: 'Cân nhập', loaiHang: 'Dăm keo', khoHang: 'Kho HAK', kho: 'Kho HAK', khachHang: 'Công ty Đại Lộc', ghiChu: 'Dăm keo ẩm chuẩn', donVi: tpl.fallbackUnit || 'kg' },
      { tram: 'Trạm Cân 1', soPhieu: '00102', ngayGhiSo: todayISO(), ngay1: todayISO(), ngay2: todayISO(), ngay: todayISO(), gio: '08:30', gio1: '08:30', gio2: '09:00', ngayGio: `${todayISO()} 08:30`, bienSo: '92C-678.90', can1: isTan ? 42.0 : 42000, can2: isTan ? 15.5 : 15500, kl: isTan ? 26.5 : 26500, kieuCan: 'Cân nhập', loaiHang: 'Keo cành tròn', khoHang: 'Kho HAK', kho: 'Kho HAK', khachHang: 'Doanh nghiệp Quảng Nam', ghiChu: 'Keo cành tròn', donVi: tpl.fallbackUnit || 'kg' },
      { tram: 'Trạm Cân 1', soPhieu: '00103', ngayGhiSo: todayISO(), ngay1: todayISO(), ngay2: todayISO(), ngay: todayISO(), gio: '09:15', gio1: '09:15', gio2: '09:45', ngayGio: `${todayISO()} 09:15`, bienSo: '76C-088.12', can1: isTan ? 38.5 : 38500, can2: isTan ? 13.0 : 13000, kl: isTan ? 25.5 : 25500, kieuCan: 'Cân xuất', loaiHang: 'Dăm keo', khoHang: 'Kho HAK', kho: 'Kho HAK', khachHang: 'Công ty Hào Hưng', ghiChu: 'Gỗ keo nguyên liệu', donVi: tpl.fallbackUnit || 'kg' }
    ];

    sampleRows.forEach((sr, rIdx) => {
      const row = ws1.getRow(hRowIdx + 1 + rIdx);
      row.height = 20;
      cols.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        const val = sr[col.key] != null ? sr[col.key] : '';
        cell.value = val;
        cell.font = { name: 'Arial', size: 10 };
        cell.border = thinBorder;
        if (typeof val === 'number') {
          cell.numFmt = isTan ? '#,##0.00' : '#,##0';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (col.key === 'soPhieu' || col.key === 'bienSo' || col.key === 'ngay' || col.key === 'gio' || col.key === 'donVi') {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      });
    });

    // Sheet 2: Huong_Dan
    const ws2 = wb.addWorksheet('Huong_Dan', { views: [{ showGridLines: true }] });
    ws2.columns = [{ width: 28 }, { width: 55 }];
    const tRow = ws2.addRow(['CẤU HÌNH MẪU ĐƯỢC ÁP DỤNG', tpl.name]);
    tRow.font = { bold: true };
    ws2.addRow(['Tên mẫu cấu hình', tpl.name]);
    ws2.addRow(['Dòng tiêu đề (Header row)', `Dòng ${hRowIdx}`]);
    ws2.addRow(['Đơn vị dự phòng', tpl.fallbackUnit || 'kg']);
    ws2.addRow(['Số cột ghép dữ liệu', `${cols.length} cột`]);
    ws2.addRow([]);
    ws2.addRow(['HƯỚNG DẪN NHẬP DỮ LIỆU', '']);
    ws2.addRow(['1. Biển số xe (*)', 'Bắt buộc phải có (ví dụ 43C-123.45)']);
    ws2.addRow(['2. Ngày cân (*)', 'Bắt buộc, định dạng YYYY-MM-DD hoặc DD/MM/YYYY']);
    ws2.addRow(['3. Khối lượng hàng (*)', 'Nhập cột KL hàng hoặc cả 2 cột Cân 1 và Cân 2']);
    ws2.addRow(['4. Số phiếu', 'Bảo toàn số 0 đầu mã phiếu (ví dụ: 00101)']);
    ws2.addRow(['5. Up file vào ứng dụng', 'Điền dữ liệu xong, vào màn hình "Phiếu cân" bấm "Nhập phiếu cân" và chọn file này để ứng dụng tự động nhận diện và nhập kho.']);

    const noAccent = (tpl.name || 'Mau_Can').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
    const safeName = noAccent.replace(/[^\w\d\-_]+/g, '_').replace(/^_+|_+$/g, '');
    name = `Mau_Phieu_Can_${safeName}_${todayISO()}.xlsx`;
  } else {
  // Sheet 1: Mau_Nhap_Phieu_Can
  const ws1 = wb.addWorksheet('Mau_Nhap_Phieu_Can', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 }
  });

  const cols = [
    { key: 'soPhieu', header: 'Số phiếu', width: 16 },
    { key: 'ngay1', header: 'Ngày cân 1', width: 14 },
    { key: 'gio1', header: 'Giờ cân 1', width: 12 },
    { key: 'ngay2', header: 'Ngày cân 2', width: 14 },
    { key: 'gio2', header: 'Giờ cân 2', width: 12 },
    { key: 'bienSo', header: 'Biển số xe', width: 16 },
    { key: 'can1', header: 'Cân lần 1', width: 15 },
    { key: 'can2', header: 'Cân lần 2', width: 15 },
    { key: 'kl', header: 'KL hàng (kg)', width: 16 },
    { key: 'kieuCan', header: 'Kiểu cân', width: 16 },
    { key: 'loaiHang', header: 'Loại hàng', width: 22 },
    { key: 'khachHang', header: 'Khách hàng', width: 28 },
    { key: 'nguonGoc', header: 'Nguồn gốc', width: 20 },
    { key: 'khoHang', header: 'Kho hàng', width: 14 },
    { key: 'ghiChu', header: 'Ghi chú', width: 25 },
  ];

  ws1.columns = cols.map(c => ({ header: c.header, key: c.key, width: c.width }));

  const hr = ws1.getRow(1);
  hr.height = 28;
  const thinBorder = {
    top: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    left: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    bottom: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    right: { style: 'thin', color:{ argb: 'FFD0D7DE' } }
  };

  hr.eachCell(cell => {
    cell.font = { name: 'Arial', size: 10, bold: true, color:{ argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } }; // Xanh Navy HAK
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  });

  const sampleRows = [
    { soPhieu: 'PC-2611-001', ngay1: '2026-11-24', gio1: '07:45', ngay2: '2026-11-24', gio2: '08:15', bienSo: '43C-123.45', can1: 34500, can2: 12500, rowNum: 2, kieuCan: 'Cân nhập', loaiHang: 'Dăm keo', khachHang: 'DNTN Lâm Sản Hoàng Mai', nguonGoc: 'Quế Sơn', khoHang: 'HAKDN', ghiChu: 'Xe dăm keo ẩm chuẩn' },
    { soPhieu: 'PC-2611-002', ngay1: '2026-11-24', gio1: '08:30', ngay2: '2026-11-24', gio2: '09:05', bienSo: '92H-067.89', can1: 41200, can2: 14800, rowNum: 3, kieuCan: 'Cân nhập', loaiHang: 'Gỗ keo nguyên liệu', khachHang: 'HTX Phú Ninh', nguonGoc: 'Phú Ninh', khoHang: 'HAKDN', ghiChu: 'Keo cành tròn' },
    { soPhieu: 'PC-2611-003', ngay1: '2026-11-24', gio1: '09:20', ngay2: '2026-11-24', gio2: '09:55', bienSo: '76C-088.12', can1: 13200, can2: 38700, rowNum: 4, kieuCan: 'Cân xuất', loaiHang: 'Dăm keo', khachHang: 'Cảng Tiên Sa - Tàu Pacific', nguonGoc: 'Kho HAK', khoHang: 'TS', ghiChu: 'Xuất chuyển cảng' }
  ];

  sampleRows.forEach(sr => {
    const r = ws1.addRow({
      soPhieu: sr.soPhieu,
      ngay1: sr.ngay1,
      gio1: sr.gio1,
      ngay2: sr.ngay2,
      gio2: sr.gio2,
      bienSo: sr.bienSo,
      can1: sr.can1,
      can2: sr.can2,
      kl: { formula: `ABS(H${sr.rowNum}-G${sr.rowNum})`, result: Math.abs(sr.can2 - sr.can1) },
      kieuCan: sr.kieuCan,
      loaiHang: sr.loaiHang,
      khachHang: sr.khachHang,
      nguonGoc: sr.nguonGoc,
      khoHang: sr.khoHang,
      ghiChu: sr.ghiChu
    });
    r.height = 20;
    r.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10 };
      cell.border = thinBorder;
      if (colNumber === 7 || colNumber === 8 || colNumber === 9) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (colNumber === 2 || colNumber === 4) {
        cell.numFmt = 'YYYY-MM-DD';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colNumber === 3 || colNumber === 5 || colNumber === 1 || colNumber === 6 || colNumber === 10 || colNumber === 14) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  });

  // Data Validation cho Kiểu cân (J) và Loại hàng (K)
  for (let r = 2; r <= 100; r++) {
    ws1.getCell(`J${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Cân nhập,Cân xuất,Cân dịch vụ,Cân nội bộ"']
    };
    ws1.getCell(`K${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Dăm keo,Gỗ keo nguyên liệu,Vỏ keo,Củi keo"']
    };
  }

  // Sheet 2: Huong_Dan
  const ws2 = wb.addWorksheet('Huong_Dan', { views: [{ showGridLines: true }] });
  ws2.columns = [{ width: 6 }, { width: 32 }, { width: 55 }, { width: 25 }];

  const gLine = (txt, opt = {}) => {
    const row = ws2.addRow(['', txt]);
    ws2.mergeCells(row.number, 2, row.number, 4);
    const c = row.getCell(2);
    c.font = Object.assign({ name: 'Arial', size: 10 }, opt.font || {});
    c.alignment = Object.assign({ vertical: 'middle', wrapText: true }, opt.align || {});
    if (opt.fill) c.fill = opt.fill;
    if (opt.height) row.height = opt.height;
    return row;
  };

  ws2.addRow([]);
  gLine('QUY CHUẨN VÀ HƯỚNG DẪN NHẬP DỮ LIỆU PHIẾU CÂN XE (HAK KHO OFFLINE v3.2.2)', {
    font: { size: 13, bold: true, color:{ argb: 'FF1B365D' } },
    align: { horizontal: 'left' },
    height: 24
  });
  gLine('Hệ thống quản lý kho dăm keo Hoàng Anh Khôi - Hướng dẫn nhập phiếu cân & chuẩn hóa dữ liệu trạm cân', {
    font: { size: 10, italic: true, color:{ argb: 'FF555555' } },
    height: 18
  });
  ws2.addRow([]);

  const secTitle = title => gLine(title, {
    font: { size: 11, bold: true, color:{ argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } },
    height: 22
  });

  const itemLine = (code, desc) => {
    const row = ws2.addRow(['', code, desc]);
    row.getCell(2).font = { name: 'Arial', size: 10, bold: true };
    row.getCell(3).font = { name: 'Arial', size: 10 };
    row.getCell(2).alignment = { vertical: 'middle' };
    row.getCell(3).alignment = { vertical: 'middle', wrapText: true };
    row.getCell(2).border = thinBorder;
    row.getCell(3).border = thinBorder;
    return row;
  };

  secTitle('1. QUY CHUẨN MÃ TRẠM CÂN HAK');
  itemLine('HAKDN', 'Tổng kho Đà Nẵng (Công ty TNHH Hoàng Anh Khôi - Đà Nẵng)');
  itemLine('QS', 'Trạm cân Chi nhánh Quế Sơn (Quảng Nam)');
  itemLine('QC', 'Trạm cân Quế Cường');
  itemLine('DH', 'Trạm cân Đại Hiệp');
  itemLine('TS', 'Trạm cân Cảng Tiên Sa (Xuất tàu & chuyển cảng)');
  ws2.addRow([]);

  secTitle('2. ĐỊNH DẠNG BIỂN SỐ XE');
  itemLine('Định dạng chuẩn', 'Ví dụ: 43C-123.45, 92C-678.90, 76H-1234');
  itemLine('Quy tắc nhận diện', 'Nhập đúng biển số xe tải chở hàng. Hệ thống tự động làm sạch ký tự phân cách khi đối soát.');
  ws2.addRow([]);

  secTitle('3. ĐỊNH DẠNG NGÀY & GIỜ');
  itemLine('Ngày cân 1 & Ngày cân 2', 'Định dạng chuẩn YYYY-MM-DD (VD: 2026-11-24) hoặc ngày DD/MM/YYYY của Excel.');
  itemLine('Giờ cân 1 & Giờ cân 2', 'Định dạng HH:mm (VD: 07:45, 14:30). Dùng để phát hiện cân lặp và ghép thứ tự cân.');
  ws2.addRow([]);

  secTitle('4. TRỌNG LƯỢNG VÀ CÔNG THỨC KHỐI LƯỢNG HÀNG');
  itemLine('Cân lần 1 & Cân lần 2', 'Trọng lượng lần 1 và lần 2 tính bằng Kilogram (kg), không chứa chữ cái.');
  itemLine('Cột KL hàng (kg)', 'Công thức chuẩn: =ABS(H{dòng}-G{dòng}). Tự động tính trị tuyệt đối hiệu giữa 2 lần cân.');
  ws2.addRow([]);

  secTitle('5. CẢNH BÁO TRÙNG LẶP & TÍNH NĂNG MỚI v3.2.2');
  itemLine('Kiểm tra trùng nâng cao', 'Cảnh báo khi 2 phiếu cân trùng: Biển số xe + Trọng lượng lệch ±20kg + Thời gian cách nhau ≤ 30 phút.');
  itemLine('Khóa gửi đúp (Anti-double click)', 'Tự động khóa nút thao tác (Disable button + Hiệu ứng Loading) khi bấm Lưu/Nhập, chống nhân đôi.');
  itemLine('Phím tắt Ctrl+Shift+T', 'Bấm tổ hợp Ctrl+Shift+T ở bất kỳ màn hình nào để tải nhanh file mẫu Excel chuẩn này.');
  } // đóng nhánh else (mẫu mặc định 15 cột)

  const buf = await wb.xlsx.writeBuffer();
  if (NATIVE) {
    const p = await window.native.saveFile({ defaultName: name, data: new Uint8Array(buf), kind: 'xlsx' });
    if (p) toastAction('Đã lưu ' + p.split(/[\\/]/).pop(), 'Mở thư mục', () => window.native.reveal(p));
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf]));
    a.download = name;
    a.click();
    toast('Đã tải file Excel mẫu nhập phiếu cân.');
  }
}
window.downloadPhieuCanTemplate = downloadPhieuCanTemplate;

VIEWS['phieu-can'] = {
  html() {
    const pm = new Map(S.phieu.map(p => [p.id, p]));
    if (!window._ciCache || window._ciCache.k !== S.canXe || window._ciCache.v !== dataVer || window._ciCache.n !== S.canXe.length) window._ciCache = { k: S.canXe, v: dataVer, n: S.canXe.length, ci: E.canIssues(S.canXe) };
    const ci = window._ciCache.ci, cim = new Map(); ci.forEach(i => { if (!cim.has(i.id)) cim.set(i.id, []); cim.get(i.id).push(i); });
    const trams = [...new Set(S.canXe.map(t => t.tram))].sort(), nhoms = [...new Set(S.canXe.map(t => t.nhom))].sort();
    const lanDs = lanNhapDs(); if (CF.lan && !lanDs.some(r => r.k === CF.lan)) CF.lan = ''; // lần nhập đã xóa hết phiếu thì bỏ lọc
    let rows = S.canXe.slice();
    if (CF.tram) rows = rows.filter(t => t.tram === CF.tram);
    if (CF.nhom) rows = rows.filter(t => t.nhom === CF.nhom);
    if (CF.lan) rows = rows.filter(t => lanNhapKey(t) === CF.lan);
    if (CF.from) rows = rows.filter(t => t.ngay >= CF.from);
    if (CF.to) rows = rows.filter(t => t.ngay <= CF.to);
    if (CF.only === 'loi') rows = rows.filter(t => cim.has(t.id));
    if (CF.only === 'boqua') rows = rows.filter(t => t.boQua);
    if (CF.q) { const q = SF.fold(CF.q); rows = rows.filter(t => SF.hay([t.soPhieu, t.soPhieuGoc, t.bienSo, t.khachHang, t.loaiHang, t.kl]).includes(q)); }
    rows.sort((a, b) => (b.ngay + (b.gio1 || '')).localeCompare(a.ngay + (a.gio1 || '')));
    const tong = rows.reduce((s, t) => s + (t.kl || 0), 0);
    CF.lim = CF.lim || 500; const shown = rows.slice(0, CF.lim);
    // chỉ giữ trong phần chọn những phiếu đang nằm trong bộ lọc hiện tại: đổi bộ lọc không để lại phiếu đã chọn mà không nhìn thấy (xóa / đổi số nhầm)
    CF.ids = rows.map(t => t.id); { const ok = new Set(CF.ids); CF.sel = new Set([...CF.sel].filter(id => ok.has(id))); }
    const curBatch = CF.lan && S.canImportBatches ? S.canImportBatches[CF.lan] : null;
    const batchBar = curBatch ? `
      <div style="margin:8px 14px;padding:8px 12px;background:var(--bg-subtle,#f1f5f9);border-radius:6px;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <span>Đợt nhập <b>${esc(curBatch.importId || CF.lan)}</b> (${esc(curBatch.importedAt || '')}) · Cấu hình đã dùng: <b>${esc(curBatch.template ? curBatch.template.name : 'Tự nhận diện')}</b> ${curBatch.template && curBatch.template.headerRow ? `(Dòng ${curBatch.template.headerRow}, ${curBatch.template.fallbackUnit || 'kg'})` : ''}</span>
        <button class="btn sm" id="cBatchDetails">Xem cấu hình mẫu của đợt này</button>
      </div>` : '';
    return `${sfTopBar('phieu-can')}<div class="panel" id="can_drop_zone"><header><h2>Phiếu cân đã nhập</h2><span class="hint">Mỗi phiếu cân chỉ nhập một lần (theo trạm cân + số phiếu). Phiếu kho được gom theo ngày.</span><a href="#bc-can-hang" class="btn" title="Mở bảng tổng hợp cân hàng chi tiết và bộ lọc thông minh">📊 Báo cáo tổng hợp cân</a><button class="btn" id="cTpl" title="Tải file Excel mẫu nhập liệu chuẩn (Ctrl+Shift+T)">📥 Tải file Excel mẫu</button><div style="display:inline-flex;align-items:center;gap:6px"><select id="cImp_quick_tram" style="padding:6px 9px;border-radius:6px;font-size:12.5px;font-weight:700;max-width:180px;border:1.5px solid var(--pri);background:var(--pri-bg);color:var(--pri-ink)" title="Chọn sẵn trạm cân để tải phiếu">${tramOptions(CF.tramNhap || '', { blank: '— Tự nhận diện trạm —' })}</select><button class="btn pri" id="cImp" title="Tải file Excel phiếu cân lên ứng dụng">⬆️ Nhập phiếu cân</button></div></header>
    <div class="bar-f"><input type="search" id="cq" placeholder="Số phiếu, biển số, khách hàng…" value="${esc(CF.q)}">
      ${sel('ctram', trams, CF.tram, 'Mọi trạm cân')}${sel('cnhom', nhoms, CF.nhom, 'Mọi kiểu cân')}
      <select id="cqdate" title="Chọn nhanh khoảng ngày" style="max-width:130px"><option value="">Khoảng ngày…</option><option value="today">Hôm nay</option><option value="yesterday">Hôm qua</option><option value="7days">7 ngày qua</option><option value="this_month">Tháng này</option><option value="last_month">Tháng trước</option></select>
      <select id="clan" title="Lọc theo thời điểm nhập file" style="max-width:290px"><option value="">Mọi lần nhập</option>${lanDs.slice(0, 300).map(r => `<option value="${esc(r.k)}" ${r.k === CF.lan ? 'selected' : ''}>${esc(r.at)} · ${esc([...r.trams].join(', '))}${S.canImportBatches && S.canImportBatches[r.k] && S.canImportBatches[r.k].template ? ' · [' + esc(S.canImportBatches[r.k].template.name) + ']' : ''} · ${r.n} phiếu · ${E.fmt(r.kg / 1000, 1)} tấn</option>`).join('')}</select>
      <label>Từ <input type="date" id="cfrom" value="${CF.from}"></label><label>đến <input type="date" id="cto" value="${CF.to}"></label>
      <select id="conly"><option value="">Tất cả</option><option value="loi" ${CF.only === 'loi' ? 'selected' : ''}>Có cảnh báo (${ci.length})</option><option value="boqua" ${CF.only === 'boqua' ? 'selected' : ''}>Không ghi vào kho</option></select>
      <span style="flex:1"></span><span class="muted">${rows.length} phiếu · ${E.fmt(tong / 1000, 2)} tấn</span>
      <button class="btn sm" id="cSuf" ${CF.sel.size ? '' : 'disabled'} title="Thêm hậu tố phía sau số phiếu của các phiếu cân đã tích chọn">Thêm hậu tố cho ${CF.sel.size || ''} phiếu đã chọn</button><button class="btn sm danger" id="cDel" ${CF.sel.size ? '' : 'disabled'}>Xóa ${CF.sel.size || ''} phiếu cân đã chọn</button><button class="btn sm" id="cDelLan">Xóa theo lần nhập…</button></div>
    ${batchBar}
    <div class="tw"><table class="g"><thead><tr><th><input type="checkbox" id="cAll" title="Chọn tất cả ${E.fmt(rows.length, 0)} phiếu đang lọc (kể cả phiếu chưa hiện)" ${rows.length && CF.sel.size === rows.length ? 'checked' : ''}></th><th></th><th>Trạm</th><th>Số phiếu</th><th>Ngày ghi sổ</th><th>Ngày cân 1</th><th>Ngày cân 2</th><th>Giờ cân</th><th>Biển số</th><th class="num">Cân lần 1</th><th class="num">Cân lần 2</th><th class="num">KL hàng (kg)</th><th>Kiểu cân</th><th>Loại hàng</th><th>Ghi vào kho</th></tr></thead><tbody>
    ${shown.map(t => { const is = cim.get(t.id); const ps = (t.phieuIds || []).map(id => pm.get(id)).filter(Boolean);
      return `<tr class="${CF.sel.has(t.id) ? 'sel' : ''}"><td><input type="checkbox" class="cchk" data-cid="${t.id}" ${CF.sel.has(t.id) ? 'checked' : ''}></td><td>${is ? `<span class="dot ${is[0].level}" title="${esc(is.map(i => i.msg).join('\n'))}"></span>` : ''}</td><td>${esc(t.tram)}</td><td>${esc(t.soPhieu)}${t.soPhieuGoc ? ` <span class="muted" title="Số phiếu gốc">(gốc ${esc(t.soPhieuGoc)})</span>` : ''} <a href="#" class="muted" data-dsp="${t.id}" title="Đổi số phiếu cân (VD thêm hậu tố khi trùng số)">Đổi số</a></td><td>${dVN(t.ngay)}</td><td>${dVN(t.ngay1 || '')}</td><td>${t.ngay2 || ''}</td><td>${esc(t.gio1)}${t.gio2 ? '–' + esc(t.gio2) : ''}</td><td title="${esc(t.khachHang)}">${esc(t.bienSo)}</td>
      <td class="num">${E.fmt(t.can1, 0)}</td><td class="num">${E.fmt(t.can2, 0)}</td><td class="num">${E.fmt(t.kl, 0)}</td><td>${esc(t.kieuCan)}</td><td>${esc(t.loaiHang)}</td>
      <td>${t.boQua ? '<span class="muted">Không ghi</span>' : ps.map(p => `<a href="#phieu" data-open="${p.id}" class="${p.deleted ? 'muted' : ''}">${p.loai === 'XK' ? 'Xuất' : 'Nhập'} ${esc(p.kho)}${p.deleted ? ' (đã hủy)' : ''}</a>`).join(' → ')}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">Chưa có phiếu cân nào. Bấm "Nhập phiếu cân" và chọn file báo cáo xe đã cân.</td></tr>'}
    </tbody></table>${rows.length > shown.length ? `<div class="pad muted">Đang hiện ${E.fmt(shown.length, 0)} / ${E.fmt(rows.length, 0)} phiếu mới nhất. <button class="btn sm" id="cmore">Hiện thêm 500</button> hoặc dùng bộ lọc để thu hẹp.</div>` : ''}</div></div>`;
  },
  bind() {
    sfBind('phieu-can');
    $('#cTpl').onclick = () => downloadPhieuCanTemplate();
    const selQ = $('#cImp_quick_tram');
    if (selQ) {
      selQ.onchange = e => {
        CF.tramNhap = e.target.value;
      };
    }
    $('#cImp').onclick = () => {
      const qVal = $('#cImp_quick_tram') ? $('#cImp_quick_tram').value : '';
      openCanImportDialog(qVal);
    };
    const re = () => render();
    $('#cq').oninput = e => { CF.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => { re(); const i = $('#cq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    $('#ctram').onchange = e => { CF.tram = e.target.value; re(); };
    $('#cnhom').onchange = e => { CF.nhom = e.target.value; re(); };
    const cqd = $('#cqdate');
    if (cqd) cqd.onchange = e => { const rng = getQuickDateRange(e.target.value); CF.from = rng.from; CF.to = rng.to; re(); };
    $('#clan').onchange = e => { CF.lan = e.target.value; re(); };
    $('#cfrom').onchange = e => { CF.from = e.target.value; re(); };
    $('#cto').onchange = e => { CF.to = e.target.value; re(); };
    $('#conly').onchange = e => { CF.only = e.target.value; re(); };
    document.querySelectorAll('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); editPhieu(a.dataset.open); });
    document.querySelectorAll('[data-dsp]').forEach(a => a.onclick = e => { e.preventDefault(); doiSoPhieuCanUI(a.dataset.dsp); });
    document.querySelectorAll('.cchk').forEach(cb => cb.onchange = () => { cb.checked ? CF.sel.add(cb.dataset.cid) : CF.sel.delete(cb.dataset.cid); const b = $('#cDel'); b.disabled = !CF.sel.size; b.textContent = `Xóa ${CF.sel.size || ''} phiếu cân đã chọn`; capNhatNutChon(); });
    $('#cAll').onchange = e => { // chọn / bỏ chọn TẤT CẢ phiếu đang lọc, không chỉ phần đang hiện (tối đa 500 dòng)
      (CF.ids || []).forEach(id => (e.target.checked ? CF.sel.add(id) : CF.sel.delete(id))); document.querySelectorAll('.cchk').forEach(cb => (cb.checked = e.target.checked));
      const b = $('#cDel'); b.disabled = !CF.sel.size; b.textContent = `Xóa ${CF.sel.size || ''} phiếu cân đã chọn`; capNhatNutChon(); };
    $('#cDel').onclick = () => xoaPhieuCan([...CF.sel]);
    $('#cSuf').onclick = () => doiSoHangLoatUI([...CF.sel]);
    $('#cDelLan').onclick = xoaTheoLanNhap;
    const bBtn = $('#cBatchDetails');
    if (bBtn && curBatch) {
      bBtn.onclick = () => {
        const tpl = curBatch.template || { name: 'Tự nhận diện' };
        const mapHtml = tpl.mapping ? Object.entries(tpl.mapping).filter(([_, h]) => h).map(([f, h]) => `<li><b>${esc(f)}</b> → ${esc(h)}</li>`).join('') : '<li>Tự nhận diện theo từ khóa hệ thống</li>';
        modal(`Cấu hình mẫu đợt nhập ${esc(curBatch.importId || '')}`, `
          <div class="kv">
            <span>Thời điểm nhập</span><b>${esc(curBatch.importedAt || '—')}</b>
            <span>Tên mẫu áp dụng</span><b>${esc(tpl.name || 'Tự nhận diện')}</b>
            <span>Dòng tiêu đề</span><b>Dòng ${tpl.headerRow || 1}${tpl.isTwoRowHeader ? ' (2 dòng)' : ''}</b>
            <span>Đơn vị dự phòng</span><b>${esc(tpl.fallbackUnit || 'kg')}</b>
            <span>File nguồn</span><b>${esc((curBatch.files || []).join(', ') || '—')}</b>
          </div>
          <h4 style="margin:10px 0 4px">Cách ghép cột đã lưu cùng đợt:</h4>
          <ul>${mapHtml}</ul>
          <p class="muted" style="font-size:12px">Cấu hình này được lưu cố định cùng đợt nhập, không thay đổi ngay cả khi mẫu mặc định hệ thống thay đổi sau này.</p>
        `, [{ label: 'Đóng' }]);
      };
    }
    const cm = $('#cmore'); if (cm) cm.onclick = () => { CF.lim += 500; render(); };

    // Kéo - thả file hàng loạt trực tiếp vào màn hình Phiếu cân
    const pcPanel = $('#can_drop_zone') || document.querySelector('.panel');
    if (pcPanel) {
      pcPanel.ondragover = e => { e.preventDefault(); pcPanel.style.outline = '2px dashed var(--pri)'; };
      pcPanel.ondragleave = () => { pcPanel.style.outline = ''; };
      pcPanel.ondrop = e => {
        e.preventDefault();
        pcPanel.style.outline = '';
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          const files = [...e.dataTransfer.files].filter(f => /\.(xlsx|xlsm|xls)$/i.test(f.name));
          if (!files.length) return toast('Vui lòng kéo thả các tệp Excel (.xlsx, .xls).');
          handleCanImport(files, { templateId: S.canDefaultTemplate || 'auto' });
        }
      };
    }
  },
};

// ================= HỘP THOẠI CHỌN TRẠM CÂN & TẢI PHIẾU LÊN APP =================
function openCanImportDialog(preselectedTram = '') {
  const defTplId = S.canDefaultTemplate || 'auto';
  const tpls = (S.canTemplates || []).map(t => `<option value="${esc(t.id)}" ${t.id === defTplId ? 'selected' : ''}>${esc(t.name)} (Dòng ${t.headerRow || 1}, ${t.fallbackUnit || 'kg'})</option>`).join('');

  const body = `
  <div style="max-width:540px;margin:0 auto">
    <p class="muted" style="font-size:13px;margin-top:0">
      Chọn trạm cân để các phiếu cân tải lên được gắn đúng trạm ngay từ đầu (giúp chống trùng và gán đúng kho nhận).
    </p>

    <div class="form" style="margin-bottom:14px">
      <label for="dlg_imp_tram" style="font-weight:700;font-size:13.5px">1. Chọn Trạm cân tiếp nhận</label>
      <select id="dlg_imp_tram" style="font-size:14px;font-weight:700;padding:8px 10px;width:100%;border-radius:6px;border:1.5px solid var(--pri);background:var(--pri-bg);color:var(--pri-ink)">
        ${tramOptions(preselectedTram, { blank: '— Tự nhận diện theo file / trạm —' })}
      </select>

      <label for="dlg_imp_tpl" style="font-weight:700;font-size:13.5px;margin-top:10px">2. Mẫu cấu hình Excel áp dụng</label>
      <select id="dlg_imp_tpl" style="padding:7px 10px;width:100%;border-radius:6px">
        <option value="auto" ${defTplId === 'auto' ? 'selected' : ''}>Tự nhận diện (Mặc định hệ thống)</option>
        ${tpls}
      </select>
    </div>

    <div>
      <label style="font-weight:700;font-size:13.5px;display:block;margin-bottom:6px">3. Tải file phiếu cân lên ứng dụng</label>
      <div id="dlg_imp_dropzone" style="border:2px dashed var(--pri);border-radius:8px;padding:24px 16px;text-align:center;background:var(--head);cursor:pointer;transition:all 0.2s">
        <div style="font-size:32px;margin-bottom:6px">📥</div>
        <div style="font-size:15px;font-weight:700;color:var(--info)">Bấm vào đây để chọn file Excel phiếu cân</div>
        <div class="muted" style="font-size:12px;margin-top:4px">Hỗ trợ các file .xlsx, .xls, .xlsm. Hoặc kéo thả file trực tiếp vào khung này.</div>
      </div>
      <input type="file" id="dlg_imp_file" accept=".xlsx,.xlsm,.xls" multiple style="display:none">
    </div>
  </div>`;

  const d = modal('Tải phiếu cân lên app', body, [
    { label: 'Đóng' },
    { label: '📂 Chọn file từ máy…', cls: 'pri', fn: dd => {
      const fInp = dd.querySelector('#dlg_imp_file');
      if (fInp) fInp.click();
      return false;
    }}
  ]);

  const dropzone = d.querySelector('#dlg_imp_dropzone');
  const fileInput = d.querySelector('#dlg_imp_file');

  const doProceedWithFiles = files => {
    if (!files || !files.length) return;
    const tram = (d.querySelector('#dlg_imp_tram').value || '').trim();
    const tpl = (d.querySelector('#dlg_imp_tpl').value || '').trim();
    if (tram) S.lastImportTram = tram;
    d.close();
    handleCanImport([...files], { tram, templateId: tpl });
  };

  if (dropzone && fileInput) {
    dropzone.onclick = () => fileInput.click();
    fileInput.onchange = e => {
      doProceedWithFiles(e.target.files);
      e.target.value = '';
    };

    dropzone.ondragover = e => { e.preventDefault(); dropzone.style.background = 'var(--pri-bg)'; dropzone.style.borderColor = 'var(--pri-h)'; };
    dropzone.ondragleave = () => { dropzone.style.background = 'var(--head)'; dropzone.style.borderColor = 'var(--pri)'; };
    dropzone.ondrop = e => {
      e.preventDefault();
      dropzone.style.background = 'var(--head)';
      dropzone.style.borderColor = 'var(--pri)';
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        doProceedWithFiles(e.dataTransfer.files);
      }
    };
  }
}
if (typeof window !== 'undefined') window.openCanImportDialog = openCanImportDialog;

// ================= NHẬP PHIẾU CÂN =================
let dangGhiPhieuCan = false;
async function handleCanImport(files, opts = {}) {
  // Chặn nhập đúp: một lượt đọc / xem trước phiếu cân tại một thời điểm (thả file hai lần, bấm chọn file lúc đang đọc…). Cờ gắn trên hàm.
  if (handleCanImport.dangDoc) { toast('Đang đọc file phiếu cân, vui lòng đợi xong rồi chọn tiếp.'); return; }
  handleCanImport.dangDoc = true;
  try {
  if (!files || !files.length) return;
  const all = [], skipped = [], info = [];
  const explicitTram = (opts && opts.tram) ? String(opts.tram).trim().toUpperCase() : '';
  const defId = opts.templateId || S.canDefaultTemplate || 'auto';
  let curTpl = (defId !== 'auto' && S.canTemplates) ? S.canTemplates.find(t => t.id === defId) : null;
  let appliedTemplate = curTpl ? {
    id: curTpl.id,
    name: curTpl.name,
    headerRow: curTpl.headerRow,
    isTwoRowHeader: curTpl.isTwoRowHeader,
    fallbackUnit: curTpl.fallbackUnit,
    mapping: Object.assign({}, curTpl.mapping)
  } : { id: 'auto', name: 'Tự nhận diện' };

  const parsedFiles = [];
  for (const f of files) {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      let r = curTpl ? E.parseCanWithTemplate(wb, XLSX, curTpl, f.name) : E.parseCanWorkbook(wb, XLSX, f.name);

      if (!r.ok) {
        // Hỏi người dùng xử lý khi không đọc được:
        const tpls = (S.canTemplates || []).map(t => `<option value="${esc(t.id)}" ${curTpl && curTpl.id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
        const userChoice = await new Promise(resolve => {
          const d = modal(`Không đọc được file: ${esc(f.name)}`, `
            <div class="msg err"><b>Vấn đề phát hiện:</b> ${esc(r.error || r.message || 'Không nhận diện được định dạng file.')}</div>
            <p>Mẫu đang áp dụng: <b>${esc(curTpl ? curTpl.name : 'Tự nhận diện')}</b></p>
            <div class="form">
              <label for="w_sw_tpl">Chọn mẫu khác để thử lại:</label>
              <select id="w_sw_tpl">
                <option value="auto" ${!curTpl ? 'selected' : ''}>Tự nhận diện (Mặc định hệ thống)</option>
                ${tpls}
              </select>
            </div>
            <p class="muted" style="font-size:12.5px">Bạn có thể chọn mẫu khác, chuyển sang "Tự nhận diện", hoặc sang mục "Cài đặt → Mẫu nhập Excel" để sửa cách ghép cột.</p>
          `, [
            { label: 'Hủy nhập file này', fn: () => resolve({ act: 'skip' }) },
            { label: 'Sửa cách ghép (Mở Cài đặt)', fn: () => { moCaiDat('mauexcel'); resolve({ act: 'cancel' }); } },
            { label: 'Chuyển sang Tự nhận diện', fn: () => resolve({ act: 'auto' }) },
            { label: 'Đọc lại với mẫu đã chọn', cls: 'pri', fn: dd => {
              const sel = dd.querySelector('#w_sw_tpl').value;
              resolve({ act: 'retry', sel });
            }}
          ]);
          d.style.width = 'min(580px,96vw)';
        });

        if (userChoice.act === 'cancel') {
          return; // Hủy toàn bộ đợt nhập, giữ nguyên dữ liệu đang có
        } else if (userChoice.act === 'auto') {
          curTpl = null;
          appliedTemplate = { id: 'auto', name: 'Tự nhận diện' };
          r = E.parseCanWorkbook(wb, XLSX, f.name);
        } else if (userChoice.act === 'retry') {
          if (userChoice.sel === 'auto') {
            curTpl = null;
            appliedTemplate = { id: 'auto', name: 'Tự nhận diện' };
            r = E.parseCanWorkbook(wb, XLSX, f.name);
          } else {
            curTpl = (S.canTemplates || []).find(t => t.id === userChoice.sel);
            if (curTpl) {
              appliedTemplate = {
                id: curTpl.id,
                name: curTpl.name,
                headerRow: curTpl.headerRow,
                isTwoRowHeader: curTpl.isTwoRowHeader,
                fallbackUnit: curTpl.fallbackUnit,
                mapping: Object.assign({}, curTpl.mapping)
              };
              r = E.parseCanWithTemplate(wb, XLSX, curTpl, f.name);
            } else {
              r = E.parseCanWorkbook(wb, XLSX, f.name);
            }
          }
        }
      }

      if (!r.ok) {
        info.push(`<div class="msg err">${esc(f.name)}: ${esc(r.error || r.message || 'không nhận ra bảng phiếu cân')}</div>`);
        continue;
      }

      const detectedTram = r.tramGuess || E.guessTram(f.name);
      let fTram = explicitTram || detectedTram;
      if (!fTram) {
        // Tự nhận diện không ra trạm: yêu cầu người dùng xác nhận trạm cân cho file này
        fTram = await new Promise(resolve => {
          const d = modal(`Xác nhận trạm cân cho file: ${esc(f.name)}`, `
            <p>File <b>${esc(f.name)}</b> chưa tự nhận diện được trạm cân. Vui lòng chọn trạm cân cho tệp này:</p>
            <div class="form">
              <label for="w_f_tram">Trạm cân</label>
              <select id="w_f_tram">${tramOptions('', { blank: '— Chọn trạm cân —' })}</select>
            </div>
          `, [
            { label: 'Bỏ qua file này', fn: () => resolve('') },
            { label: 'Xác nhận trạm', cls: 'pri', fn: dd => {
              const t = dd.querySelector('#w_f_tram').value.trim().toUpperCase();
              if (!t) { toast('Vui lòng chọn trạm cân.'); return false; }
              resolve(t);
            }}
          ]);
          d.style.width = 'min(480px,96vw)';
        });
      }
      if (!fTram) {
        info.push(`<div class="msg warn">${esc(f.name)}: Bỏ qua do chưa xác nhận trạm cân.</div>`);
        continue;
      }

      (r.rows || []).forEach(row => { row.tram = fTram; });
      parsedFiles.push({ file: f.name, tram: fTram, detectedTram, rows: r.rows, skipped: r.skipped, tplName: appliedTemplate.name });
    } catch (e) { info.push(`<div class="msg err">${esc(f.name)}: ${esc(e.message)}</div>`); }
  }

  // Nếu có nhiều file thuộc nhiều trạm khác nhau: chặn xác nhận và yêu cầu tách lượt nhập
  const distinctTrams = [...new Set(parsedFiles.map(pf => pf.tram))];
  const distinctDetected = new Set(parsedFiles.map(pf => pf.detectedTram).filter(Boolean));
  if (distinctTrams.length > 1 || distinctDetected.size > 1) {
    const listHtml = parsedFiles.map(pf => `<li><b>${esc(pf.file)}</b>: Trạm <b>${esc(pf.detectedTram || pf.tram)}</b> (${pf.rows.length} phiếu)</li>`).join('');
    modal('Phát hiện nhiều trạm cân trong một lượt nhập', `
      <div class="msg err">Một lượt nhập chỉ hỗ trợ một trạm cân. Các tệp đã chọn thuộc các trạm cân khác nhau:</div>
      <ul style="margin:10px 0 14px 20px">${listHtml}</ul>
      <p>Vui lòng tách riêng và nhập từng file (hoặc nhóm file cùng trạm cân) để đảm bảo dữ liệu kho và đối soát chính xác.</p>
    `, [{ label: 'Đóng' }]);
    return false;
  }

  const mismatch = explicitTram && parsedFiles.find(f => f.detectedTram && f.detectedTram !== explicitTram);
  if (mismatch) {
    modal('Trạm cân của tệp khác trạm đã chọn',
      '<p>' + esc(mismatch.file) + ' nhận diện trạm <b>' + esc(mismatch.detectedTram) + '</b>. Trạm đã chọn là <b>' +
      esc(explicitTram) + '</b>. Kiểm tra tệp rồi chọn đúng trạm hoặc dùng Tự nhận diện.</p>');
    return false;
  }

  const tramGuess = distinctTrams[0] || '';
  for (const pf of parsedFiles) {
    all.push(...pf.rows);
    skipped.push(...pf.skipped);
    info.push(`<div class="kv"><span>${esc(pf.file)}</span><b>${pf.rows.length} phiếu hợp lệ (Trạm ${esc(pf.tram)})${pf.skipped.length ? `, bỏ ${pf.skipped.length}` : ''} <span class="muted" style="font-weight:normal">(${esc(pf.tplName)})</span></b></div>`);
  }
  if (!all.length) return modal('Không có phiếu cân để nhập', info.join('') + (skipped.length ? `<p>${skipped.length} dòng bị bỏ (bỏ cân, KL = 0…).</p>` : ''));
  // Cảnh báo lượt cân gần trùng (cùng biển số, lệch ≤ 20 kg, cách nhau ≤ 30 phút) trước khi xem trước; không tự xóa lượt nào.
  const nghiTrung = E.canNearDuplicates(all, S.canXe);
  if (nghiTrung.length) {
    const chiTiet = nghiTrung.slice(0, 10).map(x => `<li>${esc(x.now.bienSo)}: ${esc(x.old.soPhieu)} ↔ ${esc(x.now.soPhieu)} · ${E.fmt(x.old.kl, 0)} / ${E.fmt(x.now.kl, 0)} kg · ${E.fmt(x.minutes, 1)} phút</li>`).join('');
    if (!(await xacNhan('Lượt cân nghi trùng', `<p><b>${nghiTrung.length}</b> lượt cân nghi trùng: cùng biển số, lệch không quá 20 kg và cách nhau không quá 30 phút.</p><ul>${chiTiet}</ul>${nghiTrung.length > 10 ? `<p class="muted">… và ${nghiTrung.length - 10} lượt khác.</p>` : ''}<p>Tiếp tục xem trước để kiểm tra? Chưa có phiếu nào được ghi.</p>`, 'Xem trước'))) return;
  }
  const L = lists(), khos = [...new Set([...L.kho, 'HAKDN', 'TS'])];
  const groups = new Map();
  all.forEach(t => { const g = groups.get(t.nhom) || { n: 0, kg: 0, loai: new Set() }; g.n++; g.kg += t.kl; if (t.loaiHang) g.loai.add(t.loaiHang); groups.set(t.nhom, g); });
  const dates = all.map(t => t.ngay1 || t.ngay2).filter(Boolean).sort();
  const lastDot = L.dot.slice().sort().pop() || '';
  const guess = (nhom, tram) => {
    const kPair = tram ? (tram + '|' + nhom) : '';
    if (kPair && S.canMap && S.canMap[kPair]) return Object.assign({}, S.canMap[kPair]);
    if (S.canMap && S.canMap[nhom]) return { ...S.canMap[nhom], kho: tramKho(tram) || S.canMap[nhom].kho };
    const n = nhom.toLowerCase();
    const k0 = tramKho(tram) || (S.danhMuc.kho.some(k => k.ma === tram) ? tram : '');
    if (n.includes('xuất bán') || n.includes('ttxb')) return { loai: 'CHUYEN', hinhThuc: 'TTXB', kho: k0 || cfg().khoNhaMay, khoDen: cfg().khoTrungChuyen, dot: lastDot };
    if (n.includes('trung')) return { loai: 'CHUYEN', hinhThuc: 'TT', kho: k0 || cfg().khoNhaMay, khoDen: cfg().khoTrungChuyen, dot: lastDot };
    return { loai: '', hinhThuc: '', kho: k0, khoDen: '', dot: lastDot };
  };
  const dl = (id, arr) => `<datalist id="${id}">${arr.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const opt = (v, cur, t) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
  const rowsHtml = tram => [...groups.entries()].map(([nhom, g], i) => { const m = guess(nhom, tram); return `<tr data-nhom="${esc(nhom)}">
    <td><b>${esc(nhom)}</b><br><span class="muted">${g.n} xe · ${E.fmt(g.kg / 1000, 2)} tấn${g.loai.size ? ' · ' + esc([...g.loai].slice(0, 3).join(', ')) : ''}</span></td>
    <td><select class="m_loai">${opt('', m.loai, 'Không ghi vào kho')}${opt('TT', m.loai, 'Nhập kho')}${opt('SX', m.loai, 'Nhập sản xuất (gỗ keo)')}${opt('XK', m.loai, 'Xuất kho')}${opt('CHUYEN', m.loai, 'Trung chuyển: xuất → nhập')}</select></td>
    <td><select class="m_ht" style="max-width:230px">${htOptions(m.hinhThuc, m.loai === 'SX' ? 'SX' : m.loai === 'XK' ? 'XK' : m.loai === 'CHUYEN' ? 'CHUYEN' : m.loai === 'TT' ? 'TT' : '', { blank: '— Chọn —' })}</select></td>
    <td style="white-space:nowrap"><select class="m_kho" style="max-width:190px">${khoOptions(m.kho, { blank: '— Kho —' })}</select><span class="m_den" ${m.loai === 'CHUYEN' ? '' : 'hidden'}> → <select class="m_khoDen" style="max-width:190px">${khoOptions(m.khoDen, { blank: '— Kho đến —' })}</select></span></td>
    <td><input class="m_dot" list="w_dot" size="7" value="${esc(m.dot)}"></td>
    <td><input class="m_dk" type="text" inputmode="decimal" autocomplete="off" step="0.0001" style="width:90px" value="${m.doKho ?? ''}" placeholder="tự tính"></td></tr>`; }).join('');
  // Tự động kiểm tra độ lệch bì (Tara Check) và xe dở dang cho các dòng nạp
  const lechBiList = [];
  all.forEach(row => {
    const lb = E.kiemTraLechBi ? E.kiemTraLechBi(row.bienSo, row.can1, row.can2, S.canXe) : null;
    if (lb) {
      row.canhBaoBi = lb;
      lechBiList.push({ soPhieu: row.soPhieu, bienSo: row.bienSo, msg: lb.msg });
    }
  });

  const xeChoCan2 = skipped.filter(s => s.why && s.why.includes('chờ cân lần 2'));
  const preCheckHtml = `
    ${xeChoCan2.length ? `<div class="msg warn"><b>Phát hiện ${xeChoCan2.length} xe dở dang đang trong bãi (chưa cân lần 2):</b> ${xeChoCan2.slice(0, 5).map(x => `Xe <b>${esc(x.bienSo)}</b> (Phiếu ${esc(x.soPhieu || '—')}, Cân 1: ${E.fmt(x.can1, 0)} kg)`).join(' · ')}${xeChoCan2.length > 5 ? '…' : ''} → Các xe này được tự động giữ lại danh sách chờ, không ghi vào sổ kho cho đến khi cân lần 2 hoàn tất.</div>` : ''}
    ${lechBiList.length ? `<div class="msg warn"><b>⚠️ Cảnh báo tự trọng bì xe bất thường (${lechBiList.length} xe):</b><ul style="margin:4px 0 0 16px">${lechBiList.slice(0, 5).map(x => `<li>Phiếu <b>${esc(x.soPhieu)}</b> (Xe <b>${esc(x.bienSo)}</b>): ${esc(x.msg)}</li>`).join('')}${lechBiList.length > 5 ? `<li>…và ${lechBiList.length - 5} xe khác</li>` : ''}</ul></div>` : ''}
  `;

  const body = `${info.join('')}${preCheckHtml}
  <p class="muted">Ngày cân từ ${dates[0] || '—'} đến ${dates[dates.length - 1] || '—'}. ${skipped.length ? `Đã bỏ ${skipped.length} dòng: ${[...new Set(skipped.map(s => s.why))].join(', ')}.` : ''}</p>
  <div class="form"><label for="w_tram">Trạm cân</label><div><select id="w_tram">${tramOptions(tramGuess, { blank: '— Chọn trạm cân —' })}</select> <button class="btn sm" type="button" id="w_tadd">+ Trạm mới</button> <span class="muted">dùng để nhận ra phiếu đã nhập (trạm + số phiếu)</span>
      <div id="w_tnew" hidden style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="w_tma" placeholder="Mã trạm (VD QS)" style="width:130px"><input id="w_tten" placeholder="Tên trạm" style="width:200px"><select id="w_tkho">${khoOptions('', { blank: '— Kho gắn với trạm —' })}</select><button class="btn sm pri" type="button" id="w_tok">Thêm trạm</button></div></div>
  <label>Ngày ghi sổ theo</label><div><label><input type="radio" name="w_basis" value="1" checked> Ngày cân lần 1</label> &nbsp; <label><input type="radio" name="w_basis" value="2"> Ngày cân lần 2</label> &nbsp; <label><input type="radio" name="w_basis" value="fx"> Ngày tự chọn: <input type="date" id="w_ngayBasis" value="${todayISO()}"></label></div>
  <label for="w_fast">Nhập 1 chạm (Fast-Track)</label><div><label><input type="checkbox" id="w_fast" ${S.cfg && S.cfg.fastTrackImport ? 'checked' : ''}> Ghi nhớ quy tắc trạm + kiểu cân, tự động ghi sổ nhanh khi không có trùng lặp</label></div></div>
  <h3 style="font:600 14.5px var(--f-num);margin:14px 0 6px">Ghi từng kiểu cân vào kho như thế nào</h3>
  <div style="overflow:auto"><table class="g compact" id="w_map"><thead><tr><th>Kiểu cân</th><th>Ghi vào</th><th>Hình thức</th><th>Kho</th><th>Đợt</th><th>Độ khô</th></tr></thead><tbody>${rowsHtml(tramGuess)}</tbody></table></div>
  <p class="muted" style="font-size:12.5px">Phiếu cân cùng ngày, cùng kiểu cân được gom thành một phiếu kho (MT = tổng KL / 1000). Độ khô theo cách tính của từng kho trong danh mục: kho <b>bình quân thời điểm</b> tự tính phiếu xuất, phiếu nhập trung chuyển lấy theo phiếu xuất; kho <b>thực tế</b> để trống rồi ghi độ khô đo tại kho. Phiếu nhập khác để trống thì nhập sau bằng "Gán độ khô". Lựa chọn được nhớ cho lần nhập sau.</p>
  <div id="w_dup"></div><div id="w_err"></div>${dl('w_ht', L.hinhThuc)}${dl('w_kho', khos)}${dl('w_dot', L.dot)}`;
  const d = modal(`Nhập ${all.length} phiếu cân`, body, [{ label: 'Hủy' }, { label: 'Nhập vào kho', cls: 'pri', id: 'ciOk', disabled: !tramGuess, fn: d => {
    const tram = d.querySelector('#w_tram').value.trim().toUpperCase();
    const err = [];
    if (!tram) err.push('Chưa nhập trạm cân.');
    if ([...distinctDetected].some(code => code !== tram)) err.push('Trạm đã chọn không khớp với trạm nhận diện trong tệp.');
    const map = {};
    d.querySelectorAll('#w_map tbody tr').forEach(tr => {
      const q = c => tr.querySelector(c).value.trim();
      const m = { loai: q('.m_loai'), hinhThuc: q('.m_ht').toUpperCase(), kho: q('.m_kho').toUpperCase(), khoDen: q('.m_khoDen').toUpperCase(), dot: q('.m_dot'), doKho: E.toNum(q('.m_dk')) };
      const nhom = tr.dataset.nhom;
      if (m.loai) {
        if (!m.hinhThuc || !m.kho || !m.dot) err.push(`"${nhom}": cần hình thức, kho và đợt.`);
        else { const lt = loTuNhap(m.dot, { choMoi: true }); if (lt.loi) err.push(`"${nhom}": ${lt.loi}`); else m.dot = lt.ma; }
        if (m.loai === 'CHUYEN' && (!m.khoDen || m.khoDen === m.kho)) err.push(`"${nhom}": trung chuyển cần kho đến khác kho đi.`);
        if (m.doKho != null && (m.doKho <= 0 || m.doKho >= 1)) err.push(`"${nhom}": độ khô phải trong khoảng 0–1.`);
      }
      map[nhom] = m;
    });
    if (err.length) { d.querySelector('#w_err').innerHTML = err.map(e => `<div class="msg err">${esc(e)}</div>`).join(''); return false; }
    const basis = d.querySelector('input[name=w_basis]:checked').value;
    const fxDate = basis === 'fx' ? d.querySelector('#w_ngayBasis').value : '';
    if (basis === 'fx' && !fxDate) { d.querySelector('#w_err').innerHTML = '<div class="msg err">Chọn ngày ghi sổ tự chọn.</div>'; return false; }
    const ngayRow = r0 => (fxDate || (basis === '2' ? (r0.ngay2 || r0.ngay1) : (r0.ngay1 || r0.ngay2)));
    let nKhoa = 0; for (let i = all.length - 1; i >= 0; i--) if (daKhoa(ngayRow(all[i]))) { all.splice(i, 1); nKhoa++; }
    if (nKhoa && !all.length) { toast(`Tất cả phiếu cân có ngày trong kỳ đã khóa sổ (đến ${dVN(khoaDen())}) – không nhập.`); return false; }
    const soK = v => String(v == null ? '' : v).trim();
    const oldsBySo = new Map();
    for (const t of S.canXe) {
      if (t.tram === tram) {
        const k = soK(t.soPhieu);
        if (!oldsBySo.has(k)) oldsBySo.set(k, []);
        oldsBySo.get(k).push(t);
      }
    }
    const chiMucGoc = E.chiMucSoGoc(S.canXe), dups = all.filter(r0 => oldsBySo.has(soK(r0.soPhieu)) && !E.daNhapDuoiSoKhac(chiMucGoc, tram, r0)); // dòng đã nhập dưới số khác (đã đổi số) tự bỏ qua, không hỏi
    const doImport = async dec => {
      if (dangGhiPhieuCan || doImport.xong) return false; // một bản xem trước chỉ nhập một lần
      dangGhiPhieuCan = true;
      let before, seq0;
      const rollback = () => {
        S = before; logSeq = seq0; dirty = false;
        dataVer++; resolvedCache = null; issuesCache = null;
        before = null;
      };
      try {
        const previous = await saveNow();
        if (!previous.ok || XEM_LT) return false;
        before = S; seq0 = logSeq;
        S = structuredClone(S);
        let replaced = 0;
        const replaceTargetIds = new Set(), replaceSo = new Set();
        if (dec.mode === 'replace' && dec.keys && dec.keys.size) {
          const phieuKhoTheoId = new Map(phieuKhoCuaPhieuCan(S.canXe.filter(t => t.tram === tram)).map(p => [p.id, p]));
          dec.keys.forEach(so => {
            const targetId = dec.replaceTargetMap ? dec.replaceTargetMap.get(so) : (oldsBySo.get(so)?.[0]?.id);
            const old = S.canXe.find(t => t.id === targetId);
            if (!old || old.tram !== tram || soK(old.soPhieu) !== so) throw new Error('Hãy chọn lại phiếu cũ số ' + so + '.');
            if (phieuCanBiKhoa(old, phieuKhoTheoId)) throw new Error('Phiếu cũ số ' + so + ' thuộc kỳ khóa sổ hoặc lô đã đóng.');
            replaceTargetIds.add(old.id);
            replaceSo.add(so);
          });
        }
        if ([...replaceSo].some(so => all.filter(row => soK(row.soPhieu) === so).length !== 1)) {
          throw new Error('Có nhiều dòng cùng số trong tệp. Hãy tách lượt để chọn chính xác dòng thay thế.');
        }
        const dkMethod = Object.fromEntries(S.danhMuc.kho.map(k => [k.ma, k.dkMethod || 'BQ_TT']));
        let doiSo = [], rowsNhap = all;
        if (dec.mode === 'suffix' && dec.keys.size) {
          const kq = E.doiSoPhieuHauTo(all, S.canXe.filter(t => t.tram === tram).map(t => t.soPhieu), dec.keys, dec.hauTo, S.canXe.filter(t => t.tram === tram));
          rowsNhap = kq.rows; doiSo = kq.doi;
        }
        const batchImportId = uid('IMP');
        const r = E.applyCanImport(S, rowsNhap, map, {
          tram, dateBasis: basis, dateFixed: fxDate || null, at: nowStr(),
          importId: batchImportId, templateId: appliedTemplate.id, templateName: appliedTemplate.name,
          dkMethod, forceAdd: dec.mode === 'add' ? dec.keys : null,
          replaceTargetIds, replaceSo
        });
        if (r.acceptedReplacementNos.size !== replaceSo.size) {
          throw new Error('Phiếu mới trùng lượt cân đã có. Toàn bộ lượt nhập đã được hủy.');
        }
        replaced = r.replaced || 0;
        { // xuất vượt tồn: mô phỏng CẢ lượt nhập (phiếu mới, phiếu kho được cộng thêm, phiếu cũ bị thay, vế trung chuyển) theo kho và ngày, tới kg
          const md = cfg().xuatVuot || (cfg().chanXuatAm === false ? 'KHONG' : 'CANH_BAO');
          const vv = md === 'KHONG' ? [] : E.xuatVuotCongDon(before.phieu, S.phieu, S.tieuHao);
          if (vv.length && (md === 'CHAN' || !dec.vuotOk)) {
            rollback();
            const ds = vv.map(x => `<li>Kho <b>${esc(x.kho)}</b>, ngày <b>${dVN(x.ngay)}</b>: tồn âm ${E.fmt(x.ton, 3)} MT – vượt thêm <b>${E.fmt(x.vuot * 1000, 0)} kg</b> (${E.fmt(x.vuot, 3)} MT)</li>`).join('');
            if (md === 'CHAN') { modal('Không nhập được – xuất vượt tồn', `<div class="msg err">Cả lượt nhập làm tồn MT các kho dưới đây âm (cấu hình Xuất vượt tồn: Chặn). Chưa có phiếu cân hay phiếu kho nào được ghi.</div><ul>${ds}</ul><p class="muted">Nhập phiếu nhập hàng về trước, hoặc đổi Cài đặt → Xuất vượt tồn.</p>`); return false; }
            modal('Cảnh báo xuất vượt tồn', `<div class="msg warn">Cả lượt nhập làm tồn MT các kho dưới đây âm:</div><ul>${ds}</ul><p>Phần vượt tạm dùng độ khô lô gần nhất, chờ hàng về bù. Chưa có gì được ghi – bấm <b>Vẫn nhập</b> nếu muốn tiếp tục.</p>`, [{ label: 'Hủy' }, { label: 'Vẫn nhập', cls: 'pri', fn: () => doImport(Object.assign({}, dec, { vuotOk: true })) }]);
            return false;
          }
        }
        if (replaced) log('THAY_PHIEU_CAN', null, `Thay ${replaced} phiếu cân trùng số: ${(r.replacedSlips || []).slice(0, 20).map(o => o.soPhieu).join(', ')}`);
        if (doiSo.length) log('DOI_SO_PHIEU_CAN', null, `Nhập ${doiSo.length} phiếu cân trùng số bằng cách thêm hậu tố "${dec.hauTo}": ${doiSo.slice(0, 20).map(x => x.cu + ' → ' + x.moi).join(', ')}`);
        Object.entries(map).forEach(([k, m]) => {
          S.canMap[k] = Object.assign({}, m);
          delete S.canMap[k].doKho;
          if (tram) {
            S.canMap[tram + '|' + k] = Object.assign({}, m);
            delete S.canMap[tram + '|' + k].doKho;
          }
        });
        const fastChecked = d && d.querySelector ? !!d.querySelector('#w_fast')?.checked : (S.cfg && S.cfg.fastTrackImport);
        S.cfg = Object.assign({}, S.cfg, { fastTrackImport: fastChecked });
        if (!S.canImportBatches) S.canImportBatches = {};
        S.canImportBatches[batchImportId] = {
          importId: batchImportId,
          template: appliedTemplate,
          importedAt: nowStr(),
          files: files.map(f => f.name),
          rowsCount: r.added,
          tram: tram
        };
        log('NHAP_PHIEU_CAN', null, `${files.map(f => f.name).join(', ')} — trạm ${tram}: ${r.added} phiếu mới, ${r.dup.length} đã có, ${r.changed.length} trùng số khác KL, ${r.phieuNew.length} phiếu kho mới, ${r.phieuUpd.length} phiếu kho cập nhật (mẫu: ${appliedTemplate.name})`);
        save();
        const saved = await saveNow();
        if (!saved.ok) throw new Error(saved.error || 'Không ghi được dữ liệu.');
        const committed = S;
        S = before;
        before = null;
        try { snapshotUndo(); } finally { S = committed; }
        S.lastImportTram = tram;
        doImport.xong = true;
        location.hash = 'phieu-can'; render();
        const msg = [`Đã nhập ${r.added} phiếu cân: tạo ${r.phieuNew.length} phiếu kho, cập nhật ${r.phieuUpd.length}.`];
        if (nKhoa) msg.push(`${nKhoa} phiếu cân có ngày trong kỳ đã khóa sổ (đến ${dVN(khoaDen())}) không được nhập.`);
        if (replaced) msg.push(`${replaced} phiếu cũ đã được thay bằng phiếu mới.`);
        if (r.forced) msg.push(`${r.forced} phiếu trùng được nhập thêm (đánh dấu cảnh báo).`);
        if (doiSo.length) msg.push(`${doiSo.length} phiếu trùng số được nhập với số mới (${doiSo.slice(0, 3).map(x => x.cu + ' → ' + x.moi).join(', ')}${doiSo.length > 3 ? ', …' : ''}).`);
        if (r.dup.length + r.changed.length) msg.push(`${r.dup.length + r.changed.length} phiếu trùng được bỏ qua.`);
        if (r.trongTep.length) msg.push(`${r.trongTep.length} dòng trùng số phiếu trong cùng tệp chưa được ghi.`);
        if (r.ignored) msg.push(`${r.ignored} phiếu thuộc kiểu cân "không ghi vào kho".`);
        // Hai xe khác nhau cùng số phiếu trong CHÍNH tệp này: dòng sau không được ghi. Trước đây chỉ gộp vào số "phiếu trùng được bỏ qua"
        // nên thủ kho không biết phiếu kho thiếu hàng – nay liệt kê rõ để kiểm tra phiếu gốc.
        if (r.trongTep.length) modal('Phiếu cân trùng số trong cùng tệp', `<p>${esc(msg.join(' '))}</p><div class="msg warn">${r.trongTep.length} dòng có số phiếu trùng với một dòng khác trong cùng tệp nhưng là lượt cân khác (biển số / KL / giờ khác) — <b>chưa ghi vào kho</b>. Kiểm tra phiếu gốc, sửa số phiếu trong tệp rồi nhập lại các dòng này:</div>
          <table class="g compact"><thead><tr><th>Số phiếu</th><th>Đã ghi (dòng trước)</th><th>Chưa ghi (dòng sau)</th></tr></thead><tbody>${r.trongTep.map(c => `<tr><td>${esc(c.now.soPhieu)}</td><td>${dVN(c.old.ngay1 || c.old.ngay)} · ${esc(c.old.bienSo)} · ${E.fmt(c.old.kl, 0)} kg</td><td>${dVN(c.now.ngay1 || '')} · ${esc(c.now.bienSo)} · ${E.fmt(c.now.kl, 0)} kg</td></tr>`).join('')}</tbody></table>`);
        else toast(msg.join(' '));
      } catch (error) {
        if (before) rollback();
        toast('Chưa nhập phiếu cân: ' + error.message);
        return false;
      } finally {
        dangGhiPhieuCan = false;
      }
    };
    if (!dups.length) return doImport({ mode: 'skip', keys: new Set() });
    const phieuKhoTheoId = new Map(phieuKhoCuaPhieuCan(S.canXe.filter(t => t.tram === tram)).map(p => [p.id, p]));
    const dd = modal(`Có ${dups.length} phiếu cân trùng số với phiếu đã nhập`, `<p>Các phiếu dưới đây đã có trong phần mềm (cùng trạm ${esc(tram)}, cùng số phiếu). Mặc định sẽ <b>bỏ qua</b>. Tích chọn phiếu muốn vẫn nhập và chọn cách xử lý:</p>
      <div class="kv" style="margin-bottom:8px"><label><input type="radio" name="dmode" value="replace" checked> <b>Thay phiếu cũ</b> bằng phiếu mới (phiếu kho tự tính lại)</label><span></span><label><input type="radio" name="dmode" value="add"> <b>Nhập thêm</b>, giữ cả hai (đánh dấu cảnh báo trùng)</label><span></span>
        <label><input type="radio" name="dmode" value="suffix"> <b>Đổi số phiếu</b>: thêm hậu tố phía sau số phiếu mới <input id="dsuf" value="-B" maxlength="12" style="width:84px" aria-label="Hậu tố"> <span class="muted">(VD 12345 → 12345-B; dòng giống hệt phiếu đã nhập – cùng biển số, KL – vẫn bị bỏ qua, không nhập đôi)</span></label><span></span></div>
      <div class="tw" style="max-height:340px"><table class="g compact nostick"><thead><tr><th><input type="checkbox" id="dall"></th><th>Số phiếu</th><th>Đã nhập</th><th>File mới</th><th>So sánh</th></tr></thead><tbody>
      ${dups.map(r0 => {
        const so = soK(r0.soPhieu);
        const matching = oldsBySo.get(so) || [];
        let daNhapHtml = '';
        if (matching.length === 1) {
          const o = matching[0];
          daNhapHtml = `${dVN(o.ngay)} · ${esc(o.bienSo || '')} · ${E.fmt(o.kl, 0)} kg${phieuCanBiKhoa(o, phieuKhoTheoId) ? ' <span class="tag">lô đã đóng hoặc kỳ đã khóa</span>' : ''}`;
        } else {
          daNhapHtml = `<div style="display:flex;flex-direction:column;gap:3px"><span class="badge" style="background:var(--warn-bg);color:var(--warn);font-size:11px;align-self:flex-start">Có ${matching.length} phiếu cũ cùng số</span>
            <select class="d-pick-old" data-so="${esc(so)}" style="max-width:270px;font-size:12px;padding:3px 6px">
              <option value="">— Chọn phiếu cũ —</option>
              ${matching.map(o => `<option value="${esc(o.id)}">${dVN(o.ngay)} · ${esc(o.bienSo || '—')} · ${E.fmt(o.kl, 0)} kg${phieuCanBiKhoa(o, phieuKhoTheoId) ? ' (khóa)' : ''}</option>`).join('')}
            </select></div>`;
        }
        const o0 = matching[0] || {};
        const same = Math.abs((o0.kl || 0) - (r0.kl || 0)) < 0.5;
        const compHtml = matching.length > 1 ? '<span class="muted">Chọn phiếu thay thế</span>' : (same ? '<span class="muted">Giống hệt</span>' : '<span class="neg">Khác KL ' + E.fmt((r0.kl || 0) - (o0.kl || 0), 0) + ' kg</span>');
        return `<tr><td><input type="checkbox" class="dchk" value="${esc(so)}"></td><td><b>${esc(so)}</b></td><td>${daNhapHtml}</td><td>${dVN(r0.ngay1 || r0.ngay2 || '')} · ${esc(r0.bienSo || '')} · ${E.fmt(r0.kl, 0)} kg</td><td>${compHtml}</td></tr>`;
      }).join('')}
      </tbody></table></div><p class="muted">${all.length - dups.length} phiếu không trùng sẽ được nhập bình thường.</p>`, [{ label: 'Hủy nhập' }, { label: 'Bỏ qua tất cả phiếu trùng', fn: () => doImport({ mode: 'skip', keys: new Set() }) },
      { label: 'Nhập', cls: 'pri', fn: x => {
        const keys = new Set([...x.querySelectorAll('.dchk:checked')].map(c => c.value));
        const mode = keys.size ? x.querySelector('input[name=dmode]:checked').value : 'skip';
        const hauTo = x.querySelector('#dsuf').value.trim();
        if (mode === 'suffix' && !hauTo) { toast('Nhập hậu tố cho số phiếu mới (VD -B).'); return false; }
        const replaceTargetMap = new Map();
        keys.forEach(so => {
          const sel = x.querySelector(`.d-pick-old[data-so="${CSS.escape(so)}"]`);
          if (sel) replaceTargetMap.set(so, sel.value);
        });
        return doImport({ mode, keys, hauTo, replaceTargetMap });
      }}]);
    dd.style.width = 'min(860px,96vw)';
    dd.querySelector('#dsuf').onfocus = () => { dd.querySelector('input[name=dmode][value=suffix]').checked = true; };
    dd.querySelector('#dall').onchange = e => dd.querySelectorAll('.dchk').forEach(c => (c.checked = e.target.checked));
    return false;
  } }]);
  // hiện số phiếu trùng theo trạm đang chọn; chưa chọn trạm cân thì vô hiệu hóa nút "Nhập vào kho"
  const upd = () => {
    const tram = d.querySelector('#w_tram').value.trim().toUpperCase();
    const okBtn = d.querySelector('#ciOk');
    if (okBtn) okBtn.disabled = !tram;
    const soK = v => String(v == null ? '' : v).trim();
    const have = new Map(S.canXe.filter(t => t.tram === tram).map(t => [soK(t.soPhieu), t]));
    const dup = all.filter(t => have.has(soK(t.soPhieu)));
    const diff = dup.filter(t => Math.abs(have.get(soK(t.soPhieu)).kl - t.kl) >= 0.5);
    d.querySelector('#w_dup').innerHTML = !tram ? '<div class="msg warn">Chưa xác định được trạm cân — vui lòng chọn một trạm cân cụ thể trước khi bấm "Nhập vào kho".</div>'
      : dup.length ? `<div class="msg warn">${dup.length} phiếu đã nhập trước đó ở trạm ${esc(tram)}${diff.length ? ` (${diff.length} phiếu khác KL)` : ''} – khi bấm Nhập vào kho sẽ hỏi bỏ qua, thay hay nhập thêm.</div>` : '';
  };
  d.querySelector('#w_tram').addEventListener('change', () => { const k = tramKho(d.querySelector('#w_tram').value); if (k) d.querySelectorAll('#w_map tbody tr').forEach(tr => { if (!S.canMap[tr.dataset.nhom]) tr.querySelector('.m_kho').value = k; }); upd(); });
  upd();
  d.querySelector('#w_tadd').onclick = () => { const b = d.querySelector('#w_tnew'); b.hidden = !b.hidden; b.style.display = b.hidden ? 'none' : 'flex'; };
  d.querySelector('#w_tnew').style.display = 'none';
  d.querySelector('#w_tok').onclick = () => {
    const ma = d.querySelector('#w_tma').value.trim().toUpperCase(), ten = d.querySelector('#w_tten').value.trim() || 'Trạm cân ' + ma, kho = d.querySelector('#w_tkho').value;
    if (!ma) return toast('Nhập mã trạm.'); if (trungMa(S.danhMuc.tramCan, ma, -1)) return toast('Mã trạm đã có.');
    S.danhMuc.tramCan.push({ ma, ten, kho, ghiChu: '', active: true }); log('DANH_MUC', null, `Thêm trạm cân ${ma} – ${ten}`); save();
    const sl = d.querySelector('#w_tram'); sl.innerHTML = tramOptions(ma, { blank: '— Chọn trạm cân —' }); sl.dispatchEvent(new Event('change'));
    d.querySelector('#w_tnew').hidden = true; d.querySelector('#w_tnew').style.display = 'none'; toast(`Đã thêm trạm cân ${ma}.`);
  };
  d.querySelectorAll('.m_loai').forEach(s => s.addEventListener('change', () => {
    const tr = s.closest('tr'), ht = tr.querySelector('.m_ht'), cur = ht.value;
    tr.querySelector('.m_den').hidden = s.value !== 'CHUYEN';
    ht.innerHTML = htOptions(cur, s.value, { blank: '— Chọn —' });
    if (![...ht.options].some(o => o.value === cur && !/ngoài danh mục/.test(o.textContent))) ht.value = '';
  }));
  d.style.width = 'min(980px,96vw)';
  } catch (e) { toastLong('Không nhập được phiếu cân: ' + e.message, 'warn'); }
  finally { handleCanImport.dangDoc = false; }
}

function convertFifo() {
  // Đưa phiếu đã có về đúng cách tính của kho: kho FIFO → phiếu xuất FIFO, nhập trung chuyển theo xuất; kho thực tế → nhập tay (giữ độ khô đang có)
  const R = RS(), rmap = new Map(R.list.map(p => [p.id, p]));
  const plan = [];
  // Chỉ áp cho PHIẾU XUẤT nghiệp vụ ở kho tự tính (FIFO / bình quân). Không đụng: phiếu điều chỉnh, phiếu cân đối, phiếu hệ thống,
  // phiếu nhập (độ khô ghi sổ / thực tế / "lấy theo độ khô xuất" là lựa chọn của người nhập), phiếu nhập tay BDMT.
  const heThong = p => p.chenhCua || p.tuDong || p.canBang || ['CDXB', 'CDTC', 'CDTD', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DAO', 'CL', 'DCAM'].includes(p.nguon) || ['CL', 'CDXB', 'CDTC', 'DGL', 'KQL', 'TON_DAU', 'CHUYEN_LO', 'DCAM'].includes(p.hinhThuc);
  let nKhoa = 0;
  for (const p of S.phieu) {
    if (p.deleted || heThong(p) || p.loai !== 'XK' || p.bdmtTay) continue;
    if (daKhoa(p.ngay) || loDong(p.dot)) { nKhoa++; continue; }   // kỳ đã khóa sổ / lô đã đóng: không đổi cách tính hàng loạt (đổi độ khô số đã khóa)
    if (p.dkTheoCT || (nhomHT(p.hinhThuc) === 'XUAT_BAN' && p.dkThucTe != null && !p.dkTraTheoXuat)) continue; // xuất bán ghi sổ theo độ khô chứng thư: đã đúng, không phải "chưa theo cách tính của kho"
    const m = khoMethod(p.kho), cur = p.doKhoTheo || 'TAY';
    if (isAutoDk(m) && cur !== m) plan.push({ p, to: m });
  }
  if (!plan.length) return toast(nKhoa ? `Các phiếu của kỳ đang mở đã đúng cách tính; ${nKhoa} phiếu thuộc kỳ đã khóa sổ / lô đã đóng được giữ nguyên.` : 'Các phiếu đã đúng cách tính độ khô của từng kho.');
  const ht = [...new Set(plan.map(x => x.p.hinhThuc))].sort();
  modal('Áp dụng cách tính độ khô theo kho', `<p>${plan.length} phiếu xuất chưa theo cách tính của kho (phiếu nhập, phiếu điều chỉnh, phiếu cân đối không bị thay đổi${nKhoa ? `; ${nKhoa} phiếu thuộc kỳ đã khóa sổ / lô đã đóng được giữ nguyên` : ''}). Chọn hình thức cần áp dụng (phiếu XB mặc định không chọn). Sau khi áp dụng, phiếu điều chỉnh và cân đối tàu tự tính lại.</p>
    <div class="kv">${ht.map(h => `<label><input type="checkbox" class="fh" value="${esc(h)}" ${h === 'XB' || h === 'CDXB' ? '' : 'checked'}> ${esc(h)}</label><span class="muted">${plan.filter(x => x.p.hinhThuc === h).map(x => `${x.p.kho} → ${isAutoDk(x.to) ? DK_TEN[x.to] : x.to === 'THEO_XUAT' ? 'theo xuất' : 'thực tế'}`).filter((v, i, a) => a.indexOf(v) === i).join(', ')} · ${plan.filter(x => x.p.hinhThuc === h).length} phiếu</span>`).join('')}</div>
    <div class="form" style="margin-top:10px"><label for="ff">Chỉ phiếu từ ngày</label><input type="date" id="ff"></div><div id="fprev"></div>`,
    [{ label: 'Hủy' }, { label: 'Xem trước', fn: d => { prev(d); return false; } }, { label: 'Áp dụng', cls: 'pri', fn: d => {
      const sel = pick(d); if (!sel.length) { toast('Chưa chọn phiếu nào.'); return false; }
      snapshotUndo();
      sel.forEach(({ p, to }) => {
        const before = JSON.parse(JSON.stringify(p));
        if (to === 'TAY') { const r = rmap.get(p.id); if (r && r.doKho != null) { p.doKho = r.doKho; p.bdmt = r.bdmt; p.bdmtTay = false; } }
        p.doKhoTheo = to; bump(p); log('SUA', p.id, `Cách tính độ khô: ${before.doKhoTheo || 'TAY'} → ${to}`, { before });
      });
      save(); render(); toast(`Đã áp dụng cho ${sel.length} phiếu.`);
    } }]);
  const pick = d => { const hs = [...d.querySelectorAll('.fh:checked')].map(x => x.value), f = d.querySelector('#ff').value; return plan.filter(x => hs.includes(x.p.hinhThuc) && (!f || x.p.ngay >= f)); };
  const prev = d => {
    const sel = new Map(pick(d).map(x => [x.p.id, x.to]));
    const sim = S.phieu.map(p => { if (!sel.has(p.id)) return p; const q = Object.assign({}, p, { doKhoTheo: sel.get(p.id) }); if (q.doKhoTheo === 'TAY') { const r = rmap.get(p.id); if (r && r.doKho != null) { q.doKho = r.doKho; q.bdmt = r.bdmt; } } return q; });
    const a = E.sumRows(E.thNxt(RP(), S.tieuHao)), b = E.sumRows(E.thNxt(E.resolve(sim, S.tieuHao, cfg()).list, S.tieuHao));
    d.querySelector('#fprev').innerHTML = `<table class="g" style="margin-top:10px"><thead><tr><th></th><th class="num">Hiện tại</th><th class="num">Sau khi áp dụng</th><th class="num">Chênh lệch</th></tr></thead><tbody>
      <tr><td>Nhập BDMT</td><td class="num">${f2(a.tnBD)}</td><td class="num">${f2(b.tnBD)}</td><td class="num ${sgn(b.tnBD - a.tnBD)}">${f2(b.tnBD - a.tnBD)}</td></tr>
      <tr><td>Xuất BDMT</td><td class="num">${f2(a.xBD)}</td><td class="num">${f2(b.xBD)}</td><td class="num ${sgn(b.xBD - a.xBD)}">${f2(b.xBD - a.xBD)}</td></tr>
      <tr><td>Tồn BDMT</td><td class="num">${f2(a.clBD)}</td><td class="num">${f2(b.clBD)}</td><td class="num ${sgn(b.clBD - a.clBD)}">${f2(b.clBD - a.clBD)}</td></tr></tbody></table><p class="muted">${sel.size} phiếu sẽ áp dụng.</p>`;
  };
}
async function loadNativePanel() {
  const info = await window.native.info(); appInfo = info;
  const el = $('#n_info'); if (!el) return;
  el.innerHTML = `<span>File dữ liệu</span><span>${esc(info.file)}</span><span>Phiên bản</span><span>${esc(info.version)}${info.portable ? ' · bản portable' : ''}</span>`;
  const list = await window.native.listBackups();
  const kb = b => E.fmt(b.size / 1024, 0) + ' KB', lbl = b => `${dtVN(b.mtime)} · ${b.name} · ${kb(b)}`;
  const sorted = list.slice().sort((x, y) => y.mtime - x.mtime), an = sorted.filter(b => /^kho-truoc-/.test(b.name)), nam = sorted.filter(b => /^kho-nam-/.test(b.name)), ngay = sorted.filter(b => !/^kho-truoc-|^kho-nam-/.test(b.name));
  const grp = (t, a) => (a.length ? `<optgroup label="${t} (${a.length})">${a.map(b => `<option value="${esc(b.name)}">${esc(lbl(b))}</option>`).join('')}</optgroup>` : '');
  $('#n_sel').innerHTML = sorted.length ? grp('Tự động theo ngày', ngay) + grp('Bản chốt cuối năm (không tự xóa)', nam) + grp('Sao lưu an toàn trước thao tác lớn / khôi phục / nâng cấp', an) : '<option value="">Chưa có bản sao lưu nào</option>';
  $('#n_cnt').textContent = sorted.length ? `${sorted.length} bản` : '';
  $('#n_rb').disabled = !sorted.length;
  $('#n_open').onclick = () => window.native.openDataDir();
  $('#n_chk').disabled = !sorted.length; $('#n_chk').onclick = () => kiemTraBanTuDong($('#n_sel').value);
  { const lb = info.backup && info.backup.last, lt = lb && lb.luuTru; if (lt || (lb && lb.luuTruError)) $('#n_info').insertAdjacentHTML('beforeend', `<span>Tệp lưu trữ sao lưu</span><span>${lt ? `${lt.verified}/${lt.total} tệp phản chiếu, đã kiểm SHA-256` : ''}${lb.luuTruError ? ` <b class="neg">${esc(lb.luuTruError)}</b>` : ''}</span>`); }
  const di = await window.native.dirGet(); if ($('#d_cur')) $('#d_cur').textContent = di.current + (di.custom ? ' (đã chọn)' : ' (mặc định)');
  // Khởi động lại ngay, không cho hủy: nếu tiếp tục làm việc ở thư mục cũ thì dữ liệu mới nhập sẽ không có ở thư mục mới
  const restartNote = () => { toast('Đã đổi thư mục dữ liệu. Phần mềm đang khởi động lại…'); setTimeout(() => window.native.dirRestart(), 900); };
  if ($('#d_choose')) $('#d_choose').onclick = async () => {
    await saveNow();
    let r; try { r = await window.native.dirPick(); } catch (err) { toast(err.message || String(err)); return; }
    if (!r) return;
    if (r.same) { toast('Thư mục này đang được dùng.'); return; }
    const msg = r.hasDb ? `Thư mục đã có dữ liệu (kho.sqlite) và sẽ được dùng làm dữ liệu chính:\n${r.path}\n\nDữ liệu hiện tại sẽ KHÔNG bị ghi đè. Phần mềm sẽ tự khởi động lại ngay sau đó. Tiếp tục?` : `Chép dữ liệu hiện tại sang thư mục mới:\n${r.path}\n\nPhần mềm sẽ tự khởi động lại ngay sau đó. Tiếp tục?`;
    if (!(await xacNhan('Đổi thư mục dữ liệu', `<p>${esc(msg).replace(/\n/g, '<br>')}</p>`, 'Đổi thư mục'))) return;
    try { await window.native.dirApply(r.path); } catch (err) { toast(err.message || String(err)); return; }
    restartNote();
  };
  if ($('#d_reset')) $('#d_reset').onclick = async () => { if (!(await xacNhan('Về thư mục mặc định', '<p>Quay về thư mục dữ liệu mặc định? Dữ liệu ở thư mục đang chọn vẫn được giữ nguyên.</p>', 'Về mặc định'))) return; await saveNow(); try { await window.native.dirReset(); } catch (err) { toastLong(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'warn'); return; } restartNote(); };
  $('#n_bk').onclick = async () => { await saveNow(); try { const n = await window.native.backupNow(); toast('Đã sao lưu: ' + n); } catch (e) { toastLong('Sao lưu thất bại: ' + (e.message || e), 'warn'); } loadNativePanel(); };
  $('#n_rb').onclick = async () => {
    const ten = $('#n_sel').value; if (!ten) return;
    const r = await confirmReason('Khôi phục bản sao lưu', `Dữ liệu hiện tại sẽ được sao lưu lại rồi thay bằng bản <b>${esc(ten)}</b>. Lý do khôi phục:`); if (!r) return;
    await saveNow();
    const st = await window.native.restoreBackup(ten); delete st._meta;
    S = Object.assign({ phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, canXe: [], canMap: {} }, st);
    savedSig = sigSnapshot(); // CSDL đã là bản sao lưu → mốc so sánh mới
    log('KHOI_PHUC_SAO_LUU', null, `${ten} — ${r}`); save(); applyTheme(); render(); toast('Đã khôi phục.');
  };
}
