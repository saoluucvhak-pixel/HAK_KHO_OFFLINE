// tests/cong-thuc-va-dong-lo-giao-dien-3-8-5.test.js
// Phần còn lại sau 3.8.4: phân loại kho nhà máy / kho cảng theo cấu hình (dòng chảy hàng hóa), chặn hoàn tất đóng lô khi lô kế tiếp
// đã đóng / chờ duyệt đóng / lưu trữ, đối chiếu hai bản dữ liệu (E.diff), và đồng bộ giao diện: hàm định dạng chung, phím Enter
// trong hộp thoại, nhãn Xuất PDF, màu biểu đồ theo theme, lớp CSS dùng trong mẫu phải có trong CSS.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const E = require('../renderer-src/engine.js');

const ROOT = path.join(__dirname, '..');
const R = path.join(ROOT, 'renderer-src');
const SRC = require('../scripts/build-renderer.js').assembleApp(R).replace(/\r\n/g, '\n');
const SHELL = fs.readFileSync(path.join(R, 'shell.html'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, 'không tìm thấy ' + a); return SRC.slice(i, j); };
const P = o => Object.assign({ trangThai: 'THUC_TE', deleted: false, ky: '102026', dot: 'L1' }, o);

// ===== Dòng chảy hàng hóa =====
test('[3.8.5] Dòng chảy hàng hóa: mã chuyển TT / TĐ mặc định, kho cảng theo kho trung chuyển, kho nhà máy theo cấu hình đứng trước đoán theo tên', () => {
  const ps = [
    P({ id: 'n1', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'HAKDN', mt: 300, doKho: 0.5, bdmt: 150 }),
    P({ id: 'a', loai: 'XK', ngay: '2026-10-02', hinhThuc: 'TT', kho: 'HAKDN', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 'b', loai: 'XK', ngay: '2026-10-03', hinhThuc: 'TĐ', kho: 'HAKDN', mt: 20, doKho: 0.5, bdmt: 10 }),
    P({ id: 'c', loai: 'XK', ngay: '2026-10-04', hinhThuc: 'TT', kho: 'TS', mt: 15, doKho: 0.5, bdmt: 7.5 }),
    P({ id: 'd', loai: 'XK', ngay: '2026-10-05', hinhThuc: 'TT', kho: 'HAKDN', mt: 40, doKho: 0.5, bdmt: 20 }),
    P({ id: 'd2', loai: 'TT', ngay: '2026-10-06', hinhThuc: 'TT', kho: 'HAKDN', mt: 40, doKho: 0.5, bdmt: 20, nguon: 'DAO', daoCua: 'd' }),
  ];
  const r = E.dongChayHangHoa(ps, [], {});
  assert.equal(r.summary.ttNhaMayDenCangMT, 120, 'TT và TĐ từ kho nhà máy là trung chuyển; chuyển giữa kho cảng TS và cặp phiếu đảo không tính');
  // kho trung chuyển đặt tên tùy ý (không khớp mẫu chữ TS/DQ/CANG) vẫn là kho cảng; kho nhà máy có chữ "DQ" vẫn là nhà máy
  const cfg = { khoNhaMay: 'NM_DQ', khoTrungChuyen: 'BEN_A' };
  const r2 = E.dongChayHangHoa([
    P({ id: 'x', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'NM_DQ', mt: 70, doKho: 0.5, bdmt: 35 }),
    P({ id: 'y', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'BEN_A', mt: 30, doKho: 0.5, bdmt: 15 }),
  ], [], { cfg });
  assert.equal(r2.summary.tonKhoNhaMayMT, 70);
  assert.equal(r2.summary.tonKhoCangMT, 30);
  // danh sách kho cảng từ danh mục (opt.khoCang) dùng khi chưa cấu hình kho xuất bán
  const r3 = E.dongChayHangHoa([P({ id: 'z', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'KHO_X', mt: 10, doKho: 0.5, bdmt: 5 })], [], { khoCang: ['KHO_X'] });
  assert.equal(r3.summary.tonKhoCangMT, 10);
});

