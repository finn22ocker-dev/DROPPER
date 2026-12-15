import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getRelease } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { Countdown } from '@/components/Countdown';
import { LocalWhen } from '@/components/LocalTime';
import { RemindButton } from '@/components/ToggleButtons';
import { ReleaseStatus, releaseIsPast } from '@/components/ReleaseRow';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await getRelease(db(), (await params).slug);
  if (!r) return { title: 'Release nicht gefunden' };
  return { title: `${r.brand.name}: ${r.title}`, description: `Release ${r.title} von ${r.brand.name} am ${r.release_date}.`, alternates: { canonical: `/release/${r.slug}` } };
}

export default async function ReleasePage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await getRelease(db(), (await params).slug);
  if (!r) notFound();
  const past = releaseIsPast(r);
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Event', name: `${r.brand.name} – ${r.title}`, startDate: r.release_at ?? r.release_date, eventStatus: 'https://schema.org/EventScheduled', url: r.source_url };
  return (
    <div className="container" style={{ maxWidth: 860, paddingTop: 36 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Link href={`/marken/${r.brand.slug}`} className="muted mono">{r.brand.name}</Link>
      <h1 style={{ fontSize: 'clamp(2rem,5vw,3.6rem)', margin: '8px 0 20px' }}>{r.title}</h1>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <LocalWhen r={r} /><ReleaseStatus r={r} />
        {r.time_confirmed && r.release_at && !past ? <Countdown target={r.release_at} /> : null}
      </div>
      {r.description && <p style={{ marginTop: 20 }}>{r.description}</p>}
      <div style={{ display: 'flex', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
        {!past && <RemindButton releaseId={r.id} title={r.title} />}
        <a className="btn btn-sm" href={r.source_url} target="_blank" rel="noopener noreferrer">Quelle ↗</a>
        {r.product_slug && <Link className="btn btn-sm" href={`/produkt/${r.product_slug}`}>Zum Produkt</Link>}
      </div>
      <p className="muted" style={{ marginTop: 28, fontSize: '.9rem' }}>Zeiten in deiner lokalen Zeitzone. Ist nur der Tag bekannt, zeigen wir „Uhrzeit offen“.</p>
    </div>
  );
}
