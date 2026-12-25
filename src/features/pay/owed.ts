import type { OwedRow } from '@almash/kit/payments/owed';
import { mainButton } from '@/features/client/parts';

// What a client still has to pay: the database's rows with this business's words. The list itself is @almash/kit/payments/OwedList.
/** One row of app.client_owed (0164). */
export interface OwedData { key: string; kind: 'quote' | 'invoice'; title: string; note: string; cents: number; due_on: string | null; overdue: boolean; token: string; job_id: string | null; say: string; origin: string | null; told: boolean; checking: boolean }
export type OwedItem = OwedRow & Pick<OwedData, 'kind' | 'token' | 'job_id'>;
/** The database's rows as the list shows them. With cards off (cardsOff) a row says how to pay by e-Transfer instead of a button; money that
 *  is on its way says so, and nobody is asked to pay it twice. */
export function owedOf(data: readonly OwedData[], o: { cardsOff: boolean; email: string; money: (cents: number) => string }): OwedItem[] {
  return data.map((d) => {
    const page = `${d.origin ?? ''}/${d.kind === 'quote' ? 'q' : 'invoice'}/${d.token}`;
    const how = d.checking ? 'Your card payment is being checked. Please do not pay again: we email you when it is done.'
      : d.told ? 'You told us the e-Transfer is sent. We check the bank and email you a receipt.'
      : o.cardsOff ? (o.email ? `Send ${o.money(d.cents)} by Interac e-Transfer to ${o.email} with the message ${d.say}.` : `Reply to our email with ${d.say} and we send you a way to pay.`) : null;
    return { key: d.key, kind: d.kind, token: d.token, job_id: d.job_id, title: d.title, note: d.note, cents: d.cents, currency: 'cad', dueOn: d.due_on, overdue: d.overdue, href: page, how };
  });
}

/** The list in this site's looks. */
export const OWED_LOOK = {
  box: 'rounded-xl border border-amber-300 bg-amber-50 p-5', head: 'flex flex-wrap items-baseline justify-between gap-x-4', title: 'text-base font-bold text-slate-900', total: 'text-base text-slate-900',
  list: 'mt-3 divide-y divide-amber-200', row: 'flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0', text: 'min-w-0 text-sm text-slate-900', name: 'text-base font-bold', overdue: 'font-semibold text-red-800',
  how: 'mt-1 max-w-prose', pay: `${mainButton} max-sm:w-full`
};
