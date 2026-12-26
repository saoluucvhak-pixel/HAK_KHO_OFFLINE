'use strict';
// Bản portable di chuyển cả thư mục A → B: registry còn giữ đường dẫn tuyệt đối A\KhoDamKeo_DuLieu.
// Kiểm tra luồng thật của main.js (registry + quyết định gắn lại), không chỉ paths.resolveDataDir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const { CompanyRegistry } = require('../src/company-registry');
const { ganLaiThuMucPortable, xetUngVienPortable, TEN_THU_MUC_PORTABLE } = require('../src/portable-di-chuyen');

const DB_ID = 'port-db-001';

// Dựng: userData + Portable A có kho (giả lập kho.sqlite) + hồ sơ legacy đã có dữ liệu trỏ vào A\KhoDamKeo_DuLieu
function dung() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-port-mv-'));
  const ud = path.join(base, 'userData');
  const pA = path.join(base, 'HAK-Portable-A');
  const pB = path.join(base, 'HAK-Portable-B');
  const dA = path.join(pA, TEN_THU_MUC_PORTABLE);
  fs.mkdirSync(dA, { recursive: true });
  fs.writeFileSync(path.join(dA, 'kho.sqlite'), 'gia-lap');
  fs.writeFileSync(path.join(dA, 'databaseId.txt'), DB_ID); // databaseId của kho (đọc qua docDatabaseId giả lập)
  const reg = new CompanyRegistry(ud); reg.load();
  const { company } = reg.register({ mst: '', tenCty: 'Mặc định', dataDir: dA, profileDir: ud, legacy: true, databaseId: DB_ID });
  const hoSo = reg.updateCompany(company.companyId, { daCoDuLieuLuc: new Date().toISOString() });
  return { base, ud, pA, pB, dA, reg, hoSo, don: () => fs.rmSync(base, { recursive: true, force: true }) };
}
const docDatabaseId = async dir => { try { return fs.readFileSync(path.join(dir, 'databaseId.txt'), 'utf8'); } catch (_) { return null; } };
const docLaiRegistry = (ud, id) => { const r = new CompanyRegistry(ud); r.load(); return r.getById(id); };

test('[KHO-02] Portable di chuyển cả thư mục A → B, kho cạnh exe cùng databaseId → gắn lại hồ sơ sang B và ghi bền vào registry', async () => {
  const t = dung();
  try {
    fs.renameSync(t.pA, t.pB);
    const kq = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: t.pB, docDatabaseId });
    const dB = path.join(t.pB, TEN_THU_MUC_PORTABLE);
    assert.equal(kq.lyDo, 'da-gan-lai');
    assert.ok(kq.hoSo);
    assert.equal(path.resolve(kq.hoSo.dataDir), path.resolve(fs.realpathSync.native(dB)));
    assert.equal(kq.tu, t.hoSo.dataDir);
    assert.equal(kq.hoSo.databaseId, DB_ID, 'giữ nguyên databaseId');
    assert.equal(kq.hoSo.daCoDuLieuLuc, t.hoSo.daCoDuLieuLuc, 'giữ mốc đã có dữ liệu');
    // registry trên đĩa (company_registry.json) đã trỏ sang B, đọc lại vẫn đúng (checksum hợp lệ)
    const tuDia = docLaiRegistry(t.ud, t.hoSo.companyId);
    assert.equal(path.resolve(tuDia.dataDir), path.resolve(fs.realpathSync.native(dB)));
    assert.ok(!fs.existsSync(path.join(t.ud, 'company_registry.journal.json')), 'commit xong không còn journal');
    // lần mở kế tiếp: thư mục đã tồn tại → không đổi gì nữa
    const lan2 = await ganLaiThuMucPortable({ registry: t.reg, hoSo: kq.hoSo, portableDir: t.pB, docDatabaseId });
    assert.equal(lan2.hoSo, null);
    assert.equal(lan2.lyDo, 'thu-muc-cu-con');
  } finally { t.don(); }
});

