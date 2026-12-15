'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Suggestion } from '@dropindex/shared';

export function SearchBox({ initial = '', autoFocus = false }: { initial?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial);
  const [fetched, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const router = useRouter();
  const listId = useId();
  const abort = useRef<AbortController | null>(null);

  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) { setPrevInitial(initial); setQ(initial); }
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      abort.current?.abort();
      abort.current = new AbortController();
      try {
        const r = await fetch(`/api/v1/suggest?q=${encodeURIComponent(q)}`, { signal: abort.current.signal });
        if (r.ok) setItems((await r.json()).suggestions);
      } catch { /* abgebrochen/offline */ }
    }, 160);
    return () => clearTimeout(t);
  }, [q]);

  const items = q.trim().length < 2 ? [] : fetched;

  const go = (s?: Suggestion) => {
    setOpen(false);
    if (!s) { router.push(`/suche?q=${encodeURIComponent(q.trim())}`); return; }
    if (s.type === 'brand') router.push(`/marken/${s.slug}`);
    else if (s.type === 'product') router.push(`/produkt/${s.slug}`);
    else router.push(`/suche?category=${s.slug}`);
  };

  return (
    <form role="search" className="searchbar" onSubmit={(e) => { e.preventDefault(); go(active >= 0 ? items[active] : undefined); }}>
      <label htmlFor={`${listId}-input`} className="sr-only">Suche</label>
      <input id={`${listId}-input`} type="search" value={q} autoFocus={autoFocus} autoComplete="off"
        placeholder="Marke, Piece oder Farbe – z. B. „NOFS Tracksuit schwarz“"
        role="combobox" aria-expanded={open && items.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
          if (e.key === 'Escape') setOpen(false);
        }} />
      <a className="btn btn-sm image-btn" href="/suche/bild" aria-label="Bildsuche: Foto oder Screenshot hochladen">📷 Bildsuche</a>
      <button className="btn btn-primary btn-sm" type="submit">Suchen</button>
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="suggestions">
          {items.map((s, i) => (
            <li key={`${s.type}-${s.slug}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); go(s); }}>
              <span>{s.label}{s.sub ? <span className="muted"> · {s.sub}</span> : null}</span>
              <span className="type">{s.type === 'brand' ? 'Marke' : s.type === 'product' ? 'Produkt' : 'Kategorie'}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
