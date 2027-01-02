import Link from 'next/link';
import { GoodToGo } from '@almash/kit/ready';
import type { ReadyLine } from '@almash/kit/ready/model';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { hhmm } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { Anyway, PaidHow, WhichInvoice } from '@/features/staff/pay-fields';
import { PutRight } from '@/features/staff/PutRight';
import { AddressInput } from '@/features/forms/AddressInput';
import { emailLead, declineETransfer, addFee, decideClaim, openClaim, openDispute, overrideEvidence, removeFee, addCharge, addJobNote, gaveBack, keepCredit, endCredit, tellJob, recordTip, answerChange, proposeDate, withdrawDate, askRefund, cancelJobStaff, makeInvoice, recordPayment, repeatJob, saveJobAddress, scheduleJob, setSeries } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { staffTierLine, type RewardStatus } from '@/features/client/rewards';
import { TellClient } from '@/features/staff/TellClient';
import { BookAnyway } from '@/features/staff/BookAnyway';
import { StepFix } from '@/features/staff/StepFix';
import { FileHold, type Hold } from '@/features/staff/FileHold';
import type { Step } from '@/features/staff/steps';
import { WeatherSource } from '@/features/staff-ops/WeekGrid';
import { JobSubs } from '@/features/subs/JobSubs';
import { SaveWithPhotos } from '@/features/uploads/parts';
import { DataCheckPopup, type Issue } from '@/features/checks/DataCheckPopup';
import { Phone } from '@/features/staff/Phone';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';
import { History } from '@almash/kit/inbox/History';
import '@almash/kit/inbox/inbox.css';

