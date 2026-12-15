import 'server-only';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from './auth';

/** Setzt das Session-Cookie (Web) und liefert den Token zusätzlich im Body (Mobile: Bearer-Header). */
export function sessionResponse(token: string, status = 200) {
  const res = NextResponse.json({ access_token: token }, { status });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
