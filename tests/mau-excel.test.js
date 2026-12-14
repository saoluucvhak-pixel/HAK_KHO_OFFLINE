// tests/mau-excel.test.js
// Kiểm thử tính năng Cài đặt → Mẫu nhập Excel
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

function getXlsxLib() {
  try {
    return require('xlsx');
  } catch (e) {
    const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
    const m = html.match(/<script>(\/\*! xlsx\.js[\s\S]*?)<\/script>\s*<script>/);
    if (!m) throw new Error('Không tìm thấy xlsx.js nhúng trong index.html');
    const sandbox = { window: {}, self: {}, global: {}, console };
    sandbox.global = sandbox;
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(m[1], sandbox);
    return sandbox.XLSX || sandbox.window.XLSX;
  }
}

const XLSX = getXlsxLib();
const E = require('../renderer-src/engine.js');
const { Store } = require('../src/db.js');

// Helper tạo workbook XLSX trong bộ nhớ
function createWb(rows, sheetName = 'Sheet1') {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return wb;
}

test('1. Tiêu đề hai dòng: gộp đúng tiêu đề, trích xuất dữ liệu chuẩn xác', () => {
  const rows = [
    ['Thông tin phiếu', null, 'Phương tiện', 'Thời gian cân', null, 'Khối lượng hàng'],
    ['Số phiếu', 'Loại hàng', 'Biển số', 'Ngày cân', 'Giờ cân', 'KL (kg)'],
    ['00125', 'Dăm keo', '43C-12345', '2026-11-20', '08:30', 25400],
    ['00126', 'Dăm keo', '92H-67890', '2026-11-20', '09:15', 30200]
  ];
  const wb = createWb(rows);

  const struct = E.inspectCanWorkbookStructure(wb, XLSX, {
    sheetName: 'Sheet1',
    headerRow: 1,
    isTwoRowHeader: true
  });

  assert.ok(struct.headers.includes('Thông tin phiếu - Số phiếu'));
  assert.ok(struct.headers.includes('Phương tiện - Biển số'));
  assert.ok(struct.headers.includes('Khối lượng hàng - KL (kg)'));

  const template = {
    name: 'Mẫu 2 dòng',
    sheetName: 'Sheet1',
    headerRow: 1,
    isTwoRowHeader: true,
    fallbackUnit: 'kg',
    mapping: {
      soPhieu: 'Thông tin phiếu - Số phiếu',
      loaiHang: 'Thông tin phiếu - Loại hàng',
      bienSo: 'Phương tiện - Biển số',
      ngay: 'Thời gian cân - Ngày cân',
      gio: 'Thời gian cân - Giờ cân',
      kl: 'Khối lượng hàng - KL (kg)'
    }
  };

  const res = E.parseCanWithTemplate(wb, XLSX, template, 'test-2dong.xlsx');
  assert.equal(res.ok, true);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].soPhieu, '00125');
  assert.equal(res.rows[0].bienSo, '43C-12345');
  assert.equal(res.rows[0].ngay, '2026-11-20');
  assert.equal(res.rows[0].gio1, '08:30');
  assert.equal(res.rows[0].kl, 25400);
  assert.equal(res.totalKg, 55600);
});

test('2. Đổi thứ tự cột: ghép theo tên tiêu đề đã lưu để vẫn nhập đúng', () => {
  // Thứ tự đảo ngược: KL hàng, Ghi chú, Biển số, Số phiếu, Ngày cân
  const rows = [
    ['Khối lượng tịnh', 'Ghi chú xe', 'Biển số xe', 'Mã phiếu cân', 'Ngày giờ cân'],
    [18500, 'Xe ưu tiên', '76C-11223', '0089', '2026-11-21 10:00'],
    [21000, 'Hàng xá', '76C-44556', '0090', '2026-11-21 11:30']
  ];
  const wb = createWb(rows);

  const template = {
    name: 'Mẫu đảo cột',
    sheetName: 'Sheet1',
    headerRow: 1,
    isTwoRowHeader: false,
    fallbackUnit: 'kg',
    mapping: {
      soPhieu: 'Mã phiếu cân',
      bienSo: 'Biển số xe',
      ngayGio: 'Ngày giờ cân',
      kl: 'Khối lượng tịnh',
      ghiChu: 'Ghi chú xe'
    }
  };

  const res = E.parseCanWithTemplate(wb, XLSX, template, 'test-daocot.xlsx');
  assert.equal(res.ok, true);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].soPhieu, '0089');
  assert.equal(res.rows[0].bienSo, '76C-11223');
  assert.equal(res.rows[0].ngay, '2026-11-21');
  assert.equal(res.rows[0].gio1, '10:00');
  assert.equal(res.rows[0].kl, 18500);
  assert.equal(res.rows[0].ghiChu, 'Xe ưu tiên');
});

