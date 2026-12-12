'use strict';
// Kiểm thử bộ cài Windows bằng một tiến trình do CI mở, không dùng hồ sơ thực tế.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeIssuer, issue } = require('../tests/helpers/hak-issuer');

async function waitFor(check, label) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await delay(150);
  }
  throw new Error(`Hết thời gian chờ ${label}`);
}

// Bản đã đóng gói luôn bắt buộc giấy phép HAK thật (không có đường tắt cho CI), nên luồng tài khoản được chạy bằng
// Electron + mã nguồn (appDir) với hồ sơ người dùng tạm; luồng cài đặt/nâng cấp của bản đóng gói đã được kiểm ở bước trước.
async function verify(exe, appDir) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-account-'));
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));

  const args = [...(appDir ? [appDir] : []), `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`];
  // Khôi phục mật khẩu bằng cấp phép: bên cấp GIẢ LẬP (khóa QA) + máy giả; chỉ có tác dụng khi chạy từ mã nguồn (bản đóng gói bỏ qua các biến này).
  const issuer = makeIssuer(), keyFile = path.join(profile, 'qa-issuer.jwk'), setupFile = path.join(profile, 'phan-hoi.haksetup');
  fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  const env = { ...process.env, HAK_LICENSE_QA_KEY: keyFile, HAK_LICENSE_QA_MACHINE: JSON.stringify({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' }), KHO_TEST_HAKSETUP: setupFile };
  const app = spawn(exe, args, { stdio: 'ignore', windowsHide: false, env });
  let socket;
  try {
    const page = await waitFor(async () => {
      if (app.exitCode !== null) throw new Error(`Ứng dụng đã thoát với mã ${app.exitCode}`);
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (response?.ok) return (await response.json()).find(target => target.url.startsWith('file:'));
    }, 'cửa sổ ứng dụng');
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await Promise.race([once(socket, 'open'), delay(5000).then(() => { throw new Error('Không kết nối được cửa sổ ứng dụng'); })]);
    let nextId = 0;
    async function evaluate(expression) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { socket.removeEventListener('message', receive); reject(new Error('Không nhận được kết quả thao tác')); }, 5000);
        function receive(event) {
          const message = JSON.parse(event.data);
          if (message.id !== id) return;
          clearTimeout(timeout);
          socket.removeEventListener('message', receive);
          if (message.error || message.result.exceptionDetails) reject(new Error(message.error?.message || message.result.exceptionDetails.exception?.description));
          else resolve(message.result.result.value);
        }
        socket.addEventListener('message', receive);
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      });
    }

    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const waitForElement = selector => waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), selector);
    const accountIs = name => waitFor(() => evaluate(`document.querySelector('#current_account')?.textContent === ${JSON.stringify(name)} && !!document.querySelector('#main').firstElementChild`), `tài khoản ${name}`);
    const openSettings = async () => {
      await evaluate("location.hash = 'cai-dat?tab=donvi'");
      await waitForElement('#account_change');
      await click('#account_change');
    };
    const username = 'Kho CI';
    let password = 'mat-khau-thu-nghiem-HAK';
    const submit = (entered, repeat) => evaluate(`(() => {
      const form = document.querySelector('#account_dialog form');
      form.elements.username.value = ${JSON.stringify(username)};
      form.elements.password.value = ${JSON.stringify(entered)};
      if (form.elements.repeat) form.elements.repeat.value = ${JSON.stringify(repeat ?? entered)};
      form.requestSubmit();
    })()`);
    const waitError = content => waitFor(() => evaluate(`document.querySelector('#account_dialog [role="alert"]')?.textContent.includes(${JSON.stringify(content)})`), content);
    const canLoad = () => evaluate('window.native.loadState().then(() => true, () => false)');

    await waitForElement('#account_skip');
    assert.equal(await canLoad(), false);
    await click('#account_skip');
    await accountIs('1 người sử dụng');
    await openSettings();
    await submit(password, 'khac');
    await waitError('chưa khớp');
    await submit(password);
    await accountIs(username);
    await evaluate("setTimeout(() => location.reload(), 10)");
    await delay(500);
    await waitForElement('#account_dialog[open] #account_password');
    assert.equal(await canLoad(), false);
    await submit('mat-khau-sai');
    await waitError('không đúng');
    assert.equal(await canLoad(), false);
    // Quên mật khẩu quản trị: tạo yêu cầu HAK4 → HAK (giả lập) cấp HAKA4 + .haksetup → đặt mật khẩu mới; tài khoản giữ nguyên
    await click('#account_forgot');
    await waitForElement('#reset_request');
    const wire = await waitFor(() => evaluate("document.querySelector('#reset_request').value"), 'mã yêu cầu HAK4');
    assert.match(wire, /^HAK4\./);
    const reply = issue(issuer, wire);
    fs.writeFileSync(setupFile, reply.file);
    await evaluate(`document.querySelector('#reset_code').value = ${JSON.stringify('HAKA4.sai-chu-ky')}`);
    await click('#reset_file');
    await waitError('không hợp lệ');
    await evaluate(`document.querySelector('#reset_code').value = ${JSON.stringify(reply.code)}`);
    await click('#reset_file');
    await waitForElement('#reset_pw');
    assert.equal(await canLoad(), false, 'chưa đặt mật khẩu mới thì chưa vào được dữ liệu');
    const cu = password; password = 'mat-khau-moi-sau-khoi-phuc';
    await evaluate(`(() => { const f = document.querySelector('#account_dialog form').elements; f.password.value = ${JSON.stringify(password)}; f.repeat.value = ${JSON.stringify(password)}; document.querySelector('#account_dialog form').requestSubmit(); })()`);
    await accountIs(username);
    assert.equal(await evaluate("window.native.loadState().then(s => s.log.some(l => l.action === 'AUTH_RESET_BY_LICENSE'))"), true, 'có nhật ký AUTH_RESET_BY_LICENSE');
    assert.notEqual(cu, password);
    await openSettings();
    await submit('mat-khau-sai');
    await waitError('không đúng');
    assert.equal((await evaluate('window.native.accountStatus()')).mode, 'account');
    await delay(1100);
    await submit(password);
    await accountIs('1 người sử dụng');
    console.log('Verified first setup, login gate, and both account mode changes in the application');
  } finally {
    socket?.close();
    if (app.exitCode === null) app.kill();
    await delay(500);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

verify(process.argv[2], process.argv[3]).catch(error => { console.error(error); process.exitCode = 1; });
