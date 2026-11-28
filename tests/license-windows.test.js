'use strict';
// Chạy trên Windows (CI windows-latest): đọc định danh máy THẬT bằng reg.exe + PowerShell/CIM và kiểm tra tính ổn định.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/license/device');

test('Windows: đọc định danh máy thật, mã máy ổn định giữa hai lần đọc', { skip: process.platform !== 'win32' && 'chỉ chạy trên Windows' }, async () => {
  const a = await D.readWindowsIdentity();
  assert.match(String(a.machineGuid), /^[0-9a-fA-F-]{36}$/);
  const f1 = await D.deviceFingerprint(), f2 = await D.deviceFingerprint();
  assert.match(f1, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(f1, f2);
});

test('Ngoài Windows: từ chối đọc định danh (không giả mạo mã máy)', { skip: process.platform === 'win32' && 'chỉ chạy ngoài Windows' }, async () => {
  await assert.rejects(D.readWindowsIdentity(), e => e.code === 'device');
});
