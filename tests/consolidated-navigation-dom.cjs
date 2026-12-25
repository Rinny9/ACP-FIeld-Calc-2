// DOM-level navigation checks; install jsdom separately, or set NODE_PATH.
// This does not validate physical-device layout or service worker behavior.
const assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('jsdom');
const path=require('node:path');
(async()=>{
 const errors=[];
 const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const dom=await JSDOM.fromFile(path.join(__dirname,'../index.html'),{
  runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){
   w.scrollTo=w.scrollBy=()=>{};
   for(const key of ['scrollTo','scrollBy','scrollIntoView'])w.HTMLElement.prototype[key]=()=>{};
   w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
   w.confirm=()=>false;
  }
 });
 const w=dom.window;try{
 await new Promise(r=>w.addEventListener('load',r,{once:true}));const d=w.document;
 const ev=code=>w.eval(code);
 const click=s=>{const el=d.querySelector(s);assert.ok(el,s);el.click();};
 const input=(s,value)=>{const el=d.querySelector(s);assert.ok(el,s);el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
 const delay=()=>new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r)));
 assert.deepEqual([...d.querySelectorAll('#fieldNav button')].map(b=>b.textContent),['Calculator','Reference','Tools']);
 input('#ageIn','6');input('#wtIn','22');click('#patientDone');await delay();
 const patient=ev('JSON.stringify(S.pt)');
 click('#homeOpenCritical');assert.equal(ev('activePane'),'critical');assert.equal(ev('critScenario'),null);assert.equal(d.querySelector('#fieldNav [aria-current=page]').dataset.pane,'calc');
 click('#critClose');await delay();assert.equal(ev('activePane'),'calc');
 click('[data-home-group=arrest]');click('#homeDirectiveList [data-home-directive=arrest]');await delay();
 assert.equal(ev('activePane'),'critical');assert.equal(ev('critScenario'),'arrest');assert.equal(d.querySelector('#critDetails').getAttribute('aria-expanded'),'false');
 assert.ok(d.querySelector('#crit-treatment'));click('#critDetails');assert.equal(d.querySelector('#critDetails').getAttribute('aria-expanded'),'true');
 click('#critSubpaths [data-path=rosc]');assert.equal(ev('critScenario'),'rosc');assert.equal(ev('JSON.stringify(S.pt)'),patient);assert.ok(d.querySelector('#crit-checklist'));
 click('#critClose');await delay();assert.ok(d.querySelector('#homeDirectiveList [data-home-directive=arrest]'));assert.equal(ev('activePane'),'calc');
 click('#fieldNav [data-pane=calc]');input('#homeSearch','ketamine');click('#homeDirectiveList [data-home-directive=analgesia]');await delay();
 assert.equal(ev('activePane'),'calc');assert.ok(d.querySelector('.home-match'));
 click('[data-home-care-path]');assert.equal(ev('critScenario'),'pain');
 click('#critClose');await delay();assert.ok(d.querySelector('.home-match'));
 click('[data-home-back]');await delay();assert.equal(d.querySelector('#homeSearch').value,'ketamine');
 click('#homeOpenCritical');assert.equal(ev('activePane'),'critical');
 click('#fieldNav [data-pane=dir]');assert.equal(ev('activePane'),'dir');click('#fieldNav [data-pane=tools]');assert.equal(ev('activePane'),'tools');
 click('#fieldNav [data-pane=calc]');click('#homeClearSearch');click('[data-home-group=airbreath]');click('#homeDirectiveList [data-home-directive=tension]');assert.equal(ev('activePane'),'calc');assert.ok(d.querySelector('#homeDetailBody'));
 click('#fieldNav [data-pane=calc]');click('#homeOpenCritical');assert.ok(d.querySelector('#critNewPatient'));click('#critNewPatient');assert.equal(ev('JSON.stringify(S.pt)'),patient);
 w.confirm=()=>true;click('#critNewPatient');await delay();assert.equal(d.querySelector('#ageIn').value,'');assert.equal(d.querySelector('#wtIn').value,'');
 assert.deepEqual(errors,[]);console.log('PASS DOM: three tabs, condition route, direct drug lookup, return, patient preservation, references/tools and reset.');
 }finally{w.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
