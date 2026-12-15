'use client';
import { useEffect, useState } from 'react';
import { formatCountdown } from '@dropindex/shared';

export function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (!now) return <span className="countdown" aria-hidden>––:––:––</span>;
  const s = formatCountdown(target, 'de', now);
  if (!s) return null;
  return <span className="countdown" role="timer" aria-label={`Noch ${s}`}>{s}</span>;
}
