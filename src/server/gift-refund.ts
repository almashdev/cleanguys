import 'server-only';
import { payments } from '@/integrations/payments';
import { door, server } from '@/lib/db';
import { dollars } from '@/lib/money';

/** What is left on a voided card that was sold: back to the card it was bought with, or already sent by hand. A refusal of
 *  the door is thrown; the website's gift card desk and the app show the answer. */
export async function giveBackGiftCard(me: Parameters<typeof door>[0], id: string): Promise<{ ok: boolean; message: string }> {
  const r: { ready: boolean; intent_id?: string; charge_id?: string; amount_cents?: number; reference?: string; key?: string } = await door(me, 'staff_do', 'gift_give_back', { id });
  if (!r.ready) return { ok: true, message: 'Recorded as given back.' };
  try {
    const out = await payments().adapter.refund({ paymentIntentId: r.intent_id ?? null, chargeId: r.charge_id ?? null, amountCents: Number(r.amount_cents), idempotencyKey: String(r.key), metadata: { reference: String(r.reference) } });
    if (out.status !== 'succeeded' && out.status !== 'pending') return { ok: false, message: `The refund did not go through: ${out.failureReason ?? 'try again'}.` };
    // the processor's own message records it as well; the refund id keeps it to one row
    await server('kit_refund_event', { p: { refund_id: out.id, intent_id: r.intent_id, charge_id: r.charge_id, amount: out.amountCents, status: out.status } });
  } catch { return { ok: false, message: 'The refund did not go through: the processor did not answer. Try again.' }; }
  return { ok: true, message: `${dollars(Number(r.amount_cents))} is on its way back to the buyer's card.` };
}
