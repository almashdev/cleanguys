import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClientForm } from '@/features/client/ClientForm';
import { DateProposal, type DateAsk } from '@/features/client/DateProposal';
import { field, labelCls } from '@/features/client/fields';
import { JobSteps } from '@/features/client/JobSteps';
import { INVOICE_STATUS, JOB_STATUS } from '@/features/client/labels';
import { quietButton } from '@/features/client/parts';
import { Card, PageTitle } from '@/features/staff/ui';
import { server } from '@/lib/db';
import { dateTo, slot } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { askChange, cancelJob, rateJob, saveContact } from '@/server/actions/client';
import { clientEmail } from '@/server/client';
import { OwedList } from '@almash/kit/payments/OwedList';
import { OWED_LOOK, type OwedData } from '@/features/pay/owed';
import { owedList } from '@/server/owed';
import { JobMore } from '@/features/client/after/JobMore';
import { withSignedUrls } from '@/server/legacy-portal';
import { phoneDisplay } from '@/server/facts';

interface Job {
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null;
  preferred_date: string | null; crew: string | null; cancel_reason: string | null; alt_contact: { name: string | null; phone: string | null }; ics_token: string | null; tip_token: string | null; tipped_cents: number; lines: Array<{ label: string; quantity: number; total_cents: number }>;
  photos: Array<{ id: string; type: string; url: string | null; storage_key: string | null }>; messages: Array<{ id: string; from: string; body: string; at: string }>;
  proposal: DateAsk | null;
  changes: Array<{ kind: string; new_date: string | null; hours: number | null; status: string; answer: string | null; created_at: string }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number | null; invoices: Array<{ number: string; amount_cents: number; status: string; token: string }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }> };
  owed: OwedData[]; refunds: Array<{ cents: number; done: boolean; at: string }>;
  my_rating: { stars: number; note: string | null } | null; can_rate: boolean; review_url: string | null;
  cancel: { fee_cents: number; fee_pct: number; refund_cents: number; paid_cents: number; hours_left: number | null }; added_hour_cents: number; can_change: boolean; updates: Array<{ label: string; at: string }>;
}
const more = 'rounded-xl border border-slate-200 bg-white px-5 [&[open]]:pb-5';
// the arrow says that the line opens (REQ-149 of the platform)
const moreTop = "flex min-h-12 cursor-pointer items-center justify-between gap-3 py-3 font-semibold text-slate-900 after:mr-1 after:h-2 after:w-2 after:shrink-0 after:-translate-y-0.5 after:rotate-45 after:border-b-2 after:border-r-2 after:border-current after:content-[''] [details[open]>&]:after:translate-y-0.5 [details[open]>&]:after:-rotate-[135deg]";

