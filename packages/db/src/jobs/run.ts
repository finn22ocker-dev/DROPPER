import type pg from 'pg';
import { advanceCampaigns } from '../ads/campaigns';
import { runDueFeeds } from '../feeds/runner';
import { expoPushSender, sendDueNotifications, type PushSender } from './notifications';

export type JobName = 'campaigns' | 'notifications' | 'feeds' | 'cleanup';
export const JOBS: JobName[] = ['campaigns', 'notifications', 'feeds', 'cleanup'];

export interface JobDeps { fetchImpl?: typeof fetch; pushSender?: PushSender; now?: Date; deleteUpload?: (path: string) => Promise<void> }

/** Führt einen Job aus und protokolliert Lauf, Ergebnis und Fehler in job_runs (im Admin sichtbar). */
export async function runJob(db: pg.Pool, job: JobName, deps: JobDeps = {}) {
  const now = deps.now ?? new Date();
  const run = await db.query(`insert into job_runs (job) values ($1) returning id`, [job]);
  const id = run.rows[0].id;
  try {
    let details: unknown;
    if (job === 'campaigns') details = await advanceCampaigns(db, now);
    else if (job === 'notifications') details = await sendDueNotifications(db, deps.pushSender ?? expoPushSender(deps.fetchImpl), now);
    else if (job === 'feeds') {
      const res = await runDueFeeds(db, { fetchImpl: deps.fetchImpl, now });
      details = res;
      const failed = res.filter((r) => r.status === 'failed');
      if (failed.length) throw Object.assign(new Error(`${failed.length} Feed(s) fehlgeschlagen: ${failed.map((f) => `${f.source}: ${f.error}`).join(' | ')}`), { details: res });
    } else {
      const expired = await db.query(`delete from search_uploads where expires_at <= $1 returning storage_path`, [now]);
      for (const r of expired.rows) await deps.deleteUpload?.(r.storage_path).catch(() => {});
      const rl = await db.query(`delete from rate_limits where window_start < $1::timestamptz - interval '1 day'`, [now]);
      details = { deletedUploads: expired.rowCount, prunedRateLimits: rl.rowCount };
    }
    await db.query(`update job_runs set status='success', finished_at=now(), details=$2 where id=$1`, [id, JSON.stringify(details ?? {})]);
    return { job, status: 'success' as const, details };
  } catch (e) {
    const err = e as Error & { details?: unknown };
    await db.query(`update job_runs set status='failed', finished_at=now(), error=$2, details=$3 where id=$1`, [id, err.message, JSON.stringify(err.details ?? {})]);
    return { job, status: 'failed' as const, error: err.message };
  }
}

export async function jobHealth(q: pg.Pool) {
  const r = await q.query(`select distinct on (job) job, status, started_at, finished_at, error from job_runs order by job, started_at desc`);
  return r.rows;
}
