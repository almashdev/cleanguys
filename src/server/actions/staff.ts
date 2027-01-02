'use server';
import { stepSaid } from '@/features/staff/steps';
import { revalidatePath } from 'next/cache';
import { socialDecideInput } from '@almash/kit/social/model';
import { door, Refusal, showable, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { declinedWords } from '@/features/client/labels';
import { readSession, staff } from '@/server/session';
import { redirect } from 'next/navigation';
import { requestHubCall } from '@almash/kit/comms';
import { greetingForm } from '@almash/kit/greetings/model';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { sendRefund } from '@/server/refund';
import { once, ownerOf, sentIds, uploadedKeys } from '@/server/uploads';
import { callTap } from '@almash/kit/leads';
import { passMailOn } from '@almash/kit/mail-in';
import { addLeadEmail, sendLeadEmail, type LeadEmailResult } from '@almash/kit/email';
import { investorDeps } from '@/server/investor';
import { freeTimes } from '@/server/free-times';
import { callSaid, hoursInput, hoursSaid } from '@/features/meetings/model';

// Every staff action goes through the door: the database checks the person, the second factor and the role, writes
// the audit log and applies the rule. This file only passes the form along and shows the answer in plain words.
/** Offered after a refusal: a button that fills these fields of the form (features/staff/ActionForm). */
export interface FormChoice { label: string; set: Record<string, string> }
export interface ActionState { ok: boolean; message: string; choices?: FormChoice[] }
async function act<C extends DoorCall>(call: C, name: DoorNames[C], p: Record<string, unknown>, done: string | ((r: unknown) => string), paths: string[]): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let r: unknown;
  try { r = await door(s, call, name, p); } catch (e) { return { ok: false, message: showable(e) }; }
  for (const path of paths) revalidatePath(path);
  return { ok: true, message: typeof done === 'string' ? done : done(r) };
}
const id = (f: FormData) => String(f.get('id') ?? '');

