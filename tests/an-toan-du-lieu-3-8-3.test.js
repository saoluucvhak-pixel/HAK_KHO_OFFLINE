// tests/an-toan-du-lieu-3-8-3.test.js
// Giai đoạn 1 (an toàn dữ liệu) sau rà soát 3.8.2: khóa thư mục khi dùng ổ mạng nhiều máy, không tạo kho trống khi mất thư mục,
// ghi tệp bền (fsync + thử lại khi Windows giữ tệp), xoay vòng sao lưu theo nhóm, chặn sửa ngầm số liệu kỳ đã khóa / lô đã đóng.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kho-at-'));

// ===== Khóa thư mục dữ liệu =====
const { acquireDataLock, hostName } = require('../src/process-lock');

test('[3.8.3] Khóa do MÁY KHÁC giữ (thư mục trên ổ mạng): không tự coi là khóa cũ, chỉ chiếm khi người dùng xác nhận máy kia đã tắt', () => {
  const dir = tmpDir(), lock = path.join(dir, 'kho.lock');
  // PID 999999 không tồn tại trên máy này – trước đây đủ để coi là khóa cũ và chiếm khóa của máy A
  fs.writeFileSync(lock, JSON.stringify({ pid: 999999, host: 'may-ke-toan-a', startedAt: '2026-12-13T01:00:00Z' }));
  assert.throws(() => acquireDataLock(dir), e => e.code === 'DATA_DIR_LOCKED_OTHER_HOST' && e.holder.host === 'may-ke-toan-a' && /may-ke-toan-a/.test(e.message));
  assert.ok(fs.existsSync(lock), 'khóa của máy kia còn nguyên');
  // xác nhận nhầm tên máy: vẫn chặn
  assert.throws(() => acquireDataLock(dir, { takeoverHost: 'may-khac' }), e => e.code === 'DATA_DIR_LOCKED_OTHER_HOST');
  const l = acquireDataLock(dir, { takeoverHost: 'MAY-KE-TOAN-A' });
  assert.equal(JSON.parse(fs.readFileSync(lock, 'utf8')).host, hostName());
  l.release();
  assert.equal(fs.existsSync(lock), false);
});

test('[3.8.3] Khóa cùng máy: tiến trình đã tắt thì thu hồi như cũ; tiến trình còn chạy thì chặn', () => {
  const dir = tmpDir(), lock = path.join(dir, 'kho.lock');
  fs.writeFileSync(lock, JSON.stringify({ pid: 999999, host: hostName() }));
  const l = acquireDataLock(dir); l.release();
  // khóa kiểu cũ (bản 3.8.2 trở về trước, không có host) cũng thu hồi được khi PID đã tắt
  fs.writeFileSync(lock, JSON.stringify({ pid: 999999 }));
  const l2 = acquireDataLock(dir); l2.release();
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, host: hostName() }));
  assert.throws(() => acquireDataLock(dir), e => e.code === 'DATA_DIR_LOCKED');
});

// ===== Ghi tệp nguyên tử, bền =====
const { ghiNguyenTu, thuLai } = require('../src/ghi-an-toan');

test('[3.8.3] Ghi tệp: thử lại khi Windows báo EPERM/EBUSY lúc đổi tên (diệt virus / OneDrive giữ tệp), không để lại tệp tạm', () => {
  const dir = tmpDir(), f = path.join(dir, 'kho.sqlite');
  fs.writeFileSync(f, 'cu');
  const goc = fs.renameSync; let lan = 0;
  fs.renameSync = (a, b) => { if (++lan <= 2) { const e = new Error('busy'); e.code = lan === 1 ? 'EPERM' : 'EBUSY'; throw e; } return goc(a, b); };
  try { ghiNguyenTu(f, Buffer.from('moi'), { cho: 1 }); } finally { fs.renameSync = goc; }
  assert.equal(lan, 3);
  assert.equal(fs.readFileSync(f, 'utf8'), 'moi');
  assert.deepEqual(fs.readdirSync(dir), ['kho.sqlite']);
});

