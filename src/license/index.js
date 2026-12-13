'use strict';
// Cổng cấp phép HAK của app: chạy sau khi mở dữ liệu (để vẫn có bản sao lưu an toàn khi nâng cấp) và TRƯỚC khi tạo màn hình chính.
//  - Mỗi lần mở: xác minh chữ ký Ed25519, mã sản phẩm, định danh máy thực tế, hạn dùng và lần cài hiện tại.
//  - Chưa có / không hợp lệ: mở cửa sổ kích hoạt (tạo yêu cầu HAK4 → nhập mã phản hồi HAKA4 → nạp file .haksetup).
// Giấy phép lưu riêng trong userData/license (không nằm trong thư mục dữ liệu kho nên không vào bản sao lưu).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./protocol');
const { loadBundledIssuerKey } = require('./issuer-key');
const { deviceFingerprint } = require('./device');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'licensing', 'license-config.json'), 'utf8'));
const PRODUCT = CONFIG.product;
const APP_NAME = CONFIG.appName;
const INSTALL_MARKER = 'hak-install-id.txt'; // bộ cài NSIS ghi một mã mới cạnh file exe ở MỖI lần cài / cài lại

const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } };
function writeJson(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value, null, 2)); fs.renameSync(tmp, file); }
const remove = file => { try { fs.unlinkSync(file); } catch (e) { /* chưa có */ } };

/** Mã lần cài: ưu tiên file do bộ cài ghi; bản portable / chạy từ mã nguồn dùng mã riêng lưu ở userData. */
function currentInstallId({ exeDir, dir }) {
  try {
    const t = fs.readFileSync(path.join(exeDir, INSTALL_MARKER), 'utf8').trim();
    if (/^[0-9A-Za-z{}-]{16,64}$/.test(t)) return 'setup:' + t;
  } catch (e) { /* không có file của bộ cài */ }
  const f = path.join(dir, 'install-id.json'); let id = readJson(f);
  if (!id || !/^[0-9a-f]{32}$/.test(id.id || '')) { id = { id: crypto.randomBytes(16).toString('hex') }; writeJson(f, id); }
  return 'local:' + id.id;
}

/** Tải khóa công khai HAK. Chỉ bản chưa đóng gói (chạy thử) mới được dùng khóa QA riêng qua HAK_LICENSE_QA_KEY; bản phát hành luôn dùng khóa chính thức. */
function loadIssuer({ packaged, appRoot, env = process.env }) {
  if (!packaged && env.HAK_LICENSE_QA_KEY) {
    const jwk = readJson(env.HAK_LICENSE_QA_KEY);
    if (!jwk || jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || 'd' in jwk) throw new P.LicenseError('key', 'HAK_LICENSE_QA_KEY phải là JWK công khai Ed25519 (không có trường d).');
    return P.ed25519Key(jwk.x);
  }
  return loadBundledIssuerKey(path.join(appRoot, 'licensing'));
}

/** Định danh máy GIẢ (chỉ để chạy thử từ mã nguồn): HAK_LICENSE_QA_MACHINE = JSON {machineGuid, board, uuid, disk}. Bản đã đóng gói luôn đọc máy thật. */
function qaReader({ packaged, env = process.env }) {
  if (packaged || !env.HAK_LICENSE_QA_MACHINE) return undefined;
  const v = JSON.parse(env.HAK_LICENSE_QA_MACHINE);
  return async () => v;
}

/** Có bắt buộc cấp phép không: luôn bắt buộc với bản đã đóng gói; chạy từ mã nguồn thì bỏ qua trừ khi đặt HAK_LICENSE_ENFORCE=1. */
const enforced = ({ packaged, env = process.env }) => !!packaged || env.HAK_LICENSE_ENFORCE === '1';