// ===== Đóng lô =====
const loEnv = S => {
  const msgs = [], goi = [];
  const env = { S, E, toast: m => msgs.push(m), toastLong: m => msgs.push(m), toastAction: m => msgs.push(m), daKhoa: d => d <= (S.khoaDen || ''), dVN: x => x,
    snapshotUndo: () => goi.push('undo'), bump() {}, log() {}, save() {}, render() {}, moCaiDat() {}, DL: {}, syncDieuChinh: () => goi.push('sync'), syncHHPhieu() {},
    donCanDoiCu() {}, RP: () => E.resolve(S.phieu, [], E.DEFAULT_CFG).list, f2: x => String(x), curUser: () => 'u', nowStr: () => '', uid: x => x + S.phieu.length, modal() {}, esc: x => x };
  const code = 'let resolvedCache = null, issuesCache = null, dataVer = 0;\n' + cut('const loOf =', '\n') + '\n' + cut('const loDong =', '\n') + '\n'
    + cut('const loSauDaChot =', '\n') + '\n' + cut('const loSauTrangThai =', '\n') + '\n' + cut('function tonLoDen(', '\nconst dlCanhSau') + '\n'
    + cut('function chanHoanTatLo(', "VIEWS['duyet']") + '\n' + cut('function moLaiLo(', '\n}\n') + '\n}\n' + cut('function tinhLaiKetQuaLo(', '\n}\n') + '\n}\n'
    + 'return { chanHoanTatLo, finalizeLo, moLaiLo, tinhLaiKetQuaLo };';
  return { f: new Function(...Object.keys(env), code)(...Object.values(env)), msgs, goi };
};
const loS = (sau, them) => ({ tieuHao: [], danhMuc: { kho: [{ ma: 'NM', active: true }], lo: [
  Object.assign({ ma: 'L1', trangThai: 'KIEM_KE', kiemKe: { ngay: '2026-10-31', loSau: 'L2', rows: [{ kho: 'NM', bd: 50, dk: 0.5 }] } }, them || {}),
  Object.assign({ ma: 'L2' }, sau) ] }, phieu: [P({ id: 'a', loai: 'TT', kho: 'NM', ngay: '2026-10-01', hinhThuc: 'MUON_QS', mt: 100, doKho: 0.5, bdmt: 50 })] });

test('[3.8.5] Hoàn tất đóng lô bị chặn khi lô kế tiếp đã đóng, đang chờ duyệt đóng (đã kiểm kê) hoặc đã lưu trữ: không thêm tồn đầu, lô giữ KIEM_KE', () => {
  for (const [sau, chu] of [[{ trangThai: 'DONG' }, /đã đóng/], [{ trangThai: 'KIEM_KE' }, /chờ duyệt đóng/], [{ trangThai: 'MO', luuTru: { file: 'a.kho' } }, /lưu trữ/]]) {
    const S = loS(sau), { f, msgs, goi } = loEnv(S);
    assert.equal(f.finalizeLo('L1'), false);
    assert.equal(S.danhMuc.lo[0].trangThai, 'KIEM_KE', 'lô chưa chuyển sang đã đóng');
    assert.ok(!S.phieu.some(p => p.nguon === 'TON_DAU'), 'không ghi phiếu tồn đầu vào lô sau');
    assert.deepEqual(goi, []);
    assert.equal(msgs.length, 1); assert.match(msgs[0], /lô kế tiếp L2/); assert.match(msgs[0], chu);
  }
  // ngày kiểm kê thuộc kỳ đã khóa sổ: cũng chặn
  { const S = Object.assign(loS({ trangThai: 'MO' }), { khoaDen: '2026-10-31' }), { f, msgs } = loEnv(S); assert.equal(f.finalizeLo('L1'), false); assert.match(msgs[0], /khóa sổ/); }
  // lô kế tiếp đang mở: hoàn tất bình thường
  { const S = loS({ trangThai: 'MO' }), { f } = loEnv(S); f.finalizeLo('L1'); assert.equal(S.danhMuc.lo[0].trangThai, 'DONG'); assert.ok(S.phieu.some(p => p.nguon === 'TON_DAU' && p.dot === 'L2')); }
  // ba lối vào hoàn tất đều kiểm tra trước khi ghi: nút Hoàn tất ở Đóng lô, duyệt phiếu kết quả lô
  assert.ok(cut("const fin = $('#dl_fin')", "const go = $('#dl_go')").includes('chanHoanTatLo(loOf(DL.lo))'));
  const duyet = cut("document.querySelectorAll('[data-ok]')", "document.querySelectorAll('[data-back]')");
  assert.ok(duyet.indexOf('chanHoanTatLo(lo)') >= 0 && duyet.indexOf('chanHoanTatLo(lo)') < duyet.indexOf('snapshotUndo()'), 'duyệt phiếu kết quả lô chặn trước khi đổi trạng thái');
});

