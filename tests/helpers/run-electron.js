'use strict';
// Chạy electron.exe với retry khi Windows tạm khóa tệp (EBUSY/EPERM/ETXTBSY: antivirus quét, hoặc electron đang được giải nén).
// Chỉ thử lại đúng các mã khóa tệp; mọi lỗi khác (kể cả thoát mã khác 0 hoặc quá hạn) ném ra ngay.
const { execFileSync } = require('node:child_process');
const RETRY = new Set(['EBUSY', 'EPERM', 'ETXTBSY']);
function runElectron(electronPath, args, opts = {}, attempts = 6) {
  const finalArgs = (process.platform === 'linux' && Array.isArray(args) && !args.includes('--no-sandbox'))
    ? ['--no-sandbox', ...args]
    : args;
  for (let i = 1; ; i++) {
    try { return execFileSync(electronPath, finalArgs, opts); }
    catch (e) {
      if (!(e && RETRY.has(e.code)) || i >= attempts) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500 * i);
    }
  }
}
module.exports = { runElectron };
