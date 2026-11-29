$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$source = Join-Path $env:RUNNER_TEMP 'kho-installers'
$install = Join-Path $env:RUNNER_TEMP 'kho-installed'
$data = Join-Path $env:RUNNER_TEMP 'kho-test-data'
$env:KHO_ACCEPTANCE_DATA = $data

function Download-Setup($version) {
  $folder = Join-Path $source $version
  $name = "KhoDamKeoHAK-Setup-$version.exe"
  gh release download "v$version" --repo $env:GITHUB_REPOSITORY --dir $folder --pattern $name --pattern SHA256SUMS.txt
  $file = Join-Path $folder $name
  $record = @(Get-Content (Join-Path $folder 'SHA256SUMS.txt') | Where-Object { $_ -match ('^[0-9a-fA-F]{64}\s+\*?' + [regex]::Escape($name) + '$') })
  if ($record.Count -ne 1 -or (Get-FileHash $file -Algorithm SHA256).Hash -ne $record[0].Substring(0, 64)) {
    throw "SHA-256 mismatch for $name"
  }
  return $file
}

function Install-Setup($file) {
  $setup = Start-Process -FilePath $file -ArgumentList "/S /D=$install" -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "Setup failed with exit code $($setup.ExitCode)" }
  $exe = @(Get-ChildItem -LiteralPath $install -Filter '*.exe' | Where-Object { $_.Name -notmatch '^Uninstall' })
  if ($exe.Count -ne 1) { throw 'Could not identify the installed application executable' }
  return $exe[0]
}

function Open-App($exe, $version) {
  if ($exe.VersionInfo.ProductVersion -notmatch ('^' + [regex]::Escape($version) + '(\D|$)')) {
    throw "Unexpected installed version: $($exe.VersionInfo.ProductVersion)"
  }
  $app = Start-Process -FilePath $exe.FullName -PassThru
  try {
    $deadline = (Get-Date).AddSeconds(45)
    do {
      Start-Sleep -Milliseconds 500
      $app.Refresh()
      if ($app.HasExited) { throw "Application exited before displaying its window: $($app.ExitCode)" }
    } until ($app.MainWindowTitle -match '^Kho' -or (Get-Date) -ge $deadline)
    if ($app.MainWindowTitle -notmatch '^Kho') { throw 'Warehouse application window did not appear' }
    Write-Host "Observed window for $version"
  } finally {
    if (-not $app.HasExited) {
      if ($app.CloseMainWindow()) { $null = $app.WaitForExit(20000) }
      if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
    }
  }
}

$previous = '3.3.0'
$version = node -p "require('./package.json').version"
$old = Download-Setup $previous
$new = (Resolve-Path "dist/KhoDamKeoHAK-Setup-$version.exe").Path

Open-App (Install-Setup $old) $previous

$settings = @(Get-ChildItem $env:APPDATA -Directory | Where-Object {
  Test-Path (Join-Path $_.FullName 'DuLieu/backups')
})
if ($settings.Count -ne 1) { throw 'Could not identify the isolated warehouse profile' }
$settingsFile = Join-Path $settings[0].FullName 'cai_dat_may.json'
@{ duLieuDir = $data } | ConvertTo-Json | Set-Content -Encoding utf8NoBOM $settingsFile
@'
const { Store } = require('./src/db');
(async () => {
  const store = new Store(process.env.KHO_ACCEPTANCE_DATA);
  await store.open();
  store.save({ phieu: [{ id: 'smoke-warehouse', loai: 'TT', ngay: '2026-11-20', kho: 'TEST', mt: 42 }] });
})().catch(error => { console.error(error); process.exitCode = 1; });
'@ | node

Open-App (Install-Setup $new) $version
# Bộ cài ghi kiểu cài: nâng cấp im lặng đè lên bản đã cài phải là "update" (không phải "new")
$modeFile = Join-Path $install 'hak-install-mode.txt'
if (!(Test-Path $modeFile)) { throw 'Installer did not write hak-install-mode.txt' }
$mode = (Get-Content -Raw $modeFile).Trim()
if ($mode -ne 'update') { throw "Silent upgrade recorded install mode '$mode' instead of 'update'" }
Write-Host "Install mode after silent upgrade: $mode"
$backup = Join-Path $data "backups/kho-truoc-app-$version.sqlite"
if (!(Test-Path $backup)) { throw 'Upgrade safety backup was not created' }
@'
const { Store } = require('./src/db');
const assert = require('node:assert/strict');
(async () => {
  const store = new Store(process.env.KHO_ACCEPTANCE_DATA);
  await store.open();
  const rows = store.load().phieu;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'smoke-warehouse');
  assert.equal(rows[0].mt, 42);
  console.log('Synthetic warehouse data retained after upgrade');
})().catch(error => { console.error(error); process.exitCode = 1; });
'@ | node

Remove-Item $settingsFile
$installed = Install-Setup $new
Open-App $installed $version
# Bản đóng gói bắt buộc giấy phép HAK thật nên luồng tài khoản chạy bằng Electron + mã nguồn (không bật cấp phép), hồ sơ tạm riêng.
$electron = './node_modules/electron/dist/electron.exe'
if (-not (Test-Path $electron)) { node ./node_modules/electron/install.js; if ($LASTEXITCODE -ne 0) { throw 'Could not obtain the Electron runtime' } }
node ./scripts/verify-windows-account.cjs (Resolve-Path $electron).Path (Get-Location).Path
