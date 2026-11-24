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
  luu(dir, 'lo-A.dat', 'AAAA'); luu(dir, 'nam-2025.dat', 'BBBBBB');
  st.dailyBackup(true);
  const lt = st.lastBackup.luuTru; assert.equal(st.lastBackup.luuTruError, null);
  assert.equal(lt.total, 2); assert.equal(lt.copied, 2); assert.equal(lt.verified, 2); assert.deepEqual(lt.bad, []);
  assert.equal(fs.readFileSync(dir + '/backups/LuuTru/lo-A.dat', 'utf8'), 'AAAA');
  const man = JSON.parse(fs.readFileSync(dir + '/backups/LuuTru.manifest.json', 'utf8'));
  assert.equal(man.files['lo-A.dat'].sha256, SL.sha256(Buffer.from('AAAA')));
  // cập nhật nội dung cùng độ dài → vẫn được cập nhật (so băm, không chỉ cỡ)
  luu(dir, 'lo-A.dat', 'ZZZZ'); st.dailyBackup(true);
  assert.equal(fs.readFileSync(dir + '/backups/LuuTru/lo-A.dat', 'utf8'), 'ZZZZ');
  // xóa ở nguồn → bản phản chiếu vẫn giữ (không bao giờ xóa)
  fs.unlinkSync(dir + '/LuuTru/nam-2025.dat'); st.dailyBackup(true);
  assert.ok(fs.existsSync(dir + '/backups/LuuTru/nam-2025.dat'));
  assert.equal(st.lastBackup.luuTru.verified, 2);
});
test('B-1: bản phản chiếu bị sửa / mất → kiểm đọc lại báo sai, không làm hỏng sao lưu chính', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.dat', '1111');
  const n = st.dailyBackup(true); assert.ok(n);
  // làm hỏng việc phản chiếu: backups/LuuTru là một tệp
  fs.rmSync(dir + '/backups/LuuTru', { recursive: true }); fs.writeFileSync(dir + '/backups/LuuTru', 'x');
  const n2 = st.dailyBackup(true); assert.ok(n2, 'sao lưu chính vẫn thành công');
  assert.ok(st.lastBackup.luuTruError); assert.equal(st.lastBackup.luuTru, null); assert.equal(st.backupError, null);
  assert.ok(fs.existsSync(dir + '/backups/' + n2));
});
test('B-1: khôi phục bản sao lưu đưa lại tệp lưu trữ còn thiếu, KHÔNG ghi đè tệp đang có', async () => {
  const { dir, st } = await mk(); st.save(ST(3)); luu(dir, 'lo-A.dat', 'AAAA'); luu(dir, 'lo-B.dat', 'BBBB');
  const n = st.dailyBackup(true);
  fs.unlinkSync(dir + '/LuuTru/lo-A.dat'); luu(dir, 'lo-B.dat', 'DANG-DUNG');
  const r = st.restoreBackup(n);
  assert.equal(r._meta.luuTruKhoiPhuc.restored, 1);
  assert.equal(fs.readFileSync(dir + '/LuuTru/lo-A.dat', 'utf8'), 'AAAA');
  assert.equal(fs.readFileSync(dir + '/LuuTru/lo-B.dat', 'utf8'), 'DANG-DUNG');
});
test('B-1: tệp phản chiếu sai băm không được chép lại; tệp đã gộp (da_gop) không bị hồi sinh', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'x.dat', 'XXXX'); luu(dir, 'y.dat', 'YYYY'); luu(dir, 'z.dat', 'ZZZZ');
  const n = st.dailyBackup(true);
  fs.writeFileSync(dir + '/backups/LuuTru/x.dat', 'HONG');          // bản phản chiếu bị hỏng
  fs.rmSync(dir + '/LuuTru', { recursive: true }); fs.mkdirSync(dir + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/da_gop/y.dat', 'YYYY'); // y đã gộp vào năm
  const r = st.restoreLuuTru();
  assert.deepEqual(r.bad, ['x.dat']); assert.deepEqual(r.boQua, ['y.dat']); assert.equal(r.restored, 1);
  assert.ok(!fs.existsSync(dir + '/LuuTru/x.dat')); assert.ok(!fs.existsSync(dir + '/LuuTru/y.dat')); assert.ok(fs.existsSync(dir + '/LuuTru/z.dat'));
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
  luu(dir, 'lo-A.dat', 'AAAA'); fs.mkdirSync(dir + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/da_gop/c.dat', 'CCCC');
  const g = SL.taoGoi(dir, ST(4), '9.9.9');
  assert.equal(g.manifest.appVersion, '9.9.9'); assert.equal(g.manifest.tong.phieu, 4); assert.equal(g.manifest.tong.chungThu, 1); assert.equal(g.manifest.tong.luuTru, 2);
  const o = SL.moGoi(g.buffer); assert.ok(o.ok, o.problems.join()); assert.equal(o.payload.state.phieu.length, 4); assert.equal(o.tomTat.phieu, 4);
  assert.ok(o.manifest.files.every(f => /^[0-9a-f]{64}$/.test(f.sha256)));
  // máy mới: thư mục trống
  const { dir: d2 } = await mk(); const r = SL.apDungGoi(o, d2);
  assert.equal(r.chungThu, 1); assert.equal(r.luuTru, 2); assert.equal(fs.readFileSync(d2 + '/LuuTru/lo-A.dat', 'utf8'), 'AAAA'); assert.equal(fs.readFileSync(d2 + '/ChungThu/ct 1 ư.pdf', 'utf8'), 'PDF-1');
  // lần hai: không ghi đè
  fs.writeFileSync(d2 + '/LuuTru/lo-A.dat', 'MOI'); const r2 = SL.apDungGoi(o, d2); assert.equal(r2.chungThu + r2.luuTru, 0); assert.equal(fs.readFileSync(d2 + '/LuuTru/lo-A.dat', 'utf8'), 'MOI');
});
test('B-3: gói hỏng bị phát hiện - cắt dở, sửa 1 byte, thiếu manifest, tên tệp nguy hiểm', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.dat', 'x'.repeat(5000));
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
  const { dir } = await mk(); luu(dir, 'lo-A.dat', 'AAAA');
  const map = SL.luuTruChoJson(dir); assert.equal(map['lo-A.dat'].sha256, SL.sha256(Buffer.from('AAAA')));
  const { dir: d2 } = await mk();
  map['../thoat.sqlite'] = { data: 'QQ==' }; map['hong.sqlite'] = { sha256: '0'.repeat(64), data: Buffer.from('1').toString('base64') };
  const r = SL.khoiPhucLuuTruJson(d2, map); assert.equal(r.restored, 1); assert.equal(r.bad.length, 2);
  assert.ok(!fs.existsSync(path.join(d2, 'thoat.sqlite')) && !fs.existsSync(path.join(d2, '..', 'thoat.sqlite')));
});