export default async function ClientJob({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const email = (await clientEmail())!;
  const j = await server<Job | null>('client_job', { email, id });
  if (!j) notFound();
  const photos = await withSignedUrls(j.photos.map((p) => ({ ...p, photo_type: p.type })));
  const owed = await owedList(j.owed);
  const time = slot(j.start, j.end);
  const addr = [j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ');
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/account" className="inline-flex min-h-11 items-center text-teal-800 underline">Your account</Link></p>
      <PageTitle title={j.service} sub={`Job ${j.job_number}, ${(JOB_STATUS[j.status] ?? j.status).toLowerCase()}`} />
      <div className="space-y-6">
      {j.proposal && j.date ? <DateProposal job={j.id} booked={j.date} ask={j.proposal} /> : null}
      <OwedList rows={owed} money={dollars} day={longDay} look={OWED_LOOK} />
      <Card title="Your visit">
        <JobSteps status={j.status} />
        <dl className="mt-5 grid gap-4 text-sm text-slate-900 sm:grid-cols-2">
          <div><dt className="text-slate-700">Date</dt><dd className="font-semibold">{j.date ? `${longDay(j.date)}${time ? `, ${time}` : ''}` : j.preferred_date ? `You asked for ${longDay(j.preferred_date)}. We confirm by email.` : 'We confirm the date by email'}</dd></div>
          <div><dt className="text-slate-700">Crew</dt><dd className="font-semibold">{j.crew ?? 'We tell you by email when the crew is set'}</dd></div>
          <div><dt className="text-slate-700">Address</dt><dd className="font-semibold">{addr || 'On file'}</dd></div>
        </dl>
        {j.cancel_reason ? <p className="mt-4 text-sm">Cancelled: {j.cancel_reason}</p> : null}
        {j.ics_token && j.date && j.status !== 'cancelled' ? <p className="mt-3 text-sm"><a href={`/api/job-ics/${j.ics_token}`} className="inline-flex min-h-11 items-center text-teal-800 underline">Add the visit to your calendar</a></p> : null}
      </Card>
      <Card title="The work and the price">
        <ul className="space-y-2 text-sm text-slate-900">{j.lines.map((l, i) => <li key={i} className="flex justify-between gap-4"><span>{l.label}</span><span className="shrink-0">{dollars(l.total_cents)}</span></li>)}
          {j.money.charges.map((c, i) => <li key={`c${i}`} className="flex justify-between gap-4"><span>{c.label} (with HST)</span><span className="shrink-0">{dollars(c.amount_cents + c.tax_cents)}</span></li>)}</ul>
        <dl className="mt-4 grid gap-3 border-t border-slate-200 pt-4 text-sm text-slate-900 sm:grid-cols-3"><div className="flex justify-between gap-3 sm:block"><dt className="text-slate-700">Total with HST</dt><dd className="font-semibold">{dollars(j.money.total_cents)}</dd></div><div className="flex justify-between gap-3 sm:block"><dt className="text-slate-700">Paid</dt><dd className="font-semibold">{dollars(j.money.paid_cents)}</dd></div>{j.money.balance_cents === null ? null : <div className="flex justify-between gap-3 sm:block"><dt className="text-slate-700">Left to pay</dt><dd className="font-semibold">{dollars(Math.max(j.money.balance_cents, 0))}</dd></div>}</dl>
        {j.refunds.length ? <ul className="mt-4 space-y-1 text-sm text-slate-900" data-testid="job-refunds">{j.refunds.map((r, i) => <li key={i}>{r.done ? `${dollars(r.cents)} went back to you on ${dateTo(r.at)}.` : `${dollars(r.cents)} is coming back to you. We email you when it is on its way.`}</li>)}</ul> : null}
        {j.money.invoices.length ? <ul className="mt-4 text-sm">{j.money.invoices.map((i) => <li key={i.number} className="flex flex-wrap items-center gap-x-2"><Link href={`/invoice/${i.token}`} className="inline-flex min-h-11 items-center text-teal-800 underline">Invoice {i.number}</Link> {dollars(i.amount_cents)}, {(INVOICE_STATUS[i.status] ?? i.status).toLowerCase()}</li>)}</ul> : j.status === 'cancelled' ? null : <p className="mt-4 text-sm text-slate-700">The invoice for the rest comes by email when the job is done.</p>}
      </Card>
      <JobMore email={email} jobId={j.id} />
      {j.can_rate ? (
        <div data-testid="rate-job"><Card title="How did we do?">
          {j.my_rating ? <p className="mb-3 text-sm text-slate-700">You gave this job {j.my_rating.stars} of 5. Thank you. You can change it below.</p> : <p className="mb-3 text-sm text-slate-700">Rate the work from 1 to 5. We read every rating.</p>}
          <ClientForm action={rateJob} label={j.my_rating ? 'Change my rating' : 'Send my rating'} hidden={{ job_id: j.id }} tone="quiet">
            <label className="block text-sm font-semibold">Stars<select name="stars" defaultValue={String(j.my_rating?.stars ?? 5)} className={field}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></label>
            <label className="block text-sm font-semibold">Anything to add (optional)<textarea name="note" rows={2} maxLength={1000} defaultValue={j.my_rating?.note ?? ''} className="mt-1 block w-full rounded-md border border-border p-2" /></label>
          </ClientForm>
          {j.my_rating && j.my_rating.stars >= 4 && j.review_url ? <p className="mt-3 text-sm"><a href={j.review_url} target="_blank" rel="noopener noreferrer" className="text-teal-800 underline">Share your review of CleanGuys on Google</a></p> : null}
        </Card></div>
      ) : null}
      {j.tip_token ? (
        <Card title="Thank your crew">
          <p className="text-sm text-slate-700">{j.tipped_cents > 0 ? `You tipped ${dollars(j.tipped_cents)}. Thank you.` : 'Happy with the work? A tip goes to the crew who did it and the person who booked it.'}</p>
          <a href={`/tip/${j.tip_token}?from=account`} className={`mt-3 ${quietButton}`}>Add a tip</a></Card>
      ) : null}
      {photos.length ? (
        <Card title="Before and after">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{photos.map((p) => <Image key={p.id} src={p.url} alt={`${p.photo_type === 'after' ? 'After' : 'Before'} the work`} width={400} height={300} unoptimized className="h-36 w-full rounded-lg object-cover" />)}</div></Card>
      ) : null}
      {j.messages.length ? (
        <Card title="Messages">
          <ul className="space-y-2 text-sm">{j.messages.map((m) => <li key={m.id}><span className="text-slate-700">{m.from === 'customer' ? 'You' : m.from === 'fleet' ? 'Your crew' : 'CleanGuys'} · {dateTo(m.at)}</span><p className="whitespace-pre-wrap">{m.body}</p></li>)}</ul></Card>
      ) : null}
      {j.changes.length ? (
        <Card title="What you asked to change">
          <ul className="space-y-1 text-sm">{j.changes.map((c, i) => <li key={i}>{c.kind === 'reschedule' ? `New date ${longDay(c.new_date)}` : `${c.hours} added hours`} · {c.status === 'waiting' ? 'waiting for our answer' : c.status}{c.answer ? `: ${c.answer}` : ''}</li>)}</ul></Card>
      ) : null}
      {!['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status) ? (
        <details className={more}><summary className={moreTop}>Someone else lets the crew in</summary>
          <div className="mt-3"><ClientForm action={saveContact} label="Save the contact" hidden={{ job_id: j.id }}>
            <p className="text-sm text-slate-700">The crew calls this person on the day if they need access. Clear both boxes to remove them.</p>
            <label className={labelCls}>Name<input name="name" defaultValue={j.alt_contact.name ?? ''} maxLength={120} className={field} /></label>
            <label className={labelCls}>Mobile phone<input name="phone" type="tel" defaultValue={phoneDisplay(j.alt_contact.phone ?? '')} className={field} /></label>
          </ClientForm></div></details>
      ) : null}
      {j.can_change ? (
        <>
          <details className={more}><summary className={moreTop}>Move the date (same price)</summary>
            <div className="mt-3"><ClientForm action={askChange} label="Ask for this date" hidden={{ job_id: j.id, kind: 'reschedule' }}>
              <label className={labelCls}>New date<input type="date" name="date" required className={field} /></label>
              <label className={labelCls}>Note (optional)<input name="note" maxLength={500} className={field} /></label>
            </ClientForm></div></details>
          <details className={more}><summary className={moreTop}>Add hours to the job</summary>
            <div className="mt-3"><ClientForm action={askChange} label="Ask for more time" hidden={{ job_id: j.id, kind: 'add_hours' }}>
              <p className="text-sm text-slate-700">Each added hour is {dollars(j.added_hour_cents)} before HST. We confirm before anything is added.</p>
              <label className={labelCls}>Hours<select name="hours" className={field}>{[1, 2, 3, 4, 6, 8].map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
              <label className={labelCls}>What else should we do?<input name="note" maxLength={500} className={field} /></label>
            </ClientForm></div></details>
          <details className={more}><summary className={moreTop}>Cancel the job</summary>
            <div className="mt-3"><ClientForm action={cancelJob} label="Cancel the job" tone="quiet" hidden={{ job_id: j.id, fee: String(j.cancel.fee_cents) }}>
              <p className="text-sm text-slate-700">{j.cancel.fee_cents > 0 ? `Cancelling now keeps ${dollars(j.cancel.fee_cents)} of your deposit (${j.cancel.fee_pct}% of the total, as your agreement says)${j.cancel.refund_cents > 0 ? ` and refunds ${dollars(j.cancel.refund_cents)}` : ''}.` : j.cancel.paid_cents > 0 ? `Cancelling now is free: your ${dollars(j.cancel.paid_cents)} comes back to your card.` : 'Cancelling now is free.'}</p>
              <label className={labelCls}>Reason (optional)<input name="reason" maxLength={300} className={field} /></label>
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="confirm" className="mt-1 h-5 w-5 accent-teal-700" /><span>I want to cancel on these terms.</span></label>
            </ClientForm></div></details>
        </>
      ) : null}
      {j.updates.length ? <Card title="Updates"><ul className="space-y-1 text-sm">{j.updates.map((u, i) => <li key={i}><span className="text-slate-700">{dateTo(u.at)}</span> {u.label}</li>)}</ul></Card> : null}
      </div>
    </>
  );
}
