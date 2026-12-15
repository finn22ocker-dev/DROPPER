import 'server-only';
import Stripe from 'stripe';
import { HttpError } from './http';

let client: Stripe | null = null;

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new HttpError(503, 'Zahlungen sind noch nicht eingerichtet (STRIPE_SECRET_KEY fehlt)');
  if (process.env.STRIPE_MODE !== 'live' && !key.startsWith('sk_test_') && !key.startsWith('rk_test_')) {
    throw new HttpError(503, 'Live-Schlüssel im Testmodus – STRIPE_MODE=live erst nach Freigabe setzen');
  }
  client ??= new Stripe(key);
  return client;
}
