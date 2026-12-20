# Cấp phép HAK — Kho dăm keo HAK

- **Mã cấp phép:** `com.hakgroup.khodamkeo` (`license-config.json`). Lấy từ `build.appId` = `vn.hak.khodamkeo`; **không đổi** sau khi phát hành vì HAK cấp phép theo mã này. `appId` và tên hiển thị của app giữ nguyên.
- **Khóa công khai HAK:** `HAK-PublicKey.jwk` (Ed25519), đóng gói cùng app (`build.files` có `licensing/**`) nên app kiểm tra được khi chạy offline. Mỗi lần dùng, app đối chiếu SHA-256 của 32 byte khóa với giá trị ghim trong `src/license/issuer-key.js` (`d30874bf…7b34a`).
- **Tải / kiểm tra khóa:** `npm run license:key` (tải từ URL chính thức rồi kiểm tra) · `npm run license:verify` (chỉ kiểm tra file đã lưu). `npm run dist` tự chạy bước tải + kiểm tra trước khi đóng gói; tải thất bại hoặc khóa sai (không phải OKP/Ed25519, x ≠ 32 byte, có trường khóa riêng `d`, SHA-256 sai) thì **dừng đóng gói**.

## Luồng cấp phép
1. Sau mỗi lần **cài / cài lại / nâng cấp** (bộ cài ghi `hak-install-id.txt` mới cạnh file exe — `build/hak-license.nsh` (đặt ở `build.nsis.include`; tự nạp thêm `build/installer.nsh` nếu có nên không xung đột với PR khác cùng sửa bộ cài)), mở app → màn kích hoạt tạo **yêu cầu `HAK4.…` mới** (mã ứng dụng + mã máy + nonce + khóa X25519).
2. Gửi mã cho HAK; HAK dùng `HAK-CapPhep.html` để tạo **mã phản hồi `HAKA4.…`** và file **`.haksetup`**.
3. Nhập mã phản hồi (kiểm chữ ký Ed25519) → chỉ khi hợp lệ mới nạp được file `.haksetup` (kiểm chữ ký, đúng yêu cầu của lần cài này, đúng ứng dụng, đúng máy, còn hạn, giải mã xác thực).
4. Giấy phép lưu ở `userData/license/license.json` (tách khỏi thư mục dữ liệu kho và bản sao lưu). **Mỗi lần mở app**, trước màn hình chính, app xác minh lại: chữ ký Ed25519 (mã phản hồi + file), mã sản phẩm, **định danh máy thực tế** (MachineGuid + seri bo mạch/UUID/ổ đĩa, cùng thuật toán `LicenseProtocol.cs`), hạn dùng và mã lần cài.

Phần cấu hình công ty trong `.haksetup` (nếu có) được giải mã để xác thực nhưng **không áp dụng**: dữ liệu nghiệp vụ và cấu hình vẫn theo thiết kế của app này.

## Chạy thử / QA
- Chạy từ mã nguồn (`npm start`) **không** bắt buộc cấp phép. Để thử: `HAK_LICENSE_ENFORCE=1`, `HAK_LICENSE_QA_KEY=<JWK công khai QA>`, và trên máy không phải Windows thêm `HAK_LICENSE_QA_MACHINE='{"machineGuid":"…","board":"…"}'`. **Bản đã đóng gói bỏ qua cả ba biến QA** và luôn dùng khóa HAK chính thức + máy thật.
- Test: `tests/license.test.js` (giao thức, từ chối sai app/máy/lần cài/hết hạn/bị sửa), `tests/license-interop.test.js` (đối chiếu với `HAK-CapPhep.html` thật, bản trong `tests/fixtures/`), `tests/license-windows.test.js` (định danh máy thật, chạy trên Windows CI). Chạy app Electron thật: `xvfb-run -a node scripts/verify-license-e2e.js`.

## Quên mật khẩu quản trị (khôi phục bằng cấp phép)
- Chế độ nhiều tài khoản: màn đăng nhập có nút **Quên mật khẩu quản trị**. Bấm vào tạo một yêu cầu `HAK4.` mới (lưu ở `userData/license/reset-pending.json`, riêng với yêu cầu kích hoạt) để gửi HAK.
- HAK cấp mã `HAKA4` và file `.haksetup` trên HTML quản trị như hiện nay (HTML dùng chung, không đổi).
- App kiểm tra bằng đúng bộ xác minh cấp phép: chữ ký HAK, yêu cầu còn chờ, đúng ứng dụng và máy, còn hạn. Hợp lệ thì yêu cầu bị hủy (dùng một lần) và cho đặt mật khẩu quản trị mới trong 10 phút; tên đăng nhập và dữ liệu kho giữ nguyên.
- Mỗi lần khôi phục ghi nhật ký `AUTH_RESET_BY_LICENSE` (ghi trước khi đổi mật khẩu; không ghi được nhật ký thì không đổi). Phản hồi của lần kích hoạt cũ hoặc của yêu cầu đã thay không dùng được.

## Thông tin công ty trong giấy phép (từ 3.7.0)
- `licensing/HAK-CapPhep.html` là bản sao ghim của công cụ cấp phép gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong repo HAK_BAOCAONGAY (nguồn và SHA-256 ghi ở `capphep-nguon.json`, test `tests/capphep-nguon.test.js` kiểm). Không sửa tại đây: sửa ở repo gốc rồi chép lại nguyên tệp vào đây và vào `tests/fixtures/`, cập nhật SHA-256. Công cụ gửi thông tin công ty trong `.haksetup` cho mọi app trong danh mục được cấp phép. Bắt buộc: tên công ty, địa chỉ, mã số thuế (10 số, 10 số-3 số chi nhánh hoặc 13 số liền; công cụ chuẩn hóa về dạng có gạch nối) và số điện thoại; nhà máy tùy chọn; Báo cáo ngày cần thêm địa chỉ thu mua, mã HS và link Google Sheets; Quản lý xuất hàng cần mã HS.
- App đối chiếu: trường trùng (tên, địa chỉ, mã số thuế) lấy theo giấy phép và khóa; trường còn lại sửa tay. Dữ liệu trên máy gắn với một mã số thuế; sai mã số thuế → không mở app / không đặt lại mật khẩu, báo rõ lý do.
- Đổi thông tin công ty: sửa trong công cụ cấp phép → cấp lại mã + file → Cài đặt → Đơn vị → **Cập nhật giấy phép**.
