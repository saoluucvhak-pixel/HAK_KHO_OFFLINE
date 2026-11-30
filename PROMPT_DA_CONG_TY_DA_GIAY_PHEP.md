# PROMPT — Nhiều công ty / nhiều giấy phép trong một app (Kho dăm keo HAK)

> Dán nguyên văn phần dưới vạch cho Claude Code (hoặc dev) khi triển khai. Đã đối chiếu với code ở `master` (v3.7.1).

---

## 1. Bối cảnh — hiện trạng đã kiểm tra trong code

Giấy phép HAK hiện chỉ phục vụ **1 công ty / 1 lần cài / 1 máy**:

| Thành phần | Hiện trạng | File |
|---|---|---|
| Giấy phép | 1 file `userData/license/license.json` (+ `pending.json`, `reset-pending.json`, `renew.flag`, `clock.json`, `expiry-warned.txt`, `install-mode-used.txt`) | `src/license/index.js`, `src/main.js` |
| Ràng buộc | Mỗi giấy phép gắn: `product` (`com.hakgroup.khodamkeo`) + định danh máy + **mã lần cài** (`hak-install-id.txt`) + khóa X25519 của đúng yêu cầu `HAK4.` đã tạo | `protocol.js`, `device.js` |
| Công ty | `.haksetup` mã hóa AES-GCM chứa `TenCty, DiaChi, MST, SDT, DiaChiThuMua, MaHS, NhaMay`; app đọc lại mỗi lần mở | `protocol.js` (`normalizeCompany`) |
| Dữ liệu | 1 thư mục dữ liệu (`kho.sqlite`, `backups`, `ChungThu`, `LuuTru`) gắn **1 MST** (`meta.giayPhepCongTy`) | `db.js` `getCompanyBinding/applyLicensedCompany`, `paths.js` |
| Khác MST | Dữ liệu MST A + giấy phép MST B → **chặn**; cài mới → hỏi rồi *tách* dữ liệu cũ sang `DuLieuCu_<MST>_<time>/` | `company-check.js`, `main.js` `separateForNewCompany` |
| Tài khoản | 1 tài khoản quản trị toàn app (`userData/tai_khoan.json`, mode `single`/`account`, scrypt, khóa tạm khi nhập sai) | `src/account.js` |
| Cập nhật giấy phép | Cài đặt → Đơn vị → "Cập nhật giấy phép…" → ghi `renew.flag` → relaunch → màn kích hoạt | `view-cai-dat.js`, `main.js` `license:renew` |
| Cấp phép (phía HAK) | `licensing/HAK-CapPhep.html` đã có danh sách nhiều công ty (`savedCompany`, Thêm/Xuất/Nhập danh sách) nhưng mỗi lần chỉ cấp **1 phản hồi cho 1 mã yêu cầu** | `licensing/HAK-CapPhep.html` |

Hệ quả: một máy kế toán/kho phụ trách nhiều pháp nhân (HAK, HAKQN, Hiệp Vĩnh An…) hiện phải cài nhiều bản hoặc đổi thư mục dữ liệu thủ công, và mỗi lần đổi công ty đều dính cảnh báo "khác mã số thuế".

## 2. Mục tiêu

Trong **một bản cài**, người dùng có nhiều **Hồ sơ công ty** (mỗi hồ sơ = 1 giấy phép HAK + 1 bộ dữ liệu + 1 tài khoản riêng), và có thể:

1. **Chọn công ty / tài khoản** ngay khi mở app (và đổi công ty khi đang dùng).
2. **Tạo mới giấy phép** = thêm công ty mới (quy trình HAK4 → HAKA4 → `.haksetup`).
3. **Cập nhật giấy phép** (gia hạn, đổi thông tin công ty) cho **từng** công ty, không ảnh hưởng công ty khác.
4. **Dữ liệu tách biệt hoàn toàn** giữa các công ty; không bao giờ lẫn số liệu, chứng thư, bản sao lưu, tài khoản.

Không đổi: giao thức `HAK4/HAKA4/.haksetup`, khóa công khai ghim, `product`, `appId`, `HAK-CapPhep.html` (dùng chung, không sửa tương thích).

## 3. Thiết kế yêu cầu

### 3.1 Cấu trúc lưu trữ (Hồ sơ công ty)
```
userData/
  companies.json              # sổ đăng ký: [{id, mst, ten, dir, createdAt, lastUsedAt, status}], activeId
  companies/<id>/             # id = MST chuẩn hóa (vd 0401447476-001) — duy nhất
    license/                  # license.json, pending.json, reset-pending.json, renew.flag, expiry-warned.txt
    DuLieu/                   # kho.sqlite, backups, ChungThu, LuuTru, loi.log
    tai_khoan.json            # tài khoản riêng của công ty (mode single/account)
  license/clock.json          # DÙNG CHUNG toàn máy (chống lùi đồng hồ không được "sạch" bằng cách đổi công ty)
```
- `dir` dữ liệu có thể trỏ ra ngoài `userData` (giữ tính năng chọn thư mục dữ liệu hiện có, nay theo từng công ty; `cai_dat_may.json` giữ phần cài đặt theo máy).
- `createService({dir, ...})` đã nhận `dir` → khởi tạo **một service cho mỗi hồ sơ**; không tạo trạng thái toàn cục dùng chung giữa hồ sơ (`licSvc`, `licenseInfo`, `store`, `account` trong `main.js` hiện là singleton → phải theo hồ sơ đang mở).
- **Mã lần cài** (`hak-install-id.txt`) vẫn là của bản cài, dùng chung cho mọi hồ sơ. Hệ quả cần xử lý: cài lại/nâng cấp ⇒ **mọi** giấy phép hết hiệu lực (xem 3.5).

