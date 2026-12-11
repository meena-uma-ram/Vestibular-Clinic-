-- Letterhead and signature details for reports (not patient data, so stored in clear).
alter table clinics add column profile jsonb not null default '{}';
alter table users add column profile jsonb not null default '{}';
alter table visits add column signed_by uuid references users(id);
alter table visits add column signed_at timestamptz;
