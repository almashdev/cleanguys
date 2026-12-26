import { useState } from 'react';
import { H2, P, Reveal } from '@almash/kit/native-app/ui';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { JobCard } from './JobCard';
import { crewApi, PageList, useLoad, useSearch, Waiting } from './parts';
import { Title } from '../../ui/title';

/** Jobs (/subcontractor/jobs): the schedule soonest first, then the finished jobs. Pull for search or a filter. */
function List() {
  const go = useGo();
  const { data: d, err, offline, reload } = useLoad(() => crewApi.jobs());
  const [only, setOnly] = useState<'all' | 'open' | 'done'>('all');
  const text = (j: { job_number: string; service: string; city: string | null }) => `${j.job_number} ${j.service} ${j.city ?? ''}`;
  const s = useSearch(d?.open ?? [], text);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const doneShown = s.filter(d.done, text); const q = s.searching;
  const show = (id: string) => go('CrewJob', { id });
  const items = [
    <Title key="t">Jobs</Title>, <P key="sub" quiet>{d.copy.sub}</P>,
    ...(only !== 'done' ? [<H2 key="oh">{d.copy.scheduleTitle}</H2>, ...(s.shown.length ? s.shown.map((j, i) => <Reveal key={j.id} i={i}><JobCard j={j} open={show} /></Reveal>) : [<P key="oe" quiet>{q ? 'No job matches.' : d.copy.scheduleEmpty}</P>])] : []),
    ...(only !== 'open' ? [<H2 key="dh">{d.copy.doneTitle}</H2>, ...(doneShown.length ? doneShown.map((j, i) => <Reveal key={j.id} i={i}><JobCard j={j} open={show} /></Reveal>) : [<P key="de" quiet>{q ? 'No job matches.' : d.copy.doneEmpty}</P>])] : [])
  ];
  return <PageList items={items} onRefresh={reload} header={s.bar} onSearch={s.show}
    actions={[{ id: 'open', label: 'Open jobs' }, { id: 'done', label: 'Done' }, { id: 'all', label: 'All' }]} onAction={(id) => setOnly(id as 'all' | 'open' | 'done')} />;
}
export const CrewJobs = beside({ opens: ['CrewJob'], title: 'Jobs', icon: 'jobs', empty: 'Choose a job to see it here.' }, List);
