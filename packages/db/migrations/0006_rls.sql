-- 0006: Row Level Security. Der Server prüft zusätzlich jede Berechtigung;
-- diese Richtlinien sichern Mandantentrennung auch auf Datenbankebene.

-- Öffentlicher Katalog: lesbar, wenn veröffentlicht.
alter table public.brands enable row level security;
alter table public.brand_aliases enable row level security;
alter table public.shops enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.offers enable row level security;
alter table public.offer_sizes enable row level security;
alter table public.releases enable row level security;
alter table public.sources enable row level security;
alter table public.import_runs enable row level security;

create policy brands_read on public.brands for select using (status = 'published' or public.is_admin());
create policy aliases_read on public.brand_aliases for select using (true);
create policy shops_read on public.shops for select using (true);
create policy products_read on public.products for select using (status = 'published' or public.is_admin());
create policy images_read on public.product_images for select using (true);
create policy variants_read on public.product_variants for select using (true);
create policy offers_read on public.offers for select using (status = 'published' or public.is_admin());
create policy offer_sizes_read on public.offer_sizes for select using (true);
create policy releases_read on public.releases for select using (publish_status = 'published' or public.is_admin());
create policy sources_admin on public.sources for all using (public.is_admin()) with check (public.is_admin());
create policy import_runs_admin on public.import_runs for all using (public.is_admin()) with check (public.is_admin());

-- Admin-Schreibrechte auf Katalog.
create policy brands_admin_w on public.brands for all using (public.is_admin()) with check (public.is_admin());
create policy products_admin_w on public.products for all using (public.is_admin()) with check (public.is_admin());
create policy releases_admin_w on public.releases for all using (public.is_admin()) with check (public.is_admin());
create policy offers_admin_w on public.offers for all using (public.is_admin()) with check (public.is_admin());

grant select on public.brands, public.brand_aliases, public.shops, public.products, public.product_images,
  public.product_variants, public.offers, public.offer_sizes, public.releases, public.offer_discounts
  to anon, authenticated;
grant insert, update, delete on public.brands, public.products, public.releases, public.offers to authenticated;
grant select, insert, update on public.sources, public.import_runs to authenticated;

-- Persönliche Daten: nur eigene Zeilen.
alter table public.profiles enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.favorites enable row level security;
alter table public.brand_follows enable row level security;
alter table public.release_reminders enable row level security;
alter table public.push_tokens enable row level security;
alter table public.notification_log enable row level security;

create policy profiles_self on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_upd on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));
create policy prefs_self on public.notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fav_self on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy follow_self on public.brand_follows for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy remind_self on public.release_reminders for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_self on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_self on public.notification_log for select using (user_id = auth.uid());

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.notification_prefs, public.favorites, public.brand_follows,
  public.release_reminders, public.push_tokens to authenticated;
grant select on public.notification_log to authenticated;

-- Brand-Teams und Kampagnen: Mandant = Marke.
alter table public.brand_claims enable row level security;
alter table public.brand_members enable row level security;
alter table public.campaigns enable row level security;
alter table public.ad_slot_reservations enable row level security;
alter table public.payments enable row level security;
alter table public.ad_impressions enable row level security;
alter table public.ad_clicks enable row level security;
alter table public.ad_formats enable row level security;
alter table public.ad_prices enable row level security;

create policy claims_own on public.brand_claims for select using (user_id = auth.uid() or public.is_admin());
create policy claims_insert on public.brand_claims for insert with check (user_id = auth.uid() and status = 'pending');
create policy claims_admin on public.brand_claims for update using (public.is_admin()) with check (public.is_admin());
create policy members_read on public.brand_members for select using (user_id = auth.uid() or public.is_brand_member(brand_id) or public.is_admin());
create policy members_admin on public.brand_members for all using (public.is_admin()) with check (public.is_admin());

create policy campaigns_tenant_read on public.campaigns for select
  using (public.is_brand_member(brand_id) or public.is_admin());
create policy campaigns_tenant_insert on public.campaigns for insert
  with check (public.is_brand_member(brand_id) and status in ('draft','submitted') and payment_status = 'unpaid');
create policy campaigns_tenant_update on public.campaigns for update
  using (public.is_brand_member(brand_id) or public.is_admin())
  with check (public.is_brand_member(brand_id) or public.is_admin());

create policy reservations_tenant on public.ad_slot_reservations for select
  using (public.is_admin() or exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_brand_member(c.brand_id)));
create policy payments_tenant on public.payments for select
  using (public.is_admin() or exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_brand_member(c.brand_id)));
create policy impressions_tenant on public.ad_impressions for select
  using (public.is_admin() or exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_brand_member(c.brand_id)));
create policy clicks_tenant on public.ad_clicks for select
  using (public.is_admin() or exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_brand_member(c.brand_id)));
create policy formats_read on public.ad_formats for select using (true);
create policy prices_read on public.ad_prices for select using (true);
create policy prices_admin on public.ad_prices for all using (public.is_admin()) with check (public.is_admin());

alter view public.campaign_stats set (security_invoker = true);
alter view public.offer_discounts set (security_invoker = true);

grant select on public.brand_claims, public.brand_members, public.campaigns, public.ad_slot_reservations,
  public.payments, public.ad_impressions, public.ad_clicks, public.ad_formats, public.ad_prices, public.campaign_stats
  to authenticated;
grant insert on public.brand_claims to authenticated;
grant update on public.brand_claims, public.ad_prices to authenticated;
grant insert, update on public.campaigns to authenticated;
grant select on public.ad_formats, public.ad_prices to anon;

-- Betriebstabellen sind nur für den Server (Service-Rolle) zugänglich.
alter table public.job_runs enable row level security;
alter table public.rate_limits enable row level security;
alter table public.audit_log enable row level security;
alter table public.search_uploads enable row level security;
alter table public.stripe_events enable row level security;
alter table public.editorial_settings enable row level security;
create policy editorial_read on public.editorial_settings for select using (true);
grant select on public.editorial_settings to anon, authenticated;
