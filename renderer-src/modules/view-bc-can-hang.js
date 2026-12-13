// Mô-đun: view-bc-can-hang. Build ghép vào app.js tại dấu «MODULE:view-bc-can-hang».
// ================= BÁO CÁO BẢNG TỔNG HỢP CÂN HÀNG CHI TIẾT THEO PHIẾU CÂN =================

const BCC = {
  q: '',
  from: '',
  to: '',
  tram: '',
  nhom: '',
  loaiHang: '',
  khachHang: '',
  khoHang: '',
  minKg: '',
  maxKg: '',
  viewMode: 'tonghop', // 'tonghop' hoặc 'chitiet'
  groupBy: 'ngay',     // 'ngay' | 'khachHang' | 'loaiHang' | 'tram' | 'bienSo' | 'kieuCan' | 'khoHang'
  sortCol: 'kg',
  sortAsc: false
};

const BCC_GROUP_LABELS = {
  ngay: 'Theo ngày cân lần 1',
  khachHang: 'Theo Khách hàng / Đối tác',
  loaiHang: 'Theo Loại hàng hóa',
  tram: 'Theo Trạm cân',
  bienSo: 'Theo Biển số xe',
  kieuCan: 'Theo Kiểu cân',
  khoHang: 'Theo Kho nhận / Ghi vào kho'
};

const bccNgayCan = t => t.ngay1 || t.ngay2 || t.ngay || '';
function bccKho(t) {
  const phieu = phieuMap();
  const ids = t.phieuIds || [];
  if (!ids.length) return t.khoHang ? [t.khoHang] : [];
  return [...new Set(ids.map(id => phieu.get(id))
    .filter(p => p && !p.deleted && !p.daHuy && p.kho).map(p => p.kho))].sort();
}
function bccGetFilteredRows() {
  let rows = (S.canXe || []).slice();

  // 1. Tìm kiếm chuỗi đa trường
  if (BCC.q) {
    const q = SF.fold(BCC.q);
    rows = rows.filter(t => SF.hay([
      t.soPhieu, t.soPhieuGoc, t.bienSo, t.khachHang, t.loaiHang, t.tram, t.ghiChu, t.kieuCan, t.khoHang
    ]).includes(q));
  }

  // 2. Lọc khoảng ngày
  if (BCC.from) rows = rows.filter(t => bccNgayCan(t) >= BCC.from);
  if (BCC.to) rows = rows.filter(t => bccNgayCan(t) <= BCC.to);

  // 3. Trạm cân
  if (BCC.tram) rows = rows.filter(t => t.tram === BCC.tram);

  // 4. Kiểu cân / Nhóm cân
  if (BCC.nhom) rows = rows.filter(t => t.nhom === BCC.nhom || t.kieuCan === BCC.nhom);

  // 5. Loại hàng
  if (BCC.loaiHang) rows = rows.filter(t => t.loaiHang === BCC.loaiHang);

  // 6. Khách hàng
  if (BCC.khachHang) rows = rows.filter(t => t.khachHang === BCC.khachHang);

  // 7. Ghi vào kho
  if (BCC.khoHang) {
    if (BCC.khoHang === '__BO_QUA__') {
      rows = rows.filter(t => t.boQua);
    } else {
      rows = rows.filter(t => !t.boQua && bccKho(t).includes(BCC.khoHang));
    }
  }

  // 8. Dải khối lượng
  if (BCC.minKg) {
    const min = E.toNum(BCC.minKg, true);
    if (min != null) rows = rows.filter(t => (t.kl || 0) >= min);
  }
  if (BCC.maxKg) {
    const max = E.toNum(BCC.maxKg, true);
    if (max != null) rows = rows.filter(t => (t.kl || 0) <= max);
  }

  return rows;
}

