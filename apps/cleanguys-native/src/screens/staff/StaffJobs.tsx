import { useState } from 'react';
import { Button, P } from '@almash/kit/native-app/ui';
import { dollars, n } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { Go, ListPage, useRead } from './parts';
import { GuideTarget } from '../../guide-target';
import { shortDay } from '../../ui/month';

// The site's /staff/jobs: the Dispatch list. Booked jobs that still need a crew and a date first, then everything open.
interface Row { id: string; job_number: string; status: string; service: string; client: string | null; city: string | null; date: string | null; preferred_date: string | null; crew: string | null; total_cents: number; waiting_changes: number }
const FILTERS = [['unscheduled', 'To schedule'], ['open', 'Open'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['all', 'All']] as const;

function List({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [filter, setFilter] = useState(FILTERS.some(([k]) => k === params?.filter) ? params!.filter! : 'unscheduled');
  const [q, setQ] = useState((params?.q ?? '').slice(0, 80));
  const r = useRead<Row[]>('jobs', { filter, q });
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Jobs" sub="A quote the client accepts lands here to schedule, with a To-do for Dispatch. The client's change requests show on each job." read={r} rows={rows}
      filters={{ options: FILTERS, value: filter, onChange: setFilter }} search={q} onSearch={setQ}
      top={<><P quiet>Pull down to find a job: job number, client, email, phone, street.</P><P>{`${n(rows.length, 'job')}${q ? ` matching "${q}"` : ''}`}</P>{q ? <Button kind="quiet" title="Clear" onPress={() => setQ('')} /> : null}</>}
      empty="No jobs here." keyOf={(j) => j.id}
      render={(j) => <GuideTarget name={j.id === rows[0]?.id ? 'job-open' : `job-open-${j.id}`} page="/staff/jobs"><Go title={`${j.job_number} · ${j.client ?? 'Client'}`} status={j.status} onPress={() => go('StaffJob', { id: j.id })}
        detail={[j.service + (j.city ? ` · ${j.city}` : ''), j.date ? shortDay(j.date) : j.preferred_date ? `asks for ${shortDay(j.preferred_date)}` : 'no date yet', j.crew ?? 'no crew yet', dollars(j.total_cents), j.waiting_changes ? `${j.waiting_changes} change asked` : null].filter(Boolean).join(' · ')} /></GuideTarget>} />
  );
}
export const StaffJobs = beside({ opens: ['StaffJob'], title: 'Jobs', icon: 'jobs', empty: 'Choose a job to see it here.' }, List);
