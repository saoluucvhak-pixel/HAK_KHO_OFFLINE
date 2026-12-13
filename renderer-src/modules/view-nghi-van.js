// Mô-đun: view-nghi-van. Build ghép vào app.js tại dấu «MODULE:view-nghi-van» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Nghi vấn ----------
const NV = { lv: '', show: false, rule: '' };
const RULES = { DK_XUAT_TAY_LECH: 'Độ khô xuất nhập tay lệch bình quân kho', DCAM_LECH: 'Điều chỉnh âm kho lệch', BAO_TOAN: 'Lệch bảo toàn tồn kho', CL_THUA: 'Phiếu chênh lệch thừa', CL_TRUNG: 'Phiếu chênh lệch trùng', CL_MO_COI: 'Phiếu chênh lệch mất phiếu gốc', CL_CHONG_CAN_DOI: 'Chênh lệch tính hai lần', CAP_TRUNG: 'Nhiều phiếu xuất ghép một phiếu nhập', CAP_MO_COI: 'Ghép với phiếu đã xóa', CAP_LECH: 'Ghép cặp lệch', CAP_CUNG_KHO: 'Cặp cùng kho', CAP_KHAC_HT: 'Cặp khác hình thức', CD_TRUNG: 'Phiếu nằm trong 2 cân đối', BT_TRUNG: 'Phiếu nằm trong 2 bù trừ', CAN_TRUNG: 'Xe cân dùng nhiều lần', PHIEU_TRUNG: 'Phiếu trùng hệt', SO_CT_TRUNG: 'Trùng số phiếu', CD_KIEU_CU: 'Phiếu cân đối kiểu cũ', CD_PHIEU_XOA: 'Cân đối gồm phiếu đã xóa', DO_KHO: 'Độ khô bất thường', THIEU_MT: 'Thiếu MT', THIEU_DK: 'Thiếu độ khô', BDMT_LECH: 'BDMT ≠ MT × độ khô', THIEU_TIEU_HAO: 'Thiếu tỷ lệ tiêu hao', TRUNG: 'Trùng dòng', XUAT_2_KHO: 'Xuất trùng 2 kho', NOI_BO_MO_COI: 'Nội bộ không có đối ứng', NOI_BO_LECH_DOT: 'Cặp nội bộ lệch đợt', NOI_BO_LECH_BDMT: 'Cặp nội bộ lệch BDMT', LECH_HINH_THUC: 'Lệch hình thức', DC_DIEN_GIAI: 'Điều chỉnh chưa diễn giải', NGAY_TUONG_LAI: 'Ngày trong tương lai', KHO_AM: 'Kho âm kéo dài', KHO_AM_MT: 'Kho âm MT kéo dài', XUAT_VUOT_TON: 'Xuất vượt tồn (độ khô nhập tay)', CHUA_DO_KHO: 'Chưa có độ khô', FIFO_KHONG_LO: 'Xuất khi kho không còn tồn', FIFO_VUOT_TON: 'Xuất vượt tồn', THEO_XUAT_THIEU: 'Thiếu phiếu xuất đối ứng', CDXB_CHUA: 'Chưa cân đối kho', CDXB_LECH: 'Phiếu CDXB cần cập nhật', NGOAI_DANH_MUC: 'Ngoài danh mục', SAI_CHIEU_HT: 'Sai chiều hình thức', DGL_CHUA: 'Chưa cân đối kho định kỳ', CDTC_CHUA: 'Chưa cân đối trung chuyển', DC_VUOT: 'DC vượt ngưỡng lô', DK_CHENH_LO: 'Chênh độ khô nhập – xuất theo lô' };
VIEWS['nghi-van'] = {
  html() {
    const m = byId();
    let list = issues().filter(i => NV.show || !S.reviewed[revKey(i)]);
    NV.lim = NV.lim || 500;
    if (NV.lv) list = list.filter(i => i.level === NV.lv);
    if (NV.rule) list = list.filter(i => i.rule === NV.rule);
    const cnt = l => issues().filter(i => i.level === l && !S.reviewed[revKey(i)]).length;
    const rules = [...new Set(issues().map(i => i.rule))];
    return `${sfTopBar('nghi-van')}<div class="panel"><div class="bar-f">
      <select id="nlv"><option value="">Mọi mức (${openIssues().length})</option>${['CAO', 'TRUNG_BINH', 'THAP'].map(l => `<option value="${l}" ${NV.lv === l ? 'selected' : ''}>${LV[l]} (${cnt(l)})</option>`).join('')}</select>
      <select id="nrule"><option value="">Mọi loại lỗi</option>${rules.map(r => `<option value="${r}" ${NV.rule === r ? 'selected' : ''}>${RULES[r] || r}</option>`).join('')}</select>
      <label><input type="checkbox" id="nshow" ${NV.show ? 'checked' : ''}> Hiện cả dòng đã xem xét</label>
      <span style="flex:1"></span><button class="btn sm" data-x="nv">Xuất Excel</button></div>
    <div class="tw"><table class="g"><thead><tr><th>Mức</th><th>Loại</th><th>Phiếu</th><th class="num">MT</th><th class="num">BDMT</th><th>Nhận xét</th><th>Xem xét</th></tr></thead><tbody>
    ${list.slice(0, NV.lim).map(i => { const p = m.get(i.id), rv = S.reviewed[revKey(i)]; return `<tr class="${p ? 'click' : ''}" data-id="${i.id || ''}">
      <td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${RULES[i.rule] || i.rule}</td><td>${p ? `<b>${LOAI[p.loai]}</b> ${dVN(p.ngay)}<br><span class="muted">${esc(p.kho)} · ${esc(p.hinhThuc)} · đợt ${esc(p.dot)}${p.src ? ' · dòng ' + p.src.row : ''}</span>` : ''}</td>
      <td class="num">${p ? f2(p.loai === 'SX' ? p.klGo : p.mt) : ''}</td><td class="num">${p && p.loai !== 'SX' ? f2(E.effBdmt(p)) : ''}</td>
      <td class="wrap">${esc(i.msg)}${i.rule === 'KHO_AM' ? '<br>' + dcamNutLap(i.kho) : ''}</td><td>${rv ? `<span class="muted" title="${esc(rv.note)}">Đã xem ${esc(rv.at)}</span> <button class="btn sm" data-unrv="${esc(revKey(i))}">Mở lại</button>` : `<button class="btn sm" data-rv="${esc(revKey(i))}">Đánh dấu đã xem</button>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Không còn nghi vấn nào.</td></tr>'}
    ${list.length > NV.lim ? `<tr><td colspan="7" class="empty">Đang hiện ${NV.lim.toLocaleString('vi-VN')} / ${list.length.toLocaleString('vi-VN')} dòng. <button class="btn sm" id="nmore">Hiện thêm 500</button> hoặc lọc theo mức / loại lỗi để thu hẹp.</td></tr>` : ''}</tbody></table></div></div>`;
  },
  bind() {
    sfBind('nghi-van');
    $('#nlv').onchange = e => { NV.lv = e.target.value; NV.lim = 500; render(); };
    $('#nrule').onchange = e => { NV.rule = e.target.value; render(); };
    $('#nshow').onchange = e => { NV.show = e.target.checked; render(); };
    const nm = $('#nmore'); if (nm) nm.onclick = () => { NV.lim += 500; render(); };
    document.querySelectorAll('[data-rv]').forEach(b => b.onclick = async e => {
      e.stopPropagation(); const r = await confirmReason('Đánh dấu đã xem xét', 'Kết luận sau khi kiểm tra chứng từ (VD: đúng thực tế, đã có chứng từ…):'); if (!r) return;
      S.reviewed[b.dataset.rv] = { at: nowStr(), note: r }; log('XEM_XET', b.dataset.rv.split('|')[0] || null, `${b.dataset.rv.split('|')[1]}: ${r}`); save(); render();
    });
    document.querySelectorAll('[data-unrv]').forEach(b => b.onclick = e => { e.stopPropagation(); delete S.reviewed[b.dataset.unrv]; log('MO_LAI', null, b.dataset.unrv); save(); render(); });
    bindRowOpen(); bindX(); bindDcam();
  },
};
