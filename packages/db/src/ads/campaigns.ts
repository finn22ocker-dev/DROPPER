import type pg from 'pg';
import { CampaignInputSchema, type AdFormat, type CampaignInput, type CampaignSummary, type Placement } from '@dropindex/shared';
import { asUser, getPool, tx, type Queryable } from '../client';
import { BEST_OFFER_CTE, CARD_COLUMNS, toCard } from '../catalog/cards';
import { toRelease } from '../catalog/queries';

export class AdError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

/** Unbezahlte Reservierungen verfallen nach 35 Minuten (Stripe-Checkout läuft 30 Minuten + Puffer). */
export const HOLD_MINUTES = 35;
export const CHECKOUT_MINUTES = 30;
export const BOOKING_TZ = 'Europe/Berlin';

export async function quotePrice(q: Queryable, format: AdFormat, durationDays: number) {
  const r = await q.query(`select price_cents, currency from ad_prices where format_code=$1 and duration_days=$2 and active`, [format, durationDays]);
  if (!r.rows[0]) throw new AdError('no_price', `Für ${format} gibt es keinen Preis mit ${durationDays} Tagen Laufzeit`);
  return r.rows[0] as { price_cents: number; currency: string };
}

export async function listPrices(q: Queryable) {
  return (await q.query(`select p.*, f.name as format_name, f.slot_count from ad_prices p join ad_formats f on f.code=p.format_code
    order by f.code, p.duration_days`)).rows;
}

/** Zeitraum in Europe/Berlin: Start 00:00 am Starttag, Ende 00:00 nach Ablauf der Tage. */
export async function periodFor(q: Queryable, startDate: string, days: number) {
  const r = await q.query(`select ($1::date::timestamp at time zone $3) as starts_at,
    (($1::date + $2::int)::timestamp at time zone $3) as ends_at`, [startDate, days, BOOKING_TZ]);
  return r.rows[0] as { starts_at: Date; ends_at: Date };
}

/** Freie Slots im Zeitraum (gehaltene, unverfallene und bestätigte Reservierungen blockieren). */
export async function slotAvailability(q: Queryable, format: AdFormat, startsAt: Date, endsAt: Date, now = new Date()) {
  const r = await q.query(`select f.slot_count,
      (select count(distinct slot_no) from ad_slot_reservations s where s.format_code=f.code
        and s.period && tstzrange($2,$3) and (s.state='confirmed' or (s.state='held' and s.expires_at > $4)))::int as taken
    from ad_formats f where f.code=$1`, [format, startsAt, endsAt, now]);
  const row = r.rows[0];
  return { slots: row.slot_count as number, taken: row.taken as number, free: Math.max(0, row.slot_count - row.taken) };
}

