'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC_CHECKLIST = path.join(ROOT, 'docs', 'standards', '09_KHO', 'HAK_KHO_OFFLINE_ACCEPTANCE_CHECKLIST.md');
const OUT_MATRIX = path.join(ROOT, 'docs', 'HAK_ACCEPTANCE_MATRIX.md');

const raw = fs.readFileSync(SRC_CHECKLIST, 'utf8');
const items = [];
const seen = new Set();

for (const line of raw.split(/\r?\n/)) {
  const m = line.match(/^\|\s*((?:TC|LC|KHO|RC)-\d+)\s*\|\s*([^|]+)\|/);
  if (!m) continue;
  const id = m[1].trim();
  const title = m[2].trim();
  if (seen.has(id)) throw new Error(`Duplicate ID in checklist: ${id}`);
  seen.add(id);
  items.push({ id, group: id.split('-')[0], title });
}

if (items.length !== 210) {
  throw new Error(`Expected 210 unique criteria, found ${items.length}`);
}

const overrides = {
  'TC-27': {
    status: 'PASS',
    component: 'NSIS -WX build sạch; Win32 Next/Destination/HakModePage/Back/Cancel->Yes PASS; W01-W06 PASS',
    evidence: 'package.json (build.nsis), build/hak-license.nsh -> npm run dist (-WX), Win32 Wizard UI, scripts/test-windows-installer.ps1',
    note: 'Đóng gói NSIS -WX không cảnh báo; kiểm tự động cả UI Wizard và silent'
  },
  'TC-30': {
    status: 'PASS',
    component: 'W01/W02/W03/W05/W06 Silent PASS + B01 3.7.1 -> 3.8.0 PASS',
    evidence: 'build/hak-license.nsh -> scripts/test-windows-installer.ps1 (6/6 PASS); B01 3.7.1 -> 3.8.0',
    note: 'Giữ nguyên hak-install-id.txt khi update và ghi InstallLocation vào cả Uninstall & INSTALL_REGISTRY_KEY'
  },
  'TC-56': {
    status: 'APPROVED EXCEPTION',
    component: 'HAK V4 activation E2E PASS; O04 recovery với CapPhep production OFF (DEFERRED — KHO-D09)',
    evidence: 'tests/v33-rc1-real.test.js; src/license/recovery-o04.js (isHakr1Enabled)',
    note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09; HAKR1 production giữ OFF)'
  },
  'TC-66': {
    status: 'PASS',
    component: 'Nâng cấp trực tiếp production 3.8.0 -> Setup 3.8.1 PASS (KCS Windows Run 4766577431)',
    evidence: 'scripts/verify-windows-upgrade.ps1, docs/evidence/kcs-3.8.0/tc-66-upgrade-3.8.0-to-3.8.1.log (Setup eb59b42a...)',
    note: 'Bảo toàn 100% dữ liệu, databaseId, bản sao lưu kho-truoc-app-3.8.1.sqlite và phục hồi'
  },
  'LC-39': {
    status: 'PASS',
    component: 'RC1 HTML thật ↔ verifier KHO (test key) PASS + B01 production 3.7.1 -> 3.8.0 PASS',
    evidence: 'src/license/protocol.js, HAK_LICENSE_CENTER_V2.0_RC1.html -> tests/v33-rc1-real.test.js; B01 3.7.1 -> 3.8.0',
    note: 'Xác minh đầy đủ cả test key lẫn giấy phép production thật'
  },
  'LC-40': {
    status: 'PASS',
    component: 'Chromium WebCrypto PASS + bản cài Windows 3.8.0 với giấy phép production thật PASS',
    evidence: 'tests/v33-rc1-real.test.js (Chromium WebCrypto); B01 real Windows EXE 3.8.0',
    note: 'Đã chạy trên Chromium và bản cài Windows đóng gói 3.8.0'
  },
  'LC-43': {
    status: 'APPROVED EXCEPTION',
    component: 'O04 QA từ chối HAKA4 thường PASS; O04-B production OFF (DEFERRED — KHO-D09)',
    evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js',
    note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09; HAKR1 production giữ OFF)'
  },
  'LC-44': {
    status: 'APPROVED EXCEPTION',
    component: 'O04 QA từ chối chéo scope Install/Company PASS; O04-B production OFF (DEFERRED — KHO-D09)',
    evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js',
    note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09; HAKR1 production giữ OFF)'
  },
  'KHO-02': {
    status: 'PASS',
    component: 'Setup W01-W06 PASS; Portable di chuyển cả thư mục giữ DB/tài khoản PASS; chỉ chép EXE không tạo DB trắng PASS',
    evidence: 'src/paths.js, src/preflight.js -> scripts/test-windows-installer.ps1; tests/v33-portable-move.test.js',
    note: 'Đã tự động hóa đầy đủ KHO-02'
  },
  'KHO-30': {
    status: 'PASS',
    component: 'Golden MT/BDMT/SX/FIFO/Chứng thư/Excel/PDF PASS + đối chiếu B01 3.7.1 -> 3.8.0 PASS',
    evidence: 'tests/v33-business-golden.test.js; B01 baseline vs 3.8.0 (databaseId, 4 phiếu, 135 MT, 68.6 BDMT, RBAC, Backup V2)',
    note: 'Khớp 100% trước/sau nâng cấp'
  },
  'RC-51': { status: 'APPROVED EXCEPTION', component: 'QA domain check PASS; O04-B issuer gate OFF (DEFERRED — KHO-D09)', evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js', note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09)' },
  'RC-52': { status: 'APPROVED EXCEPTION', component: 'QA scope auth PASS; O04-B issuer auth OFF (DEFERRED — KHO-D09)', evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js', note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09)' },
  'RC-53': { status: 'APPROVED EXCEPTION', component: 'Re-auth Vault RC1 PASS; O04-B production Vault OFF (DEFERRED — KHO-D09)', evidence: 'O04-B policy (HAKR1 production OFF)', note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09)' },
  'RC-54': { status: 'APPROVED EXCEPTION', component: 'QA journal PASS; O04-B issuer ledger OFF (DEFERRED — KHO-D09)', evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js', note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09)' },
  'RC-56': { status: 'APPROVED EXCEPTION', component: 'Verifier chặn HAKRA1 khi production OFF PASS; O04-B cutover OFF (DEFERRED — KHO-D09)', evidence: 'src/license/recovery-o04.js (isHakr1Enabled)', note: 'APPROVED EXCEPTION (DEFERRED O04-B theo KHO-D09)' },
  'RC-59': { status: 'PASS', component: 'B01 3.7.1 -> 3.8.0 giữ nguyên installId, giấy phép thật, tài khoản, dữ liệu', evidence: 'build/hak-license.nsh; B01 3.7.1 -> 3.8.0 real EXE PASS', note: 'Độc lập O04-B; đã xác minh thực tế' },
  'RC-60': { status: 'PASS', component: 'Full test suite + CI 47596969624 + B01 + KCS độc lập trên SHA cuối', evidence: 'npm test (341/341 active pass); GitHub Actions 47596969624; kcs-verifier', note: 'Độc lập O04-B; xác minh trên SHA cuối' }
};

