// Mô-đun: import-kho-cu. Build ghép vào app.js tại dấu «MODULE:import-kho-cu» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= IMPORT FILE KHO CŨ (một lần) =================
let importMode = 'main';
async function handleKhoImport(file) {
  if (!file) return;
  let parsed;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    parsed = E.parseWorkbook(wb, XLSX, file.name);
  } catch (e) { return toast('Không đọc được file: ' + e.message); }
  const rp = parsed.report;
  if (!parsed.phieu.length) return modal('Không nhận ra dữ liệu kho', `<div class="msg err">File "${esc(file.name)}" không có sheet NL_NHAPTT / NL_NHAPSX / NL_XUATKHO đúng cấu trúc.</div>${rp.warnings.map(w => `<div class="msg warn">${esc(w)}</div>`).join('')}`);
  const t = E.sumRows(E.thNxt(parsed.phieu, parsed.tieuHao));
  const iss = E.validate(parsed.phieu, parsed.tieuHao, cfg(), todayISO());
  const c = l => iss.filter(i => i.level === l).length;
  const defName = file.name.replace(/\.[^.]+$/, '');
  const body = `<div class="kv">${Object.entries(rp.sheets).map(([k, v]) => `<span>${esc(v.sheet)}</span><b>${v.rows} dòng</b>`).join('')}</div>
  <table class="g" style="margin:12px 0"><tbody><tr><td>Tổng nhập</td><td class="num">${f2(t.tnMT)} MT</td><td class="num">${f2(t.tnBD)} BDMT</td></tr><tr><td>Tổng xuất</td><td class="num">${f2(t.xMT)} MT</td><td class="num">${f2(t.xBD)} BDMT</td></tr><tr><td><b>Tồn</b></td><td class="num ${sgn(t.clMT)}"><b>${f2(t.clMT)}</b> MT</td><td class="num ${sgn(t.clBD)}"><b>${f2(t.clBD)}</b> BDMT</td></tr></tbody></table>
  <div class="msg ${c('CAO') ? 'err' : 'ok'}">Phát hiện ${iss.length} nghi vấn: ${c('CAO')} cao, ${c('TRUNG_BINH')} trung bình, ${c('THAP')} thấp.</div>
  ${rp.warnings.map(w => `<div class="msg warn">${esc(w)}</div>`).join('')}
  <div class="form" style="margin-top:10px"><label for="i_name">Tên bản chốt</label><input id="i_name" value="${esc(defName)}"></div>
  ${S.phieu.length && importMode === 'main' ? '<p class="muted">Dữ liệu chính hiện tại sẽ được chốt lại trước khi thay, để có thể đối chiếu hoặc quay lại.</p>' : ''}`;
  const btns = [{ label: 'Huỷ' }, { label: 'Chỉ lưu để đối chiếu', fn: d => { addSnapshot(d.querySelector('#i_name').value.trim() || defName, file.name, parsed); log('NHAP_DOI_CHIEU', null, `${file.name}: ${parsed.phieu.length} phiếu`); save(); location.hash = 'doi-chieu'; render(); toast('Đã lưu bản để đối chiếu.'); } }];
  btns.push({ label: 'Dùng làm dữ liệu chính', cls: 'pri', fn: d => {
    snapshotUndo();
    if (S.phieu.length) addSnapshot('Trước khi nhập ' + file.name, 'Tự động');
    addSnapshot(d.querySelector('#i_name').value.trim() || defName, file.name, parsed);
    S.phieu = parsed.phieu; S.tieuHao = parsed.tieuHao; S.source = file.name;
    log('NHAP_EXCEL', null, `${file.name}: ${parsed.phieu.length} phiếu, ${parsed.tieuHao.length} dòng tiêu hao`);
    save(); render(); toast('Đã nhập dữ liệu.');
  } });
  if (importMode === 'snapshot') btns.pop();
  modal(`Nhập ${file.name}`, body, btns);
  importMode = 'main';
}
