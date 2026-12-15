'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, COLORS, type ImageSearchHit, type ImageSearchResponse } from '@dropindex/shared';
import { ProductCard, GridSkeleton } from '@/components/ProductCard';
import { EmptyState } from '@/components/States';

type Crop = { x: number; y: number; w: number; h: number };
type Status = { available: boolean; model: string; reason?: string; coverage?: { embedded: number; total: number } };
const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };
const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif';
const MAX = 8 * 1024 * 1024;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function ImageSearch() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>(FULL);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageSearchResponse | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [category, setCategory] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/v1/image-search/status').then((r) => r.json()).then(setStatus).catch(() => setStatus({ available: false, model: '', reason: 'Status nicht abrufbar' }));
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pick = useCallback((f: File | undefined | null) => {
    setError(null); setResult(null);
    if (!f) return;
    if (!ACCEPT.split(',').includes(f.type)) { setError('Bitte ein Bild (JPG, PNG, WebP, HEIC oder AVIF) wählen.'); return; }
    if (f.size > MAX) { setError('Das Bild ist größer als 8 MB.'); return; }
    setFile(f); setCrop(FULL);
    setUrl(URL.createObjectURL(f));
  }, []);

  // Einfügen aus der Zwischenablage (Screenshot)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (item) pick(item);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [pick]);

  async function search() {
    if (!file) return;
    setBusy(true); setError(null);
    const form = new FormData();
    form.set('image', file);
    if (crop.w < 0.999 || crop.h < 0.999) form.set('crop', JSON.stringify(crop));
    if (category) form.set('category', category);
    if (color) form.set('color', color);
    if (brand.trim()) form.set('brand', brand.trim());
    try {
      const res = await fetch('/api/v1/image-search', { method: 'POST', body: form, headers: { 'x-dropindex-csrf': '1' } });
      const body = await res.json().catch(() => null);
      if (res.status === 503 || body?.status === 'unavailable') { setResult(body); setStatus((s) => s && { ...s, available: false }); return; }
      if (!res.ok) throw new Error(body?.error ?? `Fehler ${res.status}`);
      setResult(body);
    } catch (e) {
      setError(navigator.onLine ? (e as Error).message : 'Du bist offline. Die Bildsuche braucht eine Verbindung.');
    } finally { setBusy(false); }
  }

  const likely = result?.hits.filter((h) => h.tier === 'likely') ?? [];
  const similar = result?.hits.filter((h) => h.tier === 'similar') ?? [];

  return (
    <div style={{ display: 'grid', gap: 24, paddingTop: 16 }}>
      {status && !status.available && (
        <div className="notice err" role="status">
          <strong>Bildsuche gerade nicht verfügbar.</strong> {status.reason ?? 'Der Bilddienst antwortet nicht.'}{' '}
          Du kannst stattdessen die <Link href="/suche">Textsuche</Link> nutzen.
        </div>
      )}

      {!url ? (
        <div
          className="dropzone" data-active={drag}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
        >
          <strong style={{ fontSize: '1.2rem' }}>Bild hierher ziehen</strong>
          <span className="muted">oder Screenshot mit Strg/⌘+V einfügen</span>
          <button className="btn btn-primary" type="button" onClick={() => inputRef.current?.click()}>Bild auswählen</button>
          <span className="muted" style={{ fontSize: '.85rem' }}>JPG, PNG, WebP, HEIC · max. 8 MB</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <p className="muted" id="crop-help">Ziehe den Rahmen auf das Piece. Pfeiltasten verschieben, Umschalt+Pfeiltasten ändern die Größe.</p>
          <Cropper src={url} crop={crop} onChange={setCrop} />
          <div className="toolbar" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => setCrop(FULL)}>Ganzes Bild</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setFile(null); setUrl(null); setResult(null); }}>Anderes Bild</button>
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} aria-label="Bild auswählen" />

      <fieldset style={{ border: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        <legend className="muted" style={{ marginBottom: 8 }}>Optional eingrenzen</legend>
        <div className="field"><label htmlFor="is-cat">Kategorie</label>
          <select id="is-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Alle</option>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.de}</option>)}
          </select></div>
        <div className="field"><label htmlFor="is-col">Farbe</label>
          <select id="is-col" className="input" value={color} onChange={(e) => setColor(e.target.value)}>
            <option value="">Alle</option>{COLORS.map((c) => <option key={c.key} value={c.key}>{c.de}</option>)}
          </select></div>
        <div className="field"><label htmlFor="is-brand">Marke (falls bekannt)</label>
          <input id="is-brand" className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="z. B. 6PM" maxLength={60} /></div>
      </fieldset>

      <div>
        <button type="button" className="btn btn-primary" disabled={!file || busy || status?.available === false} onClick={search} aria-describedby="crop-help">
          {busy ? 'Suche läuft …' : 'Mit Bild suchen'}
        </button>
        {error && <p className="error-text" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      </div>

      <div aria-live="polite">
        {busy && <GridSkeleton n={4} />}
        {result && !busy && result.status === 'ok' && (
          <>
            {likely.length > 0 && <Tier title="Wahrscheinlicher Treffer" hits={likely} accent />}
            {similar.length > 0 && <Tier title="Ähnliche Pieces" hits={similar} />}
            {result.tier === 'none' && (
              <EmptyState title="Kein verlässlicher Treffer">
                <p>Versuche einen engeren Zuschnitt auf das Piece oder suche per Text.</p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  <button className="btn btn-sm" type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Zuschnitt ändern</button>
                  <Link className="btn btn-sm" href={`/suche${brand ? `?q=${encodeURIComponent(brand)}` : ''}`}>Zur Textsuche</Link>
                </div>
              </EmptyState>
            )}
            <details style={{ marginTop: 16 }} className="muted">
              <summary>Wie werden Treffer eingestuft?</summary>
              <p style={{ fontSize: '.9rem' }}>
                Modell {result.model}. „Wahrscheinlicher Treffer“ ab Ähnlichkeit {result.thresholds.likely.toFixed(2)} und mindestens{' '}
                {result.thresholds.margin.toFixed(2)} Abstand zum nächsten Produkt; „Ähnliche Pieces“ ab {result.thresholds.similar.toFixed(2)}.
                {result.ocr_hints.length > 0 && <> Hinweise aus deiner Eingabe: {result.ocr_hints.join(', ')}.</>}
              </p>
            </details>
          </>
        )}
      </div>
    </div>
  );
}

function Tier({ title, hits, accent }: { title: string; hits: ImageSearchHit[]; accent?: boolean }) {
  return (
    <section aria-label={title}>
      <div className="tier-head"><h2 style={{ fontSize: '1.4rem' }}>{title}</h2><span className={`badge ${accent ? 'badge-accent' : 'badge-muted'}`}>{hits.length}</span></div>
      <div className="grid" role="list">
        {hits.map((h) => (
          <div role="listitem" key={h.id}>
            <ProductCard p={h} />
            <p className="muted" style={{ fontSize: '.8rem', marginTop: 6 }}>Ähnlichkeit {(h.score * 100).toFixed(0)} %{h.reasons.length ? ` · ${h.reasons.join(' · ')}` : ''}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Einfacher Zuschnitt: Rahmen verschieben (Ziehen) und Größe ändern (Eckgriff), auch per Tastatur. */
function Cropper({ src, crop, onChange }: { src: string; crop: Crop; onChange: (c: Crop) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ mode: 'move' | 'resize' | 'new'; px: number; py: number; c: Crop } | null>(null);

  const rel = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
  };
  const begin = (mode: 'move' | 'resize' | 'new', e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = rel(e);
    start.current = { mode, px: p.x, py: p.y, c: mode === 'new' ? { x: p.x, y: p.y, w: 0.02, h: 0.02 } : crop };
    if (mode === 'new') onChange(start.current.c);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current; if (!s) return;
    const p = rel(e); const dx = p.x - s.px; const dy = p.y - s.py;
    if (s.mode === 'move') onChange({ ...s.c, x: clamp(s.c.x + dx, 0, 1 - s.c.w), y: clamp(s.c.y + dy, 0, 1 - s.c.h) });
    else if (s.mode === 'resize') onChange({ ...s.c, w: clamp(s.c.w + dx, 0.05, 1 - s.c.x), h: clamp(s.c.h + dy, 0.05, 1 - s.c.y) });
    else {
      const x = Math.min(s.px, p.x), y = Math.min(s.py, p.y);
      onChange({ x, y, w: Math.max(0.05, Math.abs(dx)), h: Math.max(0.05, Math.abs(dy)) });
    }
  };
  const up = () => { start.current = null; };
  const key = (e: React.KeyboardEvent) => {
    const step = 0.02;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key as 'ArrowLeft'];
    if (!d) return;
    e.preventDefault();
    if (e.shiftKey) onChange({ ...crop, w: clamp(crop.w + d[0]!, 0.05, 1 - crop.x), h: clamp(crop.h + d[1]!, 0.05, 1 - crop.y) });
    else onChange({ ...crop, x: clamp(crop.x + d[0]!, 0, 1 - crop.w), y: clamp(crop.y + d[1]!, 0, 1 - crop.h) });
  };

  return (
    <div className="cropper" ref={box} onPointerDown={(e) => begin('new', e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Dein hochgeladenes Bild" draggable={false} />
      <div
        className="sel" role="slider" tabIndex={0} aria-label="Zuschnitt" aria-describedby="crop-help"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(crop.x * 100)}
        aria-valuetext={`Ausschnitt ${Math.round(crop.w * 100)} × ${Math.round(crop.h * 100)} %`}
        style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
        onPointerDown={(e) => begin('move', e)} onKeyDown={key}
      >
        <span className="handle" onPointerDown={(e) => begin('resize', e)} aria-hidden />
      </div>
    </div>
  );
}