/** Đánh giá trạng thái đồng hồ fail-closed (LC-48): phân biệt cài mới vs hồ sơ đã kích hoạt; chỉ cần 1 nguồn tin cậy để phục hồi; mất/hỏng cả 2 nguồn trên hồ sơ đã kích hoạt -> clock_anomaly. */
function assessClock({ clockFilePath, dbClock, dbSig, activatedAt, hasLicense = false, now = Math.floor(Date.now() / 1000) } = {}) {
  // clock.json và dongHoCuoi có chữ ký (xem clock-sign.js). Nguồn sửa tay (chữ ký sai) hoặc quay về dạng chưa ký sau khi đã ký
  // bị BỎ QUA (không dùng để kéo dài giấy phép); vẫn chỉ cần một nguồn tin cậy để mở, mất cả hai mới khóa như trước.
  const CS = require('./clock-sign');
  const f = clockFilePath ? CS.docTep(clockFilePath) : { status: 'missing' };
  const d = CS.phanLoaiDb(dbClock, dbSig);
  // Đã sang chế độ ký khi có nguồn ký đúng HOẶC có nguồn mang chữ ký sai: lúc đó nguồn chưa ký cũng không còn được tin.
  const daKy = f.status === 'ok' || d.status === 'ok' || f.status === 'tampered' || d.status === 'tampered';
  if (daKy && f.status === 'legacy_unsigned') f.status = 'tampered';
  if (daKy && d.status === 'legacy_unsigned') d.status = 'tampered';
  const dung = r => r.status === 'ok' || r.status === 'legacy_unsigned';
  const fileStatus = dung(f) ? 'ok' : f.status, dbStatus = dung(d) ? 'ok' : d.status;
  const fileT = dung(f) ? f.t : null, dbT = dung(d) ? d.t : null;
  const tampered = f.status === 'tampered' || d.status === 'tampered';
  const legacy = f.status === 'legacy_unsigned' || d.status === 'legacy_unsigned';
  const act = Number(activatedAt);
  const actFloor = Number.isFinite(act) && act > 0 ? act : 0;
  if (fileStatus === 'ok' || dbStatus === 'ok') {
    const t = Math.max(fileT || 0, dbT || 0, actFloor);
    return { ok: true, anomaly: false, t, recovered: fileStatus !== 'ok' || dbStatus !== 'ok', fileStatus, dbStatus, activatedAtFloor: actFloor, tampered, legacy };
  }
  if (hasLicense || actFloor > 0) {
    return {
      ok: false,
      anomaly: true,
      code: 'clock_anomaly',
      t: actFloor,
      fileStatus,
      dbStatus,
      tampered,
      activatedAtFloor: actFloor,
      message: 'Phát hiện bất thường đồng hồ (thiếu hoặc hỏng cả clock.json và dongHoCuoi trên hồ sơ đã kích hoạt). Hệ thống khóa nghiệp vụ (fail-closed) để bảo toàn dữ liệu; vui lòng khôi phục nguồn đồng hồ hợp lệ hoặc cấp lại giấy phép HAK.',
    };
  }
  return { ok: true, anomaly: false, t: 0, recovered: false, fileStatus, dbStatus, activatedAtFloor: 0, now };
}

