'use client';
import { useState } from 'react';
import { BankReceipts, type BankReceiptData } from '@almash/kit/payments/BankReceipts';
import { dollars } from '@/lib/money';
import { when } from '@/features/staff/ui';
import { settleETransfer, switchETransfer, type ActionState } from '@/server/actions/staff';

const btn = 'inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold';
const LOOK = {
  box: 'text-sm', bar: 'flex flex-wrap items-center justify-between gap-3 text-sm text-slate-700', list: 'mt-3 divide-y divide-slate-100 text-sm', row: 'space-y-2 py-3', title: 'font-semibold', note: 'text-sm text-slate-700', warn: 'text-sm font-semibold text-amber-900',
  form: 'mt-2 flex flex-wrap items-end gap-3', field: 'mt-1 block min-h-11 w-64 max-w-full rounded-md border border-slate-300 bg-white px-3', main: `${btn} bg-primary text-primary-foreground`, plain: `${btn} border border-border bg-background text-foreground`
};
/** The e-Transfers the bank told us about: what waits for a person with the likely job chosen, and the owner's switch. The screen is the kit's. */
export function BankBox({ data }: { data: BankReceiptData }) {
  const [said, setSaid] = useState<ActionState>({ ok: true, message: '' });
  const run = (action: (s: ActionState, f: FormData) => Promise<ActionState>) => async (f: FormData) => setSaid(await action(said, f));
  // a deposit of a quote has no page of its own for Finance: it is settled here, so there is nothing to open
  const here = { ...data, waiting: data.waiting.map((r) => (r.url === '/staff/payments' ? { ...r, url: null } : r)) };
  return (
    <>
      <BankReceipts data={here} money={dollars} time={when} settle={run(settleETransfer)} setSwitch={run(switchETransfer)} look={LOOK} />
      {said.message ? <p role={said.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${said.ok ? 'text-emerald-800' : 'text-red-800'}`}>{said.message}</p> : null}
    </>
  );
}
