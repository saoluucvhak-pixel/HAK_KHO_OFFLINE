'use strict';
// KHO-01 Cách ly kho A/B/C; KHO-02 Setup và Portable. Dữ liệu tổng hợp, không dùng số liệu thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const { Store, Archive } = require('../../src/db');
const { CompanyRegistry } = require('../../src/company-registry');
const { resolveDataDir, writeSettings } = require('../../src/paths');
const { preflightDatabase } = require('../../src/preflight');
const E = require('../../renderer-src/engine');

const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const COS = [
  { k: 'A', mst: '0100000011', ten: 'CTY SYNTH A', n: 3, mt: 10 },
  { k: 'B', mst: '0200000022', ten: 'CTY SYNTH B', n: 5, mt: 20 },
  { k: 'C', mst: '0300000033-001', ten: 'CTY SYNTH C', n: 2, mt: 30 },
];
const phieuOf = c => Array.from({ length: c.n }, (_, i) => ({ id: `${c.k}-${i}`, loai: 'TT', ngay: '2026-10-0' + (i + 1), ky: '102026', dot: 'L' + c.k, hinhThuc: 'NK', kho: 'K' + c.k, mt: c.mt, doKho: 0.5, bdmt: c.mt / 2, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }));

async function dungKho(root, c, dbId) {
  const dir = path.join(root, 'kho-' + c.k);
  const st = new Store(dir); await st.open('3.8.0');
  st.ensureDatabaseId(dbId);
  st.applyLicensedCompany({ TenCty: c.ten, MST: c.mst, DiaChi: 'Synth' }, { mode: 'new' });
  st.save(H.stateOf(phieuOf(c), [], { company: { ten: c.ten, mst: c.mst } }));
  fs.mkdirSync(path.join(dir, 'ChungThu'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'ChungThu', `ct-${c.k}.pdf`), 'PDF-' + c.k);
  await Archive.write(path.join(dir, 'LuuTru'), `LuuTru_${c.k}_lo_${c.k}.sqlite`, H.stateOf(phieuOf(c).slice(0, 1)));
  st.dailyBackup(true);
  st.db.close();
  return dir;
}

