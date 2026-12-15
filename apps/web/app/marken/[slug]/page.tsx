import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBrand } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { FollowButton } from '@/components/ToggleButtons';
import { ProductGrid } from '@/components/ProductCard';
import { ReleaseRow, releaseIsPast } from '@/components/ReleaseRow';
import { EmptyState } from '@/components/States';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = await getBrand(db(), (await params).slug);
  if (!b) return { title: 'Marke nicht gefunden' };
  return {
    title: `${b.brand.name} – Drops, Produkte, offizielle Links`,
    description: `${b.brand.name}: kommende Releases, verfügbare Produkte und der verifizierte offizielle Kanal.`,
    alternates: { canonical: `/marken/${b.brand.slug}` },
  };
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await getBrand(db(), (await params).slug);
  if (!data) notFound();
  const { brand: b, releases, products } = data;
  const upcoming = releases.filter((r) => !releaseIsPast(r));
  const past = releases.filter((r) => releaseIsPast(r));
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Brand', name: b.name, url: b.official_url, sameAs: [b.official_url, b.instagram_url].filter(Boolean) };
  return (
    <div className="container">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header style={{ paddingTop: 36, display: 'grid', gap: 14 }}>
        <p className="muted mono" style={{ margin: 0 }}>{[b.country, b.segment].filter(Boolean).join(' · ')}</p>
        <h1>{b.name}</h1>
        {b.aliases.length > 0 && <p className="muted" style={{ margin: 0 }}>Auch gesucht als: {b.aliases.join(', ')}</p>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <FollowButton brandId={b.id} brandName={b.name} />
          <a className="btn" href={b.official_url} target="_blank" rel="noopener noreferrer">
            {b.official_channel === 'instagram' ? 'Offizieller Instagram-Kanal ↗' : 'Offizielle Website ↗'}
          </a>
          {b.instagram_url && b.official_channel !== 'instagram' && <a className="btn btn-ghost" href={b.instagram_url} target="_blank" rel="noopener noreferrer">Instagram ↗</a>}
          <span className="muted">{b.follower_count} Follower</span>
        </div>
        <p className={`notice ${b.verification_status === 'verified' ? 'ok' : ''}`} style={{ margin: 0 }}>
          {b.verification_status === 'verified'
            ? <>Quelle geprüft am {b.verified_at}: <a href={b.source_url} target="_blank" rel="noopener noreferrer">{b.source_url}</a></>
            : <>Offizielle Quelle noch nicht automatisch geprüft: <a href={b.source_url} target="_blank" rel="noopener noreferrer">{b.source_url}</a></>}
        </p>
      </header>

      <section className="section" aria-labelledby="up">
        <div className="section-head"><h2 id="up">Kommende Releases</h2></div>
        {upcoming.length ? <ul className="release-list">{upcoming.map((r) => <ReleaseRow key={r.id} r={r} />)}</ul>
          : <EmptyState title={`Für ${b.name} sind aktuell keine verifizierten Drops eingetragen.`}><span>Folge der Marke, um bei neuen Drops benachrichtigt zu werden.</span></EmptyState>}
      </section>

      <section className="section" aria-labelledby="prod">
        <div className="section-head"><h2 id="prod">Produkte</h2>{products.length > 0 && <Link href={`/suche?brand=${b.slug}`}>Filtern →</Link>}</div>
        {products.length ? <ProductGrid items={products} label={`Produkte von ${b.name}`} />
          : <EmptyState title="Noch keine verifizierten Produkte im Katalog." />}
      </section>

      {past.length > 0 && (
        <section className="section" aria-labelledby="past">
          <div className="section-head"><h2 id="past">Vergangene Releases</h2></div>
          <ul className="release-list">{past.map((r) => <ReleaseRow key={r.id} r={r} />)}</ul>
        </section>
      )}
      <p className="muted" style={{ marginTop: 40 }}>Gehört dir diese Marke? <Link href={`/brand/claim?brand=${b.slug}`}>Profil beanspruchen</Link></p>
    </div>
  );
}
