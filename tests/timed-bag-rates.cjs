const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),{execFileSync}=require('node:child_process');
const {JSDOM,VirtualConsole}=require('jsdom');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const previous=execFileSync('git',['show','5c79744738f06d2ffa1f8a2aaf54c7672db2ca10:index.html'],{cwd:root,encoding:'utf8'});
 const withoutChart=s=>s.replace(/\/\/ PCS p\.120 includes 2 for reference only\.[\s\S]*?(?=\/\/ ============ TOOLS ============)/,'');
 assert.equal(withoutChart(fs.readFileSync(path.join(root,'index.html'),'utf8').replaceAll('2026.12.25.10','2026.12.25.1')),withoutChart(previous),'Only build identifiers and dopamine chart display changed');
 const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const dom=await JSDOM.fromFile(path.join(root,'index.html'),{
  runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){w.scrollTo=w.scrollBy=()=>{};for(const k of ['scrollTo','scrollBy','scrollIntoView'])w.HTMLElement.prototype[k]=()=>{};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.confirm=()=>false;}
 });
 const w=dom.window;try{
 await new Promise(r=>w.addEventListener('load',r,{once:true}));const d=w.document;
 const click=s=>{const el=d.querySelector(s);assert.ok(el,s);el.click();};
 const input=(s,value)=>{const el=d.querySelector(s);assert.ok(el,s);el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
 const delay=()=>new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r)));
 const ev=code=>w.eval(code);
 const lookup=async(q,id)=>{click('#fieldNav [data-pane=calc]');input('#homeSearch',q);click('#homeDirectiveList [data-home-directive='+id+']');await delay();};
 const checks=(selector,expected)=>{const card=d.querySelector(selector+' .timed-bag');assert.ok(card,selector);for(const text of expected)assert.ok(card.textContent.includes(text)||[...card.querySelectorAll('.timed-bag-rate-option')].some(e=>e.getAttribute('aria-label').includes(text)),text+' in '+card.textContent);assert.ok(card.closest('.care-dose'));assert.ok(!card.closest('details'));};
 input('#ageIn','35');input('#wtIn','80');click('#patientDone');await delay();
 await lookup('txa','txa');checks('#homeDirectiveDetail',['5 min','10 gtt/mL','60 mL total','2 gtt/sec','120 gtt/min','5 min minimum']);
 const txa=d.querySelector('#homeDirectiveDetail .timed-bag');assert.ok(txa.querySelector('.timed-bag-values .rlM'));assert.ok(txa.querySelector('.timed-bag-values .timed-bag-rate'));assert.ok(!txa.textContent.includes('1.67 gtt/sec'));assert.ok(!txa.textContent.includes('If exactly'));
 assert.ok(txa.querySelector('.timed-bag-details').textContent.includes('Tools → IV Drip Rate'));assert.equal(txa.querySelectorAll('.timed-bag-rate-option').length,1);
 const routeCards=[...d.querySelectorAll('#homeDirectiveDetail .care-row .rline')];assert.equal(routeCards.length,2);
 assert.match(routeCards[0].querySelector('.rlL').textContent,/IV/);assert.match(routeCards[1].querySelector('.rlL').textContent,/IM/);
 assert.ok(routeCards[0].querySelector('.timed-bag'));assert.equal(routeCards[1].querySelector('.timed-bag'),null);
 for(const card of routeCards){assert.match(card.querySelector('.rlD').textContent,/1,000 mg/);assert.match(card.querySelector('.rlM').textContent,/10 mL/);}
 assert.match(routeCards[1].textContent,/Total IM draw/);assert.match(d.querySelector('#homeDirectiveDetail .txa-route-choice').textContent,/one dose total/);

 await lookup('amiodarone','tachy');checks('#homeDirectiveDetail',['10 min','53 mL total','0.88 gtt/sec','53 gtt/min','BHP patch first']);assert.equal(d.querySelectorAll('#homeDirectiveDetail .timed-bag-rate-option').length,1);
 click('[data-home-care-path]');await delay();checks('#crit-treatment',['53 mL total','0.88 gtt/sec','BHP patch first']);assert.equal(d.querySelector('#critDetails').getAttribute('aria-expanded'),'false');
 await lookup('calcium gluconate','hyperk');checks('#homeDirectiveDetail',['3 min','60 mL total','3.33 gtt/sec','200 gtt/min','2–3 min']);assert.match(d.querySelector('#homeDirectiveDetail .timed-bag-values .rml').textContent,/10 mL/);const caCard=d.querySelector('#homeDirectiveDetail .timed-bag');assert.deepEqual([...caCard.querySelectorAll('.timed-bag-rate-option')].map(e=>e.getAttribute('aria-label')),['2 min: 5 gtt/sec','3 min: ≈ 3.33 gtt/sec']);assert.match(caCard.querySelector('.timed-bag-details').textContent,/2 min: 300 gtt\/min/);assert.match(caCard.querySelector('.timed-bag-safety').textContent,/only if locally authorized/);
 click('[data-home-care-path]');await delay();checks('#crit-treatment',['3.33 gtt/sec','200 gtt/min']);
 await lookup('ketamine','analgesia');checks('#homeDirectiveDetail',['3 min','50 mL final volume','2.78 gtt/sec','IN administration']);assert.equal(d.querySelector('#homeDirectiveDetail .timed-bag').closest('.rline').querySelector('.rlL').textContent.includes('IV'),true);assert.deepEqual([...d.querySelectorAll('#homeDirectiveDetail .timed-bag-rate-option')].map(e=>e.getAttribute('aria-label')),['2 min: ≈ 4.17 gtt/sec','3 min: ≈ 2.78 gtt/sec']);
 await lookup('dopamine','brady');assert.equal(d.querySelector('#homeDirectiveDetail .timed-bag'),null);
 await lookup('amiodarone','arrest');assert.equal(d.querySelector('#homeDirectiveDetail .timed-bag'),null);
 // Pediatric manual rate control and below-threshold drug eligibility.
 input('#ageIn','6');input('#wtIn','22');await delay();
 await lookup('ketamine','analgesia');assert.equal(d.querySelector('#homeDirectiveDetail .timed-bag'),null);assert.match(d.querySelector('#homeDirectiveDetail .timed-bag-note').textContent,/rate control required/);
 assert.deepEqual(errors,[]);console.log('PASS: timed infusion arithmetic, actual-volume distinction, scope, compact critical view, exclusions and pediatric safety.');
 }finally{w.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
