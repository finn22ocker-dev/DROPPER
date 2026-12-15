import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { normKey } from '@dropindex/shared';
import type { Queryable } from '../client';

export const REQUIRED_BRANDS = ['nofs', '6pm'] as const;
export const MIN_BRANDS = 200;

/** Händler und Marktplätze zählen nicht als Marke. */
const RETAILER_KEYS = new Set(
  ['zalando', 'snipes', 'aboutyou', 'asos', 'footlocker', 'endclothing', 'end', 'ssense', 'farfetch', 'mytheresa', 'stockx', 'goat',
    'solebox', 'overkill', 'afewstore', 'sneakersnstuff', 'size', 'jdsports', 'highsnobiety', 'hbx', 'doverstreetmarket', 'slamjam'].map(normKey),
);

export const BrandRowSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Slug nur a-z, 0-9 und Bindestriche'),
  name: z.string().trim().min(1, 'Name fehlt'),
  country: z.string().regex(/^[A-Z]{2}$/).or(z.literal('')).transform((v) => v || null),
  segment: z.enum(['independent', 'streetwear', 'sneaker', 'sportswear', 'designer', 'skate', 'outdoor']),
  official_url: z.string().url().refine((u) => u.startsWith('https://'), 'Offizielle URL muss https sein'),
  official_channel: z.enum(['website', 'instagram', 'tiktok', 'other']).default('website'),
  instagram_url: z.string().url().or(z.literal('')).transform((v) => v || null),
  source_url: z.string().url('Quellen-URL fehlt oder ist ungültig'),
  verified_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).transform((v) => v || null),
  verification_status: z.enum(['verified', 'pending', 'failed']),
  verification_note: z.string().optional().transform((v) => v || null),
});
export type BrandRow = z.output<typeof BrandRowSchema>;

export interface BrandIssue { line: number; slug?: string; message: string }

export interface BrandCheckResult {
  total: number;
  structurallyValid: number;
  verified: number;
  pending: number;
  failed: number;
  missingRequired: string[];
  issues: BrandIssue[];
  complete: boolean;
  rows: BrandRow[];
}

function host(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}

