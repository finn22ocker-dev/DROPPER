import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/server/auth';
import { NewCampaign } from './NewCampaign';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Anzeige buchen', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const me = await currentUser();
  if (!me) redirect('/login?next=/brand/neu');
  const { b } = await searchParams;
  const brand = me.brands.find((x) => x.id === b) ?? me.brands[0];
  if (!brand) redirect('/brand');
  return (
    <div className="container" style={{ paddingTop: 32, maxWidth: 760 }}>
      <p className="muted">{brand.name}</p>
      <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Anzeige buchen</h1>
      <p className="muted">
        Ablauf: Einreichen → Prüfung durch unser Team → Bezahlung per Stripe → automatische Ausspielung im gebuchten Zeitraum.
        Alle Anzeigen werden als „Anzeige“ bzw. „Gesponsert“ gekennzeichnet und beeinflussen die normale Sortierung nicht.
      </p>
      <NewCampaign brandId={brand.id} />
    </div>
  );
}
