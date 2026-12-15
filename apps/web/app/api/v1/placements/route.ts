import { AD_FORMATS } from '@dropindex/shared';
import { getPlacements } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const f = new URL(req.url).searchParams.get('format');
  const format = AD_FORMATS.find((x) => x === f) ?? null;
  return json({ placements: await getPlacements(db(), format) }, { headers: { 'cache-control': 'no-store' } });
});
