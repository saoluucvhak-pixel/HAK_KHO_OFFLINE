// Kiểm thử sao lưu đầy đủ (3.2.1): phản chiếu LuuTru + manifest SHA-256, khôi phục tệp thiếu, kiểm cấu trúc JSON, gói .zip, bản an toàn, lỗi ghi giữa chừng
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, Archive } = require('../src/db.js');
const SL = require('../src/saoluu.js');
const K = require('../renderer-src/saoluu-kiem.js');
const mk = async () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdk-sl')); const st = new Store(dir); await st.open(); return { dir, st }; };
const P = (i, o) => Object.assign({ id: 'p' + i, loai: 'TT', ngay: '2026-10-0' + (1 + (i % 9)), dot: 'L' + (i % 2), kho: 'K', mt: i }, o);
const ST = n => ({ phieu: Array.from({ length: n }, (_, i) => P(i)), canXe: [], tieuHao: [], kiemKe: [], snapshots: [{ id: 's1', ten: 'x' }], log: [] });
const luu = (dir, name, txt) => { fs.mkdirSync(dir + '/LuuTru', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/' + name, txt); };

test('B-1: sao lưu phản chiếu LuuTru vào backups/LuuTru kèm manifest SHA-256 và kiểm đọc lại', async () => {
  const { dir, st } = await mk(); st.save(ST(3));
  luu(dir, 'lo-A.sqlite', 'AAAA'); luu(dir, 'nam-2025.sqlite', 'BBBBBB');
  st.dailyBackup(true);
  const lt = st.lastBackup.luuTru; assert.equal(st.lastBackup.luuTruError, null);
  assert.equal(lt.total, 2); assert.equal(lt.copied, 2); assert.equal(lt.verified, 2); assert.deepEqual(lt.bad, []);
  assert.equal(fs.readFileSync(dir + '/backups/LuuTru/lo-A.sqlite', 'utf8'), 'AAAA');
  const man = JSON.parse(fs.readFileSync(dir + '/backups/LuuTru.manifest.json', 'utf8'));
  assert.equal(man.files['lo-A.sqlite'].sha256, SL.sha256(Buffer.from('AAAA')));
  // cập nhật nội dung cùng độ dài → vẫn được cập nhật (so băm, không chỉ cỡ)
  luu(dir, 'lo-A.sqlite', 'ZZZZ'); st.dailyBackup(true);
  assert.equal(fs.readFileSync(dir + '/backups/LuuTru/lo-A.sqlite', 'utf8'), 'ZZZZ');
  // xóa ở nguồn → bản phản chiếu vẫn giữ (không bao giờ xóa)
  fs.unlinkSync(dir + '/LuuTru/nam-2025.sqlite'); st.dailyBackup(true);
  assert.ok(fs.existsSync(dir + '/backups/LuuTru/nam-2025.sqlite'));
  assert.equal(st.lastBackup.luuTru.verified, 2);
});
test('B-1: bản phản chiếu bị sửa / mất → kiểm đọc lại báo sai, không làm hỏng sao lưu chính', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.sqlite', '1111');
  const n = st.dailyBackup(true); assert.ok(n);
  // làm hỏng việc phản chiếu: backups/LuuTru là một tệp
  fs.rmSync(dir + '/backups/LuuTru', { recursive: true }); fs.writeFileSync(dir + '/backups/LuuTru', 'x');
  const n2 = st.dailyBackup(true); assert.ok(n2, 'sao lưu chính vẫn thành công');
  assert.ok(st.lastBackup.luuTruError); assert.equal(st.lastBackup.luuTru, null); assert.equal(st.backupError, null);
  assert.ok(fs.existsSync(dir + '/backups/' + n2));
});
test('B-1: khôi phục bản sao lưu đưa lại tệp lưu trữ còn thiếu, KHÔNG ghi đè tệp đang có', async () => {
  const { dir, st } = await mk(); st.save(ST(3)); luu(dir, 'lo-A.sqlite', 'AAAA'); luu(dir, 'lo-B.sqlite', 'BBBB');
  const n = st.dailyBackup(true);
  fs.unlinkSync(dir + '/LuuTru/lo-A.sqlite'); luu(dir, 'lo-B.sqlite', 'DANG-DUNG');
  const r = st.restoreBackup(n);
  assert.equal(r._meta.luuTruKhoiPhuc.restored, 1);
  assert.equal(fs.readFileSync(dir + '/LuuTru/lo-A.sqlite', 'utf8'), 'AAAA');
  assert.equal(fs.readFileSync(dir + '/LuuTru/lo-B.sqlite', 'utf8'), 'DANG-DUNG');
});
test('B-1: tệp phản chiếu sai băm không được chép lại; tệp đã gộp (da_gop) không bị hồi sinh', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'x.sqlite', 'XXXX'); luu(dir, 'y.sqlite', 'YYYY'); luu(dir, 'z.sqlite', 'ZZZZ');
  const n = st.dailyBackup(true);
  fs.writeFileSync(dir + '/backups/LuuTru/x.sqlite', 'HONG');          // bản phản chiếu bị hỏng
  fs.rmSync(dir + '/LuuTru', { recursive: true }); fs.mkdirSync(dir + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/da_gop/y.sqlite', 'YYYY'); // y đã gộp vào năm
  const r = st.restoreLuuTru();
  assert.deepEqual(r.bad, ['x.sqlite']); assert.deepEqual(r.boQua, ['y.sqlite']); assert.equal(r.restored, 1);
  assert.ok(!fs.existsSync(dir + '/LuuTru/x.sqlite')); assert.ok(!fs.existsSync(dir + '/LuuTru/y.sqlite')); assert.ok(fs.existsSync(dir + '/LuuTru/z.sqlite'));
});
test('Tệp lưu trữ thật (Archive) được phản chiếu và đọc lại được sau khi khôi phục', async () => {
  const { dir, st } = await mk(); st.save(ST(2));
  await Archive.write(dir + '/LuuTru', 'lo-L1.sqlite', ST(4));
  st.dailyBackup(true); fs.rmSync(dir + '/LuuTru', { recursive: true });
  st.restoreLuuTru();
  const a = await Archive.read(dir + '/LuuTru', 'lo-L1.sqlite'); assert.equal(a.phieu.length, 4);
});

