import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { FixtureEmbedder } from '../src/imagesearch/embedder';
import { buildCatalogEmbeddings, imageSearch, sanitizeUpload, UploadError } from '../src/imagesearch/search';
import { garmentImage, offTopicImage, screenshotOf } from '../src/imagesearch/fixtures';
import { upsertItems, ensureShop, ensureSource } from '../src/catalog/upsert';
import { db } from './helpers';

const embedder = new FixtureEmbedder();
const th = embedder.defaultThresholds;
const images = new Map<string, Buffer>();

beforeAll(async () => {
  images.set('fixture://black', await garmentImage('#151515'));
  images.set('fixture://red', await garmentImage('#c8102e'));
  images.set('fixture://navy-striped', await garmentImage('#1b2a4a', { stripes: '#ffffff' }));
  const c = await db().connect();
  try {
    const src = await ensureSource(c, { slug: 'imagesearch-fixtures', kind: 'manual', name: 'TESTDATEN Bildsuche' });
    const shop = await ensureShop(c, { slug: 'fixture-shop', name: 'Fixture Shop (Test)', url: 'https://example.com', brandSlug: 'testmarke-a' });
    await upsertItems(c, { sourceId: src, shopId: shop, checkedAt: new Date() }, [...images.keys()].map((url) => {
      const key = url.slice('fixture://'.length);
      return {
        externalRef: `img-${key}`, brandSlug: 'testmarke-a', slug: `testmarke-a-fixture-${key}`, name: `Fixture Hoodie ${key}`, category: 'hoodie',
        sourceCategory: null, color: key, colorFamily: key === 'red' ? 'red' : key === 'black' ? 'black' : 'blue', description: null, releasedAt: null,
        images: [{ url, alt: key }], variants: [], offer: { url: `https://example.com/${key}`, currency: 'EUR', priceCents: null, compareAtCents: null, compareAtBasis: null, availability: 'unknown' },
      };
    }));
  } finally { c.release(); }
  const stats = await buildCatalogEmbeddings(db(), embedder, { loadImage: async (url) => {
    const b = images.get(url); if (!b) throw new Error(`nicht im Test: ${url}`); return b;
  } });
  expect(stats.processed).toBeGreaterThanOrEqual(3);
});

describe('Bildsuche (Fixture-Embedder, gleiche Pipeline wie Produktion)', () => {
  it('bekanntes Katalogbild → wahrscheinlicher Treffer', async () => {
    const r = await imageSearch(db(), embedder, images.get('fixture://red')!, {}, th);
    expect(r.tier).toBe('likely');
    expect(r.hits[0]!.slug).toBe('testmarke-a-fixture-red');
    expect(r.hits[0]!.tier).toBe('likely');
  });

  it('zugeschnittener Screenshot → richtiges Piece an erster Stelle', async () => {
    const { screenshot, crop } = await screenshotOf(images.get('fixture://navy-striped')!);
    const r = await imageSearch(db(), embedder, screenshot, { crop }, th);
    expect(r.tier).not.toBe('none');
    expect(r.hits[0]!.slug).toBe('testmarke-a-fixture-navy-striped');
    // Ohne Zuschnitt dominiert die Screenshot-Oberfläche → schwächeres Ergebnis
    const uncropped = await imageSearch(db(), embedder, screenshot, {}, th);
    expect(uncropped.hits[0]?.score ?? 0).toBeLessThan(r.hits[0]!.score);
  });

  it('themenfremdes Bild → kein verlässlicher Treffer', async () => {
    const r = await imageSearch(db(), embedder, await offTopicImage(), {}, th);
    expect(r.tier).toBe('none');
    expect(r.hits).toEqual([]);
  });

  it('Filter nach Farbe und Marke grenzen ein', async () => {
    const r = await imageSearch(db(), embedder, images.get('fixture://red')!, { color: 'black' }, th);
    expect(r.hits.every((h) => h.slug !== 'testmarke-a-fixture-red')).toBe(true);
  });

  it('Uploads: nur echte Bilder, Größenlimit, Metadaten werden entfernt', async () => {
    await expect(sanitizeUpload(Buffer.from('kein bild'))).rejects.toBeInstanceOf(UploadError);
    await expect(sanitizeUpload(Buffer.alloc(9 * 1024 * 1024))).rejects.toThrow(/zu groß/);
    const withExif = await sharp(images.get('fixture://black')!).withMetadata({ exif: { IFD0: { Copyright: 'GEHEIM', Artist: 'Max' } } }).jpeg().toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const clean = await sanitizeUpload(withExif, { x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
    const meta = await sharp(clean).metadata();
    expect(meta.exif).toBeUndefined();
    expect(clean.includes(Buffer.from('GEHEIM'))).toBe(false);
  });
});
