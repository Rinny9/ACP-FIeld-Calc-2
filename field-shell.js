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
  // Reflect the existing service-worker status in the header; never infer readiness
  // from connectivity alone. The original settings control still has its details.
  const offlineStatus=$('offlineStatus'),offlineBadge=document.createElement('span');
  offlineBadge.id='fieldOfflineBadge';offlineBadge.setAttribute('role','status');offlineBadge.setAttribute('aria-live','polite');
  offlineBadge.title='Offline status applies to the in-app pack only; linked PDFs need internet or separately saved copies.';
  header.querySelector('.subtitle').append(offlineBadge);
  function syncOfflineBadge(){
    const raw=offlineStatus.textContent.toLowerCase();
    const ready=offlinePackReady&&offlineStatus.classList.contains('ready');
    const unavailable=/failed|upload to github/.test(raw);
    const state=ready?'ready':unavailable?'unavailable':raw.includes('checking')?'checking':'pending';
    const label={ready:'Offline ready',unavailable:'Offline unavailable',checking:'Checking offline',pending:'Offline not ready'}[state];
    if(offlineBadge.dataset.state!==state){offlineBadge.dataset.state=state;offlineBadge.textContent=label;}
  }
  new MutationObserver(syncOfflineBadge).observe(offlineStatus,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  syncOfflineBadge();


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
  // After an input loses focus, mobile browsers can retain the scroll
  // offset used to keep it above the keyboard. Collapsing the entry panel
  // then puts the directive search underneath the two sticky bars.
  // Only correct that geometry on the Calculator browse screen; do not
  // interfere with intentional scrolling in a directive or a tool.
  let stopBrowseRecovery=()=>{};
  function dismissEntry(){
    if(patientControls.hidden||S.validation.length)return;
    setEntry(false);
    const search=$('homeSearch');
    const browsing=()=>activePane==='calc'&&patientControls.hidden&&search?.getClientRects().length;
    if(!browsing())return;
    stopBrowseRecovery();
    const recover=()=>{
      if(!browsing()){stopBrowseRecovery();return;}
      const top=Math.max(header.getBoundingClientRect().bottom,$('ptbar').getBoundingClientRect().bottom);
      if(search.getBoundingClientRect().top<top-1)window.scrollTo({top:0,behavior:'instant'});
    };
    // Recheck after the layout and during keyboard dismissal. Stop as soon
    // as the user interacts again, so later scrolling is never overridden.
    const viewport=window.visualViewport;
    const frame=requestAnimationFrame(recover);
    const timeout=setTimeout(()=>stopBrowseRecovery(),800);
    stopBrowseRecovery=()=>{
      cancelAnimationFrame(frame);clearTimeout(timeout);
      viewport?.removeEventListener('resize',recover);
      window.removeEventListener('resize',recover);
      for(const type of ['pointerdown','wheel','keydown'])document.removeEventListener(type,stopBrowseRecovery,true);
      stopBrowseRecovery=()=>{};
    };
    viewport?.addEventListener('resize',recover);
    window.addEventListener('resize',recover);
    for(const type of ['pointerdown','wheel','keydown'])document.addEventListener(type,stopBrowseRecovery,true);
  }
  function finishEntry(){
    if(S.validation.length)return;
    dismissEntry();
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
       !e.target.closest('#fieldEditPatient,.crit-edit,#newPtTop,#critNewPatient'))dismissEntry();
  },true);
  let pendingEntryBlur=false;
  patientControls.addEventListener('focusout',()=>{
    if(tapping)return;
    pendingEntryBlur=true;
    requestAnimationFrame(()=>{
      pendingEntryBlur=false;
      if(!tapping&&!patientControls.contains(document.activeElement))dismissEntry();
    });
  });
  // Swiping past the entry panel also leaves it. Preserve the visible content
  // on browsers without scroll anchoring, without interrupting input focus.
  function checkEntryScroll(){
    if(patientControls.hidden||pendingEntryBlur||S.validation.length||patientControls.contains(document.activeElement))return;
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
  function startNewPatient(){
    const before=S.pt;
    newPatient();
    if(S.pt!==before){UI.goHome?.();requestAnimationFrame(openPatient);}
  }
  reset.onclick=startNewPatient;
  $('critPt').addEventListener('click',event=>{
    if(event.target.closest('#critNewPatient'))startNewPatient();
  });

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
  const criticalReset='<button type="button" id="critNewPatient">New patient</button>';
  critPatientCard=function(p){
    const has=p&&(p.ageYears!=null||p.weightKg!=null);
    if(!has||S.validation.length)return baseCriticalPatient(p)+criticalReset;
    const estimated=p.weightKg!=null&&p.weightSrc!=='entered';
    const tube=critEssentialAirway(p).find(r=>r.name.startsWith('ETT —'));
    const size=tube?.dose.split(' (')[0];
    const airwayLabel=tube?'ETT '+(tube.name.includes('uncuffed')?'uncuffed ':p.ageYears<=12?'cuffed ':'')+
      '<span class="preview-size">'+esc(size)+'</span>':'Age required';
    const group=p.isPeds==null?'Age required':p.isPeds?'Pediatric':'Adult';
    return `<button type="button" class="crit-edit crit-ptmain" onclick="criticalEditPatient()" aria-controls="fieldPatientControls" aria-expanded="${!patientControls.hidden}">
      <span class="preview-label">${svg('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>')}${group} ${pencil}</span>
      <span class="cpw num">${p.ageYears!=null?esc(critAgeLabel(p))+' <i></i> ':''}${p.weightKg!=null?'<span class="patient-kg">'+fmt(p.weightKg)+' kg</span>':'Weight required'}</span>
      ${estimated?'<span class="preview-estimate">Estimated weight</span>':''}
      <span class="edit-hint">Edit patient</span></button>
      <button type="button" id="airwayPreview" data-jump="crit-airway">
      <span class="preview-label">${lungs}Airway${svg('<path d="m6 9 6 6 6-6"/>')}</span>
      <span class="num">${airwayLabel}</span></button>${criticalReset}`;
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
  // Presentation only. Use each route's existing formula, including its
  // qualifier. Never derive a dose rule by dividing a rounded result by weight.
  function routeDoseReference(label,line,r){
    const match=line.l.match(/^(.+?) \(([\d.]+ (?:mg|mcg)\/kg)\)$/);
    if(match&&line.m){
      label.firstChild.textContent=match[1];
      label.insertAdjacentHTML('beforeend',`<span class="dose-reference">${esc(match[2])}</span>`);
    }else if(r.directiveId==='psed'&&line.stock==='midazolam'){
      // PCS p.240. The fentanyl line is a fixed range.
      label.insertAdjacentHTML('beforeend','<span class="dose-reference">up to 0.1 mg/kg</span>');
    }
  }
  // Some pairs only carry the calculated results. Supply the missing PCS
  // labels separately from the quantities and keep ETT distinct from vascular.
  function sequenceReferences(row,r){
    if(!r.d2||!S.pt?.weightKg||!/^PCS /.test(r.src||''))return;
    const age=S.pt.ageYears;
    let pair,ett;
    if(r.directiveId==='arrest'&&age!=null&&S.pt.ageDays>=1){
      if(r.name==='Defibrillation — manual'&&age<8)pair=['2 J/kg','4 J/kg']; // p.102
      if(r.name==='Amiodarone (VF/pVT)'&&age<12){
        pair=['5 mg/kg · max 300 mg','5 mg/kg · max 150 mg']; // p.105
      }
      if(r.name==='Lidocaine (if not amiodarone)'){
        pair=age<12?['1 mg/kg','1 mg/kg']:['1.5 mg/kg','0.75 mg/kg'];
        ett=age<12?['2 mg/kg','2 mg/kg']:['3 mg/kg','1.5 mg/kg'];
      }
    }else if(r.directiveId==='tachy'&&r.name==='Lidocaine — wide regular VT (patch first)'){
      pair=['1.5 mg/kg','0.75 mg/kg']; // p.135
    }
    if(pair)row.querySelectorAll('.rsv>small').forEach((el,i)=>{
      el.insertAdjacentHTML('afterend',`<span class="dose-reference">${esc(pair[i])}</span>`);
    });
    if(ett)row.querySelectorAll('.field-ett-route dt').forEach((el,i)=>{
      el.insertAdjacentHTML('beforeend',`<span class="dose-reference">${esc(ett[i])}</span>`);
    });
  }
  // No multiplier applies to these patient-specific dose bands.
  function doseBand(r,p){
    if(!r.dose||r.needW||!p)return '';
    if(r.name==='Glucagon IM (if no IV dextrose)'&&p.weightKg!=null)return p.weightKg<25?'<25 kg':'≥25 kg';
    if(r.name==='Acetaminophen PO'&&p.ageYears>=12)return p.ageYears<18?'12–17 years':'≥18 years';
    if(r.name==='Maintenance'&&p.ageYears!=null)return p.ageYears<12?'<12 years':'≥12 years';
    if(r.directiveId==='arrest'&&p.ageYears>=12&&/^(EPINEPHrine (IV|ETT)|Amiodarone )/.test(r.name))return '≥12 years';
    return '';
  }
  // Presentation-only route normalization. A card-wide label may replace
  // a dose suffix only when the same route applies to every displayed dose.
  // Never infer a route from a condition, IV-access note, or draw volume.
  const routeToken='(?:IV|IO|IM|IN|PO|SC|SL|BUC|CVAD|NEB|MDI|ETT|buccal)';
  const routeGroup=routeToken+'(?:/'+routeToken+')*';
  const routeInDose=new RegExp('(\\b(?:mg|mcg|g|units?)(?:/kg)?) ('+routeGroup+')(?=$| (?:over|chewed)\\b)');
  const routeInTitle=new RegExp(' ('+routeGroup+')(?=$| )');
  // Routes not carried in the dose/name are transcribed from the indicated
  // ALS PCS 5.4 treatment tables, not inferred from medication practice.
  const sharedCardRoutes={
    'Adenosine — SVT (narrow, regular, ≥150)':'IV', // p.135, both doses
    'Amiodarone — wide regular VT (patch first)':'IV', // p.135
    'Lidocaine — wide regular VT (patch first)':'IV', // p.135
    'Nitroglycerin — ACPE':'SL', // p.125, all SBP bands
    'DOPamine infusion (800 mcg/mL)':'IV', // pp.119,128,131
    'Dextrose D10W':'IV', // p.148
    'Dextrose D50W (if not D10)':'IV', // p.148
    'Calcium gluconate 10% — hyperkalemia':'IV/IO/CVAD', // p.139
    'NaCl bolus — PEA / hypovolemia':'IV/IO/CVAD', // p.106
    'NS bolus — hypotension':'IV/IO/CVAD', // p.118
    'Cardiogenic shock (STEMI+) — fluid':'IV/IO/CVAD', // p.127
    'Fluid bolus — if indicated':'IV/IO/CVAD', // pp.142–143
    'Bolus — hypotension':'IV/IO/CVAD', // p.143
    'Maintenance':'IV/IO/CVAD' // p.142
  };
  // Missing-weight placeholders use the same route as the existing populated
  // card. These are not new routes; no patient-specific dose is exposed.
  const weightRequiredRoutes={
    'Dexamethasone — bronchoconstriction':'PO/IM/IV',
    'DiphenhydrAMINE':'IV/IM',
    'Hydrocortisone — adrenal crisis':'IM/IV/IO/CVAD',
    'Ondansetron':'PO', // existing service tablets only
    'DimenhyDRINATE':'IV/IM',
    'Midazolam — combative':'IV/IM/IN'
  };
  function cardRoute(r){
    // Keep route-dependent prescriptions in their respective route lines
    // (ketamine, naloxone, midazolam, TXA, procedural sedation, salbutamol).
    const title=r.name.split(' — ')[0].split(' (')[0];
    const titled=title.match(routeInTitle)?.[1];
    if(titled)return {route:titled,add:false};
    if(r.tone==='warn'||(!r.needW&&!r.lines?.length&&!/\d\s*(?:mg|mcg|g|units?|mL)\b/.test(r.dose||'')))return null;
    const arrest=r.directiveId==='arrest'&&['Amiodarone (VF/pVT)','Lidocaine (if not amiodarone)'].includes(r.name);
    const shared=arrest?ARREST_VASCULAR_ROUTE:sharedCardRoutes[r.name]||(r.needW?weightRequiredRoutes[r.name]:null);
    const amounts=[r.dose,r.d2].filter(Boolean);
    const routes=amounts.map(d=>d.match(routeInDose)?.[2]);
    // An explicit route on only one of two doses is insufficient evidence
    // unless the directive table independently establishes a shared route.
    const route=shared||(!r.lines?.length&&routes.length&&routes[0]&&routes.every(x=>x===routes[0])?routes[0]:null);
    if(!route||routes.some(x=>x&&x!==route))return null;
    return {route,add:true};
  }
  function cleanCardDose(row,info){
    if(!info)return;
    for(const node of row.querySelectorAll('.rmain>.rdose,.rseq .rsv>.num:not(.rsml)')){
      const text=node.textContent,match=text.match(routeInDose);
      if(match?.[2]!==info.route)continue;
      node.innerHTML=doseTextHTML(text.replace(routeInDose,'$1'));
    }
  }
  function careLayout(row,r){
    row.classList.add('care-row');
    if(r.jumpId)row.id=r.jumpId;
    scheduleLayout(row,r);
    sequenceReferences(row,r);
    // Longer ranges, formulations and precision warnings get full-width lines.
    const compact=(dose,draw)=>/^\d{1,3}(?:\.\d{1,2})? (?:g|mcg|mg)(?: IV| IM| PO)?$/.test(dose)&&/^\d{1,3}(?:\.\d{1,2})? mL$/.test(draw);
    const main=row.querySelector('.rmain');
    const routeInfo=cardRoute(r);
    cleanCardDose(row,routeInfo);
    if(compact(main?.querySelector('.rdose')?.textContent||r.dose,r.ml))main?.classList.add('care-pair');
    for(const [i,line] of row.querySelectorAll('.rline').entries()){
      const v=r.lines[i];
      routeDoseReference(line.querySelector('.rlL'),v,r);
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
    if(name.firstChild?.nodeType===Node.TEXT_NODE&&(r.name.includes(' — ')||routeInfo?.add)){
      // Keep the label beside the medication, before the indication/context.
      const cut=r.name.indexOf(' — '),heading=cut<0?r.name:r.name.slice(0,cut);
      const title=document.createElement('span');
      const contextStart=routeInfo?.add?heading.indexOf(' ('):-1;
      title.append(contextStart<0?heading:heading.slice(0,contextStart));
      if(routeInfo?.add){
        const route=document.createElement('span');route.className='med-route';route.textContent=routeInfo.route;title.append(' ',route);
      }
      if(contextStart>=0)title.append(heading.slice(contextStart));
      if(cut>=0){
        const context=document.createElement('span');context.className='care-purpose';
        context.textContent=r.name.slice(cut);title.append(context);
      }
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
    if((r.analgesiaSequence||r.patchGuidance)&&r.tone==='patch'){
      const badge=name.querySelector('.badge.patch');
      badge.textContent='BHP patch required';
      badge.classList.add('bhp-patch-badge');
      if(r.analgesiaSequence)badge.classList.add('pain-patch-badge');
      dose.append(badge);
    }
    dose.append(header);
    const formula=row.querySelector('.critical-formula');
    if(formula){
      dose.append(formula);
      if(r.directiveId==='arrest'&&r.name.startsWith('EPINEPHrine ETT ')&&S.pt?.weightKg!=null&&S.pt.weightKg<5)
        formula.append(' · Minimum applied');
    }
    const band=doseBand(r,S.pt);
    if(band)dose.insertAdjacentHTML('beforeend',`<div class="dose-band">PCS band <b>${esc(band)}</b></div>`);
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
    if(r.patchGuidance&&r.sub){
      const notes=guide.querySelector('.rsub');
      if(notes)notes.outerHTML=criteriaHTML(r.sub,esc(r.patchGuidance),'rsub');
    }
    if(r.pearls)guide.insertAdjacentHTML('beforeend',r.pearls);
    for(const entry of guide.children){
      const key=Object.keys(careSymbols).find(k=>entry.classList.contains(k));
      if(!key)continue;
      const heading=entry.querySelector('b');
      heading.insertAdjacentHTML('afterbegin',svg(careSymbols[key]));
      if(key==='rcontra'&&r.directiveId==='analgesia'){
        entry.innerHTML=analgesiaContraHTML(heading.outerHTML,entry.querySelector('ul.criteria').outerHTML,r.name);
      }
      if(key==='rsub'&&!entry.classList.contains('field-ett-route'))entry.querySelector('br')?.remove();
    }
    if(details){
      // Keep the calculator-specific floor distinct from the printed PCS rule.
      if(r.name==='Hydrocortisone — adrenal crisis'&&r.dose&&S.pt?.weightKg!=null&&S.pt.weightKg<2.5)
        details.querySelector('summary').insertAdjacentHTML('afterend','<div>Calculator minimum applied · 10 mg. PCS p.160 specifies rounding to the nearest 10 mg and lists no minimum.</div>');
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
    // Medical TOR is one patch decision. Keep the criteria inside its BHP border.
    if(guide.childElementCount)(r.patchGuidance?dose:row).append(guide);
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
  // Only a matched, verified method may supply mixing instructions.
  // A final label or a checked box alone is never a preparation method.
  function preparationLine(medication,result){
    if(!['small','consider'].includes(result.level))return '';
    const {plan,spec}=result;
    const name=medication==='fentanyl'?'fentaNYL':medication;
    if(!plan||!spec)return `<p class="iv-prep"><b>IV only</b> · Check the ${name} stock strength, diluent and final volume against your approved local method.</p>`;
    if(spec.status!==SmartDilution.approval.verified||spec.medication!==medication||
       spec.route!=='IV'||spec.directive!=='analgesia')return '';
    const strength=plan.unit+'/mL';
    return `<div class="iv-prep">
      <b>IV only</b> · ${plan.stockMl} mL ${name} (${plan.stock} ${strength}) + ${plan.diluentMl} mL ${esc(spec.diluent)} → <b>${plan.preparedMl} mL at ${plan.final} ${strength}</b>.
      <div>Label the syringe. It contains ${plan.total} ${plan.unit}. Do not administer the entire preparation syringe.</div>
      ${spec.warnings.map(w=>`<div>${esc(w)}</div>`).join('')}
      <div>${esc(spec.source)} · ${esc(spec.section)}</div>
    </div>`;
  }
  // The combined IV/IN row gives an upper limit, never an ordered dose.
  // Its IV checklist must not reuse the ketamine conversion or show a volume.
  function fentanylCheckHTML(row,draw,result){
    const age=S.pt?.ageYears;
    if(row.directiveId!=='analgesia'||row.name!=='FentaNYL IV/IN (1–17 y)'||
       draw.slot!=='main'||draw.low!==draw.high||!['small','consider'].includes(result.level)||
       !(age>=1&&age<18)||!row.when||!row.contra||!/^up to [\d.]+ mcg$/.test(row.dose)||
       CONC.fentanyl.unit!=='mcg/mL'||row.tone!==(age<12?'patch':'pcs'))return '';
    return `<details class="iv-drug-check">
      <summary>IV dilution check</summary>
      ${preparationLine('fentanyl',result)}
      <p>Does not apply to IN. “Up to” is a limit. Confirm the actual dose in mcg.</p>
      <label><input type="checkbox" autocomplete="off">
        <span>I verified the IV dose and final mcg/mL label with my partner${row.tone==='patch'?' and the BHP':''}.</span>
      </label>
    </details>`;
  }
  // Explain the arithmetic behind the existing supported label, not an
  // independently verified preparation recipe. Keep the clinical registry
  // empty unless written local approval and device specifications exist.
  function ketamineLabelMath(label){
    const stockMl=label.total/label.stock,diluentMl=label.finalMl-stockMl;
    return `<div class="ketamine-label-math">
      <div class="ketamine-prep-title">Preparation check · IV only</div>
      <p>Worked dilution math. Use only if your local method and BHP confirm this preparation and compatible diluent (0.9% NS if approved).</p>
      <div class="ketamine-prep-grid">
        <div><small>50 mg/mL stock</small><b>${calculatedMlText(stockMl)} mL</b><small>${label.total} mg ketamine</small></div>
        <span aria-hidden="true">+</span>
        <div><small>Approved diluent</small><b>${calculatedMlText(diluentMl)} mL</b><small>to final volume</small></div>
      </div>
      <div class="ketamine-prep-result"><span>Preparation syringe · ${label.finalMl} mL total</span><b>${label.final} mg/mL</b><small>${label.total} mg total drug · label and cross-check</small></div>
      <p class="ketamine-prep-warning"><strong>Do not administer the entire preparation syringe.</strong> It contains ${label.total} mg, not the ordered dose.</p>
      <p>Use a separate, accurately graduated administration syringe with your approved sterile transfer method. Verify syringe capacity, markings and label. No unapproved rounding.</p>
    </div>`;
  }
  function dilutedDoseHTML(ctx,result){
    const label=SmartDilution.ketamineLabel(ctx);
    if(!label||(result.level==='required'&&!result.plan)||
       (result.plan&&(result.plan.final!==label.final||result.plan.total!==label.total||
         result.plan.preparedMl!==label.finalMl)))return '';
    const estimated=S.pt?.weightSrc!=='entered';
    return `<details class="diluted-dose" data-dose="${ctx.dose}" data-weight="${ctx.weight}" data-age="${ctx.age}">
      <summary>IV dilution · ${label.final} mg/mL only</summary>
      ${result.plan && result.spec ? preparationLine(ctx.medication,result) : ketamineLabelMath(label)}
      <div class="diluted-label">
        <strong>Use only if the diluted label matches</strong>
        <div><b>${label.final} mg/mL</b> · ${label.total} mg in ${label.finalMl} mL total</div>
        ${estimated?'<p class="ketamine-estimate-note">Estimated weight in use. Confirm the weight basis with BHP before calculating the dose.</p>':''}
      </div>
      <label><input type="checkbox" class="confirm-dilution" autocomplete="off">
        <span>BHP authorized this IV dose. I verified the weight-based dose and the ${label.final} mg/mL label with my partner and the BHP.</span>
      </label>
      <output class="dilution-final" aria-live="polite" aria-atomic="true"></output>
      <p class="ketamine-prep-note">IV analgesia over 2–3 min per Companion; follow BHP/local administration and monitoring instructions, including line dead space and wastage. ${srcLink('PCS p.165–166 · CD p.23, 97')}</p>
    </details>`;
  }
  function resetDilution(panel){
    panel.querySelector('input[type=checkbox]').checked=false;
    if(panel.matches('.iv-drug-check'))return;
    panel.querySelector('output').replaceChildren();
  }
  document.addEventListener('change',event=>{
    if(!event.target.matches('.confirm-dilution'))return;
    const panel=event.target.closest('.diluted-dose');
    const {age,weight,dose}=panel.dataset;
    for(const box of panel.closest('.dilution').querySelectorAll('.dilution-rights input:checked'))box.checked=false;
    const conversion=SmartDilution.confirmedKetamineVolume(Number(dose),CONC.ketamine.v,event.target.checked);
    if(!panel.open||!conversion||S.pt?.weightKg!==Number(weight)||S.pt.ageYears!==Number(age)||
       CONC.ketamine.unit!=='mg/mL')return resetDilution(panel);
    const output=panel.querySelector('output');
    output.textContent='Diluted IV volume · '+conversion.final+' mg/mL';
    const value=document.createElement('b');
    value.textContent=dose+' mg · '+calculatedMlText(conversion.ml)+' mL';
    output.append(value);
    const guidance=document.createElement('small');guidance.className='ketamine-admin-syringe';
    guidance.textContent=conversion.ml>1
      ?'1 mL syringe is too small. Use an approved larger syringe with markings suitable for this volume.'
      :'Use a separate approved administration syringe. A 1 mL syringe is suitable only if its markings can measure the ordered volume.';
    output.append(guidance);
    // Critical has its own scroll container. Keep the entire result above
    // the bottom tabs, including the device safe area.
    const overlap=output.getBoundingClientRect().bottom-$('fieldNav').getBoundingClientRect().top+12;
    if(overlap>0)(panel.closest('#critical')||window).scrollBy(0,Math.ceil(overlap));
  });
  document.addEventListener('toggle',event=>{
    if(event.target.matches?.('.diluted-dose,.iv-drug-check')&&!event.target.open)resetDilution(event.target);
  },true);
  window.addEventListener('pagehide',()=>{
    document.querySelectorAll('.diluted-dose,.iv-drug-check').forEach(resetDilution);
  });
  // State lives only on this rendered card. A recomputation always discards
  // checks and any previous confirmation, including hidden views.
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
      const stock=ctx?.stock;
      const conversion=low===high?dilutedDoseHTML(ctx,result):'';
      if(result.level==='standard'&&!result.plan&&!result.noDilution){
        if(conversion)prompts.push({slot,index,stock,html:`<div class="dilution">${conversion}${rights}</div>`});
        continue;
      }
      // Remove a nearest-step approximation throughout the card, including
      // calculation details. Preserve formulation, duration and precision flags.
      if(result.level!=='standard'&&target[volume]?.startsWith('≈ ')){
        const exact=calculatedMlText(low)+(high===low?'':'–'+calculatedMlText(high));
        target[volume]=target[volume].split('\n')[0].replace(/^≈ .*? mL/,exact+' mL');
      }
      if(result.noDilution){
        const warning='<div class="route-restriction">IN ketamine · The IV dilution calculation does not apply.</div>';
        const caution=result.level==='standard'?'':`<div class="dilution"><div class="dilution-alert ${result.level==='small'?'urgent':''}"><strong>Small volume · Verify measuring precision.</strong></div>${rights}</div>`;
        prompts.push({slot,index,html:warning+caution});
        continue;
      }
      const small=result.level==='small'||result.level==='required';
      const ivCheck=fentanylCheckHTML(r,draw,result);
      const stockWarning=!!ivCheck||ctx?.route==='IV'&&ctx.medication==='ketamine'&&['small','consider'].includes(result.level);
      const heading=result.level==='small'?'Small volume':result.level==='consider'?'Consider dilution':'Dilution required';
      const reason=result.plan?'':result.level==='required'?'Verify the approved preparation method and syringe capacity.':'Small administration volume — verify preparation method.';
      const mismatch=ctx&&Math.abs(ctx.stock*low-ctx.dose)>1e-10;
      const concise=result.level==='small'&&!result.plan;
      const title=stockWarning?'Small stock draw · Verify measuring precision.':concise?reason:heading;
      const html=`<div class="dilution">
        <div class="dilution-alert ${small?'urgent':''}"><span class="dilution-title">Smart Dilution Assistant</span><strong>${svg('<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v1"/>')}${title}</strong>${stockWarning||concise?'':reason}
        ${mismatch?'Displayed dose is rounded. Verify the exact dose and volume.':''}</div>
        ${conversion}${ivCheck}${result.plan?'':`<p class="dilution-info">No local preparation method is verified in this app. Confirm the method with your base hospital.</p>`}${rights}</div>`;
      prompts.push({slot,index,stock,html});
    }
    return {r,prompts};
  }
  // Timed minibag arithmetic only. Do not infer a duration from a dosing
  // interval, convert an IV push into an infusion, or alter clinical dose rules.
  // Companion v26.08.27 pp. 11, 23–24, 72; PCS pp. 135, 139, 235–236.
  function timedBagRateHTML(r){
    if(!r.treatment||r.needW||r.tone==='warn'||S.validation.length)return '';
    let minutes,alternateMinutes,stockVolume,extra='',reference='',shortSafety='';
    if(r.directiveId==='txa'&&r.name==='TXA — traumatic hemorrhage (auxiliary)'&&r.dose==='1,000 mg (1 g)'){
      minutes=5;stockVolume=1000/CONC.txa.v;
      extra='5 min minimum · IV bag only, not IM or syringe push.';shortSafety='IV bag only · 5 min minimum';
      reference='CD p.11, 72';
    }else if(r.directiveId==='tachy'&&r.name==='Amiodarone — wide regular VT (patch first)'&&r.dose==='150 mg IV over 10 min'){
      minutes=10;stockVolume=150/CONC.amiodarone.v;
      extra='BHP patch first. Verify authorized concentration, compatible diluent and delivery method.';shortSafety='BHP patch first · verify diluent';
      reference='CD p.11 · PCS p.135';
    }else if(r.directiveId==='hyperk'&&r.name==='Calcium gluconate 10% — hyperkalemia'&&r.dose==='1 g (10 mL) over 2–3 min'){
      minutes=3;alternateMinutes=2;stockVolume=10;
      extra='3-min bag example within the 2–3 min directive. Confirm line patency and compatibility.';shortSafety='Verify line patency and compatibility';
      reference='CD p.11 · PCS p.139';
    }else if(r.directiveId==='analgesia'&&/^Ketamine (— analgesia|\(1–17 y\) — PATCH first)$/.test(r.name)&&r.lines?.some(v=>v.l==='IV (0.25 mg/kg)')){
      if(!(S.pt?.ageYears>=12))return '<div class="timed-bag-note">IV medication bags: rate control required under 12 years. Manual drop-rate reference withheld.</div>';
      minutes=3;alternateMinutes=2;extra='3-min IV bag example (2–3 min). Use actual final volume; separate syringe dilution and IN administration are not bag infusions. Follow patch and dose-verification requirements.';shortSafety='IV bag example only · not IN or syringe dilution';
      reference='CD p.11, 23–24';
    }else return '';
    // The printed bag capacity is not necessarily its actual contents. The
    // nominal added-drug estimate intentionally does not assume overfill,
    // displacement or that any particular preparation has been authorized.
    const factor=10;
    const added=Number.isFinite(stockVolume)&&stockVolume>0&&stockVolume<=50;
    const volume=added?50+stockVolume:50;
    const volumeText=Number(volume.toFixed(2)),perMin=volume*factor/minutes,perSec=perMin/60;
    const rateText=(Number.isInteger(perSec)?'':'≈ ')+perSec.toFixed(2).replace(/\.?0+$/,'');
    const assumption=added?`50 mL bag + ${esc(String(Number(stockVolume.toFixed(2))))} mL stock · nominal ${esc(String(volumeText))} mL total`:'50 mL final volume example';
    const alternatePerMin=alternateMinutes?volume*factor/alternateMinutes:null;
    const alternatePerSec=alternatePerMin==null?null:alternatePerMin/60;
    const alternateText=alternatePerSec==null?'':(Number.isInteger(alternatePerSec)?'':'≈ ')+alternatePerSec.toFixed(2).replace(/\.?0+$/,'');
    // Display the already-sourced alternative first, never infer an
    // alternative from a dosing interval or a minimum duration.
    const rateOption=(time,value)=>`<div class="timed-bag-rate-option" aria-label="${time} min: ${value} gtt/sec"><span>${time} min</span><strong class="num">${value}</strong></div>`;
    const timings=alternateMinutes?rateOption(alternateMinutes,alternateText)+rateOption(minutes,rateText):rateOption(minutes,rateText);
    const details=alternateMinutes?`${alternateMinutes} min: ${Number(alternatePerMin.toFixed(2))} gtt/min · ${minutes} min: ${Number(perMin.toFixed(2))} gtt/min`:`${minutes} min: ${Number(perMin.toFixed(2))} gtt/min`;
    return `<section class="timed-bag" aria-label="Timed IV bag drip-rate reference">
      <div class="timed-bag-values">
        <div class="timed-bag-rate">
          <span class="timed-bag-label">Manual IV drip · gtt/sec</span>
          <div class="timed-bag-rate-options${alternateMinutes?' dual':''}">${timings}</div>
        </div>
      </div>
      <div class="timed-bag-assumption"><b>IV bag · 10 gtt/mL</b><span>${assumption}</span></div>
      <p class="timed-bag-safety">${esc(shortSafety)}${alternateMinutes?' · 2-min timing only if locally authorized':''}${perSec>2?' · '+(alternateMinutes?'both rates hard to count':'hard to count'):''} · verify actual volume / tubing${alternateMinutes?' and delivery method':''}.</p>
      <div class="timed-bag-details">
        <p><b>${details}</b> · calculated from volume × drop factor ÷ minutes.</p>
        <p>${esc(extra)}</p>
        <p>Approximate arithmetic only. Confirm actual final volume (including added drug and bag overfill), tubing and elapsed time; use Tools → IV Drip Rate if volume or time differs. ${srcLink(reference)}</p>
      </div>
    </section>`;
  }
  const baseRow=rowHTML;
  rowHTML=function(r){
    const lidocaineAlternative=r.name==='Lidocaine (if not amiodarone)';
    const lidocaineStock=`lidocaine: ${fmt(CONC.lidocaine.v)} mg/mL`;
    // PCS p.236 lists IV and IM as alternative routes for the same TXA
    // dose; CD p.72 prefers IV if initiation does not delay transport.
    // Duplicate only the existing calculated dose/draw in display rows.
    const txaRoutes=r.treatment&&r.directiveId==='txa'&&r.name==='TXA — traumatic hemorrhage (auxiliary)'&&r.dose==='1,000 mg (1 g)'&&!!r.ml;
    const calciumDraw=r.treatment&&r.directiveId==='hyperk'&&r.name==='Calcium gluconate 10% — hyperkalemia'&&r.dose==='1 g (10 mL) over 2–3 min';
    let displayRow=lidocaineAlternative?{...r,ml:r.ml?.replace(' of 2%',` @ ${fmt(CONC.lidocaine.v)} mg/mL`),ml2:r.ml2?.replace(' of 2%',` @ ${fmt(CONC.lidocaine.v)} mg/mL`),concentrationDetails:r.ml?lidocaineStock:''}:r;
    if(txaRoutes)displayRow={...r,dose:null,ml:null,concentrationDetails:concentrationDetails(r),lines:[
      {l:'IV · preferred if no transport delay',d:r.dose,m:r.ml},
      {l:'IM · alternative',d:r.dose,m:r.ml}
    ]};
    // Extract the already-present PCS volume into the same visual draw slot
    // as amiodarone/TXA; the clinical engine and timing remain intact.
    if(calciumDraw)displayRow={...r,dose:'1 g over 2–3 min',ml:drawMl(10)};
    const {r:card,prompts}=r.treatment?dilutionDisplay(displayRow):{r:displayRow,prompts:[]};
    // Both vascular doses share the route in the heading. Strip the redundant
    // first-dose suffix only from the display copy, after dilution checks.
    const arrestVascular=r.treatment&&r.directiveId==='arrest'&&(lidocaineAlternative||r.name==='Amiodarone (VF/pVT)');
    const displayCard=arrestVascular&&lidocaineAlternative&&card.dose
      ?{...card,dose:card.dose.replace(/ mg IV$/,' mg')}:card;
    // The per-dose labels below replace only the equivalent paired shorthand.
    if(arrestVascular&&displayCard.d2&&displayCard.sub==='5 mg/kg (max 300/150)')displayCard.sub='';
    if(r.treatment&&r.directiveId==='tachy'&&r.name==='Lidocaine — wide regular VT (patch first)'&&r.d2){
      displayCard.sub=displayCard.sub?.replace(/^1\.5 → 0\.75 mg\/kg · /,'');
    }
    const template=document.createElement('template');template.innerHTML=baseRow(displayCard).replace('✓ Conditions','Conditions').replace('✗ Contraindications','Contraindications');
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
        const labels=template.content.querySelectorAll('.rseq .rsv>small');
        const suffix=arrestVascular?'':' · '+ARREST_VASCULAR_ROUTE;
        if(labels[0])labels[0].textContent='1st vascular dose'+suffix;
        if(labels[1])labels[1].textContent='2nd vascular dose'+suffix;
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
      careLayout(element,displayCard);
      if(txaRoutes){
        const routeGroup=element.querySelector('.rlines');
        routeGroup.insertAdjacentHTML('beforebegin','<div class="txa-route-choice">Choose IV <b>or</b> IM · one dose total</div>');
        const im=routeGroup.querySelectorAll('.rline')[1];
        const label=im.querySelector('.draw-label');
        if(label)label.textContent='Total IM draw';
        im.insertAdjacentHTML('beforeend','<p class="txa-im-note">Confirm local injection-site volume limits.</p>');
      }
      const timedBag=timedBagRateHTML(r);
      if(timedBag){
        // Pair the unchanged stock-draw node with the rate in the dose block.
        // Keep eligibility, patch, dilution checks and the volume/time assumption visible.
        const anchor=(r.directiveId==='analgesia'||txaRoutes)?element.querySelector('.rline'):element.querySelector('.rmain');
        if(anchor){
          if(timedBag.includes('class="timed-bag"')){
            anchor.classList.remove('care-pair');
            anchor.classList.add('timed-bag-dose');
            const draw=anchor.querySelector('.rml,.rlM');
            anchor.insertAdjacentHTML('beforeend',timedBag);
            const values=anchor.querySelector('.timed-bag-values');
            if(draw){values.prepend(draw);values.classList.add('has-draw');}
          }else anchor.insertAdjacentHTML('afterend',timedBag);
        }
      }
      highlightMedicationLabels(element,'.rname,.rlL,.rdose,.rlD,.rlM,.rml,.rsv>small,.rsv>.num,.care-rule>strong');
      for(const {slot,index,stock,html} of prompts){
        const target=slot==='line'?element.querySelectorAll('.rline')[index]:
          card.d2?element.querySelectorAll('.rsv')[index]:element.querySelector('.rmain');
        const label=target.querySelector('.draw-label');
        if(label){
          label.textContent='Stock volume';
          if(stock){
            const strength=document.createElement('span');
            strength.className='stock-strength';
            strength.textContent=stock+' mg/mL';
            label.append(' · ',strength);
          }
        }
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
  const pedsToolsNav=document.createElement('div');pedsToolsNav.id='pedsToolsNav';pedsToolsNav.className='field-tool-nav';pedsToolsNav.hidden=true;pedsToolsNav.innerHTML='<button type="button" id="pedsToolsBack" class="backbtn"><span aria-hidden="true">‹</span> Back to Tools</button>';$('pane-peds').prepend(pedsToolsNav);
  // BHP-ordered dose-to-volume arithmetic. No drug/dose defaults, clinical
  // recommendations, weight-derived orders, stock lookup or dilution recipe.
  const volumeTool={id:'dosevolume',i:'💉',n:'Drug Volume (BHP)',d:'Ordered dose → mL'};
  TOOLS.push(volumeTool);
  const volumeUnits={mg:'mg',mcg:'mcg',units:'units'};
  const volumeScale=1000000n;
  function volumeDecimal(raw){
    // Strict fixed-point decimal parsing prevents exponent notation, accidental
    // signs, overflow and binary floating-point artefacts in small volumes.
    if(!/^(?:\d{1,6}(?:\.\d{1,6})?|\.\d{1,6})$/.test(raw))return null;
    const [whole,frac='']=raw.split('.');
    const value=BigInt(whole||'0')*volumeScale+BigInt(frac.padEnd(6,'0'));
    return value>0n?value:null;
  }
  function volumeText(scaled){
    const whole=scaled/volumeScale,frac=String(scaled%volumeScale).padStart(6,'0').replace(/0+$/,'');
    return String(whole)+(frac?'.'+frac:'');
  }
  const baseToolPanel=toolPanel;
  toolPanel=function(id){
    if(id!=='dosevolume')return baseToolPanel(id);
    return `<div class="field-tool-nav" role="group" aria-label="Tool navigation"><button type="button" id="allToolsBack" class="backbtn" onclick="closeTool()"><span aria-hidden="true">‹</span> All tools</button><button id="toolReset" type="button" onclick="resetCurrentTool()">Reset tool</button></div>
      <section class="toolpanel dose-volume-panel" aria-labelledby="doseVolumeTitle">
        <h3 id="doseVolumeTitle">Drug Volume (BHP)</h3>
        <div class="tsrc">Convert an approved total dose to mL.</div>
        <div class="fieldrow dose-volume-identity">
          <div class="field"><label for="volumeMedication">Medication (optional)</label><input id="volumeMedication" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Medication name"></div>
          <div class="field"><label for="volumeUnit">Unit · match label</label><select id="volumeUnit" aria-label="Dose and label unit (must match)"><option value="">Select</option><option value="mcg">mcg</option><option value="mg">mg</option><option value="units">units</option></select></div>
        </div>
        <div class="field"><label for="volumeOrder" id="volumeOrderLabel">BHP-ordered total dose</label><input id="volumeOrder" type="text" inputmode="decimal" autocomplete="off" placeholder="Total amount, not per kg" disabled></div>
        <div class="dose-volume-label">Actual vial / prepared syringe label</div>
        <div class="fieldrow dose-volume-fields">
          <div class="field"><label for="volumeAmount" id="volumeAmountLabel">Drug amount</label><input id="volumeAmount" type="text" inputmode="decimal" autocomplete="off" placeholder="Amount" disabled></div>
          <div class="field"><label for="volumeSupply">Volume (mL)</label><input id="volumeSupply" type="text" inputmode="decimal" autocomplete="off" placeholder="mL" disabled></div>
        </div>
        <div class="result dose-volume-result" aria-live="polite" aria-atomic="true"><div class="dose-volume-medication" id="volumeMedicationResult" hidden></div><div class="lbl" id="volumeResultLabel">Calculated draw volume</div><div class="big num" id="volumeOut">—</div><div class="lbl" id="volumeEquation">Enter the order and label above.</div></div>
        <div id="volumeWarning" class="warnbanner" role="status" hidden></div>
        <p class="p dose-volume-note">Confirm the medication, BHP order, matching units, actual concentration and syringe markings with your partner. Do not round a small volume or dilute without an approved method. Arithmetic only, not authorization to administer.</p>
        <details class="dose-volume-details"><summary>Calculation details</summary><p>Ordered total amount × labeled volume ÷ labeled drug amount. Use the actual final label if the medication has already been diluted. No automatic unit conversion, weight-based dosing or rounding to a syringe graduation. Changing the medication name or unit clears entered amounts. Leaving this tool or updating the patient clears all inputs. The name is a label only, not a drug or concentration lookup.</p></details>
      </section>`;
  };
  function updateDoseVolume(){
    const unit=volumeUnits[$('volumeUnit').value],inputs=['volumeOrder','volumeAmount','volumeSupply'].map($);
    const values=inputs.map(e=>volumeDecimal(e.value));
    const out=$('volumeOut'),eq=$('volumeEquation'),warning=$('volumeWarning'),label=$('volumeResultLabel'),med=$('volumeMedicationResult');
    out.textContent='—';eq.textContent='Enter the order and label above.';warning.hidden=true;warning.textContent='';label.textContent='Calculated draw volume';label.classList.remove('caution');med.hidden=true;med.textContent='';
    if(!unit)return;
    if(inputs.some((e,i)=>e.value!==''&&values[i]===null)){
      eq.textContent='Enter positive decimals (up to six decimal places).';
      return;
    }
    if(values.some(v=>v===null))return;
    const [dose,amount,supply]=values;
    const name=$('volumeMedication').value.trim();
    if(name){med.textContent=name;med.hidden=false;}
    // Exact rational volume; only the display is approximate for repeating
    // decimals. Never turn a tiny positive result into zero.
    const numerator=dose*supply;
    const scaled=numerator/amount,rem=numerator%amount;
    const tiny=scaled===0n,approx=rem!==0n;
    out.textContent=tiny?'<0.000001 mL':(approx?'≈ ':'')+volumeText(scaled+(rem*2n>=amount?1n:0n))+' mL';
    eq.textContent=`${volumeText(dose)} ${unit} × ${volumeText(supply)} mL ÷ ${volumeText(amount)} ${unit}`;
    const notices=[];
    if(scaled<100000n)notices.push('Very small volume: verify that your syringe can measure it accurately; if not, confirm an approved preparation with the BHP.');
    if(approx)notices.push('Displayed precision is limited; do not use the approximation as a rounded administration volume.');
    if(dose>amount)notices.push('Ordered amount exceeds the entered labeled amount. Recheck the order and available supply.');
    if(notices.length){
      label.textContent=dose>amount?'Recheck order and label':scaled<100000n?'Very small volume · verify syringe':'Approximate volume · verify precision';
      label.classList.add('caution');warning.textContent=notices.join(' ');warning.hidden=false;
    }
  }
  const baseRenderActiveTool=renderActiveTool;
  renderActiveTool=function(id){
    baseRenderActiveTool(id);
    if(id!=='dosevolume')return;
    const unit=$('volumeUnit'),inputs=['volumeOrder','volumeAmount','volumeSupply'].map($);
    unit.addEventListener('change',()=>{
      const label=volumeUnits[unit.value];
      // Changing units always requires new amounts, never reinterpret old ones.
      for(const input of inputs){input.value='';input.disabled=!label;}
      $('volumeOrderLabel').textContent='BHP-ordered total dose'+(label?' ('+label+')':'');
      $('volumeAmountLabel').textContent='Drug amount'+(label?' ('+label+')':'');
      updateDoseVolume();
    });
    for(const input of inputs)input.addEventListener('input',updateDoseVolume);
    $('volumeMedication').addEventListener('input',()=>{
      // Never relabel an existing calculation as a different drug.
      for(const input of inputs)input.value='';
      updateDoseVolume();
    });
  };
  const baseInvalidatePatientTool=invalidatePatientTool;
  invalidatePatientTool=function(){
    if(S.tool==='dosevolume'){
      S.tool=null;$('toolHome').classList.remove('hide');
      renderToolHome('Patient updated — previous drug volume inputs cleared.');
    }
    baseInvalidatePatientTool();
  };
  let toolHomeScroll=0;
  const baseToolHome=renderToolHome;renderToolHome=function(...args){baseToolHome(...args);const shortcut=document.createElement('button');shortcut.type='button';shortcut.id='pediatricChartsTool';shortcut.className='tool';shortcut.innerHTML='<div class="ti" aria-hidden="true">📖</div><div class="tn">Pediatric charts</div><div class="td">Weight bands · PDC v5.4 reference</div>';shortcut.onclick=()=>{toolHomeScroll=window.scrollY;pedsToolsNav.hidden=false;switchPane('peds');requestAnimationFrame(()=>{if(activePane!=='peds'||pedsToolsNav.hidden)return;window.scrollTo(0,0);if(!$('pane-peds').contains(document.activeElement)&&!document.activeElement?.closest('#fieldPatientControls'))$('pedsToolsBack').focus({preventScroll:true});});};const grid=$('toolHome').querySelector('.toolgrid');
    const title=document.createElement('h1');title.className='field-tools-title';title.textContent='Tools';$('toolHome').prepend(title);
    const drip=grid.querySelector('[data-tool-id="drip"]'),dopa=grid.querySelector('[data-tool-id="dopa"]');
    drip.querySelector('.td').textContent='gtt/sec · gtt/min · mL/hr';
    dopa.querySelector('.td').textContent='800 mcg/mL · mL/hr & gtt/sec';
    drip.classList.add('field-infusion-tool');dopa.classList.add('field-infusion-tool');
    grid.prepend(drip,dopa,grid.querySelector('[data-tool-id="dosevolume"]'),shortcut);
  };
  $('pedsToolsBack').onclick=()=>{pedsToolsNav.hidden=true;switchPane('tools');requestAnimationFrame(()=>{if(activePane!=='tools')return;window.scrollTo(0,toolHomeScroll);$('pediatricChartsTool')?.focus({preventScroll:true});});};
  const baseOpenTool=openTool;openTool=function(id,fromChip){if(!S.tool&&activePane==='tools')toolHomeScroll=window.scrollY;baseOpenTool(id,fromChip);requestAnimationFrame(()=>{if(activePane!=='tools'||S.tool!==id)return;const bar=$('toolView').querySelector('.field-tool-nav');if(bar){const offset=header.getBoundingClientRect().height+$('ptbar').getBoundingClientRect().height;window.scrollTo({top:Math.max(0,bar.getBoundingClientRect().top+window.scrollY-offset),behavior:'instant'});if(!$('toolView').contains(document.activeElement)&&!document.activeElement?.closest('#fieldPatientControls'))$('allToolsBack')?.focus({preventScroll:true});}});};
  const baseCloseTool=closeTool;closeTool=function(){const id=S.tool;baseCloseTool();requestAnimationFrame(()=>{if(activePane!=='tools'||S.tool)return;window.scrollTo(0,toolHomeScroll);($('toolHome').querySelector(`[data-tool-id="${id}"]`)||$('pediatricChartsTool'))?.focus({preventScroll:true});});};
  const baseSwitch=switchPane;switchPane=function(id){if(activePane==='tools'&&id!=='tools'&&S.tool==='dosevolume')baseCloseTool();if(id!==activePane&&!S.validation.length)setEntry(false);if(activePane==='peds'&&id!=='peds')pedsToolsNav.hidden=true;baseSwitch(id);sync();};
  renderToolHome();
  scrollToCalculations=function(){requestAnimationFrame(()=>{
    const target=$('results').querySelector('.pathway-notice,.sec:not([data-sec="summary"])')||$('workflow');
    const offset=header.getBoundingClientRect().height+$('ptbar').getBoundingClientRect().height+12;
    window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset),behavior:'instant'});
  });};
  const nav=$('fieldNav');nav.querySelector('[data-pane="peds"]')?.remove();nav.querySelector('[data-pane="critical"]')?.remove();
  const refButton=nav.querySelector('[data-pane="dir"]');refButton.childNodes.forEach(n=>{if(n.nodeType===Node.TEXT_NODE)n.textContent='Reference';});
  for(const b of nav.querySelectorAll('button')){b.type='button';b.onclick=()=>b.dataset.pane==='calc'&&UI.goHome?UI.goHome():switchPane(b.dataset.pane);}
  $('critClose').innerHTML=icons.arrow+'Calculator';$('critClose').onclick=()=>UI.returnFromCritical?UI.returnFromCritical():UI.goHome?UI.goHome():switchPane('calc');$('critClose').setAttribute('aria-label','Back to Calculator');
  // A tap outside the menu dismisses it without activating a covered control.
  $('critShade').addEventListener('click',()=>closeCriticalPicker());
  // Keep the workflow aid optional and preserve the existing per-encounter
  // checklist state, reset, button semantics and disclosure memory.
  const baseRoscChecklist=critRoscChecklist;
  critRoscChecklist=function(){
    const done=ROSC_CHECKLIST.filter(item=>roscChecklistState[item.id]).length;
    return `<details id="roscChecklistDisclosure" class="rosc-check-disclosure" data-detail-key="rosc-checklist"${cardDetailsOpen['rosc-checklist']?' open':''}>
      <summary id="roscChecklistToggle"><span>ROSC checklist</span><small>${done}/${ROSC_CHECKLIST.length} complete</small></summary>
      ${baseRoscChecklist()}
    </details>`;
  };
  function refineRoscOverview(overview){
    if(!overview)return;
    overview.classList.add('rosc-overview');
    const targets=overview.querySelector('.crit-targets');
    if(!targets)return;
    // The original ROSC targets and DOPamine age gate stay intact.
    // Assisted rate is the same existing age-aware airway reference, not
    // a ventilation order for a spontaneously breathing patient.
    const p=S.pt,invalid=!!S.validation.length;
    const vent=invalid?'Verify patient':critVentRate(p);
    const dopamine=targets.lastElementChild;
    dopamine.querySelector('small').textContent='DOPamine SBP';
    if(invalid)dopamine.querySelector('b').textContent='Verify patient';
    else if(p?.ageYears>=8)dopamine.querySelector('b').textContent='≥90–<110 mmHg';
    const tile=document.createElement('div');tile.className='crit-target';
    tile.innerHTML=`<small>Advanced airway vent</small><b class="num">${esc(vent)}</b>`;
    targets.insertBefore(tile,dopamine);
    const title=document.createElement('h3');title.className='rosc-overview-title';title.textContent='ROSC priorities';overview.prepend(title);
    const notes=document.createElement('div');notes.className='rosc-priority-rows';
    // PCS 5.4 pp.117–119; Aug 2026 Companion pp.43,61. Keep requirements
    // visible even with the optional checklist and Show Details closed.
    notes.innerHTML=`<p><b>Ventilation:</b> Reconfirm airway; titrate with waveform capnography if available. Avoid hyperventilation.</p>
      <p><b>Before NaCl:</b> 2 hypotensive BPs (≥1 manual), clear chest; exclude fluid overload.</p>
      <p><b>Perfusion:</b> If NaCl given, reassess response before DOPamine, if eligible.</p>
      <p><b>12-lead ECG:</b> Consider ECG acquisition/interpretation and transport in parallel.</p>`;
    targets.after(notes);
    const details=overview.querySelector('details');
    if(details)details.insertAdjacentHTML('beforeend',srcLink('PCS p.117–119 · CD p.43, 61'));
  }
  // Return the persistent service profile to its host before rebuilding the cards.
  const profile=$('critProfile');
  const baseCritical=renderCritGrid;
  renderCritGrid=function(){
    if(profile.parentElement!==$('critContent').parentElement)$('critContent').before(profile);
    baseCritical();
    const path=critPath(),root=$('critContent'),treatment=$('crit-treatment');
    // These two non-medication reminders are already present in the ROSC
    // overview. Keep their original cards under Show Details only; all
    // medication/eligibility cards and reference content remain intact.
    if(path?.id==='rosc'&&treatment){
      for(const row of treatment.querySelectorAll('.care-row')){
        const label=row.querySelector('.rname')?.textContent.trim()||'';
        if(label.startsWith('Targets — oxygenation & ventilation')||label.startsWith('12-lead ECG'))row.classList.add('rosc-duplicate-summary');
      }
    }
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
      if($('medicalTor')){
        const patch=DIR.find(d=>d.id==='arrest').patch;
        start.innerHTML=`<button type="button" class="crit-alert arrest-patch" data-jump="medicalTor" aria-controls="medicalTor"><span>${esc(patch).replace('MANDATORY:', '<strong>MANDATORY:</strong>')}</span>${svg('<path d="m9 6 6 6-6 6"/>')}</button>`;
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
      const firstDose=treatment?.querySelector('.care-row:not(.rosc-duplicate-summary) .care-dose')||treatment?.querySelector('.care-dose');
      if(firstDose)firstDose.insertBefore(profile,firstDose.querySelector('.card-details'));
    }
    if(path?.id==='rosc')refineRoscOverview(overview);
    // Keep actionable targets and the optional ROSC checklist available.
    if(overview&&treatment&&!['rosc','arrest'].includes(path.id))treatment.after(overview);
    sync();
  };
  function sync(){
    placePatientControls();
    document.body.dataset.fieldPane=activePane;
    for(const b of nav.querySelectorAll('[data-pane]')){const on=b.dataset.pane===(activePane==='peds'?'dir':activePane==='critical'?'calc':activePane);b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    for(const b of document.querySelectorAll('[data-reference-pane]'))b.setAttribute('aria-pressed',String(b.dataset.referencePane===activePane));
    nav.inert=false;nav.setAttribute('aria-label',activePane==='critical'?'App navigation — Calculator care pathway':'App navigation');
  }
  if('ResizeObserver'in window)new ResizeObserver(()=>document.documentElement.style.setProperty('--field-header-height',header.getBoundingClientRect().height+'px')).observe(header,{box:'border-box'});
  if(readFieldProfile().daylight==null)applyDaylight(true);
  setEntry(true);S.entryCollapsed=false;renderEntryState();renderPtBar();renderEstNote();renderPeds();syncDisplayControls();sync();
})();
