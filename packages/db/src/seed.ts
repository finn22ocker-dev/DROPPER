import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { tx } from './client';
import { checkBrands, upsertBrands } from './catalog/brands';
import { ensureShop, ensureSource, upsertItems } from './catalog/upsert';
import { upsertReleasesCsv } from './catalog/releases';
import { normalizeShopifyProducts, ShopifyConfigSchema } from './feeds/shopify';

export const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');

/** Feed-Quellen mit Shopify-Adapter. permission_status bleibt "pending", bis die Brand zugestimmt hat. */
export const FEED_SOURCES = [
  { slug: 'shopify-6pm', name: '6PM Official Store (Shopify-Feed)', config: { shopUrl: 'https://www.6pmseason.com', brandSlug: '6pm', shopSlug: '6pm-official', shopName: '6PM Official Store', country: 'DE', currency: 'EUR' } },
  { slug: 'shopify-daily-paper', name: 'Daily Paper Official Store (Shopify-Feed)', config: { shopUrl: 'https://www.dailypaperclothing.com', brandSlug: 'daily-paper', shopSlug: 'daily-paper-official', shopName: 'Daily Paper Official Store', country: 'NL', currency: 'EUR' } },
  { slug: 'shopify-pegador', name: 'PEGADOR Official Store (Shopify-Feed)', config: { shopUrl: 'https://www.pegador.de', brandSlug: 'pegador', shopSlug: 'pegador-official', shopName: 'PEGADOR Official Store', country: 'DE', currency: 'EUR' } },
] as const;

const PERMISSION_NOTE = 'Öffentlicher Shopify-Produktfeed (/products.json) der offiziellen Brand-Website. Schriftliche Freigabe der Brand für den automatischen Abruf steht aus; bis dahin nur dokumentierter Snapshot.';

/** Produktionsdaten: Marken, Feeds (Snapshots), Releases, Werbeformate. Idempotent. */
export async function seedProduction(db: pg.Pool, log: (m: string) => void = console.log) {
  const brandsCsv = await readFile(`${DATA_DIR}/brands.csv`, 'utf8');
  const aliasCsv = await readFile(`${DATA_DIR}/brand_aliases.csv`, 'utf8');
  const check = checkBrands(brandsCsv, aliasCsv);
  if (check.issues.length) log(`⚠ ${check.issues.length} Markenzeilen mit Problemen übersprungen`);

  await tx(async (c) => {
    const registry = await ensureSource(c, { slug: 'brand-registry', kind: 'brand_registry', name: 'DROPINDEX Markenverzeichnis (data/brands.csv)', permission_note: 'Redaktionell gepflegt; Quelle je Marke in brands.source_url' });
    const b = await upsertBrands(c, check.rows, aliasCsv, registry);
    log(`✓ Marken: ${b.inserted} neu, ${b.updated} aktualisiert, ${b.aliases} Aliasse`);
    await c.query(`update sources set last_run_at=now(), last_success_at=now() where id=$1`, [registry]);

    for (const f of FEED_SOURCES) {
      const sid = await ensureSource(c, { slug: f.slug, kind: 'feed', name: f.name, adapter: 'shopify_products_json', config: f.config, permission_note: PERMISSION_NOTE, schedule_minutes: 360, stale_after_hours: 48 });
      void sid;
    }

    const snaps = (await readdir(`${DATA_DIR}/snapshots`)).filter((f) => f.endsWith('.json')).sort();
    for (const file of snaps) {
      const doc = JSON.parse(await readFile(`${DATA_DIR}/snapshots/${file}`, 'utf8'));
      const feed = FEED_SOURCES.find((f) => f.config.brandSlug === doc._meta.brand_slug);
      if (!feed) throw new Error(`Kein Feed für Snapshot ${file}`);
      const cfg = ShopifyConfigSchema.parse(feed.config);
      const src = await c.query('select id from sources where slug=$1', [feed.slug]);
      const sourceId = src.rows[0].id;
      const { items, warnings } = normalizeShopifyProducts(doc, cfg);
      const shopId = await ensureShop(c, { slug: cfg.shopSlug, name: cfg.shopName, url: cfg.shopUrl, country: cfg.country, brandSlug: cfg.brandSlug });
      const fetchedAt = new Date(doc._meta.retrieved_at);
      const stats = await upsertItems(c, { sourceId, shopId, checkedAt: fetchedAt }, items);
      await c.query(`insert into import_runs (source_id, kind, status, finished_at, stats, errors, started_at) values ($1,'snapshot','success',now(),$2,$3,now())`,
        [sourceId, JSON.stringify({ file, ...stats }), JSON.stringify(warnings)]);
      await c.query(`update sources set last_success_at = greatest(coalesce(last_success_at, $2), $2) where id=$1`, [sourceId, fetchedAt]);
      log(`✓ Snapshot ${file}: ${stats.inserted} neu, ${stats.updated} aktualisiert`);
    }

    const research = await ensureSource(c, { slug: 'release-research', kind: 'editorial', name: 'Redaktionelle Release-Recherche (data/releases.csv)', permission_note: 'Termine aus öffentlich zugänglichen Release-Kalendern; Quelle je Release in releases.source_url' });
    const rel = await upsertReleasesCsv(c, await readFile(`${DATA_DIR}/releases.csv`, 'utf8'), research);
    log(`✓ Releases: ${rel.upserted}${rel.errors.length ? `, Fehler: ${rel.errors.join(' | ')}` : ''}`);

    await c.query(`
      insert into ad_formats (code, name, description, slot_count) values
        ('home_banner','Startseitenbanner','Banner mit Bild, kurzem Text und Ziel-URL auf der Startseite',1),
        ('deals_sponsored','Gesponserter Deal','Hervorgehobener Platz für ein freigegebenes Angebot in „Hot Deals“',2),
        ('featured_drop','Hervorgehobener Drop','Drop im Bereich „Featured Drop“ der Startseite',1)
      on conflict (code) do update set name=excluded.name, description=excluded.description, slot_count=excluded.slot_count`);
    // Startpreise sind Platzhalter der Plattform, im Adminbereich anpassbar; vorhandene Admin-Werte bleiben erhalten.
    await c.query(`
      insert into ad_prices (format_code, duration_days, price_cents) values
        ('home_banner',7,49000),('home_banner',14,89000),('home_banner',30,169000),
        ('deals_sponsored',7,19000),('deals_sponsored',14,34000),('deals_sponsored',30,59000),
        ('featured_drop',3,29000),('featured_drop',7,59000)
      on conflict (format_code, duration_days) do nothing`);
    await c.query(`insert into editorial_settings (key, value) values ('featured_brands', $1)
      on conflict (key) do nothing`, [JSON.stringify(['6pm', 'nofs', 'daily-paper', 'pegador', 'corteiz', 'carhartt-wip', 'stussy', 'palace', 'represent', 'unfair-athletics'])]);
  }, db);
}
