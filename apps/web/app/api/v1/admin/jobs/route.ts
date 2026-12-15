import { z } from 'zod';
import { JOBS, runJob } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';
import { deleteObject } from '@/lib/server/storage';

export const POST = route(async (req: Request) => {
  await requireAdmin(req);
  const { job } = z.object({ job: z.enum(JOBS as [string, ...string[]]) }).parse(await req.json());
  return json(await runJob(db(), job as (typeof JOBS)[number], { deleteUpload: deleteObject }));
});
