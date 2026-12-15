import { embeddingCoverage } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { embedder } from '@/lib/server/embedder';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const e = embedder();
  const coverage = await embeddingCoverage(db(), e.model);
  if (!coverage.embedded) {
    return json({ available: false, model: e.model, coverage, reason: 'Für den Katalog wurden noch keine Bild-Embeddings berechnet (pnpm embeddings:build).' });
  }
  const r = await e.ready();
  return json({ available: r.ok, model: e.model, coverage, reason: r.ok ? undefined : `Modell nicht geladen: ${r.reason}` });
});
