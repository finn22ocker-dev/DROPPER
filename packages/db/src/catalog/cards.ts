import type { ProductCard } from '@dropindex/shared';

/** SQL-Bausteine für Produktkarten: günstigstes veröffentlichtes Angebot (verfügbar bevorzugt) + erstes Bild. */
export const BEST_OFFER_CTE = `
  best as (
    select distinct on (o.product_id) o.product_id, o.id as offer_id, o.price_cents, o.compare_at_cents, o.availability,
      o.last_checked_at, d.discount_pct
    from offers o join offer_discounts d on d.offer_id = o.id
    where o.status = 'published'
    order by o.product_id, (o.availability = 'in_stock') desc, o.price_cents asc nulls last
  )`;

export const CARD_COLUMNS = `
  p.id, p.slug, p.name, p.category, p.color_family, p.created_at, p.released_at,
  b.slug as brand_slug, b.name as brand_name,
  best.offer_id, best.price_cents, best.compare_at_cents, best.discount_pct, coalesce(best.availability, 'unknown') as availability,
  best.last_checked_at,
  (select i.url from product_images i where i.product_id = p.id order by i.position limit 1) as image,
  (select count(*) from offers o2 where o2.product_id = p.id and o2.status = 'published')::int as offer_count`;

export function toCard(r: Record<string, any>): ProductCard {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: { slug: r.brand_slug, name: r.brand_name },
    category: r.category,
    color_family: r.color_family,
    image: r.image ?? null,
    price_cents: r.price_cents ?? null,
    compare_at_cents: r.discount_pct != null ? r.compare_at_cents : null,
    discount_pct: r.discount_pct ?? null,
    availability: r.availability,
    offer_count: r.offer_count ?? 0,
    last_checked_at: r.last_checked_at ? new Date(r.last_checked_at).toISOString() : null,
  };
}
