# Vestibular Clinic

A web platform for vestibular (dizziness and balance) clinics: assessment, diagnosis, treatment and follow-up of dizzy patients, for real clinics, multi-clinic use and teaching.

It is the successor to *Vestibular Clinic Protocol v85*, a single-file decision aid. The clinical rules from v85 were ported into a tested engine, and the product now has patient records, video nystagmus measurement, outcome tracking and an AI assistant.

> **Status: phase 1 (foundation).** Decision support for trained clinicians, not a medical device. See [docs/ROADMAP.md](docs/ROADMAP.md) for what is built, what is not yet, and what must happen before routine clinical use.

## What it does

| Area | What you get |
|---|---|
| **BPPV canal finder** | Records each positional test; narrows to canal × side × mechanism (posterior, lateral geotropic / apogeotropic, anterior, multi-canal, central warning patterns); shows the most useful next test. |
| **Treatment planner** | Chooses the maneuver from the canal and the patient's precautions (neck, mobility, pregnancy, vascular…), with alternatives, what to avoid and modifications. |
| **HINTS+** | Gate (is HINTS valid here?) and interpretation following GRACE-3, including gait grading and the "no nystagmus" trap. |
| **Video nystagmus** | Webcam eye tracking in the browser (MediaPipe iris landmarks). Measures fast-phase direction, slow-phase velocity, latency and duration, and turns them into positional findings. Video never leaves the device. |
| **Patient records** | Patients, visits, signed (locked) visits, treatment log. Identity and findings are encrypted at rest (AES-256-GCM, per-clinic keys). |
| **Outcomes** | DHI and ABC questionnaires with severity bands, trend charts and minimal-clinically-important-change flags. |
| **Clinics & teaching** | Multiple clinics per user, roles (admin, clinician, student), teaching clinics with synthetic cases where students have read-only access. Full audit log. |
| **AI assistant** | Optional. Claude reviews the structured findings and the rule engine's result: differential, disagreements with the engine, next steps, report draft. Receives no identifiers and no free text. |

## Layout

```
packages/engine   Clinical rules: BPPV finder + planner, HINTS+, DHI/ABC, nystagmus signal analysis (no UI, fully tested)
apps/api          Fastify + Postgres server: auth, clinics, encrypted records, audit, outcomes, AI assistant
apps/web          React app: patient list, patient record, visit workspace, video capture, clinic admin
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

## Tests

```bash
npm test
```

- `packages/engine`: 46 standard clinical cases (canal finder, planner, HINTS+, questionnaires) and synthetic nystagmus recordings (latency, duration, direction, blinks, roll-test side).
- `apps/api`: 16 tests against a real Postgres: clinic separation, encryption at rest, ciphertext tamper detection, roles, signed-visit locking, outcome scoring, audit trail, AI payload de-identification. Set `TEST_DATABASE_URL` (default `postgres://vcp@localhost:54329/vcp_test`; the test **drops and recreates** that database's schema).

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
