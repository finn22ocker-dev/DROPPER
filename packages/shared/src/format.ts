export type Locale = 'de' | 'en';

const localeTag = (l: Locale) => (l === 'de' ? 'de-DE' : 'en-GB');

/** Preis in EUR; null/undefined => "Preis unbekannt". */
export function formatPrice(cents: number | null | undefined, locale: Locale = 'de', currency = 'EUR'): string | null {
  if (cents === null || cents === undefined) return null;
  return new Intl.NumberFormat(localeTag(locale), { style: 'currency', currency }).format(cents / 100);
}

export interface ReleaseTiming {
  release_date: string; // YYYY-MM-DD
  release_at: string | null;
  time_confirmed: boolean;
}

/** Anzeige von Datum und Uhrzeit in der Zeitzone des Nutzers. */
export function formatReleaseWhen(r: ReleaseTiming, timeZone: string, locale: Locale = 'de'): { date: string; time: string | null } {
  if (r.time_confirmed && r.release_at) {
    const d = new Date(r.release_at);
    return {
      date: new Intl.DateTimeFormat(localeTag(locale), { weekday: 'short', day: '2-digit', month: 'short', timeZone }).format(d),
      time: new Intl.DateTimeFormat(localeTag(locale), { hour: '2-digit', minute: '2-digit', timeZone, timeZoneName: 'short' }).format(d),
    };
  }
  // Nur der Tag ist bekannt: als Kalendertag ohne Zeitzonenverschiebung anzeigen.
  const [y, m, day] = r.release_date.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1, day!, 12));
  return {
    date: new Intl.DateTimeFormat(localeTag(locale), { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' }).format(d),
    time: null,
  };
}

export function countdownParts(targetIso: string, now: Date = new Date()) {
  const ms = new Date(targetIso).getTime() - now.getTime();
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

export function formatCountdown(targetIso: string, locale: Locale = 'de', now: Date = new Date()): string | null {
  const p = countdownParts(targetIso, now);
  if (!p) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = locale === 'de' ? 'T' : 'd';
  return p.days > 0 ? `${p.days}${d} ${pad(p.hours)}:${pad(p.minutes)}:${pad(p.seconds)}` : `${pad(p.hours)}:${pad(p.minutes)}:${pad(p.seconds)}`;
}

/** Datenstand relativ ("vor 3 Std."). */
export function formatRelative(iso: string | null | undefined, locale: Locale = 'de', now: Date = new Date()): string | null {
  if (!iso) return null;
  const diff = (new Date(iso).getTime() - now.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(localeTag(locale), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

export function isStale(lastCheckedIso: string | null | undefined, staleAfterHours: number, now: Date = new Date()): boolean {
  if (!lastCheckedIso) return true;
  return now.getTime() - new Date(lastCheckedIso).getTime() > staleAfterHours * 3600 * 1000;
}
