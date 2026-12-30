// Mô-đun: view-cai-dat. Build ghép vào app.js tại dấu «MODULE:view-cai-dat» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Cài đặt ----------
// Các nhóm cài đặt chia theo tab: mọi tab đều dựng sẵn trong trang (tab không chọn chỉ ẩn) nên các nút / ô giữ nguyên mã và không phải dựng lại khi đổi tab
const CAIDAT = { tab: '' };
const CAIDAT_TABS = [['quytac', 'Quy tắc & tính toán'], ['mauexcel', 'Mẫu nhập Excel'], ['saoluu', 'Sao lưu & dữ liệu'], ['luutru', 'Lưu trữ lô / năm'], ['dongbo', 'Gửi báo cáo & Web App'], ['giaodien', 'Giao diện'], ['donvi', 'Đơn vị & tài khoản']];
function caiDatTab(id) { // chuyển tab (không dựng lại trang); nhớ tab cuối trong phiên làm việc
  if (!CAIDAT_TABS.some(t => t[0] === id)) id = CAIDAT_TABS[0][0];
  CAIDAT.tab = id; try { sessionStorage.setItem('hak_cd_tab', id); } catch (e) { /* không có bộ nhớ phiên: bỏ qua */ }
  document.querySelectorAll('#cd_tabs a').forEach(a => { const on = a.dataset.tab === id; a.classList.toggle('on', on); a.setAttribute('aria-selected', on ? 'true' : 'false'); });
  document.querySelectorAll('.cdpane').forEach(s => { s.hidden = s.dataset.pane !== id; });
}
// Mở Cài đặt đúng tab (liên kết sâu: #cai-dat?tab=saoluu|quytac|luutru|dongbo|donvi); sau khi tab hiện xong thì gọi sau (cuộn / trỏ tới phần tử trong tab)
function moCaiDat(tab, sau) {
  if (!CAIDAT_TABS.some(t => t[0] === tab)) tab = CAIDAT_TABS[0][0];
  if (route() === 'cai-dat' && document.querySelector('#cd_tabs')) caiDatTab(tab);
  else { CAIDAT.tab = tab; try { sessionStorage.setItem('hak_cd_tab', tab); } catch (e) { /* bỏ qua */ } location.hash = 'cai-dat?tab=' + tab; }
  if (sau) setTimeout(sau, 450);
}
VIEWS['cai-dat'] = {
  html() {
    const c = cfg(), L = lists();
    { const t = qs().get('tab'); if (t && CAIDAT_TABS.some(x => x[0] === t)) { CAIDAT.tab = t; try { sessionStorage.setItem('hak_cd_tab', t); } catch (e) { /* bỏ qua */ } try { history.replaceState(null, '', '#cai-dat'); } catch (e) { /* bỏ qua */ } } }   // dùng một lần: các lần vẽ lại sau đó giữ tab người dùng đang chọn
    if (!CAIDAT.tab) { try { CAIDAT.tab = sessionStorage.getItem('hak_cd_tab') || ''; } catch (e) { CAIDAT.tab = ''; } }
    const cur = CAIDAT_TABS.some(t => t[0] === CAIDAT.tab) ? CAIDAT.tab : CAIDAT_TABS[0][0];
    const pQuyTac = `<div class="panel"><header><h2>Quy tắc kiểm tra</h2></header><div class="pad"><div class="form">
      <label for="c_min">Độ khô tối thiểu</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_min" value="${vnIn(c.doKhoMin)}">
      <label for="c_max">Độ khô tối đa</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_max" value="${vnIn(c.doKhoMax)}">
      <label for="c_dk">Sai lệch độ khô ngầm cho phép</label><input type="text" inputmode="decimal" autocomplete="off" step="0.0001" id="c_dk" value="${vnIn(c.dkTol)}">

      <label for="c_day">Lệch ngày tối đa khi ghép cặp</label><input type="text" inputmode="decimal" autocomplete="off" id="c_day" value="${vnIn(c.pairDayTol)}">
      <label for="c_tol">Sai số khi đối chiếu tách/gộp (MT)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_tol" value="${vnIn(c.diffTol)}">
      <label for="c_dkcl">Chênh độ khô xuất so với nhập lô (cảnh báo)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.001" id="c_dkcl" value="${vnIn(c.dkChenhLo)}">
      <label for="c_dcn">Ngưỡng tổng DC / tổng nhập lô (%)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_dcn" value="${vnIn(c.dcNguong * 100)}">
      <label for="c_mds">Dung sai tất toán mượn (BDMT)</label><input type="text" inputmode="decimal" autocomplete="off" step="0.01" id="c_mds" value="${vnIn(c.muonDungSai)}">
      <label for="c_tdcl" hidden>Tự động phiếu chênh lệch</label><label hidden><input type="checkbox" id="c_tdcl" ${c.tuDongChenhLech === true ? 'checked' : ''}></label><input type="date" id="c_tdtn" value="${c.tuDongTuNgay || ''}" hidden>
      <label for="c_hhdm">Định mức hao hụt (% BDMT tồn / tháng)</label><input type="text" inputmode="decimal" id="c_hhdm" value="${vnIn(c.haoHutDinhMuc ?? 0.3)}">
      <label for="c_hhvc">Định mức hao hụt vận chuyển (% BDMT mỗi lần bốc xếp)</label><input type="text" inputmode="decimal" id="c_hhvc" value="${vnIn(c.haoHutVanChuyen ?? 0)}">
      <label>Hao hụt vận chuyển</label><div class="muted" style="font-size:12.5px">Lập tự động theo từng phiếu xuất: mỗi phiếu xuất chở rời kho sinh một phiếu hao hụt cùng ngày, lô và kho. Sửa hoặc xóa phiếu xuất thì phiếu hao hụt được cập nhật theo.</div>
      <label>Phiếu áp dụng định mức vận chuyển <span class="muted">(bắt buộc chọn khi định mức &gt; 0)</span></label><div>${['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH'].map(ma => `<label style="margin-right:12px"><input type="checkbox" class="c_vcht" value="${ma}" ${(c.vcHinhThuc || ['TC', 'TTXB', 'MUON_DN', 'MUON_QS', 'MUON_QC', 'MUON_DH']).includes(ma) ? 'checked' : ''}> ${ma} – ${esc(htTen(ma))}</label>`).join('')}</div>
      <label for="c_cxa">Xuất vượt tồn</label><select id="c_cxa">${[['CANH_BAO', 'Cảnh báo – bấm Lưu lần nữa mới ghi'], ['CHAN', 'Chặn – không cho ghi'], ['KHONG', 'Không kiểm tra']].map(([v, t]) => `<option value="${v}" ${(c.xuatVuot || (c.chanXuatAm === false ? 'KHONG' : 'CANH_BAO')) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label for="c_clc">Chặn ghi sổ khi lỗi mức Cao</label><label><input type="checkbox" id="c_clc" ${c.chanLoiCao !== false ? 'checked' : ''}> Độ khô ngoài khoảng, thiếu tỷ lệ tiêu hao… (tắt khi đang chuyển dữ liệu cũ)</label>
      <label for="c_tl">Hàng tồn lâu (ngày)</label><input type="text" inputmode="decimal" autocomplete="off" step="1" id="c_tl" value="${vnIn(c.tonLauNgay)}">
      <div class="full muted" style="font-size:12.5px">Kho nhà máy: <b>${esc(c.khoNhaMay)}</b> · Kho xuất bán: <b>${esc((c.khoXuatBan || [c.khoTrungChuyen]).join(', '))}</b> · TTXB: <b>${esc(c.ttxbCodes.join(', ') || '—')}</b> · Cần phiếu đối ứng: <b>${esc(c.noiBo.join(', ') || '—')}</b>. Thay đổi ở mục <a href="#danh-muc">Danh mục</a>.</div>
      <div class="full"><button class="btn pri" id="c_save">Lưu quy tắc</button></div></div></div></div>
`, pSaoLuu = `      <div class="panel"><header><h2>Sao lưu đầy đủ</h2></header><div class="pad">
        ${NATIVE ? `<p>Dữ liệu lưu trong file SQLite trên máy, tự sao lưu mỗi ngày (giữ 60 bản), giữ riêng bản chốt từng năm và phản chiếu chứng thư PDF, tệp lưu trữ lô / năm sang thư mục <b>backups</b>. Để có một bản mang đi được, dùng <b>gói đầy đủ (.zip)</b>: trạng thái + chứng thư + tệp lưu trữ + mã kiểm SHA-256.</p>`
        : `<p>Dữ liệu nằm trong trình duyệt của máy này. Nên sao lưu ra file sau mỗi lần cập nhật để chuyển máy hoặc phòng khi xóa lịch sử trình duyệt.</p>`}
        <p>${NATIVE ? `<button class="btn pri" id="c_full">Sao lưu đầy đủ (.zip)</button> ` : ''}<button class="btn ${NATIVE ? '' : 'pri'}" id="c_bk">Sao lưu ra file (.json)</button>${NATIVE ? ` <label class="muted" style="font-size:12.5px;white-space:nowrap"><input type="checkbox" id="c_bk_lt"> kèm tệp lưu trữ lô / năm</label>` : ''}</p>
      </div></div>
      <div class="panel"><header><h2>Khôi phục</h2></header><div class="pad">
        <p>Khôi phục từ file sao lưu (.json hoặc gói .zip): có kiểm tra cấu trúc, bảng so sánh trước / sau và tự tạo bản an toàn trước khi thay dữ liệu.</p>
        <p><button class="btn" id="c_rs">Khôi phục từ file (.json / .zip)…</button> <button class="btn" id="c_chk">Kiểm tra bản sao lưu (không ghi đè)…</button> <button class="btn" id="c_undo">Hoàn tác thao tác gần nhất (Ctrl+Z)</button></p>
        <details><summary>Chuyển số liệu từ file kho Excel cũ (dùng một lần khi bắt đầu)</summary>
        <p class="muted">Đọc file theo dõi kho cũ (sheet NL_NHAPTT, NL_NHAPSX, NL_XUATKHO, Nhaplieu_tieuhao) để lấy số liệu từ đầu năm làm nền. Sau đó chỉ nhập phiếu cân và nhập thủ công.</p>
        <button class="btn" id="c_kho">Chọn file kho cũ</button></details>
        <details><summary>Xóa toàn bộ dữ liệu trên máy này</summary><p class="muted">Nên sao lưu trước.</p><button class="btn danger" id="c_reset">Xóa toàn bộ</button></details>
      </div></div>
      <div class="panel"><header><h2>Trao đổi dữ liệu (JSON) với máy khác / Web App</h2></header><div class="pad">
        <p class="muted" style="font-size:12.5px">Chỉ chuyển số liệu phiếu qua lại với máy khác hoặc Web App; <b>không phải</b> bản sao lưu đầy đủ để khôi phục.</p>
        <p><button class="btn" id="c_exj">Xuất dữ liệu trao đổi (JSON)…</button> <button class="btn" id="c_imj">Nhập dữ liệu trao đổi (JSON)…</button></p>
      </div></div>
`, pThuMuc = `${NATIVE ? `<div class="panel"><header><h2>Thư mục lưu dữ liệu</h2></header><div class="pad">
        <p>Đang dùng: <b id="d_cur">…</b></p>
        <p class="muted" style="font-size:12.5px">Chọn thư mục khác: nếu thư mục đó chưa có dữ liệu, app sẽ chép dữ liệu, chứng thư, tệp lưu trữ lô và bản sao lưu hiện tại sang rồi khởi động lại. Nếu đã có <b>kho.sqlite</b>, app chỉ chuyển sang dùng dữ liệu trong thư mục đó, không ghi đè.</p>
        <p><button class="btn pri" id="d_choose">Đổi thư mục…</button> <button class="btn" id="d_reset">Dùng thư mục mặc định</button></p>
      </div></div>` : ''}
`, pTrenMay = `${NATIVE ? `<div class="panel"><header><h2>Bản tự động</h2><button class="btn sm" id="n_open">Mở thư mục dữ liệu</button><button class="btn sm" id="n_bk">Sao lưu ngay</button></header>
        <div class="pad"><div class="kv" id="n_info"><span>File dữ liệu</span><span class="muted">…</span></div></div>
        <div class="bar-f"><label>Bản sao lưu <select id="n_sel" style="min-width:min(560px,60vw)"><option>Đang tải…</option></select></label><button class="btn sm pri" id="n_rb">Khôi phục bản đã chọn</button><button class="btn sm" id="n_chk">Kiểm tra bản đã chọn</button><span class="muted" id="n_cnt"></span></div></div>` : ''}
`, pNguoiDung = NATIVE ? `<div class="panel"><header><h2>Tài khoản đăng nhập</h2></header><div class="pad">
        <p>Chế độ hiện tại: <b>${access.mode === 'account' ? 'Sử dụng tài khoản đăng nhập' : '1 người sử dụng'}</b></p>
        <p>Tài khoản: <b>${esc(curUserTen())}</b></p>
        <button class="btn pri" id="account_change">${access.mode === 'account' ? 'Chuyển sang 1 người sử dụng…' : 'Sử dụng tài khoản đăng nhập…'}</button></div></div>` : ''
, pDonVi = (() => {
  const lic = licInfo && licInfo.enforced && licInfo.company, ro = k => lic && CO_LICENSED.includes(k);
  const hanDung = licInfo && licInfo.expiresAt ? dtVN(licInfo.expiresAt * 1000).slice(0, 10) : '';
  const conNgay = licInfo && licInfo.expiresAt ? Math.ceil((licInfo.expiresAt * 1000 - Date.now()) / 86400000) : null;
  return `<div class="panel"><header><h2>Thông tin đơn vị trên báo cáo</h2></header><div class="pad">
        ${lic ? `<div class="msg ok" role="note">Thông tin công ty lấy từ <b>giấy phép HAK</b>${hanDung ? ` (hạn đến ${esc(hanDung)}${conNgay != null && conNgay <= 7 ? ` — <b>còn ${Math.max(conNgay, 0)} ngày, hãy xin HAK cấp lại sớm</b>` : ''})` : ''} và gắn với dữ liệu trên máy theo mã số thuế <b>${esc(lic.MST)}</b>. Các trường <b>tên, mã số thuế, địa chỉ</b> lấy theo giấy phép: muốn đổi, nhờ HAK sửa trong công cụ cấp phép rồi cấp lại mã phản hồi và file, sau đó bấm <b>Cập nhật giấy phép</b>. Các trường còn lại sửa và lưu tay được.${licInfo.installMode ? ` Chế độ cài: ${licInfo.installMode === 'new' ? 'cài mới' : 'cập nhật'}.` : ''}</div>` : ''}
        <div class="form">
        ${CO_FIELDS.map(([k, t]) => `<label for="co_${k}">${t}${ro(k) ? ' <span class="muted">(từ giấy phép)</span>' : ''}</label><input id="co_${k}" value="${esc(company()[k] || '')}"${ro(k) ? ' readonly aria-readonly="true"' : ''}>`).join('')}
        <div class="full"><button class="btn pri" id="co_save">Lưu thông tin</button>${lic && NATIVE ? ' <button class="btn" id="lic_renew">Cập nhật giấy phép…</button>' : ''}</div></div></div></div>
`;
})(), pDoKho = `      <div class="panel"><header><h2>Cách tính độ khô theo kho</h2></header><div class="pad">
        <p>${S.danhMuc.kho.filter(k => k.active).map(k => `<b>${esc(k.ma)}</b>: ${DK_TEN[k.dkMethod || 'BQ_TT']}`).join(' · ')} — đổi ở <a href="#danh-muc">Danh mục kho</a>.</p>
        <p class="muted">Phiếu mới tự theo cách tính của kho. Phiếu đã có (kể cả số liệu chuyển từ file cũ) giữ nguyên cho đến khi bạn áp dụng.</p>
        <button class="btn" id="c_fifo">Áp dụng cách tính độ khô cho phiếu đã có…</button> <button class="btn" id="c_tinhlai">↻ Tính lại phiếu chênh lệch</button> <button class="btn" id="c_donxoa" title="Xóa hẳn các phiếu đã xóa mềm">Dọn phiếu đã xóa…</button></div></div>`;
    const skinCur = skinPref();
    const skinCard = ([id, ten, mota, bg, pri]) => `<label class="skin-opt"><input type="radio" name="cd_skin" value="${id}" ${id === skinCur ? 'checked' : ''}><span class="sw" aria-hidden="true"><i style="background:${bg}"></i><i style="background:${pri}"></i></span><span><b>${esc(ten)}</b><small>${esc(mota)}</small></span></label>`;
    const pGiaoDien = `<div class="panel"><header><h2>Giao diện</h2><span class="hint">Chỉ đổi màu sắc, không ảnh hưởng dữ liệu; được nhớ trên máy này</span></header><div class="pad">
        <h3 style="font:600 13.5px var(--f-body);margin:0">Kính (mới)</h3><div class="skin-grid" role="radiogroup" aria-label="Bảng màu kính">${SKIN_DS.filter(x => x[5] === 'kinh').map(skinCard).join('')}</div>
        <h3 style="font:600 13.5px var(--f-body);margin:0">Cổ điển</h3><div class="skin-grid" role="radiogroup" aria-label="Bảng màu cổ điển">${SKIN_DS.filter(x => x[5] === 'cu').map(skinCard).join('')}</div>
        <h3 style="font:600 13.5px var(--f-body);margin:0">Ảnh nền (cho ba theme Kính)</h3><div class="bg-grid" role="radiogroup" aria-label="Ảnh nền">${ANH_DS.map(([id, ten, mota]) => `<label class="bg-opt"><input type="radio" name="cd_anh" value="${id}" ${id === anhHieuLuc() ? 'checked' : ''}><span class="th" aria-hidden="true" style="background-image:var(--kinh-img-${id}-${['suong', 'luc', 'dem'].includes(skinCur) ? skinCur : 'suong'})"></span><span><b>${esc(ten)}</b><small>${esc(mota)}</small></span></label>`).join('')}</div>
        <h3 style="font:600 13.5px var(--f-body);margin:0">Chế độ</h3><p style="margin:6px 0"><label><input type="radio" name="cd_mode" value="light" ${skinCur !== 'dem' && S.theme !== 'dark' ? 'checked' : ''} ${skinCur === 'dem' ? 'disabled' : ''}> Sáng</label> &nbsp; <label><input type="radio" name="cd_mode" value="dark" ${skinCur === 'dem' || S.theme === 'dark' ? 'checked' : ''} ${skinCur === 'dem' ? 'disabled' : ''}> Tối</label></p>
        <p class="muted" style="font-size:12.5px">Kính Đêm tự bật chế độ tối; khi chuyển sang bảng màu khác, app trả lại chế độ sáng/tối bạn dùng trước đó.</p></div></div>`;
    const pane = (id, html) => `<section class="cdpane" data-pane="${id}" ${id === cur ? '' : 'hidden'}>${html}</section>`;
    return `<div class="tabs" role="tablist" id="cd_tabs" aria-label="Nhóm cài đặt">${CAIDAT_TABS.map(([id, t]) => `<a href="#cai-dat" role="tab" data-tab="${id}" class="${id === cur ? 'on' : ''}" aria-selected="${id === cur}">${t}</a>`).join('')}</div>`
      + pane('quytac', pQuyTac + pDoKho) + pane('mauexcel', typeof mauExcelPanelHtml === 'function' ? mauExcelPanelHtml() : '') + pane('saoluu', pSaoLuu + pTrenMay + pThuMuc) + pane('luutru', ltPanel()) + pane('dongbo', gbcCaiDatHtml()) + pane('giaodien', pGiaoDien) + pane('donvi', pNguoiDung + pDonVi);
  },
  bind() {
    ltBind();
    if (typeof mauExcelBind === 'function') mauExcelBind();
    document.querySelectorAll('#cd_tabs a').forEach(a => { a.onclick = e => { e.preventDefault(); caiDatTab(a.dataset.tab); }; });
    document.querySelectorAll('input[name=cd_skin]').forEach(r => { r.onchange = () => { if (r.checked) chonSkin(r.value); }; });
    document.querySelectorAll('input[name=cd_anh]').forEach(r => { r.onchange = () => { if (r.checked) chonAnh(r.value); }; });
    document.querySelectorAll('input[name=cd_mode]').forEach(r => { r.onchange = () => { if (r.checked) doiSangToi(r.value === 'dark'); }; });
    $('#c_save').onclick = () => {
      const n = s => E.toNum($(s).value);
      const vcRate = E.toNum($('#c_hhvc').value) || 0, vcHt = [...document.querySelectorAll('.c_vcht:checked')].map(e => e.value), vcCd = 'TU_DONG';
      if (vcRate > 0 && !vcHt.length) { toast('Chọn ít nhất một hình thức phiếu áp dụng định mức hao hụt vận chuyển.'); return; }
      { const mn = n('#c_min'), mx = n('#c_max');
        if ((mn != null && (mn <= 0 || mn >= 1)) || (mx != null && (mx <= 0 || mx >= 1))) { toast('Ngưỡng độ khô phải trong khoảng 0–1 (VD 0,35 và 0,60).'); return; }
        const mn1 = mn != null ? mn : E.DEFAULT_CFG.doKhoMin, mx1 = mx != null ? mx : E.DEFAULT_CFG.doKhoMax;
        if (mn1 != null && mx1 != null && !(mn1 < mx1)) { toast('Độ khô tối thiểu phải nhỏ hơn độ khô tối đa.'); return; } }
      const moi = { doKhoMin: n('#c_min'), doKhoMax: n('#c_max'), dkTol: n('#c_dk'), pairDayTol: n('#c_day'), diffTol: n('#c_tol'), dkChenhLo: n('#c_dkcl'), dcNguong: (n('#c_dcn') || 0) / 100, muonDungSai: n('#c_mds'), tonLauNgay: n('#c_tl'), chanLoiCao: $('#c_clc').checked, xuatVuot: $('#c_cxa').value, haoHutDinhMuc: E.toNum($('#c_hhdm').value) ?? 0.3, haoHutVanChuyen: E.toNum($('#c_hhvc').value) ?? 0, vcCheDo: vcCd, vcHinhThuc: vcHt, tuDongChenhLech: $('#c_tdcl').checked, tuDongTuNgay: $('#c_tdtn').value || todayISO() };
      // Ô để trống: bỏ khóa khỏi cấu hình để dùng mặc định, không lưu null đè lên giá trị mặc định
      S.cfg = Object.assign({}, S.cfg); Object.entries(moi).forEach(([k, v]) => { if (v == null || (typeof v === 'number' && !isFinite(v))) delete S.cfg[k]; else S.cfg[k] = v; });
      log('CAU_HINH', null, JSON.stringify(S.cfg)); save(); render(); toast('Đã lưu quy tắc.');
    };
    gbcCaiDatBind();
    $('#c_bk').onclick = backup;
    { const cf = $('#c_full'); if (cf) cf.onclick = backupFull; }
    $('#c_chk').onclick = () => { const f = $('#fKiem'); f.click(); };
    $('#c_rs').onclick = () => $('#fRestore').click();
    $('#c_undo').onclick = doUndo;
    $('#c_exj').onclick = exportExchange;
    $('#c_imj').onclick = () => $('#fExch').click();
    $('#c_kho').onclick = () => $('#fKho').click();
    if (NATIVE) $('#account_change').onclick = changeAccountMode;
    { const lr = $('#lic_renew'); if (lr) lr.onclick = () => modal('Cập nhật giấy phép', '<p>Ứng dụng sẽ khởi động lại và mở màn kích hoạt: gửi mã yêu cầu mới cho HAK, rồi nhập mã phản hồi và nạp file <code>.haksetup</code> mới.</p><p>Giấy phép phải cấp đúng công ty (cùng mã số thuế) của dữ liệu trên máy. Đóng màn kích hoạt để giữ giấy phép hiện tại.</p>', [{ label: 'Hủy' }, { label: 'Khởi động lại để cập nhật', cls: 'pri', fn: async () => { await saveNow(); await window.native.licenseRenew(); } }]); }
    $('#co_save').onclick = () => { const khoa = licInfo && licInfo.enforced && licInfo.company; S.company = Object.assign({}, S.company); CO_FIELDS.forEach(([k]) => { if (khoa && CO_LICENSED.includes(k)) return; S.company[k] = $('#co_' + k).value.trim(); }); log('CAU_HINH', null, 'Thông tin đơn vị'); save(); brand(); render(); toast('Đã lưu thông tin đơn vị.'); };
    { const ct = $('#c_tinhlai'); if (ct) ct.onclick = () => tinhLaiChenhLech(); }
    { const cx = $('#c_donxoa'); if (cx) cx.onclick = async () => { if (!(await chiAdmin('Dọn phiếu đã xóa'))) return; const giuChot = p => p.chotKho && /^Chốt kho:/.test(p.deletedReason || ''), n = S.phieu.filter(p => p.deleted && !giuChot(p)).length; if (!n) return toast('Không có phiếu đã xóa cần dọn.'); const r = await confirmReason('Dọn phiếu đã xóa', `Xóa hẳn ${n} phiếu đã xóa (xóa mềm) khỏi dữ liệu – không khôi phục lại được từ trong phần mềm (nhật ký thao tác vẫn giữ). Nên sao lưu ra file trước. Lý do:`); if (!r) return; S.phieu = S.phieu.filter(p => !p.deleted || giuChot(p)); log('DON_PHIEU_XOA', null, `Xóa hẳn ${n} phiếu đã xóa: ${r}`); dataVer++; resolvedCache = null; issuesCache = null; save(); render(); toast(`Đã dọn ${n} phiếu đã xóa.`); }; }
    $('#c_fifo').onclick = () => convertFifo();
    if (NATIVE) loadNativePanel();
    $('#c_reset').onclick = async () => {
      if (!(await chiAdmin('Xóa toàn bộ dữ liệu'))) return;
      const r = await confirmReason('Xóa toàn bộ dữ liệu', 'Thao tác không hoàn tác được. Gõ lý do để xác nhận:'); if (!r) return;
      // Xóa số liệu nghiệp vụ; giữ thông tin đơn vị và mẫu phiếu cân (cấu hình trạm cân) để không phải khai báo lại
      S = { phieu: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], reviewed: {}, cfg: {}, source: null, theme: S.theme, canXe: [], canMap: {},
        company: S.company, canTemplates: S.canTemplates || [], canDefaultTemplate: S.canDefaultTemplate || 'auto', canImportBatches: {} };
      undo.length = 0;   // không hoàn tác ngược về dữ liệu đã xóa
      log('XOA_TOAN_BO', null, r); save(); render();
    };
  },
};
