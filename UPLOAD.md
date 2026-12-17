# GitHub upload

Build 2026.12.17.9 adds small-volume warnings and an approval-gated dilution assistant. Include `dilution.js` in every release and offline pack. See [DILUTION.md](DILUTION.md) for coverage and clinical review items.

Build 2026.11.17.1 replaces Emergency Childbirth's contraindication placeholder with the five oxytocin contraindications verified against ALS PCS5.4 printed page175. The adjacent timing summary now reads <4 h, consistent with the source's ≥4-hour contraindication. The shared directive summary updates in Reference, Calculator and Critical; doses, draw volumes and calculation logic are unchanged. Publish index.html, the versioned UI assets and sw.js together.

Build 2026.11.05.1 splits the Calculator's Browse all 34 directives directory into Core directives first, followed by Auxiliary directives. Each section is alphabetical, and directory search retains the same grouping while hiding empty sections. Home search remains alphabetical across all matches. Directive content, classifications, calculations and patient state are unchanged. Publish index.html, the versioned UI assets and sw.js together.

Build 2026.11.03.2 gives the Bradycardia and Cardiogenic Shock DOPamine cards one consistent teal colour for dose text, including the starting dose, and white mL/hr flow values in night mode. Daylight uses dark flow text for contrast. Existing row tints, clinical values and calculations are retained. Publish index.html, the versioned UI assets and sw.js together.

Build 2026.11.03.1 makes All tools a prominent sticky return button, restores the original Tools tile on return and adds a Pediatric charts shortcut with a contextual Back to Tools. DOPamine rows under Bradycardia/Cardiogenic Shock use distinct day/night colours while retaining every numeric value. Lidocaine's ETT alternative-route doses are labelled first/second, with PCS105/107 references, and the card shows only the relevant lidocaine stock concentration. No clinical formulas, dose values, chart data or infusion rates change. Publish the versioned UI assets, index.html and sw.js together.

Build 2026.11.02.4 applies nearest-0.05 mL display to calculated medication draws in Calculator and Critical, including ranges, repeat doses, route-specific values and dextrose. Changed values show the calculated volume and a verification reminder. Small positive draws below 0.05 mL and rounding that increases a calculated single dose or leaves its original range retain the calculated value with a precision notice; invalid draws show a verification prompt. This does not create a clinical rounding protocol. Mass-dose formulas, reference tables, infusion rates and fluid boluses are unchanged. Publish index.html, all versioned UI files and sw.js together.

Build 2026.11.02.3 structures the directly editable Patient information panel into clearly labelled age/unit and weight/unit rows. Optional airway details are separated below; validation and estimated-weight notices remain beside the main inputs. The persistent read-only summary labels Weight used and retains provenance, including pounds-to-kg conversion. Critical uses a compact version of the same labelled rows. Original input handlers, clinical data, formulas and source mappings are unchanged. Publish the versioned UI files, index.html and sw.js together.

Build 2026.11.02.2 restores the original concept's six problem-category Home, search and Open Critical care. All 34 alphabetical directives remain available through Browse all directives A–Z. Age and weight are editable directly at the top of every view, including Critical, without a dialog; the compact summary remains visible while scrolling. Optional airway details stay secondary. New patient is in Settings and keeps its confirmation. Clinical content, calculations, validation, references and offline update behavior are retained. Publish index.html, field-ui.css, field-shell.js, field-home.js and sw.js together.

Build 2026.11.02.1 turns the approved interface concept into the working app:

