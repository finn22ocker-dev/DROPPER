import { describe, expect, it } from 'vitest';
import { SearchParamsSchema, parseSearchParams, searchParamsToQueryString } from '@dropindex/shared';
import { resolveBrands, searchProducts, suggest } from '../src/catalog/search';
import { db } from './helpers';

const search = (raw: Record<string, unknown>) => searchProducts(db(), SearchParamsSchema.parse(raw));

describe('Suche', () => {
  it.each(['6PM', '6 pm', 'six pm', 'Six PM', '6pm'])('„%s“ findet die Marke 6PM', async (q) => {
    const { brands } = await resolveBrands(db(), q);
    expect(brands.map((b) => b.slug)).toContain('6pm');
    const r = await search({ q });
    expect(r.total).toBeGreaterThan(0);
    expect(r.items.every((p) => p.brand.slug === '6pm')).toBe(true);
  });

  it('versteht „NOFS Tracksuit schwarz“ als Marke + Kategorie + Farbe und zeigt klar gekennzeichnete ähnliche Pieces', async () => {
    const r = await search({ q: 'NOFS Tracksuit schwarz' });
    expect(r.interpreted.brand).toContain('NOFS');
    expect(r.interpreted?.category).toBe('tracksuit');
    expect(r.interpreted?.color).toBe('black');
    // Für NOFS sind keine Produkte aus einer erlaubten Quelle importiert – daher kein exakter Treffer, aber Alternativen mit Begründung.
    expect(r.items.filter((p) => p.brand.slug === 'nofs')).toEqual([]);
    expect(r.related.length).toBeGreaterThan(0);
    expect(r.relatedReason).toBeTruthy();
  });

  it('toleriert Tippfehler', async () => {
    expect((await resolveBrands(db(), 'stusy')).brands.map((b) => b.slug)).toContain('stussy');
    expect((await resolveBrands(db(), 'corteis')).brands.map((b) => b.slug)).toContain('corteiz');
  });

  it('kombiniert Filter (Marke, Größe, Preis, Verfügbarkeit) und sortiert nach Preis', async () => {
    const r = await search({ brand: '6pm', size: 'XL', maxPrice: '100', inStock: '1', sort: 'price_asc' });
    expect(r.total).toBeGreaterThan(0);
    const prices = r.items.map((p) => p.price_cents!);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices.every((p) => p <= 10000)).toBe(true);
    expect(r.items.every((p) => p.availability === 'in_stock')).toBe(true);
  });

  it('Deals zeigen nur Rabatte mit Vergleichspreis, sortiert nach Rabatt', async () => {
    const r = await search({ deals: '1', sort: 'discount' });
    expect(r.items.length).toBeGreaterThan(0);
    for (const p of r.items) { expect(p.discount_pct).toBeGreaterThan(0); expect(p.compare_at_cents).toBeGreaterThan(p.price_cents!); }
    const d = r.items.map((p) => p.discount_pct!);
    expect(d).toEqual([...d].sort((a, b) => b - a));
  });

  it('Filterzustand lässt sich verlustfrei über die URL teilen', () => {
    const p = SearchParamsSchema.parse({ q: 'hoodie', brand: '6pm,pegador', size: 'M', maxPrice: '80', sort: 'price_asc' });
    const back = parseSearchParams(new URLSearchParams(searchParamsToQueryString(p)));
    expect(back).toEqual(p);
  });

  it('liefert Vorschläge', async () => {
    const s = await suggest(db(), 'six');
    expect(s.some((x) => x.type === 'brand' && x.slug === '6pm')).toBe(true);
  });
});
