import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { categoryLabel, colorLabel, formatPrice } from '@dropindex/shared';
import { getProduct } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { FavoriteButton } from '@/components/ToggleButtons';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProduct(db(), (await params).slug);
  if (!p) return { title: 'Produkt nicht gefunden' };
  return {
    title: `${p.brand.name} ${p.name}`,
    description: `${p.brand.name} ${p.name}${p.price_cents ? ` ab ${formatPrice(p.price_cents)}` : ''} – Größen, Shop und Datenstand.`,
    alternates: { canonical: `/produkt/${p.slug}` },
    openGraph: { images: p.images[0] ? [p.images[0].url] : [] },
  };
}

const AVAIL: Record<string, string> = { in_stock: 'Verfügbar', out_of_stock: 'Ausverkauft', preorder: 'Vorbestellung', unknown: 'Verfügbarkeit unbekannt' };
const dt = (iso: string | null) => iso ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(iso)) : 'unbekannt';

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProduct(db(), (await params).slug);
  if (!p) notFound();
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, brand: { '@type': 'Brand', name: p.brand.name },
    image: p.images.map((i) => i.url), category: categoryLabel(p.category),
    offers: p.offers.filter((o) => o.price_cents !== null).map((o) => ({
      '@type': 'Offer', url: o.url, priceCurrency: o.currency, price: (o.price_cents! / 100).toFixed(2),
      availability: o.availability === 'in_stock' ? 'https://schema.org/InStock' : o.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : undefined,
      seller: { '@type': 'Organization', name: o.shop.name },
    })),
  };
  return (
    <div className="container">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav aria-label="Brotkrumen" className="muted" style={{ paddingTop: 20, fontSize: '.9rem' }}>
        <Link href="/marken">Marken</Link> / <Link href={`/marken/${p.brand.slug}`}>{p.brand.name}</Link> / <span aria-current="page">{p.name}</span>
      </nav>
      <div className="pdp">
        <div className="gallery">
          {p.images.length
            // eslint-disable-next-line @next/next/no-img-element
            ? p.images.map((i, n) => <img key={i.url} src={i.url} alt={n === 0 ? `${p.brand.name} – ${p.name}` : `${p.name}, Ansicht ${n + 1}`} loading={n ? 'lazy' : 'eager'} />)
            : <div className="state">Für dieses Produkt liegen aus der Quelle keine Bilder vor.</div>}
        </div>
        <div className="pdp-info">
          <div>
            <Link href={`/marken/${p.brand.slug}`} className="muted mono">{p.brand.name}</Link>
            <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)', marginTop: 6 }}>{p.name}</h1>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <strong className="mono" style={{ fontSize: '1.5rem' }}>{formatPrice(p.price_cents) ?? 'Preis unbekannt'}</strong>
            {p.compare_at_cents ? <s className="muted mono">{formatPrice(p.compare_at_cents)}</s> : null}
            {p.discount_pct ? <span className="badge badge-accent">−{p.discount_pct} %</span> : null}
          </div>
          <dl className="dl">
            <dt>Kategorie</dt><dd>{categoryLabel(p.category)}{p.source_category ? <span className="muted"> (Quelle: {p.source_category})</span> : null}</dd>
            <dt>Farbe</dt><dd>{p.color ?? 'unbekannt'}{p.color_family ? <span className="muted"> · {colorLabel(p.color_family)}</span> : null}</dd>
            {p.description && <><dt>Beschreibung</dt><dd>{p.description}</dd></>}
          </dl>
          <FavoriteButton productId={p.id} />
          {p.offers.map((o) => (
            <section key={o.id} className="offer" aria-label={`Angebot bei ${o.shop.name}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <strong>{o.shop.name}</strong>
                <span className={`badge ${o.availability === 'in_stock' ? 'badge-ok' : 'badge-muted'}`}>{AVAIL[o.availability]}</span>
              </div>
              <div className="mono">
                {formatPrice(o.price_cents) ?? 'Preis unbekannt'}
                {o.compare_at_cents ? <> · <s>{formatPrice(o.compare_at_cents)}</s> (−{o.discount_pct} %)</> : null}
              </div>
              {o.compare_at_basis && <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>Vergleichspreis: {o.compare_at_basis}</p>}
              {o.sizes.length > 0 && (
                <div>
                  <p className="muted" style={{ margin: '0 0 6px', fontSize: '.85rem' }}>Größen laut Shop</p>
                  <ul className="sizes">
                    {o.sizes.map((s) => (
                      <li key={s.size} className={s.available === false ? 'off' : s.available === null ? 'unknown' : ''}
                        aria-label={`${s.size}: ${s.available === true ? 'verfügbar' : s.available === false ? 'ausverkauft' : 'unbekannt'}`}>{s.size}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>
                Datenstand: {dt(o.last_checked_at)}{o.source_name ? ` · Quelle: ${o.source_name}` : ''}
              </p>
              {o.stale && <p className="notice" style={{ margin: 0 }}>Preis und Bestand sind möglicherweise veraltet. Bitte im Shop prüfen.</p>}
              <a className="btn btn-primary" href={o.url} target="_blank" rel="noopener noreferrer nofollow">Zum Shop ↗</a>
            </section>
          ))}
          {!p.offers.length && <p className="notice">Aktuell kein Shop-Angebot hinterlegt.</p>}
        </div>
      </div>
    </div>
  );
}
