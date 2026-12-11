import { RefreshControl, ScrollView, View } from 'react-native';
import { Badge, Card, H1, H2, P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { Problem, useLoad } from '../partners/hooks';
import { investor } from './data';
import { WhatsNew } from './Parts';

/** /investor/updates: document notices (new ones marked) and what is new. Opening it marks the notices read, as on the site. */
export function InvestorUpdates() {
  const { data: u, err, code, loading, reload } = useLoad(() => investor.updates());
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}>
      <Screen>
        <H1>Updates</H1>
        <Problem err={err} code={code} retry={reload} />
        {u === null && loading ? <Skeleton lines={4} /> : null}
        {u ? (
          <>
            {u.me.notices.length ? (
              <Card>
                <H2>Document notices</H2>
                {u.me.notices.map((n) => (
                  <View key={`${n.item}-${n.version}`} style={{ gap: 2 }}>
                    {n.read ? null : <Badge>New</Badge>}
                    <P>{`${n.title}, version ${n.version}`}</P>
                    <P quiet>{n.date}</P>
                  </View>
                ))}
              </Card>
            ) : null}
            <WhatsNew business={u.business} feed={u.feed} />
          </>
        ) : null}
      </Screen>
    </ScrollView>
  );
}
