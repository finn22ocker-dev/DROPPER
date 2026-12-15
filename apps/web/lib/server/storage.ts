import 'server-only';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { HttpError } from './http';

const ROOT = path.resolve(process.cwd(), process.env.STORAGE_LOCAL_DIR ?? '.uploads');
const MAX = 5 * 1024 * 1024;

/**
 * Werbemotive: Typprüfung über Bilddaten, max. 5 MB, auf 2400 px begrenzt, als WebP ohne Metadaten gespeichert.
 * STORAGE_PROVIDER=supabase speichert im Supabase-Storage-Bucket (Service-Role nur serverseitig).
 */
export async function storeCreative(file: File, brandId: string): Promise<string> {
  if (file.size > MAX) throw new HttpError(413, 'Motiv zu groß (max. 5 MB)');
  const buf = Buffer.from(await file.arrayBuffer());
  let meta;
  try { meta = await sharp(buf).metadata(); } catch { throw new HttpError(415, 'Kein gültiges Bild'); }
  if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new HttpError(415, 'Nur JPEG, PNG oder WebP');
  if ((meta.width ?? 0) < 600) throw new HttpError(400, 'Motiv muss mindestens 600 px breit sein');
  const out = await sharp(buf).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  const key = `creatives/${brandId}/${randomUUID()}.webp`;
  if (process.env.STORAGE_PROVIDER === 'supabase') {
    const res = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/${process.env.SUPABASE_STORAGE_BUCKET_CREATIVES}/${key}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'content-type': 'image/webp' },
      body: new Uint8Array(out),
    });
    if (!res.ok) throw new HttpError(502, 'Upload in den Storage fehlgeschlagen');
    return key;
  }
  await mkdir(path.join(ROOT, path.dirname(key)), { recursive: true });
  await writeFile(path.join(ROOT, key), out);
  return key;
}

export async function readCreative(key: string): Promise<Buffer | null> {
  if (!/^creatives\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(key)) return null;
  if (process.env.STORAGE_PROVIDER === 'supabase') {
    const res = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/${process.env.SUPABASE_STORAGE_BUCKET_CREATIVES}/${key}`, {
      headers: { authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
    });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  try { return await readFile(path.join(ROOT, key)); } catch { return null; }
}

export async function deleteObject(key: string) {
  if (process.env.STORAGE_PROVIDER === 'supabase') return;
  await unlink(path.join(ROOT, key)).catch(() => {});
}
