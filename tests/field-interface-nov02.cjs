// Full interface migration: existing clinical engine/data, new field shell.
// TEST_WEBKIT=1 adds WebKit; CHROME_PATH selects an installed Chrome browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium,webkit}=require('playwright');
const {migrateDrawFixture}=require('./draw-volume-fixture.cjs');
const {normalizeChildbirthSummaryFixture}=require('./childbirth-summary-fixture.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const {withDrawAdapter}=require('./draw-adapter-fixture.cjs');
const {withPcsDoseChanges}=require('./pcs-dose-fixture.cjs');
const baseline=withDrawAdapter(normalizeChildbirthSummaryFixture(migrateDrawFixture(withPcsDoseChanges(execFileSync('git',['-c',`safe.directory=${root.replace(/\\/g,'/')}`,'show',`${process.env.COMPARE_REF||'ca05ef4'}:index.html`],{cwd:root,encoding:'utf8'})),html)));
const clinical=s=>s.slice(s.indexOf('const CONC ='),s.indexOf('// ============ APP STATE')).replace(/\r/g,'');
const sources=s=>s.slice(s.indexOf('const SRC_LINKS='),s.indexOf('function rowHTML(')).replace(/\r/g,'');
assert.equal(clinical(html),clinical(baseline),'Clinical source unchanged except the reviewed PCS and Childbirth fields');
assert.equal(sources(html),sources(baseline),'Existing source URLs, page mappings and reference helpers unchanged');
assert.equal(html.match(/const PEDS54\s*=([^\n]+)/)[1],baseline.match(/const PEDS54\s*=([^\n]+)/)[1],'Published pediatric chart data unchanged');
const build='2026.12.25.12',assets=['field-ui.css','dilution.js','field-shell.js','field-home.js'];
for(const name of assets)assert.ok(html.includes(name+'?v='+build),'Versioned asset linked: '+name);
const files=new Map([['/index.html',html],['/',html],['/baseline.html',baseline],...assets.map(name=>['/'+name,fs.readFileSync(path.join(root,name),'utf8')]),...['manifest.webmanifest','icon.svg'].map(name=>['/'+name,fs.readFileSync(path.join(root,name),'utf8')])]);
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,body=files.get(pathname);res.writeHead(body?200:404,{'Content-Type':pathname.endsWith('.css')?'text/css; charset=utf-8':pathname.endsWith('.js')?'text/javascript; charset=utf-8':pathname.endsWith('.svg')?'image/svg+xml':pathname.endsWith('.webmanifest')?'application/manifest+json':'text/html; charset=utf-8'});res.end(body||'Not found');});
const patients=[{ageYears:0,weightKg:.8},{ageYears:.5,weightKg:8.5},{ageYears:2,weightKg:14},{ageYears:5,weightKg:20},{ageYears:10,weightKg:30},{ageYears:17,weightKg:50},{ageYears:28,weightKg:80},{ageYears:65,weightKg:90},{ageYears:null,weightKg:20},{ageYears:40,weightKg:null}];
const snapshot=page=>page.evaluate(inputs=>({DIR,PEDS54,CONC,SRC_LINKS,patients:inputs.map(input=>{const pt=buildPatient(input);return{pt,airway:airway(pt),drugs:drugCalcs(pt),critical:Object.fromEntries(CRIT_PATHS.map(path=>[path.id,critRowsForPath(pt,path.id)])),dopamine:pt.weightKg==null?null:dopamineLines(pt.weightKg)};})}),patients);
const renderedRows=page=>page.evaluate(inputs=>{
  const selectors=['.rname','.rdirective','.rneed','.rmain','.rlines','.rseq','.rrep','.rcond','.rcontra','.rsub','.card-details'];
  const norm=value=>String(value??'').replace(/[✓✗]/g,'').replace(/\s+/g,' ').trim();
  return inputs.flatMap(input=>{
    const pt=buildPatient(input),rows=[...Object.values(drugCalcs(pt)).flat(),...airway(pt).map(row=>({name:row.k,dose:row.v,ml:null,sub:row.sub,rep:row.rep,src:row.src,tone:row.tone,needW:row.needW}))];
    return rows.map((row,index)=>{
      const element=document.createElement('div');element.innerHTML=rowHTML(row);element.querySelectorAll('.field-stock,.field-dose-label').forEach(el=>el.remove());
      // The approved Lidocaine presentation expands the original ETT numbers
      // and vascular labels, and excludes the unrelated amiodarone stock.
      // Its full wording, numbers and new PCS citations are tested separately
      // in tools-clarity-nov03; all other clinical DOM remains exact here.
      if(row.name==='Lidocaine (if not amiodarone)'&&/ETT/.test(row.sub||'')){
        const alternative=element.querySelector('.field-ett-route');
        if(alternative){
          const doses=row.sub.match(/^ETT ([\d.,]+)\/([\d.,]+) mg$/),formula=row.sub.match(/ETT ([\d.]+) → ([\d.]+) mg\/kg/),expected=(doses||formula).slice(1).map(value=>value+(doses?' mg':' mg/kg'));
          if(JSON.stringify([...alternative.querySelectorAll('dd')].map(el=>el.textContent))!==JSON.stringify(expected))throw new Error('Expanded Lidocaine ETT quantities changed');
          alternative.innerHTML='<b>Administration / cautions</b><br>'+referenceHTML(row.sub);
          const labels=element.querySelectorAll('.rseq .rsv>small');if(labels[0])labels[0].textContent='1st dose';if(labels[1])labels[1].textContent='then dose';
        }
        const details=element.querySelector('.card-details>div');if(details?.textContent.includes('Concentration / formulation used'))details.innerHTML='<b>Concentration / formulation used</b><br>'+esc('lidocaine: '+fmt(CONC.lidocaine.v)+' mg/mL');
      }
      return{input,index,name:row.name,components:Object.fromEntries(selectors.map(selector=>[selector,[...element.querySelectorAll(selector)].map(el=>{let value=norm(el.textContent);if(row.name==='Lidocaine (if not amiodarone)'&&selector==='.rseq')value=value.replaceAll(' @ '+fmt(CONC.lidocaine.v)+' mg/mL',' of 2%');return value;})])),sources:[...element.querySelectorAll('a[href]')].map(el=>el.href)};
    });
  });
},patients);