export async function claimLead(_: ActionState, f: FormData) { return act('staff_do', 'lead_claim', { id: id(f) }, 'This lead is yours.', ['/staff/leads', `/staff/leads/${id(f)}`]); }
/** Give a lead back: the same as Give back in the inbox, so both say the same. */
export async function releaseLead(_: ActionState, f: FormData) { return act('staff_do', 'inbox_do', { do: 'release', c: `lead:${id(f)}` }, 'Given back. Everybody can take it now.', ['/staff/leads', `/staff/leads/${id(f)}`]); }
/** Write first without a call (0251): the reason stays on the lead. */
export async function skipLeadCall(_: ActionState, f: FormData) { return act('staff_do', 'lead_call_skip', { id: id(f), why: String(f.get('why') ?? '') }, 'Saved. You can write to them now.', [`/staff/leads/${id(f)}`]); }
export async function setLeadStatus(_: ActionState, f: FormData) { return act('staff_do', 'lead_status', { id: id(f), status: String(f.get('status') ?? ''), next_step: String(f.get('next_step') ?? '') }, 'Status saved.', ['/staff/leads', `/staff/leads/${id(f)}`, '/staff/todos']); }
export async function declineRequest(_: ActionState, f: FormData) { return act('staff_do', 'quote_request_decline', { id: str(f, 'request_id'), message: str(f, 'message') }, declinedWords, ['/staff/leads', `/staff/leads/${id(f)}`]); }
export async function sendFinishLink(_: ActionState, f: FormData) { return act('staff_do', 'lead_finish_link', { id: id(f) }, 'Sent. Call them in two days if the request did not come.', ['/staff/leads', `/staff/leads/${id(f)}`]); }
export async function addLeadNote(_: ActionState, f: FormData) { return act('staff_do', 'lead_note', { id: id(f), body: String(f.get('body') ?? '') }, 'Note saved.', [`/staff/leads/${id(f)}`]); }
/** What came of a call, in one tap (kit leads/call). */
export async function callResult(f: FormData): Promise<void> {
  const p = callTap(f); if (!p) return;
  const r = await act('staff_do', 'lead_outcome', p, '', ['/staff/leads', `/staff/leads/${p.id}`]);
  redirect(`/staff/leads/${p.id}${r.ok ? '' : '?call=no'}`);
}
export async function closeTodo(_: ActionState, f: FormData) { return act('staff_do', 'todo_close', { id: id(f) }, 'Done.', ['/staff', '/staff/todos']); }
export async function snoozeTodo(_: ActionState, f: FormData) { return act('staff_do', 'todo_snooze', { id: id(f), until: new Date(Date.now() + 24 * 3600_000).toISOString() }, 'Waiting until tomorrow.', ['/staff', '/staff/todos']); }
export async function readAlerts(_: ActionState, f: FormData) { return act('staff_do', 'alert_read', id(f) ? { id: id(f) } : {}, 'Marked as read.', ['/staff/alerts']); }
export async function reportBug(_: ActionState, f: FormData) { return act('staff_do', 'bug_report', { body: String(f.get('body') ?? ''), path: String(f.get('path') ?? '/staff') }, 'Thanks. The report is with the team.', []); }
export async function saveSetting(_: ActionState, f: FormData) {
  const raw = String(f.get('value') ?? '');
  let value: unknown = raw;
  if (raw === 'true' || raw === 'false') value = raw === 'true';
  else if (/^-?\d+(\.\d+)?$/.test(raw)) value = Number(raw);
  else if (raw === '' && f.get('nullable') === '1') value = null;
  return act('admin_do', 'setting_set', { key: String(f.get('key') ?? ''), value }, 'Setting saved.', ['/admin/settings', '/cancellation-policy']);
}
export async function saveQuoteRate(_: ActionState, f: FormData) {
  return act('admin_do', 'quote_rate_save', { slug: str(f, 'slug'), base: str(f, 'base'), storey: str(f, 'storey'), medium_pct: str(f, 'medium_pct'), large_pct: str(f, 'large_pct'), xlarge_pct: str(f, 'xlarge_pct'), spread_pct: str(f, 'spread_pct'), covers: str(f, 'covers') },
    'Saved. The quote form uses these rates now.', ['/admin/services']);
}
export async function announceTerms(_: ActionState, f: FormData) { return act('admin_do', 'sub_terms_announce', { title: str(f, 'title'), detail: str(f, 'detail'), effective_on: str(f, 'effective_on') }, 'Sent to every crew company.', ['/admin/fleets']); }
export async function cancelTerms(_: ActionState, f: FormData) { return act('admin_do', 'sub_terms_cancel', { id: id(f) }, 'Taken back. Every crew company was told.', ['/admin/fleets']); }
export async function allowEmail(_: ActionState, f: FormData) { return act('admin_do', 'email_allow', { address: str(f, 'address') }, 'Emails go to this address again.', ['/admin/logs']); }
export async function approveLegal(_: ActionState, f: FormData) { return act('admin_do', 'legal_approve', { slug: String(f.get('slug') ?? ''), version: Number(f.get('version') ?? 0) }, 'Approved.', ['/admin/settings']); }
export async function useGameCode(_: ActionState, f: FormData) { return act('staff_do', 'game_code_use', { code: String(f.get('code') ?? '') }, 'Code marked as used.', ['/staff/games']); }
export async function saveGamePrize(_: ActionState, f: FormData) {
  return act('admin_do', 'game_prize_save', { key: String(f.get('key') ?? ''), label: String(f.get('label') ?? ''), weight: Number(f.get('weight') ?? 0), active: f.get('active') === 'true' }, 'Prize saved.', ['/staff/games']);
}

/** One covered number, by a press that the audit log keeps (0246). */
export async function showNumber(kind: string, id: string): Promise<{ ok: true; numbers: Array<{ label: string; phone: string }> } | { ok: false; message: string }> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { return { ok: true, numbers: (await door<{ numbers: Array<{ label: string; phone: string }> }>(s, 'staff_do', 'contact_show', { kind: String(kind), id: String(id) })).numbers }; }
  catch (e) { return { ok: false, message: showable(e) }; }
}

/** Call on the shared line (r44 port, kit 0.1.4): the call is placed in the Almash hub's browser phone from the shared
 *  number, never the staff member's own. The number is read on the server (Sales: only a lead they own)
 *  and never goes to the browser, so a role that reads covered numbers calls the same way (0246). */
export async function callLead(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let t: { phone: string; name: string | null; about: { kind: string; id: string } };
  try { t = await door(s, 'staff_do', 'contact_call', { kind: str(f, 'kind') || 'lead', id: id(f), n: str(f, 'n') }) as typeof t; } catch (e) { return { ok: false, message: showable(e) }; }
  let base: string | null = null;
  try { base = env.hubInternalUrl(); } catch { base = null; }
  const k = env.toHub;
  const r = await requestHubCall(base && k.keyId && k.secret ? { base, keyId: k.keyId, secret: k.secret } : null, { to: t.phone, staffId: s.id, about: t.about, name: t.name });
  if (!r.ok) return { ok: false, message: r.message };
  redirect(r.url);
}

