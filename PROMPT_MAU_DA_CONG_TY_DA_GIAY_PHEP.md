# PROMPT MẪU — App nhiều công ty, mỗi công ty một giấy phép (dùng cho app desktop offline bất kỳ)

> Bản mô tả độc lập, không phụ thuộc mã nguồn cụ thể. Dán cho Claude Code / dev để dựng tính năng trong app mới.
> Tham chiếu thiết kế: cơ chế cấp phép HAK (yêu cầu → phản hồi → file cấu hình ký số, kiểm tra offline), mở rộng thành nhiều công ty trên một bản cài.

---

## 1. Vai trò & bài toán

Bạn là kỹ sư phần mềm cao cấp. Hãy thiết kế và cài đặt tính năng **"Nhiều công ty – nhiều giấy phép trên một app"** cho ứng dụng desktop chạy **offline** (Electron/.NET/Tauri đều được; ví dụ dưới dùng thuật ngữ trung tính).

Bối cảnh: một người dùng (kế toán, kho, quản lý) phụ trách nhiều pháp nhân (công ty A, B, C…) trên **cùng một máy, cùng một bản cài**. Mỗi công ty được nhà cung cấp cấp **một giấy phép riêng**, có **dữ liệu riêng** và **tài khoản đăng nhập riêng**. Người dùng phải:

1. **Chọn công ty/tài khoản** khi mở app và đổi công ty khi đang dùng.
2. **Tạo mới giấy phép** (thêm công ty mới).
3. **Cập nhật giấy phép** (gia hạn, đổi thông tin công ty) cho từng công ty.
4. Quản lý **dữ liệu từng công ty tách biệt** (sao lưu, chứng từ, nhật ký, khôi phục).

Ràng buộc nền: chạy offline hoàn toàn; không có server của app; xác thực giấy phép bằng chữ ký số kiểm tra tại máy.

## 2. Thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| **Hồ sơ công ty** (Company Profile) | Đơn vị cô lập gồm: 1 giấy phép + 1 kho dữ liệu + 1 cấu hình tài khoản. Khóa chính = **mã số thuế (MST) chuẩn hóa**. |
| **Nhà cấp phép** (Issuer) | Bên giữ khóa riêng ký giấy phép; app chỉ giữ **khóa công khai ghim cứng** (kiểm hash khi chạy). |
| **Yêu cầu** (Request) | Mã do app sinh: `{sản phẩm, định danh máy, nonce, khóa công khai tạm}`. Mỗi công ty một yêu cầu riêng. |
| **Mã phản hồi** (Unlock) | Chữ ký của nhà cấp phép trên yêu cầu. Chứng minh yêu cầu được chấp thuận. |
| **File cấp phép** (Setup file) | Gói đã ký chứa hạn dùng + **thông tin công ty được mã hóa** cho đúng yêu cầu đó (chỉ máy sinh yêu cầu giải mã được). |
| **Mã lần cài** (Install ID) | Mã đổi sau mỗi lần cài/cài lại; giấy phép gắn với mã này. |
| **Mốc giờ cao nhất** (High-water clock) | Thời điểm lớn nhất app từng thấy; dùng chống lùi đồng hồ để kéo dài giấy phép. |

## 3. Nguyên tắc thiết kế (bất biến)

1. **Cô lập tuyệt đối theo hồ sơ**: không đọc/ghi chéo dữ liệu, tài khoản, chứng từ, sao lưu giữa hai công ty. Mọi đường dẫn suy ra từ ID hồ sơ đã chuẩn hóa, không từ chuỗi người dùng nhập.
2. **Một hồ sơ ↔ một MST**: giấy phép chỉ mở được dữ liệu cùng MST. So sánh bằng MST chuẩn hóa, không so tên.
3. **Không đổi giao thức cấp phép** hiện có; chỉ đổi cách app tổ chức nhiều giấy phép.
4. **Lỗi cục bộ**: giấy phép/dữ liệu của hồ sơ này hỏng không làm hồ sơ khác dừng.
5. **Không mất dữ liệu**: mọi thao tác phá hủy (gỡ công ty, tách, migrate) đều *di chuyển*, không xóa, và có đường quay lui.
6. **Mốc chống lùi đồng hồ dùng chung toàn máy**: đổi công ty không được làm "sạch" mốc.
7. **Mỗi công ty là một tài khoản riêng (đã chốt)**: tên đăng nhập, mật khẩu, bộ đếm thử sai, quyền khôi phục mật khẩu đều thuộc hồ sơ; đăng nhập công ty A không cấp quyền gì với công ty B, và đổi công ty luôn khóa phiên cũ rồi đăng nhập lại ở công ty mới. Không có tài khoản chung toàn app.
8. **Mọi quyết định bảo mật nằm ở tiến trình chính/back-end**; giao diện chỉ hiển thị kết quả, không nhận khóa bí mật.

## 4. Kiến trúc tổng thể

```
┌────────────────────────── Bản cài (1 app, 1 máy) ──────────────────────────┐
│  Launcher / Chọn công ty  ◄── ProfileRegistry (danh sách hồ sơ + trạng thái)│
│        │                                                                    │
│        ▼ chọn hồ sơ X                                                       │
│  ┌──────────── Session(X) — chỉ tồn tại khi X đang mở ─────────────┐        │
│  │ LicenseService(X)  →  verify chữ ký / máy / hạn / lần cài / MST │        │
│  │ AccountService(X)  →  đăng nhập, khóa tạm khi nhập sai          │        │
│  │ DataStore(X)       →  CSDL, chứng từ, sao lưu, nhật ký          │        │
│  └──────────────────────────────────────────────────────────────────┘        │
│  Dùng chung toàn máy: ClockGuard (mốc giờ cao nhất), khóa công khai ghim,   │
│                       mã lần cài, định danh máy                            │
└─────────────────────────────────────────────────────────────────────────────┘
```

Các thành phần (tách module để test không cần UI):

- **ProfileRegistry**: đọc/ghi sổ đăng ký hồ sơ (ghi nguyên tử: file tạm → rename). Thao tác: `list`, `get`, `create(pending)`, `commit`, `remove(soft)`, `touch(lastUsed)`.
- **LicenseService(profile)**: `check()`, `createRequest()`, `submitResponse(code)`, `submitSetup(file)`, plus nhánh khôi phục mật khẩu. Một instance cho mỗi hồ sơ; không biến toàn cục dùng chung.
- **AccountService(profile)**: tài khoản của hồ sơ (băm mật khẩu bằng KDF chậm, giới hạn thử sai tăng dần, lưu bộ đếm ra đĩa).
- **DataStore(profile)**: mở/đóng CSDL của hồ sơ, sao lưu, gắn MST (binding) và đồng bộ thông tin công ty theo giấy phép.
- **ClockGuard**: `highWater()`, `update()`; lưu 2 nơi (file cấp máy + metadata trong CSDL) để khó xóa.
- **Launcher UI**: màn chọn công ty, thêm công ty, cấp lại hàng loạt, cập nhật giấy phép.

