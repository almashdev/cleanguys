'use client';
import { useState } from 'react';
import { dollars } from '@/lib/money';
import { writeInvoice } from '@/server/actions/money';
import { emptyLine, lineCents, totals, type Line } from './lines';
import { OnceForm } from './OnceForm';

const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';
/** An invoice to any person or company. The total is shown while it is written; the database works it out again. */
export function InvoiceWrite({ requestKey, taxBp, dueDay }: { requestKey: string; taxBp: number; dueDay: string }) {
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const set = (i: number, v: Partial<Line>) => setLines((l) => l.map((x, k) => (k === i ? { ...x, ...v } : x)));
  const t = totals(lines, taxBp);
  return (
    <OnceForm action={writeInvoice} requestKey={requestKey} onDone={() => setLines([emptyLine()])} label={t.total > 0 ? `Send the invoice of ${dollars(t.total)}` : 'Send the invoice'}>
      <div className="grid w-full gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Person<input name="name" maxLength={120} autoComplete="off" className={input} /></label>
        <label className="text-sm font-semibold">Company (optional)<input name="company" maxLength={120} autoComplete="off" className={input} /></label>
        <label className="text-sm font-semibold">Email the invoice to<input type="email" name="email" required maxLength={200} autoComplete="off" className={input} /></label>
        <label className="text-sm font-semibold">Address (optional)<input name="address" maxLength={300} autoComplete="off" className={input} /></label>
        <label className="text-sm font-semibold">What it is for<input name="title" required minLength={3} maxLength={160} className={input} /></label>
        <label className="text-sm font-semibold">Due<input type="date" name="due_date" defaultValue={dueDay} className={input} /></label>
      </div>
      <fieldset className="w-full"><legend className="text-sm font-bold">Lines</legend>
        <ol className="mt-2 space-y-4">{lines.map((l, i) => (
          <li key={i} className="grid grid-cols-2 items-end gap-3 border-b border-slate-100 pb-4 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_7rem_6rem]">
            <label className="col-span-2 text-sm font-semibold sm:col-span-1">What<input name="line_label" value={l.label} onChange={(e) => set(i, { label: e.target.value })} maxLength={200} className={input} /></label>
            <label className="text-sm font-semibold">How many<input name="line_quantity" inputMode="decimal" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} maxLength={10} className={input} /></label>
            <label className="text-sm font-semibold">Price each ($)<input name="line_unit" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} maxLength={14} className={input} /></label>
            <label className="text-sm font-semibold">HST<select name="line_taxed" value={l.taxed ? 'yes' : 'no'} onChange={(e) => set(i, { taxed: e.target.value === 'yes' })} className={input}><option value="yes">With HST</option><option value="no">No HST</option></select></label>
            <p className="min-h-11 py-2.5 text-right text-sm font-semibold">{lineCents(l) === null ? '' : dollars(lineCents(l)!)}
              {lines.length > 1 ? <button type="button" onClick={() => setLines((x) => x.filter((_, k) => k !== i))} className="ml-2 min-h-11 min-w-11 font-normal underline" aria-label={`Take line ${i + 1} away`}>Remove</button> : null}</p>
          </li>))}</ol>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <button type="button" disabled={lines.length >= 30} title={lines.length >= 30 ? 'An invoice has up to 30 lines.' : undefined} onClick={() => setLines((x) => [...x, emptyLine()])} className="min-h-11 rounded-md border border-border bg-background px-4 text-sm font-semibold text-foreground">Add a line</button>
          <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-right text-sm" data-testid="invoice-total"><dt>Before tax</dt><dd>{dollars(t.net)}</dd><dt>HST</dt><dd>{dollars(t.tax)}</dd><dt className="font-bold">Total</dt><dd className="font-bold">{dollars(t.total)}</dd></dl>
        </div>
        <p className="mt-2 text-xs text-slate-700">A discount is a line with a minus in front of its price.</p>
      </fieldset>
      <label className="w-full text-sm font-semibold">Note for the client (optional)<textarea name="note" rows={2} maxLength={1000} className={`${input} py-2`} /></label>
    </OnceForm>
  );
}
