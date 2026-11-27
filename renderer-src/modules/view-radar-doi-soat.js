// Mô-đun: view-radar-doi-soat. Build ghép vào app.js tại dấu «MODULE:view-radar-doi-soat»
// Radar Đối soát 3 Chiều: Phiếu cân (Trạm cân) ↔ Sổ kho nội bộ ↔ Web App Google Sheet
const RADAR = { thang: '' };

VIEWS['radar-doi-soat'] = {
  html() {
    const listCan = S.canXe || [];
    const listKho = RP();
    const listDongBo = (S.company && S.company.dongBoLichSu) || [];

    const matrix = E.radarDoiSoat3Ben ? E.radarDoiSoat3Ben(listCan, listKho, listDongBo) : [];
    const thangs = [...new Set(matrix.map(r => r.ngay.slice(0, 7)))].sort().reverse();
    if (!RADAR.thang || !thangs.includes(RADAR.thang)) RADAR.thang = thangs[0] || '';

    const filtered = RADAR.thang ? matrix.filter(r => r.ngay.startsWith(RADAR.thang)) : matrix;
    const nHoanHao = filtered.filter(r => r.trangThai === 'HOAN_HAO').length;
    const nLechCan = filtered.filter(r => r.trangThai === 'LECH_CAN').length;
    const nChuaWeb = filtered.filter(r => r.trangThai === 'CHUA_GUI_WEB').length;

    const rowHtml = r => {
      let stBadge = '';
      if (r.trangThai === 'HOAN_HAO') {
        stBadge = `<span class="tag ok" style="font-weight:600">✓ Khớp 3 bên</span>`;
      } else if (r.trangThai === 'LECH_CAN') {
        stBadge = `<span class="tag err" style="font-weight:600">⚠️ Lệch cân / kho</span>`;
      } else {
        stBadge = `<span class="tag warn">Chưa gửi Web</span>`;
      }

      const diffCanKho = Math.abs(r.canMT - r.khoTongMT);
      const canClass = diffCanKho > 0.05 ? 'neg' : '';

      return `<tr>
        <td><b>${dVN(r.ngay)}</b></td>
        <td class="num">${r.canCount ? `${r.canCount} xe (${f2(r.canMT)} MT)` : '<span class="muted">—</span>'}</td>
        <td class="num ${canClass}">${r.khoCount ? `${f2(r.khoTongMT)} MT (${r.khoCount} phiếu)` : '<span class="muted">—</span>'}</td>
        <td class="num ${canClass}">${diffCanKho > 0.005 ? `${f2(r.canMT - r.khoTongMT)} MT` : '<span class="muted">0</span>'}</td>
        <td>${esc(r.webMsg)}</td>
        <td>${stBadge}</td>
      </tr>`;
    };

    return `
      <div class="panel">
        <header>
          <h2>Radar Đối Soát 3 Chiều (Phiếu cân ↔ Sổ kho ↔ Web App)</h2>
          <div class="bar-f">
            <label>Tháng <select id="rd_thang">${thangs.map(m => `<option value="${m}" ${m === RADAR.thang ? 'selected' : ''}>Tháng ${m.slice(5)}/${m.slice(0, 4)}</option>`).join('')}</select></label>
          </div>
          <span class="hint">Tự động đối chiếu chéo số liệu cân tại trạm, số liệu ghi sổ và số liệu đã gửi sang Web App</span>
        </header>
        <div class="ledger">
          <div><small>Tổng số ngày theo dõi</small><strong>${filtered.length}</strong><em>Tháng ${RADAR.thang}</em></div>
          <div><small>Khớp hoàn hảo 3 bên</small><strong class="ok">${nHoanHao}</strong><em>Ngày khớp số liệu</em></div>
          <div><small>Lệch Cân ↔ Sổ kho</small><strong class="${nLechCan ? 'neg' : ''}">${nLechCan}</strong><em>Cần kiểm tra xe cân dở</em></div>
          <div><small>Chưa gửi Web App</small><strong class="${nChuaWeb ? 'warn' : ''}">${nChuaWeb}</strong><em>Bấm gửi báo cáo ngày</em></div>
        </div>
        <div class="tw">
          <table class="g compact">
            <thead>
              <tr>
                <th>Ngày</th>
                <th class="num">1. Trạm Cân (Xe đã cân)</th>
                <th class="num">2. Sổ Kho Nội Bộ (Tổng MT)</th>
                <th class="num">Chênh lệch (1 − 2)</th>
                <th>3. Trạng thái Web App</th>
                <th>Kết luận đối soát</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(rowHtml).join('') || '<tr><td colspan="6" class="empty">Không có dữ liệu trong tháng này.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },
  bind() {
    const st = $('#rd_thang');
    if (st) st.onchange = e => { RADAR.thang = e.target.value; render(); };
  }
};
