import { redirect } from 'next/navigation';
import { listBrands } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { currentUser } from '@/lib/server/auth';
import { ClaimForm } from './ClaimForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Markenprofil beanspruchen', robots: { index: false } };

export default async function ClaimPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const me = await currentUser();
  if (!me) redirect('/login?next=/brand/claim');
  const brands = (await listBrands(db())).map((b) => ({ id: b.id, slug: b.slug, name: b.name }));
  const { brand } = await searchParams;
  return (
    <div className="container" style={{ paddingTop: 32, maxWidth: 720 }}>
      <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Markenprofil beanspruchen</h1>
      <p className="muted">
        Für Marken-Teams: Nach der Prüfung durch unser Team verwaltest du das Profil und kannst gekennzeichnete Anzeigen buchen.
        Bitte nutze eine E-Mail-Adresse der Marke und belege die Zugehörigkeit (z. B. Impressum oder offizieller Kanal).
      </p>
      <ClaimForm brands={brands} initialSlug={brand} defaultEmail={me.email ?? ""} />
    </div>
  );
}