crit('KHO-01', 'Mở tuần tự A→B→C→A: số liệu, chứng thư, lưu trữ, sao lưu, ràng buộc MST của từng kho độc lập; sao lưu kho khác bị từ chối', async () => {
  const root = H.tmpDir('kho01-');
  try {
    const reg = new CompanyRegistry(path.join(root, 'userData')); reg.load();
    const dirs = {};
    for (const c of COS) {
      dirs[c.k] = await dungKho(root, c, 'db-' + c.k);
      reg.register({ mst: c.mst, tenCty: c.ten, databaseId: 'db-' + c.k, dataDir: dirs[c.k] });
    }
    // registry: ba hồ sơ, thư mục riêng, nạp lại từ đĩa vẫn đủ
    const reg2 = new CompanyRegistry(path.join(root, 'userData')); reg2.load();
    assert.equal(reg2.list().length, 3);
    assert.equal(new Set(reg2.list().map(x => x.dataDir)).size, 3);
    assert.equal(new Set(reg2.list().map(x => x.profileDir)).size, 3);

    const truoc = {};
    for (const c of COS) truoc[c.k] = { ct: sha(path.join(dirs[c.k], 'ChungThu', `ct-${c.k}.pdf`)), db: sha(path.join(dirs[c.k], 'kho.sqlite')) };

    // A → B → C → A (mỗi lần mở là một Store mới, như tiến trình mới sau Relaunch)
    for (const k of ['A', 'B', 'C', 'A']) {
      const c = COS.find(x => x.k === k), co = reg2.findByMst(c.mst);
      assert.equal(co.dataDir, fs.realpathSync.native(dirs[k]));   // registry lưu realpath (Windows: tên dài thay cho 8.3 RUNNER~1)
      const st = new Store(co.dataDir); await st.open('3.8.0');
      const s = st.load();
      assert.equal(s.phieu.length, c.n, 'số phiếu kho ' + k);
      assert.ok(s.phieu.every(p => p.id.startsWith(k + '-') && p.kho === 'K' + k && p.dot === 'L' + k), 'không lẫn phiếu kho khác ở ' + k);
      assert.equal(s.phieu.reduce((a, p) => a + p.mt, 0), c.n * c.mt);
      assert.equal(st.getCompanyBinding().mst, c.mst);
      assert.equal(st.getDatabaseId(), 'db-' + k);
      assert.deepEqual(fs.readdirSync(path.join(co.dataDir, 'ChungThu')), [`ct-${k}.pdf`]);
      assert.deepEqual(fs.readdirSync(path.join(co.dataDir, 'LuuTru')), [`LuuTru_${k}_lo_${k}.sqlite`]);
      const lt = await Archive.read(path.join(co.dataDir, 'LuuTru'), `LuuTru_${k}_lo_${k}.sqlite`);
      assert.equal(lt.phieu.length, 1); assert.equal(lt.phieu[0].id, k + '-0');
      assert.ok(st.listBackups().length >= 1);
      assert.ok(fs.existsSync(path.join(co.dataDir, 'backups', 'ChungThu', `ct-${k}.pdf`)));
      assert.ok(!fs.existsSync(path.join(co.dataDir, 'backups', 'ChungThu', `ct-${k === 'A' ? 'B' : 'A'}.pdf`)));
      st.db.close();
    }
    // mở và xem không làm đổi tệp của kho nào
    for (const c of COS) {
      assert.equal(sha(path.join(dirs[c.k], 'ChungThu', `ct-${c.k}.pdf`)), truoc[c.k].ct);
      assert.equal(sha(path.join(dirs[c.k], 'kho.sqlite')), truoc[c.k].db, 'DB kho ' + c.k + ' không đổi sau khi mở xem');
    }
    // Ghi thêm vào B không làm đổi A và C
    const stB = new Store(dirs.B); await stB.open('3.8.0');
    const sB = stB.load(); sB.phieu.push({ id: 'B-new', loai: 'XK', ngay: '2026-10-20', ky: '102026', dot: 'LB', hinhThuc: 'XB', kho: 'KB', mt: 1, doKho: 0.5, bdmt: 0.5, bdmtTay: true, trangThai: 'THUC_TE', deleted: false });
    stB.save(sB); stB.db.close();
    assert.equal(sha(path.join(dirs.A, 'kho.sqlite')), truoc.A.db); assert.equal(sha(path.join(dirs.C, 'kho.sqlite')), truoc.C.db);
    const stB2 = new Store(dirs.B); await stB2.open('3.8.0'); assert.equal(stB2.load().phieu.length, COS[1].n + 1); stB2.db.close();

    // Sao lưu của kho B đưa vào kho A: từ chối (khác MST), dữ liệu A không đổi
    const stA = new Store(dirs.A); await stA.open('3.8.0');
    const bakB = fs.readdirSync(path.join(dirs.B, 'backups')).find(f => /^kho-\d{4}-\d{2}-\d{2}.*\.sqlite$/.test(f));
    fs.copyFileSync(path.join(dirs.B, 'backups', bakB), path.join(dirs.A, 'backups', 'kho-tu-B.sqlite'));
    assert.throws(() => stA.restoreBackup('kho-tu-B.sqlite'), e => e.code === 'MST_MISMATCH');
    assert.equal(stA.load().phieu.length, COS[0].n); assert.ok(stA.load().phieu.every(p => p.id.startsWith('A-')));
    stA.db.close();
  } finally { H.rmDir(root); }
});