function inspectDoseLayout(selector){
  const root=document.querySelector(selector),failures=[];if(!root)return['missing region '+selector];
  if(root.scrollWidth>root.clientWidth+1)failures.push('horizontal region overflow');
  for(const row of root.querySelectorAll('.row')){
    if(!row.getClientRects().length)continue;const box=row.getBoundingClientRect(),label=row.querySelector('.rname')?.textContent||'';
    for(const cell of row.querySelectorAll('.rlD,.rlM,.rdose,.rml,.rsv>.num')){
      if(!cell.getClientRects().length)continue;
      const range=document.createRange();range.selectNodeContents(cell);
      if([...range.getClientRects()].some(r=>r.left<box.left-1||r.right>box.right+1))failures.push(label+': clipped dosage/administration text');
    }
    for(const value of row.querySelectorAll('.dose-amount')){
      if(!value.getClientRects().length)continue;const range=document.createRange();range.selectNodeContents(value);
      if(new Set([...range.getClientRects()].filter(r=>r.width>.1).map(r=>Math.round(r.top))).size>1)failures.push(label+': vertically split measurement '+value.textContent);
    }
    for(const line of row.querySelectorAll('.rline')){
      const cells=[...line.children].filter(el=>el.textContent.trim()&&el.getClientRects().length).map(el=>el.getBoundingClientRect());
      for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
        const a=cells[i],b=cells[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)failures.push(label+': route/dose/draw overlap');
      }
    }
  }
  return [...new Set(failures)];
}
function inspectShell(){
  const issues=[],nav=document.getElementById('fieldNav'),rect=nav.getBoundingClientRect();
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('horizontal page overflow');
  if(rect.bottom>innerHeight+1||rect.top<0)issues.push('persistent navigation offscreen');
  for(const button of document.querySelectorAll('#fieldNav button,#fieldEditPatient,#critClose,#critChange,#homeDirectory [data-home-directive],#homeProblemGrid button,#homeOpenCritical,#referenceTabs button,#pedsReferenceTabs button')){
    if(!button.getClientRects().length)continue;const r=button.getBoundingClientRect();if(r.height<43.5||r.width<43.5)issues.push('small touch target '+(button.id||button.textContent.trim().slice(0,55)));
  }
  return issues;
}
function inspectPedsLayout(){
  const pane=document.getElementById('pane-peds'),failures=[];
  if(pane.scrollWidth>pane.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)failures.push('Peds horizontal overflow');
  for(const row of pane.querySelectorAll('.row.pdc,.pedeq .cell')){
    const box=row.getBoundingClientRect(),name=row.querySelector('.rname,.cl')?.textContent||'';
    for(const el of row.querySelectorAll('.rname,.rdose,.rml,.rsub,.pedflag,.rsrc,.cvv')){
      if(!el.getClientRects().length)continue;const range=document.createRange();range.selectNodeContents(el);
      if([...range.getClientRects()].some(r=>r.left<box.left-.5||r.right>box.right+.5))failures.push(name+': clipped '+el.className+' '+el.textContent.slice(0,55));
    }
    for(const el of row.querySelectorAll('.rdose,.rml,.cvv')){
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;
      while(node=walker.nextNode())for(const match of node.textContent.matchAll(/\d[\d.,]*\s*(?:mcg|mg|mL|g|J|Fr)\b/g)){
        const range=document.createRange();range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
        if(new Set([...range.getClientRects()].filter(r=>r.width>.1).map(r=>Math.round(r.top))).size>1)failures.push(name+': split quantity '+match[0]);
      }
    }
  }
  return [...new Set(failures)];
}
function inspectToolsLayout(){
  const pane=document.getElementById('pane-tools'),failures=[];
  if(pane.scrollWidth>pane.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)failures.push('Tools horizontal overflow');
  for(const panel of pane.querySelectorAll('.toolpanel')){
    const box=panel.getBoundingClientRect();
    for(const el of panel.querySelectorAll('h3,.tsrc,.p,.kv,.result .big,.result .lbl,.optgrid button,.field label')){
      if(!el.getClientRects().length)continue;const range=document.createRange();range.selectNodeContents(el);
      if([...range.getClientRects()].some(r=>r.left<box.left-.5||r.right>box.right+.5))failures.push('Clipped tool text: '+el.textContent.slice(0,65));
    }
  }
  return [...new Set(failures)];
}
async function assertDirectoryGroups(page,entries,description){
  const tags=['core','aux'].filter(tag=>entries.some(entry=>entry.tag===tag));
  assert.deepEqual(await page.locator('#homeDirectiveList [data-home-directive-group]').evaluateAll(elements=>elements.map(element=>element.dataset.homeDirectiveGroup)),tags,description+': core precedes auxiliary and empty groups are omitted');
  for(const tag of tags){
    const group=page.locator(`#homeDirectiveList [data-home-directive-group="${tag}"]`),expected=entries.filter(entry=>entry.tag===tag);
    assert.equal(await group.evaluate(element=>element.tagName),'SECTION');assert.equal(await group.locator('h2.home-directive-group-title').textContent(),tag==='core'?'Core directives':'Auxiliary directives');
    assert.deepEqual(await group.locator('[data-home-directive]').evaluateAll(elements=>elements.map(element=>element.dataset.homeDirective)),expected.map(entry=>entry.id),description+': '+tag+' is alphabetical');
    assert.deepEqual(await group.locator('h3.home-letter').allTextContents(),[...new Set(expected.map(entry=>entry.name.slice(0,1).toLocaleUpperCase()))],description+': '+tag+' has level-three letter headings');
    const metadata=await group.locator('[data-home-directive]').evaluateAll(elements=>elements.map(element=>({id:element.dataset.homeDirective,name:element.querySelector('span').textContent,source:element.querySelector('small').textContent})));
    assert.deepEqual(metadata,expected.map(entry=>({id:entry.id,name:entry.name,source:(tag==='core'?'ACP core':'Auxiliary')+' · '+entry.pg})),description+': source tags and pages agree with DIR');
  }
  const ids=await page.locator('#homeDirectiveList [data-home-directive]').evaluateAll(elements=>elements.map(element=>element.dataset.homeDirective));assert.equal(new Set(ids).size,ids.length,description+': no directive duplicates');assert.equal(ids.length,entries.length,description+': no directive omissions');
  assert.deepEqual(ids,tags.flatMap(tag=>entries.filter(entry=>entry.tag===tag).map(entry=>entry.id)));
  const headingIds=await page.locator('#homeDirectiveList [id]').evaluateAll(elements=>elements.map(element=>element.id));assert.equal(new Set(headingIds).size,headingIds.length,description+': group/letter IDs are unique');
}
function inspectDirectoryLayout(){
  const region=document.getElementById('homeDirectiveList'),box=region.getBoundingClientRect(),issues=[];
  if(document.documentElement.scrollWidth>innerWidth+1||region.scrollWidth>region.clientWidth+1)issues.push('Directory horizontal overflow');
  for(const element of region.querySelectorAll('h2,h3,button>span,button>small')){
    if(!element.getClientRects().length)continue;const range=document.createRange();range.selectNodeContents(element);if([...range.getClientRects()].some(r=>r.left<box.left-.5||r.right>box.right+.5))issues.push('Clipped directory heading/label '+element.textContent.slice(0,60));
  }
  for(const element of document.querySelectorAll('#homeDirectiveList button,#homeClearSearch')){if(!element.getClientRects().length)continue;const r=element.getBoundingClientRect();if(r.width<43.5||r.height<43.5)issues.push('Small directory touch target '+element.textContent.slice(0,45));}
  return [...new Set(issues)];
}
async function runDirectoryChecks(page,settle,name){
  await page.locator('#ageIn').fill('28');await page.locator('#wtIn').fill('80');await settle();
  const patient=await page.evaluate(()=>JSON.stringify({pt:S.pt,age:S.ageVal,weight:S.wtVal,mode:S.mode,ageUnit:S.ageUnit,weightUnit:S.wtUnit,validation:S.validation,drugs:drugCalcs(S.pt),critical:critScenario}));
  const expected=await page.evaluate(()=>DIR.slice().sort((a,b)=>a.n.localeCompare(b.n,'en',{sensitivity:'base'})).map(d=>({id:d.id,name:d.n,tag:d.tag,pg:d.pg})));assert.equal(expected.length,34);
  await page.evaluate(()=>FIELD_UI.browseDirectives());await settle();await assertDirectoryGroups(page,expected,'All directives');assert.equal(expected.filter(entry=>entry.tag==='core').length,28);assert.equal(expected.filter(entry=>entry.tag==='aux').length,6);
  const cases=await page.evaluate(()=>{
    const all=DIR.slice().sort((a,b)=>a.n.localeCompare(b.n,'en',{sensitivity:'base'}));
    const matches=value=>{const raw=value.toLocaleLowerCase().trim(),query=SEARCH_ALIASES[raw]||raw;return all.filter(d=>[d.n,d.ind,...(d.tx||[]),d.cc||''].join(' ').toLocaleLowerCase().includes(query));};
    const describe=query=>({query,entries:matches(query).map(d=>({id:d.id,name:d.n,tag:d.tag,pg:d.pg}))});
    const mixed=['midazolam','CPAP','IV','sedation'].find(query=>new Set(matches(query).map(d=>d.tag)).size===2);
    const only=tag=>all.filter(d=>d.tag===tag).map(d=>d.n).find(query=>matches(query).length&&matches(query).every(d=>d.tag===tag));
    return{mixed:mixed&&describe(mixed),core:only('core')&&describe(only('core')),aux:only('aux')&&describe(only('aux'))};
  });assert.ok(cases.mixed&&cases.core&&cases.aux,'Source data supplies mixed and single-group searches');
  for(const [type,data]of Object.entries(cases)){await page.locator('#homeSearch').fill(data.query);await settle();await assertDirectoryGroups(page,data.entries,type+' search');}
  await page.locator('#homeSearch').fill('zzzz-no-such-directive');await settle();await assertDirectoryGroups(page,[],'No results');assert.equal(await page.locator('#homeDirectiveList .home-empty').isVisible(),true);assert.match(await page.locator('#homeDirectoryCount').textContent(),/^0 of 34/);
  await page.locator('#homeClearSearch').click();await settle();assert.equal(await page.locator('#homeSearch').inputValue(),'');await assertDirectoryGroups(page,expected,'Clear search');
  for(const query of [cases.mixed.query,'']){
    await page.locator('#homeSearch').fill(query);await settle();const rows=page.locator('#homeDirectiveList [data-home-directive]'),target=rows.last(),id=await target.getAttribute('data-home-directive');await target.scrollIntoViewIfNeeded();await settle();const scroll=await page.evaluate(()=>window.scrollY);if(!query)assert.ok(scroll>100,'Unfiltered auxiliary entry is below the first screen');await target.click();await settle();
    assert.equal(await page.locator('#homeDirectory').getAttribute('data-selected-directive'),id);assert.ok(await page.locator('#homeDetailTitle').isVisible());await page.locator('[data-home-back]').click();await settle();assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.mode),'directory');assert.equal(await page.locator('#homeSearch').inputValue(),query,'Back preserves directory search');assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-scroll)<=1,'Back preserves directory scroll');assert.equal(await page.locator(`#homeDirectiveList [data-home-directive="${id}"]`).evaluate(element=>element===document.activeElement),true,'Back returns focus to selected directive');
  }
  const geometry=[];
  for(const size of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:844,height:390}])for(const daylight of [false,true])for(const large of [false,true]){
    await page.setViewportSize(size);await page.evaluate(({daylight,large})=>{document.body.classList.toggle('daylight',daylight);document.body.classList.toggle('large-text',large);},{daylight,large});await settle();
    for(const query of ['',cases.mixed.query]){await page.locator('#homeSearch').fill(query);await settle();const issues=await page.evaluate(inspectDirectoryLayout);if(issues.length)geometry.push({size,daylight,large,query,issues});}
  }
  assert.deepEqual(geometry,[],name+': grouped headings and entries fit phone/landscape themes and text sizes');
  await page.evaluate(()=>FIELD_UI.goHome());await settle();await page.locator('#homeSearch').fill(cases.mixed.query);await settle();assert.equal(await page.locator('#homeDirectiveList [data-home-directive-group]').count(),0,'Start-screen search retains its flat presentation');assert.deepEqual(await page.locator('#homeDirectiveList [data-home-directive]').evaluateAll(elements=>elements.map(element=>element.dataset.homeDirective)),cases.mixed.entries.map(entry=>entry.id),'Start-screen search remains globally alphabetical across both tags');
  assert.equal(await page.evaluate(()=>JSON.stringify({pt:S.pt,age:S.ageVal,weight:S.wtVal,mode:S.mode,ageUnit:S.ageUnit,weightUnit:S.wtUnit,validation:S.validation,drugs:drugCalcs(S.pt),critical:critScenario})),patient,'Directory grouping/browsing leaves the patient and clinical results unchanged');
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url=`http://127.0.0.1:${server.address().port}`;
  for(const name of process.env.TEST_WEBKIT?['chromium','webkit']:['chromium']){
    const browser=await(name==='webkit'?webkit:chromium).launch({headless:true,...(name==='chromium'&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
    try{
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],focusFailures=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(10000);
      const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const click=async selector=>{await page.locator(selector).click();await settle();};
      const nav=async pane=>{await click(`#fieldNav [data-pane="${pane}"]`);assert.equal(await page.evaluate(()=>activePane),pane);};
      const browse=async()=>{await page.evaluate(()=>FIELD_UI.browseDirectives());await settle();assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.mode),'directory');};
      const patient=async(age,weight)=>{if(!await page.locator('#ageIn').isVisible())await click(await page.locator('#critical').isVisible()?'#critPt .crit-edit':'#fieldEditPatient');assert.equal(await page.locator('#ageIn').isVisible(),true,'Age is a primary visible control');assert.equal(await page.locator('#wtIn').isVisible(),true,'Weight is a primary visible control');await page.locator('#ageIn').fill(String(age));if(!await page.locator('#ageIn').evaluate(el=>el===document.activeElement))focusFailures.push('Age input lost focus during recompute');await page.locator('#wtIn').fill(String(weight));if(!await page.locator('#wtIn').evaluate(el=>el===document.activeElement))focusFailures.push('Weight input lost focus during recompute');await settle();assert.equal(await page.locator('#patientDialog').count(),0);};
      await page.goto(url);await page.waitForFunction(()=>typeof FIELD_UI!=='undefined'&&typeof FIELD_UI.browseDirectives==='function'&&document.querySelector('#homeProblemGrid [data-home-group]'));
      if(process.env.DIRECTORY_ONLY){await runDirectoryChecks(page,settle,name);assert.deepEqual(errors,[]);console.log(`PASS ${name}: all34 directives grouped Core then Auxiliary, alphabetical within groups, source tags, search/no-results/clear, return query/scroll/focus, unchanged patient and320–844px theme/text layouts; Home search remains globally alphabetical.`);await context.close();continue;}
      assert.equal(await page.locator('#patientDialog').count(),0,'Patient controls no longer require a popup');assert.equal(await page.locator('#patientEntry').count(),1);const patientEntry=await page.locator('#patientEntry').elementHandle();
      assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.mode),'start','Calculator opens on the category start screen');assert.equal(await page.locator('#ageIn').isVisible(),true);assert.equal(await page.locator('#wtIn').isVisible(),true);
      const groups=await page.locator('#homeProblemGrid [data-home-group]').evaluateAll(es=>es.map(e=>e.dataset.homeGroup));
      assert.deepEqual(groups,['arrest','rhythm','airbreath','neurometab','toxicology','painsedation','access','obnewborn']);
      assert.equal(await page.locator('#homeSearch').getAttribute('placeholder'),'Find a medical directive or medication');
      const covered=new Set();
      for(const group of groups){
        const tile=`#homeProblemGrid [data-home-group="${group}"]`;
        await click(tile);
        assert.equal(await page.evaluate(()=>activePane),'calc');
        const ids=await page.locator('#homeDirectiveList [data-home-directive]').evaluateAll(es=>es.map(e=>e.dataset.homeDirective));
        assert.ok(ids.length&&new Set(ids).size===ids.length,group+' contains distinct directives');
        const cards=page.locator('#homeDirectiveList button.home-directive-card');
        assert.equal(await cards.count(),ids.length);
        assert.equal(await cards.evaluateAll(buttons=>buttons.every(b=>{
          const d=DIR.find(d=>d.id===b.dataset.homeDirective);
          return b.querySelector('span').textContent===d.n&&!!b.querySelector('svg')&&
            (b.querySelector('small')?.textContent==='Aux')===(d.tag==='aux')&&
            b.getBoundingClientRect().height>=44&&getComputedStyle(b).borderTopStyle==='solid';
        })),true);
        for(const id of ids){
          assert.ok(!covered.has(id),id+' has only one Home category');
          covered.add(id);
        }
        assert.equal(ids.includes('acpe'),group==='rhythm','ACPE belongs only to Cardiac on Calculator Home');
        if(group==='rhythm'||group==='access'){
          const target=group==='access'?'txa':'acpe';
          assert.ok(ids.includes(target));
          await click(`[data-home-directive="${target}"] svg`);
          assert.equal(await page.locator('#homeDetailTitle').innerText(),target==='txa'?'Traumatic Hemorrhage (TXA)':'Acute Cardiogenic Pulmonary Edema');
          await click('[data-home-back]');
          assert.equal(await page.evaluate(()=>document.activeElement.dataset.homeDirective),target);
        }
        if(group==='painsedation'){
          assert.deepEqual(ids,['analgesia','nausea','combative','psed']);
          await click('[data-home-directive="nausea"]');
          assert.equal(await page.locator('#homeDetailTitle').innerText(),'Nausea / Vomiting');
          await click('[data-home-back]');
          assert.equal(await page.evaluate(()=>document.activeElement.dataset.homeDirective),'nausea');
        }
        await click('#homeProblemBack');
        assert.equal(await page.evaluate(()=>document.activeElement.dataset.homeGroup),group);
      }
      await page.fill('#homeSearch','ACPE');
      await click('#homeDirectiveList [data-home-directive="acpe"]');
      assert.equal(await page.innerText('#homeDetailTitle'),'Acute Cardiogenic Pulmonary Edema');
      await click('[data-home-back]');
      assert.equal(await page.inputValue('#homeSearch'),'ACPE');
      await page.fill('#homeSearch','');
      const directoryOnly=['oti','nti','sga','suction','cric','trauma'];
      assert.deepEqual([...covered,...directoryOnly].sort(),await page.evaluate(()=>DIR.map(d=>d.id).sort()),'Only airway procedures and trauma arrest are omitted from the Home shortcuts');
      await click('#homeOpenCritical');assert.equal(await page.evaluate(()=>activePane),'critical');assert.equal(await page.evaluate(()=>critScenario),null,'Generic Critical entry does not invent a scenario');await nav('calc');
      await page.locator('#homeSearch').fill('midazolam');await click('#homeDirectory [data-home-directive="seizure"]');await click('[data-home-back]');assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.mode),'start');assert.equal(await page.locator('#homeSearch').inputValue(),'midazolam','Detail Back restores the category-start search');await page.locator('#homeSearch').fill('');assert.equal(await page.locator('#homeDirectory [data-home-directive]').count(),0,'Empty start search does not append the A–Z directory');
      assert.deepEqual(await page.locator('#fieldNav button[data-pane]').evaluateAll(es=>es.map(e=>e.dataset.pane)),['calc','critical','dir','tools']);
      const old=await context.newPage();await old.goto(url+'/baseline.html');assert.deepEqual(await snapshot(page),await snapshot(old),'Clinical engine/results match the historical baseline with only the two approved Childbirth summary fields normalized');
      const currentRows=await renderedRows(page),oldRows=await renderedRows(old);assert.equal(currentRows.length,oldRows.length);
      for(let i=0;i<oldRows.length;i++)assert.deepEqual(currentRows[i],oldRows[i],`Clinical row DOM preserved: patient${JSON.stringify(oldRows[i].input)} ${oldRows[i].name} #${oldRows[i].index}`);
      await old.close();
      if(process.env.FIELD_MODELS_ONLY){console.log(`PASS ${name}: exact clinical/source models and medication/equipment DOM, allowing only the independently tested Lidocaine route labels and corrected stock display.`);await context.close();continue;}
      const expected=await page.evaluate(()=>[...DIR].sort((a,b)=>a.n.localeCompare(b.n,'en',{sensitivity:'base'})).map(d=>({id:d.id,name:d.n,tag:d.tag,pg:d.pg})));
      const summary=page.locator('#homePatientSummary');
      assert.equal(await summary.isVisible(),false);
      await patient(2,'');await click('#patientDone');
      assert.equal(await summary.evaluate(el=>el.open),false);
      const preview=summary.locator('summary .patient-vitals'),extra=summary.locator('.patient-summary-body');
      assert.equal(await preview.isVisible(),true);
      assert.equal(await extra.isVisible(),false);
      assert.deepEqual(await preview.locator('b').allTextContents(),['75–130','20–30','≥94']);
      await click('#homePatientSummary .patient-vitals >span:first-child b');
      assert.equal(await extra.isVisible(),true);
      for(const text of ['1–3 years','Estimated weight','14 kg','SBP < 74 mmHg','< 4.0 mmol/L','Yellow','verify with tape']){
        assert.ok((await summary.textContent()).includes(text),text);
      }
      assert.match(await summary.locator('.patient-vitals-source a').getAttribute('href'),/#page=27$/);
      await patient(1,10);await click('#patientDone');
      assert.ok((await summary.innerText()).includes('< 3.0 mmol/L'));
      await click('#fieldEditPatient');
      await page.locator('#ageIn').fill('28');
      assert.equal(await summary.isVisible(),false,'Invalid age and weight hide stale vitals');
      await page.locator('#wtIn').fill('80');await click('#patientDone');
      assert.equal(await preview.isVisible(),true);
      assert.equal(await extra.isVisible(),false);
      assert.match(await preview.innerText(),/HR \(PCS\)/);
      assert.match(await preview.innerText(),/Resting RR/);
      assert.deepEqual(await preview.locator('b').allTextContents(),['50–99','12–20','≥100']);
      await click('#homePatientSummary summary');
      assert.equal(await extra.isVisible(),true);
      assert.ok(!(await summary.innerText()).includes('Broselow'));
      await click('#homePatientSummary summary');
      assert.equal(await extra.isVisible(),false);
      assert.equal(await preview.isVisible(),true);
      await patient('',14);await click('#patientDone');
      assert.match(await summary.innerText(),/Age required/);
      assert.equal(await preview.isVisible(),false);
      assert.equal(await preview.textContent(),'');
      await click('#newPtTop');
      assert.equal(await summary.isVisible(),false);
      assert.equal(await summary.evaluate(el=>el.open),false);
      assert.equal(await summary.locator('.patient-summary-body').textContent(),'');
      await browse();assert.equal(expected.length,34);await assertDirectoryGroups(page,expected,'Secondary directory');
      await page.evaluate(()=>editPatient());await settle();assert.equal(await page.evaluate(()=>document.activeElement.id),'ageIn','Edit patient focuses the existing inline Age input');
      await patient(28,80);assert.equal(await page.evaluate(()=>critScenario),null,'Patient entry never assigns a Critical condition');
      await page.locator('#homeSearch').fill('Symptomatic Bradycardia');assert.equal(await page.locator('#homeDirectory [data-home-directive="brady"]').isVisible(),true);await page.locator('#homeSearch').fill('');
      // Calculator shows a treatment or procedure once. The complete directive stays in Reference.
      for(const directive of expected){
        await browse();await click(`#homeDirectory [data-home-directive="${directive.id}"]`);
        const view=page.locator('#homeDirectiveDetail');
        assert.equal(await view.locator('[data-home-reference],.home-reference,.dcard,.care-jump').count(),0,directive.name);
        assert.equal(await view.locator('h1').innerText(),directive.name);
        const reference=page.locator(`#dirList .dcard[data-id="${directive.id}"]`);
        assert.equal(await reference.count(),1);
        assert.ok(await reference.locator('.dir-source a').count()>0);
        if(await page.evaluate(n=>doseDirectiveNames.has(n),directive.name)){
          assert.equal(await view.locator('.dir-treatment').count(),0);
          assert.ok(await view.locator('.care-row,.home-empty').count()>0,directive.name);
        }else{
          assert.equal(await view.locator('.dir-treatment').count(),1);
          assert.ok(await view.locator('.dir-conditions,.dir-contra').count()===2);
          assert.equal(await view.locator('.dir-source').count(),1);
        }
        if(directive.id==='analgesia'){
          assert.equal(await view.locator('[data-home-reference],.home-reference,.dcard,.pain-criteria,.pain-patch,.warnbanner').count(),0);
          assert.equal(await view.locator('.care-row').count(),6);
          assert.equal(await view.locator('.care-row .rcond').filter({hasText:/unaltered/i}).count(),6);
          assert.equal(await view.locator('.care-row .rcontra').count(),6);
          assert.ok(await view.locator('.care-row .source-page').count()>0);
        }
        if(directive.id==='ivft')assert.doesNotMatch(await view.innerText(),/DKA/);
        if(directive.id==='cshock')assert.equal((await view.innerText()).match(/Contact BHP if/gi)?.length,1);
      }
      await page.evaluate(()=>FIELD_UI.openDirective('ivft'));
      await patient(4,18);await click('#patientDone');
      assert.equal((await page.locator('#homeDirectiveDetail').innerText()).match(/DKA/g)?.length,1);
      await page.evaluate(()=>FIELD_UI.openDirective('analgesia'));await settle();
      const painView=page.locator('#homeDirectiveDetail');
      for(const [age,weight,drugs] of [[11,30,'morphine, fentaNYL or ketamine'],[12,40,'ketamine'],[17,60,'ketamine'],[18,60,null]]){
        await patient(age,weight);await click('#patientDone');
        assert.equal(await painView.locator('.pain-criteria,.warnbanner,.home-reference,[data-home-reference]').count(),0);
        assert.equal(await painView.locator('.pain-patch').count(),drugs?1:0);
        if(drugs)assert.equal(await painView.locator('.pain-patch strong').innerText(),drugs);
      }
      await patient(28,80);await click('#patientDone');
      await browse();await click('#homeDirectory [data-home-directive="seizure"]');
      const seizure=page.locator('#pane-calc .row').filter({hasText:'Midazolam — active seizure'});assert.equal(await seizure.count(),1);assert.match(await seizure.innerText(),/5 mg/);assert.match(await seizure.innerText(),/10 mg/);assert.match(await seizure.innerText(),/Draw volume/i);
      await nav('critical');assert.equal(await page.evaluate(()=>critScenario),null);assert.notEqual(await page.locator('#critical').getAttribute('aria-modal'),'true');assert.notEqual(await page.locator('#critical').getAttribute('role'),'dialog');
      await click('#critPaths [onclick="selectCriticalGroup(\'rhythm\')"]');assert.equal(await page.evaluate(()=>critScenario),null);
      await click('#critPaths [data-path="brady"]');assert.equal(await page.evaluate(()=>critScenario),'brady');assert.match(await page.locator('#critContext').innerText(),/Cardiac/);
      await click('#critPt .crit-edit');
      await page.locator('#ageIn').fill('');await page.locator('#ageIn').pressSequentially('28',{delay:20});assert.equal(await page.locator('#ageIn').inputValue(),'28');assert.equal(await page.locator('#ageIn').evaluate(el=>el===document.activeElement),true,'Critical recompute does not steal focus between typed age digits');
      await page.locator('#wtIn').fill('');await page.locator('#wtIn').pressSequentially('80',{delay:20});assert.equal(await page.locator('#wtIn').inputValue(),'80');assert.equal(await page.locator('#wtIn').evaluate(el=>el===document.activeElement),true,'Critical recompute does not steal focus between typed weight digits');
      await page.locator('#wtIn').fill('2');await settle();assert.ok(await page.evaluate(()=>S.validation.length)>0);assert.equal(await page.locator('#critical .row').count(),0,'Invalid adult/weight combination exposes no calculated Critical cards');assert.equal(await page.locator('#crit-treatment').getAttribute('data-patient-validation'),'blocked');assert.equal(await page.locator('#crit-airway,#crit-electrical').count(),0,'Invalid input suppresses calculated equipment/electrical values as well');assert.equal(await page.locator('#crit-references').count(),1,'Source references remain available during input correction');assert.equal(await page.locator('#wtIn').evaluate(el=>el===document.activeElement),true);
      await page.locator('#wtIn').fill('80');await settle();assert.equal(await page.locator('#crit-treatment').getAttribute('data-patient-validation'),null);assert.ok(await page.locator('#crit-treatment .row').count()>0,'Correcting input restores the existing treatment pathway');assert.equal(await page.locator('#wtIn').evaluate(el=>el===document.activeElement),true);
      const atropine=page.locator('#crit-treatment .row').filter({hasText:'Atropine — symptomatic bradycardia'});assert.match(await atropine.innerText(),/1 mg IV/);assert.match(await atropine.innerText(),/5 mL/);
      assert.equal(await page.locator('#fieldNav').evaluate(el=>!!el.closest('[inert]')),false,'Critical does not inert the persistent navigation');
      const last=page.locator('#critical button,#critical a[href],#critical summary');await last.evaluateAll(es=>es.filter(el=>el.getClientRects().length&&!el.disabled&&(!el.closest('details:not([open])')||el.matches('summary'))).at(-1).focus());await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#critical')),false,'Critical is a region, not a keyboard focus trap');
      await nav('tools');await page.evaluate(()=>openTool('drip'));await page.locator('#dvol').fill('100');await page.locator('#dmin').fill('10');assert.match(await page.locator('#toolView').innerText(),/100 gtt\/min/);assert.deepEqual(await page.locator('#dset option').evaluateAll(es=>es.map(e=>e.value)),['10','60']);
      await nav('critical');assert.equal(await page.evaluate(()=>critScenario),'brady','Tab navigation preserves selected Critical condition');await nav('tools');assert.equal(await page.locator('#dvol').inputValue(),'100','Tool entry survives navigation');
      await nav('calc');await click('#homeProblemGrid [data-home-group="neurometab"]');assert.equal(await page.evaluate(()=>activePane),'calc');assert.equal(await page.evaluate(()=>critScenario),'brady','Home categories leave Critical selection intact');
      await click('[data-home-directive="seizure"]');assert.equal(await page.locator('#homeDetailTitle').innerText(),'Seizure');
      await page.evaluate(()=>closeTool());await patient(2,14);await browse();await click('#homeDirectory [data-home-directive="croup"]');
      const dex=page.locator('#pane-calc .row').filter({hasText:'Dexamethasone PO — croup'});assert.equal(await dex.count(),1);assert.match(await dex.innerText(),/7 mg/);assert.match(await dex.innerText(),/0.7 mL/);
      await nav('critical');await page.evaluate(()=>selectCriticalPath('tachy'));await settle();assert.ok(await page.locator('#crit-treatment .row').count()>0);assert.equal(await page.locator('#crit-treatment .row .field-stock').count(),0,'PDC pediatric Tachy rows must not present chart draw amounts as service-stock concentration');
      await page.evaluate(()=>FIELD_UI.openDirective('tachy'));await settle();assert.ok(await page.locator('#homeDirectiveDetail .home-dose-list .row').count()>0);assert.equal(await page.locator('#homeDirectiveDetail .home-dose-list .row .field-stock').count(),0,'Home PDC patch references also omit the service-stock strip');
      await nav('dir');assert.equal(await page.locator('#referenceTabs').isVisible(),true);await click('#referenceTabs [data-reference-pane="peds"]');assert.equal(await page.evaluate(()=>activePane),'peds');assert.equal(await page.locator('#pedsReferenceTabs').isVisible(),true);assert.ok(await page.locator('#pedBody .row').count()>0);assert.match(await page.locator('#pedBody').innerText(),/PDC reference band/i);await click('#pedsReferenceTabs [data-reference-pane="dir"]');assert.equal(await page.evaluate(()=>activePane),'dir');
      await page.locator('#dirSearch').fill('midazolam');assert.ok(await page.locator('#dirList .dcard').count()>0);assert.equal(await page.locator('#dirList .dcard:not(.open)').count(),0);await page.locator('#dirSearch').fill('');
      await click('#settingsTop');const stock=page.locator('#concList .settingsrow').filter({hasText:'atropine'});assert.equal(await stock.locator('input').count(),0);assert.match(await stock.innerText(),/0\.2 mg\/mL/);
      const originalStock=await page.evaluate(()=>CONC.midazolam.v),editable=page.locator('#concList .settingsrow').filter({hasText:'midazolam'}).locator('input');assert.equal(await editable.count(),1);
      await editable.fill(String(originalStock*2));await editable.dispatchEvent('change');assert.equal(await page.evaluate(()=>CONC.midazolam.v),originalStock*2);
      await patient(28,80);await page.evaluate(()=>FIELD_UI.openDirective('seizure'));await settle();assert.match(await page.locator('#homeDirectiveDetail .home-dose-list .row .rlM').first().innerText(),/0\.5 mL/,'Editable stock immediately refreshes Home draw volume');
      await click('#settingsTop');await editable.fill(String(originalStock));await editable.dispatchEvent('change');await browse();await click('#homeDirectory [data-home-directive="seizure"]');assert.equal(await page.evaluate(()=>CONC.midazolam.v),originalStock);assert.match(await page.locator('#homeDirectiveDetail .home-dose-list .row .rlM').first().innerText(),/1 mL/,'Restoring stock restores the original Home draw amount');
      await patient(2,14);
      const geometry=[];
      for(const size of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:844,height:390}])for(const daylight of [false,true])for(const large of [false,true]){
        await page.setViewportSize(size);await page.evaluate(({daylight,large})=>{document.body.classList.toggle('daylight',daylight);document.body.classList.toggle('large-text',large);},{daylight,large});
        await browse();await click('#homeDirectory [data-home-directive="seizure"]');let issues=await page.evaluate(inspectDoseLayout,'#pane-calc');if(issues.length)geometry.push({size,daylight,large,view:'home-detail',issues});
        await nav('critical');await page.evaluate(()=>selectCriticalPath('seizure'));await settle();issues=await page.evaluate(inspectDoseLayout,'#critical');if(issues.length)geometry.push({size,daylight,large,view:'critical',issues});
        issues=await page.evaluate(inspectShell);if(issues.length)geometry.push({size,daylight,large,view:'shell',issues});
        assert.equal(await page.locator('#ageIn').isVisible(),false,'Critical opens on the summary');
        await click('#critPt .crit-edit');
        assert.equal(await page.locator('#ageIn').isVisible(),true,'Age stays directly accessible in Critical');assert.equal(await page.locator('#wtIn').isVisible(),true,'Weight stays directly accessible in Critical');assert.equal(await patientEntry.evaluate(node=>node===document.getElementById('patientEntry')),true,'One original patient control node is reused');
        const primary=await page.locator('#fieldPatientControls').evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+1,rect:el.getBoundingClientRect().toJSON(),small:[...el.querySelectorAll('button,input,select')].filter(b=>b.getClientRects().length).filter(b=>{const r=b.getBoundingClientRect();return r.height<43.5||r.width<43.5;}).map(b=>b.id||b.textContent.trim())}));if(primary.overflow||primary.rect.left<0||primary.rect.right>size.width+1)geometry.push({size,daylight,large,view:'patient',issues:['Inline patient controls clipped']});if(primary.small.length)geometry.push({size,daylight,large,view:'patient',issues:primary.small.map(id=>'Small patient control '+id)});
      }
      assert.deepEqual(geometry,[],name+': field shell and doses readable in every display size');
      const highAcuity=[];
      for(const data of [{age:28,weight:80},{age:2,weight:14}]){
        await nav('calc');await patient(data.age,data.weight);
        for(const width of [320,430])for(const daylight of [false,true])for(const large of [false,true]){
          await page.setViewportSize({width,height:844});await page.evaluate(({daylight,large})=>{document.body.classList.toggle('daylight',daylight);document.body.classList.toggle('large-text',large);},{daylight,large});
          await nav('critical');
          for(const id of await page.evaluate(()=>CRIT_PATHS.map(path=>path.id))){
            await page.evaluate(id=>selectCriticalPath(id),id);await settle();const issues=await page.evaluate(inspectDoseLayout,'#critical');if(issues.length)highAcuity.push({patient:data,width,daylight,large,id,issues});
          }
          for(const id of ['rosc','brady','psed']){
            await page.evaluate(id=>FIELD_UI.openDirective(id),id);await settle();const issues=await page.evaluate(inspectDoseLayout,'#homeDirectiveDetail');if(issues.length)highAcuity.push({patient:data,width,daylight,large,home:id,issues});
          }
          await page.evaluate(()=>{FIELD_UI.showAllCalculations();for(const sec of document.querySelectorAll('#results .sec'))calcOpenState()[sec.dataset.sec]=true;renderResults();});await settle();
          const all=await page.evaluate(inspectDoseLayout,'#results');if(all.length)highAcuity.push({patient:data,width,daylight,large,home:'all-calculations',issues:all});
        }
      }
      assert.deepEqual(highAcuity,[],name+': all Critical paths and long infusion/sedation/All-calculation cards stay readable');
      const supporting=[];await nav('dir');await click('#referenceTabs [data-reference-pane="peds"]');
      const bands=await page.evaluate(()=>PEDS54.map(b=>({id:b.id,pg:b.pg,count:pedServiceMeds(b).length})));
      for(const width of [320,430])for(const daylight of [false,true])for(const large of [false,true]){
        await page.setViewportSize({width,height:844});await page.evaluate(({daylight,large})=>{document.body.classList.toggle('daylight',daylight);document.body.classList.toggle('large-text',large);},{daylight,large});
        for(const band of bands){
          await page.evaluate(id=>{PS.manual=true;PS.band=id;PS.query='';PS.patch=false;PS.pickerOpen=false;renderPeds();document.querySelector('#pedBody .ped-equipment').open=true;},band.id);await settle();
          assert.equal(await page.locator('#pedBody .row.pdc').count(),band.count,'Every service chart row remains available for '+band.id);
          const issues=await page.evaluate(inspectPedsLayout);if(issues.length)supporting.push({width,daylight,large,band:band.id,issues});
          const links=await page.locator('#pedBody a[href*="Pediatric_Dosing_Charts"]').evaluateAll(es=>es.map(a=>({href:a.href,printed:Number(a.dataset.page||a.textContent.match(/\bp\.?\s*(\d+)/i)?.[1])})));
          assert.ok(links.some(a=>new URL(a.href).hash==='#page='+(band.pg-55)),'Chart source opens its correct PDF page');
          for(const link of links)assert.equal(new URL(link.href).hash,'#page='+(link.printed-55),'Every PDC link retains its printed-page mapping');
        }
      }
      await nav('tools');const toolIds=await page.evaluate(()=>[...new Set([...TOOLS.map(tool=>tool.id),'shock','cows'])]);
      for(const width of [320,430])for(const daylight of [false,true])for(const large of [false,true]){
        await page.setViewportSize({width,height:844});await page.evaluate(({daylight,large})=>{document.body.classList.toggle('daylight',daylight);document.body.classList.toggle('large-text',large);},{daylight,large});
        for(const id of toolIds){
          await page.evaluate(id=>openTool(id),id);await settle();assert.ok(await page.locator('#toolView .toolpanel h3').count()>0,id+' tool contents remain available');
          const issues=await page.evaluate(inspectToolsLayout);if(issues.length)supporting.push({width,daylight,large,tool:id,issues});
          if(id==='gcs'){await page.locator('#gcsRows button').first().click();await click('#toolReset');assert.equal(await page.evaluate(()=>gcsSel.every(v=>v==null)),true);}
          if(id==='apgar'){await page.locator('#apRows button').first().click();await click('#toolReset');assert.equal(await page.evaluate(()=>apSel.every(v=>v==null)&&apElapsedMs===0),true);}
          if(id==='tbsa'){await page.locator('#tbsaRows button').first().click();await click('#toolReset');assert.equal(await page.evaluate(()=>!Object.values(tbsaOn).some(Boolean)&&Number(tbsaExtra)===0),true);}
          if(id==='drip'){await page.locator('#dvol').fill('100');await page.locator('#dmin').fill('10');await click('#toolReset');assert.equal(await page.locator('#dvol').inputValue(),'');assert.equal(await page.locator('#dmin').inputValue(),'');}
          if(id==='shock'){await page.locator('#siHR').fill('100');await page.locator('#siBP').fill('90');await click('#toolReset');assert.equal(await page.locator('#siHR').inputValue(),'');assert.equal(await page.locator('#siBP').inputValue(),'');}
          await page.evaluate(()=>closeTool());
        }
      }
      assert.deepEqual(supporting,[],name+': every Peds band and tool readable in both phone sizes/themes/text settings');
      await nav('tools');await page.evaluate(()=>openTool('gcs'));await page.locator('#gcsRows button').first().click();await click('#settingsTop');await click('#newPtTop');await settle();
      assert.equal(await page.evaluate(()=>S.ageVal),null);assert.equal(await page.evaluate(()=>S.wtVal),null);assert.equal(await page.evaluate(()=>critScenario),null);assert.equal(await page.evaluate(()=>hasToolInputs()),false);assert.equal(await page.evaluate(()=>PS.query),'');
      assert.deepEqual(await page.evaluate(()=>PS.sel),{});assert.deepEqual(await page.evaluate(()=>roscChecklistState),{});assert.equal(await page.evaluate(()=>S.query),'');assert.equal(await page.evaluate(()=>S.tool),null);
      assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.mode),'start');assert.equal(await page.evaluate(()=>FIELD_UI.directoryState.selectedId),null);assert.equal(await page.locator('#patientDialog').count(),0);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'ageIn','Accepted New patient reset focuses inline Age after Home navigation settles');
      assert.equal(await page.evaluate(()=>document.body.classList.contains('large-text')),true,'New patient preserves accessibility settings');assert.equal(await page.evaluate(()=>document.body.classList.contains('daylight')),true);
      const exactKey='Midazolam — seizure|IV/IO';
      const chooseExact=async(mode='age')=>{
        await nav('dir');await click('#referenceTabs [data-reference-pane="peds"]');
        await page.evaluate(({key,mode})=>{S.mode=mode;if(mode==='wt')document.getElementById('ageRow').classList.add('hide');PS.manual=true;PS.band=PEDS54.find(b=>b.wMin===12).id;renderPeds();useExactCalc(key);},{key:exactKey,mode});await settle();
        assert.equal(await page.locator('#patientDialog').count(),0,'Peds Exact uses the original inline controls, not a popup');assert.equal(await page.evaluate(()=>document.activeElement.id),mode==='wt'?'wtIn':'ageIn','Peds Exact focuses the correct inline patient field');assert.deepEqual(await page.evaluate(()=>pedsExactKeys),[exactKey]);
      };
      const resetPatient=async()=>{await click('#settingsTop');await click('#newPtTop');await settle();};
      await chooseExact();await page.locator('#ageIn').fill('4');await page.locator('#wtIn').fill('18');await settle();assert.deepEqual(await page.evaluate(()=>pedsExactKeys),[exactKey]);assert.equal(await page.locator('#results .row').filter({hasText:'Midazolam — active seizure'}).count(),1,'Inline entry immediately retains and updates the selected exact medication');
      await resetPatient();await chooseExact('wt');assert.equal(await page.evaluate(()=>document.activeElement.id),'wtIn','Weight-only handoff focuses visible weight input, not hidden age');await page.locator('#wtIn').fill('20');await settle();assert.deepEqual(await page.evaluate(()=>pedsExactKeys),[exactKey]);
      await resetPatient();await page.locator('#ageIn').fill('130');await page.locator('#wtIn').fill('20');await chooseExact();assert.ok(await page.evaluate(()=>S.validation.length)>0);
      assert.equal(await page.locator('#results .row').count(),0,'Invalid inline entry does not expose calculated medication cards');assert.equal(await page.locator('#results').getAttribute('data-patient-validation'),'blocked');assert.equal(await page.locator('#results .warnbanner.red[role="alert"]').isVisible(),true);assert.deepEqual(await page.evaluate(()=>pedsExactKeys),[exactKey]);
      await click('#homeInvalidPatientEdit');assert.equal(await page.evaluate(()=>document.activeElement.id),'ageIn');await page.locator('#ageIn').fill('5');await settle();assert.deepEqual(await page.evaluate(()=>pedsExactKeys),[exactKey],'Correcting invalid data preserves exact selection');assert.equal(await page.locator('#results').getAttribute('data-patient-validation'),null);assert.equal(await page.locator('#results .row').filter({hasText:'Midazolam — active seizure'}).count(),1,'Valid correction restores selected exact calculation');
      assert.deepEqual(focusFailures,[],name+': persistent inline patient-input focus');assert.deepEqual(errors,[]);console.log(`PASS ${name}: exact clinical baseline, category Home plus34 A–Z directives, persistent inline patient controls, Critical typing/navigation, Reference/Peds/tools/stock, resets and 320–844px normal/Large themes without dosage columns.`);
    }finally{await browser.close();}
  }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
