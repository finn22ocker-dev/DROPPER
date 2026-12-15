import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runFeed } from '../src/feeds/runner';
import { DATA_DIR } from '../src/seed';
import { setFavorite, setFollow, listFavorites } from '../src/account';
import { asUser } from '../src/client';
import { db, users } from './helpers';

let snapshot: Record<string, unknown>;
const fakeFetch = (body: unknown, status = 200) => (async (url: string | URL) => {
  const page = new URL(String(url)).searchParams.get('page');
  const payload = page && page !== '1' ? { products: [] } : body;
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

beforeAll(async () => { snapshot = JSON.parse(await readFile(path.join(DATA_DIR, 'snapshots/6pm-products-2026-12-15.json'), 'utf8')); });
afterEach(async () => { await db().query(`update sources set permission_status='pending' where slug='shopify-6pm'`); });

describe('Shopify-Feed-Adapter (6PM)', () => {
  it('läuft ohne dokumentierte Freigabe der Quelle nicht automatisch', async () => {
    const r = await runFeed(db(), 'shopify-6pm', { fetchImpl: fakeFetch(snapshot) });
    expect(r.status).toBe('skipped');
  });

  it('aktualisiert bestehende Produkte statt Duplikate anzulegen und protokolliert den Lauf', async () => {
    await db().query(`update sources set permission_status='granted', permission_note='Test' where slug='shopify-6pm'`);
    const before = (await db().query(`select count(*)::int as n from products p join brands b on b.id=p.brand_id where b.slug='6pm'`)).rows[0].n;
    const r = await runFeed(db(), 'shopify-6pm', { fetchImpl: fakeFetch(snapshot) });
    expect(r.status).toBe('success');
    const after = (await db().query(`select count(*)::int as n from products p join brands b on b.id=p.brand_id where b.slug='6pm'`)).rows[0].n;
    expect(after).toBe(before);
    const src = (await db().query(`select last_success_at, last_error from sources where slug='shopify-6pm'`)).rows[0];
    expect(src.last_success_at).not.toBeNull();
    expect(src.last_error).toBeNull();
  });

  it('Fehler werden protokolliert, ohne Daten zu verändern', async () => {
    await db().query(`update sources set permission_status='granted', permission_note='Test' where slug='shopify-6pm'`);
    const r = await runFeed(db(), 'shopify-6pm', { fetchImpl: fakeFetch({ error: 'down' }, 503) });
    expect(r.status).toBe('failed');
    const src = (await db().query(`select last_error from sources where slug='shopify-6pm'`)).rows[0];
    expect(src.last_error).toBeTruthy();
    const run = (await db().query(`select status from import_runs r join sources s on s.id=r.source_id where s.slug='shopify-6pm' order by started_at desc limit 1`)).rows[0];
    expect(run.status).toBe('failed');
  });
});

describe('Konto-Daten', () => {
  it('Favoriten und Follows sind privat (RLS)', async () => {
    const u = await users();
    const product = (await db().query(`select id from products where slug like '6pm-%' limit 1`)).rows[0].id;
    await setFavorite(u.fan, product, true);
    await setFavorite(u.fan, product, true); // idempotent
    await setFollow(u.fan, (await db().query(`select id from brands where slug='6pm'`)).rows[0].id, true);
    expect((await listFavorites(u.fan)).filter((p) => p.id === product)).toHaveLength(1);
    const seen = await asUser(u.brandA, async (c) => (await c.query(`select count(*)::int as n from favorites where user_id=$1`, [u.fan])).rows[0].n);
    expect(seen).toBe(0);
    const follows = await asUser(u.brandA, async (c) => (await c.query(`select count(*)::int as n from brand_follows where user_id=$1`, [u.fan])).rows[0].n);
    expect(follows).toBe(0);
    await expect(asUser(u.brandA, (c) => c.query(`insert into favorites (user_id, product_id) values ($1,$2)`, [u.fan, product]))).rejects.toThrow(/row-level security/);
  });
});
