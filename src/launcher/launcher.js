'use strict';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const say = (text, ok) => { const m = $('msg'); m.className = text ? 'msg ' + (ok ? 'ok' : 'err') : ''; m.textContent = text || ''; };
let sel = null, entries = [];

async function send(payload) {
  const btns = [...document.querySelectorAll('button')];
  btns.forEach(b => { b.disabled = true; });
  say('Đang xử lý…', true);
  try {
    const r = await window.hakLauncher.submit(payload);
    if (r && !r.ok) say(r.error, false); else if (payload.action !== 'cancel') say('Đang mở…', true);
  } catch (e) { say('Có lỗi: ' + (e && e.message || e), false); }
  if ($('msg').classList.contains('err')) btns.forEach(b => { b.disabled = false; });
  if (entries && !entries.length && $('open')) $('open').disabled = true;
}
function drawList(last) {
  const box = $('list'); box.textContent = '';
  if (!entries.length) { box.appendChild(el('p', 'muted', 'Chưa có công ty nào. Chọn "Thêm công ty mới" hoặc "Mở dữ liệu có sẵn".')); $('open').disabled = true; return; }
  if (!entries.some(c => c.mst === sel)) sel = (entries.find(c => c.mst === last) || entries[0]).mst;
  for (const c of entries) {
    const row = el('label', 'co' + (c.exists ? '' : ' missing'));
    const r = el('input'); r.type = 'radio'; r.name = 'co'; r.value = c.mst; r.checked = c.mst === sel;
    r.onchange = () => { sel = c.mst; };
    row.ondblclick = () => { sel = c.mst; r.checked = true; $('open').click(); };
    const info = el('span', 'info');
    info.appendChild(el('b', null, c.ten || '(chưa có tên)'));
    info.appendChild(el('span', 'muted', 'MST ' + c.mst));
    info.appendChild(el('span', 'path', c.dir + (c.exists ? '' : '  — không thấy dữ liệu (ổ đĩa chưa cắm?)')));
    const del = el('button', 'link', 'Bỏ khỏi danh sách'); del.type = 'button';
    del.onclick = async ev => { ev.preventDefault(); if (!confirm('Bỏ công ty này khỏi danh sách? Dữ liệu trong thư mục KHÔNG bị xóa; có thể mở lại bằng "Mở dữ liệu có sẵn".')) return; entries = await window.hakLauncher.remove(c.mst); drawList(sel); };
    const mv = el('button', 'link', 'Đổi đường dẫn…'); mv.type = 'button';
    mv.onclick = async ev => {
      ev.preventDefault();
      const d = await window.hakLauncher.browse({ title: 'Chọn thư mục chứa dữ liệu của công ty này (có kho.sqlite)', defaultPath: c.dir });
      if (!d) return;
      const res = await window.hakLauncher.relocate(c.mst, d.path);
      if (!res || !res.ok) return say((res && res.error) || 'Không đổi được đường dẫn.', false);
      entries = res.entries; say('✓ Đã đổi đường dẫn dữ liệu của ' + (c.ten || c.mst) + '.', true); drawList(c.mst);
    };
    const acts = el('span', 'acts'); acts.append(mv, del);
    row.append(r, info, acts); box.appendChild(row);
  }
  $('open').disabled = false;
}
async function startPick(init) {
  $('title').textContent = 'Chọn dữ liệu công ty';
  $('sub').textContent = 'Mỗi công ty có dữ liệu và giấy phép riêng. Chọn công ty cần mở.';
  $('pick').hidden = false; entries = init.entries; drawList(init.last);
  $('open').onclick = () => send({ action: 'open', mst: sel });
  $('add').onclick = () => send({ action: 'add' });
  $('existing').onclick = async () => { const r = await window.hakLauncher.browse({ title: 'Chọn thư mục có dữ liệu kho (chứa kho.sqlite)' }); if (r) send({ action: 'existing', dir: r.path }); };
  $('quit').onclick = () => send({ action: 'cancel' });
}
function startCreate(init) {
  $('title').textContent = 'Tạo dữ liệu mới cho công ty trong giấy phép';
  $('sub').textContent = init.reason || '';
  $('create').hidden = false;
  $('cName').textContent = init.company.TenCty; $('cMst').textContent = init.company.MST; $('cAddr').textContent = init.company.DiaChi || '';
  $('addrL').hidden = $('cAddr').hidden = !init.company.DiaChi;
  $('dir').value = init.suggested || '';
  $('browse').onclick = async () => { const r = await window.hakLauncher.browse({ title: 'Chọn thư mục lưu dữ liệu mới', defaultPath: $('dir').value }); if (r) { $('dir').value = r.path; say(''); } };
  $('go').onclick = () => { if (!$('dir').value.trim()) return say('Hãy chọn thư mục lưu dữ liệu.', false); send({ action: 'create', dir: $('dir').value.trim() }); };
  $('back').onclick = () => send({ action: 'cancel' });
}
window.hakLauncher.init().then(init => init.mode === 'create' ? startCreate(init) : startPick(init));
