'use strict';
// W01: chế độ cài (new/update/repair…) không được suy ra chỉ từ Registry InstallLocation. Kiểm tĩnh nội dung macro NSIS
// và (nếu có makensis) biên dịch -WX để bắt lỗi cú pháp. Hành vi chạy thật được kiểm trên Windows: scripts/test-windows-install-cases.ps1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

const NSH = path.join(__dirname, '..', 'build', 'hak-license.nsh');
const src = fs.readFileSync(NSH, 'utf8');
const init = src.slice(src.indexOf('!macro customInit'), src.indexOf('!macroend', src.indexOf('!macro customInit')));

test('customInit không đặt update chỉ vì Registry có InstallLocation', () => {
  const lines = init.split(/\r?\n/);
  // mọi chỗ đặt HakMode=update phải nằm trong nhánh đã kiểm hak-install-id.txt của thư mục trong Registry
  const idx = lines.findIndex(l => /StrCpy \$HakMode "update"/.test(l));
  assert.ok(idx > 0);
  const before = lines.slice(0, idx).join('\n');
  assert.match(before, /FileExists\} "\$R0\\hak-install-id\.txt"/);
  assert.match(before, /FileExists\} "\$R0\\\*\.\*"/, 'phải kiểm thư mục Registry còn tồn tại');
});

test('customInit phân biệt đủ các lý do và không xóa Registry hay dữ liệu', () => {
  for (const r of ['new', 'update', 'repair', 'stale-registry', 'interrupted']) assert.match(init, new RegExp('StrCpy \\$HakReason "' + r + '"'));
  assert.doesNotMatch(init, /Delete\b|RMDir|DeleteReg/, 'customInit chỉ đọc');
  assert.match(src, /hak-install-reason\.txt/);
  assert.match(src, /hak-install-version\.txt/);
});

test('customUnInstall dọn các tệp chẩn đoán mới cùng lúc với mã lần cài', () => {
  const un = src.slice(src.indexOf('!macro customUnInstall'));
  for (const f of ['hak-install-id.txt', 'hak-install-mode.txt', 'hak-install-reason.txt', 'hak-install-version.txt']) assert.ok(un.includes(f), f);
});

const hasNsis = spawnSync('makensis', ['-VERSION'], { encoding: 'utf8' });
test('biên dịch makensis -WX không cảnh báo', { skip: hasNsis.error ? 'không có makensis' : false }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nsh-'));
  const nsi = path.join(tmp, 't.nsi');
  fs.writeFileSync(nsi, `Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!define SHELL_CONTEXT HKCU
!define INSTALL_REGISTRY_KEY "Software\\Test\\Inst"
!define UNINSTALL_REGISTRY_KEY "Software\\Test\\Uninst"
!define VERSION "3.8.0"
!define BUILD_RESOURCES_DIR "${tmp.replace(/\\/g, '/')}/none"
!include "${NSH.replace(/\\/g, '/')}"
Name "t"
OutFile "${path.join(tmp, 't.exe').replace(/\\/g, '/')}"
InstallDir "$TEMP\\t"
!insertmacro customPageAfterChangeDir
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  !insertmacro customInit
FunctionEnd
Section
  !insertmacro customInstall
SectionEnd
`);
  try {
    const r = spawnSync('makensis', ['-WX', nsi], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
