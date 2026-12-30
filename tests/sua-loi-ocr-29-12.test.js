'use strict';
// Đợt rà mã Open Code Review 29/12/2026 (mức Cao + Trung bình):
//  1. XSS từ file phiếu mượn của đối tác (ngày không phải ISO đi qua dVN vào innerHTML)
//  2. XSS từ file "Nhập dữ liệu trao đổi" (id phiếu / phiếu cân, mã kho in thẳng vào thuộc tính HTML)
//  3. Nhập dữ liệu trao đổi không so mã số thuế (gộp được phiếu của công ty khác)
//  4. Vai trò ENTRY mở khóa sổ / xóa toàn bộ / xóa hẳn phiếu đã xóa: chặn ở main process theo vai trò
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const E = require('../renderer-src/engine.js');
const QG = require('../src/quyen-ghi.js');

const ROOT = path.join(__dirname, '..');
const SRC = require('../scripts/build-renderer.js').assembleApp(path.join(ROOT, 'renderer-src')).replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };
const esc = new Function(SRC.split('\n').find(l => l.startsWith('const esc =')) + '\nreturn esc')();
// Các hàm kiểm dữ liệu tệp ngoài (view-trao-doi-json.js) + lọc phiếu mượn (muon-giua-don-vi.js), chạy với môi trường giả
const kiem = (env = {}) => {
  const code = cut('function maAnToan(', 'function exportExchange(') + cut('function pmLocPhieu(', 'function pmPhieuXuat(');
  const names = ['E', 'S', 'licInfo', 'mstChuan'];
  const mstChuan = new Function(cut('function mstChuan(', '/** Dữ liệu sao lưu') + '\nreturn mstChuan;')();
  return new Function(...names, code + '\nreturn { maAnToan, chuoiAnToan, ngayHopLe, kiemTraoDoi, congTyTraoDoi, pmLocPhieu };')(E, env.S || { company: null }, env.licInfo || null, mstChuan);
};
const XSS = 'x" onmouseover="alert(1)';
const phieuTot = { id: 'TT-m1abc-k2j3h', loai: 'TT', ngay: '2026-12-01', kho: 'KHO_NM', dot: 'L1', hinhThuc: 'MUA', mt: 10, bdmt: 5, doKho: 0.5, klGo: null, version: 1 };

test('[OCR 29/12 Cao] dVN / dtVN: chuỗi không phải ngày được thoát ký tự HTML, ngày ISO vẫn đổi dd/mm/yyyy', () => {
  const dVN = new Function(cut('const dVN =', '\n') + '\nreturn dVN;')();
  assert.equal(dVN('2026-12-13'), '13/12/2026'); assert.equal(dVN('13/12/2026'), '13/12/2026'); assert.equal(dVN(null), '');
  const x = dVN('<img src=x onerror=alert(1)>');
  assert.ok(!x.includes('<'), x); assert.ok(x.includes('&#60;img'), x);
  const { dtVN } = new Function(cut('const hai = n =>', 'const uid = ') + '\nreturn { dtVN };')();
  assert.ok(!dtVN('"><svg onload=1>').includes('<'));
  assert.equal(dtVN('không phải ngày'), 'không phải ngày');
});

