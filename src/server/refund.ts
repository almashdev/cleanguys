import 'server-only';
import { payments } from '@/integrations/payments';
import { server } from '@/lib/db';

/** A refund the door says is ready: what goes to the processor, under the key that makes it happen once. */
export interface ReadyRefund { intent_id?: string | null; charge_id?: string | null; amount_cents?: number; reference?: string | null; key?: string }
/** The refund as app.refund_event records it. */
export interface RefundRow { refund_id: string; intent_id: string | null; charge_id: string | null; amount: number; status: string; failure_reason?: string }
export type RefundAnswer = { state: 'sent'; row: RefundRow } | { state: 'refused'; reason: string; row?: RefundRow } | { state: 'unsure'; reason: string };

/** No for certain: the kit stopped it before it was sent (a plain Error), or the processor refused the request itself. A
 *  lost connection, a time out, a 5xx, a refused sign-in and "already sent" all leave it open, because the money may be on its way. */
export function refusedForCertain(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  const { status, code } = e as Error & { status?: unknown; code?: unknown };
  if (typeof status === 'number') return [400, 402, 404, 422].includes(status) && !/duplicate|idempot/i.test(String(code ?? ''));
  return e.constructor === Error && code === undefined && e.cause === undefined;
}

/** Ask the processor. The same key always means the same refund: asked again, the first one is the answer. */
export async function askProcessor(r: ReadyRefund, metadata: Record<string, string>): Promise<RefundAnswer> {
  try {
    const out = await payments().adapter.refund({ paymentIntentId: r.intent_id ?? null, chargeId: r.charge_id ?? null, amountCents: Number(r.amount_cents), idempotencyKey: String(r.key), metadata: { reference: String(r.reference ?? ''), ...metadata } });
    const row: RefundRow = { refund_id: out.id, intent_id: r.intent_id ?? null, charge_id: r.charge_id ?? null, amount: out.amountCents, status: out.status, ...(out.failureReason ? { failure_reason: out.failureReason } : {}) };
    return out.status === 'succeeded' || out.status === 'pending' ? { state: 'sent', row } : { state: 'refused', reason: out.failureReason ?? 'the card company said no', row };
  } catch (e) {
    const reason = e instanceof Error ? e.message.slice(0, 200) : '';
    return refusedForCertain(e) ? { state: 'refused', reason } : { state: 'unsure', reason: reason || 'no answer' };
  }
}

const UNSURE = 'The card company gave no clear answer. Open Approvals and press Check again: it is never sent twice.';

/** A job refund that is approved, on the website and in the app. It stays open on Approvals until there is a clear answer. */
export async function sendRefund(r: Record<string, unknown>): Promise<{ ok: boolean; message: string }> {
  const a = await askProcessor(r as ReadyRefund, { refund_ask_id: String(r.ask_id) });
  try {
    await server('refund_result', { id: r.ask_id, ok: a.state === 'sent', open: a.state === 'unsure', error: a.state === 'sent' ? '' : a.reason, ...(a.state !== 'unsure' && a.row ? { refund: a.row } : {}) });
  } catch {
    // not written down: the ask is still open, and Check again finds this refund by its key
    return { ok: false, message: a.state === 'sent' ? 'The refund was sent but not saved here yet. Open Approvals and press Check again: it is never sent twice.' : UNSURE };
  }
  if (a.state === 'sent') return { ok: true, message: 'Refund sent. The client gets an email.' };
  return { ok: false, message: a.state === 'unsure' ? UNSURE : `The refund did not go through: ${a.reason || 'try again'}.` };
}
