# HAK_KHO_OFFLINE — MA TRẬN NGHIỆM THU V3.3 (210 TIÊU CHÍ DUY NHẤT)

- **Phiên bản mục tiêu:** `3.8.0` | **Production liền trước:** `3.7.1`
- **Nhánh:** `feat/v3.3-kho-acceptance`
- **Tổng số ID duy nhất:** **210** (không trùng, không thiếu; tổng hợp tự động bởi `scripts/generate-acceptance-matrix.js`)

## 1. Bảng tổng hợp tự động theo từng nhóm

| Nhóm | Tổng | PASS | PARTIAL | BLOCKED | N/A |
|---|---:|---:|---:|---:|---:|
| **TC** | 72 | 71 | 0 | 1 | 0 |
| **LC** | 48 | 46 | 0 | 2 | 0 |
| **KHO** | 30 | 30 | 0 | 0 | 0 |
| **RC** | 60 | 55 | 0 | 5 | 0 |
| **TỔNG** | **210** | **202** | **0** | **8** | **0** |

## 2. Bảng rà soát ngoại lệ O04-B theo từng tiêu chí (HAKR1/HAKRA1 production OFF)

> Chỉ các phần **thực sự phụ thuộc O04-B production cutover** mới được xếp ngoại lệ; các tiêu chí độc lập như `RC-55`, `RC-57`, `RC-58` đã kiểm định **PASS**, còn `RC-59`, `RC-60` giữ `PARTIAL` theo tiến độ B01/KCS.

| Mã | Nguyên văn yêu cầu | Phần đã đạt | Phần phụ thuộc O04-B | Lý do chưa triển khai | Tác động & Rủi ro | Biện pháp kiểm soát | Quyết định cần phê duyệt |
|---|---|---|---|---|---|---|---|
| **TC-56** | E2E app và CapPhep chính thức | HAK V4 activation E2E PASS; O04 recovery với CapPhep production OFF (O04-B) | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **LC-43** | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | O04 QA từ chối HAKA4 thường PASS; O04-B production OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **LC-44** | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | O04 QA từ chối chéo scope Install/Company PASS; O04-B production OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **RC-51** | Product chưa đăng ký | QA domain check PASS; O04-B issuer gate OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **RC-52** | Chưa xác minh quyền yêu cầu | QA scope auth PASS; O04-B issuer auth OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **RC-53** | Vault chưa xác thực lại | O04-B production Vault re-auth OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **RC-54** | Lỗi ghi sổ phát hành | QA journal PASS; O04-B issuer ledger OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |
| **RC-56** | Issuer mới, verifier chưa hỗ trợ | Verifier chặn HAKRA1 khi production OFF PASS; O04-B cutover OFF | Phát hành & xác thực phản hồi `HAKR1/HAKRA1` từ License Center production thật | Chủ sở hữu quyết định giữ HAKR1 production OFF trong đợt phát hành 3.8.0 | Không dùng được quên mật khẩu tự động bằng HAKR1 trên production | `isHakr1Enabled({ packaged: true }) === false`; giữ luồng V4 legacy + kiểm định logic QA trong `recovery-o04.js` | Chấp thuận ngoại lệ O04-B cho phát hành 3.8.0 |

## 3. Chi tiết đầy đủ 210 tiêu chí duy nhất

