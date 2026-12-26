import Link from 'next/link';
import { ClientForm } from '@/features/client/ClientForm';
import { JobSteps } from '@/features/client/JobSteps';
import { INVOICE_STATUS, JOB_STATUS, QUOTE_STATUS, type Account } from '@/features/client/labels';
import { LinkRow, mainButton, quietButton, rows } from '@/features/client/parts';
import { nextLine, tierLine } from '@/features/client/rewards';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { dateTo, slot } from '@/lib/clock';
import { server } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { setRepeat } from '@/server/actions/client';
import { AccountMore } from '@/features/client/refer/AccountMore';
import { clientEmail } from '@/server/client';

const DONE = new Set(['completed', 'invoiced', 'paid', 'cancelled']);
interface Visit { crew: string | null; start: string | null; end: string | null; address: { line1?: string; city?: string } | null; ics_token: string | null }

export default async function AccountHome({ searchParams }: { searchParams: Promise<{ requested?: string }> }) {
  const email = (await clientEmail())!;
  const [a, sp] = await Promise.all([server<Account>('client_account', { email }), searchParams]);
  const first = (a.customer?.name ?? '').split(' ')[0];
  const quotes = a.quotes.filter((q) => q.open);
  // the soonest date first; a visit with no date yet comes after the ones that have one
  const jobs = a.jobs.filter((j) => !DONE.has(j.status)).sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'));
  const toPay = a.invoices.filter((i) => i.status !== 'paid' && i.status !== 'void');
  const paid = a.invoices.filter((i) => i.status === 'paid').slice(0, 5);
  const next = jobs[0];
  const visit = next ? await server<Visit | null>('client_job', { email, id: next.id }) : null;
  const r = a.rewards;
  const more = r ? nextLine(r) : null;
  return (
    <>
      <PageTitle title={first ? `Hi ${first}` : 'Your account'} sub="Your next visit, your quotes and your invoices." />
      <div className="space-y-6">
        {sp.requested ? <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">Thanks. We got your request and will send your quote by email within one business day.</p> : null}
        {toPay.length ? (
          // density-allow: most parts show only when there is something in them: a client sees two or three
          <section aria-labelledby="pay" className="rounded-xl border border-amber-300 bg-amber-50 p-5" data-testid="to-pay">
            <h2 id="pay" className="text-base font-bold text-slate-900">To pay</h2>
            <ul className="mt-3 space-y-4">{toPay.map((i) => (
              <li key={i.number} className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-900"><span className="text-lg font-bold">{dollars(i.amount_cents)}</span><br />Invoice {i.number}{i.job_number ? `, job ${i.job_number}` : ''}{i.due_date ? `, due ${longDay(i.due_date)}` : ''}{i.status === 'overdue' ? ` (${INVOICE_STATUS.overdue})` : ''}</p>
                <Link href={`/invoice/${i.token}`} className={`${mainButton} max-sm:w-full`}>Pay {dollars(i.amount_cents)}</Link>
              </li>))}</ul>
          </section>) : null}
        {next ? (
          <section aria-labelledby="next" className="rounded-xl border-2 border-primary bg-white p-5" data-testid="next-visit">
            <h2 id="next" className="text-base font-bold text-slate-900">Your next visit</h2>
            <p className="mt-3 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">{next.date ? longDay(next.date) : 'We are setting the date'}</p>
            <p className="mt-1 text-slate-900">{next.service}{visit && slot(visit.start, visit.end) ? `, ${slot(visit.start, visit.end)}` : ''}</p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-700">Crew</dt><dd className="font-semibold text-slate-900">{visit?.crew ?? 'We tell you by email when the crew is set'}</dd></div>
              <div><dt className="text-slate-700">Address</dt><dd className="font-semibold text-slate-900">{[visit?.address?.line1, visit?.address?.city].filter(Boolean).join(', ') || 'On file'}</dd></div>
              {!next.date && next.preferred_date ? <div><dt className="text-slate-700">You asked for</dt><dd className="font-semibold text-slate-900">{longDay(next.preferred_date)}</dd></div> : null}
            </dl>
            <div className="mt-5"><JobSteps status={next.status} /></div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href={`/account/jobs/${next.id}`} data-guide="client-job-open" className={`${toPay.length ? quietButton : mainButton} max-sm:w-full`}>See or change this visit</Link>
              {visit?.ics_token && next.date ? <a href={`/api/job-ics/${visit.ics_token}`} className="inline-flex min-h-11 items-center text-sm text-teal-800 underline">Add it to your calendar</a> : null}
            </div>
          </section>
        ) : <Card title="Your next visit"><Empty>No visit is booked. {quotes.length ? 'Say yes to a quote below and we set the date.' : 'Ask for a quote and we do the rest.'} Past visits are in <Link href="/account/history" className="text-teal-800 underline">History</Link>.</Empty></Card>}
        <Card title="Quotes" action={<Link href="/account/request" data-guide="client-ask-quote" className={next || toPay.length || quotes.length ? 'inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline' : mainButton}>Ask for a quote</Link>}>
          {quotes.length || a.requests.length ? <ul className={rows}>
            {quotes.map((q) => <LinkRow key={q.number} href={`/q/${q.token}`} title={q.service} under={`Quote ${q.number}${q.expires_at ? `, open until ${dateTo(q.expires_at)}` : ''}`} right={`${dollars(q.total_cents)}, ${(QUOTE_STATUS[q.status] ?? q.status).toLowerCase()}`} />)}
            {a.requests.map((q) => <li key={q.number} className="py-2.5"><span className="font-semibold text-slate-900">{q.service}</span><span className="block text-sm text-slate-700">Request {q.number}. We are preparing your quote.</span></li>)}
          </ul> : <Empty>No open quote.</Empty>}
        </Card>
        {jobs.length > 1 ? <Card title="Also booked"><ul className={rows}>{jobs.slice(1).map((j) => <LinkRow key={j.id} href={`/account/jobs/${j.id}`} guide="client-job-open" title={j.service} under={`Job ${j.job_number}, ${j.date ? longDay(j.date) : j.preferred_date ? `asked for ${longDay(j.preferred_date)}` : 'date to be confirmed'}`} right={JOB_STATUS[j.status] ?? j.status} />)}</ul></Card> : null}
        {a.series?.length ? <Card title="Repeat visits">
          <ul className="space-y-5">{a.series.map((s) => <li key={s.id}><p className="text-sm text-slate-900"><span className="font-semibold">{s.service}</span> every {s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`}, {dollars(s.total_cents)} a visit with HST. {s.status === 'active' ? `Next visit ${longDay(s.next_on)}.` : 'Paused.'}{s.until_on ? ` Until ${longDay(s.until_on)}.` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2">{s.status === 'active' ? <ClientForm action={setRepeat} label="Pause the visits" tone="quiet" hidden={{ id: s.id, status: 'paused' }} /> : <ClientForm action={setRepeat} label="Start the visits again" tone="quiet" hidden={{ id: s.id, status: 'active' }} />}
              <ClientForm action={setRepeat} label="Stop the visits" tone="quiet" hidden={{ id: s.id, status: 'ended' }} /></div></li>)}</ul></Card> : null}
        {r ? <Card title="Rewards"><div className="space-y-1 text-sm text-slate-900" data-testid="rewards"><p className="font-semibold">{tierLine(r)}</p>{more ? <p className="text-slate-700">{more}</p> : null}
          {r.codes.map((c) => <p key={c.code}>{c.label}: <strong>{c.code}</strong>, one use, until {longDay(c.ends_on)}</p>)}
          {r.birthday_percent && !a.customer?.birthday ? <p><Link href="/account/settings" className="text-teal-800 underline">Add your birthday</Link> for {r.birthday_percent}% off</p> : null}</div></Card> : null}
        <AccountMore email={email} />
        {a.documents.length || paid.length ? <Card title="Documents and invoices">
          <ul className={rows} data-testid="documents">
            {a.documents.map((d) => <li key={d.id}><a href={`/account/documents/${d.id}`} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-md px-2 py-2.5 hover:bg-slate-50"><span className="min-w-0"><span className="block font-semibold text-teal-800 underline">Signed service agreement</span><span className="block text-sm text-slate-700">{d.subject.replace('quote:', 'Quote ')}, {dateTo(d.created_at)}</span></span><span className="shrink-0 text-sm font-semibold text-slate-900">PDF</span></a></li>)}
            {paid.map((i) => <LinkRow key={i.number} href={`/invoice/${i.token}`} title={`Invoice ${i.number}`} under={i.paid_at ? `Paid ${dateTo(i.paid_at)}` : 'Paid'} right={dollars(i.amount_cents)} />)}
          </ul></Card> : null}
        {a.updates.length ? <Card title="Latest updates" action={<Link href="/account/notifications" className="inline-flex min-h-11 items-center text-sm text-teal-800 underline">See all</Link>}>
          <ul className="space-y-2 text-sm text-slate-900">{a.updates.slice(0, 5).map((u, i) => <li key={i}><span className="text-slate-700">{dateTo(u.at)}</span> {u.label}{u.number ? `, ${u.number}` : ''}</li>)}</ul></Card> : null}
      </div>
    </>
  );
}
