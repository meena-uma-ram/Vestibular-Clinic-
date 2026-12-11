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

## Phase 2: the rest of v85 and reports (done)

- [x] Case history (symptom, timing and trigger; Bárány syndrome layers; live differential)
- [x] Audiological and vestibular laboratory findings (PTA, tympanometry, VEMP, vHIT, calorics, ECochG) with reference values
- [x] Balance and functional tests, questionnaires and scales (Berg, DHI, ABC, VSS, NPQ and others)
- [x] Imaging findings
- [x] Complaint-based proformas
- [x] Vestibular rehabilitation program builder
- [x] Referrals and recommendations
- [x] Visit report (three levels) and the patient letter, printable to PDF from the browser
- [x] Learning content: diagnostic criteria, animated eye movements with a VNG-style trace, maneuver steps with a guided timer, concepts, mind map

## Phase 3: patient home program (done)

- [x] Patient app (installable web app): exercise program with a guided timer
- [x] Symptom diary and adherence, sent back to the clinic
- [x] Questionnaires (DHI, ABC) filled in by the patient
- [x] Separate patient link with access only to their own program
- [ ] Reminders (push notifications)

## Phase 4: clinical readiness

Engineering groundwork (done):

- [x] Two-step sign-in (authenticator app + recovery codes), clinic-wide requirement, password change, reset links, session list, idle timeout
- [x] Postgres row-level security as a second barrier between clinics
- [x] Envelope encryption with per-clinic data keys; master and data key rotation
- [x] Encrypted, verified backups with restore; retention review; patient and clinic export; erasure; closing a clinic
- [x] Deployment kit: Docker image, compose file with HTTPS (Caddy), restricted database role, daily backups, strict security headers
- [x] Accessibility: automated WCAG 2.1 A/AA check on 40 screens with no violations; focus ring, skip link, reduced motion
- [x] Validation kit: 34 written cases with expected answers, a runner and a report ([docs/validation](validation/README.md))
- [x] Regulatory groundwork: intended purpose, classification analysis, risk file, software lifecycle, data protection, third-party software list ([docs/regulatory](regulatory/README.md))
- [x] Patient name, age, date of birth and record number shown on the visit page (wrong-patient risk)
- [x] Guided workflow as the default visit layout, with the full form one click away
- [x] Standalone offline edition in one HTML file: guided and full form, questionnaires, reports, ten teaching cases, learning content, encrypted save to file
- [x] Ten teaching cases (four added: Ménière's, vestibular migraine, PPPD, orthostatic) with expected answers

Still needed before routine use with real patients outside a pilot. Most of these need people or decisions rather than code:

- [ ] **Clinical validation**: a second clinician reviews every engine rule, the criteria texts and the 34 validation cases; add real de-identified cases with agreed answers
- [ ] **Video analysis study**: compare it with VNG goggles on real patients
- [ ] **Regulatory decision**: settle intended purpose and classification (EU MDR rule 11, UK MHRA, FDA CDS guidance) before distributing to other clinics; if it is a device, a quality system (ISO 13485) and conformity assessment
- [ ] **Usability testing** with clinicians (IEC 62366) and a manual screen-reader review
- [ ] **Operations**: choose hosting, run the Docker deployment for real, monitoring and alerting, an incident process, off-site backup copies and a restore drill
- [ ] **Agreements**: data-processing agreements with the host and, before the AI assistant is used with real patients, with Anthropic
- [ ] **Email sending** for password-reset and patient links (today they are copied and passed on by hand)
- [ ] **Continuous integration** running tests, typecheck, validation and the accessibility check on every change
- [ ] Per-patient calibration for the video analysis (degrees are an anatomical approximation today)

## Known limits of the video analysis

- A webcam does not remove visual fixation, which suppresses peripheral nystagmus; video goggles (Frenzel/VNG) remain the reference.
- The iris centre does not show torsion: the torsional component of posterior and anterior canal BPPV must be judged by the clinician.
- At 30 frames/s fast phases are under-sampled; amplitudes and beat rates are estimates. Degrees use an anatomical approximation, not a per-patient calibration.
