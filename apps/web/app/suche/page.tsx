import Link from 'next/link';
import type { Metadata } from 'next';
import { categoryLabel, colorLabel, parseSearchParams, searchParamsToQueryString } from '@dropindex/shared';
import { searchProducts } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { SearchBox } from '@/components/SearchBox';
import { ProductGrid } from '@/components/ProductCard';
import { FilterLayout } from '@/components/Filters';
import { EmptyState } from '@/components/States';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string>> }): Promise<Metadata> {
  const q = (await searchParams).q;
  return { title: q ? `Suche: ${q}` : 'Suche', robots: { index: false } };
}

export default async function Suche({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseSearchParams(await searchParams);
  const res = await searchProducts(db(), params);
  const interp = [
    res.interpreted.brand?.length ? `Marke: ${res.interpreted.brand.join(', ')}` : null,
    res.interpreted.category ? `Kategorie: ${categoryLabel(res.interpreted.category)}` : null,
    res.interpreted.color ? `Farbe: ${colorLabel(res.interpreted.color)}` : null,
    res.interpreted.text ? `Text: „${res.interpreted.text}“` : null,
  ].filter(Boolean);
  const pages = Math.ceil(res.total / res.pageSize);
  return (
    <div className="container">
      <h1 style={{ marginTop: 32, fontSize: 'clamp(2rem,5vw,3.4rem)' }}>{params.q ? `„${params.q}“` : 'Suche'}</h1>
      <div style={{ margin: '18px 0 8px', maxWidth: 760 }}><SearchBox initial={params.q ?? ''} /></div>
      {interp.length > 0 && <p className="muted" aria-live="polite">Erkannt: {interp.join(' · ')}</p>}
      {res.matchedBrands.length > 0 && (
        <div className="chips" style={{ margin: '12px 0 20px' }}>
          {res.matchedBrands.map((b) => <Link key={b.id} className="btn btn-sm" href={`/marken/${b.slug}`}>Markenprofil {b.name} →</Link>)}
        </div>
      )}
      <FilterLayout facets={res.facets} params={params} total={res.total}>
        {res.items.length ? <ProductGrid items={res.items} label="Suchergebnisse" /> : (
          <>
            <EmptyState title="Keine exakten Treffer.">
              <span>Versuche weniger Filter, eine andere Schreibweise oder die <Link href="/suche/bild">Bildsuche</Link>.</span>
            </EmptyState>
            {res.related.length > 0 && (
              <section className="section" aria-labelledby="related">
                <div className="section-head"><h2 id="related" style={{ fontSize: '1.3rem' }}>Ähnliche Pieces</h2></div>
                <p className="notice">{res.relatedReason}</p>
                <div style={{ marginTop: 14 }}><ProductGrid items={res.related} label="Ähnliche Pieces" /></div>
              </section>
            )}
          </>
        )}
        {pages > 1 && (
          <nav className="tabs" aria-label="Seiten">
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <Link key={n} className="chip" aria-current={n === res.page ? 'page' : undefined} aria-pressed={n === res.page}
                href={`/suche?${searchParamsToQueryString({ ...params, page: n })}`} style={{ display: 'inline-flex', alignItems: 'center' }}>{n}</Link>
            ))}
          </nav>
        )}
      </FilterLayout>
    </div>
  );
}
