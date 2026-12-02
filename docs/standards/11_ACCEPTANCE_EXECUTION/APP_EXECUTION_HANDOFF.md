# Chỉ đạo riêng KHO_OFFLINE — Issue #48

KHO_OFFLINE: giữ com.hakgroup.khodamkeo/vn.hak.khodamkeo, sql.js schema hiện hữu và quyền nghiệp vụ. Drain nhập/xuất kho, OCR, chứng thư, LuuTru, MT/BDMT, sync webapp, import/export/PDF/backup/restore; khóa ghi và flush ảnh DB, không tách DB khỏi chứng từ. Golden từng bản ghi/liên kết/khối lượng/tồn kho/chứng thư. E2E A→B→C→A, profile riêng, test mất ổ/đầy đĩa/crash/rollback, không fallback kho trắng. Setup và Portable từ production v3.7.1 hoặc bản mới xác minh, bảo toàn đường dẫn legacy và portable. Không tự bump, thay V4/key/công thức hoặc bật HAKR1 production.

Đọc tám tài liệu chung. Agent tự làm code/test/evidence trong quyền, chỉ chuyển O01–O08 thực sự cần chủ sở hữu. Không merge/release.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
