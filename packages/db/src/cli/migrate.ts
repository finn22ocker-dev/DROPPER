import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { migrate } from '../migrate';

loadEnv();
const applied = await migrate(getPool());
console.log(applied.length ? `${applied.length} Migration(en) angewandt` : 'Datenbank ist aktuell');
await closePool();
