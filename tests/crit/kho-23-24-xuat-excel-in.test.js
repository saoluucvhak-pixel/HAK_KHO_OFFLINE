'use strict';
// KHO-23 mẫu Excel xuất (readback và đối chiếu số liệu/định dạng); KHO-24 báo cáo in (trang, tổng, số liệu nguồn).
// Chạy hàm báo cáo thật của giao diện (reportModel/reportHtml/reportExcel) trên fixture tổng hợp; đọc lại tệp .xlsx bằng ExcelJS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const AH = require('../fixtures/kho-synth/app-harness');
const E = require('../../renderer-src/engine');

const near = (a, b, eps = 1e-6, m) => H.near(assert, a, b, eps, m);
const FX = H.loadFixture(), EX = FX.expected;
const mkS = () => ({ phieu: H.clone(FX.phieu), tieuHao: FX.tieuHao, cfg: {}, danhMuc: { kho: [{ ma: 'K1' }, { ma: 'K2' }] }, company: { ten: 'CÔNG TY TỔNG HỢP THỬ', mst: '0100000000', diaChi: 'Địa chỉ thử' } });
const plain = t => String(t).replace(/<[^>]*>/g, '');

crit('KHO-23', 'Mẫu Excel xuất: báo cáo nhập–xuất–tồn xuất ra .xlsx đọc lại đúng (tiêu đề, cột, số liệu = mô hình = số tính tay, định dạng số, khổ giấy/in, dòng tổng); xuất theo mẫu nhập đọc lại khớp từng phiếu', async () => {
  const S = mkS(), B = AH.baoCaoEnv(S, ExcelJS), m = B.model({ kind: 'nxt' });
  const out = await B.excel(m); assert.ok(out && out.data && /\.xlsx$/.test(out.defaultName) && out.kind === 'xlsx');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(out.data)); assert.equal(wb.worksheets.length, 1);
  const ws = wb.worksheets[0];
  // thiết lập trang: A4, đúng hướng, vừa bề ngang 1 trang, lặp dòng tiêu đề, chân trang có số trang
  assert.equal(ws.pageSetup.paperSize, 9); assert.equal(ws.pageSetup.orientation, m.landscape ? 'landscape' : 'portrait'); assert.equal(ws.pageSetup.fitToPage, true); assert.equal(ws.pageSetup.fitToWidth, 1);
  assert.match(String(ws.pageSetup.printTitlesRow), /^\d+:\d+$/); assert.match(ws.headerFooter.oddFooter, /Trang &P \/ &N/);
  // tiêu đề: tên công ty, MST, tên báo cáo
  const text = []; ws.eachRow(r => text.push(r.getCell(1).value == null ? '' : String(r.getCell(1).value))); const all = text.join('\n');
  assert.ok(all.includes('CÔNG TY TỔNG HỢP THỬ') && all.includes('Mã số thuế: 0100000000') && all.includes(m.title));
  // dòng tiêu đề cột trùng mô hình; số liệu từng dòng trùng mô hình
  const hr = Number(String(ws.pageSetup.printTitlesRow).split(':')[0]); assert.deepEqual(m.cols.map((c, i) => ws.getRow(hr).getCell(i + 1).value), m.cols.map(c => c.h));
  const nf = { n0: '#,##0', n2: '#,##0.00', n4: '0.0000' }, data = m.rows.filter(r => r.cells);
  const body = []; for (let i = hr + 1; i <= hr + m.rows.length; i++) body.push(ws.getRow(i));
  assert.equal(body.length, m.rows.length);
  m.rows.forEach((r, ri) => {
    if (r.label != null) return;
    r.cells.forEach((v, ci) => {
      const x = v && typeof v === 'object' ? v.v : v, c = body[ri].getCell(ci + 1);
      if (typeof x === 'number') { near(c.value, E.r6(x), 1e-9, `dòng ${ri + 1} cột ${ci + 1}`); const f = (v && v.f) || m.cols[ci].f; if (f && nf[f]) assert.equal(c.numFmt, nf[f], 'định dạng số cột ' + (ci + 1)); }
      else if (x != null && x !== '') assert.equal(String(c.value), String(x));
    });
    if (r.kind === 'total') assert.equal(body[ri].getCell(2).border.top.style, 'double', 'dòng tổng có viền đôi');
  });
  // số tính tay trong tệp: tồn cuối từng kho (cột 4 = MT, cột 6 = BDMT) và tổng
  let kho = null, mt = 0, bd = 0; const cuoi = {};
  body.forEach((row, i) => { const r = m.rows[i]; if (r.kind === 'group') kho = r.cells[1].replace('KHO ', ''); if (r.kind === 'total') { cuoi[kho] = [row.getCell(4).value, row.getCell(6).value]; mt += row.getCell(4).value; bd += row.getCell(6).value; } });
  for (const [k, b] of Object.entries(EX.tonCuoiTheoKho)) { near(cuoi[k][0], b.mt, 1e-6, 'tồn cuối MT ' + k); near(cuoi[k][1], b.bdmt, 1e-6, 'tồn cuối BDMT ' + k); }
  near(mt, EX.tonCuoiToanKho.mt, 1e-6); near(bd, EX.tonCuoiToanKho.bdmt, 1e-6);
  // lọc kỳ: tồn cuối đến 28/02/2026 của K1 = 220 MT / 104 BDMT
  const m2 = B.model({ kind: 'nxt', to: '2026-02-28', kho: 'K1' }), o2 = await B.excel(m2), w2 = new ExcelJS.Workbook(); await w2.xlsx.load(Buffer.from(o2.data));
  const tot = m2.rows.findIndex(r => r.kind === 'total'), hr2 = Number(String(w2.worksheets[0].pageSetup.printTitlesRow).split(':')[0]), row2 = w2.worksheets[0].getRow(hr2 + 1 + tot);
  near(row2.getCell(4).value, EX.theoKy['tonCuoi_2026-02-28_K1'].mt, 1e-6); near(row2.getCell(6).value, EX.theoKy['tonCuoi_2026-02-28_K1'].bdmt, 1e-6);
  // xuất theo mẫu nhập (toSheetsAOA) → ghi .xlsx thật → đọc lại → parseWorkbook: đủ phiếu, tổng MT/BDMT/ngày/kho/lô khớp
  const X = H.getXlsx(), dir = H.tmpDir('kho23-');
  try {
    const aoa = E.toSheetsAOA(S.phieu, S.tieuHao), wb0 = X.utils.book_new();
    for (const [n, rows] of Object.entries(aoa)) {   // ngày xuất ra là Date: ghi thành ô ngày Excel (số serial + dd/mm/yyyy) như khi mở bằng Excel
      const sh = X.utils.aoa_to_sheet(rows.map(r => r.map(v => (v instanceof Date ? null : v))));
      rows.forEach((r, i) => r.forEach((v, j) => { if (v instanceof Date) sh[X.utils.encode_cell({ r: i, c: j })] = { t: 'n', v: H.serial(v.toISOString().slice(0, 10)), z: 'dd/mm/yyyy' }; }));
      X.utils.book_append_sheet(wb0, sh, n);
    }
    const { wb } = H.writeAndReadXlsx(X, wb0, dir, 'xuat.xlsx'), r = E.parseWorkbook(wb, X, 'xuat.xlsx');
    const hl = S.phieu.filter(p => !p.deleted), sig = p => [p.loai, p.ngay, p.dot, p.hinhThuc, p.kho, +(p.mt || p.klGo || 0).toFixed(6), +(E.effBdmt(p) || 0).toFixed(6)].join('|');
    assert.equal(r.phieu.length, hl.length);
    assert.deepEqual(r.phieu.map(p => sig(Object.assign({}, p, { bdmt: p.bdmt }))).sort(), hl.map(sig).sort());
    assert.deepEqual(r.tieuHao.map(t => [t.thang, t.dot, t.tyLe]), FX.tieuHao.map(t => [t.thang, t.dot, t.tyLe]));
  } finally { H.rmDir(dir); }
});

