const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const original=execFileSync('git',['show','b460e3545680cecc5d08b5aa9425e71e8e0335ee:index.html'],{cwd:root,encoding:'utf8'});
const current=fs.readFileSync(path.join(root,'index.html'),'utf8');
const norm=s=>s.replaceAll('2026.12.25.11','2026.12.24.5').replace("if(window.FIELD_UI?.returnFromCritical)FIELD_UI.returnFromCritical();else ",'');
const withoutChart=s=>s.replace(/\/\/ PCS p\.120 includes 2 for reference only\.[\s\S]*?(?=\/\/ ============ TOOLS ============)/,'');
assert.equal(withoutChart(norm(current)),withoutChart(original),'Only build IDs, Escape navigation and dopamine chart display change in index');
assert.equal(fs.readFileSync(path.join(root,'dilution.js'),'utf8'),execFileSync('git',['show','HEAD:dilution.js'],{cwd:root,encoding:'utf8'}));
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const size of [{width:390,height:844},{width:320,height:700}]){
 const ctx=await browser.newContext({viewport:size,isMobile:true,hasTouch:true,reducedMotion:'reduce'});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
 const click=async s=>{await p.locator(s).click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const pane=()=>p.evaluate(()=>activePane),pathId=()=>p.evaluate(()=>critScenario);
 await p.goto(url);if(size.width===320)await p.evaluate(()=>applyLargeText(true));
 assert.deepEqual(await p.locator('#fieldNav button').allTextContents(),['Calculator','Reference','Tools']);
 await p.fill('#ageIn','6');await p.fill('#wtIn','22');await click('#patientDone');
 const patient=await p.evaluate(()=>JSON.stringify(S.pt));
 await click('#homeOpenCritical');assert.equal(await pane(),'critical');assert.equal(await pathId(),null);
 assert.equal(await p.locator('#fieldNav [aria-current=page]').getAttribute('data-pane'),'calc');
 await click('#critClose');assert.equal(await pane(),'calc');
 await click('[data-home-group=arrest]');await click('#homeDirectiveList [data-home-directive=arrest]');
 assert.equal(await pane(),'critical');assert.equal(await pathId(),'arrest');assert.equal(await p.locator('#critDetails').getAttribute('aria-expanded'),'false');
 assert.ok(await p.locator('#crit-treatment').isVisible());
 await click('#critDetails');assert.equal(await p.locator('#critDetails').getAttribute('aria-expanded'),'true');
 await click('#critSubpaths [data-path=rosc]');assert.equal(await pathId(),'rosc');assert.equal(await p.evaluate(()=>JSON.stringify(S.pt)),patient);
 assert.ok(await p.locator('#crit-checklist').isVisible());
 await click('#critClose');assert.ok(await p.locator('#homeDirectiveList [data-home-directive=arrest]').isVisible());
 await click('#fieldNav [data-pane=calc]');await p.fill('#homeSearch','ketamine');await click('#homeDirectiveList [data-home-directive=analgesia]');
 assert.equal(await pane(),'calc');assert.ok(await p.locator('.home-match').isVisible());
 await click('[data-home-care-path]');assert.equal(await pathId(),'pain');await click('#critClose');assert.ok(await p.locator('.home-match').isVisible());
 await click('[data-home-back]');assert.equal(await p.inputValue('#homeSearch'),'ketamine');
 await click('#homeOpenCritical');assert.equal(await pane(),'critical');
 await click('#fieldNav [data-pane=dir]');assert.equal(await pane(),'dir');await click('#fieldNav [data-pane=tools]');assert.equal(await pane(),'tools');
 await click('#fieldNav [data-pane=calc]');await click('#homeClearSearch');await click('[data-home-group=airbreath]');await click('#homeDirectiveList [data-home-directive=tension]');assert.equal(await pane(),'calc');assert.ok(await p.locator('#homeDetailBody').isVisible());
 await click('#fieldNav [data-pane=calc]');await click('#homeOpenCritical');
 assert.ok(await p.locator('#critNewPatient').isVisible());p.once('dialog',d=>d.dismiss());await click('#critNewPatient');assert.equal(await p.evaluate(()=>JSON.stringify(S.pt)),patient);
 p.once('dialog',d=>d.accept());await click('#critNewPatient');assert.equal(await p.inputValue('#ageIn'),'');assert.equal(await p.inputValue('#wtIn'),'');
 // Offline relaunch of the installed shell.
 await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);await ctx.setOffline(true);await p.reload();assert.equal(await p.locator('#fieldNav button').count(),3);assert.ok(await p.locator('#homeOpenCritical').isVisible());
 assert.deepEqual(errors,[]);console.log('PASS',size.width,'px: navigation, exact search, return, shared patient, reset and offline relaunch');await ctx.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