test('B-2: kiểm cấu trúc JSON - hợp lệ, thiếu trường, trùng id, version, sai kiểu (thông báo tiếng Việt)', () => {
  const ok = { app: 'kho-dam-keo-hak', version: 2, savedAt: new Date().toISOString(), state: ST(3) };
  const r = K.kiemCauTruc(ok); assert.ok(r.ok); assert.deepEqual(r.tomTat, { phieu: 3, phieuTong: 3, lo: 2, ngayCuoi: '2026-10-03', snapshots: 1 });
  const bad = f => { const j = JSON.parse(JSON.stringify(ok)); f(j); return K.kiemCauTruc(j); };
  assert.ok(!K.kiemCauTruc(null).ok); assert.ok(!K.kiemCauTruc([]).ok);
  assert.match(bad(j => { j.app = 'khac'; }).errors[0], /không phải file sao lưu/);
  assert.match(bad(j => { delete j.version; }).errors.join(), /Thiếu số phiên bản/);
  assert.match(bad(j => { j.version = 9; }).errors.join(), /mới hơn/);
  assert.match(bad(j => { delete j.state.phieu; }).errors.join(), /state\.phieu/);
  assert.match(bad(j => { j.state.phieu = {}; }).errors.join(), /state\.phieu/);
  assert.match(bad(j => { delete j.state.snapshots; }).errors.join(), /state\.snapshots/);
  assert.match(bad(j => { j.state.canXe = 'x'; }).errors.join(), /canXe/);
  assert.match(bad(j => { j.state.phieu[1].id = 'p0'; }).errors.join(), /trùng/);
  assert.match(bad(j => { delete j.state.phieu[2].id; }).errors.join(), /thiếu mã/);
  assert.match(bad(j => { j.state.phieu[0] = 5; }).errors.join(), /không phải đối tượng/);
  assert.match(bad(j => { j.chungThu = []; }).errors.join(), /chungThu/);
  assert.ok(!bad(j => { delete j.state; }).ok);
  assert.ok(bad(j => { delete j.state.tieuHao; }).ok);   // thiếu tieuHao chỉ cảnh báo
});
test('B-2: tóm tắt không đếm phiếu đã xóa; số lô và ngày cuối đúng', () => {
  const t = K.tomTat({ phieu: [P(1, { ngay: '2026-01-05' }), P(2, { deleted: true, ngay: '2026-12-31', dot: 'Z' }), P(3, { ngay: '2026-02-01', dot: 'L0' })], snapshots: [] });
  assert.deepEqual(t, { phieu: 2, phieuTong: 3, lo: 2, ngayCuoi: '2026-02-01', snapshots: 0 });
});
test('B-2: bản an toàn kho-truoc-khoi-phuc-json-… được tạo, cả khi gọi hai lần liên tiếp', async () => {
  const { dir, st } = await mk(); st.save(ST(3));
  const a = st.safetyBackup('khoi-phuc-json'), b = st.safetyBackup('khoi-phuc-json');
  assert.match(a, /^kho-truoc-khoi-phuc-json-.*\.sqlite$/); assert.ok(b && b !== a);
  assert.equal(st.inspect(fs.readFileSync(dir + '/backups/' + a)).phieu, 3);
  // không có file dữ liệu → null (giao diện dừng khôi phục)
  const { st: st2 } = await mk(); fs.rmSync(st2.file, { force: true }); assert.equal(st2.safetyBackup('khoi-phuc-json'), null);
});
test('B-3: kiểm tra bản sao lưu SQLite ở bộ nhớ, không đụng dữ liệu hiện tại', async () => {
  const { dir, st } = await mk(); st.save(ST(5)); const n = st.dailyBackup(true);
  st.save(Object.assign(ST(5), { phieu: ST(7).phieu }));   // dữ liệu hiện tại khác
  const before = fs.readFileSync(st.file);
  const r = st.inspectBackup(n); assert.ok(r.ok); assert.equal(r.phieu, 5); assert.equal(r.lo, 2); assert.equal(r.snapshots, 1); assert.equal(r.ngayCuoi, '2026-10-05');
  assert.equal(st.load().phieu.length, 7); assert.ok(before.equals(fs.readFileSync(st.file)));
  fs.writeFileSync(dir + '/backups/hong.sqlite', Buffer.alloc(3000, 7)); assert.equal(st.inspectBackup('hong.sqlite').ok, false);
  assert.throws(() => st.inspectBackup('khong-co.sqlite'), /Không tìm thấy/);
});

