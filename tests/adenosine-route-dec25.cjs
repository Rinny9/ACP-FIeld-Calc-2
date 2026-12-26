const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),previous='86bfacd94a888ee8bfb9579b6ab98e3fc534c661';
assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').replaceAll('2026.12.25.11','2026.12.25.9'),execFileSync('git',['show',previous+':index.html'],{cwd:root,encoding:'utf8'}),'No change to dose, stock, eligibility, sources or arithmetic');
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const width of [320,390,430]){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage();p.setDefaultTimeout(8000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);await p.fill('#ageIn','28');await p.fill('#wtIn','90');await p.click('#patientDone');
 await p.fill('#homeSearch','adenosine');await p.click('#homeDirectiveList [data-home-directive=tachy]');
 const verify=async card=>{
  assert.ok(await card.isVisible());
  assert.deepEqual(await card.locator('.rname .med-route').allTextContents(),['IV']);
  assert.deepEqual(await card.locator('.rsv>.num:not(.rsml)').allTextContents(),['6 mg IV','12 mg IV']);
  assert.deepEqual(await card.locator('.rsv>.num:not(.rsml) .med-route').allTextContents(),['IV','IV']);
  const draws=await card.locator('.rsv .rsml').allTextContents();assert.match(draws[0],/^Draw volume: 2 mL(?: @ 3 mg\/mL)?$/);assert.match(draws[1],/^Draw volume: 4 mL(?: @ 3 mg\/mL)?$/);assert.match(await card.innerText(),/3 mg\/mL/);
  assert.match(await card.innerText(),/Repeat interval\s*2 min/);assert.match(await card.innerText(),/Max doses\s*2/);
  assert.ok(await card.locator('.rcond').isVisible());assert.ok(await card.locator('.rcontra').isVisible());assert.match(await card.innerText(),/rapid push/);
 };
 const verifyHeadings=async parent=>{
  for(const name of ['Adenosine','Amiodarone','Lidocaine']){
   const card=parent.locator('.care-row').filter({has:p.locator('.rname',{hasText:name})});
   assert.equal(await card.count(),1,name);
   const route=card.locator('.rname .med-route');assert.equal(await route.innerText(),'IV');
   assert.equal(await route.evaluate(el=>getComputedStyle(el).color),await p.evaluate(()=>document.body.classList.contains('daylight')?'rgb(18, 115, 46)':'rgb(181, 255, 134)'));
   if(name!=='Adenosine')assert.match(await card.innerText(),/BHP patch/i);
  }
 };
 const home=p.locator('#homeDirectiveDetail .care-row').filter({has:p.locator('.rname', {hasText:'Adenosine'})});await verify(home);await verifyHeadings(p.locator('#homeDirectiveDetail'));
 await p.click('[data-home-care-path]');assert.equal(await p.evaluate(()=>critScenario),'tachy');
 const critical=p.locator('#crit-treatment .care-row').filter({has:p.locator('.rname',{hasText:'Adenosine'})});
 for(const large of [false,true])for(const day of [false,true]){
  await p.evaluate(([large,day])=>{applyLargeText(large);applyDaylight(day)},[large,day]);await verify(critical);await verifyHeadings(p.locator('#crit-treatment'));
  assert.ok(await critical.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  if(width===390&&!large&&!day&&process.env.PREVIEW_DIR){await critical.scrollIntoViewIfNeeded();await critical.screenshot({path:process.env.PREVIEW_DIR+'/Adenosine-Route-Preview.png'});}
 }
 // No adult sequence leaks into pediatric patch-only treatment.
 await p.evaluate(()=>editPatient());await p.fill('#ageIn','6');await p.fill('#wtIn','22');await p.click('#patientDone');
 assert.equal(await p.locator('#crit-treatment .rname').filter({hasText:/Adenosine.*SVT/}).count(),0);
 assert.match(await p.locator('#critContent').innerText(),/MANDATORY BHP PATCH/);
 assert.deepEqual(errors,[]);console.log('PASS',width,'px: IV on both adult adenosine doses in Calculator and Critical; values and pediatric patch gate retained');await ctx.close();
}}finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