export async function createCampaign(userId: string, raw: unknown, db: pg.Pool = getPool(), now = new Date()) {
  const input: CampaignInput = CampaignInputSchema.parse(raw);
  return asUser(userId, async (c) => {
    const member = await c.query('select 1 from brand_members where brand_id=$1 and user_id=$2', [input.brandId, userId]);
    if (!member.rowCount) throw new AdError('forbidden', 'Kein Mitglied dieser Marke', 403);
    const { price_cents, currency } = await quotePrice(c, input.format, input.durationDays);
    const { starts_at, ends_at } = await periodFor(c, input.startDate, input.durationDays);
    if (starts_at.getTime() < now.getTime() - 24 * 3600 * 1000) throw new AdError('start_past', 'Startdatum liegt in der Vergangenheit');
    if (input.offerId) {
      const o = await c.query(`select 1 from offers o join products p on p.id=o.product_id where o.id=$1 and p.brand_id=$2 and o.status='published'`, [input.offerId, input.brandId]);
      if (!o.rowCount) throw new AdError('offer', 'Angebot gehört nicht zur Marke oder ist nicht freigegeben');
    }
    if (input.releaseId) {
      const r = await c.query(`select 1 from releases where id=$1 and brand_id=$2 and publish_status='published'`, [input.releaseId, input.brandId]);
      if (!r.rowCount) throw new AdError('release', 'Release gehört nicht zur Marke oder ist nicht veröffentlicht');
    }
    const avail = await slotAvailability(c, input.format, starts_at, ends_at, now);
    const r = await c.query(`insert into campaigns (brand_id, format_code, status, title, body, target_url, creative_path, offer_id, release_id,
        starts_at, ends_at, duration_days, price_cents, currency, created_by)
      values ($1,$2,'submitted',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [input.brandId, input.format, input.title, input.body ?? null, input.targetUrl ?? null, input.creativePath ?? null, input.offerId ?? null,
        input.releaseId ?? null, starts_at, ends_at, input.durationDays, price_cents, currency, userId]);
    return { id: r.rows[0].id as string, price_cents, currency, starts_at, ends_at, slotsFree: avail.free };
  }, db);
}

const STATS_SQL = `select c.*, b.name as brand_name, s.impressions, s.clicks from campaigns c join brands b on b.id=c.brand_id
  join campaign_stats s on s.campaign_id=c.id`;

function toSummary(r: Record<string, any>): CampaignSummary {
  return {
    id: r.id, brand_id: r.brand_id, brand_name: r.brand_name, format: r.format_code, status: r.status, payment_status: r.payment_status,
    title: r.title, starts_at: new Date(r.starts_at).toISOString(), ends_at: new Date(r.ends_at).toISOString(), price_cents: r.price_cents,
    impressions: r.impressions, clicks: r.clicks, ctr: r.impressions ? Math.round((r.clicks / r.impressions) * 10000) / 100 : null,
    rejection_reason: r.rejection_reason,
  };
}

/** Kampagnen einer Marke – nur für Mitglieder (Server-Prüfung + RLS). */
export async function listBrandCampaigns(userId: string, brandId: string, db = getPool()) {
  return asUser(userId, async (c) => {
    const m = await c.query('select 1 from brand_members where brand_id=$1 and user_id=$2', [brandId, userId]);
    if (!m.rowCount) throw new AdError('forbidden', 'Kein Zugriff auf diese Marke', 403);
    return (await c.query(`${STATS_SQL} where c.brand_id=$1 order by c.created_at desc`, [brandId])).rows.map(toSummary);
  }, db);
}

export async function listAllCampaigns(q: Queryable, status?: string) {
  const r = await q.query(`${STATS_SQL} ${status ? 'where c.status=$1' : ''} order by c.created_at desc limit 200`, status ? [status] : []);
  return r.rows.map((x) => ({ ...toSummary(x), body: x.body, target_url: x.target_url, creative_path: x.creative_path }));
}

async function audit(q: Queryable, actor: string | null, action: string, entity: string, id: string, details: unknown = {}) {
  await q.query(`insert into audit_log (actor_id, action, entity, entity_id, details) values ($1,$2,$3,$4,$5)`, [actor, action, entity, id, JSON.stringify(details)]);
}

export async function reviewCampaign(adminId: string, campaignId: string, approve: boolean, reason: string | null, db = getPool()) {
  if (!approve && !reason?.trim()) throw new AdError('reason', 'Ablehnung braucht eine Begründung');
  return tx(async (c) => {
    const a = await c.query(`select 1 from profiles where id=$1 and role='admin'`, [adminId]);
    if (!a.rowCount) throw new AdError('forbidden', 'Nur Admins', 403);
    const r = await c.query(`update campaigns set status=$2, rejection_reason=$3, reviewed_by=$4, reviewed_at=now()
      where id=$1 and status='submitted' returning id`, [campaignId, approve ? 'approved' : 'rejected', approve ? null : reason, adminId]);
    if (!r.rowCount) throw new AdError('state', 'Kampagne ist nicht im Status „eingereicht“', 409);
    await audit(c, adminId, approve ? 'campaign.approve' : 'campaign.reject', 'campaign', campaignId, { reason });
  }, db);
}

/** Minimale Schnittstelle, damit Tests ohne Netzwerk laufen. */
export interface StripeLike {
  checkout: { sessions: { create(params: Record<string, unknown>): Promise<{ id: string; url: string | null; expires_at?: number }> } };
}

/**
 * Startet die Zahlung: reserviert atomar einen freien Slot (Exclusion-Constraint) und erstellt eine Stripe-Checkout-Session.
 * Bezahlt wird erst über den Webhook bestätigt.
 */
export async function startCheckout(
  userId: string, campaignId: string, stripe: StripeLike, urls: { success: string; cancel: string },
  db = getPool(), now = new Date(),
) {
  const prep = await tx(async (c) => {
    const camp = (await c.query(`select c.*, b.name as brand_name from campaigns c join brands b on b.id=c.brand_id where c.id=$1 for update of c`, [campaignId])).rows[0];
    if (!camp) throw new AdError('not_found', 'Kampagne nicht gefunden', 404);
    const m = await c.query('select 1 from brand_members where brand_id=$1 and user_id=$2', [camp.brand_id, userId]);
    if (!m.rowCount) throw new AdError('forbidden', 'Kein Zugriff', 403);
    if (camp.status !== 'approved' || camp.payment_status === 'paid') throw new AdError('state', 'Zahlung erst nach Freigabe und nur einmal möglich', 409);
    if (new Date(camp.ends_at) <= now) {
      await c.query(`update campaigns set status='expired' where id=$1`, [campaignId]);
      throw new AdError('expired', 'Der gebuchte Zeitraum ist vorbei', 409);
    }
    // Abgelaufene Holds freigeben, damit sie den Constraint nicht blockieren.
    await c.query(`update ad_slot_reservations set state='released' where state='held' and expires_at <= $1`, [now]);
    const existing = (await c.query(`select r.id, p.stripe_session_id from ad_slot_reservations r
      left join payments p on p.campaign_id=r.campaign_id and p.status='open'
      where r.campaign_id=$1 and r.state='held' and r.expires_at > $2 order by r.created_at desc limit 1`, [campaignId, now])).rows[0];
    if (existing) {
      await c.query(`update ad_slot_reservations set state='released' where id=$1`, [existing.id]);
      await c.query(`update payments set status='expired' where campaign_id=$1 and status='open'`, [campaignId]);
    }
    const fmt = (await c.query('select slot_count from ad_formats where code=$1', [camp.format_code])).rows[0];
    let reservationId: string | null = null;
    const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);
    for (let slot = 1; slot <= fmt.slot_count && !reservationId; slot++) {
      await c.query('savepoint slot_try');
      try {
        const r = await c.query(`insert into ad_slot_reservations (campaign_id, format_code, slot_no, period, state, expires_at)
          values ($1,$2,$3,tstzrange($4,$5),'held',$6) returning id`, [campaignId, camp.format_code, slot, camp.starts_at, camp.ends_at, expiresAt]);
        reservationId = r.rows[0].id;
        await c.query('release savepoint slot_try');
      } catch (e) {
        await c.query('rollback to savepoint slot_try');
        if ((e as { code?: string }).code !== '23P01') throw e;
      }
    }
    if (!reservationId) throw new AdError('slot_taken', 'Der Platz ist in diesem Zeitraum bereits belegt oder reserviert', 409);
    await c.query(`update campaigns set payment_status='pending' where id=$1`, [campaignId]);
    return { camp, reservationId, expiresAt };
  }, db);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      currency: prep.camp.currency.toLowerCase(),
      client_reference_id: campaignId,
      metadata: { campaign_id: campaignId, reservation_id: prep.reservationId },
      payment_intent_data: { metadata: { campaign_id: campaignId } },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: prep.camp.currency.toLowerCase(),
          unit_amount: prep.camp.price_cents,
          product_data: { name: `DROPINDEX Werbeplatz: ${prep.camp.format_code} (${prep.camp.duration_days} Tage)`, description: prep.camp.title },
        },
      }],
      expires_at: Math.floor(now.getTime() / 1000) + CHECKOUT_MINUTES * 60,
      success_url: urls.success,
      cancel_url: urls.cancel,
    });
    await db.query(`insert into payments (campaign_id, stripe_session_id, amount_cents, currency, status) values ($1,$2,$3,$4,'open')`,
      [campaignId, session.id, prep.camp.price_cents, prep.camp.currency]);
    return { url: session.url, sessionId: session.id, reservedUntil: prep.expiresAt };
  } catch (e) {
    await db.query(`update ad_slot_reservations set state='released' where id=$1`, [prep.reservationId]);
    await db.query(`update campaigns set payment_status='unpaid' where id=$1 and payment_status='pending'`, [campaignId]);
    throw e;
  }
}

interface StripeEventLike { id: string; type: string; data: { object: Record<string, any> } }

/**
 * Verarbeitet ein bereits signaturgeprüftes Stripe-Event genau einmal (stripe_events als Idempotenz-Schlüssel,
 * im selben Transaktionsrahmen wie die Buchung).
 */
export async function handleStripeEvent(evt: StripeEventLike, db = getPool(), now = new Date()): Promise<'processed' | 'duplicate' | 'ignored'> {
  return tx(async (c) => {
    const ins = await c.query(`insert into stripe_events (id, type) values ($1,$2) on conflict (id) do nothing returning id`, [evt.id, evt.type]);
    if (!ins.rowCount) return 'duplicate';
    const s = evt.data.object;
    const campaignId: string | undefined = s.metadata?.campaign_id ?? s.client_reference_id;
    if (!campaignId) { await c.query(`update stripe_events set processed_at=now() where id=$1`, [evt.id]); return 'ignored'; }

    if ((evt.type === 'checkout.session.completed' && s.payment_status === 'paid') || evt.type === 'checkout.session.async_payment_succeeded') {
      const camp = (await c.query(`select * from campaigns where id=$1 for update`, [campaignId])).rows[0];
      if (!camp) throw new Error(`Kampagne ${campaignId} fehlt`);
      await c.query(`update payments set status='paid', stripe_payment_intent=$2, updated_at=now() where stripe_session_id=$1`, [s.id, s.payment_intent ?? null]);
      if (camp.payment_status === 'paid') { await c.query(`update stripe_events set processed_at=now() where id=$1`, [evt.id]); return 'duplicate'; }
      const resId = s.metadata?.reservation_id;
      let confirmed = false;
      await c.query('savepoint confirm');
      try {
        const r = await c.query(`update ad_slot_reservations set state='confirmed', expires_at=null where id=$1 and campaign_id=$2 returning id`, [resId, campaignId]);
        confirmed = !!r.rowCount;
        await c.query('release savepoint confirm');
      } catch (e) {
        await c.query('rollback to savepoint confirm');
        if ((e as { code?: string }).code !== '23P01') throw e;
      }
      if (confirmed) {
        const status = new Date(camp.starts_at) <= now ? 'active' : 'scheduled';
        await c.query(`update campaigns set payment_status='paid', paid_at=$2, status=case when status='paused' then 'paused' else $3 end where id=$1`, [campaignId, now, status]);
        await audit(c, null, 'campaign.paid', 'campaign', campaignId, { session: s.id });
      } else {
        // Slot inzwischen anderweitig belegt (sollte durch Ablaufzeiten nicht vorkommen): Rückerstattung nötig.
        await c.query(`update campaigns set payment_status='paid', paid_at=$2, status='cancelled' where id=$1`, [campaignId, now]);
        await audit(c, null, 'campaign.refund_required', 'campaign', campaignId, { session: s.id });
      }
    } else if (evt.type === 'checkout.session.expired' || evt.type === 'checkout.session.async_payment_failed') {
      await c.query(`update payments set status=$2, updated_at=now() where stripe_session_id=$1 and status='open'`, [s.id, evt.type.endsWith('expired') ? 'expired' : 'failed']);
      if (s.metadata?.reservation_id) await c.query(`update ad_slot_reservations set state='released' where id=$1 and state='held'`, [s.metadata.reservation_id]);
      await c.query(`update campaigns set payment_status='unpaid' where id=$1 and payment_status='pending'`, [campaignId]);
    } else {
      await c.query(`update stripe_events set processed_at=now() where id=$1`, [evt.id]);
      return 'ignored';
    }
    await c.query(`update stripe_events set processed_at=now() where id=$1`, [evt.id]);
    return 'processed';
  }, db);
}

export async function setPaused(actorId: string, campaignId: string, paused: boolean, db = getPool(), now = new Date()) {
  return asUser(actorId, async (c) => {
    const camp = (await c.query(`select * from campaigns where id=$1`, [campaignId])).rows[0];
    if (!camp) throw new AdError('not_found', 'Kampagne nicht gefunden oder kein Zugriff', 404);
    if (paused && !['active', 'scheduled'].includes(camp.status)) throw new AdError('state', 'Nur laufende oder geplante Kampagnen lassen sich pausieren', 409);
    if (!paused && camp.status !== 'paused') throw new AdError('state', 'Kampagne ist nicht pausiert', 409);
    const next = paused ? 'paused' : new Date(camp.ends_at) <= now ? 'completed' : new Date(camp.starts_at) <= now ? 'active' : 'scheduled';
    await c.query(`update campaigns set status=$2 where id=$1`, [campaignId, next]);
    return next;
  }, db);
}

/** Ausspielbare Kampagnen: bezahlt, nicht pausiert, im gebuchten Zeitfenster. */
export async function getPlacements(q: Queryable, format: AdFormat | null, now = new Date()): Promise<Placement[]> {
  const r = await q.query(`select c.* from campaigns c join brands b on b.id=c.brand_id
    where c.payment_status='paid' and c.status in ('scheduled','active') and c.starts_at <= $1 and c.ends_at > $1
      and b.status='published' ${format ? 'and c.format_code=$2' : ''}
    order by c.paid_at`, format ? [now, format] : [now]);
  const out: Placement[] = [];
  for (const c of r.rows) {
    const p: Placement = {
      campaign_id: c.id, format: c.format_code, label: c.format_code === 'deals_sponsored' ? 'Gesponsert' : 'Anzeige',
      title: c.title, body: c.body, target_url: c.target_url,
      image_url: c.creative_path ? `/api/v1/media/${encodeURIComponent(c.creative_path)}` : null,
    };
    if (c.offer_id) {
      const pr = await q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from offers o join products p on p.id=o.product_id
        join brands b on b.id=p.brand_id left join best on best.product_id=p.id where o.id=$1 and o.status='published' and p.status='published'`, [c.offer_id]);
      if (!pr.rows[0]) continue;
      p.product = { ...toCard(pr.rows[0]), sponsored: { campaign_id: c.id, label: 'Gesponsert' } };
    }
    if (c.release_id) {
      const rr = await q.query(`select r.*, b.slug as brand_slug, b.name as brand_name, null as product_slug from releases r join brands b on b.id=r.brand_id
        where r.id=$1 and r.publish_status='published'`, [c.release_id]);
      if (!rr.rows[0]) continue;
      p.release = { ...toRelease(rr.rows[0]), sponsored: { campaign_id: c.id, label: 'Anzeige' } };
    }
    out.push(p);
  }
  return out;
}

