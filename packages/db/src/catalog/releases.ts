import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import type { Queryable } from '../client';

export const ReleaseRowSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  brand_slug: z.string().min(1),
  title: z.string().min(2),
  release_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  release_at: z.string().optional().transform((v) => v || null),
  time_confirmed: z.enum(['true', 'false']).transform((v) => v === 'true'),
  status: z.enum(['announced', 'live', 'sold_out', 'postponed', 'cancelled']),
  retail_price_cents: z.string().optional().transform((v) => (v ? Number(v) : null)),
  source_url: z.string().url(),
  verified_at: z.string().optional().transform((v) => v || null),
  editorial_pick: z.enum(['true', 'false']).transform((v) => v === 'true'),
  description: z.string().optional().transform((v) => v || null),
}).refine((r) => !r.time_confirmed || r.release_at, 'Bestätigte Uhrzeit braucht release_at');

export async function upsertReleasesCsv(q: Queryable, csv: string, sourceId: string) {
  const recs = parse(csv, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, string>[];
  let n = 0;
  const errors: string[] = [];
  for (const [i, rec] of recs.entries()) {
    const r = ReleaseRowSchema.safeParse(rec);
    if (!r.success) { errors.push(`Zeile ${i + 2}: ${r.error.issues.map((x) => x.message).join('; ')}`); continue; }
    const v = r.data;
    const res = await q.query(
      `insert into releases (slug, brand_id, title, description, release_date, release_at, time_confirmed, status, retail_price_cents,
                             source_url, source_id, verified_at, editorial_pick)
       select $1, b.id, $3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13 from brands b where b.slug=$2
       on conflict (slug) do update set title=excluded.title, description=excluded.description, release_date=excluded.release_date,
         release_at=excluded.release_at, time_confirmed=excluded.time_confirmed, status=excluded.status,
         retail_price_cents=excluded.retail_price_cents, source_url=excluded.source_url, verified_at=excluded.verified_at,
         editorial_pick=excluded.editorial_pick`,
      [v.slug, v.brand_slug, v.title, v.description, v.release_date, v.release_at, v.time_confirmed, v.status, v.retail_price_cents,
        v.source_url, sourceId, v.verified_at, v.editorial_pick],
    );
    if (res.rowCount) n++; else errors.push(`Zeile ${i + 2}: Marke ${v.brand_slug} unbekannt`);
  }
  return { upserted: n, errors };
}
