import { airwallexRecordCalls, airwallexWebhook, paymentEventCalls, settlePayLink } from '@almash/kit/payments';
import { planPaid } from '@almash/kit/plans/run';
import type { ServerName } from '@/lib/db/types';
import { airwallexOnly, payDb, payments } from '@/integrations/payments';
import { server } from '@/lib/db';

// Airwallex's webhook. The kit checks the signature on the raw body (fails closed), reads the payment from Airwallex and
// ties it to its pay link; the event then runs through the same database calls as any processor's event, claimed first
// and marked done only once applied (a failure is released and answered 500 so Airwallex retries). A paid link settles
// here too, so a client who closed the card window is still booked and their invoice still paid. Refund and dispute
// events are read again from Airwallex and recorded once each (airwallexRecordCalls); one that names a payment of another
// site on the shared account changes nothing here (0141).
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly(), secret = payments().webhookSecret;
  if (!a || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const w = await airwallexWebhook(a, await req.text(), { timestamp: req.headers.get('x-timestamp'), signature: req.headers.get('x-signature') }, secret).catch(() => null);
  if (!w) return Response.json({ error: 'processing failed' }, { status: 500 });
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  const id = w.eventId, type = w.event?.type ?? w.other?.name ?? 'ignored';
  if (!w.event && !w.other) return Response.json({ ok: true, ignored: w.ignored });
  const claim = await server<'apply' | 'done' | 'busy'>('kit_payment_event_claim', { p_id: id, p_type: type });
  if (claim === 'done') return Response.json({ ok: true, repeat: true });
  if (claim === 'busy') return Response.json({ error: 'in progress' }, { status: 409 });
  try {
    if (w.event) {
      for (const c of paymentEventCalls(w.event as never)) await server(`kit_${c.fn}` as ServerName, c.args);
      const o = w.event.data.object as { id: string; metadata?: Record<string, string> };
      const link = o.metadata?.payment_request_id;
      if (link && /^[0-9a-f-]{36}$/.test(link) && ['payment_intent.amount_capturable_updated', 'payment_intent.succeeded'].includes(w.event.type)) {
        await settlePayLink(a, payDb, { id: link, kind: 'charge', intent_id: o.id });   // a failure releases the event, so it is sent again
        await planPaid(payDb, o.metadata?.reference ?? '');   // a plan's month (0131)
      }
    } else if (w.other) for (const c of await airwallexRecordCalls(a.api, w.other)) await server(`kit_${c.fn}`, c.args);
  } catch {
    await server('kit_payment_event_release', { p_id: id }).catch(() => undefined);
    return Response.json({ error: 'not applied, retry' }, { status: 500 });
  }
  await server('kit_payment_event_done', { p_id: id });
  return Response.json({ ok: true });
}