### 3.2 Màn mở app (Launcher) và luồng khởi động
Thứ tự trong `app.whenReady` (`main.js`): khóa một phiên → đọc `companies.json` (+ migrate, 3.6) → **Launcher** → mở hồ sơ đã chọn → cổng cấp phép → (đăng nhập) → `createWindow()`. Dữ liệu của một công ty chỉ được mở **sau khi** người dùng chọn công ty đó.
- Launcher là cửa sổ nhỏ riêng, theo mẫu `src/license/activate.html` + preload tối giản (`contextIsolation`, `sandbox`, không `nodeIntegration`; IPC qua `guard`).
- **Luôn hiện** khi có ≥ 1 hồ sơ (đổi công ty = thoát app, mở lại ra màn này). 0 hồ sơ → vào thẳng "Tạo công ty mới" (3.3).
- Mỗi thẻ: tên · MST · hạn giấy phép · huy hiệu trạng thái (`svc.check()` + `companyProblem` + `expiryNotice`) · chế độ đăng nhập của công ty (đọc `mode` trong `account` của hồ sơ: `account` / `single`) · lần dùng gần nhất. Hồ sơ hỏng vẫn hiện kèm lý do.
- **Mặc định cho lần sau**: ô "Đặt làm mặc định cho những lần mở sau" lưu `defaultId` trong `companies.json`; lần sau chọn sẵn + đặt tiêu điểm vào công ty đó (không bỏ qua màn). Mặc định bị gỡ/hỏng → công ty dùng gần nhất.
- **Không giới hạn số công ty** trên một app / một máy (đã chốt): không đặt hằng số trần; Launcher có ô tìm theo tên/MST, sắp xếp theo lần dùng gần nhất, cuộn danh sách; chỉ tính trạng thái giấy phép từ tệp giấy phép của từng hồ sơ (không mở CSDL của công ty khác) nên vẫn nhanh khi có hàng chục công ty.
- Nút **Tạo công ty mới** luôn hiện; nút phụ trên thẻ: *Cập nhật giấy phép*, *Gỡ khỏi danh sách*.
- Chọn công ty X → bấm *Mở*:
  1. `LicenseService(X).check()`; lỗi → màn giấy phép của X (cập nhật / cấp lại), dừng.
  2. Mở `Store` của X (`companies/<id>/data` hoặc `dataDir` trong sổ); khớp MST (`getCompanyBinding`).
  3. Đọc `mode` của `openAccount(<thư mục hồ sơ X>)`:
     - `account` → hiện form đăng nhập ngay trên Launcher: **tên đăng nhập điền sẵn** (lưu tên gần nhất trong hồ sơ), **mật khẩu để trống, không lưu**; sai → khóa tạm theo `dang_nhap_sai.json` của hồ sơ; có liên kết "Quên mật khẩu" (3.4). Đúng → vào app.
     - `single` → **vào thẳng app**. Chế độ này do chính công ty đó quy định trong Cài đặt → Tài khoản (đã có `useSingle/enable`); Launcher chỉ đọc, không đổi.
  4. `bindLicensedCompany`, cảnh báo hết hạn, `writeClock`, rồi `createWindow()`.
- Không còn biến toàn cục dùng chung: `store`, `account`, `licSvc`, `licenseInfo`, `renewFlagFile`, `expiryWarnedFile`, `modeUsedFile` đều suy ra từ hồ sơ đang mở.

### 3.3 Tạo công ty mới (tạo giấy phép + thư mục dữ liệu mới) — xong vào app luôn
Bắt đầu từ nút **Tạo công ty mới** ở Launcher (hoặc tự động khi chưa có công ty nào).
1. Hồ sơ tạm `pending` + `pending.json` riêng; `P.newSession(PRODUCT, machine)` → mã `HAK4.…` **mới cho từng công ty** (không dùng chung khóa/nonce). Màn kích hoạt (`activate.html`) giữ 3 bước: ① sao chép yêu cầu → ② nhập `HAKA4` → ③ nạp `.haksetup`.
2. Sau khi hợp lệ: MST từ giấy phép làm `id`; **trùng MST → từ chối** (hướng dẫn dùng *Cập nhật giấy phép*, yêu cầu giữ nguyên để HAK cấp lại đúng).
3. **Chọn thư mục lưu dữ liệu mới** (bắt buộc, trước khi hoàn tất): gợi ý `userData/companies/<MST>/data`; cho chọn thư mục khác (dùng `dialog.showOpenDialog`, tạo thư mục con `<MST>` bên trong). Điều kiện: trống/mới, ghi được, đủ dung lượng, **không** trùng hay lồng với thư mục dữ liệu công ty khác; thư mục đã có `kho.sqlite` ⇒ từ chối (không nhập nhầm dữ liệu công ty khác; dùng đường khôi phục sao lưu riêng). Lưu `dataDir` vào sổ.
4. Hoàn tất như một giao dịch (lỗi bước nào hoàn tác tất cả): tạo `kho.sqlite` trống; `applyLicensedCompany(company, {mode:'new'})`; **ghi `{ "mode": "single" }` vào `account` của hồ sơ ngay từ đầu** (mặc định "1 người sử dụng", không tạo tài khoản; hiện tại cấu hình mới có mode `setup` nên phải ghi rõ `single`); audit `COMPANY_ADDED_BY_LICENSE`; cập nhật sổ `status:'active'`.
5. **Vào app ngay** với công ty vừa tạo (không quay lại Launcher, không hỏi đăng nhập). Có thể hỏi một lần "Đặt làm công ty mặc định?". Người dùng muốn dùng tài khoản thì bật sau ở Cài đặt → Tài khoản của công ty đó.
6. Hủy giữa chừng ⇒ xóa hồ sơ tạm + thư mục tạm; không động đến hồ sơ khác.