test('Lỗi ghi giữa chừng (KHO_FAULT_FLUSH): khôi phục dừng, dữ liệu và LuuTru nguyên vẹn, bản an toàn vẫn còn', async () => {
  const { dir, st } = await mk(); st.save(ST(3)); luu(dir, 'lo-A.dat', 'AAAA');
  const n = st.dailyBackup(true);
  st.save(ST(6));
  fs.unlinkSync(dir + '/LuuTru/lo-A.dat');
  const co = path.join(dir, 'co-loi'); fs.writeFileSync(co, '1'); process.env.KHO_FAULT_FLUSH = co;
  try { assert.throws(() => st.restoreBackup(n), /giả lập|Lỗi ghi/); } finally { delete process.env.KHO_FAULT_FLUSH; }
  assert.equal(st.load().phieu.length, 6, 'dữ liệu hiện tại giữ nguyên');
  assert.ok(!fs.existsSync(dir + '/LuuTru/lo-A.dat'), 'chưa khôi phục tệp lưu trữ khi ghi dữ liệu lỗi');
  assert.ok(fs.readdirSync(dir + '/backups').some(f => /^kho-truoc-khoi-phuc-/.test(f)));
  assert.equal(st.restoreBackup(n).phieu.length, 3);        // thử lại sau khi hết lỗi
  assert.ok(fs.existsSync(dir + '/LuuTru/lo-A.dat'));
});
test('Lỗi ghi khi lưu: sao lưu LuuTru không bị ảnh hưởng, ghi lại thì đúng một kết quả', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); luu(dir, 'a.dat', 'AAAA'); st.dailyBackup(true);
  const co = path.join(dir, 'co-loi'); fs.writeFileSync(co, '1'); process.env.KHO_FAULT_FLUSH = co;
  const dl = { tables: { phieu: { upsert: [P(50)], del: [] } } };
  try { assert.throws(() => st.applyDelta(dl), /Không ghi được/); } finally { delete process.env.KHO_FAULT_FLUSH; }
  assert.equal(st.load().phieu.length, 2); st.applyDelta(dl); assert.equal(st.load().phieu.length, 3);
  assert.equal(SL.sha256(fs.readFileSync(dir + '/backups/LuuTru/a.dat')), SL.sha256(Buffer.from('AAAA')));
});