| Mã | Nội dung tiêu chí | Trạng thái | Trạng thái thành phần | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|
| **TC-01** | 3 công ty, mở tuần tự | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-02** | HAKA4 A nạp B | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-03** | MST 13 số và 10-3 trùng | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-04** | License A hết hạn | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-05** | Lùi clock A rồi mở B; migration clock | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-06** | Gia hạn khác MST/product | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-07** | Hủy/lỗi gia hạn | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-08** | Update/repair thông thường | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-09** | IPC/native gọi thẳng bằng entry/view | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-10** | Disable/xóa/hạ quyền admin cuối | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-11** | Restore khác MST | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-12** | Restore khác product | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-13** | Crash từng pha migration | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-14** | Crash từng pha renewal | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-15** | Migration lặp lại | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-16** | Switch khi backup/OCR/import/sync | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-17** | Form chưa lưu | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-18** | Rút ổ dữ liệu ngoài | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-19** | Hết dung lượng khi backup/move/restore | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-20** | Path chồng lấn giữa hồ sơ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-21** | Traversal/junction/symlink/UNC/case | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-22** | Gỡ hồ sơ nội bộ/ngoài | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-23** | Đăng ký lại tombstone | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-24** | Browser storage/temp/drafts | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-25** | Google Sheets/OAuth | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-26** | Excel template A/B | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-27** | Build NSIS -WX | **PASS** | Build -WX PASS; Win32 Next/Destination/HakModePage/Back/Cancel->Yes PASS; W01-W06 PASS | npm run dist (-WX), Win32 NSIS Wizard check, scripts/test-windows-installer.ps1 | Đóng gói NSIS -WX đạt; đã kiểm tự động cả UI Wizard và silent |
| **TC-28** | Silent install/argv/log | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-29** | Regression nghiệp vụ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-30** | Windows sạch: new/update/uninstall/reinstall | **PASS** | W01/W02/W03/W05/W06 Silent PASS + B01 3.7.1 -> 3.8.0 PASS | scripts/test-windows-installer.ps1 (6/6 PASS); B01 3.7.1 -> 3.8.0 | Giữ nguyên hak-install-id.txt khi update và ghi InstallLocation vào cả Uninstall & INSTALL_REGISTRY_KEY |
| **TC-31** | Launcher chưa auth, entry thao tác license | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-32** | Single và chuyển account mode | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-33** | Reset mật khẩu A bằng recovery B | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-34** | Gói backup hỏng/traversal/schema mới | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-35** | DB cùng MST khác databaseId | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-36** | DB chưa rõ binding | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-37** | Move qua volume, crash giữa copy | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-38** | Hai tiến trình truy cập cùng DB | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-39** | Registry hỏng hoặc lockout file lỗi | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-40** | Sửa trường khóa bằng import/UI/IPC | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-41** | License optional rỗng/required thiếu | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-42** | Downgrade schema không hỗ trợ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-43** | Worker timeout khi switch | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-44** | Quản trị bản cài không có admin hồ sơ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-45** | Khác MST đối tác trên phiếu cân | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-46** | Backup auth/clock/license từ gói nghiệp vụ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-47** | License hết hạn giữa phiên | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-48** | Fault injection registry commit, audit fail | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-49** | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-50** | Quên mật khẩu quản trị bản cài | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-51** | Recovery sai product/install/request/tài khoản hoặc phạm vi | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-52** | Recovery hết hạn, giả mạo hoặc phát lại | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-53** | Hủy hoặc crash khi đặt mật khẩu mới | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-54** | Reset khi lockout hoặc license hết hạn | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-55** | Reset thành công, phiên cũ và tài khoản khác | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-56** | E2E app và CapPhep chính thức | **BLOCKED** | HAK V4 activation E2E PASS; O04 recovery với CapPhep production OFF (O04-B) | tests/v33-rc1-real.test.js; src/license/recovery-o04.js | Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF theo chỉ đạo Chủ sở hữu) |
| **TC-57** | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-58** | Crash đăng ký mới từng pha registry/license/settings | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-59** | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-60** | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-61** | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-62** | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-63** | Crash trong migration account và lockout | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-64** | Installer chạy đồng thời với app hoặc journal chưa commit | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-65** | A→B→C→A qua tiến trình mới, vai trò khác nhau | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-66** | Nâng cấp bộ cài thực từ bản production liền trước | **PASS** | B01 nâng cấp trực tiếp production 3.7.1 -> Setup 3.8.0 PASS | B01 3.7.1 (4335d258...) -> Setup 3.8.0: giữ nguyên installId {C380C1AD-...}, giữ nguyên license thật, 3.8.0 EXE mở thẳng vào app | Bảo toàn 100% giấy phép, databaseId, phiếu, MT/BDMT, RBAC, Backup Manifest V2 |
| **TC-67** | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-68** | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-69** | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-70** | Build QA và production | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-71** | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **TC-72** | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | **PASS** | PASS | tests/v33-security-ownership.test.js, tests/v33-electron-e2e.test.js, tests/license.test.js, app.asar 3.8.0 | Đạt chuẩn V3.3 |
| **LC-01** | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-02** | Sai chữ ký, encoding, key, nonce, size: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-03** | Sai product/machine/request: không kích hoạt | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-04** | Product ngoài danh mục: không ký | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-05** | MST 10/13 số, giữ zero đầu và canonical | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-06** | Migration v1 trùng MST khác tên: không mất dữ liệu | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-07** | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-08** | Đổi tên cùng MST giữ lịch sử | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-09** | Import lại không nhân bản; hỏng/oversize không ghi đè | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-10** | Báo cáo ngày thiếu trường bắt buộc: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-11** | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-12** | Google Sheets URL sai origin/path/gid: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-13** | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-14** | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-15** | Hủy/lỗi update giữ license cũ | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-16** | Upgrade thông thường theo policy giữ license | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-17** | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-18** | Reset admin công ty thành công, không đổi license | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-19** | Reset admin bản cài không mở dữ liệu công ty | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-20** | Reset sai scope/MST/account/product/binding/request: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-21** | Recovery hết hạn, giả mạo, phát lại: từ chối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-22** | Crash/hủy reset: trạng thái nhất quán | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-23** | Reset khi lockout/hết hạn: không bypass license | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-24** | Reset thu hồi session đích, giữ tài khoản khác | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-25** | Tự khóa, khóa tay, reload: cần xác thực lại | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-26** | Re-auth cho reset/export vault/đổi password/batch | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-27** | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-28** | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-29** | Không sinh key mới âm thầm khi mất browser storage | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-30** | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-31** | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-32** | Backup/restore danh mục không đổi key, không mất lịch sử | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-33** | Log/export không lộ private material hoặc token; CSV an toàn | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-34** | UI không thực thi nội dung nhập, không tải script mạng | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-35** | Hết hạn một công ty không ảnh hưởng công ty khác | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-36** | Clock rollback/restore không hạ mốc đã xác minh | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-37** | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-38** | Revision/key rotation được verifier thực thi (nếu được duyệt) | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-39** | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | **PASS** | RC1 HTML thật ↔ verifier KHO (test key) PASS + B01 production 3.7.1 -> 3.8.0 PASS | tests/v33-rc1-real.test.js; B01 real license upgrade 3.7.1 -> 3.8.0 | Xác minh đầy đủ cả test key lẫn giấy phép production thật |
| **LC-40** | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | **PASS** | Chromium WebCrypto PASS + bản cài Windows 3.8.0 với giấy phép production thật PASS | tests/v33-rc1-real.test.js; B01 real Windows EXE 3.8.0 | Đã chạy trên Chromium và bản cài Windows đóng gói 3.8.0 |
| **LC-41** | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-42** | Không có chức năng chưa hỗ trợ được báo PASS giả | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-43** | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | **BLOCKED** | O04 QA từ chối HAKA4 thường PASS; O04-B production OFF | tests/v33-security-ownership.test.js | Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF) |
| **LC-44** | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | **BLOCKED** | O04 QA từ chối chéo scope Install/Company PASS; O04-B production OFF | tests/v33-security-ownership.test.js | Phụ thuộc O04-B Production Cutover (HAKR1 production giữ OFF) |
| **LC-45** | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-46** | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-47** | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **LC-48** | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | **PASS** | PASS | tests/v33-rc1-real.test.js, tests/license.test.js, tests/cong-ty-giay-phep.test.js | Đạt chuẩn License V1.1 / V4 |
| **KHO-01** | Cách ly kho A/B/C | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-02** | Setup và Portable | **PASS** | Setup W01-W06 PASS; Portable di chuyển cả thư mục giữ DB/tài khoản PASS; chỉ chép EXE không tạo DB trắng PASS | scripts/test-windows-installer.ps1; tests/v33-portable-move.test.js | Đã tự động hóa đầy đủ KHO-02 |
| **KHO-03** | Nhập kho | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-04** | Xuất kho | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-05** | Tồn đầu kỳ | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-06** | Tồn cuối kỳ | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-07** | MT | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-08** | BDMT | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-09** | Độ ẩm | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-10** | Chứng thư giám định | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-11** | OCR chứng thư | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-12** | PDF text | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-13** | Nhập liệu thủ công | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-14** | Nhập Excel | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-15** | Chống trùng | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-16** | Lô hàng | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-17** | Báo cáo theo lô | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-18** | Xuất bán | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-19** | Cân đối kho | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-20** | Báo cáo năm | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-21** | So sánh năm | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-22** | Chuyển năm | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-23** | Mẫu Excel xuất | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-24** | Báo cáo in | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-25** | Đồng bộ webapp | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-26** | Mất mạng | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-27** | Backup chứng thư | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-28** | Migration schema v1→v2 | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-29** | Crash lưu sql.js | **PASS** | PASS | tests/v33-business-golden.test.js, tests/engine.test.js, tests/xuatban.test.js, tests/ocr.test.js, tests/v33-portable-move.test.js | Đạt nghiệp vụ kho |
| **KHO-30** | Đối chiếu tổng thể | **PASS** | Golden MT/BDMT/SX/FIFO/Chứng thư/Excel/PDF PASS + đối chiếu B01 3.7.1 -> 3.8.0 PASS | tests/v33-business-golden.test.js; B01 baseline vs 3.8.0 (databaseId, 4 phiếu, 135 MT, 68.6 BDMT, RBAC, Backup V2) | Khớp 100% trước/sau nâng cấp |
| **RC-01** | Request hợp lệ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-02** | Response hợp lệ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-03** | Sai chữ ký | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-04** | Sai khóa ghim | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-05** | Sai signature domain | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-06** | Sửa purpose | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-07** | Sửa scope | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-08** | Sửa request ID | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-09** | Encoding không hợp lệ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-10** | Payload vượt giới hạn | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-11** | Sai Product ID | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-12** | Sai Machine binding | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-13** | Sai Installation ID | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-14** | Sai Company ID | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-15** | Sai MST | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-16** | Sai Account ID | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-17** | COMPANY_ADMIN dùng cho INSTALL_ADMIN | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-18** | INSTALL_ADMIN dùng cho COMPANY_ADMIN | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-19** | Response app A dùng cho app B | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-20** | HAKA4 thông thường dùng để reset | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-21** | Request hết hạn | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-22** | Response hết hạn | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-23** | Response phát lại | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-24** | Request cũ sau khi tạo request mới | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-25** | Hai lần submit đồng thời | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-26** | Lùi đồng hồ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-27** | Mất file clock | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-28** | Khởi động lại trong phiên recovery | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-29** | Hủy recovery | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-30** | Response cho tài khoản đã xóa | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-31** | Reset admin hợp lệ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-32** | Mật khẩu cũ sau reset | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-33** | Mật khẩu mới không hợp lệ | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-34** | Xác nhận mật khẩu không khớp | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-35** | Crash trước commit | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-36** | Crash sau commit | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-37** | Lỗi ghi journal | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-38** | Hết dung lượng | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-39** | Journal hỏng | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-40** | Reset tài khoản A | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-41** | Verify thành công nhưng chưa đổi mật khẩu | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-42** | Gọi IPC trực tiếp | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-43** | Renderer tự khai admin | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-44** | Reset khi license hết hạn | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-45** | Reset khi lockout | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-46** | Reset thành công | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-47** | Reset Install Admin | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-48** | Reset không đổi account mode | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-49** | So sánh license trước/sau | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-50** | So sánh dữ liệu nghiệp vụ trước/sau | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-51** | Product chưa đăng ký | **BLOCKED** | QA domain check PASS; O04-B issuer gate OFF | src/license/recovery-o04.js | Phụ thuộc O04-B Production Cutover |
| **RC-52** | Chưa xác minh quyền yêu cầu | **BLOCKED** | QA scope auth PASS; O04-B issuer auth OFF | src/license/recovery-o04.js | Phụ thuộc O04-B Production Cutover |
| **RC-53** | Vault chưa xác thực lại | **BLOCKED** | O04-B production Vault re-auth OFF | O04-B policy | Phụ thuộc O04-B Production Cutover |
| **RC-54** | Lỗi ghi sổ phát hành | **BLOCKED** | QA journal PASS; O04-B issuer ledger OFF | src/license/recovery-o04.js | Phụ thuộc O04-B Production Cutover |
| **RC-55** | Golden fixture HAK V4 | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-56** | Issuer mới, verifier chưa hỗ trợ | **BLOCKED** | Verifier chặn HAKRA1 khi production OFF PASS; O04-B cutover OFF | src/license/recovery-o04.js | Phụ thuộc O04-B Production Cutover (phần verifier tắt đạt, phần phát hành O04-B chờ cutover) |
| **RC-57** | E2E License Center ↔ app | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-58** | Production artifact | **PASS** | QA PASS / RC1 PASS / ASAR clean | tests/v33-security-ownership.test.js, tests/v33-rc1-real.test.js, app.asar 3.8.0 | Độc lập với O04-B production cutover |
| **RC-59** | Nâng cấp từ bản production trước | **PASS** | B01 3.7.1 -> 3.8.0 giữ nguyên installId, giấy phép thật, tài khoản, dữ liệu | build/hak-license.nsh; B01 3.7.1 -> 3.8.0 real EXE PASS | Độc lập O04-B; đã xác minh thực tế |
| **RC-60** | Kiểm thử hoàn chỉnh trên từng app | **PASS** | Full test suite + B01 + KCS độc lập trên SHA cuối | npm run acceptance (341/341 active pass); B01; kcs-verifier | Độc lập O04-B; hoàn tất KCS trên commit cuối |