### 3.4 Cập nhật giấy phép (theo từng công ty)
- `renew.flag` chuyển thành theo hồ sơ (`companies/<id>/license/renew.flag`). Nút "Cập nhật giấy phép…" nằm trong thẻ công ty ở màn chọn và trong Cài đặt → Đơn vị của công ty đang mở.
- Quy tắc giữ nguyên: giấy phép mới **phải cùng MST** với hồ sơ; khác MST ⇒ từ chối, giữ giấy phép cũ, nêu rõ tên + MST hai bên (không được tạo hồ sơ mới ngầm, không tách dữ liệu trong luồng này). Đóng màn kích hoạt khi đang cập nhật ⇒ giữ giấy phép cũ.
- Cập nhật thành công: đồng bộ `tên/MST/địa chỉ` vào `meta.company` của dữ liệu hồ sơ đó (đã có `applyLicensedCompany`), thông báo diff, ghi audit `COMPANY_UPDATED_BY_LICENSE`, đặt lại `expiry-warned` của hồ sơ.
- Cảnh báo sắp hết hạn (7 ngày, 1 lần/ngày) chạy **theo từng hồ sơ**; màn chọn công ty hiện huy hiệu cảnh báo cho mọi hồ sơ sắp hết hạn, kể cả hồ sơ đang không mở.
- Quên mật khẩu quản trị: luồng `reset-pending.json` chạy **theo hồ sơ**; đối chiếu MST của file với **dữ liệu của hồ sơ đó**.

### 3.5 Cài lại / nâng cấp / đổi máy
- Cài mới hoặc cài lại ⇒ mã lần cài đổi ⇒ **tất cả** hồ sơ báo "Cần cấp lại". Với nâng cấp (`hak-install-mode.txt = update`) vẫn giữ dữ liệu như hiện nay.
- Thêm **"Cấp lại hàng loạt"**: một màn liệt kê N hồ sơ cần cấp lại, tạo N mã `HAK4` (copy từng mã hoặc "Sao chép tất cả" dạng `Tên — MST — mã`), sau đó nhập lần lượt `HAKA4` + `.haksetup` cho từng hồ sơ. Mỗi hồ sơ độc lập: lỗi một hồ sơ không chặn hồ sơ khác.
- Chế độ **cài mới** cho máy có hồ sơ cũ: hỏi rõ muốn *giữ danh sách công ty* hay *bắt đầu trống*; không tự xóa/tách dữ liệu hồ sơ nào (thay cho `separateForNewCompany` hiện chỉ xử lý 1 công ty).

### 3.6 Migration từ bản 1-công-ty (bắt buộc, không mất dữ liệu)
- Lần đầu mở bản mới với dữ liệu cũ: tạo `companies.json`, **di chuyển (rename, không copy-xóa)** `license/*` và `tai_khoan.json` hiện có vào `companies/<MST>/`; thư mục dữ liệu hiện hành (kể cả `duLieuDir` tùy chỉnh) được gán làm `dir` của hồ sơ — **không di chuyển file dữ liệu lớn** nếu đã ở thư mục tùy chỉnh.
- Dữ liệu chưa gắn MST + giấy phép hợp lệ ⇒ gắn theo `company-check.assess` như hiện nay (refresh / bind / confirm / warn).
- Tạo bản sao lưu `kho.sqlite` trước khi migrate; migrate chạy theo bước có thể làm lại (idempotent), lỗi giữa chừng ⇒ hoàn tác về trạng thái cũ (cùng tinh thần `undoSeparation`).
- Hướng dẫn trong `DATABASE_MIGRATION.md`: thêm mục cấu trúc mới + cách quay lui.

### 3.7 Thông tin công ty: trường `*` theo giấy phép, không sửa trong app
Hiện trạng: `CO_LICENSED = ['ten','mst','diaChi']` (`renderer-src/modules/bao-cao-in.js:9`); form ở `view-cai-dat.js` (`pDonVi`) đặt `readonly` và bỏ qua khi lưu (`co_save`) — **chỉ chặn ở renderer**; `store.applyLicensedCompany` cũng chỉ đồng bộ 3 trường này, trong khi công cụ cấp phép **bắt buộc** thêm `SDT` (và `MaHS` cho Báo cáo ngày / Quản lý xuất hàng).