/** Impression nur für aktuell ausspielbare Kampagnen; 30-Minuten-Fenster je Besucher gegen Mehrfachzählung. */
export async function recordEvent(q: Queryable, kind: 'impression' | 'click', campaignId: string, viewerKey: string, placement?: string, now = new Date()) {
  const ok = await q.query(`select target_url, offer_id, release_id from campaigns where id=$1 and payment_status='paid' and status in ('scheduled','active')
    and starts_at <= $2 and ends_at > $2`, [campaignId, now]);
  if (!ok.rowCount) return { counted: false, campaign: null };
  const table = kind === 'impression' ? 'ad_impressions' : 'ad_clicks';
  const r = await q.query(
    `insert into ${table} (campaign_id, viewer_key, bucket${kind === 'impression' ? ', placement' : ''})
     values ($1,$2, to_timestamp(floor(extract(epoch from $3::timestamptz) / 1800) * 1800)${kind === 'impression' ? ', $4' : ''})
     on conflict do nothing`, kind === 'impression' ? [campaignId, viewerKey, now, placement ?? null] : [campaignId, viewerKey, now]);
  return { counted: !!r.rowCount, campaign: ok.rows[0] };
}

export async function submitClaim(userId: string, input: { brandId: string; companyName: string; contactEmail: string; evidenceUrl?: string; message?: string }, db = getPool()) {
  return asUser(userId, async (c) => {
    const r = await c.query(`insert into brand_claims (brand_id, user_id, company_name, contact_email, evidence_url, message)
      values ($1,$2,$3,$4,$5,$6) returning id`, [input.brandId, userId, input.companyName, input.contactEmail, input.evidenceUrl ?? null, input.message ?? null]);
    return r.rows[0].id as string;
  }, db);
}

