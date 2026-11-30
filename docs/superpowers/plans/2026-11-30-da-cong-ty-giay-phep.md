# Nhiều công ty / nhiều giấy phép trong một app — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một bản cài Kho dăm keo HAK dùng được cho không giới hạn công ty; mỗi công ty có giấy phép HAK, dữ liệu, thư mục sao lưu và tài khoản (Quản trị / Nhập liệu / Xem) riêng; chọn công ty ở màn mở app; bộ cài và màn cấp phép cùng theme kính sương mờ.

**Architecture:** Mỗi công ty là một *Hồ sơ* (`companies/<MST>/` gồm `license/`, `tai_khoan.json`, dữ liệu) ghi trong sổ `companies.json`. App mở **đúng một hồ sơ mỗi tiến trình**; đổi công ty = thoát app và mở lại ra màn chọn, nên các biến toàn cục hiện có của `main.js` (`store`, `account`, `licSvc`, `licenseInfo`) giữ nguyên nhưng được nạp từ hồ sơ đã chọn. Giao thức `HAK4/HAKA4/.haksetup` và khóa công khai không đổi. Quyền kiểm ở tiến trình chính qua một bảng quyền duy nhất.

**Tech Stack:** Electron, Node `node:test`, sql.js (`src/db.js`), NSIS (electron-builder), HTML/CSS thuần cho màn chọn công ty và cấp phép.

**Spec:** `PROMPT_DA_CONG_TY_DA_GIAY_PHEP.md` (bản gắn với repo này, mục 3.1–3.9) và `PROMPT_MAU_DA_CONG_TY_DA_GIAY_PHEP.md` (mục 6–9C, 11–12). Quyết định đã chốt: mỗi công ty một tài khoản; đổi công ty = tắt app mở lại ra màn chọn; **MST là khóa**; không giới hạn số công ty; không làm công cụ cấp hàng loạt; mật khẩu quản trị nhập ở màn "Thiết lập ban đầu"; Xem được in/xuất, Nhập liệu được sao lưu ngay nhưng không khôi phục / chốt kỳ / nhập dữ liệu cũ.

> **Phạm vi:** spec gồm 4 hệ con. Plan chia **4 mốc (M1–M4)**, mỗi mốc chạy được và kiểm thử được riêng; có thể tách thành 4 plan nếu muốn giao nhiều người. Thứ tự bắt buộc: M1 → M2 → M3 → M4 (M4 độc lập M3 nhưng cần M2).

## Global Constraints

- `package.json` `build.appId` = `vn.hak.khodamkeo`; mã cấp phép `com.hakgroup.khodamkeo` (`licensing/license-config.json`) **không đổi**; giao thức `HAK4./HAKA4./haksetup-ed25519-v4`, khóa ghim `src/license/issuer-key.js` **không đổi**. Bản đóng gói bỏ qua `HAK_LICENSE_ENFORCE/QA_KEY/QA_MACHINE`.
- MST chuẩn hóa bằng `P.normalizeMst` (`src/license/protocol.js`): dạng `10 số` hoặc `10 số-3 số`. ID hồ sơ = MST chuẩn hóa, chỉ gồm `[0-9-]`.
- Đổi công ty = thoát hẳn app rồi mở lại màn chọn công ty (không truyền sẵn công ty). Một tiến trình chỉ mở một công ty. `requestSingleInstanceLock` giữ nguyên.
- Mặc định mọi lần mở app có ≥ 1 hồ sơ đều hiện màn chọn; không bỏ qua dù có công ty mặc định. Công ty mặc định chỉ được **chọn sẵn**.
- Công ty mới tạo ở màn mở app: thư mục dữ liệu **mới/trống** bắt buộc chọn, chế độ tài khoản mặc định `{"mode":"single"}` (không `setup`), xong vào app luôn.
- Không giới hạn số công ty; không đặt hằng số trần.
- Trường khóa theo giấy phép (nhãn `*`, không sửa trong app): `TenCty→ten`, `DiaChi→diaChi`, `MST→mst`, `SDT→sdt`; thêm `MaHS→maHS`, `NhaMay→nhaMay`, `DiaChiThuMua→diaChiThuMua` **chỉ khi giấy phép có giá trị**. Khác MST không bao giờ là "cập nhật giấy phép".
- Vai trò: `admin` (toàn quyền) · `entry` (nghiệp vụ; **không** đổi thư mục lưu trữ/sao lưu, **không** nạp/cập nhật giấy phép, không quản lý người dùng, không khôi phục / chốt kỳ / nhập dữ liệu cũ) · `view` (chỉ xem, in, xuất). Chế độ `single` = quyền `admin`.
- Mật khẩu: không ghi dạng rõ ra đĩa, dòng lệnh, nhật ký, IPC trả về; băm scrypt như `src/account.js`. Quên mật khẩu bằng giấy phép chỉ đặt lại tài khoản quản trị đầu tiên (`primaryAdmin`) và chỉ khi MST khớp.
- **Độ dài mật khẩu tối thiểu = 8 ký tự** (hằng `MIN_PASSWORD_LENGTH = 8` export từ `src/account.js`, tối đa 256, không được toàn khoảng trắng). Áp dụng cho mọi mật khẩu **đặt mới**: tạo quản trị (`enable`, màn Thiết lập ban đầu), `addUser`, `resetUserPassword`, `changeOwnPassword`, `resetPassword` (khôi phục bằng giấy phép). Tài khoản cũ có mật khẩu ngắn hơn vẫn đăng nhập được (không khóa người dùng), nhưng khi đổi mật khẩu phải đạt mức tối thiểu.
- **Cách ly dữ liệu giữa công ty**: khôi phục bản sao lưu / gói `.zip` / nhập JSON mà mã số thuế bên trong **khác** MST của hồ sơ đang mở bị **từ chối** (`MST_MISMATCH`); dữ liệu cũ chưa có MST chỉ nhận khi quản trị xác nhận rõ.
- **Nhật ký ghi người thực hiện**: mọi dòng `audit_log` do tiến trình chính ghi cho thao tác nhạy cảm mang `user` và `role` (lưu trong cột `extra`).
- **Bản portable** (`build.win.target` có `portable`) không có tệp của bộ cài: luôn vào màn chọn công ty; mặc định thư mục dữ liệu `<thư mục exe>/KhoDamKeo_DuLieu/<MST>`; chế độ tài khoản và thư mục sao lưu hỏi ở màn Thiết lập ban đầu.
- Mọi ghi `companies.json`, giấy phép, tài khoản: file tạm → `rename` (nguyên tử). Thao tác phá hủy (gỡ công ty, migrate) chỉ *di chuyển*, không xóa.
- Theme mặc định `suong`; token đạt tương phản AA ≥ 4,5:1 (giữ `tests/theme-kinh.test.js` xanh).
- `package.json` script `test` liệt kê từng file test: **mỗi test mới phải được thêm vào danh sách đó**. Môi trường mới cần `npm ci` trước (thiếu `sql.js` sẽ lỗi `Cannot find module 'sql.js'`).
- Chạy `node --test <file>` cho từng task; cuối mỗi mốc chạy `npm test`. Không báo "xong" khi chưa thấy kết quả chạy thật.

## Review Focus

Các tình huống spec ngụ ý nhưng task dễ bỏ sót (mỗi dòng có test ở task chủ):