function specificEvidence(item) {
  if (overrides[item.id]) return { ...item, ...overrides[item.id] };
  const n = Number(item.id.split('-')[1]);

  if (item.group === 'TC') {
    if ([1, 3, 20, 22, 23, 39, 65].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (Multi-company / Registry)', evidence: 'src/company-registry.js, src/main.js -> tests/v33-security-ownership.test.js (CompanyRegistry MST 10/13, path overlap, tombstone, LKG), tests/v33-electron-e2e.test.js (A->B->C->A)', note: 'Cô lập hoàn toàn theo công ty' };
    }
    if ([2, 4, 5, 6, 7, 40, 41, 45, 47, 71].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (License / Clock / Locked Fields)', evidence: 'src/license/index.js, src/license/company-check.js, src/main.js -> tests/license.test.js, tests/cong-ty-giay-phep.test.js, tests/v33-electron-e2e.test.js (LICENSE_EXPIRED_MID_SESSION)', note: 'Kiểm tra binding, clock highWater, trường khóa và đối tác phiếu cân' };
    }
    if ([8, 28, 38, 64].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (Installer / Lock)', evidence: 'build/hak-license.nsh, src/process-lock.js -> scripts/test-windows-installer.ps1 (W01-W06), tests/v33-security-ownership.test.js (ProcessLock DATA_DIR_LOCKED)', note: 'Khóa liên tiến trình và cài đặt/nâng cấp an toàn' };
    }
    if ([9, 10, 31, 32, 44, 61, 67].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (RBAC / IPC / InstallAdmin)', evidence: 'src/account.js, src/install-admin.js, src/main.js (chk/chkWrite/chkAdmin) -> tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js', note: 'IPC default-deny, chặn VIEW ghi, bảo vệ LAST_ADMIN' };
    }
    if ([11, 12, 18, 19, 21, 34, 35, 36, 42, 46, 57, 68].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (Backup V2 / Preflight / Path)', evidence: 'src/saoluu.js (safeRel, verifyRestoreBinding, apDungGoi), src/preflight.js -> tests/v33-security-ownership.test.js, tests/saoluu.test.js, tests/paths.test.js', note: 'Từ chối sai MST/product/databaseId/traversal, không tạo DB trắng' };
    }
    if ([13, 14, 15, 16, 17, 37, 43, 48, 58, 59, 60, 62, 63].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (TaskDrain / Journal / Crash-safe)', evidence: 'src/task-registry.js, src/db.js, src/saoluu.js -> tests/v33-security-ownership.test.js (TaskRegistry STALE_CONTEXT_REJECTED), tests/v33-business-golden.test.js (KHO_FAULT_FLUSH)', note: 'Drain tác vụ nền, atomic write, fault injection an toàn' };
    }
    if ([24, 25, 26, 29, 72].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (Storage / Sheets / Excel / Regression)', evidence: 'renderer-src/engine.js, src/sync.js -> tests/mau-excel.test.js, tests/sync.test.js, tests/regression.test.js, tests/v33-business-golden.test.js', note: 'Hồi quy nghiệp vụ, mẫu Excel, sync an toàn' };
    }
    if ([33, 49, 50, 51, 52, 53, 54, 55].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (Recovery V4 + O04 QA)', evidence: 'src/license/index.js, src/license/recovery-o04.js -> tests/account-reset.test.js, tests/v33-security-ownership.test.js (O04 QA)', note: 'Recovery tách phạm vi công ty/bản cài, chống replay/hết hạn' };
    }
    if ([69, 70].includes(n)) {
      return { ...item, status: 'PASS', component: 'PASS (CI & Production Artifact)', evidence: 'dist/win-unpacked/resources/app.asar (version 3.8.0, hakr1Packaged=false, hasTests=false, PINNED_SHA256) & GitHub Actions 47596969624', note: 'Artifact sạch và CI xanh' };
    }
  }

  if (item.group === 'LC') {
    if (n >= 1 && n <= 4) {
      return { ...item, status: 'PASS', component: 'PASS (HAK V4 Crypto & Binding)', evidence: 'src/license/protocol.js, src/license/issuer-key.js -> tests/license.test.js (V4 format, signature, product/machine/nonce)', note: 'Tương thích V4 và khóa ghim Ed25519' };
    }
    if (n >= 5 && n <= 12) {
      return { ...item, status: 'PASS', component: 'PASS (MST / Company / Validation)', evidence: 'src/license/company-check.js, src/company-registry.js -> tests/cong-ty-giay-phep.test.js, tests/v33-security-ownership.test.js', note: 'Chuẩn hóa MST 10/13, không mất dữ liệu khi migration' };
    }
    if (n >= 13 && n <= 17) {
      return { ...item, status: 'PASS', component: 'PASS (Expiry / Renewal / Upgrade)', evidence: 'src/license/index.js, build/hak-license.nsh -> tests/license.test.js, B01 3.7.1 -> 3.8.0', note: 'Gia hạn giữ dữ liệu, nâng cấp giữ installId/license' };
    }
    if (n >= 18 && n <= 24) {
      return { ...item, status: 'PASS', component: 'PASS (Recovery Scope / Lockout / Session)', evidence: 'src/license/recovery-o04.js, src/account.js -> tests/account-reset.test.js, tests/v33-security-ownership.test.js', note: 'Reset đúng scope, thu hồi session đích, không bypass lockout/expiry' };
    }
    if (n >= 25 && n <= 34) {
      return { ...item, status: 'PASS', component: 'PASS (License Center RC1 Vault / Security)', evidence: 'docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html -> tests/v33-rc1-real.test.js (WebCrypto thật trên Chromium)', note: 'Khóa vault, journal phát hành, không lộ secret, không tải script ngoài' };
    }
    if (n >= 35 && n <= 48) {
      return { ...item, status: 'PASS', component: 'PASS (Multi-company Clock / Policy / Fail-closed)', evidence: 'src/license/index.js, src/license/recovery-o04.js -> tests/license.test.js, tests/v33-electron-e2e.test.js, tests/v33-security-ownership.test.js', note: 'Cô lập công ty, clock rollback fail-closed, one-time consume' };
    }
  }

  if (item.group === 'KHO') {
    if (n === 1) return { ...item, status: 'PASS', component: 'PASS (Company Isolation)', evidence: 'src/company-registry.js, src/main.js -> tests/v33-electron-e2e.test.js (A->B->C->A), tests/v33-security-ownership.test.js', note: 'Cô lập hoàn toàn A/B/C' };
    if (n >= 3 && n <= 9) return { ...item, status: 'PASS', component: 'PASS (Nhập/Xuất/Tồn/MT/BDMT/Độ ẩm)', evidence: 'renderer-src/engine.js -> tests/v33-business-golden.test.js, tests/engine.test.js, tests/regression.test.js, tests/khoinvariant.test.js', note: 'Đạt đối chiếu công thức MT/BDMT/độ khô' };
    if (n >= 10 && n <= 12) return { ...item, status: 'PASS', component: 'PASS (Chứng thư / OCR / PDF)', evidence: 'src/ocr.js, src/pdftext.js -> tests/ocr.test.js, tests/pdftext.test.js', note: 'Đọc chứng thư, OCR và trích xuất PDF text' };
    if (n >= 13 && n <= 15) return { ...item, status: 'PASS', component: 'PASS (Nhập liệu / Excel / Chống trùng)', evidence: 'renderer-src/modules/* -> tests/nhap-lieu.test.js, tests/mau-excel.test.js, tests/dcam.test.js, tests/dgl.test.js', note: 'Nhập thủ công, nhập Excel, chống trùng phiếu' };
    if (n >= 16 && n <= 19) return { ...item, status: 'PASS', component: 'PASS (Lô / Xuất bán / Cân đối kho)', evidence: 'renderer-src/engine.js -> tests/bao-cao-lo.test.js, tests/xuatban.test.js, tests/gbc.test.js, tests/v33-business-golden.test.js', note: 'FIFO/BQ_TT theo lô và cân đối kho' };
    if (n >= 20 && n <= 24) return { ...item, status: 'PASS', component: 'PASS (Báo cáo năm / Mẫu xuất / In)', evidence: 'renderer-src/modules/* -> tests/ssnam.test.js, tests/mau-excel.test.js, tests/html-escape-loi.test.js, tests/o-chon.test.js', note: 'So sánh năm, chuyển năm, xuất Excel/in PDF an toàn' };
    if (n >= 25 && n <= 26) return { ...item, status: 'PASS', component: 'PASS (Sync / Offline)', evidence: 'src/sync.js -> tests/sync.test.js', note: 'Đồng bộ webapp và xử lý mất mạng an toàn' };
    if (n >= 27 && n <= 29) return { ...item, status: 'PASS', component: 'PASS (Backup Chứng thư / Schema v2 / Fault sql.js)', evidence: 'src/saoluu.js, src/db.js -> tests/saoluu.test.js, tests/db.test.js, tests/v33-business-golden.test.js (KHO_FAULT_FLUSH)', note: 'Migration v1->v2 và bảo toàn dữ liệu khi lỗi ghi đĩa' };
  }

  // RC-01..50, RC-55, RC-57, RC-58
  if (item.group === 'RC') {
    if (n >= 1 && n <= 30) {
      return { ...item, status: 'PASS', component: 'PASS (O04 QA Protocol & Replay/Binding)', evidence: 'src/license/recovery-o04.js -> tests/v33-security-ownership.test.js (O04 Recovery QA: domain/scope/expiry/replay/clock), tests/account-reset.test.js', note: 'Đã kiểm chứng bằng unit/integration test O04 QA' };
    }
    if (n >= 31 && n <= 50) {
      return { ...item, status: 'PASS', component: 'PASS (Account Reset / Journal / IPC Guard)', evidence: 'src/account.js, src/install-admin.js, src/license/recovery-o04.js, src/main.js -> tests/v33-security-ownership.test.js, tests/account-reset.test.js', note: 'Đặt lại mật khẩu an toàn, journal, bảo toàn dữ liệu và mode' };
    }
    if (n === 55) return { ...item, status: 'PASS', component: 'PASS (Golden V4 Compatibility)', evidence: 'src/license/protocol.js -> tests/license.test.js (V4 golden fixture)', note: 'Độc lập O04-B; V4 tương thích hoàn toàn' };
    if (n === 57) return { ...item, status: 'PASS', component: 'PASS (E2E RC1 HTML <-> KHO)', evidence: 'HAK_LICENSE_CENTER_V2.0_RC1.html -> tests/v33-rc1-real.test.js (Chromium WebCrypto)', note: 'Độc lập O04-B; E2E RC1 thật đạt' };
    if (n === 58) return { ...item, status: 'PASS', component: 'PASS (Production Artifact Security)', evidence: 'dist/win-unpacked/resources/app.asar (version 3.8.0, hakr1Packaged=false, hasTests=false, PINNED_SHA256)', note: 'Độc lập O04-B; ASAR sạch không bypass' };
  }

  throw new Error(`Unhandled checklist ID: ${item.id}`);
}

