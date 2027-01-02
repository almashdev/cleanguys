'use server';
import { revalidatePath } from 'next/cache';
import { door, showable, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { freeTimes } from '@/server/free-times';
import { giveBackGiftCard } from '@/server/gift-refund';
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
export async function giveBackGift(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  try { const r = await giveBackGiftCard(s, v(f, 'id', 40)); if (r.ok) revalidatePath(GIFTS); return r; } catch (e) { return { ok: false, message: showable(e) }; }
}

export async function answerProblem(_: ActionState, f: FormData) { return act('staff_do', 'job_issue_close', { id: v(f, 'id', 40), answer: v(f, 'answer', 1000) }, 'Answer sent.', '/staff/incidents'); }
export async function bookVisit(_: ActionState, f: FormData): Promise<ActionState> {
  const p = { date: v(f, 'date', 10), start: v(f, 'start', 5), end: v(f, 'end', 5), fleet_id: v(f, 'fleet_id', 40) }, id = v(f, 'id', 40);
  const said = await act('staff_do', 'problem_visit', { ...p, id, force: f.get('force') === 'on', force_reason: v(f, 'force_reason', 300) }, 'Booked. The client and the crew have the date by email. Nothing is charged.', '/staff/incidents');
  return said.ok ? said : { ...said, choices: await freeTimes({ ...p, issue_id: id }) };
}