Yêu cầu:
- **Danh sách trường khóa theo giấy phép** = `TenCty`, `DiaChi`, `MST`, `SDT` (bắt buộc ở công cụ cấp phép) + `MaHS`, `NhaMay`, `DiaChiThuMua` **khi giấy phép có giá trị** (trống thì cho nhập tay). Tạo **một hằng số/hàm duy nhất** dùng cho form, kiểm tra khi lưu và `applyLicensedCompany` (map `TenCty→ten`, `DiaChi→diaChi`, `MST→mst`, `SDT→sdt`, `MaHS→maHS`…; đối chiếu đúng khóa trong `meta.company`).
- **Giao diện**: nhãn trường khóa có **dấu `*`** + chú thích đầu form "`*` Thông tin theo giấy phép HAK — không sửa trong app"; ô `readonly` có biểu tượng khóa; nút **"Cập nhật giấy phép…"** ngay cạnh. Nhóm không khóa (nơi lập, người lập, kế toán trưởng, giám đốc…) vẫn sửa và lưu như cũ.
- **Cưỡng chế ở tiến trình chính** (không chỉ renderer): handler lưu dữ liệu/cấu hình công ty trong `main.js`/`db.js` so với `licenseInfo.company`, trường khóa nào khác giấy phép thì **đặt lại theo giấy phép** và ghi audit `LOCKED_FIELD_RESET`; nhập JSON trao đổi (`view-trao-doi-json.js`, `import-kho-cu.js`) và khôi phục bản sao lưu cũng đi qua cùng kiểm tra.
- **Luồng đổi duy nhất**: bấm *Cập nhật giấy phép* → (relaunch theo hồ sơ) màn kích hoạt: ① **mã yêu cầu `HAK4` mới** → HAK sửa thông tin trong `HAK-CapPhep.html` → ② nhập **mã phản hồi `HAKA4`** → ③ nạp **file `.haksetup`** (đúng thứ tự hiện có: chưa nhập mã phản hồi hợp lệ thì không nạp file; file phải đúng yêu cầu vừa tạo). Không có đường sửa tay thay thế.
- Sau khi nạp: `applyLicensedCompany` đồng bộ các trường khóa; hiện hộp "cũ → mới" (`noticeFor`) và ghi `COMPANY_UPDATED_BY_LICENSE` kèm từng trường đổi. **Đổi MST không được coi là cập nhật** (khác MST ⇒ từ chối theo 3.4).
- Tài liệu/báo cáo đã in giữ thông tin cũ; chỉ bản tạo sau cập nhật dùng thông tin mới.
- Test: `tests/cong-ty-giay-phep.test.js` thêm ca — lưu trực tiếp trường khóa (qua IPC, bỏ qua UI) bị từ chối/đặt lại; nhập sao lưu có công ty khác giấy phép bị đặt lại; `SDT` được đồng bộ; trường tự do vẫn lưu được; đổi trường khóa chỉ thành công qua đủ 3 bước.

### 3.8 Bộ cài (NSIS) và giao diện đồng bộ — theme kính sương mờ
**Hiện trạng đã kiểm tra**
- Bộ cài NSIS (`package.json` → `build.nsis`: `oneClick:false`, `allowToChangeInstallationDirectory:true`, `include:build/hak-license.nsh`). `hak-license.nsh` đã có trang tùy chỉnh *Cài mới / Cập nhật* (`HakModePage`), ghi `hak-install-mode.txt` và `hak-install-id.txt` cạnh exe; trang kết thúc ở `build/installer.nsh` (câu chữ vẫn nhắc "chọn một người hoặc tài khoản" → sửa theo luồng mới).
- Theme: token màu ở `src/renderer/index.html` (`html[data-skin="suong"|"luc"|"dem"…]`, mặc định `suong`; có test `tests/theme-kinh.test.js` kiểm AA). Lựa chọn skin lưu bằng **`localStorage "hak.kho.skin"` của cửa sổ chính** ⇒ cửa sổ kích hoạt (`src/license/activate.html`, có bảng màu riêng + `prefers-color-scheme`) và Launcher **không thấy** → hiện lệch theme với app.

**Yêu cầu giao diện**
- Tách token theme thành **một file dùng chung** (vd `src/renderer/theme.css`) mà `index.html`, `activate.html` và Launcher cùng nạp (CSP của `activate.html` đang `default-src 'none'; style-src 'self' 'unsafe-inline'` → nạp `'self'` được; cập nhật `scripts/build-renderer.js` nếu cần đóng gói). Cập nhật `tests/theme-kinh.test.js` đọc file mới; thêm test: activate/Launcher dùng đúng token, mặc định `suong`.
- Thêm **cấu hình cấp máy** `skin`, `mode` (sáng/tối), `background` vào `cai_dat_may.json` (`src/paths.js` đã có `readSettings/writeSettings`); app ghi mỗi khi người dùng đổi theme (kèm `localStorage` như cũ). Launcher/activate đọc qua preload (chỉ-đọc) trước khi mở dữ liệu; chưa có ⇒ `suong` + chế độ theo hệ điều hành.
- **Màn kích hoạt/cấp phép và Launcher** dùng kính sương mờ (`backdrop-filter` có dự phòng nền đặc khi không hỗ trợ), AA ≥ 4,5:1.
- **Bộ cài**: NSIS không chạy CSS ⇒ dùng bảng màu **Sương** sinh từ token lúc build (`MUI_BGCOLOR`, ảnh header/sidebar `build/*.bmp`, màu nsDialogs); biến thể sáng/tối đọc từ `theme.ini` do app ghi ở `userData` (`ReadINIStr`), máy mới ⇒ Sương sáng. Chỉ làm đẹp trong khả năng của NSIS; **không** dựng lại bộ cài bằng công nghệ khác.

