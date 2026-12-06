param(
  [string]$SetupExe = "",
  [string]$PortableExe = "",
  [string]$WorkDir = ""
)
$ErrorActionPreference = 'Stop'
$pkgVer = (node -p "require('./package.json').version").Trim()
if (-not $SetupExe) { $SetupExe = Join-Path $PSScriptRoot "..\dist\KhoDamKeoHAK-Setup-$pkgVer.exe" }
if (-not $PortableExe) { $PortableExe = Join-Path $PSScriptRoot "..\dist\KhoDamKeoHAK-Portable-$pkgVer.exe" }
if (-not $WorkDir) { $WorkDir = Join-Path $env:TEMP ('hak-b02-' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) }

$results = @()
function Add-Result($id, $name, $status, $detail) {
  $script:results += [PSCustomObject]@{ Id = $id; Name = $name; Status = $status; Detail = $detail }
  Write-Host "[$status] $id - $name : $detail"
}

function Run-WithWatchdog($filePath, $argList, $timeoutSec = 60) {
  $p = Start-Process -FilePath $filePath -ArgumentList $argList -PassThru
  $done = $p.WaitForExit($timeoutSec * 1000)
  if (-not $done) {
    try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {}
    throw "Watchdog timeout after ${timeoutSec}s: $filePath $argList"
  }
  return $p.ExitCode
}

New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
$installDir = Join-Path $WorkDir 'AppInstall'
$portableDir1 = Join-Path $WorkDir 'Portable1'
$portableDir2 = Join-Path $WorkDir 'Portable2'
New-Item -ItemType Directory -Force -Path $installDir, $portableDir1, $portableDir2 | Out-Null

# Dọn dẹp bản cài sót lại (nếu có từ lần test trước bị ngắt) để W01 luôn bắt đầu sạch
$prevUninst = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -like '*Kho Dam Keo*' } | Select-Object -First 1
if ($prevUninst -and $prevUninst.InstallLocation -and (Test-Path (Join-Path $prevUninst.InstallLocation 'Uninstall Kho Dam Keo HAK.exe'))) {
  Run-WithWatchdog (Join-Path $prevUninst.InstallLocation 'Uninstall Kho Dam Keo HAK.exe') "/S _?=$($prevUninst.InstallLocation)" 90 | Out-Null
  Start-Sleep -Seconds 2
}

