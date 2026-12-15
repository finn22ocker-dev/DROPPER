import { z } from 'zod';
import type { Queryable } from './client';

/** Redaktion und Freigaben (Admin). Rechteprüfung erfolgt im Server-Handler (requireAdmin). */

export async function adminOverview(q: Queryable) {
  const [claims, products, releases, sources, jobs, runs, campaigns] = await Promise.all([
    q.query(`select c.*, b.name as brand_name, b.slug as brand_slug, p.email as user_email from brand_claims c join brands b on b.id=c.brand_id
      join profiles p on p.id=c.user_id order by (c.status='pending') desc, c.created_at desc limit 100`),
    q.query(`select p.id, p.slug, p.name, p.status, p.category, b.name as brand_name, p.created_at from products p join brands b on b.id=p.brand_id
      where p.status in ('pending_review','rejected') order by p.created_at desc limit 100`),
    q.query(`select r.id, r.slug, r.title, r.release_date, r.release_at, r.time_confirmed, r.status, r.publish_status, r.editorial_pick, r.source_url,
      b.name as brand_name from releases r join brands b on b.id=r.brand_id order by r.release_date desc limit 200`),
    q.query(`select id, slug, kind, name, adapter, enabled, permission_status, permission_note, schedule_minutes, stale_after_hours,
      last_run_at, last_success_at, last_error from sources order by kind, name`),
    q.query(`select distinct on (job) job, status, started_at, finished_at, error, details from job_runs order by job, started_at desc`),
    q.query(`select r.id, s.name as source, r.kind, r.status, r.started_at, r.finished_at, r.stats, r.errors from import_runs r
      left join sources s on s.id=r.source_id order by r.started_at desc limit 30`),
    q.query(`select count(*) filter (where status='submitted')::int as submitted, count(*) filter (where status='active')::int as active from campaigns`),
  ]);
  const failedNotifications = await q.query(`select count(*)::int as n from notification_log where status='failed' and created_at > now() - interval '7 days'`);
  const refunds = await q.query(`select entity_id, created_at from audit_log where action='campaign.refund_required' order by created_at desc limit 20`);
  const featured = await q.query(`select value from editorial_settings where key='featured_brands'`);
  return {
    claims: claims.rows, products: products.rows, releases: releases.rows, sources: sources.rows, jobs: jobs.rows,
    importRuns: runs.rows, campaignCounts: campaigns.rows[0], failedNotifications: failedNotifications.rows[0].n, refundsRequired: refunds.rows,
    featuredBrands: (featured.rows[0]?.value ?? []) as string[],
  };
}

export const EditorialReleaseSchema = z.object({
  brandSlug: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  releaseTime: z.string().regex(/^\d{2}:\d{2}$/).optional(), // Ortszeit Europe/Berlin
  status: z.enum(['announced', 'live', 'sold_out', 'postponed', 'cancelled']).default('announced'),
  sourceUrl: z.string().url(),
  productSlug: z.string().optional(),
  editorialPick: z.boolean().default(false),
  publish: z.boolean().default(false),
});

export async function createEditorialRelease(q: Queryable, adminId: string, raw: unknown) {
  const v = EditorialReleaseSchema.parse(raw);
  const slugBase = `${v.brandSlug}-${v.title}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const slug = `${slugBase}-${v.releaseDate}`;
  const src = await q.query(`insert into sources (slug, kind, name) values ('editorial','editorial','Redaktion (Adminbereich)')
    on conflict (slug) do update set name=excluded.name returning id`);
  const r = await q.query(`insert into releases (slug, brand_id, product_id, title, description, release_date, release_at, time_confirmed, status,
      source_url, source_id, verified_at, editorial_pick, publish_status)
    select $1, b.id, (select id from products where slug=$2), $3, $4, $5::date,
      case when $6::text is null then null else (($5 || ' ' || $6)::timestamp at time zone 'Europe/Berlin') end, $6::text is not null, $7, $8, $9, current_date, $10,
      case when $11 then 'published' else 'pending_review' end
    from brands b where b.slug=$12
    on conflict (slug) do update set title=excluded.title, description=excluded.description, release_date=excluded.release_date,
      release_at=excluded.release_at, time_confirmed=excluded.time_confirmed, status=excluded.status, source_url=excluded.source_url,
      editorial_pick=excluded.editorial_pick, publish_status=excluded.publish_status
    returning id, slug`,
    [slug, v.productSlug ?? null, v.title, v.description ?? null, v.releaseDate, v.releaseTime ?? null, v.status, v.sourceUrl,
      src.rows[0].id, v.editorialPick, v.publish, v.brandSlug]);
  if (!r.rowCount) throw new Error(`Marke ${v.brandSlug} unbekannt`);
  await q.query(`insert into audit_log (actor_id, action, entity, entity_id) values ($1,'release.save','release',$2)`, [adminId, r.rows[0].id]);
  return r.rows[0] as { id: string; slug: string };
}

export async function setPublishStatus(q: Queryable, adminId: string, entity: 'product' | 'release' | 'brand', id: string, status: string) {
  const table = { product: ['products', 'status'], release: ['releases', 'publish_status'], brand: ['brands', 'status'] }[entity];
  const allowed = entity === 'brand' ? ['published', 'draft', 'hidden'] : ['published', 'pending_review', 'rejected', 'hidden'];
  if (!allowed.includes(status)) throw new Error('Ungültiger Status');
  const r = await q.query(`update ${table[0]} set ${table[1]}=$2 where id=$1`, [id, status]);
  await q.query(`insert into audit_log (actor_id, action, entity, entity_id, details) values ($1,'publish.set',$2,$3,$4)`, [adminId, entity, id, JSON.stringify({ status })]);
  return r.rowCount;
}

export async function setReleaseFields(q: Queryable, id: string, fields: { status?: string; editorialPick?: boolean }) {
  if (fields.status) await q.query(`update releases set status=$2 where id=$1`, [id, fields.status]);
  if (fields.editorialPick !== undefined) {
    if (fields.editorialPick) await q.query(`update releases set editorial_pick=false where editorial_pick`);
    await q.query(`update releases set editorial_pick=$2 where id=$1`, [id, fields.editorialPick]);
  }
}

export async function setAdPrice(q: Queryable, adminId: string, format: string, durationDays: number, priceCents: number, active: boolean) {
  await q.query(`insert into ad_prices (format_code, duration_days, price_cents, active) values ($1,$2,$3,$4)
    on conflict (format_code, duration_days) do update set price_cents=excluded.price_cents, active=excluded.active, updated_at=now()`,
    [format, durationDays, priceCents, active]);
  await q.query(`insert into audit_log (actor_id, action, entity, entity_id, details) values ($1,'price.set','ad_price',$2,$3)`,
    [adminId, `${format}:${durationDays}`, JSON.stringify({ priceCents, active })]);
}

export async function setSourcePermission(q: Queryable, adminId: string, sourceId: string, status: 'granted' | 'pending' | 'revoked', note: string) {
  await q.query(`update sources set permission_status=$2, permission_note=$3 where id=$1`, [sourceId, status, note]);
  await q.query(`insert into audit_log (actor_id, action, entity, entity_id, details) values ($1,'source.permission','source',$2,$3)`,
    [adminId, sourceId, JSON.stringify({ status, note })]);
}

export async function setFeaturedBrands(q: Queryable, slugs: string[]) {
  await q.query(`insert into editorial_settings (key, value, updated_at) values ('featured_brands',$1,now())
    on conflict (key) do update set value=excluded.value, updated_at=now()`, [JSON.stringify(slugs)]);
}
