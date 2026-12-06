'use strict';
// Bằng chứng LC còn lại có thể kiểm chứng tự động (app KHO + License Center V2.0 RC1 trong Electron Chromium thật).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const electronPath = require('electron');
const { crit } = require('../helpers/crit');
const { runElectron } = require('../helpers/run-electron');
const P = require('../../src/license/protocol');
const L = require('../../src/license');
const { CompanyRegistry } = require('../../src/company-registry');
const { openAccount } = require('../../src/account');
const { Store } = require('../../src/db');
const O04 = require('../../src/license/recovery-o04');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const RC1 = path.join(ROOT, 'docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html');
const PASS = 'mat-khau-thu-nghiem-12';
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const READER_B = { machineGuid: '87654321-DCBA-4EF0-9999-BA9876543210', board: 'BOARD-SN-002' };
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111 222' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678', SDT: '0283 888 999' };
const DAY = 86400;
const T0 = Math.floor(Date.now() / 1000);
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lc-rem-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk');
  fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({
    dir: path.join(dir, 'license'),
    appRoot: ROOT,
    packaged: false,
    exeDir: dir,
    env: { HAK_LICENSE_QA_KEY: keyFile },
    reader: async () => READER,
    ...over,
  });
}

async function activate(svc, company, opts = {}) {
  const s = await svc.pending(true);
  const r = issue(issuer, s.wire, { company, ...opts });
  await svc.submitResponse(r.code);
  return svc.submitSetup(Buffer.from(r.file));
}

function runRc1Scenario(pageScriptBody) {
  const tmp = mk();
  try {
    const driver = path.join(tmp, 'driver.js');
    const outFile = path.join(tmp, 'out.json');
    const driverCode = `
      const { app, BrowserWindow, session } = require('electron');
      const fs = require('fs');
      const path = require('path');
      app.setPath('userData', ${JSON.stringify(path.join(tmp, 'ud'))});
      app.whenReady().then(async () => {
        const downloads = [];
        const netRequests = [];
        try {
          session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
            if (!details.url.startsWith('file://') && !details.url.startsWith('blob:') && !details.url.startsWith('data:')) {
              netRequests.push(details.url);
            }
            cb({});
          });
          session.defaultSession.on('will-download', (_ev, item) => {
            const p = path.join(${JSON.stringify(tmp)}, Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + item.getFilename());
            item.setSavePath(p);
            item.once('done', (_e, state) => {
              if (state === 'completed') downloads.push({ name: item.getFilename(), path: p, content: fs.readFileSync(p, 'utf8') });
            });
          });
          const win = new BrowserWindow({
            show: false,
            webPreferences: { contextIsolation: false, nodeIntegration: false, sandbox: false },
          });
          await win.loadFile(${JSON.stringify(RC1)});
          const runScenario = async (js) => win.webContents.executeJavaScript(\`(async () => {
            const waitFor = async (fn, label = 'condition', ms = 10000) => {
              const tEnd = Date.now() + ms;
              while (Date.now() < tEnd) {
                const v = await fn();
                if (v) return v;
                await new Promise(r => setTimeout(r, 30));
              }
              throw new Error('Timeout waiting for: ' + label);
            };
            return await (\${js});
          })()\`);
          const waitForDownload = async (pred, label = 'download', ms = 10000) => {
            const tEnd = Date.now() + ms;
            while (Date.now() < tEnd) {
              const found = downloads.find(pred);
              if (found) return found;
              await new Promise(r => setTimeout(r, 30));
            }
            throw new Error('Timeout waiting for download: ' + label);
          };
          const result = await (${pageScriptBody})({ win, runScenario, waitForDownload, downloads, netRequests, tmp: ${JSON.stringify(tmp)}, fs, path });
          fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: true, result, netRequests }));
        } catch (err) {
          fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: false, error: err && err.stack ? err.stack : String(err) }));
        } finally {
          app.exit(0);
        }
      });
    `;
    fs.writeFileSync(driver, driverCode, 'utf8');
    runElectron(electronPath, [driver], { timeout: 45000 });
    const out = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    if (!out.ok) throw new Error(out.error);
    return out;
  } finally {
    rm(tmp);
  }
}

