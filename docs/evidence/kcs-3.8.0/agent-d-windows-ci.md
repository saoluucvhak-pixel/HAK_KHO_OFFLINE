# Agent D - Windows / installer / CI / artifact (PR #50, nhánh claude/kho-postrelease-3.8.0)

Nguồn: `gh api repos/saoluucvhak-pixel/HAK_KHO_OFFLINE/actions/...` (run + log job), ngày 2026-12-06.

## 1. Run / job / SHA / kết luận

| SHA | Workflow (run id) | Job (id) | Kết quả | Ghi chú |
|---|---|---|---|---|
| f1b675d | KCS Windows post-release (47623208718) | Ứng viên sửa lỗi (145998762714) | FAIL | step `npm test`: 3 test đỏ (KHO-01, KHO-29, TC-20); KCS ứng viên chưa chạy |
| f1b675d | KCS Windows post-release (47623208718) | Production v3.8.0 (145998763036) | success (job) | `Cases: 10, FAIL: 3` (W01-C2/C3/C4 chủ đích) |
| f1b675d | CI (47623208712 / 47623204471) | test-build (145998763087 / 145998751339) | FAIL | step "KCS e2e Electron thật": `FAIL: 91/92`, TC-38 đua 8 tiến trình có 2 WIN |
| f1b675d | CI | nsis-compile (145998762811 / 145998751788) | success | |
| 27610a3 | KCS Windows post-release (47623534717) | Ứng viên (145999753551) | FAIL | `npm test`: 480 test, 475 pass, 3 fail (KHO-01, KHO-29, TC-20) |
| 27610a3 | KCS Windows post-release (47623534717) | Production (145999753354) | success (job) | `Cases: 10, FAIL: 3` (W01-C2/C3/C4 chủ đích) |
| 27610a3 | CI (47623534679) | test-build (145999753501) | FAIL | step "Bằng chứng theo từng ID tiêu chí": `480 test, 4 FAIL, 2 SKIP` |
| 27610a3 | CI (47623534679) | criteria-linux (145999753410), nsis-compile (145999753260) | success | |
| 27610a3 | CI (47623531456) | test-build (145999743440) | FAIL | cùng lỗi test:criteria; criteria-linux/nsis-compile success |

Run 27610a3 đã kết thúc ở thời điểm đọc (trừ run CI 47623534679/KCS sau khi job con hoàn tất). Chưa có run nào cho bản sửa cục bộ (chưa commit/push).

## 2. Nguyên nhân đỏ (đọc từ log)

Chỉ xảy ra trên Windows runner (TEMP là `C:\Users\RUNNER~1\...` dạng 8.3, còn realpath là `C:\Users\runneradmin\...`):

1. **TC-20** (`tests/crit/tc-registry.test.js`): `src/company-registry.js` `isSubOrSamePath` chỉ gọi realpath khi đường dẫn đã tồn tại. Hồ sơ A chưa tồn tại lúc đăng ký (lưu dạng RUNNER~1), `root` tồn tại (realpath dạng dài) nên hai dạng không so khớp, thư mục cha không bị `OVERLAPPING_PATH`. Đây là lỗi mã thật (bỏ lọt chồng lấn đường dẫn trên Windows).
2. **KHO-01** (`tests/crit/kho-01-02-co-lap-vi-tri.test.js`): registry lưu realpath (tên dài), test so với đường dẫn tạm dạng 8.3. Lỗi test.
3. **KHO-29** (`tests/crit/kho-27-30-...crash.test.js`): test đòi `r.signal === 'SIGKILL'`; trên Windows `process.kill(pid,'SIGKILL')` = TerminateProcess nên Node báo `signal: null` (log: `null !== 'SIGKILL'`). Lỗi giả định nền tảng của test.
4. **CI test-build / TC-38 đua khóa** (`scripts/e2e-kho-real.js`, `src/process-lock.js`): tiến trình thắng `openSync(...,'wx')` tạo tệp rỗng trước khi ghi payload; tiến trình khác thấy EEXIST, đọc JSON lỗi, coi là "khóa cũ", xóa và tự tạo khóa, nên 2 tiến trình cùng WIN. Đây là race thật trong `acquireDataLock` (hiện rõ trên Windows, log: `["LOCKED..","WIN",...,"WIN",...]`).
5. test:criteria "4 FAIL" ở 27610a3 gồm 3 test trên và 1 mục NOT_VERIFIED (không phân biệt được từ log; cục bộ sau sửa: `0 FAIL, 2 SKIP, exit=0`).

