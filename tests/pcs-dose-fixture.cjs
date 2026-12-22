// Migrate only these reviewed literals in historical snapshots. The current
// implementation is never passed in to generate the expected clinical results.
const assert=require('node:assert/strict');
const changes=[
  // ALS PCS 5.4 p.104, medical arrest ETT only.
  ['const ettMg = Math.min(0.1 * w, 2);','const ettMg = Math.max(0.5, Math.min(0.1 * w, 2));'],
  ['0.1 mg/kg (0.1 mL/kg) · max 2 mg','0.1 mg/kg (0.1 mL/kg) · min 0.5 mg · max 2 mg'],
  ['ETT: 0.1 mg/kg max 2 mg (<12 y)','ETT: 0.1 mg/kg, min 0.5 mg, max 2 mg (<12 y)'],
  // p.171, dimenhydrinate only. Include the fallback when no weight is available.
  ["name: 'DimenhyDRINATE', dose: w >= 50 ? '25–50 mg IV/IM' : '25 mg IV/IM', when: `${w >= 50 ? '≥50 kg' : '25–49 kg'}",
   "name: 'DimenhyDRINATE', dose: w >= 50 ? '25 mg or 50 mg IV/IM' : '25 mg IV/IM', when: `${w >= 50 ? '≥50 kg' : '25–<50 kg'}"],
  ['25–49 kg: 25 mg · ≥50 kg: 25–50 mg IV/IM','25–<50 kg: 25 mg · ≥50 kg: 25 mg or 50 mg IV/IM'],
  ['≥50 kg: 25–50 mg q30','≥50 kg: 25 mg or 50 mg q30']
];
exports.withPcsDoseChanges=source=>{
  const end=source.indexOf('// ============ APP STATE');
  assert.ok(end>0);
  let clinical=source.slice(0,end);
  for(const [oldText,newText] of changes){
    assert.equal(clinical.split(oldText).length+clinical.split(newText).length,3,'One known PCS field: '+oldText);
    clinical=clinical.replace(oldText,newText);
  }
  return clinical+source.slice(end);
};
