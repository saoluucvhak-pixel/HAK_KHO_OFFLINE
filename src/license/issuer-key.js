'use strict';
// Khóa công khai cấp phép CHÍNH THỨC của HAK (Ed25519). File JWK được đóng gói cùng app (licensing/HAK-PublicKey.jwk)
// để app đọc khi chạy offline; mỗi lần dùng đều đối chiếu lại SHA-256 của 32 byte khóa với giá trị ghim bên dưới.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { decode, ed25519Key, LicenseError } = require('./protocol');

const PINNED_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a';
const OFFICIAL_URL = 'https://raw.githubusercontent.com/saoluucvhak-pixel/HAK_BAOCAONGAY/installer-v2.6.0-16.1/desktop-app/licensing/HAK-PublicKey.jwk';
const PRIVATE_FIELDS = ['d', 'k', 'p', 'q', 'dp', 'dq', 'qi'];

/** Kiểm tra JWK: OKP/Ed25519, có x giải ra đúng 32 byte, KHÔNG có trường khóa riêng, SHA-256(32 byte) khớp giá trị ghim. */
function validateIssuerJwk(jwk, expectedSha256 = PINNED_SHA256) {
  if (!jwk || typeof jwk !== 'object' || Array.isArray(jwk)) throw new LicenseError('key', 'Khóa công khai HAK không phải JWK hợp lệ.');
  for (const f of PRIVATE_FIELDS) if (f in jwk) throw new LicenseError('key', `File khóa HAK chứa trường khóa riêng "${f}": từ chối.`);
  if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || typeof jwk.x !== 'string') throw new LicenseError('key', 'Khóa công khai HAK phải là OKP / Ed25519 và có trường x.');
  let raw;
  try { raw = decode(jwk.x, 32); } catch (e) { throw new LicenseError('key', 'Trường x của khóa HAK không giải ra đúng 32 byte.'); }
  const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
  if (sha256 !== expectedSha256) throw new LicenseError('key', `SHA-256 của khóa HAK (${sha256}) không khớp giá trị chính thức (${expectedSha256}).`);
  return { x: jwk.x, sha256 };
}

/** Đọc khóa đóng gói kèm app. dir = thư mục chứa HAK-PublicKey.jwk. Trả KeyObject Ed25519 để xác minh. */
function loadBundledIssuerKey(dir) {
  const file = path.join(dir, 'HAK-PublicKey.jwk');
  let jwk;
  try { jwk = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new LicenseError('key', `Không đọc được khóa công khai HAK đi kèm (${file}).`); }
  return ed25519Key(validateIssuerJwk(jwk).x);
}

module.exports = { PINNED_SHA256, OFFICIAL_URL, validateIssuerJwk, loadBundledIssuerKey };
