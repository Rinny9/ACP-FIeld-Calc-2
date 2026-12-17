// The only clinical-source migration is injection of the existing formatters.
// Keep comparing every calculation, directive, limit and stock value verbatim.
exports.withDrawAdapter=source=>source.replace('function drugCalcs(p) {',
  'function drugCalcs(p) { return calculateDrugRows(p, drawMl, drawMlRange); }\nfunction calculateDrugRows(p, drawMl, drawMlRange) {');
