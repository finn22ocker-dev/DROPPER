import type { Queryable } from '../client';
import { hashPassword, verifyPassword } from './password';

/** Lokaler Auth-Adapter (AUTH_PROVIDER=local). Mit Supabase übernimmt Supabase Auth diese Aufgaben. */
export async function createLocalUser(q: Queryable, email: string, password: string, role: 'user' | 'admin' = 'user') {
  const hash = await hashPassword(password);
  const r = await q.query(
    `insert into auth.users (email, encrypted_password) values (lower($1), $2)
     on conflict (email) do update set encrypted_password = excluded.encrypted_password returning id`, [email, hash]);
  const id = r.rows[0].id as string;
  await ensureProfile(q, id, email, role);
  return id;
}

export async function ensureProfile(q: Queryable, id: string, email: string | null, role?: 'user' | 'admin') {
  await q.query(
    `insert into profiles (id, email, role) values ($1, lower($2), coalesce($3,'user'))
     on conflict (id) do update set email = coalesce(excluded.email, profiles.email), role = coalesce($3, profiles.role)`,
    [id, email, role ?? null]);
  await q.query(`insert into notification_prefs (user_id) values ($1) on conflict do nothing`, [id]);
}

export async function authenticateLocal(q: Queryable, email: string, password: string): Promise<string | null> {
  const r = await q.query('select id, encrypted_password from auth.users where email = lower($1)', [email]);
  const row = r.rows[0];
  if (!row) { await hashPassword(password); return null; } // gleiche Laufzeit wie bei vorhandenem Konto
  return (await verifyPassword(password, row.encrypted_password)) ? row.id : null;
}
