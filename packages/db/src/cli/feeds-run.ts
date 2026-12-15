import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { runDueFeeds, runFeed } from '../feeds/runner';

loadEnv();
const slug = process.argv[2];
const results = slug ? [await runFeed(getPool(), slug)] : await runDueFeeds(getPool());
for (const r of results) console.log(`${r.source}: ${r.status}${r.error ? ` – ${r.error}` : ''}${r.stats ? ` ${JSON.stringify(r.stats)}` : ''}`);
if (!results.length) console.log('Keine fälligen Feeds');
if (results.some((r) => r.status === 'failed')) process.exitCode = 1;
await closePool();
