# HAK_KHO_OFFLINE — IMPLEMENTATION STANDARD V1.0

Trạng thái: đề xuất triển khai; áp dụng Group V3.3 / License V1.1 / Development V1.0. Recovery V1.0 DRAFT không phải wire protocol chính thức.

## 1. Baseline và định danh

Khảo sát 01/12/2026. [main b89453db](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/commit/b89453dbd5969423a90b94c1b47cc38528df7c77); package 3.7.1; release 3.7.1; [CI 46291074238](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/actions/runs/46291074238) success đúng SHA; release run 46291696352 success. PR: không có tại thời điểm khảo sát. Phiên bản đích 3.8.0 đề xuất, chưa phê duyệt. Chưa chạy test độc lập.

| Thuộc tính | Giá trị |
|---|---|
| Ứng dụng | Quản lý kho dăm keo |
| Product ID | `com.hakgroup.khodamkeo` |
| App ID | `vn.hak.khodamkeo` |
| Electron | ^45.0.0 |
| Lưu trữ | SQLite WASM (sql.js), schema 2 |

Giữ nguyên định danh, khóa ghim, HAK4/HAKA4/.haksetup, cấu hình, dữ liệu và nghiệp vụ. Không ép đổi engine.

## 2. Module kế thừa
- [`src/db.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/db.js)
- [`src/account.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/account.js)
- [`src/paths.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/paths.js)
- [`src/startup.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/startup.js)
- [`src/main.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/main.js)
- [`src/preload.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/preload.js)
- [`src/saoluu.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/saoluu.js)
- [`src/license/index.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/index.js)
- [`src/license/company-check.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/company-check.js)
- [`src/license/protocol.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/protocol.js)
- [`src/ocr.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/ocr.js)
- [`src/pdftext.js`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/pdftext.js)
- [`src/renderer/index.html`](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/renderer/index.html)

## 3. Gap và bằng chứng khảo sát
| Ưu tiên | Yêu cầu | Nguồn |
|---|---|---|
| P0 | Hiện có đường dẫn dữ liệu mặc định và portable; xây Launcher, registry, databaseId, CompanyContext; chưa thấy bằng chứng registry đa công ty hoàn chỉnh. | [README.md:38–39; src/paths.js; src/main.js](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/README.md) |
| P0 | Cơ chế tách dữ liệu cũ khi khác MST cần journal và xác minh trước khi chuyển; không đổi chủ dữ liệu hoặc tự tạo kho trắng khi lỗi. | [src/license/company-check.js:34–49](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/company-check.js) |
| P0 | Account hiện có mode account và credential đơn; bổ sung admin/entry/view và Install Admin độc lập, giữ hash scrypt cũ, không tự nhân bản credential. | [src/account.js:31–93](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/account.js) |
| P0 | Recovery reset-pending V4, quyền reset 10 phút; pending 14 ngày. Không dùng HAKA4 thường để reset theo chuẩn mới; RC BLOCKED chờ protocol. | [src/license/index.js:121–123; src/account.js:6,80–93](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/index.js) |
| P0 | Clock highWater và ngưỡng 86400 giây; xác minh nguồn mốc, dùng mốc chung toàn app, không tự reset nếu thiếu/hỏng; policy phải thống nhất. | [src/license/index.js:53–85](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/license/index.js) |
| P0 | sql.js lưu ảnh DB; bảo đảm ghi atomic/flush, khóa OS, không hai tiến trình ghi đồng thời, fault injection giữa DB và chứng thư. | [src/db.js; src/startup.js](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/db.js) |
| P0 | Backup JSON/ZIP/SQLite: kiểm Product/MST/databaseId/schema, hash, staging, journal; giữ account/license/clock ngoài restore nghiệp vụ. | [src/saoluu.js; src/db.js; src/license/index.js:5](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/saoluu.js) |
| P1 | Cách ly OCR, chứng thư, LuuTru và đồng bộ webapp; kiểm tra bản cài và portable không dùng nhầm kho. | [src/ocr.js; docs/WEBAPP_DONG_BO.md; src/license/company-check.js:44](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/blob/b89453dbd5969423a90b94c1b47cc38528df7c77/src/ocr.js) |

## 4. Hợp đồng kiến trúc

- Launcher chọn hồ sơ trước khi mở dữ liệu; CompanyContext bất biến từ trusted main, registry schema/version, canonical MST đầy đủ 10/10-3, UUID databaseId, tombstone, LKG; không tự gắn dữ liệu cũ vào MST khác.
- Mỗi hồ sơ độc lập DB, tài khoản, giấy phép, cache, token, file tạm, tài liệu và backup; canonical paths và khóa liên tiến trình; không tin role/context do renderer khai. MST đối tác không phải MST chủ DB.
- Default-deny mọi IPC/menu/helper; kiểm session, license, quyền và scope; step-up theo quyền, Install Admin độc lập, bảo vệ admin cuối, lockout bền, scrypt có thông số/version và migration giữ hash cũ. Không tự thay vai trò nghiệp vụ.
- Cấp phép giữ V4 và public key; xác minh policy trường khóa từ mã nguồn và chuẩn gốc, không tự bổ sung trường ngoài product; clock chung, warning 30/15/7/3/1; không mở rộng quyền khi hết hạn.
- Recovery: khảo sát thiết kế `purpose/id/createdAt/scope`, chỉ prototype bằng khóa test sau khi có thiết kế; chưa phê duyệt wire/key/TTL thì BLOCKED; không dùng HAKA4 kích hoạt làm quyền reset mới; có migration an toàn cho luồng cũ, không tự phá đường khôi phục duy nhất.
- Backup có manifest Product/MST/databaseId/schema, kiểm SHA-256 và dữ liệu, staging/snapshot, rollback, journal bền trước mutation; giữ account/license/clock. Không coi hash là chữ ký.
- Task registry, Lưu/Bỏ/Hủy, drain/flush, thu hồi phiên, relaunch qua Launcher, callback cũ không ghi chéo. Kiểm thử A→B→C→A thật.

## 5. Bất biến nghiệp vụ

Mỗi tiêu chí KHO-01–KHO-30 trong checklist là yêu cầu hồi quy; giữ công thức, kết quả, biểu mẫu, dữ liệu lịch sử. Dùng golden fixture trước/sau, so từng bản ghi, liên kết, tổng và tài liệu. Không sửa nghiệp vụ chỉ để đạt chuẩn kiến trúc.

## 6. Triển khai và gate

G0 baseline và quyền; G1 security/unit/integration/fault; G2 E2E thật; G3 Windows cài mới/cài đè từ production liền trước, bảo toàn license/account/dữ liệu, QA tách production; G4 CI đúng SHA; G5 merge khi được phép. Không đánh dấu PASS từ việc có module hoặc test mock. RC là dự thảo, chỉ bắt buộc theo đặc tả được duyệt; các TC/LC bắt buộc vẫn không được bỏ qua. Nếu còn xung đột recovery thì PARTIAL/BLOCKED.

Không commit/push/PR/merge/tag/release/sign khi chưa có quyền tương ứng. Phiên bản đích chỉ là đề xuất.

## 7. Riêng Kho

Giữ sql.js, schema 2 và đường dẫn legacy `%APPDATA%\kho-dam-keo-hak\DuLieu\kho.sqlite`, portable `KhoDamKeo_DuLieu` cạnh exe. Migration từng hồ sơ có xác minh; không tự di chuyển hoặc xóa dữ liệu. Chứng thư `ChungThu`, `LuuTru`, OCR, MT/BDMT và quy trình đồng bộ phải được kiểm thử đồng bộ với DB. Cả Setup và Portable phải kiểm soát đúng đường dẫn, khóa ghi và license.


## Cập nhật thực thi 02/12/2026
Đọc [Execution Master](../11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](../11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md), [Data Ownership](../11_ACCEPTANCE_EXECUTION/HAK_DATA_OWNERSHIP_STANDARD.md). O04 development/QA thực hiện ngay; wire/trust/cutover production review riêng, production OFF trước gate. Chủ động sửa code/schema/migration tương thích, scoped review, focused test, full CI checkpoint; chỉ chặn dependency thật. Giữ ID/expected checklist gốc. Giữ com.hakgroup.khodamkeo, vn.hak.khodamkeo, sql.js SQLite WASM, credential scrypt và quyền hiện hữu. Bảo toàn kho dăm keo, chứng thư, LuuTru, OCR, MT/BDMT, đồng bộ webapp, đường dẫn legacy/Portable. Kiểm nhất quán DB/chứng từ, Setup và Portable.
