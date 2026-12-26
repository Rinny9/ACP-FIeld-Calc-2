const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),previous='392cce93513ca52f74d07dd920aeba3b551b4e3c';
const prior=f=>execFileSync('git',['show',previous+':'+f],{cwd:root,encoding:'utf8'});
assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').replaceAll('2026.12.25.10','2026.12.25.7'),prior('index.html'),'Clinical engine, all values and directives exactly unchanged apart from build');
assert.equal(fs.readFileSync(path.join(root,'dilution.js'),'utf8'),prior('dilution.js'));
assert.equal(fs.readFileSync(path.join(root,'sw.js'),'utf8').replaceAll('2026.12.25.10','2026.12.25.7'),prior('sw.js'));
const server=http.createServer((req,res)=>{let f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [320,390,430]){
  const ctx=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.goto(url);
  await p.fill('#ageIn','40');await p.fill('#wtIn','80');await p.click('#patientDone');
  const badge=p.locator('#fieldOfflineBadge');await p.waitForFunction(()=>document.querySelector('#fieldOfflineBadge')?.dataset.state==='ready');
  assert.equal(await badge.innerText(),'Offline ready');assert.match(await badge.getAttribute('title'),/linked PDFs/);
  const rect=sel=>p.locator(sel).boundingBox();
  for(const large of [false,true])for(const day of [false,true]){
   await p.evaluate(([large,day])=>{applyLargeText(large);applyDaylight(day)},[large,day]);
   await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(80);
   assert.ok((await rect('#homeSearch')).y<(await rect('#homeOpenCritical')).y,'search before Critical');
   assert.ok((await rect('#homeOpenCritical')).y<(await rect('#homePatientSummary')).y,'Critical before vitals');
   assert.equal(await p.locator('#homeOpenCritical small').innerText(),'Consolidated directives for time-sensitive, high acuity calls');
   assert.equal(await p.locator('#homeOpenCritical >span').evaluate(e=>e.firstChild.textContent),'Critical Care');
   assert.deepEqual(await p.locator('#homeOpenCritical').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).color]),['rgb(255, 119, 125)','rgb(16, 35, 49)']);
   assert.ok(await p.locator('#homeOpenCritical').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),'Full Critical Care label fits');

   assert.deepEqual(await p.locator('.patient-vitals b').allTextContents(),['50–99','12–20','≥100']);
   assert.ok(await p.locator('.patient-vitals').isVisible());
   for(const sel of ['#homeSearch','#homeOpenCritical','#homePatientSummary','.patient-vitals','#fieldOfflineBadge','#settingsTop']){
    const box=await rect(sel);assert.ok(box.x>=-1&&box.x+box.width<=width+1,sel+' fits '+width);
   }
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,'No horizontal scroll');
   if(width===390&&!large&&day&&process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/home-preview.png'});
   await p.click('#fieldNav [data-pane=tools]');await p.waitForTimeout(80);
   assert.deepEqual(await p.locator('#toolHome .toolgrid .tool').evaluateAll(es=>es.map(e=>e.dataset.toolId||e.id)),['drip','dopa','pediatricChartsTool','apgar','gcs','tbsa','pushdose']);
   assert.match(await p.locator('[data-tool-id=drip]').innerText(),/gtt\/sec/);
   assert.equal(await p.locator('.field-tools-title').innerText(),'Tools');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   if(width===390&&!large&&day&&process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/tools-preview.png'});
   await p.click('#fieldNav [data-pane=calc]');
  }
  await p.evaluate(()=>{applyLargeText(false);applyDaylight(true)});
  await p.click('#homePatientSummary summary');assert.ok(await p.locator('.patient-summary-body').isVisible());
  await p.click('#homePatientSummary summary');assert.ok(!(await p.locator('.patient-summary-body').isVisible()));
  await p.fill('#homeSearch','ketamine');await p.click('#homeDirectiveList [data-home-directive=analgesia]');assert.ok(await p.locator('.home-match').isVisible());await p.click('[data-home-back]');assert.equal(await p.inputValue('#homeSearch'),'ketamine');
  await p.click('#homeOpenCritical');assert.equal(await p.evaluate(()=>activePane),'critical');await p.click('#critClose');
  await p.click('#fieldNav [data-pane=tools]');await p.click('[data-tool-id=drip]');assert.ok(!(await p.locator('.field-tools-title').isVisible()));
  await p.fill('#dvol','60');await p.fill('#dmin','5');await p.selectOption('#dset','10');assert.equal(await p.locator('#dripOut').innerText(),'2');
  await p.click('#allToolsBack');assert.ok(await p.locator('.field-tools-title').isVisible());
  await p.click('[data-tool-id=dopa]');assert.ok(await p.locator('.toolpanel').isVisible());await p.click('#allToolsBack');
  await p.click('#pediatricChartsTool');assert.equal(await p.evaluate(()=>activePane),'peds');await p.click('#pedsToolsBack');assert.equal(await p.evaluate(()=>activePane),'tools');
  await p.click('#fieldNav [data-pane=calc]');await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>document.querySelector('#fieldOfflineBadge')?.dataset.state==='ready');assert.ok(await p.locator('#homeSearch').isVisible());
  assert.deepEqual(errors,[]);console.log('PASS',width,'px home order, summary, tool navigation, both themes/text sizes, offline relaunch');await ctx.close();
 }
 const blocked=await b.newContext({serviceWorkers:'block'});const p=await blocked.newPage();await p.goto(url);await p.waitForFunction(()=>document.querySelector('#fieldOfflineBadge')?.dataset.state!=='checking');
 assert.notEqual(await p.locator('#fieldOfflineBadge').getAttribute('data-state'),'ready','No false ready when service worker unavailable');await blocked.close();
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
