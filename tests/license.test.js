'use strict';
// Kiểm thử cấp phép HAK: nhận phản hồi đúng; từ chối sai app, sai máy, sai lần cài, hết hạn, bị sửa; khóa công khai chính thức.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const P = require('../src/license/protocol');
const K = require('../src/license/issuer-key');
const D = require('../src/license/device');
const L = require('../src/license');
const { makeIssuer, issue, sign } = require('./helpers/hak-issuer');

const ROOT = path.join(__dirname, '..');
const NOW = Math.floor(Date.now() / 1000);
const MACHINE = D.fingerprintFrom({ machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' });
const OTHER_MACHINE = D.fingerprintFrom({ machineGuid: 'FFFFFFFF-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-002' });
const issuer = makeIssuer();
const issuerKey = P.ed25519Key(issuer.jwk.x);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lic-'));
const expectCode = (fn, code) => assert.throws(fn, e => e instanceof P.LicenseError && e.code === code, `cần lỗi "${code}"`);
const ctx = (session, over = {}) => ({ issuerKey, session, product: L.PRODUCT, machine: MACHINE, now: NOW, ...over });
function fresh(over = {}) {
  const s = P.newSession(L.PRODUCT, MACHINE);
  const r = issue(issuer, s.wire, over);
  return { s, r };
}

test('Mã cấp phép: đúng dạng com.hakgroup.<tên> và khớp quy tắc của HAK-CapPhep.html', () => {
  assert.equal(L.PRODUCT, 'com.hakgroup.khodamkeo');
  assert.match(L.PRODUCT, P.PRODUCT_RE);
  const html = fs.readFileSync(path.join(__dirname, 'fixtures', 'HAK-CapPhep.html'), 'utf8');
  assert.ok(html.includes('^com\\.hakgroup\\.[a-z0-9][a-z0-9.-]{0,63}$'), 'quy tắc mã ứng dụng của công cụ HAK đã đổi');
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'license-config.json'), 'utf8')).product, L.PRODUCT);
});

test('Yêu cầu HAK4: đúng định dạng (product, machine, nonce 16 byte, key X25519 32 byte), mỗi lần một mã khác', () => {
  const a = P.newSession(L.PRODUCT, MACHINE), b = P.newSession(L.PRODUCT, MACHINE);
  assert.ok(a.wire.startsWith('HAK4.') && a.wire.length <= 1024);
  const r = P.readRequest(a.wire);
  assert.deepEqual(Object.keys(r), ['product', 'machine', 'nonce', 'key']);
  assert.equal(r.product, L.PRODUCT); assert.equal(r.machine, MACHINE);
  assert.notEqual(a.wire, b.wire);
  expectCode(() => P.newSession('vn.hak.khodamkeo', MACHINE), 'product');
  expectCode(() => P.readRequest('HAK3.' + a.wire.slice(5)), 'format');
});

test('Phản hồi đúng được nhận: mã HAKA4 rồi file .haksetup', () => {
  const { s, r } = fresh();
  assert.equal(P.verifyResponseCode(r.code, issuerKey, s.wire), r.code);
  const out = P.openSetup(r.file, ctx(s));
  assert.ok(out.expiresAt > NOW && out.issuedAt <= NOW);
  assert.equal(P.verifyRecord({ wire: s.wire, unlock: r.code, setup: r.file, installId: 'i1' }, { issuerKey, product: L.PRODUCT, machine: MACHINE, installId: 'i1', now: NOW }).ok, true);
});

test('Từ chối: mã phản hồi do khóa khác ký, hoặc của yêu cầu khác', () => {
  const { s, r } = fresh();
  const other = fresh();
  expectCode(() => P.verifyResponseCode(other.r.code, issuerKey, s.wire), 'signature'); // lần cài / yêu cầu khác
  const evil = makeIssuer();
  expectCode(() => P.verifyResponseCode(issue(evil, s.wire).code, issuerKey, s.wire), 'signature'); // không phải HAK
  expectCode(() => P.verifyResponseCode('HAK4.abc', issuerKey, s.wire), 'format');
  const mid = 6 + 20, swapped = r.code[mid] === 'A' ? 'B' : 'A'; // đổi chắc chắn một ký tự ở giữa chữ ký
  expectCode(() => P.verifyResponseCode(r.code.slice(0, mid) + swapped + r.code.slice(mid + 1), issuerKey, s.wire), 'signature');
});

