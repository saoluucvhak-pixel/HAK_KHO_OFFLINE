# PHIẾU TRÌNH O07 & HỒ SƠ KIỂM ĐỊNH ĐỘC LẬP (KHO_OFFLINE v3.8.0)

- **Repository:** `saoluucvhak-pixel/HAK_KHO_OFFLINE`
- **PR #49:** https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/pull/49 (`feat/v3.3-kho-acceptance` -> `main`)
- **Base (`main`):** `b89453dbd5969423a90b94c1b47cc38528df7c77` (merge-base khớp, 0 xung đột)
- **KHO-D09:** Đã chốt 8 ngoại lệ O04-B giới hạn (`TC-56`, `LC-43`, `LC-44`, `RC-51`, `RC-52`, `RC-53`, `RC-54`, `RC-56` → **`APPROVED EXCEPTION / DEFERRED`**), giữ `HAKR1/HAKRA1` production **OFF**.
- **KHO-D10:** Hồ sơ phục vụ ChatGPT giám sát kỹ thuật kiểm tra độc lập trên GitHub + tổng hợp kiểm tra chéo tự động `kcs-verifier`.

## 1. Phạm vi kiểm tra được trên GitHub vs Bằng chứng Windows thực tế
- **Kiểm tra trực tiếp trên GitHub (ChatGPT KCS):**
  - Diff nhánh `feat/v3.3-kho-acceptance` vs `main` (`74` files, PR #49).
  - CI Runs `47603573107` (HEAD `e12d0f2` — `success`) & `47603578433` (PR #49) & Artifact `15968501224` (`ban-cai`, `269,535,618` bytes).
  - Toàn bộ mã nguồn, unit/integration/E2E tests và 5 tài liệu nghiệm thu đã đồng bộ.
- **Bằng chứng Windows thực tế không thể tái tạo trực tiếp từ GitHub API tĩnh (đã chạy trên máy Windows cách ly):**
  - **B02 (`scripts/test-windows-installer.ps1`):** `W01`–`W06` **6/6 PASS** (`mode=update` giữ nguyên `hak-install-id.txt`, `InstallLocation` ghi đủ vào cả `Uninstall` và `INSTALL_REGISTRY_KEY`), Win32 NSIS Wizard (`Next/Destination/HakModePage/Back/Cancel->Yes`) PASS, Portable `KHO-02` (`tests/v33-portable-move.test.js`) PASS.
  - **B01 (`3.7.1` production `4335d258...` -> `Setup-3.8.0.exe`):** PASS với giấy phép production thật (`installId` `{C380C1AD-A90A-4D26-BE2F-938C33B84D76}` giữ nguyên, giấy phép cũ giữ nguyên, `3.8.0` EXE mở thẳng vào ứng dụng, khớp toàn bộ baseline dữ liệu, RBAC, Backup Manifest V2).
  - **ASAR `3.8.0` (`dist/win-unpacked/resources/app.asar`, 493 files):** `version === "3.8.0"`, `isHakr1Enabled({ packaged: true }) === false`, `PINNED_SHA256` khớp, không chứa `tests/` hoặc private key.
  - **Giới hạn đã ghi rõ:** Tải zip artifact `15965124845` qua REST API trả `401 Unauthorized` khi chưa đăng nhập GitHub token; hai bộ cài đã kiểm định SHA-256 (`a38d29be...`, `b1c49131...`) là bản đóng gói Windows local từ cùng mã nguồn/script của nhánh.

## 2. Tổng hợp Ma trận 210 tiêu chí & 5 Test Skipped
- **Ma trận 210 ID duy nhất (`docs/HAK_ACCEPTANCE_MATRIX.md`):** **`202` PASS | `8` APPROVED EXCEPTION (DEFERRED — KHO-D09) | `0` PARTIAL | `0` BLOCKED | `0` FAIL | `0` N/A**.
- **5 Test Skipped (`docs/HAK_SKIPPED_TESTS_REPORT.md`):** `346` tests (`341` PASS / `0` FAIL / `5` SKIPPED) — toàn bộ 5 mục có bằng chứng thay thế hợp lệ.

## 3. Lộ trình O07 -> O08 đề nghị phê duyệt
1. **O07 (Merge PR #49):** Chuyển PR #49 từ Draft sang Ready for Review (nếu cần thao tác UI) → Merge `feat/v3.3-kho-acceptance` vào `main` → Kiểm tra `main` SHA và CI xanh trên `main`.
2. **O08 (Tag & Publish `v3.8.0`):** Tạo tag `v3.8.0` đúng `main` SHA → chạy workflow phát hành Windows (`ci.yml` / `release-installer.yml`) → xác minh `KhoDamKeoHAK-Setup-3.8.0.exe`, `KhoDamKeoHAK-Portable-3.8.0.exe` và `SHA256SUMS.txt` trên GitHub Release `v3.8.0`.
3. **Rollback (`docs/ROLLBACK_PLAN_3.8.0.md`):** Giữ bản production `3.7.1` (`4335d258...`) làm mốc lùi an toàn, bảo toàn dữ liệu kho và `userData\license`.
