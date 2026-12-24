import Link from 'next/link';
import { card, INVOICE_STATUS, JOB_STATUS, QUOTE_STATUS } from '@/features/client/labels';
import { server } from '@/lib/db';
import { dateTo } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { clientEmail } from '@/server/client';
import type { Account } from '@/features/client/labels';
import { ClientForm } from '@/features/client/ClientForm';
import { nextLine, tierLine } from '@/features/client/rewards';
import { setRepeat } from '@/server/actions/client';
import { AccountMore } from '@/features/client/refer/AccountMore';

const DONE = new Set(['completed', 'invoiced', 'paid', 'cancelled']);

export default async function AccountHome({ searchParams }: { searchParams: Promise<{ requested?: string }> }) {
  const email = (await clientEmail())!;
  const [a, sp] = await Promise.all([server<Account>('client_account', { email }), searchParams]);
  const first = (a.customer?.name ?? '').split(' ')[0];
  const quotes = a.quotes.filter((q) => q.open);
  const jobs = a.jobs.filter((j) => !DONE.has(j.status));
  const toPay = a.invoices.filter((i) => i.status !== 'paid' && i.status !== 'void');
  const r = a.rewards;
  const next = r ? nextLine(r) : null;
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">{first ? `Hi ${first}` : 'Your account'}</h1>
      {sp.requested ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Thanks. We got your request and will send your quote by email within one business day.</p> : null}
      {toPay.length ? (
        <section aria-labelledby="pay"><h2 id="pay" className="mb-2 text-sm font-semibold text-gray-800">To pay</h2>
          <div className="space-y-2">{toPay.map((i) => <Link key={i.number} href={`/invoice/${i.token}`} className={`${card} flex items-center justify-between hover:border-teal-600`}><span><span className="font-medium">Invoice {i.number}</span><span className="block text-xs text-gray-600">{i.job_number ? `Job ${i.job_number} · ` : ''}{i.due_date ? `due ${longDay(i.due_date)}` : ''}</span></span><span className="text-sm font-semibold">{dollars(i.amount_cents)} · {INVOICE_STATUS[i.status] ?? i.status}</span></Link>)}</div></section>
      ) : null}
      <section aria-labelledby="quotes"><h2 id="quotes" className="mb-2 text-sm font-semibold text-gray-800">Quotes</h2>
        {quotes.length || a.requests.length ? <div className="space-y-2">
          {quotes.map((q) => <Link key={q.number} href={`/q/${q.token}`} className={`${card} flex items-center justify-between hover:border-teal-600`}><span><span className="font-medium">{q.service}</span><span className="block text-xs text-gray-600">Quote {q.number}{q.expires_at ? ` · open until ${dateTo(q.expires_at)}` : ''}</span></span><span className="text-sm font-semibold">{dollars(q.total_cents)} · {QUOTE_STATUS[q.status]}</span></Link>)}
          {a.requests.map((r) => <div key={r.number} className={card}><span className="font-medium">{r.service}</span><span className="block text-xs text-gray-600">Request {r.number} · we are preparing your quote</span></div>)}
        </div> : <p className="text-sm text-gray-700">No open quote. <Link href="/account/request" className="text-teal-800 underline" data-guide="client-ask-quote">Ask for a quote</Link> in under a minute.</p>}
      </section>
      <section aria-labelledby="jobs"><h2 id="jobs" className="mb-2 text-sm font-semibold text-gray-800">Your jobs</h2>
        {jobs.length ? <div className="space-y-2">{jobs.map((j) => <Link key={j.id} href={`/account/jobs/${j.id}`} data-guide="client-job-open" className={`${card} flex items-center justify-between hover:border-teal-600`}><span><span className="font-medium">{j.service}</span><span className="block text-xs text-gray-600">Job {j.job_number} · {j.date ? longDay(j.date) : j.preferred_date ? `asked for ${longDay(j.preferred_date)}` : 'date to be confirmed'}</span></span><span className="text-sm font-semibold">{JOB_STATUS[j.status] ?? j.status}</span></Link>)}</div>
          : <p className="text-sm text-gray-700">No job booked right now. Past jobs are in <Link href="/account/history" className="text-teal-800 underline">History</Link>.</p>}
      </section>
      {r ? <section aria-labelledby="rewards"><h2 id="rewards" className="mb-2 text-sm font-semibold text-gray-800">Rewards</h2>
          <div className={`${card} space-y-1 text-sm`} data-testid="rewards"><p className="font-medium">{tierLine(r)}</p>{next ? <p className="text-gray-700">{next}</p> : null}
            {r.codes.map((c) => <p key={c.code}>{c.label}: <strong>{c.code}</strong>, one use, until {longDay(c.ends_on)}</p>)}
            {r.birthday_percent && !a.customer?.birthday ? <p><Link href="/account/settings" className="text-teal-800 underline">Add your birthday</Link> for {r.birthday_percent}% off</p> : null}</div></section> : null}
      <AccountMore email={email} />
      {a.series?.length ? <section aria-labelledby="repeats"><h2 id="repeats" className="mb-2 text-sm font-semibold text-gray-800">Repeat visits</h2>
          <ul className="space-y-2">{a.series.map((s) => <li key={s.id} className={card}><p className="text-sm"><span className="font-medium">{s.service}</span> every {s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`}, {dollars(s.total_cents)} a visit with HST. {s.status === 'active' ? `Next visit ${longDay(s.next_on)}.` : 'Paused.'}{s.until_on ? ` Until ${longDay(s.until_on)}.` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2">{s.status === 'active' ? <ClientForm action={setRepeat} label="Pause the visits" tone="quiet" hidden={{ id: s.id, status: 'paused' }} /> : <ClientForm action={setRepeat} label="Start the visits again" tone="quiet" hidden={{ id: s.id, status: 'active' }} />}
              <ClientForm action={setRepeat} label="Stop the visits" tone="quiet" hidden={{ id: s.id, status: 'ended' }} /></div></li>)}</ul></section> : null}
      {a.documents.length ? (
        <section aria-labelledby="docs"><h2 id="docs" className="mb-2 text-sm font-semibold text-gray-800">Documents</h2>
          <ul className="space-y-1 text-sm">{a.documents.map((d) => <li key={d.id}><a href={`/account/documents/${d.id}`} className="text-teal-800 underline">Signed service agreement, {d.subject.replace('quote:', 'quote ')}</a> <span className="text-gray-600">{dateTo(d.created_at)}</span></li>)}</ul></section>
      ) : null}
      {a.updates.length ? (
        <section aria-labelledby="updates"><h2 id="updates" className="mb-2 text-sm font-semibold text-gray-800">Updates</h2>
          <ul className="space-y-1 text-sm">{a.updates.slice(0, 10).map((u, i) => <li key={i}><span className="text-gray-600">{dateTo(u.at)}</span> {u.label}{u.number ? ` · ${u.number}` : ''}</li>)}</ul></section>
      ) : null}
    </div>
  );
}