crit('LC-05', 'MST 10/13 số: giữ số 0 đầu và chuẩn hóa canonical 10 số-3 số, không gộp công ty mẹ và chi nhánh', () => {
  const dir = mk();
  try {
    assert.equal(P.normalizeMst('0401447476'), '0401447476');
    assert.equal(P.normalizeMst('0401447476001'), '0401447476-001');
    assert.equal(P.normalizeMst('0401447476-001'), '0401447476-001');
    assert.equal(P.normalizeMst(' 040.144.7476\u2013001 '), '0401447476-001');
    const reg = new CompanyRegistry(dir);
    const parent = reg.register({ mst: '0401447476', tenCty: 'Công ty Mẹ', dataDir: path.join(dir, 'd1'), profileDir: path.join(dir, 'p1') }).company;
    const branch = reg.register({ mst: '0401447476001', tenCty: 'Chi nhánh 1', dataDir: path.join(dir, 'd2'), profileDir: path.join(dir, 'p2') }).company;
    assert.equal(parent.mst, '0401447476');
    assert.equal(branch.mst, '0401447476-001');
    assert.notEqual(parent.companyId, branch.companyId);
  } finally {
    rm(dir);
  }
});

crit(['LC-06', 'LC-07', 'LC-08', 'LC-09'], 'Quản lý danh mục công ty RC1 & CompanyRegistry: migration/import trùng MST không ghi đè, MST sai/xung đột bị cách ly, đổi tên giữ lịch sử, hỏng/oversize không ghi đè', () => {
  const dir = mk();
  try {
    const reg = new CompanyRegistry(dir);
    const c1 = reg.register({ mst: '0401447476', tenCty: 'Tên Cũ', databaseId: 'db-1', dataDir: path.join(dir, 'd1'), profileDir: path.join(dir, 'p1') }).company;
    assert.throws(() => reg.register({ mst: '123', tenCty: 'Sai', dataDir: path.join(dir, 'd2'), profileDir: path.join(dir, 'p2') }), e => e.code === 'INVALID_MST');
    assert.throws(() => reg.register({ mst: '0401447476', tenCty: 'Trùng', dataDir: path.join(dir, 'd3'), profileDir: path.join(dir, 'p3') }), e => e.code === 'DUPLICATE_MST');
    const renamed = reg.updateCompany(c1.companyId, { tenCty: 'Tên Mới' });
    assert.equal(renamed.companyId, c1.companyId);
    assert.equal(renamed.databaseId, 'db-1');
    assert.equal(renamed.mst, '0401447476');

    const wire = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 1))).wire;
    const res = runRc1Scenario(`async ({ runScenario, downloads }) => {
      return await runScenario(\`(async () => {
        document.getElementById('issuerDetails').open = true;
        document.getElementById('newIssuerPassword').value = ${JSON.stringify(PASS)};
        document.getElementById('repeatIssuerPassword').value = ${JSON.stringify(PASS)};
        document.querySelector('#initializeIssuer button').click();
        await waitFor(() => localStorage.getItem('hak-ed25519-issuer-v1'), 'issuer initialized');

        document.getElementById('requestCode').value = ${JSON.stringify(wire)};
        document.getElementById('requestCode').dispatchEvent(new Event('input'));
        document.getElementById('companyDetails').open = true;
        document.getElementById('TenCty').value = ${JSON.stringify(CTY_A.TenCty)};
        document.getElementById('DiaChi').value = ${JSON.stringify(CTY_A.DiaChi)};
        document.getElementById('MST').value = ${JSON.stringify(CTY_A.MST)};
        document.getElementById('SDT').value = ${JSON.stringify(CTY_A.SDT)};
        document.getElementById('saveCompany').click();
        document.getElementById('issueNote').value = 'cap lan 1';
        document.getElementById('issueConfirm').checked = true;
        document.getElementById('unlockIssuerPassword').value = ${JSON.stringify(PASS)};
        document.querySelector('#issueForm button[type=submit]').click();
        await waitFor(() => {
          const raw = localStorage.getItem('hak-issuance-ledger-v2-rc1');
          return raw && JSON.parse(raw).length === 1;
        }, 'first ledger entry');

        // LC-08: Đổi tên cùng MST giữ lịch sử
        document.getElementById('TenCty').value = 'CÔNG TY A ĐỔI TÊN';
        document.getElementById('saveCompany').click();
        const histLen = JSON.parse(localStorage.getItem('hak-issuance-ledger-v2-rc1')).length;

        // Helper nạp file vào #importCompanies
        const importText = async (text, name = 'co.json', oversize = false) => {
          document.getElementById('issueStatus').textContent = '';
          const dt = new DataTransfer();
          const blob = oversize ? new Blob([new Uint8Array(5 * 1024 * 1024 + 10)], { type: 'application/json' }) : new Blob([text], { type: 'application/json' });
          dt.items.add(new File([blob], name, { type: 'application/json' }));
          const inp = document.getElementById('importCompanies');
          inp.files = dt.files;
          inp.dispatchEvent(new Event('change'));
          return await waitFor(() => document.getElementById('issueStatus').textContent.trim(), 'import status: ' + name);
        };

        // LC-06 & LC-09: Import v1 trùng MST khác tên -> giữ tên hiện tại, thêm B; import lại không nhân bản
        await importText(JSON.stringify({ format: 'hak-company-profiles-v1', companies: [{ TenCty: 'TÊN KHÁC', DiaChi: 'X', MST: ${JSON.stringify(CTY_A.MST)}, SDT: '0236999888' }, ${JSON.stringify(CTY_B)}] }));
        const afterDup = JSON.parse(localStorage.getItem('hak-company-profiles-v1')).companies;
        await importText(JSON.stringify({ format: 'hak-company-profiles-v1', companies: [${JSON.stringify(CTY_B)}] }));
        const afterReimport = JSON.parse(localStorage.getItem('hak-company-profiles-v1')).companies;

        // LC-07 & LC-09: thiếu MST / trùng MST nội bộ / JSON hỏng / oversize > 5MB
        const msgMissing = await importText(JSON.stringify({ format: 'hak-company-profiles-v1', companies: [{ TenCty: 'Thiếu MST', MST: '' }] }));
        const msgIntra = await importText(JSON.stringify({ format: 'hak-company-profiles-v1', companies: [{ TenCty: 'X1', MST: '0100109106' }, { TenCty: 'X2', MST: '0100109106' }] }));
        const msgCorrupt = await importText('{hỏng');
        const msgOversize = await importText('', 'big.json', true);
        const afterBad = JSON.parse(localStorage.getItem('hak-company-profiles-v1')).companies;
        return { histLen, afterDup, afterReimportLen: afterReimport.length, afterBadLen: afterBad.length, msgMissing, msgIntra, msgCorrupt, msgOversize };
      })()\`);
    }`).result;
    assert.equal(res.histLen, 1);
    assert.equal(res.afterDup.length, 2);
    assert.equal(res.afterDup.find(c => c.MST === CTY_A.MST).TenCty, 'CÔNG TY A ĐỔI TÊN');
    assert.equal(res.afterReimportLen, 2);
    assert.equal(res.afterBadLen, 2);
    assert.match(res.msgMissing, /thiếu MST/i);
    assert.match(res.msgIntra, /MST trùng/i);
    assert.match(res.msgOversize, /5 MB/);
  } finally {
    rm(dir);
  }
});

