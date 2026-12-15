import { z } from 'zod';
import { createEditorialRelease, setReleaseFields } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  return json(await createEditorialRelease(db(), admin, await req.json()), { status: 201 });
});

export const PATCH = route(async (req: Request) => {
  await requireAdmin(req);
  const b = z.object({ id: z.string().uuid(), status: z.enum(['announced', 'live', 'sold_out', 'postponed', 'cancelled']).optional(), editorialPick: z.boolean().optional() }).parse(await req.json());
  await setReleaseFields(db(), b.id, b);
  return json({ ok: true });
});