## 5. Cấu trúc lưu trữ

```
<thư mục dữ liệu người dùng của app>/
  companies.json                 # sổ đăng ký (xem 6.1)
  clock.json                     # mốc giờ cao nhất, DÙNG CHUNG
  machine-settings.json          # cài đặt theo máy (không theo công ty)
  companies/
    <MST-chuẩn-hóa>/
      license/
        license.json             # giấy phép đã kích hoạt (yêu cầu, mã phản hồi, file cấp phép, khóa bí mật của yêu cầu, installId)
        pending.json             # yêu cầu đang chờ phản hồi (kích hoạt/cấp lại)
        reset-pending.json       # yêu cầu khôi phục mật khẩu (tách riêng)
        renew.flag               # cờ "đang cập nhật giấy phép"
        expiry-warned.txt        # ngày cảnh báo hết hạn gần nhất
      data/                      # CSDL, chứng từ, sao lưu, nhật ký lỗi  (có thể trỏ ra ổ khác)
      account.json               # tài khoản của công ty
  companies/_removed/<MST>_<yyyymmdd-hhmmss>/   # hồ sơ đã gỡ (không xóa thật)
```

- ID thư mục = MST đã lọc chỉ còn `[0-9-]` → chặn path traversal.
- Đường dẫn `data/` cho phép tùy chỉnh theo từng công ty (ghi trong sổ đăng ký); khi tùy chỉnh thì không di chuyển file khi migrate.

## 6. Mô hình dữ liệu

### 6.1 `companies.json`
```json
{
  "version": 1,
  "activeId": "0401447476-001",
  "profiles": [
    {
      "id": "0401447476-001",
      "mst": "0401447476-001",
      "name": "Công ty A",
      "dataDir": "companies/0401447476-001/data",
      "createdAt": "2026-11-30T03:00:00Z",
      "lastUsedAt": "2026-11-30T03:10:00Z",
      "status": "active"
    }
  ]
}
```
`status`: `pending` (đang thêm, chưa có giấy phép) · `active` · `removed`.
Trạng thái giấy phép (`valid / expiring / expired / reissue / unactivated / error`) **được tính lúc mở**, không lưu cứng, để không bao giờ lệch với thực tế.

### 6.2 Thông tin công ty trong file cấp phép (đã mã hóa, chuẩn hóa khi đọc)
Bắt buộc: `TenCty`, `DiaChi`, `MST`, `SDT`. Tùy chọn/theo module: `DiaChiThuMua`, `MaHS`, `NhaMay`, các link nguồn dữ liệu. MST chuẩn hóa: 10 số, hoặc `10 số-3 số` (13 số liền → thêm gạch nối); bỏ khoảng trắng, dấu chấm; gạch Unicode → `-`.

Quy tắc đồng bộ: các trường trùng với cấu hình đơn vị trong app (tên, MST, địa chỉ) **lấy theo giấy phép và khóa chỉnh sửa**; trường còn lại người dùng sửa tay.

### 6.3 Ràng buộc nhận một giấy phép
Hợp lệ khi **tất cả** đúng: chữ ký nhà cấp phép (mã phản hồi và file) · sản phẩm khớp · định danh máy khớp · mã lần cài khớp · `issuedAt ≤ now < expiresAt` (với `now = max(giờ máy, mốc cao nhất)`) · giải mã công ty thành công · MST khớp hồ sơ.

## 7. Máy trạng thái giấy phép của một hồ sơ

```
 (không có)──tạo yêu cầu──► PENDING ──mã phản hồi hợp lệ──► UNLOCKED ──file hợp lệ──► ACTIVE
                                                                                         │
        ┌────────────── hết hạn ──────────────┐   ┌─ còn ≤ N ngày ─► EXPIRING (vẫn dùng)│
        ▼                                     │   │                                     │
     EXPIRED ──cấp lại (yêu cầu mới)──► PENDING ◄─┘                                     │
        ▲                                                                               │
     REISSUE ◄── đổi mã lần cài / đổi máy ──────────────────────────────────────────────┘
```
- `EXPIRING`: vẫn vào được app, hiện cảnh báo (mặc định 7 ngày, tối đa 1 lần/ngày/hồ sơ).
- `EXPIRED`/`REISSUE`: không vào dữ liệu; chuyển hồ sơ đó sang màn kích hoạt.
- Hủy giữa chừng khi `PENDING` do **cập nhật**: giữ nguyên giấy phép cũ (`ACTIVE`).
- Hủy giữa chừng khi `PENDING` do **thêm mới**: xóa hồ sơ `pending` và thư mục tạm.

## 8. Các luồng xử lý chi tiết

### 8.1 Khởi động — màn chọn công ty / giấy phép (Launcher)
```
mở app
 ├─ khóa 1 phiên duy nhất (bản chạy thứ hai chỉ thoát)
 ├─ đọc ProfileRegistry (hỏng → báo lỗi + dùng bản sao .bak, không tự xóa)
 ├─ có migrate bản cũ cần chạy? → 8.8
 ├─ 0 hồ sơ → vào thẳng luồng "Tạo công ty mới" (8.2)
 └─ ≥1 hồ sơ → LUÔN hiện Launcher (kể cả khi có công ty mặc định)
```
**Màn Launcher** (là màn đầu tiên của app, mở trước mọi dữ liệu):
- Danh sách mọi công ty/giấy phép đang lưu trên máy. Mỗi dòng/thẻ: **tên công ty · MST · số hiệu/hạn giấy phép · huy hiệu trạng thái** (Còn hạn / Sắp hết hạn N ngày / Hết hạn / Cần cấp lại / Chưa kích hoạt) · **chế độ đăng nhập của công ty** (biểu tượng ổ khóa nếu dùng tài khoản; "1 người dùng" nếu không) · lần dùng gần nhất. Hồ sơ lỗi vẫn hiện, kèm lý do; không làm hỏng danh sách.
- **Công ty mặc định**: ô tích **"Đặt làm mặc định cho những lần mở sau"** trên công ty đang chọn. Lưu `defaultId` (cấp máy, trong sổ đăng ký). Những lần sau Launcher **chọn sẵn và đặt tiêu điểm** vào công ty mặc định, chỉ cần bấm *Mở* / Enter. Không tự vào bỏ qua màn này, để đổi công ty (8.3) luôn có chỗ chọn. Công ty mặc định bị gỡ/hỏng → chọn công ty dùng gần nhất.
- Nút **"Tạo công ty mới"** (nổi bật, luôn hiện) → luồng 8.2.
- Nút phụ trên thẻ: *Cập nhật giấy phép* (8.4), *Gỡ khỏi danh sách* (8.7). Có ô tìm theo tên/MST khi nhiều công ty.

