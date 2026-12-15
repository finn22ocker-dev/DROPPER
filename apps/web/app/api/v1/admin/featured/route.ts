import { z } from 'zod';
import { setFeaturedBrands } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const PUT = route(async (req: Request) => {
  await requireAdmin(req);
  const { slugs } = z.object({ slugs: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(24) }).parse(await req.json());
  await setFeaturedBrands(db(), slugs);
  return json({ ok: true });
});
