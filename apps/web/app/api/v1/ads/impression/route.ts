import { z } from 'zod';
import { recordEvent } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';
import { viewerKey } from '@/lib/server/viewer';

const Body = z.object({ campaignId: z.string().uuid(), placement: z.string().max(40).optional(), deviceId: z.string().max(64).optional() });

/** Wird vom Client erst gesendet, wenn die Anzeige mindestens 50 % / 1 s sichtbar war. */
export const POST = route(async (req: Request) => {
  await limit(req, 'impression', 300, 60);
  const b = Body.parse(await req.json());
  const r = await recordEvent(db(), 'impression', b.campaignId, viewerKey(req, b.deviceId), b.placement);
  return json({ counted: r.counted });
});
