'use strict';
// Đối chiếu với CHÍNH HAK-CapPhep.html (bản trong tests/fixtures): chạy hàm createSetup + ký mã phản hồi của trang đó
// bằng khóa QA, rồi để app nhận. Bỏ qua nếu máy không có trình duyệt hỗ trợ Ed25519/X25519 của WebCrypto.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require('../src/license/protocol');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* không có playwright */ }

test('Phản hồi do HAK-CapPhep.html thật tạo ra được app nhận; sai máy / sai app bị từ chối', { skip: !chromium && 'không có playwright' }, async t => {
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return t.skip('không mở được trình duyệt: ' + e.message.split('\n')[0]); }
  try {
    const page = await browser.newPage();
    await page.goto('file://' + path.join(__dirname, 'fixtures', 'HAK-CapPhep.html'));
    const supported = await page.evaluate(async () => { try { await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); await crypto.subtle.generateKey('X25519', true, ['deriveBits']); return true; } catch (e) { return false; } });
    if (!supported) return t.skip('trình duyệt không hỗ trợ Ed25519/X25519 trong WebCrypto');
    const machine = P.encode(Buffer.alloc(16, 9));
    const make = product => P.newSession(product, machine);
    const issueWithPage = (wire, expiresAt) => page.evaluate(async ([wire, expiresAt]) => {
      const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
      const request = parseRequest(wire); // hàm của chính trang HAK
      const issuedAt = Math.floor(Date.now() / 1000) - 60;
      const kit = await createSetup(wire, request, {}, issuedAt, expiresAt, pair.privateKey);
      const reply = 'HAKA4.' + toBase64Url(await crypto.subtle.sign('Ed25519', pair.privateKey, new TextEncoder().encode('hak-unlock-v4\n' + wire)));
      return { kit: JSON.stringify(kit), reply, x: (await crypto.subtle.exportKey('jwk', pair.publicKey)).x };
    }, [wire, expiresAt]);
    const now = Math.floor(Date.now() / 1000);
    const s = make('com.hakgroup.khodamkeo');
    const out = await issueWithPage(s.wire, now + 86400);
    const key = P.ed25519Key(out.x);
    assert.equal(P.verifyResponseCode(out.reply, key, s.wire), out.reply);
    const res = P.openSetup(out.kit, { issuerKey: key, session: s, product: 'com.hakgroup.khodamkeo', machine, now });
    assert.equal(res.expiresAt, now + 86400);
    assert.throws(() => P.openSetup(out.kit, { issuerKey: key, session: s, product: 'com.hakgroup.khodamkeo', machine: P.encode(Buffer.alloc(16, 1)), now }), e => e.code === 'identity');
    assert.throws(() => P.openSetup(out.kit, { issuerKey: key, session: s, product: 'com.hakgroup.baocaongay', machine, now }), e => e.code === 'identity');
    assert.throws(() => P.openSetup(out.kit, { issuerKey: key, session: s, product: 'com.hakgroup.khodamkeo', machine, now: now + 90000 }), e => e.code === 'expired');
  } finally { await browser.close(); }
});