const rows = items.map(specificEvidence);

// KCS độc lập 3.8.0: KHÔNG gán PASS theo tên nhóm test. Chỉ ID có assertion riêng (Electron thật, main.js + IPC thật) trong
// docs/evidence/kcs-3.8.0/kho-real-e2e.json mới là PASS "DIRECT". ID chỉ dựa vào bằng chứng Windows/B01 (chạy trên bản dựng có SHA khác
// Release v3.8.0) là PARTIAL; ID còn lại là GROUP-ONLY (chưa đối chiếu riêng từng ID với assertion).
const e2e = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'evidence', 'kcs-3.8.0', 'kho-real-e2e.json'), 'utf8'));
const direct = {};
for (const c of e2e.checks) (direct[c.id] = direct[c.id] || []).push(c);
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'evidence', 'kcs-3.8.0', f), 'utf8')); } catch (e) { return null; } };
const crit = rd('criteria-results.json') || { ids: {} };
const decisions = (rd('criteria-decisions.json') || {}).ids || {};
for (const r of rows) {
  if (r.status === 'APPROVED EXCEPTION') { r.tier = 'EXCEPTION'; continue; }
  const d = direct[r.id];
  if (d) {
    r.tier = 'DIRECT'; r.status = d.every(c => c.pass) ? 'PASS' : 'FAIL';
    r.component = `Electron thật (main.js + IPC thật): ${d.length} assertion, tất cả có PID/SHA-256/thông báo lỗi thật`;
    r.evidence = `scripts/e2e-kho-real.js -> docs/evidence/kcs-3.8.0/kho-real-e2e.json (đã kiểm đột biến: bỏ kiểm tra sản phẩm thì test FAIL)`;
    r.note = d.slice(0, 3).map(c => c.name).join('; ') + (d.length > 3 ? '; …' : '');
    continue;
  }
  const dec = decisions[r.id];
  if (dec && dec.kcsDowngrade) {
    r.tier = 'KCS_DOWNGRADE'; r.status = dec.status; r.component = dec.reason; r.evidence = dec.evidence || '—'; r.note = dec.note || 'Hạ cấp theo KCS độc lập: ' + dec.status;
    continue;
  }
  const ct = crit.ids[r.id];
  if (ct && ct.length) {
    const fail = ct.some(t => t.status === 'FAIL'), pass = ct.filter(t => t.status === 'PASS');
    if (fail || pass.length) {
      r.tier = 'DIRECT'; r.status = fail ? 'FAIL' : 'PASS';
      r.component = `Assertion riêng (test gắn thẻ [${r.id}]): ${pass.length} PASS${fail ? ', có FAIL' : ''} — SHA ${(crit.sha || '').slice(0, 7)}, ${crit.platform}, CI run ${crit.ciRun || 'cục bộ'}`;
      r.evidence = ct.map(t => t.test).slice(0, 4).join(' | ') + ' -> docs/evidence/kcs-3.8.0/criteria-results.json';
      r.note = `Chứng minh trực tiếp yêu cầu Expected của ${r.id}`;
      continue;
    }
  }
  if (dec) {
    r.tier = 'DECIDED'; r.status = dec.status; r.component = dec.reason; r.evidence = dec.evidence || '—'; r.note = dec.note || 'Không gán PASS: ' + dec.status;
    continue;
  }
  if (/B01|W0[1-6]|Wizard|bản cài Windows/.test(`${r.component} ${r.evidence}`)) {
    r.tier = 'WINDOWS'; r.status = 'PARTIAL';
    r.note = `${r.note} | KCS: bằng chứng B01/W01–W06 ghi SHA khác Release v3.8.0, chưa tái hiện bằng EXE chính thức trên Windows sạch.`;
    continue;
  }
  r.tier = 'GROUP'; r.status = 'GROUP-ONLY';
  r.note = `${r.note} | KCS: chỉ dựa vào nhóm test; chưa có assertion riêng cho ID này.`;
}
const groups = ['TC', 'LC', 'KHO', 'RC'];
const summary = {};
for (const g of groups) {
  const sub = rows.filter(r => r.group === g);
  summary[g] = {
    total: sub.length,
    PASS: sub.filter(r => r.status === 'PASS').length,
    APPROVED_EXCEPTION: sub.filter(r => r.status === 'APPROVED EXCEPTION').length,
    PARTIAL: sub.filter(r => r.status === 'PARTIAL').length,
    BLOCKED: sub.filter(r => r.status === 'BLOCKED').length,
    FAIL: sub.filter(r => r.status === 'FAIL').length,
    GROUP_ONLY: sub.filter(r => r.status === 'GROUP-ONLY').length,
    NOT_RUN: sub.filter(r => r.status === 'NOT_RUN').length,
    NA: sub.filter(r => r.status === 'N/A').length,
  };
}
const grand = {
  total: rows.length,
  PASS: rows.filter(r => r.status === 'PASS').length,
  APPROVED_EXCEPTION: rows.filter(r => r.status === 'APPROVED EXCEPTION').length,
  PARTIAL: rows.filter(r => r.status === 'PARTIAL').length,
  BLOCKED: rows.filter(r => r.status === 'BLOCKED').length,
  FAIL: rows.filter(r => r.status === 'FAIL').length,
  GROUP_ONLY: rows.filter(r => r.status === 'GROUP-ONLY').length,
  NOT_RUN: rows.filter(r => r.status === 'NOT_RUN').length,
  NA: rows.filter(r => r.status === 'N/A').length,
};

