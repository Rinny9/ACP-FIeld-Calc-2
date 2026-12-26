const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f))return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const [width,height,standalone,large] of [[320,700,false,false],[390,844,true,false],[430,932,true,true]]){
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  if(standalone)await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{get:()=>true}));
  await p.goto(url);
  // Simulate a mobile browser that does not support native scroll anchoring.
  await p.addStyleTag({content:'html { overflow-anchor: none; }'});
  if(large)await p.evaluate(()=>applyLargeText(true));
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const visibleSearch=()=>p.evaluate(()=>{
   const s=$('homeSearch'),r=s.getBoundingClientRect(),bar=$('ptbar').getBoundingClientRect(),nav=$('fieldNav').getBoundingClientRect();
   return r.top>=bar.bottom-1&&r.bottom<=nav.top+1&&s.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  });
  const shrinkAndScroll=async()=>{
   await p.setViewportSize({width,height:340});
   await p.evaluate(()=>window.scrollTo(0,$('homeSearch').getBoundingClientRect().top+window.scrollY-20));await settle();
   assert.equal(await visibleSearch(),false,'Recreate scroll with search covered by sticky header');
  };
  const restore=async()=>{await p.setViewportSize({width,height});await settle();assert.equal(await visibleSearch(),true,'Search is fully visible and tappable, not covered by sticky bars');};
  await p.fill('#ageIn','40');await p.fill('#wtIn','80');await shrinkAndScroll();
  await p.evaluate(()=>document.activeElement.blur());await settle();await restore();
  assert.equal(await p.locator('#fieldPatientControls').isVisible(),false);
  assert.equal(await p.evaluate(()=>S.pt.weightKg),80);
  for(const method of ['done','enter','tap']){
   await p.click('#fieldEditPatient');await p.fill('#wtIn','81');await shrinkAndScroll();
   if(method==='done')await p.evaluate(()=>$('patientDone').click());
   if(method==='enter')await p.press('#wtIn','Enter');
   if(method==='tap')await p.locator('header h1').tap();
   await settle();await restore();assert.equal(await p.locator('#fieldPatientControls').isVisible(),false,method);
  }
  // A real user gesture cancels recovery: don't snap back on subsequent resize.
  await p.click('#fieldEditPatient');await p.fill('#wtIn','82');await p.evaluate(()=>document.activeElement.blur());await settle();
  await p.touchscreen.tap(6,500);await p.evaluate(()=>scrollTo(0,300));await settle();
  await p.setViewportSize({width,height:height-30});await settle();assert.ok(await p.evaluate(()=>scrollY)>100,'Intentional scrolling is not undone');
  await p.setViewportSize({width,height});await p.evaluate(()=>scrollTo(0,0));await settle();
  // Validation keeps the form open even after blur.
  await p.click('#fieldEditPatient');await p.fill('#wtIn','900');await p.evaluate(()=>document.activeElement.blur());await settle();
  assert.ok(await p.locator('#fieldPatientControls').isVisible());assert.ok(await p.locator('#patientDone').isDisabled());
  await p.fill('#wtIn','80');await p.click('#patientDone');await restore();
  await p.fill('#homeSearch','adenosine');assert.ok(await p.locator('#homeDirectiveList [data-home-directive=tachy]').isVisible());
  await p.click('#homeDirectiveList [data-home-directive=tachy]');assert.ok(await p.locator('.home-match').isVisible());
  await p.click('[data-home-back]');assert.equal(await p.inputValue('#homeSearch'),'adenosine');
  await p.click('#homeOpenCritical');assert.equal(await p.evaluate(()=>activePane),'critical');
  await p.click('#critPt .crit-edit');await p.fill('#wtIn','83');await p.click('#patientDone');assert.equal(await p.evaluate(()=>activePane),'critical');assert.equal(await p.evaluate(()=>S.pt.weightKg),83);
  assert.deepEqual(errors,[]);console.log('PASS',width,standalone?'standalone':'browser',large?'large':'normal','blur, Done, Enter, outside tap, validation, search, Critical and intentional scroll');await p.close();
 }
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
