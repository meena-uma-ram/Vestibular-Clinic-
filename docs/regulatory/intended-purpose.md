# Intended purpose (draft)

## Statement

Vestibular Clinic is software for trained clinicians who assess and manage adults and children with dizziness and imbalance. It:

- records the case history, bedside and laboratory test results, positional tests, questionnaires and treatment;
- applies published diagnostic criteria and guidelines to those findings to suggest:
  - the likely vestibular syndrome;
  - a ranked differential diagnosis;
  - for benign paroxysmal positional vertigo (BPPV), the affected canal and side, and suitable repositioning maneuvers given the patient's precautions;
  - whether the acute vestibular syndrome pattern (HINTS+) is peripheral or central, or the assessment incomplete;
  - safety alerts and referrals;
- measures eye movements from a webcam or phone camera recording, to support the clinician's reading of positional nystagmus;
- helps the clinician produce reports, patient letters and a home exercise program, and lets patients log their exercises, symptoms and questionnaires.

Every output is a suggestion for the clinician to accept, change or reject. The clinician makes the diagnosis and the treatment decision.

## Intended users

- Audiologists, vestibular physiotherapists, ENT and neurology clinicians, emergency and general practitioners with vestibular training.
- Students and trainees, in teaching clinics with synthetic cases only.
- Patients, for the home program app only: viewing exercises their clinician chose, logging sessions, diary and questionnaires.

## Intended patients

People of any age presenting with vertigo, dizziness or imbalance. Paediatric criteria are applied only when an age under 18 is recorded.

## Use environment

Outpatient clinics, hospital departments and emergency departments, on a desktop, laptop or tablet browser; the patient app on the patient's own phone. Eye-movement measurement needs a camera, adequate light and the clinician present.

## Contraindications and limits

- **Not for use without a trained clinician.** The tool does not examine the patient. It depends on findings being observed and entered correctly.
- **Not a substitute for urgent assessment.** When red flags or central signs are recorded, the tool advises urgent medical assessment and offers no maneuver. It cannot detect red flags that were not entered.
- **Eye-movement measurement limits:**
  - a camera cannot remove visual fixation, so it can miss weak peripheral nystagmus;
  - it cannot measure torsion, which the clinician must judge directly;
  - it is not a replacement for videonystagmography (VNG) goggles.
- **The AI assistant** (optional) produces text that may be wrong. It is off unless the clinic configures it, and the rule engine's output stays the reference.
- **Not for diagnosing conditions outside the dizziness differential.**

## Claims this purpose does not make

- Not autonomous diagnosis.
- No claim of diagnostic accuracy until the performance study is complete.
- No claim that the eye tracker is equivalent to VNG.