test('[3.8.5] Mở lại lô / tính lại kết quả lô bị chặn cả khi lô kế tiếp đang chờ duyệt đóng (KIEM_KE)', () => {
  const S = loS({ trangThai: 'KIEM_KE' }, { trangThai: 'DONG' }), { f, msgs, goi } = loEnv(S);
  f.moLaiLo('L1', 'sửa phiếu'); f.tinhLaiKetQuaLo('L1', 'sửa phiếu');
  assert.deepEqual(goi, [], 'không lưu hoàn tác, không đồng bộ');
  assert.equal(msgs.length, 2); msgs.forEach(m => assert.match(m, /lô kế tiếp L2 \(?.*chờ duyệt đóng/));
  assert.equal(S.danhMuc.lo[0].trangThai, 'DONG');
});

// ===== Đối chiếu hai bản dữ liệu =====
test('[3.8.5] E.diff: nhận ra phiếu giống hệt, sửa số, tách phiếu, xóa, thêm và đổi tỷ lệ tiêu hao; tổng ảnh hưởng khớp chênh lệch tổng', () => {
  const A = { ten: 'A', tieuHao: [{ thang: '102026', dot: 'L1', tyLe: 0.01 }], phieu: [
    P({ id: 'g', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 's', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 60, doKho: 0.5, bdmt: 30 }),
    P({ id: 'u', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K2', mt: 10, doKho: 0.5, bdmt: 5 }),
    P({ id: 'x', loai: 'XK', ngay: '2026-10-04', hinhThuc: 'XB', kho: 'K', mt: 25, doKho: 0.5, bdmt: 12.5, doKhoTheo: 'TAY', bdmtTay: true }),
  ] };
  const B = { ten: 'B', tieuHao: [{ thang: '102026', dot: 'L1', tyLe: 0.02 }], phieu: [
    P({ id: 'g', loai: 'TT', ngay: '2026-10-01', hinhThuc: 'MUON_QS', kho: 'K', mt: 100, doKho: 0.5, bdmt: 50 }),
    P({ id: 's1', loai: 'TT', ngay: '2026-10-02', hinhThuc: 'MUON_QS', kho: 'K', mt: 25, doKho: 0.5, bdmt: 12.5 }),
    P({ id: 's2', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K', mt: 35, doKho: 0.5, bdmt: 17.5 }),
    P({ id: 'u', loai: 'TT', ngay: '2026-10-03', hinhThuc: 'MUON_QS', kho: 'K2', mt: 10.02, doKho: 0.5, bdmt: 5.01 }),
    P({ id: 'n', loai: 'TT', ngay: '2026-10-09', hinhThuc: 'MUON_KH', kho: 'K3', mt: 8, doKho: 0.4, bdmt: 3.2 }),
  ] };
  const r = E.diff(A, B, {});
  const loai = r.changes.map(c => c.type).sort();
  assert.equal(r.same, 1, 'phiếu g giống hệt');
  assert.deepEqual(loai, ['SUA_SO', 'TACH_SUA', 'THEM', 'XOA'].sort());
  assert.equal(r.changes.find(c => c.type === 'XOA').a[0].id, 'x');
  assert.equal(r.changes.find(c => c.type === 'THEM').b[0].id, 'n');
  assert.deepEqual(r.changes.find(c => c.type === 'TACH_SUA').b.map(p => p.id).sort(), ['s1', 's2']);
  assert.ok(r.khop, 'tổng ảnh hưởng các thay đổi bằng chênh lệch tổng hai bản');
  assert.deepEqual(r.thChanges, [{ key: '102026|L1', a: 0.01, b: 0.02 }]);
  // bản giống hệt nhau: không có thay đổi
  const r0 = E.diff(A, A, {});
  assert.equal(r0.changes.length, 0); assert.equal(r0.same, A.phieu.length); assert.ok(r0.khop);
});

// ===== Giao diện =====
test('[3.8.5] Hàm định dạng chung: tấn 2 số lẻ, kg số nguyên, % 1 số lẻ, dung lượng tệp; ô trống hiện "—"', () => {
  const code = ['const laSo =', 'const fmtTan =', 'const fmtKg =', 'const fmtPct =', 'const cssPct =', 'const fmtSize ='].map(k => cut(k, '\n')).join('\n');
  const f = new Function('E', code + '\nreturn { fmtTan, fmtKg, fmtPct, cssPct, fmtSize };')(E);
  assert.equal(f.fmtTan(1234.567), E.fmt(1234.567, 2));
  assert.equal(f.fmtTan(1234.567), '1.234,57');
  assert.equal(f.fmtKg(1234.4), '1.234');
  assert.equal(f.fmtPct(45.123), '45,1%');
  assert.equal(f.fmtPct(45.123, 2), '45,12%');
  assert.equal(f.fmtSize(500), '500 B');
  assert.equal(f.fmtSize(2048), '2,0 KB');
  assert.equal(f.fmtSize(5 * 1048576), '5,0 MB');
  for (const v of [null, undefined, '', 'abc', NaN]) { assert.equal(f.fmtTan(v), '—'); assert.equal(f.fmtKg(v), '—'); assert.equal(f.fmtPct(v), '—'); }
  assert.equal(f.cssPct(150), '100.0%'); assert.equal(f.cssPct(-3), '0.0%'); assert.equal(f.cssPct(12.34), '12.3%');
  // Báo cáo cân hàng, đối chiếu, sao lưu dùng hàm chung (không tự định dạng trong mẫu)
  const bcc = fs.readFileSync(path.join(R, 'modules/view-bc-can-hang.js'), 'utf8');
  assert.ok(!/toLocaleString|toFixed/.test(bcc), 'Báo cáo cân hàng không còn toLocaleString / toFixed');
  assert.ok(/fmtTan\(/.test(bcc) && /fmtKg\(/.test(bcc) && /fmtPct\(/.test(bcc));
  assert.ok(!/toFixed\(2\) \+ '%'/.test(fs.readFileSync(path.join(R, 'modules/view-doi-chieu.js'), 'utf8')));
  for (const m of ['export-du-lieu', 'luu-tru', 'phieu-can-nhap']) assert.ok(fs.readFileSync(path.join(R, `modules/${m}.js`), 'utf8').includes('fmtSize('), m);
});

// Hộp thoại giả lập tối thiểu cho modal(): đủ để chạy nút và phím Enter mà không cần trình duyệt.
function moModal(buttons) {
  const mk = tag => ({ tagName: tag, dataset: {}, style: {}, className: '', textContent: '', disabled: false, children: [], appendChild(c) { this.children.push(c); }, click() { return this.onclick && this.onclick(); } });
  const ft = mk('FOOTER');
  ft.querySelectorAll = sel => (sel === 'button.pri' ? ft.children.filter(b => /\bpri\b/.test(b.className)) : []);
  const d = mk('DIALOG');
  Object.assign(d, { open: false, showModal() { this.open = true; }, close() { this.open = false; if (this.onclose) this.onclose(); }, set innerHTML(v) {}, querySelector: s => (s === 'footer' ? ft : null) });
  const doc = { createElement: mk };
  const env = { $: s => (s === '#dlg' ? d : { appendChild() {} }), document: doc, esc: x => x };
  const fn = new Function(...Object.keys(env), cut('function modal(', '// Dòng "chưa có dữ liệu"') + '\nreturn modal;')(...Object.values(env));
  fn('Hộp thử', '<input>', buttons);
  return d;
}
const phim = (d, target, them) => { let chan = false; d.onkeydown(Object.assign({ key: 'Enter', target, preventDefault() { chan = true; } }, them || {})); return chan; };
const o = (tag, ex) => Object.assign({ tagName: tag, type: 'text', closest: () => null, hasAttribute: () => false, isContentEditable: false }, ex || {});

test('[3.8.5] Hộp thoại: Enter bấm nút chính khi con trỏ ở ô nhập; bỏ qua ở textarea, nút, ô gợi ý, khi đang gõ dấu, hoặc hộp có hai nút chính', async () => {
  let goi = 0;
  const d = moModal([{ label: 'Hủy' }, { label: 'Ghi', cls: 'pri', fn: () => { goi++; } }]);
  assert.equal(typeof d.onkeydown, 'function');
  assert.equal(phim(d, o('INPUT')), true); await new Promise(r => setImmediate(r));
  assert.equal(goi, 1, 'Enter ở ô nhập = bấm Ghi');
  assert.equal(phim(d, o('SELECT')), true); await new Promise(r => setImmediate(r));
  assert.equal(goi, 2, 'Enter ở ô chọn = bấm Ghi');
  const bo = [o('TEXTAREA'), o('BUTTON'), o('A'), o('INPUT', { hasAttribute: a => a === 'list' }), o('INPUT', { type: 'checkbox' }), o('INPUT', { closest: s => (s === '[data-no-enter]' ? {} : null) }), o('DIV', { isContentEditable: true })];
  for (const t of bo) assert.equal(phim(d, t), false, t.tagName);
  assert.equal(phim(d, o('INPUT'), { isComposing: true }), false, 'đang gõ dấu tiếng Việt');
  assert.equal(phim(d, o('INPUT'), { keyCode: 229 }), false);
  assert.equal(phim(d, o('INPUT'), { defaultPrevented: true }), false, 'ô tự xử lý Enter');
  assert.equal(phim(d, o('INPUT'), { shiftKey: true }), false);
  assert.equal(phim(d, o('INPUT'), { key: 'a' }), false);
  await new Promise(r => setImmediate(r));
  assert.equal(goi, 2);
  // hai nút chính: không đoán
  let g2 = 0; const d2 = moModal([{ label: 'A', cls: 'pri', fn: () => { g2++; } }, { label: 'B', cls: 'pri', fn: () => { g2++; } }]);
  assert.equal(phim(d2, o('INPUT')), false); assert.equal(g2, 0);
  // nút chính đang tắt
  let g3 = 0; const d3 = moModal([{ label: 'Ghi', cls: 'pri', disabled: true, fn: () => { g3++; } }]);
  assert.equal(phim(d3, o('INPUT')), false); assert.equal(g3, 0);
});

test('[3.8.5] Nhãn nút xuất PDF thống nhất "Xuất PDF"; nút in ra máy in giữ "In…"', () => {
  const nguon = [SHELL, ...fs.readdirSync(path.join(R, 'modules')).map(f => fs.readFileSync(path.join(R, 'modules', f), 'utf8'))].join('\n');
  assert.ok(!/>(?:🖨️\s*)?In \/ PDF</.test(nguon), 'còn nút "In / PDF"');
  assert.ok(!/(>|label: '|\[`)Lưu PDF/.test(nguon), 'còn nút "Lưu PDF"');
  assert.ok(!/🖨️/.test(nguon), 'còn biểu tượng in trong nhãn');
  for (const id of ['ss_in', 'tk_in', 'pv_print', 'nk_in', 'bpdf']) assert.match(nguon, new RegExp(`id="${id}"[^>]*>Xuất PDF<`), id);
  assert.match(nguon, /id="bcc_btn_print"[^>]*>In…</);
  assert.match(SHELL, /id="bPdf"[^>]*>Xuất PDF</);
});

test('[3.8.5] Màu biểu đồ và khối nghiệp vụ theo theme: đủ --series-1..8 ở nền sáng, tối và Kính; biểu đồ không ghi cứng mã màu', () => {
  const khoi = (sel) => { const i = SHELL.indexOf(sel + '{--series'); assert.ok(i >= 0, 'thiếu khối ' + sel); return SHELL.slice(i, SHELL.indexOf('}', i)); };
  const sang = khoi(':root'), toi = khoi(':root[data-theme="dark"]'), kinh = khoi('html[data-skin="suong"]:not([data-theme="dark"]),html[data-skin="luc"]:not([data-theme="dark"])');
  for (let i = 1; i <= 8; i++) assert.ok(sang.includes(`--series-${i}:`), 'nền sáng thiếu --series-' + i);
  for (let i = 2; i <= 8; i++) { assert.ok(toi.includes(`--series-${i}:`), 'nền tối thiếu --series-' + i); assert.ok(kinh.includes(`--series-${i}:`), 'Kính thiếu --series-' + i); }
  for (const b of ['--block-nhap', '--block-xuat', '--block-hh']) { assert.ok(sang.includes(b) && toi.includes(b) && kinh.includes(b), b); }
  const ssn = fs.readFileSync(path.join(R, 'modules/so-sanh-nam.js'), 'utf8'), nv = fs.readFileSync(path.join(R, 'modules/view-phieu-nghiep-vu.js'), 'utf8');
  assert.ok(ssn.includes('var(--series-${i})') && !/SSN_MAU = \[[^\]]*#[0-9a-f]{6}/i.test(ssn));
  assert.ok(!/mau: '#[0-9a-f]{6}'/i.test(nv), 'màu khối nghiệp vụ dùng biến theo theme');
  // giữ nguyên chính sách bảo mật nội dung (CSP) cho tới khi tách script / style ra tệp riêng
  assert.match(SHELL.split('\n').slice(0, 8).join('\n'), /Content-Security-Policy[^>]*'unsafe-inline'/);
});

test('[3.8.5] Lớp CSS dùng trong mẫu HTML đều có trong CSS (hoặc là móc chọn phần tử của mã)', () => {
  const tep = [path.join(R, 'app.js'), path.join(R, 'shell.html'), ...fs.readdirSync(path.join(R, 'modules')).filter(f => f !== 'webapp-source.js').map(f => path.join(R, 'modules', f))]
    .map(f => [path.basename(f), fs.readFileSync(f, 'utf8')]);
  const css = new Set();
  for (const [, s] of tep) for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) for (const c of m[1].replace(/url\([^)]*\)/g, '').matchAll(/\.([a-zA-Z_][\w-]*)/g)) css.add(c[1]);
  // phần mã ngoài thuộc tính class="" – nơi tìm móc chọn phần tử (querySelector('tr.nkr'), closest('.x'), classList…)
  const ma = tep.map(([, s]) => s.replace(/class="[^"]*"/g, '')).join('\n');
  const moc = c => new RegExp(`\\.${c.replace(/-/g, '\\-')}(?![\\w-])`).test(ma) || new RegExp(`classList\\.\\w+\\([^)]*['"]${c}['"]`).test(ma);
  const DANH_DAU = new Set(['nkk', 'khoi']); // lớp chỉ đánh dấu (đã ghi trong tài liệu rà soát), không cần kiểu dáng
  const thieu = [];
  for (const [ten, s] of tep) {
    for (const m of s.matchAll(/class="([^"]*)"/g)) {
      const v = m[1].replace(/'\s*\+[^+]*\+\s*'/g, ' ').replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, ' ');
      for (const c of v.split(/\s+/).filter(x => /^[a-zA-Z_][\w-]*$/.test(x))) if (!css.has(c) && !DANH_DAU.has(c) && !moc(c)) thieu.push(`${ten}: .${c}`);
    }
  }
  assert.deepEqual([...new Set(thieu)], [], 'lớp không có trong CSS: ' + [...new Set(thieu)].join(', '));
  // lớp tiện ích mới phải có định nghĩa
  for (const c of ['badge', 'grow', 'fs-125', 'mt-12', 'ta-c', 'o-chi-so', 'so-buoc', 'the-buoc', 'chu-giai', 'backup-status-widget']) assert.ok(css.has(c), c);
});

test('[3.8.5] Giảm style nội tuyến lặp lại ở 6 màn nhiều nhất (giữ dưới ngưỡng để không tăng trở lại)', () => {
  const tran = { 'view-mau-excel': 70, 'view-bc-can-hang': 39, 'view-phieu': 28, 'phieu-can-nhap': 37, 'view-tong-quan': 25, 'gui-bao-cao': 17 }; // trước 3.8.5: 100 / 57 / 56 / 46 / 35 / 24
  for (const [m, max] of Object.entries(tran)) {
    const n = (fs.readFileSync(path.join(R, `modules/${m}.js`), 'utf8').match(/style="/g) || []).length;
    assert.ok(n <= max, `${m}: ${n} thuộc tính style= (tối đa ${max})`);
  }
});
