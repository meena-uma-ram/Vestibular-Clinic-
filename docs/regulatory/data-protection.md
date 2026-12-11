# Data protection (groundwork)

Health data is special category data under the GDPR and UK GDPR (Article 9), and protected health information under HIPAA in the US. Each clinic using the software is the **controller** (HIPAA: covered entity). Whoever hosts it for them is a **processor** (HIPAA: business associate) and needs a data processing agreement (business associate agreement).

## Data protection impact assessment (outline)

A DPIA is required (GDPR Article 35: large-scale processing of health data, new technology). Points for the clinic's DPIA:

| Topic | What the software does |
|---|---|
| Data held | Identity (name, date of birth, record number, sex, contact details, notes); clinical findings; questionnaires; home-program logs; clinician accounts; audit log |
| Minimisation | Lists and statistics use only derived, non-identifying fields; the AI assistant receives structured findings and an age band, never names, dates of birth, record numbers or free text; the patient app shows no patient name |
| Security (Art. 32) | AES-256-GCM encryption of identity, findings, home programs and diary entries with per-clinic keys (envelope encryption, rotatable); row-level security per clinic; two-step sign-in (can be required); idle timeout; strict content security policy; encrypted, verified backups; audit of every record access |
| Access | Roles (administrator, clinician, student); students only in teaching clinics with synthetic data; administrator controls over members and sessions |
| Rights of the patient | Access and portability: *Export record* (JSON). Erasure: administrators can erase a record (audited). Rectification: editable records, with signed visits locked and changes audited. |
| Retention | Clinic sets a retention period (default 8 years); the app lists records past it for review and erasure; backups expire after `BACKUP_KEEP_DAYS` |
| Transfers | The optional AI assistant sends de-identified findings to Anthropic (Claude API). Enable it only with a data processing agreement covering health data, and with an assessment of the transfer for the clinic's jurisdiction. Everything else stays on the clinic's chosen hosting; the browser makes no third-party requests. |
| Breach | The audit log and server logs help investigation; cookies and authorization headers are redacted from logs; the clinic's breach procedure must cover notification within 72 hours (GDPR) or the HIPAA breach rule |

Residual points for the clinic to decide:

- The hosting location.
- Who holds the master and backup keys.
- Whether to require two-step sign-in. Recommended for every clinical clinic.
- The lawful basis: usually Article 6(1)(e) or (c), with Article 9(2)(h).

## HIPAA Security Rule mapping (US)

| Safeguard | Implementation |
|---|---|
| Access control (164.312(a)) | Unique user accounts; roles; automatic sign-out after inactivity; encryption at rest |
| Audit controls (164.312(b)) | Audit log of sign-ins, record access and changes, exports and erasures |
| Integrity (164.312(c)) | Authenticated encryption (tampering detected); signed visits locked |
| Person or entity authentication (164.312(d)) | Passwords (scrypt), two-step sign-in |
| Transmission security (164.312(e)) | HTTPS only in production (HSTS); secure, HTTP-only, same-site cookies |
| Contingency plan (164.308(a)(7)) | Daily encrypted backups, verified on creation; restore procedure tested |

Administrative and physical safeguards are the clinic's and host's responsibility:

- risk analysis;
- workforce training;
- facility and device controls;
- business associate agreements.
