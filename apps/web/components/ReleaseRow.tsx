import Link from 'next/link';
import type { Release } from '@dropindex/shared';
import { Countdown } from './Countdown';
import { LocalWhen } from './LocalTime';
import { RemindButton } from './ToggleButtons';

const STATUS: Record<string, [string, string]> = {
  announced: ['Angekündigt', ''], live: ['Live', 'badge-live'], sold_out: ['Ausverkauft', 'badge-muted'],
  postponed: ['Verschoben', 'badge-muted'], cancelled: ['Abgesagt', 'badge-muted'],
};

export function releaseIsPast(r: Release, now = new Date()) {
  if (r.time_confirmed && r.release_at) return new Date(r.release_at) <= now;
  return r.release_date < now.toISOString().slice(0, 10);
}

export function ReleaseStatus({ r }: { r: Release }) {
  const past = releaseIsPast(r);
  if (r.status === 'announced' && past) return <span className="badge badge-muted">Erschienen</span>;
  const [label, cls] = STATUS[r.status] ?? STATUS.announced!;
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function ReleaseRow({ r }: { r: Release }) {
  const past = releaseIsPast(r);
  const showCountdown = r.time_confirmed && r.release_at && !past && r.status === 'announced';
  return (
    <li className="release-row fade-in">
      <LocalWhen r={r} />
      <div style={{ display: 'grid', gap: 4 }}>
        <span className="muted mono">{r.brand.name}</span>
        <Link href={`/release/${r.slug}`} className="title">{r.title}</Link>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <ReleaseStatus r={r} />
          {r.sponsored && <span className="badge badge-ad">{r.sponsored.label}</span>}
          {showCountdown ? <Countdown target={r.release_at!} /> : null}
        </span>
      </div>
      <div className="actions">
        {!past && <RemindButton releaseId={r.id} title={r.title} />}
      </div>
    </li>
  );
}
