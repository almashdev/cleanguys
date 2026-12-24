'use server';
import { revalidatePath } from 'next/cache';
import { door, server, showable, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { payments } from '@/integrations/payments';
import { dollars } from '@/lib/money';
import { staff } from '@/server/session';
import type { ActionState } from '@/server/actions/staff';

// The staff side of gift cards and of the problems clients report. Every rule and role is checked by the door.
const v = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
async function act<C extends DoorCall>(call: C, name: DoorNames[C], p: Record<string, unknown>, done: string, path: string, money = false): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (money && s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  try { await door(s, call, name, p); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(path);
  return { ok: true, message: done };
}
const GIFTS = '/staff/gift-cards';
export async function giveGift(_: ActionState, f: FormData) {
  return act('staff_do', 'gift_free', { amount: v(f, 'amount', 12), to_name: v(f, 'to_name', 120), to_email: v(f, 'to_email', 200), message: v(f, 'message', 400), send_on: v(f, 'send_on', 10), reason: v(f, 'reason') }, 'Done. The gift card goes out by email.', GIFTS, true);
}
export async function giftPaidByHand(_: ActionState, f: FormData) { return act('staff_do', 'gift_mark_paid', { id: v(f, 'id', 40), method: v(f, 'method', 20), note: v(f, 'note') }, 'Recorded. The gift card goes out by email.', GIFTS, true); }
export async function sendGiftAgain(_: ActionState, f: FormData) { return act('staff_do', 'gift_resend', { id: v(f, 'id', 40), to_email: v(f, 'to_email', 200) }, 'Sent again.', GIFTS); }
export async function voidGift(_: ActionState, f: FormData) { return act('staff_do', 'gift_void', { id: v(f, 'id', 40), reason: v(f, 'reason') }, 'Voided. The code does not work any more.', GIFTS, true); }
/** What is left on a voided card that was sold: back to the card it was bought with, or already sent by hand. */
export async function giveBackGift(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  let r: { ready: boolean; intent_id?: string; charge_id?: string; amount_cents?: number; reference?: string; key?: string };
  try { r = await door(s, 'staff_do', 'gift_give_back', { id: v(f, 'id', 40) }); } catch (e) { return { ok: false, message: showable(e) }; }
  if (r.ready) {
    try {
      const out = await payments().adapter.refund({ paymentIntentId: r.intent_id ?? null, chargeId: r.charge_id ?? null, amountCents: Number(r.amount_cents), idempotencyKey: String(r.key), metadata: { reference: String(r.reference) } });
      if (out.status !== 'succeeded' && out.status !== 'pending') return { ok: false, message: `The refund did not go through: ${out.failureReason ?? 'try again'}.` };
      // the processor's own message records it as well; the refund id keeps it to one row
      await server('kit_refund_event', { p: { refund_id: out.id, intent_id: r.intent_id, charge_id: r.charge_id, amount: out.amountCents, status: out.status } });
    } catch { return { ok: false, message: 'The refund did not go through: the processor did not answer. Try again.' }; }
  }
  revalidatePath(GIFTS);
  return { ok: true, message: r.ready ? `${dollars(Number(r.amount_cents))} is on its way back to the buyer's card.` : 'Recorded as given back.' };
}

export async function answerProblem(_: ActionState, f: FormData) { return act('staff_do', 'job_issue_close', { id: v(f, 'id', 40), answer: v(f, 'answer', 1000) }, 'Answer sent.', '/staff/incidents'); }
export async function bookVisit(_: ActionState, f: FormData) {
  return act('staff_do', 'problem_visit', { id: v(f, 'id', 40), date: v(f, 'date', 10), start: v(f, 'start', 5), end: v(f, 'end', 5), fleet_id: v(f, 'fleet_id', 40), force: f.get('force') === 'on' }, 'Booked. The client and the crew have the date by email. Nothing is charged.', '/staff/incidents');
}
