import Link from 'next/link';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; number: string; status: string; name: string | null; service: string; total_cents: number; sent_at: string | null; expires_at: string | null; created_at: string; job_number: string | null }
const FILTERS = [['open', 'Open'], ['accepted', 'Accepted'], ['expired', 'Expired'], ['declined', 'Declined'], ['all', 'All']] as const;

export default async function Quotes({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requireStaff('/staff/quotes');
  const asked = (await searchParams).status;
  const status = FILTERS.some(([k]) => k === asked) ? asked! : 'open';
  let rows: Row[];
  try { rows = await door<Row[]>(me, 'staff_read', 'quotes', { status }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Quotes" sub="Build one from a lead. A sent quote expires by itself, after one reminder." />
      <nav aria-label="Quote filter" className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([k, l]) => <Link key={k} href={`/staff/quotes?status=${k}`} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${k === status ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800'}`}>{l}</Link>)}</nav>
      <Card title={`${rows.length} quote${rows.length === 1 ? '' : 's'}`}>
        {rows.length === 0 ? <Empty>No quotes here. Open a lead and press Build the quote.</Empty> : (
          <Listed id="quotes" order="newest" filters={['Service', 'Status']} by={rows.map((q) => ({ Client: q.name, Created: when(q.created_at), Service: q.service, Status: q.status === 'pending' ? 'draft' : q.status }))}><ul className="divide-y divide-slate-100">{rows.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><Link href={`/staff/quotes/${q.id}`} className="font-semibold text-slate-900 underline" data-guide="quote-open">{q.number}</Link> <span className="text-sm text-slate-700">{q.name ?? 'No name'} · {q.service}</span>
                <p className="text-sm text-slate-700">{[q.total_cents ? dollars(q.total_cents) : 'No price yet', q.sent_at ? `sent ${when(q.sent_at)}` : null, q.status === 'sent' && q.expires_at ? `ends ${when(q.expires_at)}` : null, q.job_number ? `job ${q.job_number}` : null].filter(Boolean).join(' · ')}</p></div>
              <Pill value={q.status === 'pending' ? 'draft' : q.status} />
            </li>))}</ul></Listed>
        )}
      </Card>
    </>
  );
}
