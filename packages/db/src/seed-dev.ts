import type pg from 'pg';
import { tx } from './client';
import { createLocalUser } from './auth/users';
import { ensureShop, ensureSource, upsertItems } from './catalog/upsert';

/**
 * Nur Entwicklung/Test: lokale Konten und zwei klar gekennzeichnete Testmarken für den Werbe-Ablauf.
 * Wird nie in Produktion ausgeführt (APP_ENV=production sperrt den Aufruf).
 */
export const DEV_PASSWORD = 'dropindex-dev-123';
export const DEV_USERS = {
  admin: 'admin@dropindex.local',
  brandA: 'brand-a@dropindex.local',
  brandB: 'brand-b@dropindex.local',
  fan: 'fan@dropindex.local',
};

export async function seedDev(db: pg.Pool, log: (m: string) => void = console.log) {
  await tx(async (c) => {
    await createLocalUser(c, DEV_USERS.admin, DEV_PASSWORD, 'admin');
    const a = await createLocalUser(c, DEV_USERS.brandA, DEV_PASSWORD);
    const b = await createLocalUser(c, DEV_USERS.brandB, DEV_PASSWORD);
    await createLocalUser(c, DEV_USERS.fan, DEV_PASSWORD);
    const src = await ensureSource(c, { slug: 'dev-test-data', kind: 'manual', name: 'TESTDATEN (nur Entwicklung)' });
    for (const [slug, name, user] of [['testmarke-a', 'TESTMARKE A', a], ['testmarke-b', 'TESTMARKE B', b]] as const) {
      await c.query(
        `insert into brands (slug, name, segment, official_url, source_url, verification_status, verification_note, source_id)
         values ($1,$2,'independent',$3,$3,'pending','Testdaten – keine echte Marke',$4)
         on conflict (slug) do nothing`, [slug, name, `https://example.com/${slug}`, src]);
      await c.query(`insert into brand_members (brand_id, user_id, role) select id, $2, 'owner' from brands where slug=$1 on conflict do nothing`, [slug, user]);
      const shopId = await ensureShop(c, { slug: `${slug}-shop`, name: `${name} Shop (Test)`, url: `https://example.com/${slug}`, brandSlug: slug });
      await upsertItems(c, { sourceId: src, shopId, checkedAt: new Date() }, [{
        externalRef: `${slug}-hoodie`, brandSlug: slug, slug: `${slug}-test-hoodie`, name: `${name} Test Hoodie`, category: 'hoodie',
        sourceCategory: null, color: 'Black', colorFamily: 'black', description: 'Testprodukt für lokale Entwicklung', releasedAt: null,
        images: [], variants: [{ size: 'M', color: 'Black', sku: null, available: true, priceCents: 5000 }],
        offer: { url: `https://example.com/${slug}/hoodie`, currency: 'EUR', priceCents: 5000, compareAtCents: 7000,
          compareAtBasis: 'TESTDATEN', availability: 'in_stock' },
      }]);
    }
  }, db);
  log(`✓ Dev-Konten (Passwort ${DEV_PASSWORD}): ${Object.values(DEV_USERS).join(', ')}`);
}
