import { RefreshControl, ScrollView, Text } from 'react-native';
import { Card, Empty, H1, P, Reveal, Skeleton, Badge } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { useTheme } from '@almash/kit/native-app/theme';
import { money } from '../../api';
import { plain } from '../../api/fleet';
import { Problem, useLoad } from '../partners/hooks';
import { fleet, useFleetCopy } from './data';

/** /fleet/earnings: total and this month, then every finished job with gross, fee and net payout. */
export function FleetEarnings() {
  const { c } = useTheme(); const { copy } = useFleetCopy();
  const { data: e, err, code, loading, reload } = useLoad(() => fleet.earnings());
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}>
      <Screen>
        <H1>Earnings</H1>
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
                  <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{r.job_number}</Text>
                  <Badge kind={r.status === 'paid' ? 'ok' : 'accent'}>{plain(r.status)}</Badge>
                  <P>{r.service}</P>
                  <P quiet>{r.date ?? 'Not set'}</P>
                  <P quiet>Gross {money(r.gross_cents)}</P>
                  <Text style={{ fontSize: 16, color: c.bad }}>Fee -{money(r.fee_cents)}</Text>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>Net Payout {money(r.net_cents)}</Text>
                </Card>
              </Reveal>
            ))}
          </>
        ) : null}
      </Screen>
    </ScrollView>
  );
}
