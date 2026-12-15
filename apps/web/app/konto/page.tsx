import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getPrefs, listFavorites, listFollows, listReminders } from '@dropindex/db';
import { currentUser } from '@/lib/server/auth';
import { ProductGrid } from '@/components/ProductCard';
import { ReleaseRow } from '@/components/ReleaseRow';
import { EmptyState } from '@/components/States';
import { PrefsForm, LogoutButton } from './client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Konto', robots: { index: false } };

export default async function Konto() {
  const me = await currentUser();
  if (!me) redirect('/login?next=/konto');
  const [favorites, follows, reminders, prefs] = await Promise.all([listFavorites(me.id), listFollows(me.id), listReminders(me.id), getPrefs(me.id)]);
  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 16, paddingTop: 32, flexWrap: 'wrap' }}>
        <div><h1 style={{ fontSize: 'clamp(2rem,5vw,3.4rem)' }}>Konto</h1><p className="muted">{me.email}{me.role === 'admin' ? ' · Admin' : ''}</p></div>
        <div style={{ display: 'flex', gap: 8 }}>
          {me.brands.length > 0 && <Link className="btn" href="/brand">Brand-Dashboard</Link>}
          {me.role === 'admin' && <Link className="btn" href="/admin">Admin</Link>}
          <LogoutButton />
        </div>
      </div>
      <section className="section" aria-labelledby="rem">
        <div className="section-head"><h2 id="rem">Drop-Erinnerungen</h2></div>
        {reminders.length ? <ul className="release-list">{reminders.map((r) => <ReleaseRow key={r.id} r={r} />)}</ul>
          : <EmptyState title="Noch keine Erinnerungen."><Link href="/kalender" className="btn btn-sm">Zum Kalender</Link></EmptyState>}
      </section>
      <section className="section" aria-labelledby="fav">
        <div className="section-head"><h2 id="fav">Merkliste</h2></div>
        {favorites.length ? <ProductGrid items={favorites} label="Merkliste" /> : <EmptyState title="Deine Merkliste ist leer." />}
      </section>
      <section className="section" aria-labelledby="fol">
        <div className="section-head"><h2 id="fol">Gefolgte Marken</h2></div>
        {follows.length ? <div className="chips">{follows.map((b) => <Link key={b.id} href={`/marken/${b.slug}`} className="chip" style={{ display: 'inline-flex', alignItems: 'center' }}>{b.name}</Link>)}</div>
          : <EmptyState title="Du folgst noch keiner Marke."><Link href="/marken" className="btn btn-sm">Marken entdecken</Link></EmptyState>}
      </section>
      <section className="section" aria-labelledby="not">
        <div className="section-head"><h2 id="not">Benachrichtigungen</h2></div>
        <PrefsForm initial={prefs} />
      </section>
    </div>
  );
}