// ------------------------------------------------------------------ R2: quotes, jobs, money
const str = (f: FormData, k: string) => String(f.get(k) ?? '');
/** The quote's lines from the builder form: label_N, kind_N, quantity_N, unit_N for each row shown. */
function linesOf(f: FormData): Array<Record<string, string>> {
  const out: Array<Record<string, string>> = [];
  for (let i = 0; i < 30; i++) {
    const label = str(f, `label_${i}`).trim();
    if (!label && !str(f, `unit_${i}`).trim()) continue;
    out.push({ label, kind: str(f, `kind_${i}`) || 'service', quantity: str(f, `quantity_${i}`) || '1', unit: str(f, `unit_${i}`), service_slug: str(f, `service_${i}`) });
  }
  return out;
}
const quotePaths = (f: FormData) => ['/staff/quotes', `/staff/quotes/${id(f)}`];
export async function draftQuote(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let q: { id: string };
  try { q = await door<{ id: string }>(s, 'staff_do', 'quote_draft', { request_id: str(f, 'request_id') }); } catch (e) { return { ok: false, message: showable(e) }; }
  redirect(`/staff/quotes/${q.id}`);
}
/** A lead that never sent the quote form: the request is made from the lead, then its quote opens as a draft. */
export async function quoteLead(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let q: { id: string };
  try { q = await door<{ id: string }>(s, 'staff_do', 'lead_quote', { id: id(f), service: str(f, 'service'), property_type: str(f, 'property_type') }); } catch (e) { return { ok: false, message: showable(e) }; }
  redirect(`/staff/quotes/${q.id}`);
}
const tell = (f: FormData) => f.get('tell') === 'on';
export async function saveQuote(_: ActionState, f: FormData) {
  return act('staff_do', 'quote_save', { id: id(f), lines: linesOf(f), rush: f.get('rush') === 'on', code: str(f, 'code'), total: str(f, 'total'), note: str(f, 'note'), tell: tell(f) }, 'Saved. The totals are worked out again. A quote that was sent is updated for the client.', quotePaths(f));
}
export async function sendQuote(_: ActionState, f: FormData) { return act('staff_do', 'quote_send', { id: id(f) }, 'Sent. The client has the quote by email.', quotePaths(f)); }
export async function withdrawQuote(_: ActionState, f: FormData) { return act('staff_do', 'quote_withdraw', { id: id(f), reason: str(f, 'reason') }, 'Withdrawn. The client was told.', quotePaths(f)); }
export async function reopenQuote(_: ActionState, f: FormData) { return act('staff_do', 'quote_reopen', { id: id(f) }, 'Reopened as a draft.', quotePaths(f)); }
export async function bookQuoteNow(_: ActionState, f: FormData) { return act('staff_do', 'quote_book_now', { id: id(f), reason: str(f, 'reason'), date: str(f, 'date') }, 'Booked. The job is on the Dispatch list.', [...quotePaths(f), '/staff/jobs']); }

