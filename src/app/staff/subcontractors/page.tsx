import Link from 'next/link';
import { plainWord } from '@/features/admin/words';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { STATUS_WORDS, STEP_LABEL } from '@/features/subs/labels';
import { door, Refusal } from '@/lib/db';
import { longDay } from '@/lib/money';
import { requireStaff } from '@/server/session';

interface Row { id: string; name: string; status: string; paused_reason: string | null; contact_name: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null;
  open_flags: number; docs_waiting: number; next_expiry: string | null; steps: Record<string, boolean>; applied_at: string; site: string | null; first_choice: boolean }
const FILTERS = [['all', 'All'], ['applied', 'Applications'], ['onboarding', 'Setting up'], ['active', 'Active'], ['paused', 'Paused']] as const;

// The subcontractor companies that do CleanGuys' jobs: applications to answer, companies setting up, the active
// ones with their rating, open flags and next document expiry. Dispatch decide; Sales and Finance read.
export default async function Subcontractors({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const me = await requireStaff('/staff/subcontractors');
  const asked = (await searchParams).filter;
  const filter = FILTERS.some(([k]) => k === asked) ? asked! : 'all';
  let rows: Row[];
  try { rows = await door<Row[]>(me, 'staff_read', 'subs', { filter }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  return (
    <>
      <PageTitle title="Subcontractors" sub="The companies that do our jobs. Active once every onboarding step is done." />
      <nav aria-label="Subcontractor filter" className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([k, l]) => <Link key={k} href={`/staff/subcontractors?filter=${k}`} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${k === filter ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800'}`}>{l}</Link>)}</nav>
      <Card title={`${rows.length} compan${rows.length === 1 ? 'y' : 'ies'}`}>
        {rows.length === 0 ? <Empty>No company here yet.</Empty> : (
          <Listed id="subcontractors" filters={['Status', 'State']} by={rows.map((r) => ({ Company: r.name, Applied: when(r.applied_at), Status: r.status === 'pending' ? 'applied' : r.status, State: r.docs_waiting ? 'Documents to check' : r.open_flags ? 'Open flag' : 'Nothing open' }))}><ul className="divide-y divide-slate-100" data-testid="subs-list">{rows.map((r) => {
            const left = Object.entries(r.steps).filter(([, ok]) => !ok).map(([k]) => STEP_LABEL[k] ?? k);
            return (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0"><Link href={`/staff/subcontractors/${r.id}`} className="font-semibold text-slate-900 underline">{r.name}</Link> <span className="text-sm text-slate-700">{r.contact_name ?? ''}</span>
                  <p className="text-sm text-slate-700">{[r.first_choice ? 'First choice' : null, r.services.map(plainWord).join(', '), r.areas.length ? `${r.areas.length} area${r.areas.length === 1 ? '' : 's'}` : null, r.rating ? `${Number(r.rating).toFixed(1)} of 5 (${r.review_count})` : null,
                    r.open_flags ? `${r.open_flags} open flag${r.open_flags === 1 ? '' : 's'}` : null, r.docs_waiting ? `${r.docs_waiting} document${r.docs_waiting === 1 ? '' : 's'} to check` : null,
                    r.next_expiry ? `documents good until ${longDay(r.next_expiry)}` : null, r.site ? `partner site ${r.site}` : null].filter(Boolean).join(' · ')}</p>
                  {r.status === 'onboarding' && left.length ? <p className="text-sm text-slate-700">Left: {left.join(', ')}</p> : null}
                </div>
                <span title={STATUS_WORDS[r.status]}><Pill value={r.status === 'pending' ? 'applied' : r.status} /></span>
              </li>);
          })}</ul></Listed>
        )}
      </Card>
    </>
  );
}
