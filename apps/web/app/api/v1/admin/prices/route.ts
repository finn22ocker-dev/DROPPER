import { z } from 'zod';
import { AD_FORMATS } from '@dropindex/shared';
import { setAdPrice } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const PUT = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  const b = z.object({ format: z.enum(AD_FORMATS), durationDays: z.number().int().min(1).max(90), priceCents: z.number().int().min(100), active: z.boolean() }).parse(await req.json());
  await setAdPrice(db(), admin, b.format, b.durationDays, b.priceCents, b.active);
  return json({ ok: true });
});