**Khi người dùng chọn công ty X và bấm *Mở*:**
```
1. LicenseService(X).check()
     ├─ không dùng được (hết hạn / cần cấp lại / MST lệch) → màn giấy phép của X (8.4/8.5), dừng ở đây
     └─ OK → bước 2
2. Mở DataStore(X); khớp MST giữa giấy phép và dữ liệu
3. Đọc chế độ đăng nhập của X (do cấu hình trong Cài đặt của chính công ty đó quy định):
     ├─ chế độ TÀI KHOẢN  → hiện form đăng nhập ngay trên Launcher:
     │        • ô Tên đăng nhập: điền sẵn tên đăng nhập gần nhất của công ty X (nếu có)
     │        • ô Mật khẩu: để trống, người dùng nhập (KHÔNG lưu/điền sẵn mật khẩu)
     │        • sai quá số lần → khóa tạm tăng dần (theo hồ sơ X)
     │        • có liên kết "Quên mật khẩu" (8.6)
     │        • đúng → vào app
     └─ chế độ 1 NGƯỜI SỬ DỤNG → vào thẳng app, không hỏi gì thêm
4. Ghi lastUsedAt, ClockGuard, audit; đặt tiêu đề cửa sổ = tên công ty + MST
```
Ghi chú: *chế độ đăng nhập thuộc cấu hình của từng công ty* (Cài đặt → Tài khoản của công ty đó), Launcher chỉ **đọc** để quyết định hiện form hay vào luôn; Launcher không bao giờ cho đổi chế độ.

### 8.2 Tạo công ty mới (tạo giấy phép + thư mục dữ liệu mới) — xong là vào app
Bắt đầu từ nút **"Tạo công ty mới"** ở Launcher (hoặc tự động khi chưa có công ty nào).
1. **Màn cấp phép** (như luồng kích hoạt): tạo hồ sơ tạm `pending` (thư mục tạm riêng).
2. ① App sinh **mã yêu cầu mới** (cặp khóa tạm riêng; khóa bí mật chỉ lưu trong hồ sơ tạm) → hiển thị + nút sao chép. Mỗi công ty một yêu cầu riêng, không dùng chung.
3. Người dùng gửi mã cho nhà cấp phép; nhà cấp phép nhập thông tin công ty + hạn → trả **mã phản hồi** và **file giấy phép**.
4. ② Nhập mã phản hồi → kiểm chữ ký; chỉ khi hợp lệ mới mở bước ③. ③ Nạp file → kiểm toàn bộ mục 6.3 + giải mã thông tin công ty.
5. Kiểm **MST chưa tồn tại** trong sổ. Trùng → từ chối, hướng dẫn dùng "Cập nhật giấy phép" của công ty đó (không tạo bản sao ngầm; yêu cầu giữ nguyên để nhà cấp phép cấp lại đúng).
6. **Chọn thư mục lưu dữ liệu của công ty mới** (bước bắt buộc, trước khi hoàn tất):
   - Mặc định gợi ý: `<thư mục dữ liệu app>/companies/<MST>/data`.
   - Cho **chọn thư mục khác** (ổ khác, ổ mạng/USB nếu muốn): app tạo thư mục con `<MST>` bên trong thư mục được chọn.
   - Điều kiện: thư mục mới/trống, ghi được, đủ dung lượng tối thiểu, **không** nằm trong hay chứa thư mục dữ liệu của công ty khác. Thư mục đã có dữ liệu → từ chối (không ghi đè, không nhập nhầm dữ liệu công ty khác); muốn dùng dữ liệu có sẵn thì đi đường khôi phục/nhập riêng, không qua luồng này.
7. Hoàn tất (một giao dịch, lỗi bước nào thì hoàn tác toàn bộ):
   - đổi tên hồ sơ tạm → `companies/<MST>/`, lưu `dataDir` vào sổ;
   - tạo CSDL **trống**, gắn MST, ghi thông tin công ty từ giấy phép (trường `*` khóa — xem 8.4A);
   - **chế độ đăng nhập mặc định = 1 NGƯỜI SỬ DỤNG, chưa tạo tài khoản**; người dùng muốn dùng tài khoản thì bật sau trong Cài đặt → Tài khoản của công ty này;
   - ghi audit `COMPANY_ADDED`; cập nhật sổ (nguyên tử) `status: active`, `lastUsedAt`.
8. **Vào app luôn** với công ty vừa tạo (không quay lại Launcher, không hỏi đăng nhập). Có thể hỏi một lần "Đặt làm công ty mặc định?" (không bắt buộc).
Hủy giữa chừng ở bất kỳ bước nào → xóa hồ sơ tạm và thư mục tạm; sổ và các công ty khác không đổi.

### 8.3 Đổi công ty khi đang dùng (đã chốt: thoát app rồi mở lại màn chọn)
1. Menu **Đổi công ty** → xác nhận nếu còn thay đổi chưa lưu.
2. Đóng `Session(X)` an toàn: ghi dữ liệu, sao lưu theo chính sách, khóa tài khoản, xóa bí mật khỏi bộ nhớ, ghi `COMPANY_SWITCHED`.
3. **Thoát hẳn tiến trình** rồi mở lại app ở **màn chọn công ty (Launcher)**, **không** truyền sẵn công ty nào. Người dùng chọn công ty / giấy phép cần làm việc → 8.1.
4. Không hoán đổi phiên trong cùng tiến trình; không có hai công ty mở cùng lúc. Người dùng tự tắt app (đóng cửa sổ) rồi mở lại cũng vào đúng màn chọn này.

### 8.4 Cập nhật giấy phép (gia hạn / đổi thông tin công ty) — theo từng công ty
1. Bấm **Cập nhật giấy phép** trên thẻ công ty (hoặc trong Cài đặt của công ty đang mở) → ghi cờ cập nhật trong hồ sơ đó.
2. App sinh yêu cầu **mới** cho hồ sơ (không đụng giấy phép cũ).
3. Nhập mã phản hồi + file như 8.2 (bước 4–5).
4. **Quy tắc MST**: file mới phải **cùng MST** với hồ sơ. Khác MST → từ chối, giữ giấy phép cũ, nêu rõ tên + MST hai bên; **không** tạo hồ sơ mới và **không** tách dữ liệu trong luồng này.
5. Thành công: thay giấy phép (ghi nguyên tử), đồng bộ tên/địa chỉ vào cấu hình đơn vị, hiện bảng khác biệt (cũ → mới), ghi `COMPANY_UPDATED`, xóa cờ cảnh báo hết hạn, đặt lại mốc giờ (nhà cấp phép đã xác nhận).
6. Đóng cửa sổ giữa chừng → xóa cờ, giữ giấy phép cũ.

### 8.4A Thông tin công ty: trường theo giấy phép (đánh dấu `*`, khóa sửa) và trường tự sửa
Mục đích: dữ liệu pháp lý của công ty chỉ có một nguồn sự thật là **giấy phép đã ký**; app không cho sửa tay để không lệch với giấy phép.

**Phân loại trường**

