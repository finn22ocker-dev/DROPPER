import 'server-only';
import { createHash } from 'node:crypto';
import { clientIp } from './http';

/** Anonyme, täglich wechselnde Besucherkennung für Impressions/Klicks (kein Cookie, keine Speicherung der IP). */
export function viewerKey(req: Request, extra = '') {
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.AUTH_JWT_SECRET ?? 'dropindex';
  return createHash('sha256').update(`${salt}|${day}|${clientIp(req)}|${req.headers.get('user-agent') ?? ''}|${extra}`).digest('hex').slice(0, 32);
}
