-- Security hardening: two-step sign-in (TOTP), password resets, session management,
-- and row-level security so a query can only ever see the current clinic's records.

alter table users
  add column totp_enc bytea,              -- encrypted TOTP secret, set once confirmed
  add column totp_pending_enc bytea,      -- encrypted secret awaiting its first code
  add column totp_last_step bigint,       -- last accepted 30-second step (blocks replay)
  add column recovery_hashes text[] not null default '{}',
  add column password_changed_at timestamptz not null default now();

alter table clinics add column require_mfa boolean not null default false;

alter table sessions
  add column id uuid not null default gen_random_uuid(),
  add column mfa boolean not null default false,
  add column ip text,
  add column user_agent text;
create unique index sessions_id on sessions(id);

create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_by uuid references users(id) on delete set null,
  clinic_id uuid references clinics(id) on delete set null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index password_resets_user on password_resets(user_id);

-- Row-level security. The API sets app.clinic_id on its connection for each signed-in
-- request; with no clinic set, these tables return nothing. FORCE applies the policies to
-- the table owner too, so the API should connect as a role that is neither a superuser nor
-- has BYPASSRLS (superusers always bypass row-level security).
do $$
declare t text;
begin
  foreach t in array array['patients', 'visits', 'outcomes', 'home_programs', 'home_logs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format($p$create policy clinic_scope on %I
      using (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
      with check (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)$p$, t);
  end loop;
end $$;
