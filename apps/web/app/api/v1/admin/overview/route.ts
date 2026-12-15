import { adminOverview, listAllCampaigns, listPrices } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  await requireAdmin(req);
  const [overview, campaigns, prices] = await Promise.all([adminOverview(db()), listAllCampaigns(db()), listPrices(db())]);
  return json({ ...overview, campaigns, prices });
});
