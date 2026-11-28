// Mô-đun: view-radar-doi-soat. Build ghép vào app.js tại dấu «MODULE:view-radar-doi-soat»
// Radar Đối soát 3 Chiều: Phiếu cân (Trạm cân) ↔ Sổ kho nội bộ ↔ Web App Google Sheet
const RADAR = { thang: '' };

VIEWS['radar-doi-soat'] = {
  html() {
    let matrix = radarKhoHienTai(ngay => ngay.startsWith(RADAR.thang) && !!RADAR.thang);
    const thangs = [...new Set(matrix.map(r => r.ngay.slice(0, 7)))].sort().reverse();
    if (!RADAR.thang || !thangs.includes(RADAR.thang)) {
      RADAR.thang = thangs[0] || '';
      if (RADAR.thang) matrix = radarKhoHienTai(ngay => ngay.startsWith(RADAR.thang));
    }

    const filtered = RADAR.thang ? matrix.filter(r => r.ngay.startsWith(RADAR.thang)) : matrix;
    // Radar chỉ có dòng cho ngày đã có phiếu cân (hoặc phiếu kho liên kết với phiếu cân, hoặc ngày đã gửi Web App): chưa có thì nói rõ vì sao
    const coCan = (S.canXe || []).length > 0; // có phiếu cân (nhưng nếu bảng vẫn trống thì toàn bộ đã bị bỏ qua / xóa)
    const lyDoTrong = !matrix.length
      ? (coCan ? 'Chưa có ngày nào để đối soát: các phiếu cân hiện có đã bị bỏ qua hoặc xóa.'
        : 'Chưa có phiếu cân nào được nhập nên chưa có ngày nào để đối soát. Radar chỉ đối soát những ngày có phiếu cân (số liệu kho nhập từ file Excel cũ không có phiếu cân). Vào Phiếu cân → Nhập phiếu cân để bắt đầu.')
      : 'Không có dữ liệu trong tháng này.';
    const nHoanHao = filtered.filter(r => r.trangThai === 'KHOP_BAN_GUI').length;
    const nLechCan = filtered.filter(r => r.trangThai === 'LECH_CAN').length;
    const nChuaWeb = filtered.filter(r => !['KHOP_BAN_GUI', 'LECH_CAN'].includes(r.trangThai)).length;

    const rowHtml = r => {
      const cls = r.trangThai === 'KHOP_BAN_GUI' ? 'ok' : (['LECH_CAN', 'LECH_WEB'].includes(r.trangThai) ? 'err' : 'warn');
      const stBadge = '<span class="tag ' + cls + '">' + esc(r.status.text) + '</span>';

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
            <label>Tháng <select id="rd_thang" ${thangs.length ? '' : 'disabled'}>${thangs.length ? thangs.map(m => `<option value="${m}" ${m === RADAR.thang ? 'selected' : ''}>Tháng ${m.slice(5)}/${m.slice(0, 4)}</option>`).join('') : '<option>Chưa có dữ liệu</option>'}</select></label>
          </div>
          <span class="hint">Đối chiếu theo ngày ghi sổ với phiếu kho liên kết và bản gửi Web App được lưu trên máy.</span>
        </header>
        <div class="ledger">
          <div><small>Tổng số ngày theo dõi</small><strong>${filtered.length}</strong><em>${RADAR.thang ? 'Tháng ' + RADAR.thang : 'Chưa có tháng nào'}</em></div>
          <div><small>Khớp bản gửi đã xác nhận</small><strong class="ok">${nHoanHao}</strong><em>Theo lịch sử xác nhận trên máy</em></div>
          <div><small>Lệch Cân ↔ Sổ kho</small><strong class="${nLechCan ? 'neg' : ''}">${nLechCan}</strong><em>Kiểm tra khối lượng và liên kết phiếu</em></div>
          <div><small>Cần đối chiếu Web App</small><strong class="${nChuaWeb ? 'warn' : ''}">${nChuaWeb}</strong><em>Thiếu xác nhận hoặc số liệu đã đổi</em></div>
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
              ${filtered.map(rowHtml).join('') || `<tr><td colspan="6" class="empty">${esc(lyDoTrong)}</td></tr>`}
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
