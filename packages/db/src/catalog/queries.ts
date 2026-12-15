import { isStale, sortSizes, type Brand, type BrandSummary, type ProductDetail, type Release } from '@dropindex/shared';
import type { Queryable } from '../client';
import { BEST_OFFER_CTE, CARD_COLUMNS, toCard } from './cards';

const RELEASE_COLUMNS = `r.id, r.slug, r.title, r.description, r.release_date, r.release_at, r.time_confirmed, r.status,
  r.retail_price_cents, r.image_url, r.source_url, r.editorial_pick, b.slug as brand_slug, b.name as brand_name,
  (select p.slug from products p where p.id = r.product_id) as product_slug`;

export function toRelease(r: Record<string, any>): Release {
  return {
    id: r.id, slug: r.slug, title: r.title, description: r.description,
    brand: { slug: r.brand_slug, name: r.brand_name },
    product_slug: r.product_slug ?? null,
    release_date: r.release_date,
    release_at: r.release_at ? new Date(r.release_at).toISOString() : null,
    time_confirmed: r.time_confirmed, status: r.status, retail_price_cents: r.retail_price_cents,
    image_url: r.image_url, source_url: r.source_url, editorial_pick: r.editorial_pick,
  };
}

export type ReleaseRange = 'today' | 'week' | 'upcoming' | 'all';

/**
 * Releases chronologisch. "today"/"week" beziehen sich auf die Zeitzone des Nutzers;
 * bei unbestätigter Uhrzeit zählt der Kalendertag aus der Quelle.
 */
export async function listReleases(q: Queryable, opts: { range?: ReleaseRange; tz?: string; brandId?: string; limit?: number; now?: Date } = {}) {
  const tz = opts.tz ?? 'Europe/Berlin';
  const now = opts.now ?? new Date();
  const params: unknown[] = [tz, now];
  // $2 (jetzt) wird immer typisiert referenziert, auch wenn kein Zeitfilter aktiv ist.
  const where = [`r.publish_status = 'published'`, `b.status = 'published'`, `$2::timestamptz is not null`];
  const localDay = `(case when r.time_confirmed then (r.release_at at time zone $1)::date else r.release_date end)`;
  const today = `(($2::timestamptz) at time zone $1)::date`;
  if (opts.range === 'today') where.push(`${localDay} = ${today}`);
  if (opts.range === 'week') where.push(`${localDay} between date_trunc('week', ${today})::date and (date_trunc('week', ${today}) + interval '6 days')::date`);
  if (opts.range === 'upcoming') where.push(`${localDay} >= ${today}`);
  if (opts.brandId) { params.push(opts.brandId); where.push(`r.brand_id = $${params.length}`); }
  const r = await q.query(
    `select ${RELEASE_COLUMNS}, ${localDay} as local_day from releases r join brands b on b.id = r.brand_id
     where ${where.join(' and ')} order by ${localDay}, r.release_at nulls last, r.title limit ${opts.limit ?? 200}`, params);
  return r.rows.map(toRelease);
}

export async function getRelease(q: Queryable, slug: string) {
  const r = await q.query(`select ${RELEASE_COLUMNS} from releases r join brands b on b.id=r.brand_id
    where r.slug=$1 and r.publish_status='published'`, [slug]);
  return r.rows[0] ? toRelease(r.rows[0]) : null;
}

export async function getHome(q: Queryable, tz = 'Europe/Berlin', now = new Date()) {
  const [editorial, week, upcoming, fresh, deals, featured] = await Promise.all([
    q.query(`select ${RELEASE_COLUMNS} from releases r join brands b on b.id=r.brand_id
      where r.editorial_pick and r.publish_status='published'
      order by (r.release_date >= ($2::timestamptz at time zone $1)::date) desc, r.release_date limit 1`, [tz, now]),
    listReleases(q, { range: 'week', tz, now }),
    listReleases(q, { range: 'upcoming', tz, now, limit: 8 }),
    q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from products p join brands b on b.id=p.brand_id left join best on best.product_id=p.id
      where p.status='published' and b.status='published' order by p.released_at desc nulls last, p.created_at desc limit 12`),
    q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from products p join brands b on b.id=p.brand_id join best on best.product_id=p.id
      where p.status='published' and b.status='published' and best.discount_pct is not null and best.availability='in_stock'
      order by best.discount_pct desc limit 8`),
    q.query(`select b.id, b.slug, b.name, b.country, b.segment, b.logo_url
      from editorial_settings s, jsonb_array_elements_text(s.value) with ordinality as e(slug, ord)
      join brands b on b.slug = e.slug where s.key='featured_brands' and b.status='published' order by e.ord`),
  ]);
  return {
    editorial: editorial.rows[0] ? toRelease(editorial.rows[0]) : null,
    dropsThisWeek: week.length ? week : upcoming,
    dropsThisWeekIsFallback: !week.length,
    newInCatalog: fresh.rows.map(toCard),
    hotDeals: deals.rows.map(toCard),
    brands: featured.rows as BrandSummary[],
  };
}

