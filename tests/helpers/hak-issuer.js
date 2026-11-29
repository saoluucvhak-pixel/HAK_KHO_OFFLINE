'use strict';
// Bên cấp phép GIẢ LẬP (khóa QA riêng) làm đúng như HAK-CapPhep.html: dùng để kiểm thử app mà không cần khóa HAK thật.
const crypto = require('crypto');
const enc = b => Buffer.from(b).toString('base64url');

function makeIssuer() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const jwk = publicKey.export({ format: 'jwk' });
  return { privateKey, publicKey, jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x } };
}
const sign = (issuer, text) => enc(crypto.sign(null, Buffer.from(text, 'utf8'), issuer.privateKey));

/** Cấp phép cho một mã yêu cầu: trả {code: "HAKA4.…", file: văn bản .haksetup}. Tuỳ chọn để tạo các phản hồi sai. */
function issue(issuer, wire, { issuedAt = Math.floor(Date.now() / 1000) - 60, expiresAt = Math.floor(Date.now() / 1000) + 86400 * 30, company = { TenCty: 'CÔNG TY TNHH THỬ NGHIỆM', DiaChi: '1 Đường Thử, Đà Nẵng', MST: '0401447476', SDT: '0236 000 000' }, aad } = {}) {
  const request = JSON.parse(Buffer.from(wire.slice(5), 'base64url').toString('utf8'));
  const eph = crypto.generateKeyPairSync('x25519');
  const recipient = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: request.key }, format: 'jwk' });
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: recipient });
  const context = Buffer.from(wire, 'utf8');
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, context, 'hak-company-v4', 32));
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(aad ? Buffer.from(aad) : context);
  const ciphertext = Buffer.concat([c.update(JSON.stringify(company), 'utf8'), c.final(), c.getAuthTag()]);
  const body = enc(Buffer.from(JSON.stringify({ request: wire, issuedAt, expiresAt, ephemeral: eph.publicKey.export({ format: 'jwk' }).x, iv: enc(iv), ciphertext: enc(ciphertext) }), 'utf8'));
  const file = JSON.stringify({ format: 'haksetup-ed25519-v4', body, signature: sign(issuer, 'hak-setup-v4\n' + body) });
  return { code: 'HAKA4.' + sign(issuer, 'hak-unlock-v4\n' + wire), file };
}
module.exports = { makeIssuer, issue, enc, sign };
