# HAK_KHO_OFFLINE — BÁO CÁO KIỂM THỬ WINDOWS INSTALLER & B01 NÂNG CẤP (`3.8.0`)

> **Cập nhật hậu kiểm PR #50 (`claude/kho-postrelease-3.8.0` @ `b70b7e7`, KCS Windows #35 Run `47635759382`, CI #431 Run `47635759431`):**
> - **Production `v3.8.0` (`f57e2c1`, job `146038422360`):** Setup `00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76`, Portable `70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5` — `W01–W06` 6/6 PASS, `W04-P` PASS, `install-cases`: `Cases: 10, FAIL: 3` (tái hiện có chủ đích lỗi `W01-C2/C3/C4` khi registry tồn dư/gián đoạn). Artifact `kcs-windows-production` (`15981584056`).
> - **Ứng viên sửa lỗi PR #50 (`b70b7e7`, job `146038422552`):** `W01–W06` **PASS**, `install-cases (strict)` **15/15 PASS** (`W01-C1/C2/C3/C4`, `B01-C5`, `W03-C6`, `W05-C7`, `B01-C9`, `RB-C8`, `W04-P`), nâng cấp `3.7.1 -> ứng viên` **PASS**, `e2e Electron thật` **PASS**. Artifact `ban-cai` (`15981847947`, `269,554,777` bytes) & `kcs-windows-candidate` (`15981733226`, `9,975` bytes). *(SHA-256 EXE ứng viên `b70b7e7` nằm trong artifact CI trên GitHub Actions, chưa tải được về máy cục bộ do lỗi DNS Azure Blob).*
> - **Lưu ý lịch sử:** hai SHA-256 (`a38d29be…f153`, `b1c49131…d9c4`) ở mục dưới là bản dựng kiểm thử cục bộ trước khi phát hành `v3.8.0`. Xem `docs/evidence/kcs-3.8.0/SHA256SUMS_CANDIDATE.txt` và `docs/HAK_KCS_REAUDIT_3.8.0.md`.

## 1. B02 — Kiểm thử bộ cài Windows Setup & Portable (`v3.8.0`)
- **Bộ cài kiểm thử (`3.8.0`):**
  - `KhoDamKeoHAK-Setup-3.8.0.exe` (`SHA-256`: `a38d29beecfa1ffe6a03273247aa3f20fc51f85be3d2283664a0a835c447f153`)
  - `KhoDamKeoHAK-Portable-3.8.0.exe` (`SHA-256`: `b1c49131f9e8c2ee89dbd4219c70069805448c321b21a3189f105f7806bed9c4`)
- **Kết quả chạy tự động (`scripts/test-windows-installer.ps1`) — 6/6 PASS:**
  - `W01` Silent Clean Install: **PASS** (`mode=new`, `installId={28500CEF-7B05-4291-A007-EE0F3D8851FB}`)
  - `W02` Registry `InstallLocation`: **PASS** (khớp cả `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\*` và `INSTALL_REGISTRY_KEY`)
  - `W03` Silent Upgrade: **PASS** (`mode=update`, **giữ nguyên `installId`** `{28500CEF-7B05-4291-A007-EE0F3D8851FB}`)
  - `W04` Portable Layout Ready: **PASS** (`KhoDamKeo_DuLieu`)
  - `W05` Silent Uninstall & Data Preservation: **PASS** (`rc=0`, `installIdRemoved=True`)
  - `W06` Reinstall After Uninstall: **PASS** (`rc=0`, `mode=new`)
- **Kiểm thử giao diện NSIS Wizard & Portable (`KHO-02`):**
  - Tự động hóa Win32 NSIS Wizard thật: `Next` -> `Destination Folder` -> `HakModePage` (`Cài mới` / `Cập nhật`) -> `Back` -> `Cancel` -> `Yes` (`ExitCode=1`, thoát sạch).
  - `tests/v33-portable-move.test.js`: Di chuyển cả thư mục Portable giữ nguyên SQLite + tài khoản + `CompanyRegistry`; di chuyển chỉ EXE không tạo DB trắng mà trả `MISSING_DATA_DIR`.

## 2. B01 — Nâng cấp trực tiếp từ Production `3.7.1` lên `3.8.0` (**PASS**)
- **Bản Production `3.7.1` chính thức:**
  - `SHA-256`: `4335d258d4cd76ca0bd61c4e2b7a923d9847cdbf63f1a3ad552a7e5aea37782e`
  - Cài đặt cách ly, kích hoạt bằng giấy phép production thật do Chủ sở hữu cấp, mở trực tiếp `Kho Dam Keo HAK.exe` (`WindowTitle: Kho dăm keo HAK`).
- **Baseline trước nâng cấp (`3.7.1`):**
  - `installId`: `{C380C1AD-A90A-4D26-BE2F-938C33B84D76}`
  - `databaseId`: `38ac192b-f5c4-471f-b884-5fff2cce865c` | `MST`: `0401447476`
  - `phieuCount`: `4` | `mtTotal`: `135` | `bdmtTotal`: `68.6`
  - Tài khoản: `b01admin (ADMIN)`, `b01entry (ENTRY)`, `b01view (VIEW)` | Backup Manifest V2 (`manifestVersion: 2`).
- **Kết quả sau nâng cấp trực tiếp bằng `KhoDamKeoHAK-Setup-3.8.0.exe`:**
  - `mode=update`, **`installId` giữ nguyên `{C380C1AD-A90A-4D26-BE2F-938C33B84D76}`**.
  - **Giấy phép `3.7.1` cũ được bảo toàn nguyên vẹn (`licenseOk: true`, `licenseExpiresMatch: true`), không phải cấp phép lại.**
  - Mở trực tiếp `Kho Dam Keo HAK.exe` bản `3.8.0`: vào thẳng màn hình chính (`WindowTitle: Kho dăm keo HAK`), không bật lại cổng kích hoạt.
  - Đối chiếu dữ liệu & bảo mật: `preflightOk: true`, `databaseIdMatch: true`, `phieuMatch: true`, `mtMatch: true`, `bdmtMatch: true`, `registryCompanies: 1`, `adminRole: ADMIN`, `entryCanWrite: true`, `viewCanWrite: false`, `restoreBindingOk: true`.
