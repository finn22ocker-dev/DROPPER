'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { NotificationPrefs } from '@dropindex/shared';
import { api } from '@/lib/client';

export function LogoutButton() {
  const router = useRouter();
  return <button className="btn btn-ghost" onClick={async () => { await api('/auth/logout', { method: 'POST' }); router.push('/'); router.refresh(); }}>Abmelden</button>;
}

export function PrefsForm({ initial }: { initial: NotificationPrefs }) {
  const [p, setP] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const set = <K extends keyof NotificationPrefs>(k: K, v: NotificationPrefs[K]) => setP({ ...p, [k]: v });
  return (
    <form style={{ maxWidth: 560 }} onSubmit={async (e) => {
      e.preventDefault();
      try { await api('/me/notification-prefs', { method: 'PUT', body: JSON.stringify(p) }); setMsg('Gespeichert.'); } catch (err) { setMsg((err as Error).message); }
    }}>
      {([['pushEnabled', 'Push-Benachrichtigungen (App)'], ['dropReminders', 'Erinnerungen für gemerkte Drops'], ['followedBrandDrops', 'Neue Drops gefolgter Marken']] as const).map(([k, label]) => (
        <label key={k} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 40 }}>
          <input type="checkbox" checked={p[k]} onChange={(e) => set(k, e.target.checked)} /> {label}
        </label>
      ))}
      <div className="field"><label htmlFor="lead">Vorlauf vor Drop-Start</label>
        <select id="lead" className="input" value={p.defaultLeadMinutes} onChange={(e) => set('defaultLeadMinutes', Number(e.target.value))}>
          {[5, 15, 30, 60, 120, 1440].map((m) => <option key={m} value={m}>{m < 60 ? `${m} Minuten` : m === 1440 ? '1 Tag' : `${m / 60} Std.`}</option>)}
        </select>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <div className="field" style={{ flex: 1 }}><label htmlFor="qs">Ruhezeit ab (Uhr)</label>
          <input id="qs" className="input" type="number" min={0} max={23} value={p.quietStart ?? ''} onChange={(e) => set('quietStart', e.target.value === '' ? null : Number(e.target.value))} /></div>
        <div className="field" style={{ flex: 1 }}><label htmlFor="qe">bis (Uhr)</label>
          <input id="qe" className="input" type="number" min={0} max={23} value={p.quietEnd ?? ''} onChange={(e) => set('quietEnd', e.target.value === '' ? null : Number(e.target.value))} /></div>
      </div>
      <div className="field"><label htmlFor="tz">Zeitzone</label>
        <input id="tz" className="input" value={p.timezone} onChange={(e) => set('timezone', e.target.value)} />
        <button type="button" className="btn btn-sm" style={{ justifySelf: 'start' }} onClick={() => set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)}>Zeitzone dieses Geräts übernehmen</button>
      </div>
      <button className="btn btn-primary" type="submit">Speichern</button>
      {msg && <p role="status" className="muted">{msg}</p>}
    </form>
  );
}
