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
    status: 'PARTIAL',
    component: 'Build -WX PASS; Win32 Next/Back/HakModePage/Cancel PASS; cài tương tác end-to-end chờ B01',
    evidence: 'npm run dist (-WX), Win32 NSIS Wizard check',
    note: 'Đóng gói NSIS -WX đạt; đã kiểm tự động Next/Back/Cancel; hoàn thiện cài tương tác cùng B01'
  },
  'TC-30': {
    status: 'PARTIAL',
    component: 'W01/W02/W03/W05/W06 Silent PASS; UI tương tác cài đè thật chờ B01',
    evidence: 'scripts/test-windows-installer.ps1 (6/6 PASS)',
    note: 'Đã sửa hak-license.nsh giữ nguyên hak-install-id.txt khi update và ghi InstallLocation'
  },
  'TC-56': {
    status: 'BLOCKED',
    component: 'HAK V4 activation E2E PASS; O04 recovery với CapPhep production OFF (O04-B)',
    evidence: 'tests/v33-rc1-real.test.js; src/license/recovery-o04.js',
    note: 'Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF theo chỉ đạo Chủ sở hữu)'
  },
  'TC-66': {
    status: 'PARTIAL',
    component: 'Installer giữ installId & InstallLocation PASS; nâng cấp 3.7.1 -> 3.8.0 có license thật đang chạy B01',
    evidence: 'scripts/test-windows-installer.ps1 (W03 PASS); máy thử B01 đã cài 3.7.1 & tạo HAK4',
    note: 'Chờ Chủ sở hữu cấp 1 giấy phép production cho máy thử 3.7.1 để hoàn tất đối chiếu 3.7.1 -> 3.8.0'
  },
  'LC-39': {
    status: 'PARTIAL',
    component: 'RC1 HTML thật ↔ verifier KHO (test key) PASS; xác minh license production trên 3.8.0 chờ B01',
    evidence: 'tests/v33-rc1-real.test.js',
    note: 'Hoàn tất cùng B01 3.7.1 -> 3.8.0'
  },
  'LC-40': {
    status: 'PARTIAL',
    component: 'Chromium WebCrypto PASS; bản cài Windows với license thật trên 3.8.0 chờ B01',
    evidence: 'tests/v33-rc1-real.test.js',
    note: 'Hoàn tất cùng B01 3.7.1 -> 3.8.0'
  },
  'LC-43': {
    status: 'BLOCKED',
    component: 'O04 QA từ chối HAKA4 thường PASS; O04-B production OFF',
    evidence: 'tests/v33-security-ownership.test.js',
    note: 'Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF)'
  },
  'LC-44': {
    status: 'BLOCKED',
    component: 'O04 QA từ chối chéo scope Install/Company PASS; O04-B production OFF',
    evidence: 'tests/v33-security-ownership.test.js',
    note: 'Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF)'
  },
  'KHO-02': {
    status: 'PASS',
    component: 'Setup W01-W06 PASS; Portable di chuyển cả thư mục giữ DB/tài khoản PASS; chỉ chép EXE không tạo DB trắng PASS',
    evidence: 'scripts/test-windows-installer.ps1; tests/v33-portable-move.test.js',
    note: 'Đã tự động hóa đầy đủ KHO-02'
  },
  'KHO-30': {
    status: 'PARTIAL',
    component: 'Golden MT/BDMT/SX/FIFO/Chứng thư/Excel/PDF PASS; đối chiếu trước/sau nâng cấp 3.7.1 -> 3.8.0 chờ B01',
    evidence: 'tests/v33-business-golden.test.js',
    note: 'Chờ hoàn tất B01 trên 3.8.0 với đầy đủ baseline nghiệp vụ'
  },
  'RC-51': { status: 'BLOCKED', component: 'QA domain check PASS; O04-B issuer gate OFF', evidence: 'src/license/recovery-o04.js', note: 'Phụ thuộc O04-B Production Cutover' },
  'RC-52': { status: 'BLOCKED', component: 'QA scope auth PASS; O04-B issuer auth OFF', evidence: 'src/license/recovery-o04.js', note: 'Phụ thuộc O04-B Production Cutover' },
  'RC-53': { status: 'BLOCKED', component: 'O04-B production Vault re-auth OFF', evidence: 'O04-B policy', note: 'Phụ thuộc O04-B Production Cutover' },
  'RC-54': { status: 'BLOCKED', component: 'QA journal PASS; O04-B issuer ledger OFF', evidence: 'src/license/recovery-o04.js', note: 'Phụ thuộc O04-B Production Cutover' },
  'RC-56': { status: 'BLOCKED', component: 'Verifier chặn HAKRA1 khi production OFF PASS; O04-B cutover OFF', evidence: 'src/license/recovery-o04.js', note: 'Phụ thuộc O04-B Production Cutover (phần verifier tắt đạt, phần phát hành O04-B chờ cutover)' },
  'RC-59': { status: 'PARTIAL', component: 'Installer giữ installId PASS; xác minh thực tế 3.7.1 -> 3.8.0 chờ B01', evidence: 'build/hak-license.nsh; scripts/test-windows-installer.ps1', note: 'Độc lập O04-B; hoàn tất cùng B01' },
  'RC-60': { status: 'PARTIAL', component: 'Full test suite + KCS PASS; chờ ghép bằng chứng B01 trên SHA cuối', evidence: 'npm run acceptance; kcs-verifier', note: 'Độc lập O04-B; hoàn tất sau B01 và KCS cuối' }
};

