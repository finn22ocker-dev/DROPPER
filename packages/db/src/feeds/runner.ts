import type pg from 'pg';
import { tx } from '../client';
import { ensureShop, upsertItems } from '../catalog/upsert';
import { FEED_ADAPTERS } from './registry';

export interface FeedRunResult { source: string; status: 'success' | 'failed' | 'skipped'; stats?: unknown; error?: string }

/**
 * Führt einen Feed-Abruf aus, schreibt Import-Lauf, letzten Erfolg und Fehler in die Datenbank.
 * Fehler eines Feeds brechen andere Feeds nicht ab.
 */
export async function runFeed(db: pg.Pool, sourceSlug: string, opts: { fetchImpl?: typeof fetch; now?: Date } = {}): Promise<FeedRunResult> {
  const src = (await db.query('select * from sources where slug=$1', [sourceSlug])).rows[0];
  if (!src) throw new Error(`Quelle ${sourceSlug} unbekannt`);
  if (!src.enabled) return { source: sourceSlug, status: 'skipped', error: 'Quelle deaktiviert' };
  if (src.permission_status !== 'granted' && process.env.FEEDS_ALLOW_UNCONFIRMED !== '1') {
    return { source: sourceSlug, status: 'skipped', error: 'Nutzungsfreigabe der Quelle fehlt (permission_status)' };
  }
  const adapter = FEED_ADAPTERS[src.adapter];
  if (!adapter) throw new Error(`Kein Adapter "${src.adapter}"`);
  const now = opts.now ?? new Date();
  const run = await db.query(`insert into import_runs (source_id, kind) values ($1,'feed') returning id`, [src.id]);
  const runId = run.rows[0].id;
  await db.query('update sources set last_run_at=$2 where id=$1', [src.id, now]);
  try {
    const cfg = adapter.parseConfig(src.config);
    const result = await adapter.fetch(cfg, { fetch: opts.fetchImpl ?? fetch, now });
    const stats = await tx(async (c) => {
      const shopId = await ensureShop(c, result.shop);
      return upsertItems(c, { sourceId: src.id, shopId, checkedAt: result.fetchedAt, fullSnapshot: result.complete }, result.items);
    }, db);
    await db.query(`update import_runs set status=$2, finished_at=now(), stats=$3, errors=$4 where id=$1`,
      [runId, result.warnings.length ? 'partial' : 'success', JSON.stringify(stats), JSON.stringify(result.warnings)]);
    await db.query('update sources set last_success_at=$2, last_error=null where id=$1', [src.id, result.fetchedAt]);
    return { source: sourceSlug, status: 'success', stats };
  } catch (e) {
    const msg = (e as Error).message;
    await db.query(`update import_runs set status='failed', finished_at=now(), errors=$2 where id=$1`, [runId, JSON.stringify([msg])]);
    await db.query('update sources set last_error=$2 where id=$1', [src.id, msg]);
    return { source: sourceSlug, status: 'failed', error: msg };
  }
}

/** Alle fälligen Feeds (schedule_minutes gesetzt und seit letztem Lauf abgelaufen). */
export async function runDueFeeds(db: pg.Pool, opts: { fetchImpl?: typeof fetch; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const due = await db.query(
    `select slug from sources where kind='feed' and enabled and schedule_minutes is not null
       and (last_run_at is null or last_run_at < $1::timestamptz - make_interval(mins => schedule_minutes))`, [now]);
  const out: FeedRunResult[] = [];
  for (const r of due.rows) out.push(await runFeed(db, r.slug, opts));
  return out;
}
