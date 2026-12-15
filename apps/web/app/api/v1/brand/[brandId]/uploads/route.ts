import { getMe } from '@dropindex/db';
import { requireUser } from '@/lib/server/auth';
import { HttpError, json, route } from '@/lib/server/http';
import { limit } from '@/lib/server/ratelimit';
import { storeCreative } from '@/lib/server/storage';

export const POST = route(async (req: Request, ctx: { params: Promise<{ brandId: string }> }) => {
  const user = await requireUser(req);
  await limit(req, 'creative-upload', 30, 3600, user);
  const { brandId } = await ctx.params;
  const me = await getMe(user);
  if (!me?.brands.some((b) => b.id === brandId)) throw new HttpError(403, 'Kein Mitglied dieser Marke');
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'Feld "file" fehlt');
  return json({ path: await storeCreative(file, brandId) }, { status: 201 });
});
