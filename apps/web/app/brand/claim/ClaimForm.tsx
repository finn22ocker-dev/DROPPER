'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

type B = { id: string; slug: string; name: string };

export function ClaimForm({ brands, initialSlug, defaultEmail }: { brands: B[]; initialSlug?: string; defaultEmail: string }) {
  const [brandId, setBrandId] = useState(brands.find((b) => b.slug === initialSlug)?.id ?? '');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState<string | null>(null);

  if (state === 'done') {
    return <div className="notice ok" role="status" style={{ marginTop: 20 }}>Anfrage eingereicht. Wir prüfen sie und melden uns per E-Mail. Danach erscheint die Marke in deinem Brand-Dashboard.</div>;
  }
  return (
    <form style={{ marginTop: 20 }} onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const s = (k: string) => (String(f.get(k) ?? '').trim() || undefined);
      setState('busy'); setErr(null);
      try {
        await api('/brand/claims', { method: 'POST', body: JSON.stringify({ brandId, companyName: s('company'), contactEmail: s('email'), evidenceUrl: s('evidence'), message: s('message') }) });
        setState('done');
      } catch (ex) { setErr((ex as Error).message); setState('idle'); }
    }}>
      <div className="field"><label htmlFor="c-brand">Marke</label>
        <select id="c-brand" className="input" required value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="">Bitte wählen</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select></div>
      <div className="field"><label htmlFor="c-company">Firma</label><input id="c-company" name="company" className="input" required minLength={2} maxLength={120} autoComplete="organization" /></div>
      <div className="field"><label htmlFor="c-email">Kontakt-E-Mail</label><input id="c-email" name="email" type="email" className="input" required defaultValue={defaultEmail} autoComplete="email" /></div>
      <div className="field"><label htmlFor="c-evidence">Nachweis (https-Link, optional)</label><input id="c-evidence" name="evidence" type="url" pattern="https://.*" className="input" placeholder="https://…/impressum" /></div>
      <div className="field"><label htmlFor="c-msg">Nachricht (optional)</label><textarea id="c-msg" name="message" className="input" rows={4} maxLength={1000} /></div>
      {err && <p className="error-text" role="alert">{err}</p>}
      <button className="btn btn-primary" disabled={state === 'busy' || !brandId}>{state === 'busy' ? 'Wird gesendet …' : 'Anfrage senden'}</button>
    </form>
  );
}