test('3. Thiếu hoặc trùng tiêu đề đã ghép: báo rõ lỗi và danh sách cột lỗi', () => {
  // Ca 3a: Thiếu tiêu đề đã ghép
  const rowsA = [
    ['Số phiếu', 'Biển số xe', 'Ngày cân'], // Thiếu cột 'KL hàng'
    ['P01', '43C-001', '2026-11-22']
  ];
  const wbA = createWb(rowsA);
  const tplA = {
    name: 'Mẫu A',
    headerRow: 1,
    mapping: {
      soPhieu: 'Số phiếu',
      bienSo: 'Biển số xe',
      ngay: 'Ngày cân',
      kl: 'KL hàng' // cột này không có trong rowsA
    }
  };
  const resA = E.parseCanWithTemplate(wbA, XLSX, tplA, 'thieu-cot.xlsx');
  assert.equal(resA.ok, false);
  assert.equal(resA.errorType, 'HEADER_MISMATCH');
  assert.ok(resA.error.includes('Thiếu cột: KL hàng'));
  assert.equal(resA.missingHeaders[0].field, 'kl');

  // Ca 3b: Trùng tiêu đề đã ghép
  const rowsB = [
    ['Số phiếu', 'Biển số', 'Biển số', 'Ngày cân', 'Khối lượng'], // Trùng 2 cột 'Biển số'
    ['P02', '43C-01', '43C-02', '2026-11-22', 20000]
  ];
  const wbB = createWb(rowsB);
  const tplB = {
    name: 'Mẫu B',
    headerRow: 1,
    mapping: {
      soPhieu: 'Số phiếu',
      bienSo: 'Biển số',
      ngay: 'Ngày cân',
      kl: 'Khối lượng'
    }
  };
  const resB = E.parseCanWithTemplate(wbB, XLSX, tplB, 'trung-cot.xlsx');
  assert.equal(resB.ok, false);
  assert.equal(resB.errorType, 'HEADER_MISMATCH');
  assert.ok(resB.error.includes('Trùng tiêu đề cột: Biển số'));
});

test('4. Chuẩn hóa đơn vị kg/tấn: nhận diện từ cột và fallbackUnit', () => {
  // Ca 4a: File có cột đơn vị ghi "tấn" và khối lượng là số tấn
  const rowsTan = [
    ['Số phiếu', 'Biển số', 'Ngày cân', 'Khối lượng', 'ĐVT'],
    ['P001', '43C-999', '2026-11-23', 24.5, 'tấn'],
    ['P002', '43C-888', '2026-11-23', 30.25, 'TẤN']
  ];
  const wbTan = createWb(rowsTan);
  const tplTan = {
    name: 'Mẫu ĐVT',
    headerRow: 1,
    fallbackUnit: 'kg',
    mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'Khối lượng', donVi: 'ĐVT' }
  };
  const resTan = E.parseCanWithTemplate(wbTan, XLSX, tplTan);
  assert.equal(resTan.ok, true);
  assert.equal(resTan.rows[0].kl, 24500); // 24.5 tấn -> 24500 kg
  assert.equal(resTan.rows[1].kl, 30250); // 30.25 tấn -> 30250 kg
  assert.equal(resTan.totalKg, 54750);

  // Ca 4b: File không có cột đơn vị nhưng fallbackUnit = 'tấn'
  const rowsFbTan = [
    ['Số phiếu', 'Biển số', 'Ngày cân', 'Khối lượng'],
    ['P003', '43C-777', '2026-11-23', 15.6]
  ];
  const wbFbTan = createWb(rowsFbTan);
  const tplFbTan = {
    name: 'Mẫu Fallback Tấn',
    headerRow: 1,
    fallbackUnit: 'tấn',
    mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'Khối lượng' }
  };
  const resFbTan = E.parseCanWithTemplate(wbFbTan, XLSX, tplFbTan);
  assert.equal(resFbTan.ok, true);
  assert.equal(resFbTan.rows[0].kl, 15600); // 15.6 tấn -> 15600 kg

  // Ca 4c: Tính KL từ Cân 1 và Cân 2 (|Can1 - Can2|)
  const rowsCan12 = [
    ['Số phiếu', 'Biển số', 'Ngày cân', 'Tổng xe (Cân 1)', 'Tự trọng (Cân 2)'],
    ['P004', '43C-555', '2026-11-23', 35000, 12000]
  ];
  const wbCan12 = createWb(rowsCan12);
  const tplCan12 = {
    name: 'Mẫu Cân 1 2',
    headerRow: 1,
    fallbackUnit: 'kg',
    mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', can1: 'Tổng xe (Cân 1)', can2: 'Tự trọng (Cân 2)' }
  };
  const resCan12 = E.parseCanWithTemplate(wbCan12, XLSX, tplCan12);
  assert.equal(resCan12.ok, true);
  assert.equal(resCan12.rows[0].kl, 23000); // 35000 - 12000 = 23000 kg
});

