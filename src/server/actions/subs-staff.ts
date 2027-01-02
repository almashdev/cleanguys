'use server';
import { amountText } from '@almash/kit/native-app/typing';
import { revalidatePath } from 'next/cache';
import { door, showable, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { ADMIN_COPY } from '@/features/admin/copy';
import { AG, AGAIN } from '@/features/agreements/model';
import { basisParams, COMMISSION, messageParams, OUTREACH, outreachWords, PAY, payParams } from '@/features/subs/program';
import { staff } from '@/server/session';

// Staff actions on subcontractor companies, offers, payouts and partner sites. Each goes through the door: the
// database checks the person, the second factor and the role, writes the audit log and applies the rule.
interface State { ok: boolean; message: string }
async function act<C extends DoorCall>(call: C, name: DoorNames[C], p: Record<string, unknown>, done: string, paths: string[]): Promise<State> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await door(s, call, name, p); } catch (e) { return { ok: false, message: showable(e) }; }
  for (const path of paths) revalidatePath(path);
  return { ok: true, message: done };
}
const v = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
const subPaths = (id: string) => ['/staff/subcontractors', `/staff/subcontractors/${id}`];

const decide = (f: FormData, paths: string[]) => {
  const approve = v(f, 'decision') === 'approve';
  return act('staff_do', 'sub_decide', { id: v(f, 'id', 40), approve, reason: v(f, 'reason', 500) }, approve ? 'Approved. The company is emailed to set up its account.' : 'Declined. The company is emailed the reason.', paths);
};
export async function decideSub(_: State, f: FormData) { return decide(f, subPaths(v(f, 'id', 40))); }
/** The Admin's crews page answers an application with the same rule (the database refuses an answered one or a decline without a reason). */
export async function decideApplication(_: State, f: FormData) { return decide(f, ['/admin/fleets', ...subPaths(v(f, 'id', 40))]); }
export async function reviewDocument(_: State, f: FormData) {
  const approve = v(f, 'decision') === 'approve';
  return act('staff_do', 'sub_document_review', { id: v(f, 'id', 40), approve, note: v(f, 'note', 500) }, approve ? 'Approved.' : 'Sent back with your note.', subPaths(v(f, 'fleet_id', 40)));
}
export async function setSubStatus(_: State, f: FormData) {
  return act('staff_do', 'sub_status', { id: v(f, 'id', 40), status: v(f, 'status', 20), reason: v(f, 'reason', 300) }, 'Saved. The company is told.', ['/admin/fleets', ...subPaths(v(f, 'id', 40))]);
}
/** Admin: the company that gets each new job it can do first; no company when it is taken off. */
export async function firstCrew(_: State, f: FormData) {
  const on = v(f, 'on', 5) === 'true';
  return act('admin_do', 'crew_first', { id: v(f, 'id', 40), on }, on ? 'Saved. It gets each new job it can do.' : 'Saved. Dispatch offer new jobs by hand again.', subPaths(v(f, 'id', 40)));
}
// ------------------------------------------------------------------ the crew company program (0260 to 0263)
const from = (f: FormData) => (k: string, n?: number) => v(f, k, n);
export async function savePayTerms(_: State, f: FormData) { return act('admin_do', 'sub_pay_terms_set', payParams(from(f)), PAY.saved, subPaths(v(f, 'id', 40))); }
export async function markCommissionPaid(_: State, f: FormData) { return act('staff_do', 'commission_paid', { staff_id: v(f, 'staff_id', 40), cents: v(f, 'cents', 12) }, COMMISSION.paid, ['/staff/tips']); }
/** The text goes to the database untouched: the words of an agreement are kept exactly. */
export async function saveAgreement(_: State, f: FormData) { return act('admin_do', 'agreement_draft_save', { kind: v(f, 'kind', 60), title: v(f, 'title', 200), body: String(f.get('body') ?? ''), seen: v(f, 'seen', 60) }, AG.saved, ['/admin/agreements']); }
export async function dropAgreement(_: State, f: FormData) { return act('admin_do', 'agreement_draft_drop', { kind: v(f, 'kind', 60) }, AG.dropped, ['/admin/agreements']); }
export async function publishAgreement(_: State, f: FormData) { return act('admin_do', 'agreement_publish', { kind: v(f, 'kind', 60), seen: v(f, 'seen', 60), read: v(f, 'read', 5) === 'true' }, AG.published, ['/admin/agreements']); }
export async function askAgain(_: State, f: FormData) { return act('admin_do', 'agreement_again', { what: v(f, 'what', 1000), due_on: v(f, 'due_on', 10) }, AGAIN.sent, ['/admin/agreements']); }
export async function askAgainStop(_: State, f: FormData) { return act('admin_do', 'agreement_again_cancel', { id: v(f, 'id', 40) }, AGAIN.cancelled, ['/admin/agreements']); }
const SOURCING = ['/staff/supplier-prices'];
export async function outreachBasis(_: State, f: FormData) { return act('admin_do', 'outreach_basis', basisParams(from(f)), OUTREACH.basisDone, SOURCING); }
export async function outreachSave(_: State, f: FormData) { return act('admin_do', 'outreach_save', messageParams(from(f)), OUTREACH.saved, SOURCING); }
export async function outreachApprove(_: State, f: FormData) { return act('admin_do', 'outreach_approve', { id: v(f, 'id', 40), seen: v(f, 'seen', 60) }, OUTREACH.sent, SOURCING); }
export async function outreachDo(_: State, f: FormData) { return act('admin_do', 'outreach_do', { id: v(f, 'id', 40), do: v(f, 'do', 10), note: v(f, 'note', 500) }, outreachWords(v(f, 'do', 10)), SOURCING); }