| Nhóm | Trường | Hiển thị trong app | Sửa trong app |
|---|---|---|---|
| **Bắt buộc theo giấy phép** (nhãn `*`) | Tên công ty*, Địa chỉ*, Mã số thuế*, Số điện thoại* — và Mã HS* nếu module đang dùng yêu cầu | Chỉ đọc (`readonly`, nền xám, biểu tượng khóa) + chú thích "Lấy từ giấy phép — muốn đổi, cập nhật giấy phép" | **Không** |
| Tùy chọn trong giấy phép | Nhà máy, địa chỉ thu mua, link nguồn dữ liệu… | Có giá trị từ giấy phép → coi như nhóm `*`; để trống trong giấy phép → cho nhập tay | Theo từng trường: có trong giấy phép thì khóa, không có thì sửa được |
| Cấu hình riêng của app | Nơi lập, người lập, kế toán trưởng, giám đốc, logo… | Bình thường | **Có** |

- Danh sách trường khóa là **một hằng số duy nhất** dùng chung cho giao diện, kiểm tra khi lưu và đồng bộ khi cập nhật giấy phép (không sao chép danh sách ở nhiều nơi).
- Dấu `*` kèm chú giải ở đầu form: "`*` Thông tin theo giấy phép HAK, không sửa trực tiếp trong app".

**Chặn sửa ở tầng xử lý, không chỉ ở giao diện**
- Khi lưu cấu hình công ty, tiến trình chính/back-end **bỏ qua hoặc từ chối** mọi thay đổi trên trường khóa (so sánh với giá trị trong giấy phép đã xác minh); trả lỗi rõ "Trường này lấy từ giấy phép, hãy dùng Cập nhật giấy phép".
- Nhập/khôi phục dữ liệu từ bản sao lưu hoặc file trao đổi cũng **không được ghi đè** trường khóa; nếu khác giấy phép hiện hành → đặt lại theo giấy phép và ghi nhật ký `LOCKED_FIELD_RESET`.
- Mỗi lần mở hồ sơ: đồng bộ lại các trường khóa theo giấy phép (tự sửa nếu dữ liệu bị chỉnh ngoài app).

**Luồng đổi thông tin khóa (duy nhất một đường)**
```
Người dùng thấy trường * cần đổi
  → bấm "Cập nhật giấy phép" (trong form hoặc trên thẻ công ty)
  → [Màn giấy phép] ① lấy MÃ YÊU CẦU mới (sao chép/hiện mã)
  → gửi nhà cấp phép; nhà cấp phép SỬA thông tin công ty trong công cụ cấp phép
  → nhận MÃ PHẢN HỒI + FILE giấy phép (.haksetup)
  → [Màn giấy phép] ② nhập mã phản hồi → ③ nạp file
  → kiểm toàn bộ (chữ ký, máy, hạn, lần cài, cùng MST) → thay giấy phép
  → app đồng bộ các trường `*` theo giấy phép mới, hiện bảng "cũ → mới", ghi nhật ký
```
- Thứ tự cưỡng chế: **chưa nhập mã phản hồi hợp lệ thì không cho nạp file**; file phải thuộc **đúng yêu cầu vừa tạo**. Không có nút "bỏ qua", không sửa tay thay thế.
- Đổi **mã số thuế** không phải là cập nhật: file khác MST bị từ chối (xem 8.4). Muốn công ty mới → luồng 8.2.
- Trước khi đồng bộ, hiển thị xác nhận: danh sách trường đổi (cũ → mới). Hủy → giữ giấy phép cũ.
- Báo cáo/chứng từ đã phát hành giữ nguyên thông tin lúc phát hành; chỉ tài liệu tạo **sau** khi cập nhật mới dùng thông tin mới.
- Nhật ký `COMPANY_UPDATED` ghi từng trường đổi (cũ → mới), thời điểm, người đăng nhập.

**Kiểm thử bổ sung**
- Trường `*` hiển thị chỉ đọc; gửi yêu cầu lưu trực tiếp (bỏ qua giao diện) vẫn bị từ chối.
- Nhập bản sao lưu có thông tin công ty khác giấy phép → bị đặt lại theo giấy phép.
- Đổi trường `*` chỉ thành công qua đủ 3 bước (yêu cầu → mã phản hồi → file); file thuộc yêu cầu cũ/công ty khác bị từ chối.
- Sửa trường tự do (người lập, giám đốc…) vẫn lưu bình thường và không bị ảnh hưởng khi cập nhật giấy phép.

### 8.5 Cấp lại hàng loạt (sau cài lại / nâng cấp làm đổi mã lần cài, hoặc đổi máy)
1. Phát hiện: các hồ sơ có giấy phép gắn mã lần cài cũ → trạng thái `REISSUE`.
2. Màn **Cấp lại giấy phép**: bảng N hồ sơ, mỗi dòng có yêu cầu mới + nút sao chép; nút **Sao chép tất cả** (định dạng `Tên — MST — mã`).
3. Nhập mã phản hồi + file **theo từng dòng**, mỗi dòng độc lập (lỗi một dòng không chặn dòng khác; có thể làm dở và quay lại sau).
4. Hồ sơ còn `REISSUE` vẫn hiện ở Launcher nhưng không mở được dữ liệu cho tới khi cấp lại.
5. Nâng cấp phiên bản mà **không** đổi mã lần cài → không phát sinh luồng này.

### 8.6 Khôi phục mật khẩu quản trị (theo công ty)
- Tách yêu cầu riêng (`reset-pending`), dùng cùng giao thức; hợp lệ khi: chữ ký, đúng yêu cầu còn chờ, đúng sản phẩm + máy, còn hạn, **MST trong file khớp dữ liệu của hồ sơ**.
- Hợp lệ → hủy yêu cầu (một lần), mở cửa sổ đặt mật khẩu mới ngắn hạn (vd 10 phút); ghi nhật ký **trước** khi đổi (không ghi được thì không đổi). Dữ liệu và tên đăng nhập giữ nguyên.
- Phản hồi của hồ sơ khác hoặc của lần kích hoạt cũ không dùng được.

### 8.7 Gỡ công ty khỏi danh sách
- Cần đăng nhập hồ sơ + gõ lại MST để xác nhận.
- Di chuyển `companies/<MST>/` sang `companies/_removed/<MST>_<time>/`; sổ đánh dấu `removed`. Không xóa file. Khôi phục = chuyển lại + sửa sổ (hướng dẫn trong tài liệu).
- Nếu đang là công ty đang mở → đóng phiên trước.

### 8.8 Di trú từ bản một-công-ty
1. Phát hiện cấu trúc cũ (có `license.json`/CSDL ở gốc, chưa có `companies.json`).
2. **Sao lưu CSDL** vào thư mục sao lưu riêng.
3. Đọc MST từ giấy phép/dữ liệu cũ → tạo `companies/<MST>/`; **rename** (không copy-xóa) giấy phép + tài khoản vào đó; nếu thư mục dữ liệu là tùy chỉnh thì chỉ ghi đường dẫn vào sổ.
4. Giấy phép chưa hợp lệ hoặc dữ liệu chưa gắn MST → tạo hồ sơ `pending`/hỏi xác nhận gắn (tránh gắn nhầm).
5. Mỗi bước idempotent, ghi dấu tiến độ; lỗi giữa chừng → hoàn tác về trạng thái cũ và báo rõ. Chạy lại an toàn.

