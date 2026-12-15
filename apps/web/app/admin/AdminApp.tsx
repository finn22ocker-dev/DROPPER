'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { formatPrice } from '@dropindex/shared';
import { api } from '@/lib/client';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Overview = Record<string, any> & {
  claims: any[]; products: any[]; releases: any[]; sources: any[]; jobs: any[]; importRuns: any[]; campaigns: any[]; prices: any[];
  campaignCounts: { submitted: number; active: number }; failedNotifications: number; refundsRequired: any[]; featuredBrands: string[];
};

const TABS = [
  ['campaigns', 'Kampagnen'], ['claims', 'Markenanfragen'], ['csv', 'CSV-Import'], ['review', 'Freigaben'],
  ['releases', 'Releases'], ['prices', 'Preise'], ['sources', 'Quellen & Jobs'], ['featured', 'Startseite'],
] as const;
type Tab = (typeof TABS)[number][0];
const dt = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '–');

export function AdminApp() {
  const [tab, setTab] = useState<Tab>('campaigns');
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => api<Overview>('/admin/overview').then(setData).catch((e) => setErr((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok = 'Gespeichert.') => {
    setMsg(null); setErr(null);
    try { await fn(); setMsg(ok); await load(); } catch (e) { setErr((e as Error).message); }
  };

  if (!data) return err ? <p className="error-text" role="alert">{err}</p> : <div className="skeleton" style={{ height: 400, borderRadius: 16 }} aria-label="Lädt" />;
  const pendingClaims = data.claims.filter((c) => c.status === 'pending').length;

  return (
    <div>
      <div className="kpis" style={{ marginTop: 16 }}>
        <Kpi label="Kampagnen in Prüfung" v={data.campaignCounts.submitted} />
        <Kpi label="Aktive Kampagnen" v={data.campaignCounts.active} />
        <Kpi label="Offene Markenanfragen" v={pendingClaims} />
        <Kpi label="Freigaben offen" v={data.products.filter((p) => p.status === 'pending_review').length + data.releases.filter((r) => r.publish_status === 'pending_review').length} />
        <Kpi label="Fehlgeschl. Push (7 T.)" v={data.failedNotifications} />
      </div>
      {data.refundsRequired.length > 0 && (
        <div className="notice err" style={{ marginTop: 12 }} role="alert">
          {data.refundsRequired.length} Zahlung(en) kamen nach Ablauf der Reservierung an und der Slot war vergeben. Bitte im Stripe-Dashboard erstatten:
          {' '}{data.refundsRequired.map((r) => r.entity_id).join(', ')}
        </div>
      )}
      <nav className="tabs" role="tablist" aria-label="Bereiche">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip${tab === k ? ' badge-accent' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </nav>
      <div aria-live="polite">
        {msg && <p className="notice ok" role="status">{msg}</p>}
        {err && <p className="notice err" role="alert">{err}</p>}
      </div>

      {tab === 'campaigns' && <Campaigns data={data} act={act} />}
      {tab === 'claims' && <Claims data={data} act={act} />}
      {tab === 'csv' && <CsvImport onDone={load} />}
      {tab === 'review' && <Review data={data} act={act} />}
      {tab === 'releases' && <Releases data={data} act={act} />}
      {tab === 'prices' && <Prices data={data} act={act} />}
      {tab === 'sources' && <Sources data={data} act={act} />}
      {tab === 'featured' && <Featured data={data} act={act} />}
    </div>
  );
}

type P = { data: Overview; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void> };

function Kpi({ label, v }: { label: string; v: number }) {
  return <div className="kpi"><span className="muted">{label}</span><strong>{v}</strong></div>;
}
function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
const askReason = (label: string) => window.prompt(`Begründung für ${label}:`)?.trim() || null;

function Campaigns({ data, act }: P) {
  return (
    <Table head={['Marke', 'Anzeige', 'Zeitraum', 'Status', 'Zahlung', 'Preis', 'Impr./Klicks', '']}>
      {data.campaigns.map((c) => (
        <tr key={c.id}>
          <td>{c.brand_name}</td>
          <td><strong>{c.title}</strong><br /><span className="muted">{c.format}</span>{c.target_url && <><br /><a href={c.target_url} rel="noopener noreferrer" target="_blank">{c.target_url}</a></>}
            {c.creative_path && <><br /><a href={`/api/v1/media/${encodeURIComponent(c.creative_path)}`} target="_blank">Motiv ansehen</a></>}</td>
          <td>{dt(c.starts_at)} – {dt(c.ends_at)}</td>
          <td>{c.status}{c.rejection_reason ? ` (${c.rejection_reason})` : ''}</td>
          <td>{c.payment_status}</td>
          <td>{formatPrice(c.price_cents)}</td>
          <td>{c.impressions} / {c.clicks}</td>
          <td>{c.status === 'submitted' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-sm btn-primary" onClick={() => act(() => api(`/admin/campaigns/${c.id}/review`, { method: 'POST', body: JSON.stringify({ approve: true }) }), 'Kampagne freigegeben.')}>Freigeben</button>
              <button className="btn btn-sm" onClick={() => { const r = askReason('die Ablehnung'); if (r) act(() => api(`/admin/campaigns/${c.id}/review`, { method: 'POST', body: JSON.stringify({ approve: false, reason: r }) }), 'Kampagne abgelehnt.'); }}>Ablehnen</button>
            </div>
          )}</td>
        </tr>
      ))}
    </Table>
  );
}

function Claims({ data, act }: P) {
  return (
    <Table head={['Marke', 'Firma / Kontakt', 'Nachweis', 'Status', 'Eingang', '']}>
      {data.claims.map((c) => (
        <tr key={c.id}>
          <td>{c.brand_name}</td>
          <td>{c.company_name}<br /><span className="muted">{c.contact_email} (Konto: {c.user_email})</span>{c.message && <><br /><span className="muted">{c.message}</span></>}</td>
          <td>{c.evidence_url ? <a href={c.evidence_url} target="_blank" rel="noopener noreferrer">Link</a> : '–'}</td>
          <td>{c.status}{c.review_reason ? ` (${c.review_reason})` : ''}</td>
          <td>{dt(c.created_at)}</td>
          <td>{c.status === 'pending' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-sm btn-primary" onClick={() => act(() => api(`/admin/claims/${c.id}/review`, { method: 'POST', body: JSON.stringify({ approve: true }) }), 'Anfrage angenommen.')}>Annehmen</button>
              <button className="btn btn-sm" onClick={() => { const r = askReason('die Ablehnung'); if (r) act(() => api(`/admin/claims/${c.id}/review`, { method: 'POST', body: JSON.stringify({ approve: false, reason: r }) }), 'Anfrage abgelehnt.'); }}>Ablehnen</button>
            </div>
          )}</td>
        </tr>
      ))}
    </Table>
  );
}

type Report = { runId?: string; dryRun: boolean; totals: Record<string, number>; rows: { line: number; external_ref?: string; status: string; messages: string[] }[] };

function CsvImport({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState('csv-admin');
  const [publish, setPublish] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async (commit: boolean) => {
    if (!file) return;
    setBusy(true); setErr(null);
    const fd = new FormData(); fd.set('file', file); fd.set('source', source); if (commit) fd.set('commit', '1'); if (publish) fd.set('publish', '1');
    try { setReport(await api<Report>('/admin/csv-import', { method: 'POST', body: fd })); if (commit) onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const csvReport = () => {
    if (!report) return;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const body = ['line,external_ref,status,messages', ...report.rows.map((r) => [r.line, esc(r.external_ref ?? ''), r.status, esc(r.messages.join(' | '))].join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'text/csv' })); a.download = 'import-report.csv'; a.click();
  };
  return (
    <section>
      <p className="muted">Spalten wie in <code>packages/db/data/templates/products-template.csv</code>. Erst Vorschau, dann importieren. Wiederholte Importe aktualisieren bestehende Einträge (Schlüssel: Quelle + external_ref).</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <div className="field"><label htmlFor="csv-file">CSV-Datei</label><input id="csv-file" type="file" accept=".csv,text/csv" className="input" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setReport(null); }} /></div>
        <div className="field"><label htmlFor="csv-src">Quellen-Kennung</label><input id="csv-src" className="input" value={source} onChange={(e) => setSource(e.target.value)} /></div>
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Direkt veröffentlichen (sonst in die Freigabe)</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" disabled={!file || busy} onClick={() => send(false)}>Vorschau</button>
        <button className="btn btn-primary" disabled={!file || busy || !report?.dryRun || report.totals.error === report.totals.rows} onClick={() => send(true)}>Importieren</button>
        {report && <button className="btn btn-ghost" onClick={csvReport}>Fehlerbericht herunterladen</button>}
      </div>
      {err && <p className="error-text" role="alert">{err}</p>}
      {report && (
        <div style={{ marginTop: 16 }}>
          <p><strong>{report.dryRun ? 'Vorschau' : 'Import abgeschlossen'}:</strong> {report.totals.rows} Zeilen · {report.totals.new} neu · {report.totals.update} Aktualisierung · {report.totals.duplicate} Duplikate · {report.totals.error} Fehler</p>
          <Table head={['Zeile', 'Referenz', 'Ergebnis', 'Hinweise']}>
            {report.rows.slice(0, 500).map((r) => <tr key={`${r.line}-${r.external_ref}`}><td>{r.line}</td><td>{r.external_ref ?? '–'}</td><td>{r.status}</td><td className={r.status === 'error' ? 'error-text' : 'muted'}>{r.messages.join(' · ')}</td></tr>)}
          </Table>
        </div>
      )}
    </section>
  );
}

function Review({ data, act }: P) {
  const pub = (entity: string, id: string, status: string) => act(() => api('/admin/publish', { method: 'POST', body: JSON.stringify({ entity, id, status }) }));
  const rel = data.releases.filter((r) => r.publish_status === 'pending_review');
  return (
    <>
      <h2 style={{ fontSize: '1.3rem' }}>Produkte</h2>
      {data.products.length === 0 ? <p className="muted">Keine offenen Produkte.</p> : (
        <Table head={['Produkt', 'Marke', 'Kategorie', 'Status', '']}>
          {data.products.map((p) => (
            <tr key={p.id}><td>{p.name}</td><td>{p.brand_name}</td><td>{p.category ?? '–'}</td><td>{p.status}</td>
              <td><div style={{ display: 'flex', gap: 6 }}><button className="btn btn-sm btn-primary" onClick={() => pub('product', p.id, 'published')}>Veröffentlichen</button><button className="btn btn-sm" onClick={() => pub('product', p.id, 'rejected')}>Ablehnen</button></div></td></tr>
          ))}
        </Table>
      )}
      <h2 style={{ fontSize: '1.3rem', marginTop: 24 }}>Releases</h2>
      {rel.length === 0 ? <p className="muted">Keine offenen Releases.</p> : (
        <Table head={['Release', 'Marke', 'Datum', 'Quelle', '']}>
          {rel.map((r) => (
            <tr key={r.id}><td>{r.title}</td><td>{r.brand_name}</td><td>{r.release_date}</td><td><a href={r.source_url} target="_blank" rel="noopener noreferrer">Quelle</a></td>
              <td><div style={{ display: 'flex', gap: 6 }}><button className="btn btn-sm btn-primary" onClick={() => pub('release', r.id, 'published')}>Veröffentlichen</button><button className="btn btn-sm" onClick={() => pub('release', r.id, 'rejected')}>Ablehnen</button></div></td></tr>
          ))}
        </Table>
      )}
    </>
  );
}

function Releases({ data, act }: P) {
  return (
    <>
      <details className="card" style={{ padding: 16, marginBottom: 20 }}>
        <summary><strong>Neuen Release redaktionell anlegen</strong></summary>
        <form style={{ marginTop: 12 }} onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget); const s = (k: string) => (String(f.get(k) ?? '').trim() || undefined);
          act(() => api('/admin/releases', { method: 'POST', body: JSON.stringify({
            brandSlug: s('brand'), title: s('title'), description: s('desc'), releaseDate: s('date'), releaseTime: s('time'),
            status: s('status'), sourceUrl: s('source'), productSlug: s('product'), editorialPick: f.get('pick') === 'on', publish: f.get('publish') === 'on',
          }) }), 'Release gespeichert.');
        }}>
          <p className="muted">Nur Termine aus einer überprüfbaren Quelle eintragen. Uhrzeit leer lassen, wenn sie nicht bestätigt ist („Uhrzeit offen“).</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
            <div className="field"><label htmlFor="r-brand">Marken-Slug</label><input id="r-brand" name="brand" className="input" required placeholder="6pm" /></div>
            <div className="field"><label htmlFor="r-title">Titel</label><input id="r-title" name="title" className="input" required /></div>
            <div className="field"><label htmlFor="r-date">Datum</label><input id="r-date" name="date" type="date" className="input" required /></div>
            <div className="field"><label htmlFor="r-time">Uhrzeit (Berlin, optional)</label><input id="r-time" name="time" type="time" className="input" /></div>
            <div className="field"><label htmlFor="r-status">Status</label><select id="r-status" name="status" className="input"><option value="announced">Angekündigt</option><option value="live">Live</option><option value="sold_out">Ausverkauft</option><option value="postponed">Verschoben</option><option value="cancelled">Abgesagt</option></select></div>
            <div className="field"><label htmlFor="r-src">Quelle (URL)</label><input id="r-src" name="source" type="url" className="input" required /></div>
            <div className="field"><label htmlFor="r-prod">Produkt-Slug (optional)</label><input id="r-prod" name="product" className="input" /></div>
          </div>
          <div className="field"><label htmlFor="r-desc">Beschreibung</label><textarea id="r-desc" name="desc" className="input" rows={3} maxLength={1000} /></div>
          <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" name="pick" /> Redaktionstipp (Startseite)</label>
          <label style={{ display: 'flex', gap: 8, margin: '6px 0 12px' }}><input type="checkbox" name="publish" /> Sofort veröffentlichen</label>
          <button className="btn btn-primary">Speichern</button>
        </form>
      </details>
      <Table head={['Release', 'Marke', 'Datum', 'Status', 'Sichtbarkeit', 'Tipp']}>
        {data.releases.map((r) => (
          <tr key={r.id}>
            <td><a href={`/release/${r.slug}`}>{r.title}</a></td><td>{r.brand_name}</td>
            <td>{r.release_date}{r.time_confirmed && r.release_at ? ` · ${dt(r.release_at)}` : ' · Uhrzeit offen'}</td>
            <td><select className="input" aria-label={`Status ${r.title}`} value={r.status} onChange={(e) => act(() => api('/admin/releases', { method: 'PATCH', body: JSON.stringify({ id: r.id, status: e.target.value }) }))}>
              {['announced', 'live', 'sold_out', 'postponed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}</select></td>
            <td><select className="input" aria-label={`Sichtbarkeit ${r.title}`} value={r.publish_status} onChange={(e) => act(() => api('/admin/publish', { method: 'POST', body: JSON.stringify({ entity: 'release', id: r.id, status: e.target.value }) }))}>
              {['published', 'pending_review', 'rejected', 'hidden'].map((s) => <option key={s} value={s}>{s}</option>)}</select></td>
            <td><input type="checkbox" aria-label={`Redaktionstipp ${r.title}`} checked={r.editorial_pick} onChange={(e) => act(() => api('/admin/releases', { method: 'PATCH', body: JSON.stringify({ id: r.id, editorialPick: e.target.checked }) }))} /></td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function Prices({ data, act }: P) {
  return (
    <>
      <p className="muted">Festpreise je Format und Laufzeit (brutto, EUR). Änderungen gelten für neue Buchungen; bestehende Kampagnen behalten ihren Preis.</p>
      <Table head={['Format', 'Laufzeit', 'Preis (€)', 'Aktiv', '']}>
        {data.prices.map((p) => <PriceRow key={`${p.format_code}-${p.duration_days}`} p={p} act={act} />)}
      </Table>
      <form className="card" style={{ padding: 16, marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }} onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        act(() => api('/admin/prices', { method: 'PUT', body: JSON.stringify({ format: f.get('format'), durationDays: Number(f.get('days')), priceCents: Math.round(Number(f.get('eur')) * 100), active: true }) }));
      }}>
        <div className="field"><label htmlFor="p-f">Format</label><select id="p-f" name="format" className="input"><option value="home_banner">home_banner</option><option value="deals_sponsored">deals_sponsored</option><option value="featured_drop">featured_drop</option></select></div>
        <div className="field"><label htmlFor="p-d">Tage</label><input id="p-d" name="days" type="number" min={1} max={90} className="input" required /></div>
        <div className="field"><label htmlFor="p-e">Preis €</label><input id="p-e" name="eur" type="number" min={1} step="0.01" className="input" required /></div>
        <button className="btn">Laufzeit hinzufügen</button>
      </form>
    </>
  );
}

function PriceRow({ p, act }: { p: any; act: P['act'] }) {
  const [eur, setEur] = useState(String(p.price_cents / 100));
  const save = (active: boolean) => act(() => api('/admin/prices', { method: 'PUT', body: JSON.stringify({ format: p.format_code, durationDays: p.duration_days, priceCents: Math.round(Number(eur) * 100), active }) }));
  return (
    <tr>
      <td>{p.format_name}</td><td>{p.duration_days} Tage</td>
      <td><input className="input" style={{ maxWidth: 120 }} type="number" min={1} step="0.01" value={eur} onChange={(e) => setEur(e.target.value)} aria-label={`Preis ${p.format_name} ${p.duration_days} Tage`} /></td>
      <td><input type="checkbox" checked={p.active} onChange={(e) => save(e.target.checked)} aria-label="Aktiv" /></td>
      <td><button className="btn btn-sm" onClick={() => save(p.active)}>Speichern</button></td>
    </tr>
  );
}

function Sources({ data, act }: P) {
  return (
    <>
      <h2 style={{ fontSize: '1.3rem' }}>Datenquellen</h2>
      <p className="muted">Feeds laufen automatisch nur mit dokumentierter Erlaubnis („granted“). Erlaubnis bitte mit Nachweis (z. B. E-Mail der Marke) vermerken.</p>
      <Table head={['Quelle', 'Adapter', 'Erlaubnis', 'Letzter Erfolg', 'Letzter Fehler', '']}>
        {data.sources.map((s) => (
          <tr key={s.id}>
            <td>{s.name}<br /><span className="muted mono">{s.slug}</span></td>
            <td>{s.adapter ?? s.kind}</td>
            <td>{s.permission_status}{s.permission_note ? <><br /><span className="muted">{s.permission_note}</span></> : null}</td>
            <td>{dt(s.last_success_at)}</td>
            <td className={s.last_error ? 'error-text' : 'muted'}>{s.last_error ?? '–'}</td>
            <td>{s.adapter && (
              <div style={{ display: 'grid', gap: 6 }}>
                <button className="btn btn-sm" onClick={() => act(() => api('/admin/sources', { method: 'POST', body: JSON.stringify({ action: 'run', slug: s.slug }) }), 'Feed-Lauf beendet.')}>Jetzt abrufen</button>
                <button className="btn btn-sm btn-ghost" onClick={() => {
                  const status = window.prompt('Neuer Status (granted, pending, revoked):', s.permission_status)?.trim();
                  const note = status && window.prompt('Nachweis / Notiz (min. 3 Zeichen):', s.permission_note ?? '')?.trim();
                  if (status && note) act(() => api('/admin/sources', { method: 'POST', body: JSON.stringify({ action: 'permission', id: s.id, status, note }) }));
                }}>Erlaubnis ändern</button>
              </div>
            )}</td>
          </tr>
        ))}
      </Table>
      <h2 style={{ fontSize: '1.3rem', marginTop: 24 }}>Hintergrund-Jobs</h2>
      <Table head={['Job', 'Status', 'Zuletzt', 'Fehler', '']}>
        {['campaigns', 'notifications', 'feeds', 'cleanup'].map((j) => {
          const r = data.jobs.find((x) => x.job === j);
          return (
            <tr key={j}><td>{j}</td><td>{r?.status ?? 'nie gelaufen'}</td><td>{dt(r?.finished_at ?? r?.started_at ?? null)}</td>
              <td className={r?.error ? 'error-text' : 'muted'}>{r?.error ?? '–'}</td>
              <td><button className="btn btn-sm" onClick={() => act(() => api('/admin/jobs', { method: 'POST', body: JSON.stringify({ job: j }) }), `Job ${j} ausgeführt.`)}>Ausführen</button></td></tr>
          );
        })}
      </Table>
      <h2 style={{ fontSize: '1.3rem', marginTop: 24 }}>Letzte Importe</h2>
      <Table head={['Quelle', 'Art', 'Status', 'Start', 'Ergebnis']}>
        {data.importRuns.map((r) => (
          <tr key={r.id}><td>{r.source ?? '–'}</td><td>{r.kind}</td><td>{r.status}</td><td>{dt(r.started_at)}</td>
            <td className="muted mono" style={{ fontSize: '.8rem' }}>{JSON.stringify(r.stats)}{Array.isArray(r.errors) && r.errors.length ? ` · ${r.errors.length} Fehler` : ''}</td></tr>
        ))}
      </Table>
    </>
  );
}

function Featured({ data, act }: P) {
  const [text, setText] = useState(data.featuredBrands.join(', '));
  return (
    <form onSubmit={(e) => { e.preventDefault(); act(() => api('/admin/featured', { method: 'PUT', body: JSON.stringify({ slugs: text.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean) }) })); }}>
      <div className="field"><label htmlFor="feat">Relevante Marken auf der Startseite (Slugs, kommagetrennt, max. 24)</label>
        <textarea id="feat" className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></div>
      <button className="btn btn-primary">Speichern</button>
    </form>
  );
}
