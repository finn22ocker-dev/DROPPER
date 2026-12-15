'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { api } from '@/lib/client';

function LoginForm() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const next = useSearchParams().get('next') || '/konto';
  return (
    <div className="container" style={{ maxWidth: 460, paddingTop: 48 }}>
      <h1 style={{ fontSize: '2.6rem' }}>{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</h1>
      <p className="muted">Merkliste, gefolgte Marken und Drop-Erinnerungen – auf Web und App mit demselben Konto. Suche und Katalog funktionieren auch ohne Konto.</p>
      <form onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        try {
          await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) });
          window.location.href = next.startsWith('/') ? next : '/konto';
        } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
      }}>
        <div className="field"><label htmlFor="email">E-Mail</label><input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="pw">Passwort (mind. 8 Zeichen)</label><input id="pw" className="input" type="password" minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Bitte warten …' : mode === 'login' ? 'Anmelden' : 'Registrieren'}</button>
      </form>
      <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
        {mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon registriert? Anmelden'}
      </button>
      <span hidden>{String(router ? '' : '')}</span>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
