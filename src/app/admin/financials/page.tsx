import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { adminFinancials } from '@/features/admin/legacy';
import { Card, Empty, PageTitle, Tile } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { dateTo } from '@/lib/clock';
import { dollars } from '@/lib/money';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.financials;
const cad = (n: number) => dollars(Math.round(Number(n) * 100));

export default async function AdminFinancialsPage() {
  const d = await adminFinancials(await requireAdmin('/admin/financials'));
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="space-y-6">
        <div className="grid gap-3 min-[22.5rem]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          <Tile label={C.total} value={cad(d.totalRevenue)} />
          <Tile label={C.outstanding} value={cad(d.outstanding)} href="/admin/invoices?status=sent" />
          <Tile label={C.fees} value={cad(d.platformFees)} />
          <Tile label={C.payouts} value={cad(d.fleetPayouts)} href="/staff/payouts" />
        </div>
        <Card title={C.recent}>
          {d.recent.length ? <Listed id="desk-payments" filters={['How']} by={d.recent.map((r) => ({ Client: r.client, Paid: r.paid_at ? dateTo(r.paid_at) : '', How: r.how }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="desk-payments">{d.recent.map((r, i) => <li key={i} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words">{r.job_id ? <Link className="font-semibold underline" href={`/admin/jobs/${r.job_id}`}>{r.reference}</Link> : <span className="font-semibold">{r.reference}</span>}<span className="block text-slate-700">{[r.client, r.how, r.paid_at ? dateTo(r.paid_at) : C.notSet].filter(Boolean).join(' · ')}</span></span><span className="shrink-0 font-semibold">{cad(r.amount_cad)}</span></li>)}</ul></Listed> : <Empty>{C.empty}</Empty>}
        </Card>
      </div>
    </>
  );
}
