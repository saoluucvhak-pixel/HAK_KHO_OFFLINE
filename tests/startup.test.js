'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../src/db.js');
const { openWithRecovery } = require('../src/startup.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kdk-st'));
const ST = n => ({ phieu: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: i })), canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [] });
const ui = (answers, seen = []) => ({ choose: async o => { seen.push(o); return answers.shift(); } });
async function dbCoSaoLuu(n) { const dir = tmp(); const s = new Store(dir); await s.open(); s.save(ST(n)); s.dailyBackup(true); return dir; }
const lamHong = f => { const b = fs.readFileSync(f); for (let i = b.length >> 1; i < (b.length >> 1) + 4096; i++) b[i] = 0xAB; fs.writeFileSync(f, b); };

test('Khởi động: DB tốt mở thẳng, không hỏi', async () => {
  const dir = await dbCoSaoLuu(5), seen = [];
  const r = await openWithRecovery({ Store, dir, ui: ui([], seen) });
  assert.equal(r.store.load().phieu.length, 5); assert.equal(seen.length, 0);
});
test('Khởi động: DB hỏng → hỏi; chọn khôi phục thì mở bản sao lưu, giữ file hỏng', async () => {
  const dir = await dbCoSaoLuu(7); lamHong(dir + '/kho.sqlite'); const seen = [];
  const r = await openWithRecovery({ Store, dir, ui: ui([0], seen) });
  assert.equal(seen.length, 1); assert.match(seen[0].detail, /7 phiếu/);
  assert.equal(r.store.load().phieu.length, 7); assert.ok(r.recovered.bad && fs.existsSync(r.recovered.bad));
});
test('Khởi động: DB hỏng → chọn Thoát thì không mở gì, file giữ nguyên', async () => {
  const dir = await dbCoSaoLuu(7); lamHong(dir + '/kho.sqlite'); const before = fs.readFileSync(dir + '/kho.sqlite');
  const r = await openWithRecovery({ Store, dir, ui: ui([2]) });
  assert.equal(r, null); assert.ok(fs.readFileSync(dir + '/kho.sqlite').equals(before));
});
test('Khởi động: hỏng + không có sao lưu → phải xác nhận 2 lần mới bắt đầu dữ liệu trống', async () => {
  const dir = tmp(); fs.mkdirSync(dir + '/backups'); fs.writeFileSync(dir + '/kho.sqlite', Buffer.from('rac '.repeat(500)));
  const seen = [];
  const r1 = await openWithRecovery({ Store, dir, ui: ui([2, 0, 1], seen) });   // chọn trống → quay lại → thoát
  assert.equal(r1, null);
  const r2 = await openWithRecovery({ Store, dir, ui: ui([2, 1]) });            // chọn trống → xác nhận
  assert.equal(r2.store.load().phieu.length, 0); assert.ok(fs.existsSync(r2.recovered.bad));
});
test('Khởi động: thiếu file nhưng còn sao lưu → hỏi, khôi phục được', async () => {
  const dir = await dbCoSaoLuu(4); fs.unlinkSync(dir + '/kho.sqlite'); const seen = [];
  const r = await openWithRecovery({ Store, dir, ui: ui([0], seen) });
  assert.match(seen[0].detail, /Không thấy file/); assert.equal(r.store.load().phieu.length, 4);
});
test('Khởi động: thư mục tùy chọn không truy cập được → hỏi; "mặc định lần này" không xóa cài đặt, "thử lại" quay lại thư mục đã chọn', async () => {
  const dirMat = path.join(os.tmpdir(), 'kdk-khong-co', 'x'); const mac = await dbCoSaoLuu(3);
  const file = path.join(os.tmpdir(), 'kdk-la-file'); fs.writeFileSync(file, 'x');     // đường dẫn đi qua một file → không tạo được thư mục
  const bad = path.join(file, 'DuLieu'), seen = [];
  const r = await openWithRecovery({ Store, dir: bad, defaultDir: mac, custom: true, ui: ui([0, 1], seen) });
  assert.equal(seen.length, 2); assert.equal(r.dir, mac); assert.equal(r.tamThoi, true); assert.equal(r.store.load().phieu.length, 3);
  assert.equal(await openWithRecovery({ Store, dir: bad, defaultDir: mac, custom: true, ui: ui([2]) }), null);
  void dirMat;
});
