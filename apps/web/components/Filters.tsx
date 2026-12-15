'use client';
import { useState, useTransition, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { searchParamsToQueryString, type SearchParams, type SearchResponse } from '@dropindex/shared';

type P = Partial<SearchParams>;

function useNavigate(base: P) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const go = (patch: P) => {
    const next = { ...base, ...patch, page: patch.page ?? undefined };
    start(() => router.push(`${pathname}?${searchParamsToQueryString(next)}`, { scroll: false }));
  };
  return { go, pending };
}

const toggle = (list: string[] | undefined, v: string) => (list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v];

function Panel({ facets, params, go }: { facets: SearchResponse['facets']; params: P; go: (p: P) => void }) {
  const [min, setMin] = useState(params.minPrice?.toString() ?? '');
  const [max, setMax] = useState(params.maxPrice?.toString() ?? '');
  const chips = (name: string, list: { value: string; label: string; count: number }[], k: 'brand' | 'category' | 'color' | 'size') =>
    list.length ? (
      <fieldset key={k} className="filter-group" style={{ border: 0, margin: 0, padding: '14px 0' }}>
        <legend><h3>{name}</h3></legend>
        <div className="chips">
          {list.map((f) => (
            <button key={f.value} type="button" className="chip" aria-pressed={(params[k] ?? []).includes(f.value)} onClick={() => go({ [k]: toggle(params[k], f.value) })}>
              {f.label}<span className="count">{f.count}</span>
            </button>
          ))}
        </div>
      </fieldset>
    ) : null;
  return (
    <div>
      {chips("Marke", facets.brand.slice(0, 20), "brand")}
      {chips("Kategorie", facets.category, "category")}
      {chips("Größe (verfügbar)", facets.size, "size")}
      {chips("Farbe", facets.color, "color")}
      <form className="filter-group" onSubmit={(e) => { e.preventDefault(); go({ minPrice: min ? Number(min) : undefined, maxPrice: max ? Number(max) : undefined }); }}>
        <h3>Preis (EUR)</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <label className="sr-only" htmlFor="pmin">Mindestpreis</label>
          <input id="pmin" className="input" inputMode="decimal" placeholder="min" value={min} onChange={(e) => setMin(e.target.value)} />
          <label className="sr-only" htmlFor="pmax">Höchstpreis</label>
          <input id="pmax" className="input" inputMode="decimal" placeholder="max" value={max} onChange={(e) => setMax(e.target.value)} />
          <button className="btn btn-sm" type="submit">OK</button>
        </div>
      </form>
      <div className="filter-group">
        <h3>Verfügbarkeit &amp; Rabatt</h3>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36 }}>
          <input type="checkbox" checked={!!params.inStock} onChange={(e) => go({ inStock: e.target.checked })} /> Nur verfügbar
        </label>
        <label className="field" style={{ marginTop: 8 }}>
          <span>Rabatt ab</span>
          <select className="input" value={params.minDiscount ?? ''} onChange={(e) => go({ minDiscount: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">beliebig</option><option value="10">10 %</option><option value="30">30 %</option><option value="50">50 %</option>
          </select>
        </label>
        <label className="field">
          <span>Im Katalog seit</span>
          <input className="input" type="date" value={params.releasedFrom ?? ''} onChange={(e) => go({ releasedFrom: e.target.value || undefined })} />
        </label>
      </div>
    </div>
  );
}

export function FilterLayout({ facets, params, total, children }: { facets: SearchResponse['facets']; params: P; total: number; children: ReactNode }) {
  const { go, pending } = useNavigate(params);
  const [open, setOpen] = useState(false);
  const active = (params.brand?.length ?? 0) + (params.category?.length ?? 0) + (params.size?.length ?? 0) + (params.color?.length ?? 0)
    + (params.minPrice !== undefined ? 1 : 0) + (params.maxPrice !== undefined ? 1 : 0) + (params.inStock ? 1 : 0) + (params.minDiscount ? 1 : 0) + (params.releasedFrom ? 1 : 0);
  const reset = () => go({ brand: [], category: [], size: [], color: [], minPrice: undefined, maxPrice: undefined, inStock: false, minDiscount: undefined, releasedFrom: undefined });
  return (
    <div className="with-filters">
      <aside className="filter-panel desktop" aria-label="Filter">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.1rem' }}>Filter</h2>
          {active > 0 && <button className="btn btn-sm btn-ghost" onClick={reset}>Zurücksetzen</button>}
        </div>
        <Panel facets={facets} params={params} go={go} />
      </aside>
      <div>
        <div className="toolbar">
          <span className="muted" aria-live="polite">{pending ? 'Aktualisiere …' : `${total} Treffer`}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm mobile-only" onClick={() => setOpen(true)} aria-haspopup="dialog">Filter{active ? ` (${active})` : ''}</button>
            <label className="sr-only" htmlFor="sort">Sortierung</label>
            <select id="sort" className="input" style={{ minHeight: 36, width: 'auto' }} value={params.sort ?? 'relevance'} onChange={(e) => go({ sort: e.target.value as SearchParams['sort'] })}>
              <option value="relevance">Relevanz</option><option value="newest">Neuheit</option>
              <option value="price_asc">Preis aufsteigend</option><option value="price_desc">Preis absteigend</option><option value="discount">Rabatt</option>
            </select>
          </div>
        </div>
        <div className="results" aria-busy={pending}>{children}</div>
      </div>
      {open && (
        <>
          <div className="sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Filter" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
            <div className="grabber" aria-hidden />
            <h2 style={{ fontSize: '1.2rem' }}>Filter</h2>
            <Panel facets={facets} params={params} go={go} />
            <div className="sheet-footer">
              <button className="btn" onClick={reset}>Zurücksetzen</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setOpen(false)} autoFocus>{total} Ergebnisse anzeigen</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
