# Smart Dilution Assistant

Build 2026.12.17.9 adds preparation checks to existing medication cards. The production registry contains **zero verified preparation methods**. No documented Sunnybrook approval for the proposed pediatric ketamine IV analgesia preparation was available in the project. The arithmetic fixture lives in tests only. No profile name, setting, URL parameter or patient input can enable it.

## Dose after dilution

Build 2026.12.17.13 removes the technique from Reference. Pediatric IV ketamine analgesia cards offer a volume conversion for an already diluted medication. As of build 2026.12.18.1, enter either the independently verified concentration in mg/mL or the total mg and actual final mL on the diluted label. The latter uses total mass divided by final volume and checks that the full patient dose fits. Syringe capacity alone cannot establish final volume. The app divides the existing directive dose by that concentration. It supplies no default concentration, preparation instructions or authorization. The result is separate from the stock draw. Changing the entry clears the result and checks. Patient or stock changes discard the entry.

The supplied *Ketamine Administration for Pain* handout does not specify a pediatric final concentration for this conversion. Page 1, item 4 and the pediatric chart on page 2 specify no saline dilution for intranasal ketamine. For IV and IN analgesia cards, the app checks each route independently. The IN restriction takes precedence over the general dilution prompt and any registry match. Small IN draws retain a measuring-precision warning.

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
