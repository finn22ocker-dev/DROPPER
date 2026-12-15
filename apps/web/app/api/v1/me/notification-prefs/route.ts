import { NotificationPrefsSchema } from '@dropindex/shared';
import { getPrefs, setPrefs } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { HttpError, json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => json(await getPrefs(await requireUser(req))));
export const PUT = route(async (req: Request) => {
  const user = await requireUser(req);
  const p = NotificationPrefsSchema.parse(await req.json());
  try { new Intl.DateTimeFormat('de', { timeZone: p.timezone }); } catch { throw new HttpError(400, 'Unbekannte Zeitzone'); }
  await setPrefs(user, p);
  return json({ ok: true });
});
