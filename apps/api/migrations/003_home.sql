-- Patient home program: an encrypted snapshot of the exercises, a revocable patient link,
-- and the patient's own exercise sessions and symptom diary (encrypted).
create table home_programs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  visit_id uuid references visits(id) on delete set null,
  program_enc bytea not null,
  active boolean not null default true,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index home_programs_patient on home_programs(clinic_id, patient_id, created_at desc);

create table patient_links (
  token_hash text primary key,
  program_id uuid not null references home_programs(id) on delete cascade,
  clinic_id uuid not null references clinics(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used timestamptz
);
create index patient_links_program on patient_links(program_id);

create table home_logs (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references home_programs(id) on delete cascade,
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  kind text not null check (kind in ('session', 'diary')),
  at timestamptz not null default now(),
  -- non-identifying numbers kept in clear for adherence charts
  minutes numeric,
  symptom smallint check (symptom between 0 and 10),
  data_enc bytea not null
);
create index home_logs_program on home_logs(program_id, at desc);

alter table outcomes add column source text not null default 'clinic' check (source in ('clinic', 'patient'));
