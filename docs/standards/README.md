# HAK_KHO_OFFLINE — Bộ bàn giao hợp nhất V3.3 (02/12/2026)

Đọc đầu tiên [Prompt hợp nhất](HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md), [Execution Master](11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md). Issue [#48](https://github.com/saoluucvhak-pixel/HAK_KHO_OFFLINE/issues/48). Master gốc, Recovery DRAFT, RC1 giữ để truy vết. Phụ lục 09_KHO, checkpoint lịch sử phải refresh. Không checkout nhánh tài liệu thay code. Giữ com.hakgroup.khodamkeo, vn.hak.khodamkeo, sql.js SQLite WASM, credential scrypt và quyền hiện hữu. Bảo toàn kho dăm keo, chứng thư, LuuTru, OCR, MT/BDMT, đồng bộ webapp, đường dẫn legacy/Portable. Kiểm nhất quán DB/chứng từ, Setup và Portable.

---
## README lịch sử

# Bàn giao Agent KHO_OFFLINE — V3.3 — Issue #48

Đọc toàn bộ 01_MASTER, 04_RECOVERY_DRAFT, 09_KHO, 10_LICENSE_CENTER. 11 file nguồn chung khớp blob SHA với FSC commit 203ea17ff50e43312d45e9d649f4e8a1c0915dd8; bốn phụ lục KHO kiểm đọc lại nội dung. Inventory evidence/SOURCE_TREE_SNAPSHOTS.json gồm 183 tracked file tại main b89453dbd5969423a90b94c1b47cc38528df7c77, không phải audit nội dung hoặc test. Production 3.7.1, không PR mở tại checkpoint; refresh remote. Target 3.8.0 chỉ đề xuất, chưa duyệt.

## Bất biến riêng
Giữ com.hakgroup.khodamkeo, vn.hak.khodamkeo, Electron/sql.js SQLite WASM schema 2, HAK V4/public key/định danh và chính sách hiện hữu. Không ép đổi engine. Bảo toàn nghiệp vụ kho dăm keo, số liệu, công thức, chứng từ, chứng thư ChungThu, LuuTru, OCR, MT/BDMT, đồng bộ webapp và dữ liệu lịch sử. Giữ đường dẫn legacy %APPDATA%/kho-dam-keo-hak/DuLieu/kho.sqlite và portable KhoDamKeo_DuLieu; migration có xác minh, không tự xóa hoặc di chuyển dữ liệu. Không tự thay quyền nghiệp vụ. Install Admin độc lập theo kiến trúc, không reset mật khẩu OS; không nhân bản credential cũ.

## Gate và hồ sơ
- G0 baseline, inventory SHA, audit toàn code/từng PR, quyền, mapping TC72/LC48/KHO30/RC60 DRAFT = 210 lượt đối chiếu, không phải PASS.
- G1 trusted CompanyContext/registry/full MST/databaseId/path/lock/journal, pre-open binding chỉ đọc, LKG/tombstone; không fallback kho trắng. Default deny native IPC/menu/helper, session/revoke, durable lockout, step-up, last admin, KDF scrypt/legacy; giữ quyền hiện hữu. License/clock/renewal; highWater thiếu/hỏng không tự reset. sql.js ghi ảnh DB atomic/flush, khóa ghi liên tiến trình; backup JSON/ZIP/SQLite manifest/hash/binding/schema/legacy provenance/staging/rollback/fault injection, nhất quán DB/chứng thư; giữ auth/license/clock. Không tự gán owner, không restore khác MST/product.
- G2 E2E app thật A→B→C→A, task drain/Lưu/Bỏ/Hủy/relaunch, golden 30 KHO theo checklist, đối chiếu từng bản ghi, liên kết, khối lượng/tồn kho/tổng và chứng từ trước/sau. RC1 HTML thật ↔ verifier thật bằng test key, activation/renewal/sai product/máy/MST/key/signature/expiry/vault cũ. HAKR1 production BLOCKED; giữ V4, không tự thay wire/key hoặc phá đường recovery legacy hợp lệ.
- G3 Windows Setup và Portable, upgrade thực tế từ production liền trước (3.7.1 tại checkpoint), install/repair/uninstall/reinstall theo policy, bảo toàn account/license/data, kiểm đường dẫn portable và kho cũ. BUILD_INFO/SHA256SUMS hoặc tương đương, QA/production separation, scan artifact. Chỉ chạy workflow candidate nếu kiểm điều kiện publish an toàn và có quyền; không phát hành main.
- G4 full CI đúng HEAD, không P0/P1 áp dụng chưa đạt. PASS có SHA, OS, lệnh, fixture, expected/actual, log/run/job/artifact; mock/skip/CI cũ không thay E2E. N/A giải trình, DEFERRED cần duyệt. Thiếu evidence ghi PARTIAL/BLOCKED/NOT_RUN.
- G5 chỉ báo SẴN SÀNG KIỂM khi G0–G4 đủ; kiểm độc lập/chủ repo phê duyệt đúng SHA; merge/tag/release/sign/publish quyền riêng. Không sửa gate/force-push/tăng version để vượt kiểm.

Duy trì HAK_PROGRESS.md, HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_ACCEPTANCE_MATRIX.md hoặc tương đương, inventory toàn cây, review code, từng PR/base/head/merge SHA/diff/CI/dependency, migration/rollback, bảo mật, nghiệp vụ, RC1, Windows installer, gap list, nghiệm thu, user guide, CHANGELOG Unreleased. Kế thừa hồ sơ hiện hữu. Không đưa key thật/vault/password/token/dữ liệu thật lên Git. Thiếu gh CLI thì gửi checkpoint để đăng issue, tiếp tục phần độc lập. Nhánh này chỉ tài liệu, không thay code hoặc chứng nhận nghiệm thu.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
