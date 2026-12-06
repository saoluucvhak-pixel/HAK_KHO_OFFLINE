# Independent KCS Audit Report — `HAK_KHO_OFFLINE` (`3.8.0` / `claude/kho-postrelease-3.8.0`)

**Auditor:** Independent KCS Subagent (strictly read-only)  
**Target Branch:** `claude/kho-postrelease-3.8.0` | **Diff Baseline:** `2646041`  
**Acceptance Baseline:** `docs/standards/09_KHO/HAK_KHO_OFFLINE_ACCEPTANCE_CHECKLIST.md` (210 IDs), `docs/HAK_ACCEPTANCE_MATRIX.md`, `docs/evidence/kcs-3.8.0/criteria-results.json`, `docs/evidence/kcs-3.8.0/kho-real-e2e.json`

---

## Executive Summary

- **Sampled PASS IDs:** **68 PASS IDs** audited across `TC`, `LC`, `KHO`, and `RC` (exceeding the `>= 40` requirement), including all specifically flagged limited-scope IDs (`KHO-02`, `KHO-22`, `KHO-24`, `KHO-25`, `KHO-29`, `RC-01..39`, `TC-35`).
  - **CONFIRMED PASS:** **64 IDs** (assertions directly prove the checklist `Expected` column within the documented repo/unit/E2E scope).
  - **WEAK (recommend downgrade to `PARTIAL`):** **4 IDs** (`TC-35`, `KHO-02`, `KHO-24`, `KHO-25`). None are `FAIL` or `MISTAGGED`.
- **Mutation Check (8 IDs):** All 8 (`TC-02`, `TC-38`, `TC-47`, `KHO-03`, `KHO-10`, `LC-01`, `RC-01`, `RC-40`) are **CONFIRMED MUTATION-SENSITIVE** — removing or inverting the underlying guard/formula causes immediate assertion failure.
- **Full `src/` Diff Audit (`git diff 2646041 -- src`):**
  - Zero changes to `renderer-src/` or warehouse business formulas (MT/BDMT/FIFO/weighted average/DCAM/sync).
  - Zero changes to `sql.js`, `scrypt`, Product ID (`com.hakgroup.khodamkeo`), App ID (`vn.hak.khodamkeo`), pinned public key (`d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`), or HAK V4 protocol.
  - `isHakr1Enabled({ packaged: true }) === false` confirmed in `src/license/recovery-o04.js:28-32`.
  - All 8 modified `src/` files reviewed; no regressions or merge-overlap bugs found.

---

## 1. Audit of Sampled PASS IDs (68 IDs across `TC`, `LC`, `KHO`, `RC`)

### 1.1 Specifically Flagged Limited-Scope IDs

