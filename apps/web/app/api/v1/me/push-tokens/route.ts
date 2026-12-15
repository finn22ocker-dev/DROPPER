import { PushTokenSchema } from '@dropindex/shared';
import { registerPushToken } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  await limit(req, 'push-token', 20, 3600, user);
  const { token, platform } = PushTokenSchema.parse(await req.json());
  await registerPushToken(user, token, platform);
  return json({ ok: true });
});