## 9. Quy tắc bảo mật bắt buộc

- Khóa công khai nhà cấp phép **đóng gói + ghim hash**; bản phát hành bỏ qua mọi biến môi trường dùng để thử nghiệm (khóa QA, máy giả, tắt kiểm tra).
- Định danh máy lấy từ nhiều nguồn phần cứng/hệ điều hành; so khớp nghiêm ngặt.
- Bí mật (khóa riêng của yêu cầu, mật khẩu) không bao giờ gửi sang giao diện, không ghi log; xóa khỏi bộ nhớ khi xong.
- Mọi kênh giao tiếp giao diện ↔ tiến trình chính: kiểm tra nguồn gửi, validate đầu vào, đường dẫn tuyệt đối chỉ trong thư mục đã đăng ký. Bật cô lập ngữ cảnh/sandbox.
- Đọc/ghi sổ và giấy phép **nguyên tử** (file tạm → rename); sổ hỏng thì dùng bản sao dự phòng, không tự ghi đè.
- Giới hạn thử mật khẩu sai theo từng hồ sơ, lưu bền qua khởi động lại.
- Nhật ký kiểm toán **trong CSDL của từng công ty**: `COMPANY_ADDED`, `COMPANY_UPDATED`, `COMPANY_SWITCHED`, `LICENSE_REISSUED`, `COMPANY_REMOVED`, `PASSWORD_RESET_BY_LICENSE`.

## 9A. Bộ cài đặt (Installer) và giao diện đồng bộ

### 9A.1 Một giao diện cho mọi màn: bộ cài, Launcher, màn cấp phép, app
- Bộ cài, màn chọn công ty (Launcher), màn cấp phép/kích hoạt và app chính **dùng chung một bộ theme**. Mặc định: **Kính sương mờ** (frosted glass: nền ảnh mờ, bảng kính trong mờ, chữ/nút đạt tương phản WCAG AA ≥ 4,5:1), có bản **sáng/tối**.
- **Một nguồn sự thật cho token màu**: đặt trong một file dùng chung (vd `theme-tokens.css`) mà app, Launcher và màn cấp phép cùng nạp; không sao chép bảng màu vào từng màn. Có dự phòng khi hệ thống/GPU không hỗ trợ làm mờ nền (nền đặc cùng tông, vẫn đạt tương phản).
- **Đồng bộ lựa chọn của người dùng**: khi người dùng đổi theme (kiểu kính, ảnh nền, sáng/tối) trong Cài đặt, app ghi thêm vào **cấu hình cấp máy** (không thuộc dữ liệu từng công ty) `{skin, mode, background}`. Launcher và màn cấp phép — chạy **trước khi mở bất kỳ dữ liệu công ty nào** — đọc cấu hình này nên không phụ thuộc công ty. Chưa có cấu hình (máy mới) → mặc định kính sương mờ, chế độ theo hệ điều hành.
- **Bộ cài** dùng cùng bảng màu **Sương** (ảnh/bitmap và màu sinh sẵn từ token lúc build). Nếu máy đã có app, app ghi thêm tệp `theme.ini` (khóa-giá trị đơn giản) mà bộ cài đọc được để chọn biến thể sáng/tối cho đúng. Máy mới: Sương sáng.
- Kiểm thử: tương phản AA cho mọi token; mọi màn (bộ cài, Launcher, cấp phép, app) cùng hiển thị theo `skin` đã lưu; xóa cấu hình → quay về Sương.

### 9A.2 Luồng trang của bộ cài
Bộ cài **phát hiện dữ liệu có sẵn** trước khi hiện lựa chọn: dấu hiệu = bản cài cũ (mục đăng ký / thư mục cài có mã lần cài), sổ công ty hoặc CSDL trong thư mục dữ liệu người dùng, đường dẫn dữ liệu tùy chỉnh ghi trong cấu hình cấp máy. Để bộ cài mô tả được dữ liệu tìm thấy (khó đọc CSDL từ bộ cài), app ghi sẵn **tệp tóm tắt** `data-summary.ini` mỗi lần đóng: danh sách công ty (tên, MST), đường dẫn dữ liệu, thời điểm cập nhật cuối.

```
Bắt đầu cài
 ├─ KHÔNG có dữ liệu cũ ─► Trang kiểu cài chỉ có MỘT lựa chọn:
 │        (●) Cài đặt mới – dữ liệu mới
 │        └► [Thư mục cài đặt] → [Thư mục lưu trữ dữ liệu] → [Thư mục sao lưu] → [Chế độ sử dụng] → Cài → Hoàn tất
 │
 └─ CÓ dữ liệu cũ ─► Trang kiểu cài, HAI lựa chọn (hiện kèm tóm tắt dữ liệu tìm thấy):
          (●) Tiếp tục với dữ liệu có sẵn   (mặc định)
              └► giữ nguyên dữ liệu & danh sách công ty; chọn thư mục cài (mặc định = thư mục cũ)
                 → Cài → Hoàn tất  (đối chiếu giấy phép làm ở lần mở app đầu, xem 9A.3)
          ( ) Tạo mới dữ liệu
              └► [Thư mục cài đặt] → [Thư mục dữ liệu MỚI] → [Thư mục sao lưu] → [Chế độ sử dụng] → Cài → Hoàn tất
                 (không đụng dữ liệu cũ; dữ liệu cũ vẫn nằm nguyên ở chỗ cũ)
```
- **Thư mục cài đặt** và **thư mục lưu trữ dữ liệu** là hai màn riêng, có kiểm tra: ghi được, đủ dung lượng, thư mục dữ liệu mới phải **trống/mới** và **không** trùng hay lồng với thư mục dữ liệu đang có. Gợi ý mặc định cho dữ liệu: nằm ngoài thư mục cài (để gỡ/cài lại không ảnh hưởng dữ liệu).
- Kết quả ghi vào tệp cạnh tệp thực thi (đã có cơ chế `mode`): `mode=new|update` và `dataDir=<đường dẫn>` (chỉ với "tạo mới"). App đọc ở lần mở đầu rồi **đánh dấu đã dùng** (không áp dụng lại ở lần mở sau).
- Cài im lặng (`/S`): có dữ liệu cũ → mặc định "tiếp tục"; chưa có → "cài mới". Cho phép tham số `/D=` (thư mục cài) và `/DATADIR=` (thư mục dữ liệu mới).
- Gỡ cài đặt **không** xóa dữ liệu. Mỗi lần cài/cài lại vẫn sinh mã lần cài mới (mọi giấy phép cần cấp lại — xem 8.5).

