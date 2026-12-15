'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Start', icon: '◎' },
  { href: '/kalender', label: 'Kalender', icon: '▦' },
  { href: '/suche', label: 'Suche', icon: '⌕' },
  { href: '/marken', label: 'Marken', icon: 'A' },
  { href: '/deals', label: 'Hot Deals', icon: '%' },
];
const isActive = (p: string, href: string) => (href === '/' ? p === '/' : p.startsWith(href));

export function NavLinks() {
  const p = usePathname();
  return (
    <nav className="main-nav" aria-label="Hauptnavigation">
      {LINKS.map((l) => <Link key={l.href} href={l.href} aria-current={isActive(p, l.href) ? 'page' : undefined}>{l.label}</Link>)}
      <Link href="/brand" aria-current={p.startsWith('/brand') ? 'page' : undefined}>Für Brands</Link>
    </nav>
  );
}

export function TabBar() {
  const p = usePathname();
  const tabs = [...LINKS.slice(0, 4), { href: '/konto', label: 'Konto', icon: '◉' }];
  return (
    <nav className="tabbar" aria-label="Tab-Navigation">
      {tabs.map((l) => (
        <Link key={l.href} href={l.href} aria-current={isActive(p, l.href) ? 'page' : undefined}>
          <span aria-hidden style={{ fontSize: '1.2rem' }}>{l.icon}</span>{l.label}
        </Link>
      ))}
    </nav>
  );
}
