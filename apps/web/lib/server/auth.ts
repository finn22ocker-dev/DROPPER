import 'server-only';
import { cookies, headers } from 'next/headers';
import { getMe, verifyAccessToken } from '@dropindex/db';
import { HttpError } from './http';

export const SESSION_COOKIE = 'di_session';

async function tokenFromRequest(req?: Request): Promise<{ token: string | null; viaCookie: boolean }> {
  const h = req ? req.headers : await headers();
  const auth = h.get('authorization');
  if (auth?.startsWith('Bearer ')) return { token: auth.slice(7), viaCookie: false };
  const c = await cookies();
  return { token: c.get(SESSION_COOKIE)?.value ?? null, viaCookie: true };
}

/** Liefert die Nutzer-ID oder null. Bei Cookie-Auth müssen ändernde Anfragen den CSRF-Header tragen. */
export async function getUserId(req?: Request): Promise<string | null> {
  const { token, viaCookie } = await tokenFromRequest(req);
  if (!token) return null;
  try {
    const payload = await verifyAccessToken(token);
    if (req && viaCookie && !['GET', 'HEAD'].includes(req.method) && req.headers.get('x-dropindex-csrf') !== '1') {
      throw new HttpError(403, 'CSRF-Header fehlt');
    }
    return payload.sub;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

export async function requireUser(req: Request): Promise<string> {
  const id = await getUserId(req);
  if (!id) throw new HttpError(401, 'Anmeldung erforderlich');
  return id;
}

export async function requireAdmin(req: Request): Promise<string> {
  const id = await requireUser(req);
  const me = await getMe(id);
  if (me?.role !== 'admin') throw new HttpError(403, 'Nur für Admins');
  return id;
}

/** Für Server-Komponenten. */
export async function currentUser() {
  const id = await getUserId();
  return id ? getMe(id) : null;
}