test('5. Dòng ngày ký ở cuối bảng và đối chiếu tổng công bố', () => {
  const rows = [
    ['Số phiếu', 'Biển số', 'Ngày cân', 'Khối lượng hàng (kg)'],
    ['P101', '43C-111', '2026-11-24', 20000],
    ['P102', '43C-222', '2026-11-24', 30000],
    ['Tổng cộng', null, null, 50000], // Dòng tổng công bố
    ['Ngày 24 tháng 11 năm 2026', null, null, null], // Dòng ngày ký
    ['Người lập phiếu', null, 'Thủ kho', null] // Dòng chữ ký
  ];
  const wb = createWb(rows);

  const tpl = {
    name: 'Mẫu có chữ ký cuối',
    headerRow: 1,
    fallbackUnit: 'kg',
    mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số', ngay: 'Ngày cân', kl: 'Khối lượng hàng (kg)' }
  };

  const res = E.parseCanWithTemplate(wb, XLSX, tpl);
  assert.equal(res.ok, true);
  // Chỉ 2 dòng phiếu thực tế được thu thập (bỏ dòng tổng cộng và dòng chữ ký)
  assert.equal(res.rows.length, 2);
  assert.equal(res.totalKg, 50000);
  assert.equal(res.declaredTotalKg, 50000);
  assert.equal(res.diffTotalKg, 0); // Khớp hoàn toàn, chênh lệch = 0
});

test('6. Giữ nguyên số 0 đầu của mã phiếu cân', () => {
  const rows = [
    ['Số phiếu', 'Biển số xe', 'Ngày cân', 'Khối lượng'],
    ['000042', '43C-0001', '2026-11-25', 10000],
    ['010240', '43C-0002', '2026-11-25', 12000]
  ];
  const wb = createWb(rows);

  const tpl = {
    name: 'Mẫu mã 0 đầu',
    headerRow: 1,
    fallbackUnit: 'kg',
    mapping: { soPhieu: 'Số phiếu', bienSo: 'Biển số xe', ngay: 'Ngày cân', kl: 'Khối lượng' }
  };

  const res = E.parseCanWithTemplate(wb, XLSX, tpl);
  assert.equal(res.ok, true);
  assert.strictEqual(res.rows[0].soPhieu, '000042');
  assert.strictEqual(res.rows[1].soPhieu, '010240');
});

test('7. Lưu trữ, tải lại app và cấu hình đợt cũ (Persistence & App reload)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-test-mau-'));
  const st1 = new Store(dir);
  await st1.open();

  const sampleTpl1 = {
    id: 'tpl_hungthinh',
    name: 'Mẫu Cân Hưng Thịnh',
    headerRow: 2,
    isTwoRowHeader: false,
    fallbackUnit: 'kg',
    mapping: { soPhieu: 'Số', bienSo: 'Xe', ngay: 'Ngày', kl: 'KL' },
    updatedAt: '2026-11-26 10:00:00'
  };

  const sampleTpl2 = {
    id: 'tpl_quangnam',
    name: 'Mẫu Cân Quảng Nam',
    headerRow: 1,
    isTwoRowHeader: true,
    fallbackUnit: 'tấn',
    mapping: { soPhieu: 'Mã', bienSo: 'Biển số', ngay: 'Thời gian', kl: 'Khối lượng' },
    updatedAt: '2026-11-26 11:00:00'
  };

  const initialBatch = {
    importId: 'IMP-001',
    template: Object.assign({}, sampleTpl1),
    importedAt: '2026-11-26 10:30:00',
    files: ['can-xe-01.xlsx'],
    rowsCount: 15
  };

  // Lưu trạng thái
  st1.save({
    phieu: [],
    canXe: [],
    tieuHao: [],
    kiemKe: [],
    snapshots: [],
    log: [],
    canTemplates: [sampleTpl1, sampleTpl2],
    canDefaultTemplate: 'tpl_hungthinh',
    canImportBatches: { 'IMP-001': initialBatch }
  });

  // Giả lập đóng và tải lại app (mở Store mới trên cùng thư mục CSDL)
  const st2 = new Store(dir);
  await st2.open();
  const loaded = st2.load();

  assert.equal(loaded.canDefaultTemplate, 'tpl_hungthinh');
  assert.equal(loaded.canTemplates.length, 2);
  assert.equal(loaded.canTemplates[0].name, 'Mẫu Cân Hưng Thịnh');
  assert.equal(loaded.canTemplates[1].name, 'Mẫu Cân Quảng Nam');
  assert.deepEqual(loaded.canImportBatches['IMP-001'].template.id, 'tpl_hungthinh');

  // Đổi mẫu mặc định sang tpl_quangnam
  loaded.canDefaultTemplate = 'tpl_quangnam';
  st2.save(loaded);

  // Mở lại lần 3: kiểm tra đợt cũ IMP-001 vẫn giữ nguyên snapshot của tpl_hungthinh
  const st3 = new Store(dir);
  await st3.open();
  const reloaded = st3.load();

  assert.equal(reloaded.canDefaultTemplate, 'tpl_quangnam');
  assert.equal(reloaded.canImportBatches['IMP-001'].template.id, 'tpl_hungthinh');
  assert.equal(reloaded.canImportBatches['IMP-001'].template.name, 'Mẫu Cân Hưng Thịnh');
});

