# HAK_KHO_OFFLINE — UPGRADE PROMPT V3.3

Bạn là Coding Agent chịu trách nhiệm trực tiếp sửa code, kiểm thử, sửa lỗi và nghiệm thu tại https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE.

Khảo sát 01/12/2026. [main b89453db](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/commit/b89453dbd5969423a90b94c1b47cc38528df7c77); package 3.7.1; release 3.7.1; [CI 46291074238](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/actions/runs/46291074238) success đúng SHA; release run 46291696352 success. PR: không có tại thời điểm khảo sát. Phiên bản đích 3.8.0 đề xuất, chưa phê duyệt. Chưa chạy test độc lập.

## Tài liệu đầu vào
Đọc đủ sáu file 01_MASTER, bốn file 04_RECOVERY_DRAFT (dự thảo), phụ lục `HAK_KHO_OFFLINE_IMPLEMENTATION_STANDARD_V1.0.md`, manifest và checklist riêng. Nếu có xung đột, ghi lại và tuân thủ yêu cầu bảo mật bắt buộc; không tự đổi protocol.

## Thực thi
1. Xác minh Git status, main, HEAD, PR, CI và quyền; bảo toàn công việc chưa commit của người dùng/agent khác. Đọc README, docs và test thực tế; cập nhật manifest. Không dùng SHA cũ làm chứng cứ mới.
2. Chạy baseline đúng dependency, npm ci và npm test; xác minh script E2E/build thực tế. Điều tra lỗi CI, không giảm assertion, không bỏ test, không nhúng secret.
3. Hoàn thiện các gap P0/P1 theo phụ lục, ưu tiên native trust, CompanyContext, registry, đường dẫn, khóa, phân quyền, license, backup/restore, journal, task drain. Kế thừa code, không viết hệ thống trùng.
4. Giữ Product ID `com.hakgroup.khodamkeo`, App ID `vn.hak.khodamkeo`, engine SQLite WASM (sql.js), schema 2, V4 và khóa ghim. Chỉ thay cấu trúc sau migration có bằng chứng và rollback.
5. Recovery `purpose/id/createdAt/scope` là thiết kế đề xuất, chưa có HAKR1 chính thức. Lập spec/threat model/test vectors bằng khóa thử; chưa duyệt thì BLOCKED phần phụ thuộc, tiếp tục phần độc lập. Không dùng HAKA4 activation làm quyền recovery mới, không bypass và không tự phát minh wire production.
6. Kiểm thử 72 TC + 48 LC + 30 KHO và 60 RC dự thảo theo phạm vi. Bảo toàn nghiệp vụ, so golden trước/sau. Thử A→B→C→A thật, negative tests và fault injection.
7. Windows: cài sạch, nâng cấp từ bộ cài production liền trước, giữ license/tài khoản/dữ liệu, rollback; QA key/installer không phát hành. Kiểm SHA-256 artifact. Chạy full CI đúng SHA.
8. Cập nhật HAK_PROGRESS.md, HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_ACCEPTANCE_MATRIX.md, migration/security/business regression/Windows report và CHANGELOG. Mỗi kết quả có lệnh, SHA, OS, expected/actual, link log, trạng thái.
9. Không tuyên bố DONE nếu còn blocker bắt buộc, không coi IMPLEMENTED hoặc CI xanh đơn thuần là đạt chuẩn. N/A có lý do, PARTIAL/BLOCKED có kế hoạch.
10. Không commit/push/PR/merge/tag/release/sign khi chưa được phép; không force-push hoặc bỏ branch protection. Merge cần G0–G4 PASS và quyền rõ ràng.

Tiếp tục các việc an toàn không phụ thuộc blocker, không hỏi lại dữ liệu đã cung cấp. Phiên bản 3.8.0 chỉ là mục tiêu đề xuất, xác minh lại trước khi chốt.

Riêng Kho: bảo toàn sql.js, schema 2, Setup/Portable, MT/BDMT, chứng thư, ChungThu/LuuTru, OCR và đồng bộ. Không tự chuyển engine hoặc đổi công thức. Kiểm thử crash ghi DB và sidecar, migration v1→v2, restore khác MST bị từ chối.


## Cập nhật thực thi 02/12/2026
Đọc [Execution Master](../11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](../11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md), [Data Ownership](../11_ACCEPTANCE_EXECUTION/HAK_DATA_OWNERSHIP_STANDARD.md). O04 development/QA thực hiện ngay; wire/trust/cutover production review riêng, production OFF trước gate. Chủ động sửa code/schema/migration tương thích, scoped review, focused test, full CI checkpoint; chỉ chặn dependency thật. Giữ ID/expected checklist gốc. Giữ com.hakgroup.khodamkeo, vn.hak.khodamkeo, sql.js SQLite WASM, credential scrypt và quyền hiện hữu. Bảo toàn kho dăm keo, chứng thư, LuuTru, OCR, MT/BDMT, đồng bộ webapp, đường dẫn legacy/Portable. Kiểm nhất quán DB/chứng từ, Setup và Portable.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
