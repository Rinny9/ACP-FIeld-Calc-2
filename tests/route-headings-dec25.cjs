const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),previous='834704594bcc7d4afa8b093c1e4415383b967bee';
const prior=f=>execFileSync('git',['show',previous+':'+f],{cwd:root,encoding:'utf8'});
assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').replaceAll('2026.12.25.12','2026.12.25.11'),prior('index.html'),'Clinical engine, all calculation and reference strings unchanged');
assert.equal(fs.readFileSync(path.join(root,'dilution.js'),'utf8'),prior('dilution.js'));
const files=['index.html','sw.js','field-shell.js','field-home.js','field-ui.css','dilution.js','icon.svg','manifest.webmanifest'];
const server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!files.includes(f))return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(path.join(root,f)));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 for(const width of [320,390,430]){
  const p=await b.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});p.setDefaultTimeout(8000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.fill('#ageIn','20');await p.fill('#wtIn','90');await p.click('#patientDone');
  const open=async(id,critical=false)=>{await p.evaluate(([id,crit])=>{if(crit){switchPane('critical');selectCriticalPath(id);}else FIELD_UI.openDirective(id);},[id,critical]);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return p.locator(critical?'#crit-treatment':'#homeDirectiveDetail');};
  const find=(region,name)=>region.locator('.care-row').filter({has:p.locator('.rname',{hasText:name})});
  const verify=async(region,name,route,dose,options={})=>{
    const card=find(region,name);assert.equal(await card.count(),1,name);assert.equal(await card.locator('.care-drug .rname .med-route').first().innerText(),route,name);
    assert.ok(await card.locator('.care-drug .rname .med-route').first().isVisible());
    const values=await card.locator('.rmain>.rdose,.rseq .rsv>.num:not(.rsml)').allTextContents();
    if(dose)assert.deepEqual(values,dose,name);
    assert.equal(await card.locator('.rmain>.rdose .med-route,.rseq .rsv>.num:not(.rsml) .med-route').count(),0,name+' no redundant route');
    if(options.check)assert.match(await card.innerText(),options.check);
    assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' fits');
    return card;
  };
  for(const crit of [false,true]){
   let region=await open('tachy',crit);
   await verify(region,'Adenosine','IV',['6 mg','12 mg'],{check:/2 min/});
   await verify(region,'Amiodarone','IV',['150 mg over 10 min'],{check:/BHP patch/i});
   await verify(region,'Lidocaine','IV',['135 mg','67.5 mg'],{check:/BHP patch/i});
   region=await open('brady',crit);await verify(region,'Atropine','IV',['1 mg']);await verify(region,'DOPamine','IV',['Start 5 mcg/kg/min']);
   region=await open('acpe',crit);const nitro=await verify(region,'Nitroglycerin','SL',null);assert.match(await nitro.locator('.rlL').first().innerText(),/IV\/hx/i);
   region=await open('hyperk',crit);await verify(region,'Calcium gluconate','IV/IO/CVAD',['1 g over 2–3 min'],{check:/gtt\/sec/});
   region=await open('hypogly',crit);await verify(region,'Dextrose D10W','IV',['18 g']);await verify(region,'Dextrose D50W','IV',['25 g']);
   region=await open('adrenal',crit);await verify(region,'Hydrocortisone','IM/IV/IO/CVAD',['100 mg']);
   region=await open('bronch',crit);await verify(region,'Dexamethasone','PO/IM/IV',['8 mg']);
   region=await open('allergy',crit);await verify(region,'DiphenhydrAMINE','IV/IM',['50 mg']);
   region=await open(crit?'pain':'analgesia',crit);await verify(region,'FentaNYL','IV/IN',['25–75 mcg']);await verify(region,'Morphine','IV/SC',['2–10 mg']);
   const ketamine=find(region,'Ketamine');assert.equal(await ketamine.locator('.rname .med-route').count(),0);assert.deepEqual(await ketamine.locator('.rlL .med-route').allTextContents(),['IV','IN']);assert.ok(await ketamine.locator('.rline').first().locator('.timed-bag').count());
   region=await open('seizure',crit);assert.deepEqual(await find(region,'Midazolam').locator('.rlL .med-route').allTextContents(),['IV/IO','IM/IN/buccal']);
   region=await open('opioid',crit);assert.deepEqual(await find(region,'Naloxone').filter({has:p.locator('.rline')}).locator('.rlL .med-route').allTextContents(),['IV/IO','IM','IN','SC']);
   region=await open('psed',crit);assert.deepEqual(await find(region,'Procedural sedation').locator('.rlL .med-route').allTextContents(),['IV/IO/CVAD/IN','IV/IO/CVAD/IN']);
   region=await open('arrest',crit);const lidocaine=await verify(region,'Lidocaine','IV/IO/CVAD',null);assert.match(await lidocaine.innerText(),/Alternative route · endotracheal tube \(ETT\)/);
   region=await open('rosc',crit);await verify(region,'NS bolus','IV/IO/CVAD',['900 mL']);await verify(region,'DOPamine','IV',['Start 5 mcg/kg/min']);
  }
  let region=await open('ischemia');await verify(region,'ASA','PO',['160–162 mg chewed']);await verify(region,'Nitroglycerin','SL',['0.3–0.4 mg']);await verify(region,'Morphine','IV',['2 mg']);
  region=await open('nausea');await verify(region,'Ondansetron','PO',['4 mg']);await verify(region,'DimenhyDRINATE','IV/IM',['25 mg or 50 mg']);
  region=await open('txa');const txa=find(region,'TXA');assert.deepEqual(await txa.locator('.rlL .med-route').allTextContents(),['IV','IM']);assert.equal(await txa.locator('.rname .med-route').count(),0);assert.equal(await txa.locator('.rline').last().locator('.timed-bag').count(),0);
  region=await open('ob');await verify(region,'Oxytocin','IM',['10 units']);
  // Both themes and enlarged text, nothing new overlaps or clips on phone.
  for(const large of [false,true])for(const day of [false,true]){
   await p.evaluate(([large,day])=>{applyLargeText(large);applyDaylight(day)},[large,day]);region=await open('tachy',true);const adeno=await verify(region,'Adenosine','IV',['6 mg','12 mg']);assert.equal(await adeno.locator('.rname .med-route').evaluate(e=>getComputedStyle(e).color),day?'rgb(18, 115, 46)':'rgb(181, 255, 134)');
  }
  // Existing pediatric chart headers and BHP gates are untouched.
  await p.evaluate(()=>editPatient());await p.fill('#ageIn','6');await p.fill('#wtIn','22');await p.click('#patientDone');region=await open('tachy',true);
  assert.match(await p.locator('#critContent').innerText(),/MANDATORY BHP PATCH/);assert.match(await find(region,'Adenosine').locator('.rname').innerText(),/IV fast push/);assert.equal(await region.locator('.rname').filter({hasText:/Adenosine.*SVT/}).count(),0);
  await p.evaluate(()=>switchPane('peds'));assert.ok(await p.locator('#pedBody .rname .med-route').count()>0);
  assert.deepEqual(errors,[]);console.log('PASS',width,'px all shared routes, differing regimens, infusions, BHP notes, source charts, themes and large text');await p.close();
 }
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
