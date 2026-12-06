'use strict';
// Bằng chứng theo từng tiêu chí TC (đa công ty / Registry / đường dẫn). Mỗi test dùng thư mục tạm riêng.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { crit } = require('../helpers/crit');
const { CompanyRegistry, isSafePathCandidate } = require('../../src/company-registry');
const { Store } = require('../../src/db');
const { openAccount } = require('../../src/account');
const PATHS = require('../../src/paths');
const SL = require('../../src/saoluu');

const mk = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const fresh = root => { const r = new CompanyRegistry(root); r.load(); return r; };
const code = c => e => e && e.code === c;

crit('TC-03', 'MST 13 số liền và 10-3 trùng bị DUPLICATE_MST; MST sai định dạng bị INVALID_MST; công ty mẹ và chi nhánh là hai hồ sơ', () => {
  const root = mk('tc03-');
  try {
    const reg = fresh(root);
    const mother = reg.register({ mst: '0101234567', tenCty: 'Mẹ', dataDir: path.join(root, 'A') }).company;
    const branch = reg.register({ mst: '0101234567-001', tenCty: 'CN1', dataDir: path.join(root, 'B') }).company;
    assert.equal(mother.mst, '0101234567');
    assert.equal(branch.mst, '0101234567-001');
    assert.notEqual(mother.companyId, branch.companyId);
    const before = sha(reg.file);
    for (const dup of ['0101234567001', '0101234567-001', ' 0101 234.567 - 001 ', '0101234567\u2013001', '0101234567'])
      assert.throws(() => reg.register({ mst: dup, tenCty: 'Trùng', dataDir: path.join(root, 'D' + Math.random()) }), code('DUPLICATE_MST'), dup);
    for (const bad of ['123', '01012345678', '0101234567-01', '0101234567-0001', 'ABCDEFGHIJ', '0101234567-00A'])
      assert.throws(() => reg.register({ mst: bad, tenCty: 'Sai', dataDir: path.join(root, 'E' + Math.random()) }), code('INVALID_MST'), bad);
    assert.throws(() => reg.updateCompany(branch.companyId, { mst: '0101234567' }), code('DUPLICATE_MST'));
    assert.equal(reg.list().length, 2, 'không thêm hồ sơ nào khi bị từ chối');
    assert.equal(sha(reg.file), before, 'tệp registry không đổi khi bị từ chối');
  } finally { rm(root); }
});

crit('TC-20', 'Đường dẫn chồng lấn (trùng, con, cha, tên khác hoa/thường) bị OVERLAPPING_PATH; anh em cùng tiền tố tên hợp lệ; backup nằm trong hồ sơ của chính nó', async () => {
  const root = mk('tc20-');
  try {
    const reg = fresh(root);
    const a = reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') }).company;
    const before = sha(reg.file);
    for (const d of [path.join(root, 'A'), path.join(root, 'A', 'con'), path.join(root, 'A', 'x', 'y'), root, path.join(root, 'a'), path.join(root, 'B', '..', 'A', 'z')])
      assert.throws(() => reg.register({ mst: '0100000002', tenCty: 'B', dataDir: d }), code('OVERLAPPING_PATH'), d);
    assert.equal(sha(reg.file), before);
    const ab = reg.register({ mst: '0100000003', tenCty: 'AB', dataDir: path.join(root, 'AB') }).company; // "A" là tiền tố tên của "AB" nhưng KHÔNG chồng lấn
    assert.throws(() => reg.updateCompany(ab.companyId, { dataDir: path.join(root, 'A', 'sub') }), code('OVERLAPPING_PATH'));
    assert.equal(reg.getById(ab.companyId).dataDir, path.join(root, 'AB'), 'dataDir không đổi khi cập nhật bị từ chối');
    // backup mặc định của mỗi hồ sơ nằm trong thư mục dữ liệu của chính hồ sơ đó, không chạm hồ sơ khác
    const sa = new Store(a.dataDir), sb = new Store(ab.dataDir);
    await sa.open('3.8.0'); await sb.open('3.8.0');
    assert.equal(path.dirname(sa.backupDir), a.dataDir);
    assert.equal(path.dirname(sb.backupDir), ab.dataDir);
    assert.ok(!reg.list().some(c => c.companyId !== a.companyId && require('../../src/company-registry').isSubOrSamePath(c.dataDir, sa.backupDir)));
    sa.db.close(); sb.db.close();
  } finally { rm(root); }
});