### 9A.2b Các trang cấu hình của bộ cài (chỉ khi cài mới / tạo mới dữ liệu)
1. **Thư mục cài đặt** (chương trình).
2. **Thư mục lưu trữ dữ liệu** (CSDL, chứng từ).
3. **Thư mục sao lưu**: mặc định khác ổ/khác thư mục với dữ liệu nếu có thể (cảnh báo nếu trùng thư mục dữ liệu); kiểm tra ghi được + đủ dung lượng. App lưu bản sao lưu vào `<thư mục sao lưu>/<MST>/`.
4. **Chế độ sử dụng**: ( ) **1 người sử dụng** — không đăng nhập, người dùng có toàn quyền; ( ) **Tài khoản phân quyền** — đăng nhập, có vai trò (xem 9B). Chọn tài khoản phân quyền thì bắt buộc **tạo tài khoản quản trị** (tên đăng nhập + mật khẩu + nhập lại).
- **Bảo mật mật khẩu**: mật khẩu **không** được ghi ra đĩa dạng rõ, không đưa vào tham số dòng lệnh, biến môi trường dài hạn, nhật ký bộ cài hay tệp tạm. Hai cách đạt yêu cầu: **(a) ĐÃ CHỐT** — bộ cài chỉ ghi chế độ đã chọn và tên đăng nhập quản trị; mật khẩu nhập ở **màn "Thiết lập ban đầu"** ngay lần mở app đầu (cùng giao diện, trước khi vào app, không bỏ qua được); **(b)** chỉ khi bộ cài có phương tiện băm mật khẩu bằng KDF chậm an toàn ngay trong bộ cài thì mới được ghi bản băm. Đã chốt cách (a); không dùng (b).
- Các lựa chọn ghi vào tệp cạnh tệp thực thi (`mode`, `dataDir`, `backupDir`, `accountMode`, `adminUser`); app đọc ở lần mở đầu rồi đánh dấu đã dùng. Chúng chỉ là **mặc định cho công ty được tạo ở lần mở đầu** (8.2); công ty sau đó đặt riêng ở Cài đặt. Với "tiếp tục dữ liệu có sẵn" các trang 2–4 **không hiện** (giữ cấu hình hiện có của từng công ty).
- Cài im lặng: thêm `/BACKUPDIR=`, `/ACCOUNTMODE=single|roles`; chế độ `roles` im lặng chỉ hợp lệ khi có `/ADMINUSER=` và mật khẩu được nhập ở màn Thiết lập ban đầu.

### 9A.3 Lần mở app đầu sau khi cài
| Lựa chọn lúc cài | Việc app làm |
|---|---|
| **Cài mới – dữ liệu mới** (hoặc "Tạo mới dữ liệu") | Vào luồng **Tạo công ty mới** (8.2) với **thư mục dữ liệu điền sẵn** theo bộ cài (cho phép đổi). Công ty cũ (nếu có) vẫn nằm nguyên trong danh sách ở Launcher. |
| **Tiếp tục với dữ liệu có sẵn** | Launcher hiện các công ty đang có. Khi chọn một công ty, tới **màn giấy phép** thì phải **đối chiếu dữ liệu có sẵn với giấy phép** như dưới đây. |

**Đối chiếu dữ liệu có sẵn ↔ giấy phép (chỉ khi "tiếp tục với dữ liệu có sẵn")**
1. Lấy thông tin công ty đã gắn trong dữ liệu (tên, MST, địa chỉ, SĐT) và thông tin trong giấy phép vừa cấp/cấp lại.
2. **MST là khóa đối chiếu (đã chốt)**: trùng MST (sau chuẩn hóa) → khớp, mở dữ liệu. Nếu các trường khóa khác (tên/địa chỉ/SĐT) khác nhau nhưng cùng MST → hiện bảng khác biệt (cũ → mới) để xác nhận đồng bộ theo giấy phép (giấy phép là nguồn sự thật, xem 8.4A). Không khớp MST → **không mở** dữ liệu, nêu rõ hai bên (tên + MST).
3. Khi **không khớp**, màn giấy phép đưa ra đúng hai lựa chọn:
   - **Tạo dữ liệu và công ty mới với giấy phép này** → chuyển sang luồng 8.2 (chọn thư mục dữ liệu mới, tạo xong vào app). Dữ liệu cũ **giữ nguyên**, không gắn với giấy phép mới, không bị xóa/tách ngầm; vẫn hiện ở Launcher (trạng thái "cần giấy phép đúng công ty").
   - **Quay lại / xin cấp lại giấy phép đúng công ty** (giữ yêu cầu để cấp lại).
4. Ghi nhật ký lựa chọn: `INSTALL_CONTINUE_MATCHED`, `INSTALL_CONTINUE_MISMATCH_NEW_COMPANY`.

### 9A.4 Kiểm thử bổ sung cho bộ cài
- Máy sạch → chỉ một lựa chọn "cài mới" + hai màn chọn thư mục; máy có dữ liệu → hai lựa chọn kèm tóm tắt dữ liệu.
- "Tiếp tục" + giấy phép cùng MST → mở bình thường; khác MST → không mở, hiện hai lựa chọn; chọn "tạo công ty mới" → dữ liệu cũ nguyên vẹn và vẫn còn trong Launcher.
- "Tạo mới dữ liệu" → thư mục dữ liệu mới được điền sẵn ở 8.2, không ghi đè dữ liệu cũ; thư mục dữ liệu lồng/không trống bị từ chối.
- Cài im lặng với/không có dữ liệu; gỡ cài đặt giữ dữ liệu; cài lại ⇒ mọi giấy phép "cần cấp lại" nhưng dữ liệu còn.
- Theme: bộ cài, Launcher, màn cấp phép, app cùng bảng màu; mặc định Sương; đổi theme trong app → lần mở sau Launcher/cấp phép theo kịp.

## 9B. Tài khoản và phân quyền (theo từng công ty)

Mỗi công ty có **danh sách người dùng riêng** (không dùng chung giữa công ty). Hai chế độ (đổi được ở Cài đặt → Tài khoản, chỉ quản trị): **1 người sử dụng** (không đăng nhập, quyền như Quản trị) và **Tài khoản phân quyền**.

**Vai trò**
| Vai trò | Mô tả |
|---|---|
| **Quản trị** | Toàn quyền. Mỗi công ty có ít nhất 1 quản trị (không xóa/hạ quyền được quản trị cuối cùng). |
| **Nhập liệu** | Làm nghiệp vụ hằng ngày (nhập, sửa, in, xuất báo cáo) **nhưng không** được đổi thư mục lưu trữ/sao lưu và **không** được nhập/cập nhật giấy phép. |
| **Xem** (tài khoản khác) | Chỉ xem và in/xuất theo cấu hình; không thêm/sửa/xóa gì. |

