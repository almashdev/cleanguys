import '@almash/kit/sign-docs/sign-docs.css';
import '@almash/kit/supplier-quotes/supplier-quotes.css';
import type { QuoteBoard, QuoteStart, QuoteWords } from '@almash/kit/supplier-quotes';
import { SupplierQuotes } from '@almash/kit/supplier-quotes/SupplierQuotes';
import { OutreachCard } from '@/features/subs/OutreachCard';
import type { Outreach } from '@/features/subs/program';
import { COPY } from '@/features/staff-ops/copy';
import { Live } from '@/features/staff/Live';
import { PageTitle, Refused } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { requireStaff } from '@/server/session';

const WORDS: QuoteWords = { api: '/api/staff/supplier-quotes', kinds: [['crew', 'Subcontractor'], ['supplies', 'Supplies'], ['other', 'Other']], buys: 'both', currencies: ['CAD', 'USD'] };

// Prices side by side (REQ-112): what companies ask for one job, and supplies. A job opens it with ?job=, filled in.
export default async function SupplierPrices({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const me = await requireStaff('/staff/supplier-prices'), id = String((await searchParams).job ?? '');
  let board: QuoteBoard;
  try { board = await door<QuoteBoard>(me, 'staff_read', 'sourcing'); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  const outreach = me.role === 'admin' ? await door<Outreach>(me, 'admin_read', 'outreach') : null;
  const j = /^[0-9a-f-]{36}$/.test(id) ? await door<{ id: string; job_number: string; service: string; lines: Array<{ label: string; quantity: number }> } | null>(me, 'staff_read', 'job', { id }) : null;
  // a job that is compared already is in the list below: the form opens for a job we have no prices for yet
  const known = j && board.items.some((i) => !i.closed && i.about?.href === `/staff/jobs/${j.id}`);
  const start: QuoteStart | undefined = j && !known ? { work: true, about_kind: 'job', about_ref: j.id, title: `${j.service}, job ${j.job_number}`, spec: j.lines.map((l) => (l.quantity > 1 ? `${l.label}, ${l.quantity}` : l.label)).join('\n').slice(0, 2000) } : undefined;
  return (<>
    <Live topics={['supplier_prices']} />
    <PageTitle title={COPY.supplierPrices.title} sub={COPY.supplierPrices.sub} />
    <SupplierQuotes board={board} words={WORDS} start={start} />
    {outreach ? <div className="mt-6"><OutreachCard o={outreach} /></div> : null}
  </>);
}