1. **Mất điện giữa lúc ghi `companies.json` / giữa migrate** → sổ hỏng không được làm mất hồ sơ; phải dùng `.bak` hoặc hoàn tác (Task 1, 3).
2. **Hai công ty trùng tên, khác MST; cùng MST viết `0401447476001` vs `0401447476-001`** → vẫn chỉ một hồ sơ cho cùng MST (Task 1, 4).
3. **Tên đăng nhập `None`/rỗng, mật khẩu toàn khoảng trắng, quản trị cuối cùng bị xóa/hạ quyền** → bị từ chối (Task 11).
4. **Gọi thẳng IPC bằng vai trò thấp (bỏ qua giao diện)**, kể cả `state:save`, `dir:apply`, `license:renew`, `backup:restore` (Task 12).
5. **Sửa trường `*` bằng dữ liệu nhập/khôi phục từ sao lưu cũ có công ty khác** → bị đặt lại theo giấy phép (Task 14).
6. **Thư mục dữ liệu mới là thư mục con/cha của công ty khác, hoặc đã chứa `kho.sqlite`, hoặc chỉ-đọc** (Task 4).
7. **Cài lại → mã lần cài đổi → mọi hồ sơ `reissue` nhưng dữ liệu còn nguyên**; hồ sơ lỗi không làm hỏng danh sách (Task 3, 7).
8. **Lùi đồng hồ ở công ty A rồi mở công ty B** (mốc giờ dùng chung ở `userData/license/clock.json`) (Task 6).
9. **Khôi phục / nhập gói sao lưu của công ty B vào công ty A** → bị từ chối, dữ liệu A nguyên vẹn (Task 12A).
10. **Bản portable chạy lần đầu, không có tệp bộ cài** → vẫn vào màn chọn công ty, không lỗi (Task 16A).
11. **Mật khẩu 7 ký tự khi tạo/đổi; tài khoản cũ mật khẩu ngắn vẫn đăng nhập được** (Task 9).

---

# MỐC M1 — Lõi hồ sơ công ty (Node thuần, không Electron)

### Task 0: Chuẩn bị môi trường

**Files:** Modify: `package.json` (chỉ danh sách script `test` ở các task sau)

- [ ] **Step 1:** Chạy `npm ci`; Expected: cài thành công, `node --test tests/license.test.js` PASS.
- [ ] **Step 2:** Chạy `npm test`; ghi lại số test xanh/đỏ làm mốc so sánh (các lỗi có sẵn, nếu có, ghi vào đầu `CHANGELOG.md` mục "Đã biết").

### Task 1: Sổ đăng ký hồ sơ công ty

**Files:**
- Create: `src/companies.js`
- Test: `tests/companies.test.js`

**Interfaces:**
- Produces:
  - `class CompanyError extends Error { code: 'BAD_MST'|'DUP_MST'|'NOT_FOUND'|'BAD_DIR'|'REGISTRY_CORRUPT' }`
  - `idFromMst(mst: string): string` — chuẩn hóa bằng `P.normalizeMst`, ném `BAD_MST` nếu không khớp `/^\d{10}(-\d{3})?$/`.
  - `openRegistry(rootDir: string): Registry` với `Registry = { list(): Profile[] /*lastUsedAt giảm dần, bỏ 'removed'*/, get(id): Profile|null, add({mst,name,dataDir?}): Profile, update(id, patch: Partial<Pick<Profile,'name'|'dataDir'|'lastUsedAt'|'lastUser'>>): Profile, touch(id): void, rename(oldId: string, newMst: string): Profile, setDefault(id: string|null): void, defaultId(): string|null, softRemove(id): string /*đường dẫn mới*/ }`
  - `profilePaths(rootDir: string, profile: Profile): { root, licenseDir, accountDir, dataDir }` — `root = <rootDir>/companies/<id>`, `licenseDir = root/license`, `accountDir = root`, `dataDir = profile.dataDir || root/data`.
  - `Profile = { id, mst, name, dataDir: string|null, createdAt: string, lastUsedAt: string|null, lastUser: string|null, status: 'active'|'removed' }`.

- [ ] **Step 1: Viết test lỗi** trong `tests/companies.test.js` (dùng thư mục tạm `fs.mkdtempSync`):
  - `'add: MST 13 số liền và dạng có gạch nối là cùng một hồ sơ'` — `add({mst:'0401447476001',name:'A'})` rồi `add({mst:'0401447476-001',name:'B'})` ném `code==='DUP_MST'`; `list().length===1`; `list()[0].id==='0401447476-001'`.
  - `'add: hai công ty trùng tên khác MST đều lưu được (không giới hạn số lượng)'` — thêm 200 hồ sơ với MST khác nhau cùng tên, `list().length===200`.
  - `'idFromMst: chỉ nhận MST hợp lệ, không cho ký tự lạ'` — `'../x'`, `''`, `'12345'` ném `BAD_MST`.
  - `'ghi nguyên tử: sổ hỏng giữa chừng → mở lại bằng .bak, không mất hồ sơ'` — ghi 2 hồ sơ, cắt cụt `companies.json` còn nửa; `openRegistry` đọc lại thấy đủ 2 hồ sơ; nếu cả hai hỏng ném `REGISTRY_CORRUPT` và **không ghi đè** file hỏng.
  - `'setDefault/defaultId; softRemove chuyển thư mục sang companies/_removed/<MST>_<time> và không xóa file'`.
  - `'rename: đổi id hồ sơ chưa gắn MST sang MST thật, dời thư mục, từ chối nếu MST đã có'`.
- [ ] **Step 2:** Chạy `node --test tests/companies.test.js`; Expected: FAIL `Cannot find module '../src/companies'`.
- [ ] **Step 3:** Cài `src/companies.js`. Sổ ở `<rootDir>/companies.json` dạng `{version:1, defaultId, profiles:[…]}`; mỗi lần ghi: ghi `.tmp` → copy bản cũ sang `.bak` → `rename`. Khi đọc, lỗi parse thì thử `.bak`.
- [ ] **Step 4:** Chạy lại test; Expected: PASS. Thêm `tests/companies.test.js` vào script `test` ở `package.json`.
- [ ] **Step 5: Commit** `feat(companies): sổ đăng ký hồ sơ công ty khóa theo MST`.

### Task 2: Quyền, vai trò (bảng duy nhất)

**Files:**
- Create: `src/permissions.js`
- Test: `tests/permissions.test.js`

**Interfaces:**
- Produces: `ROLES = ['admin','entry','view']`; `PERMS` gồm đúng: `data.read`, `data.write`, `report.export`, `backup.now`, `backup.restore`, `period.close`, `data.import`, `storage.change`, `license.manage`, `company.manage`, `users.manage`, `account.mode`; `can(role: string, perm: string): boolean` (vai trò/quyền lạ → `false`).

- [ ] **Step 1: Test lỗi:** `'ma trận quyền đúng spec'` — bảng `{admin:[tất cả], entry:['data.read','data.write','report.export','backup.now'], view:['data.read','report.export']}`; kiểm từng ô cả `can(role, p)===true` lẫn mọi quyền còn lại `false`; `can('khach','data.read')===false`; `can('entry','storage.change')===false`; `can('entry','license.manage')===false`.
- [ ] **Step 2:** Chạy; Expected FAIL (thiếu module).
- [ ] **Step 3:** Cài `src/permissions.js` (đóng băng bằng `Object.freeze`).
- [ ] **Step 4:** Chạy; PASS; thêm vào script `test`.
- [ ] **Step 5: Commit** `feat(auth): bảng quyền theo vai trò`.

### Task 3: Trạng thái giấy phép theo hồ sơ + migrate bản 1-công-ty

**Files:**
- Create: `src/company-status.js`, `src/migrate.js`
- Test: `tests/company-status.test.js`, `tests/migrate.test.js`
- Modify: `src/license/index.js` (chỉ export thêm `STATE_OF_CODE` nếu cần)

**Interfaces:**
- Consumes: `openRegistry`, `profilePaths` (Task 1); `L.createService` (`src/license/index.js`).
- Produces:
  - `statusOf(opts: { paths: ReturnType<profilePaths>, appRoot: string, packaged: boolean, exeDir: string, env?: object, reader?: Function, highWater?: ()=>number, now?: ()=>number }): Promise<{ state: 'valid'|'expiring'|'expired'|'reissue'|'unactivated'|'error', code?: string, message?: string, expiresAt?: number, company?: object }>` — gọi `createService({dir: paths.licenseDir, dataCompany: () => null, …}).check()`; `missing→unactivated`, `install→reissue`, `expired→expired`, lỗi khác→`error`; còn hạn ≤ 7 ngày → `expiring`. **Không mở CSDL.**
  - `migrateLegacy(opts: { userDataDir: string, rootDir: string, registry: Registry, legacyDataDir: string, Store: typeof Store, version: string }): Promise<{ migrated: boolean, profileId?: string }>` — nếu `companies.json` chưa có và tồn tại `userData/license/license.json` hoặc `kho.sqlite` ở `legacyDataDir`: sao lưu `kho.sqlite` vào `<userData>/migrate-backup-<time>/`; đọc MST từ `store.getCompanyBinding()`; **rename** `userData/license/{license,pending,reset-pending,renew.flag,expiry-warned,install-mode-used}` và `userData/tai_khoan.json` + `dang_nhap_sai.json` vào `companies/<MST>/`; hồ sơ trỏ `dataDir = legacyDataDir` (không di chuyển dữ liệu). **Giữ `userData/license/clock.json` tại chỗ** (dùng chung). Chưa có MST → id `chua-gan-<yyyymmddHHMMSS>` (sau đó `registry.rename` khi giấy phép hợp lệ ở Task 9). Idempotent: chạy lần hai không đổi gì; lỗi giữa chừng → trả mọi file về chỗ cũ.

