// Real Chromium smoke tests; fixtures are synthetic and never use operational data.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(__dirname,'..'),out=path.join(root,'.qa/ui');await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try {
  await page.goto(pathToFileURL(path.join(root,'src/renderer/index.html')).href);
  await page.waitForFunction(()=>window.__app && document.querySelector('#nav a'));
  await page.addScriptTag({content:await fs.readFile(path.join(root,'tests/fixtures/warehouse-ui-demo.js'),'utf8')});
  await page.waitForFunction(()=>window.__previewReady);
  const before=await page.evaluate(()=>JSON.stringify(window.__app.S.phieu));
  const count=async()=>Number((await page.locator('.warehouse-metrics strong').first().textContent()).replace(/\D/g,''));
  assert.equal(await count(),36);
  await page.screenshot({path:path.join(out,'01-so-phieu.png'),fullPage:true});
  await page.locator('[data-sf-q]').fill('dam keo');
  await page.waitForFunction(()=>document.querySelector('.warehouse-metrics strong').textContent.trim()==='9');
  assert.equal(await count(),9);
  const parity=await page.evaluate(()=>{
   const report=window.__app.getCurrentReport();
   const total=report.rows.at(-1).cells,mt=report.cols.findIndex(c=>c.h==='MT'),bd=report.cols.findIndex(c=>c.h==='BDMT');
   const numeric=el=>window.Engine.toNum(el.textContent.replace(/ (?:MT|BDMT)/,''));
   const cards=document.querySelectorAll('.warehouse-metrics strong');
   return {rows:report.rows.length-1,totalMT:total[mt],totalBD:total[bd],cardMT:numeric(cards[1]),cardBD:numeric(cards[2]),sub:report.sub};
  });
  assert.equal(parity.rows,9);
  assert.ok(Math.abs(parity.totalMT-parity.cardMT)<.01);
  assert.ok(Math.abs(parity.totalBD-parity.cardBD)<.01);
  assert.ok(JSON.stringify(parity.sub).includes('dam keo'));
  await page.locator('[data-sf-adv]').click();
  await page.locator('[data-sfm=kho] label').filter({hasText:'KHO_A'}).locator('input').check();
  await page.locator('.sfd-foot').getByRole('button',{name:'Hủy',exact:true}).click();
  assert.equal(await count(),9);
  await page.locator('[data-sf-adv]').click();
  await page.locator('[data-sfm=kho] label').filter({hasText:'KHO_A'}).locator('input').check();
  await page.screenshot({path:path.join(out,'02-bo-loc-nang-cao.png'),fullPage:true});
  await page.locator('.sfd-foot').getByRole('button',{name:'Áp dụng',exact:true}).click();
  assert.equal(await count(),3);
  await page.locator('[data-sf-adv]').click();
  await page.getByRole('button',{name:'💾 Lưu bộ lọc hiện tại',exact:true}).click();
  await page.locator('#sfPresetName').fill('Bộ lọc minh họa');
  await page.locator('#dlg').getByRole('button',{name:'Lưu',exact:true}).click();
  await page.locator('.sfd-foot').getByRole('button',{name:'Hủy',exact:true}).click();
  await page.locator('[data-sf-reset]').click();assert.equal(await count(),36);
  await page.locator('[data-sf-adv]').click();
  await page.getByRole('combobox',{name:'Bộ lọc đã lưu',exact:true}).selectOption('p:Bộ lọc minh họa');
  await page.locator('.sfd-foot').getByRole('button',{name:'Áp dụng',exact:true}).click();assert.equal(await count(),3);
  await page.locator('[data-sf-adv]').click();
  await page.locator('[data-sf-tu]').fill('31/10/2026');await page.locator('[data-sf-tu]').dispatchEvent('change');
  await page.locator('[data-sf-den]').fill('01/10/2026');await page.locator('[data-sf-den]').dispatchEvent('change');
  await page.locator('.sfd-foot').getByRole('button',{name:'Áp dụng',exact:true}).click();
  assert.equal(await page.locator('[data-sf-drawer]').count(),1);
  await page.locator('.sfd-foot').getByRole('button',{name:'Hủy',exact:true}).click();
  assert.equal(await count(),3);
  assert.equal(await page.evaluate(()=>JSON.stringify(window.__app.S.phieu)),before);
  await page.screenshot({path:path.join(out,'03-ket-qua-loc.png'),fullPage:true});
  await page.locator('[data-sf-reset]').click();
  await page.setViewportSize({width:1366,height:900});
  await page.screenshot({path:path.join(out,'04-so-phieu-1366.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'verification.json'),JSON.stringify({passed:true,initialRows:36,searchRows:9,combinedRows:3,reportParity:parity,checks:['search without accents','report totals and scope match table','cancel preserves state','combined filters','save and restore preset','reversed dates rejected','voucher data unchanged','no page errors'],testedViewportWidths:[1600,1366]},null,2));
  console.log('Smart Filter browser checks passed; screenshots saved in .qa/ui');
 } catch(e) {await page.screenshot({path:path.join(out,'failure.png'),fullPage:true});await fs.writeFile(path.join(out,'errors.json'),JSON.stringify({error:e.message,pageErrors:errors}));throw e;}
 finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
