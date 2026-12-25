import { INVOICE_STATUS, JOB_STATUS, QUOTE_STATUS, type Account } from '@/features/client/labels';
import { LinkRow, rows } from '@/features/client/parts';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { dateTo } from '@/lib/clock';
import { server } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { clientEmail } from '@/server/client';

const DONE = new Set(['completed', 'invoiced', 'paid', 'cancelled']);
export default async function History({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const email = (await clientEmail())!;
  const [a, sp] = await Promise.all([server<Account>('client_account', { email }), searchParams]);
  const jobs = a.jobs.filter((j) => DONE.has(j.status));
  return (
    <>
      <PageTitle title="History" sub="Your past visits, every invoice and every quote." />
      <div className="space-y-6">
        {sp.paid ? <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">Thank you. Your payment is received.</p> : null}
        <Card title="Past visits">{jobs.length ? <ul className={rows}>{jobs.map((j) => <LinkRow key={j.id} href={`/account/jobs/${j.id}`} title={j.service} under={`Job ${j.job_number}${j.date ? `, ${longDay(j.date)}` : ''}`} right={`${dollars(j.total_cents)}, ${(JOB_STATUS[j.status] ?? j.status).toLowerCase()}`} />)}</ul> : <Empty>No past visit yet.</Empty>}</Card>
        <Card title="Invoices">{a.invoices.length ? <ul className={rows}>{a.invoices.map((i) => <LinkRow key={i.number} href={`/invoice/${i.token}`} title={`Invoice ${i.number}`} under={i.paid_at ? `Paid ${dateTo(i.paid_at)}` : i.due_date ? `Due ${longDay(i.due_date)}` : undefined} right={`${dollars(i.amount_cents)}, ${(INVOICE_STATUS[i.status] ?? i.status).toLowerCase()}`} />)}</ul> : <Empty>No invoice yet.</Empty>}</Card>
        <Card title="Quotes">{a.quotes.length ? <ul className={rows}>{a.quotes.map((q) => <LinkRow key={q.number} href={`/q/${q.token}`} title={q.service} under={`Quote ${q.number}, ${dateTo(q.created_at)}`} right={`${dollars(q.total_cents)}, ${(QUOTE_STATUS[q.status] ?? q.status).toLowerCase()}`} />)}</ul> : <Empty>No quote yet.</Empty>}</Card>
      </div>
    </>
  );
}