**Luồng trang của bộ cài (thay trang *Cài mới / Cập nhật* hiện tại)**
```
Phát hiện dữ liệu có sẵn  = registry InstallLocation | $INSTDIR\hak-install-id.txt
                            | %APPDATA%\<app>\companies.json | kho.sqlite ở DuLieu / duLieuDir (cai_dat_may.json)
 ├─ KHÔNG có ─► 1 lựa chọn: (●) Cài đặt mới – dữ liệu mới
 │             → thư mục CÀI ĐẶT → thư mục LƯU TRỮ DỮ LIỆU → thư mục SAO LƯU → CHẾ ĐỘ SỬ DỤNG → cài → hoàn tất
 └─ CÓ ─► 2 lựa chọn (kèm tóm tắt đọc từ %APPDATA%\<app>\data-summary.ini: công ty · MST · đường dẫn · cập nhật lúc)
        (●) Tiếp tục với dữ liệu có sẵn → thư mục cài (mặc định = thư mục cũ) → cài (mode=update)
        ( ) Tạo mới dữ liệu             → thư mục CÀI ĐẶT → thư mục DỮ LIỆU MỚI → thư mục SAO LƯU → CHẾ ĐỘ SỬ DỤNG → cài (mode=new, dataDir=…, backupDir=…, accountMode=…)
```
- `data-summary.ini` do app ghi mỗi lần đóng (không đọc SQLite từ NSIS). `hak-install-mode.txt` đổi sang dạng `mode=new|update` + `dataDir=` (đọc tương thích với bản cũ chỉ có `new`/`update`); app đọc ở lần mở đầu rồi ghi vào `install-mode-used.txt` (đã có) để không áp dụng lại.
- Màn thư mục dữ liệu: ghi được, đủ dung lượng, **mới/trống**, không trùng hay lồng với thư mục dữ liệu hiện có; gợi ý nằm **ngoài** thư mục cài.
- Cài im lặng `/S`: có dữ liệu ⇒ `update`, chưa có ⇒ `new`; hỗ trợ `/D=` và `/DATADIR=`. Gỡ cài đặt giữ dữ liệu (`deleteAppDataOnUninstall:false`, đã có).
- Bỏ câu "chọn một người hoặc tạo tài khoản" ở `installer.nsh`; thay bằng nội dung phù hợp ("mở app để chọn công ty / tạo công ty mới").

**Trang cấu hình thêm của bộ cài (chỉ ở `new`)**
- **Thư mục sao lưu** (trang riêng, sau trang dữ liệu): kiểm ghi được + dung lượng, cảnh báo nếu trùng thư mục dữ liệu; mặc định khác ổ nếu có. Hiện app sao lưu vào `backups/` trong thư mục dữ liệu (`db.js`, `separateDataDir` có tên `backups`) → thêm khả năng cấu hình thư mục sao lưu theo công ty: `<backupDir>/<MST>/`, đổi được ở Cài đặt → Thư mục lưu dữ liệu (chỉ quản trị).
- **Chế độ sử dụng**: ( ) 1 người sử dụng ( ) Tài khoản phân quyền; chọn phân quyền ⇒ bắt buộc tạo **tài khoản quản trị** (tên + mật khẩu + nhập lại). Ánh xạ `account.js`: `single` / `account`.
- **Mật khẩu không được ghi dạng rõ** (đĩa, dòng lệnh, nhật ký NSIS). **Đã chốt:** `hak-install-mode.txt` chỉ ghi `accountMode=roles` + `adminUser=<tên>`; mật khẩu nhập ở **màn "Thiết lập ban đầu"** ở lần mở đầu (cùng theme, không bỏ qua được) rồi băm scrypt như `account.js`. Phương án băm ngay trong NSIS chỉ chấp nhận nếu có KDF an toàn (không có sẵn) ⇒ dùng đúng phương án đã chốt này.
- Chỉ là **mặc định cho công ty tạo ở lần mở đầu** (3.3); `update` không hiện các trang này. Tham số im lặng: `/BACKUPDIR=`, `/ACCOUNTMODE=`, `/ADMINUSER=`.
- Sửa `HakModePage`/`customPageAfterChangeDir` trong `build/hak-license.nsh` để chèn các trang; vẫn chỉ nạp `build/installer.nsh` khi tồn tại (ràng buộc `-WX`).

**Lần mở app đầu sau khi cài** (`main.js`, thay `installMode()`/`separateForNewCompany` chỉ xử lý 1 công ty)
| Lúc cài | App làm |
|---|---|
| `new` (cài mới / tạo mới dữ liệu) | Vào **Tạo công ty mới** (3.3) với `dataDir` từ bộ cài điền sẵn; công ty cũ (nếu có) giữ nguyên ở Launcher |
| `update` (tiếp tục dữ liệu có sẵn) | Launcher; khi mở một công ty → màn giấy phép **đối chiếu** như dưới |

**Đối chiếu dữ liệu có sẵn ↔ giấy phép (chỉ ở `update`)** — dùng lại `company-check.assess` + `companyProblem`:
1. So thông tin đã gắn trong dữ liệu (`getCompanyBinding`, `meta.company`: tên, MST, địa chỉ, SĐT) với `.haksetup`.
2. **MST là khóa đối chiếu (đã chốt)** (`normalizeMst`). Trùng MST ⇒ mở; khác tên/địa chỉ/SĐT cùng MST ⇒ hiện bảng cũ → mới để xác nhận đồng bộ (`noticeFor`). Khác MST ⇒ **không mở** dữ liệu, nêu cả hai bên.
3. Khác MST: màn giấy phép chỉ đưa **hai lựa chọn**: **"Tạo dữ liệu và công ty mới với giấy phép này"** → luồng 3.3 (thư mục dữ liệu mới; dữ liệu cũ **giữ nguyên**, không gắn giấy phép mới, không tách ngầm — bỏ hành vi tách `DuLieuCu_<MST>…` tự động; vẫn hiện ở Launcher "cần giấy phép đúng công ty"); hoặc **"Xin cấp lại giấy phép đúng công ty"** (giữ yêu cầu).
4. Audit: `INSTALL_CONTINUE_MATCHED`, `INSTALL_CONTINUE_MISMATCH_NEW_COMPANY`.

**Kiểm thử**: máy sạch (1 lựa chọn + hai màn thư mục); máy có dữ liệu (2 lựa chọn + tóm tắt); `update` + cùng MST mở được, khác MST không mở và chọn "công ty mới" vẫn giữ dữ liệu cũ; `new` + `dataDir` điền sẵn ở 3.3; `/S` có/không dữ liệu; gỡ cài đặt giữ dữ liệu; theme: activate/Launcher/app cùng token, mặc định `suong`, đổi trong app → lần mở sau theo kịp; `tests/theme-kinh.test.js` xanh. CI Windows dựng bộ cài (`.github/workflows`) phải biên dịch được NSIS (cảnh báo bị coi là lỗi `-WX`, xem ghi chú trong `hak-license.nsh`).

