import { createCampaign, listBrandCampaigns, listPrices } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

type Ctx = { params: Promise<{ brandId: string }> };

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { brandId } = await ctx.params;
  const [campaigns, prices, offers, releases] = await Promise.all([
    listBrandCampaigns(user, brandId),
    listPrices(db()),
    db().query(`select o.id, p.name, s.name as shop from offers o join products p on p.id=o.product_id join shops s on s.id=o.shop_id
      where p.brand_id=$1 and o.status='published' and p.status='published' order by p.name`, [brandId]),
    db().query(`select id, title, release_date from releases where brand_id=$1 and publish_status='published' order by release_date desc`, [brandId]),
  ]);
  return json({ campaigns, prices, offers: offers.rows, releases: releases.rows });
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  await limit(req, 'campaign-create', 20, 3600, user);
  const { brandId } = await ctx.params;
  const body = await req.json();
  const r = await createCampaign(user, { ...body, brandId });
  return json(r, { status: 201 });
});
