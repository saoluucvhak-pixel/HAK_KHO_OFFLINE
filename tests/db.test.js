// Kiểm thử lưu trữ: khứ hồi dữ liệu và tự khôi phục khi file hỏng (B01)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os');
const { Store } = require('../src/db.js');
test('Store: lưu rồi đọc lại giữ đủ trường, kể cả trường mở rộng', async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); const st = new Store(dir); await st.open();
  st.save({ phieu: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 1.5, doiTac: 'QS', canIds: ['c1'] }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], buTruMuon: [{ id: 'b' }] });
  const s = st.load(); assert.equal(s.phieu[0].doiTac, 'QS'); assert.deepEqual(s.phieu[0].canIds, ['c1']); assert.equal(s.buTruMuon[0].id, 'b');
});
const mk = async () => { const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); const st = new Store(dir); await st.open(); return { dir, st }; };
const ST = n => ({ phieu: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: i, ghiChu: 'x'.repeat(200) })), canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
const hong = f => { const b = fs.readFileSync(f); for (let i = b.length >> 1; i < (b.length >> 1) + 8192; i++) b[i] = 0xAB; fs.writeFileSync(f, b); };
test('File hỏng + có bản sao lưu: open() báo DB_HONG, KHÔNG tự đổi file; recover() mở bản sao, giữ file hỏng', async () => {
  const { dir, st } = await mk(); st.save(ST(3000)); hong(dir + '/kho.sqlite');
  const st2 = new Store(dir);
  await assert.rejects(st2.open(), e => e.code === 'DB_HONG' && e.kind === 'hong' && e.backups.length >= 1 && e.backups[0].phieu === 3000);
  assert.ok(fs.existsSync(dir + '/kho.sqlite'), 'file hỏng chưa bị đổi tên khi chưa có lựa chọn của người dùng');
  const st3 = new Store(dir); await st3.open().catch(() => {});
  const r = st3.recover(st3.validBackups()[0].name);
  assert.ok(r.bad && fs.existsSync(r.bad) && r.from); assert.equal(st3.load().phieu.length, 3000);
  assert.equal(new Store(dir).file, st3.file); const st4 = new Store(dir); await st4.open(); assert.equal(st4.load().phieu.length, 3000);
});
test('File hỏng + không có sao lưu: KHÔNG mở dữ liệu trống; chỉ bắt đầu trống khi recover(null) rõ ràng, file hỏng vẫn được giữ', async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); fs.mkdirSync(dir + '/backups'); fs.writeFileSync(dir + '/kho.sqlite', Buffer.from('khong phai sqlite '.repeat(100)));
  const st = new Store(dir);
  await assert.rejects(st.open(), e => e.code === 'DB_HONG' && e.backups.length === 0);
  assert.equal(st.db, undefined, 'không có đối tượng CSDL rỗng nào được tạo');
  const r = st.recover(null); assert.ok(fs.existsSync(r.bad)); assert.equal(st.load().phieu.length, 0);
});
test('Thiếu file dữ liệu nhưng còn sao lưu: báo DB_HONG kind=mat, không tạo dữ liệu trống', async () => {
  const { dir, st } = await mk(); st.save(ST(5)); st.dailyBackup(true); fs.unlinkSync(dir + '/kho.sqlite');
  const st2 = new Store(dir); await assert.rejects(st2.open(), e => e.code === 'DB_HONG' && e.kind === 'mat' && e.backups.length >= 1);
  assert.ok(!fs.existsSync(dir + '/kho.sqlite'));
});
test('Lần chạy đầu (không file, không sao lưu): mở dữ liệu trống bình thường', async () => {
  const { st } = await mk(); assert.equal(st.load().phieu.length, 0);
});
test('Sao lưu: tự kiểm tra đọc được, ghi nhận lastBackup; lỗi sao lưu hiện qua backupError / onBackupError, không làm hỏng ghi dữ liệu', async () => {
  const { dir, st } = await mk(); st.save(ST(4));
  const n = st.dailyBackup(true); assert.ok(n); assert.equal(st.lastBackup.name, n); assert.equal(st.lastBackup.phieu, 4); assert.equal(st.backupError, null);
  // làm hỏng việc sao lưu: thư mục backups bị thay bằng file
  let seen = null; st.onBackupError = e => (seen = e.message);
  fs.rmSync(dir + '/backups', { recursive: true }); fs.writeFileSync(dir + '/backups', 'x');
  assert.throws(() => st.dailyBackup(true));                       // người dùng bấm: ném lỗi để hiện thông báo
  assert.ok(st.backupError && seen);
  assert.doesNotThrow(() => st.applyDelta({ tables: { phieu: { upsert: [{ id: 'z', loai: 'TT', ngay: '2026-10-02', kho: 'K', mt: 1 }], del: [] } } })); // lưu tự động không ném lỗi
  assert.equal(st.load().phieu.length, 5);
});
test('Quay vòng sao lưu: giữ 60 bản theo ngày, KHÔNG xóa bản "kho-truoc-*" (trước nâng cấp / khôi phục)', async () => {
  const { dir, st } = await mk(); st.save(ST(2));
  const keep = 'kho-truoc-v2-1.sqlite'; fs.copyFileSync(dir + '/kho.sqlite', dir + '/backups/' + keep);
  // 3.8.3: bản theo ngày (kho-YYYY-MM-DD.sqlite) và bản thủ công (kho-YYYY-MM-DD-giờ.sqlite) xoay vòng ở hai nhóm riêng
  for (let i = 0; i < 70; i++) { const d = new Date(2026, 0, 1 + i), f = `${dir}/backups/kho-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.sqlite`; fs.copyFileSync(dir + '/kho.sqlite', f); fs.utimesSync(f, d, d); }
  for (let i = 0; i < 40; i++) { const f = `${dir}/backups/kho-2026-01-${String(i % 28 + 1).padStart(2, '0')}-${String(i).padStart(6, '0')}.sqlite`; fs.copyFileSync(dir + '/kho.sqlite', f); fs.utimesSync(f, new Date(2027, 0, 1, 0, i), new Date(2027, 0, 1, 0, i)); }
  st.rotateBackups(); const names = st.listBackups().map(b => b.name);
  assert.equal(names.filter(n => /^kho-\d{4}-\d{2}-\d{2}\.sqlite$/.test(n)).length, 60); assert.ok(names.includes(keep));
  assert.equal(names.filter(n => /^kho-\d{4}-\d{2}-\d{2}-\d+/.test(n)).length, 30);
});
test('Khôi phục: bản sao lưu hỏng bị từ chối, dữ liệu hiện tại giữ nguyên; khôi phục tốt thì có bản "kho-truoc-khoi-phuc"', async () => {
  const { dir, st } = await mk(); st.save(ST(10)); const good = st.dailyBackup(true);
  st.save(ST(12));
  fs.copyFileSync(dir + '/backups/' + good, dir + '/backups/hong.sqlite'); hong(dir + '/backups/hong.sqlite');
  assert.throws(() => st.restoreBackup('hong.sqlite'), /không đọc được/); assert.equal(st.load().phieu.length, 12);
  const s = st.restoreBackup(good); assert.equal(s.phieu.length, 10);
  assert.ok(st.listBackups().some(b => b.name.startsWith('kho-truoc-khoi-phuc-')));
});
test('Ghi toàn bộ: từ chối khi trạng thái rỗng đè lên CSDL đang có phiếu; thay đổi lớn tự sao lưu trước', async () => {
  const { st } = await mk(); st.save(ST(50));
  assert.throws(() => st.save(ST(0)), /Từ chối ghi/); assert.equal(st.load().phieu.length, 50);
  st.save(ST(20)); assert.ok(st.listBackups().some(b => b.name.startsWith('kho-truoc-ghi-toan-bo-')));
  assert.doesNotThrow(() => st.save(ST(0), { allowEmpty: true }));
});
test('Delta: xóa hàng loạt / nhập lớn tự sao lưu trước; dòng thiếu id bị từ chối, không ghi dở', async () => {
  const { st } = await mk(); st.save(ST(100));
  assert.throws(() => st.applyDelta({ tables: { phieu: { upsert: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 1 }, { loai: 'TT' }], del: [] } } }), /thiếu id/);
  assert.equal(st.load().phieu.length, 100);
  st.applyDelta({ tables: { phieu: { upsert: [], del: Array.from({ length: 25 }, (_, i) => 'p' + i) } } });
  assert.ok(st.listBackups().some(b => b.name.startsWith('kho-truoc-xoa-hang-loat-'))); assert.equal(st.load().phieu.length, 75);
});
test('Schema v2: dữ liệu v1 được nâng cấp, sao lưu trước, số liệu khớp, trường lên cột thật', async () => {
  const path = require('path'), dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); const st = new Store(dir); await st.open();
  st.save({ phieu: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 2.5, doiTac: 'QS', pairId: 'x' }, { id: 'b', loai: 'XK', ngay: '2026-10-02', kho: 'K', mt: 1 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  // giả lập file v1: bỏ các cột v2 (dữ liệu nằm trong extra), đặt schema_version = 1
  const v2cols = ['do_kho_theo', 'pair_id', 'dao_cua', 'da_huy', 'doi_tac', 'can_doi_id', 'can_doi_tc_id', 'sl_tay', 'created_by', 'ly_do', 'tham_chieu'];
  st.db.exec(`UPDATE phieu SET extra = json_object('doiTac', doi_tac, 'pairId', pair_id) WHERE id = 'a'`);
  ['ix_phieu_doitac', 'ix_phieu_lo', 'ix_phieu_ht', 'ix_can_ngay'].forEach(i => st.db.exec(`DROP INDEX IF EXISTS ${i}`));
  v2cols.forEach(c => st.db.exec(`ALTER TABLE phieu DROP COLUMN ${c}`)); st.db.run(`UPDATE meta SET value = '1' WHERE key = 'schema_version'`); st.flush();
  const s2 = new Store(dir); await s2.open();
  assert.ok(s2.migrated && s2.migrated.from === 1 && fs.existsSync(path.join(dir, 'backups', s2.migrated.backup)));
  assert.deepEqual(s2.db.exec(`SELECT doi_tac, pair_id FROM phieu WHERE id = 'a'`)[0].values[0], ['QS', 'x']);
  assert.equal(s2.load().phieu.length, 2);
});
test('Delta: chỉ ghi dòng đổi / xóa; nhật ký chỉ thêm, không bị cắt', async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); const st = new Store(dir); await st.open();
  st.save({ phieu: [{ id: 'a', loai: 'TT', mt: 1 }, { id: 'b', loai: 'TT', mt: 2 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  st.applyDelta({ meta: { khoaSo: { den: '2026-08-31' } }, tables: { phieu: { upsert: [{ id: 'a', loai: 'TT', mt: 9 }], del: ['b'] }, audit_log: { append: Array.from({ length: 3200 }, (_, i) => ({ at: 't', action: 'A', detail: String(i) })) } } });
  const l = st.load(); assert.deepEqual(l.phieu.map(p => [p.id, p.mt]), [['a', 9]]); assert.equal(l.khoaSo.den, '2026-08-31');
  assert.equal(l.log.length, 3000); assert.equal(l._meta.logTotal, 3200);
  st.save(l); assert.equal(st.load()._meta.logTotal, 3200);
});
test('Lưu theo thay đổi: thêm / sửa / xóa dòng, nhật ký chỉ thêm, mở lại vẫn đúng', async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'); let st = new Store(dir); await st.open();
  st.save({ phieu: [{ id: 'a', loai: 'TT', mt: 1 }, { id: 'b', loai: 'TT', mt: 2 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  st.applyDelta({ meta: { khoaSo: { den: '2026-08-31' } }, tables: { phieu: { upsert: [{ id: 'a', loai: 'TT', mt: 5, doiTac: 'QS' }, { id: 'c', loai: 'XK', mt: 3 }], del: ['b'] }, audit_log: { append: [{ at: 't1', action: 'SUA', id: 'a', detail: 'x' }] } } });
  st.applyDelta({ tables: { audit_log: { append: [{ at: 't2', action: 'SUA', id: 'c', detail: 'y' }] } } });
  const st2 = new Store(dir); await st2.open(); const s = st2.load();
  assert.deepEqual(s.phieu.map(p => p.id + ':' + p.mt).sort(), ['a:5', 'c:3']); assert.equal(s.phieu.find(p => p.id === 'a').doiTac, 'QS');
  assert.equal(s.khoaSo.den, '2026-08-31'); assert.equal(s.log.length, 2); assert.equal(s.log[0].detail, 'y');
});
test('Nâng cấp v1 → v2: trường trong cột extra lên cột thật, có bản sao lưu trước nâng cấp', async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/kdk'), SQL = await require('sql.js')(), db = new SQL.Database();
  db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO meta VALUES ('schema_version','1');");
  db.exec('CREATE TABLE phieu (id TEXT PRIMARY KEY, loai, ngay, ky, dot, hinh_thuc, kho, mt, do_kho, bdmt, bdmt_tay, kl_go, trang_thai, deleted, deleted_reason, ghi_chu, nguon, can_ids, src, version, created_at, updated_at, extra TEXT)');
  db.run('INSERT INTO phieu (id, loai, mt, extra) VALUES (?,?,?,?)', ['p1', 'TT', 7.5, JSON.stringify({ doiTac: 'HAKQN', pairId: 'x9', doKhoTheo: 'TAY' })]);
  fs.writeFileSync(dir + '/kho.sqlite', Buffer.from(db.export()));
  const st = new Store(dir); await st.open();
  assert.equal(st.migrated.from, 1); assert.ok(fs.readdirSync(dir + '/backups').some(f => f.startsWith('kho-truoc-v2-')));
  const r = st.db.exec("SELECT doi_tac, pair_id, do_kho_theo, mt FROM phieu WHERE id = 'p1'")[0].values[0];
  assert.deepEqual(r, ['HAKQN', 'x9', 'TAY', 7.5]);
});
test('Lưu trữ lô: ghi, đọc lại đủ trường, gộp theo năm, bỏ lô khi khôi phục', async () => {
  const { Archive } = require('../src/db.js'), dir = fs.mkdtempSync(os.tmpdir() + '/kdklt');
  const mk = (lo, n) => ({ phieu: Array.from({ length: n }, (_, i) => ({ id: lo + '-' + i, loai: 'XK', ngay: '2026-09-01', kho: 'K', dot: lo, mt: i + 1, bdmt: (i + 1) / 2, _goc: { doKhoTheo: 'BQ_TT' } })), canXe: [{ id: 'c' + lo, phieuIds: [lo + '-0'], kl: 1000 }], snapshots: [], tieuHao: [], log: [], luuTruInfo: [{ lo, thang: { '2026-09': { so: 0 } } }] });
  const a = await Archive.write(dir, 'LuuTru_T_lo_A.sqlite', mk('A', 5)); assert.equal(a.check.phieu, 5);
  await assert.rejects(Archive.write(dir, 'LuuTru_T_lo_A.sqlite', mk('A', 5)));
  await Archive.write(dir, 'LuuTru_T_lo_B.sqlite', mk('B', 3));
  const r = await Archive.read(dir, 'LuuTru_T_lo_A.sqlite'); assert.deepEqual(r.phieu[2]._goc, { doKhoTheo: 'BQ_TT' }); assert.equal(r.luuTruInfo[0].lo, 'A');
  const g = await Archive.merge(dir, ['LuuTru_T_lo_A.sqlite', 'LuuTru_T_lo_B.sqlite'], 'LuuTru_T_2026.sqlite'); assert.equal(g.check.phieu, 8); assert.equal(g.check.canXe, 2);
  assert.ok(fs.existsSync(dir + '/da_gop/LuuTru_T_lo_A.sqlite'));
  const k = await Archive.removeLo(dir, 'LuuTru_T_2026.sqlite', 'A'); assert.equal(k.check.phieu, 3);
  assert.equal((await Archive.read(dir, 'LuuTru_T_2026.sqlite')).luuTruInfo.length, 1);
  await assert.rejects(Archive.read(dir, '../kho.sqlite'));
});

test('Sao lưu kèm file chứng thư PDF: sao chép bổ sung vào backups/ChungThu, không xóa; khôi phục chỉ chép file còn thiếu', async () => {
  const { dir, st } = await mk(); st.save(ST(3));
  fs.mkdirSync(dir + '/ChungThu/sub', { recursive: true });
  fs.writeFileSync(dir + '/ChungThu/a.pdf', 'pdf-a'); fs.writeFileSync(dir + '/ChungThu/sub/b.pdf', 'pdf-b');
  const n1 = st.dailyBackup(true);
  assert.equal(st.lastBackup.name, n1); assert.equal(st.lastBackup.pdf, 2); assert.equal(st.lastBackup.pdfError, null);
  assert.equal(fs.readFileSync(dir + '/backups/ChungThu/sub/b.pdf', 'utf8'), 'pdf-b');
  // file mới được thêm sau lần sao lưu đầu: lần sau chỉ chép phần mới, không xóa bản cũ
  fs.writeFileSync(dir + '/ChungThu/c.pdf', 'pdf-c'); fs.unlinkSync(dir + '/ChungThu/a.pdf');
  st.dailyBackup(true);
  assert.equal(st.lastBackup.pdf, 1);
  assert.ok(fs.existsSync(dir + '/backups/ChungThu/a.pdf'));
  // mất thư mục ChungThu trên máy: khôi phục từ bản sao lưu chép lại những file còn thiếu
  fs.rmSync(dir + '/ChungThu', { recursive: true, force: true });
  st.restoreChungThu();
  assert.equal(fs.readFileSync(dir + '/ChungThu/sub/b.pdf', 'utf8'), 'pdf-b');
  assert.equal(fs.readFileSync(dir + '/ChungThu/c.pdf', 'utf8'), 'pdf-c');
});

test('Sao lưu theo năm: kho-nam-YYYY được ghi đè bằng bản mới nhất của năm, không bị xoay vòng xóa và khôi phục được', async () => {
  const { dir, st } = await mk(); st.save(ST(5)); st.dailyBackup(true);
  const yf = dir + '/backups/kho-nam-' + new Date().getFullYear() + '.sqlite';
  assert.ok(fs.existsSync(yf)); assert.equal(st.inspect(fs.readFileSync(yf)).phieu, 5);
  st.save(ST(8)); st.dailyBackup(true); assert.equal(st.inspect(fs.readFileSync(yf)).phieu, 8);
  const cu = dir + '/backups/kho-nam-2020.sqlite'; fs.copyFileSync(yf, cu);
  for (let i = 0; i < 70; i++) { const f = `${dir}/backups/kho-2026-01-${String(i % 28 + 1).padStart(2, '0')}-${String(i).padStart(6, '0')}.sqlite`; fs.copyFileSync(yf, f); }
  st.rotateBackups(); const names = st.listBackups().map(b => b.name);
  assert.ok(names.includes('kho-nam-2020.sqlite') && names.includes(require('path').basename(yf)));
  assert.ok(!fs.readdirSync(dir + '/backups').some(f => f.endsWith('.tmp')));
  st.save(ST(2)); st.restoreBackup('kho-nam-2020.sqlite'); assert.equal(st.load().phieu.length, 8);
});
test('Lỗi ghi file sau COMMIT: bộ nhớ nạp lại từ đĩa; gửi lại cùng thay đổi cho đúng một kết quả, không nhân đôi nhật ký', async () => {
  const { st } = await mk(); st.save({ phieu: [{ id: 'p0', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 1 }], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  const dl = { tables: { phieu: { upsert: [{ id: 'p1', loai: 'TT', ngay: '2026-10-02', kho: 'K', mt: 2 }], del: [] }, audit_log: { append: [{ at: 't', action: 'THEM', id: 'p1', detail: 'x' }] } }, meta: {} };
  const real = st.flush; let fail = true; st.flush = function () { if (fail) { fail = false; throw new Error('đĩa đầy (giả lập)'); } return real.call(this); };
  assert.throws(() => st.applyDelta(dl), /CHƯA được lưu bền/);
  assert.equal(st.load().phieu.length, 1, 'bộ nhớ trở về đúng bản đã ghi bền');
  st.applyDelta(dl);   // thử lại đúng một lần
  const s = st.load(); assert.equal(s.phieu.length, 2); assert.equal(s.log.filter(l => l.id === 'p1' && l.action === 'THEM').length, 1, 'lần lỗi không để lại dòng nhật ký; thử lại chỉ ghi một dòng');
});
test('DCAM: hai vế, trường chứng từ và nhật ký còn nguyên sau khi lưu và mở lại; lỗi ghi file rồi thử lại cho đúng một chứng từ', async () => {
  const E = require('../renderer-src/engine.js');
  const { dir, st } = await mk(); st.save({ phieu: [], canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
  const f = { ngay: '2026-10-10', khoNhan: 'A', khoGiam: 'B', loNhan: 'L1', loGiam: 'L1', kg: 5000, lyDo: 'mưa', chungTu: 'BB-1' }, ma = 'DCAMTEST1';
  const ve = E.dcamGhi([], f, ma, 'THUC_TE', { by: 'u', at: 't' });
  const dl = { tables: { phieu: { upsert: ve, del: [] }, audit_log: { append: [{ at: 't', action: 'DCAM_GHI', id: ve[0].id, detail: 'x' }, { at: 't', action: 'DCAM_GHI', id: ve[1].id, detail: 'x (vế đối ứng)' }] } }, meta: {} };
  const real = st.flush; let fail = true; st.flush = function () { if (fail) { fail = false; throw new Error('đĩa đầy (giả lập)'); } return real.call(this); };
  assert.throws(() => st.applyDelta(dl), /CHƯA được lưu bền/); assert.equal(st.load().phieu.length, 0);
  st.applyDelta(dl);
  const st2 = new Store(dir); await st2.open(); const s = st2.load(), v = s.phieu.filter(p => p.nguon === 'DCAM');
  assert.equal(v.length, 2); assert.equal(v.filter(p => p.loai === 'TT').length, 1); assert.ok(v.every(p => p.dcamId === ma && p.dcamChungTu === 'BB-1' && p.dcamLyDo === 'mưa' && p.mt === 0 && Math.abs(p.bdmt - 5) < 1e-12));
  assert.equal(s.log.filter(l => l.action === 'DCAM_GHI').length, 2); assert.deepEqual(E.dcamToanVen(s.phieu), []);
});

test('Ghi hàng loạt dừng trước khi thay đổi DB nếu sao lưu an toàn thất bại', async t => {
  const { dir, st } = await mk();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const initial = ST(25);
  st.save(initial, { noBackup: true });
  const disk = fs.readFileSync(st.file);
  fs.rmdirSync(st.backupDir);
  fs.writeFileSync(st.backupDir, 'thư mục sao lưu không khả dụng');
  const del = initial.phieu.slice(0, 20).map(p => p.id);
  assert.throws(() => st.applyDelta({ tables: { phieu: { del } } }), /Không sao lưu được/);
  assert.throws(() => st.save(ST(5)), /Không sao lưu được/);
  assert.equal(st.load().phieu.length, 25);
  assert.deepEqual(fs.readFileSync(st.file), disk);
});

test('Từ chối mở hoặc phục hồi SQLite có schema mới hơn mà không sửa dữ liệu', async t => {
  const { dir, st } = await mk();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  st.save(ST(2), { noBackup: true });
  const current = fs.readFileSync(st.file);
  const supported = st.schemaVersion();
  st.db.run("UPDATE meta SET value = ? WHERE key = 'schema_version'", [String(supported + 1)]);
  st.flush();
  const newer = fs.readFileSync(st.file);
  await assert.rejects(new Store(dir).open('3.2.3'), /ứng dụng mới hơn/);
  assert.deepEqual(fs.readFileSync(st.file), newer);
  const name = 'future.sqlite';
  fs.writeFileSync(require('node:path').join(st.backupDir, name), newer);
  fs.writeFileSync(st.file, current);
  const reopened = new Store(dir);
  await reopened.open();
  assert.throws(() => reopened.restoreBackup(name), /ứng dụng mới hơn/);
  assert.deepEqual(fs.readFileSync(st.file), current);
});