## 3. Đã sửa (chưa commit)

- `src/company-registry.js`: thêm `canonicalForCompare` (realpath tổ tiên tồn tại sâu nhất + nối phần đuôi), dùng riêng cho `isSubOrSamePath`; không đổi giá trị lưu trong registry.
- `src/process-lock.js`: `readLockStable` chờ payload khóa ghi xong (tệp rỗng/ghi dở không bị coi là stale); chỉ xóa khóa cũ nếu vẫn đúng PID cũ.
- `tests/crit/kho-01-02-co-lap-vi-tri.test.js`: so với `fs.realpathSync.native(dirs[k])`.
- `tests/crit/kho-27-30-sao-luu-nang-cap-crash.test.js`: `biKill` (POSIX: SIGKILL; Windows: signal null + mã thoát khác 0/3, không in KHONG-BI-KILL, không `LOI`).
- Không skip/quarantine test, không đổi công thức nghiệp vụ, không đụng sql.js/scrypt/ID/khóa/HAK V4.

Xác nhận cục bộ (Linux, `unset NODE_OPTIONS`, xvfb-run): `npm test` 480 test, 478 pass, 0 fail, 2 skip; `npm run test:criteria` 0 FAIL; `scripts/e2e-kho-real.js` PASS 92/92 (TC-38 đúng 1 WIN). CHƯA xác minh trên Windows thật (cần push để CI Windows chạy lại).

## 4. KCS production (EXE chính thức) - tách riêng khỏi ứng viên

`Cases: 10, FAIL: 3` ở cả f1b675d và 27610a3. 3 FAIL là chủ đích, tái hiện lỗi W01 của bản production 3.8.0:
- W01-C2 Registry tồn dư, thư mục không còn: expect mode=new, actual mode=update.
- W01-C3 Registry trỏ thư mục lạ: expect new, actual update (foreignIntact=true).
- W01-C4 Cài bị gián đoạn lần trước: expect new, actual update.
7 case còn lại PASS (gồm B01-C5, W03-C6, W05-C7, B01-C9, RB-C8, W04-P). Các FAIL này KHÔNG tính vào ứng viên.

## 5. Checksum

| Mục | Giá trị | Nguồn |
|---|---|---|
| Production Setup (chỉ đạo = tải về, so khớp) | 00ebb4c78880dfdfee06e805e9fcfaa3b340fb9b480c127c2fe9631183252f76 | log production job, bước tải + `setup=` |
| Production Portable (chỉ đạo = tải về) | 70cd2b189ee2814fba793fb21ac2055f5b7beaff2b4893181a2f9a318caa70b5 | như trên |
| SHA256SUMS.txt production khớp 2 EXE; SHA256SUMS 3.7.1 khớp | PASS (step không throw) | log |
| Setup/Portable ứng viên | NOT_VERIFIED: job ứng viên dừng ở `npm test`, bước build/KCS ứng viên chưa chạy ở cả 2 SHA | log |
| BUILD_INFO / EXE SHA / source SHA ứng viên | NOT_VERIFIED (cùng lý do) | |
| Artifact `kcs-windows-production` (run 47623208718) | 3361 B; run 47623534717: 3366 B; zip digest 991d5f94...e954eb (f1b675d), 62bab392...1850e (27610a3) | gh api artifacts + log |

Artifact ứng viên: không có (không có artifact nào ngoài `kcs-windows-production`).