test('Từ chối: file .haksetup sai app', () => {
  const wrongApp = P.newSession('com.hakgroup.baocaongay', MACHINE); // yêu cầu của app khác, hợp lệ về mặt giao thức
  const r = issue(issuer, wrongApp.wire);
  expectCode(() => P.openSetup(r.file, ctx(wrongApp)), 'identity');
  const { s, r: good } = fresh();
  expectCode(() => P.openSetup(good.file, ctx(s, { product: 'com.hakgroup.baocaongay' })), 'identity');
});

test('Từ chối: file .haksetup sai máy (cả khi mở bản đã lưu trên máy khác)', () => {
  const { s, r } = fresh();
  expectCode(() => P.openSetup(r.file, ctx(s, { machine: OTHER_MACHINE })), 'identity');
  expectCode(() => P.verifyRecord({ wire: s.wire, unlock: r.code, setup: r.file, installId: 'i1' }, { issuerKey, product: L.PRODUCT, machine: OTHER_MACHINE, installId: 'i1', now: NOW }), 'identity');
});

test('Từ chối: file của lần cài / yêu cầu khác', () => {
  const a = fresh(), b = fresh();
  expectCode(() => P.openSetup(a.r.file, ctx(b.s)), 'request');
  const rec = { wire: a.s.wire, unlock: a.r.code, setup: a.r.file, installId: 'cai-lan-1' };
  expectCode(() => P.verifyRecord(rec, { issuerKey, product: L.PRODUCT, machine: MACHINE, installId: 'cai-lan-2', now: NOW }), 'install');
  expectCode(() => P.verifyRecord({ ...rec, wire: b.s.wire }, { issuerKey, product: L.PRODUCT, machine: MACHINE, installId: 'cai-lan-1', now: NOW }), 'signature');
});

test('Từ chối: giấy phép hết hạn hoặc chưa có hiệu lực', () => {
  const expired = fresh({ issuedAt: NOW - 7200, expiresAt: NOW - 3600 });
  expectCode(() => P.openSetup(expired.r.file, ctx(expired.s)), 'expired');
  const future = fresh({ issuedAt: NOW + 3600, expiresAt: NOW + 7200 });
  expectCode(() => P.openSetup(future.r.file, ctx(future.s)), 'expired');
  const inverted = fresh({ issuedAt: NOW - 10, expiresAt: NOW - 20 });
  expectCode(() => P.openSetup(inverted.r.file, ctx(inverted.s)), 'expired');
  const ok = fresh({ expiresAt: NOW + 100 });
  const rec = { wire: ok.s.wire, unlock: ok.r.code, setup: ok.r.file, installId: 'i' };
  assert.equal(P.verifyRecord(rec, { issuerKey, product: L.PRODUCT, machine: MACHINE, installId: 'i', now: NOW }).ok, true);
  expectCode(() => P.verifyRecord(rec, { issuerKey, product: L.PRODUCT, machine: MACHINE, installId: 'i', now: NOW + 101 }), 'expired'); // mở app sau hạn
});

test('Từ chối: file bị sửa (nội dung, chữ ký, phong bì, mã hóa)', () => {
  const { s, r } = fresh();
  const env = JSON.parse(r.file);
  const flip = t => t.slice(0, 10) + (t[10] === 'A' ? 'B' : 'A') + t.slice(11); // đổi chắc chắn một ký tự ở giữa (ký tự cuối của Base64URL chỉ nhận vài giá trị hợp lệ)
  expectCode(() => P.openSetup(JSON.stringify({ ...env, body: flip(env.body) }), ctx(s)), 'signature');
  expectCode(() => P.openSetup(JSON.stringify({ ...env, signature: flip(env.signature) }), ctx(s)), 'signature');
  expectCode(() => P.openSetup(JSON.stringify({ ...env, format: 'haksetup-ed25519-v3' }), ctx(s)), 'format');
  expectCode(() => P.openSetup('không phải json', ctx(s)), 'format');
  expectCode(() => P.openSetup(Buffer.alloc(70000, 97), ctx(s)), 'format');
  // sửa nội dung rồi tự ký bằng khóa khác
  const forged = JSON.parse(issue(makeIssuer(), s.wire).file);
  expectCode(() => P.openSetup(JSON.stringify(forged), ctx(s)), 'signature');
  // chữ ký hợp lệ nhưng phần mã hóa không xác thực được (AAD sai) → từ chối
  const bad = issue(issuer, s.wire, { aad: 'khac' });
  expectCode(() => P.openSetup(bad.file, ctx(s)), 'signature');
  // khóa bí mật của yêu cầu khác không giải mã được
  expectCode(() => P.openSetup(r.file, ctx({ wire: s.wire, secret: P.newSession(L.PRODUCT, MACHINE).secret })), 'request');
});