| ID | Checklist `Expected` | Test File & Implementation | Classification | Recommendation & Exact Evidence |
|---|---|---|---|---|
| **TC-35** | *Xác nhận admin trước thay thế* (DB cùng MST khác `databaseId`) | `tests/crit/tc-store.test.js:260-283` tests `preflightDatabase()` (`DATABASE_ID_MISMATCH`) and `Store.restoreBundle(..., { confirmDatabaseIdMismatch: true })` / `Store.restoreBackup()`. | **WEAK** | **Downgrade to `PARTIAL`**. `tests/crit/TC_NOTES.md:32` notes: *"Đường khởi động DATABASE_ID_MISMATCH (TC-35) kiểm ở mức Store; hộp thoại xác nhận trong main.js chưa thêm (không test được không Electron)."* `DATABASE_ID_MISMATCH` / `confirmDatabaseIdMismatch` only exist in `src/preflight.js:82` and `src/saoluu.js:190-192`, not wired to an admin confirmation dialog in `src/main.js`. |
| **KHO-02** | *Không ghi nhầm thư mục, không mất dữ liệu khi đổi vị trí exe.* | `tests/crit/kho-01-02-co-lap-vi-tri.test.js:98-148` tests `resolveDataDir()`, `Store`, `preflightDatabase()`, and `writeSettings()` in Node. | **WEAK** | **Downgrade to `PARTIAL`** (logic-only). `tests/crit/KHO_NOTES.md:10` notes: *"KHO-02 \| PASS (phần logic) \| ... Trình cài Setup thật và Electron E2E nằm ở tests/v33-* / script e2e (Agent D), không chạy ở đây."* No real Windows Portable `.exe` move or Setup `.exe` install-dir change is executed in `kho-01-02` or `e2e-kho-real.js`. |
| **KHO-22** | *Giữ số dư và lịch sử theo quy trình hiện hành.* | `tests/crit/kho-19-22-can-doi-nam.test.js:107-141` tests `E.tonKho` (L25→L26 `CHUYEN_LO`/`TON_DAU`), `ltTongThang`, `ssNam`, `Archive.write`, `Archive.read`, `Archive.merge`, `Archive.removeLo` on synthetic fixture. | **CONFIRMED PASS** | Keep `PASS`. `KHO_NOTES.md:30` confirms there is no separate "year-end close" feature; the app's workflow is this exact sequence. |
| **KHO-24** | *Kiểm tra trang, tổng và số liệu nguồn.* | `tests/crit/kho-23-24-xuat-excel-in.test.js:69-97` tests `reportHtml(m)` CSS (`@page{size:A4 ...}`, `thead{display:table-header-group}`, `tr{page-break-inside:avoid}`), totals, `vi-VN` formatting, and HTML escaping. | **WEAK** | **Downgrade to `PARTIAL`** (HTML-only). `KHO_NOTES.md:32` notes: *"KHO-24 \| PASS (phần HTML) \| ... Việc in ra giấy/PDF bằng Chromium (số trang thực tế) là E2E, không kiểm ở đây."* Actual Chromium print-to-PDF pagination/page-count is not verified. |
| **KHO-25** | *Đúng công ty, nguồn và quy tắc xung đột.* | `tests/crit/kho-25-26-webapp-offline.test.js:31-68` tests `gbcCfg`, `gbcTinh`, `gbcLink`, `gbcThamSo`, `gbcLanTruoc`, `gbcKhac` extracted from `renderer-src` + static check of `renderer-src/modules/gui-bao-cao.js`. | **WEAK** | **Downgrade to `PARTIAL`** (app-side only). `KHO_NOTES.md:33` notes: *"PASS (phía ứng dụng) ... Quy tắc hợp nhất phía Google Apps Script (Web App) nằm ngoài repo nên không kiểm được."* |
| **KHO-29** | *Kill trong các pha ghi, mở lại trạng thái nhất quán.* | `tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js:88-119` spawns `crash-child.js` and sends kill across 4 DB save phases (`truoc-tmp`, `giua-tmp`, `sau-tmp`, `sau-rename`) + 3 Archive write phases, then reopens `Store`/`Archive` and checks `integrity_check` and data. | **CONFIRMED PASS** | Keep `PASS` (`fs`/OS process-kill scope directly matches Expected). |
| **RC-01..30, RC-35..39** (35 IDs) | Request/Response O04 HAKR1/HAKRA1 validation, bindings, expiry, replay, clock, cancel, crash, ENOSPC, corrupt journal | `tests/crit/rc-o04.test.js:57-599` tests `createO04RecoveryService` (QA-only, `packaged: false, env: { HAK_RECOVERY_O04_QA: '1' }`), including `spawnSync` child-process crashes (`RC-35`, `RC-36`), `withFault` ENOSPC/EIO (`RC-37`, `RC-38`), and corrupt state files (`RC-39`). | **CONFIRMED PASS** *(within O04 QA-service scope)* | Keep `PASS` with explicit scope note (matching `LCRC_NOTES.md:16`: tested at `createO04RecoveryService` QA-only level; not wired into `main.js` because HAKR1 production is OFF per KHO-D09). |
| **RC-31..34** (4 IDs) | Reset admin hợp lệ; mật khẩu cũ; mật khẩu mới không hợp lệ; xác nhận không khớp | `tests/crit/rc-reset.test.js:37-93` tests `openAccount` + `License.createService` (`RC-31`, `RC-32`, `RC-33`) and real Chromium `src/renderer/index.html` with stubbed `window.native` (`RC-34`). | **CONFIRMED PASS** | Keep `PASS`. (`RC-34` stubs `window.native` in Chrome to verify client-side mismatch guard prevents calling `accountResetPassword`). |

