import type pg from 'pg';

export interface PushMessage { to: string; title: string; body: string; data?: Record<string, unknown>; sound?: 'default' }
export type PushSender = (messages: PushMessage[]) => Promise<{ ok: boolean; error?: string; deviceNotRegistered?: boolean }[]>;

/** Versand über die Expo Push API (https://docs.expo.dev/push-notifications/sending-notifications/). */
export function expoPushSender(fetchImpl: typeof fetch = fetch, accessToken = process.env.EXPO_ACCESS_TOKEN): PushSender {
  return async (messages) => {
    const out: { ok: boolean; error?: string; deviceNotRegistered?: boolean }[] = [];
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      const res = await fetchImpl('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) { chunk.forEach(() => out.push({ ok: false, error: `HTTP ${res.status}` })); continue; }
      const json = (await res.json()) as { data?: { status: string; message?: string; details?: { error?: string } }[] };
      (json.data ?? []).forEach((t) => out.push(t.status === 'ok'
        ? { ok: true }
        : { ok: false, error: t.message ?? t.details?.error, deviceNotRegistered: t.details?.error === 'DeviceNotRegistered' }));
    }
    return out;
  };
}

function localHour(now: Date, tz: string) {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(now));
}
function inQuietHours(now: Date, tz: string, start: number | null, end: number | null) {
  if (start === null || end === null || start === end) return false;
  const h = localHour(now, tz);
  return start < end ? h >= start && h < end : h >= start || h < end;
}

interface Due { user_id: string; dedupe_key: string; kind: string; title: string; body: string; data: Record<string, unknown>; tz: string; quiet_start: number | null; quiet_end: number | null }

/**
 * Findet fällige Benachrichtigungen:
 *  - Drop-Erinnerung mit bestätigter Uhrzeit: lead_minutes vor release_at (Schlüssel enthält release_at → Verschiebung = neue Erinnerung)
 *  - Drop-Erinnerung ohne Uhrzeit: am Release-Tag ab 09:00 Uhr Ortszeit des Nutzers
 *  - Neuer Release einer gefolgten Marke (einmalig, innerhalb von 48 h nach Veröffentlichung)
 * Bereits protokollierte Schlüssel (notification_log) werden nie erneut gesendet.
 */
export async function findDueNotifications(db: pg.Pool | pg.PoolClient, now: Date): Promise<Due[]> {
  const r = await db.query(`
    with prefs as (
      select p.id as user_id, p.timezone as tz, n.push_enabled, n.drop_reminders, n.followed_brand_drops, n.quiet_start, n.quiet_end
      from profiles p join notification_prefs n on n.user_id = p.id where n.push_enabled
    )
    select pr.user_id, 'reminder:' || r.id || ':' || to_char(r.release_at at time zone 'UTC', 'YYYYMMDDHH24MI') as dedupe_key, 'drop_reminder' as kind,
      b.name || ': Drop startet bald' as title, r.title || ' – ' || to_char(r.release_at at time zone pr.tz, 'HH24:MI') || ' Uhr' as body,
      json_build_object('url', '/release/' || r.slug, 'release_id', r.id) as data, pr.tz, pr.quiet_start, pr.quiet_end
    from release_reminders rr join prefs pr on pr.user_id = rr.user_id and pr.drop_reminders
    join releases r on r.id = rr.release_id and r.publish_status='published' and r.status in ('announced','live')
    join brands b on b.id = r.brand_id
    where r.time_confirmed and r.release_at is not null
      and $1::timestamptz >= r.release_at - make_interval(mins => rr.lead_minutes) and $1::timestamptz < r.release_at + interval '15 minutes'
    union all
    select pr.user_id, 'reminder-day:' || r.id || ':' || r.release_date, 'drop_reminder',
      b.name || ': Heute ist Drop-Tag', r.title || ' – Uhrzeit noch offen',
      json_build_object('url', '/release/' || r.slug, 'release_id', r.id), pr.tz, pr.quiet_start, pr.quiet_end
    from release_reminders rr join prefs pr on pr.user_id = rr.user_id and pr.drop_reminders
    join releases r on r.id = rr.release_id and r.publish_status='published' and r.status in ('announced','live')
    join brands b on b.id = r.brand_id
    where not r.time_confirmed and r.release_date = ($1::timestamptz at time zone pr.tz)::date
      and extract(hour from ($1::timestamptz at time zone pr.tz)) >= 9
    union all
    select pr.user_id, 'brand-drop:' || r.id, 'followed_brand_drop',
      'Neuer Drop von ' || b.name, r.title || ' – ' || to_char(r.release_date, 'DD.MM.YYYY'),
      json_build_object('url', '/release/' || r.slug, 'release_id', r.id), pr.tz, pr.quiet_start, pr.quiet_end
    from brand_follows f join prefs pr on pr.user_id = f.user_id and pr.followed_brand_drops
    join releases r on r.brand_id = f.brand_id and r.publish_status='published' and r.created_at > $1::timestamptz - interval '48 hours'
      and r.release_date >= ($1::timestamptz at time zone pr.tz)::date
    join brands b on b.id = r.brand_id
  `, [now]);
  const sent = await db.query(`select user_id, dedupe_key from notification_log where dedupe_key = any($1::text[])`, [r.rows.map((x) => x.dedupe_key)]);
  const done = new Set(sent.rows.map((x) => `${x.user_id}|${x.dedupe_key}`));
  return (r.rows as Due[]).filter((d) => !done.has(`${d.user_id}|${d.dedupe_key}`));
}

export async function sendDueNotifications(db: pg.Pool, sender: PushSender, now = new Date()) {
  const due = await findDueNotifications(db, now);
  const stats = { due: due.length, sent: 0, failed: 0, deferred: 0, noDevice: 0 };
  for (const d of due) {
    if (inQuietHours(now, d.tz, d.quiet_start, d.quiet_end)) { stats.deferred++; continue; }
    // Schlüssel zuerst reservieren: parallele Läufe senden nie doppelt.
    const claim = await db.query(`insert into notification_log (user_id, dedupe_key, kind, payload) values ($1,$2,$3,$4)
      on conflict (user_id, dedupe_key) do nothing returning id`, [d.user_id, d.dedupe_key, d.kind, JSON.stringify({ title: d.title, body: d.body, data: d.data })]);
    if (!claim.rowCount) continue;
    const logId = claim.rows[0].id;
    const tokens = (await db.query(`select token from push_tokens where user_id=$1 and disabled_at is null and platform in ('ios','android')`, [d.user_id])).rows;
    if (!tokens.length) {
      await db.query(`update notification_log set status='skipped', error='Kein Push-Gerät registriert' where id=$1`, [logId]);
      stats.noDevice++;
      continue;
    }
    try {
      const results = await sender(tokens.map((t) => ({ to: t.token, title: d.title, body: d.body, data: d.data, sound: 'default' })));
      for (const [i, res] of results.entries()) {
        if (res.deviceNotRegistered) await db.query(`update push_tokens set disabled_at=now() where token=$1`, [tokens[i]!.token]);
      }
      const ok = results.some((x) => x.ok);
      await db.query(`update notification_log set status=$2, sent_at=case when $2='sent' then now() end, error=$3 where id=$1`,
        [logId, ok ? 'sent' : 'failed', ok ? null : results.map((x) => x.error).filter(Boolean).join('; ') || 'Versand fehlgeschlagen']);
      if (ok) stats.sent++; else stats.failed++;
    } catch (e) {
      await db.query(`update notification_log set status='failed', error=$2 where id=$1`, [logId, (e as Error).message]);
      stats.failed++;
    }
  }
  return stats;
}
