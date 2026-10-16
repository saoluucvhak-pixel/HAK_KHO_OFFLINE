// Warehouse adapter for the shared LUONG_HAK V10.3 Smart Filter.
(function (root) {
  'use strict';
  const SF = typeof module !== 'undefined' && module.exports ? require('./smart-filter-core.js') : root.HAKCore.sf;
  function config(rows, context) {
    context = context || {};
    const options = key => [...new Set(rows.map(p => p[key]).filter(v => v != null && v !== ''))].map(String).sort((a,b) => a.localeCompare(b,'vi'));
    const multi = (key,label) => ({key,label,type:'multi',options:() => options(key),withNone:true,match:(p,values) => SF.inSet(values,p[key])});
    return {
      screenId:'warehouse-vouchers', searchPlaceholder:'Tìm số phiếu, đối tác, ghi chú…',
      fields:[multi('kho','Kho'),multi('dot','Lô hàng'),multi('hinhThuc','Hình thức'),multi('doiTac','Đối tác'),
        {key:'trangThai',label:'Trạng thái',type:'multi',options:[{value:'THUC_TE',label:'Đã ghi sổ'},{value:'NHAP',label:'Nháp'},{value:'KE_HOACH',label:'Kế hoạch'},{value:'CHO_DUYET',label:'Chờ duyệt'}],match:(p,v) => SF.inSet(v,p.trangThai || 'THUC_TE')},
        {key:'level',label:'Kiểm tra số liệu',type:'enum',options:[{value:'any',label:'Có nghi vấn'},{value:'CAO',label:'Nghi vấn cao'}],match:(p,v) => (context.issues && context.issues.get(p.id) || []).some(i => v==='any' || i.level===v)}],
      quickFields:['q','kho','dot'], advancedFields:['q','period','kho','dot','hinhThuc','doiTac','trangThai','level'],
      periods:() => [...new Set(rows.map(p => (p.ngay || '').slice(0,7)).filter(x => /^\d{4}-\d{2}$/.test(x)))].sort().reverse().map(k => ({value:k,label:'Tháng '+k.slice(5)+'/'+k.slice(0,4)})),
      periodNoneLabel:'Tất cả thời gian',
      matchQ:(p,q) => SF.hay([p.soCT,p.ngay,p.dot,p.kho,p.hinhThuc,p.doiTac,p.ghiChu,p.mt,p.klGo,p.bdmt]).includes(q),
      matchDate:(p,from,to) => (!from || p.ngay>=from) && (!to || p.ngay<=to),
    };
  }
  function apply(rows,state,context) { return SF.filterRows(rows,config(rows,context),state); }
  const api={config,apply};
  if(typeof module!=='undefined' && module.exports)module.exports=api;else root.WarehouseFilter=api;
})(typeof self!=='undefined'?self:this);
