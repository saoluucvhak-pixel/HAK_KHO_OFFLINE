'use strict';
// Chạy thử app Electron THẬT với khóa QA: cửa sổ kích hoạt → mã phản hồi → file .haksetup → vào màn hình chính → mở lại vào thẳng
// → (giả lập cài lại) bắt kích hoạt lại → phản hồi sai bị từ chối. Cần: playwright, Electron đã tải; trên Linux chạy qua xvfb-run:
//   xvfb-run -a node scripts/verify-license-e2e.js
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron } = require('playwright');
const { makeIssuer, issue } = require('../tests/helpers/hak-issuer');
const ROOT = path.join(__dirname, '..');
const electronPath = require('electron');
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); if (!c) process.exitCode = 1; };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-e2e-')), issuer = makeIssuer();
  const qa = path.join(tmp, 'qa.jwk'); fs.writeFileSync(qa, JSON.stringify(issuer.jwk));
  const marker = path.join(path.dirname(electronPath), 'hak-install-id.txt');
  const env = { ...process.env, HAK_LICENSE_ENFORCE: '1', HAK_LICENSE_QA_KEY: qa, HAK_LICENSE_QA_MACHINE: JSON.stringify({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' }) };
  const launch = () => _electron.launch({ executablePath: electronPath, args: ['--no-sandbox', `--user-data-dir=${path.join(tmp, 'ud')}`, ROOT], env });
  const titles = async app => (await Promise.all(app.windows().map(w => w.title()))).join(' | ');
  try {
    fs.writeFileSync(marker, '{AAAAAAAA-0000-4000-8000-000000000001}');
    // 1) lần đầu: phải hiện màn kích hoạt, chưa mở màn hình chính
    let app = await launch(); let win = await app.firstWindow(); await win.waitForSelector('#request');
    ok('lần đầu: hiện cửa sổ kích hoạt', /Kích hoạt/.test(await win.title()), await win.title());
    ok('tên cửa sổ bắt đầu bằng "Kho" (CI Windows tìm theo ^Kho)', /^Kho/.test(await win.title()));
    const req = await win.inputValue('#request'); ok('hiện mã yêu cầu HAK4', req.startsWith('HAK4.'));
    ok('hiện đúng mã ứng dụng', (await win.textContent('#product')) === 'com.hakgroup.khodamkeo');
    ok('chưa nạp được file khi chưa có mã phản hồi', await win.isDisabled('#pick'));
    // 2) phản hồi sai bị từ chối
    await win.fill('#response', 'HAKA4.' + 'A'.repeat(86)); await win.click('#check');
    ok('mã phản hồi sai bị từ chối', /chữ ký|không hợp lệ/i.test(await win.textContent('#m2')), await win.textContent('#m2'));
    // 3) phản hồi đúng
    const r = issue(issuer, req); const file = path.join(tmp, 'HAK-CaiDat.haksetup'); fs.writeFileSync(file, r.file);
    await win.fill('#response', r.code); await win.click('#check');
    await win.waitForFunction(() => !document.getElementById('pick').disabled);
    ok('mã phản hồi đúng mở bước nạp file', true);
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
    await win.click('#pick');
    await app.waitForEvent('window', { predicate: w => !w.url().includes('activate.html'), timeout: 30000 }).catch(() => null);
    await new Promise(res => setTimeout(res, 2500));
    const t1 = await titles(app); ok('kích hoạt xong vào màn hình chính', /Kho dăm keo HAK/.test(t1) && !/Kích hoạt/.test(t1), t1);
    await app.close();
    // 4) mở lại: vào thẳng
    app = await launch(); win = await app.firstWindow(); await new Promise(res => setTimeout(res, 3000));
    const t2 = await titles(app); ok('mở lại: vào thẳng màn hình chính', /Kho dăm keo HAK/.test(t2) && !/Kích hoạt/.test(t2), t2); await app.close();
    // 5) cài lại (bộ cài ghi mã mới): phải kích hoạt lại với yêu cầu MỚI; phản hồi cũ không dùng được
    fs.writeFileSync(marker, '{BBBBBBBB-0000-4000-8000-000000000002}');
    app = await launch(); win = await app.firstWindow(); await win.waitForSelector('#request');
    const req2 = await win.inputValue('#request');
    ok('cài lại: hiện màn kích hoạt với yêu cầu mới', /Kích hoạt/.test(await win.title()) && req2 !== req);
    await win.fill('#response', r.code); await win.click('#check');
    ok('phản hồi của lần cài cũ bị từ chối', /chữ ký|không hợp lệ/i.test(await win.textContent('#m2')), await win.textContent('#m2'));
    await app.close();
    // 6) đóng cửa sổ kích hoạt = thoát app
    app = await launch(); win = await app.firstWindow(); await win.waitForSelector('#request');
    const closed = new Promise(res => app.process().once('exit', res)); await win.click('#quit');
    ok('đóng màn kích hoạt thì app thoát', await Promise.race([closed.then(() => true), new Promise(res => setTimeout(() => res(false), 15000))]));
  } finally { try { fs.unlinkSync(marker); } catch (e) { /* chưa có */ } }
})().catch(e => { console.error(e); process.exit(1); });