### 3.9 Tài khoản nhiều người dùng và phân quyền (theo từng công ty)
Hiện trạng: `src/account.js` chỉ có **1 tài khoản** (`mode: single|account`, `username`, `salt`, `hash`; scrypt; khóa tạm `dang_nhap_sai.json`; `allowReset` 10 phút). Cần nâng thành **danh sách người dùng có vai trò**, vẫn tách theo hồ sơ công ty (`companies/<id>/tai_khoan.json`).
- Dữ liệu: `{ mode, users:[{username, role:'admin'|'entry'|'view', salt, hash, disabled, createdAt}] }`; tương thích ngược: tệp cũ `{mode:'account', username, salt, hash}` ⇒ tự chuyển thành 1 user `admin`.
- Vai trò: **Quản trị** (toàn quyền) · **Nhập liệu** (nghiệp vụ; **không** đổi thư mục lưu trữ/sao lưu, **không** nhập/cập nhật giấy phép) · **Xem** (chỉ xem/in theo cấu hình). Chế độ `single` = quyền Quản trị.
- Bảng quyền duy nhất (vai trò → tập quyền) dùng cho cả UI và IPC. **Cưỡng chế ở `main.js`**: mọi `ipcMain.handle` nhạy cảm (`dir:*`, `license:renew`, handler nạp `.haksetup`, tạo/gỡ công ty, khôi phục sao lưu `saoluu`, chốt kỳ, nhập `import-kho-cu`, quản lý người dùng, đổi chế độ tài khoản) kiểm quyền của phiên (`account.can(perm)`); từ chối ⇒ audit `PERMISSION_DENIED`. Chỉ ẩn nút ở `view-cai-dat.js`/`account-ui.js` không đủ.
- Trong ma trận: Nhập liệu **không** có `dir:set`, `dir:choose`, đổi thư mục sao lưu, `license:renew`, nạp giấy phép, tạo/gỡ công ty, quản lý người dùng, đổi chế độ; các quyền còn lại (sao lưu ngay, khôi phục, chốt kỳ, in/xuất cho Xem) (đã chốt: Xem được in/xuất; Nhập liệu được sao lưu ngay, không khôi phục / chốt kỳ).
- **Mật khẩu tối thiểu 8 ký tự** (`MIN_PASSWORD_LENGTH`, không toàn khoảng trắng) cho `enable/addUser/reset/đổi mật khẩu`; `login` không áp dụng (tài khoản cũ ngắn vẫn vào được).
- **Chặn khôi phục / nhập dữ liệu công ty khác** (`MST_MISMATCH`) ở `backup:restore`, `bundle:apply`, `lt:restore`, `ct:restore`, `state:save`; bản portable vào màn chọn công ty và hỏi cấu hình ở Thiết lập ban đầu.
- Quên mật khẩu bằng giấy phép (`resetSubmitSetup`) chỉ đặt lại **quản trị** và chỉ khi MST khớp dữ liệu của hồ sơ; không đụng người dùng khác. Không xóa/hạ quyền quản trị cuối cùng. `single → account` bắt buộc tạo quản trị; `account → single` chỉ quản trị + xác nhận mật khẩu, giữ danh sách người dùng.
- Launcher (3.2) hiện form đăng nhập theo `mode` của công ty; sau đăng nhập, vai trò quyết định menu/Cài đặt hiển thị.
- Test: ma trận vai trò × thao tác (qua giao diện và gọi thẳng IPC), `tests/account-reset.test.js` mở rộng, migration tệp tài khoản cũ, quản trị cuối cùng.

### 3.9b Công cụ cấp phép `licensing/HAK-CapPhep.html` — hiện trạng đã đối chiếu và cải tiến tùy chọn
File người dùng gửi (`HAK-CapPhep-MoiApp_2.html`) **trùng byte-với-byte** với `licensing/HAK-CapPhep.html` trong repo ⇒ không có thay đổi nào cần đồng bộ thêm. Những điểm rút ra từ công cụ:
- **Trường bắt buộc theo từng app** (quyết định trường khóa ở 3.7): mọi app bắt buộc `TenCty, DiaChi, MST, SDT` (SĐT ≥ 8 chữ số; MST 10 / 10-3 / 13 số, chuẩn hóa `0401447476-001`); `DiaChiThuMua` chỉ bắt buộc cho Báo cáo ngày; `MaHS` (đủ 10 số) chỉ bắt buộc cho `com.hakgroup.baocaongay` và `com.hakgroup.xuathang` — **không** bắt buộc với `com.hakgroup.khodamkeo`. ⇒ Với app này chỉ **4 trường `TenCty, DiaChi, MST, SDT` luôn có và luôn khóa `*`**; `MaHS/NhaMay/DiaChiThuMua` chỉ khóa khi giấy phép có giá trị (đúng như 3.7). Các link Google Sheets nằm trong `.haksetup` nhưng `normalizeCompany` của app chỉ đọc 7 trường (`TenCty, DiaChi, MST, SDT, DiaChiThuMua, MaHS, NhaMay`) — giữ nguyên.
- **Danh sách công ty của công cụ khóa theo TÊN** (`companyKey = TenCty` viết thường; trùng tên bị chặn) trong khi hệ thống chốt **MST là khóa**. Hệ quả: hai pháp nhân khác MST trùng tên không lưu được; cùng MST đặt hai tên lại lưu được thành hai bản.
- File tải về luôn tên cố định `HAK-CaiDat.haksetup` ⇒ cấp cho nhiều công ty dễ ghi đè/nhầm file.
- Mỗi lần chỉ xử lý **một** mã yêu cầu; không có nhật ký những gì đã cấp.

