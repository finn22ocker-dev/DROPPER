import Link from 'next/link';

export default function NotFound() {
  return <div className="container" style={{ paddingTop: 60 }}><h1>404</h1><p className="muted">Diese Seite gibt es nicht (mehr).</p><Link className="btn" href="/">Zur Startseite</Link></div>;
}