test('[OCR 29/12 Cao] File phiếu mượn của đối tác: bỏ dòng có ngày / mã / loại / số không hợp lệ ở cả màn Đối chiếu và Nhập phiếu mượn', () => {
  const { pmLocPhieu } = kiem();
  const ds = [
    { id: 'XK-1', so: 'PX01', ngay: '2026-12-01', loai: 'XK', kho: 'KHO', mt: 10, bdmt: 5 },
    { id: 'XK-2', so: 'PX02', ngay: '<img src=x onerror=alert(1)>', loai: 'XK', mt: 1, bdmt: 1 },
    { id: XSS, so: 'PX03', ngay: '2026-12-02', loai: 'TT', mt: 1, bdmt: 1 },
    { id: 'XK-4', ngay: '2026-02-31', loai: 'XK', mt: 1, bdmt: 1 },
    { id: 'XK-5', ngay: '2026-12-03', loai: 'SX', mt: 1, bdmt: 1 },
    { id: 'XK-6', ngay: '2026-12-03', loai: 'TT', mt: '5', bdmt: 1 },
    { id: 'XK-7', ngay: '2026-12-03', loai: 'TT', mt: 1, bdmt: 1, kho: '<b>K</b>' },
  ];
  const r = pmLocPhieu(ds);
  assert.deepEqual(r.ok.map(s => s.id), ['XK-1']); assert.equal(r.bo.length, 6);
  // màn đối chiếu lọc trước khi hiển thị; nhập phiếu mượn từ chối cả file
  assert.match(cut('function lkChonFileDt(', 'function lkTaoDoiUngModal('), /pmLocPhieu\(j\.phieu\); j\.phieu = pl\.ok/);
  assert.match(cut('function nhapPhieuMuon(', 'function pmKeHoach('), /pmLocPhieu\(j\.phieu\)[^\n]*pl\.bo\.length\) return toastLong/);
});

test('[OCR 29/12 Cao] Nhập dữ liệu trao đổi: từ chối cả tệp khi id / ngày / mã kho / số không hợp lệ', () => {
  const { kiemTraoDoi, maAnToan } = kiem();
  assert.deepEqual(kiemTraoDoi({ phieu: [phieuTot], canXe: [{ id: 'CAN-m1-0_abc', ngay: '2026-12-01', tram: 'TRẠM 1', phieuIds: ['TT-m1abc-k2j3h'], can1: 1000, can2: 200, kl: 800 }], danhMuc: { kho: [{ ma: 'ĐN' }], hinhThuc: [{ ma: 'MUA' }] }, tieuHao: [{ thang: '122026', dot: 'L1', tyLe: 0.02 }] }), []);
  assert.ok(maAnToan('DCAM-ĐN-N'), 'mã có chữ tiếng Việt do app sinh vẫn hợp lệ');
  assert.deepEqual(kiemTraoDoi({ phieu: [Object.assign({}, phieuTot, { dot: 3 })] }), [], 'mã lô dạng số (dữ liệu cũ) vẫn nhận');
  const sai = [
    { phieu: [Object.assign({}, phieuTot, { id: XSS })] },
    { phieu: [Object.assign({}, phieuTot, { id: 'x"><img src=x onerror=1>' })] },
    { phieu: [Object.assign({}, phieuTot, { ngay: '01/12/2026' })] },
    { phieu: [Object.assign({}, phieuTot, { kho: '<img src=x>' })] },
    { phieu: [Object.assign({}, phieuTot, { mt: '5' })] },
    { phieu: [Object.assign({}, phieuTot, { loai: 'ABC' })] },
    { canXe: [{ id: XSS, ngay: '2026-12-01' }] },
    { canXe: [{ id: 'CAN-1', ngay: '2026-12-01', phieuIds: ['a"b'] }] },
    { canXe: [{ id: 'CAN-1', ngay2: '<svg onload=1>' }] },
    { danhMuc: { kho: [{ ma: 'K"><img src=x onerror=1>' }] } },
    { phieu: {} },
  ];
  sai.forEach((j, i) => assert.ok(kiemTraoDoi(j).length > 0, 'tệp sai thứ ' + (i + 1) + ' phải bị từ chối'));
  const imp = cut('async function importExchange(', '\n}\n');
  assert.ok(imp.indexOf('kiemTraoDoi(j)') > 0 && imp.indexOf('kiemTraoDoi(j)') < imp.indexOf('S.phieu.push'), 'kiểm trước khi gộp vào sổ');
});