- [ ] **Step 1: Test lỗi** `tests/company-status.test.js` (dùng `tests/helpers/hak-issuer.js` như `tests/account-reset.test.js`): `'chưa có license.json → unactivated'`; `'giấy phép còn 3 ngày → expiring'`; `'đổi mã lần cài → reissue (dữ liệu không bị đụng)'`; `'hết hạn → expired'`; `'hai hồ sơ độc lập: hỏng một không ảnh hưởng hồ sơ kia'`.
- [ ] **Step 2: Test lỗi** `tests/migrate.test.js`: `'migrate: dữ liệu bản 3.7.1 một công ty → một hồ sơ, đủ phiếu, giấy phép + tài khoản đã chuyển, kho.sqlite không đổi byte'`; `'migrate chạy lần hai: không đổi gì'`; `'migrate lỗi giữa chừng (rename thứ hai ném lỗi) → file về chỗ cũ'`; `'dữ liệu có thư mục tùy chỉnh (cai_dat_may.json duLieuDir) → hồ sơ.dataDir = thư mục đó'`.
- [ ] **Step 3:** Chạy cả hai; Expected FAIL.
- [ ] **Step 4:** Cài `src/company-status.js` và `src/migrate.js` đúng chữ ký trên.
- [ ] **Step 5:** Chạy lại; PASS; thêm hai file vào script `test`.
- [ ] **Step 6: Commit** `feat(companies): trạng thái giấy phép theo hồ sơ và migrate bản một công ty`.

### Task 4: Tạo công ty mới (thư mục dữ liệu mới, vào app luôn)

**Files:**
- Create: `src/new-company.js`
- Test: `tests/new-company.test.js`
- Modify: `src/account.js` — chỉ để `openAccount(dir)` nhận thư mục chứa `tai_khoan.json` rỗng (đã có)

**Interfaces:**
- Consumes: `openRegistry`, `profilePaths`, `idFromMst` (Task 1); `Store` (`src/db.js`).
- Produces:
  - `validateNewDataDir(dir: string, otherDirs: string[]): string` — trả đường dẫn chuẩn hóa; ném `CompanyError('BAD_DIR', <lý do tiếng Việt>)` khi: không tuyệt đối; không ghi được; đã có `kho.sqlite`; trùng/là cha/là con của thư mục nào trong `otherDirs`.
  - `finalizeNewCompany(opts: { registry: Registry, rootDir: string, tempDir: string, company: {TenCty,DiaChi,MST,SDT,…}, dataDir: string|null, version: string, Store: typeof Store }): Promise<Profile>` — một giao dịch: kiểm MST chưa có (`DUP_MST`); `validateNewDataDir`; `rename(tempDir → companies/<id>)`; tạo `<dataDir>/<id>` hoặc `root/data`; `new Store(dir).open(version)`; `store.applyLicensedCompany(company,{mode:'new'})`; ghi `tai_khoan.json` = `{"mode":"single"}`; `store.appendAudit({action:'COMPANY_ADDED_BY_LICENSE',…})`; `registry.add(...)`. Lỗi bất kỳ bước → hoàn tác (đưa temp dir về, xóa thư mục dữ liệu vừa tạo nếu rỗng, sổ không đổi).

- [ ] **Step 1: Test lỗi:**
  - `'validateNewDataDir: từ chối thư mục đã có kho.sqlite / lồng nhau / chỉ-đọc'` (ba ca).
  - `'finalizeNewCompany: tạo hồ sơ, CSDL trống gắn đúng MST, tai_khoan.json = {mode:single}'`.
  - `'finalizeNewCompany: MST trùng → DUP_MST, không tạo thư mục, tempDir còn nguyên'`.
  - `'finalizeNewCompany: Store.open lỗi → hoàn tác sạch'` (giả `Store` ném lỗi).
- [ ] **Step 2:** Chạy; Expected FAIL.
- [ ] **Step 3:** Cài `src/new-company.js`.
- [ ] **Step 4:** Chạy; PASS; thêm vào script `test`.
- [ ] **Step 5: Commit** `feat(companies): tạo công ty mới với thư mục dữ liệu riêng`.

---

# MỐC M2 — Màn chọn công ty và `main.js` theo hồ sơ

### Task 5: `main.js` nạp mọi đường dẫn từ hồ sơ hiện tại

**Files:**
- Modify: `src/main.js` (các hàm `dataDir`, `defaultDir`, `renewFlagFile`, `expiryWarnedFile`, `modeUsedFile`, `licenseService`, `openAccount(app.getPath('userData'))` ở `whenReady`), `src/paths.js`
- Test: `tests/main-profile-paths.test.js` (thuần Node, test hàm tách ra `src/profile-context.js`)
- Create: `src/profile-context.js`

**Interfaces:**
- Produces: `makeContext(rootDir: string, profile: Profile): { profile, paths, licenseFile(name: string): string, accountDir: string, dataDir: string, clockFile: string }` — `clockFile = <rootDir>/license/clock.json` (**dùng chung mọi hồ sơ**), mọi tệp giấy phép khác nằm trong `paths.licenseDir`.

- [ ] **Step 1: Test lỗi:** `'ngữ cảnh hai hồ sơ: licenseFile/accountDir/dataDir khác nhau, clockFile giống nhau'`; `'dataDir ưu tiên profile.dataDir, mặc định root/data'`.
- [ ] **Step 2:** Chạy; FAIL.
- [ ] **Step 3:** Cài `src/profile-context.js`; trong `main.js` thêm biến `ctx` (gán sau khi người dùng chọn công ty) và thay mọi `path.join(app.getPath('userData'), 'license', …)` / `dataDir()` / `openAccount(app.getPath('userData'))` bằng `ctx.*`. `readClock/writeClock` dùng `ctx.clockFile`. Khi `ctx` chưa có (chưa chọn công ty) mọi IPC nghiệp vụ ném lỗi như `chk` hiện nay.
- [ ] **Step 4:** Chạy test mới và `node --test tests/paths.test.js tests/license.test.js tests/startup.test.js`; PASS.
- [ ] **Step 5: Commit** `refactor(main): đường dẫn giấy phép, tài khoản, dữ liệu theo hồ sơ đang mở`.

### Task 6: Màn chọn công ty (Launcher) — cửa sổ, IPC, đăng nhập theo chế độ công ty

**Files:**
- Create: `src/launcher/index.js`, `src/launcher/launcher.html`, `src/launcher/launcher.js`, `src/launcher/preload.js`
- Modify: `src/main.js` (`whenReady`: đọc sổ → `Launcher.choose()` → nạp `ctx` → mở dữ liệu → cổng cấp phép → `createWindow`)
- Test: `tests/launcher.test.js` (logic thuần), `scripts/verify-launcher-e2e.js` (Electron thật, chạy `xvfb-run`)

**Interfaces:**
- Consumes: `openRegistry`, `statusOf`, `makeContext`, `openAccount`.
- Produces (trong `src/launcher/index.js`):
  - `listCards(opts): Promise<Card[]>` với `Card = { id, name, mst, state, expiresAt, accountMode: 'single'|'account'|'setup', lastUser: string|null, lastUsedAt, isDefault }` — chỉ đọc `license/` và `tai_khoan.json`, **không mở CSDL**; hồ sơ lỗi vẫn trả thẻ `state:'error'` kèm `message`.
  - `async function choose(deps): Promise<{ profile, ctx, account } | null>` — hiện cửa sổ; `null` khi người dùng đóng.
  - IPC (đều qua `guard` kiểm `e.sender` như `src/license/index.js`): `launcher:list`, `launcher:open(id, {setDefault})`, `launcher:login(id, username, password)`, `launcher:new`, `launcher:renew(id)`, `launcher:remove(id, mstConfirm)`.
