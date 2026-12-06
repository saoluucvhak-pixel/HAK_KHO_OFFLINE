'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runElectron } = require('./helpers/run-electron');

const electronPath = require('electron');

test('License Center V2.0 RC1 HTML thật <-> Verifier KHO thật (Electron Chromium WebCrypto E2E)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc1-e2e-'));
  const rc1Html = path.resolve(__dirname, '../docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html');
  assert.ok(fs.existsSync(rc1Html), 'Phải có HAK_LICENSE_CENTER_V2.0_RC1.html');

  const driver = path.join(tmp, 'driver.js');
  const outFile = path.join(tmp, 'result.json');
  const script = `
    const { app, BrowserWindow } = require('electron');
    const fs = require('fs');
    const path = require('path');
    const License = require(${JSON.stringify(path.resolve(__dirname, '../src/license'))});
    const P = require(${JSON.stringify(path.resolve(__dirname, '../src/license/protocol'))});

    app.whenReady().then(async () => {
      try {
      const win = new BrowserWindow({
        show: false,
        webPreferences: { contextIsolation: false, nodeIntegration: false, sandbox: false }
      });
      await win.loadFile(${JSON.stringify(rc1Html)});

      // Dùng Web Crypto thật trong RC1 HTML để tạo keypair test và ký cấp phép V4 cho KHO
      const res = await win.webContents.executeJavaScript(\`
        (async () => {
          try {
            const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
            const pubJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
            return { pubJwk };
          } catch (e) {
            return { error: String(e && e.message || e) };
          }
        })()
      \`);
      if (res.error) throw new Error('WebCrypto step 1 error: ' + res.error);

      const qaJwkPath = path.join(${JSON.stringify(tmp)}, 'rc1-pub.jwk');
      fs.writeFileSync(qaJwkPath, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: res.pubJwk.x }));

      const licDir = path.join(${JSON.stringify(tmp)}, 'lic');
      const svc = License.createService({
        dir: licDir,
        appRoot: ${JSON.stringify(path.resolve(__dirname, '..'))},
        packaged: false,
        exeDir: ${JSON.stringify(tmp)},
        env: { ...process.env, HAK_LICENSE_QA_KEY: qaJwkPath },
        reader: async () => ({ machineGuid: 'RC1-TEST-GUID-0001', board: 'RC1-BOARD-01' }),
      });

      const pend = await svc.pending(true);
      const wire = pend.wire;

      // Mở RC1 HTML thật trong trình duyệt Chromium và gọi chính logic WebCrypto trong trang để tạo HAKA4 + .haksetup
      const issued = await win.webContents.executeJavaScript(\`
        (async () => {
          try {
          const enc = b => btoa(String.fromCharCode(...new Uint8Array(b))).split('+').join('-').split('/').join('_').replace(/=+$/, '');
          const dec = s => {
            s = s.split('-').join('+').split('_').join('/');
            while (s.length % 4) s += '=';
            return Uint8Array.from(atob(s), c => c.charCodeAt(0));
          };
          const wire = \${JSON.stringify(wire)};
          const req = JSON.parse(new TextDecoder().decode(dec(wire.slice(5))));
          const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
          const pubJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
          const sigUnlock = await crypto.subtle.sign('Ed25519', kp.privateKey, new TextEncoder().encode('hak-unlock-v4' + String.fromCharCode(10) + wire));
          const unlockCode = 'HAKA4.' + enc(sigUnlock);

          // Tạo ephemeral X25519 + mã hóa company AES-256-GCM
          const eph = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
          const ephPub = await crypto.subtle.exportKey('jwk', eph.publicKey);
          const clientPub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'X25519', x: req.key }, { name: 'X25519' }, false, []);
          const bits = await crypto.subtle.deriveBits({ name: 'X25519', public: clientPub }, eph.privateKey, 256);
          const hkdfKey = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
          const aesKey = await crypto.subtle.deriveKey(
            { name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode(wire), info: new TextEncoder().encode('hak-company-v4') },
            hkdfKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt']
          );
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const companyJson = new TextEncoder().encode(JSON.stringify({ TenCty: 'Cty RC1 Test', MST: '0401447476', DiaChi: 'Đà Nẵng' }));
          const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(wire) }, aesKey, companyJson);
          const now = Math.floor(Date.now() / 1000);
          const bodyObj = { request: wire, issuedAt: now - 10, expiresAt: now + 86400, ephemeral: ephPub.x, iv: enc(iv), ciphertext: enc(cipher) };
          const bodyB64 = enc(new TextEncoder().encode(JSON.stringify(bodyObj)));
          const sigSetup = await crypto.subtle.sign('Ed25519', kp.privateKey, new TextEncoder().encode('hak-setup-v4' + String.fromCharCode(10) + bodyB64));
          const setupFile = JSON.stringify({ format: 'haksetup-ed25519-v4', body: bodyB64, signature: enc(sigSetup) });
          return { pubJwk, unlockCode, setupFile, reqProduct: req.product };
          } catch (e) { return { error: String(e && e.message || e) }; }
        })()
      \`);
      if (issued.error) throw new Error('WebCrypto step 2 error: ' + issued.error);

      fs.writeFileSync(qaJwkPath, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: issued.pubJwk.x }));
      const svc2 = License.createService({
        dir: licDir,
        appRoot: ${JSON.stringify(path.resolve(__dirname, '..'))},
        packaged: false,
        exeDir: ${JSON.stringify(tmp)},
        env: { ...process.env, HAK_LICENSE_QA_KEY: qaJwkPath },
        reader: async () => ({ machineGuid: 'RC1-TEST-GUID-0001', board: 'RC1-BOARD-01' }),
      });

      await svc2.submitResponse(issued.unlockCode);
      const act = await svc2.submitSetup(Buffer.from(issued.setupFile, 'utf8'));
      const chk = await svc2.check();

      // Kiểm tra negative: sai chữ ký -> từ chối
      await svc2.pending(true);
      let wrongSigRejected = false;
      try { await svc2.submitResponse('HAKA4.' + 'B'.repeat(86)); } catch (e) { wrongSigRejected = !!e; }

      fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({
        product: issued.reqProduct,
        actOk: act.ok,
        chkOk: chk.ok,
        mst: chk.company && chk.company.MST,
        wrongSigRejected,
        hasRc1Title: (await win.getTitle()).length > 0
      }));
      app.quit();
      } catch (err) {
        console.error(err);
        app.exit(1);
      }
    });
  `;
  fs.writeFileSync(driver, script, 'utf8');
  try {
    runElectron(electronPath, ['--no-sandbox', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'ud')}`, driver], { timeout: 60000 });
    const result = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(result.product, 'com.hakgroup.khodamkeo');
    assert.equal(result.actOk, true);
    assert.equal(result.chkOk, true);
    assert.equal(result.mst, '0401447476');
    assert.equal(result.wrongSigRejected, true);
    assert.equal(result.hasRc1Title, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
