'use strict';
// Bằng chứng RC-57, LC-39, LC-04: License Center V2.0 RC1 (HTML thật, Chrome + Web Crypto) <-> verifier/dịch vụ license KHO thật. Khóa QA do chính trang RC1 tạo trong phiên thử.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');
const L = require('../../src/license');

const ROOT = path.join(__dirname, '..', '..');
const RC1 = path.join(ROOT, 'docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html');
const PASS = 'mat-khau-thu-nghiem-12';
const CTY = { TenCty: 'CTY A', DiaChi: '1 A', MST: '0401447476', SDT: '0236111222' };
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lc-rc1-'));

async function openIssuer(browser) {
  const ctx = await browser.newContext({ acceptDownloads: true }); const page = await ctx.newPage();
  await page.goto('file://' + RC1);
  await page.click('#issuerDetails summary');
  await page.fill('#newIssuerPassword', PASS); await page.fill('#repeatIssuerPassword', PASS);
  await Promise.all([page.waitForEvent('download'), page.click('#initializeIssuer button')]);
  const vault = await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v && v.publicKey && v.encrypted) return v; } catch (e) { /* bỏ qua */ } } return null; });
  assert.ok(vault && vault.publicKey.x, 'RC1 tạo khóa phát hành');
  return { page, x: vault.publicKey.x };
}
async function issueVia(page, wire) {
  await page.fill('#requestCode', wire);
  await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
  await page.fill('#TenCty', CTY.TenCty); await page.fill('#DiaChi', CTY.DiaChi); await page.fill('#MST', CTY.MST); await page.fill('#SDT', CTY.SDT);
  await page.fill('#issueNote', 'kiem thu'); await page.check('#issueConfirm'); await page.fill('#unlockIssuerPassword', PASS);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type=submit]')]);
  const file = fs.readFileSync(await dl.path());
  return { file, code: await page.inputValue('#replyCode') };
}

crit(['RC-57', 'LC-39'], 'E2E: RC1 (Chrome thật) cấp phép cho yêu cầu của dịch vụ KHO thật -> kích hoạt đạt bằng khóa test; yêu cầu reset được cấp riêng, phản hồi kích hoạt không dùng cho reset', async () => {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome' }); const dir = mk();
  try {
    const { page, x } = await openIssuer(browser);
    const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x }));
    const svc = L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, dataCompany: () => ({ mst: CTY.MST, ten: CTY.TenCty }) });
    const act = await svc.pending(true);
    const a = await issueVia(page, act.wire);
    assert.ok(a.code.startsWith('HAKA4.'));
    await svc.submitResponse(a.code); await svc.submitSetup(a.file);
    const v = await svc.check(); assert.equal(v.ok, true, JSON.stringify(v));
    // reset tách biệt khỏi kích hoạt
    const rs = await svc.resetPending(true); assert.notEqual(rs.wire, act.wire);
    await assert.rejects(svc.resetSubmitResponse(a.code), e => e instanceof P.LicenseError && e.code === 'signature');
    const r = await issueVia(page, rs.wire);
    await svc.resetSubmitResponse(r.code); const out = await svc.resetSubmitSetup(r.file); assert.ok(out.ok);
    assert.equal((await svc.check()).ok, true, 'license kích hoạt không bị đổi bởi reset');
  } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

crit('LC-04', 'RC1 không ký cho product ngoài danh mục: không tạo file/mã phản hồi', async () => {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page } = await openIssuer(browser);
    const bad = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 3))).wire;
    const r = JSON.parse(Buffer.from(bad.slice(5), 'base64url'));
    const foreign = 'HAK4.' + Buffer.from(JSON.stringify({ ...r, product: 'com.evil.app' })).toString('base64url');
    await page.fill('#requestCode', foreign);
    await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
    await page.fill('#TenCty', CTY.TenCty); await page.fill('#DiaChi', CTY.DiaChi); await page.fill('#MST', CTY.MST);
    await page.fill('#issueNote', 'kiem thu'); await page.check('#issueConfirm'); await page.fill('#unlockIssuerPassword', PASS);
    let downloaded = false; page.on('download', () => { downloaded = true; });
    await page.click('#issueForm button[type=submit]'); await page.waitForTimeout(800);
    assert.equal(downloaded, false, 'không tải file cấp phép');
    assert.equal(await page.inputValue('#replyCode'), '', 'không có mã phản hồi');
    assert.match(await page.textContent('#issueStatus'), /\S/, 'có thông báo từ chối');
    const ledger = await page.evaluate(() => localStorage.getItem('hak-issuance-ledger-v2-rc1'));
    assert.ok(!ledger || !ledger.includes('com.evil.app'), 'sổ phát hành không ghi lần cấp');
  } finally { await browser.close(); }
});