test('8. File Excel mẫu tải về tự động đổi cấu trúc và cột theo mẫu mặc định', async () => {
  const ExcelJS = require('exceljs');
  const { assembleApp } = require('../scripts/build-renderer');
  const src = assembleApp(path.join(__dirname, '../renderer-src'));

  const from = src.indexOf('async function downloadPhieuCanTemplate(');
  const to = src.indexOf('VIEWS[\'phieu-can\'] =', from);
  const funcCode = src.slice(from, to);

  let capturedFile = null;
  const mockWindow = {
    native: {
      saveFile: async (opts) => {
        capturedFile = opts;
        return opts.defaultName;
      },
      reveal: () => {}
    }
  };

  const S = {
    canTemplates: [
      {
        id: 'tpl_custom_xi_mang',
        name: 'Mẫu Xi Măng Hà Tiên',
        sheetName: 'Phieu_Xi_Mang',
        headerRow: 2,
        fallbackUnit: 'tấn',
        mapping: {
          soPhieu: 'Mã Số Phiếu',
          bienSo: 'Biển Kiểm Soát',
          ngay: 'Ngày Cân Xe',
          kl: 'Trọng Lượng Thực (tấn)',
          donVi: 'ĐVT'
        }
      }
    ],
    canDefaultTemplate: 'tpl_custom_xi_mang'
  };

  const fn = new Function('ExcelJS', 'S', 'window', 'NATIVE', 'todayISO', 'toast', 'toastAction', 'esc',
    funcCode + '; return downloadPhieuCanTemplate;'
  );

  const dl = fn(
    ExcelJS,
    S,
    mockWindow,
    true,
    () => '2026-11-26',
    () => {},
    () => {},
    s => s
  );

  // 1. Chạy tải file theo mẫu mặc định tpl_custom_xi_mang
  await dl();
  assert.ok(capturedFile);
  assert.match(capturedFile.defaultName, /Mau_Phieu_Can_Mau_Xi_Mang_Ha_Tien_2026-11-26[.]xlsx/);

  // Đọc lại workbook từ buffer đã xuất
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(capturedFile.data));

  // Kiểm tra Sheet 1 mang tên theo mẫu
  const ws1 = wb.getWorksheet('Phieu_Xi_Mang');
  assert.ok(ws1, 'Sheet Phieu_Xi_Mang phải tồn tại');

  // Kiểm tra dòng tiêu đề đặt đúng ở dòng 2 (headerRow = 2)
  const headerRow = ws1.getRow(2);
  const headerValues = [];
  headerRow.eachCell(c => headerValues.push(c.value));
  assert.deepEqual(headerValues, ['Mã Số Phiếu', 'Biển Kiểm Soát', 'Ngày Cân Xe', 'Trọng Lượng Thực (tấn)', 'ĐVT']);

  // Kiểm tra dòng 1 là tiêu đề trên bảng
  assert.match(String(ws1.getRow(1).getCell(1).value), /PHIẾU CÂN - MẪU XI MĂNG HÀ TIÊN/);

  // Kiểm tra dòng dữ liệu 3 có đúng dữ liệu mẫu chuẩn hóa theo tấn
  const dataRow = ws1.getRow(3);
  assert.equal(dataRow.getCell(1).value, '00101');
  assert.equal(dataRow.getCell(2).value, '43C-123.45');
  assert.equal(dataRow.getCell(4).value, 23.0); // tấn
  assert.equal(dataRow.getCell(5).value, 'tấn');

  // 2. Kiểm tra khi chuyển về 'auto', file tải về quay lại mẫu chuẩn 15 cột
  S.canDefaultTemplate = 'auto';
  await dl();
  assert.match(capturedFile.defaultName, /Mau_Nhap_Phieu_Can_HAK_2026-11-26[.]xlsx/);
  const wbStd = new ExcelJS.Workbook();
  await wbStd.xlsx.load(Buffer.from(capturedFile.data));
  const wsStd = wbStd.getWorksheet('Mau_Nhap_Phieu_Can');
  assert.ok(wsStd);
  assert.equal(wsStd.getRow(1).getCell(1).value, 'Số phiếu');
});

