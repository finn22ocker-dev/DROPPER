import Stripe from 'stripe';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  AdError, advanceCampaigns, createCampaign, getPlacements, handleStripeEvent, listBrandCampaigns, recordEvent, reviewCampaign,
  setPaused, startCheckout, submitClaim, reviewClaim, type StripeLike,
} from '../src/ads/campaigns';
import { asUser } from '../src/client';
import { brandId, db, users } from './helpers';

const WEBHOOK_SECRET = 'whsec_test_dropindex';
const urls = { success: 'https://example.test/ok', cancel: 'https://example.test/cancel' };
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);

/** Stripe-Checkout ohne Netzwerk: gibt Sessions zurück und merkt sich die übergebenen Parameter. */
function fakeStripe() {
  const calls: Record<string, any>[] = [];
  const s: StripeLike & { calls: typeof calls } = {
    calls,
    checkout: { sessions: { create: async (p) => { calls.push(p); return { id: `cs_test_${calls.length}_${Math.random().toString(36).slice(2, 8)}`, url: 'https://checkout.stripe.test/x' }; } } },
  };
  return s;
}

/** Baut ein signiertes Webhook-Event und prüft es wie die Web-Route mit dem offiziellen Stripe-SDK. */
function signedEvent(id: string, type: string, object: Record<string, unknown>) {
  const payload = JSON.stringify({ id, object: 'event', type, data: { object } });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return Stripe.webhooks.constructEvent(payload, header, WEBHOOK_SECRET) as unknown as { id: string; type: string; data: { object: Record<string, any> } };
}

let u: Awaited<ReturnType<typeof users>>;
let A: string; let B: string;

beforeAll(async () => {
  u = await users();
  A = await brandId('testmarke-a');
  B = await brandId('testmarke-b');
});

async function approvedBanner(userId: string, brand: string, start: string, title = 'Test-Banner') {
  const c = await createCampaign(userId, { brandId: brand, format: 'home_banner', startDate: start, durationDays: 7, title,
    targetUrl: 'https://example.com/ziel', creativePath: `${brand}/test.png` });
  await reviewCampaign(u.admin, c.id, true, null);
  return c;
}
async function pay(campaignId: string, stripe = fakeStripe(), evtId = `evt_${Math.random().toString(36).slice(2)}`) {
  await startCheckout(await ownerOf(campaignId), campaignId, stripe, urls);
  const p = stripe.calls.at(-1)!;
  const session = (await db().query(`select stripe_session_id from payments where campaign_id=$1 order by created_at desc limit 1`, [campaignId])).rows[0].stripe_session_id;
  const evt = signedEvent(evtId, 'checkout.session.completed', { id: session, object: 'checkout.session', payment_status: 'paid', metadata: p.metadata, client_reference_id: campaignId, payment_intent: 'pi_test' });
  return { evt, result: await handleStripeEvent(evt) };
}
async function ownerOf(campaignId: string) {
  return (await db().query(`select m.user_id from campaigns c join brand_members m on m.brand_id=c.brand_id where c.id=$1 limit 1`, [campaignId])).rows[0].user_id;
}

