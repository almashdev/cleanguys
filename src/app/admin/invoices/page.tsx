import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { DeskFilters } from '@/features/admin/desk-ui';
import { adminInvoices } from '@/features/admin/legacy';
import { plainWord } from '@/features/admin/words';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { dateTo } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { cancelDeskInvoice } from '@/server/actions/admin-desk';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.invoices;
const FILTERS = [['', C.all], ['sent', 'Sent'], ['paid', 'Paid'], ['void', 'Cancelled']] as const;

export default async function AdminInvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requireAdmin('/admin/invoices');
  const asked = (await searchParams).status ?? '';
  const status = FILTERS.some(([k]) => k === asked) ? asked : '';
  const rows = await adminInvoices(me, { status });
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <DeskFilters label={C.cols.status} items={FILTERS.map(([k, text]) => ({ href: k ? `/admin/invoices?status=${k}` : '/admin/invoices', text, on: k === status }))} />
      <Card title={`${rows.length} ${rows.length === 1 ? 'invoice' : 'invoices'}`}>
        {rows.length ? (
          <Listed id="desk-invoices" order="newest" filters={['Status']} by={rows.map((i) => ({ Client: i.customer_email, Issued: dateTo(i.created_at), Status: i.status === 'void' ? 'cancelled' : i.past_due ? C.late : i.status }))}><ul className="divide-y divide-slate-100" data-testid="desk-invoices">{rows.map((i) => (
            <li key={i.id} className="space-y-2 py-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{i.number ?? 'Invoice'} · {dollars(Math.round(Number(i.amount_cad) * 100))}</p>
                <Pill value={i.status === 'void' ? 'cancelled' : i.past_due ? C.late : i.status} />
              </div>
              <p className="break-words text-slate-700">{[i.bill_to, i.customer_email, i.title, i.cleanguys_jobs ? `${i.cleanguys_jobs.job_number}, ${plainWord(i.cleanguys_jobs.service_type)}` : null, i.paid_at ? `paid ${dateTo(i.paid_at)}` : i.due_date ? `due ${longDay(i.due_date)}` : null].filter(Boolean).join(' · ')}</p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Link href={`/invoice/${i.view_token}`} className="inline-flex min-h-11 items-center text-teal-800 underline" aria-label={`${C.view} ${i.number ?? ''}`}>{C.view}</Link>
                {i.job_id && !['paid', 'void'].includes(i.status) ? <Link href={`/staff/jobs/${i.job_id}`} className="inline-flex min-h-11 items-center text-teal-800 underline" aria-label={`${C.takePayment} for ${i.number ?? 'this invoice'}`}>{C.takePayment}</Link> : null}
                {i.job_id ? null : <Link href={`/staff/invoices?on=${i.id}`} className="inline-flex min-h-11 items-center text-teal-800 underline" aria-label={`Open ${i.number ?? 'this invoice'}`}>Open it</Link>}
                {i.job_id && !['paid', 'void'].includes(i.status) ? <ActionForm action={cancelDeskInvoice} label={C.cancel} tone="quiet" hidden={{ id: i.id }} /> : null}
              </div>
            </li>))}</ul></Listed>
        ) : <Empty>{C.empty}</Empty>}
      </Card>
    </>
  );
}