test('[OCR 29/12 Cao] Mọi mã phiếu / phiếu cân in vào thuộc tính HTML (data-*, value) đều qua esc()', () => {
  const bad = [];
  const files = ['app.js'].concat(fs.readdirSync(path.join(ROOT, 'renderer-src/modules')).filter(f => f.endsWith('.js')).map(f => 'modules/' + f));
  files.forEach(f => fs.readFileSync(path.join(ROOT, 'renderer-src', f), 'utf8').split('\n').forEach((ln, i) => {
    const re = /(?:data-[a-z0-9-]+|value)="\$\{([^{}]*)\}"/g; let m;
    while ((m = re.exec(ln))) if (/\.id\b|\bid0\b/.test(m[1]) && !/esc\(/.test(m[1]) && !/=>/.test(m[1])) bad.push(`${f}:${i + 1} ${m[0]}`);
  }));
  assert.deepEqual(bad, [], 'còn mã chưa escape: ' + bad.join(', '));
  assert.ok(esc(XSS) === 'x&quot; onmouseover=&quot;alert(1)');
  assert.match(SRC, /' · kho ' \+ esc\(\[\.\.\.ks\]\.join\(', '\)\)/, 'mã kho ở Tổng quan được escape');
  assert.match(SRC, /<td>\$\{esc\(t\.ngay2 \|\| ''\)\}<\/td>/, 'ngày cân 2 ở lưới phiếu cân được escape');
});

test('[OCR 29/12 Trung bình] Nhập dữ liệu trao đổi: khác mã số thuế thì chặn, thiếu MST thì cảnh báo', () => {
  const lic = { enforced: true, company: { TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI', MST: '0401447476' } };
  const { congTyTraoDoi } = kiem({ licInfo: lic });
  assert.ok(congTyTraoDoi({ company: { ten: 'HAK QUẢNG NAM', mst: '4000000000' } }).chan, 'MST khác → chặn');
  assert.deepEqual(congTyTraoDoi({ company: { ten: 'HAK', mst: '0401447476' } }), {});
  assert.deepEqual(congTyTraoDoi({ company: { ten: 'HAK', mst: ' 0401.447.476 ' } }), {}, 'chuẩn hóa MST như khôi phục');
  assert.ok(congTyTraoDoi({ company: null }).canh, 'tệp không có MST → cảnh báo');
  // không có giấy phép: so theo thông tin đơn vị đã lưu
  const { congTyTraoDoi: ct2 } = kiem({ S: { company: { ten: 'CNHAK', mst: '0401447476-001' } } });
  assert.ok(ct2({ company: { mst: '0401447476' } }).chan);
  assert.deepEqual(ct2({ company: { mst: '0401447476001' } }), {});
  const { congTyTraoDoi: ct3 } = kiem();
  assert.deepEqual(ct3({ company: { mst: '123' } }), {}, 'máy chưa có MST: không so được, không chặn');
  const imp = cut('async function importExchange(', '\n}\n');
  assert.ok(imp.indexOf('ct.chan) return toastLong') > 0 && imp.indexOf('ct.chan') < imp.indexOf('S.phieu.push'));
});

test('[OCR 29/12 Trung bình] Quyền ghi: mở khóa sổ, xóa hẳn phiếu đã xóa, xóa toàn bộ phiếu là thao tác chỉ ADMIN', () => {
  const daXoa = new Set(['d1', 'd2']);
  const cur = { khoaSoDen: '2026-11-30', soPhieu: 5, laPhieuDaXoa: id => daXoa.has(id) };
  // mở khóa sổ
  assert.match(QG.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-10-31' } } }, cur), /Mở khóa sổ/);
  assert.match(QG.lyDoCanAdminDelta({ meta: { khoaSo: { den: '' } } }, cur), /Mở khóa toàn bộ/);
  assert.match(QG.lyDoCanAdminDelta({ meta: { khoaSo: null } }, cur), /Mở khóa toàn bộ/);
  assert.match(QG.lyDoCanAdminSave({ khoaSo: null, phieu: [] }, cur), /Mở khóa/);
  // khóa sổ tiếp (tiến ngày) và ghi phiếu thường vẫn là việc của nhập liệu
  assert.equal(QG.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-12-31' } } }, cur), null);
  assert.equal(QG.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-11-30', coDinh: true } } }, cur), null);
  assert.equal(QG.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-10-31' } } }, { khoaSoDen: '', soPhieu: 0, laPhieuDaXoa: () => false }), null);
  assert.equal(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [{ id: 'a' }], del: [] } } }, cur), null);
  assert.equal(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['a1'] } } }, cur), null, 'hoàn tác phiếu vừa thêm');
  assert.equal(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['a1', 'd1'] } } }, cur), null, 'tách lô gồm cả phiếu đang dùng');
  // dọn phiếu đã xóa / xóa toàn bộ
  assert.match(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['d1', 'd2'] } } }, cur), /Xóa hẳn 2 phiếu đã xóa/);
  assert.match(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['a1', 'a2', 'a3', 'd1', 'd2'] } } }, cur), /Xóa toàn bộ 5 phiếu/);
  assert.equal(QG.lyDoCanAdminDelta({ tables: { phieu: { upsert: [{ id: 'n1' }], del: ['a1', 'a2', 'a3', 'd1', 'd2'] } } }, cur), null, 'thay toàn bộ bằng phiếu mới (nhập kho cũ) không bị coi là xóa toàn bộ');
});

