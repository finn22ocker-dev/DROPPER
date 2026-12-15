import { z } from 'zod';
import { setPaused } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  const { paused } = z.object({ paused: z.boolean() }).parse(await req.json());
  const status = await setPaused(user, (await ctx.params).id, paused);
  return json({ status });
});
