-- 0005: Betrieb: Job-Läufe, Rate-Limits, Audit, temporäre Uploads.

create table public.job_runs (
  id bigserial primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','success','failed')),
  details jsonb not null default '{}',
  error text
);
create index on public.job_runs (job, started_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Nutzer-Uploads der Bildsuche: privat, kurze Ablaufzeit, Job löscht.
create table public.search_uploads (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes'
);

create table public.editorial_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