test('[3.8.3] Ghi tệp: lỗi không phải khóa tạm thời thì báo ngay, tệp cũ giữ nguyên và dọn tệp tạm', () => {
  const dir = tmpDir(), f = path.join(dir, 'a.json');
  fs.writeFileSync(f, 'cu');
  const goc = fs.renameSync; let lan = 0;
  fs.renameSync = () => { lan++; const e = new Error('no space'); e.code = 'ENOSPC'; throw e; };
  try { assert.throws(() => ghiNguyenTu(f, 'moi'), e => e.code === 'ENOSPC'); } finally { fs.renameSync = goc; }
  assert.equal(lan, 1);
  assert.equal(fs.readFileSync(f, 'utf8'), 'cu');
  assert.deepEqual(fs.readdirSync(dir), ['a.json']);
  // thử lại có giới hạn: EPERM mãi thì cuối cùng vẫn báo lỗi
  let n = 0;
  assert.throws(() => thuLai(() => { n++; const e = new Error('x'); e.code = 'EPERM'; throw e; }, { lan: 4, cho: 1 }), e => e.code === 'EPERM');
  assert.equal(n, 4);
});

test('[3.8.3] Các chỗ ghi tệp quan trọng dùng ghi bền chung (kho.sqlite, gói sao lưu, danh sách công ty, tài khoản, cài đặt)', () => {
  const doc = f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').replace(/\r\n/g, '\n');
  assert.match(doc('db.js'), /flush\(\) \{[\s\S]{0,600}ghiNguyenTu\(this\.file, data/);
  assert.doesNotMatch(doc('db.js'), /const tmp = this\.file \+ '\.tmp';/);
  assert.match(doc('saoluu.js'), /function writeAtomic\(f, data\) \{ ghiNguyenTu\(f, data\); \}/);
  assert.match(doc('company-registry.js'), /ghiNguyenTu\(file, content/);
  assert.match(doc('account.js'), /ghiNguyenTu\(file, JSON\.stringify\(next\)/);
  assert.match(doc('paths.js'), /ghiNguyenTu\(f, JSON\.stringify\(obj/);
});

// ===== Sao lưu: xoay vòng theo nhóm =====
const { Store, nhomSaoLuu, GIU_SAO_LUU } = require('../src/db');

test('[3.8.3] Sao lưu: bản thủ công / trước khi tách lô không đẩy bản theo ngày ra; bản trước nâng cấp, trước khôi phục có nhóm riêng', () => {
  assert.equal(nhomSaoLuu('kho-2026-12-13.sqlite'), 'ngay');
  assert.equal(nhomSaoLuu('kho-2026-12-13-101530123.sqlite'), 'thuCong');
  assert.equal(nhomSaoLuu('kho-truoc-app-3.8.2.sqlite'), 'nangCap');
  assert.equal(nhomSaoLuu('kho-truoc-v2-1765600000000.sqlite'), 'nangCap');
  assert.equal(nhomSaoLuu('kho-truoc-khoi-phuc-2026-12-13-101530123.sqlite'), 'khoiPhuc');
  assert.equal(nhomSaoLuu('kho-truoc-khoi-phuc-zip-2026-12-13-101530123.sqlite'), 'khoiPhuc');
  assert.equal(nhomSaoLuu('kho-truoc-xoa-hang-loat-2026-12-13-101530123.sqlite'), 'anToan');
  assert.equal(nhomSaoLuu('kho-nam-2025.sqlite'), null);

  const dir = tmpDir(), st = new Store(dir), bk = st.backupDir;
  const t0 = Date.parse('2026-12-13T00:00:00Z');
  let k = 0;
  const tao = name => { const f = path.join(bk, name); fs.writeFileSync(f, 'x'); const t = new Date(t0 - (k++) * 60000); fs.utimesSync(f, t, t); };
  // 80 bản thủ công MỚI HƠN (VD lưu trữ cả năm 80 lô) rồi 60 bản theo ngày cũ hơn
  for (let i = 0; i < 80; i++) tao(`kho-2026-12-13-${String(100000000 + i)}.sqlite`);
  for (let i = 0; i < 60; i++) tao(`kho-2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}.sqlite`);
  for (let i = 0; i < 3; i++) tao(`kho-truoc-app-3.8.${i}.sqlite`);
  for (let i = 0; i < 25; i++) tao(`kho-truoc-khoi-phuc-2026-12-13-${String(200000000 + i)}.sqlite`);
  for (let i = 0; i < 40; i++) tao(`kho-truoc-xoa-hang-loat-2026-12-13-${String(300000000 + i)}.sqlite`);
  tao('kho-nam-2025.sqlite');
  st.rotateBackups();
  const con = fs.readdirSync(bk), dem = n => con.filter(x => nhomSaoLuu(x) === n).length;
  assert.equal(dem('ngay'), 60, 'giữ đủ 60 bản theo ngày');
  assert.equal(dem('thuCong'), GIU_SAO_LUU.thuCong);
  assert.equal(dem('nangCap'), 3);
  assert.equal(dem('khoiPhuc'), GIU_SAO_LUU.khoiPhuc);
  assert.equal(dem('anToan'), GIU_SAO_LUU.anToan);
  assert.ok(con.includes('kho-nam-2025.sqlite'));
  assert.ok(con.includes('kho-2026-12-13-100000000.sqlite'), 'giữ bản thủ công mới nhất');
});

test('[3.8.3] "Sao lưu ngay" cần quyền ghi (tài khoản chỉ xem không tạo bản sao / xoay vòng xóa bản cũ) nhưng không chặn khi giấy phép hết hạn', () => {
  const m = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n').match(/ipcMain\.handle\('backup:now'[^\n]*/)[0];
  assert.match(m, /account\.canWrite\(\)/);
  assert.doesNotMatch(m, /chkWrite/);
});

// ===== Khởi động: không tạo kho trống khi mất thư mục / tệp dữ liệu =====
test('[3.8.3] Khởi động: hồ sơ đã có dữ liệu mà mất thư mục → hỏi Thử lại / Thoát TRƯỚC khi khóa (khóa tạo lại thư mục); mất tệp mà không có bản sao lưu → hỏi, kho mới nhận mã mới', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n');
  const iGuard = src.indexOf('while (hoSoDaCoDuLieu && !fs.existsSync(targetDir))'), iLock = src.indexOf('dataLock = acquireDataLock(');
  assert.ok(iGuard > 0 && iLock > iGuard, 'kiểm tra thư mục phải đứng trước acquireDataLock');
  assert.match(src, /isNewSetup: !hoSoDaCoDuLieu/);
  assert.match(src, /pre\.code === 'MISSING_DB_FILE'[\s\S]{0,400}backups/);
  assert.match(src, /buttons: \['Thoát', 'Tạo kho trống mới'\], defaultId: 0, cancelId: 0/);
  assert.match(src, /store\.ensureDatabaseId\(khoMoiThayKhoMat \? null : activeCompany\.databaseId\)/);
  assert.match(src, /DATA_DIR_LOCKED_OTHER_HOST/);
  // dấu hiệu "đã có dữ liệu" là mốc lần đầu mở được dữ liệu, KHÔNG phải databaseId (được cấp ngay khi đăng ký hồ sơ → cài mới bị chặn nhầm)
  assert.match(src, /const hoSoDaCoDuLieu = !!activeCompany\.daCoDuLieuLuc;/);
  assert.match(src, /updateCompany\(activeCompany\.companyId, \{ daCoDuLieuLuc: /);
});

test('[3.8.3] Danh sách công ty lưu bền mốc "đã có dữ liệu" của hồ sơ', () => {
  const { CompanyRegistry } = require('../src/company-registry');
  const root = tmpDir(), reg = new CompanyRegistry(root); reg.load();
  const { company } = reg.register({ mst: '0100000009', tenCty: 'Thử', dataDir: path.join(root, 'du-lieu') });
  assert.equal(company.daCoDuLieuLuc, undefined, 'hồ sơ mới đăng ký chưa có dữ liệu');
  reg.updateCompany(company.companyId, { daCoDuLieuLuc: '2026-12-13T02:00:00.000Z' });
  const reg2 = new CompanyRegistry(root); reg2.load();
  assert.equal(reg2.getById(company.companyId).daCoDuLieuLuc, '2026-12-13T02:00:00.000Z');
});

// ===== Giao diện: chặn sửa ngầm kỳ đã khóa / lô đã đóng =====
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(ROOT, 'renderer-src')).replace(/\r\n/g, '\n'); // Windows checkout CRLF
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i > 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };
const maKeyCode = cut('const maKey =', 'const trungMa');

test('[3.8.3] Đổi mã kho: không đổi mã trạm trên phiếu cân (khóa chống trùng), cập nhật trạm cân / chốt kho / kiểm kê / cấu hình; đếm phiếu kỳ khóa', () => {
  const S = {
    phieu: [
      { id: 'a', kho: 'TS', ngay: '2026-10-05', dot: 'L1' },
      { id: 'b', kho: 'DN', ckKho: 'TS', ckDich: 'TS', ngay: '2026-11-05', dot: 'L2' },
      { id: 'c', kho: 'TS', ngay: '2026-11-06', dot: 'L2', deleted: true },
    ],
    canXe: [{ id: 't1', tram: 'TS', soPhieu: '1' }],
    canMap: { 'TS|Xuất bán': { kho: 'TS', khoDen: 'X' } },
    kiemKe: [{ kho: 'TS', ngay: '2026-11-30' }],
    cfg: { khoTrungChuyen: 'TS', chotKhoTruoc: { TS: ['DQ'], DN: ['TS'] } },
    danhMuc: { tramCan: [], lo: [{ ma: 'L1', trangThai: 'DONG' }, { ma: 'L2', trangThai: 'MO' }] },
  };
  let khoaDen = '2026-10-31', msg = '';
  const env = { S, E: require('../renderer-src/engine.js'), toast: m => { msg = m; }, bump() {}, daKhoa: n => n <= khoaDen };
  const f = new Function(...Object.keys(env), 'const loDong = ma => (S.danhMuc.lo.find(l => l.ma === ma) || {}).trangThai === "DONG";\n' + cut('function maDungKyKhoa(', 'function editLo(') + '\nreturn { renameCode, maDungKyKhoa };')(...Object.values(env));
  assert.equal(f.maDungKyKhoa('kho', 'TS'), 1, 'phiếu a thuộc kỳ khóa và lô đã đóng; phiếu xóa không tính');
  assert.equal(f.maDungKyKhoa('kho', 'DN'), 0);
  // còn phiếu kỳ khóa / lô đã đóng dùng mã: không đổi gì cả (kiểm tra thử trước rồi mới đổi thật)
  assert.equal(f.renameCode('kho', 'TS', 'TSN'), -1);
  assert.match(msg, /1 phiếu thuộc kỳ đã khóa sổ/);
  assert.equal(S.phieu[0].kho, 'TS'); assert.equal(S.cfg.khoTrungChuyen, 'TS'); assert.deepEqual(S.danhMuc.tramCan, []);
  khoaDen = '2026-09-30'; S.danhMuc.lo[0].trangThai = 'MO';
  const n = f.renameCode('kho', 'TS', 'TSN');
  assert.ok(n >= 2);
  assert.equal(S.phieu[0].kho, 'TSN');
  assert.equal(S.phieu[1].ckKho, 'TSN'); assert.equal(S.phieu[1].ckDich, 'TSN');
  assert.equal(S.canXe[0].tram, 'TS', 'mã trạm trên phiếu cân giữ nguyên');
  assert.deepEqual(S.danhMuc.tramCan, [{ ma: 'TS', ten: 'Trạm cân TS', kho: 'TSN', ghiChu: '', active: true }]);
  assert.equal(S.kiemKe[0].kho, 'TSN');
  assert.equal(S.cfg.khoTrungChuyen, 'TSN');
  assert.deepEqual(S.cfg.chotKhoTruoc, { TSN: ['DQ'], DN: ['TSN'] });
  assert.equal(S.canMap['TS|Xuất bán'].kho, 'TSN');
  // màn hình sửa kho chặn đổi mã khi có phiếu kỳ khóa, kiểm tra TRƯỚC snapshotUndo / đổi vai trò
  const edit = cut('function editKho(', '\n}\n');
  assert.ok(edit.indexOf("maDungKyKhoa('kho', k.ma)") > 0 && edit.indexOf("maDungKyKhoa('kho', k.ma)") < edit.indexOf('snapshotUndo();\n'));
  assert.ok(cut('function editHT(', '\n}\n').includes("maDungKyKhoa('hinhThuc', h.ma)"));
});

test('[3.8.3] Lô gõ tay: khớp danh mục không phân biệt hoa/thường; gõ "l1" khi L1 đã đóng bị chặn (trước đây tạo lô "l1" mới)', () => {
  const S = { danhMuc: { lo: [{ ma: 'L1', trangThai: 'DONG' }, { ma: 'L2', trangThai: 'MO' }, { ma: 'L3', trangThai: 'KIEM_KE' }] } };
  const f = new Function('S', maKeyCode + cut('function loTuNhap(', '\nconst DT_LOAI') + '\nreturn loTuNhap;')(S);
  assert.match(f(' l1 ').loi, /L1 đã đóng/);
  assert.deepEqual(f('l2'), { ma: 'L2' });
  assert.deepEqual(f('l3'), { ma: 'L3' });
  assert.match(f('l3', { chanKiemKe: true }).loi, /chờ duyệt đóng/);
  assert.match(f('L9').loi, /chưa có trong danh mục/);
  assert.deepEqual(f('L9 ', { choMoi: true }), { ma: 'L9', moi: true });
  assert.ok(SRC.includes('loTuNhap(m.dot, { choMoi: true })'));
  assert.ok(SRC.includes('loTuNhap(loSauGo, { chanKiemKe: true, choMoi: true })'));
});

test('[3.8.3] Gán độ khô hàng loạt / áp cách tính theo kho: bỏ qua phiếu kỳ đã khóa sổ, lô đã đóng; không sửa ngầm phiếu đi cặp đã khóa', () => {
  const P = o => Object.assign({ deleted: false, doKho: null, loai: 'TT', mt: 10, kho: 'DN', dot: 'L2' }, o);
  const S = { phieu: [P({ id: 'a', ngay: '2026-10-20' }), P({ id: 'b', ngay: '2026-11-03', pairId: 'c' }), P({ id: 'c', ngay: '2026-10-30', loai: 'XK', pairId: 'b' }), P({ id: 'd', ngay: '2026-11-05', dot: 'L1' })] };
  let btn = null, msg = '';
  const env = { S, LOAI: { TT: 'Nhập' }, PF: { loai: 'TT' }, E: { toNum: Number }, dVN: x => x, isAutoDk: () => false, toast: m => { msg = m; },
    modal: (t, body, b) => { msg = body; btn = b.find(x => x.label === 'Gán độ khô'); }, snapshotUndo() {}, bump() {}, log() {}, save() {}, render() {},
    daKhoa: n => n <= '2026-10-31', loDong: ma => ma === 'L1', pairOf: p => S.phieu.find(q => q.id === p.pairId) };
  const code = cut('function bulkDoKho(', 'function bindRowOpen(') + cut('function syncPairDoKho(', '\n}\n') + '\n}\n';
  const f = new Function(...Object.keys(env), code + '\nreturn bulkDoKho;')(...Object.values(env));
  f(S.phieu);
  assert.match(msg, /Gán cho <b>1<\/b>/); assert.match(msg, /Bỏ qua 3 phiếu/);
  btn.fn({ querySelector: s => ({ '#bdk': { value: '0.45' }, '#bgc': { value: '' } })[s] });
  assert.equal(S.phieu[1].doKho, 0.45);
  assert.equal(S.phieu[0].doKho, null); assert.equal(S.phieu[3].doKho, null);
  assert.equal(S.phieu[2].doKho, null, 'phiếu đi cặp ở kỳ đã khóa giữ nguyên');
  assert.ok(cut('function convertFifo(', '\nfunction ').includes('if (daKhoa(p.ngay) || loDong(p.dot)) { nKhoa++; continue; }'));
});

test('[3.8.3] Số kiểm kê: chốt kho không nhận số âm / BDMT > MT; đóng lô không nhận tồn thực tế âm', () => {
  assert.ok(SRC.includes("else if (tmt < 0 || tbd < 0) err.push('Số thực tế MT và BDMT không được âm.');"));
  assert.ok(SRC.includes("else if (tbd > tmt + 0.005) err.push("));
  assert.ok(SRC.includes('if (bd < 0) err.push(`Kho ${kho}: tồn thực tế BDMT không được âm.`);'));
});
