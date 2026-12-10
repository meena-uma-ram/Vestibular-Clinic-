# Roadmap

Goal: an advanced vestibular platform for clinical use (own and other clinics) and teaching, with four headline capabilities: video nystagmus analysis, patient records and follow-up, an AI clinical assistant, and a patient home-program app.

## Phase 1: foundation (done)

- [x] Clinical engine ported from v85 with standard-case tests (BPPV finder and planner, HINTS+ gate and interpretation)
- [x] Fixed a v85 gap: the finder now proposes the head-hanging test when it can rule anterior-canal BPPV out
- [x] Repositioning stated as first line, ahead of rehabilitation (v85 listed rehabilitation first in BPPV reports)
- [x] Video nystagmus: browser eye tracking, slow-phase velocity, latency, duration, roll-test side; demo recordings for teaching
- [x] Multi-clinic server: roles, encrypted records, audit log, signed visits, conflict detection on concurrent edits
- [x] Outcomes: DHI and ABC with trends and minimal clinically important change
- [x] Teaching clinics with synthetic cases and read-only students
- [x] AI assistant (Claude) on de-identified structured findings

## Phase 2: port the rest of v85 and reports

v85 covers more of the visit than phase 1 does. Still to port into the engine and the visit workspace:

- [ ] Case history (symptom, timing and trigger; Bárány syndrome layers; live differential)
- [ ] Audiological findings (PTA, tympanometry, VEMP, vHIT, calorics, ECochG) with reference values
- [ ] Functional tests and scales (SVV, TUG, DGI, FGA, Berg, VSS, NPQ, HADS…)
- [ ] Imaging findings
- [ ] Complaint-based proformas
- [ ] Vestibular rehabilitation program builder
- [ ] Referrals and recommendations
- [ ] Visit report (three levels) and the patient letter, as PDF
- [ ] Learning content: diagnostic criteria, mind map, animated eye movements, 3D canal model, maneuver step figures and timers

## Phase 3: patient home program

- [ ] Patient app (installable web app): exercise program with animated figures, timers, reminders
- [ ] Symptom diary and adherence, sent back to the clinic
- [ ] Questionnaires (DHI, ABC) filled in by the patient before the visit
- [ ] Separate patient sign-in (magic link) with access only to their own program

## Phase 4: clinical readiness

These must be done before routine use with real patients outside a pilot:

- [ ] **Clinical validation**: a second clinician reviews every engine rule and the criteria texts; a validation set of real (de-identified) cases with agreed answers; measure the video analysis against VNG goggles
- [ ] **Regulatory classification**: the software outputs patient-specific diagnoses and treatments, so it may be a medical device (EU MDR rule 11, UK MHRA, FDA CDS guidance). Decide intended use and classification before distribution to other clinics
- [ ] Two-factor sign-in; password reset; session management page
- [ ] Postgres row-level security as a second barrier between clinics
- [ ] Encrypted backups, key rotation, data retention and export / deletion on request
- [ ] Hosting with HTTPS, monitoring and an incident process; data-processing agreements (including for the AI assistant)
- [ ] Accessibility review (WCAG 2.2 AA) and usability testing with clinicians

## Known limits of the video analysis

- A webcam does not remove visual fixation, which suppresses peripheral nystagmus; video goggles (Frenzel/VNG) remain the reference.
- The iris centre does not show torsion: the torsional component of posterior and anterior canal BPPV must be judged by the clinician.
- At 30 frames/s fast phases are under-sampled; amplitudes and beat rates are estimates. Degrees use an anatomical approximation, not a per-patient calibration (planned).
