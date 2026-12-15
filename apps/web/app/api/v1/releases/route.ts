import { listReleases, type ReleaseRange } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const u = new URL(req.url).searchParams;
  const range = (['today', 'week', 'upcoming', 'all'].includes(u.get('range') ?? '') ? u.get('range') : 'all') as ReleaseRange;
  return json({ releases: await listReleases(db(), { range, tz: u.get('tz') ?? 'Europe/Berlin' }) });
});
