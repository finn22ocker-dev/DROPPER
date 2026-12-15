import { z } from 'zod';
import { setFavorite } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

type Ctx = { params: Promise<{ id: string }> };
const id = async (ctx: Ctx) => z.string().uuid().parse((await ctx.params).id);

export const PUT = route(async (req: Request, ctx: Ctx) => { await setFavorite(await requireUser(req), await id(ctx), true); return json({ ok: true }); });
export const DELETE = route(async (req: Request, ctx: Ctx) => { await setFavorite(await requireUser(req), await id(ctx), false); return json({ ok: true }); });
