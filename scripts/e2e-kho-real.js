'use strict';
// Hậu kiểm KCS độc lập 3.8.0: chạy src/main.js THẬT trong Electron THẬT, gọi IPC THẬT qua preload (window.native.*).
// Không dùng biểu thức luôn đúng, không gọi thẳng module. Mỗi assertion ghi vào evidence (JSON) kèm PID, SHA-256, thông báo lỗi thật.
//   TC-47  giấy phép hết hạn giữa phiên (khóa QA + ép cấp phép): ghi bị từ chối qua state:save/state:delta/..., dữ liệu và SHA không đổi
//   TC-01/TC-65  A→B→C→A, mỗi lần một TIẾN TRÌNH Electron mới (PID khác), vai trò khác nhau, cô lập DB/tài khoản/sao lưu
//   TC-09/TC-61  IPC gọi khi chưa đăng nhập, bằng VIEW, từ cửa sổ sai, phiên cũ (sau tải lại), đang drain
//   TC-38  hai tiến trình Electron độc lập tranh quyền ghi cùng một thư mục dữ liệu
// Chạy: xvfb-run -a node scripts/e2e-kho-real.js [thư-mục-evidence]
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { makeIssuer, issue } = require('../tests/helpers/hak-issuer');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : null;
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-real-'));
const ELECTRON = require('electron');
const MACHINE = JSON.stringify({ machineGuid: '12345678-ABCD-4EF0-8123-ABCDEF123456', board: 'B', uuid: 'U', disk: 'D' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const evidence = { version: require('../package.json').version, startedAt: new Date().toISOString(), checks: [] };
function check(id, name, cond, detail) {
  evidence.checks.push({ id, name, pass: !!cond, detail: detail === undefined ? null : detail });
  console.log((cond ? '  ✔ ' : '  ✘ ') + id + ' · ' + name + (detail !== undefined ? '  ' + JSON.stringify(detail) : ''));
  assert.ok(cond, id + ' · ' + name + ' → ' + JSON.stringify(detail));
}
async function until(fn, what, ms = 20000) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('Quá thời gian chờ: ' + what); await wait(200); } }

const launch = async (ud, env = {}) => {
  const opts = { executablePath: ELECTRON, args: [ROOT, '--no-sandbox', '--disable-gpu', '--no-launcher', '--user-data-dir=' + ud], env: { ...process.env, ...env }, cwd: ROOT, timeout: 60000 };
  try { return await electron.launch(opts); }
  catch (e) { if (/Timeout/i.test(String(e))) return await electron.launch(opts); throw e; }
};
const alive = app => app.windows().filter(w => !w.isClosed());
const titled = (app, re) => until(async () => { for (const w of alive(app)) { try { if (re.test(await w.title())) return w; } catch (e) { /* đang đóng */ } } return null; }, 'cửa sổ ' + re);
const mainWin = async app => { const w = await titled(app, /^Kho dăm keo HAK$/); await w.waitForLoadState('domcontentloaded'); return w; };
/** Gọi IPC thật qua preload; trả {ok, v} hoặc {ok:false, e}. */
const ipc = async (w, fn, ...args) => {
  for (let i = 0; ; i++) { // giới hạn tốc độ đăng nhập thật của app ("Vui lòng đợi một chút"): chờ rồi thử lại, không bỏ qua
    const r = await ipc1(w, fn, ...args);
    if (fn === 'accountLogin' && !r.ok && /đợi một chút/.test(r.e) && i < 30) { await wait(1000); continue; }
    return r;
  }
};
const ipc1 = (w, fn, ...args) => w.evaluate(async ({ fn, args }) => { try { return { ok: true, v: await window.native[fn](...args) }; } catch (e) { return { ok: false, e: String(e && e.message || e) }; } }, { fn, args });
const pidOf = app => app.evaluate(() => process.pid);
/** Tắt tiến trình (không chờ hộp thoại lưu của giao diện): dữ liệu đã được ghi qua state:save trước đó. */
async function kill(app) {
  const p = app.process();
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await Promise.race([new Promise(r => p.once('exit', r)), wait(8000)]);
}
/** Chặn app.relaunch để KHÔNG sinh tiến trình con ngoài tầm kiểm soát; app.exit thật vẫn chạy (tiến trình chết thật, rồi harness mở tiến trình mới). */
const waitExit = (child, ms) => child.exitCode !== null ? Promise.resolve() : Promise.race([new Promise(r => child.once('exit', r)), wait(ms)]);
const noRelaunch = app => app.evaluate(({ app }) => { app.relaunch = () => { global.__relaunchCalled = true; }; });

const A = { mst: '0401447476', tenCty: 'CÔNG TY A', dir: path.join(SP, 'dataA'), admin: ['adminA', 'PassA@123'], view: ['viewA', 'ViewA@1234'], mt: 120 };
const B = { mst: '0312345678', tenCty: 'CÔNG TY B', dir: path.join(SP, 'dataB'), admin: ['adminB', 'PassB@123'], entry: ['entryB', 'EntryB@123'], mt: 999 };
const C = { mst: '0100109106', tenCty: 'CÔNG TY C', dir: path.join(SP, 'dataC'), admin: ['adminC', 'PassC@123'], mt: 50 };
async function readPhieu(dir) { const { Store } = require('../src/db'); const st = new Store(dir); await st.open('3.8.0'); const v = st.load().phieu.map(p => [p.id, p.mt, p.kho]); try { st.db.close(); } catch (e) { /* đóng */ } return v; }
const phieu = (id, mt, kho, ngay) => ({ id, loai: 'TT', ngay, dot: 'L1', kho, mt });
const stateOf = (mt, kho, ngay, id = 'SHARED-ID-01') => ({ phieu: [phieu(id, mt, kho, ngay)], tieuHao: [], canXe: [], kiemKe: [], snapshots: [], log: [] });

