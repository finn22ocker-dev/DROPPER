import { GridSkeleton } from '@/components/ProductCard';

export default function Loading() {
  return <div className="container" style={{ paddingTop: 40 }} aria-busy="true" aria-label="Lädt"><div className="skeleton" style={{ height: 56, maxWidth: 520, marginBottom: 24 }} /><GridSkeleton /></div>;
}
