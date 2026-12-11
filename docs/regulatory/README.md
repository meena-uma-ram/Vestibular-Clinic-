# Regulatory groundwork

**Status: draft groundwork written alongside the software, not a regulatory determination.** Before the tool is used to make decisions about real patients outside a research or teaching setting, a qualified regulatory affairs professional must review these documents and decide the route for each market.

| Document | What it covers |
|---|---|
| [intended-purpose.md](intended-purpose.md) | Intended purpose, users, patients, setting, and what the tool must not be used for |
| [classification.md](classification.md) | Preliminary analysis for the EU (MDR Rule 11), Great Britain, the US (FDA software and CDS policy) and the NHS clinical safety standards |
| [risk-management.md](risk-management.md) | ISO 14971-style hazard analysis: hazards, causes, controls built into the software, and where each control is verified |
| [software-lifecycle.md](software-lifecycle.md) | IEC 62304 safety class (provisional), development process evidence already in the repository, and what is missing |
| [soup.md](soup.md) | Third-party software list, generated from the lockfile |
| [data-protection.md](data-protection.md) | GDPR / UK GDPR data protection impact assessment outline and HIPAA safeguards, mapped to what the software does |
| [../validation/README.md](../validation/README.md) | Clinical validation kit, independent review procedure and performance study design |

## The short version

- **Teaching clinics** (synthetic cases, students) are education software. On their own they are very unlikely to be a medical device.
- **Clinical use** is probably a medical device in the EU, Great Britain and the US. The software gives patient-specific diagnostic and treatment suggestions, analyses eye-movement video, and triages acute dizziness for possible stroke. The stroke triage part puts it towards the higher software classes.
- The regulatory work still needed, in order:
  1. Confirm the intended purpose.
  2. Classify in each target market.
  3. Put a quality management system in place (ISO 13485).
  4. Complete the risk file and the clinical evaluation, using the validation kit and a performance study.
  5. Complete usability engineering (IEC 62366-1).
  6. Go through conformity assessment (a notified or approved body for class IIa and above, or an FDA submission).
- Until then, either:
  - limit clinical use to a supervised research study with ethics approval; or
  - remove the device functions from clinical clinics: the patient-specific suggestions and the video analysis.

The second option leaves a records-and-outcomes system, which is generally not a device.