test('B-3: gói đầy đủ .zip - tạo, mở, kiểm băm, áp dụng chỉ tệp thiếu', async () => {
  const { dir, st } = await mk(); st.save(ST(4));
  fs.mkdirSync(dir + '/ChungThu', { recursive: true }); fs.writeFileSync(dir + '/ChungThu/ct 1 ư.pdf', Buffer.from('PDF-1'));
  luu(dir, 'lo-A.sqlite', 'AAAA'); fs.mkdirSync(dir + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/da_gop/c.sqlite', 'CCCC');
  const g = SL.taoGoi(dir, ST(4), '9.9.9');
  assert.equal(g.manifest.appVersion, '9.9.9'); assert.equal(g.manifest.tong.phieu, 4); assert.equal(g.manifest.tong.chungThu, 1); assert.equal(g.manifest.tong.luuTru, 2);
  const o = SL.moGoi(g.buffer); assert.ok(o.ok, o.problems.join()); assert.equal(o.payload.state.phieu.length, 4); assert.equal(o.tomTat.phieu, 4);
  assert.ok(o.manifest.files.every(f => /^[0-9a-f]{64}$/.test(f.sha256)));
  // máy mới: thư mục trống
  const { dir: d2 } = await mk(); const r = SL.apDungGoi(o, d2);
  assert.equal(r.chungThu, 1); assert.equal(r.luuTru, 2); assert.equal(fs.readFileSync(d2 + '/LuuTru/lo-A.sqlite', 'utf8'), 'AAAA'); assert.equal(fs.readFileSync(d2 + '/ChungThu/ct 1 ư.pdf', 'utf8'), 'PDF-1');
  // lần hai: không ghi đè
  fs.writeFileSync(d2 + '/LuuTru/lo-A.sqlite', 'MOI'); const r2 = SL.apDungGoi(o, d2); assert.equal(r2.chungThu + r2.luuTru, 0); assert.equal(fs.readFileSync(d2 + '/LuuTru/lo-A.sqlite', 'utf8'), 'MOI');
});
test('B-3: gói hỏng bị phát hiện - cắt dở, sửa 1 byte, thiếu manifest, tên tệp nguy hiểm', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.sqlite', 'x'.repeat(5000));
  const g = SL.taoGoi(dir, ST(2), '1.0.0').buffer;
  assert.throws(() => SL.moGoi(g.slice(0, g.length - 40)), /zip|cắt/);
  assert.throws(() => SL.moGoi(Buffer.from('không phải zip')), /zip/);
  const sua = Buffer.from(g); sua[40] ^= 0xFF;            // byte nằm trong dữ liệu nén của tệp đầu tiên
  assert.throws(() => SL.moGoi(sua), /CRC|giải nén|hỏng/);
  const noMan = SL.zipBuild([{ name: 'kho.json', data: Buffer.from('{}') }]); assert.throws(() => SL.moGoi(noMan), /manifest/);
  assert.throws(() => SL.zipRead(SL.zipBuild([{ name: '../x', data: Buffer.from('1') }])), /không an toàn/);
  // sai băm trong manifest (zip hợp lệ nhưng nội dung khác manifest) → ok=false
  const e = SL.zipRead(g); const man = JSON.parse(e.get('manifest.json')); man.files[1].sha256 = '0'.repeat(64);
  e.set('manifest.json', Buffer.from(JSON.stringify(man))); const o = SL.moGoi(SL.zipBuild([...e].map(([name, data]) => ({ name, data }))));
  assert.equal(o.ok, false); assert.match(o.problems.join(), /Sai mã SHA-256/);
});
test('B-3: JSON kèm lưu trữ - khôi phục chỉ tệp thiếu, kiểm băm, chặn đường dẫn nguy hiểm', async () => {
  const { dir } = await mk(); luu(dir, 'lo-A.sqlite', 'AAAA');
  const map = SL.luuTruChoJson(dir); assert.equal(map['lo-A.sqlite'].sha256, SL.sha256(Buffer.from('AAAA')));
  const { dir: d2 } = await mk();
  map['../thoat.sqlite'] = { data: 'QQ==' }; map['hong.sqlite'] = { sha256: '0'.repeat(64), data: Buffer.from('1').toString('base64') };
  const r = SL.khoiPhucLuuTruJson(d2, map); assert.equal(r.restored, 1); assert.equal(r.bad.length, 2);
  assert.ok(!fs.existsSync(path.join(d2, 'thoat.sqlite')) && !fs.existsSync(path.join(d2, '..', 'thoat.sqlite')));
});