crit('TC-21', 'Traversal, UNC, đường dẫn tương đối, ký tự điều khiển bị chặn; ".." chuẩn hóa trước khi so chồng lấn', () => {
  const root = mk('tc21a-');
  try {
    for (const bad of ['\\\\srv\\share\\x', '\\\\?\\C:\\x', 'rel/path', '../x', '', '   ', '/tmp/a\u0000b', '/tmp/a\nb'])
      assert.equal(isSafePathCandidate(bad), false, JSON.stringify(bad));
    assert.equal(isSafePathCandidate(path.join(root, 'ok')), true);
    const reg = fresh(root);
    reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') });
    for (const bad of ['\\\\srv\\share\\x', 'rel/path', path.join(root, 'B') + '\u0000'])
      assert.throws(() => reg.register({ mst: '0100000002', tenCty: 'B', dataDir: bad }), code('INVALID_PATH'), bad);
    // traversal kiểu root/B/../A/sub trỏ vào hồ sơ A
    assert.throws(() => reg.register({ mst: '0100000002', tenCty: 'B', dataDir: root + path.sep + 'B' + path.sep + '..' + path.sep + 'A' + path.sep + 'sub' }), code('OVERLAPPING_PATH'));
    assert.equal(reg.list().length, 1);
  } finally { rm(root); }
});

crit('TC-21', 'Symlink/junction trỏ vào hồ sơ khác bị coi là chồng lấn; liên kết trong ChungThu trỏ ra ngoài bị chặn; chungThuPath và safeRel/zip chặn traversal', t => {
  const root = mk('tc21b-');
  try {
    fs.mkdirSync(path.join(root, 'A', 'sub'), { recursive: true });
    fs.mkdirSync(path.join(root, 'outside'), { recursive: true });
    fs.writeFileSync(path.join(root, 'outside', 'secret.pdf'), 'secret');
    let linked = true;
    try { fs.symlinkSync(path.join(root, 'A', 'sub'), path.join(root, 'link'), 'junction'); } catch (e) { linked = false; }
    if (!linked) return t.skip('không tạo được symlink/junction trên môi trường này');
    const reg = fresh(root);
    reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') });
    assert.throws(() => reg.register({ mst: '0100000002', tenCty: 'B', dataDir: path.join(root, 'link') }), code('OVERLAPPING_PATH'), 'symlink vào hồ sơ A');
    // ChungThu/evil -> outside
    fs.mkdirSync(path.join(root, 'A', 'ChungThu'), { recursive: true });
    fs.writeFileSync(path.join(root, 'A', 'ChungThu', 'ok.pdf'), 'x');
    fs.symlinkSync(path.join(root, 'outside'), path.join(root, 'A', 'ChungThu', 'evil'), 'junction');
    assert.ok(PATHS.chungThuPath(path.join(root, 'A'), 'ChungThu/ok.pdf'));
    assert.equal(PATHS.chungThuPath(path.join(root, 'A'), 'ChungThu/evil/secret.pdf'), null, 'liên kết thoát khỏi ChungThu');
    assert.equal(PATHS.chungThuPath(path.join(root, 'A'), 'ChungThu/evil'), null);
    for (const bad of ['ChungThu/../kho.sqlite', '../x.pdf', '/etc/passwd', 'ChungThu/../../x', 'ChungThu\\..\\x', 'LuuTru/a.pdf'])
      assert.equal(PATHS.chungThuPath(path.join(root, 'A'), bad), null, bad);
    for (const bad of ['../a', '/abs', 'C:/x', 'a/../b', 'CON', 'a/NUL.txt', 'a.', 'a b ', 'a\\b', 'a:b', ''])
      assert.equal(SL.safeRel(bad), null, JSON.stringify(bad));
    assert.equal(SL.safeRel('ChungThu/ok.pdf'), 'ChungThu/ok.pdf');
    const zip = SL.zipBuild([{ name: '../evil.txt', data: Buffer.from('x') }]);
    assert.throws(() => SL.zipRead(zip), /không an toàn/);
  } finally { rm(root); }
});

