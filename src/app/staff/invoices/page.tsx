import Link from 'next/link';
import { addDays } from '@/features/money/days';
import { InvoiceWrite } from '@/features/money/InvoiceWrite';
import { Billing, type BillingData } from '@/features/money/Billing';
import { ActionForm } from '@/features/staff/ActionForm';
import { Anyway, PaidHow } from '@/features/staff/pay-fields';
import { PutRight } from '@/features/staff/PutRight';
import { Card, Empty, PageTitle, Pill, Refused, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { isoDay } from '@almash/kit/time';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { refundInvoice, remindInvoice, voidInvoice } from '@/server/actions/money';
import { recordPayment } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Inv { id: string; number: string; kind: string; status: string; title: string | null; name: string | null; company: string | null; email: string; address: string | null; note: string | null; net_cents: number | null; tax_cents: number | null; amount_cents: number; left_cents: number;
  due_date: string | null; paid_at: string | null; created_at: string; token: string; void_reason: string | null; made_by: string | null; reminded_at: string | null; can_void: boolean;
  lines: Array<{ label: string; quantity: number; unit_cents: number; total_cents: number; taxed: boolean }>;
  payments: Array<{ id: string; method: string; kind: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; created_at: string; error: string | null; from_bank: boolean; can_fix: boolean; refund_left_cents: number }> }
interface Data { tax_bp: number; due_days: number; reminders_on: boolean; invoices: Inv[] }
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const more = 'inline-flex min-h-11 cursor-pointer items-center font-semibold underline';
const WORD: Record<string, string> = { void: 'cancelled', overdue: 'past due' };

/** Invoices that are not one job's: written to any person or company, or made for a month of repeat visits. */
export default async function Invoices({ searchParams }: { searchParams: Promise<{ view?: string; on?: string }> }) {
  const me = await requireStaff('/staff/invoices');
  const sp = await searchParams, repeat = sp.view === 'repeat';
  let d: Data | null = null, b: BillingData | null = null;
  try { if (repeat) b = await door<BillingData>(me, 'staff_read', 'billing'); else d = await door<Data>(me, 'staff_read', 'invoices_any'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const tab = (on: boolean) => `inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${on ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800'}`;
  return (
    <>
      <PageTitle title="Invoices" sub="Write one to any person or company, and bill repeat visits. The invoice of a single job is made on the job." />
      <nav aria-label="Invoices" className="mb-4 flex flex-wrap gap-2"><Link href="/staff/invoices" aria-current={repeat ? undefined : 'page'} className={tab(!repeat)}>Invoices</Link><Link href="/staff/invoices?view=repeat" aria-current={repeat ? 'page' : undefined} className={tab(repeat)}>Repeat billing</Link></nav>
      {b ? <Billing data={b} on={sp.on} admin={me.role === 'admin'} /> : null}
      {d ? <div className="space-y-6">
        <Card title="Write an invoice"><InvoiceWrite requestKey={crypto.randomUUID()} taxBp={d.tax_bp} dueDay={addDays(isoDay(new Date()), d.due_days)} /></Card>
        <Card title={`${d.invoices.length} ${d.invoices.length === 1 ? 'invoice' : 'invoices'}`}>
          <p className="mb-3 text-sm text-slate-700">{d.reminders_on ? 'A past due invoice gets a reminder by email by itself.' : 'Reminders by themselves are off. Send one with the button, or ask an Admin to turn them on in Settings.'}</p>
          {d.invoices.length ? <Listed id="invoices-any" order="newest" filters={['Status']} by={d.invoices.map((i) => ({ Invoice: i.number, For: i.company ?? i.name ?? i.email, Made: when(i.created_at), Status: WORD[i.status] ?? i.status }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="invoices-any">{d.invoices.map((i) => {
            const open = !['paid', 'void'].includes(i.status), refundable = i.payments.filter((p) => p.refund_left_cents > 0);
            return (
              <li key={i.id} id={i.id} className="space-y-1 py-4">
                <p className="flex flex-wrap items-center gap-2"><span className="whitespace-nowrap font-semibold">{i.number}</span><span className="font-semibold">{dollars(i.amount_cents)}</span><Pill value={WORD[i.status] ?? i.status} />{i.kind === 'repeat' ? <Pill value="repeat visits" /> : null}</p>
                <p className="break-words text-slate-700">{[i.name, i.company, i.email].filter(Boolean).join(', ')}. {i.title}. {i.paid_at ? `Paid ${when(i.paid_at)}` : i.status === 'void' ? `Cancelled: ${i.void_reason ?? 'no reason'}` : `Due ${longDay(i.due_date)}${i.left_cents < i.amount_cents ? `, ${dollars(i.left_cents)} left` : ''}`}{i.reminded_at ? `. Reminded ${when(i.reminded_at)}` : ''}</p>
                <details open={sp.on === i.id}><summary className={more}>Open {i.number}</summary>
                  <div className="space-y-4 pt-2">
                    <ul className="space-y-1">{i.lines.map((l, n) => <li key={n} className="flex justify-between gap-4"><span>{l.label}{l.quantity === 1 ? '' : `, ${l.quantity} x ${dollars(l.unit_cents)}`}{l.taxed ? '' : ' (no HST)'}</span><span className="whitespace-nowrap">{dollars(l.total_cents)}</span></li>)}
                      {i.net_cents === null ? null : <li className="flex justify-between gap-4 border-t border-slate-100 pt-1"><span>Before tax {dollars(i.net_cents)}, HST {dollars(i.tax_cents)}</span><span className="whitespace-nowrap font-semibold">{dollars(i.amount_cents)}</span></li>}</ul>
                    {i.note ? <p>Note: {i.note}</p> : null}
                    <p className="flex flex-wrap gap-x-5"><a className={more} href={`/invoice/${i.token}`}>Client page and pay link</a><a className={more} href={`/invoice/${i.token}/pdf`}>PDF</a>{i.made_by ? <span className="inline-flex min-h-11 items-center">Made by {i.made_by}</span> : null}</p>
                    {i.payments.length ? <ul className="space-y-2">{i.payments.map((p) => <li key={p.id}>{when(p.created_at)} · {dollars(p.amount_cents)} · {p.kind === 'manual' ? p.method.replace(/_/g, ' ') : p.card ?? 'card'} · <Pill value={p.status === 'succeeded' ? 'paid' : p.status} />{p.refunded_cents ? ` · refunded ${dollars(p.refunded_cents)}` : ''}{p.error ? ` · ${p.error}` : ''}{p.can_fix ? <PutRight p={p} /> : null}</li>)}</ul> : null}
                    {open ? <ActionForm action={recordPayment} label="Record the payment" tone="quiet" hidden={{ invoice_id: i.id }}>
                      <label className="font-semibold">Received ($)<input name="amount" inputMode="decimal" required defaultValue={(i.left_cents / 100).toFixed(2)} className={`${input} w-28`} /></label><PaidHow className={input} />
                      <label className="font-semibold">Note<input name="note" maxLength={200} className={`${input} w-48`} /></label><Anyway />
                    </ActionForm> : null}
                    {refundable.length ? <ActionForm action={refundInvoice} label="Refund" tone="quiet" hidden={{ invoice_id: i.id }}>
                      <label className="font-semibold">Payment<select name="payment_id" className={input}>{refundable.map((p) => <option key={p.id} value={p.id}>{p.card ?? 'Gift card'}, {dollars(p.refund_left_cents)} left</option>)}</select></label>
                      <label className="font-semibold">Amount ($)<input name="amount" inputMode="decimal" required className={`${input} w-28`} /></label><label className="font-semibold">Why<input name="reason" required maxLength={300} className={`${input} w-56`} /></label>
                    </ActionForm> : null}
                    {open ? <ActionForm action={remindInvoice} label="Send a reminder" tone="quiet" hidden={{ id: i.id }} /> : null}
                    {i.can_void ? <ActionForm action={voidInvoice} label="Cancel the invoice" tone="quiet" hidden={{ id: i.id }}><label className="font-semibold">Why (the client reads it)<input name="reason" required minLength={3} maxLength={300} className={`${input} w-64`} /></label></ActionForm> : null}
                  </div></details>
              </li>);
          })}</ul></Listed> : <Empty>No invoice yet. Write the first one above.</Empty>}
        </Card></div> : null}
    </>
  );
}
