# LC / RC — ghi chú bằng chứng (đề xuất, chưa gán PASS chính thức)

Trạng thái là **đề xuất** của tác tử kiểm thử; chỉ ID có thẻ `crit(...)` trong test xanh mới được coi là có bằng chứng tự động.
Khóa dùng: khóa QA/khóa do RC1 tạo trong phiên thử; HAKR1/HAKRA1 production OFF (`isHakr1Enabled({packaged:true})===false`).

## Đề xuất PASS (có thẻ, test xanh)
| ID | Tệp test |
|---|---|
| LC-01, RC-55 | tests/crit/lc-verifier.test.js (golden V4 từ HAK-CapPhep.html độc lập) |
| LC-02, LC-03 | tests/crit/lc-verifier.test.js |
| LC-04, LC-39, RC-57 | tests/crit/lc-issuer-rc1.test.js (RC1 thật trong Chrome + dịch vụ license thật) |
| LC-18 (=RC-49), LC-19 (=RC-47) | tests/crit/rc-reset.test.js |
| RC-01..RC-30, RC-35..RC-39 | tests/crit/rc-o04.test.js (recovery O04 QA-only; xem lưu ý) |
| RC-20, RC-31, RC-32, RC-33, RC-34 (UI Chrome, stub `window.native`), RC-40, RC-41, RC-44, RC-47, RC-48, RC-49, RC-50 | tests/crit/rc-reset.test.js |

Lưu ý RC-01..30/35..39: chứng minh ở mức dịch vụ `createO04RecoveryService` (QA-only, chưa nối main.js). Nếu Chủ sở hữu yêu cầu bằng chứng ở app đóng gói thì đó là việc của KHO-D09 / O04-B, không tính ở đây.

## Ngoại lệ đã duyệt KHO-D09 (APPROVED EXCEPTION — KHÔNG gắn thẻ, KHÔNG mở rộng)
TC-56, LC-43, LC-44, RC-51, RC-52, RC-53, RC-54, RC-56.

## Chưa đạt / chưa chứng minh bằng test mới (không gắn thẻ)
| ID | Trạng thái | Lý do |
|---|---|---|
| LC-05..LC-09 | PARTIAL | tests/cong-ty-giay-phep.test.js, v33-security-ownership.test.js có assertion MST/registry nhưng chưa có test gắn thẻ riêng; chưa viết lại để tránh thẻ theo nhóm. |
| LC-10..LC-12 | NOT_RUN | Báo cáo ngày / MaHS / URL Google Sheets thuộc License Center / luồng nhập ngoài phạm vi kiểm thử được trong repo KHO. |
| LC-13..LC-17 | PARTIAL | Đã có tc-license (TC-06/07/14) và license.test.js cho gia hạn/crash từng pha; chưa có test gắn LC; LC-13 (ngày VN) chưa chứng minh riêng. |
| LC-20..LC-24 | PARTIAL | Một phần qua tc-account (TC-33/54/55) và rc-reset; chưa có test gắn thẻ LC cho sai scope/binding và replay recovery V4. |
| LC-25..LC-34, LC-40 | N/A trong repo | Tính năng issuer/License Center UI (khóa tự động, vault, restore .hakkey, sổ phát hành, nhiều tab, CSP) — không kiểm thử được từ repo app KHO; LC-40 cần Windows/Edge thật. |
| LC-35, LC-36 | PARTIAL | tc-license TC-04 (hết hạn một công ty) và clock high-water có trong license.test.js; chưa gắn thẻ LC. |
| LC-37, LC-38 | N/A | "nếu hỗ trợ/được duyệt": thu hồi offline và key rotation chưa được hỗ trợ — không tạo thẻ giả. |
| LC-41, LC-42, LC-45, LC-46, LC-47 | PARTIAL | LC-45 một phần qua rc-o04 (RC-23/24/25/36); LC-47 một phần qua golden (RC-55); chưa có test gắn LC. |
| LC-48 | PARTIAL / thiết kế | Thiếu clock được coi như lần dùng đầu (chưa có sàn activatedAt) — cần quyết định chính sách trước khi gắn thẻ. |
| RC-42, RC-43 | PARTIAL | Chỉ có kiểm tra mã nguồn (`resetGate`/`checkSender` trong main.js, test account-reset); chưa có test chạy IPC thật. |
| RC-45 | PARTIAL | Bộ đếm khóa đăng nhập là toàn cục theo hồ sơ (dang_nhap_sai.json), reset xóa toàn bộ chứ không riêng tài khoản đích (TC-54 chỉ có một tài khoản). |
| RC-58, RC-59, RC-60 | NOT_RUN | Cần artifact production/EXE/SHA phát hành — không chạy được trong sandbox. |

## Lỗi sản phẩm đã sửa
src/license/recovery-o04.js (QA-only): thắt chặt giải mã/độ dài, chính sách đồng hồ (`clock` tiêm được, lùi giờ/mất file clock fail-closed), `cancel()`, ghi nguyên tử + journal, consume-first, fail-closed khi consumed/journal hỏng, khôi phục khi applyFn lỗi.