test('Lỗi ghi giữa chừng (KHO_FAULT_FLUSH): khôi phục dừng, dữ liệu và LuuTru nguyên vẹn, bản an toàn vẫn còn', async () => {
  const { dir, st } = await mk(); st.save(ST(3)); luu(dir, 'lo-A.sqlite', 'AAAA');
  const n = st.dailyBackup(true);
  st.save(ST(6));
  fs.unlinkSync(dir + '/LuuTru/lo-A.sqlite');
  const co = path.join(dir, 'co-loi'); fs.writeFileSync(co, '1'); process.env.KHO_FAULT_FLUSH = co;
  try { assert.throws(() => st.restoreBackup(n), /giả lập|Lỗi ghi/); } finally { delete process.env.KHO_FAULT_FLUSH; }
  assert.equal(st.load().phieu.length, 6, 'dữ liệu hiện tại giữ nguyên');
  assert.ok(!fs.existsSync(dir + '/LuuTru/lo-A.sqlite'), 'chưa khôi phục tệp lưu trữ khi ghi dữ liệu lỗi');
  assert.ok(fs.readdirSync(dir + '/backups').some(f => /^kho-truoc-khoi-phuc-/.test(f)));
  assert.equal(st.restoreBackup(n).phieu.length, 3);        // thử lại sau khi hết lỗi
  assert.ok(fs.existsSync(dir + '/LuuTru/lo-A.sqlite'));
});
test('Lỗi ghi khi lưu: sao lưu LuuTru không bị ảnh hưởng, ghi lại thì đúng một kết quả', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.sqlite', 'AAAA'); st.dailyBackup(true);
  const co = path.join(dir, 'co-loi'); fs.writeFileSync(co, '1'); process.env.KHO_FAULT_FLUSH = co;
  const dl = { tables: { phieu: { upsert: [P(50)], del: [] } } };
  try { assert.throws(() => st.applyDelta(dl), /Không ghi được/); } finally { delete process.env.KHO_FAULT_FLUSH; }
  assert.equal(st.load().phieu.length, 2); st.applyDelta(dl); assert.equal(st.load().phieu.length, 3);
  assert.equal(SL.sha256(fs.readFileSync(dir + '/backups/LuuTru/a.sqlite')), SL.sha256(Buffer.from('AAAA')));
});
