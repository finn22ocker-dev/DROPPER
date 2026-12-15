import Link from 'next/link';
import type { Metadata } from 'next';
import { listBrands } from '@dropindex/db';
import { db } from '@/lib/server/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Marken A–Z', description: 'Markenverzeichnis mit offiziellen Links, Releases und Produkten.' };

const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
const letterOf = (name: string) => {
  const c = name.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

export default async function Marken() {
  const brands = await listBrands(db());
  const groups = new Map<string, typeof brands>();
  for (const b of brands) {
    const l = letterOf(b.name);
    groups.set(l, [...(groups.get(l) ?? []), b]);
  }
  return (
    <div className="container">
      <h1 style={{ marginTop: 32 }}>Marken</h1>
      <p className="muted">{brands.length} Marken. Profile zeigen offizielle Kanäle, kommende Releases und verfügbare Produkte.</p>
      <nav className="az-nav" aria-label="Alphabetische Navigation">
        {LETTERS.map((l) => groups.has(l) ? <a key={l} href={`#letter-${l === '#' ? 'num' : l}`}>{l}</a> : <span key={l} aria-hidden>{l}</span>)}
      </nav>
      {LETTERS.filter((l) => groups.has(l)).map((l) => (
        <section key={l} id={`letter-${l === '#' ? 'num' : l}`} className="brand-group section" aria-labelledby={`h-${l}`} style={{ marginTop: 32 }}>
          <h2 id={`h-${l}`} style={{ marginBottom: 10 }}>{l}</h2>
          <ul className="brand-list">
            {groups.get(l)!.map((b) => (
              <li key={b.id}><Link href={`/marken/${b.slug}`}><span>{b.name}</span><span className="muted mono">{b.product_count || ''}</span></Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
