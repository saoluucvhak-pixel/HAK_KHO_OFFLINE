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
    # Bản đóng gói luôn bắt buộc giấy phép HAK thật (khóa production): trên máy sạch không có giấy phép, cửa sổ đầu tiên hợp lệ là
    # màn kích hoạt (cổng cấp phép chạy sau khi dữ liệu đã được mở/sao lưu). Cả hai tiêu đề đều chứng minh app đã khởi động.
    do {
      Start-Sleep -Milliseconds 500
      $app.Refresh()
      if ($app.HasExited) { throw "Application exited before displaying its window: $($app.ExitCode)" }
    } until ($app.MainWindowTitle -match '^(Kho|K[ií]ch ho[aạ]t)' -or (Get-Date) -ge $deadline)
    if ($app.MainWindowTitle -notmatch '^(Kho|K[ií]ch ho[aạ]t)') { throw 'Warehouse application window did not appear' }
    Write-Host "Observed window for ${version}: $($app.MainWindowTitle)"
  } finally {
    if (-not $app.HasExited) {
      if ($app.CloseMainWindow()) { $null = $app.WaitForExit(20000) }
      if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
    }
  }
}

# TC-66: bản nâng cấp phải xuất phát từ bản PRODUCTION liền trước (bản phát hành chính thức cao nhất nhỏ hơn bản đang dựng),
# không dùng một bản cũ tùy ý. Tự tra từ danh sách Release; KHO_PREVIOUS_PRODUCTION (đặt trong CI) là mốc kỳ vọng để chặn trôi.
function Get-PreviousProduction($current) {
  $tags = @(gh api "repos/$env:GITHUB_REPOSITORY/releases" --paginate --jq '.[] | select(.draft == false and .prerelease == false) | .tag_name')
  $cur = [version]$current
  $candidates = @($tags | ForEach-Object { $_.TrimStart('v') } | Where-Object { $_ -match '^\d+\.\d+\.\d+$' -and ([version]$_) -lt $cur } |
    Sort-Object { [version]$_ } -Descending)
  if ($candidates.Count -eq 0) { throw "No production release older than $current was found" }
  $prev = $candidates[0]
  if ($env:KHO_PREVIOUS_PRODUCTION -and $env:KHO_PREVIOUS_PRODUCTION -ne $prev) {
    throw "Previous production mismatch: expected $($env:KHO_PREVIOUS_PRODUCTION) but the highest release below $current is $prev"
  }
  return $prev
}

# Runner CI: bắt đầu từ hồ sơ người dùng sạch (các bước trước, ví dụ ca Portable, có thể đã tạo hồ sơ)
if ($env:GITHUB_ACTIONS -eq 'true') { Remove-Item -Recurse -Force (Join-Path $env:APPDATA 'kho-dam-keo-hak') -ErrorAction SilentlyContinue }

$version = node -p "require('./package.json').version"
$previous = Get-PreviousProduction $version
Write-Host "TC-66: upgrading from production $previous to $version"
$old = Download-Setup $previous
$new = (Resolve-Path "dist/KhoDamKeoHAK-Setup-$version.exe").Path
$newSha = (Get-FileHash $new -Algorithm SHA256).Hash.ToLower()
$oldSha = (Get-FileHash $old -Algorithm SHA256).Hash.ToLower()
Write-Host "TC-66 Setup $previous SHA-256: $oldSha"
Write-Host "TC-66 Setup $version SHA-256: $newSha"
$sumsFile = Join-Path (Split-Path $new -Parent) 'SHA256SUMS.txt'
if (Test-Path $sumsFile) {
  $leaf = Split-Path $new -Leaf
  $rec = @(Get-Content $sumsFile | Where-Object { $_ -match ('^[0-9a-fA-F]{64}\s+\*?' + [regex]::Escape($leaf) + '$') })
  if ($rec.Count -ne 1 -or $rec[0].Substring(0, 64).ToLower() -ne $newSha) {
    throw "SHA-256 mismatch for $leaf against SHA256SUMS.txt"
  }
  Write-Host "TC-66 verified $leaf against SHA256SUMS.txt"
}

Open-App (Install-Setup $old) $previous

$profiles = @(Get-ChildItem $env:APPDATA -Directory | Where-Object {
  (Test-Path (Join-Path $_.FullName 'company_registry.json')) -or (Test-Path (Join-Path $_.FullName 'DuLieu/backups'))
})
if ($profiles.Count -ne 1) { throw "Could not identify the isolated warehouse profile (found $($profiles.Count))" }
$profileDir = $profiles[0].FullName
$env:KHO_PROFILE_DIR = $profileDir
$env:KHO_UPGRADE_PREV = $previous
$env:KHO_UPGRADE_NEW = $version

