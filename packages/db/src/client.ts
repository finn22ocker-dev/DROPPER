import pg from 'pg';

const { Pool } = pg;
// int8/numeric als Zahl liefern (Zähler, Beträge in Cent).
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));
// date als ISO-String (YYYY-MM-DD), nicht als JS-Date mit Zeitzonenverschiebung.
pg.types.setTypeParser(1082, (v) => v);

export type Db = pg.Pool;
export type Tx = pg.PoolClient;
export type Queryable = pg.Pool | pg.PoolClient;

let pool: pg.Pool | null = null;

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL ist nicht gesetzt (siehe .env.example)');
  return url;
}

export function getPool(): pg.Pool {
  if (!pool) {
    pool = new Pool({ connectionString: databaseUrl(), max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
  }
  return pool;
}

export async function closePool() {
  if (pool) { await pool.end(); pool = null; }
}

export async function tx<T>(fn: (c: Tx) => Promise<T>, db: pg.Pool = getPool()): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Führt Abfragen mit der Rolle "authenticated" und den JWT-Claims des Nutzers aus.
 * Dadurch greifen die RLS-Richtlinien – zusätzlich zu den Prüfungen im Server.
 */
export async function asUser<T>(userId: string, fn: (c: Tx) => Promise<T>, db: pg.Pool = getPool()): Promise<T> {
  return tx(async (c) => {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    await c.query('set local role authenticated');
    return fn(c);
  }, db);
}

export async function one<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []): Promise<T | null> {
  const r = await q.query(sql, params);
  return (r.rows[0] as T) ?? null;
}
export async function many<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await q.query(sql, params);
  return r.rows as T[];
}
