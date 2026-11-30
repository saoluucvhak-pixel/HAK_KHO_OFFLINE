'use strict';
// Kiểm thử đầu-cuối bằng Electron THẬT (chạy được trên Windows CI và Linux có xvfb): dùng khóa cấp phép QA và máy giả lập,
// KHÔNG dùng khóa HAK thật. Kịch bản: kích hoạt công ty A (nút phản hồi, màn tạo dữ liệu mới), mở lại → vào thẳng,
// thêm công ty B qua màn chọn, thư mục đã có dữ liệu bị từ chối, giấy phép sai công ty → màn tạo mới, thư mục dữ liệu bị mất.
// Chạy: npm run e2e   (Linux không màn hình: xvfb-run -a npm run e2e)
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { makeIssuer, issue } = require('../tests/helpers/hak-issuer');

const ROOT = path.join(__dirname, '..');
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-e2e-')), ud = path.join(SP, 'userdata');
const dirA = path.join(SP, 'DuLieuA'), dirB = path.join(SP, 'DuLieuB');
const issuer = makeIssuer(), keyFile = path.join(SP, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
const co = (TenCty, MST) => ({ TenCty, DiaChi: 'Địa chỉ ' + TenCty, MST, SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' });
const A = co('CÔNG TY A', '0401447476'), B = co('CÔNG TY B', '0312345678'), C = co('CÔNG TY C', '0100109106');
const env = { ...process.env, KHO_E2E: '1', HAK_LICENSE_ENFORCE: '1', HAK_LICENSE_QA_KEY: keyFile, HAK_LICENSE_QA_MACHINE: JSON.stringify({ machineGuid: '12345678-ABCD-4EF0-8123-ABCDEF123456', board: 'B', uuid: 'U', disk: 'D' }) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const launch = () => electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + ud], env, cwd: ROOT });
const settings = () => JSON.parse(fs.readFileSync(path.join(ud, 'cai_dat_may.json'), 'utf8'));
const alive = app => app.windows().filter(w => !w.isClosed());
async function until(fn, what, ms = 20000) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('Quá thời gian chờ: ' + what); await wait(200); } }
const titled = (app, re) => until(async () => { for (const w of alive(app)) { try { if (re.test(await w.title())) return w; } catch (e) { /* đang đóng */ } } return null; }, 'cửa sổ ' + re);
const stubFile = (app, f) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async (w, o) => (/haksetup/.test((o && o.title) || '') ? { canceled: false, filePaths: [f] } : { canceled: true, filePaths: [] }); }, f);

/** Nhập mã + file giấy phép của `company` ở màn kích hoạt; trả cửa sổ "tạo dữ liệu mới" (hoặc null nếu app không hỏi). */
async function activate(app, act, company, tag, expiresAt) {
  const wire = await act.inputValue('#request'), r = issue(issuer, wire, expiresAt ? { company, expiresAt } : { company });
  await act.fill('#response', r.code); await act.click('#check');
  await until(async () => !(await act.isDisabled('#pick')), 'mã phản hồi hợp lệ');
  const f = path.join(SP, tag + '.haksetup'); fs.writeFileSync(f, r.file); await stubFile(app, f);
  const next = app.waitForEvent('window', { timeout: 15000 }).catch(() => null);
  await act.click('#pick'); return next;
}
async function createAt(ln, dir) { await ln.waitForLoadState('domcontentloaded'); await ln.fill('#dir', dir); await ln.click('#go'); }
const step = m => console.log('•', m);

