import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatPrice } from '@dropindex/shared';
import { listBrandCampaigns } from '@dropindex/db';
import { currentUser } from '@/lib/server/auth';
import { EmptyState } from '@/components/States';
import { CampaignActions } from './client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Brand-Dashboard', robots: { index: false } };

const STATUS: Record<string, string> = {
  draft: 'Entwurf', submitted: 'In Prüfung', approved: 'Freigegeben – Zahlung offen', rejected: 'Abgelehnt', scheduled: 'Geplant',
  active: 'Läuft', paused: 'Pausiert', completed: 'Beendet', expired: 'Verfallen', cancelled: 'Storniert',
};
const PAY: Record<string, string> = { unpaid: 'Offen', pending: 'Checkout offen', paid: 'Bezahlt', failed: 'Fehlgeschlagen', refunded: 'Erstattet' };
const FORMAT: Record<string, string> = { home_banner: 'Startseiten-Banner', deals_sponsored: 'Gesponserter Deal', featured_drop: 'Hervorgehobener Drop' };
const day = (iso: string) => new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' }).format(new Date(iso));

export default async function BrandDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await currentUser();
  if (!me) redirect('/login?next=/brand');
  const sp = await searchParams;
  if (!me.brands.length) {
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <h1>Brand-Dashboard</h1>
        <EmptyState title="Du verwaltest noch keine Marke.">
          <p>Beanspruche das Profil deiner Marke. Nach der Prüfung durch unser Team kannst du Anzeigen buchen.</p>
          <Link className="btn btn-primary btn-sm" href="/brand/claim">Markenprofil beanspruchen</Link>
        </EmptyState>
      </div>
    );
  }
  const brand = me.brands.find((b) => b.id === sp.b) ?? me.brands[0]!;
  const campaigns = await listBrandCampaigns(me.id, brand.id);
  const totals = campaigns.reduce((a, c) => ({ i: a.i + c.impressions, k: a.k + c.clicks }), { i: 0, k: 0 });

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 16, paddingTop: 32, flexWrap: 'wrap' }}>
        <div>
          <p className="muted">Brand-Dashboard</p>
          <h1 style={{ fontSize: 'clamp(2rem,5vw,3.4rem)' }}>{brand.name}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary" href={`/brand/neu?b=${brand.id}`}>Anzeige buchen</Link>
          <Link className="btn" href={`/marken/${brand.slug}`}>Öffentliches Profil</Link>
          <Link className="btn btn-ghost" href="/brand/claim">Weitere Marke beanspruchen</Link>
        </div>
      </div>
      {me.brands.length > 1 && (
        <nav className="tabs" aria-label="Marke wählen">
          {me.brands.map((b) => <Link key={b.id} className="chip" aria-current={b.id === brand.id ? 'page' : undefined} href={`/brand?b=${b.id}`}>{b.name}</Link>)}
        </nav>
      )}
      {sp.checkout === 'success' && <div className="notice ok" role="status" style={{ marginTop: 16 }}>Danke! Die Zahlung wird gerade von Stripe bestätigt. Der Status aktualisiert sich, sobald die Bestätigung eingeht.</div>}
      {sp.checkout === 'cancel' && <div className="notice" role="status" style={{ marginTop: 16 }}>Zahlung abgebrochen. Der Slot bleibt bis zum Ablauf der Reservierung (30 Min.) für dich reserviert.</div>}

      <section className="section" aria-label="Kennzahlen">
        <div className="kpis">
          <div className="kpi"><span className="muted">Kampagnen</span><strong>{campaigns.length}</strong></div>
          <div className="kpi"><span className="muted">Impressionen</span><strong>{totals.i.toLocaleString('de-DE')}</strong></div>
          <div className="kpi"><span className="muted">Klicks</span><strong>{totals.k.toLocaleString('de-DE')}</strong></div>
          <div className="kpi"><span className="muted">CTR</span><strong>{totals.i ? `${((totals.k / totals.i) * 100).toFixed(2).replace('.', ',')} %` : '–'}</strong></div>
        </div>
        <p className="muted" style={{ fontSize: '.85rem', marginTop: 8 }}>Impressionen zählen nur, wenn die Anzeige mindestens eine Sekunde zur Hälfte sichtbar war, höchstens einmal pro Besucher und 30 Minuten.</p>
      </section>

      <section className="section" aria-labelledby="camps">
        <div className="section-head"><h2 id="camps">Kampagnen</h2></div>
        {campaigns.length === 0 ? <EmptyState title="Noch keine Kampagnen." /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Anzeige</th><th>Zeitraum</th><th>Status</th><th>Zahlung</th><th>Preis</th><th>Impr.</th><th>Klicks</th><th>CTR</th><th><span className="sr-only">Aktionen</span></th></tr></thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.title}</strong><br /><span className="muted">{FORMAT[c.format] ?? c.format}</span>
                      {c.rejection_reason && <><br /><span className="error-text">Abgelehnt: {c.rejection_reason}</span></>}</td>
                    <td>{day(c.starts_at)} – {day(new Date(new Date(c.ends_at).getTime() - 1).toISOString())}</td>
                    <td>{STATUS[c.status] ?? c.status}</td>
                    <td>{PAY[c.payment_status] ?? c.payment_status}</td>
                    <td>{formatPrice(c.price_cents)}</td>
                    <td>{c.impressions.toLocaleString('de-DE')}</td>
                    <td>{c.clicks.toLocaleString('de-DE')}</td>
                    <td>{c.ctr == null ? '–' : `${String(c.ctr).replace('.', ',')} %`}</td>
                    <td><CampaignActions id={c.id} status={c.status} payment={c.payment_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
