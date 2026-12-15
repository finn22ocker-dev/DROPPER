import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { migrate } from '../migrate';
import { seedProduction } from '../seed';
import { seedDev } from '../seed-dev';

loadEnv();
const db = getPool();
await migrate(db, () => {});
await seedProduction(db);
if (process.argv.includes('--dev')) {
  if (process.env.APP_ENV === 'production') throw new Error('Dev-Seed ist in Produktion gesperrt');
  await seedDev(db);
}
await closePool();
