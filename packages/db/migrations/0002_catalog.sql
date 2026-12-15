-- 0002: Katalog. Produkt, Variante, Release und Shop-Angebot sind getrennt.

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null check (kind in ('brand_registry','csv','feed','editorial','manual')),
  name text not null,
  adapter text,                       -- z. B. 'shopify_products_json'
  config jsonb not null default '{}', -- adapterspezifisch (URL, Marke, Shop)
  permission_note text,               -- Grundlage der Nutzung (z. B. öffentlicher Feed, Brand-Freigabe)
  permission_status text not null default 'pending' check (permission_status in ('granted','pending','revoked')),
  enabled boolean not null default true,
  schedule_minutes int,               -- automatischer Abruf; null = manuell
  stale_after_hours int not null default 48,
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger sources_touch before update on public.sources for each row execute function touch_updated_at();

create table public.import_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  kind text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','success','partial','failed','preview')),
  stats jsonb not null default '{}',
  errors jsonb not null default '[]',
  triggered_by uuid
);
create index on public.import_runs (source_id, started_at desc);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  country text,                        -- ISO 3166-1 alpha-2, falls bekannt
  segment text not null default 'streetwear'
    check (segment in ('independent','streetwear','sneaker','sportswear','designer','skate','outdoor')),
  description text,
  official_url text not null check (official_url ~ '^https://'),
  official_channel text not null default 'website'
    check (official_channel in ('website','instagram','tiktok','other')),
  instagram_url text,
  source_url text not null,
  verified_at date,
  verification_status text not null default 'pending'
    check (verification_status in ('verified','pending','failed')),
  verification_note text,
  logo_url text,
  is_featured boolean not null default false,
  status text not null default 'published' check (status in ('published','draft','hidden')),
  source_id uuid references public.sources(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger brands_touch before update on public.brands for each row execute function touch_updated_at();
create index brands_name_trgm on public.brands using gin (lower(name) gin_trgm_ops);
create unique index brands_name_key on public.brands (norm_key(name));

create table public.brand_aliases (
  id bigserial primary key,
  brand_id uuid not null references public.brands(id) on delete cascade,
  alias text not null,
  alias_key text generated always as (norm_key(alias)) stored,
  unique (alias_key)
);
create index brand_aliases_trgm on public.brand_aliases using gin (alias_key gin_trgm_ops);

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  url text not null check (url ~ '^https://'),
  country text,
  brand_id uuid references public.brands(id) on delete set null, -- gesetzt, wenn Brand-eigener Shop
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  slug text not null unique,
  name text not null,
  category text not null,              -- normalisiert, z. B. 'hoodie', 'tracksuit'
  source_category text,                -- Originalwert der Quelle
  color text,                          -- Originalfarbe der Quelle
  color_family text,                   -- normalisiert, z. B. 'black'
  description text,
  gender text,
  source_id uuid references public.sources(id) on delete set null,
  external_ref text,                   -- stabile ID in der Quelle
  released_at timestamptz,             -- erste Veröffentlichung laut Quelle
  status text not null default 'published' check (status in ('published','pending_review','rejected','hidden')),
  search_text text not null default '',
  search_vector tsvector generated always as (to_tsvector('simple', f_unaccent(search_text))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, external_ref)
);
create trigger products_touch before update on public.products for each row execute function touch_updated_at();
create index products_search on public.products using gin (search_vector);
create index products_name_trgm on public.products using gin (lower(f_unaccent(name)) gin_trgm_ops);
create index products_brand on public.products (brand_id);
create index products_cat on public.products (category, color_family);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  alt text,
  position int not null default 0,
  rights text not null default 'brand_source', -- 'brand_source' | 'brand_upload' | 'test_fixture'
  embedding vector(512),
  embedding_model text,
  embedded_at timestamptz,
  unique (product_id, url)
);
create index product_images_embedding on public.product_images using hnsw (embedding vector_cosine_ops);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text,
  color text,
  sku text,
  position int not null default 0,
  unique (product_id, size, color)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  currency text not null default 'EUR',
  price_cents int check (price_cents is null or price_cents >= 0),        -- null = unbekannt
  compare_at_cents int check (compare_at_cents is null or compare_at_cents >= 0),
  compare_at_basis text,               -- Herkunft des Vergleichspreises; Pflicht für Rabatt
  availability text not null default 'unknown' check (availability in ('in_stock','out_of_stock','preorder','unknown')),
  source_id uuid references public.sources(id) on delete set null,
  last_checked_at timestamptz,         -- letzter erfolgreicher Abgleich mit Quelle
  status text not null default 'published' check (status in ('published','pending_review','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, shop_id)
);
create trigger offers_touch before update on public.offers for each row execute function touch_updated_at();
create index offers_price on public.offers (price_cents);

-- Rabatt nur bei belastbarem Vergleichspreis (Basis dokumentiert und höher als Preis).
create view public.offer_discounts as
select o.id as offer_id,
  case when o.compare_at_cents is not null and o.compare_at_basis is not null
            and o.price_cents is not null and o.compare_at_cents > o.price_cents
       then round(100.0 * (o.compare_at_cents - o.price_cents) / o.compare_at_cents)::int
  end as discount_pct
from public.offers o;

create table public.offer_sizes (
  offer_id uuid not null references public.offers(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  available boolean,                   -- null = unbekannt
  price_cents int,
  primary key (offer_id, variant_id)
);

create table public.releases (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  brand_id uuid not null references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  title text not null,
  description text,
  release_date date not null,          -- Tag (Europe/Berlin), immer bekannt
  release_at timestamptz,              -- nur bei bestätigter Uhrzeit
  time_confirmed boolean not null default false,
  status text not null default 'announced' check (status in ('announced','live','sold_out','postponed','cancelled')),
  retail_price_cents int,              -- nur, wenn von Quelle genannt
  image_url text,
  source_url text not null,
  source_id uuid references public.sources(id) on delete set null,
  verified_at date,
  editorial_pick boolean not null default false,
  publish_status text not null default 'published' check (publish_status in ('published','pending_review','rejected','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not time_confirmed or release_at is not null)
);
create trigger releases_touch before update on public.releases for each row execute function touch_updated_at();
create index releases_date on public.releases (release_date);

-- Suchtext pflegen: Produktname, Kategorie, Farbe, Markenname und Aliasse.
create or replace function public.product_search_text(p public.products) returns text
language sql stable as $$
  select concat_ws(' ', p.name, p.category, p.source_category, p.color, p.color_family,
    b.name, (select string_agg(a.alias, ' ') from public.brand_aliases a where a.brand_id = b.id))
  from public.brands b where b.id = p.brand_id
$$;

create or replace function public.products_set_search() returns trigger
language plpgsql as $$
begin
  new.search_text := coalesce(public.product_search_text(new), new.name);
  return new;
end $$;
create trigger products_search_text before insert or update of name, category, source_category, color, color_family, brand_id
  on public.products for each row execute function products_set_search();

create or replace function public.refresh_brand_search(b uuid) returns void
language sql as $$
  update public.products p set search_text = coalesce(public.product_search_text(p), p.name) where p.brand_id = b
$$;
