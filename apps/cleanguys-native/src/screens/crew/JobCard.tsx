import { Text, View } from 'react-native';
import { Badge, Card } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { money, words } from '../../api';
import { type JobRow } from '../../api/crew';
import { Picked } from '../../ui/pane';
import type { Tone } from '../../ui/rows';
import { shortDay, slot } from '../../ui/month';

const TONE: Record<string, Tone> = { en_route: 'warn', in_progress: 'warn', completed: 'ok', invoiced: 'ok', paid: 'ok', cancelled: 'bad' };
/** One job in a list: the service and what it pays, the day and the place, the status. The whole card opens it. */
export function JobCard({ j, open }: { j: JobRow; open: (id: string) => void }) {
  const { c } = useTheme();
  const when = [shortDay(j.date), slot(j.start, j.end)].filter(Boolean).join(', ');
  return (
    <Picked id={j.id}><Card onPress={() => open(j.id)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ flex: 1, fontSize: type.h3, fontWeight: '700', color: c.text }}>{j.service}</Text>
        {j.payout_cents ? <Text style={{ fontSize: type.h3, fontWeight: '700', color: c.ink }}>{money(j.payout_cents)}</Text> : null}
      </View>
      {when ? <Text style={{ fontSize: type.body, color: c.text }}>{when}</Text> : null}
      <Text style={{ fontSize: type.small, color: c.text2 }}>{[j.city, `Job ${j.job_number}`, j.site ? 'from your site' : ''].filter(Boolean).join(' · ')}</Text>
      <Badge kind={TONE[j.status] ?? 'accent'}>{words(j.status)}</Badge>
    </Card></Picked>
  );
}
