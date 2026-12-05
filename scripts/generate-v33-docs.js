'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');

function sha256File(f) {
  return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
}

const headSha = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

const inventory = {
  generatedAt: new Date().toISOString(),
  baseCommit: headSha,
  totalFiles: tracked.length,
  files: tracked.map(rel => {
    const abs = path.join(ROOT, rel);
    const exists = fs.existsSync(abs);
    return {
      path: rel,
      size: exists ? fs.statSync(abs).size : 0,
      sha256: exists ? sha256File(abs) : null,
    };
  }),
};

fs.writeFileSync(path.join(DOCS, 'HAK_REPOSITORY_INVENTORY.json'), JSON.stringify(inventory, null, 2) + '\n', 'utf8');
console.log('Generated HAK_REPOSITORY_INVENTORY.json:', inventory.totalFiles, 'files');
