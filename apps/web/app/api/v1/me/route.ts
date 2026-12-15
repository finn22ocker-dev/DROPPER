import { getMe } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => json(await getMe(await requireUser(req))));