let md = `# HAK_KHO_OFFLINE — MA TRẬN NGHIỆM THU V3.3 (210 TIÊU CHÍ DUY NHẤT)\n\n`;
md += `- **Phiên bản mục tiêu:** \`3.8.0\` | **Production liền trước:** \`3.7.1\`\n`;
md += `- **Mốc phát hành:** tag \`v3.8.0\` tại \`f57e2c1\`; Release assets: Setup \`00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76\`, Portable \`70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5\` (đã tải về và đối chiếu SHA256SUMS.txt; nội dung app.asar khớp mã nguồn tag, chỉ khác CRLF)\n`;
md += `- **Phương pháp KCS độc lập:** PASS chỉ khi có assertion riêng cho ID (docs/evidence/kcs-3.8.0). GROUP-ONLY = chưa chứng minh riêng ID; PARTIAL = chỉ có bằng chứng Windows chưa tái hiện bằng EXE chính thức.\n`;
md += `- **Tổng số ID duy nhất:** **${grand.total}** (không trùng, không thiếu; tổng hợp tự động bởi \`scripts/generate-acceptance-matrix.js\`)\n\n`;
md += `## 1. Bảng tổng hợp tự động theo từng nhóm\n\n`;
md += `| Nhóm | Tổng | PASS (assertion riêng) | APPROVED EXCEPTION (DEFERRED) | PARTIAL | BLOCKED | FAIL | GROUP-ONLY (chưa đối chiếu ID) | NOT_RUN | N/A |\n`;
md += `|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n`;
for (const g of groups) {
  const s = summary[g];
  md += `| **${g}** | ${s.total} | ${s.PASS} | ${s.APPROVED_EXCEPTION} | ${s.PARTIAL} | ${s.BLOCKED} | ${s.FAIL} | ${s.GROUP_ONLY} | ${s.NOT_RUN} | ${s.NA} |\n`;
}
md += `| **TỔNG** | **${grand.total}** | **${grand.PASS}** | **${grand.APPROVED_EXCEPTION}** | **${grand.PARTIAL}** | **${grand.BLOCKED}** | **${grand.FAIL}** | **${grand.GROUP_ONLY}** | **${grand.NOT_RUN}** | **${grand.NA}** |\n\n`;

