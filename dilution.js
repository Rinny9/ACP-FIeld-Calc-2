// Numerical preparation checks. No patient state, network, settings or storage.
// A recipe and its clinical scope are release-controlled, never user-editable.
const SmartDilution = (() => {
  'use strict';
  const approval = Object.freeze({verified:'verified', pending:'pending verification', rejected:'not approved'});
  const thresholds = Object.freeze({smallBelow:0.10, considerBelow:0.20});
  // No local preparation method has yet been documented as approved.
  const deployment = {hospital:null, version:'5.4', recipes:[]};
  const rawDraw = Symbol('calculated stock volume');
  const positive = n => Number.isFinite(n) && n > 0;
  const text = s => typeof s === 'string' && !!s.trim();
  const massUnit = u => u === 'mg' || u === 'mcg';
  const equal = (a,b) => positive(a) && positive(b) &&
    Math.abs(a-b) <= 16 * Number.EPSILON * Math.max(a,b);
  const fits = (a,b) => positive(a) && positive(b) && (a < b || equal(a,b));

  function convert(amount, from, to) {
    if (!positive(amount) || !massUnit(from) || !massUnit(to)) return null;
    const result = from === to ? amount : from === 'mg' ? amount * 1000 : amount / 1000;
    return positive(result) ? result : null;
  }
  function concentration(amount, volume) {
    if (!positive(amount) || !positive(volume)) return null;
    const value = amount / volume;
    return positive(value) ? value : null;
  }
  function weightDose(weight, perKg, maximum) {
    if (![weight, perKg, maximum].every(positive)) return null;
    const amount = weight * perKg;
    return positive(amount) ? Math.min(amount, maximum) : null;
  }
  function level(volume, limits = thresholds) {
    if (!positive(volume)) return 'invalid';
    if (!positive(limits?.smallBelow) || !positive(limits?.considerBelow) ||
        limits.smallBelow > limits.considerBelow) limits = thresholds;
    if (volume < limits.smallBelow && !equal(volume,limits.smallBelow)) return 'small';
    if (volume < limits.considerBelow && !equal(volume,limits.considerBelow)) return 'consider';
    return 'standard';
  }
  // No implicit rounding to a convenient syringe mark. If a result is not
  // measurable with the approved device, the recipe cannot be offered.
  // Only allow graduations that the card can represent exactly, including
  // the smallest positive mark. Do not assume decimal places from a float.
  function graduationPlaces(step) {
    if (positive(step)) for (let places=0;places<=6;places++) {
      if (equal(Number(step.toFixed(places)),step)) return places;
    }
    return null;
  }
  function measurable(volume, syringe) {
    if (!fits(volume, syringe?.capacity) || graduationPlaces(syringe.step) === null ||
        !equal(Number(volume.toFixed(6)),volume)) return false;
    const marks = Math.round(volume / syringe.step);
    return Number.isSafeInteger(marks) && marks > 0 && equal(marks * syringe.step, volume);
  }
  // Only convert a single dose that agrees with both the directive and the
  // original unrounded draw. A labelled concentration cannot authorize a method.
  function checkedDose(ctx) {
    if (!ctx?.eligible || !massUnit(ctx.unit) || !positive(ctx.stock)) return null;
    const dose = weightDose(ctx.weight,ctx.perKg,ctx.maximum);
    return equal(dose,ctx.dose) && equal(ctx.drawMl,dose/ctx.stock) ? ctx.dose : null;
  }
  function dilutedVolume(dose,stock,final) {
    if (![dose,stock,final].every(positive) || final >= stock) return null;
    const ml = dose / final;
    return positive(ml) ? ml : null;
  }
  // Read the totals of an already diluted medication. Capacity and stock
  // volume cannot substitute for the actual final volume on the label.
  function fromLabelTotals(dose,stock,total,finalMl) {
    if (!fits(dose,total)) return null;
    const final = concentration(total,finalMl);
    const ml = dilutedVolume(dose,stock,final);
    return fits(ml,finalMl) ? {final,ml} : null;
  }
  // A single label for case-specific verification, never a preparation
  // recipe or permission to dilute. Keep it out of the approval registry.
  const analgesiaLabel = Object.freeze({stock:50,total:50,finalMl:10,
    get final(){ return concentration(this.total,this.finalMl); }});
  function ketamineLabel(ctx) {
    if (ctx?.medication!=='ketamine' || ctx.directive!=='analgesia' || ctx.route!=='IV' ||
        ctx.unit!=='mg' || ctx.stock!==analgesiaLabel.stock || !Number.isFinite(ctx.age) ||
        ctx.age<1 || ctx.age>=18 || !checkedDose(ctx)) return null;
    return analgesiaLabel;
  }
  function confirmedKetamineVolume(dose,stock,confirmed) {
    if (confirmed!==true || stock!==analgesiaLabel.stock) return null;
    return fromLabelTotals(dose,stock,analgesiaLabel.total,analgesiaLabel.finalMl);
  }
  function calculate(ctx, spec) {
    if (!ctx || !spec || !massUnit(ctx.unit) || !positive(ctx.stock)) return null;
    const {stockMl,diluentMl,prepSyringe,adminSyringe} = spec;
    const stock = concentration(convert(spec.stockAmount,spec.unit,ctx.unit), spec.suppliedMl);
    const dose = checkedDose(ctx);
    if (!dose || !equal(stock,ctx.stock)) return null;
    if (!measurable(stockMl,prepSyringe) || !measurable(diluentMl,prepSyringe)) return null;
    const preparedMl = stockMl + diluentMl, total = stock * stockMl;
    if (!measurable(preparedMl,prepSyringe) || !equal(preparedMl,spec.finalMl)) return null;
    const final = concentration(total,preparedMl);
    if (!equal(final,convert(spec.finalConcentration,spec.unit,ctx.unit))) return null;
    const administerMl = dilutedVolume(dose,stock,final);
    if (!fits(administerMl,preparedMl) || !measurable(administerMl,adminSyringe)) return null;
    return {dose,stock,drawMl:ctx.drawMl,stockMl,diluentMl,preparedMl,total,final,administerMl,unit:ctx.unit};
  }
  function verified(spec,ctx,scope) {
    if (!spec || !ctx || spec.status !== approval.verified || !text(scope.hospital) ||
        spec.hospital !== scope.hospital || spec.version !== scope.version ||
        ![spec.source,spec.section,spec.approvalRef,spec.diluent,spec.transfer,spec.instructions,
          spec.medication,spec.directive,spec.route,spec.version].every(text)) return false;
    if (!/^\d{4}-\d\d-\d\d$/.test(spec.verifiedOn)) return false;
    const date = Date.parse(spec.verifiedOn);
    if (!Number.isFinite(date) || date > Date.now() || new Date(date).toISOString().slice(0,10)!==spec.verifiedOn) return false;
    if (!Number.isFinite(spec.minAge) || spec.minAge < 0 || !positive(spec.maxAgeExclusive) ||
        !Number.isFinite(ctx.age) || ctx.age < spec.minAge || ctx.age >= spec.maxAgeExclusive) return false;
    return ctx.eligible === true && spec.medication === ctx.medication &&
      spec.directive === ctx.directive && spec.route === ctx.route &&
      equal(convert(concentration(spec.stockAmount,spec.suppliedMl),spec.unit,ctx.unit),ctx.stock) &&
      Array.isArray(spec.warnings) && spec.warnings.every(text) &&
      (spec.patch === null || text(spec.patch)) && typeof spec.controlled === 'boolean';
  }
  function assess(low, high, ctx, scope = deployment) {
    const invalid = !positive(low) || !positive(high) || high < low;
    if (invalid) return {level:'invalid'};
    // Never apply the IV concentration check to intranasal analgesia.
    // Route restrictions take precedence over usability prompts and recipes.
    if (ctx?.medication==='ketamine' && ctx.directive==='analgesia' && ctx.route==='IN') {
      return {level:level(low),noDilution:true};
    }
    const fallback = {level:level(low)};
    // No extrapolation from an unselected range, an ambiguous match or an
    // unapproved route. Invalid metadata can never disable the default prompt.
    if (!ctx || !equal(low,high) || !equal(low,ctx.drawMl)) return fallback;
    const matches = scope.recipes.filter(spec=>verified(spec,ctx,scope));
    if (matches.length !== 1) return fallback;
    const spec = matches[0], severity = level(low,spec.thresholds);
    const plan = calculate(ctx,spec);
    if (!plan) {
      // An unsuitable device must never silence a required preparation.
      if (spec.required===true) return {level:'required'};
      return severity==='small'||fallback.level==='standard'?{level:severity}:fallback;
    }
    if (severity === 'standard' && spec.required !== true) return {level:severity};
    return {level:severity,spec,plan};
  }

  // Bind the original formatter arguments to each card before formatting.
  // Symbols survive UI copies without changing clinical snapshots or searches.
  function capture(patient, compute, single, range) {
    const draws = compute(patient,
      (ml,options) => ({low:ml,high:ml,display:single(ml,options)}),
      (low,high) => ({low,high,display:range(low,high)}));
    for (const rows of Object.values(draws)) for (const row of rows) {
      const volumes = [];
      function bind(target,key,slot,index) {
        const value = target[key];
        if (!value || typeof value !== 'object') return;
        target[key] = value.display;
        volumes.push({slot,index,low:value.low,high:value.high});
      }
      bind(row,'ml','main',0);
      bind(row,'ml2','second',1);
      row.lines?.forEach((line,index)=>bind(line,'m','line',index));
      if (volumes.length) row[rawDraw] = volumes;
    }
    return draws;
  }
  return Object.freeze({approval,thresholds,convert,concentration,weightDose,level,calculate,
    checkedDose,dilutedVolume,fromLabelTotals,ketamineLabel,confirmedKetamineVolume,
    assess,capture,graduationPlaces,volumes:row=>row[rawDraw] || []});
})();
if (typeof module !== 'undefined') module.exports = SmartDilution;