function createService({ dir, appRoot, packaged, exeDir, env = process.env, reader, dataCompany = () => null, onCompanyMismatch, highWater = () => 0, clockState = null, now = () => Math.floor(Date.now() / 1000) }) {
  const issuerKey = loadIssuer({ packaged, appRoot, env });
  const files = { pending: path.join(dir, 'pending.json'), license: path.join(dir, 'license.json'), reset: path.join(dir, 'reset-pending.json') };
  const installId = () => currentInstallId({ exeDir, dir });
  const machine = () => deviceFingerprint(reader);
  // Chống chỉnh đồng hồ: thời điểm dùng để xét hạn = max(giờ máy, mốc giờ lớn nhất đã thấy). Lùi đồng hồ không kéo dài được giấy phép.
  const CLOCK_TOL = 86400; // lệch nhỏ (múi giờ, đồng bộ giờ) không coi là lùi đồng hồ
  const effectiveHighWater = (record) => {
    const hw = Number(highWater()) || 0;
    if (typeof clockState === 'function') {
      const cs = clockState(record);
      if (cs && Number.isFinite(cs.t)) return Math.max(hw, cs.t);
    }
    return hw;
  };
  const nowT = () => Math.max(now(), effectiveHighWater(readJson(files.license)));

  /** Lý do giấy phép không dùng được với công ty/dữ liệu hiện tại, hoặc null nếu hợp lệ. data = {mst, ten} của dữ liệu trên máy (đã gắn công ty) hoặc null. */
  function companyProblem(company) {
    if (!company || !company.MST || !company.TenCty) return { code: 'company-missing', message: 'Giấy phép chưa có thông tin công ty (tên công ty và mã số thuế). Hãy xin HAK cấp lại bằng công cụ cấp phép có điền thông tin công ty.' };
    const data = dataCompany();
    if (data && data.mst && P.normalizeMst(data.mst) !== company.MST) {
      return { code: 'company-mismatch', message: `Giấy phép cấp cho công ty "${company.TenCty}" (MST ${company.MST}) nhưng dữ liệu trên máy thuộc công ty "${data.ten || 'không rõ tên'}" (MST ${P.normalizeMst(data.mst)}). Hãy xin HAK cấp lại giấy phép đúng công ty của dữ liệu này; nếu cài cho công ty khác, hãy chọn một thư mục dữ liệu trống.` };
    }
    return null;
  }
  async function check() { // → {ok:true, expiresAt, company} | {ok:false, code, message}
    const record = readJson(files.license);
    if (!record) return { ok: false, code: 'missing', message: 'Chưa có giấy phép cho lần cài này.' };
    const cs = typeof clockState === 'function' ? clockState(record) : null;
    if (cs && cs.anomaly) {
      return { ok: false, code: 'clock_anomaly', clockAnomaly: true, fileStatus: cs.fileStatus, dbStatus: cs.dbStatus, effectiveNow: cs.t || 0, message: cs.message };
    }
    try {
      const machineId = await machine();
      const hw = cs && Number.isFinite(cs.t) ? Math.max(Number(highWater()) || 0, cs.t) : (Number(highWater()) || 0);
      const real = now(), t = Math.max(real, hw), behind = t - real > CLOCK_TOL ? t - real : 0;
      const r = P.verifyRecord(record, { issuerKey, product: PRODUCT, machine: machineId, installId: installId(), now: t });
      if (typeof record.secret !== 'string') return { ok: false, code: 'company-missing', message: 'Giấy phép này được cấp trước khi có thông tin công ty. Hãy xin HAK cấp lại (tạo mã yêu cầu mới) để gắn thông tin công ty.' };
      const company = P.readCompany(record.setup, { issuerKey, wire: record.wire, secret: record.secret, product: PRODUCT, machine: machineId, now: t });
      const problem = companyProblem(company);
      if (problem) return { ok: false, ...problem, company };
      return { ...r, company, clockBehind: behind, effectiveNow: t };
    } catch (e) {
      if (e instanceof P.LicenseError) {
        const behind = (Number(highWater()) || 0) - now() > CLOCK_TOL;
        return { ok: false, code: e.code, message: e.message + (e.code === 'expired' && behind ? ' Đồng hồ máy đang chậm hơn lần dùng gần nhất của app: hãy chỉnh lại ngày giờ cho đúng; nếu giấy phép thật sự đã hết hạn, nhờ HAK cấp lại.' : '') };
      }
      throw e;
    }
  }
  async function pending(forceNew = false) { // yêu cầu đang chờ: tạo mới khi chưa có, khác lần cài / máy / ứng dụng, hoặc được yêu cầu
    const id = installId(), m = await machine();
    let s = readJson(files.pending);
    let usable = false;
    try { const r = s && P.readRequest(s.wire); usable = !!r && r.product === PRODUCT && r.machine === m && s.installId === id && typeof s.secret === 'string'; } catch (e) { usable = false; }
    if (!usable || forceNew) { const n = P.newSession(PRODUCT, m); s = { wire: n.wire, secret: n.secret, installId: id, unlocked: false, createdAt: now() }; writeJson(files.pending, s); }
    return s;
  }
  // Các thao tác GHI (nhập mã phản hồi, nạp file .haksetup) chạy lần lượt: hai lần gửi đồng thời không cùng đọc một yêu cầu rồi cùng commit.
  let queue = Promise.resolve();
  const serial = fn => (...a) => { const run = queue.then(() => fn(...a)); queue = run.then(() => {}, () => {}); return run; };
  async function submitResponse(code) {
    const s = await pending();
    s.unlock = P.verifyResponseCode(code, issuerKey, s.wire); s.unlocked = true; writeJson(files.pending, s);
    return { ok: true };
  }
  async function submitSetup(bytes) { // chỉ nạp file sau khi mã phản hồi đã hợp lệ
    const s = await pending();
    if (!s.unlocked || !s.unlock) throw new P.LicenseError('order', 'Hãy nhập và kiểm tra mã phản hồi HAKA4 trước khi nạp file .haksetup.');
    P.verifyResponseCode(s.unlock, issuerKey, s.wire);
    const r = P.openSetup(bytes, { issuerKey, session: { wire: s.wire, secret: s.secret }, product: PRODUCT, machine: await machine(), now: nowT() });
    let problem = companyProblem(r.company);
    // Cài MỚI cho công ty khác: cho app (qua onCompanyMismatch) hỏi người dùng và tách dữ liệu cũ; chỉ khi đồng ý và tách xong mới nhận giấy phép
    if (problem && problem.code === 'company-mismatch' && typeof onCompanyMismatch === 'function') {
      if (await onCompanyMismatch({ company: r.company, data: dataCompany() })) problem = companyProblem(r.company);
    }
    if (problem) throw new P.LicenseError(problem.code, problem.message); // yêu cầu còn nguyên: HAK cấp lại đúng công ty cho cùng mã yêu cầu
    // giữ khóa bí mật của yêu cầu để đọc lại thông tin công ty (đã ký + mã hóa) mỗi lần mở app
    writeJson(files.license, { format: 2, product: PRODUCT, wire: s.wire, unlock: s.unlock, setup: Buffer.from(bytes).toString('utf8'), secret: s.secret, installId: s.installId, activatedAt: now() });
    remove(files.pending);
    return { ok: true, expiresAt: r.expiresAt, company: r.company };
  }
  // ---- Khôi phục mật khẩu quản trị bằng cấp phép HAK: dùng đúng giao thức HAK4 / HAKA4 / .haksetup, nhưng trên một YÊU CẦU RIÊNG
  // (reset-pending.json) nên phản hồi của lần kích hoạt cũ không dùng lại được. Xác minh đủ: chữ ký HAK, yêu cầu còn chờ, đúng ứng dụng + máy, còn hạn.
  const RESET_MAX_AGE = 14 * 86400;
  async function resetPending(forceNew = false) {
    const id = installId(), m = await machine();
    let s = readJson(files.reset);
    let usable = false;
    try { const r = s && P.readRequest(s.wire); usable = !!r && r.product === PRODUCT && r.machine === m && s.installId === id && typeof s.secret === 'string' && now() - s.createdAt < RESET_MAX_AGE; } catch (e) { usable = false; }
    if (!usable || forceNew) { const n = P.newSession(PRODUCT, m); s = { purpose: 'reset', wire: n.wire, secret: n.secret, installId: id, unlocked: false, createdAt: now() }; writeJson(files.reset, s); }
    return s;
  }
  async function resetSubmitResponse(code) {
    const s = readJson(files.reset);
    if (!s || !s.wire) throw new P.LicenseError('request', 'Chưa có yêu cầu khôi phục đang chờ. Hãy tạo mã yêu cầu trước.');
    s.unlock = P.verifyResponseCode(code, issuerKey, s.wire); s.unlocked = true; writeJson(files.reset, s);
    return { ok: true };
  }
  /** Nạp file .haksetup của yêu cầu khôi phục: hợp lệ thì HỦY yêu cầu (dùng một lần) và trả {expiresAt}; không ghi giấy phép nào. */
  async function resetSubmitSetup(bytes) {
    const s = readJson(files.reset);
    if (!s || !s.wire) throw new P.LicenseError('request', 'Chưa có yêu cầu khôi phục đang chờ. Hãy tạo mã yêu cầu trước.');
    if (!s.unlocked || !s.unlock) throw new P.LicenseError('order', 'Hãy nhập và kiểm tra mã phản hồi HAKA4 trước khi nạp file .haksetup.');
    if (s.installId !== installId()) throw new P.LicenseError('install', 'Yêu cầu khôi phục thuộc lần cài khác. Hãy tạo mã yêu cầu mới.');
    P.verifyResponseCode(s.unlock, issuerKey, s.wire);
    const r = P.openSetup(bytes, { issuerKey, session: { wire: s.wire, secret: s.secret }, product: PRODUCT, machine: await machine(), now: now() });
    const problem = companyProblem(r.company); // đối chiếu mã số thuế trong file cấp phép với dữ liệu trên máy; sai thì KHÔNG cho đặt lại mật khẩu
    if (problem) throw new P.LicenseError(problem.code, problem.message); // giữ yêu cầu: HAK cấp lại đúng công ty cho cùng mã yêu cầu
    remove(files.reset);
    return { ok: true, expiresAt: r.expiresAt, company: r.company };
  }
  return { check, pending, submitResponse: serial(submitResponse), submitSetup: serial(submitSetup), resetPending, resetSubmitResponse: serial(resetSubmitResponse), resetSubmitSetup: serial(resetSubmitSetup), product: PRODUCT, appName: APP_NAME, machine, files };
}

