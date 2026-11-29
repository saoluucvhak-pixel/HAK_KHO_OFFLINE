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
  const app = spawn(exe, args, { stdio: 'ignore', windowsHide: false });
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
    const password = 'mat-khau-thu-nghiem-HAK';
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
    await accountIs('None');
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
    await delay(1100);
    await submit(password);
    await accountIs(username);
    await openSettings();
    await submit('mat-khau-sai');
    await waitError('không đúng');
    assert.equal((await evaluate('window.native.accountStatus()')).mode, 'account');
    await delay(1100);
    await submit(password);
    await accountIs('None');
    console.log('Verified first setup, login gate, and both account mode changes in the application');
  } finally {
    socket?.close();
    if (app.exitCode === null) app.kill();
    await delay(500);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

verify(process.argv[2], process.argv[3]).catch(error => { console.error(error); process.exitCode = 1; });
