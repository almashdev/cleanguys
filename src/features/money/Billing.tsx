import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, Pill, when } from '@/features/staff/ui';
import { dollars, longDay } from '@/lib/money';
import { saveBilling, setBilling, staffCardOff } from '@/server/actions/money';

interface Plan { id: string; bill: 'visit' | 'month'; month_day: number | null; due_days: number | null; auto_charge: boolean; status: string; next_on: string | null; starts_on: string; waiting: { n: number; cents: number }; held: number;
  card: { id: string; brand: string | null; last4: string | null; given_at: string } | null;
  invoices: Array<{ id: string; number: string; job_id: string | null; status: string; amount_cents: number; due_date: string | null; token: string; card: { status: string; next_try_at: string | null; error: string | null } | null }> }
interface Series { id: string; number: string; job_id: string; client: string | null; email: string; service: string; every_weeks: number; status: string; next_visit: string; total_cents: number; billing: Plan | null }
export interface BillingData { on: boolean; card_on: boolean; due_days: number; series: Series[] }
const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const every = (n: number) => (n === 1 ? 'every week' : `every ${n} weeks`);
const Form = ({ s, d }: { s: Series; d: BillingData }) => (
  <ActionForm action={saveBilling} label={s.billing && s.billing.status !== 'ended' ? 'Save the change' : 'Start the billing'} tone={s.billing ? 'quiet' : 'primary'} hidden={{ series_id: s.id }}>
    <label className="font-semibold">Invoice<select name="bill" defaultValue={s.billing?.bill ?? 'visit'} className={input}><option value="visit">After each visit</option><option value="month">Once a month, all visits together</option></select></label>
    <label className="font-semibold">Day of the month (1 to 28)<input name="month_day" inputMode="numeric" defaultValue={s.billing?.month_day ?? 1} className={`${input} w-20`} /></label>
    <label className="font-semibold">Days to pay<input name="due_days" inputMode="numeric" defaultValue={s.billing?.due_days ?? d.due_days} className={`${input} w-20`} /></label>
    <label className="font-semibold">Saved card<select name="auto_charge" defaultValue={s.billing?.auto_charge ? 'yes' : 'no'} className={input}><option value="no">The client pays each invoice</option><option value="yes">Offer to save a card</option></select></label>
  </ActionForm>);
/** One billing schedule beside each set of repeat visits. Nothing is made or charged by itself until an Admin turns it on. */
export function Billing({ data, on, admin }: { data: BillingData; on?: string; admin: boolean }) {
  return (
    <div className="space-y-6">
      <p role="status" className="rounded-md border border-slate-200 bg-white p-4 text-sm" data-testid="billing-switches">{data.on ? 'Invoices of these schedules are made on their day by themselves.' : 'Billing by itself is off: no invoice is made from a schedule yet.'} {data.card_on ? 'A saved card is charged on the due day, only with the client\'s own yes.' : 'Charging a saved card is off, and clients are not asked to save one.'} {admin ? <Link href="/admin/settings" className="font-semibold underline">Open Settings</Link> : 'An Admin changes this in Settings.'}</p>
      {data.series.length === 0 ? <Empty>No client has repeat visits yet. Dispatch starts them on a job with Repeat this job.</Empty> : data.series.map((s) => {
        const b = s.billing;
        return (
          <Card key={s.id} title={`${s.client ?? s.email}: ${s.service}, ${every(s.every_weeks)}`} action={<Pill value={b ? b.status : 'no billing'} />}>
            <div className="space-y-4 text-sm" id={s.id} data-testid="billing-series">
              <p>{s.number} · {dollars(s.total_cents)} a visit with HST · {s.status === 'active' ? `next visit ${longDay(s.next_visit)}` : `visits ${s.status}`} · <Link className="underline" href={`/staff/jobs/${s.job_id}`}>first job</Link></p>
              {b ? <>
                <p>{b.bill === 'month' ? `One invoice a month on day ${b.month_day}${b.status === 'active' && b.next_on ? `, next ${longDay(b.next_on)}` : ''}.` : 'An invoice after each visit is done.'} {b.waiting.n ? `${b.waiting.n} done ${b.waiting.n === 1 ? 'visit waits' : 'visits wait'} for the next invoice: ${dollars(b.waiting.cents)}.` : ''}{b.held ? ` ${b.held} held back while a problem is open.` : ''}</p>
                <p>{b.card ? `Saved card: ${b.card.brand ?? 'card'} ending ${b.card.last4 ?? ''}, agreed ${when(b.card.given_at)}.` : b.auto_charge ? 'No saved card. The client can save one when they pay an invoice.' : 'The client pays each invoice.'}</p>
                {b.invoices.length ? <ul className="space-y-1">{b.invoices.map((i) => <li key={i.id}><a className="whitespace-nowrap underline" href={`/invoice/${i.token}`}>{i.number}</a> · {dollars(i.amount_cents)} · <Pill value={i.status === 'void' ? 'cancelled' : i.status} />{i.due_date && !['paid', 'void'].includes(i.status) ? ` · due ${longDay(i.due_date)}` : ''}{i.card?.error ? ` · card: ${i.card.error}` : ''}{i.card?.next_try_at && i.card.status === 'open' ? ` · tried again ${when(i.card.next_try_at)}` : ''}</li>)}</ul> : null}
                {b.status === 'ended' ? s.status === 'ended' ? null : <Form s={s} d={data} /> : <details open={on === s.id}><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">Change, pause or end</summary><div className="space-y-4 pt-2"><Form s={s} d={data} /><div className="flex flex-wrap gap-3">
                  {b.status === 'active' ? <ActionForm action={setBilling} label="Pause" tone="quiet" hidden={{ id: b.id, status: 'paused' }} /> : <ActionForm action={setBilling} label="Start again" tone="quiet" hidden={{ id: b.id, status: 'active' }} />}
                  <ActionForm action={setBilling} label="End the billing" tone="quiet" hidden={{ id: b.id, status: 'ended' }} />
                  {b.card ? <ActionForm action={staffCardOff} label="Take the card off" tone="quiet" hidden={{ id: b.card.id }} /> : null}</div></div></details>}
              </> : <Form s={s} d={data} />}
            </div>
          </Card>);
      })}
    </div>
  );
}
