// Mã giao diện Launcher (tách khỏi launcher.html để CSP không cần 'unsafe-inline' cho script).
let selectedId = null, currentList = [], renewToken = null;
const fmtTime = ms => ms ? new Date(ms).toLocaleString('vi-VN') : '—';
const fmtExp = s => s ? new Date(s * 1000).toLocaleDateString('vi-VN') : '—';
const badge = st => {
  if (st === 'active') return '<span class="badge b-ok">Hợp lệ</span>';
  if (st === 'expiring_soon') return '<span class="badge b-warn">Sắp hết hạn</span>';
  if (st === 'license_expired') return '<span class="badge b-err">Hết hạn</span>';
  if (st === 'clock_anomaly') return '<span class="badge b-err">Bất thường đồng hồ</span>';
  return '<span class="badge b-warn">' + st + '</span>';
};
async function load() {
  currentList = await window.launcherApi.list(document.getElementById('search').value);
  const tb = document.getElementById('rows');
  tb.innerHTML = '';
  for (const p of currentList) {
    const tr = document.createElement('tr');
    if (p.companyId === selectedId) tr.className = 'sel';
    tr.innerHTML = `<td></td><td></td><td></td><td>${badge(p.licenseStatus)}</td><td></td><td></td>`;
    tr.children[0].textContent = p.tenCty;
    tr.children[1].textContent = p.mst || '—';
    tr.children[2].textContent = fmtExp(p.expiresAt);
    tr.children[4].textContent = p.accountMode === 'account' ? 'Nhiều tài khoản' : 'Một người';
    tr.children[5].textContent = fmtTime(p.lastUsedAt);
    tr.onclick = () => { selectedId = p.companyId; updateButtons(); renderSelection(); };
    tb.appendChild(tr);
  }
  updateButtons();
}
function renderSelection() {
  const trs = document.getElementById('rows').children;
  currentList.forEach((p, i) => { if (trs[i]) trs[i].className = p.companyId === selectedId ? 'sel' : ''; });
}
function updateButtons() {
  document.getElementById('btnOpen').disabled = !selectedId;
  document.getElementById('btnRenew').disabled = !selectedId;
}
document.getElementById('search').oninput = load;
document.getElementById('btnOpen').onclick = async () => { if (selectedId) await window.launcherApi.open(selectedId); };
document.getElementById('btnQuit').onclick = () => window.launcherApi.quit();
document.getElementById('btnRenew').onclick = () => {
  if (!selectedId) return;
  renewToken = null;
  document.getElementById('renewMsg').textContent = '';
  document.getElementById('renewAuthRow').style.display = 'flex';
  document.getElementById('renewFlow').style.display = 'none';
  document.getElementById('renewPanel').style.display = 'block';
};
document.getElementById('btnCancelRenew').onclick = async () => {
  if (selectedId) await window.launcherApi.renewCancel({ companyId: selectedId });
  document.getElementById('renewPanel').style.display = 'none';
};
document.getElementById('btnCloseRenew').onclick = document.getElementById('btnCancelRenew').onclick;
document.getElementById('btnAuth').onclick = async () => {
  const msg = document.getElementById('renewMsg');
  try {
    const auth = await window.launcherApi.renewAuth({ companyId: selectedId, username: document.getElementById('authUser').value, password: document.getElementById('authPass').value });
    renewToken = auth.token;
    const st = await window.launcherApi.renewStart({ companyId: selectedId, token: renewToken });
    document.getElementById('reqWire').value = st.request;
    document.getElementById('renewAuthRow').style.display = 'none';
    document.getElementById('renewFlow').style.display = 'block';
    msg.className = 'msg ok'; msg.textContent = 'Đã tạo mã yêu cầu gia hạn.';
  } catch (e) { msg.className = 'msg'; msg.textContent = e.message || String(e); }
};
document.getElementById('btnResp').onclick = async () => {
  const msg = document.getElementById('renewMsg');
  const r = await window.launcherApi.renewResponse({ companyId: selectedId, token: renewToken, code: document.getElementById('respCode').value });
  msg.className = r.ok ? 'msg ok' : 'msg';
  msg.textContent = r.ok ? 'Mã HAKA4 hợp lệ. Hãy chọn file .haksetup.' : (r.error || 'Mã không hợp lệ.');
};
document.getElementById('btnSetup').onclick = async () => {
  const msg = document.getElementById('renewMsg');
  const r = await window.launcherApi.renewSetup({ companyId: selectedId, token: renewToken });
  if (r.canceled) return;
  msg.className = r.ok ? 'msg ok' : 'msg';
  msg.textContent = r.ok ? 'Gia hạn thành công!' : (r.error || 'Không nạp được file.');
  if (r.ok) await load();
};
load();
