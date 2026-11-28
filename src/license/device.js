'use strict';
// Định danh máy Windows, cùng thuật toán với LicenseProtocol.cs (MachineIdentity) nên một máy cho cùng mã ở mọi app HAK:
//   machine = HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid (khung nhìn 64-bit)
//   serial  = số seri bo mạch chủ → UUID sản phẩm → số seri ổ đĩa 0 → ""   (bỏ qua giá trị rỗng/mặc định của OEM)
//   mã máy  = base64url( SHA-256("hak-device-v1\n" + machine + "\n" + serial)[0..16) )
const crypto = require('crypto');
const { execFile } = require('child_process');
const { encode, LicenseError } = require('./protocol');

const JUNK = /^(?:0+|F+|[0-]+|[F-]+|DEFAULT STRING|TO BE FILLED BY O\.?E\.?M\.?|UNKNOWN|NONE|NOT SPECIFIED|SYSTEM SERIAL NUMBER)$/;
function normalize(value) {
  if (value == null || typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim().toUpperCase();
  return JUNK.test(v) ? null : v;
}

/** Tính mã máy từ các giá trị đã đọc ({machineGuid, board, uuid, disk}). */
function fingerprintFrom({ machineGuid, board, uuid, disk } = {}) {
  const machine = normalize(machineGuid);
  if (!machine) throw new LicenseError('device', 'Không đọc được định danh Windows của máy.');
  const serial = normalize(board) || normalize(uuid) || normalize(disk) || '';
  return encode(crypto.createHash('sha256').update('hak-device-v1\n' + machine + '\n' + serial, 'utf8').digest().subarray(0, 16));
}

const run = (file, args, timeout) => new Promise((resolve, reject) =>
  execFile(file, args, { windowsHide: true, timeout, maxBuffer: 1 << 20, encoding: 'utf8' }, (err, stdout) => (err ? reject(err) : resolve(stdout))));
const SYSTEM32 = () => require('path').join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const PS_SCRIPT = [
  "$ErrorActionPreference='SilentlyContinue'",
  "$b=(Get-CimInstance Win32_BaseBoard -OperationTimeoutSec 2 | Select-Object -First 1).SerialNumber",
  "$u=(Get-CimInstance Win32_ComputerSystemProduct -OperationTimeoutSec 2 | Select-Object -First 1).UUID",
  "$d=(Get-CimInstance Win32_DiskDrive -Filter 'Index=0' -OperationTimeoutSec 2 | Select-Object -First 1).SerialNumber",
  '[pscustomobject]@{board=$b;uuid=$u;disk=$d} | ConvertTo-Json -Compress',
].join('; ');

/** Đọc định danh thật trên Windows (MachineGuid từ registry + số seri qua CIM). */
async function readWindowsIdentity() {
  if (process.platform !== 'win32') throw new LicenseError('device', 'Cấp phép HAK chỉ hỗ trợ Windows.');
  const reg = await run(require('path').join(SYSTEM32(), 'reg.exe'), ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], 8000);
  const m = reg.match(/MachineGuid\s+REG_SZ\s+(\S+)/i);
  const identity = { machineGuid: m ? m[1] : null, board: null, uuid: null, disk: null };
  try {
    const out = await run(require('path').join(SYSTEM32(), 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_SCRIPT], 15000);
    Object.assign(identity, JSON.parse(out.trim() || '{}'));
  } catch (e) { /* không đọc được seri: giống bản C# → dùng chuỗi rỗng */ }
  return identity;
}

async function deviceFingerprint(reader = readWindowsIdentity) { return fingerprintFrom(await reader()); }

module.exports = { normalize, fingerprintFrom, readWindowsIdentity, deviceFingerprint };