**Ma trận quyền** (✔ được · ✖ không — đã chốt)
| Chức năng | Quản trị | Nhập liệu | Xem |
|---|:-:|:-:|:-:|
| Xem dữ liệu, báo cáo, tra cứu | ✔ | ✔ | ✔ |
| In / xuất Excel – PDF báo cáo | ✔ | ✔ | ✔ |
| Nhập, sửa, xóa nghiệp vụ (phiếu, cân, kiểm kê…) | ✔ | ✔ | ✖ |
| Thông tin công ty trường **tự do** (người lập, giám đốc…) | ✔ | ✔ | ✖ |
| Thông tin công ty trường `*` theo giấy phép | ✖ (chỉ đổi qua giấy phép) | ✖ | ✖ |
| **Đổi thư mục lưu trữ dữ liệu / thư mục sao lưu** | ✔ | **✖** | ✖ |
| **Nhập / cập nhật giấy phép, tạo công ty mới** | ✔ | **✖** | ✖ |
| Sao lưu ngay | ✔ | ✔ | ✖ |
| Khôi phục từ bản sao lưu, chốt kỳ/khóa sổ, nhập dữ liệu cũ hàng loạt | ✔ | ✖ | ✖ |
| Quản lý người dùng (tạo, đổi vai trò, khóa, đặt lại mật khẩu) | ✔ | ✖ | ✖ |
| Đổi chế độ 1 người ↔ tài khoản phân quyền | ✔ | ✖ | ✖ |
| Đổi mật khẩu của chính mình | ✔ | ✔ | ✔ |
| Gỡ công ty khỏi danh sách | ✔ | ✖ | ✖ |

**Quy tắc kỹ thuật**
- **Cưỡng chế ở tiến trình chính/back-end**: mỗi thao tác kiểm quyền theo vai trò của phiên hiện tại; giao diện chỉ ẩn/khóa nút cho gọn, không phải lớp bảo vệ. Gọi thẳng kênh nội bộ bằng vai trò thấp phải bị từ chối và ghi nhật ký `PERMISSION_DENIED`.
- Khai báo quyền ở **một bảng duy nhất** (vai trò → tập quyền), mọi nơi dùng chung.
- **Mật khẩu tối thiểu 8 ký tự** (không toàn khoảng trắng) cho mọi mật khẩu đặt mới; tài khoản cũ mật khẩu ngắn vẫn đăng nhập được, nhưng khi đổi phải đạt mức tối thiểu.
- **Khôi phục / nhập dữ liệu của công ty khác bị từ chối**: kiểm MST chuẩn hóa trong gói sao lưu/JSON với MST của công ty đang mở; dữ liệu cũ không có MST chỉ nhận khi quản trị xác nhận.
- Mật khẩu băm bằng KDF chậm có muối; khóa tạm khi nhập sai tăng dần (theo hồ sơ, lưu bền); đổi mật khẩu bắt buộc nhập lại mật khẩu cũ.
- Khôi phục mật khẩu bằng giấy phép (8.6) **chỉ đặt lại tài khoản Quản trị**; các tài khoản khác do quản trị đặt lại.
- Nhật ký kiểm toán ghi người thực hiện (tên đăng nhập + vai trò) cho các thao tác nhạy cảm: đổi thư mục, giấy phép, người dùng, khôi phục, xóa.
- Chuyển từ "1 người" sang "phân quyền": bắt buộc tạo quản trị (tên + mật khẩu) trước khi áp dụng. Từ "phân quyền" về "1 người": chỉ quản trị, xác nhận bằng mật khẩu; **không xóa** danh sách người dùng (giữ để bật lại).
- Phiên: khóa phiên khi đóng app; đổi công ty = thoát app nên phiên không rò sang công ty khác.

**Kiểm thử**: từng vai trò × từng thao tác trong ma trận (UI và gọi thẳng kênh nội bộ); Nhập liệu không đổi được thư mục dữ liệu/sao lưu, không nạp được giấy phép; Xem không ghi được gì; quản trị cuối cùng không bị xóa/hạ quyền; reset bằng giấy phép chỉ mở lại quản trị đúng MST; chế độ 1 người có quyền quản trị; mật khẩu không xuất hiện ở tệp/nhật ký/IPC trả về.

## 9C. Công cụ cấp phép phía nhà cung cấp (tham chiếu HAK-CapPhep.html — các mục khóa MST, tên file, nhật ký đã được cài đặt)
Mô tả công cụ tham chiếu (một trang HTML chạy offline, trình duyệt Chrome/Edge): giữ **khóa riêng Ed25519** mã hóa bằng mật khẩu (PBKDF2 + AES-GCM, sao lưu `.hakkey`); nhận **mã yêu cầu**, nhập thông tin công ty + ngày hết hạn, trả **mã phản hồi** và **file giấy phép** (thông tin công ty mã hóa cho đúng yêu cầu). Mọi app của nhà cung cấp dùng chung một khóa công khai.
- **Trường bắt buộc**: Tên, Địa chỉ, Mã số thuế (10 / 10-3 / 13 số, chuẩn hóa thành `10 số-3 số`), Số điện thoại (≥ 8 chữ số). Trường theo từng app (mã HS, địa chỉ thu mua, link nguồn dữ liệu…) chỉ bắt buộc với app cần chúng — mỗi app tự khai báo tập trường bắt buộc, app khác coi là tùy chọn.
- **Khóa danh sách công ty của công cụ là MST chuẩn hóa** (không phải tên): cùng MST khác tên → cảnh báo/cập nhật bản đã có; cùng tên khác MST → cho phép nhưng cảnh báo.
- **Tên file xuất** chứa MST và ngày (`..._<MST>_<yyyymmdd>`), tránh ghi đè khi cấp cho nhiều công ty.
- **Nhật ký cấp phép cục bộ** (MST, app, máy, ngày cấp, hạn) có xuất/nhập; hiển thị khác biệt so với lần cấp trước cho cùng MST.
- ~~Cấp nhiều yêu cầu một lượt~~ — **không làm** (đã chốt); cấp lại cho nhiều công ty = cấp lần lượt từng yêu cầu.
- Không thay đổi giao thức/định dạng đã phát hành; thay đổi công cụ chỉ ở giao diện và quy trình, tương thích với app đã cài.

## 10. Giao diện (mô tả)

- **Launcher** (xem chi tiết 8.1): lưới thẻ công ty; mỗi thẻ có huy hiệu trạng thái (Còn hạn / Sắp hết hạn N ngày / Hết hạn / Cần cấp lại / Chưa kích hoạt), nút *Mở*, *Cập nhật giấy phép*, menu *Gỡ khỏi danh sách*. Nút *Thêm công ty*, *Cấp lại hàng loạt* (hiện khi có hồ sơ cần cấp lại). Có ô tìm theo tên/MST (luôn hiện), sắp xếp theo lần dùng gần nhất / tên, cuộn mượt khi số công ty lớn (không giới hạn số lượng).
- **Màn kích hoạt** (dùng chung cho thêm / cập nhật / cấp lại): 3 bước rõ ràng — ① sao chép yêu cầu ② dán mã phản hồi ③ chọn file; mỗi bước báo lỗi tiếng Việt cụ thể (sai máy, sai công ty, hết hạn, bị sửa…), hiển thị tên công ty đang xử lý.
- **Trong app**: tiêu đề luôn hiện tên công ty + MST đang mở; menu *Đổi công ty*; Cài đặt → Đơn vị hiện thông tin từ giấy phép (trường khóa/không khóa), hạn dùng, nút *Cập nhật giấy phép*.
- Thông báo không chặn (toast/hộp thoại) cho: sắp hết hạn, đồng hồ bị lùi, đã gắn/cập nhật công ty.

