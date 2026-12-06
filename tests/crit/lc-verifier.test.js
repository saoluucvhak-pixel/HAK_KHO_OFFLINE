'use strict';
// Bằng chứng LC-01, LC-02, LC-03 và RC-55: golden fixture HAK V4 (HAK4/HAKA4/.haksetup) + từ chối sai chữ ký/encoding/key/nonce/size/product/machine/request.
// Golden được sinh MỘT LẦN bởi chính tests/fixtures/HAK-CapPhep.html (bên cấp phép độc lập, Web Crypto trong Chrome) với khóa tất định
// (Ed25519 seed 01..20, X25519 d=A0..BF, máy uxgNH0ZaP9nj8eVXqGa1_g); ở đây verifier Node hiện tại phải vẫn chấp nhận nguyên văn.
const assert = require('node:assert/strict');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');

const GOLDEN = {
  "issuerX": "ebVWLo_mVPlAeLES6KmLp5AfhTrmlb7X4OORC60ElmQ",
  "sessionSecret": "oKGio6SlpqeoqaqrrK2ur7CxsrO0tba3uLm6u7y9vr8",
  "wire": "HAK4.eyJwcm9kdWN0IjoiY29tLmhha2dyb3VwLmtob2RhbWtlbyIsIm1hY2hpbmUiOiJ1eGdOSDBaYVA5bmo4ZVZYcUdhMV9nIiwibm9uY2UiOiJXbHBhV2xwYVdscGFXbHBhV2xwYVdnIiwia2V5IjoiWUZweVhTcEszLTZ4b3A0WDdkWWh3YmRaUHVqTnZFU3NiRXEyNHZnRjBqdyJ9",
  "reply": "HAKA4.C5mquCZZ-l1ypC9UPeB-bS5TQo-WfaeBPmcopwe_GSmwbc7LiWfdwlFubJaUvQuzvsGzFKKDCGeIqkt5aMIKCA",
  "setupFile": "{\"format\":\"haksetup-ed25519-v4\",\"body\":\"eyJyZXF1ZXN0IjoiSEFLNC5leUp3Y205a2RXTjBJam9pWTI5dExtaGhhMmR5YjNWd0xtdG9iMlJoYld0bGJ5SXNJbTFoWTJocGJtVWlPaUoxZUdkT1NEQmFZVkE1Ym1vNFpWWlljVWRoTVY5bklpd2libTl1WTJVaU9pSlhiSEJoVjJ4d1lWZHNjR0ZYYkhCaFYyeHdZVmRuSWl3aWEyVjVJam9pV1Vad2VWaFRjRXN6TFRaNGIzQTBXRGRrV1doM1ltUmFVSFZxVG5aRlUzTmlSWEV5TkhablJqQnFkeUo5IiwiaXNzdWVkQXQiOjE3OTYwMDAwMDAsImV4cGlyZXNBdCI6NDEwMjQ0NDc5OSwiZXBoZW1lcmFsIjoiaXpMdFNucVhXaWFJcWRTS2tTa3k1RHM1YnBzTk5YeWpKZGhIR3lramJsYyIsIml2IjoiT1FVNHFHb25IMG9odE9YQyIsImNpcGhlcnRleHQiOiJmcldlMmxLeWhOLTRUcmFDa05fTTNCS2lvLXpUUWJ1c05sbnp2N2NjaHhvZVYtQ3FHLXRiVEVjckdOSUdueGlMeENydUFNS0ktbnNVOERhRF9GSENLcjdvNkRVUVNVS1hYN2h6Uk1zTjVYX0hDdVNCaFBSRmFleVZtQnNXWVVhVE14T01xMnZFZmRQX2ViWHZhcHUxRzZ0a21Tc1IzRVhMTFBVeGdjc0Ywb1c1Ymt6by1IT0hVZjYtMnhvampqUmsyREVJaHJ6MGRSWWxJc2hmMVJDeDUtdlV0YURhVjE5RmtTV01fSlk1Z2w4M0RiWHFTeG9odkhVIn0\",\"signature\":\"PW-1fsEaaGDgLVt34asq2d5DMtYm3spCni-nkjZ1ahR7csKfIG1-sEq_bimB_2UsA1AZ-gaIZiq6WB377ztDDw\"}"
};
const PRODUCT = 'com.hakgroup.khodamkeo', MACHINE = 'uxgNH0ZaP9nj8eVXqGa1_g', NOW = 1796100000;
const key = P.ed25519Key(GOLDEN.issuerX);
const session = { wire: GOLDEN.wire, secret: GOLDEN.sessionSecret };
const code = (fn, c) => assert.throws(fn, e => e instanceof P.LicenseError && e.code === c, 'cần lỗi "' + c + '"');
const mutateB64 = s => s.slice(0, -2) + (s.slice(-2) === 'AA' ? 'BB' : 'AA');

