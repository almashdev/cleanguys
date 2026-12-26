import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { ActForm, FilePhoto, Go, ListPage, Pill, useRead, when } from './parts';
import { shortDay } from '../../ui/month';

// The site's /staff/incidents: problems on a job, open first, from the crew or from the client. The answer goes to whoever
// reported it. On a finished job Dispatch can book a free visit that makes it right.
interface Row { id: string; job_id: string; job_number: string; kind: string; body: string; status: 'open' | 'closed'; answer: string | null; crew: string | null; created_at: string; closed_at: string | null;
  by: 'crew' | 'client'; photos: string[] | null; fleet_id: string | null; client: string | null; can_visit: boolean; visit: { id: string; job_number: string; date: string | null; status: string } | null }

/** The free visit that makes a job right, or a new day for it. */
function Visit({ x, done }: { x: Row; done: () => void }) {
  const crews = useRead<Array<{ id: string; name: string }>>('crews').data ?? [];
  return (
    <>
      <P quiet>A visit at the same address with no price. Nothing can be charged on it. The problem closes when the visit is done.</P>
      <ActForm key={crews.length} name="bookVisit" label={x.visit ? 'Move the visit' : 'Book a free visit'} kind="quiet" hidden={{ id: x.id }} freeTimes={{ issue_id: x.id }} onDone={done} fields={[
        { k: 'date', label: 'Day', type: 'date', need: 'the day' }, { k: 'start', label: 'From', type: 'time' }, { k: 'end', label: 'To', type: 'time' },
        { k: 'fleet_id', label: 'Crew', type: 'select', init: x.fleet_id ?? '', need: 'the crew', options: [['', 'Choose a crew'], ...crews.map((c) => [c.id, c.name] as const)] },
        { k: 'force', label: 'Book anyway when the crew is busy', type: 'switch' }]} />
    </>
  );
}

export function StaffIncidents() {
  const go = useGo();
  const r = useRead<Row[]>('incidents');
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Problems on jobs" sub="From crews on the job, and from clients after it. An open problem holds the crew's payout." read={r} rows={rows}
      top={<P quiet>{`${rows.filter((x) => x.status === 'open').length} open`}</P>} empty="No problems reported." keyOf={(x) => x.id}
      render={(x) => (
        <View style={{ gap: space.s }}>
          <Go title={x.job_number} detail={[x.by === 'client' ? `Client: ${x.client ?? 'no name'}` : null, x.crew ? (x.by === 'client' ? `crew ${x.crew}` : x.crew) : null, when(x.created_at)].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: x.job_id })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Pill value={x.kind} /><Pill value={x.status} /></View>
          <P>{x.body}</P>
          {x.photos?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{x.photos.map((k, i) => <View key={k} style={{ flexBasis: 140, flexGrow: 1, maxWidth: 240 }}><FilePhoto fileKey={k} alt={`Photo ${i + 1} of the problem`} /></View>)}</View> : null}
          {x.visit ? <Go title={`Free visit ${x.visit.job_number}`} detail={x.visit.date ? shortDay(x.visit.date) : undefined} status={x.visit.status} onPress={() => go('StaffJob', { id: x.visit!.id })} /> : null}
          {x.status === 'closed' ? <P quiet>Answer: {x.answer}</P> : <ActForm name="answerIssue" label="Send answer" hidden={{ id: x.id, job_id: x.job_id }} fields={[{ k: 'answer', label: 'Answer', max: 1000, need: 'the answer' }]} onDone={r.reload} />}
          {x.can_visit ? <Visit x={x} done={r.reload} /> : null}
        </View>
      )} />
  );
}