### 1.2 Additional Sampled PASS IDs Across `TC`, `LC`, `KHO`, `RC` (24 IDs)

| Group | ID | Checklist `Expected` | Test File & Lines | Classification | Notes |
|---|---|---|---|---|---|
| **TC** | **TC-01** | DB, auth, backup, audit, cache riêng | `scripts/e2e-kho-real.js:63-212` | **CONFIRMED PASS** | Real Electron processes A→B→C→A + real IPC + SQLite SHA-256 checks. |
| **TC** | **TC-02** | Từ chối, license cũ nguyên vẹn | `tests/crit/tc-license.test.js:37-61` | **CONFIRMED PASS** | Verifies `signature` and `company-mismatch` rejections + byte-for-byte `license.json` SHA. |
| **TC** | **TC-04** | A bị khóa nghiệp vụ, B/C bình thường | `tests/crit/tc-license.test.js:63-83` | **CONFIRMED PASS** | Verifies `expired` on A while B/C remain `ok: true` with unchanged `license.json`. |
| **TC** | **TC-06** | Từ chối trước ghi | `tests/crit/tc-license.test.js:103-130` | **CONFIRMED PASS** | Rejects wrong MST (`company-mismatch`) and wrong product (`signature`/`request`) before write. |
| **TC** | **TC-09** | Default deny và audit | `scripts/e2e-kho-real.js:70, 109-112, 201-202` | **CONFIRMED PASS** | Real Electron IPC rejects unauthenticated calls and `VIEW` role mutations. |
| **TC** | **TC-10** | `LAST_ADMIN_PROTECTED` | `tests/crit/tc-account.test.js:39-66` | **CONFIRMED PASS** | Tests disable/demote/remove on last active admin + persistence across reopen. |
| **TC** | **TC-11** | Từ chối; DB không đổi | `tests/crit/tc-store.test.js:36-56` | **CONFIRMED PASS** | Rejects `MST_MISMATCH` (including `10-3` branch vs parent) on bundle & backup restore. |
| **TC** | **TC-13** | Resume/rollback nhất quán | `tests/crit/tc-store.test.js:78-119` | **CONFIRMED PASS** | Fault injection across backup-app, backup-v2, flush, and `.tmp` phases. |
| **TC** | **TC-32** | Step-up; không có đường bypass | `tests/crit/tc-account.test.js:68-93` | **CONFIRMED PASS** | Enforces admin login + password re-entry + lockout delay on `useSingle`. |
| **TC** | **TC-38** | Chặn ghi đồng thời ngoài policy | `scripts/e2e-kho-real.js:275-318` | **CONFIRMED PASS** | Two real Electron processes + `SIGKILL` stale-lock recovery + 8-process race. |
| **TC** | **TC-47** | Dừng ghi mới và đóng giao dịch an toàn | `scripts/e2e-kho-real.js:215-271` | **CONFIRMED PASS** | Real Electron mid-session expiry blocks `saveState`/`saveDelta`/etc., SHA unchanged. |
| **LC** | **LC-01** | Golden V4 tương thích verifier cũ | `tests/crit/lc-verifier.test.js:22-32` | **CONFIRMED PASS** | Verifies independent `HAK-CapPhep.html` golden fixture (`HAK4`/`HAKA4`/`.haksetup`, `-001` MST). |
| **LC** | **LC-02** | Sai chữ ký, encoding, key, nonce, size: từ chối | `tests/crit/lc-verifier.test.js:34-62` | **CONFIRMED PASS** | Tests mutated signature/body, wrong issuer key, bad format/encoding, oversize, bad nonce/secret. |
| **LC** | **LC-03** | Sai product/machine/request: không kích hoạt | `tests/crit/lc-verifier.test.js:64-75` | **CONFIRMED PASS** | Tests `identity`, `request`, `signature`, `expired`, `product` rejections. |
| **LC** | **LC-04** | Product ngoài danh mục: không ký | `tests/crit/lc-issuer-rc1.test.js:59-79` | **CONFIRMED PASS** | Real Chromium + `HAK_LICENSE_CENTER_V2.0_RC1.html` refuses `com.evil.app` without ledger entry. |
| **LC** | **LC-18** | Reset admin công ty thành công, không đổi license | `tests/crit/rc-reset.test.js:185-197` | **CONFIRMED PASS** | `license.json` SHA-256 identical before/after password reset. |
| **LC** | **LC-19** | Reset admin bản cài không mở dữ liệu công ty | `tests/crit/rc-reset.test.js:156-171` | **CONFIRMED PASS** | `openInstallAdmin` reset revokes session, `canAccessCompanyBusinessData() === false`. |
| **LC** | **LC-39** | E2E CapPhep ↔ app bằng test key; reset tách biệt | `tests/crit/lc-issuer-rc1.test.js:38-57` | **CONFIRMED PASS** | Real Chromium RC1 issues activation & reset; activation `HAKA4` rejected for reset. |
| **KHO** | **KHO-01** | Mở A→B→C→A, số liệu và tài liệu độc lập | `tests/crit/kho-01-02-co-lap-vi-tri.test.js:38-96` | **CONFIRMED PASS** | Sequential open A→B→C→A, SHA-256 unchanged, cross-company backup `MST_MISMATCH`. |
| **KHO** | **KHO-03** | Đối chiếu số lượng phiếu và tổng MT theo fixture | `tests/crit/kho-03-09-so-lieu-kho.test.js:23-42` | **CONFIRMED PASS** | SQLite round-trip + `E.thNxt` vs hand-calculated fixture; excludes deleted/planned. |
| **KHO** | **KHO-10** | Bảo toàn file, metadata, hash và liên kết | `tests/crit/kho-10-12-chung-thu.test.js:27-76` | **CONFIRMED PASS** | Manifest SHA-256, `restoreChungThu` rejects corrupted mirror (`bad`), zip round-trip. |
| **KHO** | **KHO-26** | Không mất dữ liệu, không ghi đè bản mới | `tests/crit/kho-25-26-webapp-offline.test.js:70-103` | **CONFIRMED PASS** | CSP `connect-src 'none'`, static scan, monkey-patched network APIs, `KHO_FAULT_FLUSH`, safety backup. |
| **RC** | **RC-40** | Reset tài khoản A, tài khoản B không đổi | `tests/crit/rc-reset.test.js:95-111` | **CONFIRMED PASS** | Non-target users JSON + `kho.sqlite` SHA-256 unchanged byte-for-byte. |
| **RC** | **RC-55** | Golden fixture HAK V4 vẫn tương thích | `tests/crit/lc-verifier.test.js:22-32` | **CONFIRMED PASS** | Shared with `LC-01`; independent golden V4 fixture verified. |

