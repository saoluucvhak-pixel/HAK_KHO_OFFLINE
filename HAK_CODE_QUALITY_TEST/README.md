# HAK Kho: Code Quality, Architecture Analyzer, Quality Observer

Adapted from saoluucvhak-pixel/LUONG_HAK at commit 95c6fdb9f63fd6f424659d79f79a2ecfbfc25a25 (feature/hak-quality-observer-ci-v2). This revision contains the three shared tools together. Source behavior and its limits were reviewed; this is not a replacement for warehouse business validation.

## Run locally

Install project dependencies with npm ci, then run from repository root:

```powershell
New-Item -ItemType Directory -Force .qa
python HAK_CODE_QUALITY_TEST/quality_gate.py --root . --config HAK_CODE_QUALITY_TEST/config/hak-kho.json --out .qa/quality.json
python HAK_CODE_QUALITY_TEST/security_audit.py --root . --exclude "tests/*" --exclude "HAK_CODE_QUALITY_TEST/*" --exclude "src/renderer/index.html" --out .qa/security.json
python HAK_CODE_QUALITY_TEST/architecture_analyzer.py --root . --changed renderer-src/engine.js --changed src/db.js --out .qa/architecture.json
```

Run ci_observer.py with those three reports, the actual project branch/commit, and a memory path. Missing evidence fails rather than producing a clean result. Observer stores allowlisted metadata, not source or test output. It proposes review after incidents on three distinct commits; it never edits code or creates skills automatically.

## GitHub

Workflow: .github/workflows/hak-kho-quality.yml. Runs on main and audit/hak-kho-quality pushes, pull requests and manual dispatch after merge. Results appear on the run summary; JSON reports are in the hak-kho-quality artifact (30-day retention).

Full warehouse test suite, 20 quality-tool tests and renderer build run as the quality gate. Security high findings fail the gate. Medium findings require review; cycles are reported without blocking. Excluded/generated files are listed in security.json; dependencies and installers are outside this static scan. npm dependency installation is required before tests.

Push runs restore and save per-branch Observer memory through the GitHub cache; PRs use an isolated snapshot. Cache eviction may reset history, so it is not a permanent audit database. Reports/memory are also uploaded as artifacts. The scanner is heuristic: db.exec and RegExp.exec are not JavaScript eval. innerHTML findings are review locations, not confirmed vulnerabilities. Architecture is a static import graph, not a runtime or Electron IPC map.

Legacy documentation in docs/ describes the upstream tools; this README and the warehouse workflow/config define this integration. No payroll data or operational warehouse files are included.
