// Exercise real treatment cards with fictional patients on a narrow mobile viewport.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    page.setDefaultTimeout(4500);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
      return ['index.html','field-ui.css','dilution.js','field-shell.js','field-home.js','icon.svg','manifest.webmanifest'].includes(file)
        ?route.fulfill({path:path.resolve(__dirname,'..',file)}):route.abort();
    });
    await page.goto('http://127.0.0.1:4137/');
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:54,bottom:34}});
    const patient=async(age,weight)=>{
      if(!await page.isVisible('#ageIn'))await page.click('#fieldEditPatient');
      await page.fill('#ageIn',age);await page.fill('#wtIn',weight);await page.click('#patientDone');
    };
    const home=page.locator('#homeDirectiveDetail');
    const critical=page.locator('#crit-treatment');
    const openPain=()=>page.evaluate(()=>{switchPane('critical');selectCriticalPath('pain');});
    const checkDisclosures=async region=>{
      const panels=region.locator('.rcontra .analgesia-contra');
      assert.equal(await panels.count(),6);
      assert.equal(await panels.locator('ul:visible').count(),0);
      assert.equal(await region.locator('.rcond:visible').count(),6);
      assert.ok(await panels.locator('summary').evaluateAll(labels=>labels.every(el=>
        el.getBoundingClientRect().height>=44&&el.scrollWidth<=el.clientWidth&&
        el.getAttribute('aria-label').startsWith('Contraindications for '))));
      const ibuprofen=region.locator('.care-row').filter({has:page.locator('.rname',{hasText:'Ibuprofen'})});
      const toggle=ibuprofen.locator('.analgesia-contra summary');
      await toggle.tap();
      assert.equal(await panels.locator('ul:visible').count(),1);
      assert.match(await ibuprofen.locator('.rcontra').innerText(),/NSAID/);
      await toggle.press('Enter');
      assert.equal(await panels.locator('ul:visible').count(),0);
      assert.deepEqual(await region.locator('.rname .med-route').allTextContents(),['PO','PO','IM/IV','IV/IN','IV/SC']);
      assert.deepEqual(await region.locator('.rlL .med-route').allTextContents(),['IV','IN']);
      assert.deepEqual(await region.locator('.rname .med-name').allTextContents(),
        ['Acetaminophen','Ibuprofen','Ketorolac','FentaNYL','Morphine','Ketamine']);
      return region.locator('.rname .med-route').first().evaluate(el=>{
        const color=node=>getComputedStyle(node).color;
        const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).reduce((sum,v,i)=>{
          const x=v/255;
          return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
        },0);
        const card=el.closest('.care-dose'),b=luminance(getComputedStyle(card).backgroundColor);
        const contrast=ink=>{
          const a=luminance(ink);
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        };
        const name=color(card.querySelector('.med-name')),route=color(el);
        return {name,route,dose:color(card.querySelector('.rdose')),contrast:Math.min(contrast(name),contrast(route))};
      });
    };
    await patient('28','80');
    await page.evaluate(()=>{applyLargeText(true);applyDaylight(false);FIELD_UI.openDirective('analgesia');});
    const dark=await checkDisclosures(home);
    await page.evaluate(()=>applyDaylight(true));
    await openPain();
    const light=await checkDisclosures(critical);
    assert.equal(dark.name,'rgb(255, 255, 255)');
    assert.equal(dark.route,'rgb(181, 255, 134)');
    assert.equal(light.name,light.dose);
    assert.equal(light.route,'rgb(18, 115, 46)');
    for(const theme of [light,dark]){
      assert.notEqual(theme.route,theme.name);
      assert.notEqual(theme.dose,theme.route);
      assert.ok(theme.contrast>=4.5,JSON.stringify(theme));
    }
    await page.evaluate(()=>FIELD_UI.openDirective('arrest'));
    const lidocaine=home.locator('.rname').filter({hasText:'Lidocaine (if not amiodarone)'});
    assert.deepEqual(await lidocaine.locator('.med-name').allTextContents(),['Lidocaine']);
    await page.evaluate(()=>FIELD_UI.openDirective('combative'));
    assert.equal(await home.locator('.analgesia-contra').count(),0);
    assert.equal(await home.locator('.rcontra ul:visible').count(),2);
    await page.evaluate(()=>FIELD_UI.openDirective('psed'));
    assert.deepEqual(await home.locator('.rlL .med-route').allTextContents(),['IV/IO/CVAD/IN','IV/IO/CVAD/IN']);
    assert.equal(await home.locator('.rname .med-route,.rname .med-name,.care-cap .med-name').count(),0);
    assert.deepEqual(await home.locator('.rlL .med-name').allTextContents(),['FentaNYL','Midazolam']);
    await page.setViewportSize({width:390,height:844});
    await patient('2','14');
    await page.evaluate(()=>{applyLargeText(false);FIELD_UI.openDirective('analgesia');});
    for(const region of [home,critical,page.locator('#results')]){
      if(region===critical)await openPain();
      if(region!==home&&region!==critical)await page.evaluate(()=>{FIELD_UI.showAllCalculations();updateCalcSearch('Ketamine');});
      const card=region.locator('.care-row').filter({hasText:'Ketamine (1–17 y)'});
      assert.equal(await card.locator('.rname .med-name').innerText(),'Ketamine');
      assert.ok(await card.locator('.analgesia-contra summary').isVisible());
      assert.ok(await card.locator('.rcontra ul').isHidden());
      assert.match(await card.innerText(),/BHP/);
      assert.ok(await card.locator('.dilution-alert.urgent').isVisible());
      assert.deepEqual(await card.locator('.rlL .med-route').allTextContents(),['IV','IN']);
    }
    await page.evaluate(()=>switchPane('dir'));
    await page.fill('#dirSearch','Medical Cardiac Arrest');
    const headings=page.locator('#directive-arrest .dir-tx-heading').filter({hasText:/^(Amiodarone|Lidocaine)/});
    assert.deepEqual(await headings.allInnerTexts(),['Amiodarone IV/IO/CVAD','Lidocaine IV/IO/CVAD']);
    await page.fill('#dirSearch','Tachydysrhythmia');
    assert.match(await page.locator('#directive-tachy .dir-treatment-list').innerText(),/150 mg IV over 10 min/);
    assert.doesNotMatch(await page.locator('#directive-tachy .dir-treatment-list').innerText(),/IV\/IO\/CVAD/);
    await page.fill('#dirSearch','Analgesia');
    const ref=page.locator('#directive-analgesia');
    assert.ok(await ref.locator('.analgesia-contra summary').isVisible());
    assert.ok(await ref.locator('.dir-contra li').first().isHidden());
    assert.ok(await ref.locator('.patchbox').isVisible());
    assert.ok((await ref.locator('.med-name').allTextContents()).includes('Ketamine'));
    assert.ok((await ref.locator('.med-route').allTextContents()).includes('IV/IN'));
    await page.fill('#dirSearch','liver disease');
    assert.ok(await ref.locator('.dir-contra li').first().isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS Analgesia toggles, warnings, reference search, route contrast in both themes and large mobile text');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
