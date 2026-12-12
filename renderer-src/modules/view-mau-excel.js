// Mô-đun: view-mau-excel. Build ghép vào app.js tại dấu «MODULE:view-mau-excel».
// ================= CÀI ĐẶT → MẪU NHẬP EXCEL PHIẾU CÂN =================

let ME_STATE = {
  editingId: null, // null nếu đang tạo mới, hoặc id mẫu đang sửa
  wb: null,        // file Excel mẫu giữ trong bộ nhớ (không lưu DB)
  fileName: '',
  sheets: [],
  selectedSheet: '',
  headerRow: 1,
  isTwoRowHeader: false,
  fallbackUnit: 'kg',
  headers: [],     // danh sách tiêu đề cột đọc được từ file mẫu
  sampleRows: [],
  mapping: {},     // canonicalField -> headerName
  testResult: null // kết quả đọc thử từ E.parseCanWithTemplate
};

function getCanTemplates() {
  if (!Array.isArray(S.canTemplates)) S.canTemplates = [];
  return S.canTemplates;
}

function getDefaultCanTemplateId() {
  return S.canDefaultTemplate || 'auto';
}

function getDefaultCanTemplate() {
  const defId = getDefaultCanTemplateId();
  if (defId === 'auto') return { id: 'auto', name: 'Tự nhận diện (Mặc định hệ thống)' };
  const t = getCanTemplates().find(x => x.id === defId);
  return t || { id: 'auto', name: 'Tự nhận diện (Mặc định hệ thống)' };
}

function resetMeEditor() {
  ME_STATE = {
    editingId: null,
    wb: null,
    fileName: '',
    sheets: [],
    selectedSheet: '',
    headerRow: 1,
    isTwoRowHeader: false,
    fallbackUnit: 'kg',
    headers: [],
    colDetails: [],
    sampleRows: [],
    mapping: {},
    testResult: null
  };
}

function loadTemplateToEdit(tplId) {
  const tpl = getCanTemplates().find(t => t.id === tplId);
  if (!tpl) return;
  ME_STATE.editingId = tpl.id;
  ME_STATE.headerRow = tpl.headerRow || 1;
  ME_STATE.isTwoRowHeader = !!tpl.isTwoRowHeader;
  ME_STATE.fallbackUnit = tpl.fallbackUnit || 'kg';
  ME_STATE.selectedSheet = tpl.sheetName || '';
  ME_STATE.mapping = Object.assign({}, tpl.mapping || {});
  ME_STATE.testResult = null;
  // File mẫu giữ trên máy người dùng nên khi sửa lại, người dùng chọn lại file nếu muốn đọc thử
}

