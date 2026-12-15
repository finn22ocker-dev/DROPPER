import { z } from 'zod';
import { setReminder } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

type Ctx = { params: Promise<{ id: string }> };
const id = async (ctx: Ctx) => z.string().uuid().parse((await ctx.params).id);
const Body = z.object({ leadMinutes: z.number().int().min(0).max(10080).default(30) });

export const PUT = route(async (req: Request, ctx: Ctx) => {
  const body = Body.parse(await req.json().catch(() => ({})));
  await setReminder(await requireUser(req), await id(ctx), true, body.leadMinutes);
  return json({ ok: true });
});
export const DELETE = route(async (req: Request, ctx: Ctx) => { await setReminder(await requireUser(req), await id(ctx), false); return json({ ok: true }); });