test('Khôi phục mật khẩu: yêu cầu HAK4 của app → HAK-CapPhep.html thật cấp mã + file → app nhận một lần; phản hồi của yêu cầu kích hoạt không dùng được', { skip: !chromium && 'không có playwright' }, async t => {
  const fs = require('fs'), os = require('os');
  const L = require('../src/license');
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return t.skip('không mở được trình duyệt: ' + e.message.split('\n')[0]); }
  try {
    const page = await browser.newPage();
    await page.goto('file://' + path.join(__dirname, 'fixtures', 'HAK-CapPhep.html'));
    const supported = await page.evaluate(async () => { try { await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); await crypto.subtle.generateKey('X25519', true, ['deriveBits']); return true; } catch (e) { return false; } });
    if (!supported) return t.skip('trình duyệt không hỗ trợ Ed25519/X25519 trong WebCrypto');
    const pair = await page.evaluateHandle(() => crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']));
    const x = await page.evaluate(async p => (await crypto.subtle.exportKey('jwk', p.publicKey)).x, pair);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-reset-real-')), keyFile = path.join(dir, 'qa.jwk');
    fs.writeFileSync(keyFile, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x }));
    const svc = L.createService({ dir: path.join(dir, 'license'), appRoot: path.join(__dirname, '..'), packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => ({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' }) });
    const issue = (wire) => page.evaluate(async ([wire, p]) => {
      const request = parseRequest(wire); // hàm của chính trang HAK
      const now = Math.floor(Date.now() / 1000);
      const kit = await createSetup(wire, request, { TenCty: 'CÔNG TY THỬ', DiaChi: 'Đà Nẵng', MST: '0401447476', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '' }, now - 60, now + 86400, p.privateKey);
      return { kit: JSON.stringify(kit), reply: 'HAKA4.' + toBase64Url(await crypto.subtle.sign('Ed25519', p.privateKey, new TextEncoder().encode('hak-unlock-v4\n' + wire))) };
    }, [wire, pair]);
    const act = await svc.pending(); const actOut = await issue(act.wire);       // phản hồi của LẦN KÍCH HOẠT
    const req = await svc.resetPending(true); const out = await issue(req.wire); // phản hồi của yêu cầu KHÔI PHỤC
    await assert.rejects(svc.resetSubmitResponse(actOut.reply), e => e instanceof P.LicenseError && e.code === 'signature');
    await svc.resetSubmitResponse(out.reply);
    const r = await svc.resetSubmitSetup(Buffer.from(out.kit));
    assert.ok(r.ok && r.expiresAt > Math.floor(Date.now() / 1000));
    assert.equal(fs.existsSync(svc.files.reset), false, 'yêu cầu bị hủy sau khi dùng');
    await assert.rejects(svc.resetSubmitSetup(Buffer.from(out.kit)), e => e.code === 'request');
  } finally { await browser.close(); }
});

test('HAK-CapPhep.html (bản có thông tin công ty cho Kho dăm keo): bắt buộc tên công ty + mã số thuế đúng định dạng; file cấp ra mang đúng công ty và app đọc được', { skip: !chromium && 'không có playwright' }, async t => {
  const fs = require('fs'), os = require('os');
  const L = require('../src/license');
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return t.skip('không mở được trình duyệt: ' + e.message.split('\n')[0]); }
  try {
    const ctx = await browser.newContext({ acceptDownloads: true }), page = await ctx.newPage();
    await page.goto('file://' + path.join(__dirname, 'fixtures', 'HAK-CapPhep.html'));
    const supported = await page.evaluate(async () => { try { await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); await crypto.subtle.generateKey('X25519', true, ['deriveBits']); return true; } catch (e) { return false; } });
    if (!supported) return t.skip('trình duyệt không hỗ trợ Ed25519/X25519 trong WebCrypto');
    await page.click('#issuerDetails summary');
    await page.fill('#newIssuerPassword', 'mat-khau-thu-nghiem-12'); await page.fill('#repeatIssuerPassword', 'mat-khau-thu-nghiem-12');
    await page.click('#initializeIssuer button');
    await page.waitForFunction(() => document.querySelector('#issuerStatus').textContent.includes('đã mở'));
    const jwk = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-cty-real-')), keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(jwk));
    const svc = L.createService({ dir: path.join(dir, 'license'), appRoot: path.join(__dirname, '..'), packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => ({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' }) });
    const wire = (await svc.pending()).wire;
    await page.fill('#requestCode', wire);
    assert.equal(await page.isHidden('#companyDetails'), false, 'Kho dăm keo hiện phần thông tin công ty');
    await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
    // 1) thiếu công ty → công cụ từ chối
    await page.click('#issueForm button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('#issueStatus').classList.contains('error'));
    assert.match(await page.textContent('#issueStatus'), /Nhập tên công ty/i);
    // 2) mã số thuế sai định dạng → từ chối
    await page.fill('#TenCty', 'CÔNG TY HAK'); await page.fill('#DiaChi', '1 Đường A, Đà Nẵng'); await page.fill('#SDT', '0236 111 222'); await page.fill('#MST', '12345');
    await page.click('#issueForm button[type="submit"]');
    await page.waitForFunction(() => /mã số thuế/i.test(document.querySelector('#issueStatus').textContent));
    // 3) đủ thông tin → cấp; app đọc đúng công ty
    await page.fill('#MST', '0401447476001'); // 13 số liền: công cụ chuẩn hóa thành 0401447476-001
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type="submit"]')]);
    assert.match(dl.suggestedFilename(), /^HAK-CaiDat_0401447476-001_\d{8}\.haksetup$/, 'tên file chứa MST và ngày cấp');
    const file = fs.readFileSync(await dl.path()); const code = await page.inputValue('#replyCode');
    await svc.submitResponse(code);
    const out = await svc.submitSetup(file);
    assert.equal(out.company.TenCty, 'CÔNG TY HAK'); assert.equal(out.company.MST, '0401447476-001', 'MST 13 số được chuẩn hóa có gạch nối chi nhánh'); assert.equal(out.company.DiaChi, '1 Đường A, Đà Nẵng'); assert.equal(out.company.SDT, '0236 111 222');
    assert.ok((await svc.check()).ok);
  } finally { await browser.close(); }
});

test('HAK-CapPhep.html: danh sách công ty khóa theo MST; nhật ký cấp phép hiện khác biệt so với lần cấp trước', { skip: !chromium && 'không có playwright' }, async t => {
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return t.skip('không mở được trình duyệt: ' + e.message.split('\n')[0]); }
  try {
    const ctx = await browser.newContext({ acceptDownloads: true }), page = await ctx.newPage();
    const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
    await page.goto('file://' + path.join(__dirname, 'fixtures', 'HAK-CapPhep.html'));
    const supported = await page.evaluate(async () => { try { await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); await crypto.subtle.generateKey('X25519', true, ['deriveBits']); return true; } catch (e) { return false; } });
    if (!supported) return t.skip('trình duyệt không hỗ trợ Ed25519/X25519 trong WebCrypto');
    await page.click('#issuerDetails summary');
    await page.fill('#newIssuerPassword', 'mat-khau-thu-nghiem-12'); await page.fill('#repeatIssuerPassword', 'mat-khau-thu-nghiem-12');
    await page.click('#initializeIssuer button');
    await page.waitForFunction(() => document.querySelector('#issuerStatus').textContent.includes('đã mở'));
    const fill = async (o) => { for (const [k, v] of Object.entries(o)) await page.fill('#' + k, v); };
    const base = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111 222' };
    await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
    // 1) lưu công ty; đổi tên nhưng cùng MST → hỏi và CẬP NHẬT bản cũ (không tạo bản thứ hai)
    await fill(base); await page.click('#saveCompany');
    await fill({ TenCty: 'CÔNG TY A (đổi tên)' }); await page.selectOption('#savedCompany', ''); await fill({ TenCty: 'CÔNG TY A (đổi tên)', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111 222' });
    await page.click('#saveCompany');
    assert.equal(dialogs.length, 1, 'cùng MST khác bản đang sửa → hỏi xác nhận'); assert.match(dialogs[0], /0401447476/);
    assert.equal(await page.locator('#savedCompany option').count(), 2, 'chỉ còn 1 công ty (+ dòng "Chọn công ty")');
    assert.equal(await page.locator('#savedCompany option').nth(1).getAttribute('value'), 'mst:0401447476');
    // 2) khác tên, KHÁC MST → được phép lưu (không còn khóa theo tên)
    await page.selectOption('#savedCompany', ''); await fill({ TenCty: 'CÔNG TY A (đổi tên)', DiaChi: '2 Đường B', MST: '0301234567', SDT: '0236 333 444' });
    await page.click('#saveCompany');
    assert.equal(await page.locator('#savedCompany option').count(), 3);
    assert.match(await page.textContent('#issueStatus'), /cùng tên nhưng khác mã số thuế/);
    // 3) cấp hai lần cho cùng MST, lần hai đổi địa chỉ → khung tóm tắt nêu đúng trường khác; nhật ký có 2 dòng
    const wire = P.newSession('com.hakgroup.khodamkeo', P.encode(Buffer.alloc(16, 7))).wire;
    await page.fill('#requestCode', wire);
    await fill({ TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111 222' });
    assert.match(await page.textContent('#issuePreview'), /Chưa có lần cấp nào/);
    await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type="submit"]')]);
    await page.waitForFunction(() => document.querySelectorAll('#logList tbody tr').length === 1);
    await fill({ DiaChi: '9 Đường Mới' });
    const preview = await page.textContent('#issuePreview');
    assert.match(preview, /Khác lần cấp trước \(1 trường\)/); assert.match(preview, /Địa chỉ: 1 Đường A → 9 Đường Mới/);
    await Promise.all([page.waitForEvent('download'), page.click('#issueForm button[type="submit"]')]);
    await page.waitForFunction(() => document.querySelectorAll('#logList tbody tr').length === 2);
    // 4) nhật ký tải về / nạp lại không nhân đôi
    await page.evaluate(() => { document.getElementById('logDetails').open = true; });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportLog')]);
    const logFile = await dl.path();
    await page.setInputFiles('#importLog', logFile);
    await page.waitForFunction(() => /Đã thêm 0 dòng/.test(document.querySelector('#issueStatus').textContent));
    assert.equal(await page.locator('#logList tbody tr').count(), 2);
  } finally { await browser.close(); }
});
