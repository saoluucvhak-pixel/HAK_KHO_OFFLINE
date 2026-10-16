'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/paths');

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'khodam-paths-')); }

test('mặc định: userData/DuLieu khi không portable và chưa chọn thư mục', () => {
  const ud = tmpDir();
  assert.strictEqual(P.resolveDataDir({ userDataDir: ud }), path.join(ud, 'DuLieu'));
});

test('portable: cạnh file exe khi chưa chọn thư mục', () => {
  const ud = tmpDir(), pd = tmpDir();
  assert.strictEqual(P.resolveDataDir({ portableDir: pd, userDataDir: ud }), path.join(pd, 'KhoDamKeo_DuLieu'));
});

test('thư mục người dùng chọn được ưu tiên (cả khi portable)', () => {
  const ud = tmpDir(), pd = tmpDir(), chosen = path.join(tmpDir(), 'Dữ liệu HAK');
  P.writeSettings(ud, { duLieuDir: chosen });
  assert.strictEqual(P.resolveDataDir({ portableDir: pd, userDataDir: ud }), path.normalize(chosen));
});

test('đường dẫn cài đặt tương đối hoặc rỗng bị bỏ qua', () => {
  const ud = tmpDir();
  P.writeSettings(ud, { duLieuDir: 'thu-muc-tuong-doi' });
  assert.strictEqual(P.resolveDataDir({ userDataDir: ud }), path.join(ud, 'DuLieu'));
  P.writeSettings(ud, { duLieuDir: '   ' });
  assert.strictEqual(P.resolveDataDir({ userDataDir: ud }), path.join(ud, 'DuLieu'));
});

test('file cài đặt hỏng không làm app lỗi', () => {
  const ud = tmpDir();
  fs.writeFileSync(path.join(ud, P.SETTINGS_FILE), '{ không phải json', 'utf8');
  assert.deepStrictEqual(P.readSettings(ud), {});
  assert.strictEqual(P.resolveDataDir({ userDataDir: ud }), path.join(ud, 'DuLieu'));
});

test('chungThuPath chặn đường dẫn thoát thư mục', () => {
  const dd = path.join(tmpDir(), 'DuLieu');
  assert.ok(P.chungThuPath(dd, 'ChungThu/a.pdf').endsWith(path.join('ChungThu', 'a.pdf')));
  assert.strictEqual(P.chungThuPath(dd, '../../etc/passwd'), null);
  assert.strictEqual(P.chungThuPath(dd, 'ChungThu/../../x.pdf'), null);
  assert.strictEqual(P.chungThuPath(dd, '/abs/x.pdf'), null);
  assert.strictEqual(P.chungThuPath(dd, 123), null);
});

test('safeName bỏ thư mục và ký tự cấm', () => {
  assert.strictEqual(P.safeName('../../a:b*.pdf'), 'a_b_.pdf');
});
