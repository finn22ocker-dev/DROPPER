import { useCallback, useEffect, useState } from 'react';

export const errorMessage = (e: unknown) => {
  const msg = (e as Error)?.message ?? String(e);
  return /network|fetch|Failed/i.test(msg) ? 'Keine Verbindung. Prüfe dein Internet und versuche es erneut.' : msg;
};

/** Lädt Daten mit Lade-, Fehler- und Offline-Zustand. `deps` bestimmen, wann neu geladen wird. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [st, setSt] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    fn().then(
      (data) => { if (alive) setSt({ data, error: null, loading: false }); },
      (e) => { if (alive) setSt((s) => ({ ...s, error: errorMessage(e), loading: false })); },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  const reload = useCallback(() => { setSt((s) => ({ ...s, loading: true, error: null })); setNonce((n) => n + 1); }, []);
  return { ...st, reload };
}

export const deviceTz = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'; } catch { return 'Europe/Berlin'; }
};