/** Prüft die Markenliste: Pflichtfelder, Eindeutigkeit (Slug, Name, Domain, Alias), Händler, Prüfdatum. */
export function checkBrands(csvText: string, aliasCsv?: string): BrandCheckResult {
  const records = parse(csvText, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, string>[];
  const issues: BrandIssue[] = [];
  const rows: BrandRow[] = [];
  const slugs = new Map<string, number>();
  const names = new Map<string, number>();
  const domains = new Map<string, number>();

  records.forEach((rec, i) => {
    const line = i + 2;
    const r = BrandRowSchema.safeParse(rec);
    if (!r.success) {
      issues.push({ line, slug: rec.slug, message: r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
      return;
    }
    const b = r.data;
    const nk = normKey(b.name);
    if (RETAILER_KEYS.has(nk) || RETAILER_KEYS.has(normKey(host(b.official_url).split('.')[0] ?? ''))) {
      issues.push({ line, slug: b.slug, message: 'Händler/Marktplatz – zählt nicht als Marke' });
      return;
    }
    if (slugs.has(b.slug)) { issues.push({ line, slug: b.slug, message: `Doppelter Slug (Zeile ${slugs.get(b.slug)})` }); return; }
    if (names.has(nk)) { issues.push({ line, slug: b.slug, message: `Namensvariante/Dublette von Zeile ${names.get(nk)}` }); return; }
    const d = b.official_channel === 'website' ? host(b.official_url) : b.official_url.toLowerCase();
    if (domains.has(d)) { issues.push({ line, slug: b.slug, message: `Gleicher offizieller Auftritt wie Zeile ${domains.get(d)}` }); return; }
    if (b.verification_status === 'verified' && !b.verified_at) {
      issues.push({ line, slug: b.slug, message: 'Status „verified“ ohne Prüfdatum' }); return;
    }
    slugs.set(b.slug, line); names.set(nk, line); domains.set(d, line);
    rows.push(b);
  });

  if (aliasCsv) {
    const aliasRecs = parse(aliasCsv, { columns: true, skip_empty_lines: true, trim: true }) as { brand_slug: string; alias: string }[];
    const owner = new Map<string, string>();
    for (const b of rows) owner.set(normKey(b.name), b.slug);
    aliasRecs.forEach((a, i) => {
      const k = normKey(a.alias);
      if (!slugs.has(a.brand_slug)) issues.push({ line: i + 2, message: `Alias „${a.alias}“ verweist auf unbekannte Marke ${a.brand_slug}` });
      else if (owner.has(k) && owner.get(k) !== a.brand_slug) issues.push({ line: i + 2, message: `Alias „${a.alias}“ kollidiert mit ${owner.get(k)}` });
      else owner.set(k, a.brand_slug);
    });
  }

  const verified = rows.filter((r) => r.verification_status === 'verified' && r.verified_at).length;
  const missingRequired = REQUIRED_BRANDS.filter((s) => !rows.some((r) => r.slug === s && r.verification_status === 'verified'));
  return {
    total: records.length,
    structurallyValid: rows.length,
    verified,
    pending: rows.filter((r) => r.verification_status === 'pending').length,
    failed: rows.filter((r) => r.verification_status === 'failed').length,
    missingRequired,
    issues,
    complete: verified >= MIN_BRANDS && missingRequired.length === 0,
    rows,
  };
}

export async function loadBrandFiles(dataDir: string) {
  const [brands, aliases] = await Promise.all([
    readFile(`${dataDir}/brands.csv`, 'utf8'),
    readFile(`${dataDir}/brand_aliases.csv`, 'utf8'),
  ]);
  return { brands, aliases };
}

/** Upsert aller gültigen Marken und Aliasse. Wiederholbar; ändert vorhandene Datensätze. */
export async function upsertBrands(q: Queryable, rows: BrandRow[], aliasCsv: string, sourceId: string) {
  let inserted = 0, updated = 0;
  for (const b of rows) {
    const r = await q.query(
      `insert into brands (slug, name, country, segment, official_url, official_channel, instagram_url, source_url,
                           verified_at, verification_status, verification_note, source_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       on conflict (slug) do update set name=excluded.name, country=excluded.country, segment=excluded.segment,
         official_url=excluded.official_url, official_channel=excluded.official_channel, instagram_url=excluded.instagram_url,
         source_url=excluded.source_url,
         verified_at=coalesce(excluded.verified_at, brands.verified_at),
         verification_status=case when excluded.verified_at is null and brands.verified_at is not null
                                  then brands.verification_status else excluded.verification_status end,
         verification_note=coalesce(excluded.verification_note, brands.verification_note),
         source_id=excluded.source_id
       returning (xmax = 0) as inserted, id`,
      [b.slug, b.name, b.country, b.segment, b.official_url, b.official_channel, b.instagram_url, b.source_url,
        b.verified_at, b.verification_status, b.verification_note, sourceId],
    );
    if (r.rows[0].inserted) inserted++; else updated++;
    await q.query(`insert into brand_aliases (brand_id, alias) values ($1,$2) on conflict (alias_key) do nothing`, [r.rows[0].id, b.name]);
  }
  const aliasRecs = parse(aliasCsv, { columns: true, skip_empty_lines: true, trim: true }) as { brand_slug: string; alias: string }[];
  for (const a of aliasRecs) {
    await q.query(
      `insert into brand_aliases (brand_id, alias) select id, $2 from brands where slug = $1 on conflict (alias_key) do nothing`,
      [a.brand_slug, a.alias],
    );
  }
  return { inserted, updated, aliases: aliasRecs.length };
}

/** Katalogprüfung gegen die Datenbank (was tatsächlich öffentlich ist). */
export async function checkBrandsInDb(q: Queryable) {
  const r = await q.query(`
    select count(*)::int as total,
      count(*) filter (where verification_status='verified' and verified_at is not null and status='published')::int as verified,
      count(*) filter (where status='published')::int as published,
      array_agg(slug) filter (where slug in ('nofs','6pm') and status='published' and verification_status='verified') as required
    from brands`);
  const row = r.rows[0];
  const required: string[] = row.required ?? [];
  return {
    total: row.total as number,
    published: row.published as number,
    verified: row.verified as number,
    requiredPresent: REQUIRED_BRANDS.filter((s) => required.includes(s)),
    complete: row.verified >= MIN_BRANDS && REQUIRED_BRANDS.every((s) => required.includes(s)),
  };
}