$preJson = @'
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { CompanyRegistry } = require('./src/company-registry');
const { Store } = require('./src/db');
(async () => {
  const profileDir = process.env.KHO_PROFILE_DIR;
  const regPath = path.join(profileDir, 'company_registry.json');
  assert.ok(fs.existsSync(regPath), 'company_registry.json phải tồn tại sau khi mở bản ' + process.env.KHO_UPGRADE_PREV);
  const reg = new CompanyRegistry(profileDir);
  const loaded = reg.load();
  const active = reg.getActive();
  assert.ok(active && active.dataDir, 'Phải xác định được activeCompany và dataDir từ company_registry.json');
  const store = new Store(active.dataDir);
  await store.open(process.env.KHO_UPGRADE_PREV);
  const beforeDbId = store.ensureDatabaseId(active.databaseId);
  const existing = store.load();
  const markerId = 'tc66-upgrade-marker-' + Date.now();
  const nextPhieu = (existing.phieu || []).filter(p => !String(p.id || '').startsWith('tc66-upgrade-marker-'));
  nextPhieu.push({ id: markerId, loai: 'TT', ngay: '2026-12-06', dot: 'L1', hinhThuc: 'MUA_TU_DO', kho: 'TEST', mt: 42.5, bdmt: 21.25, doKho: 50 });
  store.save(Object.assign({}, existing, { phieu: nextPhieu }), 'tc66-seed');
  const integrity = store.db.exec('PRAGMA integrity_check')[0]?.values?.[0]?.[0];
  assert.equal(integrity, 'ok');
  try { store.db.close(); } catch (_) {}
  console.log(JSON.stringify({
    profileDir,
    companyId: active.companyId,
    databaseId: beforeDbId,
    dataDir: active.dataDir,
    sqlitePath: path.join(active.dataDir, 'kho.sqlite'),
    markerId,
    phieuCount: nextPhieu.length
  }));
})().catch(error => { console.error(error); process.exitCode = 1; });
'@ | node
if ($LASTEXITCODE -ne 0) { throw 'Failed to seed TC-66 marker in active company SQLite' }
$preInfo = ($preJson | Select-Object -Last 1) | ConvertFrom-Json
$actualDataDir = $preInfo.dataDir
$env:KHO_TC66_DATA_DIR = $actualDataDir
$env:KHO_TC66_MARKER_ID = $preInfo.markerId
$env:KHO_TC66_DB_ID = $preInfo.databaseId
$env:KHO_TC66_PHIEU_COUNT = [string]$preInfo.phieuCount
Write-Host "TC-66 seeded marker=$($preInfo.markerId) company=$($preInfo.companyId) dbId=$($preInfo.databaseId) sqlite=$($preInfo.sqlitePath)"

Open-App (Install-Setup $new) $version
# Bộ cài ghi kiểu cài: nâng cấp im lặng đè lên bản đã cài phải là "update" (không phải "new")
$modeFile = Join-Path $install 'hak-install-mode.txt'
if (!(Test-Path $modeFile)) { throw 'Installer did not write hak-install-mode.txt' }
$mode = (Get-Content -Raw $modeFile).Trim()
if ($mode -ne 'update') { throw "Silent upgrade recorded install mode '$mode' instead of 'update'" }
Write-Host "Install mode after silent upgrade: $mode"

$backup = Join-Path $actualDataDir "backups/kho-truoc-app-$version.sqlite"
if (!(Test-Path $backup)) {
  Write-Host '--- chẩn đoán: cây thư mục dữ liệu và hồ sơ ---'
  Get-ChildItem -Recurse -Force $actualDataDir -ErrorAction SilentlyContinue | ForEach-Object { Write-Host ('DATA ' + $_.FullName.Substring($actualDataDir.Length) + ' ' + $_.Length) }
  Get-ChildItem -Recurse -Force $profileDir -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'sqlite|json|backup|kho' } | ForEach-Object { Write-Host ('PROFILE ' + $_.FullName.Substring($profileDir.Length) + ' ' + $_.Length) }
  $reg = Join-Path $profileDir 'company_registry.json'; if (Test-Path $reg) { Write-Host (Get-Content -Raw $reg) }
  throw "Upgrade safety backup was not created at $backup"
}
$env:KHO_TC66_BACKUP_PATH = $backup

@'
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const initSqlJs = require('sql.js');
const { CompanyRegistry } = require('./src/company-registry');
const { Store } = require('./src/db');

