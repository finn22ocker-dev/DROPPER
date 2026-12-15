import { z } from 'zod';
import { runFeed, setSourcePermission } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  const b = z.discriminatedUnion('action', [
    z.object({ action: z.literal('run'), slug: z.string() }),
    z.object({ action: z.literal('permission'), id: z.string().uuid(), status: z.enum(['granted', 'pending', 'revoked']), note: z.string().min(3).max(500) }),
  ]).parse(await req.json());
  if (b.action === 'run') return json(await runFeed(db(), b.slug));
  await setSourcePermission(db(), admin, b.id, b.status, b.note);
  return json({ ok: true });
});