- Calculator Home is a single searchable A–Z directory of all 34 medical directives, mixing core and auxiliary entries alphabetically. Each opens its full original reference and available patient calculations; reference-only skills stay usable without inventing calculated doses. All calculations remains available as a secondary destination.
- The four persistent destinations are Calculator, Critical, Reference and Tools. Reference contains both Directives and Pediatric charts. Critical keeps its categories, sibling pathways, common airway equipment and ROSC checklist, but no longer hides/traps the bottom navigation.
- A native Patient details dialog reuses the original age/weight/unit/sex/height inputs and validation. No patient or Critical pathway is preassigned on launch. Patient edits update live outputs and invalidate the same patient-dependent tools/Peds selections as before. New patient clears the encounter, directory state, tools and checklist but retains the service profile.
- Daylight/night and Large text, clear dose/draw hierarchy, service-stock controls, complete references, conditions/contraindications, patch points and existing source-review warnings remain available. The inline stock strip uses only actual service concentrations and is omitted for PDC chart values; full formulation details stay inspectable.
- The exact published clinical engine, directive strings, pediatric chart data and source mappings are retained. Brady/shock/Tachy Home destinations use the existing Critical safeguards; complete opioid-withdrawal and medical-arrest branches are not lost. The previously flagged ROSC fluid-age/source discrepancy remains flagged and unresolved.
- Required external UI files are versioned and atomically included in the offline app shell: field-ui.css, field-shell.js and field-home.js. Publish these alongside index.html and sw.js; do not upload only index.html. Waiting updates still require an explicit confirmed reload and do not interrupt an active encounter automatically.

Build 2026.10.28.2 makes weight-related treatment references easier to follow within Directives. Each original treatment item remains one card, with a medication heading and labelled, full-width dose/route or patient-group lines. Relevant route/age/weight doses and their maxima stay together; repeat, administration and reassessment instructions are separated conservatively. Explicit source-locked formatting preserves every original clinical character in order and falls back to the original display if the source text changes. No new patient-specific calculations, administration log, dosing rules or clinical content are introduced. Safety sections, patch warnings and references remain visible and unchanged.

Build 2026.10.28.1 reorganizes the Directives tab without changing clinical content. Directive titles have their own line and an explicit expand/collapse chevron. Open cards use readable section headings, separate conditions/contraindications panels, patch instructions before treatment, distinct unordered treatment rows, always-visible clinical notes/cautions, and a compact source-link footer. Existing source-review warnings remain visible beside the affected notes. Phone layouts stack the safety panels; Large text stays single-column. Search/open-state behavior, Critical destinations, source-page mappings, clinical strings, doses and calculations are unchanged.

Build 2026.10.08.2 removes the BHP read-back panel from every Critical pathway, including its selection controls, notes, encounter state and styling. It also removes the duplicate Procedural Sedation subcategory from Airway / Respiratory; Procedural Sedation remains in Pain / Sedation. Existing treatment cards, patch requirements, pediatric consultation references, airway equipment, ROSC checklist and compact directive chooser remain unchanged. The app/offline build is advanced so installed users can receive this update safely.

Build 2026.10.08.1 implements the encounter-usability recommendations:

- Critical targets, treatment rows and notices now agree with the app's existing age gates. Adult-only Brady rows are suppressed for pediatric patients; ROSC DOPamine targets require the existing age condition; unknown-age Tachy no longer inserts the adult maneuver card. Raw doses, formulas, directive text and printed PDC transcription are unchanged.
- Tools retain GCS/APGAR scores, TBSA selections, IV-drip and shock-index inputs during an encounter. Reset tool clears the current tool; New patient clears all tools, including closed ones. Patient changes still invalidate TBSA and DOPamine output. APGAR pauses when leaving Tools or hiding the app and offers Resume; use a watch outside the app, not background-alert assumptions.
- Peds Exact calculator transfers the selected/searched medication and route, clears unrelated Calculator searches and shows matching current-patient results. Chart weight is never substituted for patient weight. Missing/partially unavailable results are labelled. All calculations stays alphabetical.
- Change directive opens a compact related-condition chooser at the pinned header without changing scroll position. All categories is secondary. Existing direct subcategory buttons remain available. Escape first closes the chooser; Exit Critical remains the explicit Calculator destination.
- A collapsed BHP read-back panel groups current age, weight/source, condition, a chosen medication/route or electrical reference, patch requirements and manually entered findings. Chart-band references are explicitly distinct from exact-patient calculations. It is discussion material, not a recommendation or an order record. Notes live only in this open page; patient edits clear the chosen reference, while New patient/reload clears everything.
- Settings displays the active build and Check update. Later defers the notification. A waiting update does not reload automatically; applying it requires confirmation and clears encounter data on reload. The notification is hidden during Critical and remains available after exiting. Matching HTML/worker versions align without a second reload. Only this app's old caches are removed.

