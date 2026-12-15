import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import { UserStateProvider } from '@/components/UserState';
import { OfflineBanner } from '@/components/OfflineBanner';
import { NavLinks, TabBar } from '@/components/Nav';

const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'DROPINDEX – Streetwear-Drops, Marken und Deals', template: '%s · DROPINDEX' },
  description: 'Release-Kalender, Markenverzeichnis, Suche und Hot Deals für Streetwear in Deutschland und Europa.',
  alternates: { canonical: '/', languages: { 'de-DE': '/' } },
  openGraph: { siteName: 'DROPINDEX', locale: 'de_DE', type: 'website' },
};

export const viewport: Viewport = { themeColor: '#0a0a0b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <a className="skip-link" href="#main">Zum Inhalt springen</a>
        <UserStateProvider>
          <header className="site-header">
            <div className="container bar">
              <Link href="/" className="logo" aria-label="DROPINDEX Startseite">DROP<span>/</span>INDEX</Link>
              <NavLinks />
              <div className="header-actions">
                <Link className="btn btn-sm btn-ghost" href="/suche">Suche</Link>
                <Link className="btn btn-sm" href="/konto">Konto</Link>
              </div>
            </div>
          </header>
          <main id="main" tabIndex={-1}>{children}</main>
          <footer className="site-footer">
            <div className="container" style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <span>DROPINDEX (Arbeitsname). Käufe erfolgen ausschließlich im verlinkten Shop. Preise und Verfügbarkeit laut Quelle mit Datenstand.</span>
              <span style={{ display: 'flex', gap: 16 }}><Link href="/brand">Für Brands</Link><Link href="/marken">Marken A–Z</Link><Link href="/admin">Admin</Link></span>
            </div>
          </footer>
          <TabBar />
          <OfflineBanner />
        </UserStateProvider>
      </body>
    </html>
  );
}
