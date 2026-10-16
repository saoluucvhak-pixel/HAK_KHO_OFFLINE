'use strict';
// Exercise real renderer callbacks with controlled inputs; no warehouse data.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../renderer-src/app.js'), 'utf8');
const escSource = source.split('\n').find(line => line.startsWith('const esc ='));

function loadSection(start, end, name, env) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Renderer section exists');
  return new Function(...Object.keys(env), escSource + '\n' + source.slice(a, b) + '\nreturn ' + name)(...Object.values(env));
}

const editors = [
  ['editLo', 'function editTram(', 'lo', 'el', 0],
  ['editTram', 'function editDT(', 'tramCan', 'tc', -1],
  ['editDT', 'function editKho(', 'doiTac', 'dt', -1],
  ['editKho', 'function editHT(', 'kho', 'k', -1],
  ['editHT', 'function counterpartMap(', 'hinhThuc', 'h', -1],
];
for (const [name, end, table, prefix, index] of editors) {
  test(name + ': duplicate code is text, including quotes, markup and Vietnamese', () => {
    for (const input of ['\"><IMG SRC=X ONERROR=1>', 'KHO<&>\"\'ĐẮK', 'KHO-A']) {
      // Uppercase catalog editors intentionally normalize codes before validation.
      const code = prefix === 'el' ? input : input.toUpperCase();
      const S = { phieu: [], canXe: [], tieuHao: [], danhMuc: { lo: [{ma:'OLD'}, {ma:code}], tramCan: [], doiTac: [], kho: [], hinhThuc: [] } };
      if (table !== 'lo') S.danhMuc[table].push({ma:code});
      let buttons;
      const env = { S, modal: (title, body, btns) => { buttons = btns; }, daKhoa: () => false,
        khoOptions: () => '', DT_LOAI: {}, KHO_VAITRO: {}, KHO_DK: {}, HT_HUONG: {}, HT_NHOM: {} };
      const edit = loadSection('function ' + name + '(', end, name, env);
      edit(index);
      const error = { innerHTML: '' };
      const dialog = { querySelector(selector) {
        if (selector === '#' + prefix + '_err') return error;
        return {value: selector.endsWith('_ma') ? input : 'Tên thử nghiệm', checked: true};
      } };
      assert.equal(buttons.find(b => b.label === 'Lưu').fn(dialog), false);
      assert.ok(error.innerHTML.includes('đã có.'));
      assert.ok(!error.innerHTML.toLowerCase().includes('<img'));
      assert.ok(!error.innerHTML.includes('<&>'));
      // Decode the text node once: the original code must still be shown exactly.
      const visible = error.innerHTML.replace(/<[^>]*>/g, '').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
      assert.ok(visible.includes(code));
    }
  });
}

test('stock warning escapes the warehouse and preserves amounts', () => {
  const warn = loadSection('function kiemXuatVuot(', 'let autoBusy', 'kiemXuatVuot', {
    cfg: () => ({xuatVuot:'CHAN'}), tonMTNgay: () => 10, dVN: () => '16/10/2026', f2: x => x.toFixed(2),
  });
  const r = warn({loai:'XK', kho:'<img src=x onerror=1> & Kho Việt', ngay:'2026-10-16', mt:20}, null);
  assert.equal(r.chan, true);
  assert.ok(!r.msg.includes('<img'));
  assert.ok(r.msg.includes('&lt;img'));
  assert.ok(r.msg.includes('10.00 MT'));
  assert.ok(r.msg.includes('20.00 MT'));
});

test('transport warning keeps its own formatting but escapes imported period text', () => {
  const warnings = loadSection('function chotKhoCanhBao(', 'function chotKho(', 'chotKhoCanhBao', {
    cfg: () => ({}), S: {}, vcDangCho: () => [{kho:'K',lo:'L',ym:'<img src=x onerror=1>',dm:2}], f2: x => x.toFixed(2),
  });
  const html = warnings('K', 'L', '2026-10-16').join('');
  assert.ok(html.includes('<b>1</b>'));
  assert.ok(html.includes('<b>2.00</b>'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
});

test('imported voucher ID cannot break out of the grid row attribute', () => {
  const gb = {innerHTML:''}, id = '\" onclick=\"alert(1)\"><img src=x>';
  const env = { st:{items:[{p:{id}}],ibp:new Map()}, gw:{scrollTop:0,clientHeight:400}, gb,
    RH:30, cols:[], worst:() => null, PF:{sel:new Set()}, E:{isActive:() => true} };
  const paint = loadSection('const paint = () => {', '\n    paint();', 'paint', env);
  paint();
  assert.ok(!gb.innerHTML.includes('<img'));
  assert.ok(!gb.innerHTML.includes('data-id="" onclick='));
  assert.ok(gb.innerHTML.includes('data-id="&quot; onclick=&quot;alert(1)&quot;&gt;&lt;img'));
});

test('imported numeric fields stay inside input attributes, with ordinary numbers unchanged', () => {
  const start = source.indexOf('  const body =', source.indexOf('function editPhieu('));
  const end = source.indexOf('  const read =', start);
  const vnIn = source.split('\n').find(line => line.startsWith('const vnIn ='));
  const env = {locked:false,iss:[],LOAI:{TT:'Nhập'},loMoList:() => [], htOptions:() => '',khoOptions:() => '',
    isSX:false,partnerSrc:null,dkt:'TAY',isAutoDk:() => false,resolved:null,S:{danhMuc:{doiTac:[]}},CHIEU:{},
    dl:() => '',L:{dot:[],hinhThuc:[],kho:[]},fm:null,old:null};
  const render = new Function('p', ...Object.keys(env), escSource+'\n'+vnIn+'\n'+source.slice(start,end)+'\nreturn body;');
  const payload = '\" autofocus onfocus=\"alert(1)\"><img src=x>';
  const bad = render({loai:'TT',mt:payload,bdmt:payload,doKho:payload},...Object.values(env));
  assert.ok(!bad.includes('<img'));
  assert.ok(!bad.includes('data-raw="" autofocus'));
  assert.ok(bad.includes('data-raw="&quot; autofocus'));
  const normal = render({loai:'TT',mt:12.5,bdmt:6.25,doKho:0.5},...Object.values(env));
  assert.ok(normal.includes('value="12,5" data-raw="12.5"'));
  assert.ok(normal.includes('value="6,25" data-raw="6.25"'));
});

test('missing-loss-rate warning shows an imported lot code as text', () => {
  const a=source.indexOf("VIEWS['tieu-hao'] ="), b=source.indexOf('\nfunction editTieuHao(',a);
  const views={};
  new Function('VIEWS','S',escSource+'\n'+source.slice(a,b))(views,{phieu:[{loai:'SX',ky:'102026',dot:'<img src=x>',deleted:false}],tieuHao:[]});
  const html=views['tieu-hao'].html();
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=x&gt;'));
});
