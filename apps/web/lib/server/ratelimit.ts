import 'server-only';
import { rateLimit } from '@dropindex/db';
import { db } from './db';
import { clientIp, HttpError } from './http';

/** Wirft 429, wenn das Limit für diesen Endpunkt und Client überschritten ist. */
export async function limit(req: Request, bucket: string, max: number, windowSec: number, userId?: string | null) {
  const key = `${bucket}:${userId ?? clientIp(req)}`;
  const r = await rateLimit(db(), key, max, windowSec);
  if (!r.allowed) throw new HttpError(429, 'Zu viele Anfragen – bitte kurz warten');
}