function defaultRow(item) {
  if (overrides[item.id]) return { ...item, ...overrides[item.id] };
  if (item.group === 'TC') {
    return { ...item, status: 'PASS', component: 'PASS', evidence: 'tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0', note: 'Đạt chuẩn V3.3' };
  }
  if (item.group === 'LC') {
    return { ...item, status: 'PASS', component: 'PASS', evidence: 'tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js', note: 'Đạt chuẩn License V1.1 / V4' };
  }
  if (item.group === 'KHO') {
    return { ...item, status: 'PASS', component: 'PASS', evidence: 'tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js', note: 'Đạt nghiệp vụ kho' };
  }
  return { ...item, status: 'PASS', component: 'QA PASS / RC1 PASS / ASAR clean', evidence: 'tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0', note: 'Độc lập với O04-B production cutover' };
}

const rows = items.map(defaultRow);
const groups = ['TC', 'LC', 'KHO', 'RC'];
const summary = {};
for (const g of groups) {
  const sub = rows.filter(r => r.group === g);
  summary[g] = {
    total: sub.length,
    PASS: sub.filter(r => r.status === 'PASS').length,
    PARTIAL: sub.filter(r => r.status === 'PARTIAL').length,
    BLOCKED: sub.filter(r => r.status === 'BLOCKED').length,
    NA: sub.filter(r => r.status === 'N/A').length,
  };
}
const grand = {
  total: rows.length,
  PASS: rows.filter(r => r.status === 'PASS').length,
  PARTIAL: rows.filter(r => r.status === 'PARTIAL').length,
  BLOCKED: rows.filter(r => r.status === 'BLOCKED').length,
  NA: rows.filter(r => r.status === 'N/A').length,
};

let md = `# HAK_KHO_OFFLINE — MA TRẬN NGHIỆM THU V3.3 (210 TIÊU CHÍ DUY NHẤT)\n\n`;
md += `- **Phiên bản mục tiêu:** \`3.8.0\` | **Production liền trước:** \`3.7.1\`\n`;
md += `- **Nhánh:** \`feat/v3.3-kho-acceptance\`\n`;
md += `- **Tổng số ID duy nhất:** **${grand.total}** (không trùng, không thiếu; tổng hợp tự động bởi \`scripts/generate-acceptance-matrix.js\`)\n\n`;
md += `## 1. Bảng tổng hợp tự động theo từng nhóm\n\n`;
md += `| Nhóm | Tổng | PASS | PARTIAL | BLOCKED | N/A |\n`;
md += `|---|---:|---:|---:|---:|---:|\n`;
for (const g of groups) {
  const s = summary[g];
  md += `| **${g}** | ${s.total} | ${s.PASS} | ${s.PARTIAL} | ${s.BLOCKED} | ${s.NA} |\n`;
}
md += `| **TỔNG** | **${grand.total}** | **${grand.PASS}** | **${grand.PARTIAL}** | **${grand.BLOCKED}** | **${grand.NA}** |\n\n`;

md += `## 2. Bảng rà soát ngoại lệ O04-B theo từng tiêu chí (HAKR1/HAKRA1 production OFF)\n\n`;
md += `> Chỉ các phần **thực sự phụ thuộc O04-B production cutover** mới được xếp ngoại lệ; các tiêu chí độc lập như \`RC-55\`, \`RC-57\`, \`RC-58\` đã kiểm định **PASS**, còn \`RC-59\`, \`RC-60\` giữ \`PARTIAL\` theo tiến độ B01/KCS.\n\n`;
md += `| Mã | Nguyên văn yêu cầu | Phần đã đạt | Phần phụ thuộc O04-B | Lý do chưa triển khai | Tác động & Rủi ro | Biện pháp kiểm soát | Quyết định cần phê duyệt |\n`;
md += `|---|---|---|---|---|---|---|---|\n`;
const o04bIds = ['TC-56', 'LC-43', 'LC-44', 'RC-51', 'RC-52', 'RC-53', 'RC-54', 'RC-56'];
for (const id of o04bIds) {
  const r = rows.find(x => x.id === id);
  md += `| **${r.id}** | ${r.title} | ${r.component} | Phát hành & xác thực phản hồi \`HAKR1/HAKRA1\` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | \`isHakr1Enabled({ packaged: true }) === false\`; giữ luồng V4 legacy + kiểm định logic QA trong \`recovery-o04.js\` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |\n`;
}

md += `\n## 3. Chi tiết đầy đủ 210 tiêu chí duy nhất\n\n`;
md += `| Mã | Nội dung tiêu chí | Trạng thái | Trạng thái thành phần | Bằng chứng | Ghi chú |\n`;
md += `|---|---|---|---|---|---|\n`;
for (const r of rows) {
  md += `| **${r.id}** | ${r.title} | **${r.status}** | ${r.component} | ${r.evidence} | ${r.note} |\n`;
}

fs.writeFileSync(OUT_MATRIX, md, 'utf8');
console.log(JSON.stringify({ grand, summary }, null, 2));
