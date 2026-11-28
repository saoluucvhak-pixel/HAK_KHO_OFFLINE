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
$('copy').onclick = async () => { await window.hakLicense.copy($('request').value); note('m2', 'Đã sao chép mã yêu cầu.', true); };
$('renew').onclick = async () => { show(await window.hakLicense.newRequest()); $('response').value = ''; clear('m3'); note('m2', 'Đã tạo mã yêu cầu mới. Mã cũ không còn dùng được.', true); };
$('check').onclick = async () => {
  clear('m3'); const r = await window.hakLicense.submitResponse($('response').value);
  if (r.ok) { $('pick').disabled = false; note('m2', 'Mã phản hồi hợp lệ. Tiếp tục nạp file .haksetup ở bước 3.', true); } else { $('pick').disabled = true; note('m2', r.error || 'Mã phản hồi không hợp lệ.', false); }
};
$('pick').onclick = async () => {
  const r = await window.hakLicense.pickSetup();
  if (r.canceled) return;
  if (!r.ok) return note('m3', r.error || 'File không hợp lệ.', false);
  note('m3', 'Đã kích hoạt, giấy phép có hiệu lực đến ' + r.expires + '. Đang mở ứng dụng…', true);
  setTimeout(() => window.hakLicense.done(), 700);
};
$('quit').onclick = () => window.close();
window.hakLicense.state().then(show);
