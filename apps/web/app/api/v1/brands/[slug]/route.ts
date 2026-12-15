import { getBrand } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { HttpError, json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const tz = new URL(req.url).searchParams.get('tz') ?? 'Europe/Berlin';
  const b = await getBrand(db(), (await ctx.params).slug, tz);
  if (!b) throw new HttpError(404, 'Marke nicht gefunden');
  return json(b);
});