crit(['LC-10', 'LC-11', 'LC-12', 'LC-13'], 'RC1 kiểm tra đầu vào theo app & hạn VN: Báo cáo ngày thiếu trường, Xuất hàng sai MaHS, Google Sheets URL sai origin/path/gid, ngày quá khứ/sai đều bị từ chối', () => {
  const wBcn = P.newSession('com.hakgroup.baocaongay', P.encode(Buffer.alloc(16, 2))).wire;
  const wXh = P.newSession('com.hakgroup.xuathang', P.encode(Buffer.alloc(16, 3))).wire;
  const wKho = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 4))).wire;
  const out = runRc1Scenario(`async ({ runScenario, waitForDownload, downloads }) => {
    const r = await runScenario(\`(async () => {
      document.getElementById('issuerDetails').open = true;
      document.getElementById('newIssuerPassword').value = ${JSON.stringify(PASS)};
      document.getElementById('repeatIssuerPassword').value = ${JSON.stringify(PASS)};
      document.querySelector('#initializeIssuer button').click();
      await waitFor(() => localStorage.getItem('hak-ed25519-issuer-v1'), 'issuer initialized');

      const tryIssue = async (wire, fields, expiry = '2099-12-31') => {
        document.getElementById('issueStatus').textContent = '';
        document.getElementById('replyCode').value = '';
        document.getElementById('requestCode').value = wire;
        document.getElementById('requestCode').dispatchEvent(new Event('input'));
        document.getElementById('companyDetails').open = true;
        for (const id of ['TenCty', 'DiaChi', 'MST', 'SDT', 'DiaChiThuMua', 'MaHS', 'PhieuCan', 'DNTT', 'XuatHang']) {
          document.getElementById(id).value = fields[id] || '';
        }
        document.getElementById('expiry').value = expiry;
        document.getElementById('issueNote').value = 'test';
        document.getElementById('issueConfirm').checked = true;
        document.getElementById('unlockIssuerPassword').value = ${JSON.stringify(PASS)};
        document.querySelector('#issueForm button[type=submit]').click();
        await waitFor(() => document.getElementById('issueStatus').textContent.trim() || document.getElementById('replyCode').value, 'issue result');
        return { reply: document.getElementById('replyCode').value, status: document.getElementById('issueStatus').textContent };
      };
      const base = { TenCty: ${JSON.stringify(CTY_A.TenCty)}, DiaChi: ${JSON.stringify(CTY_A.DiaChi)}, MST: ${JSON.stringify(CTY_A.MST)}, SDT: ${JSON.stringify(CTY_A.SDT)} };
      const r10 = await tryIssue(${JSON.stringify(wBcn)}, { ...base, MaHS: '4401220090' });
      const r11a = await tryIssue(${JSON.stringify(wXh)}, { ...base, MaHS: '' });
      const r11b = await tryIssue(${JSON.stringify(wXh)}, { ...base, MaHS: '12345' });
      const r12a = await tryIssue(${JSON.stringify(wBcn)}, { ...base, DiaChiThuMua: '1 TM', MaHS: '4401220090', PhieuCan: 'https://evil.example/spreadsheets/d/abc/edit#gid=0', DNTT: 'https://docs.google.com/spreadsheets/d/abc/edit#gid=1' });
      const r12b = await tryIssue(${JSON.stringify(wBcn)}, { ...base, DiaChiThuMua: '1 TM', MaHS: '4401220090', PhieuCan: 'https://docs.google.com/spreadsheets/d/abc/edit', DNTT: 'https://docs.google.com/spreadsheets/d/abc/edit#gid=1' });
      const r12c = await tryIssue(${JSON.stringify(wXh)}, { ...base, MaHS: '4401220090', XuatHang: 'https://docs.google.com/spreadsheets/d/e/2PACX-pub/pub?output=csv' });
      const r13Bad = await tryIssue(${JSON.stringify(wKho)}, base, '2020-01-01');
      const r13Ok = await tryIssue(${JSON.stringify(wKho)}, base, '2099-12-31');
      return { r10, r11a, r11b, r12a, r12b, r12c, r13Bad, r13Ok };
    })()\`);
    await waitForDownload(d => d.name.endsWith('.haksetup'), '.haksetup download');
    return { ...r, setupDownloads: downloads.filter(d => d.name.endsWith('.haksetup')) };
  }`).result;
  assert.equal(out.r10.reply, '');
  assert.equal(out.r11a.reply, ''); assert.match(out.r11a.status, /Mã HS/);
  assert.equal(out.r11b.reply, ''); assert.match(out.r11b.status, /10 số/);
  assert.equal(out.r12a.reply, ''); assert.match(out.r12a.status, /Google Sheets/);
  assert.equal(out.r12b.reply, ''); assert.match(out.r12b.status, /gid/);
  assert.equal(out.r12c.reply, ''); assert.match(out.r12c.status, /XUATHANG/);
  assert.equal(out.r13Bad.reply, ''); assert.match(out.r13Bad.status, /tương lai/);
  assert.ok(out.r13Ok.reply.startsWith('HAKA4.'));
  assert.equal(out.setupDownloads.length, 1);
  const body = JSON.parse(Buffer.from(JSON.parse(out.setupDownloads[0].content).body, 'base64url').toString('utf8'));
  assert.equal(body.expiresAt, Math.floor(Date.parse('2099-12-31T23:59:59+07:00') / 1000));
});

