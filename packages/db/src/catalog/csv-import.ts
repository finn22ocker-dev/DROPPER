import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { inferCategory, inferColor, normalizeSize, normKey, CATEGORIES } from '@dropindex/shared';
import type pg from 'pg';
import { tx } from '../client';
import { ensureShop, ensureSource, upsertItems, type NormalizedItem } from './upsert';

/** Spalten der CSV-Vorlage (siehe data/templates/products-template.csv). */
export const CSV_COLUMNS = [
  'brand_slug', 'external_ref', 'product_name', 'category', 'color', 'product_url', 'shop_slug', 'shop_name', 'shop_url',
  'price_eur', 'compare_at_eur', 'compare_at_basis', 'availability', 'sizes', 'image_url', 'description', 'released_at',
] as const;

const euro = z.string().trim().optional().transform((v, ctx) => {
  if (!v) return null;
  const n = Number(v.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) { ctx.addIssue({ code: 'custom', message: `Ungültiger Betrag "${v}"` }); return z.NEVER; }
  return Math.round(n * 100);
});
const https = (msg: string) => z.string().trim().url(msg).refine((u) => u.startsWith('https://'), 'Nur https-URLs');

export const CsvRowSchema = z.object({
  brand_slug: z.string().trim().min(1, 'brand_slug fehlt'),
  external_ref: z.string().trim().min(1, 'external_ref fehlt').max(200),
  product_name: z.string().trim().min(2, 'product_name fehlt').max(200),
  category: z.string().trim().optional(),
  color: z.string().trim().optional(),
  product_url: https('product_url ungültig'),
  shop_slug: z.string().trim().regex(/^[a-z0-9-]+$/, 'shop_slug ungültig'),
  shop_name: z.string().trim().min(1, 'shop_name fehlt'),
  shop_url: https('shop_url ungültig'),
  price_eur: euro,
  compare_at_eur: euro,
  compare_at_basis: z.string().trim().optional().transform((v) => v || null),
  availability: z.enum(['in_stock', 'out_of_stock', 'preorder', 'unknown', '']).optional().transform((v) => (v || 'unknown') as 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown'),
  sizes: z.string().trim().optional(),
  image_url: z.union([https('image_url ungültig'), z.literal('')]).optional(),
  description: z.string().trim().max(2000).optional(),
  released_at: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'released_at: YYYY-MM-DD'), z.literal('')]).optional(),
}).superRefine((r, ctx) => {
  if (r.compare_at_eur !== null && !r.compare_at_basis)
    ctx.addIssue({ code: 'custom', message: 'Vergleichspreis ohne Quelle (compare_at_basis) – Rabatt wäre nicht nachvollziehbar', path: ['compare_at_basis'] });
  if (r.compare_at_eur !== null && r.price_eur !== null && r.compare_at_eur <= r.price_eur)
    ctx.addIssue({ code: 'custom', message: 'Vergleichspreis muss über dem Preis liegen', path: ['compare_at_eur'] });
  if (r.category && !CATEGORIES.some((c) => c.key === r.category))
    ctx.addIssue({ code: 'custom', message: `Unbekannte Kategorie "${r.category}"`, path: ['category'] });
});

export interface CsvRowReport {
  line: number;
  external_ref?: string;
  status: 'new' | 'update' | 'duplicate' | 'error';
  messages: string[];
}
export interface CsvReport {
  runId?: string;
  dryRun: boolean;
  totals: { rows: number; new: number; update: number; duplicate: number; error: number };
  rows: CsvRowReport[];
}

/** sizes: "S:1|M:0|L" (1=verfügbar, 0=ausverkauft, ohne Angabe=unbekannt). */
function parseSizes(s: string | undefined) {
  if (!s) return [];
  return s.split('|').map((part) => {
    const [size, flag] = part.split(':').map((x) => x.trim());
    return { size: normalizeSize(size ?? ''), available: flag === undefined || flag === '' ? null : flag === '1' };
  }).filter((x) => x.size);
}

/**
 * CSV-Import mit Vorschau (dryRun), Zeilenvalidierung, Dublettenerkennung (in Datei und gegen DB) und Fehlerbericht.
 * Wiederholte Importe derselben Datei aktualisieren nur (Schlüssel: Quelle + external_ref).
 */
