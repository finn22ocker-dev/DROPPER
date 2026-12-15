-- 0003: Konten, Merkliste, Folgen, Erinnerungen, Brand-Teams.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('user','admin')),
  locale text not null default 'de' check (locale in ('de','en')),
  timezone text not null default 'Europe/Berlin',
  created_at timestamptz not null default now()
);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  push_enabled boolean not null default true,
  email_enabled boolean not null default false,
  drop_reminders boolean not null default true,
  followed_brand_drops boolean not null default true,
  default_lead_minutes int not null default 30 check (default_lead_minutes between 0 and 10080),
  quiet_start smallint check (quiet_start between 0 and 23),  -- lokale Stunde
  quiet_end smallint check (quiet_end between 0 and 23),
  updated_at timestamptz not null default now()
);

create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.brand_follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, brand_id)
);

create table public.release_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  release_id uuid not null references public.releases(id) on delete cascade,
  lead_minutes int not null default 30 check (lead_minutes between 0 and 10080),
  created_at timestamptz not null default now(),
  unique (user_id, release_id)
);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('ios','android','web')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz
);

-- Jede Benachrichtigung genau einmal (Dedupe-Schlüssel).
create table public.notification_log (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  dedupe_key text not null,
  kind text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','sent','failed','skipped')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (user_id, dedupe_key)
);

create table public.brand_claims (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_name text not null,
  contact_email text not null,
  evidence_url text,
  message text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index brand_claims_open on public.brand_claims (brand_id, user_id) where status = 'pending';

create table public.brand_members (
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (brand_id, user_id)
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.is_brand_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.brand_members where brand_id = b and user_id = auth.uid())
$$;
