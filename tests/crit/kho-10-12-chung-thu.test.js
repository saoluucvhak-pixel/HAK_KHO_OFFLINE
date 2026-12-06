'use strict';
// KHO-10 Chứng thư giám định (file, metadata, hash, liên kết); KHO-11 OCR chứng thư; KHO-12 PDF text.
// Fixture tổng hợp: văn bản/ảnh/PDF chứng thư "MV SYNTH 77" do chúng tôi dựng, không phải chứng thư thật.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { after } = require('node:test');
const { crit } = require('../helpers/crit');
const H = require('../fixtures/kho-synth/helpers');
const { Store } = require('../../src/db');
const SL = require('../../src/saoluu');
const PATHS = require('../../src/paths');
const { pdfText } = require('../../src/pdftext');
const OCR = require('../../src/ocr');
const E = require('../../renderer-src/engine');
const app = require('../../scripts/build-renderer.js').assembleApp(path.join(__dirname, '..', '..', 'renderer-src'));

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const near = (a, b, eps = 1e-6) => H.near(assert, a, b, eps);
const FX = H.loadFixture(), CT = FX.chungThu;
const khop = r => {   // so kết quả bóc tách với expected của fixture
  for (const k of ['tau', 'soCT', 'blSo', 'ngayCT', 'mtUot', 'klKho', 'muaHang']) assert.equal(r[k], CT.expected[k], k);
  near(r.doAm, CT.expected.doAm); near(r.doKho, CT.expected.doKho, 1e-9); assert.equal(r.ok, true); assert.equal(r.lechLon, false);
};

