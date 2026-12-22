// Fictional encounters. Run from the repository with CHROME_PATH set if needed.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const baseline='5f66ffc1b26e63f9eb95ddddfa6a8762e9e0c546'; // 2026.12.18.2
function compareCalculations(){
  const engine=html=>vm.runInNewContext(
    html.slice(html.indexOf('const CONC ='),html.indexOf('// ============ APP STATE'))+
    '\n;({buildPatient,drugCalcs,airway,DIR,CONC})',{module:{exports:{}}});
const {withPcsDoseChanges}=require('./pcs-dose-fixture.cjs');
  const before=engine(withPcsDoseChanges(execFileSync('git',['show',baseline+':index.html'],{cwd:root,encoding:'utf8'})));
  const after=engine(fs.readFileSync(path.join(root,'index.html'),'utf8'));
  const results=(model,ageYears,weightKg)=>{
    const patient=model.buildPatient({ageYears,weightKg});
    return JSON.stringify([patient,model.drugCalcs(patient),model.airway(patient)]);
  };
  assert.equal(JSON.stringify([after.DIR,after.CONC]),JSON.stringify([before.DIR,before.CONC]));
  const patients=[[.5,7],[2,14],[2,14.5],[4,18],[4,20],[4,null],[8,40],[12,42],[17,70],[18,70],[29,90],[65,85],[null,22]];
  for(const args of patients)assert.equal(results(after,...args),results(before,...args),args.join('/'));
  console.log('PASS directive and stock data, patient, medication and airway outputs for '+patients.length+' cases vs 2026.12.18.2 with reviewed PCS corrections');
}
async function run(){
  compareCalculations();
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
      return ['index.html','field-ui.css','dilution.js','field-shell.js','field-home.js','icon.svg','manifest.webmanifest'].includes(file)
        ?route.fulfill({path:path.join(root,file)}):route.abort();
    });
    await page.goto('http://127.0.0.1:4137/');
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:54,bottom:34}});
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const click=async selector=>{await page.locator(selector).click();await settle();};
    const patient=async(age,weight)=>{
      if(!await page.isVisible('#ageIn'))await click('#fieldEditPatient');
      await page.fill('#ageIn',age);await page.fill('#wtIn',weight);await click('#patientDone');
    };
    const search=async text=>{await page.fill('#homeSearch',text);await settle();};
    const results=page.locator('#homeDirectiveList .home-directive-row');
    const select=id=>click('#homeDirectiveList [data-home-directive="'+id+'"]');
    const back=()=>click('[data-home-back]');
    const match=page.locator('#homeDirectiveDetail .home-match');
    const checkResults=async()=>{
      assert.equal(await page.inputValue('#homeSearch'),'ketamine');
      assert.deepEqual(await results.locator('.home-medication').allInnerTexts(),['Ketamine','Ketamine']);
      assert.deepEqual(await results.evaluateAll(list=>list.map(b=>b.dataset.homeDirective)),['analgesia','combative']);
    };
    const assertVisibleMatch=async()=>{
      assert.ok(await match.evaluate(card=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        const name=card.querySelector('.rname').getBoundingClientRect();
        return document.activeElement===card&&name.top>=rect('#ptbar').bottom-1&&name.top<rect('#fieldNav').top;
      }),'matched drug visible between pinned patient and bottom nav');
    };
    await search('ketamine');await checkResults();await select('analgesia');
    assert.match(await page.innerText('.home-match-status'),/age and weight/i);
    assert.equal(await match.count(),0);await back();await checkResults();
    await patient('28','');await select('combative');
    assert.match(await page.innerText('.home-match-status'),/Enter weight/i);
    assert.equal(await match.count(),0);await back();
    await patient('28','80');await select('combative');await assertVisibleMatch();
    assert.match(await match.innerText(),/Ketamine IM/);
    assert.ok(await page.isVisible('#homeDirectiveDetail .crit-alert.patch'));
    assert.ok(await match.locator('.rcontra').isVisible());await back();await checkResults();
    await search('versed');await select('psed');
    assert.match(await match.innerText(),/Midazolam/i);
    assert.match(await match.innerText(),/FentaNYL/i);await back();
    await search('ketamine');await patient('4','20');
    await select('combative');assert.equal(await match.count(),0);
    assert.match(await page.innerText('#homeDetailBody'),/≥18 y only/);await back();
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:width===320?700:844});
      await page.evaluate(large=>{applyLargeText(large);applyDaylight(!large);},width===320);
      await checkResults();await select('analgesia');await assertVisibleMatch();
      assert.match(await match.innerText(),/Ketamine/);
      assert.equal(await match.locator('.rline').count(),2);
      assert.ok(await page.locator('#homeDirectiveDetail .pain-patch').evaluate(el=>
        el.getBoundingClientRect().top>=document.querySelector('#ptbar').getBoundingClientRect().bottom-1));
      const iv=match.locator('.rline').first();
      assert.match(await iv.innerText(),/Small stock draw/);
      assert.doesNotMatch(await iv.innerText(),/Consider dilution|Dilution required/i);
      await back();await checkResults();
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.homeDirective),'analgesia');
    }
    await page.setViewportSize({width:320,height:568});
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:0}});
    await page.evaluate(()=>applyLargeText(true));
    await patient('4','');await select('analgesia');await assertVisibleMatch();
    assert.ok(await match.evaluate(card=>{
      const top=s=>card.querySelector(s).getBoundingClientRect().top;
      return top('.care-drug')<top('.pain-estimate')&&top('.pain-estimate')<top('.pain-patch')&&top('.pain-patch')<top('.rlines');
    }),'The estimate and BHP patch precede the first route');
    await back();
    await page.setViewportSize({width:320,height:700});
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:54,bottom:34}});
    await patient('4','20');
    await page.evaluate(()=>{
      applyLargeText(true);applyDaylight(false);
      document.getElementById('profileName').value='Fictional service';
      setConcentration('midazolam',{value:2});
      switchPane('tools');openTool('apgar');apgarTimerToggle();
    });
    await page.waitForTimeout(80);
    await click('#fieldNav [data-pane="calc"]');await search('ketamine');await select('analgesia');
    await click('.home-match .diluted-dose summary');await click('.home-match .confirm-dilution');
    assert.match(await match.locator('output').innerText(),/5 mg · 1 mL/);
    await click('#fieldNav [data-pane="critical"]');
    await page.evaluate(()=>selectCriticalPath('rosc'));await settle();
    const checkRosc=async()=>{
      const control=page.locator('.crit-check').first();
      await control.evaluate(el=>{
        const header=document.querySelector('.crit-sticky').getBoundingClientRect();
        document.getElementById('critical').scrollBy(0,el.getBoundingClientRect().top-header.bottom-10);
      });
      await control.click();await settle();
    };
    await checkRosc();
    const reset=async approve=>{
      let count=0;
      page.once('dialog',async d=>{count++;assert.match(d.message(),/Start a new patient/);await(approve?d.accept():d.dismiss());});
      await click('#critNewPatient');assert.equal(count,1);
    };
    const encounter=()=>page.evaluate(()=>({
      pt:S.pt,tool:S.tool,elapsed:apElapsedMs,scenario:critScenario,checks:roscChecklistState,
      verified:document.querySelector('.home-match .confirm-dilution')?.checked,
      result:document.querySelector('.home-match output')?.textContent,profile:readFieldProfile()
    }));
    const before=await encounter();
    assert.ok(before.elapsed>0&&before.verified&&Object.values(before.checks).includes(true));
    assert.ok(await page.locator('#critNewPatient').evaluate(el=>{
      const b=el.getBoundingClientRect(),edit=document.querySelector('#critPt .crit-edit').getBoundingClientRect();
      return b.top>=54&&b.height>=44&&b.width>=44&&b.left>=edit.right&&b.right<=innerWidth&&
        el.scrollWidth<=el.clientWidth&&document.querySelector('#critical').scrollWidth<=innerWidth;
    }));
    await reset(false);assert.deepEqual(await encounter(),before);
    assert.equal(await page.locator('.crit-check[aria-pressed=true]').count(),1);
    await reset(true);
    assert.ok(await page.isVisible('#ageIn'));
    assert.equal(await page.inputValue('#ageIn'),'');assert.equal(await page.inputValue('#wtIn'),'');
    const after=await encounter();
    assert.equal(after.elapsed,0);assert.equal(after.tool,null);assert.equal(after.scenario,null);
    assert.deepEqual(after.checks,{});assert.deepEqual(after.profile,before.profile);
    assert.equal(await page.locator('#homeDirectiveDetail .row,#results .row,#critContent .row,.confirm-dilution').count(),0);
    assert.ok(await page.evaluate(()=>apInt==null&&apT0==null&&!hasToolInputs()&&CONC.midazolam.v===2&&
      !document.body.classList.contains('daylight')&&document.body.classList.contains('large-text')));
    await click('#fieldNav [data-pane="critical"]');await page.evaluate(()=>selectCriticalPath('rosc'));
    assert.equal(await page.locator('.crit-check[aria-pressed=true]').count(),0);
    await checkRosc();await reset(false);await reset(true);
    await patient('4','20');await search('ketamine');await select('analgesia');
    assert.equal(await match.locator('.confirm-dilution').isChecked(),false);
    assert.equal(await match.locator('output').textContent(),'');
    assert.deepEqual(errors,[]);
    console.log('PASS medication search, missing inputs, routes, patch, search return, narrow viewports and Critical cancel/reset with ROSC and timer');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