export async function importProductsCsv(
  db: pg.Pool,
  csvText: string,
  opts: { sourceSlug: string; sourceName?: string; dryRun: boolean; actorId?: string | null; status?: 'published' | 'pending_review' },
): Promise<CsvReport> {
  let records: Record<string, string>[];
  try {
    records = parse(csvText, { columns: true, skip_empty_lines: true, trim: true, bom: true });
  } catch (e) {
    return { dryRun: opts.dryRun, totals: { rows: 0, new: 0, update: 0, duplicate: 0, error: 1 }, rows: [{ line: 0, status: 'error', messages: [`CSV nicht lesbar: ${(e as Error).message}`] }] };
  }
  const missing = CSV_COLUMNS.filter((c) => !['category', 'color', 'compare_at_eur', 'compare_at_basis', 'sizes', 'image_url', 'description', 'released_at', 'availability', 'price_eur'].includes(c))
    .filter((c) => records.length && !(c in records[0]!));
  if (missing.length) {
    return { dryRun: opts.dryRun, totals: { rows: records.length, new: 0, update: 0, duplicate: 0, error: records.length }, rows: [{ line: 1, status: 'error', messages: [`Fehlende Spalten: ${missing.join(', ')}`] }] };
  }

  const brands = new Map((await db.query('select slug, id from brands')).rows.map((r) => [r.slug as string, r.id as string]));
  const sourceRow = (await db.query('select id from sources where slug=$1', [opts.sourceSlug])).rows[0];
  const existing = new Set<string>(sourceRow
    ? (await db.query('select external_ref from products where source_id=$1', [sourceRow.id])).rows.map((r) => r.external_ref)
    : []);

  const report: CsvRowReport[] = [];
  const seenRefs = new Map<string, number>();
  const seenNames = new Map<string, number>();
  const valid: { line: number; item: NormalizedItem; shop: { slug: string; name: string; url: string } }[] = [];

  records.forEach((rec, i) => {
    const line = i + 2;
    const r = CsvRowSchema.safeParse(rec);
    if (!r.success) {
      report.push({ line, external_ref: rec.external_ref, status: 'error', messages: r.error.issues.map((x) => `${x.path.join('.') || 'Zeile'}: ${x.message}`) });
      return;
    }
    const row = r.data;
    const msgs: string[] = [];
    if (!brands.has(row.brand_slug)) {
      report.push({ line, external_ref: row.external_ref, status: 'error', messages: [`Marke "${row.brand_slug}" nicht im Katalog`] });
      return;
    }
    const nameKey = `${row.brand_slug}|${normKey(row.product_name)}|${normKey(row.color ?? '')}|${row.shop_slug}`;
    if (seenRefs.has(row.external_ref)) {
      report.push({ line, external_ref: row.external_ref, status: 'duplicate', messages: [`external_ref bereits in Zeile ${seenRefs.get(row.external_ref)}`] });
      return;
    }
    if (seenNames.has(nameKey)) {
      report.push({ line, external_ref: row.external_ref, status: 'duplicate', messages: [`Gleiches Produkt (Marke, Name, Farbe, Shop) wie Zeile ${seenNames.get(nameKey)}`] });
      return;
    }
    seenRefs.set(row.external_ref, line);
    seenNames.set(nameKey, line);
    if (row.price_eur === null) msgs.push('Preis unbekannt – wird als unbekannt gespeichert');
    const inferred = inferColor(row.color || row.product_name);
    const sizes = parseSizes(row.sizes);
    const item: NormalizedItem = {
      externalRef: row.external_ref,
      brandSlug: row.brand_slug,
      slug: `${row.brand_slug}-${normKey(row.external_ref).slice(0, 60) || i}`,
      name: row.product_name,
      category: row.category || inferCategory(null, row.product_name),
      sourceCategory: row.category || null,
      color: row.color || inferred.color,
      colorFamily: inferred.family,
      description: row.description || null,
      releasedAt: row.released_at || null,
      images: row.image_url ? [{ url: row.image_url, alt: row.product_name }] : [],
      variants: sizes.map((s) => ({ size: s.size, color: row.color || null, sku: null, available: s.available, priceCents: row.price_eur })),
      offer: {
        url: row.product_url, currency: 'EUR', priceCents: row.price_eur, compareAtCents: row.compare_at_eur,
        compareAtBasis: row.compare_at_basis, availability: row.availability,
      },
    };
    valid.push({ line, item, shop: { slug: row.shop_slug, name: row.shop_name, url: row.shop_url } });
    report.push({ line, external_ref: row.external_ref, status: existing.has(row.external_ref) ? 'update' : 'new', messages: msgs });
  });

  const totals = {
    rows: records.length,
    new: report.filter((r) => r.status === 'new').length,
    update: report.filter((r) => r.status === 'update').length,
    duplicate: report.filter((r) => r.status === 'duplicate').length,
    error: report.filter((r) => r.status === 'error').length,
  };
  report.sort((a, b) => a.line - b.line);
  if (opts.dryRun) {
    return { dryRun: true, totals, rows: report };
  }

  const runId = await tx(async (c) => {
    const sourceId = await ensureSource(c, { slug: opts.sourceSlug, kind: 'csv', name: opts.sourceName ?? opts.sourceSlug });
    const run = await c.query(`insert into import_runs (source_id, kind, triggered_by) values ($1,'csv',$2) returning id`, [sourceId, opts.actorId ?? null]);
    const byShop = new Map<string, { shop: { slug: string; name: string; url: string }; items: NormalizedItem[] }>();
    for (const v of valid) {
      const g = byShop.get(v.shop.slug) ?? { shop: v.shop, items: [] };
      g.items.push(v.item);
      byShop.set(v.shop.slug, g);
    }
    const now = new Date();
    for (const g of byShop.values()) {
      const shopId = await ensureShop(c, g.shop);
      await upsertItems(c, { sourceId, shopId, checkedAt: now, status: opts.status ?? 'published' }, g.items);
    }
    await c.query(`update import_runs set status=$2, finished_at=now(), stats=$3, errors=$4 where id=$1`, [
      run.rows[0].id, totals.error || totals.duplicate ? 'partial' : 'success', JSON.stringify(totals),
      JSON.stringify(report.filter((r) => r.status === 'error' || r.status === 'duplicate')),
    ]);
    await c.query('update sources set last_run_at=now(), last_success_at=now(), last_error=null where id=$1', [sourceId]);
    return run.rows[0].id as string;
  }, db);
  return { runId, dryRun: false, totals, rows: report };
}
