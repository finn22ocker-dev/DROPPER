import { CropSchema } from '@dropindex/shared';
import { imageSearch, MAX_UPLOAD_BYTES } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { getUserId } from '@/lib/server/auth';
import { embedder, thresholds } from '@/lib/server/embedder';
import { HttpError, json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Bild wird nur im Arbeitsspeicher verarbeitet (Zuschnitt, EXIF entfernt) und danach verworfen. */
export const POST = route(async (req: Request) => {
  const userId = await getUserId(req).catch(() => null);
  await limit(req, 'image-search', 20, 300, userId);
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new HttpError(413, 'Datei zu groß (max. 8 MB)');
  const form = await req.formData();
  const file = form.get('image');
  if (!(file instanceof File)) throw new HttpError(400, 'Feld "image" fehlt');
  const cropRaw = form.get('crop');
  const crop = cropRaw ? CropSchema.parse(JSON.parse(String(cropRaw))) : null;
  const str = (k: string) => { const v = form.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : undefined; };
  const hints = (str('hints') ?? '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const res = await imageSearch(db(), embedder(), Buffer.from(await file.arrayBuffer()),
    { crop, category: str('category'), color: str('color'), brand: str('brand'), hints }, thresholds());
  return json(res, { status: res.status === 'unavailable' ? 503 : 200, headers: { 'cache-control': 'no-store' } });
});