test('9. Bảng soi dòng Excel, kèm dữ liệu mẫu trong cột và tự động ghép theo nội dung khi tiêu đề trống', () => {
  // Giả lập file trạm cân giống của người dùng:
  // Dòng 1-6: Thông tin tiêu đề công ty, ghi chú, khoảng trắng
  // Dòng 7: Dòng tiêu đề bị trống một số ô hoặc người dùng chọn nhầm dòng 7 trống
  // Dòng 8: Dòng dữ liệu thực tế: STT, Số phiếu 00124, Biển số 43C-123.45, Ngày 2026-11-25, Giờ 07:30, KL 24500
  const rows = [
    ['CÔNG TY CỔ PHẦN CÂN ĐIỆN TỬ'],
    ['BÁO CÁO DANH SÁCH CÁC LƯỢT XE ĐÃ CÂN'],
    ['Từ ngày: 25/11/2026 Đến ngày: 25/11/2026'],
    [],
    [],
    ['Số phiếu', 'Biển số', 'Ngày cân', 'Giờ cân', 'Trọng lượng hàng', 'Đơn vị tính'],
    [null, null, null, null, null, null], // Dòng 7 trống ô tiêu đề
    ['00124', '43C-123.45', '2026-11-25', '07:30', 24500, 'kg']
  ];

  const wb = createWb(rows);

  // 1. Kiểm tra khi chọn dòng 7 (trống ô tiêu đề):
  const struct7 = E.inspectCanWorkbookStructure(wb, XLSX, {
    sheetName: 'Sheet1',
    headerRow: 7
  });

  // Có colDetails hiển thị rõ chữ cái cột và dữ liệu mẫu [VD: ...]
  assert.ok(struct7.colDetails.length >= 6);
  assert.equal(struct7.colDetails[0].letter, 'A');
  assert.match(struct7.colDetails[0].display, /Cột A.*VD: 00124/);
  assert.match(struct7.colDetails[1].display, /Cột B.*VD: 43C-123.45/);
  assert.match(struct7.colDetails[4].display, /Cột E.*VD: 24500/);

  // Gợi ý thông minh tự động soi theo dữ liệu mẫu:
  assert.equal(struct7.suggestedMapping.soPhieu, 'Cột A');
  assert.equal(struct7.suggestedMapping.bienSo, 'Cột B');
  assert.equal(struct7.suggestedMapping.ngay, 'Cột C');
  assert.equal(struct7.suggestedMapping.gio, 'Cột D');
  assert.equal(struct7.suggestedMapping.kl, 'Cột E');
  assert.equal(struct7.suggestedMapping.donVi, 'Cột F');

  // 2. Kiểm tra khi chọn dòng 6 (dòng có tiêu đề chuẩn):
  const struct6 = E.inspectCanWorkbookStructure(wb, XLSX, {
    sheetName: 'Sheet1',
    headerRow: 6
  });

  assert.equal(struct6.suggestedMapping.soPhieu, 'Số phiếu');
  assert.equal(struct6.suggestedMapping.bienSo, 'Biển số');
  assert.equal(struct6.suggestedMapping.ngay, 'Ngày cân');
  assert.equal(struct6.suggestedMapping.kl, 'Trọng lượng hàng');
});