test('[KHO-02] Portable được CHÉP (thư mục cũ A vẫn còn) → không đổi hồ sơ', async () => {
  const t = dung();
  try {
    fs.cpSync(t.pA, t.pB, { recursive: true });
    const kq = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: t.pB, docDatabaseId });
    assert.equal(kq.hoSo, null);
    assert.equal(kq.lyDo, 'thu-muc-cu-con');
    assert.equal(docLaiRegistry(t.ud, t.hoSo.companyId).dataDir, t.hoSo.dataDir);
  } finally { t.don(); }
});

test('[KHO-02] Kho cạnh exe mang databaseId KHÁC (kho của công ty / bản khác) → không gắn lại, vẫn hỏi Thử lại / Thoát', async () => {
  const t = dung();
  try {
    fs.renameSync(t.pA, t.pB);
    fs.writeFileSync(path.join(t.pB, TEN_THU_MUC_PORTABLE, 'databaseId.txt'), 'kho-khac-999');
    const kq = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: t.pB, docDatabaseId });
    assert.equal(kq.hoSo, null);
    assert.equal(kq.lyDo, 'khac-database-id');
    assert.equal(docLaiRegistry(t.ud, t.hoSo.companyId).dataDir, t.hoSo.dataDir);
    // không đọc được databaseId (kho chưa có mã / hỏng / đọc lỗi) → không gắn lại
    for (const doc of [async () => null, async () => { throw new Error('hỏng'); }]) {
      const k2 = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: t.pB, docDatabaseId: doc });
      assert.equal(k2.hoSo, null);
      assert.equal(k2.lyDo, 'khong-xac-minh-duoc');
    }
    assert.equal(docLaiRegistry(t.ud, t.hoSo.companyId).dataDir, t.hoSo.dataDir);
  } finally { t.don(); }
});

test('[KHO-02] Bản cài thường (không có PORTABLE_EXECUTABLE_DIR), thư mục tự chọn, hoặc không có kho cạnh exe → không đổi', async () => {
  const t = dung();
  try {
    fs.renameSync(t.pA, t.pB);
    let soLanDoc = 0;
    const doc = async d => { soLanDoc++; return docDatabaseId(d); };
    for (const portableDir of [undefined, '', '   ']) {
      const kq = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir, docDatabaseId: doc });
      assert.equal(kq.hoSo, null);
      assert.equal(kq.lyDo, 'khong-phai-portable');
    }
    const tuChon = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: t.pB, thuMucTuChon: true, docDatabaseId: doc });
    assert.equal(tuChon.lyDo, 'thu-muc-tu-chon');
    // Chỉ di chuyển exe sang C (không mang dữ liệu): không có kho cạnh exe → không tạo, không đổi
    const pC = path.join(t.base, 'HAK-Portable-C'); fs.mkdirSync(pC);
    const chiExe = await ganLaiThuMucPortable({ registry: t.reg, hoSo: t.hoSo, portableDir: pC, docDatabaseId: doc });
    assert.equal(chiExe.lyDo, 'khong-co-du-lieu-canh-exe');
    assert.equal(fs.existsSync(path.join(pC, TEN_THU_MUC_PORTABLE)), false, 'không tạo thư mục / kho trống');
    assert.equal(soLanDoc, 0, 'các trường hợp này không cần đọc kho');
    assert.equal(docLaiRegistry(t.ud, t.hoSo.companyId).dataDir, t.hoSo.dataDir);
  } finally { t.don(); }
});

