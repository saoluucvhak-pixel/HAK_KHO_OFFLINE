'use strict';
// Chạy thử app Electron THẬT với khóa QA: cửa sổ kích hoạt → mã phản hồi → file .haksetup → vào màn hình chính → mở lại vào thẳng
// → (giả lập cài lại) bắt kích hoạt lại → phản hồi sai bị từ chối. Cần: playwright, Electron đã tải; trên Linux chạy qua xvfb-run:
//   xvfb-run -a node scripts/verify-license-e2e.js
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron } = require('playwright');
const { makeIssuer, issue } = require('../tests/helpers/hak-issuer');
const ROOT = path.join(__dirname, '..');
const electronPath = require('electron');
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A, Đà Nẵng', MST: '0401447476', SDT: '0236 111', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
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
    const r = issue(issuer, req, { company: CTY_A }); const file = path.join(tmp, 'HAK-CaiDat.haksetup'); fs.writeFileSync(file, r.file);
    await win.fill('#response', r.code); await win.click('#check');
    await win.waitForFunction(() => !document.getElementById('pick').disabled);
    ok('mã phản hồi đúng mở bước nạp file', true);
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
    await win.click('#pick');
    await app.waitForEvent('window', { predicate: w => !w.url().includes('activate.html'), timeout: 30000 }).catch(() => null);
    await new Promise(res => setTimeout(res, 2500));
    const t1 = await titles(app); ok('kích hoạt xong vào màn hình chính', /Kho dăm keo HAK/.test(t1) && !/Kích hoạt/.test(t1), t1);
    // thông tin công ty từ giấy phép đã vào dữ liệu app và hiện ở Cài đặt (chỉ đọc)
    const mainWin = app.windows().find(w => !w.url().includes('activate.html'));
    await mainWin.waitForSelector('#account_skip', { timeout: 30000 }); await mainWin.click('#account_skip'); // lần đầu: chọn 1 người sử dụng
    await mainWin.waitForFunction(() => document.querySelector('#main') && document.querySelector('#main').firstElementChild, null, { timeout: 30000 });
    const co = await mainWin.evaluate(async () => (await window.native.loadState()).company);
    ok('công ty trong app lấy từ giấy phép (tên, MST, địa chỉ)', co && co.ten === 'CÔNG TY A' && co.mst === '0401447476' && co.diaChi === '1 Đường A, Đà Nẵng', JSON.stringify(co));
    ok('dữ liệu đã gắn mã số thuế', (await mainWin.evaluate(() => window.native.licenseInfo())).company.MST === '0401447476');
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
    // 5b) giấy phép của CÔNG TY KHÁC (dữ liệu trên máy đã gắn công ty A): bị từ chối, nêu rõ lý do và hai mã số thuế
    const rB = issue(issuer, req2, { company: CTY_B }); const fileB = path.join(tmp, 'B.haksetup'); fs.writeFileSync(fileB, rB.file);
    await win.fill('#response', rB.code); await win.click('#check');
    await win.waitForFunction(() => !document.getElementById('pick').disabled);
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, fileB);
    await win.click('#pick');
    await new Promise(res => setTimeout(res, 1500));
    const msgB = (await win.textContent('#m3').catch(() => '')) + (await win.textContent('#m2').catch(() => '')) + (await win.textContent('body'));
    ok('giấy phép công ty khác bị từ chối, nêu rõ lý do + mã số thuế hai bên', /CÔNG TY B/.test(msgB) && /0312345678/.test(msgB) && /0401447476/.test(msgB) && /xin HAK cấp lại/.test(msgB), msgB.slice(-260));
    ok('vẫn ở màn kích hoạt (không vào app)', /Kích hoạt/.test(await win.title()));
    // 5c) HAK cấp lại ĐÚNG công ty A (cùng yêu cầu), đổi địa chỉ → vào app, địa chỉ được cập nhật
    const rA2 = issue(issuer, req2, { company: { ...CTY_A, DiaChi: '9 Địa chỉ mới' } }); const fileA2 = path.join(tmp, 'A2.haksetup'); fs.writeFileSync(fileA2, rA2.file);
    await win.fill('#response', rA2.code); await win.click('#check');
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, fileA2);
    await win.click('#pick');
    await new Promise(res => setTimeout(res, 4000));
    const mw2 = app.windows().find(w => !w.url().includes('activate.html'));
    ok('đúng công ty: vào app', !!mw2);
    if (mw2) {
      await mw2.waitForFunction(() => document.querySelector('#main') && document.querySelector('#main').firstElementChild, null, { timeout: 30000 });
      const co2 = await mw2.evaluate(async () => (await window.native.loadState()).company);
      ok('địa chỉ công ty cập nhật theo giấy phép mới, cùng mã số thuế', co2.diaChi === '9 Địa chỉ mới' && co2.mst === '0401447476', JSON.stringify(co2));
    }
    await app.close();
    // 5d) CÀI MỚI cho công ty khác (bộ cài ghi chế độ "new"): hỏi xác nhận rồi TÁCH dữ liệu công ty A (không xóa), mở dữ liệu trống cho công ty B
    const modeMarker = path.join(path.dirname(electronPath), 'hak-install-mode.txt');
    fs.writeFileSync(modeMarker, 'new'); fs.writeFileSync(marker, '{DDDDDDDD-0000-4000-8000-000000000004}');
    try {
      app = await launch(); win = await app.firstWindow(); await win.waitForSelector('#request');
      const reqN = await win.inputValue('#request');
      const rN = issue(issuer, reqN, { company: CTY_B }); const fileN = path.join(tmp, 'B-moi.haksetup'); fs.writeFileSync(fileN, rN.file);
      await win.fill('#response', rN.code); await win.click('#check');
      await win.waitForFunction(() => !document.getElementById('pick').disabled);
      await app.evaluate(({ dialog }, f) => { global.__hoi = []; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); dialog.showMessageBoxSync = (...a) => { global.__hoi.push(a[a.length - 1]); return 0; }; }, fileN);
      await win.click('#pick');
      const mwN = await app.waitForEvent('window', { predicate: w => !w.url().includes('activate.html'), timeout: 40000 }).catch(() => null);
      ok('cài mới cho công ty khác: vào app', !!mwN);
      const hoi = await app.evaluate(() => global.__hoi || []);
      ok('đã hỏi xác nhận nêu cả hai công ty + mã số thuế', hoi.length === 1 && /CÔNG TY A/.test(hoi[0].detail) && /0401447476/.test(hoi[0].detail) && /CÔNG TY B/.test(hoi[0].detail) && /0312345678/.test(hoi[0].detail) && /không xóa/.test(hoi[0].detail), JSON.stringify(hoi).slice(0, 200));
      const cuDir = fs.readdirSync(path.join(tmp, 'ud', 'DuLieu')).filter(n => /^DuLieuCu_0401447476_/.test(n));
      ok('dữ liệu công ty A được tách sang thư mục riêng (còn nguyên)', cuDir.length === 1 && fs.existsSync(path.join(tmp, 'ud', 'DuLieu', cuDir[0], 'kho.sqlite')), cuDir.join(','));
      if (mwN) {
        await mwN.waitForFunction(() => document.querySelector('#main') && document.querySelector('#main').firstElementChild, null, { timeout: 30000 });
        const coN = await mwN.evaluate(async () => (await window.native.loadState()).company);
        ok('dữ liệu mới thuộc công ty B (dữ liệu trống, gắn mã số thuế B)', coN && coN.mst === '0312345678' && coN.ten === 'CÔNG TY B', JSON.stringify(coN));
        await mwN.waitForSelector('#dlg[open]', { timeout: 15000 }).catch(() => null);
        const txt = await mwN.evaluate(() => (document.querySelector('#dlg') || {}).textContent || '');
        ok('người dùng được thông báo trong app (tách dữ liệu + gắn công ty)', /đã tách dữ liệu|Đã tách dữ liệu/.test(txt) && /DuLieuCu_/.test(txt) && /0312345678/.test(txt), txt.slice(0, 160));
      }
      await app.close();
    } finally { try { fs.unlinkSync(modeMarker); } catch (e) { /* chưa có */ } }
    // 6) đóng cửa sổ kích hoạt = thoát app
    fs.writeFileSync(marker, '{CCCCCCCC-0000-4000-8000-000000000003}'); // (giả lập cài lại: giấy phép ở bước 5c đã hợp lệ nên cần mã lần cài mới để hiện lại màn kích hoạt)
    app = await launch(); win = await app.firstWindow(); await win.waitForSelector('#request');
    const closed = new Promise(res => app.process().once('exit', res)); await win.click('#quit');
    ok('đóng màn kích hoạt thì app thoát', await Promise.race([closed.then(() => true), new Promise(res => setTimeout(() => res(false), 15000))]));
  } finally { try { fs.unlinkSync(marker); } catch (e) { /* chưa có */ } }
})().catch(e => { console.error(e); process.exit(1); });