crit('KHO-02', 'Portable: đổi vị trí cả thư mục giữ DB/tài khoản, chỉ chép EXE không tạo DB trắng; Setup: dữ liệu ở userData, đổi thư mục cài không ảnh hưởng; hai chế độ không ghi nhầm thư mục của nhau', async () => {
  const base = H.tmpDir('kho02-');
  try {
    const ud = path.join(base, 'userData'); fs.mkdirSync(ud, { recursive: true });
    const p1 = path.join(base, 'Portable1'), p2 = path.join(base, 'Portable2'), p3 = path.join(base, 'Portable3');
    fs.mkdirSync(p1);
    // ---- Portable ----
    const d1 = resolveDataDir({ portableDir: p1, userDataDir: ud });
    assert.equal(d1, path.join(p1, 'KhoDamKeo_DuLieu'));
    const st1 = new Store(d1); await st1.open('3.8.0');
    st1.ensureDatabaseId('port-syn-1');
    st1.applyLicensedCompany({ TenCty: 'CTY PORTABLE SYNTH', MST: '0401447476', DiaChi: 'QN' }, { mode: 'new' });
    st1.save(H.stateOf([{ id: 'p1', loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 50, doKho: 0.5, bdmt: 25, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }]));
    fs.mkdirSync(path.join(d1, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(d1, 'ChungThu', 'a.pdf'), 'pdf-a');
    st1.db.close();
    assert.ok(!fs.existsSync(path.join(ud, 'DuLieu')), 'Portable không ghi vào userData/DuLieu');
    // đổi vị trí cả thư mục chứa EXE + dữ liệu
    fs.renameSync(p1, p2);
    const d2 = resolveDataDir({ portableDir: p2, userDataDir: ud });
    assert.equal((await preflightDatabase({ dataDir: d2, expectedMst: '0401447476', expectedDatabaseId: 'port-syn-1' })).ok, true);
    const st2 = new Store(d2); await st2.open('3.8.0');
    assert.equal(st2.load().phieu.length, 1); assert.equal(st2.load().phieu[0].mt, 50);
    assert.equal(fs.readFileSync(path.join(d2, 'ChungThu', 'a.pdf'), 'utf8'), 'pdf-a');
    st2.db.close();
    // chỉ chép EXE sang nơi khác (không mang dữ liệu): không tự tạo DB trắng
    fs.mkdirSync(p3);
    const d3 = resolveDataDir({ portableDir: p3, userDataDir: ud });
    const pf3 = await preflightDatabase({ dataDir: d3, expectedMst: '0401447476', expectedDatabaseId: 'port-syn-1' });
    assert.equal(pf3.ok, false);
    assert.equal(fs.existsSync(path.join(d3, 'kho.sqlite')), false, 'không tạo DB trắng ở vị trí EXE mới');
    assert.ok(!fs.existsSync(path.join(ud, 'DuLieu')));
    // ---- Setup (cài đặt): dữ liệu ở userData/DuLieu, không phụ thuộc thư mục cài ----
    const dS = resolveDataDir({ userDataDir: ud });
    assert.equal(dS, path.join(ud, 'DuLieu'));
    assert.notEqual(dS, d2);
    const stS = new Store(dS); await stS.open('3.8.0');
    stS.save(H.stateOf([{ id: 's1', loai: 'TT', ngay: '2026-10-02', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 7, doKho: 0.5, bdmt: 3.5, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }]));
    stS.db.close();
    // "đổi thư mục cài" = đổi portableDir/installDir: Setup luôn trỏ cùng userData
    assert.equal(resolveDataDir({ userDataDir: ud }), dS);
    const stS2 = new Store(resolveDataDir({ userDataDir: ud })); await stS2.open('3.8.0');
    assert.equal(stS2.load().phieu[0].id, 's1'); stS2.db.close();
    assert.equal(fs.existsSync(path.join(p3, 'KhoDamKeo_DuLieu', 'kho.sqlite')), false);
    // người dùng chọn thư mục dữ liệu riêng: theo cả hai chế độ, đổi vị trí EXE không ảnh hưởng
    const chosen = path.join(base, 'DuLieuRieng'); const stC = new Store(chosen); await stC.open('3.8.0'); stC.save(H.stateOf([])); stC.db.close();
    writeSettings(ud, { duLieuDir: chosen });
    assert.equal(resolveDataDir({ portableDir: p3, userDataDir: ud }), path.normalize(chosen));
    assert.equal(resolveDataDir({ portableDir: p2, userDataDir: ud }), path.normalize(chosen));
    assert.equal(resolveDataDir({ userDataDir: ud }), path.normalize(chosen));
  } finally { H.rmDir(base); }
});
