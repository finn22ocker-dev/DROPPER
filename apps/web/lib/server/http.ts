import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AdError, UploadError } from '@dropindex/db';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);

/** Einheitliche Fehlerbehandlung für Route-Handler; interne Fehler werden geloggt, nicht ausgegeben. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError || e instanceof AdError || e instanceof UploadError) {
        return json({ error: e.message, code: (e as AdError).code }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return json({ error: 'Ungültige Eingabe', issues: e.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) }, { status: 400 });
      }
      console.error('[api]', e);
      return json({ error: 'Interner Fehler' }, { status: 500 });
    }
  };
}

export function clientIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}
