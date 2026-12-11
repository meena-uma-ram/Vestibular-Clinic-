# Software lifecycle (IEC 62304 groundwork)

## Software safety class (provisional)

The rule engine can contribute to a hazardous situation (risk file rows 1–6). The clinician confirms every suggestion and examines the patient, which is an external risk control. Whether that control reduces the possible harm enough decides the class:

- **Class B** if the clinician's independent examination is accepted as reducing a wrong output to non-serious injury.
- **Class C** if a wrong HINTS+ or stroke output could still contribute to death or serious injury despite the clinician. This is likely for the acute triage function.

Splitting the software into items helps:

| Item | Proposed class |
|---|---|
| Records, auth, exports, the patient app | A or B |
| Canal finder, planner, history differential, test interpretation, eye tracker | B |
| HINTS+ and stroke alerts | B or C |

Segregation between items has to be argued in the architecture.

## Evidence already in the repository

| IEC 62304 activity | Where |
|---|---|
| Requirements (draft) | Intended purpose; the README feature table; engine source comments citing criteria |
| Architecture | Monorepo split:<br>• `packages/engine`: pure functions with no I/O, shared by browser and server<br>• `apps/api`: server, database, encryption, audit<br>• `apps/web`: user interface<br>The server re-runs the engine on every save, so stored summaries never depend on the browser. |
| Detailed design / code | TypeScript in strict mode; typecheck on every build (`npm run typecheck`) |
| Unit verification | `npm test`: about 136 engine tests, including the 34 validation cases, and 60 API tests against a real PostgreSQL |
| Integration and system testing | Browser end-to-end runs (Playwright) during development; the accessibility scan `npm run a11y` |
| Risk control verification | The "Verified by" column of the risk file |
| SOUP | [soup.md](soup.md), generated from the lockfile |
| Configuration management | Git history; lockfile; database migrations numbered and applied in order |
| Problem resolution | Engine errors found by validation are fixed together with a case that reproduces them (see docs/validation) |

## Missing before a regulated release

- A software development plan, a requirements specification with traceability (requirement → design → test), and release notes listing known anomalies.
- Browser end-to-end tests committed to the repository and run in CI. They currently live outside it.
- Continuous integration running typecheck, tests, the validation kit, the accessibility scan and `npm audit` on every change.
- A documented code review process, and maintenance and change control under the quality management system.
- Cybersecurity:
  - a software bill of materials (SBOM) in a standard format (CycloneDX or SPDX);
  - vulnerability monitoring;
  - penetration testing of a deployed instance.
