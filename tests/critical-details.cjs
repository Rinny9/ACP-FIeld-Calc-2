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
    // Medical arrest has one overview before the first shock and one TOR destination.
    const overview=page.locator('#critContent .arrest-overview');
    const tor=page.locator('#medicalTor'),jump=page.locator('#defibStart [data-jump="medicalTor"]');
    for(const [age,weight] of [[null,80],[0,3],[28,2]]){
      await choose(age,weight);
      assert.equal(await overview.count(),0);
      assert.equal(await tor.count(),0);
      assert.equal(await jump.count(),0);
    }
    for(const [age,weight] of [[1/365.25,4],[29/365.25,4],[1,10],[4,18],[5,20],[7.99,30],[8,24.9],[8,25],[9,23],[13,42],[15,55],[16,56],[17,60],[18,75],[28,80]]){
      await choose(age,weight);
      assert.equal(await overview.count(),1);
      assert.equal(await page.locator('#critContent .care-pearls').count(),0);
      assert.ok(await overview.evaluate(el=>!!(el.compareDocumentPosition(document.getElementById('defibCard'))&Node.DOCUMENT_POSITION_FOLLOWING)));
      assert.deepEqual(await overview.locator('small').allTextContents(),['Rhythm','Epi','Amio','Vent rate']);
      assert.deepEqual(await overview.locator('.crit-target b').allTextContents(),['q2 min','q4 min','q4 min',age>=18?'10/min':'20/min']);
      assert.equal(await overview.locator('.crit-target').nth(2).locator('span').innerText(),'max 2 doses');
      assert.match(await overview.locator('p').innerText(),/VF\/pVT if not using lidocaine/);
      assert.equal(await overview.locator('dt').filter({hasText:'Refractory VF/pVT'}).count(),age>=18?1:0);
      const pearls=await overview.locator('.arrest-pearls').textContent();
      if(age<18){
        const section=overview.locator('.bls-guide');
        assert.doesNotMatch(pearls,/Pregnancy|3:1|2-minute cycles/);
        assert.match(pearls,/CPR without an advanced airway/);
        assert.deepEqual(await section.locator('.bls-ratios strong').allTextContents(),['30:2','15:2','100–120/min']);
        assert.match(pearls,age<1?/Infant BLS/:/From puberty, use adult BLS/);
        assert.match(pearls,age<1?/≈ 4 cm/:/≈ 5 cm/);
        if(age<1)assert.doesNotMatch(pearls,/one or two hands|≈ 5 cm/);
        assert.match(pearls,/asynchronous breaths.*20\/min/);
        assert.match(pearls,/HR <60\/min/);
        assert.match(pearls,/poor perfusion persists despite effective ventilation with oxygen/);
        assert.match(pearls,/20–30 breaths\/min/);
        assert.match(pearls,/one breath every 2–3 seconds/);
        assert.match(pearls,/Reversible cause/);
        assert.match(pearls,/Vascular access/);
        assert.match(pearls,/under 8 years OR under 25 kg/);
        assert.equal(await section.locator('.bls-pads strong').textContent(),
          age<8||weight<25?'Pediatric pads':'Check device labelling');
        assert.doesNotMatch(pearls,/Medical arrest · manual defibrillation|2 J\/kg|4 J\/kg|RBHP or manufacturer energy settings/i);
        assert.equal(await section.locator('.bls-shock').count(),0);
        assert.equal(await overview.locator('.bls-pads + div dt').textContent(),'Rescue breathing · pulse present');
        assert.equal(await page.locator('#crit-treatment #defibCard').count(),1,'Keep the full defibrillation card');
      }else{
        assert.equal(await overview.locator('.bls-guide,.bls-sources').count(),0);
        assert.match(pearls,/2-minute cycles/);
        assert.match(pearls,/Pregnancy ≥20 weeks/);
        assert.doesNotMatch(pearls,/15:2/);
      }
      assert.equal(await tor.count(),age>=16?1:0);
      assert.equal(await jump.count(),age>=16?1:0);
      const epi=page.locator('#crit-treatment .care-row').filter({has:page.locator('.rname',{hasText:/^EPINEPHrine/})});
      assert.equal(await epi.count(),2);
      for(const card of await epi.all()){
        assert.ok(await card.locator('.rcontra').isVisible());
        assert.equal(await card.locator('.rcontra li').innerText(),'Allergy or sensitivity to EPINEPHrine');
        assert.equal(await card.locator('[data-source="PCS"][data-page="102"]').count(),1);
      }
    }
    await choose(4,null);
    const summary=overview.locator('.arrest-pearls>summary');
    await summary.tap();
    const sources=overview.locator('.bls-sources');
    assert.ok(await sources.isVisible());
    assert.equal(await sources.locator('a:visible').count(),0);
    await sources.locator('summary').tap();
    assert.equal(await sources.locator('a:visible').count(),6);
    assert.match(await sources.locator('a').first().getAttribute('href'),/#page=111$/);
    assert.match(await sources.locator('a').nth(1).getAttribute('href'),/#page=46$/);
    assert.equal(await sources.locator('a[target="_blank"][rel~="noopener"]').count(),6);
    for(const [age,weight,label] of [[4,null,'Pediatric pads'],[8,null,'Verify weight and label'],[13,null,'Verify weight and label']]){
      await choose(age,weight);
      assert.equal(await overview.locator('.bls-pads strong').textContent(),label);
    }
    for(const width of [320,390,430,844]){
      await page.setViewportSize({width,height:width===844?390:844});
      for(const large of [false,true])for(const day of [false,true]){
        const problems=await page.evaluate(([large,day])=>{
          applyLargeText(large,false);applyDaylight(day);
          const root=document.querySelector('#critContent .arrest-pearls');
          root.open=true;root.querySelector('.bls-sources').open=true;
          return [...root.querySelectorAll('dd,dt,strong,span,summary,a')].filter(el=>
            el.scrollWidth>el.clientWidth+1||el.matches('a,summary')&&el.getBoundingClientRect().height<44
          ).map(el=>el.textContent);
        },[large,day]);
        assert.deepEqual(problems,[],JSON.stringify({width,large,day}));
      }
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{applyLargeText(false,false);applyDaylight(false);});
    if(await overview.locator('dl').isVisible())await summary.tap();
    await page.waitForFunction(()=>cardDetailsOpen['priorities-arrest']===false);
    await choose(28,80);
    assert.ok(await summary.isVisible());
    assert.equal(await overview.locator('dl').isVisible(),false);
    await summary.tap();
    assert.ok(await overview.locator('dl').isVisible());
    assert.deepEqual(await overview.locator('dt').allTextContents(),['CPR','Refractory VF/pVT','Early transport','Vascular access']);
    assert.match(await overview.locator('dl').innerText(),/3 DSED\/VCD \+ 3 epi if still VF\/pVT/);
    await summary.tap();
    await jump.tap();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'medicalTor');
    assert.ok(await tor.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.crit-sticky').getBoundingClientRect().bottom));
    assert.equal(await tor.locator('.badge.patch.bhp-patch-badge').textContent(),'BHP patch required');
    const checkTorBorder=async root=>{
      const panel=root.locator('.care-dose:has(.bhp-patch-badge)');
      assert.equal(await panel.count(),1);
      assert.deepEqual(await panel.locator('.care-guide>b,.care-guide>div>b').allTextContents(),
        ['Conditions','Contraindications','Patch to consider TOR']);
      assert.ok(await panel.evaluate(el=>{
        const outer=el.getBoundingClientRect(),guide=el.querySelector('.care-guide'),inner=guide.getBoundingClientRect();
        return getComputedStyle(el).borderTopWidth==='2px'&&inner.top>outer.top&&inner.bottom<outer.bottom&&
          inner.left>=outer.left&&inner.right<=outer.right&&getComputedStyle(guide).borderBottomWidth==='0px';
      }),'The BHP border surrounds all TOR content');
    };
    await checkTorBorder(tor);
    assert.deepEqual(await tor.locator('.rcontra li').allTextContents(),[
      'Pregnancy presumed to be ≥20 weeks gestation','Suspected hypothermia','Airway obstruction','Non-opioid drug overdose/toxicology'
    ]);
    assert.equal(await tor.locator('.rcond li').count(),4);
    assert.match(await tor.locator('.rsub').innerText(),/BHP may decline TOR/);
    await page.tap('#criticalJumps [data-jump="defibStart"]');
    const detailLink=shocks.locator('[data-source="PCS"][data-page="102"]');
    assert.equal(await detailLink.isVisible(),false);
    await toggle.tap();
    assert.equal(await toggle.innerText(),'Hide Details');
    assert.equal(await detailLink.isVisible(),true);
    await choose(28,80,'seizure');
    assert.equal(await page.locator('#medicalTor,.arrest-overview').count(),0);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('#crit-treatment .care-guide .source-page').first().isVisible(),true);
    await toggle.tap();
    await choose(6,20,'tachy');
    assert.match(await page.locator('#critContent').innerText(),/MANDATORY BHP PATCH/);
    assert.equal(await shocks.count(),0);
    assert.equal(await page.locator('#crit-electrical .row').count(),2);
    // Reference values follow the current patient and route, with Details off.
    const treatment=page.locator('#crit-treatment');
    const named=name=>treatment.locator('.care-row').filter({has:page.locator('.rname',{hasText:name})});
    for(const [age,weight] of [[4,18],[12,45],[28,80]]){
      await choose(age,weight);
      const pediatric=age<12;
      assert.deepEqual(await page.locator('#defibCard .dose-reference').allTextContents(),age<8?['2 J/kg','4 J/kg']:[]);
      assert.deepEqual(await named(/Amiodarone.*\(VF\/pVT\)/).locator('.dose-reference').allTextContents(),
        pediatric?['5 mg/kg · max 300 mg','5 mg/kg · max 150 mg']:[]);
      const lido=named(/Lidocaine.*\(if not amiodarone\)/);
      assert.deepEqual(await lido.locator('.rsv .dose-reference').allTextContents(),pediatric?['1 mg/kg','1 mg/kg']:['1.5 mg/kg','0.75 mg/kg']);
      assert.deepEqual(await lido.locator('.field-ett-route .dose-reference').allTextContents(),pediatric?['2 mg/kg','2 mg/kg']:['3 mg/kg','1.5 mg/kg']);
      assert.equal(await named('NaCl bolus').locator('.critical-formula b').innerText(),'20 mL/kg');
    }
    // PCS 5.4 p.104. The same bounded dose must drive both dose and draw.
    for(const [age,weight,amount] of [[1/365.25,4,'0.5'],[0.1,4.9,'0.5'],[0.1,5,'0.5'],[0.1,6,'0.6'],[4,20,'2'],[11,40,'2']]){
      await choose(age,weight);
      const ett=named('EPINEPHrine ETT');
      assert.equal(await ett.locator('.rdose').innerText(),amount+' mg');
      assert.ok((await ett.locator('.rml').innerText()).includes(amount+' mL of 1:1,000'));
      assert.equal((await ett.innerText()).includes('Minimum applied'),weight<5);
      assert.match(await ett.innerText(),/min 0\.5 mg/);
      assert.equal(await ett.locator('.dose-review').count(),0);
      if(weight===4)assert.equal(await named('EPINEPHrine IV/IO').locator('.rdose').innerText(),'0.05 mg');
    }
    await choose(12,40);
    assert.equal(await named('EPINEPHrine ETT').locator('.rdose').innerText(),'2 mg');
    assert.equal(await named('EPINEPHrine ETT').locator('.rml').count(),0);
    await choose(0,4,'newborn');
    assert.equal(await named('EPINEPHrine ETT').locator('.rdose').innerText(),'0.3 mg');
    assert.match(await named('EPINEPHrine ETT').locator('.rml').innerText(),/3 mL of 1:10,000/);
    await choose(0.1,2,'adrenal');
    assert.equal(await treatment.locator('.dose-review').count(),0);
    assert.equal(await named('Hydrocortisone').locator('.rdose').innerText(),'10 mg');
    assert.doesNotMatch(await treatment.innerText(),/Calculator minimum/);
    assert.match(await treatment.locator('.card-details').textContent(),/Calculator minimum applied/);
    await choose(0.1,2.5,'adrenal');
    assert.doesNotMatch(await treatment.textContent(),/Calculator minimum applied/);
    await choose(6,20,'hypogly');
    assert.equal(await named('Dextrose D10W').locator('.critical-formula b').innerText(),'0.2 g/kg (2 mL/kg)');
    assert.equal(await named('Glucagon').locator('.dose-band b').innerText(),'<25 kg');
    await choose(5,20,'pain');
    assert.equal(await named('FentaNYL').locator('.critical-formula b').innerText(),'up to 1 mcg/kg');
    assert.equal(await named('Morphine').locator('.critical-formula b').innerText(),'0.05–0.1 mg/kg');
    assert.deepEqual(await named('Ketamine').locator('.rlL .dose-reference').allTextContents(),['0.25 mg/kg','1 mg/kg']);
    await choose(28,80,'pain');
    assert.equal(await named('Morphine').locator('.critical-formula').count(),0);
    for(const [age,rate] of [[64,'18–64 y: 5 mg/kg'],[65,'≥65 y: 3 mg/kg']]){
      await choose(age,80,'combative');
      assert.equal(await named('Ketamine').locator('.critical-formula b').innerText(),rate);
    }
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
          const cells=[...root.querySelectorAll('.local .rlD,.local .rlL,.arrest-overview .crit-target,.arrest-pearls summary,#medicalTor .care-guide')];
          const problems=cells.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>'overflow '+el.innerText);
          if(root.scrollWidth>root.clientWidth+1)problems.push('screen overflow');
          const grid=root.querySelector('.arrest-overview .crit-targets');
          const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
          if(columns!==(innerWidth<360||large&&innerWidth<=460?2:4))problems.push('reminder columns '+columns);
          if(root.querySelector('.arrest-pearls summary').getBoundingClientRect().height<44)problems.push('small pearl toggle');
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
      assert.equal(await home.locator('.bhp-patch-badge').count(),age>=16?1:0);
      if(age>=16)await checkTorBorder(home);
      if(age>=7){
        assert.equal(await home.locator('.arrest-pearls').count(),1);
        assert.equal(await home.locator('.bls-guide,.bls-sources').count(),0,'New notes are Critical only');
        assert.equal(await home.locator('.rcontra li',{hasText:'Allergy or sensitivity to EPINEPHrine'}).count(),3,'All three routes, including with an age-based weight estimate');
      }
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
    await page.evaluate(()=>{S.ageVal=0.1;S.wtVal=4;recompute();FIELD_UI.openDirective('arrest')});
    const ettHome=home.locator('.care-row').filter({hasText:'EPINEPHrine ETT'});
    assert.equal(await ettHome.locator('.rdose').innerText(),'0.5 mg');
    assert.match(await ettHome.locator('.rml').innerText(),/0\.5 mL of 1:1,000/);
    for(const weight of [24.9,25,49.9,50,80,null]){
      await page.evaluate(w=>{S.ageVal=28;S.wtVal=w;recompute();FIELD_UI.openDirective('nausea')},weight);
      const dim=home.locator('.care-row').filter({hasText:'DimenhyDRINATE'});
      assert.equal(await home.locator('.dose-review').count(),0);
      if(weight==null)assert.match(await dim.innerText(),/25 mg or 50 mg IV\/IM/);
      else if(weight<25)assert.equal(await dim.count(),0);
      else{
        assert.equal(await dim.locator('.rdose').innerText(),weight<50?'25 mg':'25 mg or 50 mg');
        assert.equal(await dim.locator('.rname .med-route').innerText(),'IV/IM');
      }
    }
    const refs=await page.evaluate(()=>{
      const block=id=>{
        const root=document.createElement('div');
        root.innerHTML=directiveSectionsHTML(DIR.find(d=>d.id===id));
        return root.querySelector('.dir-treatment-list').textContent;
      };
      const chart=id=>{
        const b=PEDS54.find(b=>b.id===id);
        return pedRow(b.meds.find(m=>m.d==='EPINEPHrine'&&m.r==='ETT'),b);
      };
      return [block('arrest'),block('nausea'),chart('b3_5'),chart('b2_5')];
    });
    assert.match(refs[0],/min 0\.5 mg, max 2 mg/);
    assert.match(refs[1],/25 mg or 50 mg/);
    for(const html of refs.slice(2))assert.match(html,/ett-chart-note.*0\.5 mg/);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'Calculator and Critical local shock sequence, pediatric and unknown-age boundaries, Critical details, ROSC, preference, layout and large text.');
  }finally{await browser.close();}
}
(async()=>{await run(chromium);if(process.env.TEST_WEBKIT)await run(webkit)})().catch(e=>{console.error(e);process.exitCode=1});
