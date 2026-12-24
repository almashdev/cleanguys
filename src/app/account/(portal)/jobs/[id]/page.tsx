import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { card, INVOICE_STATUS, JOB_STATUS, JOB_STEPS } from '@/features/client/labels';
import { server } from '@/lib/db';
import { dateTo } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { askChange, cancelJob, rateJob, saveContact } from '@/server/actions/client';
import { clientEmail } from '@/server/client';
import { JobMore } from '@/features/client/after/JobMore';
import { withSignedUrls } from '@/server/legacy-portal';

interface Job {
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null;
  preferred_date: string | null; crew: string | null; cancel_reason: string | null; alt_contact: { name: string | null; phone: string | null }; ics_token: string | null; tip_token: string | null; tipped_cents: number; lines: Array<{ label: string; quantity: number; total_cents: number }>;
  photos: Array<{ id: string; type: string; url: string | null; storage_key: string | null }>; messages: Array<{ id: string; from: string; body: string; at: string }>;
  changes: Array<{ kind: string; new_date: string | null; hours: number | null; status: string; answer: string | null; created_at: string }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; invoices: Array<{ number: string; amount_cents: number; status: string; token: string }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }> };
  my_rating: { stars: number; note: string | null } | null; can_rate: boolean; review_url: string | null;
  cancel: { fee_cents: number; fee_pct: number; refund_cents: number; paid_cents: number; hours_left: number | null }; added_hour_cents: number; can_change: boolean; updates: Array<{ label: string; at: string }>;
}
const hhmm = (t: string | null) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) : '');

