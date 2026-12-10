-- Vestibular Clinic Protocol: initial schema
-- Patient-identifying data and clinical findings are stored encrypted (AES-256-GCM, per-clinic key).
-- Only non-identifying, derived fields are stored in clear for lists and clinic statistics.

create extension if not exists pgcrypto;

create table clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('clinical', 'teaching')),
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table memberships (
  user_id uuid not null references users(id) on delete cascade,
  clinic_id uuid not null references clinics(id) on delete cascade,
  role text not null check (role in ('admin', 'clinician', 'student')),
  created_at timestamptz not null default now(),
  primary key (user_id, clinic_id)
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  clinic_id uuid not null references clinics(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user on sessions(user_id);

create table patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  identity_enc bytea not null,          -- {name, dob, mrn, sex, phone, email, notes}
  synthetic boolean not null default false,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patients_clinic on patients(clinic_id, created_at desc);

create table visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  visit_date date not null,
  clinician_id uuid references users(id),
  data_enc bytea not null,              -- full findings: history, positional tests, HINTS+, notes
  summary jsonb not null default '{}',  -- derived, non-identifying: working diagnosis codes, HINTS+ result
  status text not null default 'open' check (status in ('open', 'signed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index visits_patient on visits(clinic_id, patient_id, visit_date desc);

create table outcomes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  measure text not null check (measure in ('DHI', 'ABC')),
  value numeric not null,
  taken_on date not null,
  detail jsonb not null default '{}',   -- subscale scores, completeness (no free text)
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index outcomes_patient on outcomes(clinic_id, patient_id, measure, taken_on);

create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  clinic_id uuid references clinics(id) on delete set null,
  user_id uuid references users(id) on delete set null,
  action text not null,                 -- e.g. patient.read, visit.update, auth.login_failed
  entity text,
  entity_id uuid,
  ip text
);
create index audit_clinic on audit_log(clinic_id, at desc);
