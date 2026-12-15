import { normKey } from '@dropindex/shared';

export interface VerifyOutcome { ok: boolean; note: string; finalUrl?: string }

/** Prüft, ob die offizielle URL erreichbar ist und erkennbar zur Marke gehört (Titel/Seiteninhalt/Domain). */
export async function verifyBrandUrl(name: string, url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 12000): Promise<VerifyOutcome> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; DROPINDEX-verifier/1.0)', accept: 'text/html' },
    });
    const finalUrl = res.url || url;
    if (res.status >= 400 && res.status !== 403) return { ok: false, note: `HTTP ${res.status}`, finalUrl };
    const html = res.status === 403 ? '' : (await res.text()).slice(0, 300_000);
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
    const nk = normKey(name);
    const hostKey = normKey(new URL(finalUrl).hostname.replace(/^www\./, '').split('.').slice(0, -1).join(''));
    const evidence: string[] = [];
    if (title && normKey(title).includes(nk)) evidence.push(`Titel „${title.slice(0, 80)}“`);
    if (hostKey.includes(nk) || (nk.length >= 3 && nk.includes(hostKey) && hostKey.length >= 3)) evidence.push(`Domain ${new URL(finalUrl).hostname}`);
    if (!evidence.length && normKey(html.slice(0, 50_000)).includes(nk)) evidence.push('Markenname im Seiteninhalt');
    if (res.status === 403 && evidence.length) return { ok: true, note: `HTTP 403 (Bot-Schutz), ${evidence.join(', ')}`, finalUrl };
    return evidence.length
      ? { ok: true, note: `HTTP ${res.status}, ${evidence.join(', ')}`, finalUrl }
      : { ok: false, note: `HTTP ${res.status}, kein Markenbezug erkennbar${title ? ` (Titel „${title.slice(0, 60)}“)` : ''}`, finalUrl };
  } catch (e) {
    return { ok: false, note: `Nicht erreichbar: ${(e as Error).name === 'AbortError' ? 'Zeitüberschreitung' : (e as Error).message}` };
  } finally {
    clearTimeout(t);
  }
}