Source-review caveat: PCS v5.4 p.117–118 does not specify the older app's lower 2-year age cutoff for ROSC NaCl. The existing engine still suppresses that calculation below 2 years; Calculator and Critical now prominently flag that restriction as unverified, and read-back excludes age-status placeholders. This usability release does not silently change clinical dosing/authorization logic. Resolve this separate clinical-source mismatch against current BHP/service direction before relying on that scenario.

Validated in Chromium and WebKit at phone/landscape sizes, normal/Large text and both themes: Critical navigation/read-back, age boundaries, tool memory, Peds handoff, dose layout, ETT rounding, dexamethasone volumes and reference navigation. Actual service-worker install/update/legacy-migration/offline tests run in Chromium. WebKit automation is not a physical iPhone test.

Build 2026.10.04.1 makes Critical's iPhone navigation clearer. Exit Critical is a prominent 48 px button in the pinned top toolbar above the patient card and returns to Calculator. Change directive is a separate filled 48 px button beside the selected condition; it opens the category picker within Critical and becomes Hide categories while expanded. Both remain visible while scrolling, with distinct labels, icons and styling. The iPhone safe-area inset is applied once. Patient/pathway state, treatment content and calculations are unchanged.

Build 2026.10.03.2 simplifies the field layout:

- Critical pins a compact patient/current-condition header with Back, Change and display controls. Category and subcategory menus scroll with the page, remain in the correct order and retain encounter selections.
- Every Critical pathway uses a compact shared airway panel with all original values, cautions and repeat/max guidance. Sizing references and full airway directives are expandable. Arrest remains airway-first.
- Medication cards use full-width dose and draw lines, simpler borders and visible conditions, contraindications and administration/BHP cautions. Daylight and Large text can be changed in place from Aa on Calculator or Critical; display preferences persist.
- Calculator's Pain / Sedation scenario matches Critical terminology and includes Analgesia, Combative Patient and Procedural Sedation. All calculations stays alphabetical; trauma/fluid references remain available there and in Directives.
- Peds has Find drug, clearly labelled chart dose/draw volume and a focused Patch view containing selected medication cards. Band identity, weight discrepancies, source notes and BHP requirements remain visible; equipment is expandable.
- Directives search opens matching content, restores prior browsing state on clearing and stays tappable below the patient bar. Critical pathway/ROSC checklist keyboard focus is retained.
- Restored existing airway repeat/max metadata omitted by the Calculator display adapter. Medication/equipment formulas, directive data and raw pediatric chart values are unchanged from build 2026.10.03.1.

Build 2026.10.03.1 adds Procedural Sedation to Critical > Pain / Sedation, alongside Pain and Combative Patient. It also remains available under Airway / Respiratory. Both entries open the same existing pathway, with unchanged doses, conditions, cautions, airway content and references. Shared-path navigation retains the category the user selected and each category's last selected subcategory. The three Pain / Sedation tabs use a wrapping grid for phone readability.

Build 2026.09.30.1 adds the missing dexamethasone croup draw volume to Calculator and Critical, using the existing service-stock concentration (default 10 mg/mL). For example, 7 mg displays Draw volume: 0.7 mL. The concentration is inspectable in the card's Concentration & reference section. Bronchoconstriction already displays this volume and is checked alongside croup. Dose formulas, routes, maximums, age/weight eligibility, warnings and references are unchanged.

Build 2026.09.23.1 replaces Critical's Trauma category with Pain / Sedation:

- Pain opens the existing age-appropriate Analgesia cards; Combative Patient opens only the adult combative midazolam/ketamine cards. Procedural Sedation remains separate under Airway / Respiratory.
- Both pathways retain all shared airway equipment, focused Calculator/directive links and encounter navigation. Trauma content remains in Calculator and Directives.
- Age restrictions, pediatric analgesia patch requirements, sequential opioid/ketamine caution and combative sedation safety/BHP cautions remain visible. No adult combative doses are shown for a child or unknown age.
- Review against ALS PCS 5.4 printed pp.161–169 corrected two contraindication descriptions: ketorolac now has its own explicit list (not the oral ibuprofen list), and combative ketamine explicitly includes allergy/sensitivity. Medication doses, formulas, volumes and age gates are unchanged.