test('[KHO-02] Quyết định thuần: hồ sơ chưa có dữ liệu, thư mục cũ không phải KhoDamKeo_DuLieu → không có ứng viên', () => {
  const moi = path.join(os.tmpdir(), 'hak-Moi'), ungVien = path.join(moi, TEN_THU_MUC_PORTABLE);
  const coSan = new Set([ungVien, path.join(ungVien, 'kho.sqlite')]);
  const chiUngVien = p => coSan.has(p), co = () => true, khong = () => false;
  const hoSo = { companyId: 'c1', databaseId: 'd1', daCoDuLieuLuc: '2026-01-01', dataDir: path.join(os.tmpdir(), 'hak-Cu', TEN_THU_MUC_PORTABLE) };
  const x = xetUngVienPortable({ portableDir: moi, hoSo, tonTai: chiUngVien });
  assert.equal(x.lyDo, 'ung-vien');
  assert.equal(x.ungVien, ungVien);
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo: { ...hoSo, daCoDuLieuLuc: undefined }, tonTai: chiUngVien }).lyDo, 'ho-so-chua-co-du-lieu');
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo: { ...hoSo, databaseId: '' }, tonTai: chiUngVien }).lyDo, 'khong-co-database-id');
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo: { ...hoSo, dataDir: path.join(os.tmpdir(), 'hak-Cu', 'DuLieuRieng') }, tonTai: chiUngVien }).lyDo, 'khong-phai-thu-muc-portable');
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo, tonTai: co }).lyDo, 'thu-muc-cu-con');
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo, tonTai: khong }).lyDo, 'khong-co-du-lieu-canh-exe');
  // chỉ có thư mục, không có kho.sqlite → không gắn lại
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo, tonTai: p => p === ungVien }).lyDo, 'khong-co-du-lieu-canh-exe');
  // registry lưu đường dẫn Windows: vẫn nhận ra tên thư mục cuối
  assert.equal(xetUngVienPortable({ portableDir: moi, hoSo: { ...hoSo, dataDir: 'D:\\a\\_temp\\HAK-Portable-A\\KhoDamKeo_DuLieu' }, tonTai: chiUngVien }).lyDo, 'ung-vien');
});

test('[KHO-02] main.js gắn lại thư mục portable TRƯỚC vòng hỏi "Không tìm thấy thư mục dữ liệu" và trước khi khóa', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n');
  const iGan = src.indexOf('PortableMove.ganLaiThuMucPortable('), iTarget = src.indexOf('const targetDir = dataDir();');
  const iGuard = src.indexOf('while (hoSoDaCoDuLieu && !fs.existsSync(targetDir))'), iLock = src.indexOf('dataLock = acquireDataLock(');
  assert.ok(iGan > 0 && iGan < iTarget && iTarget < iGuard && iGuard < iLock);
  assert.match(src, /portableDir: process\.env\.PORTABLE_EXECUTABLE_DIR/);
});

// Kho thật (sql.js): chỉ chạy khi đã cài phụ thuộc (CI)
let coSqlJs = true; try { require.resolve('sql.js'); } catch (_) { coSqlJs = false; }
test('[KHO-02] Kho thật: databaseId đọc từ meta của kho.sqlite qua preflight quyết định việc gắn lại', { skip: !coSqlJs && 'chưa cài sql.js' }, async () => {
  const { Store } = require('../src/db');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-port-mv-real-'));
  try {
    const ud = path.join(base, 'userData'), pA = path.join(base, 'A'), pB = path.join(base, 'B');
    const dA = path.join(pA, TEN_THU_MUC_PORTABLE);
    const st = new Store(dA); await st.open('3.8.8'); st.ensureDatabaseId(DB_ID);
    st.save({ phieu: [{ id: 1, loai: 'nhap', kho: 'KHO_A', mt: 50, bdmt: 25 }] }, 'test');
    try { st.db.close(); } catch (_) {}
    const reg = new CompanyRegistry(ud); reg.load();
    const { company } = reg.register({ mst: '', tenCty: 'Mặc định', dataDir: dA, profileDir: ud, legacy: true, databaseId: DB_ID });
    const hoSo = reg.updateCompany(company.companyId, { daCoDuLieuLuc: new Date().toISOString() });
    fs.renameSync(pA, pB);
    const khac = await ganLaiThuMucPortable({ registry: reg, hoSo: { ...hoSo, databaseId: 'kho-khac' }, portableDir: pB });
    assert.equal(khac.hoSo, null);
    const kq = await ganLaiThuMucPortable({ registry: reg, hoSo, portableDir: pB });
    assert.equal(kq.lyDo, 'da-gan-lai');
    assert.equal(path.resolve(kq.hoSo.dataDir), path.resolve(fs.realpathSync.native(path.join(pB, TEN_THU_MUC_PORTABLE))));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
