import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBrands, checkBrandsInDb } from '../src/catalog/brands';
import { DATA_DIR } from '../src/seed';
import { db } from './helpers';

describe('Markenkatalog', () => {
  it('prüft die echte Markenliste ehrlich: Pflichtmarken vorhanden, „vollständig“ erst ab 200 verifizierten', async () => {
    const csv = await readFile(path.join(DATA_DIR, 'brands.csv'), 'utf8');
    const aliases = await readFile(path.join(DATA_DIR, 'brand_aliases.csv'), 'utf8');
    const r = checkBrands(csv, aliases);
    expect(r.total).toBeGreaterThanOrEqual(200);
    expect(r.issues.filter((i) => !/ausstehend|pending/i.test(i.message))).toEqual([]);
    expect(r.missingRequired).toEqual([]);
    expect(r.complete).toBe(r.verified >= 200);
  });

  it('erkennt Duplikate, Händler und fehlende Prüfdaten', () => {
    const header = 'slug,name,country,segment,official_url,official_channel,instagram_url,source_url,verified_at,verification_status,verification_note';
    const rows = [
      'nofs,NOFS,GB,independent,https://www.instagram.com/noneofus/,instagram,,https://www.instagram.com/noneofus/,2026-12-15,verified,',
      'nofs,NOFS Zwei,GB,independent,https://example.org,website,,https://example.org,2026-12-15,verified,',
      'zalando,Zalando,DE,streetwear,https://www.zalando.de,website,,https://www.zalando.de,2026-12-15,verified,',
      'ohne-datum,Ohne Datum,DE,streetwear,https://ohne-datum.example,website,,https://ohne-datum.example,,verified,',
    ];
    const r = checkBrands([header, ...rows].join('\n'));
    const msgs = r.issues.map((i) => i.message).join(' | ');
    expect(msgs).toMatch(/Doppelter Slug/);
    expect(msgs).toMatch(/Händler/);
    expect(msgs).toMatch(/Prüfdatum/);
    expect(r.complete).toBe(false);
  });

  it('NOFS und 6PM sind veröffentlicht, verifiziert und mit Quelle hinterlegt', async () => {
    const r = await db().query(`select slug, official_url, official_channel, source_url, verified_at from brands where slug in ('nofs','6pm') and verification_status='verified' and status='published' order by slug`);
    expect(r.rows.map((x) => x.slug)).toEqual(['6pm', 'nofs']);
    for (const b of r.rows) { expect(b.source_url).toMatch(/^https:\/\//); expect(b.verified_at).toBeTruthy(); }
    const inDb = await checkBrandsInDb(db());
    expect([...inDb.requiredPresent].sort()).toEqual(['6pm', 'nofs']);
  });

  it('erfindet keine Preise: Releases ohne bekannte Preise bleiben leer, Rabatte nur mit Vergleichsquelle', async () => {
    const rel = await db().query(`select count(*)::int as n from releases where retail_price_cents is not null`);
    expect(rel.rows[0].n).toBe(0);
    const bad = await db().query(`select count(*)::int as n from offer_discounts d join offers o on o.id=d.offer_id where d.discount_pct is not null and (o.compare_at_basis is null or o.compare_at_cents <= o.price_cents)`);
    expect(bad.rows[0].n).toBe(0);
  });
});
