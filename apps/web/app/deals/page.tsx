import type { Metadata } from 'next';
import { parseSearchParams } from '@dropindex/shared';
import { getPlacements, searchProducts } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { ProductCard, ProductGrid } from '@/components/ProductCard';
import { FilterLayout } from '@/components/Filters';
import { ImpressionTracker } from '@/components/ImpressionTracker';
import { EmptyState } from '@/components/States';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Hot Deals', description: 'Reduzierte Streetwear mit nachvollziehbarem Vergleichspreis und Datenstand.' };

export default async function Deals({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseSearchParams({ ...(await searchParams), deals: '1' });
  if (!params.sort) params.sort = 'discount';
  const [res, sponsored] = await Promise.all([searchProducts(db(), params), getPlacements(db(), 'deals_sponsored')]);
  return (
    <div className="container">
      <h1 style={{ marginTop: 32 }}>Hot Deals</h1>
      <p className="muted" style={{ maxWidth: 760 }}>
        Rabatte zeigen wir nur, wenn der Shop einen Vergleichspreis ausweist (z. B. Streichpreis im offiziellen Feed). Jede Karte führt zum Produkt mit Quelle und Datenstand.
      </p>
      {sponsored.some((s) => s.product) && (
        <section className="section" aria-label="Gesponserte Deals">
          <div className="grid">
            {sponsored.filter((s) => s.product).map((s) => (
              <ImpressionTracker key={s.campaign_id} campaignId={s.campaign_id} placement="deals_sponsored">
                <ProductCard p={s.product!} href={`/r/${s.campaign_id}`} />
              </ImpressionTracker>
            ))}
          </div>
        </section>
      )}
      <div className="section">
        <FilterLayout facets={res.facets} params={{ ...params, deals: true }} total={res.total}>
          {res.items.length ? <ProductGrid items={res.items} label="Deals" /> : <EmptyState title="Keine Deals für diese Filter." />}
        </FilterLayout>
      </div>
    </div>
  );
}
