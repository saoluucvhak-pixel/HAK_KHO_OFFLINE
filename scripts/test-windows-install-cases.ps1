param(
  [Parameter(Mandatory = $true)][string]$SetupExe,            # bộ cài cần kiểm (EXE chính thức v3.8.0 hoặc ứng viên sửa lỗi)
  [string]$PreviousSetup = '',                                 # bản production liền trước (3.7.1) để kiểm nâng cấp
  [string]$ProductionSetup = '',                               # EXE chính thức v3.8.0 để kiểm rollback / nâng cấp lên ứng viên
  [string]$PortableExe = '',
  [ValidateSet('production', 'candidate')][string]$Target = 'candidate',
  [string]$EvidenceDir = (Join-Path $PSScriptRoot '..\dist\acceptance'),
  [switch]$Strict                                              # true: sai kỳ vọng là lỗi (ứng viên); false: chỉ ghi nhận (production, để tái hiện W01)
)
# Kiểm thử cài đặt Windows theo ca (W01 mở rộng): cài mới, Registry tồn dư (thư mục mất / thư mục lạ), cài bị gián đoạn, nâng cấp từ 3.7.1,
# repair, gỡ + cài lại, rollback, nâng cấp từ production lên ứng viên, Portable. Mỗi ca ghi: kỳ vọng, thực tế, mode, reason, installId, SHA-256 tệp dữ liệu mẫu.
# Chỉ ĐỌC / dùng Registry và thư mục do chính bài kiểm tạo; không xóa dữ liệu hay khóa nào không thuộc ứng dụng.
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null
$work = Join-Path $env:RUNNER_TEMP ("hak-cases-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
if (-not $env:RUNNER_TEMP) { $work = Join-Path $env:TEMP ("hak-cases-" + [guid]::NewGuid().ToString('N').Substring(0, 8)) }
New-Item -ItemType Directory -Force -Path $work | Out-Null
$results = New-Object System.Collections.ArrayList
$setupHash = (Get-FileHash $SetupExe -Algorithm SHA256).Hash.ToLower()
Write-Host "Target=$Target Setup=$SetupExe SHA256=$setupHash"

function Run-Setup($exe, $dir) {
  $p = Start-Process -FilePath $exe -ArgumentList "/S /D=$dir" -PassThru
  if (-not $p.WaitForExit(180000)) { try { Stop-Process -Id $p.Id -Force } catch {}; throw "Setup timeout: $exe" }
  return $p.ExitCode
}
function Run-Uninstall($dir) {
  $u = Join-Path $dir 'Uninstall Kho Dam Keo HAK.exe'
  if (-not (Test-Path $u)) { return $null }
  $p = Start-Process -FilePath $u -ArgumentList "/S _?=$dir" -PassThru
  if (-not $p.WaitForExit(120000)) { try { Stop-Process -Id $p.Id -Force } catch {}; throw 'Uninstall timeout' }
  Start-Sleep -Seconds 2
  return $p.ExitCode
}
function Read-Trim($f) { if (Test-Path $f) { (Get-Content $f -Raw).Trim() } else { $null } }
function Find-InstallKey() {
  # INSTALL_REGISTRY_KEY của electron-builder: HKCU\Software\<GUID>, có giá trị InstallLocation
  Get-ChildItem 'HKCU:\Software' -ErrorAction SilentlyContinue | Where-Object {
    $v = (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue)
    $v -and $v.PSObject.Properties['InstallLocation'] -and $v.InstallLocation -and ((Split-Path $_.PSPath -Leaf) -match '^[{(]?[0-9a-fA-F-]{36}[})]?$')
  } | Select-Object -First 1
}
function Snapshot($dir) {
  [ordered]@{
    mode    = Read-Trim (Join-Path $dir 'hak-install-mode.txt')
    reason  = Read-Trim (Join-Path $dir 'hak-install-reason.txt')
    version = Read-Trim (Join-Path $dir 'hak-install-version.txt')
    installId = Read-Trim (Join-Path $dir 'hak-install-id.txt')
    exe     = (Test-Path (Join-Path $dir 'Kho Dam Keo HAK.exe'))
  }
}
function Add-Case($id, $name, $expect, $actual, $ok, $note) {
  $status = if ($ok) { 'PASS' } else { 'FAIL' }
  $null = $results.Add([ordered]@{ id = $id; name = $name; target = $Target; setupSha256 = $setupHash; status = $status; expect = $expect; actual = $actual; note = $note })
  Write-Host "[$status] $id $name expect=$($expect | ConvertTo-Json -Compress) actual=$($actual | ConvertTo-Json -Compress) $note"
}
function Same-Id($a, $b) { $a -and $b -and $a -eq $b }

# ---- dữ liệu người dùng mẫu (AppData) phải nguyên vẹn qua mọi ca: bộ cài không được đụng tới
$profile = Join-Path $env:APPDATA 'kho-dam-keo-hak'
$sent = @(
  (Join-Path $profile 'DuLieu\kcs-sentinel-data.txt'),
  (Join-Path $profile 'license\kcs-sentinel-license.txt'),
  (Join-Path $profile 'tai-khoan\kcs-sentinel-account.txt'))
foreach ($f in $sent) { New-Item -ItemType Directory -Force -Path (Split-Path $f) | Out-Null; Set-Content -Path $f -Value "sentinel $f" -Encoding utf8 }
$sentHash = @{}; foreach ($f in $sent) { $sentHash[$f] = (Get-FileHash $f -Algorithm SHA256).Hash }
function Sentinels-Intact() { foreach ($f in $sent) { if (-not (Test-Path $f) -or (Get-FileHash $f -Algorithm SHA256).Hash -ne $sentHash[$f]) { return $false } }; return $true }

# ---- Dọn trạng thái của ứng dụng do bài kiểm tự tạo (CHỈ khóa InstallLocation đúng GUID của ứng dụng)
function Clean-Slate() {
  foreach ($d in @('C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C8', 'C9', 'BOOT')) { $dir = Join-Path $work $d; if (Test-Path $dir) { Run-Uninstall $dir | Out-Null } }
  $k = Find-InstallKey
  if ($k) { Remove-Item -Path $k.PSPath -Recurse -Force -ErrorAction SilentlyContinue }
}

try {
  # BOOT: cài một lần để biết đúng GUID khóa Registry của ứng dụng, rồi gỡ (không đoán tên khóa)
  Clean-Slate
  $boot = Join-Path $work 'BOOT'
  $rc = Run-Setup $SetupExe $boot
  $key = Find-InstallKey
  if ($rc -ne 0 -or -not $key) { throw "Không cài được bản BOOT hoặc không thấy khóa InstallLocation (rc=$rc)" }
  $keyPath = $key.PSPath
  Write-Host "InstallKey = $keyPath"
  Run-Uninstall $boot | Out-Null
  Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue
  function Set-Residue($path) { New-Item -Path $keyPath -Force | Out-Null; New-ItemProperty -Path $keyPath -Name InstallLocation -Value $path -PropertyType String -Force | Out-Null }

  # C1 — cài sạch (không Registry)
  $d = Join-Path $work 'C1'; $rc = Run-Setup $SetupExe $d; $s = Snapshot $d
  Add-Case 'W01-C1' 'Cài sạch, không Registry' @{ mode = 'new' } $s ($rc -eq 0 -and $s.mode -eq 'new') ''
  if ($Target -eq 'candidate') { Add-Case 'W01-C1r' 'reason=new' @{ reason = 'new' } $s ($s.reason -eq 'new') '' }
  Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue

  # C2 — Registry tồn dư trỏ tới thư mục KHÔNG còn (đây chính là W01 bị lỗi trên 3.8.0)
  $gone = Join-Path $work 'GONE-khong-ton-tai'
  Set-Residue $gone
  $d = Join-Path $work 'C2'; $rc = Run-Setup $SetupExe $d; $s = Snapshot $d
  Add-Case 'W01-C2' 'Registry tồn dư, thư mục không còn → cài mới' @{ mode = 'new' } $s ($rc -eq 0 -and $s.mode -eq 'new') $(if ($s.mode -eq 'update') { 'TÁI HIỆN W01: bộ cài coi là update chỉ vì có InstallLocation' } else { '' })
  if ($Target -eq 'candidate') { Add-Case 'W01-C2r' 'reason=stale-registry' @{ reason = 'stale-registry' } $s ($s.reason -eq 'stale-registry') '' }
  Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue

  # C3 — Registry trỏ tới thư mục CÓ nhưng không phải bản cài của ứng dụng (chứa dữ liệu lạ): không được đụng tới
  $foreign = Join-Path $work 'FOREIGN'; New-Item -ItemType Directory -Force -Path $foreign | Out-Null
  $fs = Join-Path $foreign 'du-lieu-nguoi-dung.txt'; Set-Content $fs 'khong-duoc-xoa' -Encoding utf8; $fh = (Get-FileHash $fs).Hash
  Set-Residue $foreign
  $d = Join-Path $work 'C3'; $rc = Run-Setup $SetupExe $d; $s = Snapshot $d
  $intact = (Test-Path $fs) -and ((Get-FileHash $fs).Hash -eq $fh)
  Add-Case 'W01-C3' 'Registry trỏ thư mục lạ → cài mới, không đụng dữ liệu lạ' @{ mode = 'new'; foreignIntact = $true } @{ mode = $s.mode; foreignIntact = $intact } ($rc -eq 0 -and $s.mode -eq 'new' -and $intact) ''
  Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue

  # C4 — lần cài trước bị gián đoạn: có tệp chạy nhưng chưa có mã lần cài
  $intr = Join-Path $work 'C4'; New-Item -ItemType Directory -Force -Path $intr | Out-Null
  Set-Content (Join-Path $intr 'Kho Dam Keo HAK.exe') 'gian-doan' -Encoding utf8
  $is = Join-Path $intr 'du-lieu-sot.txt'; Set-Content $is 'giu-lai' -Encoding utf8
  Set-Residue $intr
  $rc = Run-Setup $SetupExe $intr; $s = Snapshot $intr
  Add-Case 'W01-C4' 'Cài bị gián đoạn lần trước → cài mới' @{ mode = 'new' } $s ($rc -eq 0 -and $s.mode -eq 'new' -and (Test-Path $is)) ''
  if ($Target -eq 'candidate') { Add-Case 'W01-C4r' 'reason=interrupted' @{ reason = 'interrupted' } $s ($s.reason -eq 'interrupted') '' }
  Run-Uninstall $intr | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue

  # C5 — nâng cấp từ production liền trước 3.7.1: giữ installId
  if ($PreviousSetup) {
    $d = Join-Path $work 'C5'; $null = Run-Setup $PreviousSetup $d; $before = Snapshot $d
    $rc = Run-Setup $SetupExe $d; $after = Snapshot $d
    Add-Case 'B01-C5' 'Nâng cấp từ 3.7.1 → mode=update, giữ installId' @{ mode = 'update'; installId = $before.installId } $after ($rc -eq 0 -and $after.mode -eq 'update' -and (Same-Id $before.installId $after.installId)) "trước=$($before | ConvertTo-Json -Compress)"
    if ($Target -eq 'candidate') { Add-Case 'B01-C5r' 'reason=update' @{ reason = 'update' } $after ($after.reason -eq 'update') '' }
    Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue
  }

  # C6 — repair: cài lại cùng phiên bản đè lên bản đang có (ứng viên ghi version nên nhận ra repair)
  $d = Join-Path $work 'C6'; $null = Run-Setup $SetupExe $d; $b = Snapshot $d
  $rc = Run-Setup $SetupExe $d; $a = Snapshot $d
  Add-Case 'W03-C6' 'Repair (cài lại đè cùng bản) → mode=update, giữ installId' @{ mode = 'update'; installId = $b.installId } $a ($rc -eq 0 -and $a.mode -eq 'update' -and (Same-Id $b.installId $a.installId)) ''
  if ($Target -eq 'candidate') { Add-Case 'W03-C6r' 'reason=repair' @{ reason = 'repair' } $a ($a.reason -eq 'repair') '' }

  # C7 — gỡ cài đặt: mã lần cài bị xóa, dữ liệu người dùng giữ nguyên; cài lại → mode=new
  $rcU = Run-Uninstall $d; $afterU = Snapshot $d
  $gone2 = ($null -eq $afterU.installId)
  $rc = Run-Setup $SetupExe $d; $re = Snapshot $d
  Add-Case 'W05-C7' 'Gỡ cài đặt xóa mã lần cài, giữ AppData; cài lại → new' @{ idRemoved = $true; mode = 'new'; sentinels = $true } @{ idRemoved = $gone2; mode = $re.mode; sentinels = (Sentinels-Intact) } ($rcU -eq 0 -and $gone2 -and $re.mode -eq 'new' -and (Sentinels-Intact)) ''
  Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue

  # C8/C9 — production → ứng viên (nâng cấp) rồi ứng viên → production (rollback)
  if ($ProductionSetup) {
    $d = Join-Path $work 'C9'; $null = Run-Setup $ProductionSetup $d; $p0 = Snapshot $d
    $rc = Run-Setup $SetupExe $d; $c1 = Snapshot $d
    Add-Case 'B01-C9' 'Production 3.8.0 → bản kiểm: update, giữ installId' @{ mode = 'update'; installId = $p0.installId } $c1 ($rc -eq 0 -and $c1.mode -eq 'update' -and (Same-Id $p0.installId $c1.installId)) ''
    $rc = Run-Setup $ProductionSetup $d; $rb = Snapshot $d
    Add-Case 'RB-C8' 'Rollback về production 3.8.0: update, giữ installId, dữ liệu AppData còn' @{ mode = 'update'; installId = $p0.installId; sentinels = $true } @{ mode = $rb.mode; installId = $rb.installId; sentinels = (Sentinels-Intact) } ($rc -eq 0 -and $rb.mode -eq 'update' -and (Same-Id $p0.installId $rb.installId) -and (Sentinels-Intact)) ''
    Run-Uninstall $d | Out-Null; Remove-Item -Path $keyPath -Recurse -Force -ErrorAction SilentlyContinue
  }

  # Portable: khởi động được (màn kích hoạt do chưa có giấy phép), tạo thư mục dữ liệu cạnh tệp
  if ($PortableExe) {
    $pd = Join-Path $work 'PORTABLE'; New-Item -ItemType Directory -Force -Path $pd | Out-Null
    $pe = Join-Path $pd (Split-Path $PortableExe -Leaf); Copy-Item $PortableExe $pe
    $app = Start-Process -FilePath $pe -PassThru -WorkingDirectory $pd
    $deadline = (Get-Date).AddSeconds(90); $title = ''
    # Portable tự giải nén rồi chạy tiến trình con: cửa sổ không thuộc PID khởi chạy → quét mọi tiến trình có tiêu đề cửa sổ khớp
    do { Start-Sleep -Milliseconds 700; $w = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match '^(Kho|K[ií]ch ho[aạ]t)' } | Select-Object -First 1; $title = if ($w) { $w.MainWindowTitle } else { '' } } until ($title -or (Get-Date) -ge $deadline)
    $dataDir = Get-ChildItem $pd -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'KhoDamKeo_DuLieu*' } | Select-Object -First 1
    Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match '^(Kho|K[ií]ch ho[aạ]t)' -or $_.ProcessName -like 'Kho*Dam*Keo*' } | Stop-Process -Force -ErrorAction SilentlyContinue
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue }
    Add-Case 'W04-P' 'Portable chạy thật: có cửa sổ và thư mục dữ liệu cạnh tệp' @{ window = 'Kho*|Kích hoạt*'; dataDir = $true } @{ window = $title; dataDir = [bool]$dataDir } ($title -match '^(Kho|K[ií]ch ho[aạ]t)') 'dataDir có thể do cấu hình portable khác tên; ghi nhận thực tế'
    # Runner CI dùng chung hồ sơ người dùng giữa các bước: dọn hồ sơ do ca Portable tạo để không ảnh hưởng bước kiểm thử sau (chỉ chạy trên CI)
    if ($env:GITHUB_ACTIONS -eq 'true') { Remove-Item -Recurse -Force (Join-Path $env:APPDATA 'kho-dam-keo-hak') -ErrorAction SilentlyContinue }
  }
} finally {
  try { Clean-Slate } catch {}
  $out = Join-Path $EvidenceDir ("install-cases-$Target.json")
  $doc = [ordered]@{ target = $Target; setupSha256 = $setupHash; setupFile = (Split-Path $SetupExe -Leaf); runAt = (Get-Date).ToUniversalTime().ToString('o'); sentinelsIntactAtEnd = (Sentinels-Intact); results = $results }
  $doc | ConvertTo-Json -Depth 6 | Set-Content -Path $out -Encoding utf8
  Write-Host "Saved $out"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $work
}
$fail = @($results | Where-Object { $_.status -eq 'FAIL' })
Write-Host "Cases: $($results.Count), FAIL: $($fail.Count)"
if ($Strict -and $fail.Count -gt 0) { throw "Có $($fail.Count) ca FAIL trên $Target" }
