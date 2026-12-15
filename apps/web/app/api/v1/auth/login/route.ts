import { CredentialsSchema } from '@dropindex/shared';
import { authenticateLocal, ensureProfile, signAccessToken } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { HttpError, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';
import { sessionResponse } from '@/lib/server/session';

export const POST = route(async (req: Request) => {
  await limit(req, 'auth', 10, 600);
  const { email, password } = CredentialsSchema.parse(await req.json());
  if ((process.env.AUTH_PROVIDER ?? 'local') === 'supabase') {
    const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: process.env.SUPABASE_ANON_KEY!, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new HttpError(401, 'E-Mail oder Passwort falsch');
    const body = await res.json();
    await ensureProfile(db(), body.user.id, body.user.email);
    return sessionResponse(body.access_token);
  }
  const id = await authenticateLocal(db(), email, password);
  if (!id) throw new HttpError(401, 'E-Mail oder Passwort falsch');
  return sessionResponse(await signAccessToken(id, email, process.env.AUTH_JWT_SECRET!));
});