// ---------- Bổ sung sau rà soát (F1, F3, F5, F6, F7, F10) ----------
const zlib = require('zlib');
const tep = (n, tenLo) => ({ phieu: Array.from({ length: n }, (_, i) => P(i, { id: tenLo + '-' + i, dot: tenLo })), canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
test('F1: lô đã gộp năm (Archive.merge) KHÔNG bị hồi sinh khi khôi phục từ bản phản chiếu; tên thật LuuTru_<tắt>_lo_*', async () => {
  const { dir, st } = await mk(); st.save(ST(2)); const LT = dir + '/LuuTru';
  await Archive.write(LT, 'LuuTru_HAK_lo_A.sqlite', tep(2, 'A')); await Archive.write(LT, 'LuuTru_HAK_lo_B.sqlite', tep(2, 'B'));
  st.dailyBackup(true);                                     // mirror giữ cả hai tệp lô
  await Archive.merge(LT, ['LuuTru_HAK_lo_A.sqlite', 'LuuTru_HAK_lo_B.sqlite'], 'LuuTru_HAK_nam_2026.sqlite');
  st.dailyBackup(true);                                     // mirror biết A, B đã chuyển sang da_gop (qua manifest), không chép da_gop
  assert.ok(!fs.existsSync(dir + '/backups/LuuTru/da_gop'));
  const man = JSON.parse(fs.readFileSync(dir + '/backups/LuuTru.manifest.json', 'utf8')); assert.deepEqual(man.daChuyen.gop.sort(), ['LuuTru_HAK_lo_A.sqlite', 'LuuTru_HAK_lo_B.sqlite']);
  // mất cả thư mục LuuTru (kể cả da_gop) rồi khôi phục: chỉ còn tệp năm
  fs.rmSync(LT, { recursive: true });
  const r = st.restoreLuuTru(); assert.deepEqual(fs.readdirSync(LT).sort(), ['LuuTru_HAK_nam_2026.sqlite']); assert.equal(r.restored, 1); assert.equal(r.boQua.length, 2);
  assert.equal((await Archive.read(LT, 'LuuTru_HAK_nam_2026.sqlite')).phieu.length, 4);
});
test('F1/F8: so khớp tiền tố chính xác - lô A đã khôi phục không chặn nhầm lô A-1', async () => {
  const { dir, st } = await mk(); st.save(ST(1)); const LT = dir + '/LuuTru';
  luu(dir, 'LuuTru_HAK_lo_A.dat', 'A'); luu(dir, 'LuuTru_HAK_lo_A-1.dat', 'A1');
  st.dailyBackup(true);
  fs.rmSync(LT, { recursive: true }); fs.mkdirSync(LT + '/da_khoi_phuc', { recursive: true });
  fs.writeFileSync(LT + '/da_khoi_phuc/LuuTru_HAK_lo_A-1700000000000.dat', 'x');   // lô A đã khôi phục về dữ liệu đang dùng
  const r = st.restoreLuuTru();
  assert.deepEqual(r.boQua, ['LuuTru_HAK_lo_A.dat']); assert.ok(fs.existsSync(LT + '/LuuTru_HAK_lo_A-1.dat')); assert.ok(!fs.existsSync(LT + '/LuuTru_HAK_lo_A.dat'));
});
test('F1: gói .zip và JSON cũng không hồi sinh tệp đã gộp', async () => {
  const { dir } = await mk(); luu(dir, 'LuuTru_HAK_lo_A.dat', 'A'); fs.mkdirSync(dir + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(dir + '/LuuTru/da_gop/LuuTru_HAK_lo_A.dat', 'A');
  const o = SL.moGoi(SL.taoGoi(dir, ST(1), '1').buffer);
  const { dir: d2 } = await mk(); fs.mkdirSync(d2 + '/LuuTru/da_gop', { recursive: true }); fs.writeFileSync(d2 + '/LuuTru/da_gop/LuuTru_HAK_lo_A.dat', 'A');
  SL.apDungGoi(o, d2); assert.ok(!fs.existsSync(d2 + '/LuuTru/LuuTru_HAK_lo_A.dat'));
  const r = SL.khoiPhucLuuTruJson(d2, { 'LuuTru_HAK_lo_A.dat': { data: 'QQ==' } }); assert.equal(r.restored, 0);
  // máy mới trống: gói có cả da_gop → thứ tự không quan trọng, tệp lô không bị ghi
  const { dir: d3 } = await mk(); SL.apDungGoi(o, d3); assert.ok(!fs.existsSync(d3 + '/LuuTru/LuuTru_HAK_lo_A.dat')); assert.ok(fs.existsSync(d3 + '/LuuTru/da_gop/LuuTru_HAK_lo_A.dat'));
});
test('F7: nguồn .sqlite hỏng không đè lên bản phản chiếu đang tốt', async () => {
  const { dir, st } = await mk(); st.save(ST(1)); await Archive.write(dir + '/LuuTru', 'lo-T.sqlite', tep(3, 'T'));
  st.dailyBackup(true); const tot = fs.readFileSync(dir + '/backups/LuuTru/lo-T.sqlite');
  fs.writeFileSync(dir + '/LuuTru/lo-T.sqlite', Buffer.alloc(4000, 9));
  st.dailyBackup(true); assert.deepEqual(st.lastBackup.luuTru.nguonHong, ['lo-T.sqlite']);
  assert.ok(tot.equals(fs.readFileSync(dir + '/backups/LuuTru/lo-T.sqlite')));
  assert.equal(st.lastBackup.luuTru.bad.length, 0);
});
test('F5: ghi tệp khôi phục nguyên tử - không để lại .tmp', async () => {
  const { dir, st } = await mk(); st.save(ST(1)); luu(dir, 'a.dat', 'AAAA'); st.dailyBackup(true); fs.rmSync(dir + '/LuuTru', { recursive: true });
  st.restoreLuuTru(); SL.khoiPhucLuuTruJson(dir, { 'b.dat': { data: 'QQ==' } });
  const all = SL.listFiles(dir, 'LuuTru'); assert.deepEqual(all.sort(), ['a.dat', 'b.dat']);
  assert.ok(!fs.readdirSync(dir + '/LuuTru').some(f => f.endsWith('.tmp')));
});
test('F6: safeRel chặn ký tự cấm, tên thiết bị Windows, dấu chấm / khoảng trắng cuối, thoát thư mục', () => {
  for (const x of ['a<b.dat', 'a:b', 'a"b', 'a|b', 'a?b', 'a*b', 'a\x01b', 'CON', 'nul.txt', 'Com1.pdf', 'lpt9', 'da/aux.dat', 'abc.', 'abc ', 'x/y. /z', '../x', '/abs', 'a\\b', '', 'a//b']) assert.equal(SL.safeRel(x), null, JSON.stringify(x));
  for (const x of ['ct 1 ư.pdf', 'LuuTru_HAK_lo_A-1.sqlite', 'da_gop/a.sqlite', 'console.pdf', 'com10.pdf']) assert.equal(SL.safeRel(x), x);
  assert.throws(() => SL.zipRead(SL.zipBuild([{ name: 'LuuTru/NUL.pdf', data: Buffer.from('1') }])), /không an toàn/);
});
test('F3: chống zip bomb - tỷ lệ nén, trần từng tệp, trần tổng, số tệp, kích thước khai báo sai', () => {
  const lim = { maxFile: 1000000, maxTotal: 1500000, ratioTu: 1000000, maxRatio: 200 };
  // tỷ lệ nén cao: 20 MB số 0 nén còn ~20 KB (>200:1), mặc định ratioTu 16 MB
  const bom = SL.zipBuild([{ name: 'x.bin', data: Buffer.alloc(20 * 1024 * 1024) }]); assert.ok(bom.length < 100000);
  assert.throws(() => SL.zipRead(bom), /tỷ lệ nén/);
  // tệp nhỏ nén cao không bị chặn oan (dưới ngưỡng ratioTu)
  assert.equal(SL.zipRead(SL.zipBuild([{ name: 'x.bin', data: Buffer.alloc(1024 * 1024) }])).get('x.bin').length, 1024 * 1024);
  assert.throws(() => SL.zipRead(SL.zipBuild([{ name: 'x.bin', data: Buffer.alloc(2000000) }]), { maxFile: 1000000 }), /quá lớn/);
  assert.throws(() => SL.zipRead(SL.zipBuild([{ name: 'a', data: Buffer.alloc(900000, 1) }, { name: 'b', data: Buffer.alloc(900000, 2) }]), lim), /Tổng dung lượng/);
  assert.throws(() => SL.zipRead(SL.zipBuild([{ name: 'a', data: Buffer.from('1') }, { name: 'b', data: Buffer.from('2') }]), { maxEntries: 1 }), /quá nhiều tệp/);
  assert.throws(() => SL.zipRead(Buffer.alloc(100), { maxZip: 50 }), /quá lớn/);
  // khai báo kích thước nhỏ nhưng dữ liệu thật lớn: maxOutputLength chặn
  const g = Buffer.from(SL.zipBuild([{ name: 'a.bin', data: Buffer.alloc(500000) }])); const off = g.indexOf(Buffer.from('a.bin'));
  g.writeUInt32LE(100, off - 30 + 22); const cd = g.indexOf(Buffer.from([0x50, 0x4b, 1, 2])); g.writeUInt32LE(100, cd + 24);
  assert.throws(() => SL.zipRead(g), /giải nén|CRC|hỏng/);
  assert.equal(SL.ZIP_LIM.maxFile, 512 * 1024 * 1024); assert.equal(SL.ZIP_LIM.maxTotal, 1536 * 1024 * 1024);
});
test('F10: khóa null trong state không có trong kiểm cấu trúc lỗi (cfg/reviewed/canMap null được chấp nhận)', () => {
  const j = { app: 'kho-dam-keo-hak', version: 2, state: Object.assign(ST(1), { cfg: null, reviewed: null, canMap: null }) };
  assert.ok(K.kiemCauTruc(j).ok);
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer-src/modules/export-du-lieu.js'), 'utf8');
  assert.match(src, /if \(st\[k\] == null\) delete st\[k\]/);                   // bỏ khóa null trước Object.assign
  assert.equal((src.match(/sv\.ok === false/g) || []).length, 2);                // F2: saveNow trả {ok:false} ở backupFull và restore
});
test('F4: liên kết / thông báo trỏ vào phần tử trong tab Cài đặt đều mở đúng tab', () => {
  const R = f => fs.readFileSync(path.join(__dirname, '..', 'renderer-src', f), 'utf8');
  assert.match(R('modules/gui-bao-cao.js'), /href="#cai-dat\?tab=dongbo"/);
  assert.match(R('modules/luu-tru.js'), /href="#cai-dat\?tab=luutru"/); assert.match(R('modules/luu-tru.js'), /location\.hash = 'cai-dat\?tab=luutru'/);
  assert.match(R('modules/view-huong-dan.js'), /go === 'cai-dat' \? 'cai-dat\?tab=saoluu'/);
  assert.match(R('modules/danh-muc.js'), /moCaiDat\('quytac'\)/); assert.match(R('modules/core-tien-ich.js'), /moCaiDat\('luutru'\)/);
  assert.match(R('app.js'), /moCaiDat\('saoluu'/); assert.doesNotMatch(R('app.js'), /location\.hash = 'cai-dat';/);
  assert.match(R('modules/view-cai-dat.js'), /qs\(\)\.get\('tab'\)/);
});

test('Chứng thư đổi nội dung cùng kích thước được cập nhật và kiểm SHA-256', async t => {
  const { dir, st } = await mk();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'ChungThu', 'test.pdf');
  fs.mkdirSync(path.dirname(source));
  fs.writeFileSync(source, 'PDF-A');
  st.save(ST(1));
  fs.writeFileSync(source, 'PDF-B');
  st.dailyBackup(true);
  const mirrored = path.join(st.backupDir, 'ChungThu', 'test.pdf');
  assert.equal(fs.readFileSync(mirrored, 'utf8'), 'PDF-B');
  const manifest = JSON.parse(fs.readFileSync(path.join(st.backupDir, 'ChungThu.manifest.json'), 'utf8'));
  assert.equal(manifest.files['test.pdf'].sha256, SL.sha256(Buffer.from('PDF-B')));
});

test('Khôi phục ZIP hoàn tác tệp và giữ nguyên DB khi ghi thất bại, cho phép thử lại', async t => {
  const source = await mk();
  const target = await mk();
  t.after(() => { for (const { dir } of [source, target]) fs.rmSync(dir, { recursive: true, force: true }); });
  target.st.save(ST(1));
  const pdf = path.join(source.dir, 'ChungThu', 'test.pdf');
  fs.mkdirSync(path.dirname(pdf));
  fs.writeFileSync(pdf, 'PDF');
  luu(source.dir, 'saved.dat', 'archive');
  const bundle = SL.moGoi(SL.taoGoi(source.dir, ST(2), '3.2.3').buffer);
  const db = fs.readFileSync(target.st.file);
  const output = path.join(target.dir, 'ChungThu', 'test.pdf');
  const archive = path.join(target.dir, 'LuuTru');
  fs.writeFileSync(archive, 'unavailable');
  assert.throws(() => target.st.restoreBundle(bundle, 'test.zip'));
  assert.equal(fs.existsSync(output), false);
  assert.deepEqual(fs.readFileSync(target.st.file), db);

  fs.unlinkSync(archive);
  const fault = path.join(target.dir, 'fail-flush');
  fs.writeFileSync(fault, '');
  process.env.KHO_FAULT_FLUSH = fault;
  try { assert.throws(() => target.st.restoreBundle(bundle, 'test.zip'), /giả lập/); }
  finally { delete process.env.KHO_FAULT_FLUSH; }
  assert.equal(fs.existsSync(output), false);
  assert.equal(fs.existsSync(path.join(archive, 'saved.dat')), false);
  assert.deepEqual(fs.readFileSync(target.st.file), db);
  assert.equal(target.st.load().phieu.length, 1);

  const restored = target.st.restoreBundle(bundle, 'test.zip');
  assert.ok(restored.backup);
  assert.equal(fs.readFileSync(output, 'utf8'), 'PDF');
  assert.equal(fs.readFileSync(path.join(archive, 'saved.dat'), 'utf8'), 'archive');
  const reopened = new Store(target.dir);
  await reopened.open();
  assert.equal(reopened.load().phieu.length, 2);
  assert.equal(reopened.load().log.filter(row => row.action === 'KHOI_PHUC_SAO_LUU').length, 1);
});
