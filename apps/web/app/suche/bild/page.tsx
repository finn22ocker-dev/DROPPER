import type { Metadata } from 'next';
import { ImageSearch } from './ImageSearch';

export const metadata: Metadata = {
  title: 'Bildsuche',
  description: 'Screenshot oder Foto hochladen und das Piece im Katalog finden: exakte Treffer und ähnliche Pieces.',
};

export default function Page() {
  return (
    <div className="container">
      <div style={{ paddingTop: 32 }}>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3.4rem)' }}>Bildsuche</h1>
        <p className="muted" style={{ maxWidth: 640 }}>
          Lade einen Screenshot oder ein Foto hoch, schneide das Piece zu und finde es im Katalog. Dein Bild wird nur zur Suche
          verarbeitet, Metadaten werden entfernt und nichts wird gespeichert.
        </p>
      </div>
      <ImageSearch />
    </div>
  );
}
