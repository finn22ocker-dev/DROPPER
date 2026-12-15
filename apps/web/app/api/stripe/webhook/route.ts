import Stripe from 'stripe';
import { handleStripeEvent } from '@dropindex/db';

export const runtime = 'nodejs';

/** Signatur wird mit dem Roh-Body geprüft; Zahlungsbestätigung erfolgt ausschließlich hier. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get('stripe-signature');
  if (!secret || !sig) return new Response('Webhook nicht konfiguriert', { status: 400 });
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(raw, sig, secret);
  } catch {
    return new Response('Ungültige Signatur', { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event as unknown as { id: string; type: string; data: { object: Record<string, unknown> } });
    return Response.json({ received: true, result });
  } catch (e) {
    console.error('[stripe-webhook]', event.id, e);
    return new Response('Verarbeitung fehlgeschlagen', { status: 500 }); // Stripe wiederholt das Event
  }
}
