import Link from 'next/link';
import { getHome, getPlacements } from '@dropindex/db';
import type { Placement } from '@dropindex/shared';
import { db } from '@/lib/server/db';
import { SearchBox } from '@/components/SearchBox';
import { ProductCard, ProductGrid } from '@/components/ProductCard';
import { ReleaseRow, ReleaseStatus } from '@/components/ReleaseRow';
import { LocalWhen } from '@/components/LocalTime';
import { Countdown } from '@/components/Countdown';
import { RemindButton, FollowButton } from '@/components/ToggleButtons';
import { ImpressionTracker } from '@/components/ImpressionTracker';
import { EmptyState } from '@/components/States';

export const dynamic = 'force-dynamic';

function Banner({ p }: { p: Placement }) {
  return (
    <ImpressionTracker campaignId={p.campaign_id} placement="home_banner">
      <a href={`/r/${p.campaign_id}`} className="ad-banner" rel="sponsored noopener">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.image_url ? <img src={p.image_url} alt="" /> : <div />}
        <div className="copy">
          <span className="badge badge-ad" style={{ alignSelf: 'flex-start' }}>{p.label}</span>
          <h2>{p.title}</h2>
          {p.body && <p className="muted" style={{ margin: 0 }}>{p.body}</p>}
          <span className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>Ansehen →</span>
        </div>
      </a>
    </ImpressionTracker>
  );
}

export default async function Home() {
  const [home, placements] = await Promise.all([getHome(db()), getPlacements(db(), null)]);
  const banner = placements.find((p) => p.format === 'home_banner');
  const featuredDrop = placements.find((p) => p.format === 'featured_drop' && p.release);
  const ed = home.editorial;
  const editorialBrand = home.brands.find((b) => b.slug === ed?.brand.slug);
  return (
    <div className="container">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <p className="kicker">Streetwear-Index · Deutschland &amp; Europa</p>
          <h1 id="hero-title">Was droppt.<br />Was sich lohnt.</h1>
          <div style={{ marginTop: 24 }}><SearchBox /></div>
          <p className="muted" style={{ marginTop: 12 }}>
            Schnellzugriff: <Link href="/marken/6pm">6PM</Link> · <Link href="/marken/nofs">NOFS</Link> · <Link href="/suche?q=NOFS%20Tracksuit%20schwarz">„NOFS Tracksuit schwarz“</Link> · <Link href="/suche/bild">Foto hochladen</Link>
          </p>
        </div>
        {ed ? (
          <article className="hero-card" aria-labelledby="ed-title">
            <p className="kicker" style={{ marginBottom: 8 }}>Drop der Redaktion</p>
            <p className="muted mono" style={{ margin: 0 }}>{ed.brand.name}</p>
            <h2 id="ed-title" style={{ margin: '6px 0 14px' }}><Link href={`/release/${ed.slug}`}>{ed.title}</Link></h2>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <LocalWhen r={ed} /><ReleaseStatus r={ed} />
              {ed.time_confirmed && ed.release_at ? <Countdown target={ed.release_at} /> : null}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <RemindButton releaseId={ed.id} title={ed.title} />
              {editorialBrand && <FollowButton brandId={editorialBrand.id} brandName={editorialBrand.name} />}
              <a className="btn btn-sm btn-ghost" href={ed.source_url} target="_blank" rel="noopener noreferrer">Quelle ↗</a>
            </div>
          </article>
        ) : null}
      </section>

      {banner && <section className="section" aria-label="Anzeige"><Banner p={banner} /></section>}

      <section className="section" aria-labelledby="week">
        <div className="section-head"><h2 id="week">{home.dropsThisWeekIsFallback ? 'Nächste Drops' : 'Drops diese Woche'}</h2><Link href="/kalender">Kalender →</Link></div>
        {featuredDrop?.release && (
          <ImpressionTracker campaignId={featuredDrop.campaign_id} placement="featured_drop">
            <ul className="release-list" style={{ marginBottom: 10 }} aria-label="Hervorgehobener Drop (Anzeige)"><ReleaseRow r={featuredDrop.release} /></ul>
          </ImpressionTracker>
        )}
        {home.dropsThisWeek.length
          ? <ul className="release-list">{home.dropsThisWeek.map((r) => <ReleaseRow key={r.id} r={r} />)}</ul>
          : <EmptyState title="Diese Woche sind keine verifizierten Drops eingetragen." />}
      </section>

      <section className="section" aria-labelledby="new">
        <div className="section-head"><h2 id="new">Neu im Katalog</h2><Link href="/suche?sort=newest">Alle →</Link></div>
        <ProductGrid items={home.newInCatalog.slice(0, 8)} label="Neu im Katalog" />
      </section>

      <section className="section" aria-labelledby="deals">
        <div className="section-head"><h2 id="deals">Hot Deals</h2><Link href="/deals">Alle Deals →</Link></div>
        {home.hotDeals.length ? <ProductGrid items={home.hotDeals.slice(0, 4)} label="Hot Deals" /> : <EmptyState title="Gerade keine Deals mit belastbarem Vergleichspreis." />}
      </section>

      <section className="section" aria-labelledby="brands">
        <div className="section-head"><h2 id="brands">Marken im Fokus</h2><Link href="/marken">A–Z →</Link></div>
        <div className="chips">
          {home.brands.map((b) => <Link key={b.id} href={`/marken/${b.slug}`} className="chip" style={{ display: 'inline-flex', alignItems: 'center' }}>{b.name}</Link>)}
        </div>
      </section>
      <span hidden>{ProductCard.name}</span>
    </div>
  );
}
