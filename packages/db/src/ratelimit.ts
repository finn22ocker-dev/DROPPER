import type { Queryable } from './client';

/** Festes Zeitfenster pro Schlüssel in Postgres – funktioniert über mehrere Server-Instanzen hinweg. */
export async function rateLimit(q: Queryable, key: string, limit: number, windowSec: number, now = new Date()) {
  const windowStart = new Date(Math.floor(now.getTime() / (windowSec * 1000)) * windowSec * 1000);
  const r = await q.query(`insert into rate_limits (key, window_start, count) values ($1,$2,1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`, [key, windowStart]);
  const count = r.rows[0].count as number;
  return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt: new Date(windowStart.getTime() + windowSec * 1000) };
}
