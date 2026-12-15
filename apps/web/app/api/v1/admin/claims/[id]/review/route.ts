import { z } from 'zod';
import { reviewClaim } from '@dropindex/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireAdmin(req);
  const b = z.object({ approve: z.boolean(), reason: z.string().max(500).nullable().optional() }).parse(await req.json());
  await reviewClaim(admin, (await ctx.params).id, b.approve, b.reason ?? null);
  return json({ ok: true });
});
