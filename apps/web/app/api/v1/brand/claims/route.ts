import { BrandClaimSchema } from '@dropindex/shared';
import { submitClaim } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  await limit(req, 'claim', 5, 3600, user);
  const id = await submitClaim(user, BrandClaimSchema.parse(await req.json()));
  return json({ id }, { status: 201 });
});