crit('KHO-24', 'Báo cáo in (HTML/PDF): khổ A4 đúng hướng, tiêu đề bảng lặp mỗi trang, không cắt dòng; tổng và số liệu trên bản in khớp mô hình và số nguồn tính tay; chuỗi nguy hiểm được escape', () => {
  const S = mkS(), B = AH.baoCaoEnv(S, ExcelJS), m = B.model({ kind: 'nxt' }), html = B.html(m);
  assert.match(html, /@page\{size:A4 (portrait|landscape);margin:/); assert.ok(html.includes(m.landscape ? 'A4 landscape' : 'A4 portrait'));
  assert.match(html, /thead\{display:table-header-group\}/); assert.match(html, /tr\{page-break-inside:avoid\}/);
  assert.equal((html.match(/<thead>/g) || []).length, 1); assert.equal((html.match(/<th>/g) || []).length, m.cols.length);
  assert.ok(html.includes(`<h1>${m.title}</h1>`) && html.includes('CÔNG TY TỔNG HỢP THỬ') && html.includes('Mã số thuế: 0100000000'));
  // số dòng bảng = số dòng mô hình; số trên bản in = số mô hình (định dạng vi-VN) = số nguồn
  const rows = [...html.match(/<tbody>[\s\S]*<\/tbody>/)[0].matchAll(/<tr class="([^"]*)">([\s\S]*?)<\/tr>/g)];
  assert.equal(rows.length, m.rows.length);
  const cells = rows.map(r => [...r[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => plain(x[1])));
  const tot = []; rows.forEach((r, i) => { if (/total/.test(r[1])) tot.push(cells[i]); });
  assert.equal(tot.length, 2, 'hai kho, mỗi kho một dòng tồn cuối');
  const vn = (x, d) => E.fmt(x, d);
  const mt = m.rows.filter(r => r.kind === 'total').map(r => [r.cells[3], r.cells[5]]);
  tot.forEach((c, i) => { assert.equal(c[3], vn(mt[i][0], 2)); assert.equal(c[5], vn(mt[i][1], 2)); });
  near(mt.reduce((s, x) => s + x[0], 0), EX.tonCuoiToanKho.mt, 1e-9); near(mt.reduce((s, x) => s + x[1], 0), EX.tonCuoiToanKho.bdmt, 1e-9);
  assert.deepEqual(mt.map(x => vn(x[0], 2)), [vn(EX.tonCuoiTheoKho.K1.mt, 2), vn(EX.tonCuoiTheoKho.K2.mt, 2)]);
  assert.ok(html.includes(vn(EX.tonCuoiTheoKho.K1.bdmt, 2)) && html.includes(vn(EX.tonCuoiTheoKho.K2.bdmt, 2)));
  // chữ ký và ngày lập có mặt; chân trang ghi nguồn phần mềm
  assert.equal((html.match(/\(Ký, ghi rõ họ tên\)/g) || []).length, m.signers.length); assert.match(html, /Lập từ phần mềm Kho dăm keo HAK/);
  // dữ liệu rỗng: bản in vẫn hợp lệ ("Không có số liệu")
  const rong = B.html(Object.assign({}, m, { rows: [] })); assert.match(rong, /Không có số liệu/);
  // tên công ty chứa ký tự HTML bị escape (không chèn mã vào bản in)
  const bad = B.html(Object.assign({}, m, { cty: Object.assign({}, m.cty, { ten: 'A <script>alert(1)</script> & B' }) }));
  assert.ok(!bad.includes('<script>alert(1)</script>') && bad.includes('&lt;script&gt;'));
  // báo cáo lọc kho: tổng bản in của kho K2 = 40 MT / 19,2 BDMT
  const k2 = B.model({ kind: 'nxt', kho: 'K2' }), h2 = B.html(k2), t2 = k2.rows.find(r => r.kind === 'total');
  near(t2.cells[3], 40, 1e-9); near(t2.cells[5], 19.2, 1e-9); assert.ok(h2.includes(vn(40, 2)) && h2.includes(vn(19.2, 2)));
});
