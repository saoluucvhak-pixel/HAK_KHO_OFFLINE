'use strict';
// Chạy toàn bộ suite (đúng danh sách của `npm test`) với reporter TAP, gom kết quả theo thẻ [TC|LC|KHO|RC-nn] trong tên test
// và ghi docs/evidence/kcs-3.8.0/criteria-results.json (kèm SHA, CI run, nền tảng). Thoát mã != 0 nếu bất kỳ test nào FAIL.
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'docs', 'evidence', 'kcs-3.8.0', 'criteria-results.json');
const script = require(path.join(ROOT, 'package.json')).scripts.test;
const args = script.replace(/^node --test\s+/, '').match(/"[^"]+"|\S+/g).map(s => s.replace(/^"|"$/g, ''));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: false });
const out = (r.stdout || '') + '\n' + (r.stderr || '');
const byId = {};
let total = 0, failed = 0, skipped = 0;
for (const line of out.split(/\r?\n/)) {
  const m = line.match(/^(\s*)(not ok|ok) \d+ - (.*)$/);
  if (!m) continue;
  const name = m[3].replace(/\s+# (SKIP|TODO).*$/i, '').trim();
  const skip = /# SKIP/i.test(m[3]) || /# TODO/i.test(m[3]);
  const status = m[2] === 'not ok' ? 'FAIL' : skip ? 'SKIP' : 'PASS';
  if (!m[1]) { total++; if (status === 'FAIL') failed++; if (status === 'SKIP') skipped++; }
  for (const t of name.matchAll(/\[((?:TC|LC|KHO|RC)-\d{2})\]/g)) (byId[t[1]] = byId[t[1]] || []).push({ test: name.replace(/^(\[[A-Z]+-\d+\])+\s*/, ''), status, nested: !!m[1] });
}
let sha = process.env.GITHUB_SHA || '';
if (!sha) { try { sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); } catch (e) { /* bỏ qua */ } }
const doc = {
  sha, platform: process.platform, node: process.version, ciRun: process.env.GITHUB_RUN_ID || null, ciJob: process.env.GITHUB_JOB || null,
  topLevel: { total, failed, skipped }, exitCode: r.status, ids: byId,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(doc, null, 2));
fs.writeFileSync(OUT.replace(/\.json$/, '.tap.log'), out);
console.log(`criteria: ${Object.keys(byId).length} ID có test gắn thẻ; top-level ${total} test, ${failed} FAIL, ${skipped} SKIP; exit=${r.status}`);
if (r.status !== 0 || failed > 0) {
  const lines = out.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const fm = lines[i].match(/^(\s*)not ok \d+ - (.*)$/);
    if (!fm) continue;
    const indent = fm[1];
    const tags = [...fm[2].matchAll(/\[((?:TC|LC|KHO|RC)-\d{2})\]/g)].map(x => x[1]);
    console.error(`\n[FAIL] ${tags.length ? tags.join(',') : 'UNTAGGED'} :: ${fm[2]}`);
    for (let j = i + 1; j < Math.min(i + 45, lines.length); j++) {
      if (lines[j].startsWith(`${indent}...`)) break;
      if (/^\s*(location|error|expected|actual|operator|code|name):/.test(lines[j]) || /^\s{4,}/.test(lines[j])) {
        console.error(lines[j]);
      }
    }
  }
}
process.exit(r.status === 0 ? 0 : 1);
