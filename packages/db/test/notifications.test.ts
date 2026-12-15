import { beforeAll, describe, expect, it } from 'vitest';
import { registerPushToken, setFollow, setPrefs, setReminder } from '../src/account';
import { sendDueNotifications, type PushSender } from '../src/jobs/notifications';
import { brandId, db, users } from './helpers';

const T = new Date('2027-03-10T17:00:00Z'); // 18:00 Uhr Berlin
const min = (m: number) => new Date(T.getTime() + m * 60_000);
const prefs = { pushEnabled: true, emailEnabled: false, dropReminders: true, followedBrandDrops: false, defaultLeadMinutes: 30, quietStart: null, quietEnd: null, timezone: 'Europe/Berlin' };

function sender() {
  const sent: { to: string; title: string }[] = [];
  const fn: PushSender = async (msgs) => { sent.push(...msgs.map((m) => ({ to: m.to, title: m.title }))); return msgs.map(() => ({ ok: true })); };
  return { fn, sent };
}

let fan: string; let releaseId: string;

beforeAll(async () => {
  fan = (await users()).fan;
  const brand = await brandId('6pm');
  releaseId = (await db().query(`insert into releases (slug, brand_id, title, release_date, release_at, time_confirmed, status, source_url)
    values ('test-notify-drop', $1, 'TEST Drop (nur Test)', '2027-03-10', $2, true, 'announced', 'https://example.com/test') returning id`, [brand, T])).rows[0].id;
  await setPrefs(fan, prefs);
  await registerPushToken(fan, 'ExponentPushToken[test-fan-1]', 'ios');
  await setReminder(fan, releaseId, true, 30);
});

describe('Drop-Erinnerungen', () => {
  it('sendet zum Vorlauf genau einmal, auch bei wiederholten Job-Läufen', async () => {
    const s = sender();
    expect((await sendDueNotifications(db(), s.fn, min(-45))).sent).toBe(0); // zu früh
    expect((await sendDueNotifications(db(), s.fn, min(-25))).sent).toBe(1);
    expect((await sendDueNotifications(db(), s.fn, min(-20))).sent).toBe(0);
    await Promise.all([sendDueNotifications(db(), s.fn, min(-10)), sendDueNotifications(db(), s.fn, min(-10))]); // parallele Läufe
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]!.title).toMatch(/6PM/);
  });

  it('eine Terminverschiebung löst eine neue Erinnerung aus', async () => {
    await db().query(`update releases set release_at=$2, release_date='2027-03-11' where id=$1`, [releaseId, new Date(T.getTime() + 86400_000)]);
    const s = sender();
    expect((await sendDueNotifications(db(), s.fn, new Date(T.getTime() + 86400_000 - 20 * 60_000))).sent).toBe(1);
  });

  it('respektiert Ruhezeiten und abgeschaltete Erinnerungen', async () => {
    await db().query(`update releases set release_at=$2, release_date='2027-03-12' where id=$1`, [releaseId, new Date('2027-03-12T05:00:00Z')]); // 06:00 Berlin
    await setPrefs(fan, { ...prefs, quietStart: 22, quietEnd: 7 });
    const s = sender();
    const r = await sendDueNotifications(db(), s.fn, new Date('2027-03-12T04:40:00Z'));
    expect(r.deferred).toBe(1);
    expect(s.sent).toHaveLength(0);
    await setPrefs(fan, { ...prefs, dropReminders: false });
    expect((await sendDueNotifications(db(), s.fn, new Date('2027-03-12T04:50:00Z'))).due).toBe(0);
    await setPrefs(fan, prefs);
  });

  it('deaktiviert abgemeldete Geräte', async () => {
    await db().query(`update releases set release_at=$2, release_date='2027-03-13' where id=$1`, [releaseId, new Date('2027-03-13T17:00:00Z')]);
    const gone: PushSender = async (msgs) => msgs.map(() => ({ ok: false, error: 'DeviceNotRegistered', deviceNotRegistered: true }));
    const r = await sendDueNotifications(db(), gone, new Date('2027-03-13T16:45:00Z'));
    expect(r.failed).toBe(1);
    const t = await db().query(`select disabled_at from push_tokens where token='ExponentPushToken[test-fan-1]'`);
    expect(t.rows[0].disabled_at).not.toBeNull();
  });

  it('meldet neue Drops gefolgter Marken einmalig', async () => {
    await registerPushToken(fan, 'ExponentPushToken[test-fan-2]', 'android');
    await setPrefs(fan, { ...prefs, followedBrandDrops: true });
    await setFollow(fan, await brandId('pegador'), true);
    await db().query(`insert into releases (slug, brand_id, title, release_date, status, source_url)
      values ('test-follow-drop', (select id from brands where slug='pegador'), 'TEST Pegador Drop', current_date + 3, 'announced', 'https://example.com/t')`);
    const s = sender();
    await sendDueNotifications(db(), s.fn);
    await sendDueNotifications(db(), s.fn);
    expect(s.sent.filter((x) => x.title.includes('Pegador'))).toHaveLength(1);
  });
});