test('Giải mã Base64URL nghiêm ngặt (không chấp nhận dạng không chuẩn)', () => {
  expectCode(() => P.decode('abc=', 0), 'format');
  expectCode(() => P.decode('a+b/', 0), 'format');
  expectCode(() => P.decode('', 0), 'format');
  expectCode(() => P.decode(P.encode(Buffer.alloc(31)), 32), 'format');
  assert.equal(P.decode(P.encode(Buffer.alloc(32, 7)), 32).length, 32);
});

test('Định danh máy: đúng thuật toán HAK (vector tính độc lập bằng Python) và bỏ qua giá trị OEM rỗng', () => {
  assert.equal(D.fingerprintFrom({ machineGuid: '12345678-abcd-4ef0-9999-0123456789ab', board: ' board-sn-001 ' }), 'uxgNH0ZaP9nj8eVXqGa1_g');
  const guid = '12345678-ABCD-4EF0-9999-0123456789AB';
  assert.equal(D.fingerprintFrom({ machineGuid: guid, board: 'To be filled by O.E.M.', uuid: 'Default string', disk: 'BOARD-SN-001' }), 'uxgNH0ZaP9nj8eVXqGa1_g');
  assert.equal(D.fingerprintFrom({ machineGuid: guid, board: '0000000', uuid: 'FFFF-FFFF', disk: null }), 'big2vDu0DCl7R4M_pnauiA'); // không có seri hợp lệ → chuỗi rỗng
  assert.equal(D.normalize('System Serial Number'), null);
  assert.throws(() => D.fingerprintFrom({ machineGuid: '0000-0000', board: 'x' }), e => e.code === 'device');
});

test('Khóa công khai HAK: chỉ nhận OKP/Ed25519, 32 byte, không có khóa riêng, đúng SHA-256 chính thức', () => {
  const bundled = JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'HAK-PublicKey.jwk'), 'utf8'));
  assert.equal(K.validateIssuerJwk(bundled).sha256, 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a');
  assert.equal(crypto.createHash('sha256').update(P.decode(bundled.x, 32)).digest('hex'), K.PINNED_SHA256);
  const bad = (jwk, re) => assert.throws(() => K.validateIssuerJwk(jwk), e => e.code === 'key' && re.test(e.message));
  bad({ ...bundled, d: 'AAAA' }, /khóa riêng/);
  bad({ ...bundled, crv: 'X25519' }, /Ed25519/);
  bad({ ...bundled, kty: 'EC' }, /OKP/);
  bad({ kty: 'OKP', crv: 'Ed25519' }, /trường x/);
  bad({ ...bundled, x: P.encode(Buffer.alloc(31, 1)) }, /32 byte/);
  bad({ ...bundled, x: issuer.jwk.x }, /không khớp/);
  bad([], /JWK/);
  assert.ok(K.loadBundledIssuerKey(path.join(ROOT, 'licensing')));
});

test('Bản phát hành chỉ dùng khóa HAK chính thức: khóa QA bị bỏ qua khi đã đóng gói', () => {
  const dir = tmp(), qa = path.join(dir, 'qa.jwk'); fs.writeFileSync(qa, JSON.stringify(issuer.jwk));
  const env = { HAK_LICENSE_QA_KEY: qa };
  const official = L.loadIssuer({ packaged: true, appRoot: ROOT, env }).export({ format: 'jwk' }).x;
  assert.equal(official, JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'HAK-PublicKey.jwk'), 'utf8')).x);
  assert.equal(L.loadIssuer({ packaged: false, appRoot: ROOT, env }).export({ format: 'jwk' }).x, issuer.jwk.x); // chạy thử từ mã nguồn
  fs.writeFileSync(qa, JSON.stringify({ ...issuer.jwk, d: 'x' }));
  assert.throws(() => L.loadIssuer({ packaged: false, appRoot: ROOT, env }), e => e.code === 'key');
  const envM = { HAK_LICENSE_QA_MACHINE: JSON.stringify({ machineGuid: 'X-1' }) };
  assert.equal(L.qaReader({ packaged: true, env: envM }), undefined, 'bản phát hành không nhận định danh máy giả');
  assert.equal(typeof L.qaReader({ packaged: false, env: envM }), 'function');
  assert.equal(L.enforced({ packaged: true, env: {} }), true);
  assert.equal(L.enforced({ packaged: false, env: {} }), false);
  assert.equal(L.enforced({ packaged: false, env: { HAK_LICENSE_ENFORCE: '1' } }), true);
});

