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
      const kit = await createSetup(wire, request, {}, now - 60, now + 86400, p.privateKey);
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
