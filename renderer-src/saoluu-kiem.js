'use strict';
// Kiểm tra cấu trúc file sao lưu JSON + tóm tắt số liệu để so sánh trước / sau khi khôi phục.
// Universal Module: dùng được trong Node.js (require) lẫn trình duyệt (window.HakSaoLuu); không phụ thuộc DOM.
(function (root) {
  const APP = 'kho-dam-keo-hak', VERSION_MAX = 2;
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  // Tóm tắt một trạng thái: số phiếu (không tính đã xóa), số lô (đợt), ngày phiếu cuối, số bản chốt
  function tomTat(st) {
    st = isObj(st) ? st : {};
    const ps = Array.isArray(st.phieu) ? st.phieu.filter(isObj) : [];
    const hoatDong = ps.filter(p => !p.deleted);
    const lo = new Set(hoatDong.map(p => p.dot).filter(x => x != null && x !== ''));
    let ngayCuoi = null; hoatDong.forEach(p => { if (typeof p.ngay === 'string' && (!ngayCuoi || p.ngay > ngayCuoi)) ngayCuoi = p.ngay; });
    return { phieu: hoatDong.length, phieuTong: ps.length, lo: lo.size, ngayCuoi, snapshots: Array.isArray(st.snapshots) ? st.snapshots.length : 0 };
  }
  // Trả về { ok, errors[], warnings[], tomTat }. Thông báo bằng tiếng Việt, đủ rõ để người dùng biết file hỏng ở đâu.
  function kiemCauTruc(j) {
    const errors = [], warnings = [];
    if (!isObj(j)) { errors.push('Nội dung file không phải một bản sao lưu (phải là đối tượng JSON).'); return { ok: false, errors, warnings, tomTat: null }; }
    if (j.app !== APP) errors.push(j.app == null ? 'Thiếu dấu nhận diện "app": đây không phải file sao lưu toàn bộ của ứng dụng này (có thể là file trao đổi dữ liệu).' : `Dấu nhận diện "app" là "${String(j.app).slice(0, 40)}", không phải file sao lưu của ứng dụng này.`);
    if (j.version == null) errors.push('Thiếu số phiên bản định dạng ("version").');
    else if (!Number.isInteger(j.version) || j.version < 1) errors.push('Số phiên bản định dạng ("version") không hợp lệ: ' + JSON.stringify(j.version).slice(0, 30));
    else if (j.version > VERSION_MAX) errors.push(`File sao lưu có định dạng phiên bản ${j.version}, mới hơn bản ứng dụng này hỗ trợ (tối đa ${VERSION_MAX}). Hãy cập nhật ứng dụng.`);
    if (!isObj(j.state)) { errors.push('Thiếu phần dữ liệu ("state") hoặc sai kiểu.'); return { ok: false, errors, warnings, tomTat: null }; }
    const st = j.state;
    for (const k of ['phieu', 'snapshots']) if (!Array.isArray(st[k])) errors.push(`Thiếu danh sách bắt buộc "state.${k}" (hoặc không phải mảng).`);
    for (const k of ['tieuHao', 'kiemKe', 'log', 'canXe']) {
      if (st[k] === undefined) { if (k === 'tieuHao') warnings.push('Không có "state.tieuHao" (tỷ lệ tiêu hao) – sẽ để trống.'); }
      else if (!Array.isArray(st[k])) errors.push(`"state.${k}" phải là một mảng.`);
    }
    for (const k of ['cfg', 'canMap', 'reviewed']) if (st[k] != null && !isObj(st[k])) errors.push(`"state.${k}" phải là một đối tượng.`);
    if (Array.isArray(st.phieu)) {
      const seen = new Map(), dup = new Set(); let sai = 0, thieuId = 0;
      st.phieu.forEach((p, i) => {
        if (!isObj(p)) { if (++sai <= 3) errors.push(`Phiếu thứ ${i + 1} không phải đối tượng.`); return; }
        if (typeof p.id !== 'string' || !p.id) { if (++thieuId <= 3) errors.push(`Phiếu thứ ${i + 1} thiếu mã ("id").`); return; }
        if (seen.has(p.id)) dup.add(p.id); else seen.set(p.id, i);
      });
      if (sai > 3) errors.push(`… và ${sai - 3} phiếu khác không phải đối tượng.`);
      if (thieuId > 3) errors.push(`… và ${thieuId - 3} phiếu khác thiếu mã.`);
      if (dup.size) errors.push(`Có ${dup.size} mã phiếu bị trùng (ví dụ: ${[...dup].slice(0, 3).join(', ')}).`);
    }
    if (Array.isArray(st.snapshots)) {
      const ids = new Set(); let d = 0;
      st.snapshots.forEach(s => { if (!isObj(s)) return; if (s.id != null) { if (ids.has(s.id)) d++; else ids.add(s.id); } });
      if (d) errors.push(`Có ${d} bản chốt bị trùng mã.`);
    }
    if (j.chungThu != null && !isObj(j.chungThu)) errors.push('"chungThu" phải là một đối tượng (tên file → nội dung).');
    if (j.luuTru != null && !isObj(j.luuTru)) errors.push('"luuTru" phải là một đối tượng (tên tệp → nội dung).');
    if (j.savedAt != null && isNaN(new Date(j.savedAt))) warnings.push('Thời điểm sao lưu ("savedAt") không đọc được.');
    return { ok: errors.length === 0, errors, warnings, tomTat: errors.length ? (Array.isArray(st.phieu) ? tomTat(st) : null) : tomTat(st) };
  }
  root.HakSaoLuu = { APP, VERSION_MAX, kiemCauTruc, tomTat };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HakSaoLuu;
})(typeof window !== 'undefined' ? window : globalThis);