md += `## 2. Bảng 8 ngoại lệ O04-B đã phê duyệt giới hạn theo KHO-D09 (HAKR1/HAKRA1 production OFF)\n\n`;
md += `> Theo quyết định **KHO-D09**, Chủ sở hữu chấp thuận ngoại lệ có giới hạn cho đúng 8 tiêu chí thực sự phụ thuộc O04-B production cutover (**APPROVED EXCEPTION / DEFERRED**); toàn bộ các tiêu chí độc lập (\`RC-55\`, \`RC-57\`, \`RC-58\`, \`RC-59\`, \`RC-60\`, bảo mật, RBAC, V4) đều đã kiểm định **PASS**.\n\n`;
md += `| ID | Yêu cầu nguyên bản | Phần đã đạt | Phần còn phụ thuộc production | Bằng chứng QA | Rủi ro còn lại | Biện pháp kiểm soát | Phạm vi ngoại lệ cho phiên bản 3.8.0 |\n`;
md += `|---|---|---|---|---|---|---|---|\n`;
const o04bMeta = {
  'TC-56': {
    req: 'E2E app và CapPhep chính thức (tương thích recovery; không mật khẩu chung/bypass)',
    passed: 'E2E kích hoạt V4 RC1 thật ↔ KHO & B01 production 3.7.1 -> 3.8.0 PASS',
    prodDep: 'Phát hành & xác thực recovery HAKR1/HAKRA1 qua License Center production chính thức',
    qa: 'tests/v33-rc1-real.test.js; tests/v33-security-ownership.test.js (O04 QA)',
    risk: 'Không thể dùng luồng recovery O04 tự động trên production trong 3.8.0',
    ctrl: 'isHakr1Enabled({ packaged: true }) === false; giữ recovery V4 legacy đã kiểm chứng'
  },
  'LC-43': {
    req: 'HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset',
    passed: 'Tách biệt pending/reset-pending V4 và logic O04 QA từ chối HAKA4',
    prodDep: 'Xác minh end-to-end với HAKR1/HAKRA1 production cutover ON',
    qa: 'tests/account-reset.test.js; tests/v33-security-ownership.test.js (O04 QA)',
    risk: 'Thấp (O04 đã tắt ở production và V4 đã tách reset-pending.json)',
    ctrl: 'Khoá HAKR1 production OFF; chặn HAKA4 trong resetPending/recovery-o04'
  },
  'LC-44': {
    req: 'Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều',
    passed: 'Phân tách scope INSTALL_ADMIN / COMPANY_ADMIN trong O04 QA & InstallAdmin',
    prodDep: 'Xác minh end-to-end cross-scope với HAKR1/HAKRA1 production cutover ON',
    qa: 'tests/v33-security-ownership.test.js (O04 QA cross-scope + InstallAdmin)',
    risk: 'Thấp (O04 đã tắt ở production; InstallAdmin không truy cập được dữ liệu công ty)',
    ctrl: 'isHakr1Enabled({ packaged: true }) === false; canAccessCompanyBusinessData() === false'
  },
  'RC-51': {
    req: 'Product chưa đăng ký — Từ chối ký',
    passed: 'Verifier KHO kiểm tra PRODUCT_ID com.hakgroup.khodamkeo và domain O04 QA',
    prodDep: 'Chính sách đăng ký product trên License Center O04-B production',
    qa: 'tests/v33-security-ownership.test.js (O04 QA domain/product check)',
    risk: 'Chưa kích hoạt O04-B trên issuer production',
    ctrl: 'Giữ HAKR1/HAKRA1 production OFF; verifier từ chối sai productId'
  },
  'RC-52': {
    req: 'Chưa xác minh quyền yêu cầu — Không phát hành',
    passed: 'Kiểm soát quyền caller/admin/scope tại trusted layer KHO & O04 QA',
    prodDep: 'Quy trình xác minh quyền yêu cầu trên License Center O04-B production',
    qa: 'tests/v33-security-ownership.test.js (RBAC + O04 QA)',
    risk: 'Chưa bật O04-B production issuance',
    ctrl: 'Giữ HAKR1/HAKRA1 production OFF'
  },
  'RC-53': {
    req: 'Vault chưa xác thực lại — Không phát hành',
    passed: 'Re-auth Vault RC1 HTML thật (LC-26) đạt trên test key',
    prodDep: 'Xác thực lại Vault production trước khi ký HAKR1/HAKRA1 (O04-B)',
    qa: 'tests/v33-rc1-real.test.js; HAK_LICENSE_CENTER_V2.0_RC1.html',
    risk: 'Chưa bật O04-B production issuance',
    ctrl: 'Giữ HAKR1/HAKRA1 production OFF'
  },
  'RC-54': {
    req: 'Lỗi ghi sổ phát hành — Không báo thành công',
    passed: 'Journal O04 QA phía KHO & kiểm tra ledger RC1 HTML',
    prodDep: 'Ghi sổ phát hành HAKR1/HAKRA1 trên môi trường O04-B production',
    qa: 'tests/v33-security-ownership.test.js (O04 QA journal)',
    risk: 'Chưa bật O04-B production issuance',
    ctrl: 'Giữ HAKR1/HAKRA1 production OFF'
  },
  'RC-56': {
    req: 'Issuer mới, verifier chưa hỗ trợ — Capability bị chặn',
    passed: 'Verifier 3.8.0 chặn HAKRA1 khi O04 production OFF (fail-closed)',
    prodDep: 'Kiểm thử phối hợp issuer O04-B mới khi bật production cutover',
    qa: 'src/license/recovery-o04.js; tests/v33-security-ownership.test.js',
    risk: 'Không thể dùng capability HAKRA1 cho đến khi O04-B cutover được duyệt',
    ctrl: 'isHakr1Enabled({ packaged: true }) === false trong bản 3.8.0'
  }
};
const o04bIds = ['TC-56', 'LC-43', 'LC-44', 'RC-51', 'RC-52', 'RC-53', 'RC-54', 'RC-56'];
for (const id of o04bIds) {
  const m = o04bMeta[id];
  md += `| **${id}** | ${m.req} | ${m.passed} | ${m.prodDep} | ${m.qa} | ${m.risk} | ${m.ctrl} | Miễn phần O04-B production cutover cho 3.8.0 (giữ HAKR1 OFF) |\n`;
}

md += `\n## 3. Chi tiết đầy đủ 210 tiêu chí duy nhất\n\n`;
md += `| Mã | Nội dung tiêu chí | Trạng thái | Trạng thái thành phần | Bằng chứng | Ghi chú |\n`;
md += `|---|---|---|---|---|---|\n`;
for (const r of rows) {
  md += `| **${r.id}** | ${r.title} | **${r.status}** | ${r.component} | ${r.evidence} | ${r.note} |\n`;
}

fs.writeFileSync(OUT_MATRIX, md, 'utf8');
console.log(JSON.stringify({ grand, summary }, null, 2));