**Cải tiến cho công cụ — ĐÃ LÀM (3 mục 1–3 bên dưới; mục 4 không làm) (tương thích ngược, KHÔNG đổi giao thức `HAK4/HAKA4/.haksetup`, khóa, định dạng `hak-company-profiles-v1`, regex `product`)** — chỉ làm khi chủ sản phẩm duyệt, vì trước đây ghi "HTML dùng chung, không đổi":
1. Danh sách công ty **kiểm tra trùng theo MST chuẩn hóa**: cùng MST khác tên ⇒ cảnh báo/hỏi cập nhật bản đã có; cùng tên khác MST ⇒ cho phép nhưng cảnh báo. Danh sách cũ vẫn nạp được.
2. Tên file tải: `HAK-CaiDat_<MST>_<yyyymmdd>.haksetup` (MST chỉ gồm `[0-9-]`).
3. Hiển thị tóm tắt trước khi cấp (tên · MST · app · máy · hạn) và bảng khác biệt so với lần cấp gần nhất cho cùng MST (nhật ký cấp phép lưu cục bộ, có xuất/nhập), giúp kiểm tra "cập nhật giấy phép" đúng quy tắc cùng MST.
4. ~~Cấp nhiều yêu cầu một lượt~~ — **đã chốt: không cần**; cấp lại cho nhiều công ty = HAK cấp lần lượt từng yêu cầu (màn "Cấp lại hàng loạt" ở 3.5 chỉ là màn quản lý phía app).
Đã cài đặt trong `licensing/HAK-CapPhep.html` (bản kiểm thử `tests/fixtures/HAK-CapPhep.html` đồng bộ; test ở `tests/license-interop.test.js`). Khóa danh sách: `mst:<MST chuẩn hóa>` (chưa có MST → theo tên); danh sách cũ trùng khóa vẫn nạp được (hậu tố `#n`). Nhật ký lưu `localStorage` `hak-issue-log-v1` (tối đa 500 dòng, chỉ 7 trường app đọc, không lưu link Google Sheets).

### 3.10 Bảo mật & ràng buộc không được vi phạm
- Không nới giao thức: vẫn kiểm chữ ký Ed25519 (mã phản hồi + file), `product`, **máy thực**, hạn, mã lần cài, khóa ghim `issuer-key.js`. Biến QA (`HAK_LICENSE_*`) vẫn bị bỏ qua ở bản đóng gói.
- Giấy phép công ty A **không bao giờ** mở được dữ liệu công ty B (kiểm tra MST theo hồ sơ, không dựa vào tên). Chặn path traversal khi tạo thư mục từ MST (chỉ `[0-9-]`).
- Chống lùi đồng hồ dùng **một mốc chung** (`clock.json` + meta) cho mọi hồ sơ; đổi công ty không được "đặt lại" mốc.
- IPC: mọi handler mới qua `chk(e)`/`guard`; renderer không nhận khóa bí mật (`secret`), đường dẫn tuyệt đối ngoài `userData`/thư mục dữ liệu đã đăng ký. `contextIsolation`, `sandbox` giữ nguyên.
- Nhật ký (`audit_log`) của **từng** công ty ghi: `COMPANY_ADDED_BY_LICENSE`, `COMPANY_UPDATED_BY_LICENSE`, `COMPANY_SWITCHED`, `LICENSE_REISSUED`.
- Xóa hồ sơ công ty: chỉ **"gỡ khỏi danh sách"** (di chuyển thư mục sang `companies/_DaGo_<MST>_<time>/`, không xóa), cần mật khẩu của hồ sơ và xác nhận gõ lại MST.

## 4. Thay đổi code dự kiến
- **Mới**: `src/companies.js` (sổ đăng ký + đường dẫn hồ sơ + migrate; thuần Node, kiểm thử được không cần Electron), `src/renderer/chon-cong-ty.html` + preload riêng (theo mẫu `src/license/activate.*`).
- **Sửa**: `src/main.js` (bỏ singleton `store/account/licSvc/licenseInfo` → theo hồ sơ; `renewFlagFile`, `expiryWarnedFile`, `modeUsedFile` theo hồ sơ; clock dùng chung), `src/license/index.js` (`gate` nhận `companyId`, màn kích hoạt dùng cho "thêm" và "cấp lại"), `src/paths.js` (dữ liệu theo hồ sơ), `src/account.js` (`profileDir` = thư mục hồ sơ), `renderer-src/modules/view-cai-dat.js` + `account-ui.js` (đổi công ty, danh sách giấy phép, cập nhật giấy phép theo hồ sơ), `build/hak-license.nsh` (nếu cần: kiểu cài "mới" không xóa `companies/`).
- **Tài liệu**: `licensing/README.md` (mục "Nhiều công ty trên một app"), `USER_GUIDE.md`, `CHANGELOG.md` (3.8.0), `DATABASE_MIGRATION.md`.

