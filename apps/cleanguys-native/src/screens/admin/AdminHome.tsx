import { Empty } from '../../ui/rows';
import { useGo } from '../../nav';
import { words } from '../../api';
import { cad, jobRef } from '../../api/admin';
import { Go, Page, Section, Tiles } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';
import { shortDay } from '../../ui/month';

// The site's /admin dashboard: four tiles, the jobs needing attention and the upcoming jobs.
interface Job { id: string; job_number: string | null; service_type: string; status: string; customer_email: string; scheduled_date: string | null; cleanguys_fleets: { name: string } | null }
interface Data { active: number; pending: number; completedToday: number; revenue: number; attention: Job[]; upcoming: Job[]; copy: Copy }

export function AdminHome() {
  const go = useGo();
  const r = useAdminRead<Data>('dashboard'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Dashboard'} {...r}>
      {d ? <>
        <Tiles items={[{ label: C.active, value: d.active }, { label: C.pending, value: d.pending, go: () => go('AdminJobs', { status: 'requested' }) },
          { label: C.completedToday, value: d.completedToday }, { label: C.revenue, value: cad(d.revenue), go: () => go('AdminFinancials') }]} />
        <Section title={C.attention} i={1}>
          {d.attention.length === 0 ? <Empty title={C.attentionEmpty} /> : d.attention.map((j) => (
            <Go key={j.id} title={jobRef(j)} status={j.status} detail={`${words(j.service_type)} · ${j.customer_email}`} onPress={() => go('AdminJob', { id: j.id })} />))}
        </Section>
        <Section title={C.upcoming} i={2}>
          {d.upcoming.length === 0 ? <Empty title={C.upcomingEmpty} /> : d.upcoming.map((j) => (
            <Go key={j.id} title={jobRef(j)} trailing={shortDay(j.scheduled_date)} detail={`${words(j.service_type)} · ${j.cleanguys_fleets?.name ?? C.unassigned}`} onPress={() => go('AdminJob', { id: j.id })} />))}
        </Section>
      </> : null}
    </Page>
  );
}
