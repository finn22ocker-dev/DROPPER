import type { MetadataRoute } from 'next';
import { listSlugs } from '@dropindex/db';
import { db } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const s = await listSlugs(db());
  return [
    ...['', '/kalender', '/marken', '/deals'].map((p) => ({ url: `${site}${p}`, changeFrequency: 'daily' as const })),
    ...s.brands.map((b) => ({ url: `${site}/marken/${b.slug}`, lastModified: b.updated_at })),
    ...s.products.map((p) => ({ url: `${site}/produkt/${p.slug}`, lastModified: p.updated_at })),
    ...s.releases.map((r) => ({ url: `${site}/release/${r.slug}`, lastModified: r.updated_at })),
  ];
}
