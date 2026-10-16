'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const WF=require('../renderer-src/warehouse-filter.js'),SF=require('../renderer-src/smart-filter-core.js');
const rows=[
 {id:'a',kho:'A',dot:'L1',hinhThuc:'NTP',doiTac:'Đối tác Mẫu',ngay:'2026-10-01',ghiChu:'Dăm keo loại một',mt:10,trangThai:'THUC_TE'},
 {id:'b',kho:'B',dot:'L1',hinhThuc:'XB',doiTac:'',ngay:'2026-10-12',ghiChu:'Xuất bán',mt:20},
 {id:'c',kho:'C',dot:'L2',hinhThuc:'NTP',ngay:'2026-09-30',ghiChu:'Nháp',mt:30,trangThai:'NHAP'}
];
test('warehouse fields combine multi-select, dates and accent-insensitive search without mutating data',()=>{
 const before=JSON.stringify(rows);
 const r=WF.apply(rows,{q:'dam keo',tu:'2026-10-01',den:'2026-10-31',sel:{kho:['A','B'],dot:['L1']}});
 assert.deepEqual(r.rows.map(x=>x.id),['a']);assert.equal(JSON.stringify(rows),before);
});
test('default posted status, empty partner and review severity are handled',()=>{
 assert.deepEqual(WF.apply(rows,{sel:{trangThai:['THUC_TE']}}).rows.map(x=>x.id),['a','b']);
 assert.deepEqual(WF.apply(rows,{sel:{doiTac:[SF.NONE]}}).rows.map(x=>x.id),['b','c']);
 const issues=new Map([['b',[{level:'CAO'}]]]);
 assert.deepEqual(WF.apply(rows,{one:{level:'CAO'}},{issues}).rows.map(x=>x.id),['b']);
});
test('reversed dates match no rows and reset restores all rows',()=>{
 assert.equal(WF.apply(rows,{tu:'2026-10-31',den:'2026-10-01'}).kept,0);
 assert.equal(WF.apply(rows,SF.empty()).kept,3);
});
test('warehouse preset storage is isolated and rejects prototype keys',()=>{
 const values={'hak.sf.presets':'payroll-data'};
 const storage={getItem:k=>values[k]||null,setItem:(k,v)=>values[k]=v};
 const presets=SF.presets(storage);
 assert.equal(presets.save('warehouse-vouchers','Tháng 10',{sel:{kho:['A']}}).ok,true);
 assert.equal(values['hak.sf.presets'],'payroll-data');
 assert.ok(values['hak.kho.sf.presets']);
 assert.equal(presets.save('warehouse-vouchers','__proto__',{}).ok,false);
});
