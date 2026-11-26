const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kho dăm keo HAK';
  wb.created = new Date();

  // Sheet 1: Mau_Phieu_Can
  const ws1 = wb.addWorksheet('Mau_Phieu_Can', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }]
  });

  ws1.columns = [
    { key: 'soPhieu', header: 'Số phiếu', width: 16 },
    { key: 'ngay', header: 'Ngày cân', width: 14 },
    { key: 'gio', header: 'Giờ cân', width: 12 },
    { key: 'bienSo', header: 'Biển số xe', width: 16 },
    { key: 'can1', header: 'Cân lần 1 (kg)', width: 16 },
    { key: 'can2', header: 'Cân lần 2 (kg)', width: 16 },
    { key: 'kl', header: 'KL hàng (kg)', width: 16 },
    { key: 'donVi', header: 'Đơn vị', width: 12 },
    { key: 'kho', header: 'Kho nhận', width: 16 },
    { key: 'ghiChu', header: 'Ghi chú / Khách hàng', width: 28 },
  ];

  // Header styling
  const hr = ws1.getRow(1);
  hr.height = 28;
  hr.eachCell(cell => {
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const sampleRows = [
    { soPhieu: '00101', ngay: '2026-11-26', gio: '07:30', bienSo: '43C-123.45', can1: 35000, can2: 12000, kl: 23000, donVi: 'kg', kho: 'Kho Dăm A', ghiChu: 'DNTN Lâm Sản Hoàng Mai' },
    { soPhieu: '00102', ngay: '2026-11-26', gio: '08:15', bienSo: '92C-678.90', can1: 42000, can2: 15500, kl: 26500, donVi: 'kg', kho: 'Kho Dăm A', ghiChu: 'HTX Phú Ninh' },
    { soPhieu: '00103', ngay: '2026-11-26', gio: '09:00', bienSo: '76C-099.11', can1: 38500, can2: 13000, kl: 25500, donVi: 'kg', kho: 'Kho Dăm B', ghiChu: 'Công ty Gỗ Miền Trung' },
    { soPhieu: '00104', ngay: '2026-11-26', gio: '09:45', bienSo: '43H-012.34', can1: 40000, can2: 14200, kl: 25800, donVi: 'kg', kho: 'Kho Dăm A', ghiChu: 'DNTN An Thịnh' },
    { soPhieu: '00105', ngay: '2026-11-26', gio: '10:30', bienSo: '92H-045.67', can1: 33000, can2: 11500, kl: 21500, donVi: 'kg', kho: 'Kho Dăm B', ghiChu: 'Lâm trường Phước Sơn' }
  ];

  sampleRows.forEach(sr => {
    const r = ws1.addRow(sr);
    r.height = 22;
    r.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10 };
      if (colNumber === 5 || colNumber === 6 || colNumber === 7) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (colNumber === 1 || colNumber === 2 || colNumber === 3 || colNumber === 4 || colNumber === 8) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  });

  // Sheet 2: Huong_Dan
  const ws2 = wb.addWorksheet('Huong_Dan');
  ws2.columns = [{ width: 25 }, { width: 60 }];
  ws2.addRow(['MỤC HƯỚNG DẪN', 'CHI TIẾT QUY TẮC NHẬP']).font = { bold: true };
  ws2.addRow(['1. Biển số xe (*)', 'Bắt buộc phải có, ví dụ 43C-123.45.']);
  ws2.addRow(['2. Ngày cân (*)', 'Bắt buộc, định dạng YYYY-MM-DD hoặc DD/MM/YYYY.']);
  ws2.addRow(['3. Khối lượng hàng (*)', 'Có thể nhập cột KL hàng hoặc nhập 2 cột Cân lần 1 và Cân lần 2.']);
  ws2.addRow(['4. Mã phiếu cân', 'Giữ nguyên số 0 đầu (ví dụ: 00101).']);
  ws2.addRow(['5. Đơn vị tính', 'Nếu cột đơn vị để trống, hệ thống dùng đơn vị dự phòng cấu hình trong mẫu.']);

  const outDir = path.join(__dirname, '../docs');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'Mau_Nhap_Phieu_Can_Chuan_HAK.xlsx');
  await wb.xlsx.writeFile(outFile);
  console.log('Đã tạo thành công file mẫu Excel tại:', outFile);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
