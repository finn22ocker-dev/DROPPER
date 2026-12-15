import sharp from 'sharp';
import { normKey, type Crop, type ImageSearchHit, type ImageSearchResponse } from '@dropindex/shared';
import type { Queryable } from '../client';
import { BEST_OFFER_CTE, CARD_COLUMNS, toCard } from '../catalog/cards';
import { toVectorLiteral, type Embedder, type Thresholds } from './embedder';

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heif']);

export class UploadError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

/**
 * Prüft Typ (anhand der Bilddaten, nicht des Dateinamens) und Größe, dreht nach EXIF, schneidet zu
 * und gibt ein neues JPEG ohne Metadaten zurück. Das Original wird nicht gespeichert.
 */
export async function sanitizeUpload(buf: Buffer, crop?: Crop | null): Promise<Buffer> {
  if (buf.length === 0) throw new UploadError('Leere Datei');
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadError('Datei zu groß (max. 8 MB)', 413);
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try { meta = await sharp(buf, { limitInputPixels: 40_000_000 }).metadata(); } catch { throw new UploadError('Kein gültiges Bild', 415); }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new UploadError('Nur JPEG, PNG, WebP, AVIF oder HEIC', 415);
  let img = sharp(buf, { limitInputPixels: 40_000_000 }).rotate(); // wendet EXIF-Orientierung an
  if (crop) {
    const oriented = await img.clone().toBuffer({ resolveWithObject: true });
    const W = oriented.info.width, H = oriented.info.height;
    const left = Math.max(0, Math.min(W - 1, Math.round(crop.x * W)));
    const top = Math.max(0, Math.min(H - 1, Math.round(crop.y * H)));
    const width = Math.max(1, Math.min(W - left, Math.round(crop.w * W)));
    const height = Math.max(1, Math.min(H - top, Math.round(crop.h * H)));
    if (width < 16 || height < 16) throw new UploadError('Ausschnitt zu klein');
    img = sharp(oriented.data).extract({ left, top, width, height });
  }
  // sharp schreibt ohne withMetadata() keine EXIF/GPS/XMP-Daten.
  return img.resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
}

export interface ImageSearchOptions {
  crop?: Crop | null;
  category?: string;
  color?: string;
  brand?: string;
  /** Erkannte Schrift/Hinweise aus dem Screenshot (OCR im Client oder Server), z. B. "6PM", "None of Us". */
  hints?: string[];
  limit?: number;
}

