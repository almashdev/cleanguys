import 'server-only';
import { chargeCardOnFile, type PaymentsAdapter, type PaymentsDb } from '@almash/kit/payments';
import { payDb, payments, paymentsReady } from '@/integrations/payments';
import { server } from '@/lib/db';

// The saved card of a repeat client on the due day of an invoice (0266). The database holds every gate: the Admin switch, the
// client's own yes, the retry days, and one claim per try, so two runs at once or a crash never charge twice. This file only
// carries the answer. With cards off nothing is claimed.
interface Claim { invoice_id: string; attempt: number; charge_key: string; reference: string; amount_cents: number; party_id: string; customer_id: string; method_id: string; title: string }

export async function chargeSavedCards(o: { adapter?: PaymentsAdapter; db?: PaymentsDb; limit?: number } = {}): Promise<{ paid: number; refused: number }> {
  const out = { paid: 0, refused: 0 };
  if (!o.adapter && !paymentsReady()) return out;
  for (let n = 0; n < (o.limit ?? 50); n++) {
    const c = await server<Claim | null>('card_charge_claim');
    if (!c) break;
    let a: { ok: boolean; reason?: string; message?: string };
    try {
      a = await chargeCardOnFile(o.adapter ?? payments().adapter, o.db ?? payDb, { reference: c.reference, partyId: c.party_id, card: { customerId: c.customer_id, paymentMethodId: c.method_id },
        parts: [{ part: 'invoice', openCents: c.amount_cents }], description: c.title, chargeKey: c.charge_key });
    } catch (e) { a = { ok: false, reason: 'error', message: e instanceof Error ? e.message : 'no answer' }; }
    await server('card_charge_result', { invoice_id: c.invoice_id, attempt: c.attempt, ok: a.ok, reason: a.ok ? '' : a.reason ?? 'error', error: a.ok ? '' : (a.message ?? '').slice(0, 300) });
    if (a.ok) out.paid++; else out.refused++;
  }
  return out;
}
