# Risk management (ISO 14971 groundwork)

A starting hazard analysis for the risk management file. Severity (S) and probability (P) are 1 (lowest) to 5 and are **provisional**: a risk management team including clinicians must set the scales, rate every row, judge acceptability and add hazards. "Verified by" points at the automated test or check that shows the control works.

| # | Hazard / hazardous situation | Possible harm | Cause | Controls in the software | Verified by | S | P |
|---|---|---|---|---|---|---|---|
| 1 | Central cause (stroke) suggested as peripheral | Missed stroke, death or disability | Wrong or missing HINTS+ findings; rule error | HINTS+ never calls "peripheral" unless every component is done; any central sign gives "central"; gait grade ≥ 2 is central; new hearing loss is central; the gate sends neurological red flags straight to the stroke pathway; the differential raises stroke and labels it urgent | Validation AVS-02 to AVS-10; engine `hints.test.ts` | 5 | |
| 2 | Maneuver offered despite a contraindication | Neck or vascular injury, fall | Precaution not recorded; imaging not linked | Precautions change the maneuver (no Epley's neck extension with neck precaution); imaging findings add neck or vascular precautions automatically; vertebral or basilar stenosis or dissection on imaging blocks all maneuvers | BPPV-04, BPPV-11, TEST-03; `plan.test.ts` | 4 | |
| 3 | Maneuver offered with red flags | Delayed diagnosis of a serious cause | Red flags recorded but ignored | Any recorded red flag removes every maneuver plan and shows an alert | BPPV-09 | 5 | |
| 4 | Central positional nystagmus treated as BPPV | Missed tumour or cerebellar lesion | Atypical pattern accepted as BPPV | Pure downbeat, persistent or non-fatiguing patterns are reported as central with referral; findings fitting no canal pattern raise an alert to consider a central cause | BPPV-08; `bppv.test.ts` | 4 | |
| 5 | Wrong canal or side | Ineffective treatment, delay | Entry error; rule error | Canal and side shown with the matching findings; the next most useful test suggested; treatment log asks for a retest result; two unchanged retests trigger referral | BPPV-01 to BPPV-10; `plan.test.ts` | 2 | |
| 6 | Eye tracker misreads nystagmus | Wrong canal or missed nystagmus | Fixation not removed; poor light; blinks; torsion not measurable | Suggested findings are applied only when the clinician confirms; quality indicators; torsion must be judged by eye; the limits are shown in the panel | `nystagmus.test.ts` (synthetic recordings); usability testing still needed | 3 | |
| 7 | AI assistant text wrong or invented | Wrong diagnosis or plan | Language model error | Off by default; shows where it disagrees with the rule engine; labelled as assistant output; the engine stays the reference; receives only structured findings | `assistant.test.ts` (de-identification); clinical evaluation of the assistant still needed | 3 | |
| 8 | Wrong patient's record opened or changed | Wrong treatment | Look-alike names; shared screens | Patient name, age, date of birth and record number shown on the patient, visit and report pages; signed visits are locked; audit log | API tests (signed-visit locking, audit) | 3 | |
| 9 | Disclosure of patient data | Privacy harm, discrimination | Breach, stolen device, insider | Encryption of identity and findings with per-clinic keys; row-level security; two-step sign-in; idle timeout; audit log; strict security headers; encrypted backups | `security.test.ts`, `dataops.test.ts`, `api.test.ts` | 4 | |
| 10 | Loss of records | Missing history, repeat tests | Hardware failure, ransomware, lost key | Daily verified encrypted backups with retention; restore tested; key rotation procedure; documented key custody | `dataops.test.ts` (backup, restore, tamper detection) | 3 | |
| 11 | Patient does exercises wrongly or when unsafe | Fall, symptom flare | Misunderstood instructions | Safety advice per exercise; "stop and contact your clinic" guidance; clinician sees adherence and symptom scores; links can be withdrawn | `home.test.ts`; patient usability testing still needed | 3 | |
| 12 | Outdated rules after guideline change | Suboptimal care | Guidelines revised | Each case cites its source; annual review procedure; validation re-run on every change | docs/validation | 2 | |
| 13 | Unusable for some users | Errors, exclusion | Low vision, keyboard-only use | WCAG 2.1 AA checks on 27 screens; focus ring; reduced motion | `npm run a11y` | 2 | |

## Still to do

- Usability engineering file (IEC 62366-1): formative studies with clinicians (findings entry, eye tracker) and patients (home app), and a summative evaluation of the critical tasks (rows 1–4, 6, 11).
- Rate every row; define acceptability; evaluate residual risk and the overall benefit-risk.
- Post-market surveillance plan: complaint handling, a way for clinicians to report a wrong suggestion from inside the app, trend analysis.
- Cybersecurity risk assessment (IEC 81001-5-1; FDA premarket cybersecurity guidance), building on row 9.
