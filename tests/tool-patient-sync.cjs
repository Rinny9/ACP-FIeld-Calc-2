// Requires Playwright; TEST_WEBKIT=1 includes WebKit and CHROME_PATH can select Chrome.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..');
const assets=new Map(['index.html','field-ui.css','dilution.js','field-shell.js','field-home.js','manifest.webmanifest','icon.svg']
  .map(file=>[file,fs.readFileSync(path.join(root,file))]));
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!assets.has(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8');
  res.end(assets.get(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  for(const engine of process.env.TEST_WEBKIT?['chromium','webkit']:['chromium']){
    const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true,...(engine==='chromium'&&process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
    try{
      const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
      page.setDefaultTimeout(4500);
      page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const click=async selector=>{await page.locator(selector).click();await settle();};
      const tools=()=>click('#fieldNav [data-pane="tools"]');
      const open=id=>click(`#toolHome [onclick="openTool('${id}')"]`);
      const edit=async(field,value)=>{await click('#fieldEditPatient');await page.locator(field).fill(value);await tools();};
      const assertDopamineRates=async(weight,flows)=>{
        const chart=page.locator('#toolView .dopamine-chart');
        assert.match(await chart.innerText(),new RegExp(`${weight} kg`));
        const rows=await chart.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[
          Number(row.dataset.dose),Number(row.cells[1].textContent),Number(row.cells[2].firstChild.textContent)
        ]));
        assert.deepEqual(rows,[5,10,15,20].map((d,i)=>[d,flows[i],Math.round(flows[i]*100/60)/100]));assert.equal(await chart.locator('tr[data-dose="2"]').count(),0);assert.doesNotMatch(await chart.textContent(),/Ref only|2 mcg\/kg\/min/);assert.match(await chart.innerText(),/60 gtt\/mL microdrip only/);
      };
      await page.locator('#ageIn').fill('28');await page.locator('#wtIn').fill('80');
      await tools();await open('dopa');
      await assertDopamineRates(80,[30,60,90,120]);
      await edit('#wtIn','40');
      assert.equal(await page.locator('#toolView').innerText(),'');
      assert.match(await page.locator('#toolPatientNotice').innerText(),/Patient updated.*DOPamine Drip/);
      assert.equal(await page.evaluate(()=>S.tool),null);
      await open('dopa');
      await assertDopamineRates(40,[15,30,45,60]);
      assert.equal(await page.locator('#toolPatientNotice').count(),0);
      await edit('#ageIn','10');
      assert.match(await page.locator('#toolPatientNotice').innerText(),/DOPamine Drip/);
      await open('dopa');await click('#allToolsBack');await open('tbsa');
      await click('#tbsaRows button:has-text("Right arm")');
      assert.match(await page.locator('#parklandOut').innerText(),/1,440 mL/);
      await edit('#wtIn','30');
      assert.equal(await page.locator('#toolView').innerText(),'');
      assert.match(await page.locator('#toolPatientNotice').innerText(),/Burn TBSA/);
      await open('tbsa');
      assert.equal(await page.locator('#tbsaTotal').innerText(),'0%');
      await click('#tbsaRows button:has-text("Right arm")');
      assert.match(await page.locator('#parklandOut').innerText(),/1,080 mL/);
      await click('#tbsaAge [data-a="child"]');await click('#allToolsBack');await open('tbsa');
      assert.equal(await page.locator('#tbsaAge button.on').getAttribute('data-a'),'child');
      assert.match(await page.locator('#tbsaRows button').first().innerText(),/18%/);
      await click('#allToolsBack');await open('drip');
      await page.locator('#dvol').fill('1000');await page.locator('#dmin').fill('60');
      const dripBefore=await page.locator('#dripOut').innerText();
      assert.match(await page.locator('#dripLbl').innerText(),/167 gtt\/min/);
      await edit('#wtIn','35');
      assert.equal(await page.evaluate(()=>S.tool),'drip','Patient-independent tool remains open');
      assert.equal(await page.locator('#dvol').inputValue(),'1000');
      assert.equal(await page.locator('#dripOut').innerText(),dripBefore);
      await page.locator('#dvol').fill('1');await page.locator('#dmin').fill('120');
      assert.equal(await page.locator('#dripOut').innerText(),'Below 1');
      assert.match(await page.locator('#dripLbl').innerText(),/below whole-drop timing/);
      await page.locator('#dvol').fill('');assert.equal(await page.locator('#dripOut').innerText(),'—');
      await click('#allToolsBack');await open('dopa');await edit('#wtIn','36');
      assert.equal(await page.locator('#toolPatientNotice').count(),1);
      await click('#newPtTop');await tools();
      assert.equal(await page.locator('#toolPatientNotice').count(),0,'New patient removes old notice');
      assert.equal(await page.locator('#toolView').innerText(),'');
      await open('dopa');
      assert.match(await page.locator('#toolView').innerText(),/Enter a weight on the Calculator tab/);
      assert.equal(await page.locator('#toolView .dopamine-chart').count(),0,'Missing weight must not display calculated DOPamine rows');
      assert.doesNotMatch(await page.locator('#toolView').innerText(),/\b2 mcg\/kg\/min|\d+ mL\/hr/);
      await page.evaluate(()=>{S.ageVal=1;S.wtVal=2;recompute();openTool('dopa');});
      const low=page.locator('#toolView .dopamine-chart');
      assert.match(await low.innerText(),/Below 1 gtt/);
      assert.equal(await low.locator('tr[data-dose="5"] td').first().innerText(),'0.75');
      assert.equal(await low.locator('tr[data-dose="5"] td').last().innerText(),'—');
      for(const [id,age,weight,show] of [['rosc',7,20,false],['rosc',8,24,true],['brady',17,55,false],['cshock',17,55,false],['cshock',18,60,true],['brady',20,null,false],['rosc',20,10,false]]){
        await page.evaluate(([id,age,weight])=>{S.ageVal=age;S.wtVal=weight;recompute();switchPane('critical');selectCriticalPath(id);},[id,age,weight]);
        assert.equal(await page.locator('#crit-treatment .dopamine-chart').count(),Number(show),id+' '+age+' '+weight);
      }
      // Screenshot scenario: the shared Critical and Tools chart must present
      // only four existing calculation rows with the same values at 98 kg.
      await page.evaluate(()=>{S.ageVal=28;S.wtVal=98;recompute();switchPane('critical');selectCriticalPath('cshock');});
      const criticalChart=page.locator('#crit-treatment .dopamine-chart');
      assert.deepEqual(await criticalChart.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[Number(r.dataset.dose),Number(r.cells[1].textContent),Number(r.cells[2].firstChild.textContent)])),[[5,37,.62],[10,74,1.23],[15,110,1.83],[20,147,2.45]]);
      assert.match(await criticalChart.innerText(),/98 kg/);assert.match(await criticalChart.innerText(),/60 gtt\/mL microdrip only/);
      assert.doesNotMatch(await criticalChart.textContent(),/Ref only|2 mcg\/kg\/min/);assert.equal(await criticalChart.locator('tr[data-dose="2"]').count(),0);
      assert.deepEqual(errors,[]);
      console.log(`PASS ${engine}: DOPamine 5/10/15/20 controller and gravity rates and weight gate, patient-dependent Tools invalidation, current-weight recalculation, retained independent inputs, TBSA mode and low-rate drip guard.`);
    }finally{await browser.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
