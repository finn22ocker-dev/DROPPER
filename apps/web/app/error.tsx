'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container" style={{ paddingTop: 60 }}>
      <h1 style={{ fontSize: '2.4rem' }}>Etwas ist schiefgelaufen.</h1>
      <p className="muted">Bitte versuche es erneut. Wenn du offline bist, lade die Seite, sobald die Verbindung zurück ist.</p>
      <button className="btn btn-primary" onClick={reset}>Erneut versuchen</button>
    </div>
  );
}
