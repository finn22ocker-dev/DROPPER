import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { JOBS, runJob, type JobName } from '../jobs/run';

/**
 * Hintergrundjobs.
 *   pnpm jobs <job>          einmalig (campaigns | notifications | feeds | cleanup | all)
 *   pnpm jobs --loop         Dauerbetrieb für einen Worker-Prozess (Intervalle siehe unten)
 * In Produktion alternativ per Cron-HTTP-Aufruf: GET /api/cron/<job> mit Authorization: Bearer $CRON_SECRET.
 */
loadEnv();
const INTERVAL_SEC: Record<JobName, number> = { campaigns: 60, notifications: 60, feeds: 15 * 60, cleanup: 5 * 60 };
const db = getPool();
const arg = process.argv[2];

if (arg === '--loop') {
  const last: Partial<Record<JobName, number>> = {};
  console.log('Job-Worker gestartet');
  for (;;) {
    for (const job of JOBS) {
      if (Date.now() - (last[job] ?? 0) >= INTERVAL_SEC[job] * 1000) {
        last[job] = Date.now();
        const r = await runJob(db, job);
        console.log(new Date().toISOString(), job, r.status, r.status === 'failed' ? r.error : JSON.stringify(r.details));
      }
    }
    await new Promise((res) => setTimeout(res, 5000));
  }
} else {
  const jobs = arg === 'all' || !arg ? JOBS : [arg as JobName];
  for (const j of jobs) {
    if (!JOBS.includes(j)) { console.error(`Unbekannter Job ${j}`); process.exitCode = 2; continue; }
    const r = await runJob(db, j);
    console.log(j, r.status, r.status === 'failed' ? r.error : JSON.stringify(r.details));
    if (r.status === 'failed') process.exitCode = 1;
  }
  await closePool();
}
