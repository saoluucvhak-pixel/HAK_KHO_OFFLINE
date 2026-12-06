'use strict';
// TC-69: Cổng kiểm tra bằng chứng CI trước bước tiếp theo (không phát hành).
// Chặn mọi trường hợp: job bị hủy, timeout, thất bại, thiếu artifact, hoặc artifact lệch SHA.
const fs = require('node:fs');
const crypto = require('node:crypto');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function evaluateCiGate(input) {
  const {
    runStatus = 'completed',
    runConclusion = '',
    headSha = '',
    expectedSha = '',
    jobs = [],
    requiredJobs = [],
    artifacts = [],
    requiredArtifacts = [],
    expectedArtifactShas = {},
    actualArtifactShas = {},
  } = input || {};

  const failures = [];
  const addFailure = (code, reason, detail) => failures.push({ code, reason, detail: detail || null });

  if (expectedSha && headSha && headSha !== expectedSha) {
    addFailure('source_sha_mismatch', `SHA nguồn của CI (${headSha}) không khớp SHA kỳ vọng (${expectedSha})`, { headSha, expectedSha });
  }

  if (runStatus !== 'completed') {
    addFailure('run_not_completed', `CI chưa hoàn tất (status=${runStatus})`, { runStatus });
  }

  if (runConclusion === 'cancelled') {
    addFailure('job_cancelled', 'CI run đã bị hủy (cancelled)', { runConclusion });
  } else if (runConclusion === 'timed_out') {
    addFailure('job_timed_out', 'CI run đã quá thời gian (timed_out)', { runConclusion });
  } else if (runConclusion !== 'success') {
    addFailure('run_not_success', `CI run không thành công (conclusion=${runConclusion || 'none'})`, { runConclusion });
  }

  const jobMap = new Map((jobs || []).map(j => [j.name, j]));
  for (const name of requiredJobs) {
    const j = jobMap.get(name);
    if (!j) {
      addFailure('missing_job', `Thiếu job bắt buộc "${name}"`, { job: name });
      continue;
    }
    if (j.status && j.status !== 'completed') {
      addFailure('job_not_completed', `Job "${name}" chưa hoàn tất (${j.status})`, { job: name, status: j.status });
    } else if (j.conclusion === 'cancelled') {
      addFailure('job_cancelled', `Job "${name}" bị hủy (cancelled)`, { job: name, conclusion: j.conclusion });
    } else if (j.conclusion === 'timed_out') {
      addFailure('job_timed_out', `Job "${name}" bị timeout (timed_out)`, { job: name, conclusion: j.conclusion });
    } else if (j.conclusion !== 'success') {
      addFailure('job_failed', `Job "${name}" không đạt (${j.conclusion || 'none'})`, { job: name, conclusion: j.conclusion });
    }
  }

  const artMap = new Map((artifacts || []).map(a => [a.name, a]));
  for (const name of requiredArtifacts) {
    const a = artMap.get(name);
    if (!a || a.expired || (typeof a.size_in_bytes === 'number' && a.size_in_bytes <= 0)) {
      addFailure('missing_artifact', `Thiếu artifact bắt buộc "${name}"`, { artifact: name, present: !!a, expired: !!(a && a.expired) });
    }
  }

  for (const [name, expSha] of Object.entries(expectedArtifactShas || {})) {
    const actSha = actualArtifactShas ? actualArtifactShas[name] : undefined;
    if (!actSha) {
      addFailure('missing_artifact_sha', `Không có SHA-256 thực tế cho artifact "${name}"`, { artifact: name, expected: expSha });
    } else if (String(actSha).toLowerCase() !== String(expSha).toLowerCase()) {
      addFailure('artifact_sha_mismatch', `Artifact "${name}" lệch SHA-256 (kỳ vọng ${expSha}, thực tế ${actSha})`, { artifact: name, expected: expSha, actual: actSha });
    }
  }

  if (failures.length > 0) {
    return {
      pass: false,
      blocked: true,
      decision: 'BLOCKED',
      code: failures[0].code,
      reason: failures.map(f => f.reason).join('; '),
      failures,
    };
  }

  return {
    pass: true,
    blocked: false,
    decision: 'PASS',
    code: 'ok',
    reason: 'CI thành công, đủ job/artifact và khớp SHA-256',
    failures: [],
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const idxIn = args.indexOf('--input');
  const idxOut = args.indexOf('--out');
  if (idxIn === -1 || !args[idxIn + 1]) {
    console.error('Usage: node scripts/verify-ci-gate.js --input <json-path> [--out <json-path>]');
    process.exit(1);
  }
  const input = JSON.parse(fs.readFileSync(args[idxIn + 1], 'utf8'));
  const result = evaluateCiGate(input);
  const json = JSON.stringify(result, null, 2);
  if (idxOut !== -1 && args[idxOut + 1]) {
    fs.writeFileSync(args[idxOut + 1], json);
  }
  console.log(json);
  process.exit(result.pass ? 0 : 2);
}

module.exports = { evaluateCiGate, sha256File };
