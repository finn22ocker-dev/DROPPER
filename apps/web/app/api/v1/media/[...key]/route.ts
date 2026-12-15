import { readCreative } from '@/lib/server/storage';

export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const key = (await ctx.params).key.map(decodeURIComponent).join('/');
  const buf = await readCreative(key);
  if (!buf) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' } });
}