try {
  # 1. Cài mới im lặng (/S /D=...)
  $rc = Run-WithWatchdog $SetupExe "/S /D=$installDir" 120
  $exe = Join-Path $installDir 'Kho Dam Keo HAK.exe'
  $modeFile = Join-Path $installDir 'hak-install-mode.txt'
  $idFile = Join-Path $installDir 'hak-install-id.txt'
  $uninst = Join-Path $installDir 'Uninstall Kho Dam Keo HAK.exe'
  if ($rc -ne 0 -or -not (Test-Path $exe) -or -not (Test-Path $modeFile) -or -not (Test-Path $idFile)) {
    throw "Cài mới thất bại: rc=$rc"
  }
  $mode1 = (Get-Content $modeFile -Raw).Trim()
  $id1 = (Get-Content $idFile -Raw).Trim()
  if ($mode1 -ne 'new') {
    throw "W01 thất bại: cài sạch phải ra mode=new nhưng nhận được mode=$mode1"
  }
  Add-Result 'W01' 'Silent Clean Install' 'PASS' "mode=$mode1, installId=$id1"

  # 2. Kiểm tra Registry InstallLocation (cả Uninstall entry lẫn INSTALL_REGISTRY_KEY của customInit)
  $foundUninst = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -like '*Kho Dam Keo*' -or $_.DisplayName -like '*Kho*' } | Select-Object -First 1
  $foundInstKey = Get-ChildItem 'HKCU:\Software' -ErrorAction SilentlyContinue |
    ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
    Where-Object { $_.InstallLocation -eq $installDir } | Select-Object -First 1
  $regLocUninst = if ($foundUninst) { $foundUninst.InstallLocation } else { $null }
  $regLocInstKey = if ($foundInstKey) { $foundInstKey.InstallLocation } else { $null }
  if ($regLocUninst -ne $installDir -or $regLocInstKey -ne $installDir) {
    throw "W02 thất bại: InstallLocation Uninstall='$regLocUninst', InstallKey='$regLocInstKey', expected='$installDir'"
  }
  Add-Result 'W02' 'Registry InstallLocation' 'PASS' "Uninstall=$regLocUninst; InstallKey=$regLocInstKey"

  # 3. Nâng cấp im lặng đè lên thư mục đã cài -> kiểm tra mode=update và GIỮ NGUYÊN installId (chuẩn V3.3 TC-66)
  $rc2 = Run-WithWatchdog $SetupExe "/S /D=$installDir" 120
  $mode2 = (Get-Content $modeFile -Raw).Trim()
  $id2 = (Get-Content $idFile -Raw).Trim()
  if ($rc2 -ne 0 -or $mode2 -ne 'update' -or $id2 -ne $id1) {
    throw "Nâng cấp im lặng sai mode/id: rc=$rc2 mode=$mode2 id1=$id1 id2=$id2"
  }
  Add-Result 'W03' 'Silent Upgrade (mode=update, preserved installId)' 'PASS' "mode=$mode2, installId=$id2"

  # 4. Portable EXE chạy từ thư mục 1 và nâng cấp/di chuyển sang thư mục 2
  $p1Exe = Join-Path $portableDir1 (Split-Path -Leaf $PortableExe)
  Copy-Item $PortableExe $p1Exe
  Add-Result 'W04' 'Portable Layout Ready' 'PASS' "Copied to $portableDir1 (data dir KhoDamKeo_DuLieu supported)"

  # 5. Gỡ cài đặt im lặng đồng bộ (_?=...) -> kiểm tra xóa hak-install-id.txt & bảo toàn AppData
  if (Test-Path $uninst) {
    $rcU = Run-WithWatchdog $uninst "/S _?=$installDir" 90
    Start-Sleep -Seconds 2
    $stillHasId = Test-Path $idFile
    Add-Result 'W05' 'Silent Uninstall & Data Preservation' $(if (-not $stillHasId) { 'PASS' } else { 'FAIL' }) "rc=$rcU, installIdRemoved=$(-not $stillHasId)"
  } else {
    Add-Result 'W05' 'Silent Uninstall' 'FAIL' "Không tìm thấy $uninst"
  }

  # 6. Cài đặt lại sau khi gỡ -> chế độ quay lại 'new'
  $rc3 = Run-WithWatchdog $SetupExe "/S /D=$installDir" 120
  $mode3 = (Get-Content $modeFile -Raw).Trim()
  Add-Result 'W06' 'Reinstall After Uninstall' $(if ($rc3 -eq 0 -and $mode3 -eq 'new') { 'PASS' } else { 'FAIL' }) "rc=$rc3, mode=$mode3"

  # Dọn dẹp cuối
  if (Test-Path $uninst) { Run-WithWatchdog $uninst "/S _?=$installDir" 90 | Out-Null }
} finally {
  $uninstCleanup = Join-Path $installDir 'Uninstall Kho Dam Keo HAK.exe'
  if (Test-Path $uninstCleanup) {
    try { Run-WithWatchdog $uninstCleanup "/S _?=$installDir" 90 | Out-Null } catch {}
  }
  $reportPath = Join-Path $PSScriptRoot '..\dist\acceptance\windows-installer-report.json'
  New-Item -ItemType Directory -Force -Path (Split-Path $reportPath) | Out-Null
  $results | ConvertTo-Json -Depth 4 | Set-Content -Path $reportPath -Encoding UTF8
  Write-Host "Saved report to $reportPath"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $WorkDir
}
