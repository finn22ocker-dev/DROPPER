import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { embedderFromEnv } from '../imagesearch/embedder';
import { buildCatalogEmbeddings, embeddingCoverage } from '../imagesearch/search';

loadEnv();
const embedder = embedderFromEnv();
const ready = await embedder.ready();
if (!ready.ok) {
  console.error(`Modell ${embedder.model} nicht verfügbar: ${ready.reason}`);
  process.exit(1);
}
const db = getPool();
const stats = await buildCatalogEmbeddings(db, embedder);
console.log(`Embeddings (${embedder.model}): ${stats.processed} berechnet, ${stats.failed} fehlgeschlagen`);
for (const e of stats.errors) console.log(`  ✗ ${e}`);
console.log('Abdeckung:', await embeddingCoverage(db, embedder.model));
await db.query(`insert into job_runs (job, status, finished_at, details) values ('embeddings', $1, now(), $2)`,
  [stats.failed && !stats.processed ? 'failed' : 'success', JSON.stringify(stats)]);
await closePool();