- Quy tắc: mở hồ sơ → `statusOf` không dùng được ⇒ chuyển sang màn giấy phép của chính hồ sơ (Task 8); dùng được ⇒ đọc `accountMode`: `account` → form đăng nhập (**tên đăng nhập điền sẵn từ `lastUser`, mật khẩu để trống, không lưu**); `single` → trả hồ sơ ngay. Luôn chọn sẵn công ty mặc định hoặc dùng gần nhất; ô tìm theo tên/MST luôn hiện; danh sách cuộn, sắp xếp theo lần dùng gần nhất, **không tải CSDL của công ty khác**.

- [ ] **Step 1: Test lỗi** `tests/launcher.test.js`: `'listCards: 300 hồ sơ, không mở CSDL (Store không bao giờ được gọi)'`; `'thẻ có accountMode đọc từ tai_khoan.json từng hồ sơ'`; `'hồ sơ license hỏng → thẻ state error, các thẻ khác vẫn đủ'`; `'sắp xếp: mặc định chọn sẵn, còn lại theo lastUsedAt'`; `'login: mật khẩu sai → lỗi, đúng → trả profile; mật khẩu không xuất hiện trong dữ liệu trả về'`.
- [ ] **Step 2:** Chạy; FAIL.
- [ ] **Step 3:** Cài logic `src/launcher/index.js`; giao diện `launcher.html` dùng token theme chung (Task 17) — trước đó tạm dùng `src/license/activate.html` làm mẫu cho CSP (`default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`), `contextIsolation:true, sandbox:true, nodeIntegration:false`, `setWindowOpenHandler(()=>({action:'deny'}))`, `will-navigate` chặn.
- [ ] **Step 4:** Chạy `node --test tests/launcher.test.js`; PASS. Chạy `xvfb-run -a node scripts/verify-launcher-e2e.js` (kịch bản: 3 hồ sơ — một `single`, một `account`, một `reissue`; kiểm: `single` vào thẳng, `account` hiện form với tên điền sẵn, `reissue` mở màn giấy phép); Expected: in `OK` cho từng kịch bản.
- [ ] **Step 5:** Thêm test vào script `test`; **Commit** `feat(launcher): màn chọn công ty, mặc định lần sau, đăng nhập theo chế độ công ty`.

### Task 7: Màn giấy phép theo hồ sơ — tạo mới, cập nhật, cấp lại (kể cả cấp lại hàng loạt)

**Files:**
- Modify: `src/license/index.js` (`gate`), `src/license/activate.html`, `src/license/activate.js`, `src/license/activate-preload.js`
- Create: `src/launcher/reissue.js` (chỉ logic danh sách cấp lại)
- Test: mở rộng `tests/license.test.js`, `tests/cong-ty-giay-phep.test.js`; tạo `tests/reissue.test.js`

**Interfaces:**
- Consumes: `createService`, `finalizeNewCompany` (Task 4).
- Produces:
  - `gate({ …cũ, ctx, purpose: 'activate'|'renew'|'new', renewFlag: ctx.licenseFile('renew.flag') })` — `purpose:'new'` dùng thư mục tạm `companies/_new-<random>/license`, thêm bước chọn thư mục dữ liệu (IPC `lic:pickDataDir` trả đường dẫn đã qua `validateNewDataDir`) rồi gọi `finalizeNewCompany`; `purpose:'renew'` **từ chối giấy phép khác MST hồ sơ** (`company-mismatch`, giữ giấy phép cũ, nêu tên + MST hai bên) và không tách dữ liệu.
  - `listReissue(cards: Card[]): Array<{ id, name, mst, request: string }>` trong `src/launcher/reissue.js` — chỉ hồ sơ `state==='reissue'`; mỗi dòng có yêu cầu `HAK4` **riêng** (`svc.pending()`); `formatAll(list): string` dạng `Tên — MST — mã` mỗi dòng.
- Quy tắc: thêm công ty trùng MST → `DUP_MST`, hướng dẫn "Cập nhật giấy phép", **giữ yêu cầu** để HAK cấp lại; hủy giữa chừng khi `new` → xóa thư mục tạm; hủy khi `renew` → giữ giấy phép cũ; mỗi hồ sơ cấp lại độc lập.

- [ ] **Step 1: Test lỗi:** `'new: ba công ty → ba yêu cầu HAK4 khác nhau; phản hồi của A cho yêu cầu B bị từ chối'`; `'renew khác MST → company-mismatch, giấy phép cũ nguyên vẹn, dữ liệu không đổi'`; `'renew cùng MST → thay giấy phép, ten/diaChi đồng bộ'`; `'new hủy giữa chừng → không còn thư mục _new-*'`; `'reissue: đổi installId → tất cả hồ sơ reissue; cấp lại hồ sơ 2 lỗi không chặn hồ sơ 3'`; `'formatAll có đúng N dòng'`.
- [ ] **Step 2:** Chạy; FAIL.
- [ ] **Step 3:** Cài; trong `activate.js` thêm bước "Thư mục dữ liệu" chỉ hiện khi `purpose==='new'` (nút chọn + gợi ý `companies/<MST>/data`).
- [ ] **Step 4:** Chạy `node --test tests/license.test.js tests/cong-ty-giay-phep.test.js tests/reissue.test.js tests/license-interop.test.js`; PASS. Chạy `xvfb-run -a node scripts/verify-license-e2e.js`; Expected `OK`.
- [ ] **Step 5:** Thêm `tests/reissue.test.js` vào script `test`; **Commit** `feat(license): tạo, cập nhật, cấp lại giấy phép theo từng công ty`.

### Task 8: Đối chiếu dữ liệu có sẵn ↔ giấy phép (thay cho tách dữ liệu tự động) và "Đổi công ty"

**Files:**
- Modify: `src/main.js` (`separateForNewCompany`, `bindLicensedCompany`, `installMode`, menu), `src/license/company-check.js`
- Test: mở rộng `tests/cong-ty-giay-phep.test.js`

**Interfaces:**
- Produces: `company-check.assess` giữ chữ ký; **thêm** `decideMismatch(opts: { data: {mst,ten}, company: Company }): { action: 'match'|'sync'|'blocked', diffs?: Array<{field,old,new}> }` — `match` khi MST trùng và các trường khóa giống; `sync` khi cùng MST khác `ten/diaChi/sdt` (hiện bảng cũ → mới để xác nhận); `blocked` khi khác MST.
- `blocked` → hộp thoại **hai nút duy nhất**: "Tạo dữ liệu và công ty mới với giấy phép này" (→ `gate({purpose:'new'})`, dữ liệu cũ **giữ nguyên**, hồ sơ cũ vẫn ở Launcher với trạng thái "cần giấy phép đúng công ty") và "Xin cấp lại giấy phép đúng công ty". **Bỏ hành vi `separateDataDir` tự động** (giữ hàm trong `company-check.js` vì test cũ dùng, không gọi từ `main.js`).
- Menu **Hệ thống → Đổi công ty…**: IPC `app:switchCompany` → `store.flush()`, `store.dailyBackup()`, `store.appendAudit({action:'COMPANY_SWITCHED'})`, `account.lock()`, `app.relaunch(); app.exit(0)`.

