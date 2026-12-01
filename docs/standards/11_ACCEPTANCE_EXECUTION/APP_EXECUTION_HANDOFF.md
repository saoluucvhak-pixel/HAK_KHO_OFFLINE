# Chỉ đạo riêng KHO_OFFLINE — Issue #48

KHO_OFFLINE: giữ com.hakgroup.khodamkeo/vn.hak.khodamkeo, sql.js schema hiện hữu và quyền nghiệp vụ. Drain nhập/xuất kho, OCR, chứng thư, LuuTru, MT/BDMT, sync webapp, import/export/PDF/backup/restore; khóa ghi và flush ảnh DB, không tách DB khỏi chứng từ. Golden từng bản ghi/liên kết/khối lượng/tồn kho/chứng thư. E2E A→B→C→A, profile riêng, test mất ổ/đầy đĩa/crash/rollback, không fallback kho trắng. Setup và Portable từ production v3.7.1 hoặc bản mới xác minh, bảo toàn đường dẫn legacy và portable. Không tự bump, thay V4/key/công thức hoặc bật HAKR1 production.

Đọc tám tài liệu chung. Agent tự làm code/test/evidence trong quyền, chỉ chuyển O01–O08 thực sự cần chủ sở hữu. Không merge/release.