const jobPaths = (f: FormData) => ['/staff/invoices', '/staff/jobs', `/staff/jobs/${str(f, 'job_id') || id(f)}`, '/staff/approvals', '/staff/payments'];
/** A crew that is not available: the nearest available times and the other crews available then, to choose from. */
export async function scheduleJob(_: ActionState, f: FormData): Promise<ActionState> {
  const p = { id: str(f, 'job_id'), fleet_id: str(f, 'fleet_id'), date: str(f, 'date'), start: str(f, 'start'), end: str(f, 'end') };
  const said = await act('staff_do', 'job_schedule', { ...p, force: f.get('force') === 'on', force_reason: str(f, 'force_reason'), tell: tell(f) }, tell(f) ? 'Scheduled. The client and the company have the date by email.' : 'Scheduled. The company has the date by email; the client was not emailed.', [...jobPaths(f), '/staff/schedule']);
  return said.ok ? said : { ...said, choices: await freeTimes(p) };
}
export async function repeatJob(_: ActionState, f: FormData) { return act('staff_do', 'series_make', { id: str(f, 'job_id'), every_weeks: str(f, 'every_weeks'), until: str(f, 'until') }, 'The job repeats. The client was emailed; each visit is made ahead of time.', [...jobPaths(f), '/staff/schedule']); }
export async function setSeries(_: ActionState, f: FormData) { return act('staff_do', 'series_status', { id: id(f), status: str(f, 'status'), reason: str(f, 'reason') }, 'Saved.', ['/staff/schedule', ...jobPaths(f)]); }
export async function recordTip(_: ActionState, f: FormData) { return act('staff_do', 'tip_record', { job_id: str(f, 'job_id'), amount: str(f, 'amount'), method: str(f, 'method'), note: str(f, 'note') }, 'Tip recorded and split.', [...jobPaths(f), '/staff/tips']); }
export async function markTipsPaid(_: ActionState, f: FormData) { return act('staff_do', 'tip_staff_paid', { staff_id: str(f, 'staff_id') }, 'Marked as paid with pay.', ['/staff/tips']); }
export async function overrideTip(_: ActionState, f: FormData) {
  const shares = [
    ...(str(f, 'crew') && Number(str(f, 'crew')) > 0 ? [{ kind: 'crew', fleet_id: str(f, 'crew_id'), amount: str(f, 'crew') }] : []),
    ...(str(f, 'sales') && Number(str(f, 'sales')) > 0 ? [{ kind: 'sales', staff_id: str(f, 'sales_id'), amount: str(f, 'sales') }] : []),
    ...(str(f, 'company') && Number(str(f, 'company')) > 0 ? [{ kind: 'company', amount: str(f, 'company') }] : [])];
  return act('admin_do', 'tip_override', { id: id(f), shares }, 'Split saved. Payouts follow the new split.', ['/staff/tips']);
}
export async function postEntry(_: ActionState, f: FormData) {
  const p: Record<string, string> = {};
  for (const k of ['action', 'id', 'posted_on', 'memo', 'ref']) p[k] = str(f, k).slice(0, 300);
  for (let i = 1; i <= 8; i++) for (const k of ['account', 'debit', 'credit']) p[`${k}_${i}`] = str(f, `${k}_${i}`).slice(0, 20);
  return act('staff_do', 'ledger_entry', p, p.action === 'reverse' ? 'Reversed with a new entry.' : 'Posted.', ['/staff/accounting']);
}
export async function closeMonth(_: ActionState, f: FormData) { return act('staff_do', 'ledger_period', { month: str(f, 'month'), action: str(f, 'action') }, str(f, 'action') === 'reopen' ? 'Reopened.' : 'Closed.', ['/staff/accounting']); }
export async function addJobNote(_: ActionState, f: FormData) { return act('staff_do', 'job_note', { id: str(f, 'job_id'), body: str(f, 'body') }, 'Note saved. The company sees it on the job.', jobPaths(f)); }
export async function makeInvoice(_: ActionState, f: FormData) { return act('staff_do', 'invoice_make', { job_id: str(f, 'job_id') }, 'Invoice made and emailed to the client.', jobPaths(f)); }
export async function addCharge(_: ActionState, f: FormData) { return act('staff_do', 'job_charge_add', { job_id: str(f, 'job_id'), label: str(f, 'label'), amount: str(f, 'amount'), kind: str(f, 'kind') === 'less' ? 'less' : 'extra', tell: tell(f) }, `Price changed. ${tell(f) ? 'The client was told in one email.' : 'The client was not emailed.'}`, jobPaths(f)); }
/** The street address of a job that has none: the emails that waited for it go out. */
export async function saveJobAddress(_: ActionState, f: FormData) { return act('staff_do', 'job_address', { job_id: str(f, 'job_id'), line1: str(f, 'address'), city: str(f, 'city'), postal: str(f, 'postal') }, 'Saved.', jobPaths(f)); }
/** Sends the changes of a job that were saved without an email. */
export async function tellJob(_: ActionState, f: FormData) { return act('staff_do', 'job_tell', { job_id: str(f, 'job_id') }, 'Emailed to the client.', jobPaths(f)); }
/** Finance sent money back by e-Transfer or cash: written down here, never sent from here. */
export async function keepCredit(_: ActionState, f: FormData) { return money('staff_do', 'paid_over_keep', { job_id: str(f, 'job_id'), amount: str(f, 'amount'), note: str(f, 'note') }, 'Recorded as credit. It shows on this job.', jobPaths(f)); }
export async function endCredit(_: ActionState, f: FormData) { return money('staff_do', 'paid_over_keep_end', { job_id: str(f, 'job_id'), id: str(f, 'id'), note: str(f, 'note') }, 'The credit ended. What is still too much is a To do again.', jobPaths(f)); }
export async function gaveBack(_: ActionState, f: FormData) { return money('staff_do', 'refund_hand_done', { job_id: str(f, 'job_id'), amount: str(f, 'amount') }, 'Recorded. The client has a receipt by email.', jobPaths(f)); }
export async function answerChange(_: ActionState, f: FormData) { return act('staff_do', 'job_change_decide', { id: id(f), approve: str(f, 'answer') === 'approve', answer: str(f, 'note'), force: f.get('force') === 'on', force_reason: str(f, 'force_reason') }, 'Answered. The client was emailed.', jobPaths(f)); }
/** A step of the crew put right (0272): nobody is told unless the box is ticked. */
export async function fixStep(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try {
    const r = await door(s, 'staff_do', 'job_step_fix', { id: str(f, 'job_id'), to: str(f, 'to'), at: str(f, 'at'), reason: str(f, 'reason'), tell: tell(f) });
    for (const path of [...jobPaths(f), '/staff/payouts']) revalidatePath(path);
    return { ok: true, message: stepSaid(r) };
  } catch (e) { return { ok: false, message: showable(e) }; }
}
export async function holdFiles(_: ActionState, f: FormData) { return act('staff_do', 'file_hold', { job_id: str(f, 'job_id'), reason: str(f, 'reason') }, 'On hold. The files of this job stay until an Admin ends it.', [...jobPaths(f), '/admin/files']); }
export async function endFileHold(_: ActionState, f: FormData) { return act('admin_do', 'file_hold_end', { id: id(f), reason: str(f, 'reason') }, 'The hold is over. The files follow their keep time again.', [`/staff/jobs/${str(f, 'job_id')}`, '/admin/files']); }
export async function switchFiles(_: ActionState, f: FormData) { return act('admin_do', 'files_switch', { on: str(f, 'on') === 'true', seen: str(f, 'seen') }, str(f, 'on') === 'true' ? 'On. Files past their keep time go in the next hours.' : 'Off. Nothing is deleted.', ['/admin/files', '/admin/settings']); }
export async function proposeDate(_: ActionState, f: FormData) { return act('staff_do', 'job_date_propose', { job_id: str(f, 'job_id'), date: str(f, 'new_date'), note: str(f, 'note') }, 'Sent. The client answers from the email. The booked day stays until they say yes.', jobPaths(f)); }
export async function withdrawDate(_: ActionState, f: FormData) { return act('staff_do', 'job_date_withdraw', { job_id: str(f, 'job_id') }, 'Taken back. The booked day stays.', jobPaths(f)); }
export async function cancelJobStaff(_: ActionState, f: FormData) { return act('staff_do', 'job_cancel', { id: str(f, 'job_id'), reason: str(f, 'reason') }, 'Cancelled. The client was told and any refund is on Approvals.', jobPaths(f)); }