---

## 2. Mutation Check (8 Representative PASS IDs)

| ID | Guard / Formula Under Test | Source Location | Why Test Would Fail if Guard/Formula Were Removed or Inverted |
|---|---|---|---|
| **TC-02** | Cross-company `.haksetup` / `HAKA4` rejection (`signature` & `company-mismatch`) | `src/license/index.js:67, 102-120` | Removing `verifyResponseCode` or `company-mismatch` check in `submitSetup` would allow `wrong.file` (Company B) to overwrite `svcA.files.license`, failing `assert.ok(err instanceof P.LicenseError && err.code === 'company-mismatch')` and `assert.equal(sha(svcA.files.license), licA)` at `tests/crit/tc-license.test.js:53-54`. |
| **TC-38** | Inter-process data-dir lock (`acquireDataLock`, `DATA_DIR_LOCKED`) | `src/process-lock.js:31-88` | Removing `O_EXCL` (`'wx'`) or `isPidAlive(existing.pid)` check would allow Process 2 to start without `dialog.showErrorBox`, failing `code === 3` and the 8-process race assertion (`outs.filter(o => o === 'WIN').length === 1`) in `scripts/e2e-kho-real.js:296, 316`. |
| **TC-47** | Mid-session license expiry gate (`assertLicenseActive` in `chkWrite`) | `src/main.js:43-56, 261-270` | Removing `assertLicenseActive()` from `chkWrite` would allow `saveState`/`saveDelta`/`archiveWrite` after `expiresAt` to succeed, immediately failing `for (const [k, v] of Object.entries(bad)) check('TC-47', ..., !v.ok && /hết hạn/.test(v.e))` and `h0 === h1` in `scripts/e2e-kho-real.js:249-251`. |
| **KHO-03** | Active-voucher filter (`E.isActive`) & MT/BDMT aggregation (`E.thNxt`, `E.sumRows`) | `renderer-src/engine.js` | Removing `deleted`/`KE_HOACH` filtering in `E.isActive` would include `x_huy` (999 MT) and `x_kh` (777 MT), failing `assert.equal(A.length, ex.soPhieuHieuLuc)` and `near(t.nMT, ex.nhapTatCaTT.mt)` in `tests/crit/kho-03-09-so-lieu-kho.test.js:28, 38`. |
| **KHO-10** | SHA-256 verification on certificate mirror restore (`restoreChungThu` -> `SL.restoreMissing`) | `src/db.js:567-571` | Reverting `restoreChungThu()` to blind `copyTree()` without manifest SHA-256 check would copy the corrupted `'HONG'` file back into `ChungThu/SYN-0001.pdf`, failing `assert.equal(st3.restoreChungThu(), 0)` and `assert.deepEqual(st3.lastChungThuRestore.bad, ['SYN-0001.pdf'])` in `tests/crit/kho-10-12-chung-thu.test.js:63-64`. |
| **LC-01** | HAK V4 Ed25519 signature & X25519/AES-GCM decryption (`readRequest`, `verifyResponseCode`, `openSetup`) | `src/license/protocol.js` | Skipping signature verification or breaking MST canonicalization (`-001`) would fail `assert.equal(out.company.MST, '0401447476-001')` or allow tampered signatures in `LC-02` (`tests/crit/lc-verifier.test.js:28, 38-40`). |
| **RC-01** | O04 `HAKR1.` canonical JSON, `requestHash = sha256(wire)`, and `isHakr1Enabled({ packaged: true }) === false` | `src/license/recovery-o04.js:28-39, 100-140` | Changing `isHakr1Enabled` to return `true` when `packaged: true` fails `assert.equal(isHakr1Enabled({ packaged: true, env: QA_ENV }), false)`; unsorted JSON keys fail `assert.deepEqual(Object.keys(obj), Object.keys(obj).slice().sort())` in `tests/crit/rc-o04.test.js:66, 86`. |
| **RC-40** | Targeted password reset isolation (`resetPassword` only mutates target user) | `src/account.js` | If `resetPassword` re-salted/modified other users or touched `kho.sqlite`, `assert.equal(others(), before)` and `assert.equal(sha(path.join(data, 'kho.sqlite')), dbSha)` in `tests/crit/rc-reset.test.js:107, 109` would immediately fail. |

