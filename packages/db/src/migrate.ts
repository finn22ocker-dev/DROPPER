import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type pg from 'pg';

export const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

/** Wendet alle noch nicht angewandten SQL-Migrationen in Dateinamen-Reihenfolge an. */
export async function migrate(db: pg.Pool, log: (m: string) => void = console.log): Promise<string[]> {
  await db.query(`create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query('select name from public.schema_migrations')).rows.map((r) => r.name as string));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, f), 'utf8');
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(sql);
      await c.query('insert into public.schema_migrations(name) values ($1)', [f]);
      await c.query('commit');
      applied.push(f);
      log(`✓ ${f}`);
    } catch (e) {
      await c.query('rollback');
      throw new Error(`Migration ${f} fehlgeschlagen: ${(e as Error).message}`, { cause: e });
    } finally {
      c.release();
    }
  }
  return applied;
}
