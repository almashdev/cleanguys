import { View } from 'react-native';
import { Card, H2, Note, P } from '@almash/kit/native-app/ui';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { Go, ListPage, Pill, useRead } from './parts';
import { shortDay, slot } from '../../ui/month';

// The site's /staff/check-ins: the crew's before and after photos on each job of the last two weeks. Jobs missing a
// photo come first. Above them: the jobs of today and the next two days, and which of them are good to go.
interface Start { job_id: string; job_number: string; date: string | null; start: string | null; end: string | null; crew: string | null; client: string | null; lines: ReadyLine[] }
interface Row { job_id: string; job_number: string; status: string; date: string | null; crew: string | null; client: string | null; city: string | null; before: number; progress: number; after: number; missing: string[] }

export function StaffCheckIns() {
  const go = useGo();
  const r = useRead<Row[]>('photo_checks', { days: 14 });
  const starts = useRead<Start[]>('start_checks');
  const rows = r.data ?? [];
  const gaps = rows.filter((x) => x.missing.length > 0).length;
  return (
    <ListPage<Row> title="Check-ins" sub="Which jobs are ready to start, then the crew's before and after photos on each job of the last two weeks." read={{ ...r, reload: () => Promise.all([r.reload(), starts.reload()]) }} rows={rows}
      top={<View style={{ gap: space.m }}>
        <Card><H2>Starting today and in the next two days</H2>
          {(starts.data ?? []).length ? starts.data!.map((x) => { const s = readyState(x.lines, 'this job'); return (
            <View key={x.job_id} style={{ gap: space.xs }}>
              <Go title={x.job_number} detail={[shortDay(x.date), x.start ? slot(x.start, x.end) : 'no time yet', x.client, x.crew ?? 'no crew yet'].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: x.job_id })} />
              <Note kind={s.good ? 'ok' : 'warn'}>{s.good ? s.title : `${s.title}: ${s.missing.map((l) => l.label).join(', ')}`}</Note>
            </View>); }) : <P quiet>{starts.error ?? (starts.loading ? 'Loading.' : 'No job starts in the next two days.')}</P>}
        </Card>
        <P quiet>{`Photos: ${rows.length} jobs${gaps ? `, ${gaps} missing photos` : ''}`}</P></View>} empty="No jobs in the last two weeks." keyOf={(x) => x.job_id}
      render={(x) => (
        <View style={{ gap: space.xs }}>
          <Go title={x.job_number} detail={[x.client, x.city, shortDay(x.date), x.crew ?? 'No crew yet'].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: x.job_id })} />
          <Pill value={x.status} />
          <P>Before {x.before} · During {x.progress} · After {x.after}</P>
          {x.missing.length ? <Note kind="bad">No {x.missing.join(' or ')} photo</Note> : <Note kind="ok">Complete</Note>}
        </View>
      )} />
  );
}