const fmtDate = sec => new Date(sec * 1000).toLocaleDateString('vi-VN');

/** Cổng lúc khởi động. Trả kết quả kiểm tra ({ok:true, company, expiresAt}) khi được phép vào app; false khi người dùng đóng cửa sổ kích hoạt. */
async function gate({ app, BrowserWindow, ipcMain, dialog, shell, dataCompany, renewFlag, onCompanyMismatch, highWater, clockState, onActivated, dir }) {
  if (!enforced({ packaged: app.isPackaged })) return { ok: true, company: null, skipped: true };
  // dir: thư mục giấy phép của hồ sơ công ty đang mở (giống Launcher); không truyền thì dùng userData/license như bản một công ty
  const svc = createService({ dir: dir || path.join(app.getPath('userData'), 'license'), appRoot: app.getAppPath(), packaged: app.isPackaged, exeDir: path.dirname(process.execPath), reader: qaReader({ packaged: app.isPackaged }), dataCompany, onCompanyMismatch, highWater, clockState });
  let verdict = await svc.check();
  // Cập nhật giấy phép theo yêu cầu người dùng (thông tin công ty đổi ở HAK): vẫn mở màn kích hoạt dù giấy phép cũ còn hợp lệ.
  const renewing = !!(renewFlag && fs.existsSync(renewFlag) && verdict.ok);
  const previous = renewing ? verdict : null;
  if (renewing) { verdict = { ok: false, code: 'renew', message: 'Cập nhật giấy phép: gửi mã yêu cầu mới cho HAK, rồi nhập mã phản hồi và nạp file .haksetup. Đóng cửa sổ này để giữ giấy phép hiện tại.' }; await svc.pending(true); }
  else if (verdict.ok) return verdict;

  const win = new BrowserWindow({
    width: 760, height: 880, minWidth: 560, minHeight: 640, show: false, title: APP_NAME + ' – Kích hoạt giấy phép', backgroundColor: '#EEF1EE',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'activate-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, ...require('../bao-ve-cua-so').webPrefsBaoVe(app) },
  });
  win.setMenuBarVisibility(false);
  win.on('page-title-updated', e => e.preventDefault()); // giữ tên cửa sổ bắt đầu bằng "Kho…" (CI Windows nhận diện cửa sổ theo tên)
  const mine = e => e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
  const guard = fn => async (e, ...a) => { if (!mine(e)) throw new Error('Yêu cầu không hợp lệ'); try { return await fn(...a); } catch (err) { if (err instanceof P.LicenseError) return { ok: false, error: err.message, code: err.code }; throw err; } };
  const view = async fresh => { const s = await svc.pending(!!fresh); return { ok: true, product: svc.product, appName: svc.appName, machine: await svc.machine(), request: s.wire, unlocked: !!s.unlocked, reason: verdict.message, code: verdict.code }; };
  const handlers = {
    'lic:state': () => view(false),
    'lic:new': () => view(true),
    'lic:response': code => svc.submitResponse(code),
    'lic:setup': async () => {
      const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK', extensions: ['haksetup'] }] });
      if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
      const stat = fs.statSync(r.filePaths[0]);
      if (stat.size > 65536) throw new P.LicenseError('format', 'Chọn file .haksetup do HAK cấp cho bản này.');
      const out = await svc.submitSetup(fs.readFileSync(r.filePaths[0]));
      if (onActivated) { try { onActivated(); } catch (_) { /* bỏ qua */ } }
      verdict = await svc.check();
      if (!verdict.ok) return { ok: false, error: verdict.message };
      return { ok: true, expires: fmtDate(out.expiresAt) };
    },
    'lic:copy': async text => { require('electron').clipboard.writeText(String(text || '').slice(0, 2048)); return { ok: true }; },
  };
  for (const [ch, fn] of Object.entries(handlers)) ipcMain.handle(ch, guard(fn));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'activate.html'));
  win.once('ready-to-show', () => win.show());

  return new Promise(resolve => {
    let done = false;
    const finish = ok => { if (done) return; done = true; for (const ch of Object.keys(handlers)) ipcMain.removeHandler(ch); resolve(ok); };
    ipcMain.once('lic:done', e => { if (!mine(e)) return; svc.check().then(v => { if (v.ok) { if (renewFlag) remove(renewFlag); if (onActivated) { try { onActivated(); } catch (e) { /* không ghi được mốc giờ: bỏ qua */ } } finish(v); win.destroy(); } }); });
    win.on('closed', () => { if (renewFlag) remove(renewFlag); finish(previous || false); }); // đóng khi đang cập nhật: giữ giấy phép cũ
  });
}

module.exports = { gate, createService, assessClock, currentInstallId, loadIssuer, qaReader, enforced, PRODUCT, INSTALL_MARKER };