export default async function ClientJob({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const email = (await clientEmail())!;
  const j = await server<Job | null>('client_job', { email, id });
  if (!j) notFound();
  const photos = await withSignedUrls(j.photos.map((p) => ({ ...p, photo_type: p.type })));
  const step = JOB_STEPS.indexOf((j.status === 'assigned' ? 'scheduled' : j.status === 'invoiced' ? 'completed' : j.status) as (typeof JOB_STEPS)[number]);
  const addr = [j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ');
  return (
    <div className="space-y-6">
      <p className="text-sm"><Link href="/account" className="text-teal-800 underline">Your account</Link> / Job {j.job_number}</p>
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-xl font-semibold">{j.service}</h1><span className="rounded-full bg-teal-50 px-2 py-0.5 text-sm text-teal-900">{JOB_STATUS[j.status] ?? j.status}</span></div>
      {j.status !== 'cancelled' && step >= 0 ? (
        <ol className="flex gap-1" aria-label="Progress">{JOB_STEPS.map((s, i) => <li key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-teal-600' : 'bg-gray-200'}`}><span className="sr-only">{JOB_STATUS[s]}{i <= step ? ', done' : ''}</span></li>)}</ol>
      ) : null}
      <section className={card}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-gray-600">Date</dt><dd className="font-medium">{j.date ? `${longDay(j.date)}${j.start ? `, ${hhmm(j.start)}${j.end ? ` to ${hhmm(j.end)}` : ''}` : ''}` : j.preferred_date ? `You asked for ${longDay(j.preferred_date)}; we confirm by email` : 'Date to be confirmed'}</dd></div>
          <div><dt className="text-gray-600">Crew</dt><dd className="font-medium">{j.crew ?? 'Being assigned'}</dd></div>
          <div><dt className="text-gray-600">Address</dt><dd className="font-medium">{addr || 'On file'}</dd></div>
          <div><dt className="text-gray-600">Job number</dt><dd className="font-medium">{j.job_number}</dd></div>
        </dl>
        {j.cancel_reason ? <p className="mt-3 text-sm">Cancelled: {j.cancel_reason}</p> : null}
        {j.ics_token ? <p className="mt-3 text-sm"><a href={`/api/job-ics/${j.ics_token}`} className="text-teal-800 underline">Add the job to your calendar</a></p> : null}
      </section>
      <section className={card} aria-labelledby="money"><h2 id="money" className="mb-2 text-sm font-semibold">The work and the money</h2>
        <ul className="space-y-1 text-sm">{j.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{dollars(l.total_cents)}</span></li>)}
          {j.money.charges.map((c, i) => <li key={`c${i}`} className="flex justify-between"><span>{c.label} (with HST)</span><span>{dollars(c.amount_cents + c.tax_cents)}</span></li>)}</ul>
        <dl className="mt-3 grid gap-2 border-t pt-3 text-sm sm:grid-cols-3"><div><dt className="text-gray-600">Total with HST</dt><dd className="font-semibold">{dollars(j.money.total_cents)}</dd></div><div><dt className="text-gray-600">Paid</dt><dd className="font-semibold">{dollars(j.money.paid_cents)}</dd></div><div><dt className="text-gray-600">Left to pay</dt><dd className="font-semibold">{dollars(Math.max(j.money.balance_cents, 0))}</dd></div></dl>
        {j.money.invoices.length ? <ul className="mt-3 space-y-1 text-sm">{j.money.invoices.map((i) => <li key={i.number}><Link href={`/invoice/${i.token}`} className="text-teal-800 underline">Invoice {i.number}</Link> · {dollars(i.amount_cents)} · {INVOICE_STATUS[i.status] ?? i.status}</li>)}</ul> : j.money.total_cents > 0 ? <p className="mt-3 text-sm text-gray-700">Your invoice for the balance comes by email when the job is done.</p> : null}
      </section>
      <JobMore email={email} jobId={j.id} />
      {j.can_rate ? (
        <section className={card} aria-labelledby="rate" data-testid="rate-job"><h2 id="rate" className="mb-2 text-sm font-semibold">How did we do?</h2>
          {j.my_rating ? <p className="mb-3 text-sm text-gray-700">You gave this job {j.my_rating.stars} of 5. Thank you. You can change it below.</p> : <p className="mb-3 text-sm text-gray-700">Rate the work from 1 to 5. Dispatch read every rating.</p>}
          <ClientForm action={rateJob} label={j.my_rating ? 'Change my rating' : 'Send my rating'} hidden={{ job_id: j.id }} tone="quiet">
            <label className="block text-sm font-semibold">Stars<select name="stars" defaultValue={String(j.my_rating?.stars ?? 5)} className="mt-1 block min-h-12 rounded-md border border-gray-300 bg-white px-3">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></label>
            <label className="block text-sm font-semibold">Anything to add (optional)<textarea name="note" rows={2} maxLength={1000} defaultValue={j.my_rating?.note ?? ''} className="mt-1 block w-full rounded-md border border-gray-300 p-2" /></label>
          </ClientForm>
          {j.my_rating && j.my_rating.stars >= 4 && j.review_url ? <p className="mt-3 text-sm"><a href={j.review_url} target="_blank" rel="noopener noreferrer" className="text-teal-800 underline">Share your review of CleanGuys on Google</a></p> : null}
        </section>
      ) : null}
      {j.tip_token ? (
        <section className={card} aria-labelledby="tip"><h2 id="tip" className="mb-2 text-sm font-semibold">Thank your crew</h2>
          <p className="text-sm text-gray-700">{j.tipped_cents > 0 ? `You tipped ${dollars(j.tipped_cents)}. Thank you.` : 'Happy with the work? A tip goes to the crew who did it and the person who booked it.'}</p>
          <a href={`/tip/${j.tip_token}?from=account`} className="mt-3 inline-flex min-h-12 items-center rounded-md border border-border bg-background px-6 font-semibold text-foreground">Add a tip</a></section>
      ) : null}
      {photos.length ? (
        <section aria-labelledby="photos"><h2 id="photos" className="mb-2 text-sm font-semibold">Before and after</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{photos.map((p) => <Image key={p.id} src={p.url} alt={`${p.photo_type === 'after' ? 'After' : 'Before'} the work`} width={400} height={300} unoptimized className="h-36 w-full rounded-lg object-cover" />)}</div></section>
      ) : null}
      {j.messages.length ? (
        <section aria-labelledby="msgs" className={card}><h2 id="msgs" className="mb-2 text-sm font-semibold">Messages</h2>
          <ul className="space-y-2 text-sm">{j.messages.map((m) => <li key={m.id}><span className="text-gray-600">{m.from === 'customer' ? 'You' : m.from === 'fleet' ? 'Your crew' : 'CleanGuys'} · {dateTo(m.at)}</span><p className="whitespace-pre-wrap">{m.body}</p></li>)}</ul></section>
      ) : null}
      {j.changes.length ? (
        <section aria-labelledby="changes"><h2 id="changes" className="mb-2 text-sm font-semibold">Your change requests</h2>
          <ul className="space-y-1 text-sm">{j.changes.map((c, i) => <li key={i}>{c.kind === 'reschedule' ? `New date ${longDay(c.new_date)}` : `${c.hours} added hours`} · {c.status === 'waiting' ? 'waiting for our answer' : c.status}{c.answer ? `: ${c.answer}` : ''}</li>)}</ul></section>
      ) : null}
      {!['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status) ? (
        <details className={card}><summary className="cursor-pointer font-semibold">Someone else lets the crew in</summary>
          <div className="mt-3"><ClientForm action={saveContact} label="Save the contact" hidden={{ job_id: j.id }}>
            <p className="text-sm text-gray-700">The crew calls this person on the day if they need access. Clear both boxes to remove them.</p>
            <label className={labelCls}>Name<input name="name" defaultValue={j.alt_contact.name ?? ''} maxLength={120} className={field} /></label>
            <label className={labelCls}>Mobile phone<input name="phone" type="tel" defaultValue={j.alt_contact.phone ?? ''} className={field} /></label>
          </ClientForm></div></details>
      ) : null}
      {j.can_change ? (
        <>
          <details className={card}><summary className="cursor-pointer font-semibold">Move the date (same price)</summary>
            <div className="mt-3"><ClientForm action={askChange} label="Ask for this date" hidden={{ job_id: j.id, kind: 'reschedule' }}>
              <label className={labelCls}>New date<input type="date" name="date" required className={field} /></label>
              <label className={labelCls}>Note (optional)<input name="note" maxLength={500} className={field} /></label>
            </ClientForm></div></details>
          <details className={card}><summary className="cursor-pointer font-semibold">Add hours to the job</summary>
            <div className="mt-3"><ClientForm action={askChange} label="Ask for more time" hidden={{ job_id: j.id, kind: 'add_hours' }}>
              <p className="text-sm text-gray-700">Each added hour is {dollars(j.added_hour_cents)} before HST. We confirm before anything is added.</p>
              <label className={labelCls}>Hours<select name="hours" className={field}>{[1, 2, 3, 4, 6, 8].map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
              <label className={labelCls}>What else should we do?<input name="note" maxLength={500} className={field} /></label>
            </ClientForm></div></details>
          <details className={card}><summary className="cursor-pointer font-semibold">Cancel the job</summary>
            <div className="mt-3"><ClientForm action={cancelJob} label="Cancel the job" tone="quiet" hidden={{ job_id: j.id, fee: String(j.cancel.fee_cents) }}>
              <p className="text-sm text-gray-700">{j.cancel.fee_cents > 0 ? `Cancelling now keeps ${dollars(j.cancel.fee_cents)} of your deposit (${j.cancel.fee_pct}% of the total, as your agreement says)${j.cancel.refund_cents > 0 ? ` and refunds ${dollars(j.cancel.refund_cents)}` : ''}.` : j.cancel.paid_cents > 0 ? `Cancelling now is free: your ${dollars(j.cancel.paid_cents)} comes back to your card.` : 'Cancelling now is free.'}</p>
              <label className={labelCls}>Reason (optional)<input name="reason" maxLength={300} className={field} /></label>
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="confirm" className="mt-1 h-5 w-5" /><span>I want to cancel on these terms.</span></label>
            </ClientForm></div></details>
        </>
      ) : null}
      {j.updates.length ? <section aria-labelledby="up"><h2 id="up" className="mb-2 text-sm font-semibold">Updates</h2><ul className="space-y-1 text-sm">{j.updates.map((u, i) => <li key={i}><span className="text-gray-600">{dateTo(u.at)}</span> {u.label}</li>)}</ul></section> : null}
    </div>
  );
}