test('10. Báo cáo bảng tổng hợp cân hàng chi tiết theo phiếu cân và bộ lọc thông minh', () => {
  const { assembleApp } = require('../scripts/build-renderer');
  const src = assembleApp(path.join(__dirname, '../renderer-src'));

  // 1. Kiểm tra đăng ký route và menu điều hướng
  assert.ok(src.includes("['bc-can-hang', 'Tổng hợp cân hàng']"), 'Thiếu mục bc-can-hang trong NAV');
  assert.ok(src.includes("VIEWS['bc-can-hang'] ="), 'Thiếu VIEWS[bc-can-hang]');
  assert.ok(src.includes("'bc-can-hang': { obj: () => BCC"), 'Thiếu đăng ký Smart Filter cho bc-can-hang');

  // 2. Kiểm tra các trường bộ lọc và tính năng
  assert.ok(src.includes('id="bcc_q"'), 'Thiếu ô tìm kiếm thông minh');
  assert.ok(src.includes('id="bcc_tram"'), 'Thiếu lọc trạm cân');
  assert.ok(src.includes('id="bcc_nhom"'), 'Thiếu lọc kiểu cân');
  assert.ok(src.includes('id="bcc_loai"'), 'Thiếu lọc loại hàng');
  assert.ok(src.includes('id="bcc_kh"'), 'Thiếu lọc khách hàng');
  assert.ok(src.includes('id="bcc_kho"'), 'Thiếu lọc kho nhận');
  assert.ok(src.includes('id="bcc_btn_excel"'), 'Thiếu nút xuất Excel');
  assert.ok(src.includes('id="bcc_btn_print"'), 'Thiếu nút In báo cáo');
  assert.ok(src.includes('id="bcc_vm_tonghop"'), 'Thiếu nút chuyển bảng tổng hợp');
  assert.ok(src.includes('id="bcc_vm_chitiet"'), 'Thiếu nút chuyển bảng chi tiết');

  // 3. Kiểm tra logic tổng hợp dữ liệu bccAggregateData
  const sampleRows = [
    { id: '1', tram: 'Trạm 1', soPhieu: 'P01', ngay: '2026-11-25', bienSo: '43C-01', kl: 20000, can1: 30000, can2: 10000, khachHang: 'Công ty A', loaiHang: 'Dăm keo' },
    { id: '2', tram: 'Trạm 1', soPhieu: 'P02', ngay: '2026-11-25', bienSo: '43C-02', kl: 25000, can1: 35000, can2: 10000, khachHang: 'Công ty A', loaiHang: 'Dăm keo' },
    { id: '3', tram: 'Trạm 2', soPhieu: 'P03', ngay: '2026-11-26', bienSo: '92C-01', kl: 15000, can1: 25000, can2: 10000, khachHang: 'Công ty B', loaiHang: 'Vỏ keo' }
  ];

  // Trích xuất hàm bccAggregateData từ app
  const aggFrom = src.indexOf('const bccNgayCan');
  const aggTo = src.indexOf('async function bccExportExcel(', aggFrom);
  const aggCode = src.slice(aggFrom, aggTo);
  const canDest = () => '';
  const fnAgg = new Function('canDest', aggCode + '\nreturn bccAggregateData;')(canDest);

  const aggKH = fnAgg(sampleRows, 'khachHang');
  assert.equal(aggKH.grandXe, 3);
  assert.equal(aggKH.uniqueXe, 3);
  assert.equal(aggKH.grandKg, 60000);
  assert.equal(aggKH.grandTan, 60);
  assert.equal(aggKH.list.length, 2);
  // Công ty A có 2 xe, 45,000 kg (75%)
  assert.equal(aggKH.list[0].key, 'Công ty A');
  assert.equal(aggKH.list[0].n, 2);
  assert.equal(aggKH.list[0].kg, 45000);
  assert.equal(aggKH.list[0].tan, 45);
  assert.equal(aggKH.list[0].pct, 75);
  // Công ty B có 1 xe, 15,000 kg (25%)
  assert.equal(aggKH.list[1].key, 'Công ty B');
  assert.equal(aggKH.list[1].n, 1);
  assert.equal(aggKH.list[1].kg, 15000);
  assert.equal(aggKH.list[1].pct, 25);
});

test('11. Nút tăng giảm dòng tiêu đề (+/-), nhập tay và khung soi trực tiếp tiêu đề dòng đang chọn', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');

  // Kiểm tra nút tăng giảm dòng tiêu đề và ô nhập tay
  assert.ok(html.includes('id="me_btn_hrow_dec"'), 'Thiếu nút giảm 1 dòng (➖)');
  assert.ok(html.includes('id="me_btn_hrow_inc"'), 'Thiếu nút tăng 1 dòng (➕)');
  assert.ok(html.includes('id="me_header_row"'), 'Thiếu ô nhập tay dòng tiêu đề');
  assert.ok(html.includes('id="me_live_header_preview"'), 'Thiếu khung soi trực tiếp tiêu đề dòng đang chọn');

  // Kiểm tra sampleRows mở rộng lên đến 50 dòng
  const rows = [];
  for (let i = 1; i <= 35; i++) {
    if (i === 15) {
      rows.push(['STT', 'Số phiếu', 'Biển số', 'Ngày cân', 'Khối lượng']);
    } else {
      rows.push([i, `P${i}`, `43C-${1000 + i}`, '2026-11-25', 20000 + i * 100]);
    }
  }
  const wb = createWb(rows);
  const struct15 = E.inspectCanWorkbookStructure(wb, XLSX, {
    sheetName: 'Sheet1',
    headerRow: 15
  });
  assert.ok(struct15.sampleRows.length >= 35, 'sampleRows phải chứa đủ ít nhất 35 dòng để soi tiêu đề ở dòng 15');
  assert.equal(struct15.headers[0], 'STT');
  assert.equal(struct15.headers[1], 'Số phiếu');
  assert.equal(struct15.headers[2], 'Biển số');
});

