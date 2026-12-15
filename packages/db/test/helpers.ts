import { getPool } from '../src/client';
import { DEV_USERS } from '../src/seed-dev';

export const db = () => getPool();

export async function userId(email: string): Promise<string> {
  const r = await db().query('select id from auth.users where email=$1', [email]);
  if (!r.rows[0]) throw new Error(`Testkonto ${email} fehlt`);
  return r.rows[0].id;
}
export const users = async () => ({
  admin: await userId(DEV_USERS.admin), brandA: await userId(DEV_USERS.brandA), brandB: await userId(DEV_USERS.brandB), fan: await userId(DEV_USERS.fan),
});
export async function brandId(slug: string): Promise<string> {
  return (await db().query('select id from brands where slug=$1', [slug])).rows[0].id;
}
