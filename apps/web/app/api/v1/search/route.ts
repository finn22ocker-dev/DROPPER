import { parseSearchParams } from '@dropindex/shared';
import { getPlacements, searchProducts } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  await limit(req, 'search', 120, 60);
  const params = parseSearchParams(new URL(req.url).searchParams);
  const res = await searchProducts(db(), params);
  // Gesponserte Deals werden getrennt geliefert; die organische Reihenfolge bleibt unverändert.
  const sponsored = params.deals ? (await getPlacements(db(), 'deals_sponsored')).filter((p) => p.product) : [];
  return json({ ...res, sponsored });
});
