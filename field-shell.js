// Presentation/navigation layer. Clinical engine and reference data stay in index.html.
(()=>{
  'use strict';
  document.body.classList.add('field-interface');
  if(navigator.standalone)document.body.classList.add('ios-standalone');
  const svg=content=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
  const icons={settings:svg('<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 4 2 2v4l4 2 3-1 3 1 4-2v-4l2-2-2-4-3-1-1-3H9Z"/>'),close:svg('<path d="m6 6 12 12M18 6 6 18"/>'),arrow:svg('<path d="m14 6-6 6 6 6"/>'),heart:svg('<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11Z"/><path d="M4 11h4l2-4 3 8 2-4h5"/>')};
  const UI=window.FIELD_UI={icons,sync,editPatient:openPatient};
  const header=document.querySelector('body>header');header.classList.add('field-header');
  header.querySelector('h1').textContent='ACP Field';header.querySelector('.subtitle').textContent='Ontario ALS PCS 5.4';header.querySelector('.logo').innerHTML=icons.heart;
  const globalDisplay=document.createElement('div');globalDisplay.id='globalDisplay';globalDisplay.innerHTML=displayControlHTML('global');header.querySelector('.hdr-right').prepend(globalDisplay);
  $('settingsTop').innerHTML=icons.settings;$('settingsTop').setAttribute('aria-label','Settings, service stock and app information');
  const offlineRow=document.createElement('div');offlineRow.className='settingsrow';offlineRow.innerHTML='<div class="sl">Offline pack<small>Source PDFs need internet or downloaded copies</small></div>';offlineRow.append($('offlineStatus'));$('pane-info').querySelector('.inputcard').prepend(offlineRow);

  // Keep one live set of the original inputs. Moving these nodes preserves
  // their input handlers, focus and validation without duplicate patient state.
  const patientControls=document.createElement('section');patientControls.id='fieldPatientControls';patientControls.setAttribute('aria-labelledby','fieldPatientTitle');
  patientControls.innerHTML='<div class="field-patient-panel"><div class="field-patient-heading"><h2 id="fieldPatientTitle">Patient information</h2><span>Updates as you type</span></div></div>';
  patientControls.firstElementChild.append($('patientEntry'));header.after(patientControls);
  $('patientEntry').querySelector('.inputintro').hidden=true;$('patientContinue').hidden=true;
  $('wtOpt').hidden=true;$('ageIn').placeholder='Age';$('wtIn').placeholder='Weight';
  $('ageUnit').setAttribute('aria-label','Age unit');$('ageUnit').previousElementSibling.textContent='Age unit';
  $('wtRow').querySelector('.field:last-child label').textContent='Weight unit';
  for(const [rowId,labelId]of [['ageRow','patientAgeLabel'],['wtRow','patientWeightLabel']]){const row=$(rowId);row.querySelector('label').id=labelId;row.setAttribute('role','group');row.setAttribute('aria-labelledby',labelId);}
  $('wtRow').querySelector('.unitseg').setAttribute('role','group');
  $('advancedToggle').setAttribute('aria-controls','advancedPatient');
  $('sexIn').previousElementSibling.textContent='Sex (adult airway)';$('htIn').previousElementSibling.textContent='Height (cm)';
  $('patientEntry').insertBefore($('estNote'),$('advancedToggle'));
  for(const input of [$('ageIn'),$('wtIn')])input.setAttribute('aria-describedby','estNote');
  // One set of live inputs, with a persistent summary and reset action.
  const reset=$('newPtTop'),actions=document.createElement('div');
  actions.className='patient-actions';
  actions.innerHTML='<button id="fieldEditPatient" type="button" class="ptedit" aria-controls="fieldPatientControls">Enter patient</button>';
  actions.append(reset);
  $('ptcard').replaceChildren(actions);
  $('fieldEditPatient').onclick=openPatient;
  const done=document.createElement('button');
  done.type='button';done.id='patientDone';done.textContent='Done';
  patientControls.querySelector('.field-patient-heading span').replaceWith(done);
  function setEntry(open){
    patientControls.hidden=!open;
    for(const button of document.querySelectorAll('#fieldEditPatient,#critPt .crit-edit'))button.setAttribute('aria-expanded',String(open));
  }
  function finishEntry(){
    if(S.validation.length)return;
    setEntry(false);
    const critical=activePane==='critical';
    (critical?$('critical'):window).scrollTo(0,0);
    (critical?$('critPt').querySelector('.crit-edit'):$('fieldEditPatient')).focus({preventScroll:true});
  }
  done.onclick=finishEntry;
  patientControls.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();finishEntry();}
  });
  // Wait for the tap to land before moving the content under a finger.
  let tapping=false;
  document.addEventListener('pointerdown',()=>{tapping=true;},true);
  document.addEventListener('pointercancel',()=>{tapping=false;},true);
  document.addEventListener('pointerup',()=>{tapping=false;},true);
  document.addEventListener('click',e=>{
    if(!patientControls.hidden&&!S.validation.length&&!patientControls.contains(e.target)&&
       !e.target.closest('#fieldEditPatient,.crit-edit,#newPtTop'))setEntry(false);
  },true);
  patientControls.addEventListener('focusout',()=>{
    if(tapping)return;
    requestAnimationFrame(()=>{
      if(!tapping&&!patientControls.contains(document.activeElement)&&!S.validation.length)setEntry(false);
    });
  });
  // Swiping past the entry panel also leaves it. Preserve the visible content
  // on browsers without scroll anchoring, without interrupting input focus.
  function checkEntryScroll(){
    if(patientControls.hidden||S.validation.length||patientControls.contains(document.activeElement))return;
    const critical=activePane==='critical',edge=critical?document.querySelector('.crit-sticky'):header;
    if(patientControls.getBoundingClientRect().bottom>edge.getBoundingClientRect().bottom)return;
    const anchor=critical?$('critContent'):document.querySelector('main');
    const before=anchor.getBoundingClientRect().top;
    setEntry(false);
    (critical?$('critical'):window).scrollBy(0,anchor.getBoundingClientRect().top-before);
  }
  window.addEventListener('scroll',checkEntryScroll,{passive:true});
  $('critical').addEventListener('scroll',checkEntryScroll,{passive:true});
  const baseEntryState=renderEntryState;renderEntryState=function(){S.entryCollapsed=false;baseEntryState();$('advancedToggle').innerHTML=`<span>Airway details (optional)<small>Adult ETT and ideal body weight</small></span><span class="field-airway-toggle-mark" aria-hidden="true">${S.advancedOpen?'−':'+'}</span>`;};
  const baseEstNote=renderEstNote;renderEstNote=function(){baseEstNote();if($('estNote').textContent==='Doses recompute live as you type.')$('estNote').style.display='none';};
  function placePatientControls(){
    if(activePane==='critical'){
      const sticky=$('critical').querySelector('.crit-sticky');if(patientControls.previousElementSibling!==sticky)sticky.after(patientControls);
    }else if(patientControls.previousElementSibling!==header)header.after(patientControls);
  }
  function openPatient(){
    closeCriticalPicker(false);
    placePatientControls();setEntry(true);renderEntryState();renderEstNote();
    if(activePane==='critical')$('critical').scrollTo({top:0,behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});
    const input=$(S.mode==='wt'?'wtIn':'ageIn');input.focus({preventScroll:true});
  }
  window.editPatient=openPatient;window.criticalEditPatient=openPatient;
  $('newPtTop').onclick=()=>{const before=S.pt;newPatient();if(S.pt!==before){UI.goHome?.();requestAnimationFrame(openPatient);}};

  const summary=document.createElement('div');
  summary.className='field-patient-main';$('ptcard').prepend(summary);
  renderPtBar=function(){
    const p=S.pt,has=p&&(p.weightKg!=null||p.ageYears!=null),weight=p?.weightKg!=null?`${fmt(p.weightKg)}<span>kg</span>`:'—';
    const age=p?.ageYears!=null?critAgeLabel(p):'Age not entered';
    const kind=p?.isPeds==null?'Age required':p.isPeds?'Pediatric':'Adult',source=p?.weightKg!=null?(p.weightSrc==='entered'?(S.wtUnit==='lb'?'Entered in lbs · converted to kg':'Entered weight'):'ESTIMATED · Verify weight'):'Weight not entered';
    summary.innerHTML=`<div class="field-weight"><small class="field-summary-label">Weight used</small><div class="num">${weight}</div></div><div class="field-patient-meta">${has?esc(age)+' · '+esc(kind):'Patient not entered'}<small>${esc(source)}</small></div>`;
    $('ptcard').classList.toggle('empty-patient',!has&&!S.validation.length);
    $('fieldEditPatient').textContent=has?'Edit patient':'Enter patient';
    done.disabled=!!S.validation.length;
    if(S.validation.length)setEntry(true);
    $('ptcard').classList.toggle('field-estimated',!!p?.weightKg&&p.weightSrc!=='entered');
  };
  const pencil=svg('<path d="m15 5 4 4M4 20l4-1L21 6l-3-3L5 16Z"/>');
  const lungs=svg('<path d="M12 2v8m-4 3 4-4 4 4M9 7C6 6 2 14 2 19c0 3 8 1 8-3V8Zm6 0c3-1 7 7 7 12 0 3-8 1-8-3V8Z"/>');
  const baseCriticalPatient=critPatientCard;
  critPatientCard=function(p){
    const has=p&&(p.ageYears!=null||p.weightKg!=null);
    if(!has||S.validation.length)return baseCriticalPatient(p);
    const estimated=p.weightKg!=null&&p.weightSrc!=='entered';
    const tube=critEssentialAirway(p).find(r=>r.name.startsWith('ETT —'));
    const size=tube?.dose.split(' (')[0];
    const airwayLabel=tube?'ETT '+(tube.name.includes('uncuffed')?'uncuffed ':p.ageYears<=12?'cuffed ':'')+size:'Age required';
    const group=p.isPeds==null?'Age required':p.isPeds?'Pediatric':'Adult';
    return `<button type="button" class="crit-edit crit-ptmain" onclick="criticalEditPatient()" aria-controls="fieldPatientControls" aria-expanded="${!patientControls.hidden}">
      <span class="preview-label">${svg('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>')}${group} ${pencil}</span>
      <span class="cpw num">${p.ageYears!=null?esc(critAgeLabel(p))+' <i></i> ':''}${p.weightKg!=null?fmt(p.weightKg)+' kg':'Weight required'}</span>
      ${estimated?'<span class="preview-estimate">Estimated weight</span>':''}
      <span class="edit-hint">Edit patient</span></button>
      <button type="button" id="airwayPreview" data-jump="crit-airway">
      <span class="preview-label">${lungs}Airway${svg('<path d="m6 9 6 6 6-6"/>')}</span>
      <span class="num">${esc(airwayLabel)}</span></button>`;
  };
  const shortcuts=document.createElement('div');
  shortcuts.id='criticalJumps';shortcuts.hidden=true;
  shortcuts.setAttribute('role','group');shortcuts.setAttribute('aria-label','Jump to arrest treatment');
  shortcuts.innerHTML=[
    ['defibStart','Defib',svg('<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>')],
    ['drugStart','Drugs',svg('<path d="m16 3 5 5m-2.5-2.5-4 4M10 6l8 8M12 8l-8 8 4 4 8-8M6 18l-4 4m6-10 2 2"/>')],
    ['crit-airway','Airway',lungs]
  ].map(([id,label,icon])=>`<button type="button" data-jump="${id}">${icon}${label}</button>`).join('');
  $('critPicker').before(shortcuts);
  $('critical').addEventListener('click',e=>{
    const jump=e.target.closest('[data-jump]');
    if(!jump)return;
    closeCriticalPicker(false);
    let target=$(jump.dataset.jump);
    if(target?.id==='defibStart'&&!target.childElementCount)target=$('defibCard');
    if(!target)return;
    const panel=$('critical'),edge=panel.querySelector('.crit-sticky').getBoundingClientRect().bottom;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    panel.scrollTop+=target.getBoundingClientRect().top-edge-8;
  });
  // The calculator already supplies route groups. Never deduplicate on a
  // rounded number: sequences, different drugs and titrations can look alike.
  const careSymbols={
    rcond:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    rcontra:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    rsub:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
    'care-pearls':'<path d="M12 3 3 9l9 12 9-12-9-6ZM3 9h18M12 3 8 9l4 12 4-12-4-6Z"/>'
  };
  function scheduleLayout(row,r){
    const repeat=row.querySelector('.rrep');
    if(!repeat)return;
    const parts=repeat.textContent.split(' · ');
    const lines=[...row.querySelectorAll('.rline')];
    const seizure=r.name==='Midazolam — active seizure';
    // Only split limits when both named route groups and their order agree.
    const caps=lines.length===2&&(
      seizure&&r.lines[0].l.startsWith('IV/IO (')&&r.lines[1].l.startsWith('IM/IN/buccal (')
        ?parts[0].match(/^max ([\d.]+ mg) IV \/ ([\d.]+ mg) IM-IN$/)
        :/^Ketamine /.test(r.name)&&r.lines[0].l.startsWith('IV (')&&r.lines[1].l.startsWith('IN (')
          ?parts[0].match(/^max ([\d.]+ mg) IV \/ ([\d.]+ mg) IN$/):null);
    if(caps){
      parts.shift();
      lines.forEach((line,i)=>{
        const label=line.querySelector('.rlL');
        label.setAttribute('role','heading');label.setAttribute('aria-level','4');
        label.insertAdjacentHTML('beforeend',`<span class="care-cap">Single max ${doseTextHTML(caps[i+1])}</span>`);
      });
    }
    // Leave complex or conditional instructions verbatim, including patch points.
    const stats=[],other=[];
    for(const part of parts){
      let m;
      if((m=part.match(/^q(\d+(?:[–-]\d+)?) min( PRN)?$/))){
        const label=r.name==='EPINEPHrine IM — anaphylaxis'?'Minimum interval':'Repeat interval';
        stats.push([label,m[1]+' min'+(m[2]||'')]);
      }
      else if((m=part.match(/^max (\d+)(?: doses)?$/))&&(+m[1]<=6)&&!/^DOPamine/.test(r.name))stats.push(['Max doses',m[1]]);
      else if(part==='×1')stats.push(['Max doses','1']);
      else if((m=part.match(/^max (?:single )?(\d+(?:\.\d+)? (?:mg|mcg|g)(?: \([\d,.]+ mL\))?)$/)))stats.push(['Single max',m[1]]);
      else if((m=part.match(/^(?:max (?:total|cumulative)|cum) ([\d,.]+ (?:mg|mcg|g))$/)))stats.push(['Cumulative max',m[1]]);
      else other.push(part);
    }
    if(stats.length){
      repeat.insertAdjacentHTML('beforebegin',`<dl class="care-stats">${stats.map(([label,value])=>`<div><dt>${label}</dt><dd>${doseTextHTML(value)}</dd></div>`).join('')}</dl>`);
    }
    if(other.length)repeat.textContent=other.join(' · ');else repeat.remove();
  }
  function careLayout(row,r){
    row.classList.add('care-row');
    if(r.jumpId)row.id=r.jumpId;
    scheduleLayout(row,r);
    // Longer ranges, formulations and precision warnings get full-width lines.
    const compact=(dose,draw)=>/^\d{1,3}(?:\.\d{1,2})? (?:g|mcg|mg)(?: IV| IM| PO)?$/.test(dose)&&/^\d{1,3}(?:\.\d{1,2})? mL$/.test(draw);
    const main=row.querySelector('.rmain');
    // Multi-route amounts that arrive in one dose string are already one
    // regimen. Move the complete route suffix intact into a static heading.
    const grouped=main&&String(r.dose).match(/^(.*\b(?:mg|mcg|units?)) ((?:IV|IO|IM|IN|PO|SC|SL|BUC|CVAD)(?:\/(?:IV|IO|IM|IN|PO|SC|SL|BUC|CVAD))+)$/);
    if(grouped){
      main.insertAdjacentHTML('beforebegin',`<div class="care-route" role="heading" aria-level="4">${esc(grouped[2])}</div>`);
      main.querySelector('.rdose').innerHTML=doseTextHTML(grouped[1]);
    }
    if(compact(grouped?grouped[1]:r.dose,r.ml))main?.classList.add('care-pair');
    for(const [i,line] of row.querySelectorAll('.rline').entries()){
      const v=r.lines[i];
      // A calculated route still needs its name and maximum in compact mode.
      const rule=r.critical&&v.m&&v.l.match(/^(.+?)( \([\d.]+ (?:mg|mcg)\/kg\))$/);
      if(rule){
        const label=line.querySelector('.rlL');
        label.firstChild.textContent=rule[1];
        label.firstChild.after(Object.assign(document.createElement('span'),{className:'crit-extra',textContent:rule[2]}));
      }
      if(v.stock){
        // Keep each vial strength and schedule with its own medication.
        const vial=CONC[v.stock],badge=document.createElement('span');
        badge.className='care-cap route-stock';
        badge.textContent=vial.v+' '+vial.unit;
        line.querySelector('.rlL').append(badge);
        const label=line.querySelector('.draw-label');
        if(label&&v.d.startsWith('up to ')){
          if(v.m.includes('\n'))label.textContent='Maximum draw volume';
          else label.after('up to ');
        }
        if(label&&v.d.length<=11&&/^\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)? mL$/.test(v.m)&&v.m.length<=10)
          line.classList.add('care-pair','route-pair');
      }else if(compact(v.d,v.m))line.classList.add('care-pair');
    }
    const dose=document.createElement('div'),guide=document.createElement('div');
    dose.className='care-dose';guide.className='care-guide';
    const header=document.createElement('div');header.className='care-drug';
    const name=row.querySelector('.rname'),stock=row.querySelector('.field-stock');
    if(r.name.includes(' — ')&&name.firstChild?.nodeType===Node.TEXT_NODE){
      const cut=r.name.indexOf(' — ');
      const title=document.createElement('span');
      title.append(r.name.slice(0,cut));
      const context=document.createElement('span');context.className='care-purpose';
      context.textContent=r.name.slice(cut);title.append(context);
      name.firstChild.replaceWith(title);
    }
    header.append(name);
    if(stock){
      const detail=stock.textContent.replace(/^Concentration used · /,'');
      const match=detail.match(/^[^:·]+: ([\d.]+ (?:mg|mcg|units|mEq|mmol)\/mL)$/);
      if(match&&r.name!=='Lidocaine (if not amiodarone)'){
        stock.title=detail;stock.textContent=match[1];
      }else stock.textContent=detail;
      header.append(stock);
    }
    if(r.analgesiaSequence&&r.tone==='patch'){
      const badge=name.querySelector('.badge.patch');
      badge.textContent='BHP patch required';
      badge.classList.add('pain-patch-badge');
      dose.append(badge);
    }
    dose.append(header);
    for(const child of [...row.children]){
      if(child.matches('.rcond,.rcontra,.rsub'))guide.append(child);
      else if(!child.matches('.card-details'))dose.append(child);
    }
    const details=row.querySelector('.card-details');
    if(r.administration&&r.lines){
      const notes=guide.querySelector('.rsub');
      if(notes&&r.sub==='IN split between nares'){
        notes.innerHTML='<b>Administration</b>'+r.administration.split(' · ').map(text=>`<div>${esc(text)}</div>`).join('');
      }else if(notes)notes.insertAdjacentHTML('beforeend',`<div>${esc(r.administration)}</div>`);
    }
    if(r.pearls)guide.insertAdjacentHTML('beforeend',r.pearls);
    for(const entry of guide.children){
      const key=Object.keys(careSymbols).find(k=>entry.classList.contains(k));
      if(!key)continue;
      const heading=entry.querySelector('b');
      heading.insertAdjacentHTML('afterbegin',svg(careSymbols[key]));
      if(key==='rsub'&&!entry.classList.contains('field-ett-route'))entry.querySelector('br')?.remove();
    }
    if(details){
      // Show the actual rule and stock used, never recompute from a rounded display value.
      const rules=(r.lines||[]).filter(line=>/mg\/kg\)$/.test(line.l)&&drawLabel(line.m));
      if(rules.length&&stock&&S.pt?.weightKg!=null){
        details.querySelector('summary').textContent='View calculation & references';
        const breakdown=rules.map(line=>`<div class="care-rule"><strong>${esc(line.l)}</strong>${doseTextHTML(line.d)} · ${drawHTML(line.m)}</div>`).join('');
        details.querySelector('summary').insertAdjacentHTML('afterend',`<div class="care-formula">Weight used · ${esc(fmt(S.pt.weightKg))} kg<br>Dose by weight, limited to the single maximum. Draw volume uses the unrounded dose divided by the concentration.${breakdown}</div>`);
      }
      if(guide.childElementCount&&r.src){
        const link=details.querySelector('.rsrc');
        if(link)guide.append(link);
      }
      if(!details.querySelector('.rsrc')){
        const hint=details.querySelector('.source-hint');
        if(hint)guide.append(hint);
      }
      if(details.children.length>1){
        if(!details.querySelector('.rsrc')){
          const summary=details.querySelector('summary');
          summary.textContent=rules.length?'View calculation':'Concentration & reference details';
        }
        dose.append(details);
      }else details.remove();
    }
    row.replaceChildren(dose);
    if(guide.childElementCount)row.append(guide);
  }
  // Admit one exact directive route at a time. A changed label, unit, cap or
  // schedule must be reviewed before a preparation can be matched again.
  function dilutionContext(r,draw){
    if(r.directiveId==='analgesia'&&/^Ketamine\b/.test(r.name)&&draw.slot==='line'&&
       /^IN\b/.test(r.lines[draw.index].l)){
      return {medication:'ketamine',directive:r.directiveId,route:'IN'};
    }
    if(r.directiveId!=='analgesia'||r.name!=='Ketamine (1–17 y) — PATCH first'||
       r.tone!=='patch'||draw.slot!=='line'||draw.index!==0||!r.when||!r.contra||
       !(S.pt?.ageYears>=1&&S.pt.ageYears<18)||CONC.ketamine.unit!=='mg/mL')return null;
    const line=r.lines[draw.index],rule=line.l.match(/^IV \(([\d.]+) mg\/kg\)$/);
    const limit=r.rep?.match(/^max ([\d.]+) mg IV \/ [\d.]+ mg IN · (q\d+ min · max \d+ doses)$/);
    const dose=line.d.match(/^([\d.]+) mg$/);
    if(!rule||!limit||!dose)return null;
    return {medication:'ketamine',directive:r.directiveId,route:'IV',unit:'mg',eligible:true,
      weight:S.pt.weightKg,age:S.pt.ageYears,stock:CONC.ketamine.v,drawMl:draw.low,
      perKg:Number(rule[1]),maximum:Number(limit[1]),dose:Number(dose[1]),repeat:limit[2],
      patch:'Mandatory BHP patch and dosage verification before ketamine.'};
  }
  function labelFields(totals){
    const field=(key,title,hint='done')=>`<label>${title}
      <input data-label="${key}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="${hint}" spellcheck="false">
    </label>`;
    return totals?`<p>Use the actual final volume on the diluted label.</p>
      <div class="dose-totals">${field('total','Total drug (mg)','next')}${field('volume','Final volume (mL)')}</div>`
      :field('concentration','Final concentration on label (mg/mL)');
  }
  function dilutedDoseHTML(ctx,result){
    const dose=SmartDilution.checkedDose(ctx);
    if(!dose||ctx.route!=='IV'||ctx.unit!=='mg')return '';
    const p=result.plan;
    return `<details class="diluted-dose" data-dose="${dose}" data-stock="${ctx.stock}">
      <summary>Dose after dilution</summary>
      ${p?`<div class="dilution-final">IV · ${p.final} mg/mL<b>${dose} mg · ${calculatedMlText(p.administerMl)} mL</b></div>`:
        `<div class="dose-format" role="group" aria-label="Diluted label format">
          <button type="button" data-format="concentration" aria-pressed="true">mg/mL</button>
          <button type="button" data-format="totals" aria-pressed="false">Total mg &amp; mL</button>
        </div>
        <div class="dose-fields">${labelFields(false)}</div>
        <button type="button" class="show-dose">Show dose</button>
        <output aria-live="polite"></output>`}
      <p>${esc(ctx.patch)} Independently verify the final concentration and volume.</p>
    </details>`;
  }
  function showDilutedDose(panel){
    const output=panel.querySelector('output');
    const read=key=>{
      const raw=panel.querySelector('[data-label="'+key+'"]').value.trim().replace(',','.');
      return /^(?:\d+|\d*\.\d+)$/.test(raw)?Number(raw):NaN;
    };
    const dose=Number(panel.dataset.dose),stock=Number(panel.dataset.stock);
    const totals=panel.querySelector('[data-label="total"]');
    const finalInput=totals?null:read('concentration');
    const result=totals?SmartDilution.fromLabelTotals(dose,stock,read('total'),read('volume')):
      {final:finalInput,ml:SmartDilution.dilutedVolume(dose,stock,finalInput)};
    if(!result?.ml||result.ml>=1e21||result.ml<0.000001||result.final<0.000001){
      output.className='dilution-stop';
      output.textContent=totals?'Check the label. Verify the total mg covers the dose and the final mL gives a concentration below '+stock+' mg/mL.'
        :'Check the label. Enter a positive final concentration below '+stock+' mg/mL.';
      return;
    }
    const {ml,final}=result;
    const concentration=calculatedMlText(final);
    const approximate=Math.abs(Number(concentration)-final)>16*Number.EPSILON*final;
    const volume=calculatedMlText(ml);
    const rounded=Math.abs(Number(volume)-ml)>16*Number.EPSILON*ml;
    output.className='dilution-final';
    output.textContent='Diluted IV · '+(approximate?'≈ ':'')+concentration+' mg/mL';
    const value=document.createElement('b');
    value.textContent=dose+' mg · '+(rounded?'≈ ':'')+volume+' mL';
    output.append(value);
    if(rounded)output.append('Approximate volume. Verify measuring precision.');
  }
  function clearDilutedDose(panel){
    panel.querySelector('output').replaceChildren();
    for(const box of panel.closest('.dilution').querySelectorAll('input:checked'))box.checked=false;
  }
  document.addEventListener('input',event=>{
    if(event.target.matches('.diluted-dose input'))clearDilutedDose(event.target.closest('.diluted-dose'));
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('.diluted-dose button');
    if(!button)return;
    const panel=button.closest('.diluted-dose');
    if(button.matches('.show-dose'))return showDilutedDose(panel);
    if(button.getAttribute('aria-pressed')==='true')return;
    clearDilutedDose(panel);
    for(const option of panel.querySelectorAll('[data-format]'))option.setAttribute('aria-pressed',option===button);
    panel.querySelector('.dose-fields').innerHTML=labelFields(button.dataset.format==='totals');
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||!event.target.matches('.diluted-dose input'))return;
    event.preventDefault();
    const panel=event.target.closest('.diluted-dose');
    if(event.target.dataset.label==='total')return panel.querySelector('[data-label="volume"]').focus();
    showDilutedDose(panel);
    event.target.blur();
  });
  // State lives only on this rendered card. A recomputation always discards
  // checks and any previous concentration, including hidden views.
  const rights=`<details class="dilution-rights"><summary>Verify five rights</summary>
    ${['Patient','Medication','Dose','Route','Time'].map(label=>`<label><input type="checkbox" autocomplete="off">Right ${label.toLowerCase()}</label>`).join('')}
    <p>Cross-check independently with your partner.</p></details>`;
  function dilutionDisplay(row){
    const prompts=[];
    if(!SmartDilution.volumes(row).length)return {r:row,prompts};
    const r={...row,lines:row.lines?.map(line=>({...line}))};
    for(const draw of SmartDilution.volumes(row)){
      const {low,high,slot,index}=draw;
      const ctx=dilutionContext(r,draw);
      const result=SmartDilution.assess(low,high,ctx);
      const target=slot==='line'?r.lines[index]:r;
      const [volume,dose]=slot==='line'?['m','d']:slot==='second'?['ml2','d2']:['ml','dose'];
      const zero=/^(?:up to )?0(?:\.0+)?(?:–| (?:mg|mcg|g|units?)\b)/.test(target[dose]);
      if(zero||result.level==='invalid'){
        target[dose]='Verify dose';
        target[volume]='';
        prompts.push({slot,index,html:'<div class="dilution"><div class="dilution-stop">Do not use this draw. Check the dose and stock concentration independently.</div></div>'});
        continue;
      }
      const conversion=low===high?dilutedDoseHTML(ctx,result):'';
      if(result.level==='standard'&&!result.plan&&!result.noDilution){
        if(conversion)prompts.push({slot,index,html:`<div class="dilution">${conversion}${rights}</div>`});
        continue;
      }
      // Remove a nearest-step approximation throughout the card, including
      // calculation details. Preserve formulation, duration and precision flags.
      if(result.level!=='standard'&&target[volume]?.startsWith('≈ ')){
        const exact=calculatedMlText(low)+(high===low?'':'–'+calculatedMlText(high));
        target[volume]=target[volume].split('\n')[0].replace(/^≈ .*? mL/,exact+' mL');
      }
      if(result.noDilution){
        const warning='<div class="route-restriction">IN ketamine · Do not dilute with saline.</div>';
        const caution=result.level==='standard'?'':`<div class="dilution"><div class="dilution-alert ${result.level==='small'?'urgent':''}"><strong>Small volume · Verify measuring precision.</strong></div>${rights}</div>`;
        prompts.push({slot,index,html:warning+caution});
        continue;
      }
      const small=result.level==='small'||result.level==='required';
      const heading=result.level==='small'?'Small volume':result.level==='consider'?'Consider dilution':'Dilution required';
      const reason=result.plan?'':result.level==='required'?'Verify the approved preparation method and syringe capacity.':'Small administration volume — verify preparation method.';
      const mismatch=ctx&&Math.abs(ctx.stock*low-ctx.dose)>1e-10;
      const concise=result.level==='small'&&!result.plan;
      const html=`<div class="dilution">
        <div class="dilution-alert ${small?'urgent':''}"><span class="dilution-title">Smart Dilution Assistant</span><strong>${svg('<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v1"/>')}${concise?reason:heading}</strong>${concise?'':reason}
        ${mismatch?'Displayed dose is rounded. Verify the exact dose and volume.':''}</div>
        ${conversion}${result.plan?'':`<p class="dilution-info">No verified local dilution is available for this calculation. Confirm the preparation method with your base hospital.</p>`}${rights}</div>`;
      prompts.push({slot,index,html});
    }
    return {r,prompts};
  }
  const baseRow=rowHTML;
  rowHTML=function(r){
    const lidocaineAlternative=r.name==='Lidocaine (if not amiodarone)';
    const lidocaineStock=`lidocaine: ${fmt(CONC.lidocaine.v)} mg/mL`;
    const displayRow=lidocaineAlternative?{...r,ml:r.ml?.replace(' of 2%',` @ ${fmt(CONC.lidocaine.v)} mg/mL`),ml2:r.ml2?.replace(' of 2%',` @ ${fmt(CONC.lidocaine.v)} mg/mL`),concentrationDetails:r.ml?lidocaineStock:''}:r;
    const {r:card,prompts}=r.treatment?dilutionDisplay(displayRow):{r:displayRow,prompts:[]};
    const template=document.createElement('template');template.innerHTML=baseRow(card).replace('✓ Conditions','Conditions').replace('✗ Contraindications','Contraindications');
    const hasVolume=!!r.ml||(r.lines||[]).some(l=>/mL\b/.test(l.m||''));
    const stockText=hasVolume&&!/^PDC/.test(r.src||'')?[lidocaineAlternative?'Lidocaine':r.name,...(r.lines||[]).map(l=>l.l)].join(' ').toLowerCase():'';
    const stock=lidocaineAlternative&&hasVolume?lidocaineStock:[...new Set(Object.entries(STOCK_NAMES).filter(([name])=>stockText.includes(name)).map(([,key])=>`${CONC[key].label}: ${fmt(CONC[key].v)} ${CONC[key].unit}`))].join(' · ');
    if(String(r.dose||'').length>18||String(r.ml||'').length>20||/\/kg/.test(r.dose||''))template.content.querySelector('.rmain')?.classList.add('field-long-dose');
    if(stock&&!r.lines?.every(line=>line.stock)&&!/epinephrine/i.test(r.name||'')){const line=document.createElement('div');line.className='field-stock';line.textContent='Concentration used · '+stock;template.content.querySelector('.rname')?.after(line);}
    for(const route of template.content.querySelectorAll('.rline'))if(route.querySelector('.rlM .draw-label')){const label=document.createElement('span');label.className='field-dose-label';label.textContent='Dose';route.querySelector('.rlD')?.prepend(label);route.classList.add('field-dose-pair');}
    if(lidocaineAlternative){
      const doses=String(r.sub||'').match(/^ETT ([\d.,]+)\/([\d.,]+) mg$/),formula=String(r.sub||'').match(/ETT ([\d.]+) → ([\d.]+) mg\/kg/),vascular=String(r.sub||'').match(/^([\d.]+)(?: mg\/kg)? → ([\d.]+) mg\/kg/),section=template.content.querySelector('.rsub');
      if((doses||formula)&&section){
        const values=doses||formula,unit=doses?' mg':' mg/kg';
        section.classList.add('field-ett-route');section.innerHTML=`<b>Alternative route · endotracheal tube (ETT)</b>${!doses&&vascular?`<p>IV/IO/CVAD: first ${doseTextHTML(vascular[1]+' mg/kg')}; second ${doseTextHTML(vascular[2]+' mg/kg')}. Enter weight for patient-specific doses.</p>`:''}<p>ETT may be used when vascular access (IV/IO/CVAD) is delayed, e.g. ≥5 min.</p><dl><div><dt>1st ETT dose</dt><dd class="num">${doseTextHTML(values[1]+unit)}</dd></div><div><dt>2nd ETT dose</dt><dd class="num">${doseTextHTML(values[2]+unit)}</dd></div></dl><p>Second dose after 4 min if indicated. These are alternative-route doses, not additional doses.</p>${srcLink('PCS p.105, 107')}`;
        const labels=template.content.querySelectorAll('.rseq .rsv>small');if(labels[0])labels[0].textContent='1st vascular dose · IV/IO/CVAD';if(labels[1])labels[1].textContent='2nd vascular dose · IV/IO/CVAD';
      }
    }
    const dopamineContext=r.directive?['Symptomatic Bradycardia','Cardiogenic Shock'].includes(r.directive):activePane==='critical'&&['brady','cshock'].includes(critScenario);
    if(/^DOPamine infusion\b/.test(r.name||'')&&dopamineContext){
      for(const [index,line]of [...template.content.querySelectorAll('.rline')].entries()){
        const rate=String(r.lines?.[index]?.l||'').match(/^(5|10|15|20) mcg\/kg\/min$/);if(rate){line.classList.add('field-infusion-step');line.dataset.infusionRate=rate[1];}
      }
    }
    if(r.treatment){
      const element=template.content.querySelector('.row');
      careLayout(element,card);
      for(const {slot,index,html} of prompts){
        const target=slot==='line'?element.querySelectorAll('.rline')[index]:
          card.d2?element.querySelectorAll('.rsv')[index]:element.querySelector('.rmain');
        const label=target.querySelector('.draw-label');
        if(label)label.textContent='Stock volume';
        target.insertAdjacentHTML('beforeend',html);
        target.closest('.rseq')?.classList.add('dilution-sequence');
      }
    }
    return template.innerHTML;
  };
  const basePeds=renderPeds;
  renderPeds=function(){
    basePeds();
    // Published chart/equipment strings remain exact. Protect each quantity
    // and its unit from breaking across lines, including Large text.
    for(const element of $('pedBody').querySelectorAll('.rdose,.rml,.pedeq .cvv')){
      const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),nodes=[];
      while(walker.nextNode())if(!walker.currentNode.parentElement.closest('.dose-amount,a,button'))nodes.push(walker.currentNode);
      for(const node of nodes){const span=document.createElement('span');span.innerHTML=doseTextHTML(node.textContent);node.replaceWith(span);}
    }
  };

  for(const [paneId,tabId]of [['pane-dir','referenceTabs'],['pane-peds','pedsReferenceTabs']]){
    const tabs=document.createElement('div');tabs.className='field-reference-header';tabs.innerHTML=`<div class="field-page-kicker">REFERENCE LIBRARY</div><h1>Find the source.</h1><div id="${tabId}" class="field-reference-tabs" role="group" aria-label="Reference collection"><button type="button" data-reference-pane="dir">Directives</button><button type="button" data-reference-pane="peds">Pediatric charts</button></div>`;$(paneId).prepend(tabs);tabs.querySelectorAll('[data-reference-pane]').forEach(b=>b.onclick=()=>switchPane(b.dataset.referencePane));
  }
  const toolsTitle=document.createElement('div');toolsTitle.className='field-page-intro';toolsTitle.innerHTML='<div class="field-page-kicker">PRACTICAL FIELD TOOLS</div><h1>Tools, not clutter.</h1><p>Assessment, infusion and equipment references.</p>';$('pane-tools').prepend(toolsTitle);
  const pedsToolsNav=document.createElement('div');pedsToolsNav.id='pedsToolsNav';pedsToolsNav.className='field-tool-nav';pedsToolsNav.hidden=true;pedsToolsNav.innerHTML='<button type="button" id="pedsToolsBack" class="backbtn"><span aria-hidden="true">‹</span> Back to Tools</button>';$('pane-peds').prepend(pedsToolsNav);
  let toolHomeScroll=0;
  const baseToolHome=renderToolHome;renderToolHome=function(...args){baseToolHome(...args);const shortcut=document.createElement('button');shortcut.type='button';shortcut.id='pediatricChartsTool';shortcut.className='tool';shortcut.innerHTML='<div class="ti" aria-hidden="true">📖</div><div class="tn">Pediatric charts</div><div class="td">Weight bands · PDC v5.4 reference</div>';shortcut.onclick=()=>{toolHomeScroll=window.scrollY;pedsToolsNav.hidden=false;switchPane('peds');requestAnimationFrame(()=>{if(activePane!=='peds'||pedsToolsNav.hidden)return;window.scrollTo(0,0);if(!$('pane-peds').contains(document.activeElement)&&!document.activeElement?.closest('#fieldPatientControls'))$('pedsToolsBack').focus({preventScroll:true});});};$('toolHome').querySelector('.toolgrid').prepend(shortcut);};
  $('pedsToolsBack').onclick=()=>{pedsToolsNav.hidden=true;switchPane('tools');requestAnimationFrame(()=>{if(activePane!=='tools')return;window.scrollTo(0,toolHomeScroll);$('pediatricChartsTool')?.focus({preventScroll:true});});};
  const baseOpenTool=openTool;openTool=function(id,fromChip){if(!S.tool&&activePane==='tools')toolHomeScroll=window.scrollY;baseOpenTool(id,fromChip);requestAnimationFrame(()=>{if(activePane!=='tools'||S.tool!==id)return;const bar=$('toolView').querySelector('.field-tool-nav');if(bar){const offset=header.getBoundingClientRect().height+$('ptbar').getBoundingClientRect().height;window.scrollTo({top:Math.max(0,bar.getBoundingClientRect().top+window.scrollY-offset),behavior:'instant'});if(!$('toolView').contains(document.activeElement)&&!document.activeElement?.closest('#fieldPatientControls'))$('allToolsBack')?.focus({preventScroll:true});}});};
  const baseCloseTool=closeTool;closeTool=function(){const id=S.tool;baseCloseTool();requestAnimationFrame(()=>{if(activePane!=='tools'||S.tool)return;window.scrollTo(0,toolHomeScroll);($('toolHome').querySelector(`[data-tool-id="${id}"]`)||$('pediatricChartsTool'))?.focus({preventScroll:true});});};
  const baseSwitch=switchPane;switchPane=function(id){if(id!==activePane&&!S.validation.length)setEntry(false);if(activePane==='peds'&&id!=='peds')pedsToolsNav.hidden=true;baseSwitch(id);sync();};
  renderToolHome();
  scrollToCalculations=function(){requestAnimationFrame(()=>{
    const target=$('results').querySelector('.pathway-notice,.sec:not([data-sec="summary"])')||$('workflow');
    const offset=header.getBoundingClientRect().height+$('ptbar').getBoundingClientRect().height+12;
    window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset),behavior:'instant'});
  });};
  const nav=$('fieldNav');nav.querySelector('[data-pane="peds"]')?.remove();nav.querySelector('[data-pane="calc"]').after(nav.querySelector('[data-pane="critical"]'));
  const refButton=nav.querySelector('[data-pane="dir"]');refButton.childNodes.forEach(n=>{if(n.nodeType===Node.TEXT_NODE)n.textContent='Reference';});
  for(const b of nav.querySelectorAll('button')){b.type='button';b.onclick=()=>b.dataset.pane==='calc'&&UI.goHome?UI.goHome():switchPane(b.dataset.pane);}
  $('critClose').innerHTML=icons.arrow+'Calculator';$('critClose').onclick=()=>UI.goHome?UI.goHome():switchPane('calc');$('critClose').setAttribute('aria-label','Exit Critical and return to the Calculator home');
  // A tap outside the menu dismisses it without activating a covered control.
  $('critShade').addEventListener('click',()=>closeCriticalPicker());
  // Return the persistent service profile to its host before rebuilding the cards.
  const profile=$('critProfile');
  const baseCritical=renderCritGrid;
  renderCritGrid=function(){
    if(profile.parentElement!==$('critContent').parentElement)$('critContent').before(profile);
    baseCritical();
    const path=critPath(),root=$('critContent'),treatment=$('crit-treatment');
    const preview=$('airwayPreview'),overview=root.querySelector('.crit-overview');
    if(preview&&!path){
      // Before a pathway is chosen the preview still opens the same equipment list.
      $('critDetails').hidden=false;
      root.innerHTML=critAirwayPanel(S.pt,critEquipment(S.pt));
    }
    const defib=$('defibCard'),drugs=$('firstArrestDrug');
    shortcuts.hidden=!(defib&&drugs&&$('crit-airway'));
    if(!shortcuts.hidden){
      const start=document.createElement('div');
      start.id='defibStart';
      if(S.pt.ageYears>=16){
        const patch=DIR.find(d=>d.id==='arrest').patch;
        start.innerHTML=`<div class="crit-alert arrest-patch"><strong>Patch point</strong> ${esc(patch)}</div>`;
      }
      const estimate=root.querySelector('.estimated-check');
      if(estimate)start.append(estimate);
      defib.before(start);
      const drugStart=document.createElement('div');
      drugStart.id='drugStart';
      drugStart.append(profile);
      drugs.before(drugStart);
    }else{
      // Keep verification with the first dose, ahead of optional references.
      const firstDose=treatment?.querySelector('.care-dose');
      if(firstDose)firstDose.insertBefore(profile,firstDose.querySelector('.card-details'));
    }
    // Keep actionable targets and the ROSC checklist available without opening details.
    if(overview&&treatment&&path.id!=='rosc')treatment.after(overview);
    sync();
  };
  function sync(){
    placePatientControls();
    document.body.dataset.fieldPane=activePane;
    for(const b of nav.querySelectorAll('[data-pane]')){const on=b.dataset.pane===(activePane==='peds'?'dir':activePane);b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    for(const b of document.querySelectorAll('[data-reference-pane]'))b.setAttribute('aria-pressed',String(b.dataset.referencePane===activePane));
    nav.inert=false;nav.setAttribute('aria-label',activePane==='critical'?'App navigation — Critical active':'App navigation');
  }
  if('ResizeObserver'in window)new ResizeObserver(()=>document.documentElement.style.setProperty('--field-header-height',header.getBoundingClientRect().height+'px')).observe(header,{box:'border-box'});
  if(readFieldProfile().daylight==null)applyDaylight(true);
  setEntry(true);S.entryCollapsed=false;renderEntryState();renderPtBar();renderEstNote();renderPeds();syncDisplayControls();sync();
})();
