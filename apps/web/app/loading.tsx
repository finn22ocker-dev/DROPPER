import { GridSkeleton } from '@/components/ProductCard';

export default function Loading() {
  return <div className="container" style={{ paddingTop: 40 }} aria-busy="true" aria-label="Lädt"><div className="skeleton" style={{ height: 80, maxWidth: 600, marginBottom: 28 }} /><GridSkeleton /></div>;
}
