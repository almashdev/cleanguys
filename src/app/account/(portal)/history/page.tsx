import Link from 'next/link';
import { card, INVOICE_STATUS, JOB_STATUS, QUOTE_STATUS } from '@/features/client/labels';
import { server } from '@/lib/db';
import { dateTo } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { clientEmail } from '@/server/client';
import type { Account } from '@/features/client/labels';

const DONE = new Set(['completed', 'invoiced', 'paid', 'cancelled']);
export default async function History({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const email = (await clientEmail())!;
  const [a, sp] = await Promise.all([server<Account>('client_account', { email }), searchParams]);
  const jobs = a.jobs.filter((j) => DONE.has(j.status));
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">History</h1>
      {sp.paid ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Thank you. Your payment is received.</p> : null}
      <section aria-labelledby="past"><h2 id="past" className="mb-2 text-sm font-semibold text-gray-800">Past jobs</h2>
        {jobs.length ? <div className="space-y-2">{jobs.map((j) => <Link key={j.id} href={`/account/jobs/${j.id}`} className={`${card} flex items-center justify-between hover:border-teal-600`}><span><span className="font-medium">{j.service}</span><span className="block text-xs text-gray-600">Job {j.job_number}{j.date ? ` · ${longDay(j.date)}` : ''}</span></span><span className="text-sm">{dollars(j.total_cents)} · {JOB_STATUS[j.status] ?? j.status}</span></Link>)}</div> : <p className="text-sm text-gray-700">No past job yet.</p>}
      </section>
      <section aria-labelledby="inv"><h2 id="inv" className="mb-2 text-sm font-semibold text-gray-800">Invoices</h2>
        {a.invoices.length ? <div className="space-y-2">{a.invoices.map((i) => <Link key={i.number} href={`/invoice/${i.token}`} className={`${card} flex items-center justify-between hover:border-teal-600`}><span><span className="font-medium">Invoice {i.number}</span><span className="block text-xs text-gray-600">{i.paid_at ? `paid ${dateTo(i.paid_at)}` : i.due_date ? `due ${longDay(i.due_date)}` : ''}</span></span><span className="text-sm">{dollars(i.amount_cents)} · {INVOICE_STATUS[i.status] ?? i.status}</span></Link>)}</div> : <p className="text-sm text-gray-700">No invoice yet.</p>}
      </section>
      <section aria-labelledby="oldq"><h2 id="oldq" className="mb-2 text-sm font-semibold text-gray-800">Quotes</h2>
        {a.quotes.length ? <ul className="space-y-1 text-sm">{a.quotes.map((q) => <li key={q.number}><Link href={`/q/${q.token}`} className="text-teal-800 underline">Quote {q.number}</Link> · {q.service} · {dollars(q.total_cents)} · {QUOTE_STATUS[q.status] ?? q.status}</li>)}</ul> : <p className="text-sm text-gray-700">No quote yet.</p>}
      </section>
    </div>
  );
}
