// Run with Node + Playwright. TEST_WEBKIT=1 includes the phone layout engine.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,webkit}=require('playwright');
const url=process.env.CARD_TEST_URL||pathToFileURL(path.resolve(__dirname,'../index.html')).href;

function inspect(){
  const issues=[];
  const fail=(node,msg)=>issues.push(node.closest('.care-row')?.querySelector('.rname')?.textContent+' '+msg);
  for(const row of document.querySelectorAll('.care-row')){
    if(!row.getClientRects().length)continue;
    for(const el of row.querySelectorAll('.care-drug,.care-guide,.rmain,.rline,.rsv,.care-stats,.care-dose,.rlD,.rlM,.rml,.rdose,.dose-reference,.critical-formula,.dose-review')){
      if(!el.getClientRects().length)continue;
      if(el.scrollWidth>el.clientWidth+2)fail(el,'overflow '+el.className+' '+el.scrollWidth+'/'+el.clientWidth);
    }
    for(const amount of row.querySelectorAll('.dose-amount')){
      if(!amount.getClientRects().length)continue;
      const b=amount.getBoundingClientRect(),box=amount.closest('.care-dose,.care-guide').getBoundingClientRect();
      if(b.left<box.left-1||b.right>box.right+1||b.height>parseFloat(getComputedStyle(amount).fontSize)*2)fail(amount,'split or clipped '+amount.textContent);
    }
  }
  return [...new Set(issues)];
}
async function check(engine){
  const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    const page=await browser.newPage({viewport:{width:393,height:852},isMobile:engine===webkit});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);await page.waitForSelector('#ageIn');
    await page.fill('#ageIn','5');await page.fill('#wtIn','20');
    await page.evaluate(()=>switchPane('dir'));
    await page.fill('#dirSearch','seizure');
    await page.locator('#dirList .dcard[data-id=seizure] .dir-open-dose').click();
    const card=page.locator('#homeDirectiveDetail .care-row');
    async function seizure(row,showRefs){
      const lines=row.locator('.rline');
      assert.equal(await lines.count(),2);
      for(const [i,route,cap,dose,draw] of [[0,'IV/IO','5 mg','2 mg','0.4 mL'],[1,'IM/IN/buccal','10 mg','4 mg','0.8 mL']]){
        const line=lines.nth(i);
        assert.ok(await line.isVisible());
        assert.ok((await line.locator('.rlL').innerText()).startsWith(route));
        assert.equal(await line.locator('.care-cap').innerText(),'Single max '+cap);
        const rule=line.locator('.dose-reference');
        assert.ok(await rule.isVisible());
        assert.equal(await rule.innerText(),i?'0.2 mg/kg':'0.1 mg/kg');
        assert.ok((await line.locator('.rlD').innerText()).endsWith(dose));
        assert.ok((await line.locator('.rlM').innerText()).endsWith(draw));
      }
      assert.equal(await row.locator('.rlines button').count(),0);
      for(const sel of ['.rcond','.rcontra','.rsub','.care-pearls','.care-stats'])assert.ok(await row.locator(sel).first().isVisible(),sel);
      assert.equal(await row.locator('.rsrc [data-source=PCS]').first().isVisible(),showRefs);
      assert.match(await row.locator('.rsub').innerText(),/IO pre-arrest only/);
      assert.deepEqual(await row.locator('.care-stats dd').allTextContents(),['5 min','2']);
    }
    const details=page.locator('#homeDetails');
    assert.equal(await details.innerText(),'Show Details');
    assert.equal(await details.getAttribute('aria-expanded'),'false');
    assert.equal(await card.locator('.card-details').isVisible(),false);
    assert.equal(await card.locator('.rsrc [data-source=PCS]').first().isVisible(),false);
    for(const sel of ['.rcond','.rcontra','.rsub','.care-pearls','.care-stats','.field-stock'])assert.ok(await card.locator(sel).first().isVisible(),sel);
    await seizure(card,false);
    await details.click();
    await seizure(card,true);
    assert.equal(await details.innerText(),'Hide Details');
    assert.equal(await details.getAttribute('aria-expanded'),'true');
    assert.ok(await card.locator('.care-formula').isVisible());
    assert.match(await card.locator('.care-formula').innerText(),/20 kg/);
    assert.equal(await page.locator('#homeDirectiveDetail .care-jump,#homeDirectiveDetail .dcard').count(),0);
    assert.ok(await page.locator('#dirList .dcard[data-id=seizure] .dir-source a').count()>0);
    await page.evaluate(()=>{switchPane('critical');selectCriticalPath('seizure')});
    assert.equal(await page.locator('#crit-treatment .care-row .rsrc [data-source=PCS]').first().isVisible(),false);
    await seizure(page.locator('#crit-treatment .care-row'),false);
    await page.locator('#critDetails').click();
    await seizure(page.locator('#crit-treatment .care-row'),true);
    await page.evaluate(()=>FIELD_UI.openDirective('bronch'));
    const dex=page.locator('#homeDirectiveDetail .care-row').filter({hasText:'Dexamethasone'});
    assert.equal(await dex.locator('.rname .med-route').innerText(),'PO/IM/IV');
    assert.equal(await dex.locator('.critical-formula b').innerText(),'0.5 mg/kg');
    assert.equal(await dex.locator('.critical-formula').count(),1);
    await page.evaluate(()=>FIELD_UI.openDirective('opioid'));
    const nal=page.locator('#homeDirectiveDetail .care-row').filter({hasText:'Naloxone — opioid toxicity'});
    assert.deepEqual(await nal.locator('.rlL').allTextContents(),['IV/IO','IM','IN','SC'],'Fixed and titrated doses stay separate');
    const safety=await page.evaluate(()=>{
      const adult=drugCalcs(buildPatient({ageYears:28,weightKg:80}));
      const names=Object.values(adult).flat();
      const make=(n,d)=>treatmentRowsHTML([names.find(r=>r.name===n)],d);
      return [make('Ondansetron','Nausea / Vomiting'),make('Atropine — symptomatic bradycardia','Symptomatic Bradycardia'),make('Dextrose D10W','Hypoglycemia')];
    });
    for(const html of safety)assert.doesNotMatch(html,/care-pearls|Dilute 1:9|Pace at 80|legacy preparation/);
    // Both sedation drugs keep distinct vial strengths, limit text and draws.
    await page.evaluate(()=>{S.ageVal=28;S.wtVal=90;recompute();FIELD_UI.openDirective('psed');});
    async function sedation(region){
      const lines=page.locator(region+' .care-row').filter({hasText:'Procedural sedation (post-ETT / TCP)'}).locator('.rline');
      assert.equal(await lines.count(),2);
      for(const [i,drug,strength,dose,draw,schedule] of [
        [0,'FentaNYL','50 mcg/mL','25–75 mcg','0.5–1.5 mL','q5 min · max total 150 mcg'],
        [1,'Midazolam','5 mg/mL','up to 5 mg','up to 1 mL','max single 5 mg · q5 min · max total 10 mg']
      ]){
        const line=lines.nth(i);
        assert.ok((await line.locator('.rlL').innerText()).startsWith(drug+' IV/IO/CVAD/IN'));
        assert.equal(await line.locator('.route-stock').innerText(),strength);
        assert.deepEqual(await line.locator('.dose-reference').allTextContents(),i?['up to 0.1 mg/kg']:[]);
        assert.ok((await line.locator('.rlD').innerText()).endsWith(dose));
        assert.ok((await line.locator('.rlM').innerText()).endsWith(draw));
        assert.equal(await line.locator('.route-schedule').textContent(),schedule);
        assert.ok(await line.locator('.route-schedule').isVisible());
      }
      return lines;
    }
    await sedation('#homeDirectiveDetail');
    assert.ok(await card.locator('.rsrc a').first().isVisible());
    await details.click();
    await sedation('#homeDirectiveDetail');
    assert.ok(!(await card.locator('.rsrc a').first().isVisible()));
    assert.ok(await card.locator('.rcontra').isVisible());
    await page.evaluate(()=>{FIELD_UI.showAllCalculations();updateCalcSearch('Procedural sedation');});
    await sedation('#results');
    const allToggle=page.locator('#calcDetails');
    assert.equal(await allToggle.innerText(),'Show Details');
    await allToggle.click();
    assert.equal(await allToggle.innerText(),'Hide Details');
    assert.ok(await page.locator('#results .care-row .rsrc a').first().isVisible());
    await sedation('#results');
    await page.evaluate(()=>{switchPane('critical');selectCriticalPath('psed');});
    const procedural=await sedation('#crit-treatment');
    await page.evaluate(()=>{S.wtVal=35;recompute();});
    assert.match(await procedural.nth(1).innerText(),/up to 0\.7 mL/);
    await page.evaluate(()=>{setConcentration('fentanyl',{value:100});setConcentration('midazolam',{value:1});});
    assert.match(await procedural.nth(0).innerText(),/0\.25–0\.75 mL/);
    assert.match(await procedural.nth(1).innerText(),/up to 3\.5 mL/);
    await page.evaluate(()=>setConcentration('midazolam',{value:50}));
    assert.match(await procedural.nth(1).innerText(),/0\.07 mL/);
    assert.equal(await procedural.nth(1).locator('.dilution-alert.urgent').count(),1);
    assert.equal(await procedural.nth(0).locator('.dilution-alert').count(),0);
    await page.evaluate(()=>{setConcentration('fentanyl',{value:50});setConcentration('midazolam',{value:5});S.wtVal=null;recompute();});
    assert.equal(await procedural.count(),0,'No patient-specific draws without a weight');
    await page.evaluate(()=>{S.ageVal=17;S.wtVal=50;recompute();});
    assert.equal(await procedural.count(),0,'Adult-only eligibility preserved');
    await page.evaluate(()=>{S.ageVal=28;S.wtVal=90;recompute();FIELD_UI.openDirective('psed');});
    // Exercise all displayed groups, including large text and rounded draws.
    await page.evaluate(()=>{
      const wrap=document.createElement('div');wrap.id='testCards';wrap.style='max-width:768px;width:calc(100% - 34px);margin:auto';
      document.body.append(wrap);
      for(const [ageYears,weightKg] of [[5,11],[28,80],[28,99.5],[1,8.1]]){
        const grouped=Object.values(drugCalcs(buildPatient({ageYears,weightKg}))).flat();
        wrap.insertAdjacentHTML('beforeend',treatmentRowsHTML(grouped,''));
      }
    });
    for(const width of [320,375,393,430,768,1024]){
      await page.setViewportSize({width,height:852});
      for(const large of [false,true]){
        await page.evaluate(on=>{document.body.classList.toggle('large-text',on);applyDaylight(on)},large);
        const issues=await page.evaluate(inspect);assert.deepEqual(issues,[],width+'px '+(large?'large':'normal')+' '+issues.join(', '));
      }
    }
    await page.reload();
    await page.evaluate(()=>FIELD_UI.openDirective('psed'));
    assert.equal(await details.innerText(),'Hide Details','Calculator remembers the display preference');
    await details.click();
    assert.equal(await page.locator('#critDetails').getAttribute('aria-expanded'),'true','Critical preference remains independent');
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' treatment cards, clinical context, navigation and dose layout at 320–1024px.');
  }finally{await browser.close()}
}
(async()=>{await check(chromium);if(process.env.TEST_WEBKIT)await check(webkit)})().catch(e=>{console.error(e);process.exitCode=1});