## 5. Kiểm thử (viết trước, theo `superpowers:test-driven-development`)
Thêm `tests/companies.test.js`, mở rộng `license.test.js`, `account-reset.test.js`, `cong-ty-giay-phep.test.js`, `scripts/verify-license-e2e.js`:
1. Thêm 3 công ty (3 yêu cầu `HAK4` khác nhau) → 3 giấy phép độc lập; dùng phản hồi của công ty A cho yêu cầu B ⇒ bị từ chối.
2. Thêm công ty trùng MST (đúng dạng `0401447476001` vs `0401447476-001`) ⇒ từ chối, không tạo thư mục.
3. Cập nhật giấy phép khác MST ⇒ từ chối, giữ nguyên giấy phép cũ; cùng MST ⇒ cập nhật tên/địa chỉ, dữ liệu nghiệp vụ không đổi.
4. Một giấy phép hết hạn ⇒ chỉ hồ sơ đó bị khóa; hồ sơ khác vẫn mở.
5. Đổi mã lần cài ⇒ mọi hồ sơ "Cần cấp lại"; cấp lại hàng loạt từng hồ sơ, lỗi một hồ sơ không chặn các hồ sơ còn lại.
6. Cách ly dữ liệu: tạo phiếu ở công ty A, đổi sang B ⇒ không thấy; `ChungThu`, `LuuTru`, `backups`, audit log tách riêng; `chungThuPath` không thoát khỏi thư mục hồ sơ.
7. Tài khoản/mật khẩu riêng từng công ty; khôi phục mật khẩu A bằng file của B ⇒ từ chối.
8. Lùi đồng hồ ở công ty A rồi đổi sang B ⇒ vẫn bị tính mốc lớn nhất.
9. Migration: dữ liệu bản 3.7.1 (1 công ty, có/không `duLieuDir` tùy chỉnh) lên bản mới ⇒ mở được, đủ số liệu, hoàn tác khi lỗi giữa chừng.
10. Hủy giữa chừng khi "Thêm công ty" ⇒ không để lại hồ sơ/thư mục.
11. Launcher: công ty mặc định được chọn sẵn ở lần mở sau; công ty `account` hiện form (tên đăng nhập điền sẵn, mật khẩu trống, không lưu), `single` vào thẳng.
12. Tạo công ty mới: bắt buộc chọn thư mục dữ liệu mới, từ chối thư mục đã có `kho.sqlite` hoặc lồng nhau; xong vào thẳng app với `mode:'single'`.

Chạy: `npm test`, `xvfb-run -a node scripts/verify-license-e2e.js`; Windows CI cho `license-windows.test.js`. Báo kết quả **thật**, không khẳng định "xong" khi chưa chạy (`superpowers:verification-before-completion`).

## 6. Tiêu chí nghiệm thu
- [ ] Màn mở app luôn cho chọn công ty/giấy phép, có mặc định lần sau và nút Tạo công ty mới; công ty có tài khoản hiện form đăng nhập, 1 người dùng vào thẳng; tạo công ty mới có thư mục dữ liệu riêng và vào app ngay.
- [ ] Bộ cài: máy sạch chỉ 1 lựa chọn "cài mới", máy có dữ liệu có "tiếp tục" / "tạo mới" (hai màn chọn thư mục); theme kính sương mờ đồng bộ ở bộ cài, Launcher, màn cấp phép và app.
- [ ] "Tiếp tục với dữ liệu có sẵn": khớp MST mới mở; không khớp chỉ có "tạo công ty mới" / xin cấp lại, dữ liệu cũ không bị đụng.
- [ ] Phân quyền Quản trị / Nhập liệu / Xem đúng bảng quyền, cưỡng chế ở `main.js`; Nhập liệu không đổi được thư mục lưu trữ/sao lưu, không nạp được giấy phép.
- [ ] Bộ cài có trang thư mục cài, dữ liệu, sao lưu và chế độ sử dụng; chọn phân quyền thì tạo quản trị, mật khẩu không ghi dạng rõ.
- [ ] Một máy dùng ≥ 3 công ty, mỗi công ty giấy phép + dữ liệu + tài khoản riêng, chọn được ngay khi mở app.
- [ ] "Thêm công ty" và "Cập nhật giấy phép" hoạt động độc lập theo từng công ty, đúng luật cùng-MST.
- [ ] Không còn lối nào để dữ liệu/giấy phép công ty này mở dữ liệu công ty khác.
- [ ] Nâng cấp từ 3.7.1 giữ nguyên dữ liệu; có đường quay lui.
- [ ] Cảnh báo hết hạn hiển thị cho mọi công ty ở màn chọn.
- [ ] Toàn bộ test cũ vẫn xanh; test mới ở mục 5 xanh.

## 7. Cách làm việc
Làm theo thứ tự: (1) brainstorming ngắn để chốt các điểm mở dưới đây → (2) viết kế hoạch (`superpowers:writing-plans`) → (3) TDD từng lớp: `companies.js` + migration → license theo hồ sơ → UI chọn công ty → cập nhật/cấp lại hàng loạt → tài liệu. Commit nhỏ, không tự tạo PR.

**Điểm cần chốt trước khi code**
1. ~~Tài khoản~~ — **Đã chốt: mỗi công ty một tài khoản riêng** (`companies/<id>/tai_khoan.json`; bỏ `tai_khoan.json` dùng chung ở gốc `userData`, migrate vào hồ sơ đầu tiên).
2. ~~Đổi công ty~~ — **Đã chốt: thoát app, mở lại ra màn chọn công ty** (không truyền sẵn công ty; không hoán đổi trong tiến trình).
3. ~~Quyền còn để ngỏ~~ — **Đã chốt**: Xem được in/xuất; Nhập liệu được *sao lưu ngay* nhưng **không** khôi phục / chốt kỳ / nhập dữ liệu cũ hàng loạt.
4. ~~Mật khẩu quản trị ở bộ cài~~ — **Đã chốt**: nhập ở màn "Thiết lập ban đầu" ở lần mở app đầu; bộ cài chỉ ghi `accountMode` + `adminUser`.
