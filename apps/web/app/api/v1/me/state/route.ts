import { getUserState } from '@dropindex/db';
import { getUserId } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const id = await getUserId(req);
  return json(id ? { signedIn: true, ...(await getUserState(id)) } : { signedIn: false, favorites: [], follows: [], reminders: [] });
});
