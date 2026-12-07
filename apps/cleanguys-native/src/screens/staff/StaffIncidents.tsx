import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { ActForm, Go, ListPage, Pill, useRead, when } from './parts';

// The site's /staff/incidents: problems crews report on a job, open first. The answer goes to the crew company.
interface Row { id: string; job_id: string; job_number: string; kind: string; body: string; status: 'open' | 'closed'; answer: string | null; crew: string | null; created_at: string; closed_at: string | null }

export function StaffIncidents() {
  const go = useGo();
  const r = useRead<Row[]>('incidents');
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Problems on jobs" sub="What crews report from the job: a locked gate, weather, damage, extra work, safety." read={r} rows={rows}
      top={<P quiet>{`${rows.filter((x) => x.status === 'open').length} open`}</P>} empty="No problems reported." keyOf={(x) => x.id}
      render={(x) => (
        <View style={{ gap: space.s, paddingBottom: space.m }}>
          <Go title={x.job_number} detail={[x.crew, when(x.created_at)].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: x.job_id })} />
          <View style={{ flexDirection: 'row', gap: space.s }}><Pill value={x.kind} /><Pill value={x.status} /></View>
          <P>{x.body}</P>
          {x.status === 'closed' ? <P quiet>Answer: {x.answer}</P> : <ActForm name="answerIssue" label="Send answer" hidden={{ id: x.id, job_id: x.job_id }} fields={[{ k: 'answer', label: 'Answer', max: 1000, need: 'the answer' }]} onDone={r.reload} />}
        </View>
      )} />
  );
}
