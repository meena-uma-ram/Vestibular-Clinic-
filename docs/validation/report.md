# Clinical validation report

Generated 2026-12-11 from commit `f0c5dec` by `npm run validate -w @vcp/engine -- --report`.

**34 of 34 cases pass.**

Each case is a clinical scenario with the outcome a vestibular clinician expects, set from the guideline named in its basis. The scenario is run through the same rule engine the app and server use. A pass means the engine agrees with the stated expectation; it does not by itself show the expectation is right. That is what the review below is for.

## bppv

| Case | Result | Basis |
|---|---|---|
| **BPPV-01** Right posterior canal canalolithiasis, classic Dix-Hallpike | Pass | AAO-HNS BPPV guideline 2017; Bárány Society BPPV criteria 2015 |
| **BPPV-02** Left posterior canal canalolithiasis | Pass | AAO-HNS BPPV guideline 2017 |
| **BPPV-03** Left posterior canal cupulolithiasis: no latency, lasts over a minute | Pass | Bárány Society BPPV criteria 2015 (posterior canal cupulolithiasis, emerging) |
| **BPPV-04** Neck precaution: side-lying test positive on the right; Epley's neck extension avoided | Pass | AAO-HNS BPPV guideline 2017 (side-lying test and Semont when neck extension is unsafe) |
| **BPPV-05** Right lateral canal, geotropic: stronger nystagmus turning right | Pass | Bárány Society BPPV criteria 2015 (lateral canal canalolithiasis: affected side has the stronger geotropic nystagmus) |
| **BPPV-06** Left lateral canal, apogeotropic, over a minute: stronger turning right means the left side | Pass | Bárány Society BPPV criteria 2015 (lateral canal cupulolithiasis: affected side has the weaker apogeotropic nystagmus) |
| **BPPV-07** Geotropic with equal strength both sides: side not yet known | Pass | Bárány Society BPPV criteria 2015; bow-and-lean / lying-down tests to lateralise |
| **BPPV-08** Persistent pure downbeat on both Dix-Hallpikes: central positional nystagmus until proven otherwise | Pass | Bárány Society BPPV criteria 2015 (exclusions); central positional nystagmus literature |
| **BPPV-09** Red flag recorded: no positional maneuver offered | Pass | AAO-HNS BPPV guideline 2017 (differential diagnosis; red flags first) |
| **BPPV-10** Both posterior canals positive: bilateral posterior canal BPPV | Pass | Bárány Society BPPV criteria 2015 (multiple canal BPPV) |
| **BPPV-11** Vertebral artery stenosis on imaging: no maneuvers until cleared | Pass | Clinical safety: vascular contraindication to positional testing and maneuvers |

## acute

| Case | Result | Basis |
|---|---|---|
| **AVS-01** Right vestibular neuritis pattern: abnormal right head impulse, left-beating nystagmus, no skew, normal hearing, mild gait | Pass | GRACE-3 2023; Kattah et al. 2009 (HINTS) |
| **AVS-02** Normal head impulse both sides with spontaneous nystagmus: central | Pass | GRACE-3 2023 (a normal head impulse in AVS with nystagmus is a central sign) |
| **AVS-03** Direction-changing gaze-evoked nystagmus: central | Pass | GRACE-3 2023 |
| **AVS-04** Skew deviation: central | Pass | GRACE-3 2023 |
| **AVS-05** New hearing loss with an otherwise peripheral pattern: central (AICA territory) until proven otherwise | Pass | Newman-Toker et al. 2013 (HINTS plus); GRACE-3 2023 |
| **AVS-06** Cannot walk unaided (gait grade 2) despite a peripheral-looking HINTS: central | Pass | GRACE-3 2023 (gait/truncal ataxia grading) |
| **AVS-07** Skew not tested: incomplete, never reported as peripheral | Pass | GRACE-3 2023 (all components needed before calling peripheral) |
| **AVS-08** Nystagmus beating toward the side of the abnormal head impulse: mismatch, central | Pass | GRACE-3 2023; peripheral nystagmus beats away from the hypofunctioning side |
| **AVS-09** Acute vertigo with diplopia and slurred speech: stroke pathway | Pass | GRACE-3 2023; Bárány ICVD (central red flags) |
| **AVS-10** Central signs on bedside testing: skew with spontaneous nystagmus and normal vHIT; stroke first, labyrinthitis dropped | Pass | GRACE-3 2023 (central signs: manage as stroke; neuritis stays a differential until imaging); vHIT normal gain in AVS suggests a central cause |

## history

| Case | Result | Basis |
|---|---|---|
| **HX-01** Brief spinning on lying down and looking up, daily, no other features | Pass | Bárány Society BPPV criteria 2015; triggered episodic vestibular syndrome |
| **HX-02** Single episode of days-long vertigo after a cold, no hearing change | Pass | Bárány Society acute unilateral vestibulopathy criteria 2022 |
| **HX-03** Recurrent hours-long vertigo with fluctuating left hearing loss, tinnitus and fullness | Pass | Bárány Society Ménière's disease criteria 2015 |
| **HX-04** Recurrent vertigo with migraine features in most episodes and no ear symptoms | Pass | Bárány Society / IHS vestibular migraine criteria 2012 (revised 2022) |
| **HX-05** Months of daily unsteadiness worse upright, with motion and busy visual scenes, after an acute episode | Pass | Bárány Society PPPD criteria 2017 |
| **HX-06** Unsteadiness worse in the dark and on uneven ground, with oscillopsia when walking, after ototoxic antibiotics | Pass | Bárány Society bilateral vestibulopathy criteria 2017 |
| **HX-07** Light-headedness within a minute of standing, settles lying down, on blood pressure tablets | Pass | Consensus definition of orthostatic hypotension (Freeman 2011); Bárány hemodynamic orthostatic dizziness 2019 |
| **HX-08** Child with recurrent brief vertigo, pale during attacks, normal between, family history of migraine | Pass | Bárány Society vestibular migraine of childhood / recurrent vertigo of childhood criteria 2021 |
| **HX-09** Progressive one-sided hearing loss and tinnitus with gradual imbalance | Pass | NICE / AAO-HNS: asymmetric sensorineural hearing loss needs MRI for vestibular schwannoma |
| **HX-10** Seconds-long attacks with sound- and pressure-induced vertigo and autophony | Pass | Bárány Society superior canal dehiscence syndrome criteria 2021 |

## tests

| Case | Result | Basis |
|---|---|---|
| **TEST-01** Left caloric weakness, right-beating spontaneous nystagmus, low left vHIT gain, acute history | Pass | Jongkees formula (unilateral weakness ≥ 25%); vHIT gain < 0.8 lateral canal; Bárány AUVP criteria 2022 |
| **TEST-02** Bilaterally low vHIT gains | Pass | Bárány Society bilateral vestibulopathy criteria 2017 (horizontal vHIT gain < 0.6 both sides) |
| **TEST-03** Cervical spondylosis on imaging adds a neck precaution: Epley not first choice | Pass | AAO-HNS BPPV guideline 2017 (modify maneuvers for cervical limitation) |

## Clinical review and sign-off

A clinician who did not write the rules reviews each failing case and a sample of passing cases (at least one per section), checks the expectation against the source guideline, and records any disagreement as a new or corrected case.

| Reviewer | Profession and registration | Cases reviewed | Disagreements raised | Date | Signature |
|---|---|---|---|---|---|
| | | | | | |
| | | | | | |