function bccAggregateData(rows, groupField) {
  const groups = new Map();
  let grandKg = 0, grandXe = 0, grandCan1 = 0, grandCan2 = 0;
  const uniquePlates = new Set();

  for (const t of rows) {
    let key = '';
    if (groupField === 'ngay') {
      key = bccNgayCan(t) || '(Chưa có ngày)';
    } else if (groupField === 'khoHang') {
      key = t.boQua ? 'Bỏ qua (Không ghi kho)' : (bccKho(t).join(' + ') || '(Chưa ghi kho)');
    } else if (groupField === 'kieuCan') {
      key = t.kieuCan || t.nhom || '(Chưa phân loại)';
    } else {
      key = t[groupField] != null && String(t[groupField]).trim() !== '' ? String(t[groupField]).trim() : '(Không ghi)';
    }

    let g = groups.get(key);
    if (!g) {
      g = { key, n: 0, kg: 0, can1: 0, can2: 0, plates: new Set() };
      groups.set(key, g);
    }
    g.n++;
    const klVal = t.kl || 0;
    g.kg += klVal;
    g.can1 += (t.can1 || 0);
    g.can2 += (t.can2 || 0);
    if (t.bienSo) {
      g.plates.add(t.bienSo);
      uniquePlates.add(t.bienSo);
    }
    grandKg += klVal;
    grandXe++;
    grandCan1 += (t.can1 || 0);
    grandCan2 += (t.can2 || 0);
  }

  const list = [...groups.values()].map(g => ({
    key: g.key,
    n: g.n,
    soXe: g.plates.size,
    kg: g.kg,
    tan: g.kg / 1000,
    can1: g.can1,
    can2: g.can2,
    avgKg: g.n > 0 ? Math.round(g.kg / g.n) : 0,
    avgTan: g.n > 0 ? (g.kg / g.n / 1000) : 0,
    pct: grandKg > 0 ? (g.kg / grandKg * 100) : 0
  }));

  // Sắp xếp
  if (groupField === 'ngay') {
    list.sort((a, b) => b.key.localeCompare(a.key));
  } else {
    list.sort((a, b) => b.kg - a.kg);
  }

  return {
    list,
    grandXe,
    uniqueXe: uniquePlates.size,
    grandKg,
    grandTan: grandKg / 1000,
    grandCan1,
    grandCan2,
    avgKg: grandXe > 0 ? Math.round(grandKg / grandXe) : 0,
    avgTan: grandXe > 0 ? (grandKg / grandXe / 1000) : 0
  };
}