crit('KHO-10', 'Chứng thư: file PDF, metadata, SHA-256 và liên kết phiếu→file được bảo toàn qua lưu, sao lưu, mất thư mục và khôi phục; bản phản chiếu sai băm không được chép lại; gói .zip kiểm băm', async () => {
  const dir = H.tmpDir('kho10-');
  try {
    const pdf = H.miniPdf(CT.lines), h0 = sha(pdf);
    const rel = 'ChungThu/SYN-0001.pdf';
    fs.mkdirSync(path.join(dir, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(dir, rel), pdf);
    const r = E.parseChungThu(CT.lines.join('\n'));
    const ph = { id: 'xb1', loai: 'XK', ngay: '2026-10-12', ky: '102026', dot: 'L1', hinhThuc: 'XB', kho: 'K1', mt: r.mtUot, doKho: r.doKho, doKhoTheo: 'TAY', dkThucTe: r.doKho, bdmt: r.klKho, bdmtTay: true, trangThai: 'THUC_TE', deleted: false,
      thamChieu: 'Chứng thư ' + r.soCT, chungThuFile: rel, ct: { soCT: r.soCT, tau: r.tau, mtUot: r.mtUot, klKho: r.klKho, doAm: r.doAm, doKho: r.doKho, sha256: h0 } };
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf([ph]));
    // sao lưu: bản phản chiếu + manifest SHA-256 trùng băm nguồn
    const bak = st.dailyBackup(true); assert.ok(bak); assert.equal(st.lastBackup.pdfError, null);   // (lần lưu đầu đã phản chiếu file; lần này chỉ kiểm lại)
    const man = JSON.parse(fs.readFileSync(path.join(dir, 'backups', 'ChungThu.manifest.json'), 'utf8'));
    assert.equal(man.files['SYN-0001.pdf'].sha256, h0);
    assert.equal(sha(fs.readFileSync(path.join(dir, 'backups', 'ChungThu', 'SYN-0001.pdf'))), h0);
    // mất cả thư mục ChungThu → khôi phục từ bản phản chiếu: file giống từng byte, liên kết phiếu vẫn trỏ tới đúng file
    fs.rmSync(path.join(dir, 'ChungThu'), { recursive: true });
    assert.equal(PATHS.chungThuPath(dir, rel) && fs.existsSync(PATHS.chungThuPath(dir, rel)), false);
    st.restoreChungThu();
    const lai = PATHS.chungThuPath(dir, st.load().phieu[0].chungThuFile);
    assert.ok(lai && fs.existsSync(lai)); assert.equal(sha(fs.readFileSync(lai)), h0);
    // metadata chứng thư đọc lại từ SQLite nguyên vẹn; chữ trong PDF đọc ra đúng số liệu metadata
    st.db.close();
    const st2 = new Store(dir); await st2.open('3.8.0'); const q = st2.load().phieu[0]; st2.db.close();
    assert.deepEqual(q.ct, ph.ct); assert.equal(q.thamChieu, ph.thamChieu); assert.equal(q.chungThuFile, rel);
    khop(E.parseChungThu(await pdfText(fs.readFileSync(lai))));
    // đường dẫn thoát thư mục không được coi là liên kết hợp lệ
    assert.equal(PATHS.chungThuPath(dir, 'ChungThu/../kho.sqlite'), null); assert.equal(PATHS.chungThuPath(dir, '../x.pdf'), null);
    // bản phản chiếu bị sửa (sai băm) nhưng file nguồn còn: lần sao lưu sau tự sửa bản phản chiếu theo nguồn
    const st3 = new Store(dir); await st3.open('3.8.0');
    fs.writeFileSync(path.join(dir, 'backups', 'ChungThu', 'SYN-0001.pdf'), 'HONG');
    st3.dailyBackup(true);
    assert.equal(sha(fs.readFileSync(path.join(dir, 'backups', 'ChungThu', 'SYN-0001.pdf'))), h0, 'bản phản chiếu được cập nhật lại đúng nguồn');
    // bản phản chiếu sai băm VÀ file nguồn đã mất: KHÔNG được chép bản hỏng về thành chứng thư (báo bad, không tạo file)
    fs.writeFileSync(path.join(dir, 'backups', 'ChungThu', 'SYN-0001.pdf'), 'HONG');
    fs.rmSync(path.join(dir, 'ChungThu'), { recursive: true });
    assert.equal(st3.restoreChungThu(), 0);
    assert.deepEqual(st3.lastChungThuRestore.bad, ['SYN-0001.pdf']);
    assert.equal(fs.existsSync(path.join(dir, 'ChungThu', 'SYN-0001.pdf')), false);
    // dựng lại file nguồn rồi tạo gói đầy đủ .zip: băm từng tệp theo manifest; máy mới giải gói ra file giống hệt
    fs.mkdirSync(path.join(dir, 'ChungThu'), { recursive: true }); fs.writeFileSync(path.join(dir, rel), pdf);
    const g = SL.taoGoi(dir, st3.load(), '3.8.0'); const o = SL.moGoi(g.buffer); assert.ok(o.ok, o.problems.join());
    assert.equal(o.manifest.files.find(f => f.path === rel).sha256, h0);
    const dir2 = H.tmpDir('kho10b-'); try {
      const s2 = new Store(dir2); await s2.open('3.8.0'); const res = SL.apDungGoi(o, dir2); assert.equal(res.chungThu, 1);
      assert.equal(sha(fs.readFileSync(path.join(dir2, rel))), h0); s2.db.close();
    } finally { H.rmDir(dir2); }
    st3.db.close();
  } finally { H.rmDir(dir); }
});

crit('KHO-11', 'OCR chứng thư: ảnh scan tổng hợp → tesseract (offline) → bóc tách đúng so với expected; chữ rác không bị coi là chứng thư; chọn hướng xoay bằng điểm từ khóa', async () => {
  after(() => OCR.shutdown());
  const buf = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'kho-synth', 'chung_thu_synth.png'));
  const o = await OCR.ocrImage(buf);
  assert.ok(OCR.score(o.text) >= 6, 'ảnh thẳng được nhận là chứng thư: score ' + OCR.score(o.text));
  assert.ok(o.conf >= 60, 'độ tin cậy ' + o.conf);
  khop(E.parseChungThu(o.text));
  // ảnh xoay 90° cho điểm thấp hơn hẳn → ocrPdf sẽ chọn hướng thẳng
  const xoay = await OCR.ocrImage(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'kho-synth', 'chung_thu_synth_xoay90.png')));
  assert.ok(OCR.score(xoay.text) < OCR.score(o.text), `xoay ${OCR.score(xoay.text)} < thẳng ${OCR.score(o.text)}`);
  // không phải chứng thư
  assert.equal(OCR.score(''), 0); assert.equal(OCR.score('Hóa đơn bán hàng số 123'), 0);
  // chữ nhận dạng lỗi (mô phỏng OCR sai): không khẳng định số liệu bịa
  const loi = E.parseChungThu('Kh6i IU\'Q\'ng : ??? TAN TU\'Ol\nTen tau : MV SYNTH 77');
  assert.equal(loi.ok, false); assert.equal(loi.doKho, null); assert.equal(loi.tau, 'MV SYNTH 77');
});

