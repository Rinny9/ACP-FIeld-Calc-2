// Simulate changing status bar and landscape cutout insets on the production UI.
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium,webkit} = require('playwright');
const url = process.env.INSET_TEST_URL || pathToFileURL(path.resolve(__dirname,'../index.html')).href;

async function run(engine,installed=false){
  const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const cdp=engine===chromium?await page.context().newCDPSession(page):null;
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    if(installed)await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await page.goto(url);
    // Reproduce the Calculator view with an estimated weight and search focus.
    await page.setViewportSize({width:440,height:956});
    if(cdp)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34}});
    await page.fill('#ageIn','6');
    if(!cdp)await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','62px'));
    await page.focus('#homeSearch');
    const title=await page.locator('.field-header h1').boundingBox();
    assert.ok(title.y>=62+(installed?32:10),'Calculator title clears the status bar fade');
    if(installed&&cdp){
      const search=await page.locator('#homeSearch').boundingBox();
      const nav=await page.locator('#fieldNav').boundingBox();
      assert.ok(search.y+search.height+6<=nav.y,'Focused search clears bottom navigation');
    }
    if(!cdp)await page.evaluate(()=>document.documentElement.style.removeProperty('--safe-top'));
    await page.click('#fieldEditPatient');
    await page.fill('#ageIn','28');
    await page.fill('#wtIn','80');
    const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    for(const critical of [false,true]){
      await page.evaluate(critical=>{
        if(critical){switchPane('critical');selectCriticalPath('arrest');}
        else FIELD_UI.openDirective('arrest');
      },critical);
      for(const [width,height,top,side] of [[440,956,62,0],[393,852,0,0],[393,852,59,0],[393,852,47,0],[320,510,44,0],[844,390,0,59],[390,844,54,0],[1049,900,0,0]]){
        await page.setViewportSize({width,height});
        // Chromium supports actual CSS env() overrides. WebKit uses the
        // same inputs through the app's safe-area properties.
        if(cdp)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,left:side,right:side,bottom:side?21:0}});
        else await page.evaluate(([top,side])=>{
          const style=document.documentElement.style;
          style.setProperty('--safe-top',top+'px');
          style.setProperty('--safe-left',side+'px');
          style.setProperty('--safe-right',side+'px');
        },[top,side]);
        for(const scroll of [0,900]){
          await page.evaluate(([critical,y])=>(critical?document.getElementById('critical'):window).scrollTo(0,y),[critical,scroll]);
          await settle();
          const issues=await page.evaluate(({critical,top,side,installed})=>{
            const rect=s=>document.querySelector(s).getBoundingClientRect();
            const header=rect(critical?'.crit-sticky':'.field-header');
            const height=parseFloat(getComputedStyle(document.documentElement).getPropertyValue(critical?'--critical-header-height':'--field-header-height'));
            const failures=[];
            const clearance=installed&&innerHeight>innerWidth&&innerWidth<=600?24:0;
            const padding=parseFloat(getComputedStyle(document.querySelector(critical?'.crit-sticky':'.field-header')).paddingTop);
            const base=(critical?8:12)-(innerHeight<=550?4:0);
            if(Math.abs(padding-top-clearance-base)>1)failures.push(['top padding',padding,top,clearance,base]);
            if(Math.abs(header.top)>1||Math.abs(height-header.height)>1)failures.push(['header',header.top,header.height,height]);
            if(!critical&&rect('#ptbar').top<header.bottom-1)failures.push('Patient bar overlaps the app header');
            const selectors=critical?['#critClose','#critDetails','#critDisplay summary']:['.field-header h1','#settingsTop','#globalDisplay summary'];
            for(const s of selectors){
              const el=document.querySelector(s),r=rect(s);
              if(r.top<top+clearance+6||r.left<side||r.right>innerWidth-side||r.bottom>header.bottom)failures.push([s,r.top,r.left,r.right]);
              if(!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))failures.push('Blocked '+s);
            }
            return failures;
          },{critical,top,side,installed});
          assert.deepEqual(issues,[],JSON.stringify({critical,width,height,top,side,scroll}));
        }
      }
    }
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-status-bar-style"]').getAttribute('content'),'default');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),installed?'iOS standalone':'browser','main and Critical headers, status area, rotation, sticky offsets, scrolling and hit targets');
  }finally{await browser.close()}
}
(async()=>{for(const installed of [false,true]){await run(chromium,installed);if(process.env.TEST_WEBKIT)await run(webkit,installed)}})().catch(e=>{console.error(e);process.exitCode=1});
