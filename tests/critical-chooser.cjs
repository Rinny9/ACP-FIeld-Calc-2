// Run with TEST_WEBKIT=1 for both browser engines. Defaults to the local app.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, webkit} = require('playwright');
const url = process.env.CHOOSER_TEST_URL || pathToFileURL(path.resolve(__dirname,'../index.html')).href;

function inspectPicker() {
  const picker = document.getElementById('critPicker');
  const box = picker.getBoundingClientRect();
  const header = picker.querySelector('.crit-picker-head');
  const errors = [];
  const luminance = rgb => rgb.match(/\d+/g).slice(0,3).map(Number)
    .map(v => v/255 <= .04045 ? v/3294.6 : ((v/255+.055)/1.055)**2.4)
    .reduce((sum,v,i) => sum+v*[.2126,.7152,.0722][i],0);
  const contrast = (a,b) => (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  if (box.bottom > document.getElementById('fieldNav').getBoundingClientRect().top ||
      box.left < 0 || box.right > innerWidth || picker.scrollWidth > picker.clientWidth + 1)
    errors.push('Picker extends outside available space');
  for (const node of picker.querySelectorAll('button')) {
    const style = getComputedStyle(node), r = node.getBoundingClientRect();
    if (r.height<44 || r.width<44 || node.scrollWidth > node.clientWidth+1)
      errors.push('Small or clipped button '+node.innerText);
    if (contrast(luminance(style.color),luminance(style.backgroundColor)) < 4.5)
      errors.push('Low contrast '+node.innerText);
  }
  const current = picker.querySelector('[aria-pressed="true"]');
  const selected = current.getBoundingClientRect();
  if (!current.querySelector('.crit-checked') || document.activeElement !== current)
    errors.push('Missing checkmark or focus');
  if (selected.top < Math.max(header.getBoundingClientRect().bottom,box.top)-1 || selected.bottom > box.bottom+1)
    errors.push('Current option obscured '+JSON.stringify({selected,box,scroll:picker.scrollTop}));
  if (getComputedStyle(current).backgroundColor === getComputedStyle(picker.querySelector('[aria-pressed="false"]')).backgroundColor)
    errors.push('Selection needs a distinct fill');
  if (!['critSubpaths','fieldPatientControls','critContent'].every(id=>document.getElementById(id).inert))
    errors.push('Covered controls are still interactive');
  return errors;
}

async function run(engine) {
  const browser = await engine.launch({headless:true,...(engine===chromium && process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  try {
    const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', e=>errors.push(e.message));
    const settle = () => p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const tap = async sel => {await p.locator(sel).tap();await settle();};
    await p.goto(url, {timeout:30000});
    await p.fill('#ageIn','28');
    await p.fill('#wtIn','90');
    await tap('#fieldNav [data-pane="critical"]');
    assert.equal(await p.locator('#critPaths .crit-symbol svg').count(),6);
    assert.equal(await p.locator('#critPaths .crit-checked').count(),0);
    const groups=await p.evaluate(()=>CRIT_GROUPS);
    const choices=selector=>p.locator(selector+' [data-path]').evaluateAll(es=>es.map(e=>e.dataset.path));
    const current=()=>p.evaluate(()=>[critGroup,critScenario]);
    for(const group of groups){
      await tap('#critPaths [data-group="'+group.id+'"]');
      assert.deepEqual(await current(),[group.id,null]);
      assert.deepEqual(await choices('#critPaths'),group.paths);
      assert.equal(await p.locator('#critPaths [aria-pressed="true"],#crit-treatment').count(),0);
      assert.match(await p.innerText('#critContext'),/Choose a condition/);
      await tap('#critChange');
      assert.deepEqual(await current(),[null,null]);
    }
    await tap('#critPaths [data-group="arrest"]');
    await p.keyboard.press('Escape');
    assert.deepEqual(await current(),[null,null]);
    await tap('#critPaths [data-group="arrest"]');
    await tap('#critPaths [data-path="rosc"]');
    assert.deepEqual(await current(),['arrest','rosc']);
    await tap('#critChange');
    await tap('#critPicker .crit-picker-switch');
    await tap('#critPicker [data-group="rhythm"]');
    assert.deepEqual(await current(),['arrest','rosc'],'Browsing must leave the current treatment intact');
    assert.equal(await p.locator('#critPicker [aria-pressed="true"]').count(),0);
    await tap('#critChange');
    assert.deepEqual(await current(),['arrest','rosc']);
    await tap('#critChange');
    await tap('#critPicker .crit-picker-switch');
    await tap('#critPicker [data-group="rhythm"]');
    await tap('#critPicker [data-path="tachy"]');
    assert.deepEqual(await current(),['rhythm','tachy']);
    await tap('#critChange');
    await tap('#critPicker .crit-picker-switch');
    await tap('#critPicker [data-group="arrest"]');
    assert.deepEqual(await current(),['rhythm','tachy'],'No automatic return to the last condition');
    await tap('#critPicker [data-path="arrest"]');
    assert.deepEqual(await current(),['arrest','arrest']);

    for (const [width,height] of [[320,568],[390,844],[430,932],[568,320],[844,390],[1049,1309]]) {
      await p.setViewportSize({width,height});
      for (const large of [false,true]) for (const day of [false,true]) {
        const context = JSON.stringify({width,height,large,day});
        await p.evaluate(({large,day})=>{
          applyLargeText(large,false);applyDaylight(day);
          selectCriticalPath('ob');document.getElementById('critical').scrollTop=600;
        },{large,day});
        await settle();
        const scroll = () => p.locator('#critical').evaluate(el=>el.scrollTop);
        const before = await scroll();
        await tap('#critChange');
        assert.deepEqual(await p.evaluate(inspectPicker),[],context+' conditions');
        await tap('#critPicker .crit-picker-switch');
        assert.deepEqual(await p.evaluate(inspectPicker),[],context+' categories');
        await p.keyboard.press('Escape');
        assert.equal(await p.locator('#critPicker').isVisible(),false);
        assert.equal(await p.evaluate(()=>document.activeElement.id),'critChange');
        assert.equal(await scroll(),before,context+' preserves scroll');
      }
    }
    await p.setViewportSize({width:390,height:844});
    for (const group of groups) {
      const before=await current();
      await tap('#critChange');
      await tap('#critPicker .crit-picker-switch');
      await tap('#critPicker [data-group="'+group.id+'"]');
      assert.deepEqual(await current(),before);
      assert.deepEqual(await choices('#critPicker'),group.paths);
      assert.equal(await p.innerText('#critPickerTitle'),group.label);
      await tap('#critPicker [data-path="'+group.paths[1]+'"]');
      assert.deepEqual(await current(),[group.id,group.paths[1]]);
      await tap('#critChange');
      assert.deepEqual(await p.locator('#critPicker [data-path]').evaluateAll(es=>es.map(e=>e.dataset.path)),group.paths);
      assert.deepEqual(await p.evaluate(inspectPicker),[],group.label);
      await p.touchscreen.tap(3,670);
      assert.equal(await p.locator('#critPicker').isVisible(),false);
    }
    await tap('#critChange');
    await tap('#critPt .crit-edit');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'ageIn');
    await tap('#critChange');
    await tap('#fieldNav [data-pane="tools"]');
    assert.equal(await p.evaluate(()=>document.getElementById('fieldPatientControls').inert),false);

    p.on('dialog',dialog=>dialog.accept());
    await p.evaluate(()=>{newPatient();switchPane('critical');selectCriticalPath('bronch');});
    await tap('#critChange');
    await tap('#critPicker .crit-picker-switch');
    await p.setViewportSize({width:568,height:320});
    await settle();
    assert.deepEqual(await p.evaluate(inspectPicker),[],'Rotating with no patient still shows the selection');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'Critical chooser, navigation, contrast, touch targets, focus and scroll at 320–1049px in both themes and text sizes.');
  } finally {
    await browser.close();
  }
}

(async()=>{await run(chromium);if(process.env.TEST_WEBKIT)await run(webkit);})()
  .catch(e=>{console.error(e);process.exitCode=1;});