- [ ] **Step 1: Test lỗi:** `'decideMismatch: cùng MST khác địa chỉ → sync có diffs'`; `'khác MST (kể cả 13 số liền vs có gạch) → blocked'`; `'cùng MST dạng 13 số liền vs 10-3 → match'`; `'blocked + chọn công ty mới: kho.sqlite hồ sơ cũ không đổi băm SHA-256'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS (`node --test tests/cong-ty-giay-phep.test.js`).
- [ ] **Step 3:** Chạy `npm test`; Expected: không test cũ nào đỏ thêm so với Task 0.
- [ ] **Step 4: Commit** `feat(main): đối chiếu theo MST, bỏ tự tách dữ liệu, thêm Đổi công ty` — **kết thúc M2**.

---

# MỐC M3 — Tài khoản nhiều người dùng, phân quyền, trường khóa theo giấy phép

### Task 9: `src/account.js` — nhiều người dùng, vai trò

**Files:**
- Modify: `src/account.js`
- Test: `tests/account-roles.test.js`; mở rộng `tests/account-reset.test.js`

**Interfaces:**
- Consumes: `can` (Task 2).
- Produces: `openAccount(profileDir)` trả thêm: `role(): 'admin'|'entry'|'view'|null`, `can(perm): boolean` (`single` → quyền admin; chưa đăng nhập → `false`), `lastUser(): string|null`, `listUsers(): Array<{username, role, disabled, createdAt}>` (không bao giờ có `hash/salt`), `addUser(username, password, role)`, `setRole(username, role)`, `setDisabled(username, disabled)`, `resetUserPassword(username, newPassword)`, `changeOwnPassword(oldPassword, newPassword)`, `removeUser(username)`; `enable(adminUsername, password)` tạo người dùng quản trị đầu tiên (`primaryAdmin`). `status()` thêm `role`. Tệp: `{mode:'account', primaryAdmin, users:[{username,role,salt,hash,disabled,createdAt}], lastUser}`; **đọc được tệp cũ** `{mode:'account', username, salt, hash}` → một user `admin`.
- Quy tắc mật khẩu: export `MIN_PASSWORD_LENGTH = 8`; `validPassword(p)` đòi `8 ≤ p.length ≤ 256` và `p.trim()` không rỗng — áp dụng cho `enable`, `addUser`, `resetUserPassword`, `changeOwnPassword`, `resetPassword`, `checkNewPassword`; **không** áp dụng cho `login` (tài khoản cũ mật khẩu ngắn vẫn vào được); thông báo lỗi nêu rõ "tối thiểu 8 ký tự".
- Quy tắc: không xóa / hạ quyền / khóa quản trị cuối cùng; `resetPassword` (qua giấy phép) chỉ đặt lại `primaryAdmin`; tên `None`, rỗng, > 64 ký tự, ký tự điều khiển bị từ chối (giữ `validName` hiện có); khóa tạm theo hồ sơ giữ nguyên (`dang_nhap_sai.json`).

- [ ] **Step 1: Test lỗi** `tests/account-roles.test.js`: `'tệp tài khoản cũ → một admin'`; `'addUser/setRole/setDisabled; user bị khóa không đăng nhập được'`; `'quản trị cuối cùng: removeUser/setRole/setDisabled đều bị từ chối'`; `'can(): entry không có storage.change & license.manage; view chỉ data.read & report.export; single có đủ quyền'`; `'listUsers không chứa hash/salt'`; `'resetPassword chỉ đặt lại primaryAdmin, người dùng khác giữ mật khẩu'`; `'mật khẩu toàn khoảng trắng bị từ chối'`; `'mật khẩu 7 ký tự bị từ chối ở enable/addUser/resetUserPassword/changeOwnPassword/resetPassword, 8 ký tự được'`; `'tệp tài khoản cũ có mật khẩu 3 ký tự vẫn login được nhưng changeOwnPassword sang 3 ký tự bị từ chối'`. Cập nhật các test cũ trong `tests/account-reset.test.js` dùng mật khẩu ngắn (vd `'lan-hai'`) cho đúng quy tắc mới.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; chạy lại `node --test tests/account-reset.test.js`.
- [ ] **Step 3:** Thêm test vào script `test`; **Commit** `feat(account): nhiều người dùng và vai trò theo từng công ty`.

### Task 10: Cưỡng chế quyền ở IPC (`main.js`)

**Files:**
- Modify: `src/main.js` (`chk` → `chk(e, perm)`; từng `ipcMain.handle`), `src/preload.js`
- Create: `src/ipc-perms.js`
- Test: `tests/ipc-perms.test.js`

**Interfaces:**
- Produces: `IPC_PERMS: Record<string,string>` trong `src/ipc-perms.js` ánh xạ **mọi** kênh nghiệp vụ → quyền: `state:load`, `app:info`, `app:openDataDir`, `backup:list`, `backup:inspect`, `archive:read|list|openDir`, `ct:open|readText|bundle`, `lt:bundle` → `data.read`; `state:save`, `state:delta`, `ct:attach|remove`, `archive:*` ghi → `data.write` (riêng `archive:write|merge|cleanupMerged|removeLo` → `period.close`); `file:save`, `report:pdf`, `report:print` → `report.export`; `backup:now`, `backup:full` → `backup.now`; `backup:restore`, `backup:safety`, `bundle:open`, `bundle:apply`, `lt:restore`, `ct:restore` → `backup.restore`; `dir:get|pick|apply|reset|restart` → `storage.change`; `license:renew` → `license.manage`; `account:enable|single` → `account.mode`; kênh quản lý người dùng mới (`account:users`, `account:user-add`, `account:user-role`, `account:user-disable`, `account:user-reset`) → `users.manage`; `account:change-password` → chỉ cần đã đăng nhập.
- `chk(e, perm)`: kiểm sender → `account.canAccess()` → `account.can(perm)`; không đủ ⇒ ném `Không đủ quyền thực hiện thao tác này.` và `store.appendAudit({action:'PERMISSION_DENIED', detail:<kênh>+<tên đăng nhập>+<vai trò>})`.
- `preload.js` thêm `can: perm => ipcRenderer.invoke('account:can', perm)` và các kênh quản lý người dùng.

- [ ] **Step 1: Test lỗi** `tests/ipc-perms.test.js`: `'mọi ipcMain.handle trong main.js (trừ account:status|login|reset-*) có mục trong IPC_PERMS'` (đọc `main.js` bằng regex `ipcMain.handle\('([^']+)'`); `'entry bị từ chối dir:apply, license:renew, backup:restore, bundle:apply, lt:restore, ct:restore, account:enable'`; `'entry được state:delta, backup:now, file:save'`; `'view chỉ được state:load/file:save/report:*; bị từ chối state:delta và state:save'`; `'từ chối ghi PERMISSION_DENIED vào audit_log'`.
- [ ] **Step 2:** Kiểm tra trước khi cài: `grep -n "safetyBackup" renderer-src/modules/*.js` — liệt kê các luồng nhập JSON / khôi phục gọi `backup:safety` trước khi ghi đè; các luồng đó chính là "nhập dữ liệu cũ hàng loạt" nên bị chặn với `entry` nhờ `backup:safety → backup.restore`. Ghi kết quả vào mô tả commit.
- [ ] **Step 3:** Chạy test; FAIL → cài → PASS. Chạy `npm test`.
- [ ] **Step 4: Commit** `feat(auth): cưỡng chế quyền theo vai trò ở mọi kênh IPC`.

### Task 11: Giao diện quản lý người dùng và ẩn/khóa chức năng theo vai trò

**Files:**
- Modify: `renderer-src/modules/account-ui.js`, `renderer-src/modules/view-cai-dat.js`, `renderer-src/app.js` (lấy `role/perms` lúc khởi động), `scripts/build-renderer.js` nếu cần ghép mô-đun mới
- Create: `renderer-src/modules/view-nguoi-dung.js`
- Test: `tests/o-chon.test.js` giữ xanh; thêm `tests/ui-roles.test.js` (jsdom hoặc kiểm chuỗi nguồn đã ghép bằng `assembleApp`)

**Interfaces:**
- Consumes: `window.native.can(perm)`, `listUsers`, … (Task 10).
- Produces: view "Người dùng" (chỉ `admin` thấy): bảng, thêm, đổi vai trò, khóa, đặt lại mật khẩu; "Đổi mật khẩu của tôi" cho mọi vai trò; nút bị ẩn/`disabled` theo `can()` cho: đổi thư mục lưu trữ/sao lưu, Cập nhật giấy phép, chế độ tài khoản, Khôi phục, Chốt kho, Nhập dữ liệu cũ, Lưu thông tin (vai trò `view`).

