import { existsSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

/** Setzt Login-Rate-Limits der lokalen Dev-Datenbank zurück, damit wiederholte E2E-Läufe nicht gedrosselt werden. */
export default async function setup() {
  const env = path.resolve(process.cwd(), '../../.env');
  if (existsSync(env)) process.loadEnvFile(env);
  if (process.env.APP_ENV === 'production' || !process.env.DATABASE_URL) return;
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query(`delete from rate_limits`);
  await c.end();
}
