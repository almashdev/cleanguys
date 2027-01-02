import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { DeskSearch } from '@/features/admin/desk-ui';
import { ActionForm } from '@/features/staff/ActionForm';
import { seeAccount } from '@/server/actions/view-as';
import { adminCustomers } from '@/features/admin/legacy';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { dateTo } from '@/lib/clock';
import { requireAdmin } from '@/server/session';
import { phoneDisplay } from '@/server/facts';

const C = ADMIN_COPY.customers;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; look?: string }> }) {
  const me = await requireAdmin('/admin/customers');
  const sp = await searchParams, q = (sp.q ?? '').trim().slice(0, 80);
  const rows = await adminCustomers(me, { q });
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      {sp.look === 'ended' ? <p role="status" className="mb-4 rounded-md bg-slate-100 p-3 text-sm font-semibold text-slate-900">{ADMIN_COPY.look.ended}</p> : null}
      <DeskSearch action="/admin/customers" label={C.find} hint={C.findHint} q={q} button={C.search} clear={C.clear} />
      <Card title={`${rows.length} ${rows.length === 1 ? 'client' : 'clients'}`}>
        {rows.length ? (
          <Listed id="desk-customers" order="newest" find={false} filters={['Kind', 'City']} by={rows.map((c) => ({ Client: c.name ?? c.email, Joined: dateTo(c.created_at), Kind: c.is_commercial ? C.commercial : C.residential, City: c.city }))}><ul className="divide-y divide-slate-100" data-testid="desk-customers">{rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{c.name ?? C.notSet}</p>
                <p className="break-words"><a href={`mailto:${c.email}`} className="underline">{c.email}</a>{c.phone ? <> · <a href={`tel:${c.phone}`} className="underline">{phoneDisplay(c.phone)}</a></> : null}</p>
                <p className="text-slate-700">{[c.is_commercial ? `${C.commercial}${c.company_name ? `, ${c.company_name}` : ''}` : C.residential, c.city, `${C.cols.joined} ${dateTo(c.created_at)}`].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">{c.jobs ? <Link href={`/admin/jobs?q=${encodeURIComponent(c.email)}`} className="inline-flex min-h-11 items-center text-teal-800 underline" aria-label={`${C.jobs}: ${c.name ?? c.email}`}>{c.jobs} {c.jobs === 1 ? 'job' : 'jobs'}</Link> : <span className="text-slate-700">No job yet</span>}
                <ActionForm action={seeAccount} label={ADMIN_COPY.look.see} tone="quiet" hidden={{ kind: 'client', id: c.id }} /></div>
            </li>))}</ul></Listed>
        ) : <Empty>{q ? C.emptyFor : C.empty}</Empty>}
      </Card>
    </>
  );
}