// ---- Luồng đầy đủ qua dịch vụ cấp phép của app (lưu file, mã lần cài, mở lại app) ----
function service(over = {}) {
  const dir = tmp(), exeDir = tmp(), qa = path.join(dir, 'qa.jwk');
  fs.writeFileSync(qa, JSON.stringify(issuer.jwk));
  let clock = NOW;
  const st = { machine: { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' } };
  const make = () => L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: false, exeDir, env: { HAK_LICENSE_QA_KEY: qa }, reader: async () => st.machine, now: () => clock, ...over });
  fs.writeFileSync(path.join(exeDir, L.INSTALL_MARKER), '{AAAAAAAA-0000-4000-8000-000000000001}');
  return { make, st, exeDir, dir, advance: s => { clock += s; } };
}

test('Dịch vụ: chưa có giấy phép → tạo yêu cầu → phản hồi đúng → mở lại app vào thẳng', async () => {
  const t = service(), svc = t.make();
  assert.equal((await svc.check()).code, 'missing');
  const p = await svc.pending();
  assert.equal(P.readRequest(p.wire).machine, MACHINE);
  assert.equal((await svc.pending()).wire, p.wire, 'giữ nguyên yêu cầu đang chờ khi mở lại');
  const r = issue(issuer, p.wire);
  await assert.rejects(svc.submitSetup(Buffer.from(r.file)), e => e.code === 'order'); // chưa có mã phản hồi hợp lệ thì không nạp file
  await assert.rejects(svc.submitResponse('HAKA4.' + 'A'.repeat(86)), e => e.code === 'signature');
  assert.equal((await svc.submitResponse(r.code)).ok, true);
  assert.equal((await svc.submitSetup(Buffer.from(r.file))).ok, true);
  assert.equal((await svc.check()).ok, true);
  assert.equal((await t.make().check()).ok, true, 'mở app lần sau');
  assert.ok(!fs.existsSync(svc.files.pending), 'khóa bí mật của yêu cầu đã xóa');
  assert.ok(fs.readFileSync(svc.files.license, 'utf8').includes(p.secret), 'khóa bí mật của yêu cầu được giữ cùng giấy phép để đọc lại thông tin công ty (đã ký + mã hóa)');
});

test('Dịch vụ: cài lại (mã lần cài mới) → bắt buộc yêu cầu mới; phản hồi của lần cài cũ bị từ chối', async () => {
  const t = service(), svc = t.make();
  const p1 = await svc.pending(), r1 = issue(issuer, p1.wire);
  await svc.submitResponse(r1.code); await svc.submitSetup(Buffer.from(r1.file));
  fs.writeFileSync(path.join(t.exeDir, L.INSTALL_MARKER), '{BBBBBBBB-0000-4000-8000-000000000002}'); // bộ cài ghi mã mới
  const v = await t.make().check();
  assert.equal(v.ok, false); assert.equal(v.code, 'install');
  const svc2 = t.make(), p2 = await svc2.pending();
  assert.notEqual(p2.wire, p1.wire, 'mỗi lần cài một yêu cầu mới');
  await assert.rejects(svc2.submitResponse(r1.code), e => e.code === 'signature'); // phản hồi cũ không dùng được
  const r2 = issue(issuer, p2.wire);
  await svc2.submitResponse(r2.code); await svc2.submitSetup(Buffer.from(r2.file));
  assert.equal((await t.make().check()).ok, true);
});

test('Dịch vụ: đổi máy, hết hạn, sửa file giấy phép đã lưu → không vào app', async () => {
  const t = service(), svc = t.make();
  const p = await svc.pending(), r = issue(issuer, p.wire, { expiresAt: NOW + 1000 });
  await svc.submitResponse(r.code); await svc.submitSetup(Buffer.from(r.file));
  assert.equal((await svc.check()).ok, true);
  t.st.machine = { machineGuid: 'FFFFFFFF-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-002' };
  assert.equal((await svc.check()).code, 'identity'); // chép giấy phép sang máy khác
  t.st.machine = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
  assert.equal((await svc.check()).ok, true);
  t.advance(2000);
  assert.equal((await svc.check()).code, 'expired');
  t.advance(-2000);
  const rec = JSON.parse(fs.readFileSync(svc.files.license, 'utf8'));
  const env = JSON.parse(rec.setup); env.body = env.body.slice(0, 40) + (env.body[40] === 'A' ? 'B' : 'A') + env.body.slice(41);
  fs.writeFileSync(svc.files.license, JSON.stringify({ ...rec, setup: JSON.stringify(env) }));
  assert.equal((await svc.check()).code, 'signature');
  fs.writeFileSync(svc.files.license, '{ hỏng');
  assert.equal((await svc.check()).code, 'missing');
});

