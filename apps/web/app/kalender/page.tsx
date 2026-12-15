import Link from 'next/link';
import type { Metadata } from 'next';
import { listReleases, type ReleaseRange } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { ReleaseRow } from '@/components/ReleaseRow';
import { EmptyState } from '@/components/States';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Release-Kalender', description: 'Streetwear- und Sneaker-Drops chronologisch, mit Countdown bei bestätigter Uhrzeit.' };

const RANGES: { key: ReleaseRange; label: string }[] = [
  { key: 'today', label: 'Heute' }, { key: 'week', label: 'Diese Woche' }, { key: 'upcoming', label: 'Kommend' }, { key: 'all', label: 'Alle' },
];

export default async function Kalender({ searchParams }: { searchParams: Promise<{ range?: string; tz?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.find((r) => r.key === sp.range)?.key ?? 'upcoming') as ReleaseRange;
  const releases = await listReleases(db(), { range, tz: sp.tz ?? 'Europe/Berlin' });
  return (
    <div className="container">
      <h1 style={{ marginTop: 32 }}>Kalender</h1>
      <p className="muted">Zeiten in deiner lokalen Zeitzone. „Uhrzeit offen“, wenn die Quelle nur den Tag nennt. Jeder Termin verlinkt seine Quelle.</p>
      <nav className="tabs" aria-label="Zeitraum">
        {RANGES.map((r) => <Link key={r.key} href={`/kalender?range=${r.key}`} className="chip" aria-pressed={r.key === range} aria-current={r.key === range ? 'page' : undefined} style={{ display: 'inline-flex', alignItems: 'center' }}>{r.label}</Link>)}
      </nav>
      {releases.length
        ? <ul className="release-list">{releases.map((r) => <ReleaseRow key={r.id} r={r} />)}</ul>
        : <EmptyState title="Keine Releases in diesem Zeitraum."><Link className="btn btn-sm" href="/kalender?range=all">Alle anzeigen</Link></EmptyState>}
    </div>
  );
}