async function inspectSqlite(SQL, filePath, markerId) {
  assert.ok(fs.existsSync(filePath), 'Thiếu tệp SQLite: ' + filePath);
  const db = new SQL.Database(fs.readFileSync(filePath));
  try {
    const integrity = db.exec('PRAGMA integrity_check')[0]?.values?.[0]?.[0];
    assert.equal(integrity, 'ok', 'PRAGMA integrity_check failed for ' + filePath);
    const metaRows = db.exec("SELECT k, v FROM meta WHERE k='databaseId'");
    const dbId = metaRows[0]?.values?.[0]?.[1] || '';
    const phieuRows = db.exec('SELECT id, data FROM phieu');
    const allPhieu = (phieuRows[0]?.values || []).map(([id, raw]) => ({ id, ...JSON.parse(raw) }));
    const matches = allPhieu.filter(p => p.id === markerId);
    return { integrity, dbId, totalPhieu: allPhieu.length, markerMatches: matches };
  } finally {
    db.close();
  }
}

(async () => {
  const SQL = await initSqlJs();
  const profileDir = process.env.KHO_PROFILE_DIR;
  const dataDir = process.env.KHO_TC66_DATA_DIR;
  const backupPath = process.env.KHO_TC66_BACKUP_PATH;
  const markerId = process.env.KHO_TC66_MARKER_ID;
  const expectedDbId = process.env.KHO_TC66_DB_ID;
  const expectedCount = Number(process.env.KHO_TC66_PHIEU_COUNT);

  const reg = new CompanyRegistry(profileDir);
  reg.load();
  const activeAfter = reg.getActive();
  assert.ok(activeAfter, 'activeCompany phải còn sau nâng cấp');
  assert.equal(activeAfter.databaseId, expectedDbId, 'company_registry.json phải giữ nguyên databaseId');

  const livePath = path.join(dataDir, 'kho.sqlite');
  const live = await inspectSqlite(SQL, livePath, markerId);
  assert.equal(live.dbId, expectedDbId, 'kho.sqlite sau nâng cấp phải giữ nguyên databaseId');
  assert.equal(live.markerMatches.length, 1, 'Phiếu đánh dấu phải tồn tại đúng 1 lần trong kho.sqlite sau nâng cấp');
  assert.equal(live.markerMatches[0].mt, 42.5);
  assert.equal(live.totalPhieu, expectedCount, 'Dữ liệu gốc không mất, không nhân đôi');

  const bak = await inspectSqlite(SQL, backupPath, markerId);
  assert.equal(bak.dbId, expectedDbId, 'Bản sao lưu phải giữ nguyên databaseId');
  assert.equal(bak.markerMatches.length, 1, 'Phiếu đánh dấu phải tồn tại đúng 1 lần trong bản sao lưu mới');
  assert.equal(bak.markerMatches[0].mt, 42.5);
  assert.equal(bak.totalPhieu, expectedCount, 'Bản sao lưu phải chứa đúng toàn bộ dữ liệu gốc');

  // Xác minh bản sao lưu có thể mở và phục hồi đúng dữ liệu vào thư mục sạch
  const restoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc66-restore-'));
  try {
    fs.copyFileSync(backupPath, path.join(restoreDir, 'kho.sqlite'));
    const restored = new Store(restoreDir);
    await restored.open(process.env.KHO_UPGRADE_NEW);
    const loaded = restored.load();
    const restoredMarkers = (loaded.phieu || []).filter(p => p.id === markerId);
    assert.equal(restoredMarkers.length, 1, 'Phục hồi từ bản sao lưu phải đọc lại đúng phiếu đánh dấu');
    assert.equal(restored.ensureDatabaseId(), expectedDbId, 'Phục hồi từ bản sao lưu phải giữ đúng databaseId');
    try { restored.db.close(); } catch (_) {}
  } finally {
    fs.rmSync(restoreDir, { recursive: true, force: true });
  }

  console.log('TC-66 VERIFIED:', JSON.stringify({
    dataDir,
    livePath,
    backupPath,
    databaseId: expectedDbId,
    integrityLive: live.integrity,
    integrityBackup: bak.integrity,
    markerCountLive: live.markerMatches.length,
    markerCountBackup: bak.markerMatches.length,
    totalPhieu: live.totalPhieu,
    restoredOk: true
  }));
})().catch(error => { console.error(error); process.exitCode = 1; });
'@ | node
if ($LASTEXITCODE -ne 0) { throw 'TC-66 post-upgrade verification failed' }

$installed = Install-Setup $new
Open-App $installed $version
# Bản đóng gói bắt buộc giấy phép HAK thật nên luồng tài khoản chạy bằng Electron + mã nguồn (không bật cấp phép), hồ sơ tạm riêng.
$electron = './node_modules/electron/dist/electron.exe'
if (-not (Test-Path $electron)) { node ./node_modules/electron/install.js; if ($LASTEXITCODE -ne 0) { throw 'Could not obtain the Electron runtime' } }
node ./scripts/verify-windows-account.cjs (Resolve-Path $electron).Path (Get-Location).Path
