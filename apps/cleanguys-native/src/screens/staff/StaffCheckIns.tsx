import { View } from 'react-native';
import { Note, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { Go, ListPage, Pill, useRead } from './parts';
import { shortDay } from '../../ui/month';

// The site's /staff/check-ins: the crew's before and after photos on each job of the last two weeks. Jobs missing a
// photo come first.
interface Row { job_id: string; job_number: string; status: string; date: string | null; crew: string | null; client: string | null; city: string | null; before: number; progress: number; after: number; missing: string[] }

export function StaffCheckIns() {
  const go = useGo();
  const r = useRead<Row[]>('photo_checks', { days: 14 });
  const rows = r.data ?? [];
  const gaps = rows.filter((x) => x.missing.length > 0).length;
  return (
    <ListPage<Row> title="Check-ins" sub="The crew's before and after photos on each job of the last two weeks. Jobs missing a photo come first." read={r} rows={rows}
      top={<P quiet>{`${rows.length} jobs${gaps ? `, ${gaps} missing photos` : ''}`}</P>} empty="No jobs in the last two weeks." keyOf={(x) => x.job_id}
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