interface Pay { id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; note: string | null; created_at: string; from_bank: boolean; can_fix: boolean }
interface Job {
  rewards: RewardStatus | null;
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; preferred_date: string | null; notes: string | null;
  cancelled_by: string | null; cancel_reason: string | null; alt_contact: { name: string; phone: string | null } | null; start: string | null; end: string | null; fleet_id: string | null; site: boolean; crews: Array<{ id: string; name: string }>; client: { person: string | null; name: string | null; email: string; phone: string | null } | null; crew: string | null;
  quote: { id: string; number: string; signed_at: string | null; deposit_cents: number; deposit_paid_at: string | null; booked_by: string | null; book_reason: string | null } | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>;
  changes: Array<{ id: string; kind: string; new_date: string | null; hours: number | null; note: string | null; status: string; answer: string | null; created_at: string }>;
  proposals: Array<{ id: string; new_date: string; note: string | null; status: string; answer: string | null; ends_at: string; created_at: string }>;
  todos: Array<{ id: string; title: string; done_at: string | null }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; on_invoice: { id: string; number: string; status: string; token: string } | null; payments: Pay[]; charges: Array<{ id: string; kind: string; label: string; amount_cents: number; tax_cents: number; invoiced: boolean; emailed: boolean; evidence_status: string; override_reason: string | null;
      evidence: { photos: number; photos_needed: number; how: string; missing: string[]; items: Array<{ id: string; kind: string; key: string | null; note: string | null }> } | null }>;
    invoices: Array<{ id: string; number: string; amount_cents: number; status: string; due_date: string | null; token: string }>; refunds: Array<{ id: string; amount_cents: number; reason: string; status: string; asked_by: string; error: string | null }> };
  cancel: { fee_cents: number; refund_cents: number; paid_cents: number }; refund_limit_cents: number; manual_limit_cents: number | null;
  to_invoice_cents: number; hand_back_cents: number; over_cents: number; kept: Array<{ id: string; cents: number; left_cents: number; note: string; at: string; changed_why: string | null }>; not_emailed: boolean; history: Array<{ summary: string; at: string }>;
  weather: { why: string; summary: string | null; next: string | null } | null;
  booked_anyway: { reason: string; by: string | null } | null; steps: Step[] | null; file_hold: Hold | null;
  ready: ReadyLine[] | null; clash: string | null; free: Array<{ id: string; name: string; why: string | null; next: { date: string; start: string } | null }> | null;
  notes_crew: Array<{ body: string; at: string; by: string | null; crew: boolean }>; clock: Array<{ in: string; out: string | null; minutes: number | null; at_in: boolean; at_out: boolean }>;
  series: { id: string; number: string; every_weeks: number; next_on: string; until_on: string | null; status: string } | null;
  tips: Array<{ id: string; number: string; amount_cents: number; source: string; paid_at: string; shares: Array<{ kind: string; who: string; cents: number }> }>;
  claims: Array<{ id: string; number: string; reported_by: string; description: string; amount_cents: number | null; liable: string; status: string; resolution: string | null; photos: number; photos_needed: number; items: Array<{ id: string; kind: string; key: string | null; note: string | null }> }>;
  photos: Array<{ id: string; kind: string; at: string }>; fee_defaults: { no_show: number; lockout: number; hour: number }; data_checks: Issue[];
  disputes: Array<{ id: string; number: string; status: string; due_at: string | null }>;
}
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const me = await requireStaff('/staff/jobs');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let j: Job | null = null;
  try { j = await door<Job | null>(me, 'staff_read', 'job', { id }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  if (!j) notFound();
  // the day "Offer another day" put in the form; it is only saved when Dispatch press the button
  const asked = (await searchParams).day, draftDay = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked !== j.date ? asked : null;
  const can = (...roles: string[]) => me.role === 'admin' || roles.includes(me.role);
  const owed = j.money.invoices.filter((i) => !['paid', 'void'].includes(i.status));
  const cards = j.money.payments.filter((p) => p.kind === 'charge' && p.status === 'succeeded' && p.captured_cents > p.refunded_cents);
  return (
    <>
      <p className="crumbs mb-2 text-sm"><Link href="/staff/jobs" className="text-teal-800 underline">Jobs</Link> / {j.job_number}</p>
      <PageTitle title={`Job ${j.job_number}`} sub={`${j.client?.name ?? 'Client'} · ${j.service} · ${[j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ') || 'No address'}`} />
      <DataCheckPopup issues={j.data_checks ?? []} who={j.client?.name ?? 'this client'} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {j.ready && !j.site ? <GoodToGo lines={j.ready.map((l) => (can('dispatch') || !/#(schedule|address)$/.test(l.href ?? '')) && (can('sales') || !l.href?.startsWith('/staff/quotes/')) ? l : { ...l, href: null })} what="this job" /> : null}
          {/* density-allow: a job holds its booking, money, photos and evidence, and many cards show only when there is something in them */}
          <Card title="Booking" action={<Pill value={j.status} />}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-700">Date</dt><dd className="font-semibold">{j.date ? longDay(j.date) : j.preferred_date ? `Not set (client asks for ${longDay(j.preferred_date)})` : 'Not set'}</dd></div>
              <div><dt className="text-slate-700">Crew</dt><dd className="font-semibold">{j.crew ?? 'Not assigned'}</dd></div>
              <div><dt className="text-slate-700">Quote</dt><dd className="font-semibold">{j.quote ? (can('sales') ? <Link className="underline" href={`/staff/quotes/${j.quote.id}`}>{j.quote.number}</Link> : j.quote.number) : 'None'}</dd></div>
              <div><dt className="text-slate-700">Agreement</dt><dd className="font-semibold">{j.quote?.signed_at ? `Signed ${when(j.quote.signed_at)}` : j.quote?.booked_by ? `Booked by ${j.quote.booked_by}: ${j.quote.book_reason}` : 'Not signed'}</dd></div>
            </dl>
            {!j.address?.line1?.trim() && !['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status) && can('dispatch') ? (
              <div className="mt-4 scroll-mt-24 rounded-md border border-amber-300 bg-amber-50 p-3" id="address" data-testid="job-address"><p className="mb-3 text-sm text-amber-950">No street address yet. The client is told that the visit is booked once it is saved.</p>
                <ActionForm action={saveJobAddress} label="Save the address" hidden={{ job_id: j.id }}>
                  <label className="w-full text-sm font-semibold sm:w-80">Street address<AddressInput label="Street address" required maxLength={160} autoComplete="off" className={`${input} w-full`} /></label>
                  <label className="text-sm font-semibold">City<input name="city" maxLength={80} defaultValue={j.address?.city ?? ''} className={input} /></label>
                  <label className="text-sm font-semibold">Postal code<input name="postal" maxLength={10} defaultValue={j.address?.postal ?? ''} className={input} /></label>
                </ActionForm></div>
            ) : null}
            {['requested', 'quote_accepted', 'scheduled', 'assigned'].includes(j.status) && can('dispatch') ? (
              <div className="mt-4 scroll-mt-24" id="schedule">{draftDay ? <p role="status" className="mb-3 rounded-md bg-teal-50 p-3 text-sm text-teal-950">{longDay(draftDay)} is filled in, not saved. Agree it with the client, then press Save the new schedule: the client and the crew get the new day by email.</p> : null}<ActionForm action={scheduleJob} guide="job-schedule" label={j.date ? 'Save the new schedule' : 'Schedule the job'} hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Crew<select name="fleet_id" defaultValue={j.fleet_id ?? ''} className={input}><option value="">Choose a crew</option>{j.crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className="text-sm font-semibold">Date<input type="date" name="date" key={draftDay ?? 'saved'} defaultValue={draftDay ?? j.date ?? j.preferred_date ?? ''} className={input} /></label>
                <label className="text-sm font-semibold">Arrives from<input type="time" name="start" defaultValue={j.start?.slice(0, 5) ?? ''} className={input} /></label>
                <label className="text-sm font-semibold">Until<input type="time" name="end" defaultValue={j.end?.slice(0, 5) ?? ''} className={input} /></label>
                <BookAnyway />
                <TellClient />
              </ActionForm><p className="mt-2 text-xs text-slate-700">The client is emailed the crew and the window, and gets a reminder the evening before. A crew that is not available is refused unless you tick Book anyway and write why.</p></div>
            ) : null}
            {j.weather ? (
              <div className="mt-3 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-testid="job-weather">
                <p><span className="font-semibold">Weather on the day:</span> {j.weather.why}.{j.weather.summary ? ` ${j.weather.summary}` : ''}</p>
                {can('dispatch') ? j.weather.next && !draftDay ? <p><Link href={`/staff/jobs/${j.id}?day=${j.weather.next}#schedule`} className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-semibold text-foreground">Offer another day: {longDay(j.weather.next)}</Link></p>
                  : !j.weather.next ? <p>No fine day with this crew available in the forecast yet.</p> : null : null}
                <WeatherSource />
              </div>) : null}
            {j.clash ? <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-900">Calendar clash: {j.clash}</p> : null}
            {j.booked_anyway ? <p className="mt-3 text-sm" data-testid="booked-anyway">Booked anyway{j.booked_anyway.by ? ` by ${j.booked_anyway.by}` : ''}: {j.booked_anyway.reason}</p> : null}
            {j.free?.length && can('dispatch', 'sales') ? (
              <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Who is available <span className="font-normal">({j.free.filter((c) => !c.why).length} of {j.free.length} available)</span></summary>
                <ul className="mt-2 space-y-1" data-testid="who-is-free">{j.free.map((c) => <li key={c.id}><span className="font-semibold">{c.name}</span>: {c.why ? `${c.why}${c.next ? `; next available ${longDay(c.next.date)} at ${hhmm(c.next.start)}` : ''}` : 'available'}</li>)}</ul></details>
            ) : null}
            {j.cancel_reason ? <p className="mt-3 text-sm">Cancelled by {j.cancelled_by}: {j.cancel_reason}</p> : null}
            <ul className="mt-3 space-y-1 text-sm">{j.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{dollars(l.total_cents)}</span></li>)}</ul>
          </Card>
          <JobSubs me={me} job={{ id: j.id, status: j.status, fleet_id: j.fleet_id, crew: j.crew, site: j.site }} />
          <Card title="Change requests">
            {j.proposals.length ? (
              <ul className="mb-4 space-y-3 text-sm" data-testid="date-proposals">{j.proposals.map((d) => (
                <li key={d.id}>
                  <p><span className="font-semibold">We asked for {longDay(d.new_date)}</span> · {when(d.created_at)} · <Pill value={d.status} /></p>
                  {d.note ? <p className="text-slate-700">{d.note}</p> : null}{d.answer ? <p className="text-slate-700">They wrote: {d.answer}</p> : null}
                  {d.status === 'waiting' ? <p className="text-slate-700">Open until {when(d.ends_at)}</p> : null}
                  {d.status === 'waiting' && can('dispatch') ? <div className="mt-2"><ActionForm action={withdrawDate} label="Take it back" tone="quiet" hidden={{ job_id: j.id }} /></div> : null}
                </li>))}</ul>) : null}
            {!j.site && j.date && ['quote_accepted', 'scheduled', 'assigned'].includes(j.status) && can('dispatch') && !j.proposals.some((d) => d.status === 'waiting') ? (
              <details className="mb-4 text-sm"><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-800 underline">Ask the client for another day</summary>
                <div className="mt-2"><ActionForm action={proposeDate} label="Ask the client" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">New date<input type="date" name="new_date" required className={input} /></label>
                  <label className="text-sm font-semibold">Why (the client reads it)<input name="note" maxLength={500} className={`${input} w-72 max-w-full`} /></label>
                </ActionForm></div></details>) : null}
            {j.changes.length === 0 ? <Empty>The client has not asked for a change.</Empty> : (
              <ul className="space-y-4">{j.changes.map((c) => (
                <li key={c.id} className="text-sm">
                  <p><span className="font-semibold">{c.kind === 'reschedule' ? `New date: ${longDay(c.new_date)}` : `${c.hours} added hours`}</span> · {when(c.created_at)} · <Pill value={c.status} /></p>
                  {c.note ? <p className="text-slate-700">{c.note}</p> : null}{c.answer ? <p className="text-slate-700">Answer: {c.answer}</p> : null}
                  {c.status === 'waiting' && can('dispatch') ? (
                    <div className="mt-2"><ActionForm action={answerChange} label="Send the answer" hidden={{ id: c.id, job_id: j.id }}>
                      <label className="text-sm font-semibold">Answer<select name="answer" className={input}><option value="approve">Approve</option><option value="decline">Decline</option></select></label>
                      <label className="text-sm font-semibold">Note for the client (needed to decline)<input name="note" maxLength={500} className={`${input} w-72 max-w-full`} /></label>
                      {c.kind === 'reschedule' ? <BookAnyway /> : null}
                    </ActionForm></div>) : null}
                </li>))}</ul>
            )}
          </Card>
          <Card title="Money">
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-700">Total with HST</dt><dd className="font-semibold">{dollars(j.money.total_cents)}</dd></div>
              <div><dt className="text-slate-700">Paid</dt><dd className="font-semibold">{dollars(j.money.paid_cents)}</dd></div>
              <div><dt className="text-slate-700">Left to pay</dt><dd className="font-semibold">{j.money.balance_cents < 0 ? `Nothing: ${dollars(-j.money.balance_cents)} too much was paid` : dollars(j.money.balance_cents)}</dd></div>
            </dl>
            {j.not_emailed && j.status !== 'cancelled' && can('dispatch', 'finance') ? <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3" data-testid="not-emailed"><p className="mb-2 text-sm text-amber-950">A change of this job was not emailed to the client.</p><ActionForm action={tellJob} label="Email it now" hidden={{ job_id: j.id }} /></div> : null}
            <h3 className="mt-4 text-sm font-bold">Payments</h3>
            {j.money.payments.length ? <ul className="mt-1 space-y-1 text-sm">{j.money.payments.map((p) => <li key={p.id}>{when(p.created_at)} · {dollars(p.amount_cents)} · {p.kind === 'manual' ? p.method : p.card ?? 'card'} · <Pill value={p.status} />{p.refunded_cents ? ` · refunded ${dollars(p.refunded_cents)}` : ''}{p.error ? ` · ${p.error}` : ''} · {p.reference}{p.from_bank ? ' · from its bank email' : ''}
              {p.can_fix && can('finance') ? <PutRight p={p} job={j.id} /> : null}</li>)}</ul> : <Empty>No payment yet.</Empty>}
            <h3 className="mt-4 text-sm font-bold">Invoices</h3>
            {j.money.invoices.length ? <ul className="mt-1 space-y-1 text-sm">{j.money.invoices.map((i) => <li key={i.id}>{i.number} · {dollars(i.amount_cents)} · <Pill value={i.status} />{i.due_date ? ` · due ${longDay(i.due_date)}` : ''} · <a className="underline" href={`/invoice/${i.token}`}>client page</a></li>)}</ul> : j.money.on_invoice ? <p className="mt-1 text-sm">On the monthly invoice <Link className="underline" href={`/staff/invoices?on=${j.money.on_invoice.id}`}>{j.money.on_invoice.number}</Link> · <Pill value={j.money.on_invoice.status} /></p> : <Empty>No invoice yet.</Empty>}
            {j.money.charges.length ? <><h3 className="mt-4 text-sm font-bold">Price changes</h3><ul className="mt-1 space-y-1 text-sm">{j.money.charges.map((c) => <li key={c.id}>{c.label} · {c.amount_cents < 0 ? `minus ${dollars(-c.amount_cents)} and ${dollars(-c.tax_cents)} HST` : `${dollars(c.amount_cents)} plus ${dollars(c.tax_cents)} HST`}{c.invoiced ? ' · invoiced' : ''}{c.emailed ? '' : ' · not emailed'}{c.evidence_status === 'needs_evidence' ? ' · blocked: waiting for evidence' : c.evidence_status === 'overridden' ? ' · evidence overridden by an Admin' : ''}</li>)}</ul></> : null}
            {j.money.refunds.length ? <><h3 className="mt-4 text-sm font-bold">Refunds</h3><ul className="mt-1 space-y-1 text-sm">{j.money.refunds.map((r) => <li key={r.id}>{dollars(r.amount_cents)} · {r.reason} · {r.asked_by} · <Pill value={r.status} />{r.error ? ` · ${r.error}` : ''}</li>)}</ul></> : null}
            {j.kept.length ? <ul className="mt-4 space-y-1 text-sm" data-testid="kept">{j.kept.map((k) => <li key={k.id}>{dollars(k.cents)} kept as credit · {k.note} · {when(k.at)}{k.changed_why ? ` · ${k.left_cents ? `${dollars(k.left_cents)} left` : 'ended'}: ${k.changed_why}` : ''}
              {k.left_cents > 0 && can('finance') ? <ActionForm action={endCredit} label={`End the credit of ${dollars(k.left_cents)}`} tone="quiet" hidden={{ job_id: j.id, id: k.id }}><label className="text-sm font-semibold">Why it ends<input name="note" maxLength={300} className={`${input} w-64 max-w-full`} /></label></ActionForm> : null}</li>)}</ul> : null}
            <div className="mt-6 space-y-5">
              {j.hand_back_cents > 0 && can('finance') ? <div className="rounded-md border border-amber-300 bg-amber-50 p-3" data-testid="hand-back"><p className="mb-2 text-sm text-amber-950">Too much was paid, or the price went down after a payment by hand. Send {dollars(j.hand_back_cents)} back by e-Transfer or cash, then record it here.</p><ActionForm action={gaveBack} label={`I gave back ${dollars(j.hand_back_cents)}`} hidden={{ job_id: j.id, amount: (j.hand_back_cents / 100).toFixed(2) }} /></div> : null}
              {j.over_cents > 0 && can('finance') ? <ActionForm action={keepCredit} label="Keep it as credit" tone="quiet" hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Kept for a next job ($)<input name="amount" inputMode="decimal" defaultValue={(j.over_cents / 100).toFixed(2)} className={`${input} w-28`} /></label>
                <label className="text-sm font-semibold">What the client agreed to<input name="note" maxLength={300} className={`${input} w-64 max-w-full`} /></label>
              </ActionForm> : null}
              {j.status !== 'cancelled' && can('dispatch', 'finance') && j.to_invoice_cents > 0 ? <ActionForm action={makeInvoice} label={`Invoice the ${dollars(j.to_invoice_cents)} left`} hidden={{ job_id: j.id }} /> : null}
              {j.status !== 'cancelled' && can('dispatch', 'finance') ? (
                <ActionForm action={addCharge} label="Change the price" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Change<select name="kind" className={input}><option value="extra">Add to the price</option><option value="less">Take off the price</option></select></label>
                  <label className="text-sm font-semibold">What for (the client reads it)<input name="label" maxLength={120} className={`${input} w-64 max-w-full`} /></label>
                  <label className="text-sm font-semibold">Price before tax ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <TellClient />
                </ActionForm>) : null}
              {j.status !== 'cancelled' && can('dispatch', 'finance') ? <p className="text-sm text-slate-700">More: it joins the open invoice, or gets its own when the job is paid. Less: a client who paid gets it back, and the refund waits on Approvals.</p> : null}
              {j.status !== 'cancelled' && can('finance') && j.money.balance_cents > 0 ? (
                <ActionForm action={recordPayment} label="Record the payment" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Received ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <WhichInvoice name="invoice_id" open={owed} className={input} /><PaidHow className={input} />
                  <label className="text-sm font-semibold">Note<input name="note" maxLength={200} className={`${input} w-48`} /></label><Anyway />
                  {j.manual_limit_cents ? <p className="w-full text-xs text-slate-700">Your role can record up to {dollars(j.manual_limit_cents)} at a time.</p> : null}
                </ActionForm>) : null}
              {j.status !== 'cancelled' && can('finance') && j.money.balance_cents > 0 ? (
                <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline">The e-Transfer did not work</summary>
                  <ActionForm action={declineETransfer} label="Tell the client" tone="quiet" hidden={{ job_id: j.id }}>
                    <WhichInvoice name="ref" open={owed} className={input} />
                    <label className="text-sm font-semibold">What went wrong (the client reads it)<input name="reason" required minLength={5} maxLength={300} className={`${input} w-72 max-w-full`} /></label>
                  </ActionForm></details>) : null}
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
          <Card title="Client">{j.client ? <div className="text-sm">{j.client.name ?? 'No name'}<br />{j.client.person && me.role !== 'finance' ? null : <>{j.client.email}<br /></>}<Phone value={j.client.phone} kind="job" id={j.id} none="No phone" />{j.rewards ? <span className="mt-2 block" data-testid="client-tier">{staffTierLine(j.rewards)}</span> : null}</div> : <Empty>No client record.</Empty>}
            {j.client?.person && me.role !== 'finance' ? <div className="mt-3 text-sm"><LeadEmailBox to={j.client.email} send={emailLead.bind(null, `inbox:${j.client.person}`)} /></div> : null}
            {j.client?.person ? <p className="mt-3 text-sm"><Link className="font-semibold underline" href={`/staff/inbox?c=${j.client.person}`}>Open the conversation</Link></p> : null}
            {j.alt_contact ? <div className="mt-3 text-sm">Lets the crew in: {j.alt_contact.name}{j.alt_contact.phone ? <>, <Phone value={j.alt_contact.phone} kind="job" id={j.id} n={1} /></> : null}</div> : null}</Card>
          {j.client?.person ? <Card title="Messages and history"><History person={j.client.person} /></Card> : null}
          {j.steps ? <StepFix job={{ id: j.id, status: j.status, steps: j.steps }} canFix={can('dispatch')} /> : null}
          <Card title="Repeat visits">
            {j.series ? (
              <div className="space-y-3 text-sm"><p>{j.series.number}: every {j.series.every_weeks === 1 ? 'week' : `${j.series.every_weeks} weeks`}, next {longDay(j.series.next_on)}{j.series.until_on ? `, until ${longDay(j.series.until_on)}` : ''} <Pill value={j.series.status} /></p>{can('finance') ? <p><Link className="inline-flex min-h-11 items-center font-semibold underline" href={`/staff/invoices?view=repeat&on=${j.series.id}`}>Billing of these visits</Link></p> : null}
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
          {can('dispatch', 'finance') ? <FileHold job={j.id} hold={j.file_hold} admin={me.role === 'admin'} /> : null}
          <Card title="To do">{j.todos.length ? <ul className="space-y-1 text-sm">{j.todos.map((t) => <li key={t.id}>{t.done_at ? 'Done: ' : ''}{t.title}</li>)}</ul> : <Empty>Nothing open.</Empty>}</Card>
          {j.status !== 'cancelled' && can('dispatch', 'finance') ? (
            <Card title="Fees and their evidence">
              <p className="mb-3 text-sm text-slate-700">A no-show, lockout or extra time fee is billed only once its evidence is attached. Until then it stays off every invoice and the client is not told.</p>
              {j.money.charges.filter((c) => c.evidence_status !== 'not_required').length === 0 ? <Empty>No fee on this job.</Empty> : <ul className="space-y-5" data-testid="fees">{j.money.charges.filter((c) => c.evidence_status !== 'not_required').map((c) => (
                <li key={c.id} className="space-y-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.label} · {dollars(c.amount_cents)}</span><Pill value={c.evidence_status} /></p>
                  {c.evidence ? <p className="text-slate-700">{c.evidence.how} On file: {c.evidence.photos} {c.evidence.photos === 1 ? 'photo' : 'photos'}{c.evidence.items.filter((e) => e.kind === 'note').map((e) => ` · "${e.note}"`).join('')}.</p> : null}
                  {c.evidence?.items.filter((e) => e.key).length ? <p className="flex flex-wrap gap-3">{c.evidence.items.filter((e) => e.key).map((e, i) => <a key={e.id} className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/staff/files/${e.key}`} target="_blank" rel="noopener noreferrer">Evidence photo {i + 1} of {c.label}</a>)}</p> : null}
                  {c.override_reason ? <p className="text-slate-700">Admin override: {c.override_reason}</p> : null}
                  {c.evidence_status === 'needs_evidence' ? <>
                    <p className="font-semibold text-amber-900" role="status">Blocked. Still needed: {c.evidence?.missing.join('; ')}.</p>
                    <SaveWithPhotos side="staff" save="evidence" place="evidence" target={c.id} kind="charge_id" fields={{ job_id: j.id, charge_id: c.id }} href={`/staff/jobs/${j.id}`} title={`Evidence for ${j.job_number}`}
                      label="Attach the evidence" picker={{ label: 'Photos', max: 8, testId: 'fee-photos' }}>
                      {j.photos.length ? <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="all_job_photos" className="h-5 w-5" />Use the crew&apos;s {j.photos.length} job photos</label> : null}
                      <label className="w-full text-sm font-semibold">What happened<textarea name="note" rows={2} maxLength={1000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                    </SaveWithPhotos>
                    <div className="flex flex-wrap gap-3">
                      <ActionForm action={removeFee} label="Remove this fee" tone="quiet" hidden={{ job_id: j.id, charge_id: c.id }} />
                      {me.role === 'admin' ? <ActionForm action={overrideEvidence} label="Bill it without the evidence" tone="quiet" hidden={{ job_id: j.id, charge_id: c.id }}><label className="text-sm font-semibold">Reason (kept in the audit log)<input name="reason" maxLength={500} className={`${input} w-72 max-w-full`} /></label></ActionForm> : null}
                    </div></> : null}
                </li>))}</ul>}
              <div className="mt-5">
                <ActionForm action={addFee} label="Add the fee" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Fee<select name="kind" className={input}><option value="no_show">No-show ({dollars(j.fee_defaults.no_show)})</option><option value="lockout">Lockout ({dollars(j.fee_defaults.lockout)})</option><option value="extra_time">Extra time ({dollars(j.fee_defaults.hour)} an hour)</option></select></label>
                  <label className="text-sm font-semibold">Extra minutes<input name="minutes" inputMode="numeric" maxLength={3} className={`${input} w-24`} /></label>
                  <label className="text-sm font-semibold">Fee in dollars, if different<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <label className="w-full text-sm font-semibold">What happened<input name="note" maxLength={1000} className={`${input} w-full`} /></label>
                </ActionForm>
              </div>
            </Card>) : null}
          {can('dispatch', 'finance') ? (
            <Card title="Damage claims">
              {j.claims.length === 0 ? <Empty>No damage claim on this job.</Empty> : <ul className="space-y-5" data-testid="claims">{j.claims.map((d) => (
                <li key={d.id} className="space-y-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{d.number}</span><Pill value={d.status} /><span>reported by {d.reported_by === 'crew' ? 'the crew' : d.reported_by === 'client' ? 'the client' : 'staff'} · {d.photos} of {d.photos_needed} photos</span></p>
                  <p>{d.description}</p>
                  {d.items.filter((e) => e.key).length ? <p className="flex flex-wrap gap-3">{d.items.filter((e) => e.key).map((e, i) => <a key={e.id} className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/staff/files/${e.key}`} target="_blank" rel="noopener noreferrer">Photo {i + 1} of claim {d.number}</a>)}</p> : null}
                  {d.status === 'open' ? <>
                    <SaveWithPhotos side="staff" save="evidence" place="evidence" target={d.id} kind="claim_id" fields={{ job_id: j.id, claim_id: d.id }} href={`/staff/jobs/${j.id}`} title={`Claim ${d.number}`}
                      label="Save the photos" tone="quiet" picker={{ label: 'Photos of the damage', max: 8, testId: 'claim-photos' }}>
                      {j.photos.length ? <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="all_job_photos" className="h-5 w-5" />Use the crew&apos;s {j.photos.length} job photos</label> : null}
                    </SaveWithPhotos>
                    <ActionForm action={decideClaim} label="Decide the claim" hidden={{ job_id: j.id, id: d.id }}>
                      <label className="text-sm font-semibold">Who is liable<select name="liable" className={input}><option value="client">The client (adds a damage fee)</option><option value="crew">The crew</option><option value="company">CleanGuys</option><option value="nobody">Nobody</option></select></label>
                      <label className="text-sm font-semibold">Cost ($)<input name="amount" inputMode="decimal" defaultValue={d.amount_cents ? (d.amount_cents / 100).toFixed(2) : ''} className={`${input} w-28`} /></label>
                      <label className="w-full text-sm font-semibold">Outcome<input name="resolution" maxLength={1000} className={`${input} w-full`} /></label>
                      {me.role === 'admin' ? <label className="w-full text-sm font-semibold">Admin only: reason to decide without the photos<input name="override_reason" maxLength={500} className={`${input} w-full`} /></label> : null}
                    </ActionForm></> : <p className="text-slate-700">Liable: {d.liable === 'company' ? 'CleanGuys' : d.liable}{d.amount_cents ? ` · ${dollars(d.amount_cents)}` : ''}. {d.resolution}</p>}
                </li>))}</ul>}
              <div className="mt-5">
                <ActionForm action={openClaim} label="Open a claim" tone="quiet" hidden={{ job_id: j.id }}>
                  <label className="text-sm font-semibold">Reported by<select name="reported_by" className={input}><option value="client">The client</option><option value="crew">The crew</option><option value="staff">Staff</option></select></label>
                  <label className="text-sm font-semibold">Estimated cost ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                  <label className="w-full text-sm font-semibold">What was damaged, where, and how it was noticed<textarea name="description" rows={2} maxLength={2000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                </ActionForm>
              </div>
            </Card>) : null}
          {can('finance') ? (
            <Card title="Disputes">
              {j.disputes.length ? <ul className="mb-4 space-y-1 text-sm">{j.disputes.map((x) => <li key={x.id}><Link className="font-semibold underline" href={`/staff/disputes/${x.id}`}>{x.number}</Link> · <Pill value={x.status} />{x.due_at ? ` · due ${when(x.due_at)}` : ''}</li>)}</ul> : <p className="mb-3 text-sm text-slate-700">A card dispute opens here by itself. For an e-transfer or cash dispute, or small claims, open one and print its evidence pack.</p>}
              <ActionForm action={openDispute} label="Open a dispute" tone="quiet" hidden={{ job_id: j.id }}>
                <label className="text-sm font-semibold">Kind<select name="variant" className={input}><option value="etransfer_cash">E-transfer or cash</option><option value="small_claims">Small claims</option><option value="payout">Payout dispute</option><option value="card">Card (by hand)</option></select></label>
                <label className="text-sm font-semibold">About<input name="reason" maxLength={60} className={`${input} w-56 max-w-full`} /></label>
                <label className="text-sm font-semibold">Sum in dispute ($)<input name="amount" inputMode="decimal" className={`${input} w-28`} /></label>
                <label className="text-sm font-semibold">Answer due<input type="date" name="due" className={input} /></label>
              </ActionForm>
            </Card>) : null}
          {['quote_accepted', 'requested', 'scheduled', 'assigned', 'en_route', 'in_progress'].includes(j.status) && can('dispatch') ? (
            <Card title="Cancel this job">
              <p className="mb-3 text-sm text-slate-700">The client is emailed and texted, and everything paid ({dollars(j.cancel.paid_cents)}) goes to Finance to refund.</p>
              <ActionForm action={cancelJobStaff} label="Cancel the job" tone="quiet" hidden={{ job_id: j.id }}><label className="w-full text-sm font-semibold">Reason the client reads<input name="reason" maxLength={300} className={`${input} w-full`} /></label></ActionForm>
            </Card>) : null}
          <Card title="History">{j.history.length ? <ul className="space-y-1 text-sm">{j.history.map((h, i) => <li key={i}>{h.summary} · {when(h.at)}</li>)}</ul> : <Empty>Nothing yet.</Empty>}</Card>
        </div>
      </div>
    </>
  );
}
