'use strict';
// Bằng chứng theo tiêu chí TC: cấp phép HAK theo từng công ty (dùng khóa QA riêng, dịch vụ cấp phép thật của app, máy giả lập).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const P = require('../../src/license/protocol');
const L = require('../../src/license');
const CC = require('../../src/license/company-check');
const { Store } = require('../../src/db');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const CTY_A = { TenCty: 'CÔNG TY A', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111' };
const CTY_B = { TenCty: 'CÔNG TY B', DiaChi: '2 Đường B', MST: '0312345678', SDT: '' };
const DAY = 86400;
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tc-lic-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function service(dir, over = {}) {
  const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
  return L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: false, exeDir: dir, env: { HAK_LICENSE_QA_KEY: keyFile }, reader: async () => READER, ...over });
}
async function activate(svc, company, opts = {}) {
  const s = await svc.pending(true); const r = issue(issuer, s.wire, { company, ...opts });
  await svc.submitResponse(r.code);
  return svc.submitSetup(Buffer.from(r.file));
}
const lic = (p, c) => assert.rejects(p, e => e instanceof P.LicenseError && e.code === c, `cần lỗi "${c}"`);
const T0 = Math.floor(Date.now() / 1000);

crit('TC-02', 'HAKA4/.haksetup của công ty B không nạp được vào hồ sơ A: bị từ chối, license cũ của A nguyên vẹn byte-for-byte', async () => {
  const dir = mk(), dirB = mk();
  try {
    const svcA = service(dir, { dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    await activate(svcA, CTY_A);
    const licA = sha(svcA.files.license);
    // (1) mã HAKA4 phát cho một yêu cầu khác (ứng dụng/hồ sơ B) không mở được yêu cầu của A
    const svcB = service(dirB, { dataCompany: () => ({ mst: CTY_B.MST, ten: CTY_B.TenCty }) });
    const sB = await svcB.pending(true), respB = issue(issuer, sB.wire, { company: CTY_B });
    const sA = await svcA.pending(true); // đang xin cấp lại cho A
    await lic(svcA.submitResponse(respB.code), 'signature');
    assert.equal(sha(svcA.files.license), licA);
    // (2) ngay cả khi HAK cấp nhầm file công ty B cho đúng yêu cầu của A: bị chặn do dữ liệu của A gắn MST A
    const wrong = issue(issuer, sA.wire, { company: CTY_B });
    await svcA.submitResponse(wrong.code);
    const err = await svcA.submitSetup(Buffer.from(wrong.file)).catch(e => e);
    assert.ok(err instanceof P.LicenseError && err.code === 'company-mismatch');
    assert.equal(sha(svcA.files.license), licA, 'license cũ nguyên vẹn');
    const v = await svcA.check();
    assert.equal(v.ok, true); assert.equal(v.company.MST, CTY_A.MST);
    // (3) file của B không nạp được vào app B bằng mã của A
    await lic(svcB.submitResponse(issue(issuer, sA.wire, { company: CTY_A }).code), 'signature');
    assert.equal(fs.existsSync(svcB.files.license), false);
  } finally { rm(dir); rm(dirB); }
});

crit('TC-04', 'License của A hết hạn: gate của A từ chối (expired), license của B và C vẫn hợp lệ, file license của B/C không bị đổi', async () => {
  const dirs = [mk(), mk(), mk()];
  try {
    const exp = T0 + 100;
    const svcs = [];
    for (const [i, c] of [CTY_A, CTY_B, { ...CTY_B, TenCty: 'CÔNG TY C', MST: '0100109106' }].entries()) {
      const svc = service(dirs[i], { now: () => T0 + 10 });
      await activate(svc, c, { issuedAt: T0 - 60, expiresAt: i === 0 ? exp : T0 + 30 * DAY });
      svcs.push(c);
    }
    const before = dirs.map(d => sha(path.join(d, 'license', 'license.json')));
    const at = T0 + 200; // A đã hết hạn, B/C còn
    const checks = await Promise.all(dirs.map(d => service(d, { now: () => at }).check()));
    assert.equal(checks[0].ok, false); assert.equal(checks[0].code, 'expired');
    assert.equal(checks[1].ok, true); assert.equal(checks[2].ok, true);
    assert.equal(checks[1].company.MST, CTY_B.MST);
    assert.deepEqual(dirs.map(d => sha(path.join(d, 'license', 'license.json'))), before);
    // trước hạn: cả ba hợp lệ
    assert.ok((await service(dirs[0], { now: () => T0 + 50 }).check()).ok);
  } finally { dirs.forEach(rm); }
});

test('một phần TC-05: lùi đồng hồ rồi mở công ty khác - mốc giờ lớn nhất vẫn được dùng, không công ty nào reset mốc (chưa có test migration clock)', async () => {
  const dirA = mk(), dirB = mk();
  try {
    let hw = 0, real = T0;
    const mkSvc = d => service(d, { now: () => real, highWater: () => hw });
    const a = mkSvc(dirA), b = mkSvc(dirB);
    await activate(a, CTY_A, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });
    await activate(b, CTY_B, { issuedAt: T0 - 60, expiresAt: T0 + 10 * DAY });
    hw = T0 + 5 * DAY; real = T0 + 1 * DAY; // lùi 4 ngày sau khi đã dùng tới ngày 5
    const va = await a.check(), vb = await b.check();
    for (const v of [va, vb]) { assert.ok(v.ok); assert.ok(v.clockBehind >= 4 * DAY - 5); assert.equal(v.effectiveNow, hw); }
    assert.equal(hw, T0 + 5 * DAY, 'mốc giờ không bị hạ bởi việc mở công ty');
    hw = T0 + 15 * DAY; // quá hạn theo mốc giờ lớn nhất
    for (const s of [a, b]) { const v = await s.check(); assert.equal(v.ok, false); assert.equal(v.code, 'expired'); assert.match(v.message, /Đồng hồ máy đang chậm/); }
    assert.match(CC.clockNotice(4 * DAY).text, /không kéo dài được giấy phép/);
  } finally { rm(dirA); rm(dirB); }
});

crit('TC-06', 'Gia hạn khác MST hoặc khác product bị từ chối TRƯỚC khi ghi: license.json không đổi, yêu cầu đang chờ còn nguyên', async () => {
  const dir = mk();
  try {
    const svc = service(dir, { dataCompany: () => ({ mst: CTY_A.MST, ten: CTY_A.TenCty }) });
    await activate(svc, CTY_A, { expiresAt: T0 + 5 * DAY });
    const licSha = sha(svc.files.license);
    const s = await svc.pending(true);
    // khác MST
    const other = issue(issuer, s.wire, { company: CTY_B });
    await svc.submitResponse(other.code);
    await lic(svc.submitSetup(Buffer.from(other.file)), 'company-mismatch');
    assert.equal(sha(svc.files.license), licSha);
    assert.ok(fs.existsSync(svc.files.pending), 'yêu cầu còn nguyên để HAK cấp lại');
    // khác product: phản hồi cho ứng dụng khác (cùng máy) không mở được yêu cầu của app này
    const foreign = P.newSession('com.hakgroup.baocaongay', await svc.machine());
    const fr = issue(issuer, foreign.wire, { company: CTY_A });
    await lic(svc.submitResponse(fr.code), 'signature');
    // file đúng khóa nhưng product trong yêu cầu khác: openSetup từ chối
    await svc.submitResponse(other.code);
    await lic(svc.submitSetup(Buffer.from(fr.file)), 'request');
    assert.equal(sha(svc.files.license), licSha);
    // cùng MST được chấp nhận (gia hạn đúng) và cập nhật hạn
    const ok = issue(issuer, s.wire, { company: CTY_A, expiresAt: T0 + 90 * DAY });
    await svc.submitResponse(ok.code);
    const out = await svc.submitSetup(Buffer.from(ok.file));
    assert.equal(out.expiresAt, T0 + 90 * DAY);
  } finally { rm(dir); }
});

crit('TC-07', 'Hủy hoặc lỗi gia hạn giữ nguyên license cũ và dữ liệu cũ', async () => {
  const dir = mk();
  try {
    const st = new Store(dir); await st.open('3.8.0');
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 9, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    const dbSha = sha(path.join(dir, 'kho.sqlite'));
    const svc = service(dir);
    await activate(svc, CTY_A, { expiresAt: T0 + 20 * DAY });
    const licSha = sha(svc.files.license);
    const s = await svc.pending(true); // người dùng bấm "Cập nhật giấy phép"
    // hủy: đóng cửa sổ, không làm gì → license vẫn dùng được
    assert.equal(sha(svc.files.license), licSha);
    assert.ok((await svc.check()).ok);
    // lỗi: mã sai, file sai/hỏng/quá lớn, file hết hạn
    await assert.rejects(svc.submitResponse('HAKA4.khong-hop-le'), e => e instanceof P.LicenseError);
    await lic(svc.submitSetup(Buffer.from('rac')), 'order');
    const good = issue(issuer, s.wire, { company: CTY_A });
    await svc.submitResponse(good.code);
    await lic(svc.submitSetup(Buffer.from('rac')), 'format');
    await lic(svc.submitSetup(Buffer.alloc(70000, 97)), 'format');
    await lic(svc.submitSetup(Buffer.from(issue(issuer, s.wire, { company: CTY_A, issuedAt: T0 - 7200, expiresAt: T0 - 60 }).file)), 'expired');
    assert.equal(sha(svc.files.license), licSha, 'license cũ nguyên vẹn sau mọi lỗi');
    const v = await svc.check(); assert.ok(v.ok); assert.equal(v.expiresAt, T0 + 20 * DAY);
    assert.equal(sha(path.join(dir, 'kho.sqlite')), dbSha, 'dữ liệu không đổi');
  } finally { rm(dir); }
});

crit('TC-14', 'Crash từng pha gia hạn: ghi license lỗi/ngắt không tạo trạng thái nửa commit; license hỏng một phần fail closed; thử lại thành công', async () => {
  const dir = mk();
  const realRename = fs.renameSync, realUnlink = fs.unlinkSync;
  try {
    const svc = service(dir);
    await activate(svc, CTY_A, { expiresAt: T0 + 10 * DAY });
    const oldSha = sha(svc.files.license);
    const s = await svc.pending(true);
    const next = issue(issuer, s.wire, { company: { ...CTY_A, DiaChi: 'Địa chỉ mới' }, expiresAt: T0 + 60 * DAY });
    // pha 1: crash sau khi nhập mã HAKA4 (pending đã ghi unlock) → khởi động lại vẫn nạp được file
    await svc.submitResponse(next.code);
    const svc2 = service(dir);
    assert.equal(sha(svc.files.license), oldSha);
    // pha 2: crash ngay lúc đổi tên license.json.tmp → license.json
    fs.renameSync = (from, to) => { if (path.basename(to) === 'license.json') { fs.renameSync = realRename; throw new Error('EIO giả lập'); } return realRename(from, to); };
    await assert.rejects(svc2.submitSetup(Buffer.from(next.file)), /EIO/);
    fs.renameSync = realRename;
    assert.equal(sha(svc.files.license), oldSha, 'license cũ không bị đổi');
    const v1 = await svc.check(); assert.ok(v1.ok); assert.equal(v1.expiresAt, T0 + 10 * DAY);
    assert.ok(fs.existsSync(svc.files.pending), 'yêu cầu còn để thử lại');
    // pha 3: chạy lại thành công
    const out = await service(dir).submitSetup(Buffer.from(next.file));
    assert.equal(out.expiresAt, T0 + 60 * DAY);
    const v2 = await service(dir).check(); assert.ok(v2.ok); assert.equal(v2.company.DiaChi, 'Địa chỉ mới');
    // pha 4: crash sau khi ghi license nhưng trước khi xóa pending (xóa lỗi) → license mới hợp lệ, không có trạng thái lai
    const s3 = await svc.pending(true); const n3 = issue(issuer, s3.wire, { company: CTY_A, expiresAt: T0 + 70 * DAY });
    await svc.submitResponse(n3.code);
    fs.unlinkSync = f => { if (path.basename(f) === 'pending.json') { fs.unlinkSync = realUnlink; throw new Error('EBUSY giả lập'); } return realUnlink(f); };
    await svc.submitSetup(Buffer.from(n3.file));
    fs.unlinkSync = realUnlink;
    const v3 = await service(dir).check(); assert.ok(v3.ok); assert.equal(v3.expiresAt, T0 + 70 * DAY);
    // pha 5: license.json bị cắt dở (mất điện khi ghi bằng công cụ ngoài) → không mở trạng thái hợp lệ giả
    const text = fs.readFileSync(svc.files.license, 'utf8');
    fs.writeFileSync(svc.files.license, text.slice(0, Math.floor(text.length / 2)));
    const v4 = await service(dir).check(); assert.equal(v4.ok, false); assert.equal(v4.code, 'missing');
  } finally { fs.renameSync = realRename; fs.unlinkSync = realUnlink; rm(dir); }
});

crit('TC-41', 'Trường optional rỗng vẫn mở khóa đúng; trường required (tên, MST) thiếu thì bị từ chối; chính sách bắt buộc theo bản đóng gói', async () => {
  const dir = mk();
  try {
    const svc = service(dir);
    const s = await svc.pending(true);
    const empty = issue(issuer, s.wire, { company: { TenCty: 'CÔNG TY CHỈ BẮT BUỘC', MST: '0401447476' } }); // DiaChi, SDT, MaHS, NhaMay... để trống
    await svc.submitResponse(empty.code);
    const out = await svc.submitSetup(Buffer.from(empty.file));
    assert.equal(out.company.DiaChi, ''); assert.equal(out.company.SDT, '');
    assert.ok((await svc.check()).ok, 'optional rỗng vẫn mở khóa');
    for (const company of [{ TenCty: 'Không MST' }, { MST: '0401447476' }, { TenCty: '  ', MST: '0401447476' }, {}]) {
      const dir2 = mk();
      try {
        const sv = service(dir2); const q = await sv.pending(true); const r = issue(issuer, q.wire, { company });
        await sv.submitResponse(r.code);
        await lic(sv.submitSetup(Buffer.from(r.file)), 'company-missing');
        assert.equal(fs.existsSync(sv.files.license), false);
      } finally { rm(dir2); }
    }
    // chính sách bắt buộc: bản đóng gói luôn bắt buộc; chạy từ mã nguồn bỏ qua trừ khi bật cờ
    assert.equal(L.enforced({ packaged: true, env: {} }), true);
    assert.equal(L.enforced({ packaged: false, env: {} }), false);
    assert.equal(L.enforced({ packaged: false, env: { HAK_LICENSE_ENFORCE: '1' } }), true);
    const skipped = await L.gate({ app: { isPackaged: false } });
    assert.deepEqual({ ok: skipped.ok, skipped: skipped.skipped }, { ok: true, skipped: true });
  } finally { rm(dir); }
});

crit('TC-60', 'Hai lần submit đồng thời (kích hoạt và khôi phục): chỉ một giao dịch hợp lệ; license/yêu cầu của hồ sơ khác không bị commit', async () => {
  const dir = mk(), dirB = mk();
  try {
    // kích hoạt: hai submitSetup song song
    const svc = service(dir);
    const s = await svc.pending(true); const r = issue(issuer, s.wire, { company: CTY_A });
    await svc.submitResponse(r.code);
    const res = await Promise.allSettled([svc.submitSetup(Buffer.from(r.file)), svc.submitSetup(Buffer.from(r.file))]);
    assert.equal(res.filter(x => x.status === 'fulfilled').length, 1, 'chỉ một lần nạp thành công');
    assert.equal(res.filter(x => x.status === 'rejected').length, 1);
    assert.ok((await svc.check()).ok);
    // khôi phục mật khẩu: một phản hồi chỉ dùng được một lần dù gửi đồng thời
    const q = await svc.resetPending(true); const rr = issue(issuer, q.wire, { company: CTY_A });
    await svc.resetSubmitResponse(rr.code);
    const res2 = await Promise.allSettled([svc.resetSubmitSetup(Buffer.from(rr.file)), svc.resetSubmitSetup(Buffer.from(rr.file)), svc.resetSubmitSetup(Buffer.from(rr.file))]);
    assert.equal(res2.filter(x => x.status === 'fulfilled').length, 1, 'chỉ một lần khôi phục được chấp nhận');
    assert.equal(fs.existsSync(svc.files.reset), false);
    // hồ sơ khác: giao dịch song song trên hai hồ sơ không lẫn
    const svcB = service(dirB);
    const sB = await svcB.pending(true); const rB = issue(issuer, sB.wire, { company: CTY_B });
    await svcB.submitResponse(rB.code);
    const cross = await Promise.allSettled([svc.submitSetup(Buffer.from(rB.file)), svcB.submitSetup(Buffer.from(rB.file))]);
    assert.equal(cross[0].status, 'rejected', 'file của hồ sơ B không commit vào hồ sơ A');
    assert.equal(cross[1].status, 'fulfilled');
    assert.equal((await svc.check()).company.MST, CTY_A.MST);
    assert.equal((await svcB.check()).company.MST, CTY_B.MST);
  } finally { rm(dir); rm(dirB); }
});

test('một phần TC-70: bản đóng gói bỏ qua khóa QA, máy giả và khôi phục HAKR1; license ký bằng khóa QA bị từ chối (chưa kiểm artifact/phát hành)', async () => {
  const dir = mk();
  try {
    const keyFile = path.join(dir, 'qa.jwk'); fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));
    const env = { HAK_LICENSE_QA_KEY: keyFile, HAK_LICENSE_QA_MACHINE: JSON.stringify(READER), HAK_RECOVERY_O04_QA: '1' };
    assert.equal(L.qaReader({ packaged: true, env }), undefined);
    assert.equal(typeof L.qaReader({ packaged: false, env }), 'function');
    assert.equal(require('../../src/license/recovery-o04').isHakr1Enabled({ packaged: true, env }), false);
    const prod = L.createService({ dir: path.join(dir, 'license'), appRoot: ROOT, packaged: true, exeDir: dir, env, reader: async () => READER });
    const s = await prod.pending(true); const r = issue(issuer, s.wire, { company: CTY_A });
    await lic(prod.submitResponse(r.code), 'signature');
  } finally { rm(dir); }
});
