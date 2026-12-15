import { z } from 'zod';
import { inferCategory, inferColor, normalizeSize } from '@dropindex/shared';
import type { NormalizedItem } from '../catalog/upsert';
import type { FeedAdapter, FeedResult } from './types';

/**
 * Adapter für den öffentlichen Shopify-Endpunkt /products.json eines Brand-Shops.
 * Nutzung nur für Shops, deren Betreiber dem zugestimmt haben bzw. deren Nutzungsbedingungen das erlauben
 * (sources.permission_note dokumentiert die Grundlage).
 */
export const ShopifyConfigSchema = z.object({
  shopUrl: z.string().url().refine((u) => u.startsWith('https://')),
  brandSlug: z.string(),
  shopSlug: z.string(),
  shopName: z.string(),
  country: z.string().length(2).optional(),
  currency: z.string().length(3).default('EUR'),
  maxPages: z.number().int().positive().max(50).default(10),
});
export type ShopifyConfig = z.infer<typeof ShopifyConfigSchema>;

const VariantSchema = z.object({
  title: z.string().optional(),
  option1: z.string().nullable().optional(),
  price: z.union([z.string(), z.number()]).nullable().optional(),
  compare_at_price: z.union([z.string(), z.number()]).nullable().optional(),
  available: z.boolean().nullable().optional(),
  sku: z.string().nullable().optional(),
});
const ProductSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  title: z.string(),
  handle: z.string(),
  body_html: z.string().nullable().optional(),
  product_type: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  published_at: z.string().nullable().optional(),
  variants: z.array(VariantSchema).default([]),
  images: z.array(z.object({ src: z.string().url(), alt: z.string().nullable().optional() })).default([]),
});
export const ShopifyDocSchema = z.object({ products: z.array(ProductSchema) });

const cents = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v) * 100);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const stripHtml = (h: string | null | undefined) => (h ? h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() || null : null);

export const COMPARE_AT_BASIS = 'Streichpreis des Shops (compare_at_price im offiziellen Shopify-Feed)';

export function normalizeShopifyProducts(doc: unknown, cfg: ShopifyConfig): { items: NormalizedItem[]; warnings: string[] } {
  const parsed = ShopifyDocSchema.parse(doc);
  const warnings: string[] = [];
  const items: NormalizedItem[] = [];
  const base = cfg.shopUrl.replace(/\/$/, '');
  for (const p of parsed.products) {
    const variants = p.variants.map((v) => ({
      size: v.option1 ?? v.title ?? null,
      price: cents(v.price),
      compare: cents(v.compare_at_price),
      available: v.available ?? null,
      sku: v.sku ?? null,
    }));
    if (!variants.length) warnings.push(`${p.handle}: keine Varianten`);
    const priced = variants.filter((v) => v.price !== null);
    const cheapest = priced.sort((a, b) => a.price! - b.price!)[0];
    const priceCents = cheapest?.price ?? null;
    const compareAtCents = cheapest && cheapest.compare !== null && cheapest.compare > cheapest.price! ? cheapest.compare : null;
    const anyKnown = variants.some((v) => v.available !== null);
    const availability = !anyKnown ? 'unknown' : variants.some((v) => v.available) ? 'in_stock' : 'out_of_stock';
    const { color, family } = inferColor(p.title);
    items.push({
      externalRef: p.handle,
      brandSlug: cfg.brandSlug,
      slug: `${cfg.brandSlug}-${p.handle}`.slice(0, 120),
      name: p.title.replace(/\s+/g, ' ').trim(),
      category: inferCategory(p.product_type, p.title),
      sourceCategory: p.product_type ?? null,
      color,
      colorFamily: family,
      description: stripHtml(p.body_html),
      releasedAt: p.published_at ?? p.created_at ?? null,
      images: p.images.slice(0, 6).map((i) => ({ url: i.src, alt: i.alt ?? p.title })),
      variants: variants.map((v) => ({
        size: v.size ? normalizeSize(v.size) : null, color, sku: v.sku, available: v.available, priceCents: v.price,
      })),
      offer: {
        url: `${base}/products/${p.handle}`,
        currency: cfg.currency,
        priceCents,
        compareAtCents,
        compareAtBasis: compareAtCents !== null ? COMPARE_AT_BASIS : null,
        availability,
      },
    });
  }
  return { items, warnings };
}

export const shopifyAdapter: FeedAdapter<ShopifyConfig> = {
  name: 'shopify_products_json',
  parseConfig: (raw) => ShopifyConfigSchema.parse(raw),
  async fetch(cfg, ctx): Promise<FeedResult> {
    const all: unknown[] = [];
    let complete = false;
    for (let page = 1; page <= cfg.maxPages; page++) {
      const url = `${cfg.shopUrl.replace(/\/$/, '')}/products.json?limit=250&page=${page}`;
      const res = await ctx.fetch(url, { headers: { accept: 'application/json', 'user-agent': 'DROPINDEX-catalog-bot/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} bei ${url}`);
      const json = ShopifyDocSchema.parse(await res.json());
      all.push(...json.products);
      if (json.products.length < 250) { complete = true; break; }
    }
    const { items, warnings } = normalizeShopifyProducts({ products: all }, cfg);
    if (!complete) warnings.push(`Seitenlimit (${cfg.maxPages}) erreicht – Katalog evtl. unvollständig`);
    return {
      shop: { slug: cfg.shopSlug, name: cfg.shopName, url: cfg.shopUrl, country: cfg.country ?? null, brandSlug: cfg.brandSlug },
      items, complete, fetchedAt: ctx.now, warnings,
    };
  },
};
