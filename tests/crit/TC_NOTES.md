# TC_NOTES - TC chưa/không thể gắn tag bằng test node (tests/crit/tc-*.test.js)

Trạng thái đề xuất: PASS / NOT_RUN / BLOCKED / N/A. Chỉ ID có `crit('TC-nn', ...)` mới được tính PASS tự động.

## Đã có test gắn tag (PASS khi `node --test tests/crit/tc-*.test.js` xanh)
- tc-registry.test.js: TC-03, 20, 21, 22, 23, 39, 48, 58, 68
- tc-license.test.js: TC-02, 04, 06, 07, 14, 41, 60
- tc-account.test.js: TC-10, 32, 33, 39, 44, 49, 54, 55
- tc-o04.test.js: TC-50, 51, 52, 53, 60, 68
- tc-store.test.js: TC-11, 12, 13, 15, 18, 26, 34, 35, 36, 40, 42, 45, 46, 57
- tc-task.test.js: TC-16, 43

## Một phần (test có nhưng KHÔNG gắn tag vì chưa chứng minh đủ cột Expected)
| ID | Trạng thái | Lý do | Test |
|---|---|---|---|
| TC-05 | NOT_RUN | Mới kiểm tra phần verifier/binding; phần UI kích hoạt cần renderer | tc-license.test.js (không tag) |
| TC-19 | NOT_RUN | Phần Store (toàn vẹn khi lỗi flush) đã test; phần "ổ đĩa đầy thật" cần môi trường Windows | tc-store.test.js (không tag) |
| TC-70 | NOT_RUN | Mới chứng minh một phần chống replay; chưa đủ Expected | tc-license.test.js (không tag) |

## Cần Windows / Electron thật hoặc ngoài phạm vi code repo
| ID | Trạng thái | Lý do |
|---|---|---|
| TC-27, 28, 30, 64, 66 | BLOCKED | Cần Windows thật (đường dẫn/AV/UAC/installer) hoặc Electron main.js; main.js gắn Electron nên không unit test được |
| TC-24 | NOT_RUN | Renderer dùng localStorage cho bộ lọc đã lưu (`hak.sf.presets@companyId.databaseId`, view-phieu.js); khóa gắn công ty nhưng cần trình duyệt/Electron để chứng minh cô lập |
| TC-25 | N/A | Repo không có mã Google Sheets/OAuth ("sync" = đồng bộ tồn kho); không có hành vi để kiểm |
| TC-08, 62, 63, 72 | NOT_RUN | Phụ thuộc UI/Electron/đóng gói; chỉ có bằng chứng một phần ở module |
| TC-56 | N/A | Ngoại lệ KHO-D09, giữ nguyên theo yêu cầu |
| TC-01, 09, 38, 47, 61, 65 | PASS (ngoài phạm vi) | Đã PASS bằng scripts/e2e-kho-real.js |

## Ghi chú
- install-admin chưa được nối vào main.js (chỉ test ở mức module).
- Đường khởi động DATABASE_ID_MISMATCH (TC-35) kiểm ở mức Store; hộp thoại xác nhận trong main.js chưa thêm (không test được không Electron).
- Test Electron e2e cũ (v33-electron-e2e, v33-rc1-real) lỗi trong sandbox này do NODE_OPTIONS `--use-openssl-ca`/dbus, không liên quan thay đổi.
