// Mô-đun: view-huong-dan. Build ghép vào app.js tại dấu «MODULE:view-huong-dan» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ---------- Hướng dẫn & quy trình ----------
const HD = { tab: 'qt', q: '' };
const QUY_TRINH = [
  ['Hằng ngày', 'Ghi nhận khối lượng và độ khô trong ngày', [
    ['Nhập phiếu cân', 'Xuất file báo cáo xe đã cân của từng trạm, bấm Nhập phiếu cân, gán kiểu cân vào kho, hình thức, lô. Phiếu trùng được hỏi; nhập sai thì xóa theo lần nhập.', 'phieu-can'],
    ['Bổ sung độ khô', 'Nhập sản xuất: mẫu ĐN / ĐH. Phiếu nhập trung chuyển / trao đổi: độ khô thực tế tại kho nhận (Tại bãi hoặc trên phiếu). Trả mượn: độ khô giao dịch đối tác xác nhận.', 'khoi'],
    ['Đối chiếu liên kho & đối tác', 'Kiểm soát → Đối chiếu liên kho & đối tác: bảng từng cặp xuất kho đi ↔ nhập kho đến với phiếu chênh lệch (CL) thiếu / sai / thừa; tab “So với dữ liệu đối tác” chọn file Phiếu mượn đối tác gửi để so từng phiếu (chỉ đọc); nút “Chạy thử xuất – nhập” xem trước CL khi chưa ghi sổ.', 'doi-chieu-lk'],
    ['Xử lý nghi vấn', 'Dòng nghi vấn mức Cao: độ khô bất thường, thiếu đối ứng, phiếu chênh lệch thừa / trùng, lệch bảo toàn… sửa phiếu hoặc đánh dấu đã xem.', 'nghi-van'],
    ['Xem tồn', 'Nhập – xuất theo kho: tồn đầu, nhập, xuất, tồn cuối từng kho; bấm tháng xem từng ngày.', 'nxt-kho'],
    ['Gửi báo cáo tồn ngày', 'Báo cáo → Gửi báo cáo tồn ngày: chọn ngày hôm trước → Mở Web App để gửi → kiểm tra số điền sẵn trên trình duyệt → Lưu.', 'gui-bao-cao']]],
  ['Trung chuyển, trao đổi, trả mượn', 'Một lần lập phiếu – phần mềm tự tính độ khô xuất và phiếu chênh lệch', [
    ['Lập phiếu xuất', 'Phiếu theo nghiệp vụ → Xuất trung chuyển / trao đổi hoặc Xuất mượn. Độ khô xuất ghi sổ tự tính bình quân thời điểm của kho xuất.', 'khoi'],
    ['Ghi độ khô thực tế', 'Trung chuyển / trao đổi: độ khô nhập thực tế ở phiếu nhập đi cặp. Trả mượn: độ khô giao dịch. Tích "Lấy theo độ khô xuất" nếu không có số thực tế.', 'tablet'],
    ['Phiếu chênh lệch tự sinh', 'Chênh BDMT xuất ghi sổ − BDMT thực tế ghi ngay tại kho xuất (phiếu CL). Sửa phiếu gốc thì phiếu CL tự cập nhật; xem ở khối xuất hoặc Nhật ký (TU_DONG).', 'khoi']]],
  ['Khi có tàu xuất bán', 'Xuất bán theo chứng thư, chốt kho TS sau tàu', [
    ['Tạo phiếu từ chứng thư', 'Tất cả phiếu → nút Thêm phiếu ▾ (góc phải, phía trên bảng) → 📎 Phiếu xuất bán từ chứng thư (PDF)… → chọn file PDF → tích nội dung cần điền → Tạo phiếu → chọn kho xuất, lô → Thêm phiếu. Ngày chứng thư thành ngày xuất; người mua chưa có trong danh mục thì bấm ➕ Thêm đối tác.', 'phieu'],
    ['Ghi phiếu xuất bán', 'Khối Xuất bán: kho TS, MT theo cân / mớn nước, độ khô chứng thư giám định. Ghi sổ đúng theo chứng thư, không có phiếu chênh lệch.', 'khoi'],
    ['Đính kèm chứng thư PDF', 'Phiếu xuất đã lưu → mục File chứng thư (PDF) → Đính kèm PDF… để lưu bản sao file chứng thư vào thư mục dữ liệu; Mở để xem lại, Gỡ nếu đính sai.', 'khoi'],
    ['Kiểm tra kho TS', 'Nhập – xuất theo kho TS: hàng đưa ra cảng và hàng đã xuất tàu; phần còn lại là chênh giữa độ khô nhập và chứng thư.', 'nxt-kho'],
    ['Chốt kho TS → HAKDN', 'Kiểm kê & đóng lô → + Chốt kho: kho TS, ngày sau tàu, đúng lô, thực tế (thường 0 / 0), ghi kết quả vào HAKDN. Chênh BDMT chuyển về HAKDN một lần duy nhất.', 'dong-lo'],
    ['Gửi báo cáo ngày xuất tàu', 'Gửi báo cáo tồn ngày có xuất bán: phần mềm tự tick Cân đối BDMT xuất hàng (KL thực tế, độ ẩm theo chứng thư, điều chỉnh = 0 vì đã tất toán trong phần mềm).', 'gui-bao-cao']]],
  ['Cuối tháng', 'Khóa số liệu tháng', [
    ['Tỷ lệ tiêu hao tháng sau', 'Thêm tỷ lệ cho tháng – lô kế tiếp; thiếu thì phiếu sản xuất không được tính.', 'tieu-hao'],
    ['Kiểm tra tồn kho', 'Đối soát nhanh, bảo toàn tồn kho, phiếu gây lệch – xử lý hết lỗi trước khi khóa.', 'kiem-tra'],
    ['Đối chiếu số dư mượn', 'Sổ mượn / trả / trao đổi: đối chiếu với từng đối tác, lập phiếu bù trừ, in biên bản.', 'so-muon'],
    ['Cân đối định kỳ (nếu có giám định)', 'Nhập độ khô giám định của kho: giữ BDMT, điều chỉnh MT.', 'danh-gia'],
    ['Điều chỉnh âm kho (nếu có)', 'Kho này âm BDMT, kho kia dương BDMT cùng một chênh quy đổi (mưa): lập phiếu điều chỉnh âm kho có chứng từ, chuyển BDMT giữa hai kho, MT không đổi. Ghi sổ trước khi kiểm kê / đóng lô.', 'dcam'],
    ['Khóa sổ, sao lưu', 'Cân đối kho định kỳ → Khóa sổ đến hết tháng; Đối chiếu phiên bản → Chốt dữ liệu; sao lưu ra file.', 'cai-dat'],
    ['Đổi thư mục lưu dữ liệu', 'Cài đặt & sao lưu → Thư mục lưu dữ liệu → Đổi thư mục: nếu thư mục mới trống, dữ liệu và chứng thư được chép sang; nếu đã có dữ liệu thì chỉ chuyển sang dùng. App khởi động lại sau khi đổi.', 'cai-dat']]],
  ['Cuối lô (vét bãi xong)', 'Kiểm kê và đóng lô', [
    ['Xử lý hết nghi vấn', 'Dòng nghi vấn mức Cao của lô phải được sửa hoặc giải trình; Kiểm tra tồn kho phải khớp.', 'kiem-tra'],
    ['Kiểm kê & đóng lô', 'Nhập tồn thực tế BDMT, độ khô, giải trình từng kho; Đóng lô: kết quả lô = thực tế − sổ, MT và BDMT của lô về 0, tồn thực tế thành tồn đầu lô sau.', 'dong-lo'],
    ['Cần sửa sau khi đóng', 'Mở lại lô (ghi lý do) → sửa phiếu → đóng lại (số kiểm kê cũ điền sẵn). Hoặc Tính lại kết quả lô giữ nguyên số thực tế.', 'dong-lo'],
    ['Báo cáo kết quả lô', 'Báo cáo in ấn → Báo cáo kết quả lô.', 'bao-cao'],
    ['Gửi báo cáo ngày kiểm kê', 'Gửi báo cáo tồn ngày kiểm kê: phần mềm tự tick Kiểm kê vét bãi (KL còn lại, chênh lệch) và điền Điều chỉnh KL để định mức trên Web App không bị lệch.', 'gui-bao-cao']]],
];
VIEWS['huong-dan'] = {
  html() {
    const tabs = `<div class="tabs"><a href="#huong-dan" data-hd="qt" class="${HD.tab === 'qt' ? 'on' : ''}">Quy trình làm việc</a><a href="#huong-dan" data-hd="hd" class="${HD.tab === 'hd' ? 'on' : ''}">Hướng dẫn sử dụng</a></div>`;
    if (HD.tab === 'qt') return tabs + QUY_TRINH.map(([t, sub, steps]) => `<div class="panel"><header><h2>${esc(t)}</h2><span class="hint">${esc(sub)}</span></header>
      <div class="qt">${steps.map(([n, d, go], i) => `${i ? '<div class="qt-ar">→</div>' : ''}<div class="qt-st"><div class="qt-n">${i + 1}</div><b>${esc(n)}</b><p>${esc(d)}</p><a href="#${go === 'cai-dat' ? 'cai-dat?tab=saoluu' : go}" class="btn sm">Mở màn hình</a></div>`).join('')}</div></div>`).join('');
    const html = window.HUONG_DAN_HTML || '<p>Chưa có nội dung hướng dẫn.</p>';
    return tabs + `<div class="hd-wrap"><aside class="panel hd-toc"><div class="pad"><input type="search" id="hd_q" placeholder="Tìm trong hướng dẫn…" value="${esc(HD.q)}" style="width:100%"></div><nav id="hd_nav"></nav></aside><article class="panel hd-body" id="hd_body">${html}</article></div>`;
  },
  bind() {
    document.querySelectorAll('[data-hd]').forEach(a => a.onclick = e => { e.preventDefault(); HD.tab = a.dataset.hd; render(); });
    const body = $('#hd_body'); if (!body) return;
    const hs = [...body.querySelectorAll('h2, h3')];
    hs.forEach((h, i) => (h.id = 'hd' + i));
    $('#hd_nav').innerHTML = hs.map((h, i) => `<a href="#huong-dan" data-to="hd${i}" class="${h.tagName === 'H3' ? 'l3' : ''}">${esc(h.textContent)}</a>`).join('');
    document.querySelectorAll('#hd_nav a').forEach(a => a.onclick = e => { e.preventDefault(); const t = document.getElementById(a.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const hl = q => {
      body.querySelectorAll('mark').forEach(m => m.replaceWith(m.textContent)); body.normalize();
      if (!q) return;
      const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = []; let n; const ql = q.toLowerCase();
      while ((n = w.nextNode())) if (n.nodeValue.toLowerCase().includes(ql)) nodes.push(n);
      nodes.forEach(nd => { const i = nd.nodeValue.toLowerCase().indexOf(ql), r = document.createRange(); r.setStart(nd, i); r.setEnd(nd, i + q.length); const m = document.createElement('mark'); r.surroundContents(m); });
      const f = body.querySelector('mark'); if (f) f.scrollIntoView({ block: 'center' });
    };
    $('#hd_q').oninput = e => { HD.q = e.target.value; clearTimeout(this.t); this.t = setTimeout(() => hl(HD.q.trim()), 250); };
    if (HD.q) hl(HD.q);
  },
};
