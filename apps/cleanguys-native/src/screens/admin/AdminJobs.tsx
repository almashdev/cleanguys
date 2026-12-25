import { useState } from 'react';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { words } from '../../api';
import { jobAmount, jobRef, spaced } from '../../api/admin';
import { Go, ListPage } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';
import { shortDay } from '../../ui/month';

// The site's /admin/jobs: the latest 100 jobs, newest first, filtered by status (and by crew from a link).
interface Row { id: string; job_number: string | null; service_type: string; customer_email: string; cleanguys_fleets: { name: string } | null; scheduled_date: string | null; status: string; quoted_amount_cad: number | null; final_amount_cad: number | null }
interface Data { rows: Row[]; filters: string[]; copy: Copy }
const FILTERS = ['', 'requested', 'scheduled', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled'];

function List({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [status, setStatus] = useState(FILTERS.includes(params?.status ?? '') ? params!.status! : '');
  const r = useAdminRead<Data>('jobs', { status, ...(params?.fleet ? { fleet: params.fleet } : {}) }); const C = r.data?.copy ?? ({} as Copy);
  const cols = C.cols ?? {};
  // the filter chips use 'all' for the empty status (a chip needs a key); the read sends ''
  const options = (r.data?.filters ?? FILTERS).map((s) => [s || 'all', s ? spaced(s) : (C.all ?? 'All')] as const);
  return (
    <ListPage<Row> title={C.title ?? 'Jobs'} read={r} rows={r.data?.rows ?? []} keyOf={(j) => j.id} empty={C.empty ?? ''}
      filters={{ options, value: status || 'all', onChange: (v) => setStatus(v === 'all' ? '' : v) }}
      render={(j) => <Go title={`${jobRef(j)} · ${words(j.service_type)}`} status={j.status} onPress={() => go('AdminJob', { id: j.id })}
        detail={[j.customer_email, `${cols.fleet}: ${j.cleanguys_fleets?.name ?? C.notSet}`, `${cols.date}: ${shortDay(j.scheduled_date) || C.notSet}`, `${cols.amount}: ${jobAmount(j, C.notSet)}`].join(' · ')} />} />
  );
}
export const AdminJobs = beside({ opens: ['AdminJob'], title: 'Jobs', icon: 'jobs', empty: 'Choose a job to see it here.' }, List);