export async function reviewClaim(adminId: string, claimId: string, approve: boolean, reason: string | null, db = getPool()) {
  return tx(async (c) => {
    const a = await c.query(`select 1 from profiles where id=$1 and role='admin'`, [adminId]);
    if (!a.rowCount) throw new AdError('forbidden', 'Nur Admins', 403);
    const r = await c.query(`update brand_claims set status=$2, review_reason=$3, reviewed_by=$4, reviewed_at=now() where id=$1 and status='pending'
      returning brand_id, user_id`, [claimId, approve ? 'approved' : 'rejected', reason, adminId]);
    if (!r.rowCount) throw new AdError('state', 'Antrag nicht offen', 409);
    if (approve) {
      const has = await c.query(`select 1 from brand_members where brand_id=$1`, [r.rows[0].brand_id]);
      await c.query(`insert into brand_members (brand_id, user_id, role) values ($1,$2,$3) on conflict do nothing`,
        [r.rows[0].brand_id, r.rows[0].user_id, has.rowCount ? 'member' : 'owner']);
    }
    await audit(c, adminId, approve ? 'claim.approve' : 'claim.reject', 'brand_claim', claimId, { reason });
  }, db);
}

/** Zeitgesteuerte Statuswechsel: Holds verfallen, geplante starten, laufende enden, unbezahlte verfallen. */
export async function advanceCampaigns(q: Queryable, now = new Date()) {
  const released = await q.query(`update ad_slot_reservations set state='released' where state='held' and expires_at <= $1`, [now]);
  const unpaid = await q.query(`update campaigns set payment_status='unpaid' where payment_status='pending'
    and not exists (select 1 from ad_slot_reservations r where r.campaign_id=campaigns.id and r.state in ('held','confirmed'))`);
  const started = await q.query(`update campaigns set status='active' where status='scheduled' and payment_status='paid' and starts_at <= $1 and ends_at > $1`, [now]);
  const ended = await q.query(`update campaigns set status='completed' where status in ('active','scheduled','paused') and payment_status='paid' and ends_at <= $1`, [now]);
  const expired = await q.query(`update campaigns set status='expired' where status in ('submitted','approved') and payment_status <> 'paid' and ends_at <= $1`, [now]);
  return { releasedHolds: released.rowCount, resetPending: unpaid.rowCount, started: started.rowCount, completed: ended.rowCount, expired: expired.rowCount };
}
