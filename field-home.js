/* Problem-based Home and the existing directive directory share one clinical engine. */
(() => {
  'use strict';
  const ui = window.FIELD_UI = window.FIELD_UI || {};
  const base = {
    renderResults: window.renderResults,
    selectCase: window.selectCase,
    updateCalcSearch: window.updateCalcSearch,
    useExactCalc: window.useExactCalc,
    newPatient: window.newPatient
  };
  const state = {medications:[],mode:'start',group:null,query:'',selectedId:null,startScroll:0,directoryScroll:0,detailScroll:{},returnMode:'start'};
  const criticalIds = {
    arrest:'arrest',nrp:'newborn',rosc:'rosc',hyperk:'hyperk',brady:'brady',
    tachy:'tachy',cshock:'cshock',bronch:'bronch',acpe:'acpe',psed:'psed',
    allergy:'allergy',croup:'croup',seizure:'seizure',hypogly:'hypogly',
    opioid:'opioid',adrenal:'adrenal',analgesia:'pain',combative:'combative',ob:'ob'
  };
  const guardedCriticalRows = new Set(['brady','cshock','tachy']);
  const byName = (a,b) => a.n.localeCompare(b.n,'en',{sensitivity:'base'});
  const directives = DIR.slice().sort(byName);
  // Home shortcuts are a subset of the complete searchable A–Z directory.
  const homeGroups=[
    {id:'arrest',icon:'medicalArrest',label:'Medical Arrest / ROSC',ids:['arrest','rosc']},
    {id:'rhythm',icon:'cardiac',label:'Cardiac',ids:['ischemia','brady','tachy','cshock','acpe']},
    {id:'airbreath',label:'Respiratory',ids:['bronch','croup','cpap','tension']},
    {id:'neurometab',label:'Neuro / Metabolic',ids:['seizure','hypogly','hyperk','adrenal']},
    {id:'toxicology',label:'Allergy / Toxicology',ids:['allergy','opioid']},
    {id:'painsedation',icon:'pill',label:'Pain, Nausea & Sedation',ids:['analgesia','nausea','combative','psed']},
    {id:'access',label:'Fluids, Access & Hemorrhage',ids:['ivft','txa','cvad','aio','pio']},
    {id:'obnewborn',label:'OB / Newborn',ids:['ob','nrp']}
  ];
  const problemIcons={
    medicalArrest:'<path d="M3 12C-1 4 8 1 12 6c4-5 13-2 9 6l-9 9-7-7M2 12h5l2-4 4 8 2-4h7"/>',
    cardiac:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
    toxicology:'<path d="M8 3h8m-6 0v6L4 19a1.5 1.5 0 0 0 1.5 2h13a1.5 1.5 0 0 0 1.5-2L14 9V3M8 13h8M10 17h.1m4 1h.1"/>',
    access:'<path d="M12 2c-2 4-7.5 9-7.5 13a7.5 7.5 0 0 0 15 0c0-4-5.5-9-7.5-13ZM8 15a4 4 0 0 0 3 3.8"/>',
    pill:'<path d="M3.5 13.5a5 5 0 0 0 7 7l10-10a5 5 0 0 0-7-7Z M8.5 8.5l7 7"/>',
    calculator:'<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8M8 12h.1m4 0h.1m4 0h.1M8 16h.1m4 0h.1m4 0h.1"/>',
    next:'<path d="m9 5 7 7-7 7"/>',

    arrest:'<path d="m13 2-8 12h6l-1 8 9-13h-7l1-7Z"/>',
    rhythm:'<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11Z"/>',
    airbreath:'<path d="M12 3v8m0-3L8 6c-2 1-5 6-5 11 0 3 6 3 7 0v-6m2-3 4-2c2 1 5 6 5 11 0 3-6 3-7 0v-6"/>',
    painsedation:'<path d="m7 4 13 13a4 4 0 0 1-6 5L2 9a4 4 0 0 1 5-5Z"/><path d="m7 14 6-6M6 8h.01M8 10h.01M14 16h.01M16 18h.01"/>',
    neurometab:'<path d="M9 3a4 4 0 0 0-4 4 4 4 0 0 0-1 7 4 4 0 0 0 5 6m6-17a4 4 0 0 1 4 4 4 4 0 0 1 1 7 4 4 0 0 1-5 6M12 3v18M7 9l5 2m5-2-5 2M8 16l4-2m4 2-4-2"/>',
    obnewborn:'<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M8 15s4 4 8 0M12 3s-3 2 0 4"/>'
  };
  const problemIcon=id=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${problemIcons[id]||problemIcons.arrest}</svg>`;
  let container, browse, detail, search, directoryList, count;
  let criticalReturn=null;

  function shellSync(){ if(typeof ui.sync==='function')ui.sync(); }
  function rememberScroll(){
    if(activePane!=='calc')return;
    if(state.mode==='start')state.startScroll=window.scrollY;
    else if(state.mode==='directory')state.directoryScroll=window.scrollY;
    else if(state.mode==='detail'&&state.selectedId&&!state.medications.length)state.detailScroll[state.selectedId]=window.scrollY;
  }
  function ensureHome(){
    if(container?.isConnected)return;
    const workflow=document.getElementById('workflow');
    if(!workflow)return;
    container=document.createElement('section');
    container.id='homeDirectory';container.className='home-directory';
    container.setAttribute('aria-label','Field workspace');
    container.innerHTML=`<div id="homeDirectoryBrowse">
      <div class="home-heading"><div><div class="field-page-kicker" id="homeBrowseKicker">FIELD WORKSPACE</div><h1 id="homeBrowseTitle" tabindex="-1">What do you need?</h1><p id="homeBrowseDescription">Search or browse by category.</p></div></div>
      <div class="home-search"><label for="homeSearch">Find a medical directive or medication</label><input id="homeSearch" type="search" inputmode="search" autocomplete="off" placeholder="Find a medical directive or medication" style="font-size:16px"><button class="home-action" type="button" id="homeClearSearch" hidden>Clear search</button></div>
        <button type="button" class="home-critical-action" id="homeOpenCritical" data-home-critical><span>Critical Care<small>Consolidated directives for time-sensitive, high acuity calls</small></span><span class="home-critical-icons" aria-hidden="true">${problemIcon('arrest')}${problemIcon('next')}</span></button>
      <details id="homePatientSummary" hidden>
        <summary>
          <span class="patient-summary-heading">${problemIcon('cardiac')}<span>Patient Summary</span><small></small>${problemIcon('next')}</span>
          <span class="patient-vitals"></span>
        </summary>
        <div class="patient-summary-body"></div>
      </details>
      <div id="homeSearchResults" class="home-search-results" hidden><div class="home-directory-toolbar"><button type="button" class="home-back" id="homeProblemBack" data-home-start hidden>‹ All categories</button><p id="homeDirectoryCount" role="status" aria-live="polite"></p><button class="home-action" type="button" id="homeDirectoryCalculations" data-home-all>All calculations</button></div><div id="homeDirectiveList"></div></div>
      <div id="homeProblemStart" class="home-problem-start">
        <div class="home-problem-heading"><h2>Medical directives</h2><button type="button" class="home-back" data-home-browse>Browse all ${directives.length} A–Z</button></div>
        <div class="home-problem-grid" id="homeProblemGrid">${homeGroups.map(group=>`
          <button type="button" class="home-problem-tile" data-home-group="${group.id}">
            <span class="home-problem-icon">${problemIcon(group.icon||group.id)}${problemIcon('next')}</span>
            <span>${esc(group.label)}</span>
          </button>`).join('')}</div>
        <button type="button" class="home-all-calculations" data-home-all>${problemIcon('calculator')}All calculations${problemIcon('next')}</button>
      </div>
      </div><div id="homeDirectiveDetail" class="home-detail" hidden></div>`;
    workflow.before(container);
    browse=container.querySelector('#homeDirectoryBrowse');detail=container.querySelector('#homeDirectiveDetail');
    search=container.querySelector('#homeSearch');directoryList=container.querySelector('#homeDirectiveList');count=container.querySelector('#homeDirectoryCount');
    search.value=state.query;
    search.addEventListener('input',()=>{
      state.query=search.value;
      if(state.query)container.querySelector('#homePatientSummary').open=false;
      renderDirectory();
      if(state.query&&state.mode==='start')alignBelowPatient(search);
    });
    container.querySelector('#homeClearSearch').addEventListener('click',()=>{state.query='';search.value='';renderDirectory();search.focus({preventScroll:true});});
    container.addEventListener('click',event=>{
      const button=event.target.closest('button');if(!button||!container.contains(button))return;
      if(button.dataset.homeDirective)openCondition(button.dataset.homeDirective,button.dataset.medications?.split('|')||[]);
      else if(button.id==='homeDetails')applyViewMode(S.viewMode==='field'?'reference':'field');
      else if(button.hasAttribute('data-home-back'))returnFromDetail();
      else if(button.hasAttribute('data-home-start'))goHome();
      else if(button.hasAttribute('data-home-browse'))browseDirectives();
      else if(button.hasAttribute('data-home-critical'))openCriticalCare();
      else if(button.hasAttribute('data-home-care-path'))openCondition(state.selectedId,[],true);
      else if(button.dataset.homeGroup)showBrowse('directory',homeGroups.find(g=>g.id===button.dataset.homeGroup));
      else if(button.hasAttribute('data-home-all'))showAllCalculations();
      else if(button.hasAttribute('data-home-edit'))editPatient();
    });
  }
  function categoryCards(items){
    return `<div class="home-directive-cards">${items.map(d=>{
      const aux=d.tag==='aux';
      return `<button type="button" class="home-directive-card" data-home-directive="${esc(d.id)}">
        <span>${esc(d.n)}</span>
        ${aux?'<small aria-hidden="true">Aux</small>':''}
        <span class="home-screen-reader-only"> · ${aux?'Auxiliary':'ACP core'} · ${esc(d.pg)}</span>
        ${problemIcon('next')}
      </button>`;
    }).join('')}</div>`;
  }
  // Resolve names in the directive text independently of patient eligibility.
  // Never create a dose card just because the directive mentions a medication.
  const shortNames={epinephrine:'epi',nitroglycerin:'nitro',txa:'tranexamic acid'};
  function terms(name){return shortNames[name]?[name,shortNames[name]]:[name];}
  function mentions(text,name){
    return terms(name).some(term=>new RegExp('\\b'+term+'\\b','i').test(text));
  }
  function drugLabel(name){
    return ['txa','asa','d10w','d50w'].includes(name)?name.toUpperCase():name[0].toUpperCase()+name.slice(1);
  }
  function medicationMatches(text,query){
    if(!query)return [];
    return medicationNames.filter(name=>terms(name).some(term=>term.includes(query))&&mentions(text,name));
  }
  function matchesCard(row){
    // Look only at the drug name and drug-specific route labels. Contraindications
    // and notes often name other medications.
    const labels=[row.name.split(' (')[0],...(row.lines||[]).map(line=>line.l)];
    return state.medications.some(name=>labels.some(label=>mentions(label,name)));
  }
  function directoryEntries(items,group=''){
    let last='',html='';
    const heading=group?'h3':'h2';
    for(const {d,medications} of items){
      const letter=d.n.slice(0,1).toLocaleUpperCase();
      if(letter!==last){html+=`<${heading} class="home-letter" id="home-letter-${group?group+'-':''}${esc(letter)}">${esc(letter)}</${heading}>`;last=letter;}
      const match=medications.length?`<span class="home-medication">${esc(medications.map(drugLabel).join(' · '))}</span>`:'';
      html+=`<button type="button" class="home-directive-row" data-home-directive="${esc(d.id)}"${match?` data-medications="${esc(medications.join('|'))}"`:''}><span>${esc(d.n)}</span>${match}<small>${d.tag==='core'?'ACP core':'Auxiliary'} · ${esc(d.pg)}</small><span aria-hidden="true">›</span></button>`;
    }
    return html;
  }
  function renderPatientSummary(){
    const card=browse.querySelector('#homePatientSummary'),p=S.pt;
    const body=card.querySelector('.patient-summary-body');
    const band=card.querySelector('.patient-summary-heading small');
    const vitals=card.querySelector('.patient-vitals');
    if(!p||S.validation.length||(p.ageYears==null&&p.weightKg==null)){
      card.open=false;
      card.hidden=true;
      band.textContent='';
      vitals.replaceChildren();
      body.replaceChildren();
      return;
    }
    card.hidden=false;
    const v=p.vitals;
    band.textContent=v?.label||'Age required';
    let metrics='',source='';
    if(v){
      // The adult ranges include parenthetical thresholds. Keep these with the source note.
      const [hr,hrNote]=v.hr.split(' (');
      const [rr,rrNote]=v.rr.split(' (');
      const metric=(name,value,unit)=>`<span><span>${name}</span><b class="num">${esc(value)}</b><small>${unit}</small></span>`;
      metrics=metric(p.isPeds?'Normal HR':'HR (PCS)',hr,'bpm')
        +metric(p.isPeds?'Normal RR':'Resting RR',rr,p.isPeds?'breaths/min':'breaths/min · EXT')
        +metric('SBP cutoff','≥'+p.normoSBP,'mmHg');
      const notes=[hrNote,rrNote].filter(Boolean).map(note=>esc(note.replace(/\)$/,'')));
      source=`<div class="patient-vitals-source">${notes.length?notes.join(' · ')+'<br>':''}${esc(SRC_LINKS.PCS.name)} · ${referenceHTML(v.src)}</div>`;
    }
    vitals.innerHTML=metrics;
    body.innerHTML=summaryRows(p,{home:true})+source;
  }
  function renderDirectory(){
    if(!directoryList)return;
    const group=state.group;
    const raw=group?'':state.query.toLocaleLowerCase().trim(),query=Object.hasOwn(SEARCH_ALIASES,raw)?SEARCH_ALIASES[raw]:raw;
    search.closest('.home-search').hidden=!!group;
    const directory=state.mode==='directory',showResults=directory||!!raw;
    browse.querySelector('.home-heading').classList.toggle('home-screen-reader-only',!directory);
    container.querySelector('#homeBrowseTitle').textContent=group?.label||(directory?'Medical directives':'What do you need?');
    container.querySelector('#homeBrowseDescription').hidden=!!group;
    container.querySelector('#homeBrowseDescription').textContent=directory?'Core directives first, then auxiliary. Each section is A–Z.':'Search or browse by category.';
    container.querySelector('#homeBrowseKicker').textContent=directory?'DIRECTIVE DIRECTORY':'FIELD WORKSPACE';
    container.querySelector('#homeProblemStart').hidden=showResults;
    container.querySelector('#homeOpenCritical').classList.toggle('compact-critical-action',showResults);
    container.querySelector('#homeSearchResults').hidden=!showResults;
    container.querySelector('#homeProblemBack').hidden=!directory;
    container.querySelector('#homeDirectoryCalculations').hidden=!directory;
    container.querySelector('#homeClearSearch').hidden=!state.query;
    if(group){
      const items=group.ids.map(id=>DIR.find(d=>d.id===id)).filter(Boolean);
      directoryList.innerHTML=categoryCards(items);
      count.textContent=`${items.length} directives`;
      return;
    }
    if(!showResults){directoryList.innerHTML='';count.textContent='';return;}
    const matches=directives.flatMap(d=>{
      const text=[d.n,d.ind,...(d.tx||[]),d.cc||''].join(' ').toLocaleLowerCase();
      const medications=medicationMatches(text,query);
      return !query||text.includes(query)||medications.length?[{d,medications}]:[];
    });
    const html=directory?[
      {tag:'core',label:'Core directives'},
      {tag:'aux',label:'Auxiliary directives'}
    ].map(group=>{
      const items=matches.filter(({d})=>d.tag===group.tag);
      return items.length?`<section class="home-directive-group" data-home-directive-group="${group.tag}" aria-labelledby="home-${group.tag}-title"><h2 id="home-${group.tag}-title" class="home-directive-group-title">${group.label}</h2>${directoryEntries(items,group.tag)}</section>`:'';
    }).join(''):directoryEntries(matches);
    directoryList.innerHTML=html||'<p class="home-empty">No directive matches. Try another medical directive or medication.</p>';
    count.textContent=`${matches.length} of ${directives.length} directives${raw?' · searching all directives':''}`;
  }
  function mappedRows(d,p){
    const drugs=cardMedications(p),rows=[];
    for(const [section,items] of Object.entries(drugs))for(const row of items||[]){
      const names=ROW_DIR[section+'|'+row.name]||ROW_DIR[row.name]||SEC_DIR_DEFAULT[section]||[];
      if(names.includes(d.n))rows.push(row);
    }
    return rows;
  }
  function calculationsFor(d,p){
    // The shared cardiac dopamine array also contains ROSC-eligible pediatric
    // values. Never merge that array back into adult Brady/shock destinations.
    if(guardedCriticalRows.has(d.id)){
      const data=critRowsForPath(p,criticalIds[d.id]);
      return{rows:data.rows,electrical:data.electrical||[]};
    }
    // Exact directive mapping retains all existing rows, including the complete
    // opioid-withdrawal reference and the additional medical-arrest branches.
    return{rows:mappedRows(d,p),electrical:[]};
  }
  function patientNotices(p,id){
    const criticalId=criticalIds[id];
    if(criticalId)return critWarnings(p,criticalId,'home');
    let html='';
    if(S.validation.length)html+=`<div class="warnbanner red"><b>Verify patient:</b> ${S.validation.map(esc).join(' ')}</div>`;
    if(p?.weightSrc&&p.weightSrc!=='entered')html+=`<div class="warnbanner"><b>Estimated weight in use:</b> ${esc(fmt(p.weightKg))} kg from ${esc(p.weightSrc)}. Confirm an actual weight and independently cross-check every dose.</div>`;
    if(p?.ageYears==null)html+='<div class="warnbanner red"><b>Age unknown:</b> age-gated calculations remain unavailable. Do not infer adult eligibility from weight.</div>';
    if(p?.weightKg==null)html+='<div class="warnbanner"><b>Weight required:</b> weight-based doses and draw volumes cannot be populated.</div>';
    return html;
  }
  // Some safety information used to appear only in the appended source card.
  // Carry it on the relevant treatment without modifying the calculation engine.
  function homeTreatmentRows(d,rows){
    return rows.flatMap(r=>{
      // The shared eligibility warning already precedes both shock cards.
      if(d.id==='cshock'&&r.sub)return {...r,sub:r.sub.replace(' · Contact BHP if bradycardic.','')};
      if(d.id==='ivft'&&r.name==='DKA <12 y — MANDATORY PATCH')return []; // Shown before the bolus.
      if(d.id==='ivft'&&r.name==='Bolus — hypotension')return {...r,contra:d.contra.join(' · ')};
      if(d.id==='txa')return {...r,contra:d.contra.join(' · ')};
      if(d.id==='ob'&&r.name==='Oxytocin — post-delivery'){
        const criteria=items=>items.map(item=>item.replace(/^Oxytocin: /,'')).join(' · ');
        const when=r.when.replace('after delivery of all fetuses and/or placenta',criteria(d.cond));
        return {...r,when,contra:criteria(d.contra)};
      }
      if(d.id==='arrest'&&r.name==='Defibrillation — manual')return {...r,when:d.cond[0],contra:d.contra[0]};
      if(d.id==='nrp'&&r.name==='EPINEPHrine IV/IO')return {...r,when:d.cond[0],contra:d.contra.join(' · ')};
      return r;
    });
  }
  function homePatch(d,p){
    // Analgesia, cardiogenic shock and pediatric tachycardia already have
    // patient-specific notices. Keep the IV bolus warning before any dose.
    if(!d.patch||['analgesia','cshock'].includes(d.id))return '';
    if(d.id==='arrest'&&!(p.ageYears>=16))return '';
    if(d.id==='tachy'&&!(p.ageYears>=18))return '';
    if(d.id==='ivft'&&p.ageYears>=12)return '';
    return `<div class="warnbanner"><b>Patch point</b><br>${referenceHTML(d.patch)}${d.id==='ivft'?' '+referenceHTML('PCS p.142'):''}</div>`;
  }
  function renderDetail(){
    const d=DIR.find(item=>item.id===state.selectedId);
    if(!d){state.mode='start';renderDirectory();return;}
    const p=S.pt,hasPatient=!!p&&(p.ageYears!=null||p.weightKg!=null),valid=hasPatient&&!S.validation.length;
    const data=valid?calculationsFor(d,p):{rows:[],electrical:[]};
    const pediatricChart=d.id==='tachy'&&p?.ageYears!=null&&p.ageYears<18;
    const hasCalculations=doseDirectiveNames.has(d.n);
    const action=hasCalculations&&!hasPatient?'<button type="button" class="home-action" data-home-edit>Enter patient</button>':'';
    const show=S.viewMode==='reference';
    const back=state.medications.length?'Search results':state.group?esc(state.group.label):state.returnMode==='directory'?'All directives':'Home';
    const heading=`<div class="home-heading">
      <div class="home-detail-actions">
        <button type="button" class="home-back" data-home-back>‹ ${back}</button>
        <button type="button" id="homeDetails" class="calc-details-toggle" aria-controls="homeDetailBody" aria-expanded="${show}">${show?'Hide Details':'Show Details'}</button>
      </div>
      <h1 id="homeDetailTitle" tabindex="-1">${esc(d.n)}</h1>
      ${criticalIds[d.id]?'<button type="button" class="home-action" data-home-care-path>Open care pathway</button>':''}
    </div>`;
    let html=`<p class="directive-meta">${d.tag==='core'?'ACP core':'Auxiliary'} · ${esc(d.pg)}</p><p class="care-indication">${esc(d.ind)}</p>${action}`;
    const rows=homeTreatmentRows(d,data.rows);
    const matched=state.medications.length?rows.filter(matchesCard):[];
    const ready=matched.filter(row=>!row.needW);
    if(state.medications.length&&hasCalculations&&!ready.length&&!S.validation.length){
      const missing=[];
      if(p?.ageYears==null)missing.push('age');
      if(p?.weightKg==null&&(matched.length||!rows.length||p?.ageYears==null))missing.push('weight');
      const drug=esc(state.medications.map(drugLabel).join(' / '));
      html+=`<p class="home-match-status" role="status">${missing.length?
        `Enter ${missing.join(' and ')} to check ${drug} calculations.`:
        `No ${drug} calculation is available for this patient. Review the directive criteria.`}</p>`;
    }
    const display=content=>{
      detail.innerHTML=heading+'<div id="homeDetailBody">'+content+'</div>';
      if(ready.length){
        const card=detail.querySelector('.home-dose-list .row');
        card.classList.add('home-match');
        card.tabIndex=-1;
        // Keep the original notices between the matched drug name and its
        // first value. An estimated weight plus a patch can fill a short phone.
        const notices=detail.querySelectorAll('#homeDetailBody > :is(.crit-alert,.warnbanner)');
        card.querySelector('.care-drug').after(...notices);
      }
      syncCalculatorPanels(detail);
    };
    // Procedures have no dose cards. Show their instructions once under the existing heading.
    if(!hasCalculations){
      display(html+directiveSectionsHTML(d));
      highlightMedicationLabels(detail,'.dir-treatment-list');
      return;
    }
    if(hasPatient)html+=patientNotices(p,d.id);
    if(valid)html+=homePatch(d,p);
    if(REFERENCE_REVIEW[d.id]){
      const review=REFERENCE_REVIEW[d.id].replace(' below',' in Reference');
      html+=`<div class="warnbanner red">${referenceHTML(review)}</div>`;
    }
    if(rows.length){
      // Group search matches first without filtering out routes or alternatives.
      const ordered=ready.length?[...ready,...rows.filter(row=>!ready.includes(row))]:rows;
      html+=`<section class="home-calculations${pediatricChart?'':' care-summary'}" aria-labelledby="homeCalculationTitle"><h2 id="homeCalculationTitle">${pediatricChart?'Pediatric BHP patch-reference values':'Patient-specific calculations'}</h2><p>${pediatricChart?'Published chart-band values for BHP consultation, not exact patient calculations or authorization to treat.':'Check conditions, contraindications and patch requirements. A dose alone does not establish eligibility.'}</p><div class="home-dose-list">${treatmentRowsHTML(ordered,d.n,'home')}</div></section>`;
    }else if(!data.electrical.length){
      html+=`<p class="home-empty">${hasPatient?'No patient-specific calculation available.':'Enter age and weight to see applicable calculations.'} See ${esc(d.n)} in the Reference tab for the full directive.</p>`;
    }
    if(data.electrical.length)html+=`<section class="home-calculations"><h2>Pediatric electrical therapy — BHP patch reference</h2>${data.electrical.map(calculatorRowHTML).join('')}</section>`;
    display(html);
  }
  function renderHome(){
    ensureHome();if(!container)return;
    const calculations=state.mode==='calculations';
    container.hidden=calculations;
    document.getElementById('workflow').hidden=!calculations;
    document.getElementById('results').hidden=!calculations;
    if(calculations)return;
    browse.hidden=!['start','directory'].includes(state.mode);detail.hidden=state.mode!=='detail';
    container.dataset.homeMode=state.mode;
    container.dataset.selectedDirective=state.selectedId||'';
    if(state.mode==='start')renderPatientSummary();
    else browse.querySelector('#homePatientSummary').hidden=true;
    if(state.mode==='start'||state.mode==='directory')renderDirectory();else renderDetail();
  }
  function editPatient(){
    if(typeof ui.editPatient==='function'){ui.editPatient();return;}
    S.entryCollapsed=false;renderEntryState();switchPane('calc');
    requestAnimationFrame(()=>document.getElementById('ageIn')?.focus({preventScroll:true}));
  }
  function patientOffset(){
    return document.querySelector('.field-header').offsetHeight+document.getElementById('ptbar').offsetHeight+12;
  }
  function alignBelowPatient(element){
    window.scrollBy(0,element.getBoundingClientRect().top-patientOffset());
  }
  function focusMatch(card){
    const heading=detail.querySelector('.home-heading');
    const available=document.getElementById('fieldNav').getBoundingClientRect().top-patientOffset();
    const header=card.querySelector('.care-drug');
    const fits=header.getBoundingClientRect().bottom-heading.getBoundingClientRect().top<=available;
    alignBelowPatient(fits?heading:detail.querySelector('.home-calculations > p'));
    card.focus({preventScroll:true});
  }
  function openCondition(id,medications=[],fromDetail=false){
    if(!medications.length&&criticalIds[id]&&CRIT_PATHS.some(p=>p.id===criticalIds[id])){
      rememberScroll();
      criticalReturn={mode:state.mode,group:state.group,id,fromDetail};
      switchPane('critical');
      selectCriticalPath(criticalIds[id]);
      setCriticalDetails(false);
      $('critical').scrollTop=0;
      $('critChange').focus({preventScroll:true});
      return true;
    }
    return openDirective(id,medications);
  }
  function returnFromCritical(){
    const back=criticalReturn;criticalReturn=null;
    if(!back){goHome();return;}
    // Restore the exact directory/search or dose-card location, including patient state.
    if(back.fromDetail){
      openDirective(back.id,state.medications);return;
    }
    state.selectedId=back.id;
    showBrowse(back.mode,back.group);
    requestAnimationFrame(()=>{if(back.id)container.querySelector('[data-home-directive="'+back.id+'"]')?.focus({preventScroll:true});else container.querySelector('#homeOpenCritical')?.focus({preventScroll:true});});
  }
  function openDirective(id,medications=[]){
    if(!DIR.some(d=>d.id===id))return false;
    rememberScroll();if(state.mode==='start'||state.mode==='directory')state.returnMode=state.mode;
    state.medications=medications;state.mode='detail';state.selectedId=id;S.uiDirective=id;
    resetPedsExact();S.query='';document.getElementById('calcSearch').value='';
    switchPane('calc');renderResults();
    requestAnimationFrame(()=>{
      if(state.mode!=='detail'||state.selectedId!==id)return;
      const match=detail.querySelector('.home-match');
      if(match){focusMatch(match);return;}
      if(!state.medications.length&&state.detailScroll[id]!=null)window.scrollTo(0,state.detailScroll[id]);
      else if(S.pt&&(S.pt.ageYears!=null||S.pt.weightKg!=null)&&!S.validation.length){
        detail.querySelector('.home-heading')?.scrollIntoView({block:'start'});
      }else window.scrollTo(0,0);
      if(!document.activeElement?.closest('#fieldPatientControls'))document.getElementById('homeDetailTitle')?.focus({preventScroll:true});
    });
    return true;
  }
  function showBrowse(mode,group=null){
    const returning=state.mode==='detail';
    const previousGroup=state.group;
    rememberScroll();state.medications=[];state.mode=mode;state.group=group;S.uiDirective=null;
    if(!returning&&mode==='directory')state.directoryScroll=0;
    switchPane('calc');renderResults();
    requestAnimationFrame(()=>{
      if(state.mode!==mode)return;
      window.scrollTo(0,mode==='directory'?state.directoryScroll:state.startScroll);
      const selected=state.selectedId&&container.querySelector(`[data-home-directive="${state.selectedId}"]`);
      const tile=previousGroup&&mode==='start'&&container.querySelector(`[data-home-group="${previousGroup.id}"]`);
      const target=tile||(returning&&selected?.getClientRects().length?selected:container.querySelector('#homeBrowseTitle'));
      if(!document.activeElement?.closest('#fieldPatientControls'))target.focus({preventScroll:true});
    });
  }
  function goHome(){criticalReturn=null;showBrowse('start');}
  function browseDirectives(){showBrowse('directory');}
  function returnFromDetail(){showBrowse(state.returnMode,state.group);}
  function openCriticalCare(groupId){
    if(groupId&&!CRIT_GROUPS.some(group=>group.id===groupId))return;
    rememberScroll();criticalReturn={mode:state.mode,group:state.group,id:null,fromDetail:false};switchPane('critical');
    // Only an explicit category click chooses a group. Patient entry and the
    // generic Critical CTA never infer a condition from age or weight.
    if(groupId)selectCriticalGroup(groupId);
  }
  function leaveDirectory(){
    rememberScroll();state.group=null;state.mode='calculations';S.uiDirective=null;
    renderHome();
  }
  function showAllCalculations(){
    leaveDirectory();switchPane('calc');window.selectCase('all');
  }

  window.renderResults=function(...args){
    if(state.mode==='calculations'){
      const results=document.getElementById('results');
      if(S.validation.length){
        // Keep invalid entries actionable beside the results rather than leave
        // partially populated treatment cards available while details are fixed.
        renderWorkflow();results.dataset.patientValidation='blocked';
        results.innerHTML=`<div class="warnbanner red" role="alert"><b>Verify patient details before using calculations.</b><p>${S.validation.map(esc).join(' ')}</p><button type="button" class="home-action" id="homeInvalidPatientEdit">Review patient details</button></div>`;
        results.querySelector('#homeInvalidPatientEdit').onclick=editPatient;
      }else{
        delete results.dataset.patientValidation;
        base.renderResults.apply(this,args);
        syncCalculatorPanels(results);
      }
    }
    renderHome();shellSync();
  };
  window.selectCase=function(...args){leaveDirectory();return base.selectCase.apply(this,args);};
  window.updateCalcSearch=function(...args){leaveDirectory();return base.updateCalcSearch.apply(this,args);};
  window.useExactCalc=function(...args){
    leaveDirectory();const result=base.useExactCalc.apply(this,args);
    // Bring the inline patient controls into view when entry is needed without
    // clearing the selected drug from the pediatric handoff.
    if(!S.pt||(S.pt.ageYears==null&&S.pt.weightKg==null)||S.validation.length)editPatient();
    return result;
  };
  window.newPatient=function(...args){
    const before=S.pt,result=base.newPatient.apply(this,args);
    // Accepted resets rebuild S.pt; cancelling leaves the encounter untouched.
    if(S.pt!==before&&S.ageVal==null&&S.wtVal==null&&S.tool==null){
      criticalReturn=null;
      Object.assign(state,{medications:[],mode:'start',group:null,query:'',selectedId:null,startScroll:0,directoryScroll:0,detailScroll:{},returnMode:'start'});
      // Inactive views can still hold the last rendered patient cards.
      detail?.replaceChildren();
      document.getElementById('results').replaceChildren();
      document.getElementById('searchStatus').replaceChildren();
      S.uiDirective=null;if(search)search.value='';renderResults();
    }
    return result;
  };
  const resetButton=document.getElementById('newPtTop');
  // Keep the shell's accepted-reset navigation/focus cleanup. Its handler calls the
  // wrapped global function; only a directly bound legacy handler needs repair.
  if(resetButton.onclick===base.newPatient)resetButton.onclick=window.newPatient;
  Object.assign(ui,{problemIcon,goHome,browseDirectives,openDirective,showAllCalculations,openCriticalCare,returnFromCritical});
  Object.defineProperty(ui,'directoryState',{configurable:true,get:()=>({mode:state.mode,query:state.query,selectedId:state.selectedId,startScroll:state.startScroll,directoryScroll:state.directoryScroll,returnMode:state.returnMode})});
  // Exposed for read-only regression checks; values still come from the shared
  // engine, never from an alternate formula or hand-copied dose table.
  ui.directiveCalculations=(id,p=S.pt)=>{const d=DIR.find(item=>item.id===id);return d&&p?calculationsFor(d,p):{rows:[],electrical:[]};};
  renderResults();
})();
