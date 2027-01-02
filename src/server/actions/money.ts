'use server';
import { revalidatePath } from 'next/cache';
import { linesOf } from '@/features/money/lines';
import { door, showable } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { dollars } from '@/lib/money';
import { sendRefund } from '@/server/refund';
import { dropReceipt, storeReceipt, type StoredReceipt } from '@/server/receipts';
import { staff } from '@/server/session';
import type { ActionState } from './staff';

// Invoices to anyone, billing of repeat visits, the monthly statements of crew companies, and expenses with their receipts.
// The database checks the person, the role and every rule; this file passes the form along.
const str = (f: FormData, k: string) => String(f.get(k) ?? '');
async function go(name: DoorNames['staff_do'], p: Record<string, unknown>, paths: string[], done: string | ((r: Record<string, unknown>) => string), money = true): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (money && s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  try {
    const r = await door<Record<string, unknown>>(s, 'staff_do', name, p);
    for (const path of paths) revalidatePath(path);
    if (r?.ok === false && typeof r.message === 'string') return { ok: false, message: r.message };
    return { ok: true, message: typeof done === 'string' ? done : done(r) };
  } catch (e) { return { ok: false, message: showable(e) }; }
}
const INVOICES = ['/staff/invoices', '/staff/payments', '/staff/approvals', '/admin/invoices'];

export async function writeInvoice(_: ActionState, f: FormData) {
  return go('invoice_write', { request_key: str(f, 'request_key'), name: str(f, 'name'), company: str(f, 'company'), email: str(f, 'email'), address: str(f, 'address'), title: str(f, 'title'), due_date: str(f, 'due_date'), note: str(f, 'note'), lines: linesOf(f) }, INVOICES,
    (r) => (r.again ? `Invoice ${String(r.number)} was sent already.` : `Invoice ${String(r.number)} of ${dollars(Number(r.amount_cents))} is made. The email with its pay link leaves within a minute.`));
}
export async function voidInvoice(_: ActionState, f: FormData) { return go('invoice_void', { id: str(f, 'id'), reason: str(f, 'reason') }, INVOICES, 'Cancelled. The client is told by email.'); }
export async function remindInvoice(_: ActionState, f: FormData) { return go('invoice_remind', { id: str(f, 'id') }, INVOICES, 'The reminder is on its way by email.'); }
export async function refundInvoice(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  if (s.grace) return { ok: false, message: 'Money actions wait until the sign-in service answers again.' };
  let r: Record<string, unknown>;
  try { r = await door<Record<string, unknown>>(s, 'staff_do', 'refund_ask', { invoice_id: str(f, 'invoice_id'), payment_id: str(f, 'payment_id'), amount: str(f, 'amount'), reason: str(f, 'reason') }); } catch (e) { return { ok: false, message: showable(e) }; }
  const out = r.ready === true ? await sendRefund(r) : { ok: true, message: r.returned ? 'The money is back on the gift card. The client gets an email.' : 'Refund asked. It waits for an Admin who did not ask for it.' };
  for (const path of INVOICES) revalidatePath(path);
  return out;
}

// ------------------------------------------------------------------ billing of repeat visits
export async function saveBilling(_: ActionState, f: FormData) {
  return go('billing_save', { series_id: str(f, 'series_id'), bill: str(f, 'bill'), month_day: str(f, 'month_day'), due_days: str(f, 'due_days'), auto_charge: str(f, 'auto_charge') === 'yes' }, INVOICES, 'Saved.');
}
export async function setBilling(_: ActionState, f: FormData) {
  const status = str(f, 'status');
  return go('billing_set', { id: str(f, 'id'), status }, INVOICES, status === 'paused' ? 'Paused. No invoice is made by itself until you start it again.' : status === 'ended' ? 'Ended. Visits that are not on an invoice yet are invoiced by hand.' : 'Started.');
}
export async function staffCardOff(_: ActionState, f: FormData) { return go('card_off', { id: str(f, 'id') }, INVOICES, 'The card is off. The client is told by email.'); }

// ------------------------------------------------------------------ the monthly statement of a crew company
export async function redoStatement(_: ActionState, f: FormData) { return go('statement_redo', { id: str(f, 'id') }, ['/staff/statements'], 'Worked out again.'); }
export async function approveStatement(_: ActionState, f: FormData) { return go('statement_approve', { id: str(f, 'id'), closing_cents: Number(str(f, 'closing_cents')), note: str(f, 'note') }, ['/staff/statements'], 'Approved. The company sees it in its portal and gets the email.'); }

// ------------------------------------------------------------------ expenses and receipts
const EXPENSES = ['/staff/expenses', '/staff/accounting', '/staff/todos'];
/** The file first, then the row; a refusal leaves no file behind. */
async function withReceipt(f: FormData, needed: boolean, save: (r: StoredReceipt | Record<string, never>) => Promise<ActionState>): Promise<ActionState> {
  const file = f.get('receipt');
  if (!(file instanceof File) || file.size === 0) return needed ? { ok: false, message: 'Add a picture or PDF of the receipt.' } : save({});
  if (!(await staff())) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const r = await storeReceipt(file);
  if (!r.ok) return r;
  const out = await save(r.receipt);
  if (!out.ok) await dropReceipt(r.receipt.receipt_key);
  return out;
}
const expense = (f: FormData) => ({ request_key: str(f, 'request_key'), spent_on: str(f, 'spent_on'), vendor: str(f, 'vendor'), amount: str(f, 'amount'), tax: str(f, 'tax'), memo: str(f, 'memo') });
export async function sendExpense(_: ActionState, f: FormData) {
  return withReceipt(f, true, (r) => go('expense_send', { ...expense(f), paid_from: str(f, 'paid_from'), ...r }, EXPENSES, (x) => (x.again ? 'This expense was sent already.' : 'Sent. Finance books it, and you hear it here.')));
}
/** Finance types one in: booked at once, except from their own pocket (another person books it). "Who paid" is an account of CleanGuys, or staff:<id> for a person's own money. */
export async function addExpense(_: ActionState, f: FormData) {
  const by = str(f, 'paid_from');
  return withReceipt(f, false, (r) => go('expense_add', { ...expense(f), account: str(f, 'account'), repeats: str(f, 'repeats'), ...(by.startsWith('staff:') ? { paid_from: '2230', paid_by: by.slice(6) } : { paid_from: by }), ...r }, EXPENSES, (x) => (x.waits ? 'Sent. It is your own money, so another person books it.' : x.again ? 'This expense is in the books already.' : 'Expense recorded in the books.')));
}
export async function addReceipt(_: ActionState, f: FormData) {
  return withReceipt(f, true, (r) => go('expense_receipt', { id: str(f, 'id'), ...r }, EXPENSES, 'Receipt saved.'));
}
export async function decideExpense(_: ActionState, f: FormData) {
  const d = str(f, 'do');
  return go('expense_decide', { id: str(f, 'id'), do: d, account: str(f, 'account'), tax: str(f, 'tax'), answer: str(f, 'answer') }, EXPENSES, d === 'book' ? 'Booked. The person who sent it is told.' : 'Declined. The person who sent it is told.');
}
export async function reimburseExpense(_: ActionState, f: FormData) {
  return go('expense_reimburse', { id: str(f, 'id'), do: str(f, 'do'), from: str(f, 'from'), on: str(f, 'on') }, EXPENSES, str(f, 'do') === 'undo' ? 'Undone. It is owed again.' : 'Recorded as paid back. The person is told.');
}
