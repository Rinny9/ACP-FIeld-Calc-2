// Explicit migrations for the historical clinical-source comparisons. Only
// move the two procedural schedules and add draws from the existing doses.
exports.withDrawAdapter=source=>source.replace('function drugCalcs(p) {',
  'function drugCalcs(p) { return calculateDrugRows(p, drawMl, drawMlRange); }\nfunction calculateDrugRows(p, drawMl, drawMlRange) {')
  .replace("m: 'q5 min · max total 150 mcg' }",
    "stock: 'fentanyl', m: drawMlRange(25 / CONC.fentanyl.v, 75 / CONC.fentanyl.v), schedule: 'q5 min · max total 150 mcg' }")
  .replace("m: 'max single 5 · q5 min · max total 10 mg' }",
    "stock: 'midazolam', m: drawMl(mz / CONC.midazolam.v), schedule: 'max single 5 mg · q5 min · max total 10 mg' }")
  .replace("${l.m?drawHTML(l.m):''}</span></div>",
    "${l.m?drawHTML(l.m):''}</span>${l.schedule?`<span class=\"route-schedule\">${doseTextHTML(l.schedule)}</span>`:''}</div>");