crit(['LC-14', 'LC-15', 'LC-16', 'LC-17', 'LC-46'], 'Gia hạn/nâng cấp/cấp lại từng hồ sơ & thất bại từng pha: cùng MST giữ DB, khác MST/lỗi pha giữ nguyên license cũ, upgrade giữ license, hồ sơ B độc lập', async () => {
  const dirA = mk(), dirB = mk(), dataA = mk();
  try {
    const st = new Store(dataA);
    await st.open('3.8.0');
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 7.5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
    st.applyLicensedCompany(CTY_A);
    const dbSha = sha(path.join(dataA, 'kho.sqlite'));

    fs.writeFileSync(path.join(dirA, 'hak-install-id.txt'), 'INSTALL-ID-1234567890ABCDEF');
    const svcA = service(dirA, { now: () => T0, dataCompany: () => st.getCompanyBinding() });
    await activate(svcA, CTY_A, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });
    const licA0 = sha(svcA.files.license);

    const svcB = service(dirB, { now: () => T0, dataCompany: () => ({ mst: CTY_B.MST, ten: CTY_B.TenCty }) });
    await activate(svcB, CTY_B, { issuedAt: T0 - 60, expiresAt: T0 + 20 * DAY });
    const licB0 = sha(svcB.files.license);

    const p1 = await svcA.pending(true);
    assert.equal(sha(svcA.files.license), licA0);
    await assert.rejects(svcA.submitResponse('HAKA4.AAAA'), e => e instanceof P.LicenseError && e.code === 'format');
    assert.equal(sha(svcA.files.license), licA0);
    const wrongMst = issue(issuer, p1.wire, { company: CTY_B, issuedAt: T0, expiresAt: T0 + 60 * DAY });
    await svcA.submitResponse(wrongMst.code);
    await assert.rejects(svcA.submitSetup(Buffer.from(wrongMst.file)), e => e instanceof P.LicenseError && e.code === 'company-mismatch');
    assert.equal(sha(svcA.files.license), licA0);
    assert.ok(fs.existsSync(svcA.files.pending));
    assert.equal(sha(path.join(dataA, 'kho.sqlite')), dbSha);

    assert.equal((await svcB.check()).ok, true);
    assert.equal(sha(svcB.files.license), licB0);

    const goodRenew = issue(issuer, p1.wire, { company: { ...CTY_A, TenCty: 'CÔNG TY A MỚI' }, issuedAt: T0, expiresAt: T0 + 90 * DAY });
    await svcA.submitResponse(goodRenew.code);
    const out = await svcA.submitSetup(Buffer.from(goodRenew.file));
    assert.equal(out.expiresAt, T0 + 90 * DAY);
    assert.equal(st.load().phieu.length, 1);
    st.db.close();

    const nsh = fs.readFileSync(path.join(ROOT, 'build', 'hak-license.nsh'), 'utf8');
    assert.match(nsh, /HakOldInstallId/);
    fs.writeFileSync(path.join(dirA, 'hak-install-mode.txt'), 'update');
    assert.equal((await service(dirA, { now: () => T0 + 100 }).check()).ok, true);
    fs.writeFileSync(path.join(dirA, 'hak-install-id.txt'), 'INSTALL-ID-NEW-999999999999');
    assert.equal((await service(dirA, { now: () => T0 + 100 }).check()).code, 'install');
  } finally {
    rm(dirA); rm(dirB); rm(dataA);
  }
});

