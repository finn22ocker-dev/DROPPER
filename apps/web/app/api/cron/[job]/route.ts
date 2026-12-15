import { JOBS, runJob, type JobName } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { deleteObject } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Für Vercel Cron / Supabase pg_cron / externe Scheduler. Authorization: Bearer $CRON_SECRET */
export async function GET(req: Request, ctx: { params: Promise<{ job: string }> }) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { job } = await ctx.params;
  const jobs = job === 'all' ? JOBS : JOBS.includes(job as JobName) ? [job as JobName] : [];
  if (!jobs.length) return new Response('Unbekannter Job', { status: 404 });
  const results = [];
  for (const j of jobs) results.push(await runJob(db(), j, { deleteUpload: deleteObject }));
  return Response.json({ results }, { status: results.some((r) => r.status === 'failed') ? 500 : 200 });
}