async function money<C extends DoorCall>(call: C, name: DoorNames[C], p: Record<string, unknown>, done: string, paths: string[]): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  let r: Record<string, unknown>;
  try { r = await door<Record<string, unknown>>(s, call, name, p); } catch (e) { return { ok: false, message: showable(e) }; }
  for (const path of paths) revalidatePath(path);
  if (r.ready !== true) return { ok: true, message: r.returned ? 'The money is back on the gift card. The client gets an email.' : r.declined ? 'Declined.' : done.replace('{waiting}', 'It waits for an Admin who did not ask for it.') };
  // ready: the refund goes to the processor now; the webhook records it in the ledger as well
  const out = await sendRefund(r);
  for (const path of paths) revalidatePath(path);
  return out;
}
export async function askRefund(_: ActionState, f: FormData) {
  return money('staff_do', 'refund_ask', { job_id: str(f, 'job_id'), payment_id: str(f, 'payment_id'), amount: str(f, 'amount'), reason: str(f, 'reason') }, 'Refund asked. {waiting}', jobPaths(f));
}
export async function decideRefund(_: ActionState, f: FormData) {
  return money('staff_do', 'refund_decide', { id: id(f), approve: str(f, 'answer') === 'approve', amount: str(f, 'amount') }, 'Saved.', ['/staff/approvals', '/staff/jobs']);
}
/** An approved refund whose answer was lost: asked for again with the same key, so it is never sent twice. */
export async function retryRefund(_: ActionState, f: FormData) { return money('staff_do', 'refund_retry', { id: id(f) }, 'Saved.', ['/staff/approvals', '/staff/jobs', '/staff/todos']); }
/** The card could not take the money back and Finance sent it by e-Transfer: written down here, never sent from here. */
export async function sentByEtransfer(_: ActionState, f: FormData) { return money('staff_do', 'refund_etransfer', { id: id(f) }, 'Recorded. The client has a receipt by email.', ['/staff/approvals', '/staff/jobs', '/staff/todos']); }
/** Money the processor holds that no job knows: put on a job, or marked as given back after the refund at the processor. */
export async function matchPayment(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  const back = str(f, 'given_back') === '1';
  return act('staff_do', 'payment_match', { intent_id: str(f, 'intent_id'), reference: str(f, 'reference'), given_back: back }, back ? 'Marked as given back.' : 'Matched. The job shows it as paid.', ['/staff/payments', '/staff/jobs', '/staff/todos']);
}
export async function recordPayment(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  return act('staff_do', 'payment_manual', { job_id: str(f, 'job_id'), quote_id: str(f, 'quote_id'), invoice_id: str(f, 'invoice_id'), amount: str(f, 'amount'), method: str(f, 'method'), note: str(f, 'note'), anyway: f.get('anyway') === 'on' }, 'Payment recorded and a receipt emailed.', jobPaths(f));
}
/** A bank email about an e-Transfer (REQ-150): recorded on what it pays, or put aside with a reason. */
export async function settleETransfer(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  const record = str(f, 'do') === 'record';
  return act('staff_do', 'bank_receipt_settle', { id: id(f), do: str(f, 'do'), item: str(f, 'item'), note: str(f, 'note') }, record ? 'Recorded. The client gets a receipt by email.' : 'Put aside. Nothing was recorded.', ['/staff/payments', '/staff/todos', '/staff/jobs']);
}
/** The owner's switch: proven e-Transfers are recorded by themselves, or each one waits for a person. */
export async function switchETransfer(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  const on = str(f, 'on') === 'on';
  return act('staff_do', 'bank_receipt_switch', { on }, on ? 'Proven e-Transfers are recorded by themselves now.' : 'Every e-Transfer waits for a person now.', ['/staff/payments']);
}
/** A typed or matched payment put right: taken back, another amount, or moved to the number it belongs to. No money moves. */
export async function fixPayment(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  return act('staff_do', 'payment_fix', { payment_id: str(f, 'payment_id'), do: str(f, 'do'), amount: str(f, 'amount'), to: str(f, 'to'), reason: str(f, 'reason'), anyway: f.get('anyway') === 'on' }, 'Put right. The client was told by email.', jobPaths(f));
}
export async function declineETransfer(_: ActionState, f: FormData) {
  const s = await staff();
  if (s?.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  return act('staff_do', 'etransfer_declined', { job_id: str(f, 'job_id'), ref: str(f, 'ref'), reason: str(f, 'reason') }, 'The client was told, with what is still to pay.', jobPaths(f));
}
export async function savePromo(_: ActionState, f: FormData) {
  return act('admin_do', 'promo_save', { code: str(f, 'code'), label: str(f, 'label'), percent: str(f, 'percent'), amount: str(f, 'amount'), starts_on: str(f, 'starts_on'), ends_on: str(f, 'ends_on'), max_uses: str(f, 'max_uses'), active: f.get('active') !== 'off' }, 'Code saved.', ['/staff/promos']);
}

export async function saveGreeting(_: ActionState, f: FormData): Promise<ActionState> {
  let p: ReturnType<typeof greetingForm>;
  try { p = greetingForm(f); } catch { return { ok: false, message: 'Fill in each number.' }; }
  return act('admin_do', 'greeting_save', p, 'Saved.', ['/staff/promos']);
}

// ------------------------------------------------------------------ release 4 (0050): fees with evidence, claims, disputes, leads, listings, data checks
export async function addFee(_: ActionState, f: FormData) {
  return act('staff_do', 'job_fee_add', { job_id: str(f, 'job_id'), kind: str(f, 'kind'), amount: str(f, 'amount'), minutes: str(f, 'minutes'), note: str(f, 'note') },
    'Fee added. It is billed once its evidence is attached.', jobPaths(f));
}
export async function removeFee(_: ActionState, f: FormData) { return act('staff_do', 'job_fee_remove', { charge_id: str(f, 'charge_id') }, 'Fee removed.', jobPaths(f)); }
/** The photos went ahead by themselves (/api/uploads/evidence, which asks the door first); this names them and keeps the note. */
export async function attachEvidence(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const target: { claim_id: string } | { charge_id: string } = str(f, 'claim_id') ? { claim_id: str(f, 'claim_id') } : { charge_id: str(f, 'charge_id') };
  return once(f.get('key'), ownerOf.staff(s.id), 'evidence-save', async () => {
    let keys: string[];
    try { keys = await uploadedKeys(ownerOf.staff(s.id), 'evidence', Object.values(target)[0]!, sentIds(f), 8); } catch (e) { if (e instanceof Refusal) return { ok: false, message: e.message }; throw e; }
    return act('staff_do', 'fee_evidence_attach', { ...target, keys, note: str(f, 'note'), all_job_photos: f.get('all_job_photos') === 'on' ? 'true' : '' }, 'Evidence saved.', jobPaths(f));
  });
}
export async function overrideEvidence(_: ActionState, f: FormData) { return act('admin_do', 'fee_evidence_override', { charge_id: str(f, 'charge_id'), reason: str(f, 'reason') }, 'Overridden. The reason is in the audit log.', jobPaths(f)); }
export async function openClaim(_: ActionState, f: FormData) {
  return act('staff_do', 'damage_claim_open', { job_id: str(f, 'job_id'), description: str(f, 'description'), reported_by: str(f, 'reported_by'), amount: str(f, 'amount') }, 'Claim opened. Add its photos, then decide it.', jobPaths(f));
}
export async function decideClaim(_: ActionState, f: FormData) {
  return act('staff_do', 'damage_claim_decide', { id: id(f), liable: str(f, 'liable'), amount: str(f, 'amount'), resolution: str(f, 'resolution'), ...(str(f, 'override_reason') ? { override_reason: str(f, 'override_reason') } : {}) }, 'Claim decided.', jobPaths(f));
}
export async function openDispute(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let r: { id: string };
  try { r = await door<{ id: string }>(s, 'staff_do', 'dispute_case_open', { job_id: str(f, 'job_id'), variant: str(f, 'variant'), reason: str(f, 'reason'), amount: str(f, 'amount'), due: str(f, 'due') }); } catch (e) { return { ok: false, message: showable(e) }; }
  redirect(`/staff/disputes/${r.id}`);
}
export async function setDispute(_: ActionState, f: FormData) {
  return act('staff_do', 'dispute_case_set', { id: id(f), ...(str(f, 'status') ? { status: str(f, 'status') } : {}), ...(f.has('notes') ? { notes: str(f, 'notes') } : {}) }, 'Saved.', ['/staff/disputes', `/staff/disputes/${id(f)}`]);
}
export async function mergeLead(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  let r: { id: string };
  try { r = await door<{ id: string }>(s, 'staff_do', 'lead_merge', { id: id(f), ...(str(f, 'into') ? { into: str(f, 'into') } : {}) }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/staff/leads');
  redirect(`/staff/leads/${r.id}`);
}
export async function referLeadAsSub(_: ActionState, f: FormData) { return act('staff_do', 'lead_refer_sub', { id: id(f) }, 'Sent. They have the application by email with their details filled in.', ['/staff/leads', `/staff/leads/${id(f)}`]); }
export async function draftListing(_: ActionState, f: FormData) {
  return act('staff_do', 'listing_draft', { service: str(f, 'service'), audience: str(f, 'audience'), channel: str(f, 'channel'), area: str(f, 'area') }, 'Draft written. Copy it to the site, then paste the live address here.', ['/staff/listings']);
}
export async function saveListing(_: ActionState, f: FormData) {
  return act('staff_do', 'listing_save', { id: id(f), ...(f.has('title') ? { title: str(f, 'title'), body: String(f.get('body') ?? '').slice(0, 4000) } : {}), ...(str(f, 'status') ? { status: str(f, 'status'), posted_url: str(f, 'posted_url') } : {}) }, 'Saved.', ['/staff/listings', '/staff/todos']);
}
export async function decideSocialPost(_: ActionState, f: FormData) {
  const p = socialDecideInput(f);
  if (!p.ok) return { ok: false, message: p.message };
  const done: Record<string, string> = { save: 'Saved as a draft: approve it again.', regenerate: 'Written again. Read it, then approve it.', approve: 'Approved.', approve_all: 'Every draft is approved.', reject: 'Set aside.', posted: 'Marked as posted.' };
  return act('staff_do', 'social_decide', p.value, done[p.value.do] ?? 'Saved.', ['/staff/social', '/staff/todos']);
}
export async function answerDataCheck(_: ActionState, f: FormData) {
  return act('staff_do', 'data_check_answer', { key: str(f, 'key'), subject_id: str(f, 'subject_id'), answer: str(f, 'answer'), reason: str(f, 'reason') }, 'Saved.', ['/staff/data-checks', '/staff/subcontractors', '/staff/jobs']);
}
export async function remindDataCheck(_: ActionState, f: FormData) {
  const client = str(f, 'subject') === 'client';
  return act('staff_do', 'data_check_remind', { subject_id: str(f, 'subject_id'), subject: client ? 'client' : 'sub' }, client ? 'Reminder sent to the client.' : 'Reminder sent to the company.', ['/staff/data-checks', '/staff/jobs']);
}
export async function confirmWorkChat(_: ActionState, f: FormData) {
  return act('staff_do', 'work_chat_confirm', { grp: str(f, 'grp'), joined: f.get('joined') === 'on', tag_set: f.get('tag_set') === 'on' }, 'Saved. Welcome to the group.', ['/staff/work-chats']);
}
export async function setNoticePref(_: ActionState, f: FormData) { return act('staff_do', 'notice_pref_set', { code: str(f, 'code'), email: str(f, 'email') === 'on' }, 'Saved.', ['/staff/alerts']); }
export async function restoreStaff(_: ActionState, f: FormData) { return act('admin_do', 'staff_restore', { staff_id: str(f, 'staff_id') }, 'Access restored. They were emailed.', ['/admin/staff-access']); }
/** The suspended person's own request (the door is closed to them: the id comes from their signed session). */
export async function askRestore(prev: ActionState, f: FormData): Promise<ActionState> {
  void prev; void f;
  const s = await readSession();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await server('staff_restore_request', { staff_id: s.id, ask: true }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/staff-restore');
  return { ok: true, message: 'Sent. An Admin was told and restores your access.' };
}

export async function disconnectGsc() { return act('admin_do', 'gsc_disconnect', {}, 'Google is disconnected.', ['/staff/seo']); }

/** Email a lead from the site (kit lead-email): the email is made here, never in the browser. */
export async function emailLead(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const me = await door<{ name: string }>(s, 'staff_read', 'whoami');
  return sendLeadEmail({ brand: investorDeps().brand, id, subject: v.subject, body: v.body, from: me.name, send: (p) => door(s, 'staff_do', 'lead_email', p), refusal: (e) => (e instanceof Refusal ? e.message : null) });
}

/** "This is a customer" on an email that was set aside (0236): it goes on as if it had just come in. */
export async function mailCustomer(id: string): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { return { ok: true, url: `/staff/leads/${await passMailOn((p) => door(s, 'staff_do', 'mail_customer', p), id)}` }; } catch (e) { return { ok: false, message: showable(e) }; }
}

/** The email address of a lead who left none, as they said it on the phone. */
export async function addLeadAddress(id: string, email: string): Promise<LeadEmailResult> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  return addLeadEmail({ id, email, save: (p) => door(s, 'staff_do', 'lead_email_add', p), refusal: (e) => (e instanceof Refusal ? e.message : null) });
}

// ------------------------------------------------------------------ booked calls (0257)
export async function callDo(_: ActionState, f: FormData) {
  const back = str(f, 'back'), what = str(f, 'do');
  return act('staff_do', 'meeting', { do: what, id: id(f), lead_id: str(f, 'lead_id'), fleet_id: str(f, 'fleet_id'), at: str(f, 'at'), reason: str(f, 'reason') },
    (r) => callSaid(what, r), ['/staff/schedule', '/staff/todos', ...(/^\/staff\/(leads|subcontractors)\/[0-9a-f-]{36}$/.test(back) ? [back] : [])]);
}
export async function saveCallHours(_: ActionState, f: FormData) {
  return act('admin_do', 'meeting_hours_save', hoursInput((k) => str(f, k), (k) => f.getAll(k).map(String)), hoursSaid, ['/staff/schedule']);
}