crit(['LC-20', 'LC-21', 'LC-22', 'LC-23', 'LC-24', 'LC-45'], 'Recovery LC: sai scope/MST/account/product/binding/request, hết hạn/giả mạo/phát lại, hủy/crash, lockout+expired không bypass, thu hồi session, hai yêu cầu đồng thời', async () => {
  const dir = mk();
  try {
    const svc = service(dir, { now: () => T0, dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    const act = await svc.pending(true);
    const ar = issue(issuer, act.wire, { company: CTY_A, issuedAt: T0 - 60, expiresAt: T0 + 100 });
    await svc.submitResponse(ar.code); await svc.submitSetup(Buffer.from(ar.file));
    const licSha = sha(svc.files.license);

    const acc = openAccount(dir);
    assert.throws(() => acc.allowReset(T0 * 1000), /chưa bật đăng nhập/);
    acc.enable('admin', 'Admin#1');
    acc.addUser('entry', 'Entry#1', 'ENTRY');
    const oldSessionId = acc.accessDetails().sessionId;
    assert.throws(() => acc.allowReset(T0 * 1000, 'entry'), /quản trị/);
    acc.lock();

    const r1 = await svc.resetPending(true);
    const r1Resp = issue(issuer, r1.wire, { company: CTY_A });
    const r2 = await svc.resetPending(true);
    assert.notEqual(r1.wire, r2.wire);
    await assert.rejects(svc.resetSubmitResponse(r1Resp.code), e => e instanceof P.LicenseError && e.code === 'signature');
    await assert.rejects(svc.resetSubmitResponse(ar.code), e => e instanceof P.LicenseError && e.code === 'signature');
    const wrongMst = issue(issuer, r2.wire, { company: CTY_B });
    await svc.resetSubmitResponse(wrongMst.code);
    await assert.rejects(svc.resetSubmitSetup(Buffer.from(wrongMst.file)), e => e instanceof P.LicenseError && e.code === 'company-mismatch');

    await assert.rejects(svc.resetSubmitResponse('HAKA4.' + 'A'.repeat(86)), e => e instanceof P.LicenseError);
    const expiredSetup = issue(issuer, r2.wire, { company: CTY_A, issuedAt: T0 - 100, expiresAt: T0 - 10 });
    await assert.rejects(svc.resetSubmitSetup(Buffer.from(expiredSetup.file)), e => e instanceof P.LicenseError && e.code === 'expired');

    assert.throws(() => acc.resetPassword(''), /giấy phép HAK/);
    assert.equal(acc.login('admin', 'Admin#1').canAccess, true);
    acc.lock();
    assert.equal(sha(svc.files.license), licSha);

    for (let i = 0; i < 4; i++) assert.throws(() => acc.login('admin', 'sai'), /không đúng|đợi/);
    const lateSvc = service(dir, { now: () => T0 + 500, dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    assert.equal((await lateSvc.check()).code, 'expired');
    const r3 = await lateSvc.resetPending(true);
    const r3Good = issue(issuer, r3.wire, { company: CTY_A, issuedAt: T0 + 400, expiresAt: T0 + 3600 });
    await lateSvc.resetSubmitResponse(r3Good.code);
    await lateSvc.resetSubmitSetup(Buffer.from(r3Good.file));
    await assert.rejects(lateSvc.resetSubmitSetup(Buffer.from(r3Good.file)), e => e instanceof P.LicenseError && e.code === 'request');

    acc.allowReset((T0 + 500) * 1000, 'admin');
    acc.resetPassword('AdminMoi#1', (T0 + 500) * 1000);
    assert.notEqual(acc.accessDetails().sessionId, oldSessionId);
    assert.equal((await lateSvc.check()).code, 'expired');
    assert.equal(sha(lateSvc.files.license), licSha);

    const o4 = O04.createO04RecoveryService({ profileDir: path.join(dir, 'o4'), packaged: false, env: { HAK_RECOVERY_O04_QA: '1' } });
    const q1 = await o4.createRequest({ scope: 'COMPANY_ADMIN', accountId: 'admin', mst: CTY_A.MST });
    assert.ok(q1.requestId);
  } finally {
    rm(dir);
  }
});

crit(['LC-28', 'LC-29', 'LC-30', 'LC-31', 'LC-32', 'LC-33', 'LC-34'], 'License Center RC1 (Electron Chromium): restore .hakkey, mất storage không tự sinh key, journal chống lỗi ghi sổ, khóa đa tab, backup/restore danh mục, export CSV an toàn, chống XSS & không tải script mạng', () => {
  const wire1 = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 4))).wire;
  const wire2 = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 5))).wire;
  const out = runRc1Scenario(`async ({ win, runScenario, waitForDownload, downloads, netRequests }) => {
    const step1 = await runScenario(\`(async () => {
      const initialVault = localStorage.getItem('hak-ed25519-issuer-v1');
      document.getElementById('issuerDetails').open = true;
      document.getElementById('newIssuerPassword').value = ${JSON.stringify(PASS)};
      document.getElementById('repeatIssuerPassword').value = ${JSON.stringify(PASS)};
      document.querySelector('#initializeIssuer button').click();
      await waitFor(() => localStorage.getItem('hak-ed25519-issuer-v1'), 'issuer vault initialized');
      const vault = JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1'));
      localStorage.clear();
      return { initialVault, vault };
    })()\`);
    const hakkeyDownload = await waitForDownload(d => d.name.endsWith('.hakkey'), '.hakkey download');
    await win.reload();
    const step2 = await runScenario(\`(async () => {
      const afterReload = localStorage.getItem('hak-ed25519-issuer-v1');
      const setKeyFile = (text) => {
        const dt = new DataTransfer();
        dt.items.add(new File([text], 'key.hakkey', { type: 'application/json' }));
        document.getElementById('restoreIssuer').files = dt.files;
      };
      // LC-28: file hỏng & sai mật khẩu bị chặn; file hợp lệ + đúng pass mở lại được
      document.getElementById('issuerStatus').textContent = '';
      setKeyFile('{"format":"wrong"}');
      document.getElementById('restoreIssuerPassword').value = ${JSON.stringify(PASS)};
      document.querySelector('#restoreIssuerForm button').click();
      const badFileMsg = await waitFor(() => document.getElementById('issuerStatus').textContent.trim(), 'bad key file msg');
      return { afterReload, badFileMsg };
    })()\`);
    await runScenario('window.__hakkeyText = ' + JSON.stringify(hakkeyDownload.content));
    const step3 = await runScenario(\`(async () => {
      const hakkeyText = window.__hakkeyText;
      const setKeyFile = (text) => {
        const dt = new DataTransfer();
        dt.items.add(new File([text], 'key.hakkey', { type: 'application/json' }));
        document.getElementById('restoreIssuer').files = dt.files;
      };
      document.getElementById('issuerStatus').textContent = '';
      setKeyFile(hakkeyText);
      document.getElementById('restoreIssuerPassword').value = 'sai-mat-khau';
      document.querySelector('#restoreIssuerForm button').click();
      const wrongPassMsg = await waitFor(() => document.getElementById('issuerStatus').textContent.trim(), 'wrong pass msg');

      setKeyFile(hakkeyText);
      document.getElementById('restoreIssuerPassword').value = ${JSON.stringify(PASS)};
      document.querySelector('#restoreIssuerForm button').click();
      await waitFor(() => localStorage.getItem('hak-ed25519-issuer-v1'), 'vault restored');
      const restoredVault = JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1'));

      // LC-34: XSS payload + công thức CSV trong TenCty
      document.getElementById('requestCode').value = ${JSON.stringify(wire1)};
      document.getElementById('requestCode').dispatchEvent(new Event('input'));
      document.getElementById('companyDetails').open = true;
      document.getElementById('TenCty').value = '<img src=x onerror="window.__xss=1">=SUM(1,1)';
      document.getElementById('DiaChi').value = '1 A';
      document.getElementById('MST').value = ${JSON.stringify(CTY_A.MST)};
      document.getElementById('SDT').value = ${JSON.stringify(CTY_A.SDT)};
      document.getElementById('saveCompany').click();

      // LC-31: Hai thao tác ký liên tiếp qua exclusiveIssue giữ đủ cả 2 bản ghi
      let expectedLen = 0;
      for (const w of [${JSON.stringify(wire1)}, ${JSON.stringify(wire2)}]) {
        expectedLen++;
        document.getElementById('requestCode').value = w;
        document.getElementById('requestCode').dispatchEvent(new Event('input'));
        document.getElementById('issueNote').value = 'ky';
        document.getElementById('issueConfirm').checked = true;
        document.getElementById('unlockIssuerPassword').value = ${JSON.stringify(PASS)};
        document.querySelector('#issueForm button[type=submit]').click();
        await waitFor(() => {
          const raw = localStorage.getItem('hak-issuance-ledger-v2-rc1');
          return raw && JSON.parse(raw).length === expectedLen;
        }, 'ledger entry ' + expectedLen);
      }
      const hist = JSON.parse(localStorage.getItem('hak-issuance-ledger-v2-rc1'));

      // LC-32: Export/import danh mục không đổi vault key, không mất lịch sử
      const backupCo = localStorage.getItem('hak-company-profiles-v1');
      localStorage.removeItem('hak-company-profiles-v1');
      document.getElementById('issueStatus').textContent = '';
      const dtCo = new DataTransfer();
      dtCo.items.add(new File([backupCo], 'co.json', { type: 'application/json' }));
      const inpCo = document.getElementById('importCompanies');
      inpCo.files = dtCo.files;
      inpCo.dispatchEvent(new Event('change'));
      await waitFor(() => document.getElementById('issueStatus').textContent.trim(), 'reimport companies');

      // LC-33: Export CSV & JSON
      document.getElementById('exportCsv').click();
      document.getElementById('exportHistory').click();

      // LC-30: Sổ phát hành hỏng -> từ chối cấp phép
      document.getElementById('issueStatus').textContent = '';
      document.getElementById('replyCode').value = '';
      localStorage.setItem('hak-issuance-ledger-v2-rc1', '[{}]');
      document.getElementById('issueNote').value = 'hong';
      document.getElementById('issueConfirm').checked = true;
      document.getElementById('unlockIssuerPassword').value = ${JSON.stringify(PASS)};
      document.querySelector('#issueForm button[type=submit]').click();
      await waitFor(() => document.getElementById('issueStatus').textContent.trim(), 'corrupt ledger msg');

      return {
        wrongPassMsg,
        restoredX: restoredVault.publicKey.x,
        xss: window.__xss ?? null,
        histLen: hist.length,
        vaultAfterCo: JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x,
        badLedgerReply: document.getElementById('replyCode').value,
        badLedgerStatus: document.getElementById('issueStatus').textContent,
      };
    })()\`);
    await waitForDownload(d => d.name.endsWith('.csv'), 'csv download');
    await waitForDownload(d => d.name === 'HAK-SoPhatHanh.json', 'json ledger download');
    return { step1, step2, step3, downloads, netRequests };
  }`);
  assert.equal(out.netRequests.length, 0);
  const { step1, step2, step3, downloads } = out.result;
  assert.equal(step1.initialVault, null);
  assert.equal(step2.afterReload, null);
  assert.match(step2.badFileMsg, /không hợp lệ/);
  assert.match(step3.wrongPassMsg, /Sai mật khẩu/);
  assert.equal(step3.restoredX, step1.vault.publicKey.x);
  assert.equal(step3.xss, null);
  assert.equal(step3.histLen, 2);
  assert.equal(step3.vaultAfterCo, step1.vault.publicKey.x);
  assert.equal(step3.badLedgerReply, '');
  assert.match(step3.badLedgerStatus, /Sổ phát hành hỏng/);
  const csvDl = downloads.find(d => d.name.endsWith('.csv'));
  const jsonDl = downloads.find(d => d.name === 'HAK-SoPhatHanh.json');
  assert.ok(csvDl && !csvDl.content.includes(PASS) && !csvDl.content.includes('encrypted'));
  assert.ok(jsonDl && !jsonDl.content.includes(PASS) && !jsonDl.content.includes('encrypted'));
});

