'use strict';
// Biên dịch build/hak-license.nsh bằng makensis -WX (cần makensis; chạy trong job Ubuntu của CI: npm run test:nsis). Không nằm trong npm test để không làm tăng số test bị bỏ qua trên Windows.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const NSH = path.join(__dirname, '..', 'build', 'hak-license.nsh');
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