test('12. Cho phép chọn trạm cân khi up phiếu lên app', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');

  // Kiểm tra ô chọn trạm nhanh trên header phiếu cân
  assert.ok(html.includes('id="cImp_quick_tram"'), 'Thiếu ô chọn nhanh trạm cân cạnh nút Nhập phiếu cân');
  // Kiểm tra hộp thoại chọn trạm và kéo thả file
  assert.ok(html.includes('openCanImportDialog'), 'Thiếu hàm openCanImportDialog');
  assert.ok(html.includes('id="dlg_imp_tram"'), 'Thiếu chọn trạm trong hộp thoại tải phiếu');
  assert.ok(html.includes('id="dlg_imp_dropzone"'), 'Thiếu vùng chọn/kéo thả file');
});

test('chọn Tự nhận diện bỏ qua mẫu Excel mặc định của người dùng', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../renderer-src/modules/phieu-can-nhap.js'), 'utf8');
  const calls = [];
  const empty = { ok: true, rows: [], skipped: [] };
  const handleCanImport = new Function('S', 'E', 'XLSX', 'esc', 'modal',
    source.slice(source.indexOf('async function handleCanImport('), source.indexOf('function convertFifo(')) +
    'return handleCanImport;')(
    { canDefaultTemplate: 'custom', canTemplates: [{ id: 'custom', name: 'Mẫu đã lưu' }] },
    {
      parseCanWorkbook: () => { calls.push('auto'); return empty; },
      parseCanWithTemplate: (_wb, _xlsx, template) => { calls.push(template.id); return empty; },
    },
    XLSX, String, () => {});
  const wb = createWb([['Phiếu cân mẫu']]);
  const file = { name: 'bang-can.xlsx', arrayBuffer: async () => XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) };
  await handleCanImport([file], { templateId: 'auto' });
  await handleCanImport([file]);
  await handleCanImport([file], { templateId: 'custom' });
  assert.deepEqual(calls, ['auto', 'custom', 'custom']);
});

test('tự nhận diện trạm từ từng tệp và chặn lượt nhập có nhiều trạm', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../renderer-src/modules/phieu-can-nhap.js'), 'utf8');
  const beforePreview = src.slice(src.indexOf('async function handleCanImport('), src.indexOf('const L = lists(), khos'));
  const shown = [];
  const build = new Function('S', 'E', 'XLSX', 'esc', 'modal', 'tramOptions',
    beforePreview + 'return { tramGuess, parsedFiles, all }; } catch (e) { throw e; } finally { handleCanImport.dangDoc = false; } } return handleCanImport;');
  const read = build({ lastImportTram: 'QC' }, E, XLSX, String, (title, body, buttons) => {
    shown.push({ title, body });
    if (title.startsWith('Xác nhận trạm')) buttons[0].fn();
    return { style: {} };
  }, () => '');
  const file = name => ({
    name: name + '.xlsx',
    arrayBuffer: async () => XLSX.write(createWb([['Số phiếu', 'Ngày cân 1', 'KL hàng (kg)'], ['001', '03/11/2026', 1000]]),
      { bookType: 'xlsx', type: 'array' }),
  });
  const ts = await read([file('TS')], { tram: '' });
  assert.equal(ts.tramGuess, 'TS');
  assert.equal(ts.all[0].soPhieu, '001');
  assert.equal(await read([file('TS')], { tram: 'QC' }), false);
  assert.match(shown.at(-1).title, /khác trạm đã chọn/);
  assert.match(shown.at(-1).body, /TS[.]xlsx.*TS.*QC/);
  for (const tram of ['', 'QC']) {
    assert.equal(await read([file('HAKDN'), file('TS')], { tram }), false);
    assert.match(shown.at(-1).title, /nhiều trạm/);
    assert.match(shown.at(-1).body, /HAKDN[.]xlsx.*HAKDN/);
    assert.match(shown.at(-1).body, /TS[.]xlsx.*TS/);
  }
  await read([file('ChungTu')], { tram: '' });
  assert.ok(shown.some(m => m.title.includes('Xác nhận trạm cân') && m.title.includes('ChungTu.xlsx')));

});