/** Visuelle Suche über Katalogbilder (pgvector, Kosinus) mit optionalem Re-Ranking über Text-Hinweise. */
export async function imageSearch(q: Queryable, embedder: Embedder, image: Buffer, opts: ImageSearchOptions, th: Thresholds): Promise<ImageSearchResponse> {
  const clean = await sanitizeUpload(image, opts.crop);
  let vec: number[];
  try {
    vec = await embedder.embed(clean);
  } catch (e) {
    return { status: 'unavailable', tier: 'none', thresholds: th, hits: [], ocr_hints: [], model: embedder.model, ...{ error: (e as Error).message } } as ImageSearchResponse;
  }
  const params: unknown[] = [toVectorLiteral(vec), embedder.model];
  const where = [`i.embedding is not null`, `i.embedding_model = $2`, `p.status='published'`, `b.status='published'`];
  if (opts.category) { params.push(opts.category); where.push(`p.category = $${params.length}`); }
  if (opts.color) { params.push(opts.color); where.push(`p.color_family = $${params.length}`); }
  if (opts.brand) { params.push(opts.brand); where.push(`b.slug = $${params.length}`); }
  const r = await q.query(`
    with ${BEST_OFFER_CTE},
    nn as (
      select i.product_id, max(1 - (i.embedding <=> $1::vector)) as sim
      from product_images i join products p on p.id=i.product_id join brands b on b.id=p.brand_id
      where ${where.join(' and ')}
      group by i.product_id
      order by sim desc limit 60
    )
    select ${CARD_COLUMNS}, nn.sim, (select string_agg(a.alias_key, ' ') from brand_aliases a where a.brand_id=b.id) as alias_keys
    from nn join products p on p.id=nn.product_id join brands b on b.id=p.brand_id left join best on best.product_id=p.id
    order by nn.sim desc`, params);

  const hintKeys = (opts.hints ?? []).map((h) => normKey(h)).filter((h) => h.length >= 2);
  const scored = r.rows.map((row) => {
    const reasons: string[] = [`Bildähnlichkeit ${(row.sim * 100).toFixed(1)} %`];
    let score = Number(row.sim);
    if (hintKeys.length) {
      const aliases: string[] = (row.alias_keys ?? '').split(' ');
      if (hintKeys.some((h) => aliases.some((a) => a.length >= 2 && (h === a || (a.length >= 3 && h.includes(a)))))) {
        score += 0.04; reasons.push('Markenhinweis im Bild erkannt');
      }
      const nameKey = normKey(row.name);
      if (hintKeys.some((h) => h.length >= 5 && nameKey.includes(h))) { score += 0.02; reasons.push('Produktname im Bild erkannt'); }
    }
    return { row, score: Math.min(1, score), sim: Number(row.sim), reasons };
  }).sort((a, b) => b.score - a.score);

  const top = scored[0];
  const second = scored[1];
  // „Wahrscheinlich“ nur bei hoher reiner Bildähnlichkeit UND klarem Abstand zum nächsten Produkt.
  const likely = !!top && top.sim >= th.likely && top.score - (second?.score ?? 0) >= th.margin;
  const hits: ImageSearchHit[] = scored
    .filter((s, i) => (i === 0 && likely) || s.score >= th.similar)
    .slice(0, opts.limit ?? 24)
    .map((s, i) => ({ ...toCard(s.row), score: Math.round(s.score * 1000) / 1000, tier: i === 0 && likely ? 'likely' : 'similar', reasons: s.reasons }));
  return {
    status: 'ok',
    tier: likely ? 'likely' : hits.length ? 'similar' : 'none',
    thresholds: th,
    hits,
    ocr_hints: opts.hints ?? [],
    model: embedder.model,
  };
}

export async function embeddingCoverage(q: Queryable, model: string) {
  const r = await q.query(`select count(*)::int as total, count(*) filter (where embedding is not null and embedding_model=$1)::int as embedded from product_images`, [model]);
  return r.rows[0] as { total: number; embedded: number };
}

/** Berechnet fehlende Katalog-Embeddings (Bilder werden von der freigegebenen Quelle geladen). */
export async function buildCatalogEmbeddings(q: Queryable, embedder: Embedder, opts: { fetchImpl?: typeof fetch; limit?: number; loadImage?: (url: string) => Promise<Buffer> } = {}) {
  const f = opts.fetchImpl ?? fetch;
  const load = opts.loadImage ?? (async (url: string) => {
    const res = await f(url, { headers: { 'user-agent': 'DROPINDEX-embedder/1.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  });
  const rows = (await q.query(`select id, url from product_images where embedding is null or embedding_model <> $1 order by position limit $2`,
    [embedder.model, opts.limit ?? 1000])).rows;
  const stats = { processed: 0, failed: 0, errors: [] as string[] };
  for (const row of rows) {
    try {
      const buf = await sanitizeUpload(await load(row.url));
      const v = await embedder.embed(buf);
      await q.query(`update product_images set embedding=$2::vector, embedding_model=$3, embedded_at=now() where id=$1`, [row.id, toVectorLiteral(v), embedder.model]);
      stats.processed++;
    } catch (e) {
      stats.failed++;
      if (stats.errors.length < 20) stats.errors.push(`${row.url}: ${(e as Error).message}`);
    }
  }
  return stats;
}