async function bccExportExcel() {
  if (typeof ExcelJS === 'undefined') return toast('Thiếu thư viện ExcelJS để xuất bảng tính.');
  const rows = bccGetFilteredRows();
  if (!rows.length) return toast('Không có dữ liệu phiếu cân thỏa mãn bộ lọc để xuất.');

  const agg = bccAggregateData(rows, BCC.groupBy);
  const cty = company();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kho Dăm Keo HAK';
  wb.created = new Date();

  const thinBorder = {
    top: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    left: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    bottom: { style: 'thin', color:{ argb: 'FFD0D7DE' } },
    right: { style: 'thin', color:{ argb: 'FFD0D7DE' } }
  };

  // ----- SHEET 1: TỔNG HỢP -----
  const ws1 = wb.addWorksheet('Tong_Hop', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 }
  });

  ws1.addRow([cty.ten.toUpperCase()]);
  ws1.addRow([cty.diaChi + ' · MST: ' + cty.mst]);
  ws1.addRow([`BẢNG TỔNG HỢP CÂN HÀNG (${BCC_GROUP_LABELS[BCC.groupBy] || 'TỔNG HỢP'}). Đơn vị tính: kg & tấn`]);
  const timeDesc = ((BCC.from && BCC.to) ? `Từ ngày ${dVN(BCC.from)} đến ngày ${dVN(BCC.to)}` : (BCC.from ? `Từ ngày ${dVN(BCC.from)}` : (BCC.to ? `Đến ngày ${dVN(BCC.to)}` : 'Toàn bộ thời gian'))) + ' · Lọc theo ngày cân lần 1 (thiếu thì dùng ngày cân lần 2, rồi ngày ghi sổ)';
  ws1.addRow([timeDesc + ` · Tổng cộng: ${agg.grandXe.toLocaleString('vi-VN')} lượt cân · ${agg.grandTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tấn`]);
  ws1.addRow([]);

  ws1.getRow(1).font = { name: 'Arial', size: 11, bold: true };
  ws1.getRow(3).font = { name: 'Arial', size: 14, bold: true, color:{ argb: 'FF1E3A8A' } };
  ws1.getRow(4).font = { name: 'Arial', size: 10, italic: true, color:{ argb: 'FF475569' } };

  const hRow1 = ws1.addRow(['STT', BCC_GROUP_LABELS[BCC.groupBy] || 'Chỉ tiêu', 'Số lượt cân', 'Số biển số xe', 'Tổng KL (kg)', 'Tổng KL (tấn)', 'Tỷ trọng (%)', 'Bình quân (tấn/xe)']);
  hRow1.height = 26;
  hRow1.font = { name: 'Arial', size: 10, bold: true, color:{ argb: 'FFFFFFFF' } };
  hRow1.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  });

  agg.list.forEach((item, idx) => {
    const r = ws1.addRow([
      idx + 1,
      item.key,
      item.n,
      item.soXe,
      item.kg,
      item.tan,
      item.pct / 100,
      item.avgTan
    ]);
    r.height = 20;
    r.font = { name: 'Arial', size: 10 };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
    r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

    r.getCell(3).numFmt = '#,##0';
    r.getCell(4).numFmt = '#,##0';
    r.getCell(5).numFmt = '#,##0';
    r.getCell(6).numFmt = '#,##0.00';
    r.getCell(7).numFmt = '0.0%';
    r.getCell(8).numFmt = '#,##0.00';
    r.eachCell(cell => { cell.border = thinBorder; });
  });

  const totRow1 = ws1.addRow([
    '', 'TỔNG CỘNG', agg.grandXe, agg.uniqueXe, agg.grandKg, agg.grandTan, 1.0, agg.avgTan
  ]);
  totRow1.height = 24;
  totRow1.font = { name: 'Arial', size: 10, bold: true };
  totRow1.eachCell(cell => {
    cell.border = thinBorder;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });
  totRow1.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
  totRow1.getCell(3).numFmt = '#,##0';
  totRow1.getCell(4).numFmt = '#,##0';
  totRow1.getCell(5).numFmt = '#,##0';
  totRow1.getCell(6).numFmt = '#,##0.00';
  totRow1.getCell(7).numFmt = '0.0%';
  totRow1.getCell(8).numFmt = '#,##0.00';

  ws1.columns = [
    { width: 7 }, { width: 34 }, { width: 14 }, { width: 14 },
    { width: 18 }, { width: 16 }, { width: 14 }, { width: 18 }
  ];

  // ----- SHEET 2: BẢNG KÊ CHI TIẾT TỪNG PHIẾU CÂN -----
  const ws2 = wb.addWorksheet('Chi_Tiet_Phieu_Can', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 }
  });

  ws2.addRow([cty.ten.toUpperCase()]);
  ws2.addRow([cty.diaChi + ' · MST: ' + cty.mst]);
  ws2.addRow(['BẢNG KÊ CHI TIẾT CÁC LƯỢT XE CÂN HÀNG']);
  ws2.addRow([timeDesc + ` · Tổng số: ${rows.length.toLocaleString('vi-VN')} phiếu cân`]);
  ws2.addRow([]);

  ws2.getRow(1).font = { name: 'Arial', size: 11, bold: true };
  ws2.getRow(3).font = { name: 'Arial', size: 14, bold: true, color:{ argb: 'FF1E3A8A' } };

  const detailCols = [
    'STT', 'Trạm', 'Số phiếu', 'Ngày ghi sổ', 'Ngày cân 1', 'Ngày cân 2', 'Giờ cân',
    'Biển số', 'Cân lần 1 (kg)', 'Cân lần 2 (kg)', 'KL hàng (kg)', 'KL hàng (tấn)',
    'Kiểu cân', 'Loại hàng', 'Khách hàng', 'Ghi vào kho', 'Ghi chú'
  ];
  const hRow2 = ws2.addRow(detailCols);
  hRow2.height = 26;
  hRow2.font = { name: 'Arial', size: 10, bold: true, color:{ argb: 'FFFFFFFF' } };
  hRow2.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  });

  rows.forEach((t, idx) => {
    const gioStr = t.gio1 ? `${t.gio1}${t.gio2 ? '–' + t.gio2 : ''}` : (t.gio2 || '');
    const destStr = t.boQua ? 'Bỏ qua (Không ghi kho)' : (canDest(t) || t.khoHang || '—');
    const r = ws2.addRow([
      idx + 1,
      t.tram || '',
      t.soPhieu || '',
      t.ngay || '',
      t.ngay1 || '',
      t.ngay2 || '',
      gioStr,
      t.bienSo || '',
      t.can1 || '',
      t.can2 || '',
      t.kl || 0,
      (t.kl || 0) / 1000,
      t.kieuCan || t.nhom || '',
      t.loaiHang || '',
      t.khachHang || '',
      destStr,
      t.ghiChu || ''
    ]);
    r.height = 19;
    r.font = { name: 'Arial', size: 9.5 };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };

    r.getCell(9).numFmt = '#,##0';
    r.getCell(10).numFmt = '#,##0';
    r.getCell(11).numFmt = '#,##0';
    r.getCell(12).numFmt = '#,##0.00';

    r.eachCell(cell => { cell.border = thinBorder; });
  });

  const totRow2 = ws2.addRow([
    '', '', 'TỔNG CỘNG', '', '', '', '', `${rows.length} xe`, agg.grandCan1, agg.grandCan2, agg.grandKg, agg.grandTan, '', '', '', '', ''
  ]);
  totRow2.height = 24;
  totRow2.font = { name: 'Arial', size: 10, bold: true };
  totRow2.eachCell(cell => {
    cell.border = thinBorder;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });
  totRow2.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
  totRow2.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
  totRow2.getCell(9).numFmt = '#,##0';
  totRow2.getCell(10).numFmt = '#,##0';
  totRow2.getCell(11).numFmt = '#,##0';
  totRow2.getCell(12).numFmt = '#,##0.00';

  ws2.columns = [
    { width: 6 }, { width: 14 }, { width: 13 }, { width: 13 },
    { width: 13 }, { width: 13 }, { width: 12 }, { width: 14 },
    { width: 14 }, { width: 14 }, { width: 16 }, { width: 15 },
    { width: 16 }, { width: 16 }, { width: 22 }, { width: 24 }, { width: 20 }
  ];

  const fname = `Tong_Hop_Can_Hang_${todayISO()}.xlsx`;
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(a.href); }, 100);
  toast(`Đã xuất bảng tổng hợp & chi tiết cân hàng: ${fname}`);
}