---

## 3. Full `src/` Diff Audit (`git diff 2646041 -- src`)

`git diff --name-only 2646041 -- src` shows **8 modified files** in `src/` and **0 modified files** in `renderer-src/`:

1. **Warehouse Business Formulas:** **PASS** — `renderer-src/` is untouched (`0` files changed); no MT/BDMT/FIFO/weighted-average/DCAM/sync logic was modified.
2. **Core Constants & Crypto/DB Primitives:** **PASS** — No changes to `sql.js`, `scrypt`, Product ID (`com.hakgroup.khodamkeo`), App ID (`vn.hak.khodamkeo`), pinned public key (`PINNED_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a'` in `src/license/issuer-key.js:9`), or HAK V4 protocol (`src/license/protocol.js` untouched).
3. **O04 Production Kill-Switch:** **PASS** — `isHakr1Enabled({ packaged, env })` in `src/license/recovery-o04.js:28-32` unconditionally returns `false` when `packaged` is truthy.
4. **Per-File Fix Review (Regressions / Merge-Overlap Check):**
   - `src/account.js`: Fails closed (`failures = 10`, atomic `.tmp` + `renameSync`) when `dang_nhap_sai.json` exists but is corrupt/invalid. Clean.
   - `src/company-registry.js`: `canonicalForCompare` resolves `fs.realpathSync.native` on deepest existing ancestor for overlap checks (handling Windows 8.3 short paths) without altering stored paths; `isValidRegistryFile` guards LKG overwrite; `_consumeJournal` quarantines corrupt journals; `_tx` rolls back in-memory state on commit failure. Clean.
   - `src/db.js`: `inspect()` rejects 0-byte buffers; `migrate()` flushes `schema_version` immediately so reopening doesn't re-migrate; `guardLockedCompany()` + `_auditLockedRejected()` enforce license-locked fields (`ten`, `mst`, `diaChi`) on `applyDelta` and `save`; `restoreChungThu()` uses `SL.restoreMissing` with `ChungThu.manifest.json` SHA-256 verification. Clean.
   - `src/license/index.js`: `serial()` promise queue serializes `submitResponse`, `submitSetup`, `resetSubmitResponse`, `resetSubmitSetup` to prevent concurrent submit races. Clean.
   - `src/license/recovery-o04.js`: Strict base64url/UTF-8/object parsing, `MAX_STATE_FILE_BYTES`, injectable `clock` with `CLOCK_UNAVAILABLE`/`CLOCK_ROLLBACK`, `cancel()`, consume-first before `applyFn` with rollback on `applyFn` error, fail-closed on corrupt journal/consumed files. Clean.
   - `src/paths.js`: `chungThuPath()` resolves `fs.realpathSync` to block symlink/junction escapes outside `ChungThu/`. Clean.
   - `src/preflight.js`: Checks `Math.max(PRAGMA user_version, meta['schema_version'])` so newer `Store` schemas trigger `UNSUPPORTED_SCHEMA`. Clean.
   - `src/process-lock.js`: `readLockStable()` waits briefly for a `wx`-winning process to finish writing `kho.lock` before treating an empty/partial file as torn (`DATA_DIR_LOCKED`), and checks `again.pid === existing.pid` before unlinking stale locks. Clean.

