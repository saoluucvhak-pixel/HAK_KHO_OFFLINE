'use strict';
// TC-69: Chứng minh cổng chặn khi bằng chứng CI không hợp lệ (4 ca chặn + 1 ca đối chứng xanh), không đụng workflow phát hành thật.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { crit } = require('../helpers/crit');
const { evaluateCiGate, sha256File } = require('../../scripts/verify-ci-gate');

const ROOT = path.join(__dirname, '..', '..');
const GATE_CLI = path.join(ROOT, 'scripts', 'verify-ci-gate.js');
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc69-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });

function runGateCli(payloadPath) {
  try {
    const stdout = execFileSync(process.execPath, [GATE_CLI, '--input', payloadPath], { encoding: 'utf8' });
    return { exitCode: 0, result: JSON.parse(stdout) };
  } catch (err) {
    return { exitCode: err.status, result: JSON.parse(err.stdout || '{}') };
  }
}

crit('TC-69', 'Cổng chặn CI: chặn 4 ca lỗi (cancelled, timeout, missing_artifact, sha_mismatch) và cho qua ca đối chứng xanh', () => {
  const dir = mk();
  try {
    const artFile = path.join(dir, 'HAK-Kho-Setup-3.8.0.exe');
    fs.writeFileSync(artFile, 'binary-installer-content-v3.8.0');
    const goodSha = sha256File(artFile);
    const badSha = '0'.repeat(64);
    const headSha = 'b70b7e7f98ef7f0864259c039eb99e37888f0123';

    const baseValid = {
      runStatus: 'completed',
      runConclusion: 'success',
      headSha,
      expectedSha: headSha,
      requiredJobs: ['test-build', 'criteria-linux'],
      jobs: [
        { name: 'test-build', status: 'completed', conclusion: 'success' },
        { name: 'criteria-linux', status: 'completed', conclusion: 'success' },
      ],
      requiredArtifacts: ['installer-exe'],
      artifacts: [{ name: 'installer-exe', size_in_bytes: 1024, expired: false }],
      expectedArtifactShas: { 'installer-exe': goodSha },
      actualArtifactShas: { 'installer-exe': goodSha },
    };

    // Ca 1: Job bị hủy (cancelled) -> phải CHẶN, không ghi PASS, chỉ rõ lý do
    const p1 = path.join(dir, 'case-cancelled.json');
    fs.writeFileSync(p1, JSON.stringify({
      ...baseValid,
      runConclusion: 'cancelled',
      jobs: [
        { name: 'test-build', status: 'completed', conclusion: 'cancelled' },
        { name: 'criteria-linux', status: 'completed', conclusion: 'success' },
      ],
    }));
    const r1 = runGateCli(p1);
    assert.notEqual(r1.exitCode, 0);
    assert.equal(r1.result.pass, false);
    assert.equal(r1.result.blocked, true);
    assert.equal(r1.result.decision, 'BLOCKED');
    assert.match(r1.result.reason, /hủy|cancelled/i);

    // Ca 2: Job bị timeout (timed_out) -> phải CHẶN, không ghi PASS, chỉ rõ lý do
    const p2 = path.join(dir, 'case-timeout.json');
    fs.writeFileSync(p2, JSON.stringify({
      ...baseValid,
      runConclusion: 'timed_out',
      jobs: [
        { name: 'test-build', status: 'completed', conclusion: 'success' },
        { name: 'criteria-linux', status: 'completed', conclusion: 'timed_out' },
      ],
    }));
    const r2 = runGateCli(p2);
    assert.notEqual(r2.exitCode, 0);
    assert.equal(r2.result.pass, false);
    assert.equal(r2.result.blocked, true);
    assert.equal(r2.result.decision, 'BLOCKED');
    assert.match(r2.result.reason, /timeout|timed_out/i);

    // Ca 3: Thiếu artifact -> phải CHẶN, không ghi PASS, chỉ rõ lý do
    const p3 = path.join(dir, 'case-missing-artifact.json');
    fs.writeFileSync(p3, JSON.stringify({
      ...baseValid,
      artifacts: [],
    }));
    const r3 = runGateCli(p3);
    assert.notEqual(r3.exitCode, 0);
    assert.equal(r3.result.pass, false);
    assert.equal(r3.result.blocked, true);
    assert.equal(r3.result.decision, 'BLOCKED');
    assert.match(r3.result.reason, /Thiếu artifact.*installer-exe/i);

    // Ca 4: Artifact lệch SHA -> phải CHẶN, không ghi PASS, chỉ rõ lý do
    const p4 = path.join(dir, 'case-sha-mismatch.json');
    fs.writeFileSync(p4, JSON.stringify({
      ...baseValid,
      actualArtifactShas: { 'installer-exe': badSha },
    }));
    const r4 = runGateCli(p4);
    assert.notEqual(r4.exitCode, 0);
    assert.equal(r4.result.pass, false);
    assert.equal(r4.result.blocked, true);
    assert.equal(r4.result.decision, 'BLOCKED');
    assert.match(r4.result.reason, /lệch SHA-256/i);

    // Ca 5 (Đối chứng xanh): CI thành công + đủ artifact + đúng SHA -> PASS
    const p5 = path.join(dir, 'case-green.json');
    fs.writeFileSync(p5, JSON.stringify(baseValid));
    const r5 = runGateCli(p5);
    assert.equal(r5.exitCode, 0);
    assert.equal(r5.result.pass, true);
    assert.equal(r5.result.blocked, false);
    assert.equal(r5.result.decision, 'PASS');

    // Kiểm tra thêm workflow tự thử nghiệm không đụng tới workflow phát hành
    const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci-gate-self-test.yml'), 'utf8');
    assert.match(wf, /workflow_dispatch/);
    assert.doesNotMatch(wf, /publish-installer|release-installer|gh release/);
    assert.equal(evaluateCiGate(baseValid).pass, true);
  } finally {
    rm(dir);
  }
});
