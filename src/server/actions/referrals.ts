'use server';
import { revalidatePath } from 'next/cache';
import { cleanLead } from '@almash/kit/track';
import { door, showable } from '@/lib/db';
import type { DoorCall, DoorNames } from '@/lib/db/types';
import { CREW_LEAD_DONE } from '@/features/referrals/crew-leads';
import { env } from '@/lib/env';
import { staff } from '@/server/session';

// Referral partners (0129): the door checks the role and the rule, this file passes the form along.
interface State { ok: boolean; message: string }
const v = (f: FormData, k: string, n = 200) => String(f.get(k) ?? '').trim().slice(0, n);
async function act<C extends DoorCall = 'staff_do'>(name: DoorNames[C], p: Record<string, unknown>, done: string, path = '/staff/referrals', money = false, call: DoorCall = 'staff_do'): Promise<State> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (money && s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  try { await door(s, call, name as DoorNames[typeof call], p); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath(path);
  return { ok: true, message: done };
}
export async function addReferralPartner(_: State, f: FormData): Promise<State> {
  const c = cleanLead({ name: v(f, 'name', 120), email: v(f, 'email'), phone: v(f, 'phone', 40), source: 'staff', form: 'referral', brand: env.slug });
  if (!c.ok) return { ok: false, message: c.message };
  return act('referral_add', { name: c.lead.name, email: c.lead.email, phone: c.lead.phone, kind: v(f, 'kind', 20) }, 'Added. The link and the code are on the way by email.');
}
export async function changeReferralPartner(_: State, f: FormData): Promise<State> {
  const what = v(f, 'do', 10);
  return act('referral_change', { id: v(f, 'id', 40), do: what }, what === 'new_link' ? 'Sent. The old private link no longer works.' : what === 'pause' ? 'Paused. The code brings no new leads.' : 'The code works again.');
}
export async function prepareReferralPayout(_: State, f: FormData): Promise<State> {
  return act('referral_payout', { id: v(f, 'id', 40), cents: Number(v(f, 'cents', 12)) }, v(f, 'kind') === 'crew_finder' ? 'Prepared. An Admin approves it before it goes.' : 'Prepared. It is sent after the hold days.', '/staff/referrals', true);
}
/** A finder's fee that Finance prepared: an Admin lets it go, or cancels it with a reason (0252). */
export async function decideFinderPayout(_: State, f: FormData): Promise<State> {
  const go = v(f, 'do', 10) === 'approve', p = { id: v(f, 'id', 40), ...(go ? {} : { reason: v(f, 'reason', 300) }) };
  return act<'admin_do'>(go ? 'payout_release' : 'payout_cancel', p, go ? 'Approved. It goes out like every payout.' : 'Cancelled. The fee stays owed.', '/staff/referrals', true, 'admin_do');
}
/** One step of a crew company a finder handed over (0252). */
export async function crewLeadDo(_: State, f: FormData): Promise<State> {
  const what = v(f, 'do', 10);
  return act('crew_lead_do', { id: v(f, 'id', 40), do: what, ...(what === 'join' ? { fleet_id: v(f, 'fleet_id', 40) } : {}), ...(what === 'close' ? { why: v(f, 'why', 300) } : {}) }, CREW_LEAD_DONE[what] ?? 'Saved.', '/staff/crew-leads');
}
export async function tagReferral(_: State, f: FormData): Promise<State> {
  return act('referral_lead', { id: v(f, 'id', 40), code: v(f, 'code', 12) }, 'Saved.', `/staff/leads/${v(f, 'id', 40)}`);
}
