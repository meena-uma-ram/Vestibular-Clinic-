# Vestibular Clinic

A web platform for vestibular (dizziness and balance) clinics: assessment, diagnosis, treatment and follow-up of dizzy patients, for real clinics, multi-clinic use and teaching.

It is the successor to *Vestibular Clinic Protocol v85*, a single-file decision aid. The clinical rules from v85 were ported into a tested engine, and the product now has patient records, video nystagmus measurement, outcome tracking, reports, a patient home-program app and an AI assistant.

> **Status: feature-complete pilot.** Phases 1–3 and the engineering groundwork of phase 4 are built. It is decision support for trained clinicians; it has not been clinically validated, and whether it is a medical device is not yet decided (see [docs/regulatory](docs/regulatory/README.md)). See [docs/ROADMAP.md](docs/ROADMAP.md) for what is built, what is not yet, and what must happen before routine clinical use.

## What it does

| Area | What you get |
|---|---|
| **Guided workflow** | The default visit layout. Triage (age, red flags, pattern, timing, triggers) places the patient in a syndrome, and only the steps that pattern needs are shown: positional tests for triggered episodes, HINTS+ for acute continuous vertigo, an urgent step for neurological red flags, one key question at a time for episodic and chronic dizziness, and only the test areas the likely conditions ask for. Everything else stays one click away under **Full form**. |
| **BPPV canal finder** | Records each positional test; narrows to canal × side × mechanism (posterior, lateral geotropic / apogeotropic, anterior, multi-canal, central warning patterns); shows the most useful next test. |
| **Treatment planner** | Chooses the maneuver from the canal and the patient's precautions (neck, mobility, pregnancy, vascular…), with alternatives, what to avoid and modifications. |
| **HINTS+** | Gate (is HINTS valid here?) and interpretation following GRACE-3, including gait grading and the "no nystagmus" trap. |
| **Video nystagmus** | Webcam eye tracking in the browser (MediaPipe iris landmarks). Measures fast-phase direction, slow-phase velocity, latency and duration, and turns them into positional findings. Video never leaves the device. |
| **Patient records** | Patients, visits, signed (locked) visits, treatment log. Identity and findings are encrypted at rest (AES-256-GCM, per-clinic keys). |
| **Outcomes** | DHI and ABC questionnaires with severity bands, trend charts and minimal-clinically-important-change flags. |
| **Clinics & teaching** | Multiple clinics per user, roles (admin, clinician, student), teaching clinics with ten synthetic cases (BPPV variants, neuritis, stroke, central positional, Ménière's, vestibular migraine, PPPD, orthostatic) and a reveal-the-answer banner. Students have read-only access. Full audit log. |
| **AI assistant** | Optional. Claude reviews the structured findings and the rule engine's result: differential, disagreements with the engine, next steps, report draft. Receives no identifiers and no free text. |
| **Case history** | Symptom, timing and trigger with Bárány syndrome layers and a live differential. |
| **Complaint proformas** | Structured question sets per presenting complaint. |
| **Tests & imaging** | Audiology and vestibular laboratory (PTA, tympanometry, VEMP, vHIT, calorics, ECochG), balance and functional tests, scales and imaging, each read against reference values. |
| **Plan & rehab** | Rehabilitation program builder, referrals and recommendations, with repositioning listed first for BPPV. |
| **Reports** | Visit report at three levels of detail and a plain-language patient letter, printable to PDF. |
| **Patient home program** | Installable patient web app opened from a private link: exercises with a guided timer, symptom diary, adherence and DHI/ABC questionnaires, all sent back to the clinic. |
| **Learning** | Diagnostic criteria, animated eye movements with a VNG-style trace, maneuver steps with a timer, concepts and a mind map. |
| **Security & data** | Two-step sign-in, row-level security between clinics, envelope encryption with key rotation, encrypted backups, export, erasure and retention review. |

## Layout

```
packages/engine   Clinical rules: history, findings, BPPV finder + planner, HINTS+, plan, reports, questionnaires, nystagmus analysis (no UI, tested)
                  validation/ holds the written validation cases and their runner
apps/api          Fastify + Postgres server: auth, two-step sign-in, clinics, encrypted records, audit, outcomes, home programs, backups, keys, AI assistant
apps/web          React app: patients, visit workspace, video capture, reports, learning, account, clinic admin, patient app
deploy            Docker Compose with Postgres, HTTPS (Caddy) and daily backups
docs              Roadmap, validation report, regulatory files
```

## Run it locally

Needs Node 22+ and PostgreSQL 14+.

```bash
npm install
```

```bash
npm run vision-assets
```

Create a database (example: a local Postgres on port 54329 with user `vcp`) and configure the API:

```bash
cp apps/api/.env.example apps/api/.env
```

Edit `apps/api/.env`: set `DATABASE_URL`, and for anything beyond a demo set `MASTER_KEY` (32 random bytes, base64). To create the first clinic, set `ALLOW_SIGNUP=true` once, then turn it off.

```bash
set -a; . apps/api/.env; set +a; npm run dev:api
```

In another terminal:

```bash
npm run dev:web
```

Open http://localhost:5173, choose **Create a clinic**, and pick **Teaching** to try it with synthetic cases.

## Standalone file (offline edition)

[`standalone/Vestibular_Clinic.html`](standalone/Vestibular_Clinic.html) is the whole clinical side of the app in one 1.1 MB HTML file: open it in any browser, with no server and no internet connection. It makes no network requests.

| In the file | Only in the full app |
|---|---|
| Guided workflow and the full form (history, proformas, tests and imaging, positional tests, HINTS+, plan and rehab, notes) | Patient list across visits, signed visits, audit log |
| DHI and ABC questionnaires with trends | Clinics, accounts, roles, two-step sign-in |
| Video nystagmus analysis with demo recordings | Camera eye tracking (the model is about 33 MB) |
| Clinical report (three levels) and patient letter | Patient home-program app |
| Ten teaching cases with expected answers | AI assistant |
| Learning: criteria, eye movements, maneuvers with timers, concepts, mind map | Server storage, backups, export and erasure |

Nothing is stored in the browser. **Save…** writes the record (one patient's visit and questionnaires) to a file, encrypted with AES-256-GCM when a password is given (key from PBKDF2-SHA-256, 600 000 iterations); **Open…** reads it back. The page warns before closing with unsaved answers.

Rebuild it after changing the engine, the screens or the learning content:

```bash
npm run build:standalone -w @vcp/web
```

## Deploy

`deploy/` runs the database, the app, HTTPS and daily encrypted backups with Docker Compose. The app connects as a restricted database role, so row-level security applies.

```bash
cp deploy/.env.example deploy/.env
```

Fill in `deploy/.env` (domain, passwords, `MASTER_KEY`, `BACKUP_KEY`; it explains how to generate each), then:

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

The compose file has not yet been run under Docker; its steps were checked one by one without it. Keep `MASTER_KEY` and `BACKUP_KEY` outside the server's backups: losing `MASTER_KEY` makes every record unreadable.

## Tests

```bash
npm test
```

- `packages/engine`: 147 tests, including all ten teaching cases reaching their expected answer, including the guided workflow across every combination of triage answers, the standard clinical cases and synthetic nystagmus recordings.
- `apps/api`: 61 tests against a real Postgres: clinic separation, row-level security (run as a restricted role), encryption and tamper detection, two-step sign-in, passwords and sessions, roles, signed-visit locking, outcomes, home programs, export, erasure, key rotation, backup and restore, audit trail, AI payload de-identification. Set `TEST_DATABASE_URL` (default `postgres://vcp@localhost:54329/vcp_test`); the tests **drop and recreate** their test databases.
- **Validation**: `npm run validate -w @vcp/engine` runs the 34 written cases in `packages/engine/validation/cases`; add `-- --report` to rewrite [docs/validation/report.md](docs/validation/report.md).
- **Accessibility**: `npm run a11y` checks the app's screens with axe-core against WCAG 2.1 A/AA (needs the dev servers running).
- `npm run typecheck` checks all workspaces.

## Security notes

- Patient identity, visit findings, home programs, diary entries and sign-in secrets are encrypted (AES-256-GCM) with per-clinic data keys, which are stored wrapped by `MASTER_KEY` (envelope encryption). Losing the master key makes the data unreadable; keep it in a secrets manager and back it up separately from the database.
- Without `MASTER_KEY` the server uses a public development key and warns at start-up. Never store real patients that way.
- Sessions are httpOnly, SameSite=Strict cookies; state-changing requests must be JSON; login attempts are throttled. Sessions end after `IDLE_MINUTES` without activity (default 30) and after `SESSION_HOURS` (default 12). Each user can see where they are signed in and sign other devices out.
- **Two-step sign-in** with any authenticator app (TOTP), plus ten single-use recovery codes. A clinic administrator can require it for everyone; members without it can then only set it up. Turn it on for clinics with real patients.
- **Passwords**: 12+ characters, common passwords refused, stored with scrypt. Users change their own; administrators issue a one-hour, single-use reset link (there is no email sending yet, so the administrator passes the link on). Changing or resetting a password signs out the other sessions.
- **Row-level security**: the patient, visit, outcome and home-program tables have Postgres policies tied to the clinic of the signed-in request, so a query that forgot its clinic filter still returns nothing from other clinics. This only works if the API connects as a role that is **not a superuser and does not have BYPASSRLS**. Set it up once:

  ```sql
  create role vcp_app login password '…' nosuperuser nobypassrls;
  grant usage on schema public to vcp_app;
  grant select, insert, update, delete on all tables in schema public to vcp_app;
  grant usage on all sequences in schema public to vcp_app;
  ```

  Run migrations as the owner role, and the server with `DATABASE_URL` pointing at `vcp_app`. Run the grants again after migrations that add tables. Backups (`pg_dump`) must run as the owner or a superuser.
- The AI assistant sends only structured findings and an age band. Before enabling it with real patients, the clinic needs data-processing terms with Anthropic that cover health data in its jurisdiction.

## Data operations

Run these as the database owner role (with `BYPASSRLS` for backups), not as the restricted app role.

**Backups** (encrypted with a separate `BACKUP_KEY`; patient fields inside are already encrypted with the master key, and the backup key also covers emails, dates, summaries and the audit log):

```bash
npm run backup -w @vcp/api
```

```bash
npm run backup -w @vcp/api -- verify backups/vcp-2026-12-11T064416Z.backup
```

```bash
npm run backup -w @vcp/api -- restore backups/vcp-2026-12-11T064416Z.backup postgres://owner@host/empty_db
```

Each backup is verified after it is written; backups older than `BACKUP_KEEP_DAYS` (default 35) are removed, always keeping the newest three. Schedule it daily, copy the files off the server, and test a restore into an empty database every month. Store `BACKUP_KEY` and `MASTER_KEY` away from the backups: a restored database needs the master key that wrapped its data keys.

**Key rotation**

- Master key: set `MASTER_KEY` to the new key and `MASTER_KEYS_OLD` to the old one, run `npm run keys -w @vcp/api -- rewrap`, restart the servers, then remove `MASTER_KEYS_OLD`. Only the small data-key table is rewritten.
- Data keys: `npm run keys -w @vcp/api -- rotate-data-key all` re-encrypts every record with new keys (records from before envelope encryption are converted too). Ten minutes later, `npm run keys -w @vcp/api -- prune all` removes the old keys that nothing uses any more.
- `npm run keys -w @vcp/api -- status` shows which key each group of records uses.

**Export and erasure** (in the app)

- *Export record* on a patient page downloads everything held about that patient as JSON (for access and transfer requests). Administrators can export the whole clinic (password required) to move to another system.
- Administrators can erase a patient (type the name and password), review records with no activity for longer than the clinic's retention period (default 8 years; set it to your legal minimum) and erase selected ones, or close the clinic entirely. Erasure is permanent and audited; copies remain in backups until those expire.
