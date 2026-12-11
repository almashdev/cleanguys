import { RefreshControl, ScrollView } from 'react-native';
import { Card, Empty, H1, H2, P, Reveal, Skeleton, Button } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { useGo } from '../../nav';
import { useLoad, Problem } from '../partners/hooks';
import { JobRow } from './JobRow';
import { fleet, useFleetCopy } from './data';

/** /fleet: earnings this month, today's jobs, the plan and the next jobs. */
export function FleetHome() {
  const go = useGo(); const { copy } = useFleetCopy();
  const { data: h, err, code, loading, reload } = useLoad(() => fleet.home());
  const words = copy?.copy;
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}>
      <Screen>
        <H1>{h ? h.fleet.name : 'Dashboard'}</H1>
        <Problem err={err} code={code} retry={reload} />
        {h === null && loading ? <Skeleton lines={5} /> : null}
        {h ? (
          <>
            <Reveal i={0}><Card><P quiet>Earnings This Month</P><H1>{money(h.this_month_cents)}</H1><P quiet>Last month: {money(h.last_month_cents)}</P></Card></Reveal>
            <Reveal i={1}><Card><P quiet>Today&apos;s Jobs</P><H1>{String(h.today.length)}</H1></Card></Reveal>
            <Reveal i={2}>
              <Card>
                <P quiet>Plan</P><H1>{h.fleet.plan.charAt(0).toUpperCase() + h.fleet.plan.slice(1)}</H1>
                {h.fleet.plan === 'free' ? <Button kind="quiet" title="Upgrade" onPress={() => go('FleetAccount')} /> : null}
              </Card>
            </Reveal>
            <H2>Today&apos;s Jobs</H2>
            {h.today.length === 0 ? <Empty title={words?.noJobsToday ?? 'No jobs today'} /> : h.today.map((j, i) => <Reveal key={j.id} i={i}><JobRow j={j} showPay={false} open={() => go('FleetJob', { id: j.id })} /></Reveal>)}
            <H2>Upcoming Jobs</H2>
            {h.upcoming.length === 0 ? <Empty title={words?.noJobsUpcoming ?? 'No upcoming jobs'} /> : h.upcoming.map((j, i) => <Reveal key={j.id} i={i}><JobRow j={j} showPay={false} open={() => go('FleetJob', { id: j.id })} /></Reveal>)}
          </>
        ) : null}
      </Screen>
    </ScrollView>
  );
}
