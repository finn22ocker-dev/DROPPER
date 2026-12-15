import { suggest } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  await limit(req, 'suggest', 240, 60);
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80);
  return json({ suggestions: q ? await suggest(db(), q) : [] });
});
