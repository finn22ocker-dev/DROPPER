'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { formatPrice } from '@dropindex/shared';
import { api } from '@/lib/client';

type Price = { format_code: string; format_name: string; duration_days: number; price_cents: number; active: boolean; slot_count: number };
type Data = { prices: Price[]; offers: { id: string; name: string; shop: string }[]; releases: { id: string; title: string; release_date: string }[] };

const tomorrow = () => { const d = new Date(Date.now() + 86400000); return d.toISOString().slice(0, 10); };

export function NewCampaign({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [format, setFormat] = useState('home_banner');
  const [pickedDays, setDays] = useState<number | null>(null);
  const [creative, setCreative] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<Data>(`/brand/${brandId}/campaigns`).then(setData).catch((e) => setLoadErr((e as Error).message));
  }, [brandId]);

  const prices = useMemo(() => (data?.prices ?? []).filter((p) => p.active && p.format_code === format), [data, format]);
  const formats = useMemo(() => [...new Map((data?.prices ?? []).filter((p) => p.active).map((p) => [p.format_code, p.format_name])).entries()], [data]);
  const days = prices.some((p) => p.duration_days === pickedDays) ? pickedDays : (prices[0]?.duration_days ?? null);
  const price = prices.find((p) => p.duration_days === days) ?? null;

  if (loadErr) return <p className="error-text" role="alert">{loadErr}</p>;
  if (!data) return <div className="skeleton" style={{ height: 320, borderRadius: 16 }} aria-label="Lädt" />;

  return (
    <form style={{ marginTop: 24 }} onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const s = (k: string) => (String(f.get(k) ?? '').trim() || undefined);
      setBusy(true); setErr(null);
      try {
        await api(`/brand/${brandId}/campaigns`, { method: 'POST', body: JSON.stringify({
          format, durationDays: days, startDate: s('start'), title: s('title'), body: s('body'), targetUrl: s('target'),
          offerId: s('offer'), releaseId: s('release'), creativePath: creative ?? undefined,
        }) });
        router.push(`/brand?b=${brandId}`); router.refresh();
      } catch (ex) { setErr((ex as Error).message); } finally { setBusy(false); }
    }}>
      <fieldset style={{ border: 0, padding: 0 }}>
        <legend className="muted" style={{ marginBottom: 8 }}>Format</legend>
        <div className="chips" role="radiogroup">
          {formats.map(([code, name]) => (
            <label key={code} className="chip" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
              <input type="radio" name="format" value={code} checked={format === code} onChange={() => setFormat(code)} /> {name}
            </label>
          ))}
        </div>
      </fieldset>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12, marginTop: 16 }}>
        <div className="field"><label htmlFor="n-start">Start (00:00 Uhr Berlin)</label><input id="n-start" name="start" type="date" className="input" required min={tomorrow()} defaultValue={tomorrow()} /></div>
        <div className="field"><label htmlFor="n-days">Laufzeit</label>
          <select id="n-days" className="input" value={days ?? ''} onChange={(e) => setDays(Number(e.target.value))}>
            {prices.map((p) => <option key={p.duration_days} value={p.duration_days}>{p.duration_days} Tage · {formatPrice(p.price_cents)}</option>)}
          </select></div>
      </div>

      <div className="field"><label htmlFor="n-title">Titel</label><input id="n-title" name="title" className="input" required minLength={3} maxLength={60} /></div>

      {format === 'home_banner' && (
        <>
          <div className="field"><label htmlFor="n-body">Text (optional)</label><input id="n-body" name="body" className="input" maxLength={140} /></div>
          <div className="field"><label htmlFor="n-target">Ziel-URL (https)</label><input id="n-target" name="target" type="url" pattern="https://.*" className="input" required /></div>
          <div className="field"><label htmlFor="n-img">Motiv (JPG/PNG/WebP, Querformat empfohlen)</label>
            <input id="n-img" type="file" accept="image/jpeg,image/png,image/webp" className="input" required={!creative} onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file) return;
              setUploading(true); setErr(null);
              try {
                const fd = new FormData(); fd.set('file', file);
                const r = await api<{ path: string }>(`/brand/${brandId}/uploads`, { method: 'POST', body: fd });
                setCreative(r.path);
              } catch (ex) { setErr((ex as Error).message); setCreative(null); } finally { setUploading(false); }
            }} />
            {uploading && <span className="muted">Wird hochgeladen …</span>}
            {creative && <span className="muted">Motiv hochgeladen.</span>}
          </div>
        </>
      )}
      {format === 'deals_sponsored' && (
        <div className="field"><label htmlFor="n-offer">Angebot</label>
          {data.offers.length ? (
            <select id="n-offer" name="offer" className="input" required>
              {data.offers.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.shop}</option>)}
            </select>
          ) : <p className="muted">Für deine Marke gibt es noch kein freigegebenes Angebot im Katalog.</p>}
        </div>
      )}
      {format === 'featured_drop' && (
        <div className="field"><label htmlFor="n-rel">Release</label>
          {data.releases.length ? (
            <select id="n-rel" name="release" className="input" required>
              {data.releases.map((r) => <option key={r.id} value={r.id}>{r.title} · {r.release_date}</option>)}
            </select>
          ) : <p className="muted">Für deine Marke gibt es noch keinen veröffentlichten Release.</p>}
        </div>
      )}

      <div className="notice" style={{ margin: '12px 0 16px' }}>
        Preis: <strong>{price ? formatPrice(price.price_cents) : '–'}</strong>{price ? ` für ${price.duration_days} Tage` : ''}. Der endgültige Preis wird beim Einreichen auf dem Server berechnet.
        Bezahlt wird erst nach der Freigabe.
      </div>
      {err && <p className="error-text" role="alert">{err}</p>}
      <button className="btn btn-primary" disabled={busy || uploading || !price}>{busy ? 'Wird eingereicht …' : 'Zur Prüfung einreichen'}</button>
    </form>
  );
}
