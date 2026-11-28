const NT = { den: todayISO(), kho: '', lo: '' };
function nghiemThuModel() {
  const resolved = RP().filter(p => E.isActive(p) && p.ngay <= NT.den &&
    (!NT.kho || p.kho === NT.kho) && (!NT.lo || p.dot === NT.lo));
  const groups = new Map(), thm = E.thMap(S.tieuHao);
  resolved.forEach(p => {
    const key = p.kho + '|' + (p.dot || '');
    if (!groups.has(key)) groups.set(key, { kho: p.kho, lo: p.dot || '', list: [] });
    groups.get(key).list.push(p);
  });
  // Không có cuốn "sổ" riêng: tồn theo phiếu = Σ(nhập + sản xuất − xuất) của các phiếu đã ghi sổ. Nên cột này CHỈ là số tính.
  // Đối chiếu độc lập duy nhất là biên bản kiểm kê thực tế (S.kiemKe, theo kho): so tồn theo phiếu tại NGÀY kiểm kê với số đã đếm.
  const tol = (cfg() && cfg().bdmtTol) || 0.02, tolAm = 0.0005; // tấn
  const kiemKeKho = kho => (S.kiemKe || []).filter(k => k.kho === kho && k.ngay && k.ngay <= NT.den)
    .sort((a, b) => b.ngay.localeCompare(a.ngay))[0] || null;
  const rows = [], byKho = new Map();
  groups.forEach(g => {
    const ledger = E.tonKho(g.list, S.tieuHao, g.kho, NT.den);
    const khoG = byKho.get(g.kho) || { kho: g.kho, n: 0, mt: 0, bd: 0 };
    khoG.n += g.list.length; khoG.mt += ledger.mt; khoG.bd += ledger.bd; byKho.set(g.kho, khoG);
    rows.push({ cells: [g.kho, g.lo, g.list.length, E.r6(ledger.mt * 1000), E.r6(ledger.bd * 1000), null, null, null,
      ledger.mt < -tolAm || ledger.bd < -tolAm ? 'TỒN ÂM: xuất nhiều hơn nhập trong lô, cần kiểm tra phiếu' : ''] });
  });
  // dòng cộng theo kho + đối chiếu với kiểm kê gần nhất của kho (chỉ so được khi không lọc theo lô, vì kiểm kê đếm theo kho)
  const full = RP();
  [...byKho.values()].forEach(k => {
    const kk = kiemKeKho(k.kho);
    let status = 'Chưa có biên bản kiểm kê (ngày ≤ ' + dVN(NT.den) + ') để đối chiếu', lech = null, kkMT = null, kkBD = null;
    if (kk && NT.lo) status = 'Không so được: kiểm kê đếm theo kho, đang lọc theo lô ' + NT.lo;
    else if (kk) {
      const soTaiNgay = E.tonKho(full, S.tieuHao, k.kho, kk.ngay);
      lech = soTaiNgay.bd - kk.bdmt; kkBD = E.r6(kk.bdmt * 1000); kkMT = kk.mt == null ? null : E.r6(kk.mt * 1000);
      const lechMT = kk.mt == null ? 0 : soTaiNgay.mt - kk.mt;
      const ok = Math.abs(lech) <= tol && Math.abs(lechMT) <= tol;
      status = (ok ? 'Khớp kiểm kê ' : 'LỆCH so với kiểm kê ') + dVN(kk.ngay) + ' · tồn theo phiếu tại ngày đó ' +
        E.fmt(soTaiNgay.bd * 1000, 3) + ' kg khô' + (kk.mt == null ? '' : ' / ' + E.fmt(soTaiNgay.mt * 1000, 3) + ' kg tươi') +
        (kk.nguoi ? ' · ' + kk.nguoi : '');
    }
    rows.push({ kind: 'sub', cells: [k.kho, 'Cộng kho', k.n, E.r6(k.mt * 1000), E.r6(k.bd * 1000), kkMT, kkBD, lech == null ? null : E.r6(lech * 1000), status] });
  });
  const ids = new Set(resolved.map(p => p.id));
  const integrity = E.dcamToanVen(S.phieu).filter(x => ids.has(x.id));
  const warnings = E.validate(RP(), S.tieuHao, cfg(), NT.den).filter(x => ids.has(x.id));
  resolved.forEach(p => {
    const c = E.calc(p, thm);
    rows.push({ cells: [p.kho, p.dot || '', null, null, null, null, null, null,
      [p.soCT || p.id, p.ngay, p.hinhThuc, p.loai,
        E.fmt((c.nMT + c.sMT - c.xMT) * 1000, 3) + ' kg tươi',
        E.fmt((c.nBD + c.sBD - c.xBD) * 1000, 3) + ' kg khô'].join(' · ')] });
  });
  integrity.forEach(x => rows.push({ label: 'Toàn vẹn DCAM: ' + x.msg }));
  warnings.forEach(x => rows.push({ label: (x.id || '') + ' · ' + x.msg }));
  return { cty: company(), title: 'BIÊN BẢN ĐỐI CHIẾU SỐ LIỆU', unit: 'Đơn vị tính: kg',
    sub: ['Đến ngày ' + dVN(NT.den), 'Phiên bản ' + (appInfo ? appInfo.version : 'trình duyệt'),
      NT.kho ? 'Kho ' + NT.kho : 'Mọi kho', NT.lo ? 'Lô ' + NT.lo : 'Mọi lô'],
    landscape: true, signers: [['Người lập', ''], ['Người kiểm tra', ''], ['Người nghiệm thu', '']],
    note: 'Đơn vị các cột số: kg (1 MT = 1.000 kg). Không có sổ riêng: "Tồn theo phiếu" là số cộng nhập + sản xuất − xuất của các phiếu đã ghi sổ, nên tự nó chưa chứng minh số đúng. Đối chiếu thực tế chỉ có ở dòng "Cộng kho", so với biên bản kiểm kê gần nhất của kho tại đúng ngày kiểm kê (sai số cho phép theo Cài đặt). Chưa xác nhận chứng từ gốc hoặc dữ liệu Web App.',
    // căn lề: chuỗi trái (l), số phải (r)
    cols: [{ h: 'Kho', w: 12, a: 'l' }, { h: 'Lô', w: 12, a: 'l' }, { h: 'Số phiếu', w: 9, f: 'n0', a: 'r' },
      { h: 'Tồn theo phiếu MT (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'Tồn theo phiếu BDMT (kg)', w: 16, f: 'n3', a: 'r' },
      { h: 'Kiểm kê MT (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'Kiểm kê BDMT (kg)', w: 16, f: 'n3', a: 'r' },
      { h: 'Chênh lệch BDMT (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'Kết quả / Chứng từ', w: 65, a: 'l' }], rows };
}
VIEWS['nghiem-thu'] = {
  html() {
    const m = nghiemThuModel();
    return '<div class="panel"><header><h2>Đối chiếu nghiệm thu</h2></header><div class="pad">' +
      '<label>Đến ngày <input id="nt-den" type="date" value="' + esc(NT.den) + '"></label> ' +
      sel('nt-kho', lists().kho, NT.kho, 'Mọi kho') +
      sel('nt-lo', lists().dot, NT.lo, 'Mọi lô') +
      ' <button id="nt-excel" class="btn pri">Xuất biên bản Excel</button>' +
      '<p>' + esc(m.note) + '</p><div id="nt-preview"></div></div></div>';
  },
  bind() {
    [['nt-den', 'den'], ['nt-kho', 'kho'], ['nt-lo', 'lo']].forEach(([id, key]) => {
      document.getElementById(id).onchange = e => { NT[key] = e.target.value || (key === 'den' ? todayISO() : ''); render(); };
    });
    const m = nghiemThuModel();
    $('#nt-preview').innerHTML = '<div style="overflow-x:auto"><table class="g"><thead><tr>' +
      m.cols.map(c => '<th' + canhLeAttr(canhLe(null, c)) + '>' + esc(c.h) + '</th>').join('') + '</tr></thead><tbody>' +
      m.rows.map(r => r.label ? '<tr><td colspan="9">' + esc(r.label) + '</td></tr>' :
        '<tr class="' + (r.kind || '') + '">' + r.cells.map((v, i) => '<td' + (i === m.cols.length - 1 ? ' style="white-space:normal;min-width:280px;max-width:520px"' : canhLeAttr(canhLe(v, m.cols[i]))) + '>' + fmtCell(v, m.cols[i].f) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
    $('#nt-excel').onclick = () => reportExcel(m);
  }
};