## 11. Kiểm thử bắt buộc (viết trước khi code — TDD)

1. Thêm 3 công ty → 3 giấy phép độc lập; phản hồi của A cho yêu cầu B bị từ chối.
2. Thêm công ty trùng MST (kể cả `0401447476001` vs `0401447476-001`) → từ chối, không tạo thư mục.
3. Cập nhật giấy phép khác MST → từ chối, giữ nguyên; cùng MST → cập nhật thông tin, số liệu nghiệp vụ không đổi.
4. Một giấy phép hết hạn → chỉ hồ sơ đó bị khóa.
5. Đổi mã lần cài → mọi hồ sơ `REISSUE`; cấp lại hàng loạt từng dòng độc lập.
6. Cách ly dữ liệu: dữ liệu/chứng từ/sao lưu/nhật ký của A không xuất hiện ở B; không thoát thư mục hồ sơ qua `../`.
7. Tài khoản riêng; khôi phục mật khẩu A bằng file của B → từ chối.
8. Lùi đồng hồ ở A rồi sang B → vẫn dùng mốc lớn nhất.
9. Di trú từ bản một-công-ty (có/không thư mục dữ liệu tùy chỉnh) → đủ số liệu; lỗi giữa chừng → hoàn tác; chạy lại không hỏng.
10. Hủy giữa chừng khi thêm công ty → không để lại hồ sơ/thư mục; hủy khi cập nhật → giữ giấy phép cũ.
11. Sổ đăng ký hỏng/ghi dở (mất điện) → khôi phục từ bản dự phòng, không mất hồ sơ.
12. Chạy đồng thời hai phiên → phiên thứ hai bị chặn.
13. Launcher: công ty mặc định được chọn sẵn ở lần mở sau; công ty chế độ tài khoản hiện form (tên đăng nhập điền sẵn, mật khẩu trống), chế độ 1 người dùng vào thẳng; mật khẩu không bao giờ được lưu/điền sẵn.
14. Tạo công ty mới: thư mục dữ liệu mới bắt buộc, từ chối thư mục đã có dữ liệu hoặc lồng nhau; xong vào thẳng app ở chế độ 1 người dùng; hủy giữa chừng không để lại thư mục.

## 12. Tiêu chí nghiệm thu

- [ ] Phân quyền Quản trị / Nhập liệu / Xem đúng ma trận 9B, cưỡng chế ở back-end; Nhập liệu không đổi được thư mục lưu trữ/sao lưu và không nhập được giấy phép.
- [ ] Bộ cài cho chọn thư mục cài, thư mục dữ liệu, thư mục sao lưu và chế độ sử dụng; chọn phân quyền thì tạo quản trị, mật khẩu không lộ ra đĩa dạng rõ.
- [ ] Màn mở app luôn cho chọn công ty/giấy phép, có mặc định cho lần sau và nút Tạo công ty mới; chọn công ty có tài khoản thì hiện form đăng nhập, 1 người dùng thì vào thẳng; tạo công ty mới có thư mục dữ liệu riêng và vào app ngay.
- [ ] Bộ cài: máy sạch chỉ có "cài mới"; máy có dữ liệu có "tiếp tục" / "tạo mới"; theme kính sương mờ đồng bộ ở bộ cài, Launcher, màn cấp phép và app.
- [ ] "Tiếp tục với dữ liệu có sẵn" đối chiếu đúng với giấy phép; không khớp → chỉ có "tạo công ty mới" hoặc xin cấp lại, không bao giờ mở nhầm dữ liệu.
- [ ] Một máy dùng ≥ 3 công ty, mỗi công ty giấy phép + dữ liệu + tài khoản riêng; chọn được khi mở app và đổi được khi đang dùng.
- [ ] Thêm công ty / cập nhật giấy phép / cấp lại hàng loạt hoạt động độc lập theo từng công ty, đúng luật cùng-MST.
- [ ] Không có đường nào để giấy phép hay dữ liệu công ty này mở công ty khác.
- [ ] Nâng cấp từ bản cũ giữ nguyên dữ liệu và có đường quay lui.
- [ ] Cảnh báo hết hạn hiển thị ở Launcher cho mọi công ty.
- [ ] Toàn bộ test cũ vẫn xanh; test mục 11 xanh; báo kết quả chạy thật.

## 13. Cách làm việc yêu cầu

1. Chốt các điểm mở (mục 14) bằng một lượt hỏi ngắn.
2. Viết kế hoạch ngắn gọn, chia bước nhỏ có thể kiểm chứng.
3. Làm theo thứ tự: **ProfileRegistry + migration** → **LicenseService theo hồ sơ** → **Session/đổi công ty** → **Launcher & màn kích hoạt** → **cập nhật / cấp lại hàng loạt** → **tài liệu & changelog**.
4. Commit nhỏ, mô tả rõ; không tự tạo PR; chỉ báo "xong" khi đã chạy test và thấy kết quả.

## 14. Điểm cần chốt với chủ sản phẩm

1. ~~Tài khoản~~ — **Đã chốt: mỗi công ty một tài khoản riêng** (xem nguyên tắc 7).
2. ~~Đổi công ty~~ — **Đã chốt: tắt app, mở lại ra màn chọn công ty/giấy phép** (xem 8.3).
3. ~~Giới hạn số công ty~~ — **Đã chốt: không giới hạn** số công ty trên một app / một máy (mỗi lần chỉ mở một công ty). Hệ quả thiết kế: Launcher phải dùng tốt với số lượng lớn (tìm theo tên/MST, sắp xếp theo lần dùng gần nhất, cuộn/phân trang, không tải hết dữ liệu từng công ty khi hiện danh sách); cấp lại hàng loạt xử lý danh sách dài; không có hằng số giới hạn nào trong mã.
4. ~~Công cụ cấp nhiều yêu cầu một lượt~~ — **Đã chốt: không cần**. Nhà cấp phép cấp từng yêu cầu như hiện nay; "Cấp lại hàng loạt" (8.5) chỉ là màn quản lý phía app (liệt kê các yêu cầu, sao chép từng mã / tất cả), không đòi hỏi công cụ cấp phép xử lý nhiều mã cùng lúc.
5. ~~Các quyền ◐~~ — **Đã chốt**: Xem được in/xuất; Nhập liệu được sao lưu ngay nhưng không khôi phục / chốt kỳ / nhập dữ liệu cũ hàng loạt (xem ma trận 9B).
6. ~~Mật khẩu quản trị ở bộ cài~~ — **Đã chốt**: nhập ở màn "Thiết lập ban đầu" ở lần mở app đầu, không ghi mật khẩu ra đĩa dạng rõ (xem 9A.2b).