VIEWS['bc-can-hang'] = {
  html() {
    const rows = bccGetFilteredRows();
    const agg = bccAggregateData(rows, BCC.groupBy);

    const allCan = S.canXe || [];
    const trams = [...new Set(allCan.map(t => t.tram).filter(Boolean))].sort();
    const nhoms = [...new Set(allCan.map(t => t.nhom || t.kieuCan).filter(Boolean))].sort();
    const loais = [...new Set(allCan.map(t => t.loaiHang).filter(Boolean))].sort();
    const khachs = [...new Set(allCan.map(t => t.khachHang).filter(Boolean))].sort();
    const khos = [...new Set(S.danhMuc.kho.filter(k => k.active).map(k => k.ma))].sort();

    // KPI Cards
    const kpiHtml = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px">
      <div style="background:var(--bg-card,#fff);border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:12px 16px;box-shadow:0 1px 2px rgba(0,0,0,0.03)">
        <div class="muted" style="font-size:12px;font-weight:600;text-transform:uppercase;margin-bottom:4px">Tổng lượt cân</div>
        <div style="font-size:22px;font-weight:700;color:var(--text,#0f172a)">${agg.grandXe.toLocaleString('vi-VN')} <span style="font-size:13px;font-weight:normal;color:var(--muted,#64748b)">lượt</span></div>
        <div class="muted" style="font-size:11.5px;margin-top:2px">Biển số riêng: <b>${agg.uniqueXe}</b> xe</div>
      </div>
      <div style="background:var(--bg-card,#fff);border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:12px 16px;box-shadow:0 1px 2px rgba(0,0,0,0.03);border-left:4px solid var(--pri)">
        <div class="muted" style="font-size:12px;font-weight:600;text-transform:uppercase;margin-bottom:4px">Tổng KL hàng</div>
        <div style="font-size:22px;font-weight:700;color:var(--info)">${agg.grandTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span style="font-size:13px;font-weight:normal">tấn</span></div>
        <div class="muted" style="font-size:11.5px;margin-top:2px">Bằng: <b>${agg.grandKg.toLocaleString('vi-VN')}</b> kg</div>
      </div>
      <div style="background:var(--bg-card,#fff);border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:12px 16px;box-shadow:0 1px 2px rgba(0,0,0,0.03);border-left:4px solid var(--pos)">
        <div class="muted" style="font-size:12px;font-weight:600;text-transform:uppercase;margin-bottom:4px">Bình quân / lượt xe</div>
        <div style="font-size:22px;font-weight:700;color:var(--pos)">${agg.avgTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span style="font-size:13px;font-weight:normal">tấn/xe</span></div>
        <div class="muted" style="font-size:11.5px;margin-top:2px">Bình quân: <b>${agg.avgKg.toLocaleString('vi-VN')}</b> kg</div>
      </div>
      <div style="background:var(--bg-card,#fff);border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:12px 16px;box-shadow:0 1px 2px rgba(0,0,0,0.03)">
        <div class="muted" style="font-size:12px;font-weight:600;text-transform:uppercase;margin-bottom:4px">Tổng Cân 1 (Xe + Hàng)</div>
        <div style="font-size:20px;font-weight:700;color:var(--text,#334155)">${(agg.grandCan1 / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span style="font-size:12.5px;font-weight:normal">tấn</span></div>
        <div class="muted" style="font-size:11.5px;margin-top:2px">Cân 2 (Tự trọng): <b>${(agg.grandCan2 / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b> tấn</div>
      </div>
    </div>`;

    // Thanh điều hướng chế độ xem (Tổng hợp gom nhóm vs Chi tiết từng xe)
    const viewSwitchHtml = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <div style="display:inline-flex;border:1px solid var(--border,#cbd5e1);border-radius:6px;background:var(--head);padding:2px">
        <button class="btn sm ${BCC.viewMode === 'tonghop' ? 'pri' : ''}" id="bcc_vm_tonghop" style="border:none;border-radius:4px;padding:5px 12px;font-weight:600">📊 Bảng tổng hợp gom nhóm</button>
        <button class="btn sm ${BCC.viewMode === 'chitiet' ? 'pri' : ''}" id="bcc_vm_chitiet" style="border:none;border-radius:4px;padding:5px 12px;font-weight:600">📋 Bảng chi tiết từng phiếu (${rows.length})</button>
      </div>

      ${BCC.viewMode === 'tonghop' ? `
      <div style="display:flex;align-items:center;gap:6px">
        <span class="muted" style="font-size:13px;font-weight:600">Gom nhóm theo:</span>
        <select id="bcc_group_by" style="padding:5px 10px;border-radius:6px;border:1px solid var(--border,#cbd5e1);font-weight:600">
          <option value="ngay" ${BCC.groupBy === 'ngay' ? 'selected' : ''}>Theo ngày cân lần 1</option>
          <option value="khachHang" ${BCC.groupBy === 'khachHang' ? 'selected' : ''}>Theo Khách hàng / Đối tác</option>
          <option value="loaiHang" ${BCC.groupBy === 'loaiHang' ? 'selected' : ''}>Theo Loại hàng</option>
          <option value="tram" ${BCC.groupBy === 'tram' ? 'selected' : ''}>Theo Trạm cân</option>
          <option value="bienSo" ${BCC.groupBy === 'bienSo' ? 'selected' : ''}>Theo Biển số xe</option>
          <option value="kieuCan" ${BCC.groupBy === 'kieuCan' ? 'selected' : ''}>Theo Kiểu cân</option>
          <option value="khoHang" ${BCC.groupBy === 'khoHang' ? 'selected' : ''}>Theo Kho nhận / Ghi vào kho</option>
        </select>
      </div>` : ''}

      <div style="display:flex;gap:8px">
        <button class="btn sm" id="bcc_btn_excel" title="Xuất toàn bộ bảng tổng hợp và chi tiết ra file Excel chuyên nghiệp">📥 Xuất Excel</button>
        <button class="btn sm" id="bcc_btn_print" title="In báo cáo chuẩn A4 khổ ngang">🖨️ In / PDF</button>
      </div>
    </div>`;

    // Bảng dữ liệu theo chế độ
    let tableHtml = '';
    if (BCC.viewMode === 'tonghop') {
      const rowsHtml = agg.list.map((item, idx) => {
        return `<tr>
          <td style="text-align:center">${idx + 1}</td>
          <td><b>${esc(item.key)}</b></td>
          <td class="num">${item.n.toLocaleString('vi-VN')}</td>
          <td class="num">${item.soXe.toLocaleString('vi-VN')}</td>
          <td class="num font-semibold">${item.kg.toLocaleString('vi-VN')}</td>
          <td class="num font-semibold" style="color:var(--info)">${item.tan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          <td class="num" style="min-width:140px">
            <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px">
              <div style="flex:1;height:8px;background:var(--line);border-radius:4px;overflow:hidden;max-width:80px">
                <div style="width:${item.pct.toFixed(1)}%;height:100%;background:var(--pri);border-radius:4px"></div>
              </div>
              <span style="font-weight:600;font-size:12px;min-width:40px">${item.pct.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span>
            </div>
          </td>
          <td class="num">${item.avgTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>`;
      }).join('');

      tableHtml = `
      <div class="tw" style="max-height:60vh;overflow:auto">
        <table class="g compact nostick">
          <thead>
            <tr>
              <th style="width:50px;text-align:center">STT</th>
              <th>${esc(BCC_GROUP_LABELS[BCC.groupBy] || 'Chỉ tiêu')}</th>
              <th class="num">Lượt cân</th>
              <th class="num">Số xe</th>
              <th class="num">Tổng KL (kg)</th>
              <th class="num" style="color:var(--info)">Tổng KL (tấn)</th>
              <th class="num" style="text-align:center">Tỷ trọng (%)</th>
              <th class="num">BQ (tấn/xe)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px">Không tìm thấy lượt cân nào khớp với bộ lọc.</td></tr>'}
          </tbody>
          <tfoot>
            <tr style="font-weight:bold;background:var(--bg-subtle,#f1f5f9)">
              <td colspan="2" style="text-align:center">TỔNG CỘNG</td>
              <td class="num">${agg.grandXe.toLocaleString('vi-VN')}</td>
              <td class="num">${agg.uniqueXe.toLocaleString('vi-VN')}</td>
              <td class="num font-semibold">${agg.grandKg.toLocaleString('vi-VN')}</td>
              <td class="num font-semibold" style="color:var(--info)">${agg.grandTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="num" style="text-align:center">100,0%</td>
              <td class="num">${agg.avgTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
          </tfoot>
        </table>
      </div>`;
    } else {
      // Chế độ chi tiết từng xe
      const detailRowsHtml = rows.map((t, idx) => {
        const destStr = t.boQua ? '<span class="muted" style="color:var(--neg)">Bỏ qua</span>' : (canDest(t) || t.khoHang || '—');
        const gioStr = t.gio1 ? `${t.gio1}${t.gio2 ? '–' + t.gio2 : ''}` : (t.gio2 || '—');
        return `<tr>
          <td style="text-align:center">${idx + 1}</td>
          <td>${esc(t.tram || '—')}</td>
          <td><b>${esc(t.soPhieu || '—')}</b>${t.soPhieuGoc ? ` <span class="muted" style="font-size:11px">(gốc ${esc(t.soPhieuGoc)})</span>` : ''}</td>
          <td style="text-align:center">${t.ngay || '—'}</td>
          <td style="text-align:center">${t.ngay1 || '—'}</td>
          <td style="text-align:center">${t.ngay2 || '—'}</td>
          <td style="text-align:center">${esc(gioStr)}</td>
          <td><b>${esc(t.bienSo || '—')}</b></td>
          <td class="num">${t.can1 ? t.can1.toLocaleString('vi-VN') : '—'}</td>
          <td class="num">${t.can2 ? t.can2.toLocaleString('vi-VN') : '—'}</td>
          <td class="num font-semibold">${t.kl ? t.kl.toLocaleString('vi-VN') : '—'}</td>
          <td class="num font-semibold" style="color:var(--info)">${t.kl ? (t.kl / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}</td>
          <td>${esc(t.kieuCan || t.nhom || '—')}</td>
          <td>${esc(t.loaiHang || '—')}</td>
          <td>${esc(t.khachHang || '—')}</td>
          <td>${destStr}</td>
          <td class="muted" style="font-size:12px">${esc(t.ghiChu || '')}</td>
        </tr>`;
      }).join('');

      tableHtml = `
      <div class="tw" style="max-height:60vh;overflow:auto">
        <table class="g compact nostick">
          <thead>
            <tr>
              <th style="width:45px;text-align:center">STT</th>
              <th>Trạm</th>
              <th>Số phiếu</th>
              <th>Ngày ghi sổ</th>
              <th>Ngày cân 1</th>
              <th>Ngày cân 2</th>
              <th>Giờ cân</th>
              <th>Biển số</th>
              <th class="num">Cân 1 (kg)</th>
              <th class="num">Cân 2 (kg)</th>
              <th class="num">KL hàng (kg)</th>
              <th class="num" style="color:var(--info)">KL hàng (tấn)</th>
              <th>Kiểu cân</th>
              <th>Loại hàng</th>
              <th>Khách hàng</th>
              <th>Ghi vào kho</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            ${detailRowsHtml || '<tr><td colspan="17" class="muted" style="text-align:center;padding:24px">Không tìm thấy phiếu cân nào thỏa mãn bộ lọc.</td></tr>'}
          </tbody>
          <tfoot>
            <tr style="font-weight:bold;background:var(--bg-subtle,#f1f5f9)">
              <td colspan="8" style="text-align:center">TỔNG CỘNG (${rows.length.toLocaleString('vi-VN')} PHIẾU)</td>
              <td class="num">${agg.grandCan1 ? agg.grandCan1.toLocaleString('vi-VN') : '—'}</td>
              <td class="num">${agg.grandCan2 ? agg.grandCan2.toLocaleString('vi-VN') : '—'}</td>
              <td class="num font-semibold">${agg.grandKg.toLocaleString('vi-VN')}</td>
              <td class="num font-semibold" style="color:var(--info)">${agg.grandTan.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td colspan="5"></td>
            </tr>
          </tfoot>
        </table>
      </div>`;
    }

    return `
    ${sfTopBar('bc-can-hang')}
    <div class="panel">
      <header style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h2>Báo cáo tổng hợp cân hàng</h2>
          <span class="hint">Bảng tổng hợp & chi tiết các lượt cân xe, phân tích khối lượng, khách hàng, mặt hàng và trạm cân.</span>
        </div>
        <div style="display:flex;gap:8px">
          <a href="#phieu-can" class="btn sm" title="Chuyển sang màn hình Nhập & Quản lý phiếu cân">⚖️ Đi đến Phiếu cân</a>
        </div>
      </header>

      <!-- THANH BỘ LỌC THÔNG MINH -->
      <div class="bar-f" style="flex-wrap:wrap;gap:8px;padding:12px 14px;background:var(--bg-card,#fff);border:1px solid var(--border,#e2e8f0);border-radius:8px;margin-bottom:14px">
        <input type="search" id="bcc_q" placeholder="Biển số, số phiếu, khách hàng, ghi chú…" value="${esc(BCC.q)}" style="min-width:220px;flex:1">

        <select id="bcc_tram" style="max-width:150px">
          <option value="">— Mọi trạm cân —</option>
          ${trams.map(tr => `<option value="${esc(tr)}" ${tr === BCC.tram ? 'selected' : ''}>${esc(tr)}</option>`).join('')}
        </select>

        <select id="bcc_nhom" style="max-width:150px">
          <option value="">— Mọi kiểu cân —</option>
          ${nhoms.map(nh => `<option value="${esc(nh)}" ${nh === BCC.nhom ? 'selected' : ''}>${esc(nh)}</option>`).join('')}
        </select>

        <select id="bcc_loai" style="max-width:150px">
          <option value="">— Mọi loại hàng —</option>
          ${loais.map(lh => `<option value="${esc(lh)}" ${lh === BCC.loaiHang ? 'selected' : ''}>${esc(lh)}</option>`).join('')}
        </select>

        <select id="bcc_kh" style="max-width:170px">
          <option value="">— Mọi khách hàng —</option>
          ${khachs.map(kh => `<option value="${esc(kh)}" ${kh === BCC.khachHang ? 'selected' : ''}>${esc(kh)}</option>`).join('')}
        </select>

        <select id="bcc_kho" style="max-width:160px">
          <option value="">— Mọi kho nhận —</option>
          ${khos.map(k => `<option value="${esc(k)}" ${k === BCC.khoHang ? 'selected' : ''}>${esc(k)}</option>`).join('')}
          <option value="__BO_QUA__" ${BCC.khoHang === '__BO_QUA__' ? 'selected' : ''}>Bỏ qua (Không ghi kho)</option>
        </select>

        <label style="display:flex;align-items:center;gap:4px;font-size:12.5px">
          Từ ngày cân <input type="date" id="bcc_from" value="${BCC.from}" style="padding:4px 8px;border-radius:4px;border:1px solid var(--border,#cbd5e1)">
        </label>
        <label style="display:flex;align-items:center;gap:4px;font-size:12.5px">
          đến <input type="date" id="bcc_to" value="${BCC.to}" style="padding:4px 8px;border-radius:4px;border:1px solid var(--border,#cbd5e1)">
        </label>

        <input inputmode="decimal" id="bcc_minkg" placeholder="Min kg" value="${esc(BCC.minKg)}" style="width:90px" title="Khối lượng hàng tối thiểu (kg)">
        <input inputmode="decimal" id="bcc_maxkg" placeholder="Max kg" value="${esc(BCC.maxKg)}" style="width:90px" title="Khối lượng hàng tối đa (kg)">

        <button class="btn sm" id="bcc_btn_reset" title="Đặt lại tất cả các điều kiện lọc về mặc định">Đặt lại lọc</button>
      </div>

      <!-- THẺ CHỈ SỐ TỔNG HỢP (KPIs) -->
      ${kpiHtml}

      <!-- THANH CHUYỂN CHẾ ĐỘ XEM & XUẤT -->
      ${viewSwitchHtml}

      <!-- BẢNG SỐ LIỆU -->
      ${tableHtml}
    </div>`;
  },

  bind() {
    sfBind('bc-can-hang');

    const updateFilter = () => {
      const qEl = document.querySelector('#bcc_q');
      if (qEl) BCC.q = qEl.value.trim();
      const tramEl = document.querySelector('#bcc_tram');
      if (tramEl) BCC.tram = tramEl.value;
      const nhomEl = document.querySelector('#bcc_nhom');
      if (nhomEl) BCC.nhom = nhomEl.value;
      const loaiEl = document.querySelector('#bcc_loai');
      if (loaiEl) BCC.loaiHang = loaiEl.value;
      const khEl = document.querySelector('#bcc_kh');
      if (khEl) BCC.khachHang = khEl.value;
      const khoEl = document.querySelector('#bcc_kho');
      if (khoEl) BCC.khoHang = khoEl.value;
      const fromEl = document.querySelector('#bcc_from');
      if (fromEl) BCC.from = fromEl.value;
      const toEl = document.querySelector('#bcc_to');
      if (toEl) BCC.to = toEl.value;
      const minEl = document.querySelector('#bcc_minkg');
      if (minEl) BCC.minKg = minEl.value;
      const maxEl = document.querySelector('#bcc_maxkg');
      if (maxEl) BCC.maxKg = maxEl.value;
      render();
    };

    ['#bcc_tram', '#bcc_nhom', '#bcc_loai', '#bcc_kh', '#bcc_kho', '#bcc_from', '#bcc_to'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) el.onchange = updateFilter;
    });

    const qEl = document.querySelector('#bcc_q');
    if (qEl) {
      let qTimer = null;
      qEl.oninput = () => {
        clearTimeout(qTimer);
        qTimer = setTimeout(updateFilter, 250);
      };
    }

    ['#bcc_minkg', '#bcc_maxkg'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) {
        el.onchange = updateFilter;
      }
    });

    const btnReset = document.querySelector('#bcc_btn_reset');
    if (btnReset) {
      btnReset.onclick = () => {
        BCC.q = '';
        BCC.from = '';
        BCC.to = '';
        BCC.tram = '';
        BCC.nhom = '';
        BCC.loaiHang = '';
        BCC.khachHang = '';
        BCC.khoHang = '';
        BCC.minKg = '';
        BCC.maxKg = '';
        render();
        toast('Đã đặt lại bộ lọc báo cáo.');
      };
    }

    const btnVmTongHop = document.querySelector('#bcc_vm_tonghop');
    if (btnVmTongHop) {
      btnVmTongHop.onclick = () => {
        BCC.viewMode = 'tonghop';
        render();
      };
    }

    const btnVmChiTiet = document.querySelector('#bcc_vm_chitiet');
    if (btnVmChiTiet) {
      btnVmChiTiet.onclick = () => {
        BCC.viewMode = 'chitiet';
        render();
      };
    }

    const selGroupBy = document.querySelector('#bcc_group_by');
    if (selGroupBy) {
      selGroupBy.onchange = e => {
        BCC.groupBy = e.target.value;
        render();
      };
    }

    const btnExcel = document.querySelector('#bcc_btn_excel');
    if (btnExcel) {
      btnExcel.onclick = () => bccExportExcel();
    }

    const btnPrint = document.querySelector('#bcc_btn_print');
    if (btnPrint) {
      btnPrint.onclick = () => window.print();
    }
  }
};
