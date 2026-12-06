# Draft PR: `feat/v3.3-kho-acceptance` -> `main` (HAK_KHO_OFFLINE v3.8.0)

- **URL tạo Draft PR:** https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/pull/new/feat/v3.3-kho-acceptance
- **Base:** `main` | **Compare:** `feat/v3.3-kho-acceptance`

## Tóm tắt thay đổi
- Nâng cấp ứng dụng **HAK_KHO_OFFLINE** lên phiên bản **`3.8.0`** (theo chỉ đạo KHO-D06, giữ `3.7.1` làm production liền trước).
- Hoàn thiện kiến trúc V3.3: `CompanyRegistry`, `ProcessLock`, `Preflight`, `TaskRegistry`, `RBAC`, `InstallAdmin`, `Backup Manifest V2`, `O04 Recovery QA` (**production OFF** theo KHO-D08).
- **Sửa lỗi P0 Installation ID & W02 Registry `InstallLocation`:**
  - `build/hak-license.nsh`: `customInit` đọc & giữ `$HakOldInstallId` trước khi uninstaller bản cũ chạy `RMDir /r $INSTDIR`, `customInstall` ghi lại nguyên `hak-install-id.txt` khi `$HakMode == "update"` (bảo toàn giấy phép theo Group Master V3.3 mục 07 & UX-01); đồng thời ghi `InstallLocation` vào `${UNINSTALL_REGISTRY_KEY}`.
  - `scripts/test-windows-installer.ps1`: `W01`–`W06` PASS 6/6.
- Bổ sung `tests/v33-portable-move.test.js` kiểm chứng `KHO-02` Portable di chuyển thư mục và chặn tạo DB trắng khi mất thư mục dữ liệu.
- Cập nhật ma trận 210 tiêu chí duy nhất (`scripts/generate-acceptance-matrix.js`, `docs/HAK_ACCEPTANCE_MATRIX.md`), bảng ngoại lệ O04-B, báo cáo 5 test skipped và hồ sơ G0–G5.

## Trạng thái kiểm thử
- `npm run acceptance`: `346` tests — **`341` PASS, `0` FAIL, `5` SKIPPED** (xem `docs/HAK_SKIPPED_TESTS_REPORT.md`).
- `scripts/test-windows-installer.ps1`: **6/6 PASS** (`W01`–`W06`).
- `npm run license:verify` & `npm run verify:flow`: **PASS**.
- **Lưu ý phát hành (KHO-D07):** Chưa merge `main`, tag, sign, release hay publish.
