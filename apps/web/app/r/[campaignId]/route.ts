import { NextResponse } from 'next/server';
import { recordEvent } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { viewerKey } from '@/lib/server/viewer';

/** Klick-Weiterleitung: zählt den Klick (dedupliziert) und leitet zum Ziel weiter. */
export async function GET(req: Request, ctx: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await ctx.params;
  const home = new URL('/', req.url);
  if (!/^[0-9a-f-]{36}$/.test(campaignId)) return NextResponse.redirect(home);
  const r = await recordEvent(db(), 'click', campaignId, viewerKey(req));
  if (!r.campaign) return NextResponse.redirect(home);
  let target = r.campaign.target_url as string | null;
  if (!target && r.campaign.offer_id) {
    const p = await db().query('select p.slug from offers o join products p on p.id=o.product_id where o.id=$1', [r.campaign.offer_id]);
    target = p.rows[0] ? new URL(`/produkt/${p.rows[0].slug}`, req.url).toString() : null;
  }
  if (!target && r.campaign.release_id) {
    const p = await db().query('select slug from releases where id=$1', [r.campaign.release_id]);
    target = p.rows[0] ? new URL(`/release/${p.rows[0].slug}`, req.url).toString() : null;
  }
  return NextResponse.redirect(target ?? home, 302);
}