export async function listBrands(q: Queryable): Promise<(BrandSummary & { product_count: number; verification_status: string })[]> {
  const r = await q.query(`select b.id, b.slug, b.name, b.country, b.segment, b.logo_url, b.verification_status,
      (select count(*) from products p where p.brand_id=b.id and p.status='published')::int as product_count
    from brands b where b.status='published' order by lower(b.name)`);
  return r.rows;
}

export async function getBrand(q: Queryable, slug: string, tz?: string): Promise<{ brand: Brand; releases: Release[]; products: ReturnType<typeof toCard>[] } | null> {
  const r = await q.query(`select b.*, (select array_agg(alias order by alias) from brand_aliases a where a.brand_id=b.id and a.alias <> b.name) as aliases,
      (select count(*) from products p where p.brand_id=b.id and p.status='published')::int as product_count,
      (select count(*) from brand_follows f where f.brand_id=b.id)::int as follower_count
    from brands b where b.slug=$1 and b.status='published'`, [slug]);
  const b = r.rows[0];
  if (!b) return null;
  const [releases, products] = await Promise.all([
    listReleases(q, { brandId: b.id, tz, range: 'all' }),
    q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from products p join brands b on b.id=p.brand_id left join best on best.product_id=p.id
      where p.brand_id=$1 and p.status='published' order by (best.availability='in_stock') desc, p.released_at desc nulls last limit 60`, [b.id]),
  ]);
  return {
    brand: {
      id: b.id, slug: b.slug, name: b.name, country: b.country, segment: b.segment, logo_url: b.logo_url, description: b.description,
      official_url: b.official_url, official_channel: b.official_channel, instagram_url: b.instagram_url, source_url: b.source_url,
      verified_at: b.verified_at, verification_status: b.verification_status, aliases: b.aliases ?? [],
      product_count: b.product_count, follower_count: b.follower_count,
    },
    releases,
    products: products.rows.map(toCard),
  };
}

export async function getProduct(q: Queryable, slug: string): Promise<ProductDetail | null> {
  const r = await q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS}, p.description, p.color, p.source_category, b.official_url
    from products p join brands b on b.id=p.brand_id left join best on best.product_id=p.id
    where p.slug=$1 and p.status='published' and b.status='published'`, [slug]);
  const row = r.rows[0];
  if (!row) return null;
  const [images, variants, offers, releases] = await Promise.all([
    q.query(`select url, alt from product_images where product_id=$1 order by position`, [row.id]),
    q.query(`select size, color from product_variants where product_id=$1 order by position`, [row.id]),
    q.query(`select o.*, d.discount_pct, s.slug as shop_slug, s.name as shop_name, s.url as shop_url, src.name as source_name,
        coalesce(src.stale_after_hours, 48) as stale_after_hours,
        coalesce((select json_agg(json_build_object('size', v.size, 'available', os.available) order by v.position)
          from offer_sizes os join product_variants v on v.id=os.variant_id where os.offer_id=o.id), '[]') as sizes
      from offers o join offer_discounts d on d.offer_id=o.id join shops s on s.id=o.shop_id left join sources src on src.id=o.source_id
      where o.product_id=$1 and o.status='published' order by (o.availability='in_stock') desc, o.price_cents nulls last`, [row.id]),
    q.query(`select ${RELEASE_COLUMNS} from releases r join brands b on b.id=r.brand_id where r.product_id=$1 and r.publish_status='published'`, [row.id]),
  ]);
  const card = toCard(row);
  return {
    ...card,
    description: row.description, color: row.color, source_category: row.source_category,
    brand: { slug: row.brand_slug, name: row.brand_name, official_url: row.official_url },
    images: images.rows,
    variants: variants.rows,
    offers: offers.rows.map((o) => ({
      id: o.id, shop: { slug: o.shop_slug, name: o.shop_name, url: o.shop_url }, url: o.url,
      price_cents: o.price_cents, compare_at_cents: o.discount_pct != null ? o.compare_at_cents : null,
      compare_at_basis: o.discount_pct != null ? o.compare_at_basis : null, discount_pct: o.discount_pct,
      currency: o.currency, availability: o.availability,
      last_checked_at: o.last_checked_at ? new Date(o.last_checked_at).toISOString() : null,
      stale: isStale(o.last_checked_at ? new Date(o.last_checked_at).toISOString() : null, o.stale_after_hours),
      sizes: (() => { const s = o.sizes as { size: string; available: boolean | null }[]; const order = sortSizes(s.map((x) => x.size)); return order.map((sz) => s.find((x) => x.size === sz)!); })(),
      source_name: o.source_name,
    })),
    releases: releases.rows.map(toRelease),
  };
}

/** Für Sitemap/SEO. */
export async function listSlugs(q: Queryable) {
  const [b, p, r] = await Promise.all([
    q.query(`select slug, updated_at from brands where status='published'`),
    q.query(`select slug, updated_at from products where status='published'`),
    q.query(`select slug, updated_at from releases where publish_status='published'`),
  ]);
  return { brands: b.rows, products: p.rows, releases: r.rows };
}