---

## 4. Recommended Status Adjustments Summary

| ID | Current Status in Matrix | Recommended Status | Reason |
|---|---|---|---|
| **TC-35** | `PASS` | `PARTIAL` | Verified at `Store`/`preflightDatabase` level (`tests/crit/tc-store.test.js:260-283`), but `main.js` startup confirmation dialog for `DATABASE_ID_MISMATCH` is not implemented/wired (`TC_NOTES.md:32`). |
| **KHO-02** | `PASS` | `PARTIAL` | Verified at `resolveDataDir`/`Store`/`preflightDatabase` JS logic level (`tests/crit/kho-01-02-co-lap-vi-tri.test.js:98-148`), not with packaged Windows Portable/Setup `.exe` (`KHO_NOTES.md:10`). |
| **KHO-24** | `PASS` | `PARTIAL` | Verified at `reportHtml(m)` HTML/CSS level (`tests/crit/kho-23-24-xuat-excel-in.test.js:69-97`), not Chromium print-to-PDF actual pagination (`KHO_NOTES.md:32`). |
| **KHO-25** | `PASS` | `PARTIAL` | Verified on app-side URL/diff logic (`tests/crit/kho-25-26-webapp-offline.test.js:31-68`); external Google Apps Script Web App merge rules are outside repo (`KHO_NOTES.md:33`). |


