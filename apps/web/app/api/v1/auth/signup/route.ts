import { CredentialsSchema } from '@dropindex/shared';
import { createLocalUser, signAccessToken } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { HttpError, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';
import { sessionResponse } from '@/lib/server/session';

export const POST = route(async (req: Request) => {
  await limit(req, 'auth', 10, 600);
  if ((process.env.AUTH_PROVIDER ?? 'local') !== 'local') throw new HttpError(400, 'Registrierung erfolgt über Supabase Auth');
  const { email, password } = CredentialsSchema.parse(await req.json());
  const exists = await db().query('select 1 from auth.users where email=lower($1)', [email]);
  if (exists.rowCount) throw new HttpError(409, 'Konto existiert bereits');
  const id = await createLocalUser(db(), email, password);
  return sessionResponse(await signAccessToken(id, email, process.env.AUTH_JWT_SECRET!), 201);
});


