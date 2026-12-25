import { View } from 'react-native';
import { H2, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { DONE_JOB, dateTo } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';
import { ListScreen, Loaded, SummaryCard, cl, toneOf, useLoad, type ListItem } from './parts';
import { shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

const GROUPS = [{ id: 'past', label: 'Past jobs' }, { id: 'inv', label: 'Invoices' }, { id: 'oldq', label: 'Quotes' }];
/** History: past jobs, every invoice and every quote, as the website's page. */
export function ClientHistory() {
  const go = useGo(); const s = useLoad(cl.account);
  return (
    <Loaded s={s}>{(a) => {
      const L = a.labels; const jobs = a.jobs.filter((j) => DONE_JOB.has(j.status));
      const head = (id: string, t: string): ListItem => ({ key: `h-${id}`, group: id, text: t, heading: true, node: <H2>{t}</H2> });
      const none = (id: string, t: string): ListItem => ({ key: `n-${id}`, group: id, text: '', heading: true, node: <P>{t}</P> });
      const items: ListItem[] = [head('past', 'Past jobs'), ...(jobs.length ? jobs.map((j) => ({ key: j.id, group: 'past', text: `${j.service} ${j.job_number}`, node: <SummaryCard title={j.service} detail={`Job ${j.job_number}${j.date ? `, ${shortDay(j.date)}` : ''}`} right={money(j.total_cents)} status={L.job[j.status] ?? j.status} tone={toneOf(j.status)} onPress={() => go('ClientJob', { id: j.id })} /> })) : [none('past', 'No past job yet.')]),
        head('inv', 'Invoices'), ...(a.invoices.length ? a.invoices.map((i) => ({ key: i.id, group: 'inv', text: `invoice ${i.number}`, node: <SummaryCard title={`Invoice ${i.number}`} detail={i.paid_at ? `paid ${dateTo(i.paid_at)}` : i.due_date ? `due ${shortDay(i.due_date)}` : ''} right={money(i.amount_cents)} status={L.invoice[i.status] ?? i.status} tone={toneOf(i.status)} onPress={() => go('ClientInvoice', { token: i.token })} /> })) : [none('inv', 'No invoice yet.')]),
        head('oldq', 'Quotes'), ...(a.quotes.length ? a.quotes.map((q) => ({ key: q.number, group: 'oldq', text: `quote ${q.number} ${q.service}`, node: <SummaryCard title={`Quote ${q.number}`} detail={q.service} right={money(q.total_cents)} status={L.quote[q.status] ?? q.status} tone={toneOf(q.status)} onPress={() => go('ClientQuote', { token: q.token })} /> })) : [none('oldq', 'No quote yet.')])];
      return <ListScreen items={items} groups={GROUPS} onRefresh={s.load} onNew={() => go('ClientRequest')} newLabel="Quote" header={<View style={{ gap: space.s }}><Title>History</Title></View>} empty={<Empty title="Nothing yet" />} />;
    }}</Loaded>
  );
}
