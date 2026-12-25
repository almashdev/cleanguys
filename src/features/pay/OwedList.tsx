import type { ReactNode } from 'react';
import Link from 'next/link';
import { mainButton } from '@/features/client/parts';
import { dollars, longDay } from '@/lib/money';
import { owedRows, owedTotal, type OwedRow } from './owed';

// Still to pay: every open amount with its own Pay button, and the total on top when there are two or more. The amount is the
// database's; pressing Pay works it out again.
export function OwedList<T extends OwedRow>({ rows, renderPay, title = 'Still to pay' }: { rows: readonly T[]; renderPay?: (row: T) => ReactNode; title?: string }) {
  const open = owedRows(rows);
  if (!open.length) return null;
  return (
    <section aria-labelledby="owed" className="rounded-xl border border-amber-300 bg-amber-50 p-5" data-testid="to-pay">
      <h2 id="owed" className="text-base font-bold text-slate-900">{title}{open.length > 1 ? <>: <span data-testid="owed-total">{dollars(owedTotal(open))}</span></> : null}</h2>
      <ul className="mt-3 divide-y divide-amber-200">{open.map((r) => (
        <li key={r.key} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" data-testid="owed-row">
          <div className="min-w-0 text-sm text-slate-900">
            <p><span className="text-lg font-bold">{dollars(r.cents)}</span> <span className="font-semibold">{r.how && r.href ? <Link href={r.href} className="inline-flex min-h-11 items-center text-teal-800 underline">{r.title}</Link> : r.title}</span></p>
            {r.note ? <p>{r.note}</p> : null}
            {r.dueOn ? <p className={r.overdue ? 'font-semibold text-red-800' : undefined}>{r.overdue ? `Overdue since ${longDay(r.dueOn)}` : `Due ${longDay(r.dueOn)}`}</p> : null}
            {r.how ? <p className="mt-1 max-w-prose">{r.how}</p> : null}
          </div>
          {r.how ? null : r.href ? <Link href={r.href} className={`${mainButton} max-sm:w-full`}>Pay {dollars(r.cents)}</Link> : <div className="max-sm:w-full max-sm:[&_button]:w-full">{renderPay?.(r)}</div>}
        </li>))}</ul>
    </section>
  );
}