test('Mã lần cài: ưu tiên file của bộ cài, bản portable dùng mã riêng và giữ ổn định', () => {
  const dir = tmp(), exeDir = tmp();
  const a = L.currentInstallId({ exeDir, dir }), b = L.currentInstallId({ exeDir, dir });
  assert.match(a, /^local:[0-9a-f]{32}$/); assert.equal(a, b);
  fs.writeFileSync(path.join(exeDir, L.INSTALL_MARKER), '{CCCCCCCC-0000-4000-8000-000000000003}\n');
  assert.equal(L.currentInstallId({ exeDir, dir }), 'setup:{CCCCCCCC-0000-4000-8000-000000000003}');
  fs.writeFileSync(path.join(exeDir, L.INSTALL_MARKER), 'x');
  assert.equal(L.currentInstallId({ exeDir, dir }), a, 'file hỏng → quay về mã riêng, không bỏ qua kiểm tra');
});

test('Điểm kiểm tra trong app và bộ cài: main.js gọi cổng sau khi mở dữ liệu và trước khi tạo cửa sổ chính; bộ cài ghi mã lần cài; khóa được đóng gói', () => {
  const lf = t => t.replace(/\r\n/g, '\n'); // Windows có thể checkout file với CRLF
  const main = lf(fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8'));
  const gateAt = main.indexOf('License.gate(');
  assert.ok(gateAt > main.indexOf('openWithRecovery({'), 'dữ liệu mở (và sao lưu an toàn khi nâng cấp) trước cổng: CI kiểm tra bản sao lưu nâng cấp ngay lần mở đầu');
  assert.ok(gateAt > 0 && gateAt < main.indexOf('  createWindow();\n  booting = false;'), 'cổng cấp phép phải chạy trước khi tạo cửa sổ chính');
  assert.match(main, /window-all-closed', \(\) => \{ if \(!booting\)/);
  const nsh = lf(fs.readFileSync(path.join(ROOT, 'build', 'hak-license.nsh'), 'utf8'));
  const code = nsh.split('\n').filter(l => !l.trim().startsWith(';')).join('\n'); // bỏ dòng chú thích
  assert.match(code, /!if \/FileExists "\$\{BUILD_RESOURCES_DIR\}\\installer\.nsh"[\s\S]*?!include "\$\{BUILD_RESOURCES_DIR\}\\installer\.nsh"/, 'chỉ nạp build/installer.nsh của dự án khi file có, bằng đường dẫn đầy đủ (không chiếm chỗ file của PR khác)');
  assert.ok(!/!include[^\n]*"installer\.nsh"/.test(code), 'gọi theo tên ngắn "installer.nsh" sẽ nạp nhầm file cùng tên của electron-builder (lỗi macro trùng khi build trên CI)');
  assert.ok(!/!include\s+\/NONFATAL/i.test(code), 'electron-builder chạy makensis với -WX: "!include /NONFATAL" vẫn cảnh báo khi thiếu file nên bị coi là lỗi');
  assert.match(nsh, /!macro customInstall[\s\S]*CoCreateGuid[\s\S]*hak-install-id\.txt/);
  assert.match(nsh, /!macro customInit[\s\S]*HakOldInstallId[\s\S]*hak-install-id\.txt/, 'customInit phải đọc giữ HakOldInstallId trước khi bản cũ gỡ bỏ $INSTDIR');
  assert.match(nsh, /!macro customInstall[\s\S]*\$HakMode == "update"[\s\S]*\$HakOldInstallId != ""[\s\S]*\$\{If\} \$R0 == ""[\s\S]*CoCreateGuid/, 'nâng cấp (update) phải giữ nguyên hak-install-id.txt từ HakOldInstallId hoặc file hiện có');
  assert.match(nsh, /WriteRegStr SHELL_CONTEXT "\$\{UNINSTALL_REGISTRY_KEY\}" "InstallLocation" "\$INSTDIR"/, 'bộ cài phải ghi InstallLocation vào Uninstall registry');
  assert.match(nsh, /!macro customUnInstall/);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('licensing/**'));
  assert.equal(pkg.build.nsis.include, 'build/hak-license.nsh');
  assert.ok(!fs.existsSync(path.join(ROOT, 'build', 'installer.nsh')) || !/customInstall/.test(fs.readFileSync(path.join(ROOT, 'build', 'installer.nsh'), 'utf8')), 'macro cấp phép phải nằm ở hak-license.nsh');
  assert.equal(pkg.build.appId, 'vn.hak.khodamkeo'); assert.equal(pkg.build.productName, 'Kho Dam Keo HAK'); // không đổi appId / tên khi tích hợp
  assert.match(pkg.scripts.predist, /hak-public-key\.js --fetch/);
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'license', 'activate.html')));
});
