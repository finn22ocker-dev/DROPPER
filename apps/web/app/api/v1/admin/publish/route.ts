import { z } from 'zod';
import { setPublishStatus } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  const b = z.object({ entity: z.enum(['product', 'release', 'brand']), id: z.string().uuid(), status: z.string() }).parse(await req.json());
  await setPublishStatus(db(), admin, b.entity, b.id, b.status);
  return json({ ok: true });
});