describe('Werbebuchung', () => {
  it('Preis kommt vom Server, Checkout erst nach Freigabe, Zahlung nur per Webhook bestätigt, Wiederholung idempotent', async () => {
    const c = await createCampaign(u.brandA, { brandId: A, format: 'home_banner', startDate: day(2), durationDays: 7, title: 'Winter Drop',
      targetUrl: 'https://example.com/a', creativePath: `${A}/a.png`, price_cents: 1 } as never);
    expect(c.price_cents).toBe(49000);
    await expect(startCheckout(u.brandA, c.id, fakeStripe(), urls)).rejects.toThrow(/Freigabe/);
    await reviewCampaign(u.admin, c.id, true, null);

    const stripe = fakeStripe();
    await startCheckout(u.brandA, c.id, stripe, urls);
    expect(stripe.calls[0]!.line_items[0].price_data.unit_amount).toBe(49000);
    let row = (await db().query('select status, payment_status from campaigns where id=$1', [c.id])).rows[0];
    expect(row).toEqual({ status: 'approved', payment_status: 'pending' }); // Rückkehr von Stripe allein bestätigt nichts

    const session = (await db().query(`select stripe_session_id from payments where campaign_id=$1`, [c.id])).rows[0].stripe_session_id;
    const evt = signedEvent('evt_paid_1', 'checkout.session.completed', { id: session, payment_status: 'paid', metadata: stripe.calls[0]!.metadata, client_reference_id: c.id });
    expect(await handleStripeEvent(evt)).toBe('processed');
    expect(await handleStripeEvent(evt)).toBe('duplicate'); // gleiches Event erneut zugestellt
    const again = signedEvent('evt_paid_1b', 'checkout.session.completed', { id: session, payment_status: 'paid', metadata: stripe.calls[0]!.metadata, client_reference_id: c.id });
    expect(await handleStripeEvent(again)).toBe('duplicate'); // anderes Event, gleiche Zahlung
    row = (await db().query('select status, payment_status from campaigns where id=$1', [c.id])).rows[0];
    expect(row).toEqual({ status: 'scheduled', payment_status: 'paid' });
    const res = await db().query(`select count(*)::int as n from ad_slot_reservations where campaign_id=$1 and state='confirmed'`, [c.id]);
    expect(res.rows[0].n).toBe(1);
  });

  it('lehnt gefälschte Webhook-Signaturen ab', () => {
    const payload = JSON.stringify({ id: 'evt_fake', type: 'checkout.session.completed', data: { object: {} } });
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_falsch' });
    expect(() => Stripe.webhooks.constructEvent(payload, header, WEBHOOK_SECRET)).toThrow();
  });

  it('exklusiver Slot wird bei gleichzeitiger Zahlung nie doppelt vergeben', async () => {
    const a = await approvedBanner(u.brandA, A, day(20));
    const b = await approvedBanner(u.brandB, B, day(22));
    const results = await Promise.allSettled([
      startCheckout(u.brandA, a.id, fakeStripe(), urls),
      startCheckout(u.brandB, b.id, fakeStripe(), urls),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect((failed.reason as AdError).code).toBe('slot_taken');
  });

  it('ein abgelaufener, unbezahlter Hold gibt den Slot wieder frei', async () => {
    const a = await approvedBanner(u.brandA, A, day(40));
    const b = await approvedBanner(u.brandB, B, day(40));
    await startCheckout(u.brandA, a.id, fakeStripe(), urls);
    await expect(startCheckout(u.brandB, b.id, fakeStripe(), urls)).rejects.toThrow(/belegt/);
    const later = new Date(Date.now() + 36 * 60_000); // Hold: 35 Minuten
    await advanceCampaigns(db(), later);
    await expect(startCheckout(u.brandB, b.id, fakeStripe(), urls, undefined, later)).resolves.toBeTruthy();
    const ca = (await db().query('select payment_status from campaigns where id=$1', [a.id])).rows[0];
    expect(ca.payment_status).toBe('unpaid');
  });

  it('nur bezahlte, laufende, nicht pausierte Kampagnen werden ausgespielt – mit Kennzeichnung', async () => {
    const paid = await approvedBanner(u.brandA, A, day(60), 'Bezahlt');
    const unpaid = await approvedBanner(u.brandB, B, day(68), 'Unbezahlt');
    await pay(paid.id);
    const during = new Date(paid.starts_at.getTime() + 3600_000);
    let ids = (await getPlacements(db(), 'home_banner', during)).map((p) => p.campaign_id);
    expect(ids).toContain(paid.id);
    expect((await getPlacements(db(), 'home_banner', during)).find((p) => p.campaign_id === paid.id)?.label).toBe('Anzeige');
    expect((await getPlacements(db(), 'home_banner', new Date(unpaid.starts_at.getTime() + 3600_000))).map((p) => p.campaign_id)).not.toContain(unpaid.id);

    await setPaused(u.brandA, paid.id, true);
    ids = (await getPlacements(db(), 'home_banner', during)).map((p) => p.campaign_id);
    expect(ids).not.toContain(paid.id);
    await setPaused(u.brandA, paid.id, false);
    expect((await getPlacements(db(), 'home_banner', during)).map((p) => p.campaign_id)).toContain(paid.id);

    const after = new Date(paid.ends_at.getTime() + 1000);
    expect((await getPlacements(db(), 'home_banner', after)).map((p) => p.campaign_id)).not.toContain(paid.id);
    await advanceCampaigns(db(), new Date(unpaid.ends_at.getTime() + 1000));
    expect((await db().query('select status from campaigns where id=$1', [unpaid.id])).rows[0].status).toBe('expired');
  });

  it('zählt Impressionen und Klicks ohne offensichtliche Doppelzählung', async () => {
    const c = await approvedBanner(u.brandA, A, day(80), 'Statistik');
    await pay(c.id);
    const t = new Date(c.starts_at.getTime() + 3600_000);
    expect((await recordEvent(db(), 'impression', c.id, 'viewer-1', 'home', t)).counted).toBe(true);
    expect((await recordEvent(db(), 'impression', c.id, 'viewer-1', 'home', new Date(t.getTime() + 60_000))).counted).toBe(false);
    expect((await recordEvent(db(), 'impression', c.id, 'viewer-2', 'home', t)).counted).toBe(true);
    expect((await recordEvent(db(), 'click', c.id, 'viewer-1', undefined, t)).counted).toBe(true);
    const list = await listBrandCampaigns(u.brandA, A);
    const s = list.find((x) => x.id === c.id)!;
    expect([s.impressions, s.clicks, s.ctr]).toEqual([2, 1, 50]);
    // Nicht ausgespielte Kampagnen zählen nicht
    expect((await recordEvent(db(), 'impression', c.id, 'viewer-3', 'home', new Date(c.ends_at.getTime() + 1000))).counted).toBe(false);
  });

  it('Marke A kann Kampagnen und Statistiken von Marke B weder lesen noch ändern (Server + RLS)', async () => {
    const b = await approvedBanner(u.brandB, B, day(100), 'Nur B');
    await expect(listBrandCampaigns(u.brandA, B)).rejects.toThrow(/Kein Zugriff/);
    await expect(setPaused(u.brandA, b.id, true)).rejects.toThrow(/kein Zugriff/i);
    await expect(startCheckout(u.brandA, b.id, fakeStripe(), urls)).rejects.toThrow(/Kein Zugriff/);
    await expect(createCampaign(u.brandA, { brandId: B, format: 'home_banner', startDate: day(100), durationDays: 7, title: 'Fremd', targetUrl: 'https://example.com', creativePath: 'x.png' })).rejects.toThrow(/Kein Mitglied/);
    // Direkt auf Datenbankebene (RLS): A sieht keine Zeilen von B
    const seen = await asUser(u.brandA, async (c) => (await c.query(`select count(*)::int as n from campaigns where brand_id=$1`, [B])).rows[0].n);
    expect(seen).toBe(0);
    const stats = await asUser(u.brandA, async (c) => (await c.query(`select count(*)::int as n from campaign_stats s join campaigns c on c.id=s.campaign_id where c.brand_id=$1`, [B])).rows[0].n);
    expect(stats).toBe(0);
    const upd = await asUser(u.brandA, async (c) => (await c.query(`update campaigns set title='gehackt' where brand_id=$1`, [B])).rowCount);
    expect(upd).toBe(0);
  });

  it('Ablehnung braucht eine Begründung; Markenanspruch wird erst nach Admin-Freigabe wirksam', async () => {
    const c = await createCampaign(u.brandA, { brandId: A, format: 'home_banner', startDate: day(120), durationDays: 7, title: 'Abgelehnt', targetUrl: 'https://example.com', creativePath: 'x.png' });
    await expect(reviewCampaign(u.admin, c.id, false, null)).rejects.toThrow(/Begründung/);
    await reviewCampaign(u.admin, c.id, false, 'Motiv unscharf');
    expect((await listBrandCampaigns(u.brandA, A)).find((x) => x.id === c.id)?.rejection_reason).toBe('Motiv unscharf');

    const nofs = await brandId('nofs');
    const claim = await submitClaim(u.fan, { brandId: nofs, companyName: 'Test GmbH', contactEmail: 'team@example.com' });
    expect((await db().query('select count(*)::int as n from brand_members where brand_id=$1 and user_id=$2', [nofs, u.fan])).rows[0].n).toBe(0);
    await expect(reviewClaim(u.brandA, claim, true, null)).rejects.toThrow(/Admins/);
    await reviewClaim(u.admin, claim, true, null);
    expect((await db().query('select count(*)::int as n from brand_members where brand_id=$1 and user_id=$2', [nofs, u.fan])).rows[0].n).toBe(1);
  });
});
