// Local manual shock sequence and optional references. TEST_WEBKIT=1 runs both engines.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const url=process.env.DETAILS_TEST_URL||pathToFileURL(path.resolve(__dirname,'../index.html')).href;

async function run(engine){
  const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(url,{timeout:30000});
    await page.evaluate(()=>switchPane('critical'));
    const toggle=page.locator('#critDetails'),shocks=page.locator('#crit-treatment .local');
    const choose=(age,weight,id='arrest')=>page.evaluate(([age,weight,id])=>{
      S.ageVal=age;S.wtVal=weight;recompute();selectCriticalPath(id);
    },[age,weight,id]);
    assert.equal(await toggle.isVisible(),false);
    for(const [age,weight] of [[null,80],[0,3],[7,20],[7.99,25],[28,2]]){
      await choose(age,weight);
      assert.equal(await shocks.count(),0,'No local sequence for '+age+' y / '+weight+' kg');
      if(age===7)assert.deepEqual(await page.locator('#crit-treatment .row').first().locator('.rsv>.num').allTextContents(),['40 J','80 J']);
    }
    for(const [age,weight] of [[8,28],[8,null],[17,60],[28,80]]){
      await choose(age,weight);
      assert.equal(await toggle.innerText(),'Show Details');
      assert.equal(await shocks.locator('.badge').innerText().then(v=>v.toLowerCase()),'local');
      assert.match(await shocks.innerText(),/ZOLL X Series Advanced · ≥8 y/);
      assert.deepEqual(await shocks.locator('.rlL').allTextContents(),['Shock 1','Shock 2','Shock 3']);
      assert.deepEqual(await shocks.locator('.rlD').allTextContents(),['120 J','150 J','200 J']);
      assert.equal(await shocks.locator('.care-stats dd').innerText(),'2 min');
      assert.match(await page.evaluate(()=>drugCalcs(S.pt).arrest[0].dose),/RBHP/,'General PCS calculation remains independent of device settings');
    }
    const detailLink=shocks.locator('[data-source="PCS"][data-page="102"]');
    assert.equal(await detailLink.isVisible(),false);
    await toggle.tap();
    assert.equal(await toggle.innerText(),'Hide Details');
    assert.equal(await detailLink.isVisible(),true);
    await choose(28,80,'seizure');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('#crit-treatment .care-guide .source-page').first().isVisible(),true);
    await toggle.tap();
    await choose(6,20,'tachy');
    assert.match(await page.locator('#critContent').innerText(),/MANDATORY BHP PATCH/);
    assert.equal(await shocks.count(),0);
    assert.equal(await page.locator('#crit-electrical .row').count(),2);
    // Critical analgesia: verify the banner and individual cards independently.
    for(const [age,weight,patchCount] of [[0,4,0],[1,10,3],[6,null,3],[11,35,3],[12,40,1],[17,55,1],[18,70,0],[null,25,0]]){
      await choose(age,weight,'pain');
      const banner=page.locator('#critContent .pain-patch');
      assert.equal(await banner.count(),patchCount?1:0);
      assert.equal(await page.locator('.pain-estimate').count(),weight==null?1:0);
      if(patchCount){
        assert.ok(await banner.isVisible());
        assert.equal(await banner.locator('strong').innerText(),patchCount===3?'morphine, fentaNYL or ketamine':'ketamine');
        assert.match(await banner.innerText(),/Mandatory BHP patch[\s\S]*Verify the pediatric dose/);
      }
      const rows=page.locator('#crit-treatment .care-row');
      assert.equal(await rows.locator('.pain-patch-badge').count(),patchCount);
      assert.equal(await rows.locator('.pain-sequence').count(),age>=1?3:0);
      for(const row of await rows.all()){
        const name=await row.locator('.rname').innerText();
        const affected=/^(FentaNYL|Morphine|Ketamine)/.test(name);
        assert.equal(await row.locator('.care-dose .pain-patch-badge').isVisible(),affected&&age<(/Ketamine/.test(name)?18:12));
        assert.equal(await row.locator('.care-guide .rsub .pain-sequence').isVisible(),affected);
      }
    }
    await choose(28,80,'rosc');
    const check=page.locator('.crit-check').first();
    await check.tap();await toggle.tap();await toggle.tap();
    assert.equal(await check.getAttribute('aria-pressed'),'true');

    const failures=await page.evaluate(()=>{
      const problems=[];
      for(const [age,weight] of [[6,20],[28,80]]){
        S.ageVal=age;S.wtVal=weight;recompute();
        for(const path of CRIT_PATHS){
          selectCriticalPath(path.id);
          const root=document.getElementById('critContent');
          const visible=el=>el.getClientRects().length>0;
          const core=[...root.querySelectorAll('.rdose,.rml,.rlD,.rlM,.rsv,.field-stock,.care-stats,.rrep,.rcond,.rcontra,.rsub,.care-pearls,.crit-alert,.crit-check')];
          const snapshot=()=>core.filter(visible).map(el=>el.textContent);
          const before=snapshot();
          if([...root.querySelectorAll('.source-page,.crit-band .rlink,.source-hint')].some(visible))problems.push([age,path.id,'page detail leaked']);
          if(path.id!=='arrest'&&root.querySelector('.row.local'))problems.push([age,path.id,'unrelated treatment']);
          document.getElementById('critDetails').click();
          if(JSON.stringify(before)!==JSON.stringify(snapshot()))problems.push([age,path.id,'clinical elements changed']);
          document.getElementById('critDetails').click();
        }
      }
      return problems;
    });
    assert.deepEqual(failures,[]);
    await choose(28,80);
    for(const [width,height] of [[320,568],[380,812],[390,844],[430,932],[844,390],[1049,1309]]){
      await page.setViewportSize({width,height});
      for(const large of [false,true])for(const day of [false,true]){
        const issues=await page.evaluate(([large,day])=>{
          applyLargeText(large,false);applyDaylight(day);
          const root=document.getElementById('critical'),button=document.getElementById('critDetails');
          const cells=[...root.querySelectorAll('.local .rlD,.local .rlL')];
          const problems=cells.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>'overflow '+el.innerText);
          if(root.scrollWidth>root.clientWidth+1)problems.push('screen overflow');
          if(button.getBoundingClientRect().height<44)problems.push('small button');
          for(const el of root.querySelectorAll('#critDisplay,#critClose,#criticalTitle')){
            const a=button.getBoundingClientRect(),b=el.getBoundingClientRect();
            if(b.width>2&&a.left<b.right&&a.right>b.left)problems.push('overlap '+el.id);
          }
          return problems;
        },[large,day]);
        assert.deepEqual(issues,[],JSON.stringify({width,height,large,day}));
      }
    }
    await toggle.tap();
    assert.equal(await page.evaluate(()=>readFieldProfile().criticalDetails),true);
    await page.reload({timeout:30000});
    await page.evaluate(()=>switchPane('critical'));
    await choose(8,28);
    assert.equal(await toggle.innerText(),'Hide Details','Device preference survives reload');
    await page.evaluate(()=>FIELD_UI.openDirective('arrest'));
    const home=page.locator('#homeDirectiveDetail'),manual=home.locator('.home-dose-list .row').first();
    for(const [age,weight] of [[25,90],[8,null],[8,28],[7,20],[0,4],[null,25]]){
      await page.evaluate(([age,weight])=>{S.ageVal=age;S.wtVal=weight;recompute();},[age,weight]);
      assert.equal(await home.locator('#defibCard').count(),0,'Only Critical has the Defib jump target');
      assert.equal(await home.locator('.local').count(),age>=8?1:0);
      if(age>=8){
        assert.match(await manual.innerText(),/ZOLL X Series Advanced · ≥8 y/);
        assert.match(await manual.innerText(),/Local protocol/);
        assert.deepEqual(await manual.locator('.rlD').allTextContents(),['120 J','150 J','200 J']);
        assert.equal(await manual.locator('.care-stats dd').innerText(),'2 min');
      }else if(age===7){
        assert.deepEqual(await manual.locator('.rsv>.num').allTextContents(),['40 J','80 J']);
      }else assert.equal(await home.locator('.home-dose-list').count(),0);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'Calculator and Critical local shock sequence, pediatric and unknown-age boundaries, Critical details, ROSC, preference, layout and large text.');
  }finally{await browser.close();}
}
(async()=>{await run(chromium);if(process.env.TEST_WEBKIT)await run(webkit)})().catch(e=>{console.error(e);process.exitCode=1});