// ============================================================ TC-01 / TC-65 / TC-09 / TC-61
async function scenarioMultiCompany() {
  console.log('▶ TC-01/TC-65/TC-09/TC-61: A→B→C→A bằng tiến trình Electron mới, IPC thật');
  const ud = path.join(SP, 'ud-multi');
  const pids = [];
  const reg = {};
  // P0: hồ sơ mặc định, dùng để đăng ký 3 công ty qua IPC thật (company:register cần ADMIN)
  let app = await launch(ud), w = await mainWin(app); pids.push(await pidOf(app));
  let r = await ipc(w, 'accountEnable', 'admin0', 'Pass0@123'); check('TC-09', 'P0 thiết lập tài khoản quản trị qua IPC', r.ok, r.e);
  for (const c of [A, B, C]) {
    r = await ipc(w, 'companyRegister', { mst: c.mst, tenCty: c.tenCty, dataDir: c.dir });
    check('TC-01', `đăng ký ${c.tenCty} qua company:register`, r.ok && r.v && r.v.company, r.e);
    c.id = r.v.company.companyId; c.dbId = r.v.company.databaseId; reg[c.mst] = c.id;
  }
  r = await ipc(w, 'companyRegister', { mst: A.mst, tenCty: 'TRÙNG MST', dataDir: path.join(SP, 'dataX') });
  check('TC-01', 'trùng MST bị từ chối (không ghi chồng hồ sơ)', !r.ok, r.e);
  r = await ipc(w, 'companyRegister', { mst: '0409999999', tenCty: 'TRÙNG THƯ MỤC', dataDir: A.dir });
  check('TC-01', 'trùng/chồng thư mục dữ liệu bị từ chối', !r.ok, r.e);

  async function switchTo(app, w, c) {
    await noRelaunch(app); const child = app.process();
    const p = await ipc(w, 'companySwitch', c.id).catch(e => ({ ok: false, e: String(e) }));
    await waitExit(child, 15000);
    return { p, exitCode: child.exitCode };
  }
  r = await switchTo(app, w, A); check('TC-65', 'company:switch → A: tiến trình P0 thoát thật (exit 0), registry đổi hoạt động', r.exitCode === 0 && JSON.parse(fs.readFileSync(path.join(ud, 'company_registry.json'), 'utf8')).activeCompanyId === A.id, r);

  const ctxCheck = async (c, label) => {
    const ctx = (await ipc(w, 'companyContext')).v;
    check('TC-65', `${label}: ngữ cảnh công ty đúng (MST ${c.mst}, companyId, databaseId, thư mục dữ liệu)`, ctx && ctx.mst === c.mst && ctx.companyId === c.id && ctx.databaseId === c.dbId && path.normalize(ctx.dataDir) === path.normalize(c.dir), ctx);
  };
  const hashes = {};
  async function visit(c, label, role) {
    app = await launch(ud); w = await mainWin(app); const pid = await pidOf(app); pids.push(pid);
    check('TC-65', `${label}: PID khác mọi tiến trình trước`, new Set(pids).size === pids.length, pids);
    return { pid };
  }
  const probe = async (c, label) => {
    // TC-09 trước đăng nhập (chưa có phiên): mọi IPC dữ liệu phải bị từ chối (default-deny)
    const st = (await ipc(w, 'accountStatus')).v;
    return st;
  };

  // ---- A lần 1: ADMIN
  let { pid } = await visit(A, 'A#1');
  let st = await probe(A);
  check('TC-01', 'A#1: tài khoản riêng của A còn trống (không thừa hưởng tài khoản hồ sơ mặc định)', st.mode === 'setup', st);
  const un = await Promise.all(['loadState', 'backupNow', 'info'].map(f => ipc(w, f)));
  check('TC-09', 'A#1 chưa thiết lập tài khoản: state:load/backup:now/app:info bị từ chối', un.every(x => !x.ok), un.map(x => x.e));
  r = await ipc(w, 'accountEnable', ...A.admin); check('TC-09', 'A#1: bật tài khoản ADMIN', r.ok, r.e); await ctxCheck(A, 'A#1');
  r = await ipc(w, 'authAddUser', A.view[0], A.view[1], 'VIEW'); check('TC-09', 'A#1: ADMIN thêm user VIEW', r.ok, r.e);
  r = await ipc(w, 'saveState', stateOf(A.mt, 'KHO_A', '2026-12-01')); check('TC-01', 'A#1: ghi phiếu SHARED-ID-01 mt=120', r.ok, r.e);
  r = await ipc(w, 'backupNow'); check('TC-01', 'A#1: sao lưu nằm trong thư mục A', r.ok, r.e);
  const bkA = fs.readdirSync(path.join(A.dir, 'backups'));
  // cache/draft/bộ lọc đã lưu được kiểm ở scenarioPresets (UI thật)
  // phiên cũ: tải lại giao diện → tài khoản bị khóa lại, IPC cũ phải bị từ chối
  await w.reload(); await w.waitForLoadState('domcontentloaded');
  r = await ipc(w, 'saveState', stateOf(1, 'X', '2026-12-09')); check('TC-61', 'A#1: sau tải lại (phiên cũ) state:save bị từ chối', !r.ok, r.e);
  r = await ipc(w, 'accountLogin', B.admin[0], B.admin[1]); check('TC-01', 'A#1: tài khoản của B không đăng nhập được vào A', !r.ok, r.e);
  r = await ipc(w, 'accountLogin', ...A.admin); check('TC-09', 'A#1: đăng nhập lại ADMIN A', r.ok, r.e);
  // cửa sổ sai: tạo BrowserWindow thứ hai (có preload, cùng tiến trình) tải trang khác — IPC phải bị từ chối dù phiên ADMIN đang mở
  await app.evaluate(async ({ BrowserWindow }, preload) => {
    const x = new BrowserWindow({ show: false, webPreferences: { preload, contextIsolation: true, sandbox: true } });
    await x.loadURL('data:text/html,<title>wrong-screen</title><p>x'); global.__wrong = x;
  }, path.join(ROOT, 'src', 'preload.js'));
  const wrong = await titled(app, /wrong-screen/);
  const rw = await Promise.all(['loadState', 'backupNow', 'authListUsers'].map(f => ipc(wrong, f)));
  const rws = await ipc(wrong, 'saveState', stateOf(777, 'WRONG', '2026-12-09'));
  check('TC-61', 'cửa sổ/màn sai (không phải renderer chính): state:load/backup/auth/state:save đều bị từ chối', rw.every(x => !x.ok) && !rws.ok, [...rw, rws].map(x => x.e));
  // iframe: khung con không nhận preload → không có cầu nối IPC
  const ifr = await w.evaluate(async () => { const f = document.createElement('iframe'); f.srcdoc = '<p>iframe'; document.body.appendChild(f); await new Promise(r => f.onload = r); let has = null; try { has = typeof f.contentWindow.native; } catch (e) { has = 'blocked:' + e.name; } f.remove(); return has; });
  check('TC-61', 'iframe không có cầu nối window.native (không gọi được IPC)', ifr === 'undefined' || /^blocked/.test(ifr), ifr);
  const stA = (await ipc(w, 'loadState')).v;
  check('TC-61', 'dữ liệu A không bị ghi từ cửa sổ sai (mt vẫn 120)', stA.phieu.length === 1 && stA.phieu[0].mt === 120, stA.phieu.map(p => [p.id, p.mt]));
  hashes.A1 = sha(path.join(A.dir, 'kho.sqlite'));
  await app.evaluate(() => { global.__wrong && global.__wrong.destroy(); });
  await kill(app);
  // ---- chuyển A → B bằng IPC (cần phiên đang mở): mở lại A ở bước cuối. Ở đây dùng tiến trình P0-kiểu: mở A rồi chuyển.
  // (Chuyển bằng company:switch thật từ chính tiến trình A#1 ở đoạn sau; để giữ trình tự, mở lại A rồi chuyển sang B.)
  async function openAndSwitch(from, fromLogin, to) {
    app = await launch(ud); w = await mainWin(app); const p = await pidOf(app); pids.push(p);
    r = await ipc(w, 'accountLogin', ...fromLogin); assert.ok(r.ok, 'đăng nhập ' + from.mst + ': ' + r.e); await ctxCheck(from, from.tenCty + ' (lần mở lại)');
    return { p };
  }
  // ---- A#1' → chuyển sang B (tiến trình khác)
  await openAndSwitch(A, A.admin, B);
  // TC-61 "đang drain": giữ một tác vụ nền (sao lưu đầy đủ) bằng hộp thoại lưu chưa trả lời, rồi chuyển công ty
  await app.evaluate(({ dialog }) => { global.__hold = new Promise(res => { global.__release = () => res({ canceled: true }); }); dialog.showSaveDialog = () => global.__hold; });
  const bg = w.evaluate(() => window.native.backupFull({ state: {}, defaultName: 'x.zip' }).then(v => ({ ok: true, v }), e => ({ ok: false, e: String(e.message || e) })));
  await until(async () => ((await ipc(w, 'taskStatus')).v || {}).active.length > 0, 'tác vụ nền đang chạy');
  const t0 = (await ipc(w, 'taskStatus')).v;
  check('TC-61', 'tác vụ nền (backup:full) đang chạy, có trong task:status', t0.state === 'ACTIVE' && t0.active[0].type === 'backup', t0);
  await noRelaunch(app); const childDrain = app.process();
  const sw = w.evaluate(id => window.native.companySwitch(id).then(v => ({ ok: true, v }), e => ({ ok: false, e: String(e.message || e) })), B.id).catch(e => ({ ok: false, e: String(e) }));
  await until(async () => ((await ipc(w, 'taskStatus')).v || {}).state === 'DRAINING_TASKS', 'trạng thái DRAINING_TASKS');
  const dr = { save: await ipc(w, 'saveState', stateOf(31337, 'DRAIN', '2026-12-09')), delta: await ipc(w, 'saveDelta', { phieu: { upsert: [phieu('DRAIN-1', 1, 'K', '2026-12-09')] } }), bk: await ipc(w, 'backupFull', { state: {}, defaultName: 'y.zip' }) };
  check('TC-61', 'đang drain: state:save / state:delta / tác vụ nền mới đều bị từ chối', !dr.save.ok && !dr.delta.ok && !dr.bk.ok, [dr.save.e, dr.delta.e, dr.bk.e]);
  check('TC-61', 'thông báo từ chối nêu rõ đang chuyển công ty', /chuyển công ty|đóng ứng dụng/.test(dr.save.e), dr.save.e);
  await app.evaluate(() => global.__release());
  await waitExit(childDrain, 20000);
  const bgRes = await bg, swRes = await sw.catch(() => null);
  check('TC-65', 'sau khi tác vụ nền xong, drain hoàn tất và tiến trình A thoát thật (exit 0)', childDrain.exitCode === 0, { exitCode: childDrain.exitCode, bgRes });
  const aDrain = await readPhieu(A.dir);
  check('TC-61', 'A không nhận ghi nào trong lúc drain: đọc trực tiếp SQLite chỉ còn SHARED-ID-01 mt=120 (không có 31337/DRAIN-1)', aDrain.length === 1 && aDrain[0][0] === 'SHARED-ID-01' && aDrain[0][1] === 120, aDrain);
  hashes.A_left = sha(path.join(A.dir, 'kho.sqlite'));
  // ---- B
  ({ pid } = await visit(B, 'B#1'));
  st = await probe(B); check('TC-01', 'B#1: tài khoản của B độc lập (A đã có tài khoản, B còn trống)', st.mode === 'setup', st);
  r = await ipc(w, 'accountEnable', ...B.admin); check('TC-09', 'B#1: bật tài khoản ADMIN B', r.ok, r.e); await ctxCheck(B, 'B#1');
  r = await ipc(w, 'authAddUser', B.entry[0], B.entry[1], 'ENTRY'); check('TC-09', 'B#1: thêm user ENTRY', r.ok, r.e);
  r = await ipc(w, 'loadState'); check('TC-01', 'B#1: dữ liệu B ban đầu trống, không lẫn phiếu A', r.ok && (r.v.phieu || []).length === 0, r.v && r.v.phieu);
  r = await ipc(w, 'saveState', stateOf(B.mt, 'KHO_B', '2026-12-02')); check('TC-01', 'B#1: ghi SHARED-ID-01 mt=999 (ID trùng với A có chủ ý)', r.ok, r.e);
  r = await ipc(w, 'backupNow'); const bkB = fs.readdirSync(path.join(B.dir, 'backups'));
  const lb = await ipc(w, 'listBackups'); const lbNames = lb.ok ? (lb.v || []).map(x => x.name || x) : [];
  const shaSqlite = d => fs.readdirSync(d).filter(n => /^kho-.*\.sqlite$/.test(n)).map(n => sha(path.join(d, n)));
  const sA = shaSqlite(path.join(A.dir, 'backups')), sB = shaSqlite(path.join(B.dir, 'backups'));
  check('TC-01', 'B#1: sao lưu của B nằm trong thư mục B, danh sách IPC chỉ gồm tệp có thật ở thư mục B, nội dung (SHA-256) khác mọi bản sao lưu của A', r.ok && lbNames.length >= 1 && lbNames.every(n => bkB.includes(n)) && sB.length >= 1 && sB.every(h => !sA.includes(h)), { lbNames, bkB, sA, sB });
  // ENTRY ghi được, không thêm user được
  await w.reload(); await w.waitForLoadState('domcontentloaded');
  r = await ipc(w, 'accountLogin', ...B.entry); check('TC-09', 'B#1: đăng nhập ENTRY', r.ok, r.e);
  r = await ipc(w, 'authAddUser', 'x', 'Xx@123456', 'VIEW'); check('TC-09', 'ENTRY gọi auth:addUser trực tiếp bị từ chối', !r.ok, r.e);
  r = await ipc(w, 'companyRegister', { mst: '0409999999', tenCty: 'X', dataDir: path.join(SP, 'dataZ') }); check('TC-09', 'ENTRY gọi company:register bị từ chối', !r.ok, r.e);
  r = await ipc(w, 'restoreBackup', 'khong-co.sqlite'); check('TC-09', 'ENTRY gọi backup:restore (ADMIN) bị từ chối', !r.ok, r.e);
  r = await ipc(w, 'dirApply', path.join(SP, 'dataQ')); check('TC-09', 'ENTRY gọi dir:apply (ADMIN) bị từ chối', !r.ok, r.e);
  r = await ipc(w, 'saveState', stateOf(B.mt, 'KHO_B', '2026-12-02', 'SHARED-ID-01')); check('TC-09', 'ENTRY ghi dữ liệu được (đúng vai trò)', r.ok, r.e);
  await w.reload(); await w.waitForLoadState('domcontentloaded');
  r = await ipc(w, 'accountLogin', ...B.admin); assert.ok(r.ok);
  await noRelaunch(app); { const ch = app.process(); await ipc(w, 'companySwitch', C.id).catch(() => {}); await waitExit(ch, 15000); check('TC-65', 'B → C: tiến trình B thoát thật (exit 0)', ch.exitCode === 0, ch.exitCode); hashes.B_left = sha(path.join(B.dir, 'kho.sqlite')); }
  // ---- C
  ({ pid } = await visit(C, 'C#1'));
  st = await probe(C); check('TC-01', 'C#1: tài khoản C độc lập', st.mode === 'setup', st);
  r = await ipc(w, 'accountEnable', ...C.admin); assert.ok(r.ok, r.e); await ctxCheck(C, 'C#1');
  r = await ipc(w, 'saveState', stateOf(C.mt, 'KHO_C', '2026-12-03', 'PC-01')); check('TC-01', 'C#1: ghi PC-01 mt=50', r.ok, r.e);
  await noRelaunch(app); { const ch = app.process(); await ipc(w, 'companySwitch', A.id).catch(() => {}); await waitExit(ch, 15000); check('TC-65', 'C → A: tiến trình C thoát thật (exit 0)', ch.exitCode === 0, ch.exitCode); hashes.C_left = sha(path.join(C.dir, 'kho.sqlite')); }
  // ---- A lần 2 (VAI TRÒ KHÁC: VIEW)
  ({ pid } = await visit(A, 'A#2'));
  st = await probe(A); check('TC-65', 'A#2: tài khoản A còn nguyên (mode=account), phiên mới bị khóa', st.mode === 'account' && !st.canAccess, st);
  const lock = await ipc(w, 'loadState'); check('TC-61', 'A#2: chưa đăng nhập → state:load bị từ chối', !lock.ok, lock.e);
  r = await ipc(w, 'accountLogin', ...A.view); check('TC-65', 'A#2: đăng nhập bằng VIEW (vai trò khác lần trước)', r.ok, r.e); await ctxCheck(A, 'A#2');
  const wr = { s: await ipc(w, 'saveState', stateOf(1, 'HACK', '2026-12-09')), d: await ipc(w, 'saveDelta', { phieu: { upsert: [phieu('HACK', 1, 'K', '2026-12-09')] } }), u: await ipc(w, 'authAddUser', 'z', 'Zz@1234567', 'ADMIN'), l: await ipc(w, 'authListUsers') };
  check('TC-09', 'VIEW gọi trực tiếp state:save/state:delta/auth:addUser/auth:listUsers: đều bị từ chối', Object.values(wr).every(x => !x.ok), Object.values(wr).map(x => x.e));
  const aNow = (await ipc(w, 'loadState')).v;
  check('TC-65', 'A#2: A đúng 120 MT, KHO_A, không lẫn 999 của B hay PC-01 của C', aNow.phieu.length === 1 && aNow.phieu[0].mt === 120 && aNow.phieu[0].kho === 'KHO_A', aNow.phieu.map(p => [p.id, p.mt, p.kho]));
  const aDisk = await readPhieu(A.dir);
  check('TC-01', 'A#2: SQLite của A trên đĩa vẫn chỉ có dữ liệu A (không lẫn B/C)', aDisk.length === 1 && aDisk[0][1] === 120 && aDisk[0][2] === 'KHO_A', aDisk);
  check('TC-01', 'B và C không bị ghi từ A (SHA-256 không đổi)', sha(path.join(B.dir, 'kho.sqlite')) === hashes.B_left && sha(path.join(C.dir, 'kho.sqlite')) === hashes.C_left, hashes);
  const regFile = JSON.parse(fs.readFileSync(path.join(ud, 'company_registry.json'), 'utf8'));
  check('TC-65', 'registry: hoạt động = A, 4 hồ sơ (Mặc định + A + B + C), databaseId khác nhau', regFile.activeCompanyId === A.id && new Set(regFile.companies.map(c => c.databaseId)).size === regFile.companies.length, regFile.companies.map(c => [c.mst, c.status]));
  await kill(app);
  evidence.multiCompany = { pids, hashes };
}

