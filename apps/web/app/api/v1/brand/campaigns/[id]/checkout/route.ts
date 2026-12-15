import { startCheckout } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';
import { stripe } from '@/lib/server/stripe';

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(req, 'checkout', 10, 600, user);
  const { id } = await ctx.params;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const r = await startCheckout(user, id, stripe(), {
    success: `${site}/brand?checkout=success&campaign=${id}`,
    cancel: `${site}/brand?checkout=cancel&campaign=${id}`,
  });
  return json(r);
});
