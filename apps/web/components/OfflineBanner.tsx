'use client';
import { useEffect, useState } from 'react';

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const up = () => setOffline(!navigator.onLine);
    up();
    window.addEventListener('online', up);
    window.addEventListener('offline', up);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', up); };
  }, []);
  if (!offline) return null;
  return <div className="offline-banner" role="status">Du bist offline. Inhalte werden aktualisiert, sobald du wieder verbunden bist.</div>;
}
