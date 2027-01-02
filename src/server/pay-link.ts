import 'server-only';
import { ensureCustomer, linkTokenHash, newLinkToken } from '@almash/kit/payments';
import { payDb, payments } from '@/integrations/payments';
import { Refusal, server } from '@/lib/db';
import { rateKey } from '@/server/request';

// What the client actions share. A plain server module, never a 'use server' file: nothing here can be called from a browser.
export const TOKEN = /^[0-9a-f-]{36}$/;
export const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);
export async function busy(scope: string, max = 30): Promise<boolean> {
  const key = await rateKey();
  if (!key) return false;
  const r = await server<{ ok: boolean }>('rate_check', { key: `${scope}:${key}`, limit: max, window: '1 hour' }).catch(() => ({ ok: true }));
  return !r.ok;
}
export const SLOW = 'That is a lot of tries in a short time. Wait a little and try again, or call us.';

interface Begin { payreq_id: string; reference: string; amount_cents: number; currency: string; description: string; party: { id: string; email: string; name: string }; customer_id: string | null }
/** One pay link for a deposit, an invoice, a tip or a gift card, with its intent at the provider, then the pay page. */
export async function payLink(name: 'deposit_begin' | 'invoice_pay_begin' | 'tip_begin' | 'gift_buy_begin', token: string, extra: Record<string, unknown> = {}): Promise<string> {
  const { adapter, provider } = payments();
  const link = newLinkToken();
  const b = await server<Begin>(name, { ...extra, token, token_sha256: await linkTokenHash(link) });
  // cards off: the link opens with the Interac e-Transfer steps instead of a card (no intent is made)
  if (provider === 'off') return `/pay/${link}`;
  const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
  // a card is kept at the provider only when the client ticked the box for it (0266)
  // the money is taken only after the server reads the payment back from the provider (captureChecked, r44 port)
  const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: extra.save_card === true, description: b.description,
    metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
  await server('kit_payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
  return `/pay/${link}`;
}