function mauExcelPanelHtml() {
  const templates = getCanTemplates();
  const defId = getDefaultCanTemplateId();
  const defTpl = getDefaultCanTemplate();

  const tplRows = templates.map(t => {
    const isDef = t.id === defId;
    const mappedCount = Object.values(t.mapping || {}).filter(Boolean).length;
    return `<tr>
      <td><b>${esc(t.name)}</b>${isDef ? ' <span class="badge" style="background:var(--pri);color:var(--on-pri,#fff);padding:2px 7px;border-radius:4px;font-size:11px;font-weight:600">Đang dùng mặc định</span>' : ''}</td>
      <td>Dòng ${t.headerRow || 1}${t.isTwoRowHeader ? ' (2 dòng)' : ''}</td>
      <td>${esc(t.fallbackUnit || 'kg')}</td>
      <td>${mappedCount} trường</td>
      <td class="muted" style="font-size:12px">${esc(t.updatedAt || '—')}</td>
      <td style="white-space:nowrap;text-align:right">
        <button class="btn sm me-btn-dl-tpl" data-id="${esc(t.id)}" title="Tải file Excel mẫu theo cấu trúc của mẫu này">📥 Tải file mẫu</button>
        ${!isDef ? `<button class="btn sm me-btn-setdef" data-id="${esc(t.id)}">Đặt mặc định</button> ` : ''}
        <button class="btn sm me-btn-edit" data-id="${esc(t.id)}">Sửa</button>
        <button class="btn sm me-btn-clone" data-id="${esc(t.id)}">Sao chép</button>
        <button class="btn sm danger me-btn-del" data-id="${esc(t.id)}">Xóa</button>
      </td>
    </tr>`;
  }).join('');

  const isEditing = !!ME_STATE.editingId;
  const curTpl = isEditing ? templates.find(t => t.id === ME_STATE.editingId) : null;
  const formTitle = isEditing ? `Sửa mẫu: ${esc(curTpl ? curTpl.name : '')}` : 'Tạo cấu hình mẫu mới';

  // HTML cho bảng ghép cột
  const fields = E.CANONICAL_CAN_FIELDS || [
    { key: 'tram', label: 'Trạm', required: false, note: 'Trạm cân (nếu để trống lấy theo trạm đang chọn lúc nhập)' },
    { key: 'soPhieu', label: 'Số phiếu', required: false, note: 'Giữ nguyên số 0 đầu mã phiếu' },
    { key: 'ngayGhiSo', label: 'Ngày ghi sổ', required: false, note: 'Tùy chọn. Nếu trống tự lấy Ngày cân 2 (hoặc Ngày cân 1)' },
    { key: 'ngay1', label: 'Ngày cân 1', required: true, note: 'Bắt buộc (hoặc Ngày cân chung)' },
    { key: 'ngay2', label: 'Ngày cân 2', required: false, note: 'Tùy chọn (ngày xe ra / cân lần 2)' },
    { key: 'gio', label: 'Giờ cân', required: false, note: 'Tùy chọn (giờ cân 1 hoặc giờ cân 2)' },
    { key: 'bienSo', label: 'Biển số', required: true, note: 'Bắt buộc' },
    { key: 'can1', label: 'Cân lần 1', required: false, note: 'Tổng trọng lượng xe (tự tính KL nếu có Cân 2)' },
    { key: 'can2', label: 'Cân lần 2', required: false, note: 'Tự trọng xe (tự tính KL nếu có Cân 1)' },
    { key: 'kl', label: 'KL hàng (kg)', required: false, note: 'Bắt buộc có KL hoặc cả Cân 1 + Cân 2' },
    { key: 'kieuCan', label: 'Kiểu cân', required: false, note: 'Phân loại cân (cân nhập, cân xuất...)' },
    { key: 'loaiHang', label: 'Loại hàng', required: false, note: 'Mặt hàng (Dăm keo, vỏ keo...)' },
    { key: 'khoHang', label: 'Ghi vào kho', required: false, note: 'Kho nhận / kho xuất thực tế' },
    { key: 'khachHang', label: 'Khách hàng', required: false, note: 'Đối tác / Khách hàng / Nhà cung cấp' },
    { key: 'ghiChu', label: 'Ghi chú', required: false, note: 'Ghi chú thêm' },
    { key: 'donVi', label: 'Cột đơn vị', required: false, note: 'Nhận diện kg / tấn (nếu trống dùng đơn vị dự phòng)' }
  ];

  const headerOpts = ['<option value="">— (Không dùng) —</option>'].concat(
    ME_STATE.headers.map(h => `<option value="${esc(h)}">${esc(h)}</option>`)
  ).join('');

  const colDetails = ME_STATE.colDetails || [];
  const mappedTotalCount = Object.values(ME_STATE.mapping || {}).filter(Boolean).length;
  const mappingRows = fields.map(f => {
    const curVal = ME_STATE.mapping[f.key] || '';
    let selHtml = `<select class="me-col-sel" data-field="${esc(f.key)}" style="width:100%;max-width:320px;padding:6px 10px;border-radius:6px;border:1px solid ${curVal ? 'var(--pri)' : 'var(--border,#cbd5e1)'};background:${curVal ? 'var(--pri-bg)' : 'var(--bg-card,#fff)'};font-weight:${curVal ? '600' : 'normal'};color:var(--text,#1e293b)">
      <option value="">— (Không dùng) —</option>`;
    if (colDetails.length) {
      colDetails.forEach(cd => {
        selHtml += `<option value="${esc(cd.header)}" ${cd.header === curVal ? 'selected' : ''}>${esc(cd.display)}</option>`;
      });
    } else if (ME_STATE.headers.length) {
      ME_STATE.headers.forEach(h => {
        selHtml += `<option value="${esc(h)}" ${h === curVal ? 'selected' : ''}>${esc(h)}</option>`;
      });
    } else if (curVal) {
      selHtml += `<option value="${esc(curVal)}" selected>${esc(curVal)} (đã lưu)</option>`;
    }
    selHtml += `</select>`;

    const isReq = !!(f.req || f.required);
    const reqBadge = isReq ? '<span style="color:var(--neg);font-weight:700;margin-left:2px" title="Bắt buộc">*</span>' : '';
    const noteStyle = isReq ? 'style="font-size:12px;color:var(--neg);font-weight:500"' : 'class="muted" style="font-size:12px"';

    return `<tr style="${curVal ? 'background:rgba(59,130,246,0.03)' : ''}">
      <td style="padding:8px 10px;vertical-align:middle"><b>${esc(f.label)}</b> ${reqBadge}</td>
      <td style="padding:8px 10px;vertical-align:middle">${selHtml}</td>
      <td ${noteStyle} style="padding:8px 10px;vertical-align:middle">${esc(f.note)}</td>
    </tr>`;
  }).join('');

  // Đọc thử kết quả
  let testHtml = '';
  if (ME_STATE.testResult) {
    const tr = ME_STATE.testResult;
    if (!tr.ok) {
      testHtml = `<div class="msg err"><b>Không đọc được:</b> ${esc(tr.error)}</div>`;
    } else {
      const diffStr = tr.declaredTotalKg != null
        ? (tr.diffTotalKg === 0 ? '<b style="color:var(--ok,#16a34a)">Khớp hoàn toàn (0 kg)</b>' : `<b class="neg">${tr.diffTotalKg > 0 ? '+' : ''}${tr.diffTotalKg.toLocaleString()} kg</b>`)
        : '<span class="muted">File không có dòng tổng công bố</span>';

      testHtml = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px">
        <div style="background:var(--bg-card,#f8fafc);padding:10px 14px;border:1px solid var(--border,#e2e8f0);border-radius:6px">
          <div class="muted" style="font-size:12px">Số phiếu hợp lệ</div>
          <div style="font-size:20px;font-weight:700">${tr.rows.length}</div>
        </div>
        <div style="background:var(--bg-card,#f8fafc);padding:10px 14px;border:1px solid var(--border,#e2e8f0);border-radius:6px">
          <div class="muted" style="font-size:12px">Tổng khối lượng</div>
          <div style="font-size:20px;font-weight:700">${(tr.totalKg / 1000).toFixed(2)} tấn</div>
          <div class="muted" style="font-size:11px">${tr.totalKg.toLocaleString()} kg</div>
        </div>
        <div style="background:var(--bg-card,#f8fafc);padding:10px 14px;border:1px solid var(--border,#e2e8f0);border-radius:6px">
          <div class="muted" style="font-size:12px">Tổng công bố trong file</div>
          <div style="font-size:15px;font-weight:600">${tr.declaredTotalKg != null ? (tr.declaredTotalKg / 1000).toFixed(2) + ' tấn' : '—'}</div>
          <div style="font-size:12px;margin-top:2px">Chênh lệch: ${diffStr}</div>
        </div>
        <div style="background:var(--bg-card,#f8fafc);padding:10px 14px;border:1px solid var(--border,#e2e8f0);border-radius:6px">
          <div class="muted" style="font-size:12px">Cảnh báo / Dòng bỏ qua</div>
          <div style="font-size:20px;font-weight:700;color:${tr.warnings.length ? 'var(--warn)' : 'inherit'}">${tr.warnings.length}</div>
        </div>
      </div>`;

      if (tr.warnings.length) {
        testHtml += `<details style="margin-bottom:12px"><summary style="cursor:pointer;color:var(--warn);font-weight:600">Xem ${tr.warnings.length} cảnh báo kèm số dòng Excel</summary>
          <div style="max-height:160px;overflow:auto;margin-top:6px;border:1px solid var(--border,#e2e8f0);border-radius:4px;padding:6px 10px;font-size:12.5px">
            ${tr.warnings.map(w => `<div style="padding:2px 0"><span class="badge" style="background:var(--warn-bg);color:var(--warn);padding:1px 5px;border-radius:3px">Dòng Excel ${w.excelRow}</span> ${esc(w.msg)}</div>`).join('')}
          </div>
        </details>`;
      }

      const previewRows = tr.rows.slice(0, 6);
      testHtml += `<div style="overflow:auto"><table class="g compact" style="font-size:12.5px">
        <thead>
          <tr>
            <th>Số phiếu</th><th>Biển số</th><th>Ngày cân</th><th>Giờ</th>
            <th class="num">Cân 1 (kg)</th><th class="num">Cân 2 (kg)</th><th class="num">KL hàng (kg)</th>
            <th>Kho</th><th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          ${previewRows.map(r => `<tr>
            <td><b>${esc(r.soPhieu)}</b></td>
            <td>${esc(r.bienSo)}</td>
            <td>${esc(r.ngay)}</td>
            <td>${esc(r.gio || '—')}</td>
            <td class="num">${r.can1 != null ? r.can1.toLocaleString() : '—'}</td>
            <td class="num">${r.can2 != null ? r.can2.toLocaleString() : '—'}</td>
            <td class="num"><b>${r.kl != null ? r.kl.toLocaleString() : '—'}</b></td>
            <td>${esc(r.kho || '—')}</td>
            <td>${esc(r.ghiChu || '—')}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
      ${tr.rows.length > 6 ? `<div class="muted" style="font-size:12px;margin-top:4px">Hiển thị 6 / ${tr.rows.length} phiếu đã chuẩn hóa.</div>` : ''}`;
    }
  }

  // Bảng soi trực tiếp các dòng đầu của file Excel mẫu
  let excelPreviewHtml = '';
  if (ME_STATE.wb && Array.isArray(ME_STATE.sampleRows) && ME_STATE.sampleRows.length) {
    const rawRows = ME_STATE.sampleRows;
    const currentHRow = ME_STATE.headerRow || 1;
    let maxColsPreview = 1;
    const limitRows = Math.min(rawRows.length, Math.max(16, currentHRow + 6));
    for (let i = 0; i < limitRows; i++) {
      if (rawRows[i] && rawRows[i].length > maxColsPreview) maxColsPreview = rawRows[i].length;
    }
    maxColsPreview = Math.min(maxColsPreview, 16);

    function getLetter(idx) {
      let s = '', t = idx;
      while (t >= 0) { s = String.fromCharCode((t % 26) + 65) + s; t = Math.floor(t / 26) - 1; }
      return s;
    }

    let thColsHtml = '';
    for (let c = 0; c < maxColsPreview; c++) {
      thColsHtml += `<th style="padding:6px 10px;text-align:center;border:1px solid var(--line3);background:var(--line);font-weight:700">Cột ${getLetter(c)}</th>`;
    }

    let trRowsHtml = '';
    for (let r = 0; r < limitRows; r++) {
      const rowNum = r + 1;
      const isHeader = rowNum === currentHRow;
      const isTwoRowSecond = ME_STATE.isTwoRowHeader && rowNum === currentHRow + 1;
      const rowData = rawRows[r] || [];

      let badgeHtml = '';
      let rowStyle = '';
      if (isHeader) {
        badgeHtml = `<span style="background:var(--pri);color:var(--on-pri,#fff);font-weight:700;padding:2px 8px;border-radius:4px;font-size:11px;display:inline-block">📌 DÒNG TIÊU ĐỀ</span>`;
        rowStyle = 'background:var(--pri-bg);font-weight:700;border:2px solid var(--pri);';
      } else if (isTwoRowSecond) {
        badgeHtml = `<span style="background:var(--pri-h);color:var(--on-pri,#fff);padding:2px 6px;border-radius:4px;font-size:11px;display:inline-block">📌 DÒNG TIÊU ĐỀ 2</span>`;
        rowStyle = 'background:var(--pri-bg);font-weight:600;';
      } else if (rowNum > currentHRow && rowNum <= currentHRow + 3) {
        badgeHtml = `<span style="color:var(--ink2);font-size:11px">Dữ liệu xe ${rowNum - currentHRow}</span>`;
        rowStyle = 'background:var(--panel);';
      } else {
        badgeHtml = `<button class="btn xs me-btn-pick-hrow" data-row="${rowNum}" style="font-size:11px;padding:2px 7px;cursor:pointer">Chọn dòng này</button>`;
        rowStyle = 'background:var(--panel);';
      }

      let cellsHtml = '';
      for (let c = 0; c < maxColsPreview; c++) {
        const val = rowData[c] != null ? String(rowData[c]).trim() : '';
        const cellStyle = isHeader ? 'background:var(--pri-bg);color:var(--pri-ink);font-weight:600;' : '';
        cellsHtml += `<td style="padding:5px 8px;border:1px solid var(--line);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${cellStyle}" title="${esc(val)}">${esc(val || '—')}</td>`;
      }

      trRowsHtml += `
      <tr class="me-preview-tr" data-row="${rowNum}" style="${rowStyle};cursor:pointer" title="Bấm để chọn dòng ${rowNum} làm dòng tiêu đề">
        <td style="padding:5px 8px;text-align:center;font-weight:700;border:1px solid var(--line);white-space:nowrap;background:var(--head)">
          Dòng ${rowNum}
        </td>
        <td style="padding:5px 8px;text-align:center;border:1px solid var(--line);white-space:nowrap">
          ${badgeHtml}
        </td>
        ${cellsHtml}
      </tr>`;
    }

    excelPreviewHtml = `
    <div style="margin-top:14px;border:1px solid var(--line3);border-radius:8px;background:var(--head);padding:12px;box-shadow:0 1px 3px rgba(0,0,0,0.05)">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <div style="font-size:13px;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:6px">
          <span>📋 Bảng soi các dòng thực tế trong file Excel (Sheet: <b style="color:var(--pri-ink)">${esc(ME_STATE.selectedSheet)}</b>)</span>
        </div>
        <div style="font-size:12px;color:var(--pri-ink);font-weight:600">
          💡 Mẹo: Bấm trực tiếp vào bất kỳ dòng nào bên dưới để chọn dòng đó làm Tiêu đề!
        </div>
      </div>
      <div style="max-height:280px;overflow:auto;background:var(--panel);border:1px solid var(--line3);border-radius:6px">
        <table class="g compact" style="font-size:12px;margin:0;width:100%;border-collapse:collapse">
          <thead>
            <tr style="position:sticky;top:0;z-index:3">
              <th style="padding:6px 10px;text-align:center;width:80px;border:1px solid var(--line3);background:var(--line3);color:var(--ink);font-weight:700">Dòng #</th>
              <th style="padding:6px 10px;text-align:center;width:130px;border:1px solid var(--line3);background:var(--line3);color:var(--ink);font-weight:700">Trạng thái / Chọn</th>
              ${thColsHtml}
            </tr>
          </thead>
          <tbody>
            ${trRowsHtml}
          </tbody>
        </table>
      </div>
      <div style="font-size:11.5px;color:var(--ink2);margin-top:6px;display:flex;justify-content:space-between">
        <span>Đang hiển thị các dòng đầu và ${maxColsPreview} cột đầu của file. Dòng được tô màu xanh 📌 là dòng tiêu đề đang được chọn.</span>
        <span>${rawRows.length} dòng tổng cộng trong Sheet</span>
      </div>
    </div>`;
  }

  // Khung xem nhanh tiêu đề của dòng đang chọn (Live Header Preview)
  let liveHeaderPreviewHtml = '';
  if (ME_STATE.wb) {
    const realHeaders = (ME_STATE.colDetails || []).filter(cd => cd.rawHeader && cd.rawHeader.trim());
    const curHRow = ME_STATE.headerRow || 1;
    if (realHeaders.length > 0) {
      liveHeaderPreviewHtml = `
      <div id="me_live_header_preview" style="margin-top:12px;padding:12px 14px;background:var(--pos-bg);border:1px solid color-mix(in srgb,var(--pos) 35%,transparent);border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,0.04)">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <div style="font-size:13px;font-weight:700;color:var(--pos);display:flex;align-items:center;gap:6px">
            <span>✅ Tiêu đề phát hiện tại Dòng ${curHRow} (${realHeaders.length} cột có chữ):</span>
          </div>
          <span style="font-size:12px;color:var(--pos);font-weight:600;background:var(--pos-bg);padding:2px 8px;border-radius:12px">✓ Đã xác định đúng dòng tiêu đề</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;max-height:140px;overflow-y:auto;padding:2px 0">
          ${realHeaders.map(cd => `
            <span style="display:inline-flex;align-items:center;gap:5px;background:var(--panel);border:1px solid color-mix(in srgb,var(--pos) 25%,transparent);color:var(--ink);padding:4px 9px;border-radius:6px;font-size:12px;box-shadow:0 1px 2px rgba(0,0,0,0.03)">
              <b style="color:var(--pri-ink)">Cột ${cd.letter}:</b>
              <span style="font-weight:700;color:var(--ink)">${esc(cd.rawHeader)}</span>
              ${cd.sampleStr ? `<span class="muted" style="font-size:11px;color:var(--ink2)" title="Dữ liệu mẫu xe">[VD: ${esc(cd.sampleStr.length > 22 ? cd.sampleStr.slice(0, 22) + '…' : cd.sampleStr)}]</span>` : ''}
            </span>
          `).join('')}
        </div>
      </div>`;
    } else {
      liveHeaderPreviewHtml = `
      <div id="me_live_header_preview" style="margin-top:12px;padding:12px 14px;background:var(--neg-bg);border:1px solid color-mix(in srgb,var(--neg) 30%,transparent);border-radius:8px">
        <div style="font-size:13px;font-weight:700;color:var(--neg);display:flex;align-items:center;gap:6px">
          <span>⚠️ Dòng ${curHRow} KHÔNG CÓ chữ tiêu đề nào (toàn bộ các ô trên dòng này đều trống)!</span>
        </div>
        <div style="font-size:12.5px;color:var(--neg);margin-top:4px">
          Dòng này không chứa tên cột. Hãy bấm nút <b>➕</b> để tăng dòng (hoặc <b>➖</b> để lùi dòng), hoặc bấm trực tiếp vào dòng có chữ trong <b>Bảng soi file Excel</b> ngay bên dưới.
        </div>
      </div>`;
    }
  } else {
    liveHeaderPreviewHtml = `
    <div id="me_live_header_preview" style="margin-top:12px;padding:9px 14px;background:var(--head);border:1px dashed var(--line3);border-radius:6px;font-size:12.5px;color:var(--ink2)">
      💡 Hãy bấm <b>"Chọn file Excel mẫu…"</b> ở trên để xem trực tiếp các dòng và cột tiêu đề.
    </div>`;
  }

  return `
  <div class="panel">
    <header>
      <h2>Mẫu nhập Excel phiếu cân</h2>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn sm" id="me_btn_download_sample" title="Tải file Excel mẫu chuẩn HAK để tham khảo hoặc dùng thử">📥 Tải file mẫu chuẩn</button>
        <button class="btn sm ${defId === 'auto' ? 'pri' : ''}" id="me_btn_auto_def">Tự nhận diện (Mặc định)</button>
        <button class="btn sm pri" id="me_btn_new">+ Tạo mẫu mới</button>
      </div>
    </header>
    <div class="pad">
      <div style="margin-bottom:14px;padding:10px 14px;background:var(--bg-subtle,#f1f5f9);border-radius:6px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div>
          <span>Đang dùng khi nhập phiếu cân: </span>
          <b>${esc(defTpl.name)}</b>
          ${defId === 'auto' ? ' <span class="muted">(hệ thống tự động phát hiện cột và đơn vị)</span>' : ''}
        </div>
        ${defId !== 'auto' ? `<button class="btn sm" id="me_btn_reset_auto">Chuyển về Tự nhận diện</button>` : ''}
      </div>

      <p class="muted" style="font-size:13px">
        Khi nhà cung cấp đổi mẫu phiếu cân (tiêu đề nằm ở dòng khác, đổi thứ tự cột, hoặc cách ghi đơn vị thay đổi),
        bạn có thể tạo mẫu để app luôn nhập đúng. Chỉ lưu cấu hình (tên mẫu, dòng tiêu đề, ghép cột, đơn vị); file mẫu luôn giữ trên máy bạn.
      </p>

      <div style="overflow:auto">
        <table class="g compact">
          <thead>
            <tr>
              <th>Tên mẫu cấu hình</th>
              <th>Dòng tiêu đề</th>
              <th>Đơn vị dự phòng</th>
              <th>Ghép cột</th>
              <th>Cập nhật lúc</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${tplRows || '<tr><td colspan="6" class="empty">Chưa có mẫu cấu hình riêng nào. Đang dùng chế độ "Tự nhận diện".</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="panel" id="me_editor_panel">
    <header>
      <h2>${formTitle}</h2>
      ${isEditing ? `<button class="btn sm" id="me_btn_cancel_edit">Đóng sửa</button>` : ''}
    </header>
    <div class="pad">
      <p class="hint">Thực hiện theo các bước theo thứ tự dưới đây để hoàn thiện mẫu:</p>

      <!-- BƯỚC 1: CHỌN FILE MẪU -->
      <div style="border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:14px;margin-bottom:16px;background:var(--bg-card,#fff)">
        <h3 style="margin-top:0;font-size:15px;display:flex;align-items:center;gap:8px">
          <span style="background:var(--pri,#0284c7);color:var(--on-pri,#fff);width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700">1</span>
          Bước 1: Chọn file mẫu & Dòng tiêu đề
        </h3>
        <p class="muted" style="font-size:12.5px">Mở file Excel phiếu cân mẫu từ máy để đọc cấu trúc cột. File được xử lý ngay trong app và không lưu lên cơ sở dữ liệu.</p>
        
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px;padding:8px 12px;background:var(--bg-subtle,#f8fafc);border:1px solid var(--border,#e2e8f0);border-radius:6px">
          <input type="file" id="me_file_input" accept=".xlsx,.xls" style="display:none">
          <button class="btn pri sm" id="me_btn_pick_file" style="font-weight:600">Chọn file Excel mẫu…</button>
          <button class="btn sm" id="me_btn_download_sample_b1" title="Tải file Excel mẫu chuẩn HAK (.xlsx) để tham khảo hoặc dùng thử">📥 Tải file mẫu chuẩn (.xlsx)</button>
          <span id="me_file_name_display" style="font-weight:600;padding:3px 8px;background:var(--bg-card,#fff);border:1px solid var(--border,#cbd5e1);border-radius:4px;font-size:12.5px">📄 ${esc(ME_STATE.fileName || 'Chưa chọn file mẫu')}</span>
          ${ME_STATE.wb ? `<span style="font-size:12px;color:var(--pos);font-weight:600">✓ Đã đọc ${ME_STATE.sheets.length} Sheet, phát hiện ${ME_STATE.headers.length} cột</span>` : ''}
        </div>

        <div class="form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end">
          <div>
            <label for="me_sheet_select">Chọn Sheet</label>
            <select id="me_sheet_select" style="width:100%" ${ME_STATE.sheets.length ? '' : 'disabled'}>
              ${ME_STATE.sheets.length ? ME_STATE.sheets.map(s => `<option value="${esc(s)}" ${s === ME_STATE.selectedSheet ? 'selected' : ''}>${esc(s)}</option>`).join('') : '<option>— Tự động lấy sheet đầu —</option>'}
            </select>
          </div>
          <div>
            <label for="me_header_row" style="display:flex;justify-content:space-between;align-items:center">
              <span>Dòng tiêu đề (Header row)</span>
              <span class="muted" style="font-size:11.5px;font-weight:normal">Bấm +/- hoặc gõ tay</span>
            </label>
            <div style="display:flex;align-items:center;gap:6px">
              <button type="button" class="btn sm" id="me_btn_hrow_dec" style="padding:6px 12px;font-weight:700;font-size:15px;line-height:1;min-width:38px" title="Giảm 1 dòng (Dòng trước)">➖</button>
              <input type="number" id="me_header_row" min="1" max="100" value="${ME_STATE.headerRow || 1}" style="width:80px;text-align:center;font-weight:700;font-size:15px;padding:5px 6px">
              <button type="button" class="btn sm" id="me_btn_hrow_inc" style="padding:6px 12px;font-weight:700;font-size:15px;line-height:1;min-width:38px" title="Tăng 1 dòng (Dòng sau)">➕</button>
            </div>
          </div>
          <div>
            <label for="me_fallback_unit">Đơn vị dự phòng</label>
            <select id="me_fallback_unit" style="width:100%">
              <option value="kg" ${ME_STATE.fallbackUnit === 'kg' ? 'selected' : ''}>kg (Kilôgam)</option>
              <option value="tấn" ${ME_STATE.fallbackUnit === 'tấn' ? 'selected' : ''}>tấn</option>
            </select>
          </div>
        </div>

        ${liveHeaderPreviewHtml}

        <div style="margin-top:10px">
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="checkbox" id="me_two_row_header" ${ME_STATE.isTwoRowHeader ? 'checked' : ''}>
            <span>Tiêu đề 2 dòng (gộp nội dung dòng N và dòng N+1)</span>
          </label>
        </div>

        <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="btn sm" id="me_btn_inspect" ${ME_STATE.wb ? '' : 'disabled'}>Đọc cấu trúc tiêu đề</button>
          <button class="btn sm" id="me_btn_autosuggest" ${ME_STATE.headers.length ? '' : 'disabled'} style="background:var(--warn-bg);border:1px solid color-mix(in srgb,var(--warn) 35%,transparent);color:var(--warn);font-weight:600">✨ Gợi ý ghép cột tự động</button>
        </div>

        ${excelPreviewHtml}
      </div>

      <!-- BƯỚC 2: GHÉP CỘT -->
      <div style="border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:14px;margin-bottom:16px;background:var(--bg-card,#fff)">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <h3 style="margin:0;font-size:15px;display:flex;align-items:center;gap:8px">
            <span style="background:var(--pri,#0284c7);color:var(--on-pri,#fff);width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700">2</span>
            Bước 2: Ghép cột
          </h3>
          <span style="font-size:12px;background:var(--pos-bg);color:var(--pos);border:1px solid color-mix(in srgb,var(--pos) 30%,transparent);padding:2px 8px;border-radius:12px;font-weight:600">
            ✓ Đã ghép ${mappedTotalCount} / ${fields.length} trường
          </span>
        </div>
        <p class="muted" style="font-size:12.5px;margin-top:0">Ghép các trường dữ liệu chuẩn với cột trong file Excel (theo đúng thứ tự bảng Phiếu cân). Yêu cầu tối thiểu: <b>Biển số</b>, <b>Ngày cân 1</b> (hoặc Ngày cân) và <b>KL hàng (kg)</b> (hoặc cả <b>Cân 1</b> và <b>Cân 2</b>).</p>

        <div style="overflow:auto">
          <table class="g compact">
            <thead>
              <tr>
                <th style="width:220px">Trường dữ liệu</th>
                <th style="width:280px">Cột trong file Excel mẫu</th>
                <th>Quy tắc & Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              ${mappingRows}
            </tbody>
          </table>
        </div>
      </div>

      <!-- BƯỚC 3: ĐỌC THỬ -->
      <div style="border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:14px;margin-bottom:16px;background:var(--bg-card,#fff)">
        <h3 style="margin-top:0;font-size:15px;display:flex;align-items:center;gap:8px">
          <span style="background:var(--pri,#0284c7);color:var(--on-pri,#fff);width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700">3</span>
          Bước 3: Đọc thử dữ liệu
        </h3>
        <p class="muted" style="font-size:12.5px">Kiểm tra kết quả chuẩn hóa dữ liệu, đối chiếu tổng kg và các cảnh báo dòng trước khi lưu mẫu.</p>

        <div style="margin-bottom:12px">
          <button class="btn pri sm" id="me_btn_test_read" ${ME_STATE.wb ? '' : 'disabled'}>Đọc thử dữ liệu từ file mẫu</button>
        </div>

        <div id="me_test_output">
          ${testHtml}
        </div>
      </div>

      <!-- BƯỚC 4 & 5: LƯU MẪU & ĐẶT MẶC ĐỊNH -->
      <div style="border:1px solid var(--border,#cbd5e1);border-radius:8px;padding:14px;background:var(--bg-card,#fff)">
        <h3 style="margin-top:0;font-size:15px;display:flex;align-items:center;gap:8px">
          <span style="background:var(--pri,#0284c7);color:var(--on-pri,#fff);width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700">4 & 5</span>
          Bước 4 & 5: Lưu mẫu và Đặt làm mặc định
        </h3>
        
        <div class="form" style="max-width:540px;margin-bottom:14px">
          <label for="me_tpl_name">Tên mẫu cấu hình <span class="neg">*</span></label>
          <input type="text" id="me_tpl_name" placeholder="Ví dụ: Mẫu phiếu cân Nhà cung cấp Hưng Thịnh" value="${esc(curTpl ? curTpl.name : '')}">
          
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-top:8px">
            <input type="checkbox" id="me_set_as_default_chk" ${isEditing && curTpl && curTpl.id === defId ? 'checked' : ''}>
            <span><b>Đặt làm mẫu mặc định</b> khi nhập phiếu cân mới</span>
          </label>
        </div>

        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <button class="btn pri" id="me_btn_save_template">Lưu mẫu cấu hình</button>
          ${isEditing ? `<button class="btn" id="me_btn_save_as_new">Lưu thành mẫu mới (Bản sao)</button>` : ''}
          <button class="btn" id="me_btn_reset_editor">Làm lại</button>
        </div>
      </div>

    </div>
  </div>
  `;
}

function mauExcelBind() {
  const triggerDownloadTemplate = () => {
    if (typeof downloadPhieuCanTemplate === 'function') downloadPhieuCanTemplate();
    else if (window.downloadPhieuCanTemplate) window.downloadPhieuCanTemplate();
    else if (window.__app && window.__app.downloadPhieuCanTemplate) window.__app.downloadPhieuCanTemplate();
    else toast('Chức năng tải mẫu chưa sẵn sàng.');
  };

  const btnDlHead = document.querySelector('#me_btn_download_sample');
  if (btnDlHead) btnDlHead.onclick = triggerDownloadTemplate;

  const btnDlB1 = document.querySelector('#me_btn_download_sample_b1');
  if (btnDlB1) btnDlB1.onclick = triggerDownloadTemplate;

  const panel = document.querySelector('#me_editor_panel');
  if (!panel) return;

  // Chọn file
  const fInp = document.querySelector('#me_file_input');
  const btnPick = document.querySelector('#me_btn_pick_file');
  if (btnPick && fInp) {
    btnPick.onclick = () => fInp.click();
    fInp.onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const ab = await file.arrayBuffer();
        ME_STATE.wb = XLSX.read(ab, { type: 'array' });
        ME_STATE.fileName = file.name;
        ME_STATE.sheets = ME_STATE.wb.SheetNames || [];
        ME_STATE.selectedSheet = ME_STATE.sheets[0] || '';
        document.querySelector('#me_file_name_display').textContent = file.name;

        // Tự động phân tích
        runInspectStructure(true);
      } catch (err) {
        toast('Lỗi khi đọc file Excel: ' + err.message);
      }
    };
  }

  function runInspectStructure(autoSuggest = false) {
    if (!ME_STATE.wb) return;
    const hInp = document.querySelector('#me_header_row');
    const headerRow = parseInt(hInp ? hInp.value : ME_STATE.headerRow, 10) || 1;
    const twoRowEl = document.querySelector('#me_two_row_header');
    const isTwoRow = twoRowEl ? twoRowEl.checked : ME_STATE.isTwoRowHeader;
    const sheetSelect = document.querySelector('#me_sheet_select');
    const selectedSheet = sheetSelect ? sheetSelect.value : ME_STATE.selectedSheet;

    ME_STATE.headerRow = headerRow;
    ME_STATE.isTwoRowHeader = isTwoRow;
    ME_STATE.selectedSheet = selectedSheet;
    const fbEl = document.querySelector('#me_fallback_unit');
    if (fbEl) ME_STATE.fallbackUnit = fbEl.value || 'kg';

    const struct = E.inspectCanWorkbookStructure(ME_STATE.wb, XLSX, {
      sheetName: selectedSheet,
      headerRow: headerRow,
      isTwoRowHeader: isTwoRow
    });

    ME_STATE.headers = struct.headers || [];
    ME_STATE.colDetails = struct.colDetails || [];
    ME_STATE.sampleRows = struct.sampleRows || [];

    if (autoSuggest || !Object.keys(ME_STATE.mapping).length) {
      ME_STATE.mapping = E.suggestCanMapping(struct.headers, struct.colDetails);
    }

    render();
    const mappedN = Object.values(ME_STATE.mapping || {}).filter(Boolean).length;
    toast(`Đã đọc ${struct.headers.length} cột từ dòng ${headerRow}${isTwoRow ? ' (2 dòng)' : ''}. Gợi ý ghép ${mappedN} trường.`);
  }

  // Nút tăng giảm dòng tiêu đề
  const btnHRowDec = document.querySelector('#me_btn_hrow_dec');
  if (btnHRowDec) {
    btnHRowDec.onclick = () => {
      const cur = parseInt(ME_STATE.headerRow, 10) || 1;
      if (cur > 1) {
        ME_STATE.headerRow = cur - 1;
        const inp = document.querySelector('#me_header_row');
        if (inp) inp.value = ME_STATE.headerRow;
        runInspectStructure(true);
      }
    };
  }

  const btnHRowInc = document.querySelector('#me_btn_hrow_inc');
  if (btnHRowInc) {
    btnHRowInc.onclick = () => {
      const cur = parseInt(ME_STATE.headerRow, 10) || 1;
      ME_STATE.headerRow = cur + 1;
      const inp = document.querySelector('#me_header_row');
      if (inp) inp.value = ME_STATE.headerRow;
      runInspectStructure(true);
    };
  }

  // Tự động phân tích lại khi đổi dòng tiêu đề (nhập tay hoặc gõ phím)
  const hRowInp = document.querySelector('#me_header_row');
  if (hRowInp) {
    let debounceTimer = null;
    const handleHRow = (force = false) => {
      const v = parseInt(hRowInp.value, 10);
      if (v && v >= 1 && v !== ME_STATE.headerRow) {
        ME_STATE.headerRow = v;
        if (force) {
          runInspectStructure(true);
          const el = document.querySelector('#me_header_row');
          if (el) { el.focus(); el.select(); }
        } else {
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            runInspectStructure(true);
            const el = document.querySelector('#me_header_row');
            if (el) { el.focus(); el.select(); }
          }, 400);
        }
      }
    };
    hRowInp.oninput = () => handleHRow(false);
    hRowInp.onchange = () => handleHRow(true);
    hRowInp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleHRow(true);
      }
    };
  }

  // Tự động phân tích lại khi đổi sheet
  const sheetSelect = document.querySelector('#me_sheet_select');
  if (sheetSelect) {
    sheetSelect.onchange = () => {
      ME_STATE.selectedSheet = sheetSelect.value;
      runInspectStructure(true);
    };
  }

  // Tự động phân tích khi bật/tắt tiêu đề 2 dòng
  const twoRowCheck = document.querySelector('#me_two_row_header');
  if (twoRowCheck) {
    twoRowCheck.onchange = () => {
      ME_STATE.isTwoRowHeader = twoRowCheck.checked;
      runInspectStructure(true);
    };
  }

  // Bấm vào bất kỳ dòng nào trong bảng soi Excel để chọn làm dòng tiêu đề
  document.querySelectorAll('.me-preview-tr, .me-btn-pick-hrow').forEach(el => {
    el.onclick = e => {
      e.stopPropagation();
      const r = parseInt(el.dataset.row, 10);
      if (r && r >= 1) {
        ME_STATE.headerRow = r;
        const inp = document.querySelector('#me_header_row');
        if (inp) inp.value = r;
        runInspectStructure(true);
      }
    };
  });

  const btnInspect = document.querySelector('#me_btn_inspect');
  if (btnInspect) btnInspect.onclick = () => runInspectStructure(false);

  const btnAutoSuggest = document.querySelector('#me_btn_autosuggest');
  if (btnAutoSuggest) btnAutoSuggest.onclick = () => {
    if (!ME_STATE.headers.length) return toast('Hãy chọn file mẫu và đọc tiêu đề trước.');
    ME_STATE.mapping = E.suggestCanMapping(ME_STATE.headers, ME_STATE.colDetails);
    render();
    const mappedN = Object.values(ME_STATE.mapping || {}).filter(Boolean).length;
    toast(`Đã tự động gợi ý ghép ${mappedN} trường.`);
  };

  // Thay đổi chọn cột trong bước 2
  document.querySelectorAll('.me-col-sel').forEach(sel => {
    sel.onchange = e => {
      const field = e.target.dataset.field;
      ME_STATE.mapping[field] = e.target.value;
    };
  });

  // Đọc thử
  const btnTestRead = document.querySelector('#me_btn_test_read');
  if (btnTestRead) {
    btnTestRead.onclick = () => {
      if (!ME_STATE.wb) return toast('Chưa chọn file Excel mẫu.');
      const tplConfig = {
        sheetName: document.querySelector('#me_sheet_select').value,
        headerRow: parseInt(document.querySelector('#me_header_row').value, 10) || 1,
        isTwoRowHeader: document.querySelector('#me_two_row_header').checked,
        fallbackUnit: document.querySelector('#me_fallback_unit').value || 'kg',
        mapping: Object.assign({}, ME_STATE.mapping)
      };

      const res = E.parseCanWithTemplate(ME_STATE.wb, XLSX, tplConfig, ME_STATE.fileName);
      ME_STATE.testResult = res;
      render();
      if (res.ok) {
        toast(`Đọc thử thành công ${res.rows.length} phiếu (${(res.totalKg / 1000).toFixed(2)} tấn).`);
      } else {
        toast('Đọc thử phát hiện lỗi: ' + res.error);
      }
    };
  }

  // Lưu mẫu
  const btnSave = document.querySelector('#me_btn_save_template');
  if (btnSave) {
    btnSave.onclick = () => {
      const nameInp = document.querySelector('#me_tpl_name');
      const name = (nameInp ? nameInp.value : '').trim();
      if (!name) return toast('Vui lòng nhập tên mẫu cấu hình.');

      const mapping = Object.assign({}, ME_STATE.mapping);
      // Kiểm tra yêu cầu: biển số, ngày (ngay1/ngay2/ngayGhiSo/ngay), và khối lượng (hoặc cả cân 1 + cân 2)
      const hasBienSo = !!mapping.bienSo;
      const hasNgay = !!mapping.ngay1 || !!mapping.ngay2 || !!mapping.ngayGhiSo || !!mapping.ngay || !!mapping.ngayGio;
      const hasKl = !!mapping.kl || (!!mapping.can1 && !!mapping.can2);

      if (!hasBienSo || !hasNgay || !hasKl) {
        const missing = [];
        if (!hasBienSo) missing.push('Biển số');
        if (!hasNgay) missing.push('Ngày cân 1 (hoặc Ngày cân / Ngày ghi sổ)');
        if (!hasKl) missing.push('KL hàng (kg) (hoặc cả Cân 1 và Cân 2)');
        return toast(`Chưa ghép đủ các trường bắt buộc: ${missing.join(', ')}.`);
      }

      const tpls = getCanTemplates();
      const isDef = document.querySelector('#me_set_as_default_chk').checked;

      const tplId = ME_STATE.editingId || uid('TPL');
      const tplObj = {
        id: tplId,
        name: name,
        sheetName: document.querySelector('#me_sheet_select') ? document.querySelector('#me_sheet_select').value : '',
        headerRow: parseInt(document.querySelector('#me_header_row').value, 10) || 1,
        isTwoRowHeader: document.querySelector('#me_two_row_header').checked,
        fallbackUnit: document.querySelector('#me_fallback_unit').value || 'kg',
        mapping: mapping,
        updatedAt: nowStr()
      };

      const existingIdx = tpls.findIndex(t => t.id === tplId);
      if (existingIdx >= 0) {
        tpls[existingIdx] = tplObj;
      } else {
        tpls.push(tplObj);
      }

      if (isDef) {
        S.canDefaultTemplate = tplId;
      }

      log('LUU_MAU_EXCEL', tplId, `Lưu mẫu cấu hình phiếu cân: ${name} (ghép ${Object.values(mapping).filter(Boolean).length} cột)`);
      save();
      resetMeEditor();
      render();
      toast(`Đã lưu mẫu cấu hình "${name}"${isDef ? ' và đặt làm mặc định' : ''}.`);
    };
  }

  // Lưu thành bản sao mới
  const btnSaveAsNew = document.querySelector('#me_btn_save_as_new');
  if (btnSaveAsNew) {
    btnSaveAsNew.onclick = () => {
      const nameInp = document.querySelector('#me_tpl_name');
      const baseName = (nameInp ? nameInp.value : '').trim() || 'Mẫu mới';
      const newName = baseName + ' (Bản sao)';
      ME_STATE.editingId = null;
      if (nameInp) nameInp.value = newName;
      if (btnSave) btnSave.click();
    };
  }

  // Reset editor
  const btnReset = document.querySelector('#me_btn_reset_editor');
  if (btnReset) btnReset.onclick = () => { resetMeEditor(); render(); };

  const btnCancelEdit = document.querySelector('#me_btn_cancel_edit');
  if (btnCancelEdit) btnCancelEdit.onclick = () => { resetMeEditor(); render(); };

  // Nút tạo mới ở panel trên
  const btnNew = document.querySelector('#me_btn_new');
  if (btnNew) btnNew.onclick = () => {
    resetMeEditor();
    render();
    const p = document.querySelector('#me_editor_panel');
    if (p) p.scrollIntoView({ behavior: 'smooth' });
  };

  // Nút chuyển về tự nhận diện
  const btnAutoDef = document.querySelector('#me_btn_auto_def');
  if (btnAutoDef) btnAutoDef.onclick = () => {
    S.canDefaultTemplate = 'auto';
    log('DAT_MAU_MAC_DINH', null, 'Đặt chế độ Tự nhận diện làm mặc định');
    save();
    render();
    toast('Đã đặt chế độ "Tự nhận diện" làm mặc định.');
  };

  const btnResetAuto = document.querySelector('#me_btn_reset_auto');
  if (btnResetAuto) btnResetAuto.onclick = () => {
    S.canDefaultTemplate = 'auto';
    log('DAT_MAU_MAC_DINH', null, 'Chuyển về Tự nhận diện');
    save();
    render();
    toast('Đã chuyển về "Tự nhận diện".');
  };

  // Các nút trên bảng danh sách mẫu
  document.querySelectorAll('.me-btn-setdef').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.id;
      const t = getCanTemplates().find(x => x.id === id);
      if (!t) return;
      S.canDefaultTemplate = id;
      log('DAT_MAU_MAC_DINH', id, `Đặt mẫu "${t.name}" làm mặc định`);
      save();
      render();
      toast(`Đã đặt mẫu "${t.name}" làm mặc định khi nhập.`);
    };
  });

  document.querySelectorAll('.me-btn-dl-tpl').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.id;
      if (typeof downloadPhieuCanTemplate === 'function') downloadPhieuCanTemplate(id);
      else if (window.downloadPhieuCanTemplate) window.downloadPhieuCanTemplate(id);
      else if (window.__app && window.__app.downloadPhieuCanTemplate) window.__app.downloadPhieuCanTemplate(id);
    };
  });

  document.querySelectorAll('.me-btn-edit').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.id;
      loadTemplateToEdit(id);
      render();
      const p = document.querySelector('#me_editor_panel');
      if (p) p.scrollIntoView({ behavior: 'smooth' });
      toast('Đã nạp cấu hình mẫu vào trình chỉnh sửa. Hãy mở file Excel mẫu nếu muốn đọc thử.');
    };
  });

  document.querySelectorAll('.me-btn-clone').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.id;
      const t = getCanTemplates().find(x => x.id === id);
      if (!t) return;
      const clone = Object.assign({}, t, {
        id: uid('TPL'),
        name: t.name + ' (Bản sao)',
        updatedAt: nowStr()
      });
      getCanTemplates().push(clone);
      log('SAO_CHEP_MAU_EXCEL', clone.id, `Nhân bản mẫu "${t.name}" -> "${clone.name}"`);
      save();
      render();
      toast(`Đã nhân bản mẫu "${clone.name}".`);
    };
  });

  document.querySelectorAll('.me-btn-del').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.id;
      const t = getCanTemplates().find(x => x.id === id);
      if (!t) return;
      modal('Xóa mẫu cấu hình', `<p>Bạn có chắc chắn muốn xóa mẫu <b>${esc(t.name)}</b>?</p>`, [
        { label: 'Hủy' },
        {
          label: 'Xóa mẫu',
          cls: 'danger',
          fn: () => {
            S.canTemplates = getCanTemplates().filter(x => x.id !== id);
            if (S.canDefaultTemplate === id) S.canDefaultTemplate = 'auto';
            if (ME_STATE.editingId === id) resetMeEditor();
            log('XOA_MAU_EXCEL', id, `Xóa mẫu "${t.name}"`);
            save();
            render();
            toast(`Đã xóa mẫu "${t.name}".`);
          }
        }
      ]);
    };
  });
}
