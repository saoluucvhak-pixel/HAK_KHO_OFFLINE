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
          <footer>${mode === 'login' ? '<button type="button" class="btn" id="account_forgot">Quên mật khẩu quản trị</button>' : `<button type="button" class="btn" id="account_back">${required ? 'Quay lại' : 'Hủy'}</button>`}
            <button type="submit" class="btn pri">${creating ? 'Tạo tài khoản' : disabling ? 'Xác nhận' : 'Đăng nhập'}</button></footer>
        </form>`;
      const forgot = d.querySelector('#account_forgot');
      if (forgot) forgot.onclick = () => showReset();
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

    // Quên mật khẩu quản trị: khôi phục bằng cấp phép HAK (HAK4 → HAKA4 + .haksetup), rồi đặt mật khẩu mới. Tài khoản và dữ liệu giữ nguyên.
    async function showReset(forceNew) {
      const say = (text, ok) => { const a = d.querySelector('[role="alert"]'); a.className = ok ? 'pos' : 'neg'; a.textContent = text; };
      const guard = async fn => { try { return await fn(); } catch (error) { say(accountError(error)); } };
      d.innerHTML = `<h2 id="account_title">Quên mật khẩu quản trị</h2>
        <p>Làm theo 3 bước. Tài khoản và dữ liệu kho được giữ nguyên, chỉ đổi mật khẩu.</p>
        <p><b>Bước 1.</b> Gửi mã yêu cầu dưới đây cho HAK:</p>
        <textarea id="reset_request" readonly rows="4" style="width:100%;font-family:monospace;font-size:12px"></textarea>
        <p><button type="button" class="btn sm" id="reset_copy">Sao chép mã</button> <button type="button" class="btn sm" id="reset_new">Tạo mã mới</button></p>
        <p><b>Bước 2.</b> HAK trả lại mã phản hồi <code>HAKA4…</code> và file <code>.haksetup</code>. Dán mã phản hồi:</p>
        <textarea id="reset_code" rows="3" style="width:100%;font-family:monospace;font-size:12px" placeholder="HAKA4.…"></textarea>
        <p><b>Bước 3.</b> Chọn file <code>.haksetup</code> HAK đã cấp cho mã này:</p>
        <p><button type="button" class="btn pri" id="reset_file">Kiểm tra và chọn file .haksetup…</button></p>
        <p role="alert" class="neg"></p>
        <footer><button type="button" class="btn" id="reset_back">Quay lại đăng nhập</button></footer>`;
      d.querySelector('#reset_back').onclick = () => show('login');
      const area = d.querySelector('#reset_request');
      const load = async fresh => { const r = await window.native.accountResetRequest(fresh); area.value = r.request; if (fresh) say('Đã tạo mã yêu cầu mới. Mã phản hồi của mã cũ không còn dùng được.', true); };
      await guard(() => load(!!forceNew));
      d.querySelector('#reset_new').onclick = () => guard(() => load(true));
      d.querySelector('#reset_copy').onclick = () => guard(async () => { try { await navigator.clipboard.writeText(area.value); say('Đã sao chép mã yêu cầu.', true); } catch (e) { area.select(); say('Hãy nhấn Ctrl+C để sao chép mã đang chọn.', true); } });
      d.querySelector('#reset_file').onclick = () => guard(async () => {
        await window.native.accountResetResponse(d.querySelector('#reset_code').value);
        const r = await window.native.accountResetSetup();
        if (!r.ok) { say('Chưa chọn file .haksetup.'); return; }
        showNewPassword();
      });
    }
    function showNewPassword() {
      d.innerHTML = `<h2 id="account_title">Đặt mật khẩu quản trị mới</h2>
        <p>Giấy phép HAK đã được xác minh. Nhập mật khẩu mới (tên đăng nhập giữ nguyên).</p>
        <form><div class="form">
          <label for="reset_pw">Mật khẩu mới</label><input id="reset_pw" name="password" type="password" autocomplete="new-password" maxlength="256" required>
          <label for="reset_pw2">Nhập lại mật khẩu</label><input id="reset_pw2" name="repeat" type="password" autocomplete="new-password" maxlength="256" required>
        </div><p role="alert" class="neg"></p>
        <footer><button type="submit" class="btn pri">Đặt mật khẩu mới</button></footer></form>`;
      d.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const f = e.currentTarget.elements;
        if (f.password.value !== f.repeat.value) { d.querySelector('[role="alert"]').textContent = 'Mật khẩu nhập lại chưa khớp.'; f.repeat.focus(); return; }
        submit(window.native.accountResetPassword, f.password.value);
      };
      d.querySelector('#reset_pw').focus();
    }

    show(initialMode);
    d.showModal();
  });
}

// Công ty đang làm việc + nút đổi công ty (hiện khi bật cấp phép) + dải báo chế độ chỉ xem khi giấy phép hết hạn
function showCompanyBar() {
  const b = $('#bCty'); if (!b) return;
  const ten = licInfo && (licInfo.companyName || (licInfo.company && licInfo.company.TenCty));
  const on = !!(licInfo && (licInfo.enforced || licInfo.readOnly) && ten);
  b.hidden = !on;
  if (on) {
    $('#bCtyTen').textContent = ten; b.title = 'Đang làm việc với: ' + ten + '. Bấm để đổi sang công ty khác.';
    b.onclick = () => modal('Đổi công ty', `<p>Đang làm việc với <b>${esc(ten)}</b>.</p><p>Chọn "Đổi công ty" để lưu dữ liệu đang mở rồi quay lại màn chọn công ty (hoặc thêm công ty mới bằng giấy phép khác).</p>`,
      [{ label: 'Đổi công ty', cls: 'pri', fn: async () => { try { await window.native.switchCompany(); } catch (e) { toast('Không đổi được công ty: ' + (e && e.message || e)); } } }, { label: 'Ở lại' }]);
  }
  const old = $('#roBanner'); if (old) old.remove();
  if (licInfo && licInfo.readOnly) { const d = document.createElement('div'); d.id = 'roBanner'; d.setAttribute('role', 'alert'); d.textContent = 'Giấy phép đã hết hạn: dữ liệu chỉ xem được, không sửa được. Nhờ HAK cấp lại giấy phép hoặc đổi sang công ty khác.'; $('#top').after(d); }
}

async function startAccount() {
  try {
    access = await window.native.accountStatus();
    if (!access.canAccess) access = await accountDialog(access.mode === 'setup' ? 'setup' : 'login');
    if (access.canAccess) {
      try { licInfo = await window.native.licenseInfo(); } catch (e) { licInfo = null; }
      showCompanyBar();
      // Thông báo về công ty theo giấy phép (đã gắn / cập nhật / tách dữ liệu cũ): hiện một lần cho người dùng, không chỉ ghi nhật ký
      if (licInfo && Array.isArray(licInfo.notices) && licInfo.notices.length) {
        const ns = licInfo.notices; licInfo.notices = [];
        setTimeout(() => modal(ns.length === 1 ? ns[0].title : 'Thông tin công ty theo giấy phép', ns.map(n => `<p style="white-space:pre-wrap">${esc(n.text)}</p>`).join(''), [{ label: 'Đã hiểu', cls: 'pri' }]), 900);
      }
    }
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
