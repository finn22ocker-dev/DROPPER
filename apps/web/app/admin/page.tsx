import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/server/auth';
import { AdminApp } from './AdminApp';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin', robots: { index: false } };

export default async function AdminPage() {
  const me = await currentUser();
  if (!me) redirect('/login?next=/admin');
  if (me.role !== 'admin') {
    return <div className="container" style={{ paddingTop: 32 }}><h1>Kein Zugriff</h1><p className="muted">Dieser Bereich ist nur für Admins.</p></div>;
  }
  return <div className="container" style={{ paddingTop: 32 }}><h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Admin</h1><AdminApp /></div>;
}