test('báo cáo cân hàng và Excel lọc đúng mã kho, gom theo ngày cân', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../renderer-src/modules/view-bc-can-hang.js'), 'utf8');
  const phieu = new Map([
    ['p1', { kho: 'KHO-A' }],
    ['p2', { kho: 'KHO-A2' }],
    ['p3', { kho: 'KHO-A', deleted: true }],
  ]);
  const S = { canXe: [
    { id: 'x', phieuIds: ['p1'], kl: 1000, ngay: '2026-11-02', ngay1: '2026-11-01' },
    { id: 'y', phieuIds: ['p2'], khoHang: 'KHO-A', kl: 2000, ngay: '2026-11-01', ngay1: '2026-11-01' },
    { id: 'z', phieuIds: ['p3'], kl: 3000, ngay: '2026-11-01' },
    { id: 'w', phieuIds: ['p1'], kl: 4000, ngay: '2026-11-01', ngay2: '2026-11-02' },
  ] };
  const ExcelJS = require('exceljs');
  let exported;
  // hàm định dạng dùng chung (core-tien-ich.js) mà Báo cáo cân hàng gọi
  const tienIch = fs.readFileSync(path.join(__dirname, '../renderer-src/modules/core-tien-ich.js'), 'utf8').replace(/\r\n/g, '\n');
  const dinhDang = ['const laSo =', 'const fmtTan =', 'const fmtKg =', 'const fmtPct =', 'const cssPct =', 'const fmtSize ='].map(k => { const i = tienIch.indexOf(k); return tienIch.slice(i, tienIch.indexOf('\n', i)); }).join('\n');
  const report = new Function('S', 'phieuMap', 'ExcelJS', 'company', 'dVN', 'todayISO', 'canDest', 'document', 'URL', 'toast', 'E',
    dinhDang + '\n' + src.slice(src.indexOf('const BCC'), src.indexOf("VIEWS['bc-can-hang']")) +
    'return { BCC, filter: bccGetFilteredRows, aggregate: bccAggregateData, exportExcel: bccExportExcel };')(
    S, () => phieu, ExcelJS, () => ({ ten: 'HAK', diaChi: '', mst: '' }), String, () => '2026-11-01', () => '',
    { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } },
    { createObjectURL: blob => { exported = blob; return ''; }, revokeObjectURL() {} }, () => {}, E);
  Object.assign(report.BCC, { khoHang: 'KHO-A', from: '2026-11-01', to: '2026-11-01' });
  const selected = report.filter();
  assert.deepEqual(selected.map(t => t.id), ['x']);
  assert.deepEqual(report.aggregate(selected, 'ngay').list.map(g => [g.key, g.kg]), [['2026-11-01', 1000]]);
  assert.deepEqual(report.aggregate(selected, 'khoHang').list.map(g => [g.key, g.kg]), [['KHO-A', 1000]]);
  await report.exportExcel();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await exported.arrayBuffer()));
  assert.match(wb.getWorksheet('Tong_Hop').getCell('A4').value, /ngày cân lần 1/);
  assert.equal(wb.getWorksheet('Tong_Hop').getCell('B7').value, '2026-11-01');
  assert.equal(wb.getWorksheet('Tong_Hop').getCell('E7').value, 1000);
  assert.equal(wb.getWorksheet('Chi_Tiet_Phieu_Can').getCell('K7').value, 1000);

});

test('Ghép cột: gợi ý không gán "Ngày cân 1" cho Cân lần 1, file mẫu không trùng tiêu đề và nhập lại được', () => {
  const src = [['Số phiếu', 'Ngày cân 1', 'Giờ cân', 'Biển số', 'Cân lần 1', 'Cân lần 2', 'KL hàng', 'Kho hàng'],
    ['001', '2026-11-01', '07:45', '43C-123.45', 35000, 12000, 23000, 'HAK']];
  const st = E.inspectCanWorkbookStructure(createWb(src), XLSX, { headerRow: 1 });
  const m = E.suggestCanMapping(st.headers, st.colDetails);
  assert.equal(m.can1, 'Cân lần 1');
  assert.equal(m.can2, 'Cân lần 2');
  // file mẫu: mỗi tiêu đề chỉ một cột (ngay/kho là bí danh của ngay1/khoHang)
  const hdr = [...new Set(Object.values(m).filter(Boolean))];
  const row = hdr.map(h => ({ 'Số phiếu': '00101', 'Ngày cân 1': '2026-11-28', 'Giờ cân': '07:45', 'Biển số': '43C-1', 'Cân lần 1': 35000, 'Cân lần 2': 12000, 'KL hàng': 23000, 'Kho hàng': 'HAK' }[h]));
  const r = E.parseCanWithTemplate(createWb([hdr, row]), XLSX, { id: 't', name: 'A', headerRow: 1, fallbackUnit: 'kg', mapping: m }, 'mau.xlsx');
  assert.equal(r.ok, true, r.error);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].kl, 23000);
});
