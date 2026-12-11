-- Envelope encryption. Each clinic (and the 'users' scope for sign-in secrets) has data keys;
-- each data key is stored wrapped (AES-256-GCM) by the master key. Rotating the master key
-- re-wraps these rows only; rotating a data key re-encrypts that clinic's records.
create table data_keys (
  scope text not null,                  -- clinic id, or 'users'
  version int not null,
  wrapped bytea not null,
  master_id text not null,              -- which master key wrapped it (sha256 prefix)
  created_at timestamptz not null default now(),
  primary key (scope, version)
);

alter table clinics add column retention_years int not null default 8 check (retention_years between 1 and 100);
