import Link from 'next/link';
import { formatPrice, type ProductCard as Card } from '@dropindex/shared';
import { FavoriteButton } from './ToggleButtons';

const AVAIL: Record<string, [string, string]> = {
  in_stock: ['Verfügbar', 'badge-ok'], out_of_stock: ['Ausverkauft', 'badge-muted'], preorder: ['Vorbestellung', ''], unknown: ['Verfügbarkeit unbekannt', 'badge-muted'],
};

export function ProductCard({ p, href }: { p: Card; href?: string }) {
  const price = formatPrice(p.price_cents);
  const [availLabel, availClass] = AVAIL[p.availability] ?? AVAIL.unknown!;
  return (
    <article className="card fade-in">
      <Link href={href ?? `/produkt/${p.slug}`} className="card" aria-label={`${p.brand.name} ${p.name}`}>
        <div className="media">
          <div className="badges">
            {p.sponsored && <span className="badge badge-ad">{p.sponsored.label}</span>}
            {p.discount_pct ? <span className="badge badge-accent">−{p.discount_pct} %</span> : null}
            {p.availability !== 'in_stock' && <span className={`badge ${availClass}`}>{availLabel}</span>}
          </div>
          {p.image
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={p.image} alt={`${p.brand.name} – ${p.name}`} loading="lazy" decoding="async" />
            : <div className="noimg" aria-hidden>{p.brand.name}</div>}
        </div>
        <div className="meta">
          <span className="brand">{p.brand.name}</span>
          <span className="name">{p.name}</span>
          <span className="price">
            {price ? <strong>{price}</strong> : <span className="muted">Preis unbekannt</span>}
            {p.compare_at_cents ? <s aria-label={`statt ${formatPrice(p.compare_at_cents)}`}>{formatPrice(p.compare_at_cents)}</s> : null}
          </span>
        </div>
      </Link>
      <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 3 }}><FavoriteButton productId={p.id} compact /></div>
    </article>
  );
}

export function ProductGrid({ items, label }: { items: Card[]; label?: string }) {
  return (
    <div className="grid" role="list" aria-label={label}>
      {items.map((p) => <div role="listitem" key={p.id}><ProductCard p={p} /></div>)}
    </div>
  );
}

export function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{ display: 'grid', gap: 10 }}>
          <div className="skeleton" style={{ aspectRatio: '4/5' }} />
          <div className="skeleton" style={{ height: 14, width: '40%' }} />
          <div className="skeleton" style={{ height: 16, width: '80%' }} />
        </div>
      ))}
    </div>
  );
}
