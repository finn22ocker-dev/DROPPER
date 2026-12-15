import type { Queryable } from '../client';

export type Availability = 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown';

/** Quellunabhängiges Produkt inkl. Shop-Angebot – Ergebnis jedes Feed-Adapters und des CSV-Imports. */
export interface NormalizedItem {
  externalRef: string;
  brandSlug: string;
  slug: string;
  name: string;
  category: string;
  sourceCategory: string | null;
  color: string | null;
  colorFamily: string | null;
  description: string | null;
  releasedAt: string | null;
  images: { url: string; alt: string | null }[];
  variants: { size: string | null; color: string | null; sku: string | null; available: boolean | null; priceCents: number | null }[];
  offer: {
    url: string;
    currency: string;
    priceCents: number | null;
    compareAtCents: number | null;
    compareAtBasis: string | null;
    availability: Availability;
  };
}

export interface ShopRef { slug: string; name: string; url: string; country?: string | null; brandSlug?: string | null }

export interface UpsertStats { inserted: number; updated: number; offersUpserted: number; variants: number; images: number; markedUnknown: number }

export async function ensureShop(q: Queryable, shop: ShopRef): Promise<string> {
  const r = await q.query(
    `insert into shops (slug, name, url, country, brand_id)
     values ($1,$2,$3,$4,(select id from brands where slug=$5))
     on conflict (slug) do update set name=excluded.name, url=excluded.url, country=excluded.country, brand_id=excluded.brand_id
     returning id`,
    [shop.slug, shop.name, shop.url, shop.country ?? null, shop.brandSlug ?? null],
  );
  return r.rows[0].id;
}

/**
 * Upsert über (source_id, external_ref): wiederholte Importe aktualisieren vorhandene Datensätze.
 * Produkte derselben Quelle, die nicht mehr geliefert werden, erhalten Verfügbarkeit "unknown".
 */
export async function upsertItems(
  q: Queryable,
  opts: { sourceId: string; shopId: string; checkedAt: Date; status?: 'published' | 'pending_review'; fullSnapshot?: boolean },
  items: NormalizedItem[],
): Promise<UpsertStats> {
  const stats: UpsertStats = { inserted: 0, updated: 0, offersUpserted: 0, variants: 0, images: 0, markedUnknown: 0 };
  const seenOfferIds: string[] = [];
  for (const it of items) {
    const brand = await q.query('select id from brands where slug=$1', [it.brandSlug]);
    if (!brand.rows[0]) throw new Error(`Unbekannte Marke ${it.brandSlug}`);
    const brandId = brand.rows[0].id;
    const p = await q.query(
      `insert into products (brand_id, slug, name, category, source_category, color, color_family, description, source_id, external_ref, released_at, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       on conflict (source_id, external_ref) do update set name=excluded.name, category=excluded.category,
         source_category=excluded.source_category, color=excluded.color, color_family=excluded.color_family,
         description=coalesce(excluded.description, products.description), released_at=coalesce(products.released_at, excluded.released_at)
       returning id, (xmax = 0) as inserted`,
      [brandId, it.slug, it.name, it.category, it.sourceCategory, it.color, it.colorFamily, it.description, opts.sourceId,
        it.externalRef, it.releasedAt, opts.status ?? 'published'],
    );
    const productId: string = p.rows[0].id;
    if (p.rows[0].inserted) stats.inserted++; else stats.updated++;

    for (const [i, img] of it.images.entries()) {
      await q.query(
        `insert into product_images (product_id, url, alt, position) values ($1,$2,$3,$4)
         on conflict (product_id, url) do update set alt=excluded.alt, position=excluded.position`,
        [productId, img.url, img.alt, i],
      );
      stats.images++;
    }

    const o = await q.query(
      `insert into offers (product_id, shop_id, url, currency, price_cents, compare_at_cents, compare_at_basis, availability, source_id, last_checked_at, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       on conflict (product_id, shop_id) do update set url=excluded.url, currency=excluded.currency, price_cents=excluded.price_cents,
         compare_at_cents=excluded.compare_at_cents, compare_at_basis=excluded.compare_at_basis, availability=excluded.availability,
         source_id=excluded.source_id, last_checked_at=excluded.last_checked_at
       returning id`,
      [productId, opts.shopId, it.offer.url, it.offer.currency, it.offer.priceCents, it.offer.compareAtCents, it.offer.compareAtBasis,
        it.offer.availability, opts.sourceId, opts.checkedAt, opts.status ?? 'published'],
    );
    const offerId: string = o.rows[0].id;
    seenOfferIds.push(offerId);
    stats.offersUpserted++;

    for (const [i, v] of it.variants.entries()) {
      const vr = await q.query(
        `insert into product_variants (product_id, size, color, sku, position) values ($1,$2,$3,$4,$5)
         on conflict (product_id, size, color) do update set sku=excluded.sku, position=excluded.position
         returning id`,
        [productId, v.size, v.color, v.sku, i],
      );
      await q.query(
        `insert into offer_sizes (offer_id, variant_id, available, price_cents) values ($1,$2,$3,$4)
         on conflict (offer_id, variant_id) do update set available=excluded.available, price_cents=excluded.price_cents`,
        [offerId, vr.rows[0].id, v.available, v.priceCents],
      );
      stats.variants++;
    }
  }
  if (opts.fullSnapshot) {
    const r = await q.query(
      `update offers set availability='unknown' where source_id=$1 and shop_id=$2 and not (id = any($3::uuid[])) and availability <> 'unknown'`,
      [opts.sourceId, opts.shopId, seenOfferIds],
    );
    stats.markedUnknown = r.rowCount ?? 0;
  }
  return stats;
}

export async function ensureSource(
  q: Queryable,
  s: { slug: string; kind: string; name: string; adapter?: string; config?: unknown; permission_note?: string; schedule_minutes?: number | null; stale_after_hours?: number },
): Promise<string> {
  const r = await q.query(
    `insert into sources (slug, kind, name, adapter, config, permission_note, schedule_minutes, stale_after_hours)
     values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,48))
     on conflict (slug) do update set name=excluded.name, adapter=excluded.adapter, config=excluded.config,
       permission_note=excluded.permission_note, schedule_minutes=excluded.schedule_minutes, stale_after_hours=excluded.stale_after_hours
     returning id`,
    [s.slug, s.kind, s.name, s.adapter ?? null, JSON.stringify(s.config ?? {}), s.permission_note ?? null, s.schedule_minutes ?? null, s.stale_after_hours ?? null],
  );
  return r.rows[0].id;
}
