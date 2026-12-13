'use strict';
// electron-builder afterPack: khóa cấu hình (fuse) của file chạy Electron TRƯỚC khi ký / đóng bộ cài (nsis, portable).
//  - RunAsNode = tắt: không chạy được file exe như Node (ELECTRON_RUN_AS_NODE) để chạy mã tùy ý dưới tên ứng dụng.
//  - EnableNodeOptionsEnvironmentVariable = tắt: bỏ qua biến môi trường NODE_OPTIONS (chặn nạp mã qua --require).
//  - EnableNodeCliInspectArguments = tắt: bỏ qua --inspect / --inspect-brk (không gắn trình gỡ lỗi từ dòng lệnh).
//  - EnableCookieEncryption = bật: mã hóa kho cookie trên đĩa.
//  - OnlyLoadAppFromAsar = bật: chỉ nạp mã ứng dụng từ app.asar (không nạp thư mục "app" đặt cạnh để thay mã).
// CHƯA bật EnableEmbeddedAsarIntegrityValidation: chưa kiểm chứng với bộ cài nsis + portable không có chữ ký số
// (bật sai sẽ làm ứng dụng không mở được). Ứng dụng tự gọi ELECTRON_RUN_AS_NODE / --inspect ở đâu không có (đã rà src/).
const path = require('path');
const fs = require('fs');

const FUSE_CAN_KHOA = {
  RunAsNode: false,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
  EnableCookieEncryption: true,
  OnlyLoadAppFromAsar: true,
};

function duongDanExe(context) {
  const ten = context.packager.appInfo.productFilename;
  switch (context.electronPlatformName) {
    case 'win32': return path.join(context.appOutDir, `${ten}.exe`);
    case 'darwin': case 'mas': return path.join(context.appOutDir, `${ten}.app`);
    default: return path.join(context.appOutDir, context.packager.executableName || ten);
  }
}

async function cauHinhFuse() {
  const { FuseVersion, FuseV1Options } = await import('@electron/fuses');
  const cfg = { version: FuseVersion.V1, resetAdHocDarwinSignature: true };
  for (const [k, v] of Object.entries(FUSE_CAN_KHOA)) {
    if (FuseV1Options[k] === undefined) throw new Error(`@electron/fuses không có fuse ${k}`);
    cfg[FuseV1Options[k]] = v;
  }
  return cfg;
}

async function afterPack(context) {
  const exe = duongDanExe(context);
  if (!fs.existsSync(exe)) throw new Error(`afterPack: không thấy file chạy để khóa fuse: ${exe}`);
  const { flipFuses } = await import('@electron/fuses');
  await flipFuses(exe, await cauHinhFuse());
  console.log(`  • đã khóa fuse Electron: ${path.basename(exe)} (${Object.entries(FUSE_CAN_KHOA).map(([k, v]) => `${k}=${v}`).join(', ')})`);
}

module.exports = afterPack;
module.exports.default = afterPack;
module.exports.FUSE_CAN_KHOA = FUSE_CAN_KHOA;
module.exports.cauHinhFuse = cauHinhFuse;
module.exports.duongDanExe = duongDanExe;
