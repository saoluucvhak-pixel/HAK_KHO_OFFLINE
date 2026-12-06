'use strict';
// LC-48: Cơ chế đồng hồ fail-closed (clock_anomaly), phân biệt cài mới vs hồ sơ đã kích hoạt, phục hồi 1 nguồn tin cậy, và không tự tạo lại clock từ giờ máy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const L = require('../../src/license');
const { Store } = require('../../src/db');
const { openAccount } = require('../../src/account');
const { makeIssuer, issue } = require('../helpers/hak-issuer');

const ROOT = path.join(__dirname, '..', '..');
const issuer = makeIssuer();
const READER = { machineGuid: '12345678-ABCD-4EF0-9999-0123456789AB', board: 'BOARD-SN-001' };
const CTY = { TenCty: 'CÔNG TY ĐỒNG HỒ', DiaChi: '1 Đường A', MST: '0401447476', SDT: '0236 111 222' };
const DAY = 86400;
const T0 = 1800000000;
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lc48-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

crit('LC-48', 'Cơ chế đồng hồ fail-closed: cài mới hợp lệ, mất 1 nguồn phục hồi, mất/hỏng cả 2 nguồn trên máy đã kích hoạt -> clock_anomaly, bảo toàn dữ liệu, phục hồi hợp lệ', async () => {
  const dir = mk();
  try {
    const licDir = path.join(dir, 'license');
    const dataDir = path.join(dir, 'data');
    const profDir = path.join(dir, 'profile');
    const keyFile = path.join(dir, 'qa.jwk');
    const clockPath = path.join(licDir, 'clock.json');
    fs.writeFileSync(keyFile, JSON.stringify(issuer.jwk));

    const st = new Store(dataDir);
    await st.open('3.8.0');
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
    const acc = openAccount(profDir);
    acc.enable('admin', 'Admin#123');

    let curNow = T0;
    const assess = (rec) => L.assessClock({
      clockFilePath: clockPath,
      dbClock: st.getMeta('dongHoCuoi'),
      activatedAt: rec && rec.activatedAt,
      hasLicense: !!rec,
      now: curNow,
    });
    const writeBothClock = (t) => {
      fs.mkdirSync(path.dirname(clockPath), { recursive: true });
      fs.writeFileSync(clockPath, JSON.stringify({ t }));
      st.setMeta('dongHoCuoi', String(t));
    };
    const mkSvc = () => L.createService({
      dir: licDir,
      appRoot: ROOT,
      packaged: false,
      exeDir: dir,
      env: { HAK_LICENSE_QA_KEY: keyFile },
      reader: async () => READER,
      dataCompany: () => st.getCompanyBinding(),
      clockState: assess,
      now: () => curNow,
    });

    // 1. Cài mới hợp lệ: chưa có license.json và chưa có clock -> không anomaly, check() báo 'missing'
    const freshAssess = L.assessClock({ clockFilePath: clockPath, dbClock: st.getMeta('dongHoCuoi'), hasLicense: false, now: curNow });
    assert.equal(freshAssess.ok, true);
    assert.equal(freshAssess.anomaly, false);
    assert.equal((await mkSvc().check()).code, 'missing');

    // 2. Hồ sơ đã kích hoạt (kích hoạt từ T0, hạn 30 ngày)
    fs.writeFileSync(path.join(dir, 'hak-install-id.txt'), 'INSTALL-ID-LC48-111111111111');
    const svc1 = mkSvc();
    const p1 = await svc1.pending(true);
    const r1 = issue(issuer, p1.wire, { company: CTY, issuedAt: T0 - 60, expiresAt: T0 + 30 * DAY });
    await svc1.submitResponse(r1.code);
    await svc1.submitSetup(Buffer.from(r1.file));
    writeBothClock(T0 + 5 * DAY);
    assert.equal((await mkSvc().check()).ok, true);

    const dbShaBefore = sha(path.join(dataDir, 'kho.sqlite'));
    const accShaBefore = sha(path.join(profDir, 'tai_khoan.json'));
    const licShaBefore = sha(svc1.files.license);

    // 3. Mất clock.json nhưng còn dongHoCuoi -> phục hồi từ dongHoCuoi
    fs.rmSync(clockPath, { force: true });
    const recOnlyDb = assess(JSON.parse(fs.readFileSync(svc1.files.license, 'utf8')));
    assert.equal(recOnlyDb.ok, true);
    assert.equal(recOnlyDb.recovered, true);
    assert.equal(recOnlyDb.t, T0 + 5 * DAY);
    assert.equal((await mkSvc().check()).ok, true);

    // 4. Mất dongHoCuoi nhưng còn clock.json -> phục hồi từ clock.json
    writeBothClock(T0 + 6 * DAY);
    st.setMeta('dongHoCuoi', '');
    const recOnlyFile = assess(JSON.parse(fs.readFileSync(svc1.files.license, 'utf8')));
    assert.equal(recOnlyFile.ok, true);
    assert.equal(recOnlyFile.recovered, true);
    assert.equal(recOnlyFile.t, T0 + 6 * DAY);
    assert.equal((await mkSvc().check()).ok, true);

    // 5. Mất CẢ HAI (clock.json và dongHoCuoi) trên hồ sơ đã kích hoạt -> FAIL-CLOSED clock_anomaly
    //    activatedAt KHÔNG thay thế high-water đã mất; không tự tạo clock.json từ giờ hệ thống; không xóa dữ liệu/tài khoản/license
    fs.rmSync(clockPath, { force: true });
    st.setMeta('dongHoCuoi', '');
    const dbShaLostBoth = sha(path.join(dataDir, 'kho.sqlite'));
    curNow = T0 + 10 * DAY;
    const resLostBoth = await mkSvc().check();
    assert.equal(resLostBoth.ok, false);
    assert.equal(resLostBoth.code, 'clock_anomaly');
    assert.equal(fs.existsSync(clockPath), false, 'không tự tạo lại clock.json bằng giờ hệ thống');
    assert.equal(sha(path.join(dataDir, 'kho.sqlite')), dbShaLostBoth, 'không xóa/sửa dữ liệu');
    assert.equal(sha(path.join(profDir, 'tai_khoan.json')), accShaBefore, 'không xóa tài khoản');
    assert.equal(sha(svc1.files.license), licShaBefore, 'không xóa giấy phép');

    // 6. Clock bị hỏng cả 2 nguồn -> FAIL-CLOSED clock_anomaly
    fs.writeFileSync(clockPath, '{hong-json');
    st.setMeta('dongHoCuoi', 'khong-phai-so');
    const resCorruptBoth = await mkSvc().check();
    assert.equal(resCorruptBoth.ok, false);
    assert.equal(resCorruptBoth.code, 'clock_anomaly');

    // 7. Lùi thời gian hệ thống không kéo dài giấy phép (khi còn clock hợp lệ)
    writeBothClock(T0 + 35 * DAY);
    curNow = T0 + 2 * DAY;
    const resRollback = await mkSvc().check();
    assert.equal(resRollback.ok, false);
    assert.equal(resRollback.code, 'expired');

    // 8. Migration từ 3.8.0 (bản ghi 3.8.0 có license.json + clock.json hoặc dongHoCuoi)
    curNow = T0 + 12 * DAY;
    writeBothClock(T0 + 12 * DAY);
    const licObj = JSON.parse(fs.readFileSync(svc1.files.license, 'utf8'));
    delete licObj.activatedAt; // mô phỏng bản ghi thiếu activatedAt hoặc cũ
    fs.writeFileSync(svc1.files.license, JSON.stringify(licObj));
    assert.equal((await mkSvc().check()).ok, true);
    fs.rmSync(clockPath, { force: true });
    st.setMeta('dongHoCuoi', '');
    assert.equal((await mkSvc().check()).code, 'clock_anomaly', 'bản 3.8.0 mất cả 2 clock cũng fail-closed');

    // 9. Repair giữ installId -> sau khi phục hồi clock vẫn hợp lệ; Reinstall đổi installId -> bị chặn 'install'
    writeBothClock(T0 + 12 * DAY);
    assert.equal((await mkSvc().check()).ok, true);
    fs.writeFileSync(path.join(dir, 'hak-install-id.txt'), 'INSTALL-ID-LC48-REINSTALL-222');
    assert.equal((await mkSvc().check()).code, 'install');
    fs.writeFileSync(path.join(dir, 'hak-install-id.txt'), 'INSTALL-ID-LC48-111111111111');

    // 10. Phục hồi hợp lệ bằng cấp lại giấy phép mới từ HAK -> đặt lại mốc đồng hồ, mở khóa bình thường
    fs.rmSync(clockPath, { force: true });
    st.setMeta('dongHoCuoi', '');
    assert.equal((await mkSvc().check()).code, 'clock_anomaly');
    const svcRec = mkSvc();
    const p2 = await svcRec.pending(true);
    const r2 = issue(issuer, p2.wire, { company: CTY, issuedAt: curNow - 60, expiresAt: curNow + 60 * DAY });
    await svcRec.submitResponse(r2.code);
    await svcRec.submitSetup(Buffer.from(r2.file));
    writeBothClock(curNow); // onActivated đặt lại mốc giờ sau khi HAK xác nhận
    const resRecovered = await mkSvc().check();
    assert.equal(resRecovered.ok, true);
    assert.equal(resRecovered.expiresAt, curNow + 60 * DAY);

    st.db.close();
  } finally {
    rm(dir);
  }
});
