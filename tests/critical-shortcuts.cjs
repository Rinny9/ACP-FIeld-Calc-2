// Run against the production shell, including its real input and navigation handlers.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const server=http.createServer((req,res)=>{
  const asset=req.url.split('?')[0].slice(1)||'index.html';
  const mime={'index.html':'text/html','field-ui.css':'text/css','dilution.js':'text/javascript','field-shell.js':'text/javascript','field-home.js':'text/javascript'};
  if(!Object.hasOwn(mime,asset)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[asset]+'; charset=utf-8');
  res.end(fs.readFileSync(path.join(__dirname,'..',asset)));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true,colorScheme:'dark',serviceWorkers:'block'});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34}});
    await page.goto('http://127.0.0.1:'+server.address().port);
    const visible=s=>page.locator(s).isVisible();
    const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const tap=async s=>{await page.tap(s);await settle()};
    const critical='#fieldNav .crit';
    const bg=()=>page.locator(critical).evaluate(b=>getComputedStyle(b).backgroundColor);
    await page.fill('#ageIn','29');await page.fill('#wtIn','80');
    await tap('#homeSearch');
    assert.ok(!await visible('#fieldPatientControls'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'homeSearch');
    assert.ok(await visible('#fieldEditPatient + #newPtTop'));
    assert.equal(await bg(),'rgba(0, 0, 0, 0)');
    await tap('#fieldEditPatient');assert.equal(await page.inputValue('#wtIn'),'80');
    await tap('#patientDone');
    await tap(critical);assert.equal(await bg(),'rgb(255, 119, 125)');
    assert.match(await page.innerText('#airwayPreview'),/7.0–8.5 mm/);
    const ranges=page.locator('#crit-airway .ett-ranges');
    assert.deepEqual(await ranges.locator('dt').allTextContents(),['Overall','Female','Male']);
    assert.deepEqual(await ranges.locator('dd').allTextContents(),['7.0–8.5 mm','7.0–7.5 mm','7.5–8.5 mm']);
    await tap('#critPaths [data-group="arrest"]');
    assert.equal(await visible('#criticalJumps'),false);
    await tap('#critPaths [data-path="arrest"]');
    const limits=page.locator('#critProfile .crit-patient-limits');
    assert.equal(await limits.count(),0,'No general thresholds in adult medical arrest');
    assert.match(await page.innerText('#drugStart #critProfile'),/Verify vial, dose, route and draw volume with your partner/);
    const first=await page.locator('#defibCard .rlD').first().boundingBox();
    assert.ok(first.y+first.height<(await page.locator('#fieldNav').boundingBox()).y);
    for(const [width,height,top] of [[430,932,62],[390,844,47],[320,568,0],[844,390,0]]){
      await page.setViewportSize({width,height});
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom:top?34:0}});
      for(const large of [false,true]){
        await page.evaluate(large=>{applyLargeText(large,false);applyDaylight(large)},large);
        for(const id of ['drugStart','crit-airway','defibStart']){
          await tap('#criticalJumps [data-jump="'+id+'"]');
          const issues=await page.evaluate(id=>{
            const rect=s=>document.querySelector(s).getBoundingClientRect(),header=rect('.crit-sticky'),target=rect('#'+id);
            const bad=[...document.querySelectorAll('.crit-sticky button:not([hidden])')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.id||b.innerText);
            if(Math.abs(target.top-header.bottom-8)>2||target.top>=rect('#fieldNav').top)bad.push([target.top,header.bottom]);
            if(id==='crit-airway'){
              const tile=rect('.air-tile:has(.ett-ranges)');
              if(tile.width<rect('.crit-air-grid').width-1)bad.push('narrow ETT card');
              for(const el of document.querySelectorAll('.ett-ranges dd,#airwayPreview .preview-size')){
                const range=document.createRange();range.selectNodeContents(el);
                const bounds=el.closest('.air-tile,button').getBoundingClientRect();
                if(range.getClientRects().length!==1||range.getBoundingClientRect().right>bounds.right)bad.push('ETT wrapping or clipping');
              }
            }
            if(document.querySelector('#critical').scrollWidth>innerWidth)bad.push('overflow');
            return bad;
          },id);
          assert.deepEqual(issues,[],JSON.stringify({width,large,id}));
        }
      }
    }
    await page.setViewportSize({width:390,height:844});
    await tap('#airwayPreview');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'crit-airway');
    await tap('#critPt .crit-edit');
    await tap('#advancedToggle');
    for(const [sex,size] of [['f','7.0 mm'],['m','8.0 mm']]){
      await page.selectOption('#sexIn',sex);
      assert.equal(await ranges.count(),0);
      assert.equal(await page.locator('#crit-airway .air-tile .rdose').first().textContent(),size);
    }
    await page.selectOption('#sexIn','');
    await tap('#advancedToggle');
    await page.fill('#wtIn','2');
    assert.ok(!await visible('#airwayPreview')&&!await visible('#criticalJumps'));
    await page.fill('#ageIn','6');await page.fill('#wtIn','');await tap('#patientDone');
    assert.match(await page.innerText('#airwayPreview'),/cuffed 5.0 mm/);
    assert.equal(await ranges.count(),0,'A pediatric tube size remains a single value');
    assert.ok(await visible('#defibStart .estimated-check'));
    assert.equal((await page.innerText('#critContent')).match(/Estimated weight/gi)?.length,1);
    assert.ok(await visible('#critPt .preview-estimate'));
    assert.equal(await page.locator('#drugStart .crit-alert').count(),0);
    await tap('[data-jump="drugStart"]');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'drugStart');
    assert.ok(await visible('#drugStart #critProfile'));
    assert.ok(!await visible('#defibStart .crit-extra'));
    assert.ok(await visible('#firstArrestDrug .critical-formula'));
    assert.equal(await page.innerText('#firstArrestDrug .critical-formula b'),'0.01 mg/kg');
    await tap('#critDetails');
    assert.ok(await visible('#defibStart .crit-extra'));
    assert.ok(await visible('#firstArrestDrug .critical-formula'));
    assert.equal(await limits.count(),0,'No general thresholds in pediatric arrest with details open');
    await tap('#critDetails');await tap('#critChange');await tap('#critPicker [data-path="rosc"]');
    assert.ok(!await visible('#criticalJumps'));
    assert.ok(await limits.isVisible());
    assert.equal(await limits.innerText(),'Hypo <82 mmHg · low BGL <4.0 mmol/L','ROSC retains the patient thresholds');
    await tap('#fieldNav [data-pane="calc"]');
    assert.ok(!await visible('#fieldPatientControls'));
    page.once('dialog',d=>d.dismiss());await tap('#newPtTop');
    assert.equal(await page.inputValue('#ageIn'),'6');
    page.once('dialog',d=>d.accept());await tap('#newPtTop');
    assert.equal(await page.inputValue('#ageIn'),'');
    assert.ok(await visible('#ageIn'));
    assert.deepEqual(errors,[]);
    console.log('PASS entry, summary, reset, Critical colors, ETT, arrest jumps, details and validation');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
