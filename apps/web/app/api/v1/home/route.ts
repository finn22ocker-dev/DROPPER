import { getHome, getPlacements } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const tz = new URL(req.url).searchParams.get('tz') ?? 'Europe/Berlin';
  const [home, placements] = await Promise.all([getHome(db(), tz), getPlacements(db(), null)]);
  return json({ ...home, placements });
});
