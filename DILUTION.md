# Smart Dilution Assistant

The production registry contains **zero verified preparation methods**. The exact ketamine recipe remains unverified in the clinical registry. The label check includes a conditional arithmetic example based on the user-reported local method; it is not a verified preparation prescription. Checking the patient-specific confirmation never changes registry approval.

## Diluted dose

Build 2026.12.18.2 replaces the manual entry fields with a single final-label check. It is restricted to eligible pediatric IV ketamine analgesia cards with 50 mg/mL stock. The only supported diluted label is 50 mg in 10 mL total (5 mg/mL). Dilution is required for this conversion. The app does not establish a general requirement to dilute or approve a preparation method. The August 2026 ALS PCS 5.4 Companion (pp. 23, 97) supports slow IV analgesia and notes dilution may help in pediatrics, but does not specify this exact recipe.

Only confirm when the BHP authorized the displayed weight-based IV dose for this patient and both the partner and BHP verified the dose and actual diluted label. A confirmation reveals the original dose divided by the final concentration, separate from the stock draw. The confirmation is local to this card and clears on unchecking, closing, leaving the page or recalculating. No patient or confirmation data is stored by this feature.

IV and IN analgesia cards are checked independently. Intranasal ketamine is excluded from the IV conversion and dilution suggestions. Small IN draws retain a measuring-precision warning.

## Pediatric IV preparation checks

The expanded ketamine panel separates the preparation-label arithmetic (1 mL of 50 mg/mL stock plus 9 mL compatible locally authorized diluent = 10 mL containing 50 mg at 5 mg/mL) from the patient-specific volume. It distinguishes preparation and administration syringes, warns against administering the whole preparation, and places the diluted label directly above the partner and BHP confirmation. The example requires case-specific local method confirmation; it does not establish compatibility, syringe graduations, transfer technique, or local approval. A one-line mixing instruction requires a matching verified registry entry and a measurable plan matching the full supported label, including total drug and volume. The ketamine example is exercised only with a simulated approval in the isolated browser suite.

Pediatric fentaNYL analgesia has a combined IV/IN card with an “up to” dose. When the calculated stock draw for that limit is below the small-volume thresholds, the IV dilution check asks for the actual dose and diluted label. It cannot authorize a method, supply a recipe or reveal a diluted administration volume. It clears when closed or recalculated. Lower ordered doses can yield smaller volumes than the displayed limit. Always check the ordered dose separately.

## What triggers a prompt

The card checks the original numeric stock volume before draw formatting. The default thresholds are usability prompts. A volume below 0.10 mL gets a prominent warning. A volume from 0.10 to below 0.20 mL gets “Consider dilution”. A range uses its lower endpoint for the prompt and preserves both endpoints. A range never selects a dose for the user. The existing display rules apply at and above 0.20 mL unless a verified method specifies otherwise.

Calculator directive details, All calculations, medication searches, scenario filters and Critical use the same calculation rows. Each route and each sequential draw is checked independently. Reference and pediatric tools retain their existing links to patient-specific calculations. Fixed chart entries, tablet counts, infusion rates and static preparation text are outside this check. An absent warning does not establish that a preparation is safe.

## How the calculation works

The existing directive engine remains the source of patient, dose, age restrictions, route, maximum and repeat information. The two injected formatters in `calculateDrugRows` let `SmartDilution.capture` retain numeric draw arguments on the card without parsing rounded mL text. The original `drugCalcs` API and output remain available. The one preparation adapter currently recognizes pediatric IV ketamine for analgesia only. It checks the existing route, dose label, schedule, patch flag and criteria. If the row changes, the adapter must be reviewed.

The calculation engine checks the capped weight-based dose against the displayed dose and original volume. It normalizes mg and mcg explicitly. Supplied amount divided by supplied mL determines stock concentration. Stock concentration multiplied by stock mL gives total prepared drug. Dividing by the combined stock and diluent volume gives final concentration. Required dose divided by final concentration gives administration mL. A plan must match both declared final values, fit the preparation and administration syringes and land on their specified graduations. There is no automatic rounding to a nearby mark. Display precision for prepared volumes supports up to six decimal places.

## Adding an approved method

1. Obtain written local approval for the specific directive, indication, route, patient population, medication, concentration, diluent, devices, transfer technique, administration instructions and precautions. Document required patching and wastage. Confirm which stock and syringe graduations are actually carried.
2. Review the exact clinical row adapter and configure the deployment hospital and directive version in `dilution.js`. A user-editable profile name is never proof of jurisdiction. Add a registry record with the fields below.
3. Test eligible and excluded cases, including every boundary, unavailable equipment, conflicting records, changed concentration, recent verification, patches and contraindications. Review changes clinically before setting the status to `verified` and releasing. The software checks metadata consistency. A clinician must validate the source and authorization.

| Registry fields | Meaning |
| --- | --- |
| medication, directive, route, minAge, maxAgeExclusive | Match a single route and indication. Ages are in years with an exclusive upper bound. |
| unit, stockAmount, suppliedMl, stockMl, diluent, diluentMl, finalMl, finalConcentration | Explicit mg or mcg amounts and concentrations per mL. All volumes use mL. |
| prepSyringe, adminSyringe | Each device specifies capacity and step in mL. |
| instructions, transfer, warnings, patch, controlled | Verified instructions, mandatory warnings, patch or explicit null and wastage flag. Optional rate and notes require source support. |
| hospital, version, source, section, approvalRef, verifiedOn, status | Documented authority and ISO verification date. Status is verified, pending verification or not approved. |
| thresholds, required | Optional smallBelow and considerBelow overrides in mL and an explicit requirement to dilute even at standard volumes. |

Only one matching verified record can be used. No clinical method can be selected from missing, ambiguous, out-of-scope or incompatible data. The five-rights check is temporary, clears on recalculation and never provides authorization or records administration.

## Items for clinical review

* Existing IM epinephrine logic can round to zero below 2.5 kg. The card now blocks a zero-dose instruction and prompts verification. No replacement dose has been inferred.
* Some pre-existing mass labels use fewer decimal places than the corresponding draw calculation. At 14.5 kg the pediatric IV ketamine calculation uses 3.625 mg while the dose label rounds to 3.6 mg. The assistant withholds a plan and flags the difference. Clinical rounding and device rules need local review.
* Confirm the proposed ketamine method, including compatibility, transfer method, syringe markings, labeling, administration and wastage requirements, with Sunnybrook. The simulations validate arithmetic and UI behavior only. No new administration rate has been supplied.

## Validation

Run `node tests/dilution.cjs` for the numerical and registry checks. With Playwright and Chromium available, run `node tests/dilution-ui.cjs` for the production warning and an isolated, simulated approval. The test intercepts local assets in memory and never writes a modified production script. `tests/update-lifecycle-oct08.cjs` exercises installation, activation and a real offline reload. `tests/draw-volume-rounding-nov02.cjs` compares against the historical clinical engine. Physical iPhone testing and local clinical review remain advisable.
