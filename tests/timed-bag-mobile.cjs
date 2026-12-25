const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const size of [{width:390,height:844},{width:320,height:700}]){
 const ctx=await browser.newContext({viewport:size,isMobile:true,hasTouch:true,reducedMotion:'reduce'});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
 const click=async s=>{await p.locator(s).click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const lookup=async(q,id)=>{await click('#fieldNav [data-pane=calc]');await p.fill('#homeSearch',q);await click('#homeDirectiveList [data-home-directive='+id+']');};
 const check=async(sel,rate,alternateRate)=>{
  const card=p.locator(sel+' .timed-bag');assert.ok(await card.isVisible());assert.ok((await card.textContent()).includes(rate));
  const overflow=await card.evaluate(el=>[el,...el.querySelectorAll('*')].some(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2));assert.equal(overflow,false,'No clipped or horizontal scrolling text');
  assert.ok(await card.evaluate(el=>!el.closest('details')));assert.ok(await card.locator('.timed-bag-values.has-draw :is(.rml,.rlM)').isVisible(),'Every timed rate is paired with draw volume');if(size.width===390){const pair=await card.locator('.timed-bag-values').evaluate(el=>{const a=el.querySelector('.rml,.rlM').getBoundingClientRect(),b=el.querySelector('.timed-bag-rate').getBoundingClientRect();return {dx:b.left-a.left,dy:b.top-a.top};});assert.ok(pair.dx>0&&Math.abs(pair.dy)<5,'Draw and drip-rate are aligned left to right');}
  assert.equal(await card.locator('.timed-bag-details').isVisible(),false);
  assert.ok(await card.locator('.timed-bag-assumption').isVisible());assert.ok(await card.locator('.timed-bag-safety').isVisible());
  const toggle=sel==='#crit-treatment'?'#critDetails':'#homeDetails';
  const alt=card.locator('.timed-bag-alternate');assert.equal(await alt.count(),alternateRate?1:0);if(alternateRate)assert.equal(await alt.isVisible(),false);
  await click(toggle);assert.ok(await card.locator('.timed-bag-details').isVisible());assert.ok(await card.locator('.timed-bag-rate').isVisible());if(alternateRate){assert.ok(await alt.isVisible());assert.ok((await alt.textContent()).includes(alternateRate));assert.ok((await alt.textContent()).includes('2 min'));assert.equal(await alt.evaluate(el=>[el,...el.querySelectorAll('*')].some(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2)),false);}
  await click(toggle);assert.equal(await card.locator('.timed-bag-details').isVisible(),false);assert.ok(await card.locator('.timed-bag-rate').isVisible());
 };
 await p.goto(url);if(size.width===320)await p.evaluate(()=>applyLargeText(true));
 await p.fill('#ageIn','35');await p.fill('#wtIn','80');await click('#patientDone');
 await lookup('txa','txa');await check('#homeDirectiveDetail','2 gtt/sec');
 const txa=p.locator('#homeDirectiveDetail .timed-bag');const txaRows=p.locator('#homeDirectiveDetail .care-row .rline');assert.equal(await txaRows.count(),2);assert.ok((await txaRows.nth(0).locator('.rlL').textContent()).includes('IV'));assert.ok((await txaRows.nth(1).locator('.rlL').textContent()).includes('IM'));assert.equal(await txaRows.nth(1).locator('.timed-bag').count(),0);assert.ok((await txaRows.nth(1).locator('.rlM').textContent()).includes('10 mL'));assert.ok(await txa.locator('.timed-bag-values .rlM').isVisible());assert.ok(!(await txa.textContent()).includes('1.67 gtt/sec'));
 const pos=await txa.locator('.timed-bag-values').evaluate(el=>{let a=el.querySelector('.rlM').getBoundingClientRect(),b=el.querySelector('.timed-bag-rate').getBoundingClientRect();return {a:a.top,b:b.top,ax:a.left,bx:b.left};});if(size.width===390){assert.ok(Math.abs(pos.a-pos.b)<5);assert.ok(pos.bx>pos.ax);}
 await lookup('amiodarone','tachy');await check('#homeDirectiveDetail','0.88 gtt/sec');await click('[data-home-care-path]');await check('#crit-treatment','0.88 gtt/sec');
 await lookup('calcium gluconate','hyperk');await check('#homeDirectiveDetail','3.33 gtt/sec','5 gtt/sec');await click('[data-home-care-path]');await check('#crit-treatment','3.33 gtt/sec','5 gtt/sec');
 await lookup('ketamine','analgesia');await check('#homeDirectiveDetail','2.78 gtt/sec','4.17 gtt/sec');
 await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);await ctx.setOffline(true);await p.reload();await p.fill('#ageIn','35');await p.fill('#wtIn','80');await click('#patientDone');await lookup('txa','txa');await check('#homeDirectiveDetail','2 gtt/sec');
 assert.deepEqual(errors,[]);console.log('PASS',size.width,'px: near-dose timed bag rates, critical view, no clipping, offline relaunch.');await ctx.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