crit('KHO-12', 'PDF text: PDF tổng hợp (cả trang xoay 90°) → đúng số liệu; không phải PDF thì lỗi; đọc PDF không ghi dữ liệu; IPC đọc chứng thư chỉ trả văn bản + token, việc điền vào phiếu chỉ khi bấm xác nhận', async () => {
  const pdf = H.miniPdf(CT.lines);
  khop(E.parseChungThu(await pdfText(pdf)));
  // trang xoay 90° (chứng thư thật hay bị xoay) vẫn ghép đúng dòng
  const xoay = Buffer.from(pdf.toString('latin1').replace('/MediaBox', '/Rotate 90 /MediaBox'), 'latin1');
  const t = await pdfText(xoay); assert.match(t, /8\.000,00 TAN TUOI/);
  await assert.rejects(pdfText(Buffer.from('không phải pdf')));
  // đọc PDF + bóc tách không ghi vào dữ liệu
  const dir = H.tmpDir('kho12-');
  try {
    const st = new Store(dir); await st.open('3.8.0'); st.save(H.stateOf([{ id: 'p', loai: 'TT', ngay: '2026-10-01', ky: '102026', dot: 'L1', hinhThuc: 'NK', kho: 'K1', mt: 1, doKho: 0.5, bdmt: 0.5, bdmtTay: true, trangThai: 'THUC_TE', deleted: false }]));
    const truoc = sha(fs.readFileSync(path.join(dir, 'kho.sqlite'))), ds = fs.readdirSync(dir).sort();
    E.parseChungThu(await pdfText(pdf));
    assert.equal(sha(fs.readFileSync(path.join(dir, 'kho.sqlite'))), truoc); assert.deepEqual(fs.readdirSync(dir).sort(), ds);
    assert.equal(st.load().phieu.length, 1); st.db.close();
  } finally { H.rmDir(dir); }
  // IPC ct:readText (src/main.js): chỉ đọc + trả { name, text, token }, không ghi DB / không chép file vào ChungThu
  const main = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'main.js'), 'utf8');
  const i = main.indexOf("ipcMain.handle('ct:readText'"), j = main.indexOf("ipcMain.handle('ct:open'", i);
  assert.ok(i > 0 && j > i);
  const h = main.slice(i, j);
  assert.match(h, /return \{ name: path\.basename\(src\), text, ocr, ocrInfo, token \}/);
  for (const ghi of ['ctCopyIn(', 'writeFileSync', 'copyFileSync', 'store.save', 'store.applyDelta', 'appendAudit']) assert.ok(!h.includes(ghi), 'ct:readText không được gọi ' + ghi);
  // phía giao diện: bóc tách chỉ hiển thị; điền vào phiếu (p.ct = …) nằm trong nút xác nhận #e_ctt_apply
  const a = app.indexOf("d.querySelector('#e_ctt_doc').onclick"), b = app.indexOf("kq.querySelector('#e_ctt_apply').onclick", a), c = app.indexOf("toast(did.length", b);
  assert.ok(a > 0 && b > a && c > b);
  assert.ok(!app.slice(a, b).includes('p.ct = '), 'bóc tách không tự ghi p.ct trước khi xác nhận');
  assert.ok(app.slice(b, c).includes('p.ct = '));
  assert.match(app.slice(b, c + 200), /bấm Lưu để ghi/);
});
