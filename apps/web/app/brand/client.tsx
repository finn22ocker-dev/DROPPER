'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';

export function CampaignActions({ id, status, payment }: { id: string; status: string; payment: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 130 }}>
      {status === 'approved' && payment !== 'paid' && (
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(async () => {
          const r = await api<{ url: string }>(`/brand/campaigns/${id}/checkout`, { method: 'POST' });
          window.location.href = r.url;
        })}>Jetzt bezahlen</button>
      )}
      {(status === 'active' || status === 'scheduled') && (
        <button className="btn btn-sm" disabled={busy} onClick={() => run(async () => { await api(`/brand/campaigns/${id}/pause`, { method: 'POST', body: JSON.stringify({ paused: true }) }); router.refresh(); })}>Pausieren</button>
      )}
      {status === 'paused' && (
        <button className="btn btn-sm" disabled={busy} onClick={() => run(async () => { await api(`/brand/campaigns/${id}/pause`, { method: 'POST', body: JSON.stringify({ paused: false }) }); router.refresh(); })}>Fortsetzen</button>
      )}
      {err && <span className="error-text" role="alert">{err}</span>}
    </div>
  );
}