crit(['LC-01', 'RC-55'], 'Golden V4 từ bên cấp phép độc lập: HAK4 đọc được, HAKA4 và .haksetup xác minh đúng chữ ký, giải mã đúng công ty (MST canonical giữ đuôi -001)', () => {
  const req = P.readRequest(GOLDEN.wire);
  assert.equal(req.product, PRODUCT); assert.equal(req.machine, MACHINE);
  assert.equal(P.verifyResponseCode(GOLDEN.reply, key, GOLDEN.wire), GOLDEN.reply);
  const out = P.openSetup(Buffer.from(GOLDEN.setupFile), { issuerKey: key, session, product: PRODUCT, machine: MACHINE, now: NOW });
  assert.equal(out.issuedAt, 1796000000); assert.equal(out.expiresAt, 4102444799);
  assert.equal(out.company.TenCty, 'CÔNG TY GOLDEN V4'); assert.equal(out.company.MST, '0401447476-001');
  assert.equal(out.company.NhaMay, 'Nhà máy G');
  assert.equal(JSON.parse(GOLDEN.setupFile).format, 'haksetup-ed25519-v4');
  assert.ok(GOLDEN.reply.startsWith('HAKA4.') && GOLDEN.wire.startsWith('HAK4.'));
});

crit('LC-02', 'Sai chữ ký, encoding, key, nonce, kích thước: HAKA4/.haksetup/HAK4 bị từ chối với mã lỗi đúng', () => {
  const env = JSON.parse(GOLDEN.setupFile);
  const open = file => P.openSetup(Buffer.from(file), { issuerKey: key, session, product: PRODUCT, machine: MACHINE, now: NOW });
  // chữ ký
  code(() => P.verifyResponseCode(mutateB64(GOLDEN.reply), key, GOLDEN.wire), 'signature');
  code(() => open(JSON.stringify({ ...env, signature: mutateB64(env.signature) })), 'signature');
  code(() => open(JSON.stringify({ ...env, body: mutateB64(env.body) })), 'signature');
  // sai khóa phát hành
  const other = require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x;
  code(() => P.verifyResponseCode(GOLDEN.reply, P.ed25519Key(other), GOLDEN.wire), 'signature');
  code(() => P.openSetup(Buffer.from(GOLDEN.setupFile), { issuerKey: P.ed25519Key(other), session, product: PRODUCT, machine: MACHINE, now: NOW }), 'signature');
  // encoding / định dạng
  assert.throws(() => P.verifyResponseCode('HAKA4.!!!', key, GOLDEN.wire), e => e instanceof P.LicenseError);
  code(() => P.verifyResponseCode('HAKA3.' + GOLDEN.reply.slice(6), key, GOLDEN.wire), 'format');
  code(() => open(JSON.stringify({ ...env, format: 'haksetup-ed25519-v3' })), 'format');
  code(() => open('không phải json'), 'format');
  code(() => open(''), 'format');
  // size
  code(() => open(Buffer.alloc(65537, 0x20)), 'format');
  code(() => P.readRequest('HAK4.' + 'A'.repeat(1100)), 'format');
  // nonce / key sai độ dài trong HAK4
  const r = JSON.parse(Buffer.from(GOLDEN.wire.slice(5), 'base64url'));
  const mk = o => 'HAK4.' + Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.throws(() => P.readRequest(mk({ ...r, nonce: 'AAAA' })), e => e instanceof P.LicenseError);
  assert.throws(() => P.readRequest(mk({ ...r, key: 'AAAA' })), e => e instanceof P.LicenseError);
  // setup thuộc phiên khác (secret sai) không giải mã được
  const badSecret = Buffer.alloc(32, 7).toString('base64url');
  assert.throws(() => P.openSetup(Buffer.from(GOLDEN.setupFile), { issuerKey: key, session: { wire: GOLDEN.wire, secret: badSecret }, product: PRODUCT, machine: MACHINE, now: NOW }), e => e instanceof P.LicenseError);
});

crit('LC-03', 'Sai product / machine / request: .haksetup không kích hoạt (identity/request/product); hết hạn hoặc chưa hiệu lực cũng bị chặn', () => {
  const open = (o = {}) => P.openSetup(Buffer.from(GOLDEN.setupFile), { issuerKey: key, session, product: PRODUCT, machine: MACHINE, now: NOW, ...o });
  code(() => open({ product: 'com.hakgroup.khac' }), 'identity');
  code(() => open({ machine: P.encode(Buffer.alloc(16, 1)) }), 'identity');
  const r = JSON.parse(Buffer.from(GOLDEN.wire.slice(5), 'base64url'));
  const other = 'HAK4.' + Buffer.from(JSON.stringify({ ...r, nonce: P.encode(Buffer.alloc(16, 9)) })).toString('base64url');
  code(() => open({ session: { wire: other, secret: GOLDEN.sessionSecret } }), 'request');
  code(() => P.verifyResponseCode(GOLDEN.reply, key, other), 'signature');
  code(() => open({ now: 1795999999 }), 'expired');
  code(() => open({ now: 4102444799 }), 'expired');
  assert.throws(() => P.readRequest('HAK4.' + Buffer.from(JSON.stringify({ ...r, product: 'khong-hop-le' })).toString('base64url')), e => e instanceof P.LicenseError && e.code === 'product');
});
