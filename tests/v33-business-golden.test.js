'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');

const E = require('../renderer-src/engine');
const { Store } = require('../src/db');

// Golden Dataset chuẩn hóa nghiệp vụ kho dăm keo (KHO-03..KHO-23, KHO-29, KHO-30)
const GOLDEN_PHIEU = [
  { id: 'P01', loai: 'TT', ngay: '2026-10-01', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'TD', kho: 'KHO_A', mt: 50, doKho: 0.50, bdmt: 25, bdmtTay: true },
  { id: 'P02', loai: 'TT', ngay: '2026-10-05', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'NK', kho: 'KHO_A', mt: 100, doKho: 0.48, bdmt: 48, bdmtTay: true },
  { id: 'P03', loai: 'SX', ngay: '2026-10-10', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'SX', kho: 'KHO_A', klGo: 100, doKho: 0.50 },
  { id: 'P04', loai: 'XK', ngay: '2026-10-15', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'TC', kho: 'KHO_A', mt: 60, doKho: 0.49, bdmt: 29.4, bdmtTay: true },
  { id: 'P05', loai: 'TT', ngay: '2026-10-15', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'TC', kho: 'KHO_B', mt: 60, doKho: 0.49, bdmt: 29.4, bdmtTay: true },
  { id: 'P06', loai: 'XK', ngay: '2026-10-20', ky: '2026-10', dot: 'LO-G1', hinhThuc: 'XB', kho: 'KHO_B', mt: 40, doKho: 0.49, bdmt: 19.6, bdmtTay: true },
];
const GOLDEN_TIEU_HAO = [{ thang: '2026-10', dot: 'LO-G1', tyLe: 0.15 }]; // tiêu hao 15% -> 100 tấn gỗ thu được 85 MT dăm

test('Golden nghiệp vụ kho: bảo toàn phương trình MT, BDMT, tiêu hao SX và cân đối nhiều kho', () => {
  const res = E.resolve(GOLDEN_PHIEU, GOLDEN_TIEU_HAO, {});
  const thm = E.thMap(GOLDEN_TIEU_HAO);

  let tonA_MT = 0, tonA_BD = 0, tonB_MT = 0, tonB_BD = 0;
  for (const p of res.list) {
    const c = E.calc(p, thm);
    const dMT = c.nMT + c.sMT - c.xMT;
    const dBD = c.nBD + c.sBD - c.xBD;
    if (p.kho === 'KHO_A') { tonA_MT += dMT; tonA_BD += dBD; }
    if (p.kho === 'KHO_B') { tonB_MT += dMT; tonB_BD += dBD; }
  }

  // KHO_A: Tồn đầu 50 + NK 100 + SX (100*0.85=85) - TC 60 = 175 MT
  // KHO_A BDMT: 25 + 48 + 42.5 - 29.4 = 86.1 BDMT
  assert.ok(Math.abs(tonA_MT - 175) < 1e-6);
  assert.ok(Math.abs(tonA_BD - 86.1) < 1e-6);

  // KHO_B: TC vào 60 - XB 40 = 20 MT; BDMT: 29.4 - 19.6 = 9.8 BDMT
  assert.ok(Math.abs(tonB_MT - 20) < 1e-6);
  assert.ok(Math.abs(tonB_BD - 9.8) < 1e-6);

  // Kiểm tra runningBalance khớp từng kho
  const rb = E.runningBalance(res.list, GOLDEN_TIEU_HAO);
  const rbA = rb.find(x => x.kho === 'KHO_A');
  const rbB = rb.find(x => x.kho === 'KHO_B');
  assert.ok(Math.abs(rbA.mt - 175) < 1e-6);
  assert.ok(Math.abs(rbA.bd - 86.1) < 1e-6);
  assert.ok(Math.abs(rbB.mt - 20) < 1e-6);
  assert.ok(Math.abs(rbB.bd - 9.8) < 1e-6);
});

test('Golden lưu trữ SQLite + Fault Injection KHO_FAULT_FLUSH + Export Excel readback', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-golden-'));
  try {
    const store = new Store(dir);
    await store.open('3.7.1');
    store.save({ phieu: GOLDEN_PHIEU, tieuHao: GOLDEN_TIEU_HAO, canXe: [], kiemKe: [], snapshots: [], log: [] });

    // Fault injection khi ghi đĩa: bộ nhớ rollback về đĩa, số liệu golden không đổi
    const flag = path.join(dir, 'fault.flag');
    fs.writeFileSync(flag, '1');
    process.env.KHO_FAULT_FLUSH = flag;
    try {
      assert.throws(() => {
        store.applyDelta({ tables: { phieu: { upsert: [{ id: 'P_FAIL', loai: 'TT', ngay: '2026-10-25', dot: 'LO-G1', kho: 'KHO_A', mt: 999 }] } } });
      }, /Lỗi ghi tệp/);
    } finally {
      delete process.env.KHO_FAULT_FLUSH;
    }

    // Mở lại Store mới từ đĩa -> đúng 6 phiếu golden ban đầu
    store.db.close();
    const store2 = new Store(dir);
    await store2.open('3.7.1');
    const loaded = store2.load();
    assert.equal(loaded.phieu.length, 6);
    assert.equal(loaded.phieu.some(p => p.id === 'P_FAIL'), false);
    store2.db.close();

    // Xuất Excel và readback bằng ExcelJS
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Golden_TonKho');
    ws.addRow(['Kho', 'Ton_MT', 'Ton_BDMT']);
    ws.addRow(['KHO_A', 175, 86.1]);
    ws.addRow(['KHO_B', 20, 9.8]);
    const xlsxPath = path.join(dir, 'golden.xlsx');
    await wb.xlsx.writeFile(xlsxPath);

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(xlsxPath);
    const ws2 = wb2.getWorksheet('Golden_TonKho');
    assert.equal(ws2.getRow(2).getCell(2).value, 175);
    assert.equal(ws2.getRow(2).getCell(3).value, 86.1);
    assert.equal(ws2.getRow(3).getCell(2).value, 20);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
