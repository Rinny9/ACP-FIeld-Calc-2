// Exercise the real production cards, then simulate approval in memory in an
// isolated browser. No test mode, override or recipe is shipped in the app.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');

const {scope,cases}=require('./dilution.cjs');
const url='http://127.0.0.1:4137/';
const warning='Small stock draw · Verify measuring precision.';
const testScript=fs.readFileSync(path.resolve(__dirname,'../dilution.js'),'utf8')
  .replace("const deployment = {hospital:null, version:'5.4', recipes:[]};",'const deployment = '+JSON.stringify(scope)+';');
assert.ok(testScript.includes('SIMULATION ONLY'));
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try{
    for(const simulated of [false,true]){
      const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
      page.setDefaultTimeout(6000);
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
        if(!['index.html','field-ui.css','dilution.js','field-shell.js','field-home.js','icon.svg','manifest.webmanifest'].includes(file))return route.abort();
        if(simulated&&file==='dilution.js')return route.fulfill({body:testScript,contentType:'text/javascript'});
        return route.fulfill({path:path.resolve(__dirname,'..',file)});
      });
      await page.goto(url);
      const cdp=await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}});
      await page.fill('#ageIn','2');await page.fill('#wtIn','14');
      const patient=(age,weight)=>page.evaluate(([a,w])=>{
        for(const [id,v] of [['ageIn',a],['wtIn',w]]){
          const field=document.getElementById(id);field.value=v;field.dispatchEvent(new Event('input',{bubbles:true}));
        }
      },[age,weight]);
      const stock=value=>page.evaluate(v=>setConcentration('ketamine',{value:v}),value);
      const home=()=>page.evaluate(()=>FIELD_UI.openDirective('analgesia'));
      const ketamine=region=>page.locator(region+' .row').filter({hasText:'Ketamine (1–17 y)'});
      for(const region of ['#results','#crit-treatment','#homeDirectiveDetail']){
        if(region==='#results')await page.evaluate(()=>{FIELD_UI.showAllCalculations();updateCalcSearch('Ketamine');});
        if(region==='#crit-treatment')await page.evaluate(()=>{switchPane('critical');selectCriticalPath('pain');});
        if(region==='#homeDirectiveDetail')await home();
        const card=ketamine(region),iv=card.locator('.rline').first();
        assert.equal(await card.count(),1,region);
        assert.match(await card.textContent(),/BHP/);
        assert.ok(await card.locator('.rcontra').isVisible());
        assert.match(await iv.innerText(),/3\.5 mg/);assert.match(await iv.innerText(),/0\.07 mL/);
        assert.doesNotMatch(await iv.textContent(),/0\.05 mL/);
        assert.equal(await iv.locator('.dilution-alert.urgent').count(),1);
        assert.equal(await iv.locator('.dilution-title').innerText(),'Smart Dilution Assistant');
        assert.equal(await card.locator('.rline').last().locator('.dilution').count(),0);
        assert.match(await card.locator('.rline').last().innerText(),/IV dilution calculation does not apply/);
        assert.equal(await page.locator(region+' .ketamine-review').count(),0);
        assert.equal(await iv.locator('.route-restriction').count(),0);
        const panel=iv.locator('.diluted-dose');
        assert.equal(await card.locator('.iv-slow-push').count(),0,region);
        assert.doesNotMatch(await card.textContent(),/IV slow push|No mini-bag/i);
        assert.equal(await iv.locator('.dilution-alert + .diluted-dose').count(),1,region);
        assert.equal(await panel.count(),1,region);
        assert.equal(await iv.locator('.draw-label').innerText(),'Stock volume · 50 mg/mL');
        assert.doesNotMatch(await iv.textContent(),/Consider dilution|Dilution required/i);
        if(!simulated)assert.equal(await panel.locator('.iv-prep').count(),0,'No local recipe promoted to verified status');
        await panel.locator('summary').click();
        assert.equal(await panel.locator('button,input:not([type=checkbox])').count(),0);
        assert.equal(await panel.locator('summary').innerText(),'IV dilution · 5 mg/mL only');
        const instruction=panel.locator('.iv-prep');
        assert.doesNotMatch(await panel.textContent(),/Check the ketamine stock strength|Mandatory BHP patch\. If the authorized dose or label differs/i);
        assert.equal(await panel.locator('.diluted-label + label .confirm-dilution').count(),1);
        if(simulated){
          assert.ok(await instruction.isVisible());
          assert.ok(await instruction.evaluate(el=>el.getBoundingClientRect().bottom<el.parentElement.querySelector('label').getBoundingClientRect().top));
          assert.match(await instruction.innerText(),/1 mL ketamine \(50 mg\/mL\) \+ 9 mL normal saline → 10 mL at 5 mg\/mL/);
          assert.match(await instruction.innerText(),/Do not administer the entire preparation syringe/);
        }else{
          const math=panel.locator('.ketamine-label-math');
          assert.ok(await math.isVisible());
          assert.deepEqual(await math.locator('.ketamine-prep-grid b').allTextContents(),['1 mL','9 mL']);
          assert.match(await math.innerText(),/Worked dilution math/);
          assert.match(await math.innerText(),/local method and BHP confirm/);
          assert.match(await math.innerText(),/0.9% NS if approved/);
          assert.match(await math.innerText(),/10 mL total/);
          assert.match(await math.innerText(),/50 mg total drug/);
          assert.match(await math.innerText(),/Do not administer the entire preparation syringe/);
          assert.match(await math.innerText(),/separate, accurately graduated administration syringe/);
          assert.equal(await panel.locator('.iv-prep').count(),0);
        }
        assert.match(await panel.innerText(),/Use only if the diluted label matches/);
        assert.match(await panel.innerText(),/5 mg\/mL · 50 mg in 10 mL total/);
        assert.match(await panel.locator('label').innerText(),/partner and the BHP/);
        assert.doesNotMatch(await panel.textContent(),/0\.7 mL|Total mg & mL|chart/i);
        const confirm=panel.locator('.confirm-dilution');
        assert.equal(await confirm.isChecked(),false);
        await confirm.evaluate(box=>{
          const delta=box.getBoundingClientRect().bottom-document.getElementById('fieldNav').getBoundingClientRect().top+24;
          (box.closest('#critical')||window).scrollBy(0,delta);
        });
        await confirm.check();
        assert.ok(await panel.locator('output').evaluate(out=>out.getBoundingClientRect().bottom<=document.getElementById('fieldNav').getBoundingClientRect().top),region);
        assert.match(await panel.locator('output').innerText(),/3\.5 mg · 0\.7 mL/);
        await confirm.uncheck();
        assert.equal(await panel.locator('output').textContent(),'');
        if(!simulated){
          assert.ok((await iv.innerText()).includes(warning));
          assert.doesNotMatch(await page.locator('body').textContent(),/SIMULATION ONLY/);
        }
      }
      const card=ketamine('#homeDirectiveDetail'),iv=card.locator('.rline').first();
      const panel=iv.locator('.diluted-dose'),confirm=panel.locator('.confirm-dilution'),out=panel.locator('output');
      async function reveal(){
        await panel.locator('summary').click();
        assert.equal(await confirm.isChecked(),false);
        assert.equal(await out.textContent(),'');
        await confirm.check();
      }
      for(const [weight,dose,draw,volume] of cases){
        await patient(2,weight);
        assert.ok((await iv.innerText()).includes(dose+' mg'));
        assert.ok((await iv.innerText()).includes(draw+' mL'));
        assert.ok((await iv.innerText()).includes(warning));
        assert.equal(await iv.locator('.dilution-alert.urgent').count(),Number(weight<20));
        assert.doesNotMatch(await iv.textContent(),/Consider dilution|Dilution required/i);
        await reveal();
        assert.ok((await out.innerText()).includes('Diluted IV volume · 5 mg/mL'));
        assert.equal(await out.locator('b').innerText(),dose+' mg · '+volume+' mL');
      }
      await patient(6,22);
      assert.match(await iv.innerText(),/0\.11 mL/);
      assert.equal(await iv.locator('.dilution-alert + .diluted-dose').count(),1);
      assert.equal(await out.textContent(),'');
      await reveal();
      assert.match(await out.innerText(),/5\.5 mg · 1\.1 mL/);
      assert.match(await out.innerText(),/1 mL syringe is too small/);
      await patient(4,18);
      await reveal();
      assert.match(await out.innerText(),/4\.5 mg · 0\.9 mL/);
      assert.match(await out.innerText(),/only if its markings can measure the ordered volume/);
      await panel.locator('summary').click();
      await reveal();
      await patient(5,18);
      assert.equal(await confirm.isChecked(),false);
      assert.equal(await out.textContent(),'');
      await patient(4,18);
      await reveal();
      assert.match(await card.innerText(),/PATCH first/i);
      for(const width of [320,390,430])for(const light of [false,true]){
        await page.setViewportSize({width,height:844});
        await page.evaluate(light=>{document.body.classList.toggle('daylight',light);document.body.classList.toggle('large-text',innerWidth===320);},light);
        const problems=await iv.evaluate(el=>[el,...el.querySelectorAll('.dilution, .dilution *')].filter(node=>{
          const box=node.getBoundingClientRect();
          return box.height&&(box.left<0||box.right>innerWidth+1||node.scrollWidth>node.clientWidth+2||
            node.matches('summary,label,button,input:not([type=checkbox])')&&box.height<44);
        }).map(n=>n.outerHTML.slice(0,90)));
        assert.deepEqual(problems,[],JSON.stringify({simulated,width,light}));
        if(process.env.SCREENSHOT_DIR&&width===390&&!light)await panel.screenshot({path:path.join(process.env.SCREENSHOT_DIR,simulated?'simulation-only.png':'warning.png')});
      }
      const checks=iv.locator('.dilution-rights input');
      assert.equal(await checks.count(),5);
      await iv.locator('.dilution-rights summary').click();await checks.first().check();
      const disclosure=page.locator('#homeDetails');
      for(const expanded of [true,false]){
        await disclosure.click();
        assert.equal(await checks.first().isChecked(),true,'Changing detail level preserves the five rights');
        assert.ok(await iv.locator('.dilution-alert').isVisible());
        assert.ok(await page.locator('#homeDirectiveDetail .pain-patch').isVisible());
        assert.ok(await card.locator('.rcontra').isVisible());
        assert.match(await out.innerText(),/4\.5 mg · 0\.9 mL/);
        if(!simulated)assert.equal(await iv.locator('.dilution-info').isVisible(),expanded);
      }
      await confirm.uncheck();
      assert.equal(await checks.first().isChecked(),false);
      assert.equal(await out.textContent(),'');
      await confirm.check();
      await checks.first().check();
      await patient(2,16);
      assert.equal(await iv.locator('details[open]').count(),0);
      assert.equal(await checks.first().isChecked(),false);
      await reveal();
      await iv.locator('.dilution-rights summary').click();await checks.first().check();
      await stock(25);assert.equal(await checks.first().isChecked(),false);
      assert.match(await iv.innerText(),/0\.16 mL/);assert.ok((await iv.innerText()).includes(warning));
      assert.equal(await panel.count(),0);
      assert.equal(await iv.locator('.draw-label').innerText(),'Stock volume · 25 mg/mL');
      await stock(50);
      assert.equal(await confirm.isChecked(),false);
      assert.equal(await out.textContent(),'');
      for(const kg of [4,8]){
        await patient(1,kg);
        const nasal=card.locator('.rline').last();
        assert.match(await nasal.innerText(),/IV dilution calculation does not apply/);
        assert.match(await nasal.innerText(),/Small volume · Verify measuring precision/);
        assert.doesNotMatch(await nasal.textContent(),/Consider dilution|Prepare Dilution|two-syringe proposal/);
        assert.equal(await nasal.locator('.diluted-dose,.iv-slow-push').count(),0);
      }
      await patient(1,8);
      for(const region of ['#results','#crit-treatment','#homeDirectiveDetail']){
        if(region==='#results')await page.evaluate(()=>{FIELD_UI.showAllCalculations();updateCalcSearch('Fentanyl');});
        if(region==='#crit-treatment')await page.evaluate(()=>{switchPane('critical');selectCriticalPath('pain');});
        if(region==='#homeDirectiveDetail')await home();
        const fent=page.locator(region+' .care-row').filter({hasText:'FentaNYL IV/IN (1–17 y)'});
        const panel=fent.locator('.iv-drug-check');
        assert.equal(await panel.count(),1,region);
        await panel.locator('summary').click();
        assert.match(await panel.innerText(),/Does not apply to IN/);
        assert.match(await panel.innerText(),/Check the fentaNYL stock strength/);
        assert.match(await panel.innerText(),/actual dose in mcg/);
        assert.match(await panel.innerText(),/partner and the BHP/);
        assert.doesNotMatch(await panel.innerText(),/saline|ketamine|\d+ mg|\d+ mL/i);
        assert.equal(await fent.locator('.diluted-dose,.iv-slow-push,output').count(),0);
        await panel.locator('input').check();
        assert.equal(await fent.locator('.dilution-final').count(),0);
        await panel.locator('summary').click();
        await page.waitForFunction(()=>!document.querySelector('.iv-drug-check input:checked'));
      }
      const check=page.locator('#homeDirectiveDetail .iv-drug-check');
      await check.locator('summary').click();await check.locator('input').check();
      await patient(1,9);
      assert.equal(await check.locator('input').isChecked(),false);
      await patient(1,10);
      assert.equal(await check.count(),0,'0.20 mL is a standard draw');
      await patient(2,14.5);
      assert.equal(await iv.locator('.iv-slow-push').count(),0);
      assert.equal(await panel.count(),0);assert.match(await iv.innerText(),/Verify the exact dose/);
      await patient(2,40);assert.equal(await iv.locator('.dilution-alert').count(),0);
      assert.equal(await iv.locator('.iv-slow-push').count(),0);
      assert.equal(await iv.locator('.iv-prep').count(),0);
      await reveal();
      assert.match(await out.innerText(),/10 mg · 2 mL/);
      await patient(2,'');assert.match(await iv.innerText(),/0\.07 mL/,'uses existing estimated weight');
      assert.match(await panel.locator('.ketamine-estimate-note').textContent(),/Estimated weight in use/);
      await patient(2,0);assert.equal(await card.count(),0);
      await patient(.5,8);assert.equal(await card.count(),0);
      await patient(18,50);assert.equal(await card.count(),0);
      const adult=page.locator('#homeDirectiveDetail .row').filter({hasText:'Ketamine — analgesia'});
      assert.match(await adult.locator('.rline').last().innerText(),/IV dilution calculation does not apply/);
      assert.equal(await adult.locator('.diluted-dose,.iv-slow-push').count(),0);
      await page.evaluate(()=>switchPane('dir'));
      await page.fill('#dirSearch','ketamine');
      assert.doesNotMatch(await page.locator('body').textContent(),/two-syringe|2024 ACE|syringe-to-syringe/i);
      await patient(.1,2);
      await page.evaluate(()=>{switchPane('critical');selectCriticalPath('allergy');});
      const epi=page.locator('#crit-treatment .row').filter({hasText:'EPINEPHrine IM'});
      assert.match(await epi.innerText(),/Verify dose/);assert.doesNotMatch(await epi.innerText(),/\b0 mg\b/);
      await page.evaluate(()=>selectCriticalPath('arrest'));
      assert.equal(await page.locator('#crit-treatment .row').filter({hasText:/Lidocaine.*\(if not amiodarone\)/}).locator('.rsv .dilution').count(),2);
      assert.deepEqual(errors,[]);
      console.log('PASS '+(simulated?'test-only preparation':'production warnings')+' across Calculator, Critical, search, both themes, mobile and patient/stock edits');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
