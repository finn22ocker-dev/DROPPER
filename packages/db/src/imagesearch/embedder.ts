import sharp from 'sharp';

export const EMBEDDING_DIM = 512;

export interface Thresholds { likely: number; similar: number; margin: number }

export interface Embedder {
  readonly model: string;
  /** Standard-Schwellen für dieses Modell (per Env überschreibbar). */
  readonly defaultThresholds: Thresholds;
  embed(image: Buffer): Promise<number[]>;
  ready(): Promise<{ ok: boolean; reason?: string }>;
}

export function normalize(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}

/**
 * Echtes visuelles Modell: CLIP ViT-B/32 (ONNX) über transformers.js, lokal im Node-Prozess.
 * Lädt die Gewichte beim ersten Aufruf von Hugging Face (oder aus MODEL_CACHE_DIR).
 */
export class ClipEmbedder implements Embedder {
  readonly defaultThresholds: Thresholds = { likely: 0.88, similar: 0.72, margin: 0.03 };
  private loading: Promise<{ model: any; processor: any; RawImage: any }> | null = null;
  constructor(readonly model = process.env.EMBEDDING_MODEL ?? 'Xenova/clip-vit-base-patch32', private cacheDir = process.env.MODEL_CACHE_DIR ?? '.model-cache') {}

  private load() {
    this.loading ??= (async () => {
      const t = await import('@huggingface/transformers');
      t.env.cacheDir = this.cacheDir;
      const [model, processor] = await Promise.all([
        t.CLIPVisionModelWithProjection.from_pretrained(this.model, { dtype: 'fp32' }),
        t.AutoProcessor.from_pretrained(this.model),
      ]);
      return { model, processor, RawImage: t.RawImage };
    })().catch((e) => { this.loading = null; throw e; });
    return this.loading;
  }

  async ready() {
    try { await this.load(); return { ok: true }; } catch (e) { return { ok: false, reason: (e as Error).message }; }
  }

  async embed(image: Buffer): Promise<number[]> {
    const { model, processor, RawImage } = await this.load();
    const { data, info } = await sharp(image).rotate().removeAlpha().resize(224, 224, { fit: 'cover' }).raw().toBuffer({ resolveWithObject: true });
    const raw = new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
    const inputs = await processor(raw);
    const { image_embeds } = await model(inputs);
    return normalize(Array.from(image_embeds.data as Float32Array));
  }
}

/**
 * NUR FÜR AUTOMATISIERTE TESTS: deterministischer Bilddeskriptor (Farbminiatur + Farbhistogramm).
 * Er prüft Pipeline, Zuschnitt, pgvector-Suche und Schwellenlogik ohne Modell-Download.
 * Er ist kein Ersatz für das visuelle Modell und wird in Produktion nicht verwendet.
 */
export class FixtureEmbedder implements Embedder {
  readonly model = 'fixture-thumb-hist-v1';
  readonly defaultThresholds: Thresholds = { likely: 0.97, similar: 0.9, margin: 0.005 };
  async ready() { return { ok: true }; }
  async embed(image: Buffer): Promise<number[]> {
    const thumb = await sharp(image).rotate().removeAlpha().resize(8, 8, { fit: 'cover' }).raw().toBuffer();
    const small = await sharp(image).rotate().removeAlpha().resize(32, 32, { fit: 'cover' }).raw().toBuffer();
    const hist = new Array(64).fill(0);
    for (let i = 0; i < small.length; i += 3) {
      const bin = (small[i]! >> 6) * 16 + (small[i + 1]! >> 6) * 4 + (small[i + 2]! >> 6);
      hist[bin]++;
    }
    const v = [...Array.from(thumb, (x) => x / 255 - 0.5), ...hist.map((h) => h / 64)];
    while (v.length < EMBEDDING_DIM) v.push(0);
    return normalize(v);
  }
}

export function embedderFromEnv(env: NodeJS.ProcessEnv = process.env): Embedder {
  if (env.EMBEDDING_PROVIDER === 'fixture') {
    if (env.APP_ENV === 'production') throw new Error('EMBEDDING_PROVIDER=fixture ist in Produktion nicht erlaubt');
    return new FixtureEmbedder();
  }
  return new ClipEmbedder();
}

export function thresholdsFromEnv(e: Embedder, env: NodeJS.ProcessEnv = process.env): Thresholds {
  const n = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
  if (e instanceof FixtureEmbedder) return e.defaultThresholds;
  return {
    likely: n(env.IMAGE_SEARCH_LIKELY, e.defaultThresholds.likely),
    similar: n(env.IMAGE_SEARCH_SIMILAR, e.defaultThresholds.similar),
    margin: n(env.IMAGE_SEARCH_MARGIN, e.defaultThresholds.margin),
  };
}

export const toVectorLiteral = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(',')}]`;