export async function nudgeCrew(_: State, f: FormData) {
  return act('staff_do', 'crew_step_nudge', { id: v(f, 'id', 40) }, 'Reminder sent.', subPaths(v(f, 'id', 40)));
}
export async function offerJob(_: State, f: FormData) {
  const mode = v(f, 'mode', 20);
  const fleet = v(f, 'fleet_id', 40);
  return act('staff_do', 'job_offer', { id: v(f, 'job_id', 40), mode, payout: v(f, 'payout', 20), fleet_ids: mode === 'assigned' && fleet ? [fleet] : [] },
    mode === 'assigned' ? 'Offered to that company. It is told by email, and by text when the job is soon.' : 'Offered to every matching company. The first to accept takes it.', [`/staff/jobs/${v(f, 'job_id', 40)}`]);
}
export async function withdrawJob(_: State, f: FormData) {
  return act('staff_do', 'job_offer_withdraw', { id: v(f, 'job_id', 40), reason: v(f, 'reason', 300) }, 'Taken back.', [`/staff/jobs/${v(f, 'job_id', 40)}`]);
}
export async function rateJob(_: State, f: FormData) {
  return act('staff_do', 'sub_rate', { id: v(f, 'job_id', 40), stars: v(f, 'stars', 1), note: v(f, 'note', 1000) }, 'Rating saved.', [`/staff/jobs/${v(f, 'job_id', 40)}`]);
}
export async function flagSub(_: State, f: FormData) {
  const job = v(f, 'job_id', 40);
  return act('staff_do', 'sub_flag', { fleet_id: v(f, 'fleet_id', 40) || null, job_id: job || null, kind: v(f, 'kind', 20), severity: v(f, 'severity', 10), note: v(f, 'note', 1000) },
    'Flag recorded. The company is told.', job ? [`/staff/jobs/${job}`] : subPaths(v(f, 'fleet_id', 40)));
}
export async function closeFlag(_: State, f: FormData) {
  return act('staff_do', 'sub_flag_close', { id: v(f, 'id', 40), answer: v(f, 'answer', 1000) }, 'Flag closed.', subPaths(v(f, 'fleet_id', 40)));
}
export async function answerIssue(_: State, f: FormData) {
  return act('staff_do', 'job_issue_close', { id: v(f, 'id', 40), answer: v(f, 'answer', 1000) }, 'Answer sent.', [`/staff/jobs/${v(f, 'job_id', 40)}`]);
}
export async function decidePayout(_: State, f: FormData) {
  const d = v(f, 'decision', 10);
  return act('staff_do', 'sub_payout_decide', { id: v(f, 'id', 40), decision: d, note: v(f, 'note', 300), ...(d === 'approve' ? { cents: v(f, 'cents', 12), commission_cents: v(f, 'commission_cents', 12) } : {}) }, d === 'approve' ? 'Approved. It is sent after the hold days.' : 'Saved.', ['/staff/payouts']);
}
export async function verifyPayoutBank(_: State, f: FormData) { return act('admin_do', 'payout_bank_verify', { id: v(f, 'id', 40) }, 'Verified.', ['/admin/payouts']); }
export async function approvePayout(_: State, f: FormData) { return act('admin_do', 'payout_approve', { id: v(f, 'id', 40) }, 'Approved. It is sent through Airwallex after the hold.', ['/admin/payouts']); }
export async function releasePayout(_: State, f: FormData) { return act('admin_do', 'payout_release', { id: v(f, 'id', 40), checked: f.has('checked') }, 'Released. Approve it to send it again.', ['/admin/payouts']); }
export async function cancelPayout(_: State, f: FormData) { return act('admin_do', 'payout_cancel', { id: v(f, 'id', 40), reason: v(f, 'reason', 300), checked: f.has('checked') }, 'Cancelled.', ['/admin/payouts']); }
export async function switchPayouts(_: State, f: FormData) { return act('admin_do', 'payout_switch', { on: v(f, 'on', 5) === 'true' }, 'Saved.', ['/admin/payouts']); }
export async function saveSite(_: State, f: FormData) {
  const p: Record<string, unknown> = { fleet_id: v(f, 'fleet_id', 40) };
  if (f.has('fee_pct')) p.fee_pct = v(f, 'fee_pct', 6);
  if (v(f, 'status', 10)) { p.status = v(f, 'status', 10); p.reason = v(f, 'reason', 300); }
  return act('admin_do', 'wl_site', p, 'Saved.', ['/admin/sites']);
}
/** Pro at no charge for a partner site, or taken back (0131). */
export async function setSitePlan(_: State, f: FormData) {
  const on = v(f, 'do', 5) === 'grant';
  return act('admin_do', 'wl_plan', { fleet_id: v(f, 'fleet_id', 40), do: on ? 'grant' : 'end', until: v(f, 'until', 10), note: v(f, 'note', 300) }, on ? ADMIN_COPY.sites.proOn : ADMIN_COPY.sites.proOff, ['/admin/sites']);
}
export async function saveFloor(_: State, f: FormData) {
  const raw = amountText(v(f, 'floor', 12));
  if (raw && !/^\d{1,6}(\.\d{1,2})?$/.test(raw)) return { ok: false, message: 'Write the minimum price in dollars, like 150.' };
  return act('admin_do', 'service_save', { slug: v(f, 'slug', 60), wl_floor_cents: raw ? String(Math.round(Number(raw) * 100)) : '' }, 'Minimum price saved.', ['/admin/sites']);
}
