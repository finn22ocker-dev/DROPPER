import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { embedderFromEnv, thresholdsFromEnv } from '../imagesearch/embedder';
import { imageSearch } from '../imagesearch/search';
import { offTopicImage, screenshotOf } from '../imagesearch/fixtures';

/**
 * Prüft die Bildsuche gegen das ECHTE Modell und echte Katalogbilder:
 *  1. bekanntes Katalogbild  → erwartet „Wahrscheinlicher Treffer“ auf Platz 1
 *  2. dasselbe Bild als Handy-Screenshot, zugeschnitten → erwartet Treffer auf Platz 1
 *  3. themenfremdes Bild      → erwartet „Kein verlässlicher Treffer“
 * Ergebnis wird nach docs/imagesearch-eval-<datum>.json geschrieben (für STATUS.md).
 * Aufruf: pnpm --filter @dropindex/db imagesearch:eval [anzahl]
 */
loadEnv();
const n = Number(process.argv[2] ?? 10);
const embedder = embedderFromEnv();
const ready = await embedder.ready();
if (!ready.ok) { console.error(`Modell nicht verfügbar: ${ready.reason}`); process.exit(1); }
const th = thresholdsFromEnv(embedder);
const db = getPool();
const rows = (await db.query(`select distinct on (p.id) p.slug, i.url from product_images i join products p on p.id=i.product_id
  where i.embedding_model=$1 and p.status='published' order by p.id, i.position limit $2`, [embedder.model, n])).rows;
if (!rows.length) { console.error('Keine Katalog-Embeddings. Erst `pnpm embeddings:build` ausführen.'); process.exit(1); }

const cases: Record<string, unknown>[] = [];
let ok = 0, total = 0;
for (const r of rows) {
  const res = await fetch(r.url);
  if (!res.ok) { cases.push({ slug: r.slug, error: `Bild HTTP ${res.status}` }); continue; }
  const img = Buffer.from(await res.arrayBuffer());
  const exact = await imageSearch(db, embedder, img, {}, th);
  const { screenshot, crop } = await screenshotOf(img);
  const shot = await imageSearch(db, embedder, screenshot, { crop }, th);
  const exactOk = exact.hits[0]?.slug === r.slug && exact.tier === 'likely';
  const shotOk = shot.hits[0]?.slug === r.slug;
  ok += Number(exactOk) + Number(shotOk); total += 2;
  cases.push({ slug: r.slug, exact: { tier: exact.tier, top: exact.hits[0]?.slug, score: exact.hits[0]?.score, ok: exactOk },
    screenshot: { tier: shot.tier, top: shot.hits[0]?.slug, score: shot.hits[0]?.score, ok: shotOk } });
}
const off = await imageSearch(db, embedder, await offTopicImage(), {}, th);
const offOk = off.tier === 'none';
ok += Number(offOk); total += 1;
const report = { date: new Date().toISOString(), model: embedder.model, thresholds: th, passed: ok, total, offTopic: { tier: off.tier, top: off.hits[0]?.slug ?? null, ok: offOk }, cases };
const out = path.resolve(import.meta.dirname, '../../../../docs', `imagesearch-eval-${report.date.slice(0, 10)}.json`);
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(report, null, 2));
console.log(`Bildsuche mit ${embedder.model}: ${ok}/${total} Prüfungen bestanden → ${out}`);
await closePool();
process.exit(ok === total ? 0 : 1);
