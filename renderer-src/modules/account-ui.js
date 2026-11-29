// Thiết lập và đăng nhập cho bản ứng dụng cài trên máy.
function accountError(error) {
  return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function accountDialog(initialMode) {
  const d = $('#account_dialog');
  const required = initialMode === 'setup' || initialMode === 'login';

  return new Promise(resolve => {
    let busy = false;
    const complete = result => {
      if (d.open) d.close();
      d.replaceChildren();
      resolve(result);
    };
    d.oncancel = e => { e.preventDefault(); if (!required && !busy) complete(null); };

    async function submit(action, ...args) {
      if (busy) return;
      busy = true;
      const buttons = [...d.querySelectorAll('button')];
      buttons.forEach(b => { b.disabled = true; });
      try {
        complete(await action(...args));
      } catch (error) {
        d.querySelector('[role="alert"]').textContent = accountError(error);
        const passwords = d.querySelectorAll('input[type="password"]');
        passwords.forEach(input => { input.value = ''; });
        passwords[0]?.focus();
      } finally {
        busy = false;
        buttons.forEach(b => { b.disabled = false; });
      }
    }

    function show(mode) {
      if (mode === 'setup') {
        d.innerHTML = `<h2 id="account_title">Thiết lập lần đầu</h2>
          <p>Chọn cách sử dụng HAK Kho Offline. Bạn có thể đổi trong Cài đặt.</p>
          <p role="alert" class="neg"></p>
          <footer><button type="button" class="btn" id="account_skip">Bỏ qua · 1 người sử dụng</button>
          <button type="button" class="btn pri" id="account_create">Sử dụng tài khoản đăng nhập</button></footer>`;
        d.querySelector('#account_skip').onclick = () => submit(window.native.accountSingle);
        d.querySelector('#account_create').onclick = () => show('enable');
        return;
      }
      const creating = mode === 'enable';
      const disabling = mode === 'disable';
      const title = creating ? 'Tạo tài khoản đăng nhập' : disabling ? 'Chuyển sang 1 người sử dụng' : 'Đăng nhập HAK Kho Offline';
      d.innerHTML = `<h2 id="account_title">${title}</h2>
        ${disabling ? '<p>Nhập tên đăng nhập và mật khẩu hiện tại để xác nhận.</p>' : ''}
        <form>
          <div class="form">
            <label for="account_username">Tên đăng nhập</label>
            <input id="account_username" name="username" autocomplete="username" maxlength="64" required>
            <label for="account_password">Mật khẩu</label>
            <input id="account_password" name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}" maxlength="256" required>
            ${creating ? '<label for="account_repeat">Nhập lại mật khẩu</label><input id="account_repeat" name="repeat" type="password" autocomplete="new-password" maxlength="256" required>' : ''}
          </div>
          <p role="alert" class="neg"></p>
          <footer>${mode === 'login' ? '' : `<button type="button" class="btn" id="account_back">${required ? 'Quay lại' : 'Hủy'}</button>`}
            <button type="submit" class="btn pri">${creating ? 'Tạo tài khoản' : disabling ? 'Xác nhận' : 'Đăng nhập'}</button></footer>
        </form>`;
      const back = d.querySelector('#account_back');
      if (back) back.onclick = () => required ? show('setup') : complete(null);
      d.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const f = e.currentTarget.elements;
        if (creating && f.password.value !== f.repeat.value) {
          d.querySelector('[role="alert"]').textContent = 'Mật khẩu nhập lại chưa khớp.';
          f.repeat.focus();
          return;
        }
        const action = creating ? window.native.accountEnable : disabling ? window.native.accountSingle : window.native.accountLogin;
        submit(action, f.username.value, f.password.value);
      };
      d.querySelector('#account_username').focus();
    }

    show(initialMode);
    d.showModal();
  });
}

async function startAccount() {
  try {
    access = await window.native.accountStatus();
    if (!access.canAccess) access = await accountDialog(access.mode === 'setup' ? 'setup' : 'login');
    return access.canAccess;
  } catch (error) {
    const d = $('#account_dialog');
    d.textContent = accountError(error);
    d.oncancel = e => e.preventDefault();
    if (!d.open) d.showModal();
    return false;
  }
}

async function changeAccountMode() {
  const next = await accountDialog(access.mode === 'account' ? 'disable' : 'enable');
  if (!next) return;
  access = next;
  render();
  toast(access.mode === 'account' ? 'Đã bật đăng nhập bằng tài khoản.' : 'Đã chuyển sang 1 người sử dụng.');
}
