import { describe, expect, it } from 'vitest';
import { importProductsCsv } from '../src/catalog/csv-import';
import { db } from './helpers';

const header = 'brand_slug,external_ref,product_name,category,color,product_url,shop_slug,shop_name,shop_url,price_eur,compare_at_eur,compare_at_basis,availability,sizes,image_url,description,released_at';
const row = (ref: string, name: string, price = '"59,00"') =>
  `testmarke-a,${ref},${name},hoodie,Black,https://example.com/p/${ref},testmarke-a-csv,TESTMARKE A CSV,https://example.com,${price},,,in_stock,S:1|M:0|L,,,`;

describe('CSV-Import', () => {
  it('Vorschau validiert Zeilen, findet Duplikate und schreibt nichts', async () => {
    const csv = [header, row('CSV-1', 'Test Hoodie Eins'), row('CSV-1', 'Doppelt'), row('CSV-2', 'X', 'abc'),
      'testmarke-a,CSV-3,Rabatt ohne Quelle,hoodie,Black,https://example.com/p/3,testmarke-a-csv,TESTMARKE A CSV,https://example.com,50,80,,in_stock,,,,',
      'unbekannt,CSV-4,Unbekannte Marke,hoodie,,https://example.com/p/4,testmarke-a-csv,TESTMARKE A CSV,https://example.com,,,,,,,,'].join('\n');
    const r = await importProductsCsv(db(), csv, { sourceSlug: 'csv-test', dryRun: true });
    expect(r.dryRun).toBe(true);
    expect(r.totals).toMatchObject({ rows: 5, new: 1, duplicate: 1 });
    expect(r.totals.error).toBe(3);
    const msgs = r.rows.flatMap((x) => x.messages).join(' | ');
    expect(msgs).toMatch(/Betrag/);
    expect(msgs).toMatch(/compare_at_basis/);
    expect(msgs).toMatch(/Marke/);
    expect((await db().query(`select count(*)::int as n from products where external_ref like 'CSV-%'`)).rows[0].n).toBe(0);
  });

  it('wiederholter Import erzeugt keine Duplikate, sondern aktualisiert', async () => {
    const csv = [header, row('CSV-10', 'Test Hoodie Zehn'), row('CSV-11', 'Test Hoodie Elf')].join('\n');
    const first = await importProductsCsv(db(), csv, { sourceSlug: 'csv-test', dryRun: false, status: 'published' });
    expect(first.totals).toMatchObject({ new: 2, update: 0, error: 0 });
    const csv2 = [header, row('CSV-10', 'Test Hoodie Zehn (neu)', '49'), row('CSV-11', 'Test Hoodie Elf')].join('\n');
    const second = await importProductsCsv(db(), csv2, { sourceSlug: 'csv-test', dryRun: false, status: 'published' });
    expect(second.totals).toMatchObject({ new: 0, update: 2, error: 0 });
    const r = await db().query(`select p.name, o.price_cents from products p join offers o on o.product_id=p.id where p.external_ref in ('CSV-10','CSV-11') order by p.external_ref`);
    expect(r.rows).toEqual([{ name: 'Test Hoodie Zehn (neu)', price_cents: 4900 }, { name: 'Test Hoodie Elf', price_cents: 5900 }]);
    const sizes = await db().query(`select v.size, s.available from offer_sizes s join product_variants v on v.id=s.variant_id join offers o on o.id=s.offer_id join products p on p.id=o.product_id where p.external_ref='CSV-11' order by v.size`);
    expect(sizes.rows).toEqual([{ size: 'L', available: null }, { size: 'M', available: false }, { size: 'S', available: true }]);
  });
});
