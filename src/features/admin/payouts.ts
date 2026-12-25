import { dollars } from '@/lib/money';

// A payout that did not go, in words, for /admin/payouts and the phone app: what happened, and the tick each way out needs.
// The database asks for the same tick (app.d_payout_out); this only shows it before the button is pressed.
export interface StuckPayout {
  id: string; reference: string; company: string | null; amount_cents: number; error: string | null;
  status: 'failed' | 'pending' | 'sent'; request_id: string | null; transfer_id: string | null;
}
export function stuckPayout(f: StuckPayout) {
  const cancelled = f.status === 'sent' ? `I cancelled transfer ${f.transfer_id} in Airwallex` : null;
  const why = f.status === 'sent' ? `Airwallex did not approve transfer ${f.transfer_id}`
    : f.status === 'failed' ? f.error ?? 'failed'
    : f.request_id ? 'tried, and Airwallex may hold it' : 'the payment behind it was refunded or is disputed';
  return {
    id: f.id, line: `${f.company ?? 'Payee'}: ${dollars(f.amount_cents)} for ${f.reference}: ${why}${f.request_id ? `. Request id ${f.request_id}` : ''}`,
    release: f.status !== 'pending', releaseTick: cancelled,
    cancelTick: cancelled ?? (f.request_id ? 'I looked in Airwallex and there is no transfer' : null)
  };
}
