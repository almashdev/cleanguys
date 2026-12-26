import { Text } from 'react-native';
import { Card, H1, P, Reveal, Skeleton, Badge } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { useTheme } from '@almash/kit/native-app/theme';
import { money, words } from '../../api';
import { dayAt } from '../../api/fleet';
import { Problem, useLoad } from '../partners/hooks';
import { fleet, useFleetCopy } from './data';
import { Title } from '../../ui/title';

/** /fleet/earnings: total and this month, then every finished job with gross, fee and net payout. */
export function FleetEarnings() {
  const { c } = useTheme(); const { copy } = useFleetCopy();
  const { data: e, err, code, loading, reload } = useLoad(() => fleet.earnings());
  return (
    <Screen onRefresh={reload}>
      <Title>Earnings</Title>
      <Problem err={err} code={code} retry={reload} />
      {e === null && loading ? <Skeleton lines={5} /> : null}
      {e ? (
        <>
          <Card><P quiet>Total Earnings</P><H1>{money(e.total_cents)}</H1></Card>
          <Card><P quiet>This Month</P><H1>{money(e.this_month_cents)}</H1></Card>
          <P quiet>{copy?.copy.earningsNote ?? 'Earnings are sent by Interac e-Transfer to the email on your account.'}</P>
          {e.rows.length === 0 ? <Empty title={copy?.copy.noEarnings ?? 'No completed jobs yet'} /> : e.rows.map((r, i) => (
            <Reveal key={`${r.job_number}-${i}`} i={i}>
              <Card>
                <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{words(r.service)}</Text>
                <P quiet>{`${dayAt(r.date, null)} · Job ${r.job_number}`}</P>
                <Badge kind={r.status === 'paid' ? 'ok' : 'accent'}>{words(r.status)}</Badge>
                <P quiet>Gross: {money(r.gross_cents)}</P>
                <Text style={{ fontSize: 16, color: c.bad }}>Fee: minus {money(r.fee_cents)}</Text>
                <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>Net Payout: {money(r.net_cents)}</Text>
              </Card>
            </Reveal>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
