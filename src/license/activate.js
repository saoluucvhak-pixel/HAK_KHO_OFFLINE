'use strict';
const $ = id => document.getElementById(id);
const note = (id, text, ok) => { const el = $(id); el.className = 'msg ' + (ok ? 'ok' : 'err'); el.textContent = text; };
const clear = id => { $(id).className = ''; $(id).textContent = ''; };
function show(s) {
  if (!s || !s.ok) return;
  $('app').textContent = s.appName; $('product').textContent = s.product; $('machine').textContent = s.machine; $('request').value = s.request;
  $('reason').textContent = s.reason ? s.reason + ' Làm theo 3 bước dưới đây để kích hoạt.' : '';
  $('pick').disabled = !s.unlocked;
  if (s.unlocked) note('m2', 'Mã phản hồi hợp lệ. Tiếp tục nạp file .haksetup ở bước 3.', true); else clear('m2');
}
// Mỗi nút có phản hồi ngay tại chỗ: đổi chữ nút + dòng thông báo ngay dưới nút, và khóa nút khi đang xử lý (tránh bấm lặp).
const flash = (btn, text, ms = 1800) => { const old = btn.dataset.label || (btn.dataset.label = btn.textContent); btn.textContent = text; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = old; }, ms); };
async function busy(btn, textBusy, fn) {
  if (btn.disabled) return;
  const old = btn.dataset.label || (btn.dataset.label = btn.textContent);
  btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = textBusy;
  let res;
  try { res = await fn(); }
  catch (e) { res = { ok: false, error: 'Có lỗi: ' + (e && e.message || e) }; }
  btn.removeAttribute('aria-busy'); btn.textContent = old;
  if (!(res && res.keepDisabled)) btn.disabled = false;
  return res;
}
$('copy').onclick = async () => { const r = await busy($('copy'), 'Đang sao chép…', async () => {
  const text = $('request').value;
  if (!text) return note('m1', 'Chưa có mã yêu cầu để sao chép.', false);
  let ok = false;
  try { const r = await window.hakLicense.copy(text); ok = !(r && r.ok === false); } catch (e) { ok = false; }
  if (!ok) { try { $('request').focus(); $('request').select(); ok = document.execCommand('copy'); } catch (e) { ok = false; } }
  if (ok) { note('m1', '✓ Đã sao chép mã yêu cầu (' + text.length + ' ký tự). Dán vào tin nhắn / email gửi HAK.', true); return { copied: true }; }
  else { $('request').focus(); $('request').select(); note('m1', 'Không sao chép tự động được. Mã đã được bôi đen: nhấn Ctrl+C để sao chép.', false); }
}); if (r && r.copied) flash($('copy'), '✓ Đã sao chép'); };
$('renew').onclick = () => busy($('renew'), 'Đang tạo mã mới…', async () => {
  show(await window.hakLicense.newRequest()); $('response').value = ''; clear('m3'); clear('m2');
  note('m1', '✓ Đã tạo mã yêu cầu mới. Mã cũ không còn dùng được — hãy gửi mã mới cho HAK.', true);
});
$('check').onclick = () => busy($('check'), 'Đang kiểm tra…', async () => {
  clear('m3');
  if (!$('response').value.trim()) { $('pick').disabled = true; return note('m2', 'Chưa nhập mã phản hồi HAKA4. Dán mã HAK gửi vào ô phía trên.', false); }
  const r = await window.hakLicense.submitResponse($('response').value);
  if (r.ok) { $('pick').disabled = false; note('m2', '✓ Mã phản hồi hợp lệ. Tiếp tục nạp file .haksetup ở bước 3.', true); } else { $('pick').disabled = true; note('m2', r.error || 'Mã phản hồi không hợp lệ.', false); }
});
$('pick').onclick = () => busy($('pick'), 'Đang đọc file…', async () => {
  clear('m3');
  const r = await window.hakLicense.pickSetup();
  if (r.canceled) return note('m3', 'Chưa chọn file nào.', false);
  if (!r.ok) return note('m3', r.error || 'File không hợp lệ.', false);
  note('m3', '✓ Đã kích hoạt, giấy phép có hiệu lực đến ' + r.expires + '. Đang mở ứng dụng…', true);
  $('pick').disabled = true; $('check').disabled = true; $('renew').disabled = true;
  setTimeout(() => window.hakLicense.done(), 700);
  return { ok: true, keepDisabled: true };
});
$('quit').onclick = () => window.close();
window.hakLicense.state().then(show);