test('[OCR 29/12 Trung bình] main.js kiểm vai trò trước khi ghi; giao diện hỏi vai trò trước thao tác chỉ ADMIN', () => {
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n'), pre = fs.readFileSync(path.join(ROOT, 'src/preload.js'), 'utf8');
  const h = ch => { const i = main.indexOf(`ipcMain.handle('${ch}'`); return main.slice(i, main.indexOf('\n});', i)); };
  assert.ok(/chkAdminNeuCan\(store\.lyDoCanAdminDelta\(dl\)\);\s*return store\.applyDelta\(dl\)/.test(h('state:delta')), 'state:delta');
  assert.ok(/chkAdminNeuCan\(store\.lyDoCanAdminSave\(st\)\);\s*return store\.save\(st\)/.test(h('state:save')), 'state:save');
  assert.match(main, /const chkAdminNeuCan = lyDo => \{\s*if \(lyDo && !account\.isAdmin\(\)\)/);
  assert.ok(main.includes("ipcMain.handle('account:isAdmin'") && pre.includes("'account:isAdmin'"));
  assert.match(cut("$('#c_reset').onclick", '};\n'), /chiAdmin\('Xóa toàn bộ dữ liệu'\)/);
  assert.match(SRC, /cx\.onclick = async \(\) => \{ if \(!\(await chiAdmin\('Dọn phiếu đã xóa'\)\)\) return;/);
  assert.match(SRC, /mb\.onclick = async \(\) => \(await chiAdmin\('Mở khóa sổ'\)\) && modal\('Mở khóa sổ'/);
  assert.match(cut('function doUndo(', '\nfunction log('), /< khoaDen\(\)\) \{ chiAdmin\(/);
});

let Store = null; try { require.resolve('sql.js'); ({ Store } = require('../src/db.js')); } catch (e) { Store = null; }
test('[OCR 29/12 Trung bình] Store: lý do cần ADMIN đọc đúng ngày khóa sổ và phiếu xóa mềm trong CSDL', { skip: !Store && 'chưa cài sql.js' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-'));
  try {
    const st = new Store(dir); await st.open();
    st.save({ phieu: [{ id: 'a', loai: 'TT', ngay: '2026-10-01', kho: 'K', mt: 1 }, { id: 'b', loai: 'TT', ngay: '2026-10-02', kho: 'K', mt: 1, deleted: true }, { id: 'c', loai: 'XK', ngay: '2026-10-03', kho: 'K', mt: 1 }],
      canXe: [], tieuHao: [], kiemKe: [], snapshots: [], log: [], khoaSo: { den: '2026-10-31', lichSu: [] } });
    assert.match(st.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-09-30' } } }), /Mở khóa sổ/);
    assert.equal(st.lyDoCanAdminDelta({ meta: { khoaSo: { den: '2026-11-30' } } }), null);
    assert.match(st.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['b'] } } }), /Xóa hẳn 1 phiếu đã xóa/);
    assert.equal(st.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['a'] } } }), null);
    assert.match(st.lyDoCanAdminDelta({ tables: { phieu: { upsert: [], del: ['a', 'b', 'c'] } } }), /Xóa toàn bộ 3 phiếu/);
    assert.match(st.lyDoCanAdminSave({ khoaSo: { den: '' } }), /Mở khóa toàn bộ/);
    assert.equal(st.lyDoCanAdminSave({ khoaSo: { den: '2026-10-31' } }), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