Build 2026.09.19.4 removes the unused 2 mcg/kg/min row from Tools > DOPamine Drip. The tool retains 5, 10, 15 and 20 mcg/kg/min, with unchanged concentration, flow/drop calculations and missing-weight handling. Calculator and Critical DOPamine content is unchanged.

Build 2026.09.19.3 removes the standalone Airway subcategory from Critical. Airway / Respiratory now contains Bronchoconstriction, Procedural Sedation, Anaphylaxis and Croup. Every Critical pathway shares the complete applicable airway card set (ETT size/depth, suction catheter, blade, i-gel, suction pressure, arrest/ROSC ventilation and topical lidocaine ceiling), with existing age/weight handling and calculations retained. The original airway reminders, target references and OTI/SGA/suction directive links are available under the expandable Airway guidance & directives section. No extra shortcut row is added. Arrest remains airway-first; condition-specific treatment cards and pediatric electrical therapy remain distinct.

Build 2026.09.19.2 removes the extra Critical section-shortcut row (Airway, Treatment, Sources, Electrical and Checklist) from every pathway. Main categories and condition tabs remain, as do all treatment cards, airway equipment, warnings, checklists and reference links. No clinical content or calculation changes.

Build 2026.09.19.1 improves Critical access:

- Cardiac replaces Unstable rhythm, with Brady, Tachy, Cardiogenic shock and ACPE. ACPE moves out of Airway / Respiratory.
- Cardiogenic shock reuses the existing fluid and DOPamine calculations, with explicit adult/STEMI-positive eligibility and BHP bradycardia reminder checked against PCS pp.126–128. Its focused Calculator destination also suppresses treatment when age is unknown or <18.
- Every Critical pathway includes ETT size, depth, suction catheter and laryngoscope blade from the shared airway calculations. Unknown age/required weight is labelled instead of estimating eligibility; pediatric electrical settings remain a separate section.
- Persistent Treatment, Airway, Electrical/Checklist (when relevant), and Sources shortcuts avoid long scrolling. General pathway reminders are expandable; patch warnings, medication conditions and contraindications remain visible. Arrest remains airway-first.
- Each category remembers its last selected subcategory during the encounter; New patient resets all selections.
- DOPamine/Burn TBSA tools clear stale results after patient edits; reopen them to calculate for the updated patient. Fixed the TBSA age indicator and below-one-drop drip display, and clarified that external PDFs are not part of the offline pack.
- See USABILITY_REVIEW.md for full-app review coverage, safeguards, verification and remaining limitations. This is a usability update, not clinical certification.

Build 2026.09.09.1 audits reference destinations against CD v26.08.27, ALS PCS v5.4 and the PDC v5.4 PDF:

- Companion printed pages now match the current edition (ETT sizing p.58, suction sizing p.21, ROSC p.61). Its PDF pages equal printed pages; PCS PDF pages are printed +12; PDC PDF pages are printed −55.
- Each cited page in a list/range has its own link. Mixed PCS/CD sources are separately clickable. Directive source ranges, inline Companion notes, patient-summary references and tool references are linked.
- PDF viewer page numbers are shown when different; some phone PDF viewers ignore page fragments, so users can enter the displayed PDF page manually.
- Corrected PCS references include estimated weight p.15, ROSC ECG/dopamine p.119 and ACP childbirth pp.175–177. All 34 directive page ranges and all 13 PDC bands were checked.
- Calculated doses and equipment values are unchanged. Three older directive summaries carry explicit reference-review warnings (tension-pneumothorax needle sizing, ischemia vital-sign restart rule, and D50-to-D10 preparation); the old RED RULE attribution was removed because it was not found in the current Companion Document. This is a citation audit, not clinical certification. See REFERENCE_AUDIT.md.

Build 2026.09.08.2 fixes all shared Companion Document reference links using the supplied v26.08.27 FINAL PDF URL. This is a link repair only: clinical content and printed page citations have not been re-audited against the new document. The cache version is updated so installed apps receive the repaired links when refreshed online.

