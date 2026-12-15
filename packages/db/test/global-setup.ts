import pg from 'pg';
import { migrate } from '../src/migrate';
import { seedProduction } from '../src/seed';
import { seedDev } from '../src/seed-dev';

/** Legt die Testdatenbank bei jedem Lauf frisch an: Migrationen, echte Katalogdaten, Testkonten. */
export default async function setup() {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!/test/.test(name)) throw new Error(`Testdatenbank "${name}" muss "test" im Namen tragen`);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
  await admin.connect();
  await admin.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()`, [name]);
  await admin.query(`drop database if exists "${name}"`);
  await admin.query(`create database "${name}"`);
  await admin.end();
  const pool = new pg.Pool({ connectionString: url.toString() });
  const quiet = () => {};
  await migrate(pool, quiet);
  await seedProduction(pool, quiet);
  await seedDev(pool, quiet);
  await pool.end();
}
