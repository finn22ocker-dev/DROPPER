-- 0004: Werbeplatzierungen, Buchung, Zahlung, Analytics.

create table public.ad_formats (
  code text primary key check (code in ('home_banner','deals_sponsored','featured_drop')),
  name text not null,
  description text,
  slot_count int not null default 1 check (slot_count > 0), -- gleichzeitige exklusive Slots
  active boolean not null default true
);

-- Feste Preise pro Laufzeit, vom Admin konfigurierbar.
create table public.ad_prices (
  id uuid primary key default gen_random_uuid(),
  format_code text not null references public.ad_formats(code),
  duration_days int not null check (duration_days > 0),
  price_cents int not null check (price_cents > 0),
  currency text not null default 'EUR',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (format_code, duration_days)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  format_code text not null references public.ad_formats(code),
  status text not null default 'draft' check (status in
    ('draft','submitted','approved','rejected','scheduled','active','paused','completed','expired','cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','refunded','failed')),
  title text not null,
  body text,
  target_url text check (target_url is null or target_url ~ '^https://'),
  creative_path text,                 -- Storage-Pfad des Motivs
  offer_id uuid references public.offers(id) on delete set null,     -- deals_sponsored
  release_id uuid references public.releases(id) on delete set null, -- featured_drop
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_days int not null,
  price_cents int not null,           -- serverseitig aus ad_prices berechnet
  currency text not null default 'EUR',
  rejection_reason text,
  created_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create trigger campaigns_touch before update on public.campaigns for each row execute function touch_updated_at();
create index campaigns_brand on public.campaigns (brand_id);

-- Slot-Reservierungen: Exclusion-Constraint verhindert Doppelbuchungen auf DB-Ebene.
create table public.ad_slot_reservations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  format_code text not null references public.ad_formats(code),
  slot_no int not null,
  period tstzrange not null,
  state text not null check (state in ('held','confirmed','released')),
  expires_at timestamptz,             -- nur für 'held'
  created_at timestamptz not null default now(),
  exclude using gist (format_code with =, slot_no with =, period with &&) where (state in ('held','confirmed'))
);
create index on public.ad_slot_reservations (campaign_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  stripe_session_id text unique,
  stripe_payment_intent text,
  amount_cents int not null,
  currency text not null default 'EUR',
  status text not null default 'open' check (status in ('open','paid','expired','failed','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,                -- Stripe-Event-ID => Idempotenz
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table public.ad_impressions (
  id bigserial primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  viewer_key text not null,           -- gehashte, tägliche Besucherkennung
  bucket timestamptz not null,        -- 30-Minuten-Fenster gegen Mehrfachzählung
  placement text,
  created_at timestamptz not null default now(),
  unique (campaign_id, viewer_key, bucket)
);
create table public.ad_clicks (
  id bigserial primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  viewer_key text not null,
  bucket timestamptz not null,
  created_at timestamptz not null default now(),
  unique (campaign_id, viewer_key, bucket)
);

create view public.campaign_stats as
select c.id as campaign_id, c.brand_id,
  (select count(*) from public.ad_impressions i where i.campaign_id = c.id)::int as impressions,
  (select count(*) from public.ad_clicks k where k.campaign_id = c.id)::int as clicks
from public.campaigns c;
