const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),previous='86bfacd94a888ee8bfb9579b6ab98e3fc534c661';
const prior=f=>execFileSync('git',['show',previous+':'+f],{cwd:root,encoding:'utf8'});
assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').replaceAll('2026.12.25.12','2026.12.25.9'),prior('index.html'),'Clinical model and existing calculations exactly unchanged');
for(const f of ['dilution.js','field-home.js'])assert.equal(fs.readFileSync(path.join(root,f),'utf8'),prior(f));
const server=http.createServer((req,res)=>{let f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [320,390,440]){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
 await p.goto(url);await p.fill('#ageIn','70');await p.fill('#wtIn','80');await p.click('#patientDone');
 await p.click('[data-home-group=arrest]');await p.click('#homeDirectiveList [data-home-directive=rosc]');assert.equal(await p.evaluate(()=>critScenario),'rosc');
 const top=p.locator('.rosc-overview'),check=p.locator('#roscChecklistDisclosure'),tog=p.locator('#roscChecklistToggle'),targets=top.locator('.crit-target b');
 assert.deepEqual(await targets.allTextContents(),['94–98%','30–40 mmHg','10/min · 1 q6 s','≥90–<110 mmHg']);
 assert.match(await top.innerText(),/2 hypotensive BPs \(≥1 manual\).*clear chest; exclude fluid overload/);
 assert.match(await top.innerText(),/reassess response before DOPamine/);
 assert.match(await top.innerText(),/12-lead ECG/);assert.ok(await top.locator('.rosc-priority-rows').isVisible());
 assert.equal(await check.evaluate(e=>e.open),false);
 assert.ok(await tog.isVisible());assert.equal(await check.locator('[data-check=airway]').isVisible(),false);
 assert.ok(await p.locator('#crit-treatment').isVisible());
 assert.equal(await p.locator('.rosc-duplicate-summary').count(),2);
 assert.equal(await p.locator('.rosc-duplicate-summary').first().isVisible(),false);
 assert.ok(await p.locator('#critProfile').isVisible(),'Service/partner verification remains visible');
 assert.match(await p.locator('#crit-treatment .care-row:visible').first().innerText(),/NS bolus/);

 await tog.click();assert.ok(await check.locator('[data-check=airway]').isVisible());
 await check.locator('[data-check=airway]').click();assert.equal(await check.evaluate(e=>e.open),true);
 assert.equal(await check.locator('[data-check=airway]').getAttribute('aria-pressed'),'true');assert.match(await tog.innerText(),/1\/6 complete/);
 await p.click('#critDetails');assert.equal(await p.locator('.rosc-duplicate-summary').first().isVisible(),true);assert.equal(await check.evaluate(e=>e.open),true);assert.ok(await top.locator('.rosc-priority-rows').isVisible());
 assert.equal(await top.locator('details [data-source=PCS][data-page="118"]').count(),1);
 assert.equal(await top.locator('details [data-source=CD][data-page="43"]').count(),1);
 await p.click('#critDetails');await tog.click();assert.equal(await check.evaluate(e=>e.open),false);assert.match(await tog.innerText(),/1\/6 complete/);
 // The browser delivers native details toggle asynchronously; wait for state before navigation.
 await p.waitForFunction(()=>cardDetailsOpen['rosc-checklist']===false);
 // Native disclosure stays open when re-rendering check state, and state survives other paths.
 await p.evaluate(()=>selectCriticalPath('arrest'));assert.equal(await top.count(),0);assert.equal(await check.count(),0);
 await p.evaluate(()=>selectCriticalPath('rosc'));assert.equal(await check.evaluate(e=>e.open),false);assert.match(await tog.innerText(),/1\/6 complete/);
 for(const large of [false,true])for(const day of [false,true]){
   await p.evaluate(([large,day])=>{applyLargeText(large);applyDaylight(day);$('critical').scrollTop=0},[large,day]);await p.waitForTimeout(80);
   assert.ok(await top.evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert.ok(await tog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   const box=await top.boundingBox();assert.ok(box.x>=-1&&box.x+box.width<=width+1);
   if(width===390&&!large&&!day&&process.env.PREVIEW_DIR)await p.screenshot({path:process.env.PREVIEW_DIR+'/ROSC-Overview-Preview.png'});
 }
 // Adult and pediatric rate/eligibility; unknown age is never treated as adult.
 await p.evaluate(()=>{applyLargeText(false);editPatient()});await p.fill('#ageIn','6');await p.fill('#wtIn','22');await p.click('#patientDone');
 assert.deepEqual(await targets.allTextContents(),['94–98%','30–40 mmHg','20/min · 1 q3 s','Outside ≥8 y condition']);
 await p.evaluate(()=>editPatient());await p.fill('#ageIn','10');await p.fill('#wtIn','30');await p.click('#patientDone');
 assert.deepEqual(await targets.allTextContents(),['94–98%','30–40 mmHg','20/min · 1 q3 s','≥90–<110 mmHg']);
 await p.evaluate(()=>editPatient());await p.fill('#ageIn','');await p.click('#patientDone');
 assert.deepEqual(await targets.allTextContents(),['94–98%','30–40 mmHg','Age required','Age required']);
 p.once('dialog',d=>d.accept());await p.click('#critNewPatient');
 assert.deepEqual(await p.evaluate(()=>roscChecklistState),{});assert.equal(await p.evaluate(()=>!!cardDetailsOpen['rosc-checklist']),false);
 assert.deepEqual(errors,[]);console.log('PASS',width,'px: ROSC priorities, age gates, checklist disclosure/state, source links and layout');await ctx.close();
 }
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