crit('TC-22', 'Gỡ hồ sơ (tombstone): dữ liệu, tài khoản, backup, chứng thư vẫn nguyên; hồ sơ không còn trong danh sách đang dùng; không chuyển sang được', async () => {
  const root = mk('tc22-'), external = mk('tc22-ext-');
  try {
    const reg = fresh(root);
    const inner = reg.register({ mst: '0100000001', tenCty: 'Nội bộ', dataDir: path.join(root, 'in', 'DuLieu') }).company;
    const outer = reg.register({ mst: '0100000002', tenCty: 'Ngoài', dataDir: external }).company;
    for (const c of [inner, outer]) {
      const st = new Store(c.dataDir); await st.open('3.8.0'); st.ensureDatabaseId(c.databaseId);
      st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 12.5, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
      st.dailyBackup(true); st.db.close();
      fs.mkdirSync(path.join(c.dataDir, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(c.dataDir, 'ChungThu', 'ct.pdf'), 'pdf-' + c.mst);
      openAccount(c.profileDir).enable('admin', 'MatKhau#1');
    }
    const snap = c => ({ db: sha(path.join(c.dataDir, 'kho.sqlite')), ct: sha(path.join(c.dataDir, 'ChungThu', 'ct.pdf')), acc: sha(path.join(c.profileDir, 'tai_khoan.json')), bk: fs.readdirSync(path.join(c.dataDir, 'backups')).sort() });
    const before = { inner: snap(inner), outer: snap(outer) };
    reg.setActive(outer.companyId);
    reg.tombstone(inner.companyId); reg.tombstone(outer.companyId);
    assert.deepEqual({ inner: snap(inner), outer: snap(outer) }, before, 'không tệp nào bị xóa hoặc đổi');
    assert.equal(reg.list().length, 0);
    assert.equal(reg.getActive(), null);
    assert.throws(() => reg.setActive(inner.companyId), code('COMPANY_NOT_FOUND'));
    const reg2 = fresh(root); // bền sau khởi động lại
    assert.equal(reg2.list().length, 0);
    assert.equal(reg2.list(true).length, 2);
    assert.ok(reg2.list(true).every(c => c.status === 'TOMBSTONE' && c.databaseId && c.profileDir && c.dataDir));
    // dữ liệu vẫn mở được và tài khoản vẫn đăng nhập được sau khi gỡ
    assert.equal(openAccount(inner.profileDir).login('admin', 'MatKhau#1').canAccess, true);
    const st = new Store(outer.dataDir); await st.open('3.8.0'); assert.equal(st.load().phieu.length, 1); st.db.close();
  } finally { rm(root); rm(external); }
});

crit('TC-23', 'Đăng ký lại hồ sơ đã gỡ: giữ companyId/databaseId/dataDir/profileDir, không reset tài khoản hay dữ liệu', async () => {
  const root = mk('tc23-');
  try {
    const reg = fresh(root);
    const c = reg.register({ mst: '0100000009', tenCty: 'Cũ', dataDir: path.join(root, 'D') }).company;
    const st = new Store(c.dataDir); await st.open('3.8.0'); const dbId = st.ensureDatabaseId(c.databaseId);
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 7, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    openAccount(c.profileDir).enable('admin', 'MatKhau#1');
    const accSha = sha(path.join(c.profileDir, 'tai_khoan.json')), dbSha = sha(path.join(c.dataDir, 'kho.sqlite'));
    reg.tombstone(c.companyId);
    const re = reg.register({ mst: '0100000009', tenCty: 'Tên mới', dataDir: path.join(root, 'KHAC') });
    assert.equal(re.reactivated, true);
    assert.equal(re.company.companyId, c.companyId);
    assert.equal(re.company.databaseId, dbId);
    assert.equal(re.company.dataDir, c.dataDir, 'không đổi sang thư mục khác');
    assert.equal(re.company.profileDir, c.profileDir);
    assert.equal(re.company.status, 'ACTIVE');
    assert.equal(reg.list().length, 1, 'không nhân đôi hồ sơ');
    assert.equal(sha(path.join(c.profileDir, 'tai_khoan.json')), accSha, 'tài khoản không bị reset');
    assert.equal(sha(path.join(c.dataDir, 'kho.sqlite')), dbSha);
    assert.equal(openAccount(c.profileDir).login('admin', 'MatKhau#1').canAccess, true);
    // thư mục của hồ sơ đã gỡ vẫn được bảo vệ khỏi việc gán cho MST khác
    reg.tombstone(c.companyId);
    assert.throws(() => reg.register({ mst: '0100000008', tenCty: 'Khác', dataDir: c.dataDir }), code('OVERLAPPING_PATH'));
  } finally { rm(root); }
});

crit('TC-39', 'Registry hỏng (JSON, checksum, schema): fail closed REGISTRY_CORRUPT, không ghi đè tệp hỏng; phục hồi LKG giữ bằng chứng và không làm hỏng LKG', () => {
  const root = mk('tc39r-');
  try {
    let reg = fresh(root);
    reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') });
    reg.register({ mst: '0100000002', tenCty: 'B', dataDir: path.join(root, 'B') });
    const good = fs.readFileSync(reg.file, 'utf8');
    // checksum sai (sửa dữ liệu thủ công)
    const tampered = JSON.parse(good); tampered.companies[0].mst = '0999999999';
    for (const bad of ['{corrupt', JSON.stringify(tampered), JSON.stringify({ ...JSON.parse(good), schemaVersion: 99 }), '']) {
      fs.writeFileSync(reg.file, bad, 'utf8');
      const r = new CompanyRegistry(root);
      assert.throws(() => r.load(), e => e.code === 'REGISTRY_CORRUPT' && e.hasLkg === true);
      assert.equal(fs.readFileSync(reg.file, 'utf8'), bad, 'load() không âm thầm ghi đè/tạo registry trắng');
    }
    fs.writeFileSync(reg.file, '{corrupt', 'utf8');
    reg = new CompanyRegistry(root); assert.throws(() => reg.load());
    reg.recoverFromLkg();
    assert.equal(reg.list().length, 1, 'LKG = bản tốt liền trước lần commit cuối (1 hồ sơ)');
    assert.ok(fs.readdirSync(root).some(f => f.startsWith('company_registry.corrupt-')), 'giữ tệp hỏng làm bằng chứng');
    const lkg = JSON.parse(fs.readFileSync(reg.lkgFile, 'utf8'));
    assert.equal(lkg.companies.length, 1, 'LKG không bị ghi đè bằng bản hỏng');
    assert.ok(lkg.checksum && lkg.companies[0].mst === '0100000001', 'LKG vẫn là bản hợp lệ');
    // hỏng lần nữa: vẫn phục hồi được
    reg.register({ mst: '0100000003', tenCty: 'C', dataDir: path.join(root, 'C') });
    fs.writeFileSync(reg.file, 'x', 'utf8');
    const again = new CompanyRegistry(root); assert.throws(() => again.load(), code('REGISTRY_CORRUPT'));
    again.recoverFromLkg(); assert.ok(again.list().length >= 1 && again.list()[0].mst === '0100000001');
    // không có LKG: báo hasLkg=false
    const root2 = mk('tc39r2-');
    try { fs.writeFileSync(path.join(root2, 'company_registry.json'), '{', 'utf8'); assert.throws(() => new CompanyRegistry(root2).load(), e => e.code === 'REGISTRY_CORRUPT' && e.hasLkg === false); } finally { rm(root2); }
  } finally { rm(root); }
});

crit('TC-48', 'Lỗi giữa commit registry: bộ nhớ và đĩa vẫn nhất quán (bản cũ), journal ngắt được ghi nhận khi mở lại, retry thành công không trùng', () => {
  const root = mk('tc48-');
  const realRename = fs.renameSync;
  try {
    const reg = fresh(root);
    const a = reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') }).company;
    const snapshot = fs.readFileSync(reg.file, 'utf8');
    const failNext = () => { fs.renameSync = (from, to) => { if (path.basename(to) === 'company_registry.json') { fs.renameSync = realRename; const e = new Error('ENOSPC: giả lập'); e.code = 'ENOSPC'; throw e; } return realRename(from, to); }; };
    const ops = [
      () => reg.register({ mst: '0100000002', tenCty: 'B', dataDir: path.join(root, 'B') }),
      () => reg.updateCompany(a.companyId, { tenCty: 'A đổi tên' }),
      () => reg.tombstone(a.companyId),
    ];
    for (const op of ops) {
      failNext();
      assert.throws(op, /ENOSPC/);
      fs.renameSync = realRename;
      assert.equal(reg.list(true).length, 1, 'bộ nhớ không giữ thay đổi chưa commit');
      assert.equal(reg.getById(a.companyId).status, 'ACTIVE');
      assert.equal(reg.getById(a.companyId).tenCty, 'A');
      assert.equal(fs.readFileSync(reg.file, 'utf8'), snapshot, 'đĩa vẫn là bản cũ nhất quán');
      const reopened = new CompanyRegistry(root); reopened.load();
      assert.equal(reopened.list(true).length, 1);
      assert.ok(reopened.interruptedCommit && reopened.interruptedCommit.completed === false, 'journal của lần ngắt được ghi nhận: chưa hoàn tất');
      assert.ok(!fs.existsSync(reopened.journalFile), 'journal đã được xử lý');
    }
    reg.register({ mst: '0100000002', tenCty: 'B', dataDir: path.join(root, 'B') }); // retry không báo trùng vì lần lỗi đã hoàn tác
    assert.equal(fresh(root).list().length, 2);
  } finally { fs.renameSync = realRename; rm(root); }
});

crit('TC-58', 'Crash đăng ký hồ sơ mới ở từng pha (registry commit, journal): không có hồ sơ nửa vời, thư mục nguồn nguyên vẹn, đăng ký lại được', async () => {
  const root = mk('tc58-'), src = mk('tc58-src-');
  const realRename = fs.renameSync;
  try {
    // dữ liệu nguồn đã có sẵn (đăng ký hồ sơ cho thư mục có dữ liệu)
    const st = new Store(src); await st.open('3.8.0');
    st.save({ phieu: [{ id: 'P1', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'L', hinhThuc: 'NK', kho: 'K', mt: 3, doKho: 0.5 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] }); st.db.close();
    const srcSha = sha(path.join(src, 'kho.sqlite'));
    const reg = fresh(root);
    // pha 1: lỗi ghi journal
    const realWrite = fs.writeFileSync;
    fs.writeFileSync = (f, ...a) => { if (String(f).includes('company_registry.journal.json')) { fs.writeFileSync = realWrite; throw new Error('EIO journal'); } return realWrite(f, ...a); };
    assert.throws(() => reg.register({ mst: '0100000005', tenCty: 'N', dataDir: src }), /EIO/);
    fs.writeFileSync = realWrite;
    assert.equal(fresh(root).list(true).length, 0);
    assert.equal(fresh(root).getActive(), null, 'không có hồ sơ active nửa vời');
    // pha 2: lỗi khi đổi tên tệp chính
    fs.renameSync = (from, to) => { if (path.basename(to) === 'company_registry.json') { fs.renameSync = realRename; throw new Error('EIO rename'); } return realRename(from, to); };
    assert.throws(() => reg.register({ mst: '0100000005', tenCty: 'N', dataDir: src }), /EIO/);
    fs.renameSync = realRename;
    assert.equal(fresh(root).list(true).length, 0);
    assert.equal(sha(path.join(src, 'kho.sqlite')), srcSha, 'dữ liệu nguồn nguyên vẹn');
    // đăng ký lại sau sự cố: thành công, đúng một hồ sơ, active
    const ok = reg.register({ mst: '0100000005', tenCty: 'N', dataDir: src });
    assert.equal(ok.reactivated, false);
    const after = fresh(root);
    assert.equal(after.list().length, 1);
    assert.equal(after.getActive().companyId, ok.company.companyId);
    assert.equal(sha(path.join(src, 'kho.sqlite')), srcSha);
  } finally { fs.renameSync = realRename; rm(root); rm(src); }
});

crit('TC-68', 'Journal registry hỏng: không được tin, không ảnh hưởng dữ liệu, được giữ làm bằng chứng (fail closed, không đọc ngoài phạm vi)', () => {
  const root = mk('tc68r-');
  try {
    const reg = fresh(root);
    reg.register({ mst: '0100000001', tenCty: 'A', dataDir: path.join(root, 'A') });
    const main = fs.readFileSync(reg.file, 'utf8');
    for (const junk of ['{khong-phai-json', JSON.stringify({ op: 'COMMIT', checksum: 12345 }), JSON.stringify({ op: 'DELETE_ALL', checksum: 'x' }), JSON.stringify({ op: 'COMMIT', checksum: 'x', path: '../../etc/passwd' }), 'x'.repeat(200000)]) {
      fs.writeFileSync(reg.journalFile, junk, 'utf8');
      const r = new CompanyRegistry(root); r.load();
      assert.equal(r.list().length, 1);
      assert.equal(fs.readFileSync(reg.file, 'utf8'), main, 'tệp chính không đổi vì journal');
      if (!(r.interruptedCommit && r.interruptedCommit.completed === false)) assert.ok(r.interruptedCommit, 'ghi nhận journal bất thường');
      assert.ok(!fs.existsSync(reg.journalFile), 'journal đã được xử lý hoặc đổi tên');
    }
    assert.ok(fs.readdirSync(root).some(f => f.startsWith('company_registry.journal.json.corrupt-')), 'journal hỏng được giữ làm bằng chứng');
  } finally { rm(root); }
});
