const NT = { den: todayISO(), kho: '', lo: '' };
function nghiemThuModel() {
  const resolved = RP().filter(p => E.isActive(p) && p.ngay <= NT.den &&
    (!NT.kho || p.kho === NT.kho) && (!NT.lo || p.dot === NT.lo));
  const groups = new Map(), thm = E.thMap(S.tieuHao);
  const moves = movesOf(resolved, thm);
  resolved.forEach(p => {
    const key = p.kho + '|' + (p.dot || '');
    if (!groups.has(key)) groups.set(key, { kho: p.kho, lo: p.dot || '', list: [] });
    groups.get(key).list.push(p);
  });
  const rows = [];
  groups.forEach(g => {
    const ledger = E.tonKho(g.list, S.tieuHao, g.kho, NT.den);
    const movement = moves.filter(x => x.p.kho === g.kho && (x.p.dot || '') === g.lo);
    const mt = movement.reduce((s, x) => s + x.nMT - x.xMT, 0);
    const bd = movement.reduce((s, x) => s + x.nBD - x.xBD, 0);
    const detail = g.list.reduce((s, p) => {
      const c = E.calc(p, thm);
      return [s[0] + c.nMT + c.sMT - c.xMT, s[1] + c.nBD + c.sBD - c.xBD];
    }, [0, 0]);
    const lech = Math.max(Math.abs(ledger.mt - mt), Math.abs(ledger.bd - bd),
      Math.abs(ledger.mt - detail[0]), Math.abs(ledger.bd - detail[1]));
    rows.push({ cells: [g.kho, g.lo, g.list.length, E.r6(ledger.mt * 1000),
      E.r6(ledger.bd * 1000), E.r6(mt * 1000), E.r6(bd * 1000),
      E.r6(lech * 1000), lech > 0.0005 ? 'LỆCH' : 'Khớp'] });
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
    note: 'Đơn vị các cột số: kg (1 MT = 1.000 kg). Đối chiếu nguồn Sổ kho, Nhập–Xuất–Tồn và chi tiết phiếu. Khớp số tính chưa xác nhận chứng từ gốc, kiểm kê thực tế hoặc dữ liệu Web App.',
    // căn lề: chuỗi trái (l), số phải (r)
    cols: [{ h: 'Kho', w: 12, a: 'l' }, { h: 'Lô', w: 12, a: 'l' }, { h: 'Số phiếu', w: 9, f: 'n0', a: 'r' },
      { h: 'Sổ MT (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'Sổ BDMT (kg)', w: 16, f: 'n3', a: 'r' },
      { h: 'NXT MT (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'NXT BDMT (kg)', w: 16, f: 'n3', a: 'r' },
      { h: 'Lệch lớn nhất (kg)', w: 16, f: 'n3', a: 'r' }, { h: 'Kết quả / Chứng từ', w: 65, a: 'l' }], rows };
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
    $('#nt-preview').innerHTML = '<table class="g"><thead><tr>' +
      m.cols.map(c => '<th' + canhLeAttr(canhLe(null, c)) + '>' + esc(c.h) + '</th>').join('') + '</tr></thead><tbody>' +
      m.rows.map(r => r.label ? '<tr><td colspan="9">' + esc(r.label) + '</td></tr>' :
        '<tr>' + r.cells.map((v, i) => '<td' + canhLeAttr(canhLe(v, m.cols[i])) + '>' + fmtCell(v, m.cols[i].f) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table>';
    $('#nt-excel').onclick = () => reportExcel(m);
  }
};
