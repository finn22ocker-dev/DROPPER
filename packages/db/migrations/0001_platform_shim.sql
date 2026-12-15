-- 0001: Extensions und Supabase-kompatibler Auth-Shim.
-- Auf Supabase existieren Schema "auth", die Rollen und auth.uid() bereits;
-- alle Anweisungen sind deshalb idempotent und überschreiben dort nichts.

create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists vector;
create extension if not exists btree_gist;
create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema if not exists auth;

-- Lokale Benutzer-Tabelle nur, wenn kein Supabase-Auth vorhanden ist.
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  encrypted_password text,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    execute $f$
      create function auth.uid() returns uuid language sql stable as $b$
        select nullif(
          coalesce(
            current_setting('request.jwt.claim.sub', true),
            (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
          ), '')::uuid
      $b$;
    $f$;
  end if;
end $$;

grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- Immutable Wrapper, damit unaccent in generierten Spalten/Indizes nutzbar ist.
create or replace function public.f_unaccent(text) returns text
language sql immutable parallel safe strict as $$
  select public.unaccent('public.unaccent'::regdictionary, $1)
$$;

-- Normalisierung für Aliasse: Kleinschreibung, ohne Akzente, nur a-z0-9.
create or replace function public.norm_key(text) returns text
language sql immutable parallel safe strict as $$
  select regexp_replace(lower(public.f_unaccent($1)), '[^a-z0-9]+', '', 'g')
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
