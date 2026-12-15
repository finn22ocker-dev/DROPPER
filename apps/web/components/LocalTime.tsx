'use client';
import { useSyncExternalStore } from 'react';
import { formatReleaseWhen, type ReleaseTiming } from '@dropindex/shared';

const noop = () => () => {};
const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'; } catch { return 'Europe/Berlin'; } };

/** Zeigt Datum/Uhrzeit in der Zeitzone des Browsers (Server rendert Europe/Berlin als Ausgangswert). */
export function LocalWhen({ r }: { r: ReleaseTiming }) {
  const tz = useSyncExternalStore(noop, browserTz, () => 'Europe/Berlin');
  const w = formatReleaseWhen(r, tz);
  return (
    <span className="when">
      <strong>{w.date}</strong>
      {w.time ? <span>{w.time}</span> : <span className="muted">Uhrzeit offen</span>}
    </span>
  );
}
