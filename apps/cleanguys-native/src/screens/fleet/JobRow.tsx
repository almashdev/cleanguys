import { Text } from 'react-native';
import { Badge, Card, P } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';
import { money } from '../../api';
import { payLabel, place, plain, type FleetJobRow } from '../../api/fleet';

const KIND: Record<string, 'accent' | 'ok' | 'warn' | 'bad'> = { in_progress: 'ok', completed: 'ok', paid: 'ok', en_route: 'warn' };
/** The status as a small badge, in the site's words. */
export const StatusBadge = ({ status }: { status: string }) => <Badge kind={KIND[status] ?? 'accent'}>{plain(status)}</Badge>;

/** One job in a list: number, status, service, place, pay and date. The whole card opens the job. */
export function JobRow({ j, open, showPay = true }: { j: FleetJobRow; open: () => void; showPay?: boolean }) {
  const { c } = useTheme();
  return (
    <Card onPress={open}>
      <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{j.job_number}</Text>
      <StatusBadge status={j.status} />
      <P>{j.service}</P>
      {place(j) ? <P quiet>{place(j)}</P> : null}
      <P quiet>{showPay ? `${payLabel(j, money)}, ` : ''}{j.date ?? 'No date'}{j.time ? ` ${j.time.slice(0, 5)}` : ''}</P>
    </Card>
  );
}