---

## 5. Independent KCS Addendum — PR #50 (`d619b14..b70b7e7`)

**Execution check (read-only):** `node --test tests/crit/lc-48-clock.test.js tests/crit/tc-31-launcher.test.js tests/crit/kho-24-print-pdf.test.js`: **3/3 pass**.

| ID | Verdict | Summary |
|---|---|---|
| **LC-48** | **CONFIRMED PASS** | `assessClock` (`src/license/index.js`) fails closed (`clock_anomaly`) when both `clock.json` and `dongHoCuoi` are missing/corrupt on an activated profile (`hasLicense \|\| actFloor > 0`). `activatedAt` acts strictly as auxiliary floor; fresh installs are allowed; 1 reliable source recovers; no data/account/license deletion or system-clock recreation occurs; `assertLicenseActive()` (`src/main.js`) enforces `CLOCK_ANOMALY` mid-session; valid HAK re-issuance resets both clocks. |
| **TC-31** | **CONFIRMED PASS** | `Launcher.openLauncherWindow` (`src/license/launcher.js`, `launcher.html`, `launcher-preload.js`) runs before `acquireDataLock`, `preflightDatabase`, `Store.open`, `account.login`, and `License.gate`, reading metadata only (never opening `kho.sqlite`). Supports search/selection, disables Open until selected, allows `ADMIN` renewal when expired while rejecting `ENTRY`/`VIEW`, and preserves `Drain -> Registry -> Relaunch` via `company:open-launcher`. |
| **KHO-24** | **DOWNGRADE (Keep `PARTIAL`)** | `tests/crit/kho-24-print-pdf.test.js` prints PDF via Chromium and reads totals with `pdfText`, but uses synthetic HTML instead of `reportHtml(m)` and does not assert PDF page count/pagination. Restored to `PARTIAL` in `criteria-decisions.json`. |

- **TC-35 (`src/main.js`):** `DATABASE_ID_MISMATCH` now prompts `dialog.showMessageBoxSync` defaulting to Quit; kept `PARTIAL` until covered by an automated Electron UI dialog test.
- **`criteria-decisions.json`:** No `N/A` counted as `PASS`; remaining 20 `PARTIAL` + 2 `NOT_RUN` (`TC-17`, `TC-69`) accurately reflect unverified Windows/UI/CI boundaries.

---

## 6. Independent KCS Addendum — PR #50 (`b70b7e7..88acf16`)

**Execution check (read-only):** `node --test tests/crit/tc-17-dirty-switch.test.js tests/crit/tc-69-ci-gate.test.js tests/crit/tc-35-dbid-mismatch.test.js tests/crit/kho-24-print-pdf.test.js`: **4/4 PASS** (also verified on CI Run `47638665393` Windows `146047739402` & Linux `146047739133`: `503/503` tests, `0` fail, `2` skipped; KCS Windows Run `47638665341` `15/15 PASS`, `kho-real-e2e` `92/92 PASS`).

