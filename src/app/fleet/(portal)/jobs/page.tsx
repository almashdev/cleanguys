import { DeskFilters } from '@/features/admin/desk-ui';
import { FLEET_COPY, FLEET_JOB_FILTERS, FLEET_STATUS_WORDS } from '@/features/site-pages/fleet';
import { FleetJobRow, type CrewJobRow } from '@/features/site-pages/FleetJobRow';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { crewCall } from '@/server/legacy-portal';

const text = (s: string) => (s === 'paid' ? 'Paid by the client' : FLEET_STATUS_WORDS[s] ?? s);

export default async function FleetJobsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const asked = (await searchParams).status ?? '';
  const status = (FLEET_JOB_FILTERS as readonly string[]).includes(asked) ? asked : '';
  const { jobs } = await crewCall<{ jobs: CrewJobRow[] }>('jobs', { status });
  return (
    <>
      <PageTitle title="Jobs" sub="Every job of your company, the newest date first." />
      <DeskFilters label="Status" items={FLEET_JOB_FILTERS.map((s) => ({ href: s ? `/fleet/jobs?status=${s}` : '/fleet/jobs', text: s ? text(s) : 'All', on: s === status }))} />
      <Card title={`${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`}>{jobs.length ? <ul className="divide-y divide-slate-100" data-testid="crew-jobs">{jobs.map((j) => <FleetJobRow key={j.id} job={j} />)}</ul> : <Empty>{FLEET_COPY.noJobs}</Empty>}</Card>
    </>
  );
}
