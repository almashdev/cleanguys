// What a client still has to pay, one row for each open amount. The same shape as @almash/kit/payments/owed: when the kit has it,
// this file and OwedList.tsx go and the imports change.
export interface OwedRow { key: string; title: string; note?: string; cents: number; currency?: string; dueOn?: string | null; overdue?: boolean; href?: string | null; how?: string | null }
export const owedRows = <T extends OwedRow>(rows: readonly T[]): T[] => rows.filter((r) => r.cents > 0);
export const owedTotal = (rows: readonly OwedRow[]): number => owedRows(rows).reduce((n, r) => n + r.cents, 0);

/** One row of app.client_owed (0159). */
export interface OwedData { key: string; kind: 'quote' | 'invoice' | 'job'; title: string; note: string; cents: number; due_on: string | null; overdue: boolean; token: string | null; job_id: string | null; say: string; origin: string | null; told: boolean; checking: boolean }
export type OwedItem = OwedRow & Pick<OwedData, 'kind' | 'token' | 'job_id'>;
/** The database's rows as the list shows them. With cards off (cardsOff) a row says how to pay by e-Transfer instead of a button; money that
 *  is on its way says so, and nobody is asked to pay it twice. */
export function owedOf(data: readonly OwedData[], o: { cardsOff: boolean; email: string; money: (cents: number) => string }): OwedItem[] {
  return data.map((d) => {
    const page = d.token ? `${d.origin ?? ''}/${d.kind === 'quote' ? 'q' : 'invoice'}/${d.token}` : d.job_id && o.cardsOff ? `/account/jobs/${d.job_id}` : null;
    const how = d.checking ? 'Your card payment is being checked. Please do not pay again: we email you when it is done.'
      : d.told ? 'You told us the e-Transfer is sent. We check the bank and email you a receipt.'
      : o.cardsOff ? (o.email ? `Send ${o.money(d.cents)} by Interac e-Transfer to ${o.email} with the message ${d.say}.` : `Reply to our email with ${d.say} and we send you a way to pay.`) : null;
    return { key: d.key, kind: d.kind, token: d.token, job_id: d.job_id, title: d.title, note: d.note, cents: d.cents, currency: 'cad', dueOn: d.due_on, overdue: d.overdue, href: page, how };
  });
}