(async () => {
  // ---- 1. Cài lần đầu: kích hoạt công ty A
  let app = await launch(), act = await titled(app, /Kích hoạt giấy phép/);
  await act.waitForLoadState('domcontentloaded'); await until(async () => (await act.inputValue('#request')).startsWith('HAK4.'), 'mã yêu cầu');
  const wire = await act.inputValue('#request');
  await act.click('#copy'); await until(async () => /Đã sao chép/.test(await act.textContent('#copy')), 'nút Sao chép báo đã sao chép');
  assert.match(await act.textContent('#m1'), /Đã sao chép mã yêu cầu/);
  assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), wire, 'clipboard khớp mã yêu cầu'); step('Sao chép: nút + dòng báo + clipboard');
  await act.click('#check'); assert.match(await act.textContent('#m2'), /Chưa nhập mã phản hồi/);
  await act.fill('#response', 'HAKA4.sai'); await act.click('#check'); await until(async () => /không hợp lệ/i.test(await act.textContent('#m2')), 'báo mã sai'); step('Kiểm tra: ô trống / mã sai đều có thông báo');
  let ln = await activate(app, act, A, 'a'); assert.ok(ln, 'giấy phép công ty A khi chưa có dữ liệu → hiện màn tạo mới');
  await ln.waitForLoadState('domcontentloaded'); assert.equal(await ln.textContent('#cMst'), A.MST);
  await createAt(ln, dirA); await titled(app, /^Kho dăm keo HAK$/);
  assert.ok(fs.existsSync(path.join(dirA, 'kho.sqlite')), 'dữ liệu công ty A được tạo ở thư mục đã chọn');
  assert.deepEqual(settings().congTy.map(c => [c.mst, c.dir]), [[A.MST, dirA]]); step('Tạo dữ liệu công ty A, đường dẫn được ghi nhớ');
  await app.close();

  // ---- 2. Mở lại: chỉ một công ty → vào thẳng, không hỏi
  app = await launch(); await titled(app, /^Kho dăm keo HAK$/); step('Một công ty: mở thẳng'); await app.close();

  // ---- 3. Đổi công ty / thêm công ty B
  const s = settings(); s.hoiCongTy = true; fs.writeFileSync(path.join(ud, 'cai_dat_may.json'), JSON.stringify(s));
  app = await launch(); let pick = await titled(app, /Chọn dữ liệu/);
  await pick.waitForLoadState('domcontentloaded'); await until(async () => (await pick.locator('.co b').allTextContents()).includes('CÔNG TY A'), 'danh sách có công ty A');
  await pick.click('#add'); act = await titled(app, /Kích hoạt giấy phép/); await act.waitForLoadState('domcontentloaded');
  await until(async () => (await act.inputValue('#request')).startsWith('HAK4.'), 'mã yêu cầu công ty mới');
  ln = await activate(app, act, B, 'b'); assert.ok(ln); await ln.waitForLoadState('domcontentloaded');
  await ln.fill('#dir', dirA); await ln.click('#go'); await until(async () => /đã có dữ liệu/.test(await ln.textContent('#msg')), 'từ chối thư mục đã có dữ liệu'); step('Thư mục đã có dữ liệu bị từ chối');
  await ln.fill('#dir', dirB); await ln.click('#go'); await titled(app, /^Kho dăm keo HAK$/);
  assert.deepEqual(settings().congTy.map(c => c.mst).sort(), [B.MST, A.MST].sort());
  assert.ok(fs.existsSync(path.join(ud, 'license', 'c-' + A.MST, 'license.json')) && fs.existsSync(path.join(ud, 'license', 'c-' + B.MST, 'license.json')), 'mỗi công ty một giấy phép');
  step('Thêm công ty B; giấy phép tách riêng'); await app.close();

  // ---- 4. Hai công ty → hiện màn chọn; thư mục dữ liệu của B bị mất → không cho mở
  fs.renameSync(dirB, dirB + '_tam');
  app = await launch(); pick = await titled(app, /Chọn dữ liệu/); await pick.waitForLoadState('domcontentloaded');
  await until(async () => (await pick.locator('.co').count()) === 2, 'hai công ty');
  await pick.locator('.co', { hasText: 'CÔNG TY B' }).locator('input').check(); await pick.click('#open');
  await until(async () => /Không thấy dữ liệu/.test(await pick.textContent('#msg')), 'báo thiếu dữ liệu'); step('Thư mục dữ liệu bị mất: báo lỗi, không tạo dữ liệu trống');
  assert.ok(!fs.existsSync(dirB), 'không tự tạo dữ liệu trống ở chỗ cũ');
  await pick.locator('.co', { hasText: 'CÔNG TY A' }).locator('input').check(); await pick.click('#open');
  await titled(app, /^Kho dăm keo HAK$/); step('Chọn công ty A từ danh sách: mở đúng dữ liệu'); await app.close();
  // ---- 5. Đang làm việc trong app: nút "Công ty ⇄" ở thanh trên → quay lại màn chọn
  app = await launch(); pick = await titled(app, /Chọn dữ liệu/); await pick.waitForLoadState('domcontentloaded');
  await pick.locator('.co', { hasText: 'CÔNG TY A' }).locator('input').check(); await pick.click('#open');
  let main = await titled(app, /^Kho dăm keo HAK$/); await main.waitForLoadState('domcontentloaded');
  // tài khoản: chọn "1 người dùng" nếu app hỏi thiết lập
  await until(async () => (await main.locator('#bCty:visible').count()) > 0 || (await main.locator('#account_dialog[open]').count()) > 0, 'thanh công ty hoặc hộp thoại tài khoản');
  if ((await main.locator('#account_dialog[open]').count()) > 0) { await main.evaluate(() => window.native.accountSingle('admin', '')).catch(() => {}); await main.reload(); await main.waitForLoadState('domcontentloaded'); }
  await until(async () => (await main.locator('#bCty:visible').count()) > 0, 'nút Công ty hiện trên thanh trên');
  assert.match(await main.textContent('#bCtyTen'), /CÔNG TY A/); step('Trong app: nút hiển thị công ty đang làm việc');
  await main.click('#bCty'); await main.locator('#dlg footer button', { hasText: 'Đổi công ty' }).click();
  await app.waitForEvent('close', { timeout: 30000 }); // app lưu dữ liệu rồi đóng để mở lại ở màn chọn
  assert.equal(settings().hoiCongTy, true); step('Bấm nút trong app → app đóng và đặt cờ mở lại ở màn chọn công ty');
  app = await launch(); const again = await titled(app, /Chọn dữ liệu/); await again.waitForLoadState('domcontentloaded');
  await again.locator('.co', { hasText: 'CÔNG TY B' }).locator('input').check();
  fs.renameSync(dirB + '_tam', dirB); await again.click('#open'); await titled(app, /^Kho dăm keo HAK$/); step('Chuyển sang công ty B'); await app.close();

  // ---- 6. Đổi đường dẫn công ty trong màn chọn
  const dirB2 = path.join(SP, 'DuLieuB_moi'); fs.renameSync(dirB, dirB2);
  app = await launch(); pick = await titled(app, /Chọn dữ liệu/); await pick.waitForLoadState('domcontentloaded');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dirB2);
  await pick.locator('.co', { hasText: 'CÔNG TY B' }).getByText('Đổi đường dẫn').click();
  await until(async () => /Đã đổi đường dẫn/.test(await pick.textContent('#msg')), 'đổi đường dẫn');
  assert.equal(settings().congTy.find(c => c.mst === B.MST).dir, dirB2); step('Đổi đường dẫn dữ liệu của công ty trong màn chọn');
  await app.close();
  // ---- 7. Giấy phép hết hạn → màn kích hoạt; đóng màn đó thì được mở CHỈ XEM (không sửa được)
  const sf = path.join(ud, 'cai_dat_may.json'), s0 = settings(); s0.hoiCongTy = true; fs.writeFileSync(sf, JSON.stringify(s0));
  const dirC = path.join(SP, 'DuLieuC');
  app = await launch(); pick = await titled(app, /Chọn dữ liệu/); await pick.waitForLoadState('domcontentloaded'); await pick.click('#add');
  act = await titled(app, /Kích hoạt giấy phép/); await act.waitForLoadState('domcontentloaded');
  await until(async () => (await act.inputValue('#request')).startsWith('HAK4.'), 'mã yêu cầu công ty C');
  ln = await activate(app, act, C, 'c', Math.floor(Date.now() / 1000) + 14); assert.ok(ln); await createAt(ln, dirC); await titled(app, /^Kho dăm keo HAK$/); await app.close();
  step('Công ty C có giấy phép ngắn hạn (14 giây); chờ hết hạn'); await wait(15000);
  app = await launch(); pick = await titled(app, /Chọn dữ liệu/); await pick.waitForLoadState('domcontentloaded');
  await pick.locator('.co', { hasText: 'CÔNG TY C' }).locator('input').check(); await pick.click('#open');
  act = await titled(app, /Kích hoạt giấy phép/); await act.waitForLoadState('domcontentloaded');
  assert.match(await act.textContent('#reason'), /hết hạn/i); step('Hết hạn: hiện màn kích hoạt kèm lý do');
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; }); // chọn "Mở dữ liệu để xem (chỉ đọc)"
  await act.click('#quit', { noWaitAfter: true, timeout: 5000 }).catch(() => {}); main = await titled(app, /^Kho dăm keo HAK$/); await main.waitForLoadState('domcontentloaded');
  await until(async () => (await main.locator('#roBanner').count()) > 0 || (await main.locator('#account_dialog[open]').count()) > 0, 'dải chỉ xem');
  if ((await main.locator('#account_dialog[open]').count()) > 0) { await main.evaluate(() => window.native.accountSingle('admin', '')).catch(() => {}); await main.reload(); await main.waitForLoadState('domcontentloaded'); }
  await until(async () => (await main.locator('#roBanner').count()) > 0, 'dải báo chỉ xem');
  const err = await main.evaluate(async () => { try { await window.native.saveState({}); return 'KHÔNG CHẶN'; } catch (e) { return String(e.message || e); } });
  assert.match(err, /chỉ xem được/); step('Chỉ xem: có dải cảnh báo, ghi dữ liệu bị chặn ở tiến trình chính'); await app.close();
  console.log('E2E ĐẠT'); fs.rmSync(SP, { recursive: true, force: true });
})().catch(e => { console.error('E2E LỖI:', e); console.error('Dữ liệu thử giữ ở', SP); process.exit(1); });