Build 2026.09.08.1:

- Atropine uses only service stock 1 mg/5 mL (0.2 mg/mL). Old saved concentration overrides are ignored, and Settings shows the fixed stock. Calculator/Critical draw volumes use this concentration; prescribed doses are unchanged.
- Peds chart and patch views show only the existing 0.2 mg/mL atropine row. The original PDF/transcription is retained as a source, not a stock selector. The 30–36 kg chart's concentration and dose-discrepancy warnings remain visible and self-contained.
- Critical opens with six categories and no default scenario for a new encounter. A user-selected pathway is retained when returning during that encounter; New patient clears it. Expanded main categories now appear above subcategories; the expanded picker scrolls on small screens.
- The Calculator scenario label is ROSC. IV Drip Rate offers only 10 and 60 gtt/mL sets.

Earlier changes are retained:

Upload all eight app files to the root of the GitHub Pages repository:

- `index.html`
- `dilution.js`
- `field-home.js`
- `field-shell.js`
- `field-ui.css`
- `sw.js`
- `manifest.webmanifest`
- `icon.svg`

Do not upload the ZIP itself. After GitHub Pages deploys, open the site once while connected, hard-refresh, and wait for **Offline pack ready** before testing airplane mode.

The Critical tab is a patient-specific high-acuity reference hub. Its first screen uses six larger categories—Arrest / pre-arrest, Cardiac, Airway / Respiratory, Pain / Sedation, Neuro / Metabolic, and OB / newborn—then reveals the relevant subpath.

Build 2026.09.07.4 rounds calculated ETT sizes to the nearest 0.5 mm and oral insertion depths to the nearest 0.5 cm throughout Calculator and Critical. Exact halfway values round up. For age ≥1 year, the existing 3 × ETT ID depth convention uses the rounded tube size; suction sizing also stays consistent with that tube. Infant depth retains the weight + 6 cm formula before rounding. Printed pediatric chart equipment values are unchanged. No medication doses are changed.

Build 2026.09.07.3 adds focused Critical subcategories:

- Airway / Respiratory: Airway, Bronchoconstriction, ACPE, Procedural Sedation, Anaphylaxis and Croup.
- Neuro / Metabolic: Seizure, Hypoglycemia, Opioid Overdose and Adrenal Crisis.
- Shock / trauma is renamed Trauma.

Each subcategory opens its own existing treatment cards and relevant directive links. Related Calculator links use exact directive filters, and the main Calculator scenario menu remains unchanged. Existing dose values, conditions, contraindications and cautions are preserved.

Build 2026.09.07.2 fixes phone dose readability. Route, dose and draw volume/administration notes each have a full-width line, and numbers/ranges stay together with their units. Repeat-dose panels wrap to the card width, draw-volume labels are smaller than the values, and the patient banner respects the iPhone status-bar inset. Clinical values and instructions are unchanged.

The scenario and navigation improvements from build 2026.09.07.1 are retained:

- Scenario selection opens the matching directive calculations, scrolls to results and collapses the scenario picker. All calculations remains alphabetical.
- Search shows expanded matches across all calculations, labels their directive and offers Clear to return to the previous scenario.
- Medication cards label draw volumes, keep conditions and cautions visible, and provide expandable concentration/reference details.
- Tab scroll positions, open sections, search and Critical pathway state are retained during an encounter and cleared with New patient.
- Critical has a persistent patient/pathway header, Back to Calculator and a directive chooser for multi-directive pathways. Arrest still shows Airway / equipment first.
- Daylight mode applies to Critical, the selected Field/Reference control has improved contrast, and Settings includes a persistent Large text option.

Medication doses, electrical settings and source directive data are unchanged. The ETT rounding update is described above.

Keep the versioned scripts, stylesheet, index and service worker together in each release. The changed service-worker cache name ensures devices fetch the new interface after deployment.

Before operational use, independently validate every dose, concentration, authorization condition, contraindication, patch point, and equipment convention against the current ALS PCS, Companion Document, RBHP direction, service stock, and local policy.