| ID | Verdict | Summary |
|---|---|---|
| **TC-17** | **CONFIRMED PASS** | `renderer-src/modules/core-state.js` (`formDirty`, `discardingSwitch`, `hasUnsavedChanges`, `setFormDirty`), `renderer-src/app.js` & `src/renderer/index.html` (`confirmUnsavedBeforeSwitch`, `switchCompanySafe`, `openLauncherSafe`, DOM `#unsavedSwitchDlg`: `Lưu` / `Bỏ thay đổi` / `Hủy`). `tests/crit/tc-17-dirty-switch.test.js` executes in real Electron across 2 companies A/B covering clean switch, `Hủy`, forced `state:save`/`state:delta` error (`Lưu` fails -> stays on B, preserves unsaved content), `Lưu` success (saved to A SQLite, clean B), and `B -> A -> B` with `Bỏ thay đổi` (no draft saved). *(Note: `switchCompanySafe`/`openLauncherSafe` are exposed on `window.__app` with no separate toolbar button in `renderer-src/`, since company switching is initiated from Launcher on startup.)* |
| **TC-69** | **CONFIRMED PASS** | `scripts/verify-ci-gate.js` (`evaluateCiGate` + CLI), `.github/workflows/ci-gate-self-test.yml` (`workflow_dispatch`, non-release), `tests/crit/tc-69-ci-gate.test.js` verifies all 4 block cases (`cancelled`, `timed_out`, `missing_artifact`, `sha_mismatch` -> `BLOCKED`, exit != 0) + 1 green control (`PASS`, exit 0). `publish-installer.yml` and `release-installer.yml` untouched. |
| **TC-35** | **CONFIRMED PASS** | `src/main.js:648-664` `DATABASE_ID_MISMATCH` `dialog.showMessageBoxSync`. `tests/crit/tc-35-dbid-mismatch.test.js` runs real Electron (`src/main.js`) verifying both `Thoát` (no window opened, registry & DB SHA-256 unchanged) and `Xác nhận gắn lại` (window opens, registry `databaseId` updated). |
| **KHO-24** | **CONFIRMED PASS** | `tests/crit/kho-24-print-pdf.test.js` uses `AH.baoCaoEnv(S, ExcelJS)` -> `B.model({ kind: 'nxt' })` -> `reportHtml(m)` (60 warehouses / 90 slips), real Chromium `webContents.printToPDF`, `pdfjs-dist` (`doc.numPages >= 2`), and `pdfText` matching company, MST, and totals. |

- **Final Matrix (`1ea4747`):** `180 PASS | 8 APPROVED EXCEPTION (KHO-D09) | 17 PARTIAL | 0 BLOCKED | 0 FAIL | 0 GROUP-ONLY | 0 NOT_RUN | 5 N/A`. (`KHO-02` and `KHO-25` remain `PARTIAL` in `criteria-decisions.json`.)

---

## 7. Independent KCS Addendum — TC-66 (`3.8.0 -> 3.8.1` @ `1ea4747`)

- **Verdict:** **TC-66 — CONFIRMED PASS**
- **Run / Job / Artifact:** CI `4766577424` & `4766582191` (`completed/success`), KCS Windows `4766577431` Job `146135807691` (`completed/success`), artifact `kcs-windows-candidate` (`15995266714`).
- **Candidate `3.8.1` EXEs (`1ea4747`):**
  - `KhoDamKeoHAK-Setup-3.8.1.exe`: `eb59b42a99db5651ab28aeec9d87acc77345000f328aa0c182774d1b203dd3a3`
  - `KhoDamKeoHAK-Portable-3.8.1.exe`: `7a4074fbbaee1350ce52ea8413775ca10c974a9072b47755e0778b2a6345df6e`
- **Verified checks (`scripts/verify-windows-upgrade.ps1`, `docs/evidence/kcs-3.8.0/tc-66-upgrade-3.8.0-to-3.8.1.log`):**
  - `company_registry.json` active data path: `C:\Users\runneradmin\AppData\Roaming\kho-dam-keo-hak\DuLieu\kho.sqlite`
  - Backup created at: `C:\Users\runneradmin\AppData\Roaming\kho-dam-keo-hak\DuLieu\backups\kho-truoc-app-3.8.1.sqlite`
  - `databaseId`: `89a941f6-0f07-46db-af3f-614ca7364084` (preserved across `company_registry.json`, live SQLite, and backup)
  - `markerCountLive`: `1`, `markerCountBackup`: `1`, `totalPhieu`: `1` (no loss, no duplication)
  - `integrityLive`: `"ok"`, `integrityBackup`: `"ok"`, `restoredOk`: `true`
  - `git diff --stat 92d29a7..1ea4747` & `b68bf56..1ea4747`: only `scripts/verify-windows-upgrade.ps1` modified; no product code changed.
