import { SignJWT, jwtVerify, createRemoteJWKSet, type JWTPayload } from 'jose';

/**
 * Tokens im Supabase-Format (sub, role=authenticated, aud=authenticated).
 * - AUTH_PROVIDER=local: Server signiert selbst mit AUTH_JWT_SECRET (HS256).
 * - AUTH_PROVIDER=supabase: Verifikation über JWKS des Supabase-Projekts oder SUPABASE_JWT_SECRET.
 */
const enc = (s: string) => new TextEncoder().encode(s);

export async function signAccessToken(userId: string, email: string | null, secret: string, ttlSeconds = 60 * 60 * 24 * 7) {
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setAudience('authenticated')
    .setIssuer('dropindex-local')
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(enc(secret));
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

export async function verifyAccessToken(token: string, env: NodeJS.ProcessEnv = process.env): Promise<JWTPayload & { sub: string }> {
  const provider = env.AUTH_PROVIDER ?? 'local';
  let payload: JWTPayload;
  if (provider === 'supabase') {
    if (env.SUPABASE_JWT_SECRET) {
      ({ payload } = await jwtVerify(token, enc(env.SUPABASE_JWT_SECRET), { audience: 'authenticated' }));
    } else {
      jwks ??= createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));
      ({ payload } = await jwtVerify(token, jwks, { audience: 'authenticated' }));
    }
  } else {
    const secret = env.AUTH_JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('AUTH_JWT_SECRET fehlt oder ist zu kurz');
    ({ payload } = await jwtVerify(token, enc(secret), { audience: 'authenticated', issuer: 'dropindex-local' }));
  }
  if (!payload.sub) throw new Error('Token ohne sub');
  return payload as JWTPayload & { sub: string };
}
