import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { addCharge, addJobNote, recordTip, answerChange, askRefund, cancelJobStaff, makeInvoice, recordPayment, repeatJob, scheduleJob, setSeries } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { JobSubs } from '@/features/subs/JobSubs';

interface Pay { id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; note: string | null; created_at: string }
interface Job {
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; preferred_date: string | null; notes: string | null;
  cancelled_by: string | null; cancel_reason: string | null; alt_contact: { name: string; phone: string | null } | null; start: string | null; end: string | null; fleet_id: string | null; site: boolean; crews: Array<{ id: string; name: string }>; client: { name: string | null; email: string; phone: string | null } | null; crew: string | null;
  quote: { id: string; number: string; signed_at: string | null; deposit_cents: number; deposit_paid_at: string | null; booked_by: string | null; book_reason: string | null } | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>;
  changes: Array<{ id: string; kind: string; new_date: string | null; hours: number | null; note: string | null; status: string; answer: string | null; created_at: string }>;
  todos: Array<{ id: string; title: string; done_at: string | null }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; payments: Pay[]; charges: Array<{ id: string; label: string; amount_cents: number; tax_cents: number; invoiced: boolean }>;
    invoices: Array<{ id: string; number: string; amount_cents: number; status: string; due_date: string | null; token: string }>; refunds: Array<{ id: string; amount_cents: number; reason: string; status: string; asked_by: string; error: string | null }> };
  cancel: { fee_cents: number; refund_cents: number; paid_cents: number }; refund_limit_cents: number; manual_limit_cents: number | null;
  clash: string | null; free: Array<{ id: string; name: string; why: string | null; next: { date: string; start: string } | null }> | null;
  notes_crew: Array<{ body: string; at: string; by: string | null; crew: boolean }>; clock: Array<{ in: string; out: string | null; minutes: number | null; at_in: boolean; at_out: boolean }>;
  series: { id: string; number: string; every_weeks: number; next_on: string; until_on: string | null; status: string } | null;
  tips: Array<{ id: string; number: string; amount_cents: number; source: string; paid_at: string; shares: Array<{ kind: string; who: string; cents: number }> }>;
}
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/jobs');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let j: Job | null = null;
  try { j = await door<Job | null>(me, 'staff_read', 'job', { id }); } catch (e) { if (e instanceof Refusal) return <Empty>{e.message}</Empty>; throw e; }
  if (!j) notFound();
  const can = (...roles: string[]) => me.role === 'admin' || roles.includes(me.role);
  const open = !['cancelled', 'paid'].includes(j.status);
  const cards = j.money.payments.filter((p) => p.kind === 'charge' && p.status === 'succeeded' && p.captured_cents > p.refunded_cents);
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/staff/jobs" className="text-teal-800 underline">Jobs</Link> / {j.job_number}</p>
      <PageTitle title={`Job ${j.job_number}`} sub={`${j.client?.name ?? 'Client'} · ${j.service} · ${[j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ') || 'No address'}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Booking" action={<Pill value={j.status} />}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-700">Date</dt><dd className="font-semibold">{j.date ? longDay(j.date) : j.preferred_date ? `Not set (client asks for ${longDay(j.preferred_date)})` : 'Not set'}</dd></div>
              <div><dt className="text-slate-700">Crew</dt><dd className="font-semibold">{j.crew ?? 'Not assigned'}</dd></div>
              <div><dt className="text-slate-700">Quote</dt><dd className="font-semibold">{j.quote ? (can('sales') ? <Link className="underline" href={`/staff/quotes/${j.quote.id}`}>{j.quote.number}</Link> : j.quote.number) : 'None'}</dd></div>
              <div><dt className="text-slate-700">Agreement</dt><dd className="font-semibold">{j.quote?.signed_at ? `Signed ${when(j.quote.signed_at)}` : j.quote?.booked_by ? `Booked by ${j.quote.booked_by}: ${j.quote.book_reason}` : 'Not signed'}</dd></div>
            </dl>
            {['requested', 'quote_accepted', 'scheduled', 'assigned'].includes(j.status) && can('dispatch') ? (
              <div className="mt-4"><ActionForm action={scheduleJob} label={j.date ? 'Save the new schedule' : 'Schedule the job'} hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Crew<select name="fleet_id" defaultValue={j.fleet_id ?? ''} className={input}><option value="">Choose a crew</option>{j.crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className="text-sm font-semibold">Date<input type="date" name="date" defaultValue={j.date ?? j.preferred_date ?? ''} className={input} /></label>
                <label className="text-sm font-semibold">Arrives from<input type="time" name="start" defaultValue={j.start?.slice(0, 5) ?? ''} className={input} /></label>
                <label className="text-sm font-semibold">Until<input type="time" name="end" defaultValue={j.end?.slice(0, 5) ?? ''} className={input} /></label>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="force" className="h-5 w-5" />Book anyway</label>
              </ActionForm><p className="mt-2 text-xs text-slate-700">The client is emailed the crew and the window, gets a reminder the evening before, and the To-do closes itself. A crew that is not free is refused unless you tick Book anyway; a clash alerts Dispatch.</p></div>
            ) : null}
            {j.clash ? <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-900">Calendar clash: {j.clash}</p> : null}
            {j.free?.length && can('dispatch', 'sales') ? (
              <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Who is free <span className="font-normal">({j.free.filter((c) => !c.why).length} of {j.free.length} free)</span></summary>
                <ul className="mt-2 space-y-1" data-testid="who-is-free">{j.free.map((c) => <li key={c.id}><span className="font-semibold">{c.name}</span>: {c.why ? `${c.why}${c.next ? `; next free ${longDay(c.next.date)} at ${c.next.start}` : ''}` : 'free'}</li>)}</ul></details>
            ) : null}
            {j.cancel_reason ? <p className="mt-3 text-sm">Cancelled by {j.cancelled_by}: {j.cancel_reason}</p> : null}
            <ul className="mt-3 space-y-1 text-sm">{j.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{dollars(l.total_cents)}</span></li>)}</ul>
          </Card>
          <JobSubs me={me} job={{ id: j.id, status: j.status, fleet_id: j.fleet_id, crew: j.crew, site: j.site }} />
          <Card title="Change requests">
            {j.changes.length === 0 ? <Empty>The client has not asked for a change.</Empty> : (
              <ul className="space-y-4">{j.changes.map((c) => (
                <li key={c.id} className="text-sm">
                  <p><span className="font-semibold">{c.kind === 'reschedule' ? `New date: ${longDay(c.new_date)}` : `${c.hours} added hours`}</span> · {when(c.created_at)} · <Pill value={c.status} /></p>
                  {c.note ? <p className="text-slate-700">{c.note}</p> : null}{c.answer ? <p className="text-slate-700">Answer: {c.answer}</p> : null}
                  {c.status === 'waiting' && can('dispatch') ? (
                    <div className="mt-2"><ActionForm action={answerChange} label="Send the answer" hidden={{ id: c.id, job_id: j.id }}>
                      <label className="text-sm font-semibold">Answer<select name="answer" className={input}><option value="approve">Approve</option><option value="decline">Decline</option></select></label>
                      <label className="text-sm font-semibold">Note for the client (needed to decline)<input name="note" maxLength={500} className={`${input} w-72 max-w-full`} /></label>
                    </ActionForm></div>) : null}
                </li>))}</ul>
            )}
          </Card>
          <Card title="Money">
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-700">Total with HST</dt><dd className="font-semibold">{dollars(j.money.total_cents)}</dd></div>
              <div><dt className="text-slate-700">Paid</dt><dd className="font-semibold">{dollars(j.money.paid_cents)}</dd></div>
              <div><dt className="text-slate-700">Left to pay</dt><dd className="font-semibold">{dollars(j.money.balance_cents)}</dd></div>
            </dl>
            <h3 className="mt-4 text-sm font-bold">Payments</h3>
            {j.money.payments.length ? <ul className="mt-1 space-y-1 text-sm">{j.money.payments.map((p) => <li key={p.id}>{when(p.created_at)} · {dollars(p.amount_cents)} · {p.kind === 'manual' ? p.method : p.card ?? 'card'} · <Pill value={p.status} />{p.refunded_cents ? ` · refunded ${dollars(p.refunded_cents)}` : ''}{p.error ? ` · ${p.error}` : ''} · {p.reference}</li>)}</ul> : <Empty>No payment yet.</Empty>}
            <h3 className="mt-4 text-sm font-bold">Invoices</h3>
            {j.money.invoices.length ? <ul className="mt-1 space-y-1 text-sm">{j.money.invoices.map((i) => <li key={i.id}>{i.number} · {dollars(i.amount_cents)} · <Pill value={i.status} />{i.due_date ? ` · due ${longDay(i.due_date)}` : ''} · <a className="underline" href={`/invoice/${i.token}`}>client page</a></li>)}</ul> : <Empty>No invoice yet.</Empty>}
            {j.money.charges.length ? <><h3 className="mt-4 text-sm font-bold">Extra charges</h3><ul className="mt-1 space-y-1 text-sm">{j.money.charges.map((c) => <li key={c.id}>{c.label} · {dollars(c.amount_cents)} plus {dollars(c.tax_cents)} HST{c.invoiced ? ' · invoiced' : ''}</li>)}</ul></> : null}
            {j.money.refunds.length ? <><h3 className="mt-4 text-sm font-bold">Refunds</h3><ul className="mt-1 space-y-1 text-sm">{j.money.refunds.map((r) => <li key={r.id}>{dollars(r.amount_cents)} · {r.reason} · {r.asked_by} · <Pill value={r.status} />{r.error ? ` · ${r.error}` : ''}</li>)}</ul></> : null}
            <div className="mt-6 space-y-5">
              {open && can('dispatch', 'finance') && j.money.balance_cents > 0 ? <ActionForm action={makeInvoice} label={`Invoice the ${dollars(j.money.balance_cents)} left`} hidden={{ job_id: j.id }} /> : null}
              {j.status !== 'cancelled' && can('dispatch', 'finance') ? (
                <ActionForm action={addCharge} label="Add the charge" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Extra work (agreed with the client)<input name="label" maxLength={120} className={`${input} w-64 max-w-full`} /></label>
                  <label className="text-sm font-semibold">Price before tax ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                </ActionForm>) : null}
              {open && can('finance') && j.money.balance_cents > 0 ? (
                <ActionForm action={recordPayment} label="Record the payment" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Received ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <label className="text-sm font-semibold">How<select name="method" className={input}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="bank">Bank transfer</option><option value="other">Other</option></select></label>
                  <label className="text-sm font-semibold">Note<input name="note" maxLength={200} className={`${input} w-48`} /></label>
                  {j.manual_limit_cents ? <p className="w-full text-xs text-slate-700">Your role can record up to {dollars(j.manual_limit_cents)} at a time.</p> : null}
                </ActionForm>) : null}
              {can('finance') && cards.length ? (
                <ActionForm action={askRefund} label="Refund" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Card payment<select name="payment_id" className={input}>{cards.map((p) => <option key={p.id} value={p.id}>{p.reference} · {dollars(p.captured_cents - p.refunded_cents)} left</option>)}</select></label>
                  <label className="text-sm font-semibold">Amount ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <label className="text-sm font-semibold">Why<input name="reason" maxLength={300} className={`${input} w-56 max-w-full`} /></label>
                  <p className="w-full text-xs text-slate-700">Up to {dollars(j.refund_limit_cents)} goes at once; more waits for an Admin who did not ask for it.</p>
                </ActionForm>) : null}
            </div>
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Client">{j.client ? <p className="text-sm">{j.client.name ?? 'No name'}<br />{j.client.email}<br />{j.client.phone ?? 'No phone'}</p> : <Empty>No client record.</Empty>}
            {j.alt_contact ? <p className="mt-3 text-sm">Lets the crew in: {j.alt_contact.name}{j.alt_contact.phone ? `, ${j.alt_contact.phone}` : ''}</p> : null}</Card>
          <Card title="Repeat visits">
            {j.series ? (
              <div className="space-y-3 text-sm"><p>{j.series.number}: every {j.series.every_weeks === 1 ? 'week' : `${j.series.every_weeks} weeks`}, next {longDay(j.series.next_on)}{j.series.until_on ? `, until ${longDay(j.series.until_on)}` : ''} <Pill value={j.series.status} /></p>
                {can('dispatch') && j.series.status !== 'ended' ? <div className="flex flex-wrap gap-2">
                  {j.series.status === 'active' ? <ActionForm action={setSeries} label="Pause" tone="quiet" hidden={{ id: j.series.id, status: 'paused', job_id: j.id }} /> : <ActionForm action={setSeries} label="Resume" tone="quiet" hidden={{ id: j.series.id, status: 'active', job_id: j.id }} />}
                  <ActionForm action={setSeries} label="End the repeat" tone="quiet" hidden={{ id: j.series.id, status: 'ended', job_id: j.id }} /></div> : null}</div>
            ) : can('dispatch') && j.status !== 'cancelled' && !j.site ? (
              <ActionForm action={repeatJob} label="Repeat this job" tone="quiet" hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Every (weeks)<select name="every_weeks" defaultValue="4" className={input}>{[1, 2, 3, 4, 6, 8, 12, 26, 52].map((w) => <option key={w} value={w}>{w}</option>)}</select></label>
                <label className="text-sm font-semibold">Last date (optional)<input type="date" name="until" className={input} /></label>
              </ActionForm>
            ) : <Empty>This job does not repeat.</Empty>}
          </Card>
          <Card title="Tips">
            {j.tips.length ? <ul className="mb-3 space-y-2 text-sm" data-testid="job-tips">{j.tips.map((t) => <li key={t.id}><span className="font-semibold">{dollars(t.amount_cents)}</span> · {t.source} · {when(t.paid_at)}<br /><span className="text-slate-700">{t.shares.map((s) => `${s.who} ${dollars(s.cents)}`).join(' · ')}</span></li>)}</ul> : <p className="mb-3 text-sm text-slate-700">No tip yet.</p>}
            {can('dispatch', 'finance') && ['in_progress', 'completed', 'invoiced', 'paid'].includes(j.status) ? (
              <ActionForm action={recordTip} label="Record the tip" tone="quiet" hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Tip ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                <label className="text-sm font-semibold">Paid by<select name="method" className={input}><option value="cash">Cash</option><option value="etransfer">E-transfer</option></select></label>
              </ActionForm>) : null}
          </Card>
          <Card title="Crew notes and hours">
            {j.clock.length ? <ul className="mb-3 space-y-1 text-sm">{j.clock.map((c, i) => <li key={i}>In {when(c.in)}{c.at_in ? ' (place kept)' : ''}{c.out ? ` · out ${when(c.out)} · ${c.minutes ?? 0} min` : ' · still clocked in'}</li>)}</ul> : <p className="mb-3 text-sm text-slate-700">No clock yet.</p>}
            {j.notes_crew.length ? <ul className="mb-3 space-y-2 text-sm">{j.notes_crew.map((n, i) => <li key={i}><span className="text-slate-700">{n.by ?? (n.crew ? 'Crew' : 'Dispatch')} · {when(n.at)}</span><br />{n.body}</li>)}</ul> : null}
            {can('dispatch') ? <ActionForm action={addJobNote} label="Add the note" tone="quiet" hidden={{ job_id: j.id }}><label className="w-full text-sm font-semibold">Note for the crew<textarea name="body" rows={2} maxLength={2000} className={`${input} w-full py-2`} /></label></ActionForm> : null}
          </Card>
          <Card title="To do">{j.todos.length ? <ul className="space-y-1 text-sm">{j.todos.map((t) => <li key={t.id}>{t.done_at ? 'Done: ' : ''}{t.title}</li>)}</ul> : <Empty>Nothing open.</Empty>}</Card>
          {['quote_accepted', 'requested', 'scheduled', 'assigned', 'en_route', 'in_progress'].includes(j.status) && can('dispatch') ? (
            <Card title="Cancel this job">
              <p className="mb-3 text-sm text-slate-700">The client is emailed and texted, and everything paid ({dollars(j.cancel.paid_cents)}) goes to Finance to refund.</p>
              <ActionForm action={cancelJobStaff} label="Cancel the job" tone="quiet" hidden={{ job_id: j.id }}><label className="w-full text-sm font-semibold">Reason the client reads<input name="reason" maxLength={300} className={`${input} w-full`} /></label></ActionForm>
            </Card>) : null}
        </div>
      </div>
    </>
  );
}
