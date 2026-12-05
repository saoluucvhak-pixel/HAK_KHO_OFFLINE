'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lockSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'package-lock.json'))).digest('hex');
const sha = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const pubKeyInfo = JSON.parse(fs.readFileSync(path.join(ROOT, 'licensing', 'license-config.json'), 'utf8'));
const { PINNED_SHA256 } = require('../src/license/issuer-key');

const setupExe = `KhoDamKeoHAK-Setup-${pkg.version}.exe`;
const portableExe = `KhoDamKeoHAK-Portable-${pkg.version}.exe`;

function hashFile(f) {
  return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
}

const sums = [];
for (const name of [setupExe, portableExe]) {
  const full = path.join(DIST, name);
  if (fs.existsSync(full)) {
    sums.push(`${hashFile(full)}  ${name}`);
  }
}

fs.writeFileSync(path.join(DIST, 'SHA256SUMS.txt'), sums.join('\n') + '\n', 'utf8');

const buildInfo = {
  repository: 'https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE',
  branch,
  sourceSha: sha,
  version: pkg.version,
  productId: pubKeyInfo.product,
  appId: pkg.build.appId,
  environment: {
    os: `${process.platform} ${process.arch}`,
    node: process.version,
    electron: pkg.devDependencies.electron,
  },
  packageLockSha256: lockSha,
  publicKeySha256: PINNED_SHA256,
  builtAt: new Date().toISOString(),
  artifacts: sums.map(s => {
    const [hash, file] = s.split(/\s+/);
    return { file, sha256: hash, size: fs.statSync(path.join(DIST, file)).size };
  }),
};

fs.writeFileSync(path.join(DIST, 'BUILD_INFO.json'), JSON.stringify(buildInfo, null, 2) + '\n', 'utf8');
console.log('Generated dist/BUILD_INFO.json & dist/SHA256SUMS.txt');
console.log(sums.join('\n'));
