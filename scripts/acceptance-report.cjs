'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const tests = fs.readdirSync(path.join(root, 'tests')).filter(n => n.endsWith('.test.js')).map(n => 'tests/' + n);
const run = spawnSync(process.execPath, ['--test', '--test-concurrency=2', '--test-reporter=tap', ...tests], { cwd: root, encoding: 'utf8' });
const output = (run.stdout || '') + (run.stderr || '');
const count = key => Number((output.match(new RegExp('^# ' + key + ' (\\d+)', 'm')) || [0, 0])[1]);
const git = spawnSync('git', ['-c', 'safe.directory=*', 'rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
const status = spawnSync('git', ['-c', 'safe.directory=*', 'status', '--porcelain'], { cwd: root, encoding: 'utf8' });
const report = { workingTreeDirty: Boolean((status.stdout || '').trim()),
  version: require('../package.json').version, commit: (git.stdout || '').trim(),
  generatedAt: new Date().toISOString(), exitCode: run.status,
  tests: count('tests'), pass: count('pass'), fail: count('fail'), skipped: count('skipped'),
  scope: tests, pending: ['Đối chiếu chứng từ và kiểm kê dữ liệu thật', 'Đồng bộ Web App thật', 'Cài nâng cấp tương tác trên máy bàn giao', 'Kiểm tra trực quan PDF nhiều trang']
};
const out = path.join(root, 'dist', 'acceptance');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'tests.tap'), output);
fs.writeFileSync(path.join(out, 'acceptance.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (run.status !== 0 || report.fail > 0) {
  const lines = output.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*not ok \d+ - /.test(lines[i])) continue;
    console.error('\n[ACCEPTANCE FAIL] ' + lines[i]);
    for (let j = i + 1; j < Math.min(i + 35, lines.length); j++) {
      if (/^\s*\.\.\./.test(lines[j])) break;
      console.error(lines[j]);
    }
  }
}
process.exitCode = run.status === 0 && report.tests > 0 ? 0 : 1;