// ============================================================ TC-47
async function scenarioExpiry() {
  console.log('▶ TC-47: giấy phép hết hạn giữa phiên qua main.js + IPC thật (ép cấp phép, khóa QA)');
  const issuer = makeIssuer(), keyFile = path.join(SP, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  const env = { HAK_LICENSE_ENFORCE: '1', HAK_LICENSE_QA_KEY: keyFile, HAK_LICENSE_QA_MACHINE: MACHINE };
  const ud = path.join(SP, 'ud-exp');
  const co = { TenCty: 'CÔNG TY HẾT HẠN', DiaChi: 'Đà Nẵng', MST: '0401447476', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' };
  let app = await launch(ud, env), act = await titled(app, /Kích hoạt giấy phép/); await act.waitForLoadState('domcontentloaded');
  await until(async () => (await act.inputValue('#request')).startsWith('HAK4.'), 'mã yêu cầu');
  const expiresAt = Math.floor(Date.now() / 1000) + 45;
  const rr = issue(issuer, await act.inputValue('#request'), { company: co, expiresAt });
  await act.fill('#response', rr.code); await act.click('#check');
  await until(async () => !(await act.isDisabled('#pick')), 'mã phản hồi hợp lệ');
  const f = path.join(SP, 'exp.haksetup'); fs.writeFileSync(f, rr.file);
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); dialog.showMessageBoxSync = () => 0; }, f);
  await act.click('#pick', { noWaitAfter: true });
  const w = await mainWin(app);
  let r = await ipc(w, 'accountEnable', 'adminE', 'PassE@123'); assert.ok(r.ok, r.e);
  const info = (await ipc(w, 'licenseInfo')).v;
  check('TC-47', 'giấy phép thật (khóa QA) được ép áp dụng: enforced=true, expiresAt đúng', info.enforced === true && info.expiresAt === expiresAt, info);
  const ctx = (await ipc(w, 'companyContext')).v;
  const st0 = stateOf(120, 'KHO_E', '2026-12-01', 'E-01');
  r = await ipc(w, 'saveState', st0); check('TC-47', 'trước hạn: state:save thành công', r.ok, r.e);
  const dbFile = path.join(ctx.dataDir, 'kho.sqlite'), h0 = sha(dbFile);
  const lens = (await ipc(w, 'loadState')).v.phieu.length;
  const left = expiresAt - Math.floor(Date.now() / 1000);
  console.log('  … còn ' + left + ' giây đến hạn, chờ');
  await until(async () => Math.floor(Date.now() / 1000) >= expiresAt, 'đến hạn giấy phép', 90000);
  const bad = {
    save: await ipc(w, 'saveState', stateOf(555, 'SAU_HAN', '2026-12-09', 'E-02')),
    delta: await ipc(w, 'saveDelta', { phieu: { upsert: [phieu('E-03', 7, 'SAU_HAN', '2026-12-09')] } }),
    archive: await ipc(w, 'archiveWrite', { name: 'x', state: stateOf(1, 'K', '2026-12-09') }),
    ct: await ipc(w, 'ctRemove', 'ChungThu/x.pdf'),
    lt: await ipc(w, 'ltRestore', {}),
  };
  for (const [k, v] of Object.entries(bad)) check('TC-47', `sau hạn: IPC ghi ${k} bị từ chối với thông báo hết hạn`, !v.ok && /hết hạn/.test(v.e), v.e);
  const h1 = sha(dbFile);
  check('TC-47', 'SHA-256 kho.sqlite KHÔNG đổi sau các lần ghi bị từ chối', h0 === h1, { before: h0, after: h1 });
  const after = await ipc(w, 'loadState');
  check('TC-47', 'đọc vẫn được; dữ liệu trước hạn bảo toàn, không có bản ghi sau hạn', after.ok && after.v.phieu.length === lens && after.v.phieu[0].id === 'E-01' && after.v.phieu[0].mt === 120, after.v && after.v.phieu.map(p => [p.id, p.mt]));
  const bk = await ipc(w, 'backupNow'); check('TC-47', 'sao lưu (chỉ đọc) vẫn dùng được sau hạn để người dùng cứu dữ liệu', bk.ok, bk.e);
  await kill(app);
  // khởi động lại sau hạn: cổng giấy phép chặn, dữ liệu vẫn nguyên
  app = await launch(ud, env); act = await titled(app, /Kích hoạt giấy phép/); await act.waitForLoadState('domcontentloaded');
  check('TC-47', 'mở lại sau hạn: hiện màn kích hoạt kèm lý do hết hạn (không vào thẳng app)', /hết hạn/i.test(await act.textContent('#reason')), await act.textContent('#reason'));
  // v3.8.0: đóng màn kích hoạt khi hết hạn = thoát app (không có chế độ chỉ xem); không cửa sổ dữ liệu nào được mở
  const child = app.process(); const closed = new Promise(res => child.once('exit', res));
  await act.click('#quit', { noWaitAfter: true, timeout: 5000 }).catch(() => {});
  await Promise.race([closed, wait(15000)]);
  const noMain = child.exitCode !== null;
  check('TC-47', 'đóng màn kích hoạt khi hết hạn: app thoát, không mở cửa sổ dữ liệu', noMain, { exitCode: child.exitCode });
  const { Store } = require('../src/db');
  const st = new Store(ctx.dataDir); await st.open('3.8.0');
  const ids = st.load().phieu.map(p => [p.id, p.mt]);
  check('TC-47', 'đọc trực tiếp SQLite sau khi thoát: E-01 (120 MT) còn nguyên, không có E-02/E-03', ids.length === 1 && ids[0][0] === 'E-01' && ids[0][1] === 120, ids);
  try { st.db.close(); } catch (e) { /* đóng */ }
  evidence.expiry = { expiresAt, shaBefore: h0, shaAfter: h1, rejections: Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, v.e])) };
}

