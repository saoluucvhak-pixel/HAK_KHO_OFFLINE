// Bảo vệ: báo cáo đóng lô / hao hụt / thực hiện đơn hàng kết xuất theo lô, đơn vị kg – chạy: node --test tests/
const test = require('node:test'), assert = require('node:assert/strict');
const src = require('../scripts/build-renderer.js').assembleApp(__dirname + '/../renderer-src');
test('có đủ ba loại báo cáo theo lô (kg)', () => { ['kql', 'hh', 'dh'].forEach(k => assert.match(src, new RegExp(`\\b${k}: '[^']*\\(kg\\)'`), 'thiếu loại ' + k)); });
test('báo cáo theo lô ghi đơn vị kg và nhân 1000', () => {
  assert.match(src, /const K = v => .*E\.r6\(v \* 1000\)/);
  ['BÁO CÁO ĐÓNG LÔ – KẾT QUẢ LÔ', 'BÁO CÁO HAO HỤT THEO LÔ', 'BÁO CÁO THỰC HIỆN ĐƠN HÀNG XUẤT BÁN THEO LÔ'].forEach(s => {
    const i = src.indexOf(s); assert.ok(i > 0, 'thiếu ' + s); assert.match(src.slice(i, i + 2500), /Đơn vị tính: kg/, 'không ghi kg: ' + s);
  });
});
test('màn hình có nút xuất nhanh', () => { ['hh_x', 'xb_x', 'dl_x'].forEach(id => assert.ok(src.includes(`id="${id}"`), id)); });
test('ba báo cáo cân đối / tồn theo lô ghi kg và có cột lô', () => {
  [['BÁO CÁO CÂN ĐỐI KHO THEO LÔ', "{ h: 'Lô', w: 10"], ['BÁO CÁO CÂN ĐỐI KHO ĐỊNH KỲ', "{ h: 'Lô ghi phiếu'"], ['BẢNG KÊ TỒN KHO THEO PHIẾU NHẬP CÒN TỒN', "{ h: 'Lô', w: 10"]].forEach(([tt, cot]) => {
    const i = src.indexOf(tt); assert.ok(i > 0, 'thiếu ' + tt);
    const seg = src.slice(i, i + 3500); assert.match(seg, /Đơn vị tính: kg/, 'không ghi kg: ' + tt); assert.ok(seg.includes(cot), 'thiếu cột lô: ' + tt);
  });
});