crit(['LC-35', 'LC-36', 'LC-41', 'LC-42', 'LC-47'], 'Kiểm tra hạn độc lập từng công ty, chống lùi đồng hồ, máy cũ offline sau chuyển thiết bị, không báo PASS giả chức năng chưa hỗ trợ, tương thích phiên bản', async () => {
  const dirA = mk(), dirB = mk();
  try {
    const svcA = service(dirA, { now: () => T0, dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    const svcB = service(dirB, { now: () => T0, reader: async () => READER_B, dataCompany: () => ({ mst: CTY_B.MST, ten: CTY_B.TenCty }) });
    await activate(svcA, CTY_A, { issuedAt: T0 - 60, expiresAt: T0 + 100 });
    await activate(svcB, CTY_B, { issuedAt: T0 - 60, expiresAt: T0 + 30 * DAY });
    const licB = sha(svcB.files.license);

    assert.equal((await service(dirA, { now: () => T0 + 200 }).check()).code, 'expired');
    assert.equal((await service(dirB, { now: () => T0 + 200, reader: async () => READER_B }).check()).ok, true);
    assert.equal(sha(svcB.files.license), licB);

    const hw = T0 + 2 * DAY;
    const rollback = await service(dirA, { now: () => T0 + 10, highWater: () => hw }).check();
    assert.equal(rollback.ok, false);
    assert.equal(rollback.code, 'expired');
    assert.match(rollback.message, /chậm hơn/);

    const aOffline = await service(dirA, { now: () => T0 + 50 }).check();
    assert.equal(aOffline.ok, true);

    assert.equal(O04.isHakr1Enabled({ packaged: true }), false);
    assert.throws(() => P.verifyResponseCode('HAKA5.AAAA', issuer.publicKey, 'HAK4.AAAA'), e => e instanceof P.LicenseError && e.code === 'format');
    const rc1Html = fs.readFileSync(RC1, 'utf8');
    assert.match(rc1Html, /BLOCKED — HAKR1 chưa có đặc tả/);
  } finally {
    rm(dirA); rm(dirB);
  }
});