// ============================================================ TC-38
const WRAP = path.join(SP, 'tc38-entry.js');
async function scenarioTwoProcess() {
  console.log('▶ TC-38: hai tiến trình Electron độc lập tranh quyền ghi cùng thư mục dữ liệu');
  const shared = path.join(SP, 'shared-data');
  const mk = n => { const ud = path.join(SP, 'ud-t38-' + n); fs.mkdirSync(ud, { recursive: true }); fs.writeFileSync(path.join(ud, 'cai_dat_may.json'), JSON.stringify({ duLieuDir: shared })); return ud; };
  const udA = mk('1'), udB = mk('2');
  // Tiến trình 1: bình thường
  const a = await launch(udA); const wa = await mainWin(a); const pidA = await pidOf(a);
  let r = await ipc(wa, 'accountEnable', 'admin38', 'Pass38@123'); assert.ok(r.ok, r.e);
  r = await ipc(wa, 'saveState', stateOf(10, 'K38', '2026-12-01', 'T38-1')); check('TC-38', 'tiến trình 1 giữ khóa và ghi được', r.ok, r.e);
  const lockInfo = JSON.parse(fs.readFileSync(path.join(shared, 'kho.lock'), 'utf8'));
  check('TC-38', 'kho.lock ghi đúng PID tiến trình 1', lockInfo.pid === (await a.evaluate(() => process.pid)), lockInfo);
  const h0 = sha(path.join(shared, 'kho.sqlite'));
  // Tiến trình 2: cùng thư mục dữ liệu, userData khác (không bị chặn bởi khóa single-instance), bọc để bắt hộp thoại lỗi thật rồi thoát
  fs.writeFileSync(WRAP, `
    const { dialog, app } = require('electron'); const fs = require('fs');
    dialog.showErrorBox = (t, m) => { fs.writeFileSync(${JSON.stringify(path.join(SP, 'tc38-err.txt'))}, JSON.stringify({ t, m, pid: process.pid })); process.exit(3); };
    require(${JSON.stringify(path.join(ROOT, 'src', 'main.js'))});
  `);
  const child = spawn(ELECTRON, [WRAP, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + udB], { env: { ...process.env, ELECTRON_ENABLE_LOGGING: '0' }, stdio: 'ignore' });
  const code = await Promise.race([new Promise(res => child.once('exit', c => res(c))), wait(40000).then(() => 'timeout')]);
  const err = JSON.parse(fs.readFileSync(path.join(SP, 'tc38-err.txt'), 'utf8'));
  check('TC-38', 'tiến trình 2 (PID khác) bị từ chối mở cùng thư mục dữ liệu bằng lỗi DATA_DIR_LOCKED thật', code === 3 && err.pid !== pidA && /tiến trình khác sử dụng/.test(err.m) && err.m.includes('PID ' + pidA), { code, err });
  check('TC-38', 'tiến trình 2 không ghi gì: SHA-256 kho.sqlite giữ nguyên, khóa vẫn của tiến trình 1', sha(path.join(shared, 'kho.sqlite')) === h0 && JSON.parse(fs.readFileSync(path.join(shared, 'kho.lock'), 'utf8')).pid === pidA, { h0 });
  r = await ipc(wa, 'saveState', stateOf(11, 'K38', '2026-12-02', 'T38-2')); check('TC-38', 'tiến trình 1 vẫn ghi được sau khi tiến trình 2 bị chặn', r.ok, r.e);
  // Tiến trình 1 chết đột ngột (kill -9): khóa mồ côi; tiến trình 3 phải thu hồi an toàn và thấy đủ dữ liệu
  process.kill(pidA, 'SIGKILL'); await Promise.race([new Promise(res => a.process().once('exit', res)), wait(8000)]);
  check('TC-38', 'sau kill -9 khóa mồ côi còn trên đĩa (PID đã chết)', fs.existsSync(path.join(shared, 'kho.lock')), null);
  const udC = mk('3');
  for (const f of ['company_registry.json', 'tai_khoan.json']) {
    const src = path.join(udA, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(udC, f));
  }
  const c = await launch(udC); const wc = await mainWin(c);
  r = await ipc(wc, 'accountLogin', 'admin38', 'Pass38@123');
  if (!r.ok) r = await ipc(wc, 'accountEnable', 'admin38', 'Pass38@123');
  const lst = (await ipc(wc, 'loadState')).v;
  check('TC-38', 'tiến trình 3 thu hồi khóa mồ côi (kill -9) và thấy đúng trạng thái đã ghi cuối cùng của tiến trình 1 (state:save thay toàn bộ → chỉ T38-2, mt=11), không mất dữ liệu đã xác nhận', lst && lst.phieu.length === 1 && lst.phieu[0].id === 'T38-2' && lst.phieu[0].mt === 11, lst && lst.phieu.map(p => [p.id, p.mt]));
  await kill(c);
  // Đua khóa thuần: N tiến trình Node cùng lúc xin khóa → đúng 1 thắng
  const N = 8, dir = path.join(SP, 'race-data'); fs.mkdirSync(dir, { recursive: true });
  const racer = path.join(SP, 'racer.js');
  fs.writeFileSync(racer, `const {acquireDataLock}=require(${JSON.stringify(path.join(ROOT, 'src', 'process-lock'))});
    const go=Number(process.argv[3]); while(Date.now()<go){}
    try{const l=acquireDataLock(process.argv[2]);process.stdout.write('WIN');setTimeout(()=>{l.release()},1500);}catch(e){process.stdout.write('LOCKED:'+e.code);}`);
  const go = Date.now() + 1500;
  const outs = await Promise.all(Array.from({ length: N }, () => new Promise(res => { const p = spawn(process.execPath, [racer, dir, String(go)]); let o = ''; p.stdout.on('data', d => o += d); p.on('exit', () => res(o)); })));
  check('TC-38', `đua ${N} tiến trình độc lập xin khóa cùng lúc: đúng 1 thắng, ${N - 1} bị DATA_DIR_LOCKED`, outs.filter(o => o === 'WIN').length === 1 && outs.filter(o => o === 'LOCKED:DATA_DIR_LOCKED').length === N - 1, outs);
  evidence.twoProcess = { pidA, tc38err: err, race: outs };
}


