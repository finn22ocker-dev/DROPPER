import type pg from 'pg';
import type { Me, NotificationPrefs } from '@dropindex/shared';
import { asUser, getPool } from './client';
import { BEST_OFFER_CTE, CARD_COLUMNS, toCard } from './catalog/cards';
import { toRelease } from './catalog/queries';

/** Alle Kontofunktionen laufen mit Nutzer-Claims → RLS erzwingt "nur eigene Zeilen". */

export async function getMe(userId: string, db: pg.Pool = getPool()): Promise<Me | null> {
  return asUser(userId, async (c) => {
    const p = (await c.query('select id, email, role, locale, timezone from profiles where id=$1', [userId])).rows[0];
    if (!p) return null;
    const brands = await c.query(`select b.id, b.slug, b.name, m.role from brand_members m join brands b on b.id=m.brand_id where m.user_id=$1 order by b.name`, [userId]);
    return { ...p, brands: brands.rows } as Me;
  }, db);
}

export async function listFavorites(userId: string, db = getPool()) {
  return asUser(userId, async (c) => {
    const r = await c.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from favorites f join products p on p.id=f.product_id
      join brands b on b.id=p.brand_id left join best on best.product_id=p.id where f.user_id=$1 order by f.created_at desc`, [userId]);
    return r.rows.map(toCard);
  }, db);
}

export async function setFavorite(userId: string, productId: string, on: boolean, db = getPool()) {
  return asUser(userId, async (c) => {
    if (on) await c.query(`insert into favorites (user_id, product_id) values ($1,$2) on conflict do nothing`, [userId, productId]);
    else await c.query(`delete from favorites where user_id=$1 and product_id=$2`, [userId, productId]);
  }, db);
}

export async function listFollows(userId: string, db = getPool()) {
  return asUser(userId, async (c) => (await c.query(`select b.id, b.slug, b.name, b.country, b.segment, b.logo_url from brand_follows f
    join brands b on b.id=f.brand_id where f.user_id=$1 order by b.name`, [userId])).rows, db);
}

export async function setFollow(userId: string, brandId: string, on: boolean, db = getPool()) {
  return asUser(userId, async (c) => {
    if (on) await c.query(`insert into brand_follows (user_id, brand_id) values ($1,$2) on conflict do nothing`, [userId, brandId]);
    else await c.query(`delete from brand_follows where user_id=$1 and brand_id=$2`, [userId, brandId]);
  }, db);
}

export async function listReminders(userId: string, db = getPool()) {
  return asUser(userId, async (c) => {
    const r = await c.query(`select r.id, r.slug, r.title, r.description, r.release_date, r.release_at, r.time_confirmed, r.status,
        r.retail_price_cents, r.image_url, r.source_url, r.editorial_pick, b.slug as brand_slug, b.name as brand_name, null as product_slug,
        rr.lead_minutes
      from release_reminders rr join releases r on r.id=rr.release_id join brands b on b.id=r.brand_id
      where rr.user_id=$1 order by r.release_date`, [userId]);
    return r.rows.map((x) => ({ ...toRelease(x), lead_minutes: x.lead_minutes as number }));
  }, db);
}

export async function setReminder(userId: string, releaseId: string, on: boolean, leadMinutes = 30, db = getPool()) {
  return asUser(userId, async (c) => {
    if (on) {
      await c.query(`insert into release_reminders (user_id, release_id, lead_minutes) values ($1,$2,$3)
        on conflict (user_id, release_id) do update set lead_minutes=excluded.lead_minutes`, [userId, releaseId, leadMinutes]);
    } else {
      await c.query(`delete from release_reminders where user_id=$1 and release_id=$2`, [userId, releaseId]);
    }
  }, db);
}

export async function getUserState(userId: string, db = getPool()) {
  return asUser(userId, async (c) => {
    const [f, b, r] = await Promise.all([
      c.query('select product_id from favorites where user_id=$1', [userId]),
      c.query('select brand_id from brand_follows where user_id=$1', [userId]),
      c.query('select release_id from release_reminders where user_id=$1', [userId]),
    ]);
    return {
      favorites: f.rows.map((x) => x.product_id as string),
      follows: b.rows.map((x) => x.brand_id as string),
      reminders: r.rows.map((x) => x.release_id as string),
    };
  }, db);
}

export async function getPrefs(userId: string, db = getPool()): Promise<NotificationPrefs> {
  return asUser(userId, async (c) => {
    const r = (await c.query(`select n.*, p.timezone from notification_prefs n join profiles p on p.id=n.user_id where n.user_id=$1`, [userId])).rows[0];
    return {
      pushEnabled: r?.push_enabled ?? true, emailEnabled: r?.email_enabled ?? false, dropReminders: r?.drop_reminders ?? true,
      followedBrandDrops: r?.followed_brand_drops ?? true, defaultLeadMinutes: r?.default_lead_minutes ?? 30,
      quietStart: r?.quiet_start ?? null, quietEnd: r?.quiet_end ?? null, timezone: r?.timezone ?? 'Europe/Berlin',
    };
  }, db);
}

export async function setPrefs(userId: string, p: NotificationPrefs, db = getPool()) {
  return asUser(userId, async (c) => {
    await c.query(`insert into notification_prefs (user_id, push_enabled, email_enabled, drop_reminders, followed_brand_drops, default_lead_minutes, quiet_start, quiet_end, updated_at)
      values ($1,$2,$3,$4,$5,$6,$7,$8,now())
      on conflict (user_id) do update set push_enabled=excluded.push_enabled, email_enabled=excluded.email_enabled, drop_reminders=excluded.drop_reminders,
        followed_brand_drops=excluded.followed_brand_drops, default_lead_minutes=excluded.default_lead_minutes, quiet_start=excluded.quiet_start,
        quiet_end=excluded.quiet_end, updated_at=now()`,
      [userId, p.pushEnabled, p.emailEnabled, p.dropReminders, p.followedBrandDrops, p.defaultLeadMinutes, p.quietStart, p.quietEnd]);
    await c.query(`update profiles set timezone=$2 where id=$1`, [userId, p.timezone]);
  }, db);
}

export async function registerPushToken(userId: string, token: string, platform: 'ios' | 'android' | 'web', db = getPool()) {
  // Token kann zuvor einem anderen Konto gehört haben (Gerätewechsel) → als Server übernehmen, nicht per RLS.
  await db.query(`insert into push_tokens (token, user_id, platform) values ($1,$2,$3)
    on conflict (token) do update set user_id=excluded.user_id, platform=excluded.platform, last_seen_at=now(), disabled_at=null`,
    [token, userId, platform]);
}
