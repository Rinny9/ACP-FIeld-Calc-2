const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),prior='46d372cb6f1068c0e4f01c4e6dcf3a1aad58c734';
const prev=f=>execFileSync('git',['show',prior+':'+f],{cwd:root,encoding:'utf8'});
for(const f of ['index.html','sw.js','dilution.js','field-home.js'])assert.equal(fs.readFileSync(path.join(root,f),'utf8').replaceAll('2026.12.30.1','2026.12.29.1'),prev(f),f+' unchanged except version');
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'].includes(f))return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [320,390,430]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.goto(url);
  await p.fill('#ageIn','6');await p.fill('#wtIn','22');await p.click('#patientDone');
  await p.waitForFunction(()=>document.querySelector('#fieldOfflineBadge')?.dataset.state==='ready');
  await p.click('#fieldNav [data-pane=tools]');
  const open=()=>p.click('[data-tool-id=dosevolume]'),out=()=>p.locator('#volumeOut').innerText(),warn=()=>p.locator('#volumeWarning').innerText();
  const enter=async (unit,dose,amount,volume)=>{await p.selectOption('#volumeUnit',unit);await p.fill('#volumeOrder',dose);await p.fill('#volumeAmount',amount);await p.fill('#volumeSupply',volume);};
  const fresh=async()=>{assert.equal(await p.inputValue('#volumeUnit'),'');assert.equal(await p.inputValue('#volumeMedication'),'');assert.ok(!(await p.locator('#volumeMedicationResult').isVisible()));assert.equal(await out(),'—');assert.ok(await p.locator('#volumeOrder').isDisabled());};
  for(const large of [false,true])for(const day of [false,true]){
   await p.evaluate(([large,day])=>{applyLargeText(large);applyDaylight(day)},[large,day]);
   await open();await fresh();
   await p.fill('#volumeMedication','Fentanyl');
   // Synthetic arithmetic examples; not drug orders.
   await enter('mcg','7.5','100','2');assert.equal(await out(),'0.15 mL');
   assert.equal(await p.locator('#volumeEquation').innerText(),'7.5 mcg × 2 mL ÷ 100 mcg');
   assert.equal(await p.locator('#volumeMedicationResult').innerText(),'Fentanyl');
   assert.ok(!(await p.locator('#volumeWarning').isVisible()));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   for(const sel of ['#volumeMedication','#volumeUnit','#volumeOrder','#volumeAmount','#volumeSupply','#volumeOut','#volumeMedicationResult']){
    const box=await p.locator(sel).boundingBox();assert.ok(box.x>=-1&&box.x+box.width<=width+1,sel+' fits');
   }
   await p.fill('#volumeOrder','2.5');assert.equal(await out(),'0.05 mL');assert.match(await warn(),/Very small volume/);assert.match(await p.locator('#volumeResultLabel').innerText(),/verify syringe/);
   if(width===390&&!large&&!day&&process.env.PREVIEW_DIR){await p.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)});await p.screenshot({path:process.env.PREVIEW_DIR+'/drug-volume-preview.png'});}
   await p.fill('#volumeOrder','');assert.equal(await out(),'—');assert.ok(!(await p.locator('#volumeMedicationResult').isVisible()));assert.ok(!(await p.locator('#volumeWarning').isVisible()));assert.equal(await p.locator('#volumeResultLabel').innerText(),'Calculated draw volume');
   for(const invalid of ['-1','0','1e2','1,5','nan','7.1234567','1234567','1.',' 5','5mg']){
    await p.fill('#volumeOrder',invalid);assert.equal(await out(),'—',invalid);assert.match(await p.locator('#volumeEquation').innerText(),/positive decimals/);
   }
   await p.fill('#volumeOrder','7.5');await p.fill('#volumeAmount','0');assert.equal(await out(),'—');
   await p.fill('#volumeAmount','100');await p.fill('#volumeSupply','0');assert.equal(await out(),'—');
   await p.fill('#volumeSupply','2');assert.equal(await out(),'0.15 mL');
   await p.selectOption('#volumeUnit','mg');assert.equal(await out(),'—');for(const id of ['volumeOrder','volumeAmount','volumeSupply'])assert.equal(await p.inputValue('#'+id),'');
   await enter('mg','0.15','1','1');assert.equal(await out(),'0.15 mL');
   await p.fill('#volumeMedication','<b>Test label</b>');assert.equal(await out(),'—');for(const id of ['volumeOrder','volumeAmount','volumeSupply'])assert.equal(await p.inputValue('#'+id),'');
   await enter('mg','0.15','1','1');assert.equal(await out(),'0.15 mL');assert.equal(await p.locator('#volumeMedicationResult').innerText(),'<b>Test label</b>');assert.equal(await p.locator('#volumeMedicationResult b').count(),0);
   await enter('mg','1','3','1');assert.equal(await out(),'≈ 0.333333 mL');assert.match(await warn(),/precision/);
   await enter('mg','0.000001','999999','0.000001');assert.equal(await out(),'<0.000001 mL');assert.match(await warn(),/Very small/);
   await enter('units','3','2','1');assert.equal(await out(),'1.5 mL');assert.match(await warn(),/exceeds/);
   await p.click('#toolReset');await fresh();
   await p.fill('#volumeMedication','Fentanyl');await enter('mcg','7.5','100','2');await p.click('#allToolsBack');await open();await fresh();
   await p.click('#allToolsBack');
  }
  await open();await p.fill('#volumeMedication','Fentanyl');await enter('mcg','7.5','100','2');await p.click('#fieldNav [data-pane=calc]');await p.click('#fieldNav [data-pane=tools]');await open();await fresh();
  await p.fill('#volumeMedication','Fentanyl');await enter('mcg','7.5','100','2');await p.evaluate(()=>{S.wtVal=23;recompute()});assert.ok(await p.locator('#toolPatientNotice').isVisible());await open();await fresh();
  await p.fill('#volumeMedication','Fentanyl');await enter('mcg','7.5','100','2');p.once('dialog',d=>d.accept());await p.click('#newPtTop');await p.click('#fieldNav [data-pane=tools]');await open();await fresh();
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>document.querySelector('#fieldOfflineBadge')?.dataset.state==='ready');await p.click('#fieldNav [data-pane=tools]');await open();await fresh();await p.fill('#volumeMedication','Fentanyl');await enter('mcg','7.5','100','2');assert.equal(await out(),'0.15 mL');assert.equal(await p.locator('#volumeMedicationResult').innerText(),'Fentanyl');
  assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,'px · all themes/text sizes · strict inputs · unit reset · patient reset · offline arithmetic');
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