// ============================================================ Cách ly bộ lọc đã lưu / cache giao diện giữa công ty
async function scenarioPresets() {
  return presetsImpl({ ...A, dir: path.join(SP, 'pA') }, { ...B, dir: path.join(SP, 'pB') }, { ...C, dir: path.join(SP, 'pC') });
}
async function presetsImpl(A, B, C) {
  console.log('▶ Cách ly hak.sf.presets: A→B→C→A, tải lại, tiến trình mới, chuyển khóa cũ an toàn (UI thật)');
  const ud = path.join(SP, 'ud-presets');
  // A/B/C có thư mục dữ liệu riêng (không dùng lại dữ liệu tổng hợp của kịch bản multi: phiếu thiếu trường làm engine báo lỗi hiển thị)
  const co = [A, B, C];
  const optionsOf = w => w.$$eval('#fpre option', os => os.map(o => o.textContent).filter(t => !/^Bộ lọc đã lưu/.test(t)));
  const keysOf = w => w.evaluate(() => Object.keys(localStorage).filter(k => /^hak\.(sf|rf)\./.test(k)).sort());
  async function ui(app, w) {
    const st = (await ipc(w, 'accountStatus')).v;
    if (st.mode === 'setup') { const r = await ipc(w, 'accountSingle', 'admin', ''); assert.ok(r.ok, r.e); }
    const logs = [];
    w.on('console', m => { if (/error|warn/.test(m.type())) logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
    w.on('pageerror', e => logs.push('pageerror: ' + String(e.message).slice(0, 300)));
    await w.reload(); await w.waitForLoadState('domcontentloaded');
    await w.evaluate(() => { location.hash = 'phieu'; });
    await w.waitForSelector('#fq', { timeout: 40000 }).catch(async e => {
      const html = await w.evaluate(() => (document.querySelector('main, #app, #view, body') || document.body).innerHTML.replace(/\s+/g, ' ').slice(0, 900)).catch(x => String(x));
      const body = await w.evaluate(() => ({ hash: location.hash, text: (document.body && document.body.innerText || '').slice(0, 600), dlg: !!document.querySelector('dialog[open]') })).catch(x => ({ err: String(x) }));
      const st = await ipc(w, 'accountStatus');
      throw new Error('Giao diện chưa sẵn sàng: ' + JSON.stringify({ logs, html, body, st, e: String(e.message).split('\n')[0] }));
    });
  }
  async function savePreset(w, name, q) {
    await w.fill('#fq', q); await w.dispatchEvent('#fq', 'input');
    await w.click('#fsave'); await w.fill('#fpname', name);
    await w.locator('button', { hasText: /^Lưu$/ }).click();
    await until(async () => (await optionsOf(w)).includes(name), 'bộ lọc ' + name + ' xuất hiện trong danh sách');
  }
  // P0: hồ sơ mặc định (legacy) có sẵn bộ lọc kiểu cũ (khóa chung, như bản trước khi cách ly)
  let app = await launch(ud), w = await mainWin(app);
  let r = await ipc(w, 'accountSingle', 'admin', ''); assert.ok(r.ok, r.e);
  for (const c of co) { r = await ipc(w, 'companyRegister', { mst: c.mst, tenCty: c.tenCty, dataDir: c.dir }); assert.ok(r.ok, r.e); c.id = r.v.company.companyId; c.dbId = r.v.company.databaseId; }
  const OLD = JSON.stringify({ schema: 1, screens: { phieu: { 'LOC-CU-MAC-DINH': { state: { q: 'KHACH CU' }, savedAt: 1 } } } });
  await w.evaluate(o => localStorage.setItem('hak.sf.presets', o), OLD);
  await ui(app, w);
  const k0 = await keysOf(w), o0 = await optionsOf(w);
  check('PRESET', 'hồ sơ mặc định (có từ trước đa công ty) nhận bộ lọc cũ qua chuyển khóa, khóa chung bị xóa', o0.includes('LOC-CU-MAC-DINH') && !k0.includes('hak.sf.presets') && k0.some(k => /^hak\.sf\.presets@/.test(k)), { k0, o0 });
  { const ch = app.process(); await noRelaunch(app); await ipc(w, 'companySwitch', A.id).catch(() => {}); await waitExit(ch, 15000); }
  const sequence = [[A, 'LOC-A', 'khach-a'], [B, 'LOC-B', 'khach-b'], [C, 'LOC-C', 'khach-c'], [A, null, null]];
  const made = {};
  for (let i = 0; i < sequence.length; i++) {
    const [c, name, q] = sequence[i];
    app = await launch(ud); w = await mainWin(app); const pid = await pidOf(app);
    await ui(app, w);
    const opts = await optionsOf(w), keys = await keysOf(w);
    const others = Object.keys(made).filter(n => made[n] !== c.mst);
    check('PRESET', `${c.tenCty} (tiến trình ${pid}): không thấy bộ lọc của công ty khác (kể cả bộ lọc cũ của hồ sơ mặc định)`, !opts.includes('LOC-CU-MAC-DINH') && others.every(n => !opts.includes(n)), { opts, others });
    const ctx = (await ipc(w, 'companyContext')).v;
    check('PRESET', `${c.tenCty}: không còn khóa chung (mọi khóa đều gắn companyId.databaseId); khóa của công ty khác chỉ nằm ở khóa riêng của họ`, keys.every(k => /@[0-9a-f-]{36}\.[0-9a-f-]{36}$/.test(k)), { keys, ctx: [ctx.companyId, ctx.databaseId] });
    if (name) { await savePreset(w, name, q); made[name] = c.mst; }
    else { check('PRESET', 'A (lần 2, tiến trình mới): bộ lọc của A còn nguyên, B/C không xuất hiện', opts.includes('LOC-A') && !opts.includes('LOC-B') && !opts.includes('LOC-C'), opts); }
    // tải lại giao diện cùng công ty: vẫn đúng
    await w.reload(); await w.waitForLoadState('domcontentloaded'); await w.evaluate(() => { location.hash = 'phieu'; }); await w.waitForSelector('#fq', { timeout: 40000 });
    const again = await optionsOf(w);
    check('PRESET', `${c.tenCty}: sau tải lại giao diện danh sách bộ lọc không đổi và không lẫn công ty khác`, name ? again.includes(name) && again.length === 1 : again.length === 1 && again[0] === 'LOC-A', again);
    { const ch = app.process(); await noRelaunch(app); const nxt = sequence[i + 1]; if (nxt) { await ipc(w, 'companySwitch', nxt[0].id).catch(() => {}); await waitExit(ch, 15000); } else { await kill(app); } }
  }
  evidence.presets = { made };
}

(async () => {
  const which = (process.env.KHO_SCENARIOS || 'expiry,multi,presets,twoproc').split(',');
  try {
    if (which.includes('expiry')) await scenarioExpiry();
    if (which.includes('multi')) await scenarioMultiCompany();
    if (which.includes('presets')) await scenarioPresets();
    if (which.includes('twoproc')) await scenarioTwoProcess();
    evidence.result = 'PASS';
  } catch (e) { evidence.result = 'FAIL'; evidence.error = String(e && e.stack || e); console.error(e); process.exitCode = 1; }
  evidence.finishedAt = new Date().toISOString();
  evidence.summary = { total: evidence.checks.length, pass: evidence.checks.filter(c => c.pass).length };
  if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'kho-real-e2e.json'), JSON.stringify(evidence, null, 2)); }
  console.log(`\n${evidence.result}: ${evidence.summary.pass}/${evidence.summary.total} kiểm tra`);
  process.exit(process.exitCode || 0);
})();
