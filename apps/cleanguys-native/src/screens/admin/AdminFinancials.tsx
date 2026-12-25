import { Empty, LinkRow } from '../../ui/rows';
import { useGo } from '../../nav';
import { cad } from '../../api/admin';
import { Go, Page, Section, Tiles } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';
import { shortDay } from '../../ui/month';

// The site's /admin/financials: revenue, what is outstanding, this month's fees and crew payouts, the latest payments.
interface Data { totalRevenue: number; outstanding: number; platformFees: number; fleetPayouts: number; recent: Array<{ amount_cad: number; paid_at: string | null; reference: string; how: string | null; client: string | null; job_id: string | null }>; copy: Copy }

export function AdminFinancials() {
  const go = useGo(); const r = useAdminRead<Data>('financials'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Financials'} {...r}>
      {d ? <>
        <Tiles items={[{ label: C.total, value: cad(d.totalRevenue) }, { label: C.outstanding, value: cad(d.outstanding) }, { label: C.fees, value: cad(d.platformFees) }, { label: C.payouts, value: cad(d.fleetPayouts) }]} />
        <Section title={C.recent} i={1}>
          {d.recent.length === 0 ? <Empty title={C.empty} /> : d.recent.map((p, i) => {
            const row = { title: p.reference, trailing: cad(p.amount_cad), detail: [p.client, p.how, p.paid_at ? shortDay(p.paid_at) : C.notSet].filter(Boolean).join(' · ') };
            return p.job_id ? <Go key={i} {...row} onPress={() => go('AdminJob', { id: p.job_id! })} /> : <LinkRow key={i} {...row} />;
          })}
        </Section>
      </> : null}
    </Page>
  );
}
