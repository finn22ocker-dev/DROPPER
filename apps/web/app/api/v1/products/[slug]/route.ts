import { getProduct } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { HttpError, json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (_req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const p = await getProduct(db(), (await ctx.params).slug);
  if (!p) throw new HttpError(404, 'Produkt nicht gefunden');
  return json(p);
});