- [ ] **Step 1: Test lỗi:** `'vai trò view: mã nguồn giao diện không dựng nút Lưu / Khôi phục / Đổi thư mục'` (render hàm view với `perms` giả); `'admin thấy mục Người dùng, entry không'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS → `npm run build:renderer` rồi `node --test tests/*.test.js` các file giao diện.
- [ ] **Step 3: Commit** `feat(ui): quản lý người dùng và ẩn chức năng theo vai trò`.

### Task 12: Trường theo giấy phép đánh dấu `*`, khóa ở tiến trình chính

**Files:**
- Create: `src/license/locked-fields.js`
- Modify: `renderer-src/modules/bao-cao-in.js` (`CO_FIELDS` thêm `['sdt','Số điện thoại']`, `CO_LICENSED`), `renderer-src/modules/view-cai-dat.js` (`pDonVi`, `co_save`), `src/db.js` (`applyLicensedCompany`), `src/main.js` (`state:save`, `state:delta`, nhập sao lưu)
- Test: mở rộng `tests/cong-ty-giay-phep.test.js`; tạo `tests/locked-fields.test.js`

**Interfaces:**
- Produces trong `src/license/locked-fields.js`: `LOCKED_MAP: Record<'TenCty'|'DiaChi'|'MST'|'SDT'|'MaHS'|'NhaMay'|'DiaChiThuMua', 'ten'|'diaChi'|'mst'|'sdt'|'maHS'|'nhaMay'|'diaChiThuMua'>`; `lockedKeys(company): string[]` — luôn gồm `ten,diaChi,mst,sdt`, thêm các khóa tùy chọn **chỉ khi giấy phép có giá trị**; `enforce(companyMeta: object, licensed: Company): { meta: object, reset: string[] }` — đặt lại các khóa khóa theo giấy phép, trả danh sách đã bị đặt lại. Giao diện nhận cùng danh sách qua `license:info` (`lockedKeys`).
- `applyLicensedCompany` đồng bộ thêm `sdt` (và các khóa tùy chọn có giá trị). `state:save`/`state:delta`/`bundle:apply`/`backup:restore` gọi `enforce` lên `meta.company` và ghi audit `LOCKED_FIELD_RESET` khi `reset.length`.
- Giao diện: nhãn trường khóa có `*`, `readonly`, biểu tượng khóa, chú thích đầu form "`*` Thông tin theo giấy phép HAK — không sửa trong app", nút "Cập nhật giấy phép…" cạnh đó; trường tự do sửa bình thường.

- [ ] **Step 1: Test lỗi** `tests/locked-fields.test.js`: `'lockedKeys luôn có ten,diaChi,mst,sdt; maHS chỉ khi giấy phép có MaHS'`; `'enforce: sửa trực tiếp meta.company.ten → bị đặt lại, nguoiLap/giamDoc giữ nguyên'`; `'nhập sao lưu có công ty khác giấy phép → bị đặt lại + audit LOCKED_FIELD_RESET'`; `'applyLicensedCompany đồng bộ sdt'`; `'cập nhật giấy phép cùng MST đổi địa chỉ → diffs có diaChi'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; `npm run build:renderer` và `node --test tests/cong-ty-giay-phep.test.js tests/o-chon.test.js`.
- [ ] **Step 3: Commit** `feat(license): trường * khóa theo giấy phép, cưỡng chế ở tiến trình chính` (còn Task 12A, 12B rồi mới hết M3).

### Task 12A: Chặn khôi phục / nhập dữ liệu của công ty khác (MST_MISMATCH)

**Files:**
- Create: `src/restore-guard.js`
- Modify: `src/main.js` (`backup:restore`, `bundle:open`, `bundle:apply`, `lt:restore`, `ct:restore`, `state:save`), `src/db.js` (`inspectBackup` trả thêm `mst`), `src/saoluu.js` (`moGoi` trả thêm `mst`)
- Test: `tests/restore-guard.test.js`

**Interfaces:**
- Consumes: `store.getCompanyBinding()`, `P.normalizeMst`.
- Produces: `sourceMst(state: object|null): string|null` — MST chuẩn hóa từ `state.company.mst` hoặc `state._meta.giayPhepCongTy.mst`; `assertSameCompany(opts: { sourceMst: string|null, profileMst: string, confirmUnbound?: boolean }): void` — ném `Error` có `code='MST_MISMATCH'` (thông báo nêu **tên + MST hai bên**) khi `sourceMst` có và khác `profileMst`; khi `sourceMst===null` chỉ qua nếu `confirmUnbound===true` (và chỉ vai trò `admin`, kiểm bằng `can('backup.restore')`).
- Quy tắc: `state:save` / `state:delta` cũng gọi `assertSameCompany` với MST trong dữ liệu gửi lên (khác ⇒ **từ chối**, không đặt lại im lặng; các trường `*` khác MST vẫn xử lý bằng `enforce` ở Task 12).

- [ ] **Step 1: Test lỗi:** `'gói sao lưu của công ty B vào hồ sơ A → MST_MISMATCH, kho.sqlite của A không đổi băm SHA-256'`; `'MST 13 số liền vs 10-3 → coi là cùng công ty'`; `'bản sao lưu cũ chưa có MST: bị từ chối nếu không confirmUnbound, nhận khi admin xác nhận'`; `'entry không thể confirmUnbound'`; `'state:save với company.mst khác → từ chối, state:save cùng MST → qua'`; `'thông báo lỗi nêu tên và MST cả hai công ty'`.
- [ ] **Step 2:** Chạy `node --test tests/restore-guard.test.js`; Expected FAIL.
- [ ] **Step 3:** Cài `src/restore-guard.js`; `bundle:open` trả `mst` trong kết quả để giao diện hiện cảnh báo trước khi người dùng xác nhận; thêm `inspectBackup().mst` bằng cách đọc `meta` của bản sao lưu.
- [ ] **Step 4:** Chạy lại test + `node --test tests/saoluu.test.js tests/db.test.js`; PASS; thêm vào script `test`.
- [ ] **Step 5: Commit** `feat(restore): từ chối khôi phục / nhập dữ liệu của công ty khác`.

### Task 12B: Nhật ký ghi người thực hiện và vai trò

**Files:**
- Modify: `src/db.js` (`appendAudit` nhận `user`, `role` → lưu vào cột `extra`), `src/main.js` (hàm `audit(action, id, detail)` bọc `store.appendAudit` thêm tên đăng nhập và vai trò của phiên), `renderer-src/modules/*.js` nơi tạo dòng nhật ký phía giao diện (thêm `user`, `role` từ phiên hiện tại)
- Test: `tests/audit-user.test.js`

**Interfaces:**
- Produces: `appendAudit(entry: {at, action, id, detail, user?: string|null, role?: string|null}): void`. Thao tác bắt buộc ghi người thực hiện: `COMPANY_ADDED_BY_LICENSE`, `COMPANY_UPDATED_BY_LICENSE`, `COMPANY_SWITCHED`, `LICENSE_REISSUED`, `COMPANY_REMOVED`, `LOCKED_FIELD_RESET`, `PERMISSION_DENIED`, `USER_ADDED`, `USER_ROLE_CHANGED`, `USER_DISABLED`, `USER_PASSWORD_RESET`, `DATA_DIR_CHANGED`, `BACKUP_DIR_CHANGED`, `BACKUP_RESTORED`. `AUTH_RESET_BY_LICENSE` **giữ nguyên tên** (không làm hỏng nhật ký đã có) và ghi `user = null` vì chưa đăng nhập.

- [ ] **Step 1: Test lỗi:** `'appendAudit lưu user và role, đọc lại qua store.load().log'`; `'đổi thư mục dữ liệu bởi admin ghi DATA_DIR_CHANGED có user + role'`; `'dòng nhật ký cũ không có user vẫn đọc được'`; `'AUTH_RESET_BY_LICENSE có user null'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; chạy `node --test tests/db.test.js tests/sync.test.js`; thêm vào script `test`.
- [ ] **Step 3: Commit** `feat(audit): ghi người thực hiện và vai trò cho thao tác nhạy cảm` — **kết thúc M3** (chạy `npm test`).

---

# MỐC M4 — Thư mục sao lưu, theme kính sương mờ, bộ cài, tài liệu

### Task 13: Thư mục sao lưu cấu hình theo công ty

**Files:**
- Modify: `src/db.js` (`Store` nhận `opt.backupDir`; hiện `this.backupDir = path.join(dir,'backups')`), `src/main.js` (`dir:*` + `backup:dir-get|dir-set`), `src/companies.js` (`Profile.backupDir`), `renderer-src/modules/view-cai-dat.js` (panel "Thư mục lưu dữ liệu")
- Test: `tests/backup-dir.test.js`

**Interfaces:**
- Produces: `new Store(dir, fileName, { backupDir })` — mặc định `<dir>/backups`; khi có: `<backupDir>/<MST>/`; `validateBackupDir(dir, dataDir): string` trong `src/new-company.js` (ghi được, đủ dung lượng, **cảnh báo** — không chặn — nếu trùng `dataDir`). Chỉ quyền `storage.change` đổi được; đổi xong sao chép bản sao lưu hiện có sang nơi mới (không xóa nơi cũ).

- [ ] **Step 1: Test lỗi:** `'Store dùng backupDir riêng: dailyBackup ghi vào <backupDir>/<MST>'`; `'mặc định giữ <dir>/backups (tương thích cũ)'`; `'đổi backupDir chép bản cũ sang, không xóa bản cũ'`; `'entry gọi backup:dir-set bị từ chối'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; chạy `node --test tests/db.test.js tests/saoluu.test.js`.
- [ ] **Step 3: Commit** `feat(backup): thư mục sao lưu theo từng công ty`.

### Task 14: Theme kính sương mờ dùng chung + cấu hình cấp máy

**Files:**
- Create: `renderer-src/theme.css` (nguồn token), `src/theme/index.js`
- Modify: `renderer-src/shell.html`/`src/renderer/index.html` (nạp token từ file build), `scripts/build-renderer.js` (nhúng `theme.css` vào `index.html` **và** chép ra `src/renderer/theme.css`), `src/license/activate.html`, `src/launcher/launcher.html` (bỏ bảng màu riêng, nạp `../renderer/theme.css`), `src/paths.js`, `renderer-src/app.js` (khi đổi skin gọi `window.native.themeSet`), `src/preload.js`, `src/main.js`
- Test: mở rộng `tests/theme-kinh.test.js`; tạo `tests/theme-machine.test.js`

**Interfaces:**
- Produces: `src/theme/index.js`: `readTheme(userDataDir): { skin: string, mode: 'light'|'dark'|'system', background: string|null }` (mặc định `{skin:'suong', mode:'system', background:null}`), `writeTheme(userDataDir, t)` — ghi vào `cai_dat_may.json` qua `PATHS.writeSettings` **và** `userData/theme.ini` (`skin=…\nmode=…`) cho bộ cài. IPC `theme:get` (cho Launcher/Activate, không cần đăng nhập) và `theme:set` (sau đăng nhập, mọi vai trò).

- [ ] **Step 1: Test lỗi:** `'tokens suong sáng/tối đạt AA từ file theme.css'` (sửa `tests/theme-kinh.test.js` đọc file mới thay vì `index.html`); `'activate.html và launcher.html không còn khai báo --bg/--panel riêng, có <link> tới theme.css'`; `'readTheme mặc định suong'`; `'writeTheme ghi cai_dat_may.json và theme.ini'`; `'build-renderer tạo src/renderer/theme.css'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; chạy `npm run build:renderer` rồi `node --test tests/theme-kinh.test.js tests/theme-machine.test.js tests/release-acceptance.test.js`.
- [ ] **Step 3: Commit** `feat(theme): token kính sương mờ dùng chung, lưu theme cấp máy`.

### Task 15: Cấu hình bộ cài và màn "Thiết lập ban đầu"

**Files:**
- Create: `src/install-config.js`, `src/first-run/index.js`, `src/first-run/first-run.html`, `src/first-run/preload.js`
- Modify: `src/main.js` (`installMode()` → `readInstallConfig()`), `src/license/index.js` (nếu cần truyền `dataDir` điền sẵn)
- Test: `tests/install-config.test.js`, `tests/first-run.test.js`

**Interfaces:**
- Produces:
  - `readInstallConfig(exeDir: string, usedMarker?: string): { mode: 'new'|'update'|null, dataDir: string|null, backupDir: string|null, accountMode: 'single'|'roles'|null, adminUser: string|null }` — đọc `hak-install-mode.txt` dạng `key=value` mỗi dòng; **tương thích bản cũ** chỉ có một dòng `new`/`update`; trả `mode:null` khi đã đánh dấu dùng (`install-mode-used.txt` bằng mã lần cài hiện tại).
  - `first-run/index.js`: `runFirstRun({ config, ctx, account, BrowserWindow, ipcMain }): Promise<boolean>` — khi `accountMode==='roles'`: hiện màn **bắt buộc** (không đóng/bỏ qua được) nhập mật khẩu quản trị cho `adminUser` (hai ô khớp nhau, **tối thiểu 8 ký tự** theo `MIN_PASSWORD_LENGTH`, không toàn khoảng trắng) rồi `account.enable(adminUser, password)`; mật khẩu **chỉ đi qua IPC rồi băm**, không ghi tệp/nhật ký.
- Chạy sau khi tạo công ty ở lần mở đầu (Task 7 `purpose:'new'`), áp `dataDir`/`backupDir` từ bộ cài làm giá trị điền sẵn; đánh dấu đã dùng bằng `markInstallModeUsed()`.

- [ ] **Step 1: Test lỗi:** `'đọc tệp cũ một dòng new/update vẫn chạy'`; `'đọc key=value: dataDir, backupDir, accountMode=roles, adminUser'`; `'đã dùng rồi → mode null'`; `'first-run roles: mật khẩu 7 ký tự → bị từ chối, hai ô không khớp → bị từ chối; có → account.enable với đúng adminUser và vai trò admin'`; `'không có chuỗi mật khẩu trong tệp nào dưới thư mục hồ sơ sau first-run'` (quét toàn bộ tệp bằng `fs.readdirSync` đệ quy).
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; thêm hai file test vào script `test`.
- [ ] **Step 3: Commit** `feat(install): đọc cấu hình bộ cài và màn Thiết lập ban đầu`.

### Task 16: Trang bộ cài NSIS và `data-summary.ini`

**Files:**
- Modify: `build/hak-license.nsh` (thay `HakModePage` bằng luồng trang mới), `build/installer.nsh` (câu chữ trang kết thúc), `package.json` (`build.nsis` nếu cần `installerHeaderIcon`/bitmap), `src/main.js` (ghi `data-summary.ini` khi thoát)
- Create: `src/data-summary.js`, `build/installer-header.bmp`, `build/installer-sidebar.bmp` (màu Sương, sinh bằng `scripts/make-installer-art.js`)
- Test: `tests/data-summary.test.js`; kiểm biên dịch NSIS bằng CI Windows (`.github/workflows/ci.yml` → `npm run dist`)

**Interfaces:**
- Produces: `writeDataSummary(userDataDir: string, rootDir: string, registry: Registry): void` — ghi `userData/data-summary.ini` mục `[Company1]…` với `name`, `mst`, `dataDir`, `updatedAt` (không ghi mật khẩu/giấy phép). NSIS đọc bằng `ReadINIStr`.
- Luồng trang (đúng spec 3.8): phát hiện dữ liệu cũ (`InstallLocation`, `$INSTDIR\hak-install-id.txt`, `%APPDATA%\<app>\companies.json`, `data-summary.ini`); **không có** → một lựa chọn "Cài đặt mới – dữ liệu mới" rồi 4 trang: thư mục cài đặt → thư mục dữ liệu → thư mục sao lưu → chế độ sử dụng (1 người / tài khoản phân quyền + tên đăng nhập quản trị, **không có ô mật khẩu**); **có** → hai lựa chọn "Tiếp tục với dữ liệu có sẵn" (mặc định, kèm tóm tắt) / "Tạo mới dữ liệu" (4 trang như trên). `hak-install-mode.txt` ghi `mode=`, `dataDir=`, `backupDir=`, `accountMode=`, `adminUser=`. Cài im lặng `/S`: có dữ liệu → `update`, chưa có → `new`; hỗ trợ `/D=`, `/DATADIR=`, `/BACKUPDIR=`, `/ACCOUNTMODE=`, `/ADMINUSER=`. Giữ ràng buộc `-WX` (chỉ khai báo biến trong lượt dựng bộ cài; chỉ nạp `installer.nsh` khi tồn tại).

- [ ] **Step 1: Test lỗi** `tests/data-summary.test.js`: `'ghi đủ mọi công ty, không có trường mật khẩu/giấy phép'`; `'ghi nguyên tử, ký tự = hoặc xuống dòng trong tên bị làm sạch'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS.
- [ ] **Step 3:** Viết lại `build/hak-license.nsh` theo luồng trên; chạy `npm run dist` trên máy Windows/CI; Expected: build NSIS thành công, không cảnh báo 6001/biến-không-dùng.
- [ ] **Step 4: Kiểm tay trên Windows (ghi kết quả vào mô tả PR):** (a) máy sạch → chỉ một lựa chọn; (b) máy có dữ liệu → hai lựa chọn kèm tóm tắt; (c) `/S` có/không dữ liệu; (d) gỡ cài đặt giữ dữ liệu; (e) chọn "phân quyền" → mở app lần đầu hiện Thiết lập ban đầu; (f) trang bộ cài màu Sương.
- [ ] **Step 5: Commit** `feat(installer): trang cài đặt mới / tiếp tục / tạo mới dữ liệu, thư mục sao lưu, chế độ sử dụng`.

### Task 16A: Bản portable và kiểm thử cài im lặng trên CI Windows

**Files:**
- Modify: `src/install-config.js` (nhánh không có tệp bộ cài), `src/first-run/index.js` (hỏi thư mục sao lưu + chế độ tài khoản khi `portable`), `src/paths.js` (thư mục dữ liệu portable theo công ty), `.github/workflows/ci.yml`
- Create: `scripts/verify-silent-install.ps1`
- Test: `tests/portable.test.js`

**Interfaces:**
- Produces: `portableDataDir(portableDir: string, mst: string): string` trong `src/paths.js` = `<portableDir>/KhoDamKeo_DuLieu/<MST>`, ném lỗi nếu `mst` có ký tự ngoài `[0-9-]`; `readInstallConfig` (Task 15) trả `{mode:null,…}` khi không có tệp, và `first-run` coi đó là "máy chưa cấu hình" khi `process.env.PORTABLE_EXECUTABLE_DIR` có giá trị → hiện màn Thiết lập ban đầu (chọn thư mục sao lưu, chế độ sử dụng, tạo quản trị nếu chọn phân quyền).
- `scripts/verify-silent-install.ps1`: chạy `KhoDamKeoHAK-Setup-<version>.exe /S /D=<dir> /DATADIR=<dir2> /BACKUPDIR=<dir3> /ACCOUNTMODE=single`, kiểm `hak-install-mode.txt` có `mode=new`, `dataDir=<dir2>`, `backupDir=<dir3>`, `accountMode=single` và `hak-install-id.txt` tồn tại; chạy lại `/S` trên cùng thư mục kiểm `mode=update`; gỡ cài đặt rồi kiểm `<dir2>` còn nguyên.

- [ ] **Step 1: Test lỗi** `tests/portable.test.js`: `'portableDataDir ghép đúng đường dẫn và từ chối MST có ký tự lạ'`; `'portable không có tệp bộ cài → readInstallConfig mode null, first-run hiện màn thiết lập'`; `'portable: hai công ty có hai thư mục dữ liệu khác nhau cạnh exe'`.
- [ ] **Step 2:** Chạy; FAIL → cài → PASS; thêm vào script `test`.
- [ ] **Step 3:** Thêm bước vào job `windows-latest` của `ci.yml` sau `npm run dist`: `pwsh scripts/verify-silent-install.ps1`; Expected: bước CI xanh (xem trên GitHub Actions; không chạy được trên Linux).
- [ ] **Step 4: Commit** `feat(portable): thiết lập lần đầu cho bản portable và kiểm thử cài im lặng trên CI`.

### Task 17: Tài liệu, phiên bản, nghiệm thu

**Files:**
- Modify: `licensing/README.md`, `USER_GUIDE.md`, `renderer-src/huong_dan.md`, `CHANGELOG.md`, `DATABASE_MIGRATION.md`, `package.json` (`version` → `3.8.0`), `tests/release-acceptance.test.js` nếu nó kiểm số phiên bản
- Test: toàn bộ

- [ ] **Step 1:** Viết thêm các mục: "Chuyển công ty sang máy khác" (giấy phép gắn máy: xin giấy phép mới trên máy mới với cùng MST → *Tạo công ty mới* → khôi phục gói sao lưu đầy đủ của công ty đó; gói của công ty khác bị từ chối), "Mật khẩu tối thiểu 8 ký tự", "Bản portable", và quy trình cho nhân viên HAK trong `docs/BAN_GIAO.md` (cấp cho nhiều công ty: tên file `HAK-CaiDat_<MST>_<ngày>.haksetup`, đọc nhật ký cấp phép, kiểm khác biệt so với lần cấp trước). Viết mục "Nhiều công ty trên một app" (cấu trúc `companies/`, quy tắc cùng MST, cấp lại hàng loạt, vai trò, trường `*`, thư mục sao lưu, cách quay lui migrate) vào `licensing/README.md` và `USER_GUIDE.md`; `CHANGELOG.md` mục `3.8.0`.
- [ ] **Step 2:** Chạy `npm run build:renderer && npm test`; Expected: mọi test xanh (trừ các lỗi có sẵn đã ghi ở Task 0). Chạy `xvfb-run -a node scripts/verify-license-e2e.js` và `scripts/verify-launcher-e2e.js`; Expected `OK`. Kiểm bước CI cài im lặng (Task 16A) xanh trên GitHub Actions.
- [ ] **Step 3:** Rà checklist nghiệm thu ở spec (mục 6 bản repo): 3 công ty trên một máy; thêm/cập nhật/cấp lại độc lập; không công ty nào mở được dữ liệu công ty khác; nâng cấp từ 3.7.1 giữ dữ liệu; cảnh báo hết hạn hiện ở Launcher; Nhập liệu không đổi được thư mục / nạp giấy phép.
- [ ] **Step 4: Commit** `chore: phát hành 3.8.0 — nhiều công ty / nhiều giấy phép` (không tự tạo PR).

---

## Self-review

- **Bổ sung sau rà soát (đã đưa vào):** chặn khôi phục dữ liệu công ty khác (12A), nhật ký người thực hiện (12B), portable + kiểm thử cài im lặng CI (16A), mật khẩu tối thiểu 8 ký tự (Task 9, 15), tài liệu chuyển công ty sang máy khác và quy trình cho nhân viên HAK (17).
- **Độ phủ spec:** hồ sơ + sổ (T1), quyền (T2, 9–11), migrate (T3), tạo công ty + thư mục dữ liệu + `single` mặc định (T4, 7), `main.js` theo hồ sơ (T5), Launcher + mặc định + đăng nhập theo chế độ (T6), cập nhật/cấp lại (T7), đối chiếu MST + đổi công ty bằng tắt app (T8), trường `*` (T12), thư mục sao lưu (T13), theme (T14), bộ cài + thiết lập ban đầu (T15–16), tài liệu (T17), công cụ cấp phép (đã làm ở commit trước, không thuộc plan này).
- **Nhất quán kiểu:** `Profile`, `Registry`, `Card`, `profilePaths`, `makeContext`, `statusOf`, `can`, `IPC_PERMS`, `LOCKED_MAP`, `readInstallConfig` dùng cùng tên ở mọi task.
- **Chỗ cần xác nhận khi thực thi:** (1) Task 10 Step 2 — danh sách luồng nhập/khôi phục đi qua `backup:safety` quyết định việc chặn "nhập dữ liệu cũ hàng loạt" với `entry`; nếu có luồng nhập không gọi `safetyBackup`, thêm kênh kiểm quyền `data.import` riêng. (2) Task 16 — NSIS chỉ kiểm được trên Windows/CI; không có test tự động cho giao diện bộ cài, nên Step 4 là bắt buộc.
