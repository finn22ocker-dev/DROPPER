'use client';
import { useEffect, useRef, type ReactNode } from 'react';

/** Meldet eine Impression erst, wenn mindestens 50 % der Anzeige 1 Sekunde sichtbar waren – einmal pro Sitzung. */
export function ImpressionTracker({ campaignId, placement, children }: { campaignId: string; placement: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const key = `di-imp-${campaignId}`;
    if (sessionStorage.getItem(key)) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && entry.intersectionRatio >= 0.5 && document.visibilityState === 'visible') {
        timer ??= setTimeout(() => {
          sessionStorage.setItem(key, '1');
          void fetch('/api/v1/ads/impression', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ campaignId, placement }), keepalive: true });
          io.disconnect();
        }, 1000);
      } else if (timer) { clearTimeout(timer); timer = null; }
    }, { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => { io.disconnect(); if (timer) clearTimeout(timer); };
  }, [campaignId, placement]);
  return <div ref={ref}>{children}</div>;
}
