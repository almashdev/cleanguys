import { Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { cad } from '../../api/admin';
import { longDay } from '../../api/staff';
import { Page, Section, Tiles } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';

// The site's /admin/financials: revenue, what is outstanding, this month's fees and crew payouts, the latest payments.
interface Data { totalRevenue: number; outstanding: number; platformFees: number; fleetPayouts: number; recent: Array<{ amount_cad: number; paid_at: string | null }>; copy: Copy }

export function AdminFinancials() {
  const r = useAdminRead<Data>('financials'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Financials'} {...r}>
      {d ? <>
        <Tiles items={[{ label: C.total, value: cad(d.totalRevenue) }, { label: C.outstanding, value: cad(d.outstanding) }, { label: C.fees, value: cad(d.platformFees) }, { label: C.payouts, value: cad(d.fleetPayouts) }]} />
        <Section title={C.recent} i={1}>
          {d.recent.length === 0 ? <Empty title={C.empty} /> : d.recent.map((p, i) => <Row key={i} title={cad(p.amount_cad)} detail={p.paid_at ? longDay(p.paid_at) : C.notSet} />)}
        </Section>
      </> : null}
    </Page>
  );
}
