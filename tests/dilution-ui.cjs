// Exercise the real production cards, then simulate approval in memory in an
// isolated browser. No test mode, override or recipe is shipped in the app.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');

const {scope,cases}=require('./dilution.cjs');
const url='http://127.0.0.1:4137/';
const warning='Small administration volume — verify preparation method.';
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
        assert.match(await card.locator('.rline').last().innerText(),/Do not dilute with saline/);
        assert.equal(await page.locator(region+' .ketamine-review').count(),0);
        assert.equal(await iv.locator('.route-restriction').count(),0);
        assert.equal(await iv.locator('.dilution-plan').count(),+simulated,region);
        if(!simulated){
          assert.ok((await iv.innerText()).includes(warning));
          assert.doesNotMatch(await page.locator('body').textContent(),/Prepare Dilution|SIMULATION ONLY|syringe-to-syringe/);
        }
      }
      const card=ketamine('#homeDirectiveDetail'),iv=card.locator('.rline').first();
      const plan=iv.locator('.dilution-plan');
      for(const [weight,dose,draw,volume] of cases){
        await patient(2,weight);
        assert.ok((await iv.innerText()).includes(dose+' mg'));
        assert.ok((await iv.innerText()).includes(draw+' mL'));
        assert.match(await iv.innerText(),weight<20?/Small (?:administration )?volume/:/Consider dilution/);
        if(simulated){
          assert.ok(!(await iv.locator('.dilution-final').isVisible()));
          await plan.locator(':scope > summary').click();
          assert.ok((await iv.locator('.dilution-final').innerText()).includes(dose+' mg · '+volume.toFixed(2)+' mL'));
        }
      }
      await patient(2,14);
      if(simulated){
        await plan.locator(':scope > summary').click();
        const text=await plan.innerText();
        for(const line of ['Mandatory BHP patch','14 kg × 0.25 mg/kg','max 10 mg','50 mg/mL','10 mL syringe',
          '9 mL of normal saline','5 mg/mL','separate 1 mL syringe','0.70 mL','q15 min','max 2 doses',
          'Preparation syringe contains 50 mg. Do not administer the entire preparation syringe.',
          'IV tubing dead space','wastage','aseptic technique'])assert.ok(text.includes(line),line);
        await plan.locator('.dilution-source summary').click();assert.match(await plan.innerText(),/SIMULATION ONLY/);
      }
      for(const width of [320,390,430])for(const light of [false,true]){
        await page.setViewportSize({width,height:844});
        await page.evaluate(light=>{document.body.classList.toggle('daylight',light);document.body.classList.toggle('large-text',innerWidth===320);},light);
        const problems=await iv.evaluate(el=>[el,...el.querySelectorAll('.dilution, .dilution *')].filter(node=>{
          const box=node.getBoundingClientRect();
          return box.height&&(box.left<0||box.right>innerWidth+1||node.scrollWidth>node.clientWidth+2||
            node.matches('summary,label')&&box.height<44);
        }).map(n=>n.outerHTML.slice(0,90)));
        assert.deepEqual(problems,[],JSON.stringify({simulated,width,light}));
        if(process.env.SCREENSHOT_DIR&&width===390&&!light)await iv.screenshot({path:path.join(process.env.SCREENSHOT_DIR,simulated?'simulation-only.png':'warning.png')});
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
        assert.equal(await iv.locator('.dilution-plan').count(),+simulated);
        if(!simulated)assert.equal(await iv.locator('.dilution-info').isVisible(),expanded);
      }
      await patient(2,16);
      assert.equal(await checks.first().isChecked(),false);
      assert.equal(await iv.locator('details[open]').count(),0);
      await iv.locator('.dilution-rights summary').click();await checks.first().check();
      await stock(25);assert.equal(await checks.first().isChecked(),false);
      assert.match(await iv.innerText(),/0\.16 mL/);assert.ok((await iv.innerText()).includes(warning));
      assert.equal(await plan.count(),0);
      await stock(50);
      for(const kg of [4,8]){
        await patient(1,kg);
        const nasal=card.locator('.rline').last();
        assert.match(await nasal.innerText(),/Do not dilute with saline/);
        assert.match(await nasal.innerText(),/Small volume · Verify measuring precision/);
        assert.doesNotMatch(await nasal.textContent(),/Consider dilution|Prepare Dilution|two-syringe proposal/);
        assert.equal(await nasal.locator('.dilution-plan').count(),0);
      }
      await patient(2,14.5);
      assert.equal(await plan.count(),0);assert.match(await iv.innerText(),/Verify the exact dose/);
      await patient(2,40);assert.equal(await iv.locator('.dilution').count(),0);
      await patient(2,'');assert.match(await iv.innerText(),/0\.07 mL/,'uses existing estimated weight');
      await patient(2,0);assert.equal(await card.count(),0);
      await patient(.5,8);assert.equal(await card.count(),0);
      await patient(18,50);assert.equal(await card.count(),0);
      const adult=page.locator('#homeDirectiveDetail .row').filter({hasText:'Ketamine — analgesia'});
      assert.match(await adult.locator('.rline').last().innerText(),/Do not dilute with saline/);
      await page.evaluate(()=>switchPane('dir'));
      await page.fill('#dirSearch','two-syringe');
      const note=page.locator('#directive-analgesia .ketamine-review');
      assert.equal(await page.locator('.ketamine-review').count(),1);
      assert.match(await note.locator('summary').innerText(),/Unverified · Education only/);
      await note.locator('summary').click();
      assert.match(await note.locator('.review-stop').innerText(),/Do not use this proposal/);
      assert.match(await note.innerText(),/adult alternative.*conflicting concentration/);
      assert.match(await note.locator('blockquote').innerText(),/Several alternative preparation methods were taught in the 2024 ACE/);
      assert.doesNotMatch(await note.textContent(),/\d+\s*(?:mg|mL|cc)|Prepare Dilution/);
      for(const width of [320,393,430]){
        await page.setViewportSize({width,height:844});
        await page.evaluate(()=>document.body.classList.toggle('large-text',innerWidth===320));
        assert.ok(await note.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth));
      }
      await patient(.1,2);
      await page.evaluate(()=>{switchPane('critical');selectCriticalPath('allergy');});
      const epi=page.locator('#crit-treatment .row').filter({hasText:'EPINEPHrine IM'});
      assert.match(await epi.innerText(),/Verify dose/);assert.doesNotMatch(await epi.innerText(),/\b0 mg\b/);
      await page.evaluate(()=>selectCriticalPath('arrest'));
      assert.equal(await page.locator('#crit-treatment .row').filter({hasText:'Lidocaine (if not amiodarone)'}).locator('.rsv .dilution').count(),2);
      assert.deepEqual(errors,[]);
      console.log('PASS '+(simulated?'test-only preparation':'production warnings')+' across Calculator, Critical, search, both themes, mobile and patient/stock edits');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
