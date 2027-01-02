import Link from 'next/link';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

// From CarmaCars Search: one box for leads, clients, quotes, jobs and crew companies.
interface Hit { kind: string; title: string; sub: string; url: string }
export default async function StaffSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireStaff('/staff/search');
  const q = ((await searchParams).q ?? '').slice(0, 80);
  let hits: Hit[] = [], refused = '';
  try { hits = q.trim().length >= 2 ? await door<Hit[]>(me, 'staff_read', 'search', { q }) : []; } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title="Search" /><Empty>{refused}</Empty></>;
  return (
    <>
      <PageTitle title={COPY.search.title} sub={COPY.search.sub} />
      <form action="/staff/search" className="mb-4 flex flex-wrap gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">Search</span><input name="q" defaultValue={q} maxLength={80} autoComplete="off" placeholder="Name, email, phone or number" className="min-h-11 w-full rounded-md border border-slate-300 px-3" /></label>
        <button type="submit" className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Search</button>
      </form>
      {q.trim().length < 2 ? <Empty>{COPY.search.short}</Empty> : (
        <Card title={`${hits.length} found`}>
          {hits.length === 0 ? <Empty>Nothing matches “{q}”.</Empty> : (
            <ul className="today-rows" data-testid="search-results">
              {hits.map((h) => <li key={`${h.kind}-${h.url}`} className="today-row"><div className="today-row__main"><Link href={h.url} className="today-row__open">{h.title}</Link> <span className="text-xs font-semibold uppercase text-slate-700">{h.kind}</span><p className="text-sm text-slate-700">{h.sub}</p></div></li>)}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
