import { Text, View } from 'react-native';
import { Badge, Card, P } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { money, words } from '../../api';
import { dayAt, payLabel, place, type FleetJobRow } from '../../api/fleet';
import { Picked } from '../../ui/pane';

const KIND: Record<string, 'accent' | 'ok' | 'warn' | 'bad'> = { in_progress: 'ok', completed: 'ok', paid: 'ok', en_route: 'warn' };
/** The status as a small badge, in the site's words. */
export const StatusBadge = ({ status }: { status: string }) => <Badge kind={KIND[status] ?? 'accent'}>{words(status)}</Badge>;

/** One job in a list: the service and its pay, the day, the place, the number and the status. The whole card opens the job. */
export function JobRow({ j, open, showPay = true }: { j: FleetJobRow; open: () => void; showPay?: boolean }) {
  const { c } = useTheme();
  return (
    <Picked id={j.id}><Card onPress={open}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ flex: 1, fontSize: type.h3, fontWeight: '700', color: c.text }}>{words(j.service)}</Text>
        {showPay ? <Text style={{ fontSize: type.h3, fontWeight: '700', color: c.ink }}>{payLabel(j.payout_cents, money)}</Text> : null}
      </View>
      <P>{dayAt(j.date, j.time)}</P>
      <Text style={{ fontSize: type.small, color: c.text2 }}>{[place(j), `Job ${j.job_number}`].filter(Boolean).join(' · ')}</Text>
      <StatusBadge status={j.status} />
    </Card></Picked>
  );
}
