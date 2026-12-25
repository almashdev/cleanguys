import { paymentEventCalls, readWebhook, settlePayLink } from '@almash/kit/payments';
import type { ServerName } from '@/lib/db/types';
import { payDb, payments } from '@/integrations/payments';
import { domainEventCall } from '@/integrations/subscriptions/core';
import { server } from '@/lib/db';
import { createServiceClient } from '@/lib/supabase/server';

// The payment provider's webhook. The signature is checked on the raw body and anything else is refused (fails
// closed); an event is applied once, and one that fails part way is answered 500 so the provider retries it. A paid
// link settles here too, so a client who closed the tab is still booked and their invoice still paid. Crew company plan changes (the existing crew subscription) are kept as they were.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  let setup;
  try { setup = payments(); } catch { return Response.json({ error: 'not configured' }, { status: 503 }); }
  // owner rule 2026-11-24: no card runs on Stripe; this route takes only the fake processor's test events (local work, the smoke run)
  if (!setup.webhookSecret || setup.provider !== 'fake') return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const v = readWebhook({ secretKey: '', webhookSecret: setup.webhookSecret }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return Response.json({ error: 'bad signature' }, { status: 400 });
  const e = v.event;
  // claim the event first, mark it done only after every change is applied; on a failure release it and answer 500 so
  // the provider sends it again (each change is keyed by the provider's own id, so applying twice gives one result)
  const claim = await server<'apply' | 'done' | 'busy'>('kit_payment_event_claim', { p_id: e.id, p_type: e.type });
  if (claim === 'done') return Response.json({ ok: true, repeat: true });
  if (claim === 'busy') return Response.json({ error: 'in progress' }, { status: 409 });
  try {
    await applyEvent(setup, e);
  } catch {
    await server('kit_payment_event_release', { p_id: e.id }).catch(() => undefined);
    return Response.json({ error: 'not applied, retry' }, { status: 500 });
  }
  await server('kit_payment_event_done', { p_id: e.id });
  return Response.json({ ok: true });
}

async function applyEvent(setup: ReturnType<typeof payments>, e: { id: string; type: string; data: { object: unknown } }) {
  for (const c of paymentEventCalls(e as never)) await server(`kit_${c.fn}` as ServerName, c.args);
  const o = e.data.object as { object?: string; id?: string; status?: string; customer?: string; metadata?: Record<string, string> };
  const link = o.object === 'payment_intent' ? o.metadata?.payment_request_id : undefined;
  if (link && /^[0-9a-f-]{36}$/.test(link) && typeof o.id === 'string' && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(e.type)) {
    await settlePayLink(setup.adapter, payDb, { id: link, kind: 'charge', intent_id: o.id });   // a failure releases the event, so it is sent again
  }
  // a partner site's own-domain subscription (0040): the database moves the add-on's state and tells the company
  const domain = domainEventCall(e as never);
  if (domain) { await server('wl_domain_event', domain); return; }
  // crew company plan (kept from the existing site until crews move in R4)
  if ((e.type === 'customer.subscription.updated' || e.type === 'customer.subscription.deleted') && typeof o.customer === 'string' && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const plan = e.type === 'customer.subscription.updated' && o.status === 'active' ? 'paid' : 'free';
    const { error } = await createServiceClient().from('cleanguys_fleets').update({ plan }).eq('stripe_customer_id', o.customer);
    if (error) throw new Error('crew plan not saved');
  }
}
